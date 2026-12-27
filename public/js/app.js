import {
  API_BASE,
  apiFetch,
  getStoredUser,
  getToken,
  saveAuth,
  clearAuth,
  cacheScorecard,
  getCachedScorecard,
} from './api.js';
import {
  renderTickerStrip,
  renderHubView,
  renderScoreboard,
  renderWinProb,
  renderConditionsCard,
  renderInningsSummaries,
  renderAdminPanel,
  renderFeed,
  renderScorecardTab,
  renderPredictAndLeaderboard,
  renderChatShell,
  renderChatMessages,
  renderAskShell,
  renderAskHistory,
  renderPlayerModal,
  renderSchedulesView,
  renderRankingsView,
} from './components.js';
import { isEnabled as alertsEnabled, toggleWicketAlerts, notifyWicket } from './notifications.js';
import { startVoiceCapture } from './voice.js';

function loadReminders() {
  try {
    return JSON.parse(localStorage.getItem('krikbuzz_reminders') || '{}');
  } catch {
    return {};
  }
}

const state = {
  view: 'hub', // 'hub' | 'match' | 'schedules' | 'rankings'
  hubFilter: 'all',
  scheduleFilter: 'all',
  reminders: loadReminders(),
  tableKey: 'wtc',
  rGender: 'men',
  rFormat: 't20i',
  rCat: 'batting',
  matches: [],
  results: [],
  activeMatchId: 'demo',
  user: getStoredUser(),
  scorecard: null,
  balls: [],
  summaries: [],
  predictions: [],
  leaderboard: [],
  chatMessages: [],
  askHistory: [],
  isAsking: false,
  selectedInnings: 1,
  xiOpen: false,
  lastSeqByMatch: {},
  highlightSeq: null,
  predictError: null,
  authMode: 'login',
  ws: null,
  wsMatchId: null,
  reconnectAttempts: 0,
  reconnectTimer: null,
  matchesPollTimer: null,
  voiceRec: null,
};

const el = (id) => document.getElementById(id);

function showToast(message, kind = 'info', duration = 3400) {
  const container = el('toast-container');
  const div = document.createElement('div');
  div.className = `toast toast-${kind}`;
  div.textContent = message;
  container.appendChild(div);
  setTimeout(() => {
    div.style.opacity = '0';
    div.style.transition = 'opacity 0.25s ease';
    setTimeout(() => div.remove(), 260);
  }, duration);
}

function setConnectionStatus(status, label) {
  const badge = el('conn-badge');
  badge.className = `status-pill status-${status}`;
  el('conn-label').textContent = label;
}

function showBallOverlay(ball) {
  const ov = el('ball-overlay');
  let text = '';
  let cls = '';
  if (ball.isWicket) {
    text = `🚨 WICKET! ${ball.dismissedBatter || ball.batsman}`;
    cls = 'overlay-wicket';
  } else if (ball.runs === 6 && ball.extraType !== 'bye' && ball.extraType !== 'legbye') {
    text = `🔥 SIX! ${ball.batsman}`;
    cls = 'overlay-six';
  } else if (ball.runs === 4 && ball.extraType !== 'bye' && ball.extraType !== 'legbye') {
    text = `💥 FOUR! ${ball.batsman}`;
    cls = 'overlay-four';
  } else {
    return;
  }
  ov.textContent = text;
  ov.className = `ball-overlay ${cls}`;
  clearTimeout(ov._timer);
  ov._timer = setTimeout(() => ov.classList.add('hidden'), 2200);
}

function updateAuthButton() {
  const btn = el('auth-btn');
  if (state.user) {
    const badge = state.user.role === 'admin' ? '👑 ' : '🏏 ';
    btn.textContent = `${badge}${state.user.name.split(' ')[0]} · Out`;
    btn.className = 'btn btn-sm';
  } else {
    btn.textContent = 'Sign In';
    btn.className = 'btn btn-primary btn-sm';
  }
}

function updateNotifButton() {
  const btn = el('notif-toggle');
  const active = alertsEnabled();
  btn.classList.toggle('active', active);
  btn.setAttribute('aria-pressed', active ? 'true' : 'false');
}

