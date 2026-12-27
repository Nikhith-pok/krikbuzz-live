export const FLAGS = {
  IND: '🇮🇳',
  'IND-W': '🇮🇳',
  AUS: '🇦🇺',
  'AUS-W': '🇦🇺',
  ENG: '🏴󠁧󠁢󠁥󠁮󠁧󠁿',
  'ENG-W': '🏴󠁧󠁢󠁥󠁮󠁧󠁿',
  SA: '🇿🇦',
  'SA-W': '🇿🇦',
  NZ: '🇳🇿',
  'NZ-W': '🇳🇿',
  SL: '🇱🇰',
  PAK: '🇵🇰',
  BAN: '🇧🇩',
  WI: '🏝️',
  MI: '🔵',
  CSK: '🟡',
  RCB: '🔴',
  KKR: '🟣',
  GT: '🩵',
  PBKS: '❤️',
  DC: '🔷',
  SRH: '🟠',
  RR: '🩷',
  LSG: '🟢',
  SIX: '🩷',
  SCO: '🟠',
  HUR: '🟣',
  THU: '💚',
  STA: '🟢',
  HEA: '🩵',
  REN: '🔴',
  STR: '🔵',
  MICT: '🔵',
  SEC: '🟠',
  PR: '🩷',
  JSK: '🟡',
  PC: '🔷',
  DSG: '🩵',
  UPW: '🟡',
  GG: '🟠',
};

export const TEAM_COLORS = {
  IND: '#38bdf8',
  'IND-W': '#38bdf8',
  AUS: '#facc15',
  'AUS-W': '#facc15',
  ENG: '#f43f5e',
  'ENG-W': '#f43f5e',
  SA: '#22c55e',
  'SA-W': '#22c55e',
  NZ: '#cbd5e1',
  'NZ-W': '#cbd5e1',
  MI: '#0ea5e9',
  CSK: '#facc15',
  RCB: '#ef4444',
  KKR: '#a855f7',
  SIX: '#ec4899',
  SCO: '#f97316',
  MICT: '#0284c7',
  SEC: '#f97316',
};

export function getFlag(short) {
  return FLAGS[short] || '🏏';
}

export function getColor(short) {
  return TEAM_COLORS[short] || '#10b981';
}

export const WTC_TABLE = [
  { rank: 1, team: 'South Africa', short: 'SA', m: 12, w: 8, l: 3, d: 1, pts: 100, pct: 69.44, form: ['W', 'W', 'W', 'W', 'W'] },
  { rank: 2, team: 'Australia', short: 'AUS', m: 16, w: 10, l: 4, d: 2, pts: 122, pct: 63.54, form: ['W', 'W', 'D', 'W', 'L'] },
  { rank: 3, team: 'India', short: 'IND', m: 17, w: 9, l: 6, d: 2, pts: 114, pct: 55.88, form: ['L', 'W', 'D', 'L', 'W'] },
  { rank: 4, team: 'New Zealand', short: 'NZ', m: 14, w: 7, l: 7, d: 0, pts: 81, pct: 48.21, form: ['W', 'W', 'W', 'L', 'L'] },
  { rank: 5, team: 'England', short: 'ENG', m: 19, w: 9, l: 9, d: 1, pts: 105, pct: 46.05, form: ['W', 'L', 'W', 'L', 'W'] },
  { rank: 6, team: 'Sri Lanka', short: 'SL', m: 11, w: 5, l: 6, d: 0, pts: 60, pct: 45.45, form: ['W', 'W', 'L', 'L', 'W'] },
  { rank: 7, team: 'Bangladesh', short: 'BAN', m: 12, w: 4, l: 8, d: 0, pts: 45, pct: 31.25, form: ['L', 'W', 'L', 'L', 'L'] },
  { rank: 8, team: 'Pakistan', short: 'PAK', m: 12, w: 4, l: 8, d: 0, pts: 44, pct: 30.56, form: ['L', 'W', 'W', 'L', 'L'] },
  { rank: 9, team: 'West Indies', short: 'WI', m: 11, w: 2, l: 7, d: 2, pts: 28, pct: 21.21, form: ['L', 'L', 'D', 'L', 'W'] },
];

