import { FORMATIONS } from '../data/formations.js';
import {
  CLUB_TEMPLATES,
  createInitialLeagueData,
  generateDoubleRoundRobinFixtures,
  generateTransferMarket,
} from '../data/leagueGenerator.js';
import { simulateAiFixture } from '../engine/aiSim.js';

export const SAVE_KEY = 'apex_fm_save_v1';

function roundMoney(val) {
  return Math.round(val * 100) / 100;
}

export function sortLeagueTable(rows) {
  return [...rows].sort((a, b) => {
    if (b.points !== a.points) return b.points - a.points;
    if (b.gd !== a.gd) return b.gd - a.gd;
    if (b.gf !== a.gf) return b.gf - a.gf;
    return a.name.localeCompare(b.name);
  });
}

export function saveCareerState(state) {
  try {
    localStorage.setItem(SAVE_KEY, JSON.stringify(state));
  } catch (err) {
    console.warn('Could not write save to localStorage:', err);
  }
  return state;
}

export function loadCareerState() {
  try {
    const raw = localStorage.getItem(SAVE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (
        parsed &&
        parsed.version === 1 &&
        parsed.club &&
        Array.isArray(parsed.squad) &&
        Array.isArray(parsed.leagueTable) &&
        Array.isArray(parsed.fixtures)
      ) {
        return parsed;
      }
    }
  } catch (err) {
    console.warn('Save corrupted or unreadable, initializing new career:', err);
  }

  const fresh = createInitialLeagueData(2026);
  return saveCareerState(fresh);
}

export function resetCareerState() {
  try {
    localStorage.removeItem(SAVE_KEY);
  } catch {
    // ignore storage access issues
  }
  const fresh = createInitialLeagueData(2026);
  return saveCareerState(fresh);
}

export function getClubById(state, clubId) {
  if (clubId === state.club.id) {
    return {
      ...state.club,
      roster: state.squad,
      isUser: true,
    };
  }
  const ai = state.aiClubs.find((c) => c.id === clubId);
  return ai ? { ...ai, isUser: false } : null;
}

export function getCurrentUserFixture(state) {
  const md = state.season.currentMatchday;
  return (
    state.fixtures.find(
      (f) =>
        f.matchday === md &&
        (f.homeClubId === state.club.id || f.awayClubId === state.club.id)
    ) || null
  );
}

export function updateTactics(state, partialTactics) {
  const next = {
    ...state,
    club: {
      ...state.club,
      tactics: {
        ...state.club.tactics,
        ...partialTactics,
      },
    },
  };
  return saveCareerState(next);
}

export function updateFormation(state, formationKey) {
  if (!FORMATIONS[formationKey]) return state;
  const slots = FORMATIONS[formationKey].slots;

  // Re-assign existing 11 starters cleanly to best-fit slots in new formation
  const starters = state.squad
    .filter((p) => p.inStartingXI)
    .sort((a, b) => (a.slotIndex ?? 99) - (b.slotIndex ?? 99));
  const bench = state.squad.filter((p) => !p.inStartingXI);

  const remaining = [...starters];
  const assignedIds = new Map();

  slots.forEach((slotDef, slotIdx) => {
    // Prefer exact role match first
    let bestIdx = remaining.findIndex((p) => p.role === slotDef.role);
    if (bestIdx === -1) {
      // Fallback: avoid putting GK outfield or outfield in GK
      bestIdx = remaining.findIndex((p) =>
        slotDef.role === 'GK' ? p.role === 'GK' : p.role !== 'GK'
      );
    }
    if (bestIdx === -1) bestIdx = 0;
    const chosen = remaining.splice(bestIdx, 1)[0];
    if (chosen) {
      assignedIds.set(chosen.id, slotIdx);
    }
  });

  const nextSquad = [...starters, ...bench].map((p) => {
    if (assignedIds.has(p.id)) {
      return {
        ...p,
        inStartingXI: true,
        slotIndex: assignedIds.get(p.id),
      };
    }
    return {
      ...p,
      inStartingXI: false,
      slotIndex: null,
    };
  });

  const next = {
    ...state,
    club: {
      ...state.club,
      tactics: {
        ...state.club.tactics,
        formation: formationKey,
      },
    },
    squad: nextSquad,
  };

  return saveCareerState(next);
}

