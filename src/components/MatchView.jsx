import React, { useEffect, useRef, useState } from 'react';
import { MENTALITIES, TEMPOS } from '../data/formations.js';
import SubsModal from './SubsModal.jsx';

const PHASE_LABELS = {
  PRE_MATCH: 'PRE-MATCH',
  FIRST_HALF: '1ST HALF',
  HALF_TIME: 'HALF TIME',
  SECOND_HALF: '2ND HALF',
  FULL_TIME: 'FULL TIME',
};

const SPEED_OPTIONS = [
  { value: 0, label: 'Pause' },
  { value: 1, label: '1x' },
  { value: 2, label: '2x' },
  { value: 4, label: '4x' },
];

export default function MatchView({
  engine,
  hud,
  fixture,
  homeClub,
  awayClub,
  userTactics,
  onKickoff,
  onSetSpeed,
  onChangeTactics,
  onMakeSub,
  onNextMatchday,
  season,
}) {
  const canvasRef = useRef(null);
  const [subsOpen, setSubsOpen] = useState(false);

  useEffect(() => {
    const canvasEl = canvasRef.current;
    if (!engine || !canvasEl) return undefined;

    engine.attachCanvas(canvasEl);

    let observer = null;
    if (typeof ResizeObserver !== 'undefined') {
      observer = new ResizeObserver(() => {
        engine.resizeCanvas();
      });
      observer.observe(canvasEl);
    }

    const onWinResize = () => engine.resizeCanvas();
    window.addEventListener('resize', onWinResize);

    return () => {
      window.removeEventListener('resize', onWinResize);
      if (observer) observer.disconnect();
      engine.attachCanvas(null);
    };
  }, [engine]);

  if (!hud || !fixture || !homeClub || !awayClub) {
    return (
      <div className="panel-pad">
        <div className="card">Loading matchday engine...</div>
      </div>
    );
  }

  const phaseLabel = PHASE_LABELS[hud.phase] || hud.phase;
  const isLive =
    hud.phase === 'FIRST_HALF' ||
    hud.phase === 'HALF_TIME' ||
    hud.phase === 'SECOND_HALF';
  const progressPct = Math.min(100, (hud.minute / 90) * 100);
  const latestLine = hud.commentary[0];

  return (
    <section className="match-screen" aria-label="Live Match Console">
      {/* Scoreboard & Live Clock */}
      <div className="scoreboard-card">
        <div className="scoreboard-meta-row">
          <span className="md-tag">
            MD {fixture.matchday}/{season.totalMatchdays}
          </span>
          <span className={`phase-pill ${isLive ? 'live' : ''} ${hud.phase === 'FULL_TIME' ? 'ft' : ''}`}>
            {isLive && hud.speed > 0 && <span className="pulse-dot" />}
            {phaseLabel}
          </span>
          <span className="stats-mini">
            POSS {hud.homePossession}%–{hud.awayPossession}% • SH {hud.homeShots}–{hud.awayShots}
          </span>
        </div>

        <div className="scoreboard-main">
          <div className="score-team home">
            <span
              className="team-badge-sm"
              style={{
                background: homeClub.primaryColor,
                borderColor: homeClub.secondaryColor,
                color: homeClub.textColor || '#fff',
              }}
            >
              {homeClub.shortName}
            </span>
            <span className="score-team-name">{homeClub.name}</span>
          </div>

          <div className="score-center">
            <div className="score-digits" data-testid="match-score">
              <span>{hud.homeGoals}</span>
              <span className="score-sep">:</span>
              <span>{hud.awayGoals}</span>
            </div>
            <div className="match-clock" data-testid="match-clock">
              {hud.minute}&apos;
            </div>
          </div>

          <div className="score-team away">
            <span className="score-team-name">{awayClub.name}</span>
            <span
              className="team-badge-sm"
              style={{
                background: awayClub.primaryColor,
                borderColor: awayClub.secondaryColor,
                color: awayClub.textColor || '#fff',
              }}
            >
              {awayClub.shortName}
            </span>
          </div>
        </div>

        <div className="clock-progress-track" aria-hidden="true">
          <div className="clock-progress-fill" style={{ width: `${progressPct}%` }} />
        </div>
      </div>

      {/* 2D HTML5 Canvas Pitch */}
      <div className="pitch-frame">
        <canvas ref={canvasRef} className="pitch-canvas" />
      </div>

      {/* Speed Controls + Primary Match CTA */}
      <div className="speed-bar" role="group" aria-label="Match speed controls">
        {hud.phase === 'PRE_MATCH' ? (
          <button
            type="button"
            className="btn-kickoff"
            data-testid="kickoff-btn"
            onClick={onKickoff}
          >
            ▶ Kick Off Match ({userTactics.formation})
          </button>
        ) : hud.phase === 'FULL_TIME' ? (
          <button
            type="button"
            className="btn-next-md"
            data-testid="next-matchday-btn"
            onClick={onNextMatchday}
          >
            {fixture.matchday >= season.totalMatchdays
              ? '★ Start Next Season →'
              : `Continue to Matchday ${fixture.matchday + 1} →`}
          </button>
        ) : null}

        <div className="speed-buttons">
          {SPEED_OPTIONS.map((opt) => {
            const active = hud.speed === opt.value && isLive;
            return (
              <button
                key={opt.value}
                type="button"
                data-speed={opt.value}
                className={`speed-btn ${active ? 'active' : ''}`}
                onClick={() => onSetSpeed(opt.value)}
                disabled={hud.phase === 'FULL_TIME'}
              >
                {opt.label}
              </button>
            );
          })}
        </div>
      </div>

      {/* Live Commentary Ticker */}
      <div className="ticker-card" aria-live="polite">
        <div className="ticker-headline">
          <span className={`evt-badge evt-${latestLine?.type || 'INFO'}`}>
            {latestLine?.type || 'LIVE'}
          </span>
          <span className="ticker-latest-text">
            {latestLine?.text || 'Awaiting kickoff whistle...'}
          </span>
        </div>
        {hud.commentary.length > 1 && (
          <div className="ticker-history">
            {hud.commentary.slice(1, 5).map((item) => (
              <div key={item.id} className="ticker-history-row">
                <span className={`evt-dot evt-${item.type}`} />
                <span>{item.text}</span>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Quick Tactical Toggles: Mentality, Tempo, Subs */}
      <div className="tactics-deck">
        <div className="tactic-row">
          <span className="tactic-row-label">MENTALITY</span>
          <div className="tactic-seg">
            {Object.values(MENTALITIES).map((m) => (
              <button
                key={m.id}
                type="button"
                className={`seg-btn ${userTactics.mentality === m.id ? 'active' : ''}`}
                onClick={() => onChangeTactics({ mentality: m.id })}
              >
                {m.label}
              </button>
            ))}
          </div>
        </div>

        <div className="tactic-row">
          <span className="tactic-row-label">TEMPO</span>
          <div className="tactic-seg">
            {Object.values(TEMPOS).map((t) => (
              <button
                key={t.id}
                type="button"
                className={`seg-btn ${userTactics.tempo === t.id ? 'active' : ''}`}
                onClick={() => onChangeTactics({ tempo: t.id })}
              >
                {t.label}
              </button>
            ))}
          </div>
        </div>

        <button
          type="button"
          className="btn-subs-trigger"
          data-testid="subs-btn"
          onClick={() => setSubsOpen(true)}
          disabled={hud.phase === 'FULL_TIME'}
        >
          <span>⇄ Touchline Subs</span>
          <span className="subs-count-badge">
            {hud.subsUsed}/{hud.maxSubs} Used
          </span>
        </button>
      </div>

      <SubsModal
        isOpen={subsOpen}
        onClose={() => setSubsOpen(false)}
        userPlayers={hud.userPlayers}
        userBench={hud.userBench}
        subsUsed={hud.subsUsed}
        maxSubs={hud.maxSubs}
        onConfirmSub={onMakeSub}
      />
    </section>
  );
}
