import { FORMATIONS, MENTALITIES, TEMPOS } from '../data/formations.js';
import {
  GOAL_Y_MAX,
  GOAL_Y_MIN,
  PITCH_H,
  PITCH_W,
  renderPitchFrame,
} from './pitchRenderer.js';

const FIXED_DT = 1 / 60;
// 90 match minutes in ~56 real seconds at 1x (~14s at 4x)
const MATCH_MINS_PER_SEC = 90 / 56;
const MAX_SUBS = 5;

function clamp(v, min, max) {
  return Math.max(min, Math.min(max, v));
}

function rand(min, max) {
  return min + Math.random() * (max - min);
}

function distToSegment(px, py, x1, y1, x2, y2) {
  const dx = x2 - x1;
  const dy = y2 - y1;
  const lenSq = dx * dx + dy * dy;
  if (lenSq === 0) return Math.hypot(px - x1, py - y1);
  const t = clamp(((px - x1) * dx + (py - y1) * dy) / lenSq, 0, 1);
  return Math.hypot(px - (x1 + t * dx), py - (y1 + t * dy));
}

export class MatchEngine {
  constructor({ fixture, homeClub, awayClub, userSide, onHudUpdate, onEvent, onFullTime }) {
    this.fixture = fixture;
    this.homeClub = this._cloneClub(homeClub);
    this.awayClub = this._cloneClub(awayClub);
    this.userSide = userSide; // 'home' | 'away'

    this.onHudUpdate = onHudUpdate;
    this.onEvent = onEvent;
    this.onFullTime = onFullTime;

    this.canvas = null;
    this.ctx = null;
    this.cssWidth = 360;
    this.cssHeight = 234;

    this.rafId = null;
    this.watchdogId = null;
    this.lastFrameTs = 0;
    this.accumulator = 0;
    this.hudEmitTimer = 0;

    this.phase = 'PRE_MATCH'; // PRE_MATCH | FIRST_HALF | HALF_TIME | SECOND_HALF | FULL_TIME
    this.speed = 1; // 0 (paused), 1, 2, 4
    this.matchTime = 0; // 0.0 .. 90.0
    this.homeGoals = 0;
    this.awayGoals = 0;

    this.stats = {
      homePossTicks: 1,
      awayPossTicks: 1,
      homeShots: 0,
      awayShots: 0,
      homeOnTarget: 0,
      awayOnTarget: 0,
      homeSubsUsed: 0,
      awaySubsUsed: 0,
    };

    this.events = [];
    this.scorers = [];
    this.commentary = [
      {
        id: 'init-0',
        minute: 0,
        type: 'INFO',
        text: `${this.homeClub.name} vs ${this.awayClub.name} — Teams are lined up for kickoff!`,
      },
    ];

    this.activeBanner = null;
    this.bannerTimer = 0;
    this.pauseSimTimer = 0;
    this.halfTimeCountdown = 0;
    this.aiSubCheckMinute = 60;
    this.totalYellows = 0;

    this.playerRecord = new Map();
    this.players = [];
    this.bench = { home: [], away: [] };

    this.ball = {
      x: PITCH_W / 2,
      y: PITCH_H / 2,
      z: 0,
      vx: 0,
      vy: 0,
      vz: 0,
      ownerId: null,
      intendedReceiverId: null,
      lastPasserId: null,
      lastTouchSide: 'home',
      isShot: false,
      shotSide: null,
      trail: [],
    };

    this._initLineups();
    this._positionForKickoff('home');
  }

  _cloneClub(club) {
    return {
      ...club,
      tactics: {
        formation: club.tactics?.formation || '4-3-3',
        mentality: club.tactics?.mentality || 'Balanced',
        tempo: club.tactics?.tempo || 'Standard',
      },
      roster: (club.roster || []).map((p) => ({ ...p })),
    };
  }

  _initLineups() {
    this.players = [];
    this.bench = { home: [], away: [] };

    ['home', 'away'].forEach((side) => {
      const club = side === 'home' ? this.homeClub : this.awayClub;
      const formation = FORMATIONS[club.tactics.formation] || FORMATIONS['4-3-3'];
      const starters = club.roster
        .filter((p) => p.inStartingXI)
        .sort((a, b) => (a.slotIndex ?? 99) - (b.slotIndex ?? 99));

      const chosenStarters =
        starters.length === 11 ? starters : club.roster.slice(0, 11);
      const starterIds = new Set(chosenStarters.map((p) => p.id));

      chosenStarters.forEach((raw, idx) => {
        const slotIndex = raw.slotIndex ?? idx;
        const slotDef = formation.slots[slotIndex] || formation.slots[idx];
        const entity = this._createPitchEntity(raw, side, slotIndex, slotDef);
        this.players.push(entity);
        this.playerRecord.set(entity.id, {
          side,
          played: true,
          goals: 0,
          assists: 0,
          yellows: 0,
          endEnergy: entity.energy,
        });
      });

      this.bench[side] = club.roster
        .filter((p) => !starterIds.has(p.id))
        .map((p) => ({
          ...p,
          energy: p.condition ?? 100,
          yellowCards: 0,
        }));
    });
  }

  _createPitchEntity(raw, side, slotIndex, slotDef) {
    const nx = side === 'home' ? slotDef.nx : 1 - slotDef.nx;
    const ny = side === 'home' ? slotDef.ny : 1 - slotDef.ny;
    return {
      id: raw.id,
      name: raw.name,
      shirtNumber: raw.shirtNumber,
      role: raw.role,
      side,
      slotIndex,
      attack: raw.attack,
      defense: raw.defense,
      pace: raw.pace,
      stamina: raw.stamina,
      overall: raw.overall,
      energy: clamp(raw.condition ?? 100, 55, 100),
      yellowCards: 0,
      x: nx * PITCH_W,
      y: ny * PITCH_H,
      vx: 0,
      vy: 0,
      cooldown: 0,
      decisionTimer: 0.35,
    };
  }

