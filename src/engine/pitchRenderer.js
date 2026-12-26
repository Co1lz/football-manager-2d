export const PITCH_W = 105;
export const PITCH_H = 68;
export const GOAL_Y_MIN = 30.1;
export const GOAL_Y_MAX = 37.9;

function hexToRgb(hex) {
  const clean = (hex || '#ffffff').replace('#', '');
  const full =
    clean.length === 3
      ? clean
          .split('')
          .map((c) => c + c)
          .join('')
      : clean;
  const num = parseInt(full, 16) || 0;
  return {
    r: (num >> 16) & 255,
    g: (num >> 8) & 255,
    b: num & 255,
  };
}

function colorDistance(hexA, hexB) {
  const a = hexToRgb(hexA);
  const b = hexToRgb(hexB);
  return Math.hypot(a.r - b.r, a.g - b.g, a.b - b.b);
}

export function resolveKitColors(homeClub, awayClub) {
  const homeKit = {
    primary: homeClub.primaryColor || '#0ea5e9',
    secondary: homeClub.secondaryColor || '#f8fafc',
    text: homeClub.textColor || '#ffffff',
  };

  let awayKit = {
    primary: awayClub.primaryColor || '#ef4444',
    secondary: awayClub.secondaryColor || '#ffffff',
    text: awayClub.textColor || '#ffffff',
  };

  if (colorDistance(homeKit.primary, awayKit.primary) < 115) {
    // Switch away side to high-contrast change kit
    const homeRgb = hexToRgb(homeKit.primary);
    const homeLum = 0.299 * homeRgb.r + 0.587 * homeRgb.g + 0.114 * homeRgb.b;
    if (homeLum > 160) {
      awayKit = {
        primary: '#1e293b',
        secondary: awayClub.primaryColor || '#38bdf8',
        text: '#f8fafc',
      };
    } else {
      awayKit = {
        primary: '#f8fafc',
        secondary: awayClub.primaryColor || '#0f172a',
        text: '#0f172a',
      };
    }
  }

  return { homeKit, awayKit };
}