function syncNavHighlight() {
  document.querySelectorAll('.nav-pill').forEach((b) => {
    b.classList.toggle('active', b.getAttribute('data-view') === state.view);
  });
  document.querySelectorAll('.bnav-btn').forEach((b) => {
    const key = b.getAttribute('data-bnav');
    const active =
      (state.view === 'hub' && key === 'hub') ||
      (state.view === 'schedules' && key === 'schedules') ||
      (state.view === 'rankings' && key === 'rankings') ||
      (state.view === 'match' && key === 'live');
    b.classList.toggle('active', active);
  });
}

function showView(view) {
  state.view = view;
  el('view-hub').classList.toggle('hidden', view !== 'hub');
  el('view-match').classList.toggle('hidden', view !== 'match');
  el('view-schedules').classList.toggle('hidden', view !== 'schedules');
  el('view-rankings').classList.toggle('hidden', view !== 'rankings');
  syncNavHighlight();
  renderCurrentView();
}

function renderTicker() {
  el('ticker-strip').innerHTML = renderTickerStrip(
    state.matches,
    state.view === 'match' ? state.activeMatchId : null
  );
}

function renderMatchCentre() {
  if (!state.scorecard) return;
  el('scoreboard-section').innerHTML = renderScoreboard(state.scorecard);
  el('active-match-format').textContent = state.scorecard.format || 'T20I';
  el('viewers-count').textContent = String(state.scorecard.viewers ?? 0);

  const wp = el('winprob-section');
  wp.innerHTML = renderWinProb(state.scorecard);
  wp.classList.remove('hidden');

  el('conditions-section').innerHTML = renderConditionsCard(state.scorecard, state.xiOpen);

  const sumSection = el('innings-summary-section');
  if (state.summaries.length > 0) {
    sumSection.innerHTML = renderInningsSummaries(state.summaries);
    sumSection.classList.remove('hidden');
  } else {
    sumSection.classList.add('hidden');
  }

  const adminPanel = el('admin-panel');
  if (state.user?.role === 'admin') {
    adminPanel.innerHTML = renderAdminPanel(Boolean(state.scorecard?.simPaused));
    adminPanel.classList.remove('hidden');
  } else {
    adminPanel.classList.add('hidden');
  }

  el('feed-container').innerHTML = renderFeed(state.balls, state.highlightSeq);
  el('scorecard-container').innerHTML = renderScorecardTab(state.scorecard, state.selectedInnings);
  el('predict-container').innerHTML = renderPredictAndLeaderboard({
    scorecard: state.scorecard,
    user: state.user,
    predictions: state.predictions,
    leaderboard: state.leaderboard,
    predictError: state.predictError,
  });
}

function renderCurrentView() {
  updateAuthButton();
  updateNotifButton();
  renderTicker();

  if (state.view === 'hub') {
    el('hub-container').innerHTML = renderHubView({
      matches: state.matches,
      results: state.results,
      filter: state.hubFilter,
    });
  } else if (state.view === 'match') {
    renderMatchCentre();
  } else if (state.view === 'schedules') {
    el('schedules-container').innerHTML = renderSchedulesView({
      filter: state.scheduleFilter,
      reminders: state.reminders,
    });
  } else if (state.view === 'rankings') {
    el('rankings-container').innerHTML = renderRankingsView({
      tableKey: state.tableKey,
      rGender: state.rGender,
      rFormat: state.rFormat,
      rCat: state.rCat,
    });
  }
}

function mountChat() {
  el('chat-container').innerHTML = renderChatShell(state.user);
  refreshChatMessages(true);
}

function refreshChatMessages(scrollBottom = false) {
  const box = el('chat-messages');
  if (!box) return;
  const nearBottom = box.scrollHeight - box.scrollTop - box.clientHeight < 90;
  box.innerHTML = renderChatMessages(state.chatMessages);
  if (scrollBottom || nearBottom) box.scrollTop = box.scrollHeight;
}

