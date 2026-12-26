import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import BottomNav from './components/BottomNav.jsx';
import ClubView from './components/ClubView.jsx';
import LeagueView from './components/LeagueView.jsx';
import MatchView from './components/MatchView.jsx';
import SquadView from './components/SquadView.jsx';
import TopBar from './components/TopBar.jsx';
import { MatchEngine } from './engine/matchEngine.js';
import {
  advanceToNextMatchday,
  buyPlayerFromMarket,
  commitMatchdayResults,
  getClubById,
  getCurrentUserFixture,
  loadCareerState,
  resetCareerState,
  scoutFreshMarket,
  sellPlayerFromSquad,
  sortLeagueTable,
  swapPlayers,
  updateFormation,
  updateTactics,
} from './state/storage.js';

export default function App() {
  const [career, setCareer] = useState(() => loadCareerState());
  const [activeTab, setActiveTab] = useState('match');
  const [hud, setHud] = useState(null);
  const [engineVersion, setEngineVersion] = useState(0);

  const engineRef = useRef(null);
  const engineKeyRef = useRef('');

  const currentFixture = useMemo(() => getCurrentUserFixture(career), [career]);

  const clubMap = useMemo(() => {
    const map = new Map();
    map.set(career.club.id, {
      ...career.club,
      roster: career.squad,
    });
    career.aiClubs.forEach((c) => map.set(c.id, c));
    return map;
  }, [career]);

  const tableRank = useMemo(() => {
    const sorted = sortLeagueTable(career.leagueTable);
    const idx = sorted.findIndex((r) => r.clubId === career.club.id);
    return idx === -1 ? 1 : idx + 1;
  }, [career.leagueTable, career.club.id]);

  const handleMatchFullTime = useCallback((matchSummary) => {
    setCareer((prev) => commitMatchdayResults(prev, matchSummary));
  }, []);

  // Initialize or rebuild MatchEngine when fixture changes (or when squad/formation changes in PRE_MATCH)
  const preMatchSignature = useMemo(() => {
    if (!currentFixture) return 'none';
    const xiSig = career.squad
      .filter((p) => p.inStartingXI)
      .sort((a, b) => (a.slotIndex ?? 0) - (b.slotIndex ?? 0))
      .map((p) => `${p.id}:${p.slotIndex}`)
      .join(',');
    return `${career.season.year}-${currentFixture.id}-${career.club.tactics.formation}-${xiSig}-${career.squad.length}`;
  }, [career.season.year, currentFixture, career.club.tactics.formation, career.squad]);

  useEffect(() => {
    if (!currentFixture) return undefined;

    const existing = engineRef.current;
    // Never destroy an active mid-match or completed match engine for the same fixture
    if (
      existing &&
      existing.fixture.id === currentFixture.id &&
      existing.phase !== 'PRE_MATCH'
    ) {
      existing.startLoop();
      return undefined;
    }

    if (existing && engineKeyRef.current === preMatchSignature) {
      existing.startLoop();
      return undefined;
    }

    if (existing) {
      existing.destroy();
    }

    const homeClub = getClubById(career, currentFixture.homeClubId);
    const awayClub = getClubById(career, currentFixture.awayClubId);
    if (!homeClub || !awayClub) return undefined;

    const userSide = currentFixture.homeClubId === career.club.id ? 'home' : 'away';

    const engine = new MatchEngine({
      fixture: currentFixture,
      homeClub,
      awayClub,
      userSide,
      onHudUpdate: (snapshot) => setHud(snapshot),
      onFullTime: handleMatchFullTime,
    });

    // If this fixture was already played prior to page reload, reflect FULL_TIME state cleanly
    if (currentFixture.played) {
      engine.phase = 'FULL_TIME';
      engine.matchTime = 90;
      engine.homeGoals = currentFixture.homeGoals ?? 0;
      engine.awayGoals = currentFixture.awayGoals ?? 0;
      engine.scorers = currentFixture.scorers || [];
      engine.commentary = [
        {
          id: 'saved-ft',
          minute: 90,
          type: 'WHISTLE',
          text: `90' — FULL TIME: ${homeClub.name} ${engine.homeGoals} - ${engine.awayGoals} ${awayClub.name}.`,
        },
      ];
    }

    engineRef.current = engine;
    engineKeyRef.current = preMatchSignature;
    setHud(engine.getHudSnapshot());
    engine.startLoop();
    setEngineVersion((v) => v + 1);

    return undefined;
  }, [career, currentFixture, preMatchSignature, handleMatchFullTime]);

  // Cleanup RAF on full app unmount (reset refs so StrictMode remount restarts cleanly)
  useEffect(() => {
    return () => {
      if (engineRef.current) {
        engineRef.current.destroy();
        engineRef.current = null;
        engineKeyRef.current = '';
      }
    };
  }, []);

  const isMatchLive =
    hud &&
    (hud.phase === 'FIRST_HALF' ||
      hud.phase === 'HALF_TIME' ||
      hud.phase === 'SECOND_HALF');

  const handleKickoff = () => {
    engineRef.current?.kickoff();
  };

  const handleSetSpeed = (spd) => {
    engineRef.current?.setSpeed(spd);
  };

  const handleTacticsChange = (partial) => {
    setCareer((prev) => updateTactics(prev, partial));
    engineRef.current?.setUserTactics(partial);
  };

  const handleMakeSub = (outgoingId, incomingId) => {
    if (!engineRef.current) return { ok: false, error: 'Engine not ready' };
    return engineRef.current.makeSubstitution(
      engineRef.current.userSide,
      outgoingId,
      incomingId
    );
  };

  const handleNextMatchday = () => {
    if (engineRef.current) {
      engineRef.current.destroy();
      engineRef.current = null;
      engineKeyRef.current = '';
    }
    setCareer((prev) => advanceToNextMatchday(prev));
  };

  const handleSelectFormation = (formationKey) => {
    setCareer((prev) => updateFormation(prev, formationKey));
  };

  const handleSwapPlayers = (idA, idB) => {
    let swapErr = null;
    setCareer((prev) => {
      const { nextState, error } = swapPlayers(prev, idA, idB);
      swapErr = error;
      return nextState;
    });
    return swapErr;
  };

  const handleBuyPlayer = (marketPlayerId) => {
    const res = buyPlayerFromMarket(career, marketPlayerId);
    if (!res.error) {
      setCareer(res.nextState);
    }
    return res;
  };

  const handleSellPlayer = (playerId) => {
    const res = sellPlayerFromSquad(career, playerId);
    if (!res.error) {
      setCareer(res.nextState);
    }
    return res;
  };

  const handleScoutRefresh = () => {
    const res = scoutFreshMarket(career);
    if (!res.error) {
      setCareer(res.nextState);
    }
    return res;
  };

  const handleResetCareer = () => {
    if (engineRef.current) {
      engineRef.current.destroy();
      engineRef.current = null;
      engineKeyRef.current = '';
    }
    const fresh = resetCareerState();
    setCareer(fresh);
  };

  const homeClub = currentFixture
    ? getClubById(career, currentFixture.homeClubId)
    : null;
  const awayClub = currentFixture
    ? getClubById(career, currentFixture.awayClubId)
    : null;

  return (
    <div className="app-shell">
      <TopBar club={career.club} season={career.season} tableRank={tableRank} />

      <main className="tab-viewport">
        {activeTab === 'match' && (
          <MatchView
            key={engineVersion}
            engine={engineRef.current}
            hud={hud}
            fixture={currentFixture}
            homeClub={homeClub}
            awayClub={awayClub}
            userTactics={career.club.tactics}
            onKickoff={handleKickoff}
            onSetSpeed={handleSetSpeed}
            onChangeTactics={handleTacticsChange}
            onMakeSub={handleMakeSub}
            onNextMatchday={handleNextMatchday}
            season={career.season}
          />
        )}

        {activeTab === 'squad' && (
          <SquadView
            squad={career.squad}
            formationKey={career.club.tactics.formation}
            clubColor={career.club.primaryColor}
            isMatchLive={Boolean(isMatchLive)}
            onSelectFormation={handleSelectFormation}
            onSwapPlayers={handleSwapPlayers}
          />
        )}

        {activeTab === 'league' && (
          <LeagueView
            leagueTable={career.leagueTable}
            fixtures={career.fixtures}
            userClubId={career.club.id}
            season={career.season}
            clubMap={clubMap}
          />
        )}

        {activeTab === 'club' && (
          <ClubView
            club={career.club}
            squad={career.squad}
            transferMarket={career.transferMarket}
            seasonStats={career.seasonStats}
            isMatchLive={Boolean(isMatchLive)}
            onBuyPlayer={handleBuyPlayer}
            onSellPlayer={handleSellPlayer}
            onScoutRefresh={handleScoutRefresh}
            onResetCareer={handleResetCareer}
          />
        )}
      </main>

      <BottomNav
        activeTab={activeTab}
        onSelectTab={setActiveTab}
        liveBadge={Boolean(isMatchLive)}
      />
    </div>
  );
}