export function renderPitchFrame(ctx, cssWidth, cssHeight, state) {
  if (!ctx || cssWidth <= 0 || cssHeight <= 0 || !state) return;

  ctx.clearRect(0, 0, cssWidth, cssHeight);

  // Dark stadium surround
  ctx.fillStyle = '#060c14';
  ctx.fillRect(0, 0, cssWidth, cssHeight);

  // Maintain exact 105:68 pitch ratio with room for protruding goal nets
  const padX = Math.max(11, cssWidth * 0.036);
  const padY = Math.max(8, cssHeight * 0.042);
  const availW = cssWidth - padX * 2;
  const availH = cssHeight - padY * 2;

  const pitchAspect = PITCH_W / PITCH_H;
  let drawW = availW;
  let drawH = drawW / pitchAspect;
  if (drawH > availH) {
    drawH = availH;
    drawW = drawH * pitchAspect;
  }

  const originX = (cssWidth - drawW) / 2;
  const originY = (cssHeight - drawH) / 2;
  const scale = drawW / PITCH_W;

  const toX = (mx) => originX + mx * scale;
  const toY = (my) => originY + my * scale;

  // Outer pitch apron shadow
  ctx.fillStyle = '#091914';
  ctx.beginPath();
  ctx.roundRect(originX - 5, originY - 5, drawW + 10, drawH + 10, 8);
  ctx.fill();

  // Mowed dark-emerald turf stripes
  const numStripes = 14;
  const stripeW = drawW / numStripes;
  for (let i = 0; i < numStripes; i += 1) {
    ctx.fillStyle = i % 2 === 0 ? '#0d2b20' : '#103427';
    ctx.fillRect(originX + i * stripeW, originY, stripeW + 0.5, drawH);
  }

  // Subtle floodlight radial vignette
  const grad = ctx.createRadialGradient(
    originX + drawW * 0.5,
    originY + drawH * 0.5,
    drawW * 0.12,
    originX + drawW * 0.5,
    originY + drawH * 0.5,
    drawW * 0.72
  );
  grad.addColorStop(0, 'rgba(52, 211, 153, 0.05)');
  grad.addColorStop(1, 'rgba(3, 7, 18, 0.28)');
  ctx.fillStyle = grad;
  ctx.fillRect(originX, originY, drawW, drawH);

  // Crisp pitch markings
  ctx.strokeStyle = 'rgba(226, 248, 238, 0.44)';
  ctx.lineWidth = Math.max(1.2, scale * 0.22);

  // Touchlines & Goal lines
  ctx.strokeRect(originX, originY, drawW, drawH);

  // Halfway line & Center circle
  const midX = toX(PITCH_W / 2);
  const midY = toY(PITCH_H / 2);
  ctx.beginPath();
  ctx.moveTo(midX, originY);
  ctx.lineTo(midX, originY + drawH);
  ctx.stroke();

  ctx.beginPath();
  ctx.arc(midX, midY, 9.15 * scale, 0, Math.PI * 2);
  ctx.stroke();

  // Center spot
  ctx.fillStyle = 'rgba(226, 248, 238, 0.65)';
  ctx.beginPath();
  ctx.arc(midX, midY, Math.max(1.8, 0.45 * scale), 0, Math.PI * 2);
  ctx.fill();

  // Penalty boxes (16.5m x 40.32m) & 6-yard boxes (5.5m x 18.32m)
  const penY = toY((PITCH_H - 40.32) / 2);
  const penH = 40.32 * scale;
  const penW = 16.5 * scale;

  ctx.strokeRect(originX, penY, penW, penH);
  ctx.strokeRect(originX + drawW - penW, penY, penW, penH);

  const sixY = toY((PITCH_H - 18.32) / 2);
  const sixH = 18.32 * scale;
  const sixW = 5.5 * scale;

  ctx.strokeRect(originX, sixY, sixW, sixH);
  ctx.strokeRect(originX + drawW - sixW, sixY, sixW, sixH);

  // Penalty spots & Penalty D arcs
  const leftPenSpotX = toX(11);
  const rightPenSpotX = toX(PITCH_W - 11);
  ctx.beginPath();
  ctx.arc(leftPenSpotX, midY, Math.max(1.5, 0.36 * scale), 0, Math.PI * 2);
  ctx.arc(rightPenSpotX, midY, Math.max(1.5, 0.36 * scale), 0, Math.PI * 2);
  ctx.fill();

  ctx.beginPath();
  ctx.arc(leftPenSpotX, midY, 9.15 * scale, -0.93, 0.93);
  ctx.stroke();

  ctx.beginPath();
  ctx.arc(rightPenSpotX, midY, 9.15 * scale, Math.PI - 0.93, Math.PI + 0.93);
  ctx.stroke();

  // Corner arcs
  const cornerR = 1.4 * scale;
  const corners = [
    [originX, originY, 0, Math.PI / 2],
    [originX + drawW, originY, Math.PI / 2, Math.PI],
    [originX + drawW, originY + drawH, Math.PI, Math.PI * 1.5],
    [originX, originY + drawH, Math.PI * 1.5, Math.PI * 2],
  ];
  corners.forEach(([cx, cy, a0, a1]) => {
    ctx.beginPath();
    ctx.arc(cx, cy, cornerR, a0, a1);
    ctx.stroke();
  });

  // Resolve kits
  const { homeKit, awayKit } = resolveKitColors(state.homeClub, state.awayClub);

  // Goals (protruding left & right nets with team accent posts)
  const goalTop = toY(GOAL_Y_MIN);
  const goalHeight = (GOAL_Y_MAX - GOAL_Y_MIN) * scale;
  const goalDepth = Math.max(6, 2.4 * scale);

  // Left goal (Home defends)
  ctx.fillStyle = 'rgba(241, 245, 249, 0.14)';
  ctx.fillRect(originX - goalDepth, goalTop, goalDepth, goalHeight);
  ctx.strokeStyle = homeKit.primary;
  ctx.lineWidth = 2;
  ctx.strokeRect(originX - goalDepth, goalTop, goalDepth, goalHeight);

  // Right goal (Away defends)
  ctx.fillStyle = 'rgba(241, 245, 249, 0.14)';
  ctx.fillRect(originX + drawW, goalTop, goalDepth, goalHeight);
  ctx.strokeStyle = awayKit.primary;
  ctx.lineWidth = 2;
  ctx.strokeRect(originX + drawW, goalTop, goalDepth, goalHeight);

  // Subtle team end-zone direction watermarks
  ctx.font = `700 ${Math.max(8, Math.round(scale * 2.1))}px system-ui, -apple-system, sans-serif`;
  ctx.textAlign = 'left';
  ctx.fillStyle = 'rgba(226, 248, 238, 0.22)';
  ctx.fillText(`${state.homeClub.shortName} ▶`, originX + 5, originY + 12);
  ctx.textAlign = 'right';
  ctx.fillText(`◀ ${state.awayClub.shortName}`, originX + drawW - 5, originY + 12);

  // Draw active pass / shot motion trail
  const { ball } = state;
  if (ball.trail && ball.trail.length > 1) {
    for (let i = 0; i < ball.trail.length - 1; i += 1) {
      const p0 = ball.trail[i];
      const p1 = ball.trail[i + 1];
      const alpha = ((i + 1) / ball.trail.length) * 0.36;
      ctx.strokeStyle = ball.isShot
        ? `rgba(251, 191, 36, ${alpha * 1.4})`
        : `rgba(248, 250, 252, ${alpha})`;
      ctx.lineWidth = Math.max(1.2, ((i + 1) / ball.trail.length) * scale * 0.65);
      ctx.beginPath();
      ctx.moveTo(toX(p0.x), toY(p0.y));
      ctx.lineTo(toX(p1.x), toY(p1.y));
      ctx.stroke();
    }
  }

  // Draw all 22 player tokens
  const tokenRadius = Math.max(6.4, Math.min(9.5, scale * 2.05));
  const carrierId = ball.ownerId;

  state.players.forEach((p) => {
    const px = toX(p.x);
    const py = toY(p.y);
    const kit = p.side === 'home' ? homeKit : awayKit;
    const isCarrier = p.id === carrierId;

    // Active carrier pulse ring
    if (isCarrier) {
      ctx.beginPath();
      ctx.arc(px, py, tokenRadius + 4.2, 0, Math.PI * 2);
      ctx.strokeStyle = 'rgba(56, 189, 248, 0.78)';
      ctx.lineWidth = 1.8;
      ctx.stroke();
    }

    // Player drop shadow
    ctx.fillStyle = 'rgba(2, 6, 23, 0.55)';
    ctx.beginPath();
    ctx.ellipse(px + 0.8, py + tokenRadius * 0.72, tokenRadius * 0.9, tokenRadius * 0.45, 0, 0, Math.PI * 2);
    ctx.fill();

    // Stamina arc around bottom edge
    const energyFrac = Math.max(0.08, Math.min(1, p.energy / 100));
    const stamColor =
      p.energy > 62 ? '#34d399' : p.energy > 36 ? '#fbbf24' : '#f87171';
    ctx.beginPath();
    ctx.arc(px, py, tokenRadius + 1.5, Math.PI * 0.15, Math.PI * 0.15 + Math.PI * 0.7 * energyFrac);
    ctx.strokeStyle = stamColor;
    ctx.lineWidth = 1.5;
    ctx.stroke();

    // Token body
    ctx.beginPath();
    ctx.arc(px, py, tokenRadius, 0, Math.PI * 2);
    ctx.fillStyle = p.role === 'GK' ? (p.side === 'home' ? '#14b8a6' : '#a855f7') : kit.primary;
    ctx.fill();

    ctx.lineWidth = 1.6;
    ctx.strokeStyle = kit.secondary;
    ctx.stroke();

    // Shirt number
    ctx.fillStyle = p.role === 'GK' ? '#ffffff' : kit.text;
    ctx.font = `800 ${Math.round(tokenRadius * 1.08)}px system-ui, -apple-system, sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(String(p.shirtNumber), px, py + 0.4);

    // Yellow card mini badge on token corner
    if (p.yellowCards > 0) {
      const cardW = Math.max(3.6, tokenRadius * 0.48);
      const cardH = cardW * 1.32;
      ctx.fillStyle = '#facc15';
      ctx.strokeStyle = '#0f172a';
      ctx.lineWidth = 0.8;
      ctx.fillRect(px + tokenRadius * 0.55, py - tokenRadius * 1.15, cardW, cardH);
      ctx.strokeRect(px + tokenRadius * 0.55, py - tokenRadius * 1.15, cardW, cardH);
    }
  });

  // Floating surname tag on active ball carrier
  if (carrierId) {
    const carrier = state.players.find((p) => p.id === carrierId);
    if (carrier) {
      const cx = toX(carrier.x);
      const cy = toY(carrier.y) - tokenRadius - 7;
      const surname = carrier.name.split(' ').slice(-1)[0];
      ctx.font = '700 9px system-ui, -apple-system, sans-serif';
      const tw = ctx.measureText(surname).width + 8;
      ctx.fillStyle = 'rgba(15, 23, 42, 0.82)';
      ctx.beginPath();
      ctx.roundRect(cx - tw / 2, Math.max(originY + 2, cy - 6), tw, 12, 4);
      ctx.fill();
      ctx.fillStyle = '#f8fafc';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(surname, cx, Math.max(originY + 8, cy));
    }
  }

  // Draw Ball Shadow & Ball
  const bx = toX(ball.x);
  const by = toY(ball.y);
  const liftOffset = Math.min(7, (ball.z || 0) * scale * 0.55);
  const ballRadius = Math.max(3.3, scale * 0.78) + Math.min(1.6, (ball.z || 0) * 0.25);

  // Ground shadow
  ctx.fillStyle = 'rgba(2, 6, 23, 0.62)';
  ctx.beginPath();
  ctx.ellipse(
    bx + 1.4 + liftOffset * 0.5,
    by + 2.0,
    ballRadius * 0.95,
    ballRadius * 0.55,
    0,
    0,
    Math.PI * 2
  );
  ctx.fill();

  // Ball sphere
  ctx.beginPath();
  ctx.arc(bx, by - liftOffset, ballRadius, 0, Math.PI * 2);
  ctx.fillStyle = '#ffffff';
  ctx.fill();
  ctx.lineWidth = 1.1;
  ctx.strokeStyle = '#0f172a';
  ctx.stroke();

  // Highlight dot on ball
  ctx.beginPath();
  ctx.arc(bx - ballRadius * 0.28, by - liftOffset - ballRadius * 0.28, ballRadius * 0.34, 0, Math.PI * 2);
  ctx.fillStyle = '#38bdf8';
  ctx.fill();

  // Celebration Flash & Event Overlays (Goal / Yellow Card / Sub / Half-Time)
  if (state.activeBanner) {
    const banner = state.activeBanner;
    if (banner.type === 'GOAL') {
      // Glowing stadium flash border + expanding shockwave
      const pulse = 0.22 + 0.14 * Math.sin(performance.now() * 0.018);
      ctx.fillStyle = `rgba(16, 185, 129, ${pulse})`;
      ctx.fillRect(0, 0, cssWidth, cssHeight);

      ctx.strokeStyle = banner.color || '#38bdf8';
      ctx.lineWidth = 4;
      ctx.strokeRect(originX + 1, originY + 1, drawW - 2, drawH - 2);

      // Center celebration card
      const cardW = Math.min(230, drawW * 0.76);
      const cardH = 58;
      const cardX = cssWidth / 2 - cardW / 2;
      const cardY = cssHeight / 2 - cardH / 2;

      ctx.fillStyle = 'rgba(7, 11, 18, 0.92)';
      ctx.beginPath();
      ctx.roundRect(cardX, cardY, cardW, cardH, 12);
      ctx.fill();
      ctx.strokeStyle = banner.color || '#34d399';
      ctx.lineWidth = 2;
      ctx.stroke();

      ctx.fillStyle = '#34d399';
      ctx.font = '900 18px system-ui, -apple-system, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('GOAL!', cssWidth / 2, cardY + 21);

      ctx.fillStyle = '#f8fafc';
      ctx.font = '700 12px system-ui, -apple-system, sans-serif';
      ctx.fillText(banner.subtitle || '', cssWidth / 2, cardY + 42);
    } else {
      // Compact pill overlay at bottom of pitch for Yellow Card / Sub / Half-Time
      const text = `${banner.title} ${banner.subtitle ? `• ${banner.subtitle}` : ''}`;
      ctx.font = '700 11px system-ui, -apple-system, sans-serif';
      const pillW = Math.min(drawW - 16, ctx.measureText(text).width + 24);
      const pillH = 24;
      const pillX = cssWidth / 2 - pillW / 2;
      const pillY = originY + drawH - pillH - 8;

      ctx.fillStyle = 'rgba(9, 14, 24, 0.9)';
      ctx.beginPath();
      ctx.roundRect(pillX, pillY, pillW, pillH, 8);
      ctx.fill();
      ctx.strokeStyle =
        banner.type === 'YELLOW'
          ? '#facc15'
          : banner.type === 'SUB'
          ? '#38bdf8'
          : '#94a3b8';
      ctx.lineWidth = 1.4;
      ctx.stroke();

      ctx.fillStyle =
        banner.type === 'YELLOW'
          ? '#fde047'
          : banner.type === 'SUB'
          ? '#7dd3fc'
          : '#f8fafc';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(text, cssWidth / 2, pillY + pillH / 2 + 0.5);
    }
  }
}