function mountAsk() {
  el('ask-container').innerHTML = renderAskShell();
  refreshAskHistory();
}

function refreshAskHistory() {
  const box = el('ask-history');
  if (!box) return;
  box.innerHTML = renderAskHistory(state.askHistory, state.isAsking);
  box.scrollTop = box.scrollHeight;
}

function mergeBall(ball) {
  const idx = state.balls.findIndex((b) => b.seq === ball.seq);
  if (idx === -1) {
    state.balls.push(ball);
    if (state.balls.length > 150) state.balls = state.balls.slice(-150);
  } else {
    state.balls[idx] = { ...state.balls[idx], ...ball };
  }
  const prev = state.lastSeqByMatch[state.activeMatchId] || 0;
  if (ball.seq > prev) state.lastSeqByMatch[state.activeMatchId] = ball.seq;
}

function setupTabs(containerSelector, tabAttr, panePrefix) {
  const tabs = [...document.querySelectorAll(`${containerSelector} [role="tab"]`)];
  const activate = (tabBtn) => {
    for (const t of tabs) {
      const isActive = t === tabBtn;
      t.classList.toggle('active', isActive);
      t.setAttribute('aria-selected', isActive ? 'true' : 'false');
      const pane = el(`${panePrefix}-${t.getAttribute(tabAttr)}`);
      if (pane) {
        pane.classList.toggle('hidden', !isActive);
        pane.classList.toggle('active', isActive);
      }
    }
  };
  tabs.forEach((btn, i) => {
    btn.addEventListener('click', () => activate(btn));
    btn.addEventListener('keydown', (e) => {
      if (e.key === 'ArrowRight') {
        e.preventDefault();
        const next = tabs[(i + 1) % tabs.length];
        next.focus();
        activate(next);
      } else if (e.key === 'ArrowLeft') {
        e.preventDefault();
        const prev = tabs[(i - 1 + tabs.length) % tabs.length];
        prev.focus();
        activate(prev);
      }
    });
  });
}

function activateMatchTab(tabKey) {
  const btn = document.querySelector(`.panel-col [data-tab="${tabKey}"]`);
  if (btn) btn.click();
}

function activateSideTab(tabKey) {
  const btn = document.querySelector(`.side-col [data-stab="${tabKey}"]`);
  if (btn) btn.click();
}

function openAuthModal(mode = 'login') {
  state.authMode = mode;
  el('auth-error').classList.add('hidden');
  el('auth-modal').classList.remove('hidden');
  const isSignup = mode === 'signup';
  el('auth-modal-title').textContent = isSignup ? 'Join Krikbuzz Live 🏏' : 'Sign in to Krikbuzz Live 🏏';
  el('auth-tab-login').classList.toggle('active', !isSignup);
  el('auth-tab-signup').classList.toggle('active', isSignup);
  el('auth-name-group').classList.toggle('hidden', !isSignup);
  el('auth-submit').textContent = isSignup ? 'Create Fan Account' : 'Log In';
  setTimeout(() => (isSignup ? el('auth-name') : el('auth-email')).focus(), 20);
}

function closeAuthModal() {
  el('auth-modal').classList.add('hidden');
}

function openPlayerModal(name, teamName, teamShort) {
  el('player-modal-body').innerHTML = renderPlayerModal({
    name,
    teamName,
    teamShort,
    scorecard: state.scorecard,
  });
  el('player-modal').classList.remove('hidden');
}

function closePlayerModal() {
  el('player-modal').classList.add('hidden');
}

async function refreshMatchesList() {
  try {
    const [mRes, rRes] = await Promise.all([
      apiFetch('/api/matches'),
      apiFetch('/api/results?limit=9'),
    ]);
    state.matches = mRes.matches || [];
    state.results = rRes.results || [];
    renderTicker();
    if (state.view === 'hub') {
      el('hub-container').innerHTML = renderHubView({
        matches: state.matches,
        results: state.results,
        filter: state.hubFilter,
      });
    }
  } catch {
    // ignore transient poll failures
  }
}

