import {
  apiFetch,
  getStoredUser,
  getToken,
  saveAuth,
  clearAuth,
  cacheScorecard,
  getCachedScorecard,
} from './api.js';
import {
  renderScoreboard,
  renderInningsSummaries,
  renderAdminPanel,
  renderFeed,
  renderScorecardTab,
  renderPredictAndLeaderboard,
  renderChatShell,
  renderChatMessages,
  renderAskShell,
  renderAskHistory,
} from './components.js';
import { isEnabled as alertsEnabled, toggleWicketAlerts, notifyWicket } from './notifications.js';
import { startVoiceCapture } from './voice.js';

const MATCH_ID = 'demo';

const state = {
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
  lastSeq: 0,
  highlightSeq: null,
  predictError: null,
  authMode: 'login',
  ws: null,
  reconnectAttempts: 0,
  reconnectTimer: null,
  voiceRec: null,
};

const el = (id) => document.getElementById(id);

function showToast(message, kind = 'info', duration = 3500) {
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

function flashEvent(ball) {
  const flash = el('event-flash');
  let text = '';
  let cls = '';
  if (ball.isWicket) {
    text = `WICKET! ${ball.dismissedBatter || ball.batsman} is out!`;
    cls = 'flash-wicket';
  } else if (ball.runs === 6 && ball.extraType !== 'bye' && ball.extraType !== 'legbye') {
    text = `SIX! ${ball.batsman} sends it into the stands!`;
    cls = 'flash-six';
  } else if (ball.runs === 4 && ball.extraType !== 'bye' && ball.extraType !== 'legbye') {
    text = `FOUR! ${ball.batsman} pierces the gap!`;
    cls = 'flash-four';
  } else {
    return;
  }
  flash.textContent = text;
  flash.className = `event-flash ${cls}`;
  clearTimeout(flash._timer);
  flash._timer = setTimeout(() => {
    flash.classList.add('hidden');
  }, 2400);
}

function updateAuthButton() {
  const btn = el('auth-btn');
  if (state.user) {
    const roleTag = state.user.role === 'admin' ? ' · Admin' : '';
    btn.textContent = `${state.user.name.split(' ')[0]}${roleTag} (Log Out)`;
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

function renderAll() {
  updateAuthButton();
  updateNotifButton();

  if (state.scorecard) {
    el('scoreboard-section').innerHTML = renderScoreboard(state.scorecard);
    el('viewers-count').textContent = String(state.scorecard.viewers ?? 0);
    if (state.scorecard.currentInnings === 2 && state.scorecard.innings?.[2]?.batting?.length > 0 && state.selectedInnings !== 1 && state.selectedInnings !== 2) {
      state.selectedInnings = 2;
    }
  }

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

function mountChat() {
  el('chat-container').innerHTML = renderChatShell(state.user);
  refreshChatMessages(true);
}

function refreshChatMessages(scrollBottom = false) {
  const box = el('chat-messages');
  if (!box) return;
  const nearBottom = box.scrollHeight - box.scrollTop - box.clientHeight < 90;
  box.innerHTML = renderChatMessages(state.chatMessages);
  if (scrollBottom || nearBottom) {
    box.scrollTop = box.scrollHeight;
  }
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
    if (state.balls.length > 150) {
      state.balls = state.balls.slice(-150);
    }
  } else {
    state.balls[idx] = { ...state.balls[idx], ...ball };
  }
  if (ball.seq > state.lastSeq) {
    state.lastSeq = ball.seq;
  }
}

function setupTabs(containerSelector, tabAttr, panePrefix) {
  const tabs = [...document.querySelectorAll(`${containerSelector} [role="tab"]`)];
  const activate = (tabBtn) => {
    const key = tabBtn.getAttribute(tabAttr);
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

function openAuthModal(mode = 'login') {
  state.authMode = mode;
  el('auth-error').classList.add('hidden');
  el('auth-modal').classList.remove('hidden');
  const isSignup = mode === 'signup';
  el('auth-modal-title').textContent = isSignup ? 'Join Krikbuzz Live' : 'Sign in to Krikbuzz Live';
  el('auth-tab-login').classList.toggle('active', !isSignup);
  el('auth-tab-signup').classList.toggle('active', isSignup);
  el('auth-tab-login').setAttribute('aria-selected', !isSignup ? 'true' : 'false');
  el('auth-tab-signup').setAttribute('aria-selected', isSignup ? 'true' : 'false');
  el('auth-name-group').classList.toggle('hidden', !isSignup);
  el('auth-submit').textContent = isSignup ? 'Create Fan Account' : 'Log In';
  setTimeout(() => (isSignup ? el('auth-name') : el('auth-email')).focus(), 20);
}

function closeAuthModal() {
  el('auth-modal').classList.add('hidden');
}

async function refreshUserPredictions() {
  try {
    const res = await apiFetch(`/api/matches/${MATCH_ID}/predictions`);
    state.predictions = res.predictions || [];
  } catch {
    state.predictions = [];
  }
}

async function refreshLeaderboard() {
  try {
    const res = await apiFetch(`/api/matches/${MATCH_ID}/leaderboard`);
    state.leaderboard = res.leaderboard || [];
  } catch {
    // ignore
  }
}

async function hydrateInitialData() {
  el('loading-state').classList.remove('hidden');
  el('error-state').classList.add('hidden');

  try {
    // Verify stored token if any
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

    const [matchRes, ballsRes, lbRes, chatRes] = await Promise.all([
      apiFetch(`/api/matches/${MATCH_ID}`),
      apiFetch(`/api/matches/${MATCH_ID}/balls?since=0`),
      apiFetch(`/api/matches/${MATCH_ID}/leaderboard`),
      apiFetch(`/api/matches/${MATCH_ID}/chat?limit=60`),
    ]);

    state.scorecard = matchRes.scorecard;
    state.summaries = matchRes.summaries || [];
    state.predictions = matchRes.predictions || [];
    state.balls = ballsRes.balls || [];
    state.lastSeq = Math.max(
      matchRes.scorecard?.lastSeq || 0,
      ballsRes.lastSeq || 0,
      ...state.balls.map((b) => b.seq)
    );
    state.leaderboard = lbRes.leaderboard || [];
    state.chatMessages = chatRes.messages || [];
    state.selectedInnings = state.scorecard?.currentInnings || 1;

    cacheScorecard(state.scorecard);
    el('offline-banner').classList.add('hidden');
    el('loading-state').classList.add('hidden');
    el('app-shell').classList.remove('hidden');

    renderAll();
    mountChat();
    mountAsk();
    connectWebSocket();
  } catch (err) {
    // Offline fallback: show cached scorecard if available!
    const cached = getCachedScorecard();
    if (cached?.scorecard) {
      state.scorecard = cached.scorecard;
      el('offline-banner').classList.remove('hidden');
      el('loading-state').classList.add('hidden');
      el('app-shell').classList.remove('hidden');
      setConnectionStatus('offline', 'OFFLINE');
      renderAll();
      mountChat();
      mountAsk();
      connectWebSocket();
      return;
    }

    el('loading-state').classList.add('hidden');
    el('error-message').textContent = err.message || 'Unable to connect to Krikbuzz Live.';
    el('error-state').classList.remove('hidden');
    setConnectionStatus('offline', 'OFFLINE');
  }
}

function connectWebSocket() {
  if (state.ws && (state.ws.readyState === WebSocket.OPEN || state.ws.readyState === WebSocket.CONNECTING)) {
    return;
  }
  clearTimeout(state.reconnectTimer);
  setConnectionStatus('syncing', 'SYNC');

  const proto = location.protocol === 'https:' ? 'wss:' : 'ws:';
  const wsUrl = `${proto}//${location.host}/ws?matchId=${encodeURIComponent(MATCH_ID)}&since=${state.lastSeq}`;
  const ws = new WebSocket(wsUrl);
  state.ws = ws;

  ws.onopen = () => {
    state.reconnectAttempts = 0;
    setConnectionStatus('syncing', 'SYNC');
  };

  ws.onmessage = (event) => {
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
      }
      if (!msg.replay) {
        state.highlightSeq = msg.ball.seq;
        flashEvent(msg.ball);
        if (msg.ball.isWicket && state.scorecard) {
          notifyWicket(msg.ball, state.scorecard);
        }
        // Clear highlight after animation
        setTimeout(() => {
          if (state.highlightSeq === msg.ball.seq) state.highlightSeq = null;
        }, 900);
        renderAll();
      }
    } else if (msg.type === 'sync_complete') {
      setConnectionStatus('live', 'LIVE');
      el('offline-banner').classList.add('hidden');
      if (msg.scorecard) {
        state.scorecard = msg.scorecard;
        cacheScorecard(msg.scorecard);
      }
      if (msg.replayed > 0) {
        showToast(`Caught up ${msg.replayed} missed ball${msg.replayed === 1 ? '' : 's'}!`, 'ok');
      }
      renderAll();
    } else if (msg.type === 'commentary') {
      const target = state.balls.find((b) => b.seq === msg.seq);
      if (target) {
        target.commentary = msg.commentary;
        target.commentarySource = msg.source;
        el('feed-container').innerHTML = renderFeed(state.balls, state.highlightSeq);
      }
    } else if (msg.type === 'chat') {
      if (!state.chatMessages.some((m) => m.id === msg.message.id)) {
        state.chatMessages.push(msg.message);
        if (state.chatMessages.length > 120) state.chatMessages.shift();
        refreshChatMessages();
      }
    } else if (msg.type === 'leaderboard') {
      state.leaderboard = msg.leaderboard || [];
      refreshUserPredictions().then(() => renderAll());
    } else if (msg.type === 'innings_summary') {
      if (!state.summaries.some((s) => s.innings === msg.summary.innings)) {
        state.summaries.push(msg.summary);
        renderAll();
        showToast(`AI Innings ${msg.summary.innings} summary ready!`, 'info');
      }
    } else if (msg.type === 'cycle_started') {
      state.summaries = [];
      state.predictions = [];
      state.scorecard = msg.scorecard;
      showToast('New live match started! Predictions are open for Over 1.', 'info');
      renderAll();
    } else if (msg.type === 'presence') {
      el('viewers-count').textContent = String(msg.viewers ?? 0);
      if (state.scorecard) state.scorecard.viewers = msg.viewers;
    } else if (msg.type === 'simulator_state') {
      if (state.scorecard) state.scorecard.simPaused = msg.paused;
      renderAll();
    }
  };

  ws.onclose = () => {
    setConnectionStatus('offline', 'RETRY');
    const delay = Math.min(10000, 1000 * Math.pow(1.5, state.reconnectAttempts++));
    state.reconnectTimer = setTimeout(connectWebSocket, delay);
  };

  ws.onerror = () => {
    ws.close();
  };
}

function bindEvents() {
  setupTabs('.panel-col .tabs', 'data-tab', 'pane');
  setupTabs('.side-col .tabs', 'data-stab', 'spane');

  el('retry-btn').addEventListener('click', hydrateInitialData);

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
      renderAll();
      showToast('Signed out.', 'info');
    } else {
      openAuthModal('login');
    }
  });

  el('auth-modal-close').addEventListener('click', closeAuthModal);
  el('auth-modal').addEventListener('click', (e) => {
    if (e.target === el('auth-modal')) closeAuthModal();
  });
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && !el('auth-modal').classList.contains('hidden')) {
      closeAuthModal();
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
      await refreshUserPredictions();
      mountChat();
      renderAll();
      showToast(`Welcome, ${res.user.name}!`, 'ok');
    } catch (err) {
      errBox.textContent = err.message;
      errBox.classList.remove('hidden');
    } finally {
      submitBtn.disabled = false;
    }
  });

  // Event delegation for dynamic buttons inside app-shell
  el('app-shell').addEventListener('click', async (e) => {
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
        const res = await apiFetch(`/api/matches/${MATCH_ID}/predictions`, {
          method: 'POST',
          body: { innings, over, bucket },
        });
        state.predictions.push(res.prediction);
        showToast(`Locked ${bucket} runs for Innings ${innings}, Over ${over}!`, 'ok');
        renderAll();
      } catch (err) {
        state.predictError = err.message;
        renderAll();
      }
      return;
    }

    const adminBtn = e.target.closest('[data-admin-action]');
    if (adminBtn) {
      const action = adminBtn.getAttribute('data-admin-action');
      adminBtn.disabled = true;
      try {
        if (action === 'pause' || action === 'resume' || action === 'next-over') {
          await apiFetch(`/api/matches/${MATCH_ID}/simulator`, {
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
          await apiFetch(`/api/matches/${MATCH_ID}/simulate`, {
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

  // Delegated form submissions for Chat and Ask
  el('app-shell').addEventListener('submit', async (e) => {
    if (e.target.id === 'chat-form') {
      e.preventDefault();
      if (!state.user) {
        openAuthModal('login');
        return;
      }
      const input = el('chat-input');
      const alertBox = el('chat-alert');
      const text = input.value.trim();
      if (!text) return;
      alertBox.classList.add('hidden');
      try {
        const res = await apiFetch(`/api/matches/${MATCH_ID}/chat`, {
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
            ? 'Blocked by AI moderation (422): '
            : err.status === 429
              ? 'Rate limit (429): '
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
    connectWebSocket();
  });
  window.addEventListener('offline', () => {
    el('offline-banner').classList.remove('hidden');
    setConnectionStatus('offline', 'OFFLINE');
  });
}

async function submitAskQuestion(question) {
  if (!question || state.isAsking) return;
  state.isAsking = true;
  refreshAskHistory();
  try {
    const res = await apiFetch(`/api/matches/${MATCH_ID}/ask`, {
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

// Register PWA Service Worker for offline scorecard support
if ('serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('/sw.js').catch(() => {});
  });
}

bindEvents();
hydrateInitialData();
