import React, { useState } from 'react';

export default function SubsModal({
  isOpen,
  onClose,
  userPlayers = [],
  userBench = [],
  subsUsed = 0,
  maxSubs = 5,
  onConfirmSub,
}) {
  const [selectedOutId, setSelectedOutId] = useState(null);
  const [feedback, setFeedback] = useState(null);

  if (!isOpen) return null;

  const selectedOut = userPlayers.find((p) => p.id === selectedOutId) || null;
  const subsRemaining = Math.max(0, maxSubs - subsUsed);

  const sortedPitch = [...userPlayers].sort((a, b) => {
    if (a.slotIndex === 0) return 1;
    if (b.slotIndex === 0) return -1;
    return a.energy - b.energy;
  });

  const compatibleBench = userBench.filter((b) => {
    if (!selectedOut) return true;
    return selectedOut.slotIndex === 0 ? b.role === 'GK' : b.role !== 'GK';
  });

  const handleBenchTap = (benchPlayer) => {
    if (!selectedOut) {
      setFeedback('Tap an on-pitch player first to replace them.');
      return;
    }
    if (subsRemaining <= 0) {
      setFeedback('No substitutions remaining (5/5 used).');
      return;
    }
    const res = onConfirmSub(selectedOut.id, benchPlayer.id);
    if (res && !res.ok) {
      setFeedback(res.error);
    } else {
      setFeedback(`Subbed on #${benchPlayer.shirtNumber} ${benchPlayer.name}!`);
      setSelectedOutId(null);
    }
  };

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div
        className="modal-sheet"
        onClick={(e) => e.stopPropagation()}
        role="dialog"
        aria-label="Touchline Substitutions"
      >
        <div className="modal-header">
          <div>
            <h3 className="modal-title">Touchline Substitutions</h3>
            <p className="modal-subtitle">
              Used {subsUsed}/{maxSubs} • Tap tired player off, then tap bench player on
            </p>
          </div>
          <button type="button" className="btn-icon-close" onClick={onClose}>
            ✕
          </button>
        </div>

        {feedback && <div className="inline-toast">{feedback}</div>}

        <div className="subs-columns">
          <div className="subs-col">
            <div className="subs-col-header">ON PITCH (LOWEST STAMINA FIRST)</div>
            <div className="subs-list">
              {sortedPitch.map((p) => {
                const isSelected = p.id === selectedOutId;
                const energyColor =
                  p.energy > 62 ? '#34d399' : p.energy > 38 ? '#fbbf24' : '#f87171';
                return (
                  <button
                    key={p.id}
                    type="button"
                    className={`sub-row-btn ${isSelected ? 'selected-out' : ''}`}
                    onClick={() => {
                      setSelectedOutId(isSelected ? null : p.id);
                      setFeedback(null);
                    }}
                  >
                    <span className="sub-shirt">#{p.shirtNumber}</span>
                    <span className="sub-info">
                      <span className="sub-name">
                        {p.name}
                        {p.yellowCards > 0 && <span className="yc-chip" title="Booked" />}
                      </span>
                      <span className="sub-meta">
                        <span className={`role-tag role-${p.role}`}>{p.role}</span> • OVR {p.overall}
                      </span>
                    </span>
                    <span className="sub-energy" style={{ color: energyColor }}>
                      {p.energy}%
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          <div className="subs-col">
            <div className="subs-col-header">
              BENCH {selectedOut ? `(FOR ${selectedOut.name.toUpperCase()})` : ''}
            </div>
            <div className="subs-list">
              {compatibleBench.length === 0 ? (
                <div className="empty-note">No compatible substitutes left on bench.</div>
              ) : (
                compatibleBench.map((b) => (
                  <button
                    key={b.id}
                    type="button"
                    className={`sub-row-btn ${selectedOut ? 'ready-in' : ''}`}
                    disabled={subsRemaining <= 0}
                    onClick={() => handleBenchTap(b)}
                  >
                    <span className="sub-shirt">#{b.shirtNumber}</span>
                    <span className="sub-info">
                      <span className="sub-name">{b.name}</span>
                      <span className="sub-meta">
                        <span className={`role-tag role-${b.role}`}>{b.role}</span> • OVR {b.overall}
                      </span>
                    </span>
                    <span className="sub-action-pill">
                      {selectedOut ? 'SUB ON' : `${b.energy}%`}
                    </span>
                  </button>
                ))
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
