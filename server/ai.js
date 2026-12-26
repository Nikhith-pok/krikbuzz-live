'use strict';

const config = require('./config');
const { buildFactsSheet } = require('./cricket');

// Fast, high-precision safety filter for abuse/hate/harassment/threats
const ABUSIVE_PATTERNS = [
  /\b(f[u*@!a]ck\w*|motherf\w+|mf|stfu|shithead|bullshit|sh[!1*]t\w*|b[!1*]tch\w*|bastard|asshole|dickhead|cunt|slut|whore)\b/i,
  /\b(idiot|moron|stupid|dumbass|retard|loser|trash\s+player|scum|vermin|filth)\b/i,
  /\b(kill\s+(your\s*self|him|her|them|you)|kys|die\s+in\s+a\s+fire|i\s+will\s+kill|bomb\s+the|shoot\s+you|murder)\b/i,
  /\b(chutiya|madarchod|behenchod|bhenchod|bhosdike|gaandu|harami|kamina|mc\s+bc|randi|lodu|laude)\b/i,
  /\b(nigger|faggot|kike|spic|chink|paki|go\s+back\s+to\s+your\s+country)\b/i,
  /(https?:\/\/[^\s]*(spam|scam|free-money|crypto-giveaway|bet365|1xbet))/i,
];

function localModerationCheck(text) {
  const normalized = text.toLowerCase().replace(/[\u200B-\u200D\uFEFF]/g, '');
  // Collapse simple leetspeak evasion
  const deLeet = normalized
    .replace(/@/g, 'a')
    .replace(/0/g, 'o')
    .replace(/1/g, 'i')
    .replace(/3/g, 'e')
    .replace(/\$/g, 's');

  for (const re of ABUSIVE_PATTERNS) {
    if (re.test(normalized) || re.test(deLeet)) {
      return {
        allowed: false,
        category: 'abuse',
        reason: 'Message blocked by AI moderation: abusive, hateful, or harassing language is not allowed.',
        source: 'local-guardrail',
      };
    }
  }
  if (/(.)\1{14,}/.test(text)) {
    return {
      allowed: false,
      category: 'spam',
      reason: 'Message blocked by AI moderation: excessive repeated characters detected.',
      source: 'local-guardrail',
    };
  }
  return { allowed: true, category: 'clean', reason: null, source: 'local-guardrail' };
}