  _positionForKickoff(kickingSide) {
    ['home', 'away'].forEach((side) => {
      const club = side === 'home' ? this.homeClub : this.awayClub;
      const formation = FORMATIONS[club.tactics.formation] || FORMATIONS['4-3-3'];

      this.players
        .filter((p) => p.side === side)
        .forEach((p) => {
          const slotDef = formation.slots[p.slotIndex] || formation.slots[0];
          // Keep teams in their own half for kickoff
          const halfNx = clamp(slotDef.nx * 0.62, 0.045, 0.47);
          const nx = side === 'home' ? halfNx : 1 - halfNx;
          const ny = side === 'home' ? slotDef.ny : 1 - slotDef.ny;
          p.x = nx * PITCH_W;
          p.y = ny * PITCH_H;
          p.vx = 0;
          p.vy = 0;
          p.cooldown = 0;
        });
    });

    this.ball.x = PITCH_W / 2;
    this.ball.y = PITCH_H / 2;
    this.ball.z = 0;
    this.ball.vx = 0;
    this.ball.vy = 0;
    this.ball.vz = 0;
    this.ball.isShot = false;
    this.ball.intendedReceiverId = null;
    this.ball.lastPasserId = null;
    this.ball.trail = [];

    // Place kicking team's center forward on the center spot with the ball
    const kicker = this.players
      .filter((p) => p.side === kickingSide && p.slotIndex > 0)
      .sort((a, b) => b.slotIndex - a.slotIndex)[0];

    if (kicker) {
      kicker.x = PITCH_W / 2 + (kickingSide === 'home' ? -0.6 : 0.6);
      kicker.y = PITCH_H / 2;
      this.ball.ownerId = kicker.id;
      this.ball.lastTouchSide = kickingSide;
      kicker.decisionTimer = 0.28;
    } else {
      this.ball.ownerId = null;
    }
  }

  attachCanvas(canvas) {
    this.canvas = canvas;
    if (!canvas) {
      this.ctx = null;
      return;
    }
    this.ctx = canvas.getContext('2d');
    this.resizeCanvas();
    this.render();
  }

  resizeCanvas() {
    if (!this.canvas || !this.ctx) return;
    const rect = this.canvas.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return;

    const dpr = Math.min(window.devicePixelRatio || 1, 2.5);
    this.cssWidth = rect.width;
    this.cssHeight = rect.height;
    this.canvas.width = Math.round(rect.width * dpr);
    this.canvas.height = Math.round(rect.height * dpr);
    this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    this.render();
  }

  startLoop() {
    if (!this.rafId) {
      this.lastFrameTs = performance.now();
      const stepFrame = (now) => {
        const dt = Math.min(0.1, Math.max(0, (now - this.lastFrameTs) / 1000));
        this.lastFrameTs = now;
        this.tick(dt);
        this.render();
      };
      const loop = (now) => {
        stepFrame(now);
        this.rafId = requestAnimationFrame(loop);
      };
      this.rafId = requestAnimationFrame(loop);
    }

    if (!this.watchdogId) {
      // Fallback ticker only fires when requestAnimationFrame is throttled in an unfocused webview
      this.watchdogId = setInterval(() => {
        const now = performance.now();
        const elapsed = (now - this.lastFrameTs) / 1000;
        if (elapsed >= 0.036) {
          const dt = Math.min(0.1, elapsed);
          this.lastFrameTs = now;
          this.tick(dt);
          this.render();
        }
      }, 25);
    }
  }

  destroy() {
    if (this.rafId) {
      cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }
    if (this.watchdogId) {
      clearInterval(this.watchdogId);
      this.watchdogId = null;
    }
    this.canvas = null;
    this.ctx = null;
  }

  kickoff() {
    if (this.phase !== 'PRE_MATCH') return;
    this.startLoop();
    this.phase = 'FIRST_HALF';
    if (this.speed === 0) this.speed = 1;
    this._pushCommentary(1, 'WHISTLE', "1' — Kickoff! The referee gets the match underway.");
    this._emitHud();
  }

  setSpeed(nextSpeed) {
    this.startLoop();
    this.speed = nextSpeed;
    this._emitHud();
  }

  setUserTactics(partial) {
    const club = this.userSide === 'home' ? this.homeClub : this.awayClub;
    club.tactics = {
      ...club.tactics,
      ...partial,
    };
    if (partial.formation && FORMATIONS[partial.formation]) {
      // Remap active players safely if formation changes
      const slots = FORMATIONS[partial.formation].slots;
      const teamPlayers = this.players
        .filter((p) => p.side === this.userSide)
        .sort((a, b) => a.slotIndex - b.slotIndex);
      teamPlayers.forEach((p, idx) => {
        p.slotIndex = idx;
        if (idx === 0) p.role = 'GK';
        else if (slots[idx]) p.role = p.role === 'GK' ? slots[idx].role : p.role;
      });
    }
    this._emitHud();
  }

  makeSubstitution(side, outgoingId, incomingId) {
    const usedKey = side === 'home' ? 'homeSubsUsed' : 'awaySubsUsed';
    if (this.stats[usedKey] >= MAX_SUBS) {
      return { ok: false, error: 'All 5 substitutions have been used.' };
    }

    const outIdx = this.players.findIndex((p) => p.id === outgoingId && p.side === side);
    const benchList = this.bench[side];
    const inIdx = benchList.findIndex((p) => p.id === incomingId);
    if (outIdx === -1 || inIdx === -1) {
      return { ok: false, error: 'Selected players unavailable for substitution.' };
    }

    const outgoing = this.players[outIdx];
    const incomingRaw = benchList[inIdx];

    if (outgoing.slotIndex === 0 && incomingRaw.role !== 'GK') {
      return { ok: false, error: 'Goalkeeper can only be replaced by a Goalkeeper.' };
    }
    if (outgoing.slotIndex !== 0 && incomingRaw.role === 'GK') {
      return { ok: false, error: 'Goalkeeper cannot be subbed into an outfield slot.' };
    }

    // Persist outgoing player's final energy
    const outRec = this.playerRecord.get(outgoing.id);
    if (outRec) outRec.endEnergy = outgoing.energy;

    const club = side === 'home' ? this.homeClub : this.awayClub;
    const formation = FORMATIONS[club.tactics.formation] || FORMATIONS['4-3-3'];
    const slotDef = formation.slots[outgoing.slotIndex] || formation.slots[1];

    const newEntity = this._createPitchEntity(
      incomingRaw,
      side,
      outgoing.slotIndex,
      slotDef
    );
    newEntity.x = outgoing.x;
    newEntity.y = outgoing.y;

    if (this.ball.ownerId === outgoing.id) {
      this.ball.ownerId = newEntity.id;
    }

    this.players[outIdx] = newEntity;
    benchList.splice(inIdx, 1);
    this.stats[usedKey] += 1;

    if (!this.playerRecord.has(newEntity.id)) {
      this.playerRecord.set(newEntity.id, {
        side,
        played: true,
        goals: 0,
        assists: 0,
        yellows: 0,
        endEnergy: newEntity.energy,
      });
    }

    const min = Math.max(1, Math.round(this.matchTime));
    const clubShort = club.shortName;
    const subText = `${min}' — SUB (${clubShort}): #${newEntity.shirtNumber} ${newEntity.name} on for ${outgoing.name}`;
    this._pushEvent({
      minute: min,
      type: 'SUB',
      side,
      playerIn: newEntity.name,
      playerOut: outgoing.name,
      text: subText,
    });
    this._pushCommentary(min, 'SUB', subText);
    this._showBanner('SUB', `SUB • ${clubShort}`, `${newEntity.name} ⇄ ${outgoing.name}`, '#38bdf8', 1.6);
    this._emitHud();

    return { ok: true };
  }

