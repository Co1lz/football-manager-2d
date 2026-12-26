import React, { useState } from 'react';
import { FORMATIONS, FORMATION_KEYS } from '../data/formations.js';

function AttrBar({ label, value, colorClass }) {
  return (
    <div className="attr-item">
      <div className="attr-head">
        <span>{label}</span>
        <strong>{value}</strong>
      </div>
      <div className="attr-track">
        <div
          className={`attr-fill ${colorClass}`}
          style={{ width: `${Math.min(100, Math.max(10, value))}%` }}
        />
      </div>
    </div>
  );
}

export default function SquadView({
  squad,
  formationKey,
  clubColor,
  isMatchLive,
  onSelectFormation,
  onSwapPlayers,
}) {
  const [selectedId, setSelectedId] = useState(null);
  const [toast, setToast] = useState(null);

  const formation = FORMATIONS[formationKey] || FORMATIONS['4-3-3'];
  const starters = squad
    .filter((p) => p.inStartingXI)
    .sort((a, b) => (a.slotIndex ?? 99) - (b.slotIndex ?? 99));
  const bench = squad
    .filter((p) => !p.inStartingXI)
    .sort((a, b) => b.overall - a.overall);

  const avgOvr = Math.round(
    starters.reduce((sum, p) => sum + p.overall, 0) / Math.max(1, starters.length)
  );

  const handleTapPlayer = (player) => {
    if (isMatchLive) {
      setToast('Match in progress — use Touchline Subs on the Match tab!');
      return;
    }
    if (!selectedId) {
      setSelectedId(player.id);
      setToast(null);
      return;
    }
    if (selectedId === player.id) {
      setSelectedId(null);
      return;
    }
    const err = onSwapPlayers(selectedId, player.id);
    if (err) {
      setToast(err);
    } else {
      setToast('Lineup updated & saved.');
    }
    setSelectedId(null);
  };

  const selectedPlayer = squad.find((p) => p.id === selectedId) || null;

  return (
    <section className="tab-page" aria-label="Squad and Tactics">
      {/* Formation Selector */}
      <div className="card">
        <div className="section-title-row">
          <div>
            <h2 className="section-title">Formation & Starting XI</h2>
            <p className="section-sub">{formation.subtitle}</p>
          </div>
          <div className="ovr-pill">XI OVR {avgOvr}</div>
        </div>

        <div className="formation-picker" role="group" aria-label="Formation selector">
          {FORMATION_KEYS.map((key) => (
            <button
              key={key}
              type="button"
              className={`formation-btn ${formationKey === key ? 'active' : ''}`}
              disabled={isMatchLive}
              onClick={() => {
                onSelectFormation(key);
                setToast(`Switched to ${key} formation.`);
              }}
            >
              {key}
            </button>
          ))}
        </div>

        {/* Mini Formation Pitch Board */}
        <div className="mini-pitch" aria-label="Formation tactical map">
          <div className="mini-pitch-halfline" />
          <div className="mini-pitch-circle" />
          {starters.map((p, idx) => {
            const slotDef = formation.slots[p.slotIndex ?? idx] || formation.slots[0];
            const isSelected = p.id === selectedId;
            return (
              <button
                key={p.id}
                type="button"
                className={`mini-token ${isSelected ? 'selected' : ''}`}
                style={{
                  left: `${slotDef.nx * 88 + 6}%`,
                  top: `${slotDef.ny * 84 + 8}%`,
                  background: p.role === 'GK' ? '#14b8a6' : clubColor,
                }}
                onClick={() => handleTapPlayer(p)}
                title={`Swap ${p.name} (${slotDef.label})`}
              >
                <span className="mini-token-num">{p.shirtNumber}</span>
                <span className="mini-token-pos">{slotDef.label}</span>
              </button>
            );
          })}
        </div>

        {selectedPlayer ? (
          <div className="swap-banner">
            <span>
              Selected <strong>#{selectedPlayer.shirtNumber} {selectedPlayer.name}</strong> — tap another player to swap
            </span>
            <button
              type="button"
              className="btn-inline-cancel"
              onClick={() => setSelectedId(null)}
            >
              Cancel
            </button>
          </div>
        ) : toast ? (
          <div className="inline-toast">{toast}</div>
        ) : (
          <p className="hint-text">Tap any two players below (or on the pitch) to swap positions.</p>
        )}
      </div>

      {/* Starting XI List with Attribute Bars */}
      <div className="list-section">
        <h3 className="group-heading">STARTING XI ({starters.length})</h3>
        {starters.map((p, idx) => {
          const slotDef = formation.slots[p.slotIndex ?? idx] || formation.slots[0];
          const isSelected = p.id === selectedId;
          return (
            <div
              key={p.id}
              role="button"
              tabIndex={0}
              className={`player-card ${isSelected ? 'selected' : ''}`}
              onClick={() => handleTapPlayer(p)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ' ') handleTapPlayer(p);
              }}
            >
              <div className="player-card-top">
                <div className="player-id-group">
                  <span className="shirt-badge">#{p.shirtNumber}</span>
                  <div>
                    <div className="player-name-row">
                      <span className="player-name">{p.name}</span>
                      <span className={`role-tag role-${p.role}`}>{slotDef.label}</span>
                    </div>
                    <div className="player-submeta">
                      Age {p.age} • Fit {p.condition}%
                      {p.stats.goals > 0 ? ` • ⚽ ${p.stats.goals}` : ''}
                      {p.stats.assists > 0 ? ` • 🅰️ ${p.stats.assists}` : ''}
                    </div>
                  </div>
                </div>

                <div className="ovr-box" title="Overall Rating">
                  <span className="ovr-num">{p.overall}</span>
                  <span className="ovr-lbl">OVR</span>
                </div>
              </div>

              <div className="attr-grid">
                <AttrBar label="ATK" value={p.attack} colorClass="fill-atk" />
                <AttrBar label="DEF" value={p.defense} colorClass="fill-def" />
                <AttrBar label="PAC" value={p.pace} colorClass="fill-pac" />
                <AttrBar label="STA" value={p.stamina} colorClass="fill-sta" />
                <AttrBar label="OVR" value={p.overall} colorClass="fill-ovr" />
              </div>
            </div>
          );
        })}
      </div>

      {/* Substitutes & Reserves */}
      <div className="list-section">
        <h3 className="group-heading">SUBSTITUTES & RESERVES ({bench.length})</h3>
        {bench.map((p) => {
          const isSelected = p.id === selectedId;
          return (
            <div
              key={p.id}
              role="button"
              tabIndex={0}
              className={`player-card bench ${isSelected ? 'selected' : ''}`}
              onClick={() => handleTapPlayer(p)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ' ') handleTapPlayer(p);
              }}
            >
              <div className="player-card-top">
                <div className="player-id-group">
                  <span className="shirt-badge muted">#{p.shirtNumber}</span>
                  <div>
                    <div className="player-name-row">
                      <span className="player-name">{p.name}</span>
                      <span className={`role-tag role-${p.role}`}>{p.role}</span>
                    </div>
                    <div className="player-submeta">
                      Age {p.age} • Fit {p.condition}% • Val ${p.value.toFixed(1)}M
                    </div>
                  </div>
                </div>

                <div className="ovr-box">
                  <span className="ovr-num">{p.overall}</span>
                  <span className="ovr-lbl">OVR</span>
                </div>
              </div>

              <div className="attr-grid">
                <AttrBar label="ATK" value={p.attack} colorClass="fill-atk" />
                <AttrBar label="DEF" value={p.defense} colorClass="fill-def" />
                <AttrBar label="PAC" value={p.pace} colorClass="fill-pac" />
                <AttrBar label="STA" value={p.stamina} colorClass="fill-sta" />
                <AttrBar label="OVR" value={p.overall} colorClass="fill-ovr" />
              </div>
            </div>
          );
        })}
      </div>
    </section>
  );
}
