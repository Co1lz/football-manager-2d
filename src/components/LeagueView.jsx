import React, { useState } from 'react';
import { sortLeagueTable } from '../state/storage.js';

export default function LeagueView({
  leagueTable,
  fixtures,
  userClubId,
  season,
  clubMap,
}) {
  // Default to latest played matchday if current matchday hasn't been played yet, or current matchday
  const latestPlayedMd = fixtures
    .filter((f) => f.played)
    .reduce((max, f) => Math.max(max, f.matchday), 0);

  const [viewMd, setViewMd] = useState(
    latestPlayedMd > 0 ? latestPlayedMd : season.currentMatchday
  );

  const sorted = sortLeagueTable(leagueTable);
  const mdFixtures = fixtures.filter((f) => f.matchday === viewMd);

  return (
    <section className="tab-page" aria-label="League Table and Fixtures">
      {/* 10-Team Standings Table */}
      <div className="card">
        <div className="section-title-row">
          <div>
            <h2 className="section-title">Apex Premier League</h2>
            <p className="section-sub">
              Season {season.year}/{String(season.year + 1).slice(-2)} • 10 Clubs
            </p>
          </div>
          <span className="md-tag">MD {season.currentMatchday}/{season.totalMatchdays}</span>
        </div>

        <div className="table-wrap">
          <table className="league-table" data-testid="league-table">
            <thead>
              <tr>
                <th className="col-pos">#</th>
                <th className="col-club">Club</th>
                <th>P</th>
                <th>W</th>
                <th>D</th>
                <th>L</th>
                <th>GD</th>
                <th className="col-pts">PTS</th>
              </tr>
            </thead>
            <tbody>
              {sorted.map((row, idx) => {
                const pos = idx + 1;
                const isUser = row.clubId === userClubId;
                const zoneClass =
                  pos === 1
                    ? 'zone-champ'
                    : pos <= 3
                    ? 'zone-top'
                    : pos >= sorted.length - 1
                    ? 'zone-rel'
                    : '';
                return (
                  <tr
                    key={row.clubId}
                    data-club-id={row.clubId}
                    className={`${isUser ? 'user-row' : ''} ${zoneClass}`}
                  >
                    <td className="col-pos">{pos}</td>
                    <td className="col-club">
                      <span
                        className="mini-dot"
                        style={{ background: row.primaryColor }}
                      />
                      <span className="tbl-club-name">{row.name}</span>
                    </td>
                    <td>{row.played}</td>
                    <td>{row.won}</td>
                    <td>{row.drawn}</td>
                    <td>{row.lost}</td>
                    <td>{row.gd > 0 ? `+${row.gd}` : row.gd}</td>
                    <td className="col-pts">{row.points}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>

        <div className="table-legend">
          <span><i className="leg-dot champ" /> Champion</span>
          <span><i className="leg-dot cont" /> Continental</span>
          <span><i className="leg-dot rel" /> Drop Zone</span>
        </div>
      </div>

      {/* Matchday Fixtures & AI Results */}
      <div className="card">
        <div className="md-stepper">
          <button
            type="button"
            className="stepper-btn"
            disabled={viewMd <= 1}
            onClick={() => setViewMd((m) => Math.max(1, m - 1))}
            aria-label="Previous matchday"
          >
            ◀ Prev
          </button>
          <div className="stepper-label">
            <strong>Matchday {viewMd}</strong>
            <span>of {season.totalMatchdays}</span>
          </div>
          <button
            type="button"
            className="stepper-btn"
            disabled={viewMd >= season.totalMatchdays}
            onClick={() => setViewMd((m) => Math.min(season.totalMatchdays, m + 1))}
            aria-label="Next matchday"
          >
            Next ▶
          </button>
        </div>

        <div className="fixtures-list" data-testid="fixtures-list">
          {mdFixtures.map((fix) => {
            const home = clubMap.get(fix.homeClubId);
            const away = clubMap.get(fix.awayClubId);
            const involvesUser =
              fix.homeClubId === userClubId || fix.awayClubId === userClubId;

            return (
              <div
                key={fix.id}
                className={`fixture-item ${involvesUser ? 'user-fixture' : ''}`}
              >
                <div className="fixture-row">
                  <span className="fix-team home">
                    <span>{home?.name || fix.homeClubId}</span>
                    <span
                      className="mini-dot"
                      style={{ background: home?.primaryColor || '#888' }}
                    />
                  </span>

                  <span className={`fix-score ${fix.played ? 'played' : ''}`}>
                    {fix.played ? `${fix.homeGoals} - ${fix.awayGoals}` : 'vs'}
                  </span>

                  <span className="fix-team away">
                    <span
                      className="mini-dot"
                      style={{ background: away?.primaryColor || '#888' }}
                    />
                    <span>{away?.name || fix.awayClubId}</span>
                  </span>
                </div>

                {fix.played && fix.scorers && fix.scorers.length > 0 && (
                  <div className="fix-scorers">
                    ⚽{' '}
                    {fix.scorers
                      .map((s) => `${s.name} ${s.minute}'`)
                      .join(' • ')}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </div>
    </section>
  );
}