export function swapPlayers(state, playerAId, playerBId) {
  if (playerAId === playerBId) return { nextState: state, error: null };
  const playerA = state.squad.find((p) => p.id === playerAId);
  const playerB = state.squad.find((p) => p.id === playerBId);
  if (!playerA || !playerB) return { nextState: state, error: 'Player not found.' };

  // Prevent placing an outfield player in GK slot 0 or vice versa
  const aIsGkSlot = playerA.inStartingXI && playerA.slotIndex === 0;
  const bIsGkSlot = playerB.inStartingXI && playerB.slotIndex === 0;
  if ((aIsGkSlot && playerB.role !== 'GK') || (bIsGkSlot && playerA.role !== 'GK')) {
    return {
      nextState: state,
      error: 'Goalkeeper slot (GK) can only be filled by a Goalkeeper.',
    };
  }
  if (
    ((playerA.inStartingXI && !aIsGkSlot && playerB.role === 'GK') ||
      (playerB.inStartingXI && !bIsGkSlot && playerA.role === 'GK'))
  ) {
    return {
      nextState: state,
      error: 'Goalkeepers can only be swapped into the GK position.',
    };
  }

  const nextSquad = state.squad.map((p) => {
    if (p.id === playerA.id) {
      return {
        ...p,
        inStartingXI: playerB.inStartingXI,
        slotIndex: playerB.slotIndex,
      };
    }
    if (p.id === playerB.id) {
      return {
        ...p,
        inStartingXI: playerA.inStartingXI,
        slotIndex: playerA.slotIndex,
      };
    }
    return p;
  });

  const nextState = saveCareerState({
    ...state,
    squad: nextSquad,
  });
  return { nextState, error: null };
}

function findAvailableShirt(squad, preferred) {
  const taken = new Set(squad.map((p) => p.shirtNumber));
  if (!taken.has(preferred)) return preferred;
  for (let n = 2; n <= 99; n += 1) {
    if (!taken.has(n)) return n;
  }
  return 99;
}

export function buyPlayerFromMarket(state, marketPlayerId) {
  const target = state.transferMarket.find((p) => p.id === marketPlayerId);
  if (!target) {
    return { nextState: state, error: 'Player is no longer available.' };
  }
  if (state.squad.length >= 24) {
    return { nextState: state, error: 'Squad full (max 24 players). Sell a player first.' };
  }
  if (state.club.budget < target.value) {
    return {
      nextState: state,
      error: `Insufficient transfer budget ($${target.value.toFixed(1)}M needed).`,
    };
  }

  const newPlayer = {
    ...target,
    shirtNumber: findAvailableShirt(state.squad, target.shirtNumber),
    inStartingXI: false,
    slotIndex: null,
    condition: 100,
    stats: { apps: 0, goals: 0, assists: 0, yellows: 0 },
  };

  const nextState = saveCareerState({
    ...state,
    club: {
      ...state.club,
      budget: roundMoney(state.club.budget - target.value),
    },
    squad: [...state.squad, newPlayer],
    transferMarket: state.transferMarket.filter((p) => p.id !== marketPlayerId),
    seasonStats: {
      ...state.seasonStats,
      transfersIn: state.seasonStats.transfersIn + 1,
      netSpend: roundMoney(state.seasonStats.netSpend + target.value),
    },
  });

  return { nextState, error: null, player: newPlayer };
}

export function getSellValue(player) {
  return Math.max(0.5, Math.round(player.value * 0.85 * 10) / 10);
}