async function openMatch(matchId) {
  state.activeMatchId = matchId;
  state.predictError = null;
  state.askHistory = [];
  state.xiOpen = false;
  state.balls = [];
  state.summaries = [];
  state.predictions = [];
  state.leaderboard = [];
  state.chatMessages = [];

  try {
    const [matchRes, ballsRes, lbRes, chatRes] = await Promise.all([
      apiFetch(`/api/matches/${matchId}`),
      apiFetch(`/api/matches/${matchId}/balls?since=0`),
      apiFetch(`/api/matches/${matchId}/leaderboard`),
      apiFetch(`/api/matches/${matchId}/chat?limit=60`),
    ]);

    state.scorecard = matchRes.scorecard;
    state.summaries = matchRes.summaries || [];
    state.predictions = matchRes.predictions || [];
    state.balls = ballsRes.balls || [];
    state.lastSeqByMatch[matchId] = Math.max(
      matchRes.scorecard?.lastSeq || 0,
      ballsRes.lastSeq || 0,
      ...state.balls.map((b) => b.seq)
    );
    state.leaderboard = lbRes.leaderboard || [];
    state.chatMessages = chatRes.messages || [];
    state.selectedInnings = state.scorecard?.currentInnings || 1;

    cacheScorecard(state.scorecard);
    mountChat();
    mountAsk();
    showView('match');
    connectWebSocket(matchId);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  } catch (err) {
    showToast(err.message || 'Could not load match.', 'err');
  }
}

async function refreshUserPredictions() {
  try {
    const res = await apiFetch(`/api/matches/${state.activeMatchId}/predictions`);
    state.predictions = res.predictions || [];
  } catch {
    state.predictions = [];
  }
}

