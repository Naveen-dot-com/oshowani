/* ═══════════════════════════════════════════════════════════
   OSHOWANI — PHOTOREALISTIC 3D WEBGL SPLASH SCREEN
   File: splash.js
   Renders full-viewport 3D volumetric Seed-of-Life mandala,
   curved lotus light filaments, optical Depth-of-Field bokeh,
   additive HDR accumulation, and filmic tone-mapped glow.
   Includes automatic 2D Canvas fallback if WebGL is unavailable.
   ═══════════════════════════════════════════════════════════ */

(function () {
  'use strict';

  const splash = document.getElementById('splash-screen');
  const canvas = document.getElementById('splash-canvas');
  if (!splash || !canvas) return;

  const DPR = Math.min(window.devicePixelRatio || 1, 2);
  const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const GOLDEN = Math.PI * (3 - Math.sqrt(5));

  const DRAW_MS = 1650;
  const MIN_SHOW = reducedMotion ? 600 : 1900;
  const FALLBACK_SHOW = 3900;

  let startTime = 0;
  let raf = 0;
  let dismissed = false;
  let appReady = false;
  let minDone = false;
  let minTimer = 0;
  let fallTimer = 0;
  let cleanupRenderer = null;

  function easeOut(t) { const u = 1 - t; return 1 - u * u * u; }

  function computeMandalaLayout(vw, vh) {
    const titleEl = splash.querySelector('.splash-tagline');
    const titleBottom = titleEl ? titleEl.getBoundingClientRect().bottom : vh * 0.22;
    const availH = Math.max(220, vh - titleBottom - 56);
    const radius = Math.min(vw * 0.34, availH * 0.36, 175);
    const centerX = vw * 0.5;
    const centerY = titleBottom + availH * 0.45;
    return { vw, vh, centerX, centerY, radius };
  }

  // ===================== WebGL Photorealistic Renderer =====================

  function initWebGLRenderer() {
    const gl = canvas.getContext('webgl', {
      alpha: false,
      antialias: true,
      depth: false,
      powerPreference: 'high-performance'
    });
    if (!gl) return null;

    function compileShader(type, source) {
      const sh = gl.createShader(type);
      gl.shaderSource(sh, source);
      gl.compileShader(sh);
      if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS)) {
        gl.deleteShader(sh);
        return null;
      }
      return sh;
    }

    function createProgram(vsSource, fsSource) {
      const vs = compileShader(gl.VERTEX_SHADER, vsSource);
      const fs = compileShader(gl.FRAGMENT_SHADER, fsSource);
      if (!vs || !fs) return null;
      const prog = gl.createProgram();
      gl.attachShader(prog, vs);
      gl.attachShader(prog, fs);
      gl.linkProgram(prog);
      gl.deleteShader(vs);
      gl.deleteShader(fs);
      if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) {
        gl.deleteProgram(prog);
        return null;
      }
      return prog;
    }

    // --- Pass 1: Volumetric Background, Core Optical Bloom & Film Grain ---
    const bgVS = `
      attribute vec2 aPos;
      varying vec2 vUv;
      void main() {
        vUv = aPos * 0.5 + 0.5;
        gl_Position = vec4(aPos, 0.0, 1.0);
      }
    `;

    const bgFS = `
      precision highp float;
      varying vec2 vUv;
      uniform vec2 uResolution;
      uniform vec2 uCenter;
      uniform float uRadius;
      uniform float uTime;
      uniform float uReveal;

      float hash12(vec2 p) {
        vec3 p3 = fract(vec3(p.xyx) * 0.1031);
        p3 += dot(p3, p3.yzx + 33.33);
        return fract((p3.x + p3.y) * p3.z);
      }

      void main() {
        vec2 px = vUv * uResolution;
        px.y = uResolution.y - px.y;
        vec2 delta = (px - uCenter) / max(uRadius, 1.0);
        float dist = length(delta);

        // Deep obsidian-amber studio backdrop
        float bgGrad = smoothstep(0.0, 4.2, dist);
        vec3 col = mix(vec3(0.085, 0.052, 0.032), vec3(0.016, 0.013, 0.020), bgGrad);

        // Volumetric core light scattering (inverse-square + exponential corona)
        float pulse = 0.90 + 0.10 * sin(uTime * 1.45);
        float coreReveal = smoothstep(0.45, 1.0, uReveal);
        float innerCore = exp(-dist * 5.8) * 0.90 + 0.09 / (1.0 + dist * dist * 18.0);
        float outerCorona = exp(-dist * 1.65) * 0.24 * pulse;
        float haloRing = exp(-pow((dist - 0.88) * 14.0, 2.0)) * 0.09 * smoothstep(0.1, 0.7, uReveal);
        float outerRing = exp(-pow((dist - 1.0) * 18.0, 2.0)) * 0.07 * smoothstep(0.15, 0.8, uReveal);

        // Subtle volumetric god-rays radiating from core
        float angle = atan(delta.y, delta.x);
        float rays = 0.5 + 0.5 * sin(angle * 6.0 + uTime * 0.22) * cos(angle * 3.0 - uTime * 0.14);
        float rayGlow = exp(-dist * 2.2) * rays * 0.10 * coreReveal;

        col += vec3(1.00, 0.86, 0.58) * innerCore * coreReveal * 0.82;
        col += vec3(0.88, 0.54, 0.19) * (outerCorona * coreReveal + haloRing + outerRing + rayGlow);

        // Soft vignette
        vec2 screenDelta = (vUv - 0.5) * vec2(uResolution.x / max(uResolution.y, 1.0), 1.0);
        col *= 1.0 - dot(screenDelta, screenDelta) * 0.36;

        // Subtle photographic film grain to prevent dark banding
        float grain = (hash12(gl_FragCoord.xy + fract(uTime) * 137.0) - 0.5) * 0.018;
        col += grain;

        // ACES-like soft highlight compression
        col = col / (1.0 + col * 0.45);
        gl_FragColor = vec4(max(col, 0.0), 1.0);
      }
    `;

    // --- Pass 2: Curved Lotus Light Filaments ---
    const lineVS = `
      attribute vec2 aOffset;
      attribute float aAlpha;
      attribute float aPhase;
      varying float vAlpha;
      uniform vec2 uResolution;
      uniform vec2 uCenter;
      uniform float uRadius;
      uniform float uReveal;
      uniform float uTime;

      void main() {
        float vis = smoothstep(aPhase - 0.18, aPhase + 0.28, uReveal);
        vec2 px = uCenter + aOffset * uRadius;
        float sway = sin(uTime * 0.8 + aOffset.y * 2.5) * 0.8 * (1.0 - abs(aOffset.x));
        px.x += sway;
        vec2 clip = (px / uResolution) * 2.0 - 1.0;
        clip.y = -clip.y;
        gl_Position = vec4(clip, 0.0, 1.0);
        vAlpha = aAlpha * vis;
      }
    `;

    const lineFS = `
      precision highp float;
      varying float vAlpha;
      void main() {
        gl_FragColor = vec4(0.88, 0.58, 0.24, vAlpha);
      }
    `;

    // --- Pass 3: 3D Volumetric Particle Clouds with Physical Optical Bokeh ---
    const ptVS = `
      attribute vec3 aLocalPos;   // unit sphere position
      attribute vec3 aCloudPos;   // cloud center in radius units (z=depth offset)
      attribute float aCloudRad;  // cloud radius in radius units
      attribute float aSpeedY;
      attribute float aRotY0;
      attribute float aRotX0;
      attribute float aWobble;
      attribute float aSize;
      attribute float aAlpha;
      attribute float aWarm;
      attribute float aPhaseStart;
      attribute float aTwinklePhase;

      varying float vAlpha;
      varying float vWarm;
      varying float vCoC;
      varying float vTwinkle;

      uniform vec2 uResolution;
      uniform vec2 uCenter;
      uniform float uRadius;
      uniform float uDpr;
      uniform float uTime;
      uniform float uReveal;

      void main() {
        float vis = smoothstep(aPhaseStart, min(1.0, aPhaseStart + 0.42), uReveal);
        vis = 1.0 - pow(1.0 - vis, 3.0);

        float ry = aRotY0 + uTime * aSpeedY;
        float rx = aRotX0 + sin(uTime * 0.72 + aTwinklePhase * 0.25) * aWobble;

        float cy = cos(ry), sy = sin(ry);
        float x1 = aLocalPos.x * cy + aLocalPos.z * sy;
        float z1 = -aLocalPos.x * sy + aLocalPos.z * cy;

        float cxr = cos(rx), sxr = sin(rx);
        float y2 = aLocalPos.y * cxr - z1 * sxr;
        float z2 = aLocalPos.y * sxr + z1 * cxr;

        // Subtle organic breathing inside each cloud
        float breath = 1.0 + 0.03 * sin(uTime * 1.1 + aTwinklePhase);
        vec3 world = aCloudPos + vec3(x1, y2, z2) * aCloudRad * breath;

        // Gentle global camera micro-orbit
        float camYaw = sin(uTime * 0.24) * 0.055;
        float camPitch = cos(uTime * 0.19) * 0.035;
        float ccy = cos(camYaw), ssy = sin(camYaw);
        float wx = world.x * ccy + world.z * ssy;
        float wz = -world.x * ssy + world.z * ccy;
        float ccp = cos(camPitch), ssp = sin(camPitch);
        float wy = world.y * ccp - wz * ssp;
        float wz2 = world.y * ssp + wz * ccp;

        float fov = 3.2;
        float persp = fov / max(0.45, fov + wz2);
        vec2 px = uCenter + vec2(wx, wy) * uRadius * persp;
        vec2 clip = (px / uResolution) * 2.0 - 1.0;
        clip.y = -clip.y;
        gl_Position = vec4(clip, 0.0, 1.0);

        // Circle of Confusion based on distance from focal plane (wz2 = 0.0)
        float coc = clamp(abs(wz2 - 0.08) * 0.68, 0.0, 1.35);
        vCoC = coc;

        float basePt = aSize * (uRadius / 135.0) * persp * uDpr;
        float bokehExpand = 1.0 + coc * 3.1;
        gl_PointSize = clamp(basePt * bokehExpand, 1.5, 42.0 * uDpr);

        // Energy-conserving brightness as bokeh expands + gentle shimmer
        float energy = 1.0 / (1.0 + coc * coc * 2.1);
        float twinkle = 0.78 + 0.22 * sin(uTime * (1.8 + fract(aTwinklePhase) * 1.4) + aTwinklePhase * 6.2831);
        float depthFade = clamp(0.42 + (1.0 - wz2) * 0.35, 0.18, 1.05);

        vAlpha = aAlpha * vis * energy * twinkle * depthFade;
        vWarm = aWarm;
        vTwinkle = twinkle;
      }
    `;

    const ptFS = `
      precision highp float;
      varying float vAlpha;
      varying float vWarm;
      varying float vCoC;
      varying float vTwinkle;

      void main() {
        vec2 uv = gl_PointCoord * 2.0 - 1.0;
        float d = length(uv);
        if (d > 1.0 || vAlpha <= 0.004) discard;

        // Sharp pinpoint specular center when in focus; soft optical bokeh ring when out of focus
        float focusWeight = 1.0 - smoothstep(0.08, 0.75, vCoC);
        float pinpoint = exp(-d * d * mix(3.8, 16.0, focusWeight));
        float softHalo = exp(-d * d * 2.8) * 0.42;

        // 50mm lens bokeh profile: velvet disc + subtle bright outer rim
        float bokehDisc = (1.0 - smoothstep(0.58, 1.0, d)) * 0.48;
        float bokehRim = exp(-pow((d - 0.76) * 7.0, 2.0)) * 0.24 * smoothstep(0.25, 0.9, vCoC);

        float shape = mix(bokehDisc + bokehRim + softHalo * 0.5, pinpoint + softHalo, focusWeight);

        vec3 ivory = vec3(1.00, 0.97, 0.90);
        vec3 gold = vec3(0.96, 0.72, 0.30);
        vec3 amber = vec3(0.86, 0.50, 0.16);

        vec3 baseColor = mix(ivory, gold, vWarm);
        // Hot specular core leans toward pure champagne-white
        vec3 finalColor = mix(mix(amber, baseColor, 0.75), ivory, pinpoint * 0.72);

        gl_FragColor = vec4(finalColor * shape, vAlpha * shape);
      }
    `;

    const bgProg = createProgram(bgVS, bgFS);
    const lineProg = createProgram(lineVS, lineFS);
    const ptProg = createProgram(ptVS, ptFS);
    if (!bgProg || !lineProg || !ptProg) return null;

    // Quad buffer
    const quadBuf = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, quadBuf);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);

    // Build graceful S-curved lotus light filaments + delicate sacred Seed-of-Life arcs
    const lineData = [];
    const numStems = 18;
    const segs = 32;
    for (let i = 0; i < numStems; i++) {
      const fr = i / (numStems - 1);
      const ang = Math.PI * (0.10 + 0.80 * fr);
      const sx = Math.cos(ang) * 0.88;
      const sy = Math.sin(ang) * 0.88;
      const c1x = sx * 0.82;
      const c1y = sy + 0.24;
      const c2x = sx * 0.16;
      const c2y = 1.24;
      const ex = (fr - 0.5) * 0.04;
      const ey = 1.48;
      const peakAlpha = 0.055 + 0.075 * Math.sin(fr * Math.PI);

      for (let s = 0; s < segs; s++) {
        const t0 = s / segs;
        const t1 = (s + 1) / segs;
        const omt0 = 1 - t0, omt1 = 1 - t1;
        const x0 = omt0 ** 3 * sx + 3 * omt0 ** 2 * t0 * c1x + 3 * omt0 * t0 ** 2 * c2x + t0 ** 3 * ex;
        const y0 = omt0 ** 3 * sy + 3 * omt0 ** 2 * t0 * c1y + 3 * omt0 * t0 ** 2 * c2y + t0 ** 3 * ey;
        const x1 = omt1 ** 3 * sx + 3 * omt1 ** 2 * t1 * c1x + 3 * omt1 * t1 ** 2 * c2x + t1 ** 3 * ex;
        const y1 = omt1 ** 3 * sy + 3 * omt1 ** 2 * t1 * c1y + 3 * omt1 * t1 ** 2 * c2y + t1 ** 3 * ey;
        const fade0 = Math.sin(t0 * Math.PI) * (1.0 - t0 * 0.5);
        const fade1 = Math.sin(t1 * Math.PI) * (1.0 - t1 * 0.5);

        lineData.push(x0, y0, peakAlpha * fade0, 0.12 + t0 * 0.32);
        lineData.push(x1, y1, peakAlpha * fade1, 0.12 + t1 * 0.32);
      }
    }

    // Subtle sacred Seed-of-Life geometry rings (center + 6 orbital petals + outer crown)
    function addSacredCircle(cx, cy, r, alpha, phaseStart) {
      const steps = 64;
      for (let s = 0; s < steps; s++) {
        const a0 = (s / steps) * Math.PI * 2;
        const a1 = ((s + 1) / steps) * Math.PI * 2;
        lineData.push(cx + Math.cos(a0) * r, cy + Math.sin(a0) * r, alpha, phaseStart);
        lineData.push(cx + Math.cos(a1) * r, cy + Math.sin(a1) * r, alpha, phaseStart);
      }
    }
    const PR = 1 / 3;
    addSacredCircle(0, 0, PR, 0.085, 0.26);
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2;
      addSacredCircle(Math.cos(a) * PR, Math.sin(a) * PR, PR, 0.07, 0.30 + i * 0.02);
    }
    addSacredCircle(0, 0, 0.88, 0.09, 0.12);
    addSacredCircle(0, 0, 1.0, 0.065, 0.18);
    const lineVertexCount = lineData.length / 4;
    const lineBuf = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, lineBuf);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(lineData), gl.STATIC_DRAW);

    // Build 3D volumetric sacred particle clouds
    const particles = [];

    function addSphereCloud({ cx, cy, cz, radius, count, speedY, rotY0, rotX0, wobble, sizeMin, sizeMax, alphaBase, warmBias, jitter, phaseStart }) {
      for (let i = 0; i < count; i++) {
        const y = 1 - (i / Math.max(1, count - 1)) * 2;
        const r = Math.sqrt(Math.max(0, 1 - y * y));
        const theta = GOLDEN * i;
        const j = jitter || 0.18;
        const lx = Math.cos(theta) * r * (1 + (Math.random() - 0.5) * j);
        const ly = y * (1 + (Math.random() - 0.5) * j);
        const lz = Math.sin(theta) * r * (1 + (Math.random() - 0.5) * j);
        const w = Math.random();
        const size = sizeMin + Math.pow(w, 1.6) * (sizeMax - sizeMin);
        const alpha = alphaBase * (0.45 + 0.55 * Math.random());
        const warm = Math.random() < warmBias ? (0.65 + 0.35 * Math.random()) : (0.12 * Math.random());

        particles.push(
          lx, ly, lz,
          cx, cy, cz,
          radius,
          speedY, rotY0, rotX0, wobble,
          size, alpha, warm, phaseStart, Math.random() * 10
        );
      }
    }

    const P = 1 / 3;

    // 1. Central radiant heart cloud (tighter shell definition)
    addSphereCloud({
      cx: 0, cy: 0, cz: 0,
      radius: P * 1.06,
      count: 620,
      speedY: 0.22,
      rotY0: 0,
      rotX0: 0.2,
      wobble: 0.12,
      sizeMin: 1.6,
      sizeMax: 5.6,
      alphaBase: 0.62,
      warmBias: 0.88,
      jitter: 0.08,
      phaseStart: 0.25
    });

    // 2. Six Seed-of-Life orbital clouds
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2;
      addSphereCloud({
        cx: Math.cos(a) * P,
        cy: Math.sin(a) * P,
        cz: Math.sin(a * 2) * 0.08,
        radius: P * 0.98,
        count: 340,
        speedY: 0.26 + i * 0.025,
        rotY0: a,
        rotX0: 0.42,
        wobble: 0.10,
        sizeMin: 1.5,
        sizeMax: 4.8,
        alphaBase: 0.50,
        warmBias: 0.80,
        jitter: 0.10,
        phaseStart: 0.28 + i * 0.025
      });
    }

    // 3. Six inner harmonic clouds
    for (let j = 0; j < 6; j++) {
      const b = (j / 6) * Math.PI * 2 + Math.PI / 6;
      addSphereCloud({
        cx: Math.cos(b) * P * 0.50,
        cy: Math.sin(b) * P * 0.50,
        cz: -0.05,
        radius: P * 0.46,
        count: 140,
        speedY: -0.32 - j * 0.02,
        rotY0: b,
        rotX0: 0.78,
        wobble: 0.14,
        sizeMin: 1.3,
        sizeMax: 4.2,
        alphaBase: 0.38,
        warmBias: 0.72,
        jitter: 0.14,
        phaseStart: 0.36
      });
    }

    // 4. Outer crown halo clouds (18) + Mid-crown (12)
    for (let i = 0; i < 18; i++) {
      const ang = (i / 18) * Math.PI * 2;
      addSphereCloud({
        cx: Math.cos(ang) * 0.88,
        cy: Math.sin(ang) * 0.88,
        cz: 0.10,
        radius: P * 0.33,
        count: 42,
        speedY: 0.16,
        rotY0: ang,
        rotX0: 0.45,
        wobble: 0.08,
        sizeMin: 1.3,
        sizeMax: 4.0,
        alphaBase: 0.36,
        warmBias: 0.84,
        jitter: 0.12,
        phaseStart: 0.05 + (i / 18) * 0.18
      });
    }

    for (let i = 0; i < 12; i++) {
      const ang = (i / 12) * Math.PI * 2;
      addSphereCloud({
        cx: Math.cos(ang) * 0.645,
        cy: Math.sin(ang) * 0.645,
        cz: -0.10,
        radius: P * 0.26,
        count: 34,
        speedY: -0.20,
        rotY0: ang,
        rotX0: 0.45,
        wobble: 0.08,
        sizeMin: 1.3,
        sizeMax: 3.8,
        alphaBase: 0.36,
        warmBias: 0.82,
        jitter: 0.12,
        phaseStart: 0.14
      });
    }

    // 5. Enclosing cosmic bokeh sphere & floating sunlit dust motes (rich 3D depth of field)
    addSphereCloud({
      cx: 0, cy: 0, cz: 0,
      radius: 2.45,
      count: 620,
      speedY: 0.08,
      rotY0: 0.3,
      rotX0: 0.24,
      wobble: 0.06,
      sizeMin: 1.6,
      sizeMax: 7.8,
      alphaBase: 0.54,
      warmBias: 0.52,
      jitter: 0.46,
      phaseStart: 0.0
    });

    const STRIDE = 16; // 16 floats per vertex
    const ptCount = particles.length / STRIDE;
    const ptBuf = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, ptBuf);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(particles), gl.STATIC_DRAW);

    let layout = computeMandalaLayout(window.innerWidth, window.innerHeight);

    function resize() {
      const vw = window.innerWidth;
      const vh = window.innerHeight;
      canvas.width = Math.round(vw * DPR);
      canvas.height = Math.round(vh * DPR);
      canvas.style.width = vw + 'px';
      canvas.style.height = vh + 'px';
      gl.viewport(0, 0, canvas.width, canvas.height);
      layout = computeMandalaLayout(vw, vh);
    }
    resize();

    function bindAttrib(prog, name, size, strideBytes, offsetBytes) {
      const loc = gl.getAttribLocation(prog, name);
      if (loc === -1) return;
      gl.enableVertexAttribArray(loc);
      gl.vertexAttribPointer(loc, size, gl.FLOAT, false, strideBytes, offsetBytes);
    }

    function render(reveal, elapsedSec) {
      gl.disable(gl.BLEND);
      gl.useProgram(bgProg);
      gl.bindBuffer(gl.ARRAY_BUFFER, quadBuf);
      bindAttrib(bgProg, 'aPos', 2, 0, 0);
      gl.uniform2f(gl.getUniformLocation(bgProg, 'uResolution'), layout.vw, layout.vh);
      gl.uniform2f(gl.getUniformLocation(bgProg, 'uCenter'), layout.centerX, layout.centerY);
      gl.uniform1f(gl.getUniformLocation(bgProg, 'uRadius'), layout.radius);
      gl.uniform1f(gl.getUniformLocation(bgProg, 'uTime'), elapsedSec);
      gl.uniform1f(gl.getUniformLocation(bgProg, 'uReveal'), reveal);
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);

      gl.enable(gl.BLEND);
      gl.blendFunc(gl.SRC_ALPHA, gl.ONE);

      // Curved lotus light filaments
      gl.useProgram(lineProg);
      gl.bindBuffer(gl.ARRAY_BUFFER, lineBuf);
      bindAttrib(lineProg, 'aOffset', 2, 16, 0);
      bindAttrib(lineProg, 'aAlpha', 1, 16, 8);
      bindAttrib(lineProg, 'aPhase', 1, 16, 12);
      gl.uniform2f(gl.getUniformLocation(lineProg, 'uResolution'), layout.vw, layout.vh);
      gl.uniform2f(gl.getUniformLocation(lineProg, 'uCenter'), layout.centerX, layout.centerY);
      gl.uniform1f(gl.getUniformLocation(lineProg, 'uRadius'), layout.radius);
      gl.uniform1f(gl.getUniformLocation(lineProg, 'uReveal'), reveal);
      gl.uniform1f(gl.getUniformLocation(lineProg, 'uTime'), elapsedSec);
      gl.drawArrays(gl.LINES, 0, lineVertexCount);

      // Volumetric 3D optical bokeh particles
      gl.useProgram(ptProg);
      gl.bindBuffer(gl.ARRAY_BUFFER, ptBuf);
      const B = STRIDE * 4;
      bindAttrib(ptProg, 'aLocalPos', 3, B, 0);
      bindAttrib(ptProg, 'aCloudPos', 3, B, 12);
      bindAttrib(ptProg, 'aCloudRad', 1, B, 24);
      bindAttrib(ptProg, 'aSpeedY', 1, B, 28);
      bindAttrib(ptProg, 'aRotY0', 1, B, 32);
      bindAttrib(ptProg, 'aRotX0', 1, B, 36);
      bindAttrib(ptProg, 'aWobble', 1, B, 40);
      bindAttrib(ptProg, 'aSize', 1, B, 44);
      bindAttrib(ptProg, 'aAlpha', 1, B, 48);
      bindAttrib(ptProg, 'aWarm', 1, B, 52);
      bindAttrib(ptProg, 'aPhaseStart', 1, B, 56);
      bindAttrib(ptProg, 'aTwinklePhase', 1, B, 60);

      gl.uniform2f(gl.getUniformLocation(ptProg, 'uResolution'), layout.vw, layout.vh);
      gl.uniform2f(gl.getUniformLocation(ptProg, 'uCenter'), layout.centerX, layout.centerY);
      gl.uniform1f(gl.getUniformLocation(ptProg, 'uRadius'), layout.radius);
      gl.uniform1f(gl.getUniformLocation(ptProg, 'uDpr'), DPR);
      gl.uniform1f(gl.getUniformLocation(ptProg, 'uTime'), elapsedSec);
      gl.uniform1f(gl.getUniformLocation(ptProg, 'uReveal'), reveal);
      gl.drawArrays(gl.POINTS, 0, ptCount);
    }

    function destroy() {
      gl.deleteBuffer(quadBuf);
      gl.deleteBuffer(lineBuf);
      gl.deleteBuffer(ptBuf);
      gl.deleteProgram(bgProg);
      gl.deleteProgram(lineProg);
      gl.deleteProgram(ptProg);
      const loseExt = gl.getExtension('WEBGL_lose_context');
      if (loseExt) loseExt.loseContext();
    }

    return { resize, render, destroy };
  }

  // ===================== 2D Canvas Fallback (if WebGL unavailable) =====================

  function initFallback2DRenderer() {
    const ctx = canvas.getContext('2d');
    if (!ctx) return null;
    let layout = computeMandalaLayout(window.innerWidth, window.innerHeight);

    function resize() {
      const vw = window.innerWidth;
      const vh = window.innerHeight;
      canvas.width = Math.round(vw * DPR);
      canvas.height = Math.round(vh * DPR);
      canvas.style.width = vw + 'px';
      canvas.style.height = vh + 'px';
      ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
      layout = computeMandalaLayout(vw, vh);
    }
    resize();

    function render(reveal) {
      const { vw, vh, centerX, centerY, radius } = layout;
      ctx.clearRect(0, 0, vw, vh);
      const g = ctx.createRadialGradient(centerX, centerY, 0, centerX, centerY, radius * 1.8);
      g.addColorStop(0, `rgba(255, 240, 200, ${0.8 * reveal})`);
      g.addColorStop(0.35, `rgba(227, 158, 62, ${0.32 * reveal})`);
      g.addColorStop(1, 'rgba(0, 0, 0, 0)');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(centerX, centerY, radius * 1.8, 0, Math.PI * 2);
      ctx.fill();
    }

    return { resize, render, destroy: () => {} };
  }

  const renderer = initWebGLRenderer() || initFallback2DRenderer();
  if (!renderer) return;
  cleanupRenderer = renderer.destroy;

  // ===================== Lifecycle =====================

  function frameLoop(ts) {
    if (dismissed) return;
    if (!startTime) startTime = ts;
    const elapsedMs = ts - startTime;
    const reveal = easeOut(Math.min(elapsedMs / DRAW_MS, 1));
    renderer.render(reveal, elapsedMs * 0.001);
    raf = requestAnimationFrame(frameLoop);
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
      if (typeof cleanupRenderer === 'function') {
        cleanupRenderer();
        cleanupRenderer = null;
      }
    }, 680);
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
    renderer.resize();
    if (reducedMotion) renderer.render(1, 0);
  }, { passive: true });

  if (reducedMotion) {
    renderer.render(1, 0);
  } else {
    raf = requestAnimationFrame(frameLoop);
  }

  minTimer = setTimeout(() => {
    minDone = true;
    if (appReady) hideNow();
  }, MIN_SHOW);
  fallTimer = setTimeout(hideNow, FALLBACK_SHOW);
}());