export const LEAGUE_TABLES = {
  ipl: {
    title: '🔥 TATA IPL Points Table',
    subtitle: 'Top 4 qualify for Playoffs · Live Demo Snapshot',
    qualifyTop: 4,
    rows: [
      { rank: 1, team: 'Royal Challengers Bengaluru', short: 'RCB', m: 12, w: 9, l: 3, pts: 18, nrr: '+1.182', form: ['W', 'W', 'L', 'W', 'W'] },
      { rank: 2, team: 'Mumbai Indians', short: 'MI', m: 12, w: 8, l: 4, pts: 16, nrr: '+0.944', form: ['W', 'W', 'W', 'W', 'L'] },
      { rank: 3, team: 'Kolkata Knight Riders', short: 'KKR', m: 12, w: 8, l: 4, pts: 16, nrr: '+0.625', form: ['W', 'L', 'W', 'W', 'W'] },
      { rank: 4, team: 'Gujarat Titans', short: 'GT', m: 12, w: 7, l: 5, pts: 14, nrr: '+0.391', form: ['L', 'W', 'W', 'L', 'W'] },
      { rank: 5, team: 'Punjab Kings', short: 'PBKS', m: 12, w: 7, l: 5, pts: 14, nrr: '+0.184', form: ['W', 'L', 'W', 'W', 'L'] },
      { rank: 6, team: 'Delhi Capitals', short: 'DC', m: 12, w: 6, l: 6, pts: 12, nrr: '-0.042', form: ['L', 'W', 'L', 'W', 'L'] },
      { rank: 7, team: 'Chennai Super Kings', short: 'CSK', m: 12, w: 5, l: 7, pts: 10, nrr: '-0.195', form: ['L', 'L', 'W', 'L', 'W'] },
      { rank: 8, team: 'Sunrisers Hyderabad', short: 'SRH', m: 12, w: 5, l: 7, pts: 10, nrr: '-0.340', form: ['W', 'L', 'L', 'W', 'L'] },
      { rank: 9, team: 'Lucknow Super Giants', short: 'LSG', m: 12, w: 4, l: 8, pts: 8, nrr: '-0.618', form: ['L', 'L', 'W', 'L', 'L'] },
      { rank: 10, team: 'Rajasthan Royals', short: 'RR', m: 12, w: 3, l: 9, pts: 6, nrr: '-0.885', form: ['L', 'L', 'L', 'W', 'L'] },
    ],
  },
  bbl: {
    title: '🦘 KFC Big Bash League Table',
    subtitle: 'Top 4 advance to Finals · Live Demo Snapshot',
    qualifyTop: 4,
    rows: [
      { rank: 1, team: 'Hobart Hurricanes', short: 'HUR', m: 10, w: 7, l: 2, pts: 15, nrr: '+0.822', form: ['W', 'W', 'W', 'W', 'L'] },
      { rank: 2, team: 'Sydney Sixers', short: 'SIX', m: 10, w: 6, l: 3, pts: 13, nrr: '+0.495', form: ['W', 'L', 'W', 'W', 'W'] },
      { rank: 3, team: 'Sydney Thunder', short: 'THU', m: 10, w: 5, l: 4, pts: 11, nrr: '+0.214', form: ['L', 'W', 'W', 'L', 'W'] },
      { rank: 4, team: 'Perth Scorchers', short: 'SCO', m: 10, w: 5, l: 5, pts: 10, nrr: '+0.105', form: ['W', 'L', 'L', 'W', 'W'] },
      { rank: 5, team: 'Melbourne Stars', short: 'STA', m: 10, w: 5, l: 5, pts: 10, nrr: '-0.088', form: ['W', 'W', 'L', 'W', 'L'] },
      { rank: 6, team: 'Brisbane Heat', short: 'HEA', m: 10, w: 4, l: 5, pts: 9, nrr: '-0.264', form: ['L', 'W', 'L', 'L', 'W'] },
    ],
  },
  sa20: {
    title: '🇿🇦 Betway SA20 Points Table',
    subtitle: 'Top 4 reach Playoffs · Live Demo Snapshot',
    qualifyTop: 4,
    rows: [
      { rank: 1, team: 'MI Cape Town', short: 'MICT', m: 10, w: 7, l: 2, pts: 35, nrr: '+1.340', form: ['W', 'W', 'W', 'W', 'L'] },
      { rank: 2, team: 'Paarl Royals', short: 'PR', m: 10, w: 7, l: 3, pts: 28, nrr: '+0.542', form: ['W', 'W', 'L', 'W', 'W'] },
      { rank: 3, team: 'Sunrisers Eastern Cape', short: 'SEC', m: 10, w: 5, l: 5, pts: 24, nrr: '+0.285', form: ['L', 'W', 'W', 'L', 'W'] },
      { rank: 4, team: 'Joburg Super Kings', short: 'JSK', m: 10, w: 4, l: 5, pts: 19, nrr: '-0.068', form: ['W', 'L', 'W', 'L', 'L'] },
      { rank: 5, team: 'Pretoria Capitals', short: 'PC', m: 10, w: 3, l: 6, pts: 14, nrr: '-0.481', form: ['L', 'L', 'W', 'L', 'L'] },
      { rank: 6, team: "Durban's Super Giants", short: 'DSG', m: 10, w: 2, l: 7, pts: 11, nrr: '-0.912', form: ['L', 'L', 'L', 'W', 'L'] },
    ],
  },
  wpl: {
    title: "👑 WPL Points Table (Women's Premier League)",
    subtitle: 'Top 3 reach Knockouts · Live Demo Snapshot',
    qualifyTop: 3,
    rows: [
      { rank: 1, team: 'Mumbai Indians Women', short: 'MI', m: 8, w: 6, l: 2, pts: 12, nrr: '+0.892', form: ['W', 'W', 'L', 'W', 'W'] },
      { rank: 2, team: 'Delhi Capitals Women', short: 'DC', m: 8, w: 5, l: 3, pts: 10, nrr: '+0.448', form: ['W', 'L', 'W', 'W', 'L'] },
      { rank: 3, team: 'RCB Women', short: 'RCB', m: 8, w: 5, l: 3, pts: 10, nrr: '+0.291', form: ['L', 'W', 'W', 'W', 'L'] },
      { rank: 4, team: 'UP Warriorz', short: 'UPW', m: 8, w: 2, l: 6, pts: 4, nrr: '-0.514', form: ['L', 'L', 'W', 'L', 'L'] },
      { rank: 5, team: 'Gujarat Giants', short: 'GG', m: 8, w: 2, l: 6, pts: 4, nrr: '-0.785', form: ['W', 'L', 'L', 'L', 'L'] },
    ],
  },
};

