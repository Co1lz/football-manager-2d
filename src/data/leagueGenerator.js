import { FORMATIONS, FORMATION_KEYS } from './formations.js';

const FIRST_INITIALS = [
  'A.', 'B.', 'C.', 'D.', 'E.', 'F.', 'G.', 'H.', 'I.', 'J.',
  'K.', 'L.', 'M.', 'N.', 'O.', 'P.', 'R.', 'S.', 'T.', 'V.', 'Z.',
];

const SURNAMES = [
  'Vance', 'Silva', 'Kovacic', 'Moreno', 'Bellingham', 'Saka', 'Lindqvist', 'Okafor',
  'Costa', 'Mercer', 'Hakimi', 'Delgado', 'Sato', 'Kante', 'Alvarez', 'Bauer',
  'Diallo', 'Thorne', 'Rossi', 'Mendes', 'Kamara', 'Eriksen', 'Foden', 'Gomez',
  'Navarro', 'Sterling', 'Vlahovic', 'brandt', 'Pereira', 'Saliba', 'Nunez', 'Bastoni',
  'Wirtz', 'Gallagher', 'Reijnders', 'Solanke', 'Timber', 'Akanji', 'Olise', 'Isak',
  'pedri', 'Rodri', 'Diaz', 'Konate', 'Gvardiol', 'Barella', 'Leao', 'Osimhen',
  'Kubo', 'Mitoma', 'MacAllister', 'Caicedo', 'Tonali', 'Botman', 'Watkins', 'Maddison',
].map((s) => s.charAt(0).toUpperCase() + s.slice(1));

export const CLUB_TEMPLATES = [
  {
    id: 'user-club',
    name: 'Northgate FC',
    shortName: 'NGF',
    primaryColor: '#0ea5e9',
    secondaryColor: '#f8fafc',
    textColor: '#ffffff',
    strength: 77,
    isUser: true,
  },
  {
    id: 'club-2',
    name: 'Crown City',
    shortName: 'CRC',
    primaryColor: '#f59e0b',
    secondaryColor: '#0f172a',
    textColor: '#0f172a',
    strength: 82,
  },
  {
    id: 'club-3',
    name: 'Ironvale Utd',
    shortName: 'IRV',
    primaryColor: '#ef4444',
    secondaryColor: '#fef2f2',
    textColor: '#ffffff',
    strength: 81,
  },
  {
    id: 'club-4',
    name: 'Metro Sporting',
    shortName: 'MTS',
    primaryColor: '#ec4899',
    secondaryColor: '#fdf2f8',
    textColor: '#ffffff',
    strength: 79,
  },
  {
    id: 'club-5',
    name: 'St. Jude Dynamo',
    shortName: 'SJD',
    primaryColor: '#6366f1',
    secondaryColor: '#e0e7ff',
    textColor: '#ffffff',
    strength: 78,
  },
  {
    id: 'club-6',
    name: 'Harbor Wanderers',
    shortName: 'HBW',
    primaryColor: '#8b5cf6',
    secondaryColor: '#f5f3ff',
    textColor: '#ffffff',
    strength: 76,
  },
  {
    id: 'club-7',
    name: 'Vanguard Athletic',
    shortName: 'VAN',
    primaryColor: '#eab308',
    secondaryColor: '#111827',
    textColor: '#0f172a',
    strength: 76,
  },
  {
    id: 'club-8',
    name: 'Albion Rovers',
    shortName: 'ALB',
    primaryColor: '#f97316',
    secondaryColor: '#fff7ed',
    textColor: '#ffffff',
    strength: 75,
  },
  {
    id: 'club-9',
    name: 'Blackwater FC',
    shortName: 'BWF',
    primaryColor: '#e2e8f0',
    secondaryColor: '#0f172a',
    textColor: '#0f172a',
    strength: 74,
  },
  {
    id: 'club-10',
    name: 'Redbridge Town',
    shortName: 'RBT',
    primaryColor: '#fb7185',
    secondaryColor: '#1f2937',
    textColor: '#0f172a',
    strength: 73,
  },
];

let uidCounter = 100;
function nextId(prefix) {
  uidCounter += 1;
  return `${prefix}-${Date.now().toString(36).slice(-4)}-${uidCounter}`;
}

function clamp(val, min, max) {
  return Math.max(min, Math.min(max, Math.round(val)));
}

function randInt(min, max) {
  return Math.floor(Math.random() * (max - min + 1)) + min;
}

export function computeOverall(role, attack, defense, pace, stamina) {
  if (role === 'GK') {
    return clamp(defense * 0.68 + stamina * 0.14 + pace * 0.12 + attack * 0.06, 50, 96);
  }
  if (role === 'DEF') {
    return clamp(defense * 0.54 + pace * 0.20 + stamina * 0.18 + attack * 0.08, 50, 96);
  }
  if (role === 'MID') {
    return clamp(attack * 0.35 + defense * 0.27 + pace * 0.19 + stamina * 0.19, 50, 96);
  }
  return clamp(attack * 0.56 + pace * 0.24 + stamina * 0.13 + defense * 0.07, 50, 96);
}

