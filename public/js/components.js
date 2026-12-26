import { isVoiceSupported } from './voice.js';

export function escapeHtml(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function ballPillClass(badge, isWicket, extraType) {
  if (isWicket || String(badge).includes('W') && !String(badge).includes('WD')) return 'bp-wicket';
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

export function renderScoreboard(sc) {
  if (!sc) return '';
  const activeInn = sc.innings?.[sc.currentInnings] || {};
  const inn1 = sc.innings?.[1];

  const striker = activeInn.batting?.find((b) => b.name === activeInn.currentStriker);
  const nonStriker = activeInn.batting?.find((b) => b.name === activeInn.currentNonStriker);
  const bowler = activeInn.bowling?.find((b) => b.name === activeInn.currentBowler);

  const chaseBanner =
    sc.status === 'completed'
      ? `<div class="result-bar">${escapeHtml(sc.result || 'Match Completed')}</div>`
      : sc.target !== null
        ? `<div class="chase-bar tabular">Target ${sc.target} · ${escapeHtml(sc.battingTeam)} need ${sc.runsNeeded} runs in ${sc.ballsRemaining} balls (RRR ${Number(sc.requiredRunRate || 0).toFixed(2)})</div>`
        : inn1 && sc.currentInnings === 1
          ? ''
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
        <strong>${escapeHtml(sc.title)}</strong> · ${escapeHtml(sc.venue)}
      </div>
      <div class="hero-meta-badges">
        <span class="chip ${sc.status === 'completed' ? 'chip-gold' : 'chip-live'}">
          ${sc.status === 'completed' ? 'FINAL' : `INN ${sc.currentInnings}`}
        </span>
        <span class="chip tabular" title="Current replay sequence number">seq #${sc.lastSeq}</span>
        ${sc.simPaused ? '<span class="chip chip-gold">PAUSED</span>' : ''}
      </div>
    </div>

    <div class="hero-main">
      <div class="score-block">
        <div>
          <div class="team-label">${escapeHtml(sc.battingTeam)} vs ${escapeHtml(sc.bowlingTeam)}${sc.currentInnings === 2 && inn1 ? ` · 1st: ${inn1.runs}/${inn1.wickets} (${inn1.overs})` : ''}</div>
          <div class="big-score tabular" aria-live="polite">
            ${sc.runs}/${sc.wickets}<span class="overs-inline">(${escapeHtml(sc.overs)} ov)</span>
          </div>
        </div>
        <div class="rate-strip tabular">
          <div class="rate-item"><span>CRR</span><strong>${Number(sc.runRate || 0).toFixed(2)}</strong></div>
          <div class="rate-item"><span>P'ship</span><strong>${activeInn.partnership?.runs || 0}(${activeInn.partnership?.balls || 0})</strong></div>
          <div class="rate-item"><span>4s/6s</span><strong>${activeInn.totalFours || 0}/${activeInn.totalSixes || 0}</strong></div>
        </div>
      </div>

      ${chaseBanner}

      <div class="hero-players">
        <div class="player-line">
          <span class="player-name">${striker ? `${escapeHtml(striker.name)} <span class="striker-star" aria-label="on strike">*</span>` : '—'}</span>
          <span class="player-stat tabular">${striker ? `${striker.runs} (${striker.balls}) · SR ${striker.strikeRate.toFixed(0)}` : ''}</span>
        </div>
        <div class="player-line">
          <span class="player-name">${nonStriker && nonStriker.name !== striker?.name ? escapeHtml(nonStriker.name) : '—'}</span>
          <span class="player-stat tabular">${nonStriker && nonStriker.name !== striker?.name ? `${nonStriker.runs} (${nonStriker.balls}) · SR ${nonStriker.strikeRate.toFixed(0)}` : ''}</span>
        </div>
        <div class="player-line">
          <span class="player-name">⚾ ${bowler ? escapeHtml(bowler.name) : '—'}</span>
          <span class="player-stat tabular">${bowler ? `${bowler.wickets}/${bowler.runsConceded} (${bowler.overs}) · E ${bowler.economy.toFixed(1)}` : ''}</span>
        </div>
      </div>

      <div class="recent-balls-wrap">
        <span class="recent-label">Recent</span>
        <div class="ball-pills">${recent || '<span class="feed-comm-pending">Waiting for first ball...</span>'}</div>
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
          <span class="chip chip-ai">AI Innings ${s.innings} Summary</span>
          <span class="feed-seq">${escapeHtml(s.source)}</span>
        </div>
        <h3>Innings ${s.innings} Highlights</h3>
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
      <strong style="color:#fcd34d;font-size:0.84rem;">Admin Controls</strong>
      <span style="color:#94a3b8;font-size:0.78rem;margin-left:6px;">Role-verified server endpoints</span>
    </div>
    <div class="admin-btns">
      <button class="btn btn-sm" data-admin-action="ball">Simulate Ball</button>
      <button class="btn btn-sm btn-primary" data-admin-action="four">+4</button>
      <button class="btn btn-sm btn-amber" data-admin-action="six">+6</button>
      <button class="btn btn-sm btn-danger" data-admin-action="wicket">Wicket</button>
      <button class="btn btn-sm" data-admin-action="next-over">Next Over</button>
      <button class="btn btn-sm" data-admin-action="${paused ? 'resume' : 'pause'}">${paused ? 'Resume Auto' : 'Pause Auto'}</button>
    </div>
  `;
}

export function renderFeed(balls, highlightSeq) {
  if (!balls || balls.length === 0) {
    return `<div class="empty-state">No deliveries recorded yet. The live feed will update automatically as balls are bowled.</div>`;
  }
  const latestFirst = [...balls].sort((a, b) => b.seq - a.seq).slice(0, 60);
  return latestFirst
    .map((b) => {
      const overText = `${b.over - 1}.${b.ballInOver}`;
      const isNew = b.seq === highlightSeq;
      return `
        <article class="feed-item ${isNew ? 'new-ball' : ''}" data-seq="${b.seq}">
          <div class="feed-badge-col">
            <span class="ball-pill ${ballPillClass(b.label, b.isWicket, b.extraType)}">${escapeHtml(b.label)}</span>
            <span class="feed-over tabular">${overText}</span>
          </div>
          <div>
            <div class="feed-title">
              <span>${escapeHtml(b.bowler)} to ${escapeHtml(b.batsman)}</span>
              <span class="feed-seq tabular">Inn ${b.innings} · #${b.seq}</span>
            </div>
            <p class="feed-comm ${b.commentary ? '' : 'feed-comm-pending'}">
              ${b.commentary ? escapeHtml(b.commentary) : 'Generating AI commentary...'}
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

export function renderScorecardTab(sc, selectedInnings) {
  if (!sc) return '';
  const innNum = selectedInnings === 2 && sc.innings[2]?.batting?.length > 0 ? 2 : 1;
  const inn = sc.innings[innNum];

  const battingRows =
    inn.batting.length === 0
      ? `<tr><td colspan="6" style="color:#94a3b8;text-align:center;">No batting entries yet.</td></tr>`
      : inn.batting
          .map(
            (b) => `
          <tr>
            <td>
              <strong>${escapeHtml(b.name)}${!b.isOut && b.name === inn.currentStriker ? ' *' : ''}</strong>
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
            <td><strong>${escapeHtml(bw.name)}</strong></td>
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
        ${escapeHtml(sc.innings[1].battingTeam)} (${sc.innings[1].runs}/${sc.innings[1].wickets})
      </button>
      <button class="btn btn-sm ${innNum === 2 ? 'btn-primary' : ''}" data-inn-switch="2" ${sc.innings[2].batting.length === 0 ? 'disabled' : ''}>
        ${escapeHtml(sc.innings[2].battingTeam)} (${sc.innings[2].runs}/${sc.innings[2].wickets})
      </button>
    </div>

    <div class="section-subhead">Runs per Over</div>
    ${renderOverChartSvg(inn.oversSummary)}

    <div class="section-subhead">Batting · ${escapeHtml(inn.battingTeam)}</div>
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

    <div class="section-subhead">Bowling · ${escapeHtml(inn.bowlingTeam)}</div>
    <div class="table-wrap">
      <table>
        <thead>
          <tr><th>Bowler</th><th class="num">O</th><th class="num">M</th><th class="num">R</th><th class="num">W</th><th class="num">ECON</th></tr>
        </thead>
        <tbody>${bowlingRows}</tbody>
      </table>
    </div>

    <div class="section-subhead">Fall of Wickets</div>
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
        <h3 style="margin:0;font-size:1rem;">Predict Next Over Runs</h3>
        ${nextOver ? `<span class="chip chip-live">Innings ${nextInn} · Over ${nextOver} OPEN</span>` : '<span class="chip chip-gold">Locked</span>'}
      </div>
      <p style="margin:6px 0 0;color:#94a3b8;font-size:0.82rem;">
        Locks as soon as Over ${nextOver || '-'} starts. Exact bucket = <strong style="color:#34d399;">10 pts</strong>, adjacent bucket = <strong style="color:#fbbf24;">3 pts</strong>.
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
              <span>${b === '0-5' ? 'Tight over' : b === '6-10' ? 'Steady over' : 'Big over'}</span>
            </button>
          `
          )
          .join('')}
      </div>

      ${
        !user
          ? `<button class="btn btn-primary btn-sm btn-block" data-open-auth="true">Sign in to lock your prediction</button>`
          : alreadyPredicted
            ? `<div style="font-size:0.82rem;color:#34d399;font-weight:600;">Locked in: <strong>${escapeHtml(alreadyPredicted.bucket)}</strong> runs for Innings ${nextInn}, Over ${nextOver}. Scored automatically when the over ends!</div>`
            : nextOver
              ? `<div style="font-size:0.78rem;color:#94a3b8;">Tap a bucket above to lock one prediction for Over ${nextOver}.</div>`
              : `<div style="font-size:0.78rem;color:#94a3b8;">Waiting for the next match cycle to open predictions.</div>`
      }

      ${
        predictions.length > 0
          ? `
        <div class="section-subhead" style="margin-top:14px;">Your Picks (Current Cycle)</div>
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
                      : '<span style="color:#fbbf24;">Pending</span>'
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
      ? `<tr><td colspan="4" style="text-align:center;color:#94a3b8;">No scored predictions yet. Be the first on the board!</td></tr>`
      : leaderboard
          .map(
            (r) => `
          <tr style="${user && user.id === r.userId ? 'background:rgba(16,185,129,0.10);' : ''}">
            <td class="num" style="text-align:left;width:36px;"><strong>#${r.rank}</strong></td>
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
        <h3 style="margin:0;font-size:1rem;">Live Leaderboard</h3>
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
      <strong style="font-size:0.9rem;">Live Fan Chat</strong>
      <span class="chip chip-ai">AI Moderated · 5/10s</span>
    </div>
    <div id="chat-alert" class="inline-alert hidden" role="alert"></div>
    <div id="chat-messages" class="messages-scroll" role="log" aria-live="polite" aria-label="Fan chat messages"></div>
    <form id="chat-form" class="composer">
      <input id="chat-input" type="text" maxlength="500" placeholder="${user ? 'Say something about the match...' : 'Sign in to join fan chat...'}" ${user ? '' : 'disabled'} aria-label="Chat message">
      <button id="chat-send" class="btn btn-primary btn-sm" type="submit" ${user ? '' : 'data-open-auth="true"'}>
        ${user ? 'Send' : 'Sign In'}
      </button>
    </form>
    <div class="helper-line">Rate limit: 5 messages per 10s. Abusive messages are blocked by AI moderation (HTTP 422).</div>
  `;
}

export function renderChatMessages(messages) {
  if (!messages || messages.length === 0) {
    return `<div class="empty-state">No chat messages yet. Kick off the conversation!</div>`;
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
    ? `<button id="voice-ask-btn" class="icon-btn" type="button" aria-label="Ask with voice" title="Voice input for Ask the Match">🎤</button>`
    : '';
  return `
    <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:8px;">
      <strong style="font-size:0.9rem;">Ask the Match</strong>
      <span class="chip chip-ai">Strictly Grounded</span>
    </div>
    <div class="quick-qs">
      <button class="quick-q-btn" data-quick-q="Who is the top scorer?">Top scorer?</button>
      <button class="quick-q-btn" data-quick-q="Who is the leading wicket taker?">Best bowler?</button>
      <button class="quick-q-btn" data-quick-q="What is the current score and run rate?">Score &amp; RR?</button>
      <button class="quick-q-btn" data-quick-q="How many extras so far?">Extras?</button>
      <button class="quick-q-btn" data-quick-q="What is the weather tomorrow?">Test refusal</button>
    </div>
    <div id="ask-history" class="messages-scroll" role="log" aria-live="polite" aria-label="Ask the match conversation"></div>
    <form id="ask-form" class="composer">
      ${voiceBtn}
      <input id="ask-input" type="text" maxlength="400" placeholder="Ask about scores, batters, bowlers..." aria-label="Ask a question about the match">
      <button id="ask-send" class="btn btn-primary btn-sm" type="submit">Ask</button>
    </form>
    <div class="helper-line">Every answer is verified against stored ball-by-ball SQLite data — never invents stats.</div>
  `;
}

export function renderAskHistory(history, isAsking) {
  if (!history || history.length === 0) {
    return `<div class="empty-state">Ask any stat from this match — or tap a quick question above. Try asking about weather to see the grounding guardrail refuse!</div>`;
  }
  const items = history
    .map(
      (item) => `
      <div class="qa-item">
        <div class="qa-q">${escapeHtml(item.question)}</div>
        <div class="qa-a ${item.refused ? 'qa-a-refused' : ''}">
          <div>${escapeHtml(item.answer)}</div>
          <div class="qa-badges">
            <span class="chip ${item.refused ? 'chip-gold' : 'chip-ai'}">${item.refused ? 'Guardrail refusal' : 'Grounded in DB'}</span>
            <span class="chip">${escapeHtml(item.source || 'verified')}</span>
          </div>
        </div>
      </div>
    `
    )
    .join('');
  return items + (isAsking ? `<div class="qa-a" style="color:#94a3b8;font-style:italic;">Verifying against match facts...</div>` : '');
}
