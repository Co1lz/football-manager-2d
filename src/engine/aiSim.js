function sampleGoals(expectedGoals) {
  // Knuth Poisson sampler for realistic football scores
  const L = Math.exp(-Math.max(0.15, Math.min(4.2, expectedGoals)));
  let k = 0;
  let p = 1;
  do {
    k += 1;
    p *= Math.random();
  } while (p > L && k < 8);
  return k - 1;
}

function getTeamRatings(roster) {
  const starters = roster.filter((p) => p.inStartingXI);
  const pool = starters.length >= 11 ? starters : roster.slice(0, 11);
  const atkPlayers = pool.filter((p) => p.role === 'FWD' || p.role === 'MID');
  const defPlayers = pool.filter((p) => p.role === 'DEF' || p.role === 'GK');

  const avgAtk =
    atkPlayers.reduce((sum, p) => sum + p.attack * 0.65 + p.overall * 0.35, 0) /
    Math.max(1, atkPlayers.length);
  const avgDef =
    defPlayers.reduce((sum, p) => sum + p.defense * 0.65 + p.overall * 0.35, 0) /
    Math.max(1, defPlayers.length);

  return { avgAtk, avgDef, pool };
}

function pickScorer(pool) {
  const weighted = [];
  pool.forEach((p) => {
    const w = p.role === 'FWD' ? 6 : p.role === 'MID' ? 3 : p.role === 'DEF' ? 1 : 0;
    for (let i = 0; i < w; i += 1) {
      weighted.push(p);
    }
  });
  if (weighted.length === 0) return pool[0]?.name || 'Unknown';
  return weighted[Math.floor(Math.random() * weighted.length)].name;
}

export function simulateAiFixture(homeClub, awayClub) {
  const home = getTeamRatings(homeClub.roster);
  const away = getTeamRatings(awayClub.roster);

  const homeXg = 1.38 + (home.avgAtk - away.avgDef) * 0.048;
  const awayXg = 1.08 + (away.avgAtk - home.avgDef) * 0.045;

  const homeGoals = sampleGoals(homeXg);
  const awayGoals = sampleGoals(awayXg);

  const scorers = [];
  for (let i = 0; i < homeGoals; i += 1) {
    scorers.push({
      side: 'home',
      name: pickScorer(home.pool),
      minute: Math.floor(Math.random() * 88) + 2,
    });
  }
  for (let i = 0; i < awayGoals; i += 1) {
    scorers.push({
      side: 'away',
      name: pickScorer(away.pool),
      minute: Math.floor(Math.random() * 88) + 2,
    });
  }
  scorers.sort((a, b) => a.minute - b.minute);

  return {
    homeGoals,
    awayGoals,
    scorers,
  };
}