export function computeMarketValue(overall, age) {
  const base = Math.pow(Math.max(1, overall - 56), 1.92) * 0.014;
  const ageFactor = age <= 23 ? 1.18 : age <= 27 ? 1.05 : age <= 30 ? 0.88 : 0.68;
  const val = Math.max(0.8, base * ageFactor);
  return Math.round(val * 10) / 10;
}

export function generatePlayer({
  role,
  targetOverall = 76,
  shirtNumber = 9,
  inStartingXI = false,
  slotIndex = null,
  usedNames = new Set(),
}) {
  let name = '';
  for (let attempt = 0; attempt < 15; attempt += 1) {
    const candidate = `${FIRST_INITIALS[randInt(0, FIRST_INITIALS.length - 1)]} ${
      SURNAMES[randInt(0, SURNAMES.length - 1)]
    }`;
    if (!usedNames.has(candidate) || attempt === 14) {
      name = candidate;
      usedNames.add(candidate);
      break;
    }
  }

  const spread = () => randInt(-5, 5);
  let attack = targetOverall;
  let defense = targetOverall;
  let pace = clamp(targetOverall + spread(), 54, 94);
  let stamina = clamp(targetOverall + randInt(-4, 6), 58, 94);

  if (role === 'GK') {
    defense = clamp(targetOverall + randInt(1, 5), 60, 94);
    attack = randInt(24, 42);
    pace = clamp(targetOverall - randInt(8, 16), 46, 78);
    stamina = clamp(targetOverall - randInt(2, 8), 58, 86);
  } else if (role === 'DEF') {
    defense = clamp(targetOverall + randInt(1, 5), 58, 93);
    attack = clamp(targetOverall - randInt(18, 28), 38, 74);
    pace = clamp(targetOverall + randInt(-4, 4), 56, 90);
  } else if (role === 'MID') {
    attack = clamp(targetOverall + randInt(-2, 4), 58, 92);
    defense = clamp(targetOverall + randInt(-5, 3), 52, 88);
    pace = clamp(targetOverall + randInt(-3, 4), 58, 91);
  } else {
    attack = clamp(targetOverall + randInt(1, 6), 60, 95);
    defense = clamp(targetOverall - randInt(24, 34), 30, 64);
    pace = clamp(targetOverall + randInt(0, 6), 62, 95);
  }

  const overall = computeOverall(role, attack, defense, pace, stamina);
  const age = randInt(19, 32);
  const value = computeMarketValue(overall, age);

  return {
    id: nextId('ply'),
    name,
    age,
    role,
    shirtNumber,
    inStartingXI,
    slotIndex,
    attack,
    defense,
    pace,
    stamina,
    condition: 100,
    overall,
    value,
    stats: {
      apps: 0,
      goals: 0,
      assists: 0,
      yellows: 0,
    },
  };
}

const DEFAULT_SHIRTS_433 = [1, 3, 4, 5, 2, 6, 8, 10, 11, 9, 7];
const BENCH_BLUEPRINT = [
  { role: 'GK', shirt: 13 },
  { role: 'DEF', shirt: 14 },
  { role: 'DEF', shirt: 15 },
  { role: 'MID', shirt: 16 },
  { role: 'MID', shirt: 18 },
  { role: 'FWD', shirt: 19 },
  { role: 'FWD', shirt: 20 },
];

export function generateSquadForClub(formationKey, baseStrength, benchSize = 7) {
  const formation = FORMATIONS[formationKey] || FORMATIONS['4-3-3'];
  const usedNames = new Set();
  const squad = [];

  formation.slots.forEach((slotDef, idx) => {
    const shirt = DEFAULT_SHIRTS_433[idx] || idx + 1;
    const targetOverall = baseStrength + randInt(-2, 3);
    squad.push(
      generatePlayer({
        role: slotDef.role,
        targetOverall,
        shirtNumber: shirt,
        inStartingXI: true,
        slotIndex: idx,
        usedNames,
      })
    );
  });

  for (let i = 0; i < benchSize; i += 1) {
    const spec = BENCH_BLUEPRINT[i % BENCH_BLUEPRINT.length];
    squad.push(
      generatePlayer({
        role: spec.role,
        targetOverall: baseStrength + randInt(-4, 1),
        shirtNumber: spec.shirt + Math.floor(i / BENCH_BLUEPRINT.length) * 10,
        inStartingXI: false,
        slotIndex: null,
        usedNames,
      })
    );
  }

  return squad;
}