  getHudSnapshot() {
    const totalPoss = this.stats.homePossTicks + this.stats.awayPossTicks;
    const homePoss = Math.round((this.stats.homePossTicks / totalPoss) * 100);
    const userPlayers = this.players
      .filter((p) => p.side === this.userSide)
      .sort((a, b) => a.slotIndex - b.slotIndex)
      .map((p) => ({
        id: p.id,
        name: p.name,
        shirtNumber: p.shirtNumber,
        role: p.role,
        slotIndex: p.slotIndex,
        overall: p.overall,
        energy: Math.round(p.energy),
        yellowCards: p.yellowCards,
      }));

    const userBench = this.bench[this.userSide].map((p) => ({
      id: p.id,
      name: p.name,
      shirtNumber: p.shirtNumber,
      role: p.role,
      overall: p.overall,
      energy: Math.round(p.energy ?? 100),
      attack: p.attack,
      defense: p.defense,
      pace: p.pace,
      stamina: p.stamina,
    }));

    return {
      phase: this.phase,
      speed: this.speed,
      minute: Math.min(90, Math.floor(this.matchTime)),
      homeGoals: this.homeGoals,
      awayGoals: this.awayGoals,
      homePossession: homePoss,
      awayPossession: 100 - homePoss,
      homeShots: this.stats.homeShots,
      awayShots: this.stats.awayShots,
      homeOnTarget: this.stats.homeOnTarget,
      awayOnTarget: this.stats.awayOnTarget,
      subsUsed:
        this.userSide === 'home' ? this.stats.homeSubsUsed : this.stats.awaySubsUsed,
      maxSubs: MAX_SUBS,
      commentary: this.commentary.slice(0, 14),
      events: this.events.slice(-8),
      userPlayers,
      userBench,
    };
  }

  _emitHud() {
    if (this.onHudUpdate) {
      this.onHudUpdate(this.getHudSnapshot());
    }
  }

  _pushCommentary(minute, type, text) {
    const item = {
      id: `c-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      minute,
      type,
      text,
    };
    this.commentary = [item, ...this.commentary].slice(0, 28);
  }

  _pushEvent(evt) {
    this.events = [...this.events, evt];
    if (this.onEvent) this.onEvent(evt);
  }

  _showBanner(type, title, subtitle, color, durationSec = 1.6) {
    this.activeBanner = { type, title, subtitle, color };
    this.bannerTimer = durationSec;
  }

  tick(realDt) {
    if (this.phase === 'PRE_MATCH' || this.phase === 'FULL_TIME' || this.speed === 0) {
      return;
    }

    const scaledDt = realDt * this.speed;
    this.accumulator += scaledDt;
    let steps = 0;

    while (this.accumulator >= FIXED_DT && steps < 28) {
      this._stepSimulation(FIXED_DT);
      this.accumulator -= FIXED_DT;
      steps += 1;
      if (this.phase === 'FULL_TIME') break;
    }

    this.hudEmitTimer += realDt;
    if (this.hudEmitTimer >= 0.18) {
      this.hudEmitTimer = 0;
      this._emitHud();
    }
  }

  _stepSimulation(dt) {
    if (this.bannerTimer > 0) {
      this.bannerTimer -= dt;
      if (this.bannerTimer <= 0) {
        this.activeBanner = null;
      }
    }

    if (this.phase === 'HALF_TIME') {
      this.halfTimeCountdown -= dt;
      if (this.halfTimeCountdown <= 0) {
        this.phase = 'SECOND_HALF';
        this._positionForKickoff('away');
        this._pushCommentary(46, 'WHISTLE', "46' — Second half kicks off!");
        this._emitHud();
      }
      return;
    }

    // Celebration / stoppage freeze after a goal
    if (this.pauseSimTimer > 0) {
      this.pauseSimTimer -= dt;
      if (this.pauseSimTimer <= 0) {
        const concedingSide = this._pendingKickoffSide || 'home';
        this._pendingKickoffSide = null;
        this._positionForKickoff(concedingSide);
      }
      return;
    }

    // Advance match clock
    this.matchTime += dt * MATCH_MINS_PER_SEC;

    // Check Half-Time at 45'
    if (this.phase === 'FIRST_HALF' && this.matchTime >= 45) {
      this.matchTime = 45;
      this.phase = 'HALF_TIME';
      this.halfTimeCountdown = 1.25;
      this._showBanner('INFO', 'HALF TIME', `${this.homeGoals} - ${this.awayGoals}`, '#94a3b8', 1.2);
      this._pushCommentary(
        45,
        'WHISTLE',
        `45' — Half-Time: ${this.homeClub.shortName} ${this.homeGoals} - ${this.awayGoals} ${this.awayClub.shortName}.`
      );
      this._emitHud();
      return;
    }

    // Check Full-Time at 90'
    if (this.phase === 'SECOND_HALF' && this.matchTime >= 90) {
      this.matchTime = 90;
      this._finishMatch();
      return;
    }

    // AI second-half substitutions
    if (this.phase === 'SECOND_HALF' && this.matchTime >= this.aiSubCheckMinute) {
      this.aiSubCheckMinute += 9;
      this._performAiAutoSub();
    }

