'use strict';

/**
 * Rich international Men's, Women's, IPL, BBL, and SA20 teams, venues, weather,
 * toss generator, and multi-match fixtures for Krikbuzz Live.
 */

function makeTeam(code, name, shortName, flag, category, accentHex, xi, bowlers) {
  return {
    code,
    name,
    shortName,
    flag,
    category,
    accentHex,
    batters: xi.map((p) => p.name),
    bowlers,
    xi,
  };
}

const TEAMS = {
  // ---- Men's International ----
  IND: makeTeam('IND', 'India', 'IND', '🇮🇳', 'men', '#38bdf8', [
    { name: 'Rohit Sharma', role: 'BAT', isCaptain: true, jersey: 45, batStyle: 'Right-hand bat', bowlStyle: 'Right-arm offbreak' },
    { name: 'Yashasvi Jaiswal', role: 'BAT', jersey: 64, batStyle: 'Left-hand bat', bowlStyle: 'Legbreak' },
    { name: 'Virat Kohli', role: 'BAT', jersey: 18, batStyle: 'Right-hand bat', bowlStyle: 'Right-arm medium' },
    { name: 'Suryakumar Yadav', role: 'BAT', jersey: 63, batStyle: 'Right-hand bat', bowlStyle: 'Right-arm medium' },
    { name: 'Rishabh Pant', role: 'WK', isWicketKeeper: true, jersey: 17, batStyle: 'Left-hand bat', bowlStyle: '—' },
    { name: 'Hardik Pandya', role: 'AR', jersey: 33, batStyle: 'Right-hand bat', bowlStyle: 'Right-arm fast-med' },
    { name: 'Ravindra Jadeja', role: 'AR', jersey: 8, batStyle: 'Left-hand bat', bowlStyle: 'Left-arm orthodox' },
    { name: 'Axar Patel', role: 'AR', jersey: 20, batStyle: 'Left-hand bat', bowlStyle: 'Left-arm orthodox' },
    { name: 'Kuldeep Yadav', role: 'BOWL', jersey: 23, batStyle: 'Left-hand bat', bowlStyle: 'Left-arm wrist-spin' },
    { name: 'Jasprit Bumrah', role: 'BOWL', jersey: 93, batStyle: 'Right-hand bat', bowlStyle: 'Right-arm fast' },
    { name: 'Arshdeep Singh', role: 'BOWL', jersey: 2, batStyle: 'Left-hand bat', bowlStyle: 'Left-arm fast-med' },
  ], ['Jasprit Bumrah', 'Arshdeep Singh', 'Hardik Pandya', 'Axar Patel', 'Kuldeep Yadav']),

  AUS: makeTeam('AUS', 'Australia', 'AUS', '🇦🇺', 'men', '#facc15', [
    { name: 'Travis Head', role: 'BAT', jersey: 62, batStyle: 'Left-hand bat', bowlStyle: 'Right-arm offbreak' },
    { name: 'Mitchell Marsh', role: 'AR', isCaptain: true, jersey: 8, batStyle: 'Right-hand bat', bowlStyle: 'Right-arm medium' },
    { name: 'David Warner', role: 'BAT', jersey: 31, batStyle: 'Left-hand bat', bowlStyle: 'Legbreak' },
    { name: 'Glenn Maxwell', role: 'AR', jersey: 32, batStyle: 'Right-hand bat', bowlStyle: 'Right-arm offbreak' },
    { name: 'Marcus Stoinis', role: 'AR', jersey: 17, batStyle: 'Right-hand bat', bowlStyle: 'Right-arm medium' },
    { name: 'Tim David', role: 'BAT', jersey: 85, batStyle: 'Right-hand bat', bowlStyle: 'Right-arm offbreak' },
    { name: 'Matthew Wade', role: 'WK', isWicketKeeper: true, jersey: 13, batStyle: 'Left-hand bat', bowlStyle: '—' },
    { name: 'Pat Cummins', role: 'BOWL', jersey: 30, batStyle: 'Right-hand bat', bowlStyle: 'Right-arm fast' },
    { name: 'Mitchell Starc', role: 'BOWL', jersey: 56, batStyle: 'Left-hand bat', bowlStyle: 'Left-arm fast' },
    { name: 'Adam Zampa', role: 'BOWL', jersey: 88, batStyle: 'Right-hand bat', bowlStyle: 'Legbreak' },
    { name: 'Josh Hazlewood', role: 'BOWL', jersey: 38, batStyle: 'Left-hand bat', bowlStyle: 'Right-arm fast-med' },
  ], ['Mitchell Starc', 'Josh Hazlewood', 'Pat Cummins', 'Adam Zampa', 'Glenn Maxwell']),

  ENG: makeTeam('ENG', 'England', 'ENG', '🏴󠁧󠁢󠁥󠁮󠁧󠁿', 'men', '#f43f5e', [
    { name: 'Phil Salt', role: 'WK', isWicketKeeper: true, jersey: 61, batStyle: 'Right-hand bat', bowlStyle: '—' },
    { name: 'Jos Buttler', role: 'BAT', isCaptain: true, jersey: 63, batStyle: 'Right-hand bat', bowlStyle: '—' },
    { name: 'Will Jacks', role: 'AR', jersey: 22, batStyle: 'Right-hand bat', bowlStyle: 'Right-arm offbreak' },
    { name: 'Joe Root', role: 'BAT', jersey: 66, batStyle: 'Right-hand bat', bowlStyle: 'Right-arm offbreak' },
    { name: 'Harry Brook', role: 'BAT', jersey: 88, batStyle: 'Right-hand bat', bowlStyle: 'Right-arm medium' },
    { name: 'Liam Livingstone', role: 'AR', jersey: 23, batStyle: 'Right-hand bat', bowlStyle: 'Legbreak' },
    { name: 'Sam Curran', role: 'AR', jersey: 58, batStyle: 'Left-hand bat', bowlStyle: 'Left-arm fast-med' },
    { name: 'Ben Stokes', role: 'AR', jersey: 55, batStyle: 'Left-hand bat', bowlStyle: 'Right-arm fast-med' },
    { name: 'Jofra Archer', role: 'BOWL', jersey: 22, batStyle: 'Right-hand bat', bowlStyle: 'Right-arm fast' },
    { name: 'Adil Rashid', role: 'BOWL', jersey: 95, batStyle: 'Right-hand bat', bowlStyle: 'Legbreak' },
    { name: 'Mark Wood', role: 'BOWL', jersey: 33, batStyle: 'Right-hand bat', bowlStyle: 'Right-arm fast' },
  ], ['Jofra Archer', 'Mark Wood', 'Sam Curran', 'Adil Rashid', 'Ben Stokes']),

  SA: makeTeam('SA', 'South Africa', 'SA', '🇿🇦', 'men', '#22c55e', [
    { name: 'Quinton de Kock', role: 'WK', isWicketKeeper: true, jersey: 12, batStyle: 'Left-hand bat', bowlStyle: '—' },
    { name: 'Reeza Hendricks', role: 'BAT', jersey: 17, batStyle: 'Right-hand bat', bowlStyle: 'Right-arm offbreak' },
    { name: 'Aiden Markram', role: 'AR', isCaptain: true, jersey: 4, batStyle: 'Right-hand bat', bowlStyle: 'Right-arm offbreak' },
    { name: 'Heinrich Klaasen', role: 'BAT', jersey: 45, batStyle: 'Right-hand bat', bowlStyle: '—' },
    { name: 'David Miller', role: 'BAT', jersey: 10, batStyle: 'Left-hand bat', bowlStyle: '—' },
    { name: 'Tristan Stubbs', role: 'BAT', jersey: 30, batStyle: 'Right-hand bat', bowlStyle: 'Right-arm offbreak' },
    { name: 'Marco Jansen', role: 'AR', jersey: 70, batStyle: 'Right-hand bat', bowlStyle: 'Left-arm fast' },
    { name: 'Keshav Maharaj', role: 'BOWL', jersey: 16, batStyle: 'Right-hand bat', bowlStyle: 'Left-arm orthodox' },
    { name: 'Kagiso Rabada', role: 'BOWL', jersey: 25, batStyle: 'Left-hand bat', bowlStyle: 'Right-arm fast' },
    { name: 'Anrich Nortje', role: 'BOWL', jersey: 20, batStyle: 'Right-hand bat', bowlStyle: 'Right-arm fast' },
    { name: 'Tabraiz Shamsi', role: 'BOWL', jersey: 90, batStyle: 'Right-hand bat', bowlStyle: 'Left-arm wrist-spin' },
  ], ['Kagiso Rabada', 'Anrich Nortje', 'Marco Jansen', 'Keshav Maharaj', 'Tabraiz Shamsi']),

  NZ: makeTeam('NZ', 'New Zealand', 'NZ', '🇳🇿', 'men', '#cbd5e1', [
    { name: 'Finn Allen', role: 'BAT', jersey: 16, batStyle: 'Right-hand bat', bowlStyle: '—' },
    { name: 'Devon Conway', role: 'WK', isWicketKeeper: true, jersey: 88, batStyle: 'Left-hand bat', bowlStyle: '—' },
    { name: 'Kane Williamson', role: 'BAT', isCaptain: true, jersey: 22, batStyle: 'Right-hand bat', bowlStyle: 'Right-arm offbreak' },
    { name: 'Rachin Ravindra', role: 'AR', jersey: 8, batStyle: 'Left-hand bat', bowlStyle: 'Left-arm orthodox' },
    { name: 'Daryl Mitchell', role: 'AR', jersey: 75, batStyle: 'Right-hand bat', bowlStyle: 'Right-arm medium' },
    { name: 'Glenn Phillips', role: 'BAT', jersey: 23, batStyle: 'Right-hand bat', bowlStyle: 'Right-arm offbreak' },
    { name: 'Mitchell Santner', role: 'AR', jersey: 74, batStyle: 'Left-hand bat', bowlStyle: 'Left-arm orthodox' },
    { name: 'Matt Henry', role: 'BOWL', jersey: 21, batStyle: 'Right-hand bat', bowlStyle: 'Right-arm fast-med' },
    { name: 'Trent Boult', role: 'BOWL', jersey: 18, batStyle: 'Right-hand bat', bowlStyle: 'Left-arm fast-med' },
    { name: 'Lockie Ferguson', role: 'BOWL', jersey: 69, batStyle: 'Right-hand bat', bowlStyle: 'Right-arm fast' },
    { name: 'Ish Sodhi', role: 'BOWL', jersey: 61, batStyle: 'Right-hand bat', bowlStyle: 'Legbreak' },
  ], ['Trent Boult', 'Lockie Ferguson', 'Matt Henry', 'Mitchell Santner', 'Ish Sodhi']),

  // ---- Women's International ----
  'IND-W': makeTeam('IND-W', 'India Women', 'IND-W', '🇮🇳', 'women', '#38bdf8', [
    { name: 'Shafali Verma', role: 'BAT', jersey: 17, batStyle: 'Right-hand bat', bowlStyle: 'Right-arm offbreak' },
    { name: 'Smriti Mandhana', role: 'BAT', jersey: 18, batStyle: 'Left-hand bat', bowlStyle: 'Right-arm medium' },
    { name: 'Jemimah Rodrigues', role: 'BAT', jersey: 5, batStyle: 'Right-hand bat', bowlStyle: 'Right-arm offbreak' },
    { name: 'Harmanpreet Kaur', role: 'AR', isCaptain: true, jersey: 7, batStyle: 'Right-hand bat', bowlStyle: 'Right-arm offbreak' },
    { name: 'Richa Ghosh', role: 'WK', isWicketKeeper: true, jersey: 13, batStyle: 'Right-hand bat', bowlStyle: '—' },
    { name: 'Deepti Sharma', role: 'AR', jersey: 6, batStyle: 'Left-hand bat', bowlStyle: 'Right-arm offbreak' },
    { name: 'Amanjot Kaur', role: 'AR', jersey: 30, batStyle: 'Right-hand bat', bowlStyle: 'Right-arm medium' },
    { name: 'Pooja Vastrakar', role: 'AR', jersey: 34, batStyle: 'Right-hand bat', bowlStyle: 'Right-arm fast-med' },
    { name: 'Radha Yadav', role: 'BOWL', jersey: 21, batStyle: 'Right-hand bat', bowlStyle: 'Left-arm orthodox' },
    { name: 'Shreyanka Patil', role: 'BOWL', jersey: 31, batStyle: 'Right-hand bat', bowlStyle: 'Right-arm offbreak' },
    { name: 'Renuka Singh', role: 'BOWL', jersey: 10, batStyle: 'Right-hand bat', bowlStyle: 'Right-arm fast-med' },
  ], ['Renuka Singh', 'Pooja Vastrakar', 'Deepti Sharma', 'Radha Yadav', 'Shreyanka Patil']),

  'AUS-W': makeTeam('AUS-W', 'Australia Women', 'AUS-W', '🇦🇺', 'women', '#facc15', [
    { name: 'Alyssa Healy', role: 'WK', isCaptain: true, isWicketKeeper: true, jersey: 77, batStyle: 'Right-hand bat', bowlStyle: '—' },
    { name: 'Beth Mooney', role: 'BAT', jersey: 6, batStyle: 'Left-hand bat', bowlStyle: '—' },
    { name: 'Ellyse Perry', role: 'AR', jersey: 8, batStyle: 'Right-hand bat', bowlStyle: 'Right-arm fast-med' },
    { name: 'Ashleigh Gardner', role: 'AR', jersey: 63, batStyle: 'Right-hand bat', bowlStyle: 'Right-arm offbreak' },
    { name: 'Tahlia McGrath', role: 'AR', jersey: 9, batStyle: 'Right-hand bat', bowlStyle: 'Right-arm medium' },
    { name: 'Phoebe Litchfield', role: 'BAT', jersey: 18, batStyle: 'Left-hand bat', bowlStyle: '—' },
    { name: 'Grace Harris', role: 'BAT', jersey: 48, batStyle: 'Right-hand bat', bowlStyle: 'Right-arm offbreak' },
    { name: 'Annabel Sutherland', role: 'AR', jersey: 14, batStyle: 'Right-hand bat', bowlStyle: 'Right-arm fast-med' },
    { name: 'Sophie Molineux', role: 'BOWL', jersey: 23, batStyle: 'Left-hand bat', bowlStyle: 'Left-arm orthodox' },
    { name: 'Megan Schutt', role: 'BOWL', jersey: 3, batStyle: 'Right-hand bat', bowlStyle: 'Right-arm fast-med' },
    { name: 'Alana King', role: 'BOWL', jersey: 27, batStyle: 'Right-hand bat', bowlStyle: 'Legbreak' },
  ], ['Megan Schutt', 'Ellyse Perry', 'Ashleigh Gardner', 'Annabel Sutherland', 'Alana King']),

  'ENG-W': makeTeam('ENG-W', 'England Women', 'ENG-W', '🏴󠁧󠁢󠁥󠁮󠁧󠁿', 'women', '#f43f5e', [
    { name: 'Danni Wyatt-Hodge', role: 'BAT', jersey: 28, batStyle: 'Right-hand bat', bowlStyle: 'Right-arm offbreak' },
    { name: 'Sophia Dunkley', role: 'BAT', jersey: 47, batStyle: 'Right-hand bat', bowlStyle: 'Legbreak' },
    { name: 'Nat Sciver-Brunt', role: 'AR', jersey: 39, batStyle: 'Right-hand bat', bowlStyle: 'Right-arm fast-med' },
    { name: 'Heather Knight', role: 'BAT', isCaptain: true, jersey: 5, batStyle: 'Right-hand bat', bowlStyle: 'Right-arm offbreak' },
    { name: 'Amy Jones', role: 'WK', isWicketKeeper: true, jersey: 40, batStyle: 'Right-hand bat', bowlStyle: '—' },
    { name: 'Alice Capsey', role: 'AR', jersey: 64, batStyle: 'Right-hand bat', bowlStyle: 'Right-arm offbreak' },
    { name: 'Charlie Dean', role: 'AR', jersey: 24, batStyle: 'Right-hand bat', bowlStyle: 'Right-arm offbreak' },
    { name: 'Sophie Ecclestone', role: 'BOWL', jersey: 19, batStyle: 'Right-hand bat', bowlStyle: 'Left-arm orthodox' },
    { name: 'Sarah Glenn', role: 'BOWL', jersey: 3, batStyle: 'Right-hand bat', bowlStyle: 'Legbreak' },
    { name: 'Lauren Bell', role: 'BOWL', jersey: 63, batStyle: 'Right-hand bat', bowlStyle: 'Right-arm fast-med' },
    { name: 'Kate Cross', role: 'BOWL', jersey: 16, batStyle: 'Right-hand bat', bowlStyle: 'Right-arm fast-med' },
  ], ['Lauren Bell', 'Kate Cross', 'Nat Sciver-Brunt', 'Sophie Ecclestone', 'Sarah Glenn']),

  'SA-W': makeTeam('SA-W', 'South Africa Women', 'SA-W', '🇿🇦', 'women', '#22c55e', [
    { name: 'Laura Wolvaardt', role: 'BAT', isCaptain: true, jersey: 14, batStyle: 'Right-hand bat', bowlStyle: '—' },
    { name: 'Tazmin Brits', role: 'BAT', jersey: 1, batStyle: 'Right-hand bat', bowlStyle: '—' },
    { name: 'Marizanne Kapp', role: 'AR', jersey: 7, batStyle: 'Right-hand bat', bowlStyle: 'Right-arm fast-med' },
    { name: 'Sune Luus', role: 'AR', jersey: 96, batStyle: 'Right-hand bat', bowlStyle: 'Legbreak' },
    { name: 'Anneke Bosch', role: 'BAT', jersey: 27, batStyle: 'Right-hand bat', bowlStyle: 'Right-arm medium' },
    { name: 'Chloe Tryon', role: 'AR', jersey: 25, batStyle: 'Right-hand bat', bowlStyle: 'Left-arm orthodox' },
    { name: 'Sinalo Jafta', role: 'WK', isWicketKeeper: true, jersey: 10, batStyle: 'Right-hand bat', bowlStyle: '—' },
    { name: 'Nadine de Klerk', role: 'AR', jersey: 32, batStyle: 'Right-hand bat', bowlStyle: 'Right-arm fast-med' },
    { name: 'Nonkululeko Mlaba', role: 'BOWL', jersey: 28, batStyle: 'Right-hand bat', bowlStyle: 'Left-arm orthodox' },
    { name: 'Ayabonga Khaka', role: 'BOWL', jersey: 99, batStyle: 'Right-hand bat', bowlStyle: 'Right-arm fast-med' },
    { name: 'Masabata Klaas', role: 'BOWL', jersey: 5, batStyle: 'Right-hand bat', bowlStyle: 'Right-arm medium' },
  ], ['Marizanne Kapp', 'Ayabonga Khaka', 'Nadine de Klerk', 'Nonkululeko Mlaba', 'Masabata Klaas']),

  // ---- T20 Franchise Leagues ----
  MI: makeTeam('MI', 'Mumbai Indians', 'MI', '🔵', 'league', '#0ea5e9', [
    { name: 'Rohit Sharma', role: 'BAT', jersey: 45, batStyle: 'Right-hand bat', bowlStyle: 'Right-arm offbreak' },
    { name: 'Ryan Rickelton', role: 'WK', isWicketKeeper: true, jersey: 44, batStyle: 'Left-hand bat', bowlStyle: '—' },
    { name: 'Tilak Varma', role: 'BAT', jersey: 9, batStyle: 'Left-hand bat', bowlStyle: 'Right-arm offbreak' },
    { name: 'Suryakumar Yadav', role: 'BAT', jersey: 63, batStyle: 'Right-hand bat', bowlStyle: 'Right-arm medium' },
    { name: 'Hardik Pandya', role: 'AR', isCaptain: true, jersey: 33, batStyle: 'Right-hand bat', bowlStyle: 'Right-arm fast-med' },
    { name: 'Naman Dhir', role: 'AR', jersey: 19, batStyle: 'Right-hand bat', bowlStyle: 'Right-arm offbreak' },
    { name: 'Mitchell Santner', role: 'AR', jersey: 74, batStyle: 'Left-hand bat', bowlStyle: 'Left-arm orthodox' },
    { name: 'Deepak Chahar', role: 'BOWL', jersey: 90, batStyle: 'Right-hand bat', bowlStyle: 'Right-arm fast-med' },
    { name: 'Trent Boult', role: 'BOWL', jersey: 18, batStyle: 'Right-hand bat', bowlStyle: 'Left-arm fast-med' },
    { name: 'Jasprit Bumrah', role: 'BOWL', jersey: 93, batStyle: 'Right-hand bat', bowlStyle: 'Right-arm fast' },
    { name: 'Karn Sharma', role: 'BOWL', jersey: 3, batStyle: 'Left-hand bat', bowlStyle: 'Legbreak' },
  ], ['Jasprit Bumrah', 'Trent Boult', 'Hardik Pandya', 'Deepak Chahar', 'Mitchell Santner']),

  CSK: makeTeam('CSK', 'Chennai Super Kings', 'CSK', '🟡', 'league', '#facc15', [
    { name: 'Ruturaj Gaikwad', role: 'BAT', isCaptain: true, jersey: 31, batStyle: 'Right-hand bat', bowlStyle: '—' },
    { name: 'Devon Conway', role: 'BAT', jersey: 88, batStyle: 'Left-hand bat', bowlStyle: '—' },
    { name: 'Rachin Ravindra', role: 'AR', jersey: 8, batStyle: 'Left-hand bat', bowlStyle: 'Left-arm orthodox' },
    { name: 'Shivam Dube', role: 'AR', jersey: 25, batStyle: 'Left-hand bat', bowlStyle: 'Right-arm medium' },
    { name: 'Ravindra Jadeja', role: 'AR', jersey: 8, batStyle: 'Left-hand bat', bowlStyle: 'Left-arm orthodox' },
    { name: 'MS Dhoni', role: 'WK', isWicketKeeper: true, jersey: 7, batStyle: 'Right-hand bat', bowlStyle: '—' },
    { name: 'Sam Curran', role: 'AR', jersey: 58, batStyle: 'Left-hand bat', bowlStyle: 'Left-arm fast-med' },
    { name: 'Ravichandran Ashwin', role: 'AR', jersey: 99, batStyle: 'Right-hand bat', bowlStyle: 'Right-arm offbreak' },
    { name: 'Noor Ahmad', role: 'BOWL', jersey: 15, batStyle: 'Right-hand bat', bowlStyle: 'Left-arm wrist-spin' },
    { name: 'Matheesha Pathirana', role: 'BOWL', jersey: 81, batStyle: 'Right-hand bat', bowlStyle: 'Right-arm fast' },
    { name: 'Khaleel Ahmed', role: 'BOWL', jersey: 71, batStyle: 'Right-hand bat', bowlStyle: 'Left-arm fast-med' },
  ], ['Matheesha Pathirana', 'Khaleel Ahmed', 'Ravindra Jadeja', 'Noor Ahmad', 'Sam Curran']),

  RCB: makeTeam('RCB', 'Royal Challengers Bengaluru', 'RCB', '🔴', 'league', '#ef4444', [
    { name: 'Phil Salt', role: 'WK', isWicketKeeper: true, jersey: 61, batStyle: 'Right-hand bat', bowlStyle: '—' },
    { name: 'Virat Kohli', role: 'BAT', jersey: 18, batStyle: 'Right-hand bat', bowlStyle: 'Right-arm medium' },
    { name: 'Rajat Patidar', role: 'BAT', isCaptain: true, jersey: 97, batStyle: 'Right-hand bat', bowlStyle: '—' },
    { name: 'Liam Livingstone', role: 'AR', jersey: 23, batStyle: 'Right-hand bat', bowlStyle: 'Legbreak' },
    { name: 'Jitesh Sharma', role: 'BAT', jersey: 99, batStyle: 'Right-hand bat', bowlStyle: '—' },
    { name: 'Tim David', role: 'BAT', jersey: 85, batStyle: 'Right-hand bat', bowlStyle: 'Right-arm offbreak' },
    { name: 'Krunal Pandya', role: 'AR', jersey: 24, batStyle: 'Left-hand bat', bowlStyle: 'Left-arm orthodox' },
    { name: 'Bhuvneshwar Kumar', role: 'BOWL', jersey: 15, batStyle: 'Right-hand bat', bowlStyle: 'Right-arm fast-med' },
    { name: 'Josh Hazlewood', role: 'BOWL', jersey: 38, batStyle: 'Left-hand bat', bowlStyle: 'Right-arm fast-med' },
    { name: 'Yash Dayal', role: 'BOWL', jersey: 103, batStyle: 'Right-hand bat', bowlStyle: 'Left-arm fast-med' },
    { name: 'Suyash Sharma', role: 'BOWL', jersey: 5, batStyle: 'Right-hand bat', bowlStyle: 'Legbreak' },
  ], ['Josh Hazlewood', 'Bhuvneshwar Kumar', 'Yash Dayal', 'Krunal Pandya', 'Suyash Sharma']),

  KKR: makeTeam('KKR', 'Kolkata Knight Riders', 'KKR', '🟣', 'league', '#a855f7', [
    { name: 'Sunil Narine', role: 'AR', jersey: 74, batStyle: 'Left-hand bat', bowlStyle: 'Right-arm offbreak' },
    { name: 'Quinton de Kock', role: 'WK', isWicketKeeper: true, jersey: 12, batStyle: 'Left-hand bat', bowlStyle: '—' },
    { name: 'Ajinkya Rahane', role: 'BAT', isCaptain: true, jersey: 27, batStyle: 'Right-hand bat', bowlStyle: '—' },
    { name: 'Venkatesh Iyer', role: 'AR', jersey: 25, batStyle: 'Left-hand bat', bowlStyle: 'Right-arm medium' },
    { name: 'Rinku Singh', role: 'BAT', jersey: 35, batStyle: 'Left-hand bat', bowlStyle: '—' },
    { name: 'Andre Russell', role: 'AR', jersey: 12, batStyle: 'Right-hand bat', bowlStyle: 'Right-arm fast' },
    { name: 'Ramandeep Singh', role: 'AR', jersey: 69, batStyle: 'Right-hand bat', bowlStyle: 'Right-arm medium' },
    { name: 'Harshit Rana', role: 'BOWL', jersey: 22, batStyle: 'Right-hand bat', bowlStyle: 'Right-arm fast' },
    { name: 'Spencer Johnson', role: 'BOWL', jersey: 45, batStyle: 'Left-hand bat', bowlStyle: 'Left-arm fast' },
    { name: 'Varun Chakaravarthy', role: 'BOWL', jersey: 29, batStyle: 'Right-hand bat', bowlStyle: 'Legbreak' },
    { name: 'Vaibhav Arora', role: 'BOWL', jersey: 14, batStyle: 'Right-hand bat', bowlStyle: 'Right-arm fast-med' },
  ], ['Harshit Rana', 'Varun Chakaravarthy', 'Sunil Narine', 'Andre Russell', 'Spencer Johnson']),

  SIX: makeTeam('SIX', 'Sydney Sixers', 'SIX', '🩷', 'league', '#ec4899', [
    { name: 'Josh Philippe', role: 'WK', isWicketKeeper: true, jersey: 22, batStyle: 'Right-hand bat', bowlStyle: '—' },
    { name: 'James Vince', role: 'BAT', jersey: 14, batStyle: 'Right-hand bat', bowlStyle: '—' },
    { name: 'Moises Henriques', role: 'AR', isCaptain: true, jersey: 21, batStyle: 'Right-hand bat', bowlStyle: 'Right-arm fast-med' },
    { name: 'Jordan Silk', role: 'BAT', jersey: 14, batStyle: 'Right-hand bat', bowlStyle: '—' },
    { name: 'Jack Edwards', role: 'AR', jersey: 18, batStyle: 'Right-hand bat', bowlStyle: 'Right-arm fast-med' },
    { name: 'Hayden Kerr', role: 'AR', jersey: 46, batStyle: 'Right-hand bat', bowlStyle: 'Left-arm fast-med' },
    { name: 'Sean Abbott', role: 'BOWL', jersey: 77, batStyle: 'Right-hand bat', bowlStyle: 'Right-arm fast-med' },
    { name: 'Ben Dwarshuis', role: 'BOWL', jersey: 27, batStyle: 'Left-hand bat', bowlStyle: 'Left-arm fast-med' },
    { name: 'Todd Murphy', role: 'BOWL', jersey: 36, batStyle: 'Left-hand bat', bowlStyle: 'Right-arm offbreak' },
    { name: 'Jackson Bird', role: 'BOWL', jersey: 33, batStyle: 'Right-hand bat', bowlStyle: 'Right-arm fast-med' },
    { name: 'Steve O’Keefe', role: 'BOWL', jersey: 72, batStyle: 'Right-hand bat', bowlStyle: 'Left-arm orthodox' },
  ], ['Sean Abbott', 'Ben Dwarshuis', 'Hayden Kerr', 'Todd Murphy', 'Jackson Bird']),

  SCO: makeTeam('SCO', 'Perth Scorchers', 'SCO', '🟠', 'league', '#f97316', [
    { name: 'Finn Allen', role: 'BAT', jersey: 16, batStyle: 'Right-hand bat', bowlStyle: '—' },
    { name: 'Josh Inglis', role: 'WK', isWicketKeeper: true, jersey: 48, batStyle: 'Right-hand bat', bowlStyle: '—' },
    { name: 'Ashton Turner', role: 'BAT', isCaptain: true, jersey: 17, batStyle: 'Right-hand bat', bowlStyle: 'Right-arm offbreak' },
    { name: 'Cooper Connolly', role: 'AR', jersey: 31, batStyle: 'Left-hand bat', bowlStyle: 'Left-arm orthodox' },
    { name: 'Aaron Hardie', role: 'AR', jersey: 20, batStyle: 'Right-hand bat', bowlStyle: 'Right-arm fast-med' },
    { name: 'Nick Hobson', role: 'BAT', jersey: 3, batStyle: 'Left-hand bat', bowlStyle: '—' },
    { name: 'Jhye Richardson', role: 'BOWL', jersey: 60, batStyle: 'Right-hand bat', bowlStyle: 'Right-arm fast' },
    { name: 'Jason Behrendorff', role: 'BOWL', jersey: 5, batStyle: 'Right-hand bat', bowlStyle: 'Left-arm fast-med' },
    { name: 'Andrew Tye', role: 'BOWL', jersey: 68, batStyle: 'Right-hand bat', bowlStyle: 'Right-arm fast-med' },
    { name: 'Lance Morris', role: 'BOWL', jersey: 28, batStyle: 'Right-hand bat', bowlStyle: 'Right-arm fast' },
    { name: 'Matthew Kelly', role: 'BOWL', jersey: 11, batStyle: 'Right-hand bat', bowlStyle: 'Right-arm fast-med' },
  ], ['Jhye Richardson', 'Jason Behrendorff', 'Lance Morris', 'Andrew Tye', 'Aaron Hardie']),

  MICT: makeTeam('MICT', 'MI Cape Town', 'MICT', '🔵', 'league', '#0284c7', [
    { name: 'Ryan Rickelton', role: 'WK', isWicketKeeper: true, jersey: 44, batStyle: 'Left-hand bat', bowlStyle: '—' },
    { name: 'Rassie van der Dussen', role: 'BAT', jersey: 72, batStyle: 'Right-hand bat', bowlStyle: '—' },
    { name: 'Dewald Brevis', role: 'BAT', jersey: 17, batStyle: 'Right-hand bat', bowlStyle: 'Legbreak' },
    { name: 'George Linde', role: 'AR', jersey: 27, batStyle: 'Left-hand bat', bowlStyle: 'Left-arm orthodox' },
    { name: 'Rashid Khan', role: 'AR', isCaptain: true, jersey: 19, batStyle: 'Right-hand bat', bowlStyle: 'Legbreak' },
    { name: 'Delano Potgieter', role: 'AR', jersey: 52, batStyle: 'Left-hand bat', bowlStyle: 'Right-arm medium' },
    { name: 'Corbin Bosch', role: 'AR', jersey: 37, batStyle: 'Right-hand bat', bowlStyle: 'Right-arm fast-med' },
    { name: 'Trent Boult', role: 'BOWL', jersey: 18, batStyle: 'Right-hand bat', bowlStyle: 'Left-arm fast-med' },
    { name: 'Kagiso Rabada', role: 'BOWL', jersey: 25, batStyle: 'Left-hand bat', bowlStyle: 'Right-arm fast' },
    { name: 'Nuwan Thushara', role: 'BOWL', jersey: 53, batStyle: 'Right-hand bat', bowlStyle: 'Right-arm fast-med' },
    { name: 'Reeza Hendricks', role: 'BAT', jersey: 17, batStyle: 'Right-hand bat', bowlStyle: '—' },
  ], ['Kagiso Rabada', 'Trent Boult', 'Rashid Khan', 'George Linde', 'Corbin Bosch']),

  SEC: makeTeam('SEC', 'Sunrisers Eastern Cape', 'SEC', '🟠', 'league', '#f97316', [
    { name: 'Zak Crawley', role: 'BAT', jersey: 16, batStyle: 'Right-hand bat', bowlStyle: '—' },
    { name: 'David Bedingham', role: 'BAT', jersey: 12, batStyle: 'Right-hand bat', bowlStyle: '—' },
    { name: 'Aiden Markram', role: 'AR', isCaptain: true, jersey: 4, batStyle: 'Right-hand bat', bowlStyle: 'Right-arm offbreak' },
    { name: 'Tristan Stubbs', role: 'WK', isWicketKeeper: true, jersey: 30, batStyle: 'Right-hand bat', bowlStyle: 'Right-arm offbreak' },
    { name: 'Tom Abell', role: 'BAT', jersey: 21, batStyle: 'Right-hand bat', bowlStyle: 'Right-arm medium' },
    { name: 'Marco Jansen', role: 'AR', jersey: 70, batStyle: 'Right-hand bat', bowlStyle: 'Left-arm fast' },
    { name: 'Liam Dawson', role: 'AR', jersey: 83, batStyle: 'Right-hand bat', bowlStyle: 'Left-arm orthodox' },
    { name: 'Simon Harmer', role: 'BOWL', jersey: 11, batStyle: 'Right-hand bat', bowlStyle: 'Right-arm offbreak' },
    { name: 'Ottneil Baartman', role: 'BOWL', jersey: 37, batStyle: 'Right-hand bat', bowlStyle: 'Right-arm fast-med' },
    { name: 'Richard Gleeson', role: 'BOWL', jersey: 7, batStyle: 'Right-hand bat', bowlStyle: 'Right-arm fast-med' },
    { name: 'Jordan Hermann', role: 'BAT', jersey: 18, batStyle: 'Left-hand bat', bowlStyle: '—' },
  ], ['Marco Jansen', 'Ottneil Baartman', 'Simon Harmer', 'Richard Gleeson', 'Liam Dawson']),
};

