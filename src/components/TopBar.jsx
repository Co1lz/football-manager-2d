import React from 'react';

export default function TopBar({ club, season, tableRank }) {
  return (
    <header className="top-bar">
      <div className="top-club">
        <span
          className="club-crest-dot"
          style={{
            background: club.primaryColor,
            borderColor: club.secondaryColor,
          }}
        >
          {club.shortName}
        </span>
        <div className="top-club-meta">
          <span className="top-club-name">{club.name}</span>
          <span className="top-club-sub">
            S{season.year} • MD {season.currentMatchday}/{season.totalMatchdays} • #{tableRank}
          </span>
        </div>
      </div>

      <div className="budget-pill" title="Available Transfer Budget">
        <span className="budget-label">BUDGET</span>
        <span className="budget-val">${club.budget.toFixed(2)}M</span>
      </div>
    </header>
  );
}
