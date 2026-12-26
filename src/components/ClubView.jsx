import React, { useState } from 'react';
import { getSellValue } from '../state/storage.js';

const ROLE_FILTERS = ['ALL', 'GK', 'DEF', 'MID', 'FWD'];

export default function ClubView({
  club,
  squad,
  transferMarket,
  seasonStats,
  isMatchLive,
  onBuyPlayer,
  onSellPlayer,
  onScoutRefresh,
  onResetCareer,
}) {
  const [mode, setMode] = useState('buy'); // 'buy' | 'sell'
  const [roleFilter, setRoleFilter] = useState('ALL');
  const [feedback, setFeedback] = useState(null);
  const [confirmReset, setConfirmReset] = useState(false);

  const filteredMarket = transferMarket.filter(
    (p) => roleFilter === 'ALL' || p.role === roleFilter
  );

  const sortedSquadForSale = [...squad].sort((a, b) => {
    if (a.inStartingXI !== b.inStartingXI) return a.inStartingXI ? 1 : -1;
    return b.value - a.value;
  });

  const handleBuy = (player) => {
    if (isMatchLive) {
      setFeedback({ type: 'err', text: 'Finish the live match before completing transfers.' });
      return;
    }
    const res = onBuyPlayer(player.id);
    if (res.error) {
      setFeedback({ type: 'err', text: res.error });
    } else {
      setFeedback({
        type: 'ok',
        text: `Signed ${res.player.name} (#${res.player.shirtNumber}) for $${player.value.toFixed(1)}M!`,
      });
    }
  };

  const handleSell = (player) => {
    if (isMatchLive) {
      setFeedback({ type: 'err', text: 'Finish the live match before selling players.' });
      return;
    }
    const res = onSellPlayer(player.id);
    if (res.error) {
      setFeedback({ type: 'err', text: res.error });
    } else {
      setFeedback({
        type: 'ok',
        text: `Sold ${player.name} for $${res.fee.toFixed(1)}M!`,
      });
    }
  };

  const handleScout = () => {
    const res = onScoutRefresh();
    if (res.error) {
      setFeedback({ type: 'err', text: res.error });
    } else {
      setFeedback({ type: 'ok', text: 'Scouting network delivered 20 fresh targets!' });
    }
  };

  return (
    <section className="tab-page" aria-label="Club Office and Transfer Market">
      {/* Club Overview & Finances */}
      <div className="card finance-card">
        <div className="finance-header">
          <div>
            <span className="eyebrow-label">CLUB FINANCES & OFFICE</span>
            <h2 className="section-title">{club.name}</h2>
          </div>
          <div className="finance-budget-box" data-testid="club-budget">
            <span className="fin-lbl">TRANSFER BUDGET</span>
            <span className="fin-amount">${club.budget.toFixed(2)}M</span>
          </div>
        </div>

        <div className="club-kpis">
          <div className="kpi-chip">
            <span>Squad Size</span>
            <strong>{squad.length} / 24</strong>
          </div>
          <div className="kpi-chip">
            <span>Transfers</span>
            <strong>
              +{seasonStats.transfersIn} / -{seasonStats.transfersOut}
            </strong>
          </div>
          <div className="kpi-chip">
            <span>Managed</span>
            <strong>{seasonStats.matchesManaged}</strong>
          </div>
          <div className="kpi-chip">
            <span>Trophies</span>
            <strong>{seasonStats.trophies}</strong>
          </div>
        </div>
      </div>

      {/* Transfer Market Switcher */}
      <div className="card">
        <div className="market-tabs" role="tablist">
          <button
            type="button"
            role="tab"
            aria-selected={mode === 'buy'}
            className={`market-tab-btn ${mode === 'buy' ? 'active' : ''}`}
            onClick={() => {
              setMode('buy');
              setFeedback(null);
            }}
          >
            Buy Players ({transferMarket.length})
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={mode === 'sell'}
            className={`market-tab-btn ${mode === 'sell' ? 'active' : ''}`}
            onClick={() => {
              setMode('sell');
              setFeedback(null);
            }}
          >
            Sell Squad ({squad.length})
          </button>
        </div>

        {feedback && (
          <div className={`inline-toast ${feedback.type === 'err' ? 'error' : 'success'}`}>
            {feedback.text}
          </div>
        )}

        {mode === 'buy' ? (
          <>
            <div className="filter-bar">
              <div className="role-filters">
                {ROLE_FILTERS.map((rf) => (
                  <button
                    key={rf}
                    type="button"
                    className={`filter-pill ${roleFilter === rf ? 'active' : ''}`}
                    onClick={() => setRoleFilter(rf)}
                  >
                    {rf}
                  </button>
                ))}
              </div>
              <button
                type="button"
                className="btn-scout"
                onClick={handleScout}
                disabled={isMatchLive}
              >
                ↻ Scout ($0.4M)
              </button>
            </div>

            <div className="market-list" data-testid="transfer-market-list">
              {filteredMarket.map((p) => {
                const canAfford = club.budget >= p.value && !isMatchLive;
                return (
                  <div key={p.id} className="market-item">
                    <div className="market-item-main">
                      <div className="ovr-box sm">
                        <span className="ovr-num">{p.overall}</span>
                        <span className="ovr-lbl">{p.role}</span>
                      </div>
                      <div className="market-player-info">
                        <div className="player-name-row">
                          <span className="player-name">{p.name}</span>
                          <span className="age-chip">Age {p.age}</span>
                        </div>
                        <div className="mini-stat-line">
                          <span>ATK {p.attack}</span>
                          <span>DEF {p.defense}</span>
                          <span>PAC {p.pace}</span>
                          <span>STA {p.stamina}</span>
                        </div>
                      </div>
                    </div>

                    <button
                      type="button"
                      className={`btn-transfer buy ${canAfford ? '' : 'disabled'}`}
                      disabled={!canAfford}
                      onClick={() => handleBuy(p)}
                    >
                      Buy ${p.value.toFixed(1)}M
                    </button>
                  </div>
                );
              })}
            </div>
          </>
        ) : (
          <div className="market-list" data-testid="sell-squad-list">
            {sortedSquadForSale.map((p) => {
              const fee = getSellValue(p);
              return (
                <div key={p.id} className="market-item">
                  <div className="market-item-main">
                    <div className="ovr-box sm">
                      <span className="ovr-num">{p.overall}</span>
                      <span className="ovr-lbl">{p.role}</span>
                    </div>
                    <div className="market-player-info">
                      <div className="player-name-row">
                        <span className="player-name">
                          #{p.shirtNumber} {p.name}
                        </span>
                        <span className="age-chip">
                          {p.inStartingXI ? 'XI' : 'Bench'}
                        </span>
                      </div>
                      <div className="mini-stat-line">
                        <span>ATK {p.attack}</span>
                        <span>DEF {p.defense}</span>
                        <span>PAC {p.pace}</span>
                        <span>STA {p.stamina}</span>
                      </div>
                    </div>
                  </div>

                  <button
                    type="button"
                    className="btn-transfer sell"
                    disabled={isMatchLive || squad.length <= 14}
                    onClick={() => handleSell(p)}
                  >
                    Sell +${fee.toFixed(1)}M
                  </button>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Career Danger Zone — Reset Career */}
      <div className="card danger-card">
        <div className="danger-info">
          <h3 className="danger-title">Career Save Data</h3>
          <p className="section-sub">
            Progress auto-saves to localStorage after every match, transfer, and tactical change.
          </p>
        </div>

        {!confirmReset ? (
          <button
            type="button"
            className="btn-reset-career"
            data-testid="reset-career-btn"
            onClick={() => setConfirmReset(true)}
          >
            Reset Career
          </button>
        ) : (
          <div className="reset-confirm-row">
            <button
              type="button"
              className="btn-confirm-danger"
              data-testid="confirm-reset-btn"
              onClick={() => {
                setConfirmReset(false);
                onResetCareer();
                setFeedback({ type: 'ok', text: 'Career reset! Fresh season started.' });
              }}
            >
              Confirm Reset
            </button>
            <button
              type="button"
              className="btn-cancel-reset"
              onClick={() => setConfirmReset(false)}
            >
              Cancel
            </button>
          </div>
        )}
      </div>
    </section>
  );
}