function connectWebSocket(matchId = state.activeMatchId) {
  if (state.ws && state.wsMatchId === matchId && (state.ws.readyState === WebSocket.OPEN || state.ws.readyState === WebSocket.CONNECTING)) {
    return;
  }
  if (state.ws) {
    const old = state.ws;
    state.ws = null;
    old.onclose = null;
    try { old.close(); } catch {}
  }

  clearTimeout(state.reconnectTimer);
  setConnectionStatus('syncing', 'SYNC');

  const sinceSeq = state.lastSeqByMatch[matchId] || 0;
  const wsBase = API_BASE
    ? API_BASE.replace(/^http:/i, 'ws:').replace(/^https:/i, 'wss:')
    : `${location.protocol === 'https:' ? 'wss:' : 'ws:'}//${location.host}`;
  const wsUrl = `${wsBase}/ws?matchId=${encodeURIComponent(matchId)}&since=${sinceSeq}`;
  const ws = new WebSocket(wsUrl);
  state.ws = ws;
  state.wsMatchId = matchId;

  ws.onopen = () => {
    state.reconnectAttempts = 0;
    setConnectionStatus('syncing', 'SYNC');
  };

  ws.onmessage = (event) => {
    if (state.ws !== ws) return;
    let msg;
    try {
      msg = JSON.parse(event.data);
    } catch {
      return;
    }

    if (msg.type === 'hello') {
      if (state.scorecard) state.scorecard.viewers = msg.connectedFans;
      el('viewers-count').textContent = String(msg.connectedFans ?? 0);
    } else if (msg.type === 'ball') {
      mergeBall(msg.ball);
      if (msg.scorecard) {
        state.scorecard = msg.scorecard;
        cacheScorecard(msg.scorecard);
        // Update ticker snapshot immediately too
        const m = state.matches.find((x) => x.id === matchId);
        if (m) m.scorecard = msg.scorecard;
      }
      if (!msg.replay) {
        state.highlightSeq = msg.ball.seq;
        if (state.view === 'match') {
          showBallOverlay(msg.ball);
          if (msg.ball.isWicket && state.scorecard) notifyWicket(msg.ball, state.scorecard);
          renderMatchCentre();
        }
        renderTicker();
        setTimeout(() => {
          if (state.highlightSeq === msg.ball.seq) state.highlightSeq = null;
        }, 900);
      }
    } else if (msg.type === 'sync_complete') {
      setConnectionStatus('live', 'LIVE');
      el('offline-banner').classList.add('hidden');
      if (msg.scorecard) {
        state.scorecard = msg.scorecard;
        cacheScorecard(msg.scorecard);
      }
      if (msg.replayed > 0) {
        showToast(`✅ Caught up ${msg.replayed} missed ball${msg.replayed === 1 ? '' : 's'}!`, 'ok');
      }
      if (state.view === 'match') renderMatchCentre();
    } else if (msg.type === 'commentary') {
      const target = state.balls.find((b) => b.seq === msg.seq);
      if (target) {
        target.commentary = msg.commentary;
        target.commentarySource = msg.source;
        if (state.view === 'match') {
          el('feed-container').innerHTML = renderFeed(state.balls, state.highlightSeq);
        }
      }
    } else if (msg.type === 'chat') {
      if (!state.chatMessages.some((m) => m.id === msg.message.id)) {
        state.chatMessages.push(msg.message);
        if (state.chatMessages.length > 120) state.chatMessages.shift();
        refreshChatMessages();
      }
    } else if (msg.type === 'leaderboard') {
      state.leaderboard = msg.leaderboard || [];
      refreshUserPredictions().then(() => {
        if (state.view === 'match') renderMatchCentre();
      });
    } else if (msg.type === 'innings_summary') {
      if (!state.summaries.some((s) => s.innings === msg.summary.innings)) {
        state.summaries.push(msg.summary);
        if (state.view === 'match') renderMatchCentre();
        showToast(`🤖 AI Innings ${msg.summary.innings} summary ready!`, 'info');
      }
    } else if (msg.type === 'cycle_started') {
      state.summaries = [];
      state.predictions = [];
      state.scorecard = msg.scorecard;
      showToast('🔄 New live cycle started! Predictions open for Over 1.', 'info');
      if (state.view === 'match') renderMatchCentre();
    } else if (msg.type === 'presence') {
      el('viewers-count').textContent = String(msg.viewers ?? 0);
      if (state.scorecard) state.scorecard.viewers = msg.viewers;
    } else if (msg.type === 'simulator_state') {
      if (state.scorecard) state.scorecard.simPaused = msg.paused;
      if (state.view === 'match') renderMatchCentre();
    }
  };

  ws.onclose = () => {
    if (state.ws !== ws) return;
    setConnectionStatus('offline', 'RETRY');
    const delay = Math.min(10000, 1000 * Math.pow(1.5, state.reconnectAttempts++));
    state.reconnectTimer = setTimeout(() => connectWebSocket(matchId), delay);
  };

  ws.onerror = () => ws.close();
}

async function hydrateInitialData() {
  el('loading-state').classList.remove('hidden');
  el('error-state').classList.add('hidden');

  try {
    if (getToken()) {
      try {
        const me = await apiFetch('/api/auth/me');
        state.user = me.user;
        saveAuth(getToken(), me.user);
      } catch {
        clearAuth();
        state.user = null;
      }
    }

    await refreshMatchesList();
    el('loading-state').classList.add('hidden');
    el('offline-banner').classList.add('hidden');

    // Start live on Match Hub so user sees all 9 matches with flags & live scores immediately!
    showView('hub');
    connectWebSocket('demo');

    // Poll live scores across all 9 matches for the hub & ticker strip every 3s
    clearInterval(state.matchesPollTimer);
    state.matchesPollTimer = setInterval(refreshMatchesList, 3000);
  } catch (err) {
    const cached = getCachedScorecard();
    if (cached?.scorecard) {
      state.scorecard = cached.scorecard;
      el('offline-banner').classList.remove('hidden');
      el('loading-state').classList.add('hidden');
      setConnectionStatus('offline', 'OFFLINE');
      showView('match');
      connectWebSocket('demo');
      return;
    }
    el('loading-state').classList.add('hidden');
    el('error-message').textContent = err.message || 'Unable to connect to Krikbuzz Live.';
    el('error-state').classList.remove('hidden');
    setConnectionStatus('offline', 'OFFLINE');
  }
}