export function sellPlayerFromSquad(state, playerId) {
  const target = state.squad.find((p) => p.id === playerId);
  if (!target) return { nextState: state, error: 'Player not found in squad.' };

  if (state.squad.length <= 14) {
    return {
      nextState: state,
      error: 'Minimum squad size is 14 players (XI + 3 subs).',
    };
  }

  if (target.role === 'GK') {
    const gkCount = state.squad.filter((p) => p.role === 'GK').length;
    if (gkCount <= 1) {
      return {
        nextState: state,
        error: 'Cannot sell your only Goalkeeper. Sign a replacement GK first.',
      };
    }
  }

  const fee = getSellValue(target);
  let remainingSquad = state.squad.filter((p) => p.id !== playerId);

  // If sold player was in Starting XI, auto-promote best compatible bench player
  if (target.inStartingXI) {
    const benchCandidates = remainingSquad
      .filter((p) => !p.inStartingXI)
      .filter((p) => (target.slotIndex === 0 ? p.role === 'GK' : p.role !== 'GK'))
      .sort((a, b) => {
        const sameRoleA = a.role === target.role ? 1 : 0;
        const sameRoleB = b.role === target.role ? 1 : 0;
        if (sameRoleB !== sameRoleA) return sameRoleB - sameRoleA;
        return b.overall - a.overall;
      });

    const promoted = benchCandidates[0];
    if (promoted) {
      remainingSquad = remainingSquad.map((p) =>
        p.id === promoted.id
          ? { ...p, inStartingXI: true, slotIndex: target.slotIndex }
          : p
      );
    }
  }

  const marketedCopy = {
    ...target,
    inStartingXI: false,
    slotIndex: null,
  };

  const nextState = saveCareerState({
    ...state,
    club: {
      ...state.club,
      budget: roundMoney(state.club.budget + fee),
    },
    squad: remainingSquad,
    transferMarket: [marketedCopy, ...state.transferMarket].slice(0, 24),
    seasonStats: {
      ...state.seasonStats,
      transfersOut: state.seasonStats.transfersOut + 1,
      netSpend: roundMoney(state.seasonStats.netSpend - fee),
    },
  });

  return { nextState, error: null, fee, player: target };
}

export function scoutFreshMarket(state) {
  const scoutCost = 0.4;
  if (state.club.budget < scoutCost) {
    return { nextState: state, error: 'Need $0.4M scouting fee to refresh market.' };
  }
  const nextState = saveCareerState({
    ...state,
    club: {
      ...state.club,
      budget: roundMoney(state.club.budget - scoutCost),
    },
    transferMarket: generateTransferMarket(20),
  });
  return { nextState, error: null };
}

function applyResultToTableRow(row, goalsFor, goalsAgainst) {
  const won = goalsFor > goalsAgainst ? 1 : 0;
  const drawn = goalsFor === goalsAgainst ? 1 : 0;
  const lost = goalsFor < goalsAgainst ? 1 : 0;
  const pts = won * 3 + drawn;
  const badge = won ? 'W' : drawn ? 'D' : 'L';

  const gf = row.gf + goalsFor;
  const ga = row.ga + goalsAgainst;

  return {
    ...row,
    played: row.played + 1,
    won: row.won + won,
    drawn: row.drawn + drawn,
    lost: row.lost + lost,
    gf,
    ga,
    gd: gf - ga,
    points: row.points + pts,
    form: [...row.form, badge].slice(-5),
  };
}

/**
 * Commits user matchday result + simulates remaining AI fixtures in the same matchday,
 * updates leagueTable, squad stats, matchday gate revenue, and saves to localStorage.
 */