export const PLAYER_RANKINGS = {
  men: {
    t20i: {
      batting: [
        { rank: 1, name: 'Travis Head', team: 'Australia', short: 'AUS', rating: 856, delta: 0 },
        { rank: 2, name: 'Phil Salt', team: 'England', short: 'ENG', rating: 829, delta: 1 },
        { rank: 3, name: 'Suryakumar Yadav', team: 'India', short: 'IND', rating: 804, delta: -1 },
        { rank: 4, name: 'Jos Buttler', team: 'England', short: 'ENG', rating: 782, delta: 0 },
        { rank: 5, name: 'Yashasvi Jaiswal', team: 'India', short: 'IND', rating: 749, delta: 2 },
        { rank: 6, name: 'Heinrich Klaasen', team: 'South Africa', short: 'SA', rating: 724, delta: 0 },
        { rank: 7, name: 'Glenn Phillips', team: 'New Zealand', short: 'NZ', rating: 701, delta: -1 },
      ],
      bowling: [
        { rank: 1, name: 'Adil Rashid', team: 'England', short: 'ENG', rating: 718, delta: 0 },
        { rank: 2, name: 'Arshdeep Singh', team: 'India', short: 'IND', rating: 702, delta: 2 },
        { rank: 3, name: 'Adam Zampa', team: 'Australia', short: 'AUS', rating: 691, delta: -1 },
        { rank: 4, name: 'Varun Chakaravarthy', team: 'India', short: 'IND', rating: 678, delta: 3 },
        { rank: 5, name: 'Axar Patel', team: 'India', short: 'IND', rating: 662, delta: 0 },
        { rank: 6, name: 'Kagiso Rabada', team: 'South Africa', short: 'SA', rating: 644, delta: -1 },
      ],
      allrounder: [
        { rank: 1, name: 'Hardik Pandya', team: 'India', short: 'IND', rating: 255, delta: 0 },
        { rank: 2, name: 'Marcus Stoinis', team: 'Australia', short: 'AUS', rating: 234, delta: 1 },
        { rank: 3, name: 'Liam Livingstone', team: 'England', short: 'ENG', rating: 221, delta: -1 },
        { rank: 4, name: 'Axar Patel', team: 'India', short: 'IND', rating: 212, delta: 2 },
        { rank: 5, name: 'Aiden Markram', team: 'South Africa', short: 'SA', rating: 198, delta: 0 },
      ],
    },
    odi: {
      batting: [
        { rank: 1, name: 'Rohit Sharma', team: 'India', short: 'IND', rating: 765, delta: 1 },
        { rank: 2, name: 'Virat Kohli', team: 'India', short: 'IND', rating: 752, delta: 0 },
        { rank: 3, name: 'Harry Brook', team: 'England', short: 'ENG', rating: 738, delta: 2 },
        { rank: 4, name: 'Daryl Mitchell', team: 'New Zealand', short: 'NZ', rating: 721, delta: -1 },
        { rank: 5, name: 'Heinrich Klaasen', team: 'South Africa', short: 'SA', rating: 714, delta: 0 },
      ],
      bowling: [
        { rank: 1, name: 'Kuldeep Yadav', team: 'India', short: 'IND', rating: 712, delta: 1 },
        { rank: 2, name: 'Jasprit Bumrah', team: 'India', short: 'IND', rating: 704, delta: 0 },
        { rank: 3, name: 'Keshav Maharaj', team: 'South Africa', short: 'SA', rating: 688, delta: -1 },
        { rank: 4, name: 'Mitchell Starc', team: 'Australia', short: 'AUS', rating: 672, delta: 2 },
        { rank: 5, name: 'Josh Hazlewood', team: 'Australia', short: 'AUS', rating: 661, delta: 0 },
      ],
      allrounder: [
        { rank: 1, name: 'Ravindra Jadeja', team: 'India', short: 'IND', rating: 318, delta: 0 },
        { rank: 2, name: 'Glenn Maxwell', team: 'Australia', short: 'AUS', rating: 292, delta: 1 },
        { rank: 3, name: 'Mitchell Santner', team: 'New Zealand', short: 'NZ', rating: 279, delta: -1 },
        { rank: 4, name: 'Hardik Pandya', team: 'India', short: 'IND', rating: 271, delta: 2 },
      ],
    },
    test: {
      batting: [
        { rank: 1, name: 'Joe Root', team: 'England', short: 'ENG', rating: 895, delta: 0 },
        { rank: 2, name: 'Harry Brook', team: 'England', short: 'ENG', rating: 876, delta: 1 },
        { rank: 3, name: 'Kane Williamson', team: 'New Zealand', short: 'NZ', rating: 867, delta: -1 },
        { rank: 4, name: 'Yashasvi Jaiswal', team: 'India', short: 'IND', rating: 847, delta: 1 },
        { rank: 5, name: 'Travis Head', team: 'Australia', short: 'AUS', rating: 825, delta: 2 },
      ],
      bowling: [
        { rank: 1, name: 'Jasprit Bumrah', team: 'India', short: 'IND', rating: 908, delta: 0 },
        { rank: 2, name: 'Kagiso Rabada', team: 'South Africa', short: 'SA', rating: 856, delta: 0 },
        { rank: 3, name: 'Pat Cummins', team: 'Australia', short: 'AUS', rating: 841, delta: 1 },
        { rank: 4, name: 'Josh Hazlewood', team: 'Australia', short: 'AUS', rating: 829, delta: -1 },
        { rank: 5, name: 'Ravindra Jadeja', team: 'India', short: 'IND', rating: 784, delta: 0 },
      ],
      allrounder: [
        { rank: 1, name: 'Ravindra Jadeja', team: 'India', short: 'IND', rating: 400, delta: 0 },
        { rank: 2, name: 'Marco Jansen', team: 'South Africa', short: 'SA', rating: 326, delta: 1 },
        { rank: 3, name: 'Ben Stokes', team: 'England', short: 'ENG', rating: 312, delta: -1 },
        { rank: 4, name: 'Pat Cummins', team: 'Australia', short: 'AUS', rating: 294, delta: 0 },
      ],
    },
  },
  women: {
    t20i: {
      batting: [
        { rank: 1, name: 'Beth Mooney', team: 'Australia W', short: 'AUS-W', rating: 769, delta: 0 },
        { rank: 2, name: 'Smriti Mandhana', team: 'India W', short: 'IND-W', rating: 753, delta: 1 },
        { rank: 3, name: 'Laura Wolvaardt', team: 'South Africa W', short: 'SA-W', rating: 741, delta: -1 },
        { rank: 4, name: 'Tahlia McGrath', team: 'Australia W', short: 'AUS-W', rating: 726, delta: 0 },
        { rank: 5, name: 'Harmanpreet Kaur', team: 'India W', short: 'IND-W', rating: 698, delta: 2 },
      ],
      bowling: [
        { rank: 1, name: 'Sophie Ecclestone', team: 'England W', short: 'ENG-W', rating: 774, delta: 0 },
        { rank: 2, name: 'Deepti Sharma', team: 'India W', short: 'IND-W', rating: 738, delta: 1 },
        { rank: 3, name: 'Ashleigh Gardner', team: 'Australia W', short: 'AUS-W', rating: 716, delta: 0 },
        { rank: 4, name: 'Renuka Singh', team: 'India W', short: 'IND-W', rating: 702, delta: 2 },
        { rank: 5, name: 'Megan Schutt', team: 'Australia W', short: 'AUS-W', rating: 691, delta: -1 },
      ],
      allrounder: [
        { rank: 1, name: 'Ashleigh Gardner', team: 'Australia W', short: 'AUS-W', rating: 446, delta: 0 },
        { rank: 2, name: 'Deepti Sharma', team: 'India W', short: 'IND-W', rating: 398, delta: 1 },
        { rank: 3, name: 'Marizanne Kapp', team: 'South Africa W', short: 'SA-W', rating: 382, delta: -1 },
        { rank: 4, name: 'Nat Sciver-Brunt', team: 'England W', short: 'ENG-W', rating: 369, delta: 0 },
      ],
    },
    odi: {
      batting: [
        { rank: 1, name: 'Laura Wolvaardt', team: 'South Africa W', short: 'SA-W', rating: 778, delta: 0 },
        { rank: 2, name: 'Smriti Mandhana', team: 'India W', short: 'IND-W', rating: 762, delta: 1 },
        { rank: 3, name: 'Nat Sciver-Brunt', team: 'England W', short: 'ENG-W', rating: 749, delta: -1 },
        { rank: 4, name: 'Ellyse Perry', team: 'Australia W', short: 'AUS-W', rating: 734, delta: 2 },
      ],
      bowling: [
        { rank: 1, name: 'Sophie Ecclestone', team: 'England W', short: 'ENG-W', rating: 764, delta: 0 },
        { rank: 2, name: 'Megan Schutt', team: 'Australia W', short: 'AUS-W', rating: 721, delta: 1 },
        { rank: 3, name: 'Marizanne Kapp', team: 'South Africa W', short: 'SA-W', rating: 706, delta: -1 },
      ],
      allrounder: [
        { rank: 1, name: 'Marizanne Kapp', team: 'South Africa W', short: 'SA-W', rating: 421, delta: 0 },
        { rank: 2, name: 'Ellyse Perry', team: 'Australia W', short: 'AUS-W', rating: 404, delta: 1 },
        { rank: 3, name: 'Ashleigh Gardner', team: 'Australia W', short: 'AUS-W', rating: 392, delta: 0 },
      ],
    },
    test: {
      batting: [
        { rank: 1, name: 'Ellyse Perry', team: 'Australia W', short: 'AUS-W', rating: 812, delta: 0 },
        { rank: 2, name: 'Nat Sciver-Brunt', team: 'England W', short: 'ENG-W', rating: 785, delta: 1 },
        { rank: 3, name: 'Smriti Mandhana', team: 'India W', short: 'IND-W', rating: 771, delta: 0 },
      ],
      bowling: [
        { rank: 1, name: 'Sophie Ecclestone', team: 'England W', short: 'ENG-W', rating: 804, delta: 0 },
        { rank: 2, name: 'Ashleigh Gardner', team: 'Australia W', short: 'AUS-W', rating: 762, delta: 1 },
        { rank: 3, name: 'Deepti Sharma', team: 'India W', short: 'IND-W', rating: 740, delta: 0 },
      ],
      allrounder: [
        { rank: 1, name: 'Ashleigh Gardner', team: 'Australia W', short: 'AUS-W', rating: 418, delta: 0 },
        { rank: 2, name: 'Ellyse Perry', team: 'Australia W', short: 'AUS-W', rating: 402, delta: 0 },
      ],
    },
  },
};