async function submitAskQuestion(question) {
  if (!question || state.isAsking) return;
  state.isAsking = true;
  refreshAskHistory();
  try {
    const res = await apiFetch(`/api/matches/${state.activeMatchId}/ask`, {
      method: 'POST',
      body: { question },
    });
    state.askHistory.push({
      question,
      answer: res.answer,
      refused: Boolean(res.refused),
      source: res.source,
    });
  } catch (err) {
    state.askHistory.push({
      question,
      answer: err.message || 'Unable to query match assistant right now.',
      refused: true,
      source: 'error',
    });
  } finally {
    state.isAsking = false;
    refreshAskHistory();
  }
}

function bindEvents() {
  setupTabs('.panel-col .tabs', 'data-tab', 'pane');
  setupTabs('.side-col .tabs', 'data-stab', 'spane');

  el('retry-btn').addEventListener('click', hydrateInitialData);
  el('brand-home-btn').addEventListener('click', () => showView('hub'));
  el('back-to-hub').addEventListener('click', () => showView('hub'));

    // Primary top nav
  document.querySelectorAll('.nav-pill').forEach((btn) => {
    btn.addEventListener('click', () => {
      const target = btn.getAttribute('data-view');
      if (target === 'match' && !state.scorecard) {
        openMatch(state.activeMatchId);
      } else {
        showView(target);
      }
    });
  });

  // Mobile bottom nav
  document.querySelectorAll('.bnav-btn').forEach((btn) => {
    btn.addEventListener('click', async () => {
      const target = btn.getAttribute('data-bnav');
      if (target === 'hub') return showView('hub');
      if (target === 'schedules') return showView('schedules');
      if (target === 'rankings') return showView('rankings');
      if (!state.scorecard) await openMatch(state.activeMatchId);
      else showView('match');
      if (target === 'live') activateMatchTab('feed');
      if (target === 'chat') activateSideTab('chat');
    });
  });

  el('notif-toggle').addEventListener('click', async () => {
    const res = await toggleWicketAlerts();
    updateNotifButton();
    showToast(res.message, res.enabled ? 'ok' : 'info');
  });

  el('auth-btn').addEventListener('click', () => {
    if (state.user) {
      clearAuth();
      state.user = null;
      state.predictions = [];
      mountChat();
      renderCurrentView();
      showToast('Signed out.', 'info');
    } else {
      openAuthModal('login');
    }
  });

  el('auth-modal-close').addEventListener('click', closeAuthModal);
  el('auth-modal').addEventListener('click', (e) => {
    if (e.target === el('auth-modal')) closeAuthModal();
  });
  el('player-modal').addEventListener('click', (e) => {
    if (e.target === el('player-modal') || e.target.closest('#player-modal-close')) {
      closePlayerModal();
    }
  });
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') {
      closeAuthModal();
      closePlayerModal();
    }
  });

  el('auth-tab-login').addEventListener('click', () => openAuthModal('login'));
  el('auth-tab-signup').addEventListener('click', () => openAuthModal('signup'));

  el('auth-form').addEventListener('submit', async (e) => {
    e.preventDefault();
    const errBox = el('auth-error');
    const submitBtn = el('auth-submit');
    errBox.classList.add('hidden');
    submitBtn.disabled = true;

    const email = el('auth-email').value.trim();
    const password = el('auth-password').value;
    const name = el('auth-name').value.trim();
    const isSignup = state.authMode === 'signup';

    try {
      const res = await apiFetch(isSignup ? '/api/auth/signup' : '/api/auth/login', {
        method: 'POST',
        body: isSignup ? { email, password, name } : { email, password },
      });
      saveAuth(res.token, res.user);
      state.user = res.user;
      closeAuthModal();
      if (state.scorecard) {
        await refreshUserPredictions();
        mountChat();
      }
      renderCurrentView();
      showToast(`🎉 Welcome, ${res.user.name}!`, 'ok');
    } catch (err) {
      errBox.textContent = err.message;
      errBox.classList.remove('hidden');
    } finally {
      submitBtn.disabled = false;
    }
  });

  // Global delegated click handler
  document.body.addEventListener('click', async (e) => {
    const matchBtn = e.target.closest('[data-select-match]');
    if (matchBtn) {
      openMatch(matchBtn.getAttribute('data-select-match'));
      return;
    }

    const filterBtn = e.target.closest('[data-hub-filter]');
    if (filterBtn) {
      state.hubFilter = filterBtn.getAttribute('data-hub-filter');
      renderCurrentView();
      return;
    }

    const schFilterBtn = e.target.closest('[data-sch-filter]');
    if (schFilterBtn) {
      state.scheduleFilter = schFilterBtn.getAttribute('data-sch-filter');
      renderCurrentView();
      return;
    }

    const remindBtn = e.target.closest('[data-remind-id]');
    if (remindBtn) {
      const id = remindBtn.getAttribute('data-remind-id');
      state.reminders[id] = !state.reminders[id];
      try {
        localStorage.setItem('krikbuzz_reminders', JSON.stringify(state.reminders));
      } catch {}
      showToast(
        state.reminders[id] ? '🔔 Match reminder saved!' : 'Reminder removed.',
        state.reminders[id] ? 'ok' : 'info'
      );
      renderCurrentView();
      return;
    }

    const quickFanBtn = e.target.closest('[data-quick-fan]');
    if (quickFanBtn) {
      quickFanBtn.disabled = true;
      try {
        const res = await apiFetch('/api/auth/login', {
          method: 'POST',
          body: { email: 'arjun@krikbuzz.live', password: 'FanPass@123' },
        });
        saveAuth(res.token, res.user);
        state.user = res.user;
        await refreshUserPredictions();
        mountChat();
        renderCurrentView();
        showToast(`⚡ Signed in as ${res.user.name}!`, 'ok');
      } catch (err) {
        showToast(err.message || 'Quick login failed.', 'err');
      } finally {
        quickFanBtn.disabled = false;
      }
      return;
    }

    const tblBtn = e.target.closest('[data-table-key]');
    if (tblBtn) {
      state.tableKey = tblBtn.getAttribute('data-table-key');
      renderCurrentView();
      return;
    }

    const rgBtn = e.target.closest('[data-rgender]');
    if (rgBtn) {
      state.rGender = rgBtn.getAttribute('data-rgender');
      renderCurrentView();
      return;
    }

    const rfBtn = e.target.closest('[data-rformat]');
    if (rfBtn) {
      state.rFormat = rfBtn.getAttribute('data-rformat');
      renderCurrentView();
      return;
    }

    const rcBtn = e.target.closest('[data-rcat]');
    if (rcBtn) {
      state.rCat = rcBtn.getAttribute('data-rcat');
      renderCurrentView();
      return;
    }

    const playerBtn = e.target.closest('[data-player-name]');
    if (playerBtn) {
      openPlayerModal(
        playerBtn.getAttribute('data-player-name'),
        playerBtn.getAttribute('data-player-team'),
        playerBtn.getAttribute('data-player-short')
      );
      return;
    }

    if (e.target.closest('#xi-toggle-btn')) {
      state.xiOpen = !state.xiOpen;
      el('conditions-section').innerHTML = renderConditionsCard(state.scorecard, state.xiOpen);
      return;
    }

    const authTrigger = e.target.closest('[data-open-auth]');
    if (authTrigger) {
      e.preventDefault();
      openAuthModal('login');
      return;
    }

    const innBtn = e.target.closest('[data-inn-switch]');
    if (innBtn) {
      state.selectedInnings = Number(innBtn.getAttribute('data-inn-switch'));
      el('scorecard-container').innerHTML = renderScorecardTab(state.scorecard, state.selectedInnings);
      return;
    }

    const bucketBtn = e.target.closest('[data-predict-bucket]');
    if (bucketBtn) {
      const bucket = bucketBtn.getAttribute('data-predict-bucket');
      const innings = Number(bucketBtn.getAttribute('data-predict-innings'));
      const over = Number(bucketBtn.getAttribute('data-predict-over'));
      state.predictError = null;
      bucketBtn.disabled = true;
      try {
        const res = await apiFetch(`/api/matches/${state.activeMatchId}/predictions`, {
          method: 'POST',
          body: { innings, over, bucket },
        });
        state.predictions.push(res.prediction);
        showToast(`🎯 Locked ${bucket} runs for Inn ${innings}, Ov ${over}!`, 'ok');
        renderMatchCentre();
      } catch (err) {
        state.predictError = err.message;
        renderMatchCentre();
      }
      return;
    }

    const adminBtn = e.target.closest('[data-admin-action]');
    if (adminBtn) {
      const action = adminBtn.getAttribute('data-admin-action');
      adminBtn.disabled = true;
      try {
        if (action === 'pause' || action === 'resume' || action === 'next-over') {
          await apiFetch(`/api/matches/${state.activeMatchId}/simulator`, {
            method: 'POST',
            body: { action },
          });
          showToast(`Simulator: ${action}`, 'info');
        } else {
          const payload =
            action === 'four'
              ? { runs: 4 }
              : action === 'six'
                ? { runs: 6 }
                : action === 'wicket'
                  ? { isWicket: true, wicketType: 'bowled' }
                  : {};
          await apiFetch(`/api/matches/${state.activeMatchId}/simulate`, {
            method: 'POST',
            body: payload,
          });
        }
      } catch (err) {
        showToast(err.message, 'err');
      } finally {
        adminBtn.disabled = false;
      }
      return;
    }

    const quickQ = e.target.closest('[data-quick-q]');
    if (quickQ) {
      const q = quickQ.getAttribute('data-quick-q');
      const input = el('ask-input');
      if (input) input.value = q;
      submitAskQuestion(q);
      return;
    }

    const voiceBtn = e.target.closest('#voice-ask-btn');
    if (voiceBtn) {
      if (state.voiceRec) {
        state.voiceRec.stop();
        state.voiceRec = null;
        voiceBtn.classList.remove('active');
        return;
      }
      voiceBtn.classList.add('active');
      state.voiceRec = startVoiceCapture({
        onResult: (transcript) => {
          const input = el('ask-input');
          if (input) input.value = transcript;
          submitAskQuestion(transcript);
        },
        onError: (msg) => showToast(msg, 'err'),
        onEnd: () => {
          state.voiceRec = null;
          voiceBtn.classList.remove('active');
        },
      });
    }
  });

  // Delegated form submissions
  document.body.addEventListener('submit', async (e) => {
    if (e.target.id === 'chat-form') {
      e.preventDefault();
      if (!state.user) return openAuthModal('login');
      const input = el('chat-input');
      const alertBox = el('chat-alert');
      const text = input.value.trim();
      if (!text) return;
      alertBox.classList.add('hidden');
      try {
        const res = await apiFetch(`/api/matches/${state.activeMatchId}/chat`, {
          method: 'POST',
          body: { text },
        });
        input.value = '';
        if (res.message && !state.chatMessages.some((m) => m.id === res.message.id)) {
          state.chatMessages.push(res.message);
          refreshChatMessages(true);
        }
      } catch (err) {
        const prefix =
          err.status === 422
            ? '🛡️ Blocked by AI moderation (422): '
            : err.status === 429
              ? '⏳ Rate limit (429): '
              : '';
        alertBox.textContent = `${prefix}${err.message}`;
        alertBox.classList.remove('hidden');
      }
    } else if (e.target.id === 'ask-form') {
      e.preventDefault();
      const input = el('ask-input');
      const q = input.value.trim();
      if (!q) return;
      input.value = '';
      submitAskQuestion(q);
    }
  });

  window.addEventListener('online', () => {
    el('offline-banner').classList.add('hidden');
    connectWebSocket(state.activeMatchId);
  });
  window.addEventListener('offline', () => {
    el('offline-banner').classList.remove('hidden');
    setConnectionStatus('offline', 'OFFLINE');
  });
}

if ('serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('/sw.js').catch(() => {});
  });
}

bindEvents();
hydrateInitialData();
