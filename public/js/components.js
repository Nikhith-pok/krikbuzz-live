import { isVoiceSupported } from './voice.js';
import {
  getFlag,
  getColor,
  WTC_TABLE,
  LEAGUE_TABLES,
  PLAYER_RANKINGS,
  UPCOMING_SCHEDULES,
  buildPlayerCareer,
} from './data.js';

export function escapeHtml(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function ballPillClass(badge, isWicket, extraType) {
  if (isWicket || (String(badge).includes('W') && !String(badge).includes('WD'))) return 'bp-wicket';
  if (badge === '6') return 'bp-six';
  if (badge === '4') return 'bp-four';
  if (extraType || String(badge).includes('WD') || String(badge).includes('NB') || String(badge).includes('B')) {
    return 'bp-extra';
  }
  if (badge === '0') return 'bp-dot';
  return '';
}

function formatTime(iso) {
  if (!iso) return '';
  try {
    return new Date(iso).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
  } catch {
    return '';
  }
}

export function renderTickerStrip(matches, activeMatchId) {
  if (!matches || matches.length === 0) return '';
  return matches
    .map((m) => {
      const sc = m.scorecard;
      const meta = m.meta || sc?.meta || {};
      const fA = meta.teamAFlag || getFlag(m.teamAShort);
      const fB = meta.teamBFlag || getFlag(m.teamBShort);
      const isActive = m.id === activeMatchId;
      const scoreText = sc ? `${sc.runs}/${sc.wickets} (${sc.overs})` : 'LIVE';
      return `
        <button class="ticker-chip ${isActive ? 'active' : ''}" data-select-match="${escapeHtml(m.id)}" type="button" title="${escapeHtml(m.title)}">
          <span class="ticker-format">${escapeHtml(m.format)}</span>
          <span class="ticker-teams">${fA} ${escapeHtml(m.teamAShort)} vs ${fB} ${escapeHtml(m.teamBShort)}</span>
          <span class="ticker-score">${escapeHtml(scoreText)}</span>
        </button>
      `;
    })
    .join('');
}

export function renderHubView({ matches, results, filter }) {
  const filters = [
    { key: 'all', label: '🌐 All Matches' },
    { key: 'men', label: "🏆 Men's Intl" },
    { key: 'women', label: "👑 Women's Intl" },
    { key: 'league', label: '🔥 T20 Leagues' },
    { key: 'classic', label: '🎯 ODI & Test' },
  ];

  const filtered = (matches || []).filter((m) => {
    const cat = m.meta?.category || 'men';
    if (filter === 'all') return true;
    if (filter === 'classic') return m.format === 'ODI' || m.format === 'WODI' || m.format === 'TEST';
    return cat === filter;
  });

  const cards =
    filtered.length === 0
      ? `<div class="card empty-state">No matches in this filter right now.</div>`
      : filtered
          .map((m) => {
            const sc = m.scorecard || {};
            const meta = m.meta || sc.meta || {};
            const fA = meta.teamAFlag || getFlag(m.teamAShort);
            const fB = meta.teamBFlag || getFlag(m.teamBShort);
            const inn1 = sc.innings?.[1];
            const inn2 = sc.innings?.[2];
            const scoreA = inn1 ? `${inn1.runs}/${inn1.wickets} <span>(${inn1.overs})</span>` : '—';
            const scoreB =
              inn2 && inn2.legalBalls > 0
                ? `${inn2.runs}/${inn2.wickets} <span>(${inn2.overs})</span>`
                : '<span>Yet to bat</span>';
            const statusText =
              sc.status === 'completed'
                ? `🎉 ${sc.result}`
                : sc.target !== null
                  ? `🎯 Need ${sc.runsNeeded} in ${sc.ballsRemaining} balls`
                  : `⚡ CRR ${Number(sc.runRate || 0).toFixed(2)} · ${sc.battingTeam} batting`;

            return `
              <button class="match-card" data-select-match="${escapeHtml(m.id)}" type="button">
                <div class="match-card-top">
                  <span class="match-series">${escapeHtml(meta.seriesLabel || m.title)}</span>
                  <span class="chip ${sc.status === 'completed' ? 'chip-gold' : 'chip-live'}">
                    ${sc.status === 'completed' ? 'FINAL' : `🔴 ${escapeHtml(m.format)}`}
                  </span>
                </div>

                <div class="match-teams-grid">
                  <div class="match-team-row">
                    <span class="match-team-name"><span class="team-flag-lg">${fA}</span>${escapeHtml(m.teamA)}</span>
                    <span class="match-team-score">${scoreA}</span>
                  </div>
                  <div class="match-team-row">
                    <span class="match-team-name"><span class="team-flag-lg">${fB}</span>${escapeHtml(m.teamB)}</span>
                    <span class="match-team-score">${scoreB}</span>
                  </div>
                </div>

                <div style="font-size:0.74rem;color:#94a3b8;">
                  🏟️ ${escapeHtml(m.venue)} · 👥 ${m.viewers ?? 0} fans
                </div>

                <div class="match-card-status">
                  <span>${escapeHtml(statusText)}</span>
                  <span class="match-card-cta">Open →</span>
                </div>
              </button>
            `;
          })
          .join('');

  const resultsHtml = (results || [])
    .slice(0, 6)
    .map(
      (r) => `
      <div class="result-card">
        <div style="display:flex;justify-content:space-between;align-items:center;font-size:0.72rem;color:#94a3b8;">
          <span class="chip">${escapeHtml(r.format)}</span>
          <span>${formatTime(r.finishedAt)}</span>
        </div>
        <div><strong>${r.teamAFlag} ${escapeHtml(r.teamAShort)}</strong> ${escapeHtml(r.scoreA)}</div>
        <div><strong>${r.teamBFlag} ${escapeHtml(r.teamBShort)}</strong> ${escapeHtml(r.scoreB)}</div>
        <div class="result-win">🏆 ${escapeHtml(r.result)}</div>
      </div>
    `
    )
    .join('');

  return `
    <div class="hub-hero">
      <div>
        <h1>🏏 Krikbuzz Live Match Centre</h1>
        <p>Pick any live match below for ball-by-ball AI commentary, win probability, full scorecard, predictions &amp; chat.</p>
      </div>
      <div class="hero-meta-badges">
        <span class="chip chip-live">🔴 ${matches.length} Live Now</span>
        <span class="chip chip-ai">🤖 AI Powered</span>
      </div>
    </div>

    <div class="filter-bar" role="tablist" aria-label="Filter matches">
      ${filters
        .map(
          (f) => `
          <button class="filter-chip ${filter === f.key ? 'active' : ''}" data-hub-filter="${f.key}" type="button">
            ${f.label}
          </button>
        `
        )
        .join('')}
    </div>

    <div class="match-grid">${cards}</div>

    ${
      resultsHtml
        ? `
      <div class="section-subhead" style="margin-top:8px;">🏁 Recent Completed Results</div>
      <div class="results-grid">${resultsHtml}</div>
    `
        : ''
    }
  `;
}

export function renderScoreboard(sc) {
  if (!sc) return '';
  const meta = sc.meta || {};
  const activeInn = sc.innings?.[sc.currentInnings] || {};
  const inn1 = sc.innings?.[1];
  const fBat = sc.battingTeam === sc.teamA ? meta.teamAFlag || getFlag(sc.teamAShort) : meta.teamBFlag || getFlag(sc.teamBShort);
  const fBowl = sc.bowlingTeam === sc.teamA ? meta.teamAFlag || getFlag(sc.teamAShort) : meta.teamBFlag || getFlag(sc.teamBShort);

  const striker = activeInn.batting?.find((b) => b.name === activeInn.currentStriker);
  const nonStriker = activeInn.batting?.find((b) => b.name === activeInn.currentNonStriker);
  const bowler = activeInn.bowling?.find((b) => b.name === activeInn.currentBowler);

  const chaseBanner =
    sc.status === 'completed'
      ? `<div class="result-bar">🎉 ${escapeHtml(sc.result || 'Match Completed')}</div>`
      : sc.target !== null
        ? `<div class="chase-bar tabular">🎯 Target ${sc.target} · ${fBat} ${escapeHtml(sc.battingTeam)} need <strong>${sc.runsNeeded}</strong> runs in <strong>${sc.ballsRemaining}</strong> balls (RRR ${Number(sc.requiredRunRate || 0).toFixed(2)})</div>`
        : '';

  const recent = (sc.recentBalls || [])
    .slice(-12)
    .map(
      (b) =>
        `<span class="ball-pill ${ballPillClass(b.badge, b.isWicket, b.extraType)}" title="Over ${b.over - 1}.${b.ballInOver} (seq #${b.seq})">${escapeHtml(b.badge)}</span>`
    )
    .join('');

  return `
    <div class="hero-meta">
      <div>
        <strong>${escapeHtml(meta.seriesLabel || sc.title)}</strong> · 🏟️ ${escapeHtml(sc.venue)}
      </div>
      <div class="hero-meta-badges">
        <span class="chip ${sc.status === 'completed' ? 'chip-gold' : 'chip-live'}">
          ${sc.status === 'completed' ? '🏁 FINAL' : `🔴 INN ${sc.currentInnings}`}
        </span>
        <span class="chip tabular" title="Current replay sequence number">seq #${sc.lastSeq}</span>
        ${sc.simPaused ? '<span class="chip chip-gold">⏸️ PAUSED</span>' : ''}
      </div>
    </div>

    <div class="hero-main">
      <div class="score-block">
        <div>
          <div class="team-label">
            ${fBat} ${escapeHtml(sc.battingTeam)} vs ${fBowl} ${escapeHtml(sc.bowlingTeam)}
            ${sc.currentInnings === 2 && inn1 ? ` · 1st: ${inn1.runs}/${inn1.wickets} (${inn1.overs})` : ''}
          </div>
          <div class="big-score tabular" aria-live="polite">
            ${sc.runs}/${sc.wickets}<span class="overs-inline">(${escapeHtml(sc.overs)} ov)</span>
          </div>
        </div>
        <div class="rate-strip tabular">
          <div class="rate-item"><span>⚡ CRR</span><strong>${Number(sc.runRate || 0).toFixed(2)}</strong></div>
          <div class="rate-item"><span>🤝 P'ship</span><strong>${activeInn.partnership?.runs || 0}(${activeInn.partnership?.balls || 0})</strong></div>
          <div class="rate-item"><span>💥 4s/6s</span><strong>${activeInn.totalFours || 0}/${activeInn.totalSixes || 0}</strong></div>
        </div>
      </div>

      ${chaseBanner}

      <div class="hero-players">
        <div class="player-line">
          <span class="player-name">
            🏏 ${striker ? `<button class="player-link-btn" data-player-name="${escapeHtml(striker.name)}" data-player-team="${escapeHtml(sc.battingTeam)}" data-player-short="${escapeHtml(sc.battingTeam === sc.teamA ? sc.teamAShort : sc.teamBShort)}">${escapeHtml(striker.name)}</button> <span class="striker-star" aria-label="on strike">*</span>` : '—'}
          </span>
          <span class="player-stat tabular">${striker ? `${striker.runs} (${striker.balls}) · SR ${striker.strikeRate.toFixed(0)}` : ''}</span>
        </div>
        <div class="player-line">
          <span class="player-name">
            🏏 ${nonStriker && nonStriker.name !== striker?.name ? `<button class="player-link-btn" data-player-name="${escapeHtml(nonStriker.name)}" data-player-team="${escapeHtml(sc.battingTeam)}" data-player-short="${escapeHtml(sc.battingTeam === sc.teamA ? sc.teamAShort : sc.teamBShort)}">${escapeHtml(nonStriker.name)}</button>` : '—'}
          </span>
          <span class="player-stat tabular">${nonStriker && nonStriker.name !== striker?.name ? `${nonStriker.runs} (${nonStriker.balls}) · SR ${nonStriker.strikeRate.toFixed(0)}` : ''}</span>
        </div>
        <div class="player-line">
          <span class="player-name">
            ⚾ ${bowler ? `<button class="player-link-btn" data-player-name="${escapeHtml(bowler.name)}" data-player-team="${escapeHtml(sc.bowlingTeam)}" data-player-short="${escapeHtml(sc.bowlingTeam === sc.teamA ? sc.teamAShort : sc.teamBShort)}">${escapeHtml(bowler.name)}</button>` : '—'}
          </span>
          <span class="player-stat tabular">${bowler ? `${bowler.wickets}/${bowler.runsConceded} (${bowler.overs}) · E ${bowler.economy.toFixed(1)}` : ''}</span>
        </div>
      </div>

      <div class="recent-balls-wrap">
        <span class="recent-label">Over Tape</span>
        <div class="ball-pills">${recent || '<span class="feed-comm-pending">Waiting for first ball...</span>'}</div>
      </div>
    </div>
  `;
}

export function renderWinProb(sc) {
  if (!sc || !sc.winProb) return '';
  const meta = sc.meta || {};
  const fA = meta.teamAFlag || getFlag(sc.teamAShort);
  const fB = meta.teamBFlag || getFlag(sc.teamBShort);
  const cA = meta.teamAColor || getColor(sc.teamAShort);
  const cB = meta.teamBColor || getColor(sc.teamBShort);
  return `
    <div class="winprob-labels tabular">
      <span>${fA} ${escapeHtml(sc.teamAShort)} <strong>${sc.winProb.teamA}%</strong></span>
      <span style="color:#94a3b8;font-size:0.72rem;text-transform:uppercase;">Win Probability</span>
      <span><strong>${sc.winProb.teamB}%</strong> ${escapeHtml(sc.teamBShort)} ${fB}</span>
    </div>
    <div class="winprob-track" role="img" aria-label="Win probability: ${sc.teamA} ${sc.winProb.teamA}% vs ${sc.teamB} ${sc.winProb.teamB}%">
      <div class="winprob-a" style="width:${sc.winProb.teamA}%;background:${cA};"></div>
      <div class="winprob-b" style="width:${sc.winProb.teamB}%;background:${cB};"></div>
    </div>
  `;
}

export function renderConditionsCard(sc, xiOpen) {
  const meta = sc?.meta;
  if (!meta) return '';
  const { toss, venue, teamAXI = [], teamBXI = [], teamAFlag, teamBFlag } = meta;
  const w = venue.weather;

  const renderXIList = (list, teamName, teamShort) =>
    list
      .map(
        (p) => `
        <button class="player-chip-btn" data-player-name="${escapeHtml(p.name)}" data-player-team="${escapeHtml(teamName)}" data-player-short="${escapeHtml(teamShort)}" type="button">
          <span>${escapeHtml(p.name)}${p.isCaptain ? ' (C)' : ''}${p.isWicketKeeper ? ' 🧤' : ''}</span>
          <span class="role-tag role-${p.role}">${p.role}</span>
        </button>
      `
      )
      .join('');

  return `
    <div class="conditions-card">
      <div class="toss-strip">
        🪙 <strong>Toss:</strong> ${toss.winnerFlag} ${escapeHtml(toss.summary)}
      </div>

      <div class="cond-grid">
        <div class="cond-box">
          <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;">
            <strong>🏟️ ${escapeHtml(venue.name)}</strong>
            <span class="chip chip-live">${venue.fillPercent}% full</span>
          </div>
          <div style="color:#94a3b8;font-size:0.74rem;margin-top:2px;">${escapeHtml(venue.city)}</div>
          <div style="display:flex;justify-content:space-between;margin-top:6px;font-size:0.75rem;" class="tabular">
            <span style="color:#94a3b8;">👥 Crowd Attendance</span>
            <strong>${venue.attendance.toLocaleString('en-IN')} / ${venue.capacity.toLocaleString('en-IN')}</strong>
          </div>
          <div class="att-bar"><div class="att-fill" style="width:${venue.fillPercent}%;"></div></div>
        </div>

        <div class="cond-box">
          <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;">
            <strong>${w.emoji} ${escapeHtml(w.condition)} · ${w.tempC}°C</strong>
            <span style="color:#94a3b8;font-size:0.72rem;" class="tabular">💧 ${w.humidity}% · 💨 ${w.windKmh} km/h</span>
          </div>
          <div style="color:#cbd5e1;font-size:0.76rem;margin-top:6px;">
            <strong>🌱 Pitch:</strong> ${escapeHtml(venue.pitch)}
          </div>
        </div>
      </div>

      <div>
        <button class="xi-toggle" id="xi-toggle-btn" type="button" aria-expanded="${xiOpen ? 'true' : 'false'}">
          <span>👥 Playing XIs (${teamAFlag} ${escapeHtml(sc.teamAShort)} &amp; ${teamBFlag} ${escapeHtml(sc.teamBShort)}) — Tap any player for stats</span>
          <span>${xiOpen ? '▲ Hide' : '▼ Show'}</span>
        </button>
        ${
          xiOpen
            ? `
          <div class="xi-grid">
            <div class="xi-team-card">
              <div class="xi-team-title">${teamAFlag} ${escapeHtml(sc.teamA)} XI</div>
              <div class="xi-list">${renderXIList(teamAXI, sc.teamA, sc.teamAShort)}</div>
            </div>
            <div class="xi-team-card">
              <div class="xi-team-title">${teamBFlag} ${escapeHtml(sc.teamB)} XI</div>
              <div class="xi-list">${renderXIList(teamBXI, sc.teamB, sc.teamBShort)}</div>
            </div>
          </div>
        `
            : ''
        }
      </div>
    </div>
  `;
}

export function renderInningsSummaries(summaries) {
  if (!summaries || summaries.length === 0) return '';
  return summaries
    .map(
      (s) => `
      <div class="summary-card">
        <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap;">
          <span class="chip chip-ai">🤖 AI Innings ${s.innings} Summary</span>
          <span class="feed-seq">${escapeHtml(s.source)}</span>
        </div>
        <h3>✨ Innings ${s.innings} Highlights</h3>
        <p>${escapeHtml(s.summary)}</p>
        <ul class="highlight-list">
          ${(s.highlights || []).map((h) => `<li>${escapeHtml(h)}</li>`).join('')}
        </ul>
      </div>
    `
    )
    .join('');
}

export function renderAdminPanel(paused) {
  return `
    <div>
      <strong style="color:#fcd34d;font-size:0.84rem;">🛠️ Admin Controls</strong>
      <span style="color:#94a3b8;font-size:0.78rem;margin-left:6px;">Role-verified server endpoints</span>
    </div>
    <div class="admin-btns">
      <button class="btn btn-sm" data-admin-action="ball">⚾ Ball</button>
      <button class="btn btn-sm btn-primary" data-admin-action="four">4️⃣ +4</button>
      <button class="btn btn-sm btn-amber" data-admin-action="six">6️⃣ +6</button>
      <button class="btn btn-sm btn-danger" data-admin-action="wicket">🚨 Wicket</button>
      <button class="btn btn-sm" data-admin-action="next-over">⏭️ Next Over</button>
      <button class="btn btn-sm" data-admin-action="${paused ? 'resume' : 'pause'}">${paused ? '▶️ Resume' : '⏸️ Pause'}</button>
    </div>
  `;
}

export function renderFeed(balls, highlightSeq) {
  if (!balls || balls.length === 0) {
    return `<div class="empty-state">🏏 No deliveries recorded yet. The live feed updates automatically as balls are bowled.</div>`;
  }
  const latestFirst = [...balls].sort((a, b) => b.seq - a.seq).slice(0, 60);
  return latestFirst
    .map((b) => {
      const overText = `${b.over - 1}.${b.ballInOver}`;
      const isNew = b.seq === highlightSeq;
      const emoji = b.isWicket ? '🚨 ' : b.runs === 6 ? '🔥 ' : b.runs === 4 ? '💥 ' : '';
      return `
        <article class="feed-item ${isNew ? 'new-ball' : ''}" data-seq="${b.seq}">
          <div class="feed-badge-col">
            <span class="ball-pill ${ballPillClass(b.label, b.isWicket, b.extraType)}">${escapeHtml(b.label)}</span>
            <span class="feed-over tabular">${overText}</span>
          </div>
          <div>
            <div class="feed-title">
              <span>${emoji}${escapeHtml(b.bowler)} to ${escapeHtml(b.batsman)}</span>
              <span class="feed-seq tabular">Inn ${b.innings} · #${b.seq}</span>
            </div>
            <p class="feed-comm ${b.commentary ? '' : 'feed-comm-pending'}">
              ${b.commentary ? escapeHtml(b.commentary) : '🤖 Generating AI commentary...'}
            </p>
          </div>
        </article>
      `;
    })
    .join('');
}

function renderOverChartSvg(oversSummary) {
  if (!oversSummary || oversSummary.length === 0) {
    return `<div class="empty-state" style="padding:14px;">Over chart appears once the first over starts.</div>`;
  }
  const maxRuns = Math.max(12, ...oversSummary.map((o) => o.runs));
  const width = 420;
  const height = 132;
  const padX = 24;
  const padTop = 18;
  const padBot = 24;
  const chartW = width - padX * 2;
  const chartH = height - padTop - padBot;
  const slotW = chartW / Math.max(oversSummary.length, 6);
  const barW = Math.min(34, slotW * 0.65);

  const bars = oversSummary
    .map((o, i) => {
      const barH = Math.max(4, (o.runs / maxRuns) * chartH);
      const x = padX + i * slotW + (slotW - barW) / 2;
      const y = padTop + chartH - barH;
      const fill = o.runs >= 11 ? '#f59e0b' : o.runs >= 6 ? '#10b981' : '#3b82f6';
      return `
        <g>
          <rect x="${x.toFixed(1)}" y="${y.toFixed(1)}" width="${barW.toFixed(1)}" height="${barH.toFixed(1)}" rx="4" fill="${fill}" opacity="${o.complete ? '0.95' : '0.55'}"/>
          <text x="${(x + barW / 2).toFixed(1)}" y="${(y - 4).toFixed(1)}" text-anchor="middle" fill="#cbd5e1" font-size="10" font-weight="700">${o.runs}</text>
          ${o.wickets > 0 ? `<circle cx="${(x + barW / 2).toFixed(1)}" cy="${(padTop + 4).toFixed(1)}" r="4" fill="#ef4444"/>` : ''}
          <text x="${(x + barW / 2).toFixed(1)}" y="${height - 8}" text-anchor="middle" fill="#94a3b8" font-size="10">Ov ${o.over}</text>
        </g>
      `;
    })
    .join('');

  return `
    <svg class="over-chart" viewBox="0 0 ${width} ${height}" role="img" aria-label="Runs scored per over chart">
      <line x1="${padX}" y1="${padTop + chartH}" x2="${width - padX}" y2="${padTop + chartH}" stroke="rgba(148,163,184,0.25)"/>
      ${bars}
    </svg>
  `;
}

function renderWormChartSvg(sc) {
  const w1 = sc?.innings?.[1]?.worm || [];
  const w2 = sc?.innings?.[2]?.worm || [];
  if (w1.length === 0) return '';
  const maxOver = Math.max(sc.oversPerInnings || 10, ...w1.map((p) => p.over), ...w2.map((p) => p.over));
  const maxRuns = Math.max(20, ...w1.map((p) => p.runs), ...w2.map((p) => p.runs));
  const width = 420;
  const height = 132;
  const padL = 28;
  const padR = 14;
  const padT = 14;
  const padB = 24;
  const cw = width - padL - padR;
  const ch = height - padT - padB;
  const toX = (ov) => padL + (ov / maxOver) * cw;
  const toY = (r) => padT + ch - (r / maxRuns) * ch;
  const mkPath = (arr) =>
    ['M', toX(0).toFixed(1), toY(0).toFixed(1), ...arr.flatMap((p) => ['L', toX(p.over).toFixed(1), toY(p.runs).toFixed(1)])].join(' ');
  const c1 = sc.meta?.teamAColor || '#38bdf8';
  const c2 = sc.meta?.teamBColor || '#facc15';
  return `
    <svg class="over-chart" viewBox="0 0 ${width} ${height}" role="img" aria-label="Cumulative worm comparison chart">
      <line x1="${padL}" y1="${padT + ch}" x2="${width - padR}" y2="${padT + ch}" stroke="rgba(148,163,184,0.25)"/>
      <line x1="${padL}" y1="${padT}" x2="${padL}" y2="${padT + ch}" stroke="rgba(148,163,184,0.25)"/>
      <text x="4" y="${padT + 8}" fill="#64748b" font-size="9">${maxRuns}</text>
      <text x="8" y="${padT + ch}" fill="#64748b" font-size="9">0</text>
      <path d="${mkPath(w1)}" fill="none" stroke="${c1}" stroke-width="2.6" stroke-linecap="round"/>
      ${w2.length > 0 ? `<path d="${mkPath(w2)}" fill="none" stroke="${c2}" stroke-width="2.6" stroke-linecap="round" stroke-dasharray="4 2"/>` : ''}
      <text x="${padL + 4}" y="${height - 7}" fill="${c1}" font-size="9" font-weight="700">● ${escapeHtml(sc.teamAShort)}</text>
      ${w2.length > 0 ? `<text x="${padL + 58}" y="${height - 7}" fill="${c2}" font-size="9" font-weight="700">● ${escapeHtml(sc.teamBShort)}</text>` : ''}
      <text x="${width - padR}" y="${height - 7}" text-anchor="end" fill="#64748b" font-size="9">${maxOver} overs</text>
    </svg>
  `;
}

export function renderScorecardTab(sc, selectedInnings) {
  if (!sc) return '';
  const innNum = selectedInnings === 2 && sc.innings[2]?.batting?.length > 0 ? 2 : 1;
  const inn = sc.innings[innNum];
  const meta = sc.meta || {};
  const batShort = inn.battingTeam === sc.teamA ? sc.teamAShort : sc.teamBShort;
  const bowlShort = inn.bowlingTeam === sc.teamA ? sc.teamAShort : sc.teamBShort;
  const f1 = meta.teamAFlag || getFlag(sc.teamAShort);
  const f2 = meta.teamBFlag || getFlag(sc.teamBShort);

  const battingRows =
    inn.batting.length === 0
      ? `<tr><td colspan="6" style="color:#94a3b8;text-align:center;">No batting entries yet.</td></tr>`
      : inn.batting
          .map(
            (b) => `
          <tr>
            <td>
              <button class="player-link-btn" data-player-name="${escapeHtml(b.name)}" data-player-team="${escapeHtml(inn.battingTeam)}" data-player-short="${escapeHtml(batShort)}">${escapeHtml(b.name)}${!b.isOut && b.name === inn.currentStriker ? ' *' : ''}</button>
              <span class="dismissal-text">${escapeHtml(b.isOut ? b.dismissal : 'not out')}</span>
            </td>
            <td class="num"><strong>${b.runs}</strong></td>
            <td class="num">${b.balls}</td>
            <td class="num">${b.fours}</td>
            <td class="num">${b.sixes}</td>
            <td class="num">${b.strikeRate.toFixed(1)}</td>
          </tr>
        `
          )
          .join('');

  const bowlingRows =
    inn.bowling.length === 0
      ? `<tr><td colspan="6" style="color:#94a3b8;text-align:center;">No bowling entries yet.</td></tr>`
      : inn.bowling
          .map(
            (bw) => `
          <tr>
            <td>
              <button class="player-link-btn" data-player-name="${escapeHtml(bw.name)}" data-player-team="${escapeHtml(inn.bowlingTeam)}" data-player-short="${escapeHtml(bowlShort)}">${escapeHtml(bw.name)}</button>
            </td>
            <td class="num">${escapeHtml(bw.overs)}</td>
            <td class="num">${bw.maidens}</td>
            <td class="num">${bw.runsConceded}</td>
            <td class="num"><strong>${bw.wickets}</strong></td>
            <td class="num">${bw.economy.toFixed(2)}</td>
          </tr>
        `
          )
          .join('');

  const fowText =
    inn.fallOfWickets.length > 0
      ? inn.fallOfWickets
          .map((w) => `${w.wicket}-${w.runs} (${escapeHtml(w.batter)}, ${w.overFormatted})`)
          .join(' · ')
      : 'None yet';

  return `
    <div class="innings-switch">
      <button class="btn btn-sm ${innNum === 1 ? 'btn-primary' : ''}" data-inn-switch="1">
        ${f1} ${escapeHtml(sc.innings[1].battingTeam)} (${sc.innings[1].runs}/${sc.innings[1].wickets})
      </button>
      <button class="btn btn-sm ${innNum === 2 ? 'btn-primary' : ''}" data-inn-switch="2" ${sc.innings[2].batting.length === 0 ? 'disabled' : ''}>
        ${f2} ${escapeHtml(sc.innings[2].battingTeam)} (${sc.innings[2].runs}/${sc.innings[2].wickets})
      </button>
    </div>

    <div class="section-subhead">📊 Runs per Over</div>
    ${renderOverChartSvg(inn.oversSummary)}

    <div class="section-subhead">📈 Cumulative Worm Comparison</div>
    ${renderWormChartSvg(sc)}

    <div class="section-subhead">🏏 Batting · ${getFlag(batShort)} ${escapeHtml(inn.battingTeam)}</div>
    <div class="table-wrap">
      <table>
        <thead>
          <tr><th>Batter</th><th class="num">R</th><th class="num">B</th><th class="num">4s</th><th class="num">6s</th><th class="num">SR</th></tr>
        </thead>
        <tbody>${battingRows}</tbody>
      </table>
      <div style="font-size:0.78rem;color:#94a3b8;margin-top:6px;">
        <strong>Extras:</strong> ${inn.extras.total} (wd ${inn.extras.wides}, nb ${inn.extras.noballs}, b ${inn.extras.byes}, lb ${inn.extras.legbyes})
      </div>
    </div>

    <div class="section-subhead">⚾ Bowling · ${getFlag(bowlShort)} ${escapeHtml(inn.bowlingTeam)}</div>
    <div class="table-wrap">
      <table>
        <thead>
          <tr><th>Bowler</th><th class="num">O</th><th class="num">M</th><th class="num">R</th><th class="num">W</th><th class="num">ECON</th></tr>
        </thead>
        <tbody>${bowlingRows}</tbody>
      </table>
    </div>

    <div class="section-subhead">🚨 Fall of Wickets</div>
    <div style="font-size:0.82rem;color:#cbd5e1;">${fowText}</div>
  `;
}

export function renderPredictAndLeaderboard({ scorecard, user, predictions, leaderboard, predictError }) {
  const nextInn = scorecard?.nextPredictInnings;
  const nextOver = scorecard?.nextPredictOver;
  const alreadyPredicted =
    nextInn && nextOver
      ? predictions.find((p) => p.innings === nextInn && p.over === nextOver)
      : null;

  const canPredict = Boolean(user && nextInn && nextOver && !alreadyPredicted);

  const predictCard = `
    <div class="card">
      <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap;">
        <h3 style="margin:0;font-size:1rem;">🎯 Predict Next Over Runs</h3>
        ${nextOver ? `<span class="chip chip-live">Inn ${nextInn} · Ov ${nextOver} OPEN</span>` : '<span class="chip chip-gold">Locked</span>'}
      </div>
      <p style="margin:6px 0 0;color:#94a3b8;font-size:0.82rem;">
        Locks when Over ${nextOver || '-'} starts. Exact = <strong style="color:#34d399;">10 pts</strong>, adjacent = <strong style="color:#fbbf24;">3 pts</strong>.
      </p>

      ${predictError ? `<div class="inline-alert" style="margin-top:8px;">${escapeHtml(predictError)}</div>` : ''}

      <div class="bucket-grid">
        ${['0-5', '6-10', '11+']
          .map(
            (b) => `
            <button
              type="button"
              class="bucket-btn ${alreadyPredicted?.bucket === b ? 'selected' : ''}"
              data-predict-bucket="${b}"
              data-predict-innings="${nextInn || ''}"
              data-predict-over="${nextOver || ''}"
              ${canPredict ? '' : 'disabled'}
            >
              <strong>${b}</strong>
              <span>${b === '0-5' ? '🧊 Tight over' : b === '6-10' ? '⚡ Steady over' : '🔥 Big over'}</span>
            </button>
          `
          )
          .join('')}
      </div>

      ${
        !user
          ? `<button class="btn btn-primary btn-sm btn-block" data-open-auth="true">Sign in to lock your prediction</button>`
          : alreadyPredicted
            ? `<div style="font-size:0.82rem;color:#34d399;font-weight:600;">✅ Locked: <strong>${escapeHtml(alreadyPredicted.bucket)}</strong> runs for Inn ${nextInn}, Ov ${nextOver}.</div>`
            : nextOver
              ? `<div style="font-size:0.78rem;color:#94a3b8;">Tap a bucket above to lock one prediction for Over ${nextOver}.</div>`
              : `<div style="font-size:0.78rem;color:#94a3b8;">Waiting for the next match cycle to open predictions.</div>`
      }

      ${
        predictions.length > 0
          ? `
        <div class="section-subhead" style="margin-top:14px;">Your Picks</div>
        <div class="pred-list">
          ${[...predictions]
            .reverse()
            .slice(0, 6)
            .map(
              (p) => `
              <div class="pred-row tabular">
                <span>Inn ${p.innings}, Ov ${p.over} · Pick <strong>${escapeHtml(p.bucket)}</strong></span>
                <span>
                  ${
                    p.scoredAt
                      ? `<span class="pts-${p.points}">${p.points} pts</span> <span style="color:#64748b;">(${p.actualRuns} runs · ${escapeHtml(p.actualBucket)})</span>`
                      : '<span style="color:#fbbf24;">⏳ Pending</span>'
                  }
                </span>
              </div>
            `
            )
            .join('')}
        </div>
      `
          : ''
      }
    </div>
  `;

  const lbRows =
    !leaderboard || leaderboard.length === 0
      ? `<tr><td colspan="4" style="text-align:center;color:#94a3b8;">No scored predictions yet.</td></tr>`
      : leaderboard
          .map(
            (r) => `
          <tr style="${user && user.id === r.userId ? 'background:rgba(16,185,129,0.10);' : ''}">
            <td class="num" style="text-align:left;width:36px;"><strong>${r.rank === 1 ? '🥇' : r.rank === 2 ? '🥈' : r.rank === 3 ? '🥉' : `#${r.rank}`}</strong></td>
            <td><strong>${escapeHtml(r.name)}</strong>${user && user.id === r.userId ? ' <span class="chip chip-live">YOU</span>' : ''}</td>
            <td class="num">${r.correct}/${r.scoredPredictions}</td>
            <td class="num"><strong style="color:#fbbf24;">${r.points}</strong></td>
          </tr>
        `
          )
          .join('');

  const leaderboardCard = `
    <div class="card">
      <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:8px;">
        <h3 style="margin:0;font-size:1rem;">🏆 Live Leaderboard</h3>
        <span class="chip chip-gold">Auto-scored</span>
      </div>
      <div class="table-wrap" style="margin-bottom:0;">
        <table>
          <thead>
            <tr><th>Rank</th><th>Fan</th><th class="num">Exact</th><th class="num">Pts</th></tr>
          </thead>
          <tbody>${lbRows}</tbody>
        </table>
      </div>
    </div>
  `;

  return predictCard + leaderboardCard;
}

export function renderChatShell(user) {
  return `
    <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:8px;">
      <strong style="font-size:0.9rem;">💬 Live Fan Chat</strong>
      <span class="chip chip-ai">🛡️ AI Mod · 5/10s</span>
    </div>
    <div id="chat-alert" class="inline-alert hidden" role="alert"></div>
    <div id="chat-messages" class="messages-scroll" role="log" aria-live="polite" aria-label="Fan chat messages"></div>
    ${
      user
        ? `
      <form id="chat-form" class="composer">
        <input id="chat-input" type="text" maxlength="500" placeholder="React to the match as ${escapeHtml(user.name)}..." aria-label="Chat message">
        <button id="chat-send" class="btn btn-primary btn-sm" type="submit">Send</button>
      </form>
    `
        : `
      <div class="chat-signin-bar">
        <span>Sign in to post in live chat</span>
        <div style="display:flex;gap:6px;">
          <button class="btn btn-primary btn-sm" type="button" data-quick-fan="true">⚡ 1-Click Fan</button>
          <button class="btn btn-sm" type="button" data-open-auth="true">Sign In</button>
        </div>
      </div>
    `
    }
    <div class="helper-line">5 messages per 10s. Abusive language is blocked by AI moderation (HTTP 422).</div>
  `;
}

export function renderChatMessages(messages) {
  if (!messages || messages.length === 0) {
    return `<div class="empty-state">💬 No messages yet. Start the fan banter!</div>`;
  }
  return messages
    .map(
      (m) => `
      <div class="chat-msg ${m.role === 'admin' ? 'chat-msg-admin' : ''}">
        <div class="chat-meta">
          <span class="chat-author">
            ${escapeHtml(m.userName)}
            ${m.role === 'admin' ? '<span class="chip chip-gold" style="padding:0 5px;font-size:0.64rem;">ADMIN</span>' : ''}
          </span>
          <span>${formatTime(m.createdAt)}</span>
        </div>
        <div class="chat-text">${escapeHtml(m.text)}</div>
      </div>
    `
    )
    .join('');
}

export function renderAskShell() {
  const voiceBtn = isVoiceSupported()
    ? `<button id="voice-ask-btn" class="icon-btn" type="button" aria-label="Ask with voice" title="Voice input">🎤</button>`
    : '';
  return `
    <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:8px;">
      <strong style="font-size:0.9rem;">🤖 Ask the Match</strong>
      <span class="chip chip-ai">✅ Grounded DB</span>
    </div>
    <div class="quick-qs">
      <button class="quick-q-btn" data-quick-q="Who is the top scorer?">🏆 Top scorer?</button>
      <button class="quick-q-btn" data-quick-q="Who is the leading wicket taker?">🎯 Best bowler?</button>
      <button class="quick-q-btn" data-quick-q="What is the current score and run rate?">⚡ Score &amp; RR?</button>
      <button class="quick-q-btn" data-quick-q="How many extras so far?">Extras?</button>
      <button class="quick-q-btn" data-quick-q="What is the weather tomorrow?">🛡️ Test refusal</button>
    </div>
    <div id="ask-history" class="messages-scroll" role="log" aria-live="polite" aria-label="Ask the match conversation"></div>
    <form id="ask-form" class="composer">
      ${voiceBtn}
      <input id="ask-input" type="text" maxlength="400" placeholder="Ask about scores, batters, bowlers..." aria-label="Ask a question about the match">
      <button id="ask-send" class="btn btn-primary btn-sm" type="submit">Ask</button>
    </form>
    <div class="helper-line">Every number is verified against persisted SQLite ball data — never invents stats.</div>
  `;
}

export function renderAskHistory(history, isAsking) {
  if (!history || history.length === 0) {
    return `<div class="empty-state">🤖 Ask any stat from this match — or tap a quick prompt above!</div>`;
  }
  const items = history
    .map(
      (item) => `
      <div class="qa-item">
        <div class="qa-q">${escapeHtml(item.question)}</div>
        <div class="qa-a ${item.refused ? 'qa-a-refused' : ''}">
          <div>${escapeHtml(item.answer)}</div>
          <div class="qa-badges">
            <span class="chip ${item.refused ? 'chip-gold' : 'chip-ai'}">${item.refused ? '🛡️ Refusal guardrail' : '✅ Verified fact'}</span>
            <span class="chip">${escapeHtml(item.source || 'verified')}</span>
          </div>
        </div>
      </div>
    `
    )
    .join('');
  return items + (isAsking ? `<div class="qa-a" style="color:#94a3b8;font-style:italic;">🔍 Verifying against match DB...</div>` : '');
}

export function renderPlayerModal({ name, teamName, teamShort, scorecard }) {
  const xi = [...(scorecard?.meta?.teamAXI || []), ...(scorecard?.meta?.teamBXI || [])];
  const profile = xi.find((p) => p.name === name) || {};
  const career = buildPlayerCareer(name, teamName, teamShort, profile);

  // Also extract live stats from the current match!
  const allBat = [...(scorecard?.innings?.[1]?.batting || []), ...(scorecard?.innings?.[2]?.batting || [])];
  const allBowl = [...(scorecard?.innings?.[1]?.bowling || []), ...(scorecard?.innings?.[2]?.bowling || [])];
  const liveBat = allBat.find((b) => b.name === name);
  const liveBowl = allBowl.find((b) => b.name === name);

  return `
    <div class="modal-header">
      <h2 id="player-modal-title">${career.flag} Player Profile</h2>
      <button id="player-modal-close" class="icon-btn" type="button" aria-label="Close player profile">&times;</button>
    </div>
    <div class="player-hero">
      <div class="jersey-avatar" style="background:${career.color};">
        <span>#${career.jersey}</span>
        <small>${escapeHtml(teamShort)}</small>
      </div>
      <div>
        <div style="font-size:1.2rem;font-weight:900;">${escapeHtml(career.name)}${career.isCaptain ? ' (C)' : ''}</div>
        <div style="color:#94a3b8;font-size:0.84rem;">${escapeHtml(teamName)} · <span class="role-tag role-${career.role}">${career.role}</span></div>
        <div style="color:#cbd5e1;font-size:0.78rem;margin-top:4px;">🏏 ${escapeHtml(career.batStyle)} · ⚾ ${escapeHtml(career.bowlStyle)}</div>
      </div>
    </div>

    ${
      liveBat || liveBowl
        ? `
      <div class="section-subhead">🔴 This Match (Live)</div>
      <div class="stat-tiles">
        ${liveBat ? `<div class="stat-tile"><strong>${liveBat.runs} (${liveBat.balls})</strong><span>Runs (Balls)</span></div><div class="stat-tile"><strong>${liveBat.fours}/${liveBat.sixes}</strong><span>4s / 6s</span></div><div class="stat-tile"><strong>${liveBat.strikeRate.toFixed(1)}</strong><span>Strike Rate</span></div>` : ''}
        ${liveBowl ? `<div class="stat-tile"><strong>${liveBowl.wickets}/${liveBowl.runsConceded}</strong><span>Figures</span></div><div class="stat-tile"><strong>${escapeHtml(liveBowl.overs)}</strong><span>Overs</span></div><div class="stat-tile"><strong>${liveBowl.economy.toFixed(2)}</strong><span>Economy</span></div>` : ''}
      </div>
    `
        : ''
    }

    <div class="section-subhead">📈 T20 Career Snapshot (Demo Baseline)</div>
    <div class="stat-tiles">
      <div class="stat-tile"><strong>${career.matches}</strong><span>Matches</span></div>
      <div class="stat-tile"><strong>${career.runs}</strong><span>Runs</span></div>
      <div class="stat-tile"><strong>${career.avg}</strong><span>Average</span></div>
      <div class="stat-tile"><strong>${career.sr}</strong><span>Strike Rate</span></div>
      <div class="stat-tile"><strong>${escapeHtml(career.hs)}</strong><span>High Score</span></div>
      <div class="stat-tile"><strong>${career.wickets}</strong><span>Wickets</span></div>
    </div>

    <div class="section-subhead">🔥 Recent 5 Innings Form</div>
    <div class="form-strip">
      ${career.form
        .map(
          (f) => `
          <div class="form-pill-box tabular">
            <div style="color:#94a3b8;font-size:0.66rem;">vs ${escapeHtml(f.opp)}</div>
            <strong>${f.runs}r</strong>
            ${f.wkts > 0 ? `<div style="color:#34d399;font-size:0.68rem;">${f.wkts}w</div>` : `<div style="color:#64748b;font-size:0.68rem;">—</div>`}
          </div>
        `
        )
        .join('')}
    </div>
  `;
}

export function renderRankingsView({ tableKey, rGender, rFormat, rCat }) {
  const tableTabs = [
    { key: 'wtc', label: '🏏 WTC Test' },
    { key: 'ipl', label: '🔥 TATA IPL' },
    { key: 'bbl', label: '🦘 BBL' },
    { key: 'sa20', label: '🇿🇦 SA20' },
    { key: 'wpl', label: '👑 WPL' },
  ];

  let tableHtml = '';
  if (tableKey === 'wtc') {
    tableHtml = `
      <div class="card">
        <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:8px;margin-bottom:8px;">
          <h3 style="margin:0;">🏏 ICC World Test Championship Standings</h3>
          <span class="chip chip-ai">Top 2 reach Final</span>
        </div>
        <div class="table-wrap" style="margin-bottom:0;">
          <table>
            <thead>
              <tr><th>#</th><th>Team</th><th class="num">M</th><th class="num">W</th><th class="num">L</th><th class="num">PTS</th><th class="num">PCT</th><th>Form</th></tr>
            </thead>
            <tbody>
              ${WTC_TABLE.map(
                (r) => `
                <tr style="${r.rank <= 2 ? 'background:rgba(16,185,129,0.08);' : ''}">
                  <td><strong>${r.rank}</strong></td>
                  <td><strong>${getFlag(r.short)} ${escapeHtml(r.team)}</strong></td>
                  <td class="num">${r.m}</td>
                  <td class="num">${r.w}</td>
                  <td class="num">${r.l}</td>
                  <td class="num">${r.pts}</td>
                  <td class="num"><strong style="color:#34d399;">${r.pct.toFixed(2)}%</strong></td>
                  <td><div class="form-dots">${r.form.map((f) => `<span class="fd fd-${f}">${f}</span>`).join('')}</div></td>
                </tr>
              `
              ).join('')}
            </tbody>
          </table>
        </div>
      </div>
    `;
  } else {
    const tbl = LEAGUE_TABLES[tableKey] || LEAGUE_TABLES.ipl;
    tableHtml = `
      <div class="card">
        <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:8px;margin-bottom:8px;">
          <h3 style="margin:0;">${tbl.title}</h3>
          <span class="chip chip-gold">${escapeHtml(tbl.subtitle)}</span>
        </div>
        <div class="table-wrap" style="margin-bottom:0;">
          <table>
            <thead>
              <tr><th>#</th><th>Team</th><th class="num">M</th><th class="num">W</th><th class="num">L</th><th class="num">NRR</th><th class="num">PTS</th><th>Form</th></tr>
            </thead>
            <tbody>
              ${tbl.rows
                .map(
                  (r) => `
                <tr style="${r.rank <= tbl.qualifyTop ? 'background:rgba(16,185,129,0.08);' : ''}">
                  <td><strong>${r.rank}</strong></td>
                  <td><strong>${getFlag(r.short)} ${escapeHtml(r.team)}</strong></td>
                  <td class="num">${r.m}</td>
                  <td class="num">${r.w}</td>
                  <td class="num">${r.l}</td>
                  <td class="num">${escapeHtml(r.nrr)}</td>
                  <td class="num"><strong style="color:#fbbf24;">${r.pts}</strong></td>
                  <td><div class="form-dots">${r.form.map((f) => `<span class="fd fd-${f}">${f}</span>`).join('')}</div></td>
                </tr>
              `
                )
                .join('')}
            </tbody>
          </table>
        </div>
      </div>
    `;
  }

  const list = PLAYER_RANKINGS[rGender]?.[rFormat]?.[rCat] || [];

  return `
    <div class="hub-hero">
      <div>
        <h1>📊 Points Tables &amp; ICC Rankings</h1>
        <p>Track WTC, TATA IPL, BBL, SA20, WPL standings alongside Men's &amp; Women's player rankings.</p>
      </div>
    </div>

    <div class="filter-bar">
      ${tableTabs
        .map((t) => `<button class="filter-chip ${tableKey === t.key ? 'active' : ''}" data-table-key="${t.key}" type="button">${t.label}</button>`)
        .join('')}
    </div>

    ${tableHtml}

    <div class="card" style="margin-top:16px;">
      <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:10px;margin-bottom:12px;">
        <h3 style="margin:0;">🏅 ICC Player Rankings</h3>
        <div style="display:flex;flex-wrap:wrap;gap:6px;">
          <button class="filter-chip ${rGender === 'men' ? 'active' : ''}" data-rgender="men">Men</button>
          <button class="filter-chip ${rGender === 'women' ? 'active' : ''}" data-rgender="women">Women</button>
          <button class="filter-chip ${rFormat === 't20i' ? 'active' : ''}" data-rformat="t20i">T20I</button>
          <button class="filter-chip ${rFormat === 'odi' ? 'active' : ''}" data-rformat="odi">ODI</button>
          <button class="filter-chip ${rFormat === 'test' ? 'active' : ''}" data-rformat="test">Test</button>
        </div>
      </div>

      <div class="filter-bar" style="margin-bottom:10px;">
        <button class="filter-chip ${rCat === 'batting' ? 'active' : ''}" data-rcat="batting">🏏 Batting</button>
        <button class="filter-chip ${rCat === 'bowling' ? 'active' : ''}" data-rcat="bowling">⚾ Bowling</button>
        <button class="filter-chip ${rCat === 'allrounder' ? 'active' : ''}" data-rcat="allrounder">🌟 All-Rounder</button>
      </div>

      <div class="table-wrap" style="margin-bottom:0;">
        <table>
          <thead>
            <tr><th>Rank</th><th>Player</th><th>Team</th><th class="num">Rating</th><th class="num">Move</th></tr>
          </thead>
          <tbody>
            ${list
              .map(
                (p) => `
              <tr>
                <td><strong>${p.rank === 1 ? '🥇 1' : p.rank === 2 ? '🥈 2' : p.rank === 3 ? '🥉 3' : p.rank}</strong></td>
                <td><strong>${escapeHtml(p.name)}</strong></td>
                <td>${getFlag(p.short)} ${escapeHtml(p.team)}</td>
                <td class="num"><strong style="color:#38bdf8;">${p.rating}</strong></td>
                <td class="num">${p.delta > 0 ? `<span class="delta-up">▲ ${p.delta}</span>` : p.delta < 0 ? `<span class="delta-down">▼ ${Math.abs(p.delta)}</span>` : '<span class="delta-flat">—</span>'}</td>
              </tr>
            `
              )
              .join('')}
          </tbody>
        </table>
      </div>
    </div>
  `;
}

export function renderSchedulesView({ filter, reminders }) {
  const filters = [
    { key: 'all', label: '🌐 All Upcoming' },
    { key: 'men', label: "🏆 Men's Intl" },
    { key: 'women', label: "👑 Women's Intl" },
    { key: 'league', label: '🔥 T20 Leagues' },
    { key: 'classic', label: '🎯 ODI & Test' },
  ];

  const list = UPCOMING_SCHEDULES.filter((s) => filter === 'all' || s.category === filter);

  const cards =
    list.length === 0
      ? `<div class="card empty-state">No upcoming fixtures in this category.</div>`
      : list
          .map((s) => {
            const reminded = Boolean(reminders[s.id]);
            return `
            <article class="schedule-card">
              <div class="schedule-top">
                <span class="schedule-date">📅 ${escapeHtml(s.dateLabel)}</span>
                <span class="chip chip-ai">${escapeHtml(s.format)}</span>
              </div>
              <div style="font-size:0.78rem;color:#c4b5fd;font-weight:600;">${escapeHtml(s.series)}</div>
              <div class="schedule-teams">
                <span>${getFlag(s.teamAShort)} ${escapeHtml(s.teamAShort)}</span>
                <span class="schedule-vs">VS</span>
                <span>${escapeHtml(s.teamBShort)} ${getFlag(s.teamBShort)}</span>
              </div>
              <div style="font-size:0.78rem;color:#ddd6fe;">
                ${escapeHtml(s.teamA)} vs ${escapeHtml(s.teamB)}
              </div>
              <div class="schedule-foot">
                <span>🏟️ ${escapeHtml(s.venue)}</span>
                <button class="btn btn-sm ${reminded ? 'btn-primary' : ''}" data-remind-id="${escapeHtml(s.id)}" type="button">
                  ${reminded ? '✅ Reminded' : '🔔 Remind'}
                </button>
              </div>
            </article>
          `;
          })
          .join('');

  return `
    <div class="hub-hero">
      <div>
        <h1>📅 Upcoming Cricket Schedule</h1>
        <p>International tours, Women's series, TATA IPL, BBL &amp; SA20 fixtures in IST — tap Remind to save alerts.</p>
      </div>
      <div class="hero-meta-badges">
        <span class="chip chip-ai">🗓️ ${UPCOMING_SCHEDULES.length} Fixtures</span>
      </div>
    </div>

    <div class="filter-bar" role="tablist" aria-label="Filter schedules">
      ${filters
        .map(
          (f) => `<button class="filter-chip ${filter === f.key ? 'active' : ''}" data-sch-filter="${f.key}" type="button">${f.label}</button>`
        )
        .join('')}
    </div>

    <div class="schedule-grid">${cards}</div>
  `;
}