async function callGemini(prompt, { systemInstruction = '', temperature = 0.2, maxOutputTokens = 260, timeoutMs = 4500 } = {}) {
  if (!config.geminiApiKey) return null;
  const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(config.geminiModel)}:generateContent?key=${encodeURIComponent(config.geminiApiKey)}`;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const body = {
      contents: [{ role: 'user', parts: [{ text: prompt }] }],
      generationConfig: {
        temperature,
        maxOutputTokens,
      },
    };
    if (systemInstruction) {
      body.systemInstruction = { parts: [{ text: systemInstruction }] };
    }
    const res = await fetch(endpoint, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
      signal: controller.signal,
    });
    if (!res.ok) return null;
    const data = await res.json();
    const text = data?.candidates?.[0]?.content?.parts?.[0]?.text;
    return typeof text === 'string' && text.trim() ? text.trim() : null;
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

/**
 * M5: AI moderation (blocks abuse with HTTP 422 before storing or broadcasting).
 */
async function moderateChatMessage(text) {
  const local = localModerationCheck(text);
  if (!local.allowed) return local;

  if (config.geminiApiKey) {
    const raw = await callGemini(
      `Classify this live cricket fan chat message for moderation. Reply ONLY with compact JSON: {"allowed":true|false,"category":"clean|abuse|hate|harassment|threat|spam","reason":"short explanation"}.\n\nMessage: ${JSON.stringify(text)}`,
      {
        systemInstruction:
          'You are a strict live sports chat moderator. Allow normal passionate cricket banter (e.g., "what a shot", "bad bowling", "dropped catch!"). Block slurs, profanity, harassment, threats, hate speech, personal attacks, or spam.',
        temperature: 0,
        maxOutputTokens: 100,
        timeoutMs: 3000,
      }
    );
    if (raw) {
      try {
        const cleaned = raw.replace(/^```json\s*/i, '').replace(/```$/i, '').trim();
        const parsed = JSON.parse(cleaned);
        if (parsed && parsed.allowed === false) {
          return {
            allowed: false,
            category: parsed.category || 'abuse',
            reason:
              parsed.reason ||
              'Message blocked by AI moderation for violating community guidelines.',
            source: 'gemini',
          };
        }
        if (parsed && parsed.allowed === true) {
          return { allowed: true, category: 'clean', reason: null, source: 'gemini' };
        }
      } catch {
        // Fall through to local result if JSON parsing fails
      }
    }
  }

  return local;
}

/**
 * Deterministic one-line commentary generated strictly from ball data only.
 */
function deterministicCommentary(ball, scorecard) {
  const overLabel = `${ball.over - 1}.${Math.max(1, ball.ballInOver)}`;
  const score = `${scorecard.battingTeam} ${scorecard.runs}/${scorecard.wickets}`;
  if (ball.isWicket) {
    const how =
      ball.wicketType === 'caught' && ball.fielder
        ? `caught by ${ball.fielder}`
        : ball.wicketType === 'run out'
          ? `run out${ball.fielder ? ` (${ball.fielder})` : ''}`
          : ball.wicketType || 'bowled';
    return `${overLabel} OUT! ${ball.dismissedBatter || ball.batsman} is ${how} off ${ball.bowler} — ${score}.`;
  }
  if (ball.extraType === 'wide') {
    return `${overLabel} Wide ball from ${ball.bowler}, ${ball.extraRuns} extra run${ball.extraRuns === 1 ? '' : 's'} to ${scorecard.battingTeam} (${score}).`;
  }
  if (ball.extraType === 'noball') {
    const extraInfo = ball.runs > 0 ? ` and ${ball.runs} off the bat` : '';
    return `${overLabel} No-ball from ${ball.bowler}${extraInfo}! ${ball.totalRuns} added (${score}).`;
  }
  if (ball.extraType === 'bye' || ball.extraType === 'legbye') {
    const label = ball.extraType === 'legbye' ? 'leg-bye' : 'bye';
    return `${overLabel} ${ball.extraRuns} ${label}${ball.extraRuns === 1 ? '' : 's'} taken against ${ball.bowler} (${score}).`;
  }
  if (ball.runs === 6) {
    return `${overLabel} SIX! ${ball.batsman} launches ${ball.bowler} over the ropes for 6 (${score}).`;
  }
  if (ball.runs === 4) {
    return `${overLabel} FOUR! ${ball.batsman} finds the fence off ${ball.bowler} (${score}).`;
  }
  if (ball.runs === 0) {
    return `${overLabel} Dot ball from ${ball.bowler} to ${ball.batsman}, no run (${score}).`;
  }
  return `${overLabel} ${ball.batsman} takes ${ball.runs} run${ball.runs === 1 ? '' : 's'} off ${ball.bowler} (${score}).`;
}

/**
 * M6a: One line of AI commentary for every ball, generated from ball data only.
 */
async function generateBallCommentary(ball, scorecard) {
  if (config.geminiApiKey) {
    const facts = {
      over: ball.over,
      ballInOver: ball.ballInOver,
      batsman: ball.batsman,
      bowler: ball.bowler,
      runs: ball.runs,
      extraType: ball.extraType,
      extraRuns: ball.extraRuns,
      totalRuns: ball.totalRuns,
      isWicket: Boolean(ball.isWicket),
      wicketType: ball.wicketType,
      dismissedBatter: ball.dismissedBatter,
      fielder: ball.fielder,
      battingTeam: scorecard.battingTeam,
      scoreAfterBall: `${scorecard.runs}/${scorecard.wickets}`,
      oversAfterBall: scorecard.overs,
    };
    const line = await callGemini(
      `Write ONE punchy broadcast commentary sentence (max 24 words) using ONLY the facts in this JSON. Do NOT mention shot types, speeds, stadium weather, or numbers not in the JSON.\n${JSON.stringify(facts)}`,
      {
        systemInstruction:
          'You are a crisp cricket commentator. Output exactly one sentence. Never invent any fact, player, speed, pitch detail, or statistic absent from the JSON.',
        temperature: 0.35,
        maxOutputTokens: 70,
        timeoutMs: 3500,
      }
    );
    if (line) {
      const cleaned = line.replace(/\s+/g, ' ').replace(/^["']|["']$/g, '').trim();
      if (cleaned && verifyNumbersGrounded(cleaned, facts).ok) {
        return { text: cleaned, source: 'gemini' };
      }
    }
  }
  return { text: deterministicCommentary(ball, scorecard), source: 'deterministic-grounded' };
}

/**
 * Collects every numeric literal present in a nested facts object so we can
 * mathematically reject hallucinated stats from an LLM response.
 */
function collectAllowedNumbers(obj, set = new Set()) {
  if (obj === null || obj === undefined) return set;
  if (typeof obj === 'number' && Number.isFinite(obj)) {
    set.add(String(obj));
    set.add(String(Math.round(obj)));
    set.add(obj.toFixed(1));
    set.add(obj.toFixed(2));
    return set;
  }
  if (typeof obj === 'string') {
    const matches = obj.match(/\d+(?:\.\d+)?/g);
    if (matches) {
      for (const m of matches) {
        set.add(m);
        const n = Number(m);
        if (Number.isFinite(n)) {
          set.add(String(n));
          set.add(n.toFixed(1));
          set.add(n.toFixed(2));
        }
      }
    }
    return set;
  }
  if (Array.isArray(obj)) {
    for (const item of obj) collectAllowedNumbers(item, set);
    return set;
  }
  if (typeof obj === 'object') {
    for (const value of Object.values(obj)) collectAllowedNumbers(value, set);
  }
  return set;
}

function verifyNumbersGrounded(text, facts) {
  const allowed = collectAllowedNumbers(facts);
  // Allow structural cricket constants (0,1,2,3,4,6,10,1st,2nd)
  for (const base of ['0', '1', '2', '3', '4', '6']) allowed.add(base);

  const tokens = text.match(/\b\d+(?:\.\d+)?\b/g) || [];
  const ungrounded = [];
  for (const tok of tokens) {
    const numVal = Number(tok);
    if (
      !allowed.has(tok) &&
      !allowed.has(String(numVal)) &&
      !allowed.has(numVal.toFixed(2)) &&
      !allowed.has(numVal.toFixed(1))
    ) {
      ungrounded.push(tok);
    }
  }
  return { ok: ungrounded.length === 0, ungrounded };
}

function normalizeName(s) {
  return String(s || '').toLowerCase().replace(/[^a-z0-9\s]/g, '').trim();
}

function findPlayerMatch(questionNorm, list) {
  for (const p of list) {
    const full = normalizeName(p.name);
    if (full && questionNorm.includes(full)) return p;
    const parts = full.split(/\s+/).filter((t) => t.length >= 4);
    for (const part of parts) {
      if (new RegExp(`\\b${part}\\b`).test(questionNorm)) return p;
    }
  }
  return null;
}

const UNANSWERABLE_PATTERNS = [
  /\b(weather|rain|temperature|humidity|wind|forecast|cloud)\b/i,
  /\b(career|odi|test\s+match|lifetime|history|all[\s-]time|world\s+cup\s+(winner|final|20\d\d)|last\s+year|next\s+(match|week|month|year)|ipl\s+20\d\d)\b/i,
  /\b(salary|net\s+worth|wife|girlfriend|age|birthday|height|born|coach|umpire|ticket|crowd\s+size|attendance|sponsor|broadcast|channel)\b/i,
  /\b(who\s+will\s+win|predict\s+the\s+winner|bet|odds|stock|bitcoin|president|prime\s+minister|capital\s+of|recipe|poem|joke|code)\b/i,
  /\b(bowling\s+speed|ball\s+speed|km\/?h|mph|swing|spin\s+degree|pitch\s+moisture|wagon\s+wheel\s+angle|drs\s+distance|ultraedge|snicko)\b/i,
];

/**
 * Deterministic strictly grounded Q&A engine built directly over persisted SQLite data.
 */
function deterministicAsk(question, facts) {
  const q = normalizeName(question);
  const rawQ = String(question || '').trim();

  if (!rawQ) {
    return {
      answer: 'Please ask a question about the current live match scorecard, batters, bowlers, overs, or target.',
      refused: true,
    };
  }

  for (const re of UNANSWERABLE_PATTERNS) {
    if (re.test(rawQ)) {
      return {
        answer:
          "I can't answer that from the stored match data. I only have verified ball-by-ball records for this match (scores, batters, bowlers, extras, overs, wickets, and run rates).",
        refused: true,
      };
    }
  }

  const allBatters = [
    ...facts.innings1.batting.map((b) => ({ ...b, team: facts.innings1.team, innings: 1 })),
    ...facts.innings2.batting.map((b) => ({ ...b, team: facts.innings2.team, innings: 2 })),
  ];
  const allBowlers = [
    ...facts.innings1.bowling.map((b) => ({ ...b, team: facts.innings1.bowlingTeam, innings: 1 })),
    ...facts.innings2.bowling.map((b) => ({ ...b, team: facts.innings2.bowlingTeam, innings: 2 })),
  ];

  // Top scorer / most runs
  if (/(top\s*scorer|highest\s*scorer|most\s*runs|leading\s*run|who\s*scored\s*(the\s*)?most|best\s*bat)/.test(q)) {
    const top = facts.overallTopScorer;
    if (!top) return { answer: 'No batting data is recorded yet in this match.', refused: false };
    return {
      answer: `The top scorer so far is ${top.name} (${top.team}) with ${top.runs} runs off ${top.balls} ball${top.balls === 1 ? '' : 's'} (${top.fours} fours, ${top.sixes} sixes, SR ${top.strikeRate.toFixed(2)}, ${top.isOut ? top.dismissal : 'not out'}).`,
      refused: false,
    };
  }

  // Leading wicket taker / best bowler
  if (/(top\s*bowler|best\s*bowler|most\s*wickets|leading\s*wicket|highest\s*wicket|who\s*took\s*(the\s*)?most)/.test(q)) {
    const bw = facts.overallTopBowler;
    if (!bw) return { answer: 'No bowling data is recorded yet in this match.', refused: false };
    return {
      answer: `The leading wicket-taker so far is ${bw.name} (${bw.team}) with ${bw.wickets} wicket${bw.wickets === 1 ? '' : 's'} for ${bw.runsConceded} runs in ${bw.overs} overs (economy ${bw.economy.toFixed(2)}).`,
      refused: false,
    };
  }

  // Best economy
  if (/(economy|most\s*economical|lowest\s*economy|tightest\s*bowler)/.test(q)) {
    const qualified = allBowlers.filter((b) => b.legalBalls >= 6);
    const list = qualified.length > 0 ? qualified : allBowlers;
    if (!list.length) return { answer: 'No bowling figures are recorded yet.', refused: false };
    const best = [...list].sort((a, b) => a.economy - b.economy || b.legalBalls - a.legalBalls)[0];
    return {
      answer: `The most economical bowler so far is ${best.name} (${best.team}) with an economy of ${best.economy.toFixed(2)} (${best.runsConceded} runs in ${best.overs} overs, ${best.wickets} wicket${best.wickets === 1 ? '' : 's'}).`,
      refused: false,
    };
  }

  // Specific batter or bowler stats
  const matchedBatter = findPlayerMatch(q, allBatters);
  const matchedBowler = findPlayerMatch(q, allBowlers);
  if (matchedBatter && (!matchedBowler || /(run|score|bat|strike|four|six|out|ball|dismiss)/.test(q))) {
    return {
      answer: `${matchedBatter.name} (${matchedBatter.team}, Innings ${matchedBatter.innings}): ${matchedBatter.runs} runs off ${matchedBatter.balls} balls (${matchedBatter.fours} fours, ${matchedBatter.sixes} sixes, SR ${matchedBatter.strikeRate.toFixed(2)}) — ${matchedBatter.isOut ? matchedBatter.dismissal : 'not out'}.`,
      refused: false,
    };
  }
  if (matchedBowler) {
    return {
      answer: `${matchedBowler.name} (${matchedBowler.team}, Innings ${matchedBowler.innings}): ${matchedBowler.wickets}/${matchedBowler.runsConceded} in ${matchedBowler.overs} overs (economy ${matchedBowler.economy.toFixed(2)}, ${matchedBowler.dots} dots, ${matchedBowler.maidens} maiden${matchedBowler.maidens === 1 ? '' : 's'}).`,
      refused: false,
    };
  }

  // Target / chase / required run rate
  if (/(target|need|required|chase|rrr|how\s+many\s+more)/.test(q)) {
    if (facts.target === null) {
      return {
        answer: `No target is set yet because Innings 1 is still in progress (${facts.currentScore}).`,
        refused: false,
      };
    }
    if (facts.status === 'completed') {
      return { answer: `Match completed: ${facts.result}. The target was ${facts.target}.`, refused: false };
    }
    return {
      answer: `${facts.innings2.team} need ${facts.runsNeeded} runs from ${facts.ballsRemaining} balls to reach the target of ${facts.target} (required run rate ${facts.requiredRunRate?.toFixed(2)}).`,
      refused: false,
    };
  }

  // Extras
  if (/(extra|wide|no\s*ball|noball|bye|leg\s*bye)/.test(q)) {
    const active = facts.currentInnings === 1 ? facts.innings1 : facts.innings2;
    const ex = active.extras;
    return {
      answer: `In Innings ${facts.currentInnings} (${active.team}), there are ${ex.total} extras: ${ex.wides} wides, ${ex.noballs} no-balls, ${ex.byes} byes, and ${ex.legbyes} leg-byes.`,
      refused: false,
    };
  }

  // Sixes / fours / boundaries
  if (/(six|four|boundar)/.test(q)) {
    const active = facts.currentInnings === 1 ? facts.innings1 : facts.innings2;
    const total6 = facts.innings1.totalSixes + facts.innings2.totalSixes;
    const total4 = facts.innings1.totalFours + facts.innings2.totalFours;
    return {
      answer: `Across the match there have been ${total4} fours and ${total6} sixes (${active.team} in Innings ${facts.currentInnings}: ${active.totalFours} fours, ${active.totalSixes} sixes).`,
      refused: false,
    };
  }

  // Last over / recent over
  if (/(last\s+over|previous\s+over|recent\s+over|this\s+over)/.test(q)) {
    const active = facts.currentInnings === 1 ? facts.innings1 : facts.innings2;
    const last = active.oversSummary[active.oversSummary.length - 1];
    if (!last) return { answer: 'No over has been bowled yet.', refused: false };
    return {
      answer: `Over ${last.over} (${last.complete ? 'complete' : 'in progress'}, bowler ${last.bowler}): ${last.runs} run${last.runs === 1 ? '' : 's'}, ${last.wickets} wicket${last.wickets === 1 ? '' : 's'}${last.bucket ? ` (bucket ${last.bucket})` : ''}.`,
      refused: false,
    };
  }

  // Fall of wickets
  if (/(fall\s+of\s+wicket|fow|who\s+(got|is)\s+out|wickets\s+fell|dismissal)/.test(q)) {
    const active = facts.currentInnings === 1 ? facts.innings1 : facts.innings2;
    if (!active.fallOfWickets.length) {
      return { answer: `No wickets have fallen yet in Innings ${facts.currentInnings} (${active.team}).`, refused: false };
    }
    const list = active.fallOfWickets
      .map((w) => `${w.wicket}-${w.runs} (${w.batter}, ${w.overFormatted})`)
      .join(', ');
    return { answer: `Fall of wickets for ${active.team}: ${list}.`, refused: false };
  }

  // Partnership
  if (/partnership/.test(q)) {
    return {
      answer: `The current partnership is ${facts.partnership.runs} run${facts.partnership.runs === 1 ? '' : 's'} off ${facts.partnership.balls} legal ball${facts.partnership.balls === 1 ? '' : 's'}.`,
      refused: false,
    };
  }

  // Current score / run rate / status / summary
  if (/(score|run\s*rate|how\s+many\s+runs|how\s+many\s+wickets|overs|summary|status|match|going|current)/.test(q)) {
    const parts = [`Current score: ${facts.currentScore}, run rate ${facts.runRate.toFixed(2)}.`];
    if (facts.currentStriker) {
      parts.push(`At the crease: ${facts.currentStriker}.`);
    }
    if (facts.currentBowler) {
      parts.push(`Current bowler: ${facts.currentBowler}.`);
    }
    if (facts.overallTopScorer) {
      parts.push(
        `Top scorer: ${facts.overallTopScorer.name} (${facts.overallTopScorer.runs} off ${facts.overallTopScorer.balls}).`
      );
    }
    if (facts.result) parts.push(`Result: ${facts.result}.`);
    return { answer: parts.join(' '), refused: false };
  }

  // Default: strictly refuse rather than guessing
  return {
    answer:
      "I can't verify that from the stored match data. Try asking about the current score, run rate, top scorer, leading wicket-taker, a specific batter or bowler, extras, boundaries, last over, partnership, or target.",
    refused: true,
  };
}

/**
 * M6b: Grounded "Ask the match" Q&A with numeric verifier.
 */
async function answerMatchQuestion(question, scorecard, allCycleBalls) {
  const facts = buildFactsSheet(scorecard, allCycleBalls);
  const cleanQ = String(question || '').trim().slice(0, 400);

  if (UNANSWERABLE_PATTERNS.some((re) => re.test(cleanQ))) {
    return {
      answer:
        "I can't answer that from the stored match data. I only answer questions grounded in the persisted ball-by-ball records of this match.",
      grounded: true,
      refused: true,
      source: 'guardrail-refusal',
    };
  }

  if (config.geminiApiKey) {
    const llmAnswer = await callGemini(
      `FACTS_JSON:\n${JSON.stringify(facts)}\n\nQUESTION: ${cleanQ}`,
      {
        systemInstruction:
          'You are Krikbuzz Live Match Assistant. Answer ONLY using facts explicitly present in FACTS_JSON. Never invent, estimate, or extrapolate any number, statistic, player career record, weather, pitch report, or external fact. If FACTS_JSON does not contain the information needed to answer the question, respond: "I cannot answer that from the stored match data." Keep answers concise (1-3 sentences) and cite exact numbers from FACTS_JSON.',
        temperature: 0.1,
        maxOutputTokens: 200,
        timeoutMs: 5000,
      }
    );
    if (llmAnswer) {
      const check = verifyNumbersGrounded(llmAnswer, facts);
      if (check.ok) {
        return {
          answer: llmAnswer,
          grounded: true,
          refused: /cannot answer|can't answer|not available|don't have/i.test(llmAnswer),
          source: 'gemini',
        };
      }
      // Fall through to strictly deterministic grounded answer if hallucinated number detected
    }
  }

  const det = deterministicAsk(cleanQ, facts);
  return {
    answer: det.answer,
    grounded: true,
    refused: det.refused,
    source: 'deterministic-grounded',
  };
}

/**
 * G2: AI innings summary with 3 grounded highlights when an innings ends.
 */
async function generateInningsSummary(inningsNumber, scorecard, allCycleBalls) {
  const inn = scorecard.innings[inningsNumber];
  if (!inn) return null;

  const topBat = inn.topScorer;
  const topBowl = inn.topBowler;
  const bigOver = [...inn.oversSummary].sort((a, b) => b.runs - a.runs)[0] || null;
  const highlights = [];

  if (topBat) {
    highlights.push(
      `Top knock: ${topBat.name} scored ${topBat.runs} off ${topBat.balls} balls (${topBat.fours} fours, ${topBat.sixes} sixes, SR ${topBat.strikeRate.toFixed(2)}).`
    );
  }
  if (topBowl) {
    highlights.push(
      `Bowling pick: ${topBowl.name} returned ${topBowl.wickets}/${topBowl.runsConceded} in ${topBowl.overs} overs (economy ${topBowl.economy.toFixed(2)}).`
    );
  }
  if (bigOver) {
    highlights.push(
      `Biggest over: Over ${bigOver.over} produced ${bigOver.runs} runs (${bigOver.wickets} wicket${bigOver.wickets === 1 ? '' : 's'}) bowled by ${bigOver.bowler}.`
    );
  } else {
    highlights.push(
      `Boundaries: ${inn.totalFours} fours and ${inn.totalSixes} sixes with ${inn.extras.total} extras.`
    );
  }
  while (highlights.length < 3) {
    highlights.push(
      `Extras total: ${inn.extras.total} (${inn.extras.wides} wides, ${inn.extras.noballs} no-balls).`
    );
  }

  const fallbackSummary =
    inningsNumber === 1
      ? `${inn.battingTeam} posted ${inn.runs}/${inn.wickets} in ${inn.overs} overs (RR ${inn.runRate.toFixed(2)}), setting ${scorecard.teamB} a target of ${inn.runs + 1}.`
      : `${inn.battingTeam} finished on ${inn.runs}/${inn.wickets} in ${inn.overs} overs (RR ${inn.runRate.toFixed(2)}). ${scorecard.result || ''}`.trim();

  if (config.geminiApiKey) {
    const facts = buildFactsSheet(scorecard, allCycleBalls);
    const innFacts = inningsNumber === 1 ? facts.innings1 : facts.innings2;
    const raw = await callGemini(
      `Return strictly JSON {"summary":"1 concise sentence","highlights":["h1","h2","h3"]} summarizing Innings ${inningsNumber} using ONLY this JSON:\n${JSON.stringify(innFacts)}`,
      {
        systemInstruction:
          'You summarize cricket innings strictly from provided JSON. Do not invent any stat or number.',
        temperature: 0.2,
        maxOutputTokens: 250,
        timeoutMs: 5000,
      }
    );
    if (raw) {
      try {
        const parsed = JSON.parse(raw.replace(/^```json\s*/i, '').replace(/```$/i, '').trim());
        const combined = `${parsed.summary} ${(parsed.highlights || []).join(' ')}`;
        if (
          parsed.summary &&
          Array.isArray(parsed.highlights) &&
          parsed.highlights.length === 3 &&
          verifyNumbersGrounded(combined, innFacts).ok
        ) {
          return {
            innings: inningsNumber,
            summary: parsed.summary,
            highlights: parsed.highlights,
            source: 'gemini',
          };
        }
      } catch {
        // Fallback below
      }
    }
  }

  return {
    innings: inningsNumber,
    summary: fallbackSummary,
    highlights: highlights.slice(0, 3),
    source: 'deterministic-grounded',
  };
}

module.exports = {
  localModerationCheck,
  moderateChatMessage,
  generateBallCommentary,
  deterministicCommentary,
  answerMatchQuestion,
  deterministicAsk,
  verifyNumbersGrounded,
  collectAllowedNumbers,
  generateInningsSummary,
};