const VENUES = {
  wankhede: {
    name: 'Wankhede Stadium',
    city: 'Mumbai, India 🇮🇳',
    capacity: 33108,
    fillPct: 0.94,
    pitch: 'True bounce, fast outfield — batters paradise under lights with gentle evening sea breeze.',
    weather: { emoji: '🌙', condition: 'Clear & Humid', tempC: 29, humidity: 68, windKmh: 14 },
  },
  dypatil: {
    name: 'DY Patil Stadium',
    city: 'Navi Mumbai, India 🇮🇳',
    capacity: 55000,
    fillPct: 0.89,
    pitch: 'Flat track with good carry early; dew likely in the second innings.',
    weather: { emoji: '🌤️', condition: 'Partly Cloudy', tempC: 30, humidity: 64, windKmh: 12 },
  },
  edengardens: {
    name: 'Eden Gardens',
    city: 'Kolkata, India 🇮🇳',
    capacity: 68000,
    fillPct: 0.93,
    pitch: 'Sporting surface — crisp seam movement with the new ball, high scoring once set.',
    weather: { emoji: '🌃', condition: 'Pleasant Evening', tempC: 26, humidity: 58, windKmh: 10 },
  },
  mcg: {
    name: 'Melbourne Cricket Ground',
    city: 'Melbourne, Australia 🇦🇺',
    capacity: 100024,
    fillPct: 0.87,
    pitch: 'Classic MCG drop-in pitch — lively bounce for pacers, value for drives through cover.',
    weather: { emoji: '☀️', condition: 'Sunny & Crisp', tempC: 22, humidity: 42, windKmh: 19 },
  },
  chinnaswamy: {
    name: 'M. Chinnaswamy Stadium',
    city: 'Bengaluru, India 🇮🇳',
    capacity: 40000,
    fillPct: 0.97,
    pitch: 'Short boundaries and lightning outfield — expect a six-fest!',
    weather: { emoji: '🌬️', condition: 'Cool & Breezy', tempC: 24, humidity: 52, windKmh: 16 },
  },
  lords: {
    name: "Lord's Cricket Ground",
    city: 'London, England 🏴󠁧󠁢󠁥󠁮󠁧󠁿',
    capacity: 31100,
    fillPct: 0.85,
    pitch: 'Famous slope aids swing early; rewards disciplined bowling and late cuts.',
    weather: { emoji: '⛅', condition: 'Overcast', tempC: 18, humidity: 61, windKmh: 17 },
  },
  scg: {
    name: 'Sydney Cricket Ground',
    city: 'Sydney, Australia 🇦🇺',
    capacity: 48000,
    fillPct: 0.83,
    pitch: 'Even pace early, brings wrist spinners into play during the middle overs.',
    weather: { emoji: '☀️', condition: 'Warm Night', tempC: 25, humidity: 55, windKmh: 15 },
  },
  newlands: {
    name: 'Newlands Cricket Ground',
    city: 'Cape Town, South Africa 🇿🇦',
    capacity: 25000,
    fillPct: 0.91,
    pitch: 'Table Mountain breeze swings the new ball; true bounce through the deck.',
    weather: { emoji: '🌊', condition: 'Coastal Breeze', tempC: 23, humidity: 59, windKmh: 21 },
  },
};