    // Track possession ticks
    if (this.ball.ownerId) {
      const owner = this.players.find((p) => p.id === this.ball.ownerId);
      if (owner) {
        if (owner.side === 'home') this.stats.homePossTicks += 1;
        else this.stats.awayPossTicks += 1;
      }
    }

    this._updatePlayersAI(dt);
    this._updateBallPhysics(dt);
  }

  _performAiAutoSub() {
    const aiSide = this.userSide === 'home' ? 'away' : 'home';
    const usedKey = aiSide === 'home' ? 'homeSubsUsed' : 'awaySubsUsed';
    if (this.stats[usedKey] >= 3) return;

    const bench = this.bench[aiSide].filter((p) => p.role !== 'GK');
    if (bench.length === 0) return;

    const tiredOutfield = this.players
      .filter((p) => p.side === aiSide && p.slotIndex > 0)
      .sort((a, b) => a.energy - b.energy)[0];

    if (!tiredOutfield || tiredOutfield.energy > 68) return;

    const replacement =
      bench.find((b) => b.role === tiredOutfield.role) || bench[0];
    if (replacement) {
      this.makeSubstitution(aiSide, tiredOutfield.id, replacement.id);
    }
  }

  _updatePlayersAI(dt) {
    const carrier = this.ball.ownerId
      ? this.players.find((p) => p.id === this.ball.ownerId)
      : null;
    const ownerSide = carrier ? carrier.side : null;

    // Determine pressers / loose-ball chasers per side
    const chasers = new Set();
    ['home', 'away'].forEach((side) => {
      const club = side === 'home' ? this.homeClub : this.awayClub;
      const mentality = MENTALITIES[club.tactics.mentality] || MENTALITIES.Balanced;

      if (!carrier) {
        // If pass is intended for a specific player on this side, they chase it
        if (this.ball.intendedReceiverId) {
          const rec = this.players.find(
            (p) => p.id === this.ball.intendedReceiverId && p.side === side
          );
          if (rec) chasers.add(rec.id);
        }
        // Plus nearest outfield player chases loose ball
        const nearest = this.players
          .filter((p) => p.side === side && p.slotIndex > 0 && p.cooldown <= 0)
          .sort(
            (a, b) =>
              Math.hypot(a.x - this.ball.x, a.y - this.ball.y) -
              Math.hypot(b.x - this.ball.x, b.y - this.ball.y)
          )[0];
        if (nearest) chasers.add(nearest.id);
      } else if (carrier.side !== side) {
        // Defending side sends pressCount closest players to close down ball carrier
        const sortedDef = this.players
          .filter((p) => p.side === side && p.slotIndex > 0 && p.cooldown <= 0)
          .sort(
            (a, b) =>
              Math.hypot(a.x - carrier.x, a.y - carrier.y) -
              Math.hypot(b.x - carrier.x, b.y - carrier.y)
          );
        for (let i = 0; i < mentality.pressCount && i < sortedDef.length; i += 1) {
          chasers.add(sortedDef[i].id);
        }
      }
    });

    // Update each player movement & carrier actions
    this.players.forEach((p) => {
      if (p.cooldown > 0) p.cooldown = Math.max(0, p.cooldown - dt);

      const club = p.side === 'home' ? this.homeClub : this.awayClub;
      const formation = FORMATIONS[club.tactics.formation] || FORMATIONS['4-3-3'];
      const mentality = MENTALITIES[club.tactics.mentality] || MENTALITIES.Balanced;
      const tempo = TEMPOS[club.tactics.tempo] || TEMPOS.Standard;
      const slotDef = formation.slots[p.slotIndex] || formation.slots[0];

      let targetX = p.x;
      let targetY = p.y;
      let sprinting = false;

      if (p.slotIndex === 0) {
        // Goalkeeper positioning along goalmouth arc
        const ownGoalX = p.side === 'home' ? 0 : PITCH_W;
        const dir = p.side === 'home' ? 1 : -1;
        const distBallToGoal = Math.hypot(this.ball.x - ownGoalX, this.ball.y - 34);
        const stepOut = distBallToGoal < 24 ? 4.4 : 2.5;
        targetX = ownGoalX + dir * stepOut;
        const angleY = 34 + clamp((this.ball.y - 34) * 0.32, -3.3, 3.3);
        targetY = angleY;
        if (
          !carrier &&
          distBallToGoal < 11 &&
          Math.hypot(this.ball.vx, this.ball.vy) < 8
        ) {
          targetX = this.ball.x;
          targetY = this.ball.y;
          sprinting = true;
        }
      } else if (carrier && carrier.id === p.id) {
        // Ball carrier dribbles toward opponent goal and executes pass/shot decisions
        sprinting = true;
        const oppGoalX = p.side === 'home' ? PITCH_W : 0;
        const dir = p.side === 'home' ? 1 : -1;

        // Slight evasion from closest defender
        const nearestOpp = this.players
          .filter((o) => o.side !== p.side && o.slotIndex > 0)
          .sort(
            (a, b) =>
              Math.hypot(a.x - p.x, a.y - p.y) - Math.hypot(b.x - p.x, b.y - p.y)
          )[0];

        let evadeY = 0;
        if (nearestOpp && Math.hypot(nearestOpp.x - p.x, nearestOpp.y - p.y) < 7) {
          evadeY = p.y >= nearestOpp.y ? 3.5 : -3.5;
        }

        targetX = clamp(p.x + dir * 10, 4, PITCH_W - 4);
        targetY = clamp(p.y * 0.75 + 34 * 0.25 + evadeY, 5, PITCH_H - 5);

        p.decisionTimer -= dt;
        const underHeavyPress =
          nearestOpp && Math.hypot(nearestOpp.x - p.x, nearestOpp.y - p.y) < 2.9;

        if (p.decisionTimer <= 0 || underHeavyPress) {
          this._evaluateCarrierDecision(p, mentality, tempo, oppGoalX, underHeavyPress);
        }
      } else if (chasers.has(p.id)) {
        // Active presser or loose-ball chaser
        sprinting = true;
        targetX = this.ball.x + this.ball.vx * 0.18;
        targetY = this.ball.y + this.ball.vy * 0.18;
      } else {
        // Tactical anchor positioning + off-ball runs
        const ballProg =
          p.side === 'home' ? this.ball.x / PITCH_W : 1 - this.ball.x / PITCH_W;
        const teamHasBall = ownerSide === p.side;

        const dynamicShift =
          (ballProg - 0.48) * 0.34 +
          (teamHasBall ? slotDef.forwardBias * 0.65 : -0.045) +
          mentality.lineShift;

        const localNx = clamp(slotDef.nx + dynamicShift, 0.11, 0.91);
        const worldNx = p.side === 'home' ? localNx : 1 - localNx;

        const baseWorldNy = p.side === 'home' ? slotDef.ny : 1 - slotDef.ny;
        const ballCompactNy = (this.ball.y / PITCH_H - 0.5) * 0.16;
        const worldNy = clamp(baseWorldNy + ballCompactNy, 0.08, 0.92);

        targetX = worldNx * PITCH_W;
        targetY = worldNy * PITCH_H;

        // Forward support run if teammate nearby has ball
        if (teamHasBall && carrier && (p.role === 'FWD' || p.role === 'MID')) {
          const dCarrier = Math.hypot(carrier.x - p.x, carrier.y - p.y);
          if (dCarrier < 26) {
            const dir = p.side === 'home' ? 1 : -1;
            targetX = clamp(targetX + dir * 6.5, 7, PITCH_W - 7);
            sprinting = true;
          }
        }
      }

      // Anti-clumping separation steering
      let sepX = 0;
      let sepY = 0;
      if (p.slotIndex > 0) {
        for (let i = 0; i < this.players.length; i += 1) {
          const q = this.players[i];
          if (q.id === p.id || q.slotIndex === 0) continue;
          const dx = p.x - q.x;
          const dy = p.y - q.y;
          const d = Math.hypot(dx, dy);
          if (d < 0.01) {
            sepX += rand(-1, 1);
            sepY += rand(-1, 1);
            continue;
          }
          const minSpace = q.side === p.side ? 6.2 : chasers.has(p.id) ? 1.1 : 2.5;
          if (d < minSpace) {
            const push = ((minSpace - d) / minSpace) * (q.side === p.side ? 5.6 : 2.8);
            sepX += (dx / d) * push;
            sepY += (dy / d) * push;
          }
        }
      }

      // Compute stamina-scaled speed
      const baseSpeed = 7.5 + (p.pace / 100) * 3.7;
      const fatigueFactor = 0.58 + 0.42 * (p.energy / 100);
      const carrierPenalty = carrier && carrier.id === p.id ? 0.93 : 1.0;
      const maxSpeed = baseSpeed * fatigueFactor * tempo.speedBoost * carrierPenalty;

      const toTargetX = targetX - p.x;
      const toTargetY = targetY - p.y;
      const distTarget = Math.hypot(toTargetX, toTargetY);

      let desiredVx = 0;
      let desiredVy = 0;
      if (distTarget > 0.25) {
        const arriveScale = distTarget < 2.2 ? distTarget / 2.2 : 1.0;
        desiredVx = (toTargetX / distTarget) * maxSpeed * arriveScale;
        desiredVy = (toTargetY / distTarget) * maxSpeed * arriveScale;
      }

      desiredVx += sepX;
      desiredVy += sepY;

      const desiredMag = Math.hypot(desiredVx, desiredVy);
      if (desiredMag > maxSpeed) {
        desiredVx = (desiredVx / desiredMag) * maxSpeed;
        desiredVy = (desiredVy / desiredMag) * maxSpeed;
      }

      // Smooth velocity blend
      const accel = 9.5 * dt;
      p.vx += (desiredVx - p.vx) * Math.min(1, accel);
      p.vy += (desiredVy - p.vy) * Math.min(1, accel);

      p.x = clamp(p.x + p.vx * dt, 0.8, PITCH_W - 0.8);
      p.y = clamp(p.y + p.vy * dt, 1.0, PITCH_H - 1.0);

      // Stamina drain
      const actualSpeed = Math.hypot(p.vx, p.vy);
      if (p.slotIndex > 0 && (sprinting || actualSpeed > baseSpeed * 0.58)) {
        const enduranceSave = (p.stamina / 100) * 0.16;
        const drainPerSec = Math.max(0.12, 0.34 - enduranceSave) * tempo.sprintDrainMult;
        p.energy = Math.max(12, p.energy - drainPerSec * dt);
      } else {
        // Slight breath recovery when walking
        p.energy = Math.min(100, p.energy + 0.05 * dt);
      }

      const rec = this.playerRecord.get(p.id);
      if (rec) rec.endEnergy = p.energy;
    });

    // Tackle checks against ball carrier
    if (this.ball.ownerId) {
      const currentCarrier = this.players.find((p) => p.id === this.ball.ownerId);
      if (currentCarrier && currentCarrier.slotIndex > 0) {
        this._resolveTackles(currentCarrier);
      } else if (currentCarrier && currentCarrier.slotIndex === 0) {
        // GK distributes ball promptly
        currentCarrier.decisionTimer -= dt;
        if (currentCarrier.decisionTimer <= 0) {
          const club =
            currentCarrier.side === 'home' ? this.homeClub : this.awayClub;
          const mentality =
            MENTALITIES[club.tactics.mentality] || MENTALITIES.Balanced;
          const tempo = TEMPOS[club.tactics.tempo] || TEMPOS.Standard;
          this._attemptPass(currentCarrier, mentality, tempo, true);
        }
      }
    }
  }

  _evaluateCarrierDecision(p, mentality, tempo, oppGoalX, underHeavyPress) {
    p.decisionTimer = tempo.decisionDelay * rand(0.78, 1.22);

    const distToGoal = Math.hypot(oppGoalX - p.x, 34 - p.y);
    const angleFactor = 1 - Math.min(0.75, Math.abs(p.y - 34) / 30);

    // 1. Check shooting opportunity near penalty area
    if (distToGoal <= mentality.shootRange && p.role !== 'GK') {
      const closeBonus = distToGoal < 17 ? 0.66 : distToGoal < 22.5 ? 0.38 : 0.14;
      const skillBonus = (p.attack / 100) * 0.38;
      const shootProb = (closeBonus + skillBonus) * angleFactor;
      if (Math.random() < shootProb || distToGoal < 13.5) {
        this._performShot(p, oppGoalX);
        return;
      }
    }

    // 2. Evaluate passing options
    const passed = this._attemptPass(p, mentality, tempo, underHeavyPress);
    if (!passed && underHeavyPress && distToGoal <= 30) {
      // Speculative effort under pressure near final third
      if (Math.random() < 0.28) {
        this._performShot(p, oppGoalX);
      }
    }
  }

  _attemptPass(p, mentality, tempo, forceRelease = false) {
    const dir = p.side === 'home' ? 1 : -1;
    const teammates = this.players.filter(
      (tm) => tm.side === p.side && tm.id !== p.id
    );
    const opponents = this.players.filter((op) => op.side !== p.side);

    let bestTm = null;
    let bestScore = forceRelease ? -25 : 4.5;

    teammates.forEach((tm) => {
      if (tm.slotIndex === 0 && !forceRelease) return;
      const dist = Math.hypot(tm.x - p.x, tm.y - p.y);
      if (dist < 5.5 || dist > 46) return;

      const forwardGain = (tm.x - p.x) * dir;
      let minLaneClearance = 99;
      let nearestMarker = 99;

      opponents.forEach((op) => {
        const laneD = distToSegment(op.x, op.y, p.x, p.y, tm.x, tm.y);
        if (laneD < minLaneClearance) minLaneClearance = laneD;
        const markD = Math.hypot(op.x - tm.x, op.y - tm.y);
        if (markD < nearestMarker) nearestMarker = markD;
      });

      if (minLaneClearance < 1.7 && !forceRelease) return;

      const score =
        forwardGain * 0.55 * mentality.forwardPassWeight +
        Math.min(10, minLaneClearance) * 1.45 +
        Math.min(9, nearestMarker) * 1.1 -
        dist * 0.14 +
        rand(-2.2, 2.2);

      if (score > bestScore) {
        bestScore = score;
        bestTm = tm;
      }
    });

    if (!bestTm) return false;

    const leadX = clamp(bestTm.x + bestTm.vx * 0.32, 3, PITCH_W - 3);
    const leadY = clamp(bestTm.y + bestTm.vy * 0.32, 3, PITCH_H - 3);
    const dx = leadX - p.x;
    const dy = leadY - p.y;
    const dist = Math.max(1, Math.hypot(dx, dy));

    const passSpeed = clamp((16.2 + dist * 0.36) * tempo.passSpeedMult, 15.5, 30);
    const inaccuracy = ((100 - (p.attack * 0.5 + p.overall * 0.5)) / 100) * 1.8;
    const angle = Math.atan2(dy, dx) + rand(-0.06, 0.06) * inaccuracy;

    this.ball.ownerId = null;
    this.ball.intendedReceiverId = bestTm.id;
    this.ball.lastPasserId = p.id;
    this.ball.lastTouchSide = p.side;
    this.ball.isShot = false;
    this.ball.vx = Math.cos(angle) * passSpeed;
    this.ball.vy = Math.sin(angle) * passSpeed;
    this.ball.vz = dist > 23 ? Math.min(5.2, dist * 0.14) : 0;
    p.cooldown = 0.35;

    return true;
  }

  _performShot(p, oppGoalX) {
    const cornerOffset = (Math.random() < 0.5 ? -1 : 1) * rand(0.9, 2.55);
    const skillAcc = (p.attack * 0.75 + p.energy * 0.25) / 100;
    const scatter = (1.08 - skillAcc) * 2.65;
    const aimY = 34 + cornerOffset + rand(-scatter, scatter);

    const dx = oppGoalX - p.x;
    const dy = aimY - p.y;
    const dist = Math.max(1, Math.hypot(dx, dy));
    const shotSpeed = 25.5 + (p.attack / 100) * 10;

    this.ball.ownerId = null;
    this.ball.intendedReceiverId = null;
    this.ball.lastTouchSide = p.side;
    this.ball.isShot = true;
    this.ball.shotShooterId = p.id;
    this.ball.shotSide = p.side;
    this.ball.vx = (dx / dist) * shotSpeed;
    this.ball.vy = (dy / dist) * shotSpeed;
    this.ball.vz = rand(0.6, 2.4);
    p.cooldown = 0.65;

    if (p.side === 'home') this.stats.homeShots += 1;
    else this.stats.awayShots += 1;

    const min = Math.max(1, Math.round(this.matchTime));
    const onTargetEstimate = aimY >= GOAL_Y_MIN - 0.3 && aimY <= GOAL_Y_MAX + 0.3;
    if (!onTargetEstimate && Math.random() < 0.55) {
      this._pushCommentary(
        min,
        'SHOT',
        `${min}' — ${p.name} fires wide from ${Math.round(dist)}m!`
      );
    }
  }

  _resolveTackles(carrier) {
    const defenders = this.players.filter(
      (d) =>
        d.side !== carrier.side &&
        d.slotIndex > 0 &&
        d.cooldown <= 0 &&
        Math.hypot(d.x - carrier.x, d.y - carrier.y) < 1.85
    );

    if (defenders.length === 0) return;
    const def = defenders[0];
    const defClub = def.side === 'home' ? this.homeClub : this.awayClub;
    const mentality =
      MENTALITIES[defClub.tactics.mentality] || MENTALITIES.Balanced;

    // Check for tactical foul / yellow card
    const fatigueRisk = def.energy < 50 ? 1.35 : 1.0;
    const foulChance = 0.026 * mentality.tackleAggression * fatigueRisk;
    if (
      def.yellowCards === 0 &&
      this.totalYellows < 5 &&
      Math.random() < foulChance
    ) {
      def.yellowCards = 1;
      def.cooldown = 1.9;
      this.totalYellows += 1;

      const rec = this.playerRecord.get(def.id);
      if (rec) rec.yellows += 1;

      const min = Math.max(1, Math.round(this.matchTime));
      const text = `${min}' — YELLOW CARD: ${def.name} (${defClub.shortName}) booked for a late challenge on ${carrier.name}.`;
      this._pushEvent({
        minute: min,
        type: 'YELLOW',
        side: def.side,
        playerName: def.name,
        text,
      });
      this._pushCommentary(min, 'YELLOW', text);
      this._showBanner('YELLOW', 'YELLOW CARD', `${def.name} (${min}')`, '#facc15', 1.5);
      carrier.decisionTimer = 0.15;
      return;
    }

    const defRoll =
      def.defense * 0.62 + def.pace * 0.20 + def.energy * 0.18 + rand(-14, 14);
    const atkRoll =
      carrier.attack * 0.46 +
      carrier.pace * 0.34 +
      carrier.energy * 0.20 +
      rand(-14, 14);

    if (defRoll > atkRoll) {
      // Clean tackle won
      this.ball.ownerId = def.id;
      this.ball.lastTouchSide = def.side;
      this.ball.lastPasserId = null;
      this.ball.isShot = false;
      def.decisionTimer = 0.32;
      carrier.cooldown = 1.25;
    } else {
      // Attacker rides tackle
      def.cooldown = 1.15;
    }
  }

  _updateBallPhysics(dt) {
    if (this.ball.ownerId) {
      const owner = this.players.find((p) => p.id === this.ball.ownerId);
      if (owner) {
        const dir = owner.side === 'home' ? 1 : -1;
        const speedMag = Math.hypot(owner.vx, owner.vy);
        const offsetX = speedMag > 0.6 ? (owner.vx / speedMag) * 1.15 : dir * 1.05;
        const offsetY = speedMag > 0.6 ? (owner.vy / speedMag) * 1.15 : 0;
        this.ball.x = clamp(owner.x + offsetX, 0.5, PITCH_W - 0.5);
        this.ball.y = clamp(owner.y + offsetY, 0.5, PITCH_H - 0.5);
        this.ball.z = 0;
        this.ball.vx = owner.vx;
        this.ball.vy = owner.vy;
        this.ball.vz = 0;
        this.ball.trail = [];
        return;
      }
      this.ball.ownerId = null;
    }

    // Free ball motion
    this.ball.x += this.ball.vx * dt;
    this.ball.y += this.ball.vy * dt;

    if (this.ball.z > 0 || this.ball.vz !== 0) {
      this.ball.z += this.ball.vz * dt;
      this.ball.vz -= 15.5 * dt;
      if (this.ball.z <= 0) {
        this.ball.z = 0;
        this.ball.vz = Math.abs(this.ball.vz) > 2.8 ? -this.ball.vz * 0.32 : 0;
      }
    }

    // Ground friction
    const drag = this.ball.z > 0.2 ? 0.993 : 0.976;
    const factor = Math.pow(drag, dt * 60);
    this.ball.vx *= factor;
    this.ball.vy *= factor;

    const ballSpeed = Math.hypot(this.ball.vx, this.ball.vy);
    if (ballSpeed > 11) {
      this.ball.trail.push({ x: this.ball.x, y: this.ball.y });
      if (this.ball.trail.length > 8) this.ball.trail.shift();
    } else if (this.ball.trail.length > 0) {
      this.ball.trail.shift();
    }

    // Check GK saves & player ball control
    if (this.ball.z < 2.3) {
      // 1. Goalkeeper save check on shots
      if (this.ball.isShot) {
        const defendingSide = this.ball.shotSide === 'home' ? 'away' : 'home';
        const gk = this.players.find(
          (p) => p.side === defendingSide && p.slotIndex === 0
        );
        if (gk && Math.hypot(gk.x - this.ball.x, gk.y - this.ball.y) < 2.35) {
          if (this.ball.shotSide === 'home') this.stats.homeOnTarget += 1;
          else this.stats.awayOnTarget += 1;

          const shooter = this.players.find((p) => p.id === this.ball.shotShooterId);
          const atkPower = shooter ? shooter.attack : 75;
          const gkSkill = gk.defense * 0.72 + gk.overall * 0.28;
          const saveProb = clamp(0.45 + (gkSkill - atkPower) * 0.011, 0.20, 0.72);

          if (Math.random() < saveProb) {
            const min = Math.max(1, Math.round(this.matchTime));
            if (Math.random() < 0.62) {
              // Clean catch
              this.ball.ownerId = gk.id;
              this.ball.isShot = false;
              this.ball.lastTouchSide = gk.side;
              this.ball.lastPasserId = null;
              gk.decisionTimer = 0.65;
              this._pushCommentary(
                min,
                'SAVE',
                `${min}' — Strong hands from ${gk.name} to hold ${shooter?.name || 'the attacker'}'s effort!`
              );
            } else {
              // Diving parry
              const dir = gk.side === 'home' ? 1 : -1;
              this.ball.isShot = false;
              this.ball.lastTouchSide = gk.side;
              this.ball.vx = dir * rand(7, 12);
              this.ball.vy = (this.ball.y >= 34 ? 1 : -1) * rand(8, 13);
              gk.cooldown = 0.45;
              this._pushCommentary(
                min,
                'SAVE',
                `${min}' — Diving save! ${gk.name} parries it away!`
              );
            }
            return;
          }
        }
      }

      // 2. Outfield / loose ball control pickup
      const catchRadius = this.ball.isShot ? 0.95 : 1.75;
      const candidates = this.players
        .filter(
          (p) =>
            p.cooldown <= 0 &&
            (!this.ball.isShot || p.id !== this.ball.shotShooterId) &&
            Math.hypot(p.x - this.ball.x, p.y - this.ball.y) <= catchRadius
        )
        .sort(
          (a, b) =>
            Math.hypot(a.x - this.ball.x, a.y - this.ball.y) -
            Math.hypot(b.x - this.ball.x, b.y - this.ball.y)
        );

      if (candidates.length > 0) {
        const picker = candidates[0];
        // Fast shots can deflect off defenders instead of sticking cleanly
        if (this.ball.isShot && ballSpeed > 18 && picker.side !== this.ball.shotSide) {
          if (Math.random() < 0.38) {
            this.ball.isShot = false;
            this.ball.vx = -this.ball.vx * 0.35 + rand(-3, 3);
            this.ball.vy = this.ball.vy * 0.4 + rand(-6, 6);
            picker.cooldown = 0.4;
            return;
          }
          return;
        } else if (!this.ball.isShot) {
          if (picker.side !== this.ball.lastTouchSide) {
            this.ball.lastPasserId = null;
          }
          this.ball.ownerId = picker.id;
          this.ball.intendedReceiverId = null;
          this.ball.isShot = false;
          this.ball.lastTouchSide = picker.side;
          picker.decisionTimer = picker.slotIndex === 0 ? 0.55 : 0.32;
          return;
        }
      }
    }

    // 3. Goal line & boundary checks
    if (this.ball.x <= 0.15) {
      if (this.ball.y >= GOAL_Y_MIN && this.ball.y <= GOAL_Y_MAX) {
        this._triggerGoal('away');
        return;
      }
      this._restartGoalKick('home');
      return;
    }

    if (this.ball.x >= PITCH_W - 0.15) {
      if (this.ball.y >= GOAL_Y_MIN && this.ball.y <= GOAL_Y_MAX) {
        this._triggerGoal('home');
        return;
      }
      this._restartGoalKick('away');
      return;
    }

    if (this.ball.y <= 0.3 || this.ball.y >= PITCH_H - 0.3) {
      const throwSide = this.ball.lastTouchSide === 'home' ? 'away' : 'home';
      const clampedX = clamp(this.ball.x, 5, PITCH_W - 5);
      const clampedY = this.ball.y <= 0.3 ? 1.4 : PITCH_H - 1.4;
      const thrower = this.players
        .filter((p) => p.side === throwSide && p.slotIndex > 0)
        .sort(
          (a, b) =>
            Math.hypot(a.x - clampedX, a.y - clampedY) -
            Math.hypot(b.x - clampedX, b.y - clampedY)
        )[0];

      if (thrower) {
        thrower.x = clampedX;
        thrower.y = clampedY;
        this.ball.x = clampedX;
        this.ball.y = clampedY;
        this.ball.vx = 0;
        this.ball.vy = 0;
        this.ball.z = 0;
        this.ball.isShot = false;
        this.ball.ownerId = thrower.id;
        this.ball.lastTouchSide = throwSide;
        this.ball.lastPasserId = null;
        thrower.decisionTimer = 0.25;
      }
    }
  }

  _restartGoalKick(defendingSide) {
    const gk = this.players.find(
      (p) => p.side === defendingSide && p.slotIndex === 0
    );
    const spotX = defendingSide === 'home' ? 5.2 : PITCH_W - 5.2;
    this.ball.x = spotX;
    this.ball.y = 34;
    this.ball.z = 0;
    this.ball.vx = 0;
    this.ball.vy = 0;
    this.ball.isShot = false;
    this.ball.intendedReceiverId = null;
    this.ball.lastPasserId = null;

    if (gk) {
      gk.x = spotX;
      gk.y = 34;
      this.ball.ownerId = gk.id;
      this.ball.lastTouchSide = defendingSide;
      gk.decisionTimer = 0.45;
    } else {
      this.ball.ownerId = null;
    }
  }

  _triggerGoal(scoringSide) {
    if (scoringSide === 'home') {
      this.homeGoals += 1;
      this.stats.homeOnTarget = Math.max(this.stats.homeOnTarget + 1, this.homeGoals);
    } else {
      this.awayGoals += 1;
      this.stats.awayOnTarget = Math.max(this.stats.awayOnTarget + 1, this.awayGoals);
    }

    const shooter =
      this.players.find(
        (p) => p.id === this.ball.shotShooterId && p.side === scoringSide
      ) ||
      this.players
        .filter((p) => p.side === scoringSide && p.slotIndex > 0)
        .sort(
          (a, b) =>
            Math.hypot(a.x - this.ball.x, a.y - this.ball.y) -
            Math.hypot(b.x - this.ball.x, b.y - this.ball.y)
        )[0];

    const scorerName = shooter ? shooter.name : 'Forward';
    if (shooter) {
      const rec = this.playerRecord.get(shooter.id);
      if (rec) rec.goals += 1;
    }

    let assisterName = null;
    if (
      this.ball.lastPasserId &&
      (!shooter || this.ball.lastPasserId !== shooter.id)
    ) {
      const assister = this.players.find(
        (p) => p.id === this.ball.lastPasserId && p.side === scoringSide
      );
      if (assister) {
        assisterName = assister.name;
        const aRec = this.playerRecord.get(assister.id);
        if (aRec) aRec.assists += 1;
      }
    }

    const min = Math.max(1, Math.min(90, Math.round(this.matchTime)));
    const club = scoringSide === 'home' ? this.homeClub : this.awayClub;

    const goalEntry = {
      side: scoringSide,
      name: scorerName,
      assist: assisterName,
      minute: min,
    };
    this.scorers.push(goalEntry);

    const assistSuffix = assisterName ? ` (assist: ${assisterName})` : '';
    const text = `${min}' — GOAL! ${scorerName} scores for ${club.name}!${assistSuffix} [${this.homeGoals}-${this.awayGoals}]`;

    this._pushEvent({
      minute: min,
      type: 'GOAL',
      side: scoringSide,
      playerName: scorerName,
      text,
    });
    this._pushCommentary(min, 'GOAL', text);
    this._showBanner(
      'GOAL',
      'GOAL!',
      `${club.shortName} • ${scorerName} (${min}')`,
      club.primaryColor,
      1.6
    );

    this.ball.ownerId = null;
    this.ball.vx = 0;
    this.ball.vy = 0;
    this.ball.isShot = false;
    this.ball.trail = [];

    this._pendingKickoffSide = scoringSide === 'home' ? 'away' : 'home';
    this.pauseSimTimer = 1.55;
    this._emitHud();
  }

  _finishMatch() {
    this.phase = 'FULL_TIME';
    const ftText = `90' — FULL TIME! ${this.homeClub.name} ${this.homeGoals} - ${this.awayGoals} ${this.awayClub.name}.`;
    this._pushCommentary(90, 'WHISTLE', ftText);
    this._showBanner(
      'INFO',
      'FULL TIME',
      `${this.homeClub.shortName} ${this.homeGoals} - ${this.awayGoals} ${this.awayClub.shortName}`,
      '#34d399',
      3.0
    );

    // Sync final energy for all active players
    this.players.forEach((p) => {
      const rec = this.playerRecord.get(p.id);
      if (rec) rec.endEnergy = p.energy;
    });

    const playerUpdates = {};
    this.playerRecord.forEach((val, playerId) => {
      if (val.side === this.userSide) {
        playerUpdates[playerId] = { ...val };
      }
    });

    this._emitHud();

    if (this.onFullTime) {
      this.onFullTime({
        fixtureId: this.fixture.id,
        homeGoals: this.homeGoals,
        awayGoals: this.awayGoals,
        scorers: this.scorers,
        playerUpdates,
      });
    }
  }

  render() {
    if (!this.ctx) return;
    renderPitchFrame(this.ctx, this.cssWidth, this.cssHeight, {
      homeClub: this.homeClub,
      awayClub: this.awayClub,
      players: this.players,
      ball: this.ball,
      activeBanner: this.activeBanner,
    });
  }
}