function hashStr(s) {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return Math.abs(h);
}

function seededRand(seed) {
  let x = seed || 1;
  return () => {
    x = (x * 1664525 + 1013904223) % 4294967296;
    return x / 4294967296;
  };
}

export function buildPlayerCareer(name, teamName, teamShort, profile = {}) {
  const role = profile.role || 'BAT';
  const rand = seededRand(hashStr(`${name}:${teamShort}`));
  const isBowl = role === 'BOWL';
  const isAR = role === 'AR';
  const matches = Math.round(isBowl ? 32 + rand() * 58 : 38 + rand() * 90);
  const avg = Number((isBowl ? 11 + rand() * 7 : isAR ? 23 + rand() * 11 : 29 + rand() * 16).toFixed(1));
  const sr = Number((isBowl ? 105 + rand() * 24 : 124 + rand() * 30).toFixed(1));
  const runs = Math.round(matches * (isBowl ? 6 : isAR ? 18 : 27) * (0.85 + rand() * 0.35));
  const wkts = isBowl ? Math.round(matches * (1.1 + rand() * 0.45)) : isAR ? Math.round(matches * (0.5 + rand() * 0.4)) : 0;
  const econ = isBowl ? Number((6.6 + rand() * 1.5).toFixed(2)) : isAR ? Number((7.4 + rand() * 1.4).toFixed(2)) : 0;
  const hs = isBowl ? `${Math.round(16 + rand() * 22)}` : `${Math.round(64 + rand() * 58)}*`;
  const opponents = ['IND', 'AUS', 'ENG', 'SA', 'NZ', 'WI', 'SL'].filter((o) => !teamShort.startsWith(o));
  const form = Array.from({ length: 5 }, () => {
    const opp = opponents[Math.floor(rand() * opponents.length)];
    const r = isBowl ? Math.round(rand() * 18) : Math.round(8 + rand() * 68);
    const w = isBowl ? Math.floor(rand() * 4) : isAR ? Math.floor(rand() * 2) : 0;
    return { opp, runs: r, wkts: w };
  });

  return {
    name,
    teamName,
    teamShort,
    flag: getFlag(teamShort),
    color: getColor(teamShort),
    role,
    isCaptain: Boolean(profile.isCaptain),
    isWicketKeeper: Boolean(profile.isWicketKeeper),
    jersey: profile.jersey || ((hashStr(name) % 97) + 1),
    batStyle: profile.batStyle || 'Right-hand bat',
    bowlStyle: profile.bowlStyle || '—',
    matches,
    runs,
    avg,
    sr,
    hs,
    wickets: wkts,
    econ,
    form,
  };
}