const MATCH_FIXTURES = [
  {
    id: 'demo',
    title: 'India vs Australia',
    shortTitle: 'IND vs AUS',
    seriesLabel: "🏆 T20I Bilateral · 3rd T20I Decider",
    format: 'T20I',
    category: 'men',
    oversPerInnings: 10,
    teamACode: 'IND',
    teamBCode: 'AUS',
    venueKey: 'wankhede',
    tossWinner: 'India',
    tossDecision: 'bat',
    preSeedOvers: 2,
  },
  {
    id: 'ind-w-aus-w',
    title: 'India Women vs Australia Women',
    shortTitle: 'IND-W vs AUS-W',
    seriesLabel: "👑 Women's T20I Series · Final",
    format: 'WT20I',
    category: 'women',
    oversPerInnings: 10,
    teamACode: 'IND-W',
    teamBCode: 'AUS-W',
    venueKey: 'dypatil',
    tossWinner: 'Australia Women',
    tossDecision: 'bowl',
    preSeedOvers: 3,
  },
  {
    id: 'ipl-mi-csk',
    title: 'Mumbai Indians vs Chennai Super Kings',
    shortTitle: 'MI vs CSK',
    seriesLabel: '🔥 TATA IPL · El Clásico',
    format: 'IPL',
    category: 'league',
    oversPerInnings: 10,
    teamACode: 'MI',
    teamBCode: 'CSK',
    venueKey: 'wankhede',
    tossWinner: 'Chennai Super Kings',
    tossDecision: 'bowl',
    preSeedOvers: 4,
  },
  {
    id: 'ipl-rcb-kkr',
    title: 'Royal Challengers Bengaluru vs Kolkata Knight Riders',
    shortTitle: 'RCB vs KKR',
    seriesLabel: '⚡ TATA IPL · Match 12',
    format: 'IPL',
    category: 'league',
    oversPerInnings: 10,
    teamACode: 'RCB',
    teamBCode: 'KKR',
    venueKey: 'chinnaswamy',
    tossWinner: 'Royal Challengers Bengaluru',
    tossDecision: 'bat',
    preSeedOvers: 2,
  },
  {
    id: 'ind-eng-odi',
    title: 'India vs England',
    shortTitle: 'IND vs ENG',
    seriesLabel: "🎯 Men's ODI Super Series · Match 2",
    format: 'ODI',
    category: 'men',
    oversPerInnings: 10,
    teamACode: 'IND',
    teamBCode: 'ENG',
    venueKey: 'edengardens',
    tossWinner: 'England',
    tossDecision: 'bowl',
    preSeedOvers: 5,
  },
  {
    id: 'ind-aus-test',
    title: 'India vs Australia · WTC Test',
    shortTitle: 'IND vs AUS',
    seriesLabel: '🏏 Border-Gavaskar Trophy · Day 3',
    format: 'TEST',
    category: 'men',
    oversPerInnings: 12,
    teamACode: 'IND',
    teamBCode: 'AUS',
    venueKey: 'mcg',
    tossWinner: 'India',
    tossDecision: 'bat',
    preSeedOvers: 6,
  },
  {
    id: 'eng-w-sa-w',
    title: 'England Women vs South Africa Women',
    shortTitle: 'ENG-W vs SA-W',
    seriesLabel: "👑 Women's ODI Championship",
    format: 'WODI',
    category: 'women',
    oversPerInnings: 10,
    teamACode: 'ENG-W',
    teamBCode: 'SA-W',
    venueKey: 'lords',
    tossWinner: 'South Africa Women',
    tossDecision: 'bat',
    preSeedOvers: 3,
  },
  {
    id: 'bbl-six-sco',
    title: 'Sydney Sixers vs Perth Scorchers',
    shortTitle: 'SIX vs SCO',
    seriesLabel: '🦘 KFC Big Bash League · Final Rematch',
    format: 'BBL',
    category: 'league',
    oversPerInnings: 10,
    teamACode: 'SIX',
    teamBCode: 'SCO',
    venueKey: 'scg',
    tossWinner: 'Sydney Sixers',
    tossDecision: 'bat',
    preSeedOvers: 4,
  },
  {
    id: 'sa20-mic-sec',
    title: 'MI Cape Town vs Sunrisers Eastern Cape',
    shortTitle: 'MICT vs SEC',
    seriesLabel: '🇿🇦 Betway SA20 · Match 9',
    format: 'SA20',
    category: 'league',
    oversPerInnings: 10,
    teamACode: 'MICT',
    teamBCode: 'SEC',
    venueKey: 'newlands',
    tossWinner: 'MI Cape Town',
    tossDecision: 'bat',
    preSeedOvers: 3,
  },
];