export function commitMatchdayResults(state, userMatchSummary) {
  const {
    fixtureId,
    homeGoals,
    awayGoals,
    scorers = [],
    playerUpdates = {},
  } = userMatchSummary;

  const targetFixture = state.fixtures.find((f) => f.id === fixtureId);
  if (!targetFixture || targetFixture.played) {
    return state;
  }

  const md = targetFixture.matchday;
  const tableMap = new Map(state.leagueTable.map((r) => [r.clubId, { ...r }]));

  const nextFixtures = state.fixtures.map((fix) => {
    if (fix.matchday !== md || fix.played) return fix;

    let hGoals = 0;
    let aGoals = 0;
    let fixScorers = [];

    if (fix.id === fixtureId) {
      hGoals = homeGoals;
      aGoals = awayGoals;
      fixScorers = scorers;
    } else {
      const homeAi = state.aiClubs.find((c) => c.id === fix.homeClubId);
      const awayAi = state.aiClubs.find((c) => c.id === fix.awayClubId);
      if (homeAi && awayAi) {
        const sim = simulateAiFixture(homeAi, awayAi);
        hGoals = sim.homeGoals;
        aGoals = sim.awayGoals;
        fixScorers = sim.scorers;
      }
    }

    const homeRow = tableMap.get(fix.homeClubId);
    const awayRow = tableMap.get(fix.awayClubId);
    if (homeRow) {
      tableMap.set(fix.homeClubId, applyResultToTableRow(homeRow, hGoals, aGoals));
    }
    if (awayRow) {
      tableMap.set(fix.awayClubId, applyResultToTableRow(awayRow, aGoals, hGoals));
    }

    return {
      ...fix,
      played: true,
      homeGoals: hGoals,
      awayGoals: aGoals,
      scorers: fixScorers,
    };
  });

  // Update user squad stats & post-match recovery
  const nextSquad = state.squad.map((p) => {
    const upd = playerUpdates[p.id];
    if (!upd) {
      return {
        ...p,
        condition: Math.min(100, p.condition + 14),
      };
    }
    const drainedCondition = Math.max(68, Math.min(100, Math.round(upd.endEnergy + 18)));
    return {
      ...p,
      condition: drainedCondition,
      stats: {
        apps: p.stats.apps + (upd.played ? 1 : 0),
        goals: p.stats.goals + (upd.goals || 0),
        assists: p.stats.assists + (upd.assists || 0),
        yellows: p.stats.yellows + (upd.yellows || 0),
      },
    };
  });

  const userIsHome = targetFixture.homeClubId === state.club.id;
  const userGoals = userIsHome ? homeGoals : awayGoals;
  const oppGoals = userIsHome ? awayGoals : homeGoals;
  const matchBonus = userGoals > oppGoals ? 0.55 : userGoals === oppGoals ? 0.30 : 0.18;

  const sortedTable = sortLeagueTable(Array.from(tableMap.values()));
  const isSeasonOver = md >= state.season.totalMatchdays;
  const userWonTitle = isSeasonOver && sortedTable[0]?.clubId === state.club.id;
  const titlePrize = isSeasonOver
    ? Math.max(2.0, (11 - (sortedTable.findIndex((r) => r.clubId === state.club.id) + 1)) * 1.2)
    : 0;

  const nextState = {
    ...state,
    season: {
      ...state.season,
      completed: isSeasonOver,
    },
    club: {
      ...state.club,
      budget: roundMoney(state.club.budget + matchBonus + titlePrize),
    },
    squad: nextSquad,
    leagueTable: sortedTable,
    fixtures: nextFixtures,
    seasonStats: {
      ...state.seasonStats,
      matchesManaged: state.seasonStats.matchesManaged + 1,
      trophies: state.seasonStats.trophies + (userWonTitle ? 1 : 0),
    },
  };

  return saveCareerState(nextState);
}

export function advanceToNextMatchday(state) {
  if (state.season.currentMatchday < state.season.totalMatchdays) {
    return saveCareerState({
      ...state,
      season: {
        ...state.season,
        currentMatchday: state.season.currentMatchday + 1,
      },
    });
  }

  // Start next season preserving club, squad & budget!
  const allClubIds = [state.club.id, ...state.aiClubs.map((c) => c.id)];
  const freshTable = CLUB_TEMPLATES.map((c) => ({
    clubId: c.id,
    name: c.id === state.club.id ? state.club.name : c.name,
    shortName: c.id === state.club.id ? state.club.shortName : c.shortName,
    primaryColor: c.id === state.club.id ? state.club.primaryColor : c.primaryColor,
    secondaryColor: c.id === state.club.id ? state.club.secondaryColor : c.secondaryColor,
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

  return saveCareerState({
    ...state,
    season: {
      year: state.season.year + 1,
      currentMatchday: 1,
      totalMatchdays: 18,
      completed: false,
    },
    squad: state.squad.map((p) => ({ ...p, condition: 100 })),
    leagueTable: freshTable,
    fixtures: generateDoubleRoundRobinFixtures(allClubIds),
    transferMarket: generateTransferMarket(20),
  });
}