export const UPCOMING_SCHEDULES = [
  {
    id: 'sch-1',
    dateLabel: 'Tomorrow · 7:30 PM IST',
    dayGroup: 'Tomorrow',
    series: "🏆 ICC Champions T20 Series · Match 4",
    format: 'T20I',
    category: 'men',
    teamA: 'India',
    teamAShort: 'IND',
    teamB: 'South Africa',
    teamBShort: 'SA',
    venue: 'Narendra Modi Stadium, Ahmedabad 🇮🇳',
  },
  {
    id: 'sch-2',
    dateLabel: 'Dec 29 · 2:00 PM IST',
    dayGroup: 'This Week',
    series: "👑 Women's Ashes · 1st ODI",
    format: 'WODI',
    category: 'women',
    teamA: 'Australia Women',
    teamAShort: 'AUS-W',
    teamB: 'England Women',
    teamBShort: 'ENG-W',
    venue: 'Adelaide Oval, Adelaide 🇦🇺',
  },
  {
    id: 'sch-3',
    dateLabel: 'Dec 30 · 7:30 PM IST',
    dayGroup: 'This Week',
    series: '🔥 TATA IPL · Qualifier 1 Preview',
    format: 'IPL',
    category: 'league',
    teamA: 'Royal Challengers Bengaluru',
    teamAShort: 'RCB',
    teamB: 'Mumbai Indians',
    teamBShort: 'MI',
    venue: 'M. Chinnaswamy Stadium, Bengaluru 🇮🇳',
  },
  {
    id: 'sch-4',
    dateLabel: 'Jan 02 · 5:00 AM IST',
    dayGroup: 'Next Week',
    series: '🏏 Border-Gavaskar Trophy · New Year Test',
    format: 'TEST',
    category: 'classic',
    teamA: 'Australia',
    teamAShort: 'AUS',
    teamB: 'India',
    teamBShort: 'IND',
    venue: 'Sydney Cricket Ground, Sydney 🇦🇺',
  },
  {
    id: 'sch-5',
    dateLabel: 'Jan 04 · 1:30 PM IST',
    dayGroup: 'Next Week',
    series: "🎯 Men's ODI Super Series · Match 3",
    format: 'ODI',
    category: 'classic',
    teamA: 'England',
    teamAShort: 'ENG',
    teamB: 'New Zealand',
    teamBShort: 'NZ',
    venue: "Lord's Cricket Ground, London 🏴󠁧󠁢󠁥󠁮󠁧󠁿",
  },
  {
    id: 'sch-6',
    dateLabel: 'Jan 05 · 9:00 PM IST',
    dayGroup: 'Next Week',
    series: '🇿🇦 Betway SA20 · Derby Night',
    format: 'SA20',
    category: 'league',
    teamA: 'MI Cape Town',
    teamAShort: 'MICT',
    teamB: 'Sunrisers Eastern Cape',
    teamBShort: 'SEC',
    venue: 'Newlands, Cape Town 🇿🇦',
  },
  {
    id: 'sch-7',
    dateLabel: 'Jan 07 · 7:00 PM IST',
    dayGroup: 'Next Week',
    series: "👑 Women's T20I Tri-Series",
    format: 'WT20I',
    category: 'women',
    teamA: 'India Women',
    teamAShort: 'IND-W',
    teamB: 'South Africa Women',
    teamBShort: 'SA-W',
    venue: 'Wankhede Stadium, Mumbai 🇮🇳',
  },
  {
    id: 'sch-8',
    dateLabel: 'Jan 09 · 1:45 PM IST',
    dayGroup: 'Next Week',
    series: '🦘 KFC Big Bash League · Knockout',
    format: 'BBL',
    category: 'league',
    teamA: 'Perth Scorchers',
    teamAShort: 'SCO',
    teamB: 'Sydney Sixers',
    teamBShort: 'SIX',
    venue: 'Optus Stadium, Perth 🇦🇺',
  },
];