export function generateTransferMarket(count = 20) {
  const roles = [
    'GK', 'GK', 'GK',
    'DEF', 'DEF', 'DEF', 'DEF', 'DEF', 'DEF',
    'MID', 'MID', 'MID', 'MID', 'MID', 'MID',
    'FWD', 'FWD', 'FWD', 'FWD', 'FWD',
  ];
  const tiers = [72, 74, 75, 76, 77, 78, 79, 80, 81, 83, 85];
  const usedNames = new Set();
  const list = [];

  for (let i = 0; i < count; i += 1) {
    const role = roles[i % roles.length];
    const targetOverall = tiers[randInt(0, tiers.length - 1)];
    list.push(
      generatePlayer({
        role,
        targetOverall,
        shirtNumber: randInt(2, 99),
        inStartingXI: false,
        slotIndex: null,
        usedNames,
      })
    );
  }

  return list.sort((a, b) => b.overall - a.overall);
}

/**
 * Standard circle-method double round-robin schedule for an even number of teams.
 * 10 clubs => 18 matchdays, 5 matches per matchday.
 */
export function generateDoubleRoundRobinFixtures(clubIds) {
  const ids = [...clubIds];
  const n = ids.length;
  const numRounds = n - 1; // 9
  const half = n / 2; // 5
  const firstHalfRounds = [];

  const rotating = ids.slice(1);

  for (let round = 0; round < numRounds; round += 1) {
    const roundPairs = [];
    const current = [ids[0], ...rotating];

    for (let i = 0; i < half; i += 1) {
      const t1 = current[i];
      const t2 = current[n - 1 - i];
      const swapHome = (round + i) % 2 === 1;
      roundPairs.push({
        homeClubId: swapHome ? t2 : t1,
        awayClubId: swapHome ? t1 : t2,
      });
    }

    firstHalfRounds.push(roundPairs);
    rotating.unshift(rotating.pop());
  }

  const allFixtures = [];
  let matchCounter = 1;

  firstHalfRounds.forEach((pairs, rIdx) => {
    const matchday = rIdx + 1;
    pairs.forEach((pair) => {
      allFixtures.push({
        id: `fix-${matchday}-${matchCounter++}`,
        matchday,
        homeClubId: pair.homeClubId,
        awayClubId: pair.awayClubId,
        played: false,
        homeGoals: null,
        awayGoals: null,
        scorers: [],
      });
    });
  });

  firstHalfRounds.forEach((pairs, rIdx) => {
    const matchday = numRounds + rIdx + 1;
    pairs.forEach((pair) => {
      allFixtures.push({
        id: `fix-${matchday}-${matchCounter++}`,
        matchday,
        homeClubId: pair.awayClubId,
        awayClubId: pair.homeClubId,
        played: false,
        homeGoals: null,
        awayGoals: null,
        scorers: [],
      });
    });
  });

  return allFixtures;
}

export function createInitialLeagueData(seasonYear = 2026) {
  const userTemplate = CLUB_TEMPLATES[0];
  const squad = generateSquadForClub('4-3-3', userTemplate.strength, 7);

  const club = {
    id: userTemplate.id,
    name: userTemplate.name,
    shortName: userTemplate.shortName,
    primaryColor: userTemplate.primaryColor,
    secondaryColor: userTemplate.secondaryColor,
    textColor: userTemplate.textColor,
    budget: 18.5,
    tactics: {
      formation: '4-3-3',
      mentality: 'Balanced',
      tempo: 'Standard',
    },
  };

  const aiClubs = CLUB_TEMPLATES.slice(1).map((tpl, idx) => {
    const formation = FORMATION_KEYS[idx % FORMATION_KEYS.length];
    return {
      id: tpl.id,
      name: tpl.name,
      shortName: tpl.shortName,
      primaryColor: tpl.primaryColor,
      secondaryColor: tpl.secondaryColor,
      textColor: tpl.textColor,
      strength: tpl.strength,
      tactics: {
        formation,
        mentality: idx % 3 === 0 ? 'Attacking' : idx % 3 === 1 ? 'Balanced' : 'Defensive',
        tempo: idx % 2 === 0 ? 'Standard' : 'Fast',
      },
      roster: generateSquadForClub(formation, tpl.strength, 5),
    };
  });

  const allClubIds = [club.id, ...aiClubs.map((c) => c.id)];
  const fixtures = generateDoubleRoundRobinFixtures(allClubIds);

  const leagueTable = CLUB_TEMPLATES.map((c) => ({
    clubId: c.id,
    name: c.name,
    shortName: c.shortName,
    primaryColor: c.primaryColor,
    secondaryColor: c.secondaryColor,
    played: 0,
    won: 0,
    drawn: 0,
    lost: 0,
    gf: 0,
    ga: 0,
    gd: 0,
    points: 0,
    form: [],
  }));

  return {
    version: 1,
    season: {
      year: seasonYear,
      currentMatchday: 1,
      totalMatchdays: 18,
      completed: false,
    },
    club,
    squad,
    aiClubs,
    leagueTable,
    fixtures,
    transferMarket: generateTransferMarket(20),
    seasonStats: {
      matchesManaged: 0,
      transfersIn: 0,
      transfersOut: 0,
      netSpend: 0,
      trophies: 0,
    },
  };
}
