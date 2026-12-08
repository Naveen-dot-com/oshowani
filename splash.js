/* ═══════════════════════════════════════════════════════════
   OSHOWANI — SPLASH SCREEN
   File: splash.js
   Optimized: precomputed particle clouds, sprite-based glow,
   reduced-motion support, tap-to-skip, no tab-switch blocking.
   ═══════════════════════════════════════════════════════════ */

(function () {
  'use strict';

  const splash = document.getElementById('splash-screen');
  const canvas = document.getElementById('splash-canvas');
  if (!splash || !canvas) return;

  const ctx = canvas.getContext('2d');
  const DPR = Math.min(window.devicePixelRatio || 1, 2);
  const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  const bgCanvas = document.createElement('canvas');
  bgCanvas.id = 'splash-sphere';
  splash.insertBefore(bgCanvas, splash.firstChild);
  const bg = bgCanvas.getContext('2d');

  // Pre-render radial glow sprites to avoid expensive per-particle shadowBlur
  function createGlowSprite(innerColor, outerColor) {
    const size = 32;
    const c = document.createElement('canvas');
    c.width = size;
    c.height = size;
    const g = c.getContext('2d');
    const half = size / 2;
    const grad = g.createRadialGradient(half, half, 0, half, half, half);
    grad.addColorStop(0, innerColor);
    grad.addColorStop(0.45, outerColor);
    grad.addColorStop(1, 'rgba(0,0,0,0)');
    g.fillStyle = grad;
    g.fillRect(0, 0, size, size);
    return c;
  }

  const warmGlowSprite = createGlowSprite('rgba(255,220,145,0.9)', 'rgba(234,171,70,0.28)');
  const coolGlowSprite = createGlowSprite('rgba(255,248,232,0.85)', 'rgba(255,244,220,0.22)');

  let W = 0, CX = 0, CY = 0, R = 0, P = 0, FULLH = 0, VW = 0, VH = 0;

  function setupCanvas() {
    VW = window.innerWidth;
    VH = window.innerHeight;

    W = Math.min(VW * 0.82, 332, VH * 0.48);
    FULLH = W * 1.24;
    canvas.width = Math.round(W * DPR);
    canvas.height = Math.round(FULLH * DPR);
    canvas.style.width = W + 'px';
    canvas.style.height = FULLH + 'px';
    ctx.setTransform(DPR, 0, 0, DPR, 0, 0);

    bgCanvas.width = Math.round(VW * DPR);
    bgCanvas.height = Math.round(VH * DPR);
    bgCanvas.style.width = VW + 'px';
    bgCanvas.style.height = VH + 'px';
    bg.setTransform(DPR, 0, 0, DPR, 0, 0);

    CX = W / 2;
    CY = FULLH * 0.41;
    R = W * 0.405;
    P = R / 3;
  }

  function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }
  function easeOut(t) { const u = 1 - t; return 1 - u * u * u; }
  function phase(t, a, b) { return clamp((t - a) / (b - a), 0, 1); }

  const GOLDEN = Math.PI * (3 - Math.sqrt(5));

  function makeSpherePoints(count, jitter) {
    const arr = [];
    const j = jitter || 0;
    for (let i = 0; i < count; i++) {
      const y = 1 - (i / Math.max(1, count - 1)) * 2;
      const radius = Math.sqrt(Math.max(0, 1 - y * y));
      const theta = GOLDEN * i;
      arr.push({
        x: Math.cos(theta) * radius * (1 + (Math.random() - 0.5) * j),
        y: y * (1 + (Math.random() - 0.5) * j),
        z: Math.sin(theta) * radius * (1 + (Math.random() - 0.5) * j),
        w: Math.random(),
        a: 0.55 + Math.random() * 0.45
      });
    }
    return arr;
  }

  const bgParticles = makeSpherePoints(180, 0.05).map((p) => {
    p.size = p.w < 0.72 ? 0.4 + Math.random() * 0.48 : 0.9 + Math.random() * 0.9;
    p.warm = Math.random() < 0.28;
    return p;
  });

  function makeCloud(spec) {
    return {
      cx: spec.cx,
      cy: spec.cy,
      r: spec.r,
      rotY: spec.rotY || 0,
      rotX: spec.rotX || 0,
      speedY: spec.speedY || 0,
      wobble: spec.wobble || 0,
      baseAlpha: spec.baseAlpha || 0.5,
      warmBias: spec.warmBias || 0.75,
      points: makeSpherePoints(spec.count, spec.jitter || 0.18)
    };
  }

  let clouds = [];
  let outerRingDefs = [];

  function buildClouds() {
    clouds = [
      makeCloud({ cx: 0, cy: 0, r: P * 1.16, count: 300, speedY: 0.0010, wobble: 0.16, baseAlpha: 0.58, warmBias: 0.90, jitter: 0.16 })
    ];

    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2;
      clouds.push(makeCloud({
        cx: Math.cos(a) * P,
        cy: Math.sin(a) * P,
        r: P * 0.98,
        count: 150,
        rotY: a,
        rotX: 0.42,
        speedY: 0.0014 + i * 0.00008,
        wobble: 0.12,
        baseAlpha: 0.44,
        warmBias: 0.80,
        jitter: 0.22
      }));
    }

    for (let j = 0; j < 6; j++) {
      const b = (j / 6) * Math.PI * 2 + Math.PI / 6;
      clouds.push(makeCloud({
        cx: Math.cos(b) * P * 0.50,
        cy: Math.sin(b) * P * 0.50,
        r: P * 0.46,
        count: 72,
        rotY: b,
        rotX: 0.8,
        speedY: 0.0019 + j * 0.00006,
        wobble: 0.18,
        baseAlpha: 0.34,
        warmBias: 0.68,
        jitter: 0.30
      }));
    }

    // Precompute outer ring clouds once instead of allocating every frame
    outerRingDefs = [];
    const buildRing = (count, dist, radius, speed, alphaBase, phaseStart, phaseEnd, maxVis) => {
      const items = [];
      for (let i = 0; i < count; i++) {
        const baseAng = (i / count) * Math.PI * 2;
        items.push({
          baseAng,
          cloud: makeCloud({
            cx: Math.cos(baseAng) * dist,
            cy: Math.sin(baseAng) * dist,
            r: radius,
            count: 36,
            rotY: baseAng,
            rotX: 0.45,
            speedY: 0.001,
            wobble: 0.08,
            baseAlpha: alphaBase,
            warmBias: 0.84,
            jitter: 0.24
          })
        });
      }
      outerRingDefs.push({ dist, speed, phaseStart, phaseEnd, maxVis, items });
    };

    buildRing(18, R * 0.875, P * 0.34, 0.00022, 0.14, 0.00, 0.44, 0.55);
    buildRing(12, R * 0.645, P * 0.26, -0.00030, 0.16, 0.16, 0.58, 0.52);
    buildRing(1, 0, R * 0.96, 0.00016, 0.06, 0.28, 0.70, 0.18);
  }

  function rotatePoint(px, py, pz, rx, ry) {
    const cosY = Math.cos(ry), sinY = Math.sin(ry);
    const x1 = px * cosY + pz * sinY;
    const z1 = -px * sinY + pz * cosY;

    const cosX = Math.cos(rx), sinX = Math.sin(rx);
    const y2 = py * cosX - z1 * sinX;
    const z2 = py * sinX + z1 * cosX;

    return { x: x1, y: y2, z: z2 };
  }

  function drawDot(targetCtx, x, y, size, alpha, warm, glowRadius) {
    if (alpha <= 0.01 || size <= 0.12) return;
    if (glowRadius > 0) {
      const sprite = warm ? warmGlowSprite : coolGlowSprite;
      const r = size + glowRadius;
      targetCtx.globalAlpha = Math.min(1, alpha * 0.75);
      targetCtx.drawImage(sprite, x - r, y - r, r * 2, r * 2);
      targetCtx.globalAlpha = 1;
    }
    targetCtx.beginPath();
    targetCtx.arc(x, y, size, 0, Math.PI * 2);
    targetCtx.fillStyle = warm
      ? `rgba(234,183,94,${alpha})`
      : `rgba(255,246,230,${alpha})`;
    targetCtx.fill();
  }

  function drawBackgroundSphere(progress, frame) {
    bg.clearRect(0, 0, VW, VH);
    if (progress <= 0.003) return;

    const list = [];
    const cx = VW * 0.5;
    const cy = VH * 0.53;
    const sr = Math.min(VW, VH) * 0.53;
    const ry = frame * 0.00062;
    const rx = 0.24 + 0.05 * Math.sin(frame * 0.00031);
    const fov = 2.5;
    const base = Math.max(0.65, Math.min(VW, VH) * 0.0034);

    for (let i = 0; i < bgParticles.length; i++) {
      const p = bgParticles[i];
      const r = rotatePoint(p.x, p.y, p.z, rx, ry + p.w * 0.35);
      const scale = fov / (fov + r.z);
      const depth = (r.z + 1) * 0.5;
      list.push({
        x: cx + r.x * sr * scale,
        y: cy + r.y * sr * scale,
        z: r.z,
        s: base * p.size * (0.24 + 0.76 * scale),
        a: (0.08 + depth * 0.92) * p.a * progress,
        warm: p.warm,
        glow: p.size > 1.5 && depth > 0.55 ? base * 2.5 * scale : 0
      });
    }

    list.sort((a, b) => a.z - b.z);
    for (let j = 0; j < list.length; j++) {
      const d = list[j];
      drawDot(bg, d.x, d.y, d.s, d.a, d.warm, d.glow);
    }
  }

  function strokeConstellation(points, alpha) {
    if (alpha <= 0.01) return;
    ctx.save();
    ctx.strokeStyle = `rgba(205,138,56,${alpha})`;
    ctx.lineWidth = 0.7;
    for (let i = 1; i < points.length; i++) {
      if (Math.abs(points[i].z - points[i - 1].z) > 0.5) continue;
      ctx.beginPath();
      ctx.moveTo(points[i - 1].x, points[i - 1].y);
      ctx.lineTo(points[i].x, points[i].y);
      ctx.stroke();
    }
    ctx.restore();
  }

  function drawElectronCloud(cloud, frame, visibility, index) {
    const items = [];
    const ry = cloud.rotY + frame * cloud.speedY;
    const rx = cloud.rotX + Math.sin(frame * 0.0012 + index) * cloud.wobble;
    const fov = 2.8;

    for (let i = 0; i < cloud.points.length; i++) {
      const p = cloud.points[i];
      const rp = rotatePoint(p.x, p.y, p.z, rx, ry);
      const scale = fov / (fov + rp.z);
      const depth = (rp.z + 1) * 0.5;
      items.push({
        x: CX + cloud.cx + rp.x * cloud.r * scale,
        y: CY + cloud.cy + rp.y * cloud.r * scale,
        z: rp.z,
        s: (0.30 + p.w * 1.05) * (0.36 + 0.74 * scale),
        a: (cloud.baseAlpha * p.a) * (0.12 + 0.88 * depth) * visibility,
        warm: p.w < cloud.warmBias,
        glow: depth > 0.62 && p.w > 0.62 ? 2.4 : 0,
        depth
      });
    }

    items.sort((a, b) => a.z - b.z);

    const front = [];
    for (let j = 0; j < items.length; j++) {
      const dot = items[j];
      if (dot.depth > 0.60 && dot.a > 0.08 && front.length < 40) front.push(dot);
      drawDot(ctx, dot.x, dot.y, dot.s, dot.a, dot.warm, dot.glow);
    }

    strokeConstellation(front, visibility * 0.05);
  }

  function drawOuterShells(t, frame) {
    for (let rIdx = 0; rIdx < outerRingDefs.length; rIdx++) {
      const ring = outerRingDefs[rIdx];
      const vis = easeOut(phase(t, ring.phaseStart, ring.phaseEnd)) * ring.maxVis;
      if (vis <= 0.01) continue;

      for (let i = 0; i < ring.items.length; i++) {
        const item = ring.items[i];
        const ang = item.baseAng + frame * ring.speed;
        item.cloud.cx = Math.cos(ang) * ring.dist;
        item.cloud.cy = Math.sin(ang) * ring.dist;
        item.cloud.rotY = ang;
        drawElectronCloud(item.cloud, frame, vis, i + 90 + rIdx * 20);
      }
    }
  }

  function drawStem(t) {
    const p = easeOut(phase(t, 0.08, 0.52));
    if (p <= 0) return;

    ctx.save();
    ctx.lineWidth = 0.58;
    for (let i = 0; i < 14; i++) {
      const fr = i / 13;
      const a = Math.PI * (0.06 + 0.88 * fr);
      const sx = CX + R * 0.875 * Math.cos(a);
      const sy = CY + R * 0.875 * Math.sin(a);
      ctx.beginPath();
      ctx.moveTo(sx, sy);
      ctx.lineTo(sx + (CX - sx) * p, sy + (FULLH * 0.98 - sy) * p);
      ctx.strokeStyle = `rgba(175,106,36,${0.06 + 0.08 * fr})`;
      ctx.stroke();
    }
    ctx.restore();
  }

  function drawCoreGlow(t, frame) {
    const p = easeOut(phase(t, 0.62, 1.00));
    if (p <= 0) return;

    const pulse = 0.82 + 0.18 * Math.sin(frame * 0.003);
    const g1 = ctx.createRadialGradient(CX, CY, 0, CX, CY, P * 1.55);
    g1.addColorStop(0, `rgba(255,236,180,${0.22 * p * pulse})`);
    g1.addColorStop(0.42, `rgba(227,158,62,${0.14 * p * pulse})`);
    g1.addColorStop(1, 'rgba(82,36,0,0)');
    ctx.beginPath();
    ctx.arc(CX, CY, P * 1.55, 0, Math.PI * 2);
    ctx.fillStyle = g1;
    ctx.fill();

    const g2 = ctx.createRadialGradient(CX, CY, 0, CX, CY, 26 + 7 * pulse);
    g2.addColorStop(0, `rgba(255,248,225,${0.92 * p})`);
    g2.addColorStop(0.20, `rgba(255,214,126,${0.66 * p})`);
    g2.addColorStop(1, 'rgba(223,142,43,0)');
    ctx.beginPath();
    ctx.arc(CX, CY, 26 + 7 * pulse, 0, Math.PI * 2);
    ctx.fillStyle = g2;
    ctx.fill();
  }

  function drawMandala(t, frame) {
    ctx.clearRect(0, 0, W, FULLH);
    drawOuterShells(t, frame);
    drawStem(t);

    const centrePhase = easeOut(phase(t, 0.34, 0.88));
    for (let i = 0; i < clouds.length; i++) {
      let vis = centrePhase;
      if (i > 0 && i <= 6) vis *= 0.92;
      else if (i > 6) vis *= 0.86;
      drawElectronCloud(clouds[i], frame, vis, i);
    }

    drawCoreGlow(t, frame);
  }

  const DRAW_MS = 1400;
  const MIN_SHOW = reducedMotion ? 600 : 1500;
  const FALLBACK_SHOW = 3500;

  let startTime = 0;
  let raf = 0;
  let dismissed = false;
  let appReady = false;
  let minDone = false;
  let minTimer = 0;
  let fallTimer = 0;

  function animationFrame(ts) {
    if (dismissed) return;
    if (!startTime) startTime = ts;
    const t = Math.min((ts - startTime) / DRAW_MS, 1);
    drawBackgroundSphere(easeOut(phase(t, 0, 0.35)), ts);
    drawMandala(t, ts);
    raf = requestAnimationFrame(animationFrame);
  }

  function hideNow() {
    if (dismissed) return;
    dismissed = true;
    cancelAnimationFrame(raf);
    clearTimeout(minTimer);
    clearTimeout(fallTimer);
    splash.classList.add('splash-fade-out');
    setTimeout(() => {
      splash.style.display = 'none';
    }, 580);
  }

  window.hideSplash = function () {
    appReady = true;
    if (minDone) hideNow();
  };

  splash.addEventListener('click', hideNow);
  document.addEventListener('keydown', function onSplashKey(e) {
    if (dismissed) {
      document.removeEventListener('keydown', onSplashKey);
      return;
    }
    if (e.key === 'Escape' || e.key === 'Enter' || e.key === ' ') {
      hideNow();
      document.removeEventListener('keydown', onSplashKey);
    }
  });

  window.addEventListener('resize', () => {
    if (dismissed) return;
    setupCanvas();
    buildClouds();
    if (reducedMotion) {
      drawBackgroundSphere(1, 0);
      drawMandala(1, 0);
    }
  }, { passive: true });

  setupCanvas();
  buildClouds();

  if (reducedMotion) {
    drawBackgroundSphere(1, 0);
    drawMandala(1, 0);
  } else {
    raf = requestAnimationFrame(animationFrame);
  }

  minTimer = setTimeout(() => {
    minDone = true;
    if (appReady) hideNow();
  }, MIN_SHOW);
  fallTimer = setTimeout(hideNow, FALLBACK_SHOW);
}());