function getTeamByNameOrCode(key) {
  if (!key) return TEAMS.IND;
  if (TEAMS[key]) return TEAMS[key];
  const lower = String(key).toLowerCase();
  return Object.values(TEAMS).find(
    (t) => t.name.toLowerCase() === lower || t.shortName.toLowerCase() === lower
  ) || TEAMS.IND;
}

function getFixtureById(id) {
  return MATCH_FIXTURES.find((f) => f.id === id) || null;
}

function getVenueForMatch(id) {
  const f = getFixtureById(id);
  const v = f ? VENUES[f.venueKey] : VENUES.wankhede;
  const attendance = Math.round(v.capacity * v.fillPct);
  return {
    ...v,
    attendance,
    fillPercent: Math.round(v.fillPct * 100),
  };
}

function getMatchMetadata(matchId) {
  const f = getFixtureById(matchId);
  if (!f) return null;
  const teamA = TEAMS[f.teamACode];
  const teamB = TEAMS[f.teamBCode];
  const venue = getVenueForMatch(matchId);
  return {
    fixtureId: f.id,
    seriesLabel: f.seriesLabel,
    category: f.category,
    format: f.format,
    teamAFlag: teamA.flag,
    teamBFlag: teamB.flag,
    teamAColor: teamA.accentHex,
    teamBColor: teamB.accentHex,
    teamAXI: teamA.xi,
    teamBXI: teamB.xi,
    toss: {
      winner: f.tossWinner,
      winnerShort: getTeamByNameOrCode(f.tossWinner).shortName,
      winnerFlag: getTeamByNameOrCode(f.tossWinner).flag,
      decision: f.tossDecision,
      summary: `${f.tossWinner} won the toss and elected to ${f.tossDecision} first.`,
    },
    venue,
  };
}

module.exports = {
  TEAMS,
  VENUES,
  MATCH_FIXTURES,
  getTeamByNameOrCode,
  getFixtureById,
  getVenueForMatch,
  getMatchMetadata,
};
