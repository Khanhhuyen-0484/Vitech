(() => {
  'use strict';

  const canvas = document.getElementById('particle-network');
  if (!canvas) return;
  const ctx = canvas.getContext('2d', { alpha: true });
  if (!ctx) return;

  const motionQuery = matchMedia('(prefers-reduced-motion: reduce)');
  const pointerQuery = matchMedia('(hover: hover) and (pointer: fine)');
  const tau = Math.PI * 2;

  let width = 0;
  let height = 0;
  let dpr = 1;
  let linkDist = 155;
  let particles = [];
  let packets = [];
  let activeEdges = [];
  let frameId;
  let lastTime;
  let mountTime = performance.now();
  let resizeTimer;

  const mouse = {
    x: 0,
    y: 0,
    normX: 0,
    normY: 0,
    targetNormX: 0,
    targetNormY: 0,
    alpha: 0,
    targetAlpha: 0,
    radius: 178
  };

  function createGlowSprite(size, stops) {
    const offscreen = document.createElement('canvas');
    offscreen.width = size;
    offscreen.height = size;
    const octx = offscreen.getContext('2d');
    const half = size / 2;
    const grad = octx.createRadialGradient(half, half, 0, half, half, half);
    for (const [offset, color] of stops) grad.addColorStop(offset, color);
    octx.fillStyle = grad;
    octx.fillRect(0, 0, size, size);
    return offscreen;
  }

  const sprites = {
    blue: createGlowSprite(40, [
      [0, 'rgba(224,242,254,0.98)'],
      [0.2, 'rgba(56,189,248,0.88)'],
      [0.52, 'rgba(14,165,233,0.28)'],
      [1, 'rgba(14,165,233,0)']
    ]),
    cyan: createGlowSprite(40, [
      [0, 'rgba(236,254,255,0.98)'],
      [0.2, 'rgba(125,211,252,0.9)'],
      [0.54, 'rgba(34,211,238,0.26)'],
      [1, 'rgba(34,211,238,0)']
    ]),
    orange: createGlowSprite(44, [
      [0, 'rgba(255,247,237,0.98)'],
      [0.22, 'rgba(255,155,84,0.9)'],
      [0.55, 'rgba(249,115,22,0.28)'],
      [1, 'rgba(249,115,22,0)']
    ]),
    cursor: createGlowSprite(96, [
      [0, 'rgba(125,211,252,0.22)'],
      [0.45, 'rgba(56,189,248,0.08)'],
      [1, 'rgba(14,165,233,0)']
    ])
  };

  function smoothstep(edge0, edge1, x) {
    const t = Math.max(0, Math.min(1, (x - edge0) / (edge1 - edge0)));
    return t * t * (3 - 2 * t);
  }

  function computeTargetCount() {
    if (width < 640) return 28;
    if (width < 1024) return 48;
    if (width < 1400) return 72;
    return 88;
  }

  function spawnParticle(index, total) {
    // Organic asymmetry: cluster ~82% on left/right flanks, leaving center clean & breathable
    const roll = Math.random();
    let xRatio;
    if (roll < 0.41) {
      xRatio = 0.015 + Math.pow(Math.random(), 0.85) * 0.33;
    } else if (roll < 0.82) {
      xRatio = 0.985 - Math.pow(Math.random(), 0.85) * 0.33;
    } else {
      xRatio = 0.33 + Math.random() * 0.34;
    }

    const layer = index % 5 === 0 ? 0 : index % 3 === 0 ? 2 : 1;
    const isMiddle = xRatio > 0.35 && xRatio < 0.65;
    const finalLayer = isMiddle ? 0 : layer;
    const depthSpeed = finalLayer === 0 ? 0.45 : finalLayer === 1 ? 0.8 : 1.18;
    const angle = Math.random() * tau;
    const speed = (6 + Math.random() * 10) * depthSpeed;

    const palettePick = (index * 7 + Math.floor(Math.random() * 5)) % 100;
    const kind = palettePick < 14 ? 'orange' : palettePick < 58 ? 'cyan' : 'blue';

    return {
      x: xRatio * width,
      y: Math.random() * height,
      vx: Math.cos(angle) * speed,
      vy: Math.sin(angle) * speed,
      layer: finalLayer,
      kind,
      radius: finalLayer === 0 ? 1.3 + Math.random() * 0.9 : finalLayer === 1 ? 1.8 + Math.random() * 1.1 : 2.3 + Math.random() * 1.4,
      baseAlpha: finalLayer === 0 ? 0.34 : finalLayer === 1 ? 0.62 : 0.85,
      pulsePhase: Math.random() * tau,
      pulseSpeed: 0.7 + Math.random() * 1.1,
      wanderFreq: 0.25 + Math.random() * 0.35,
      wanderAmp: 4 + Math.random() * 6,
      sx: 0,
      sy: 0,
      alpha: 0,
      boost: 0
    };
  }

  function initNetwork() {
    const count = computeTargetCount();
    linkDist = width < 640 ? 118 : width < 1024 ? 142 : 162;
    particles = Array.from({ length: count }, (_, i) => spawnParticle(i, count));

    const packetCount = width < 640 ? 6 : width < 1024 ? 11 : 16;
    packets = Array.from({ length: packetCount }, (_, i) => ({
      from: i % count,
      to: (i + 3) % count,
      progress: Math.random(),
      speed: 0.32 + Math.random() * 0.32,
      active: false
    }));
  }

  function resize() {
    width = window.innerWidth;
    height = window.innerHeight;
    dpr = Math.min(window.devicePixelRatio || 1, 1.5);
    canvas.width = Math.round(width * dpr);
    canvas.height = Math.round(height * dpr);
    canvas.style.width = `${width}px`;
    canvas.style.height = `${height}px`;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    const prevCount = particles.length;
    const nextCount = computeTargetCount();
    if (!prevCount || Math.abs(nextCount - prevCount) >= 8) {
      initNetwork();
    } else {
      for (const p of particles) {
        p.x = Math.min(width, Math.max(0, p.x));
        p.y = Math.min(height, Math.max(0, p.y));
      }
    }
    if (motionQuery.matches) drawFrame(0, 0);
  }

  function drawBackgroundGradients(time) {
    // Base deep navy-black (#080B14) + slow drifting ambient navy-cyan nebulas
    ctx.fillStyle = '#080B14';
    ctx.fillRect(0, 0, width, height);

    const t = time * 0.14;
    const gx1 = width * (0.14 + Math.sin(t) * 0.04);
    const gy1 = height * (0.28 + Math.cos(t * 0.8) * 0.06);
    const r1 = Math.max(width, height) * 0.44;
    const g1 = ctx.createRadialGradient(gx1, gy1, 0, gx1, gy1, r1);
    g1.addColorStop(0, 'rgba(14, 116, 184, 0.14)');
    g1.addColorStop(0.45, 'rgba(15, 38, 86, 0.09)');
    g1.addColorStop(1, 'rgba(8, 11, 20, 0)');
    ctx.fillStyle = g1;
    ctx.fillRect(0, 0, width, height);

    const gx2 = width * (0.86 + Math.cos(t * 0.7) * 0.04);
    const gy2 = height * (0.68 + Math.sin(t * 0.9) * 0.06);
    const r2 = Math.max(width, height) * 0.46;
    const g2 = ctx.createRadialGradient(gx2, gy2, 0, gx2, gy2, r2);
    g2.addColorStop(0, 'rgba(6, 148, 182, 0.11)');
    g2.addColorStop(0.5, 'rgba(15, 33, 74, 0.08)');
    g2.addColorStop(1, 'rgba(8, 11, 20, 0)');
    ctx.fillStyle = g2;
    ctx.fillRect(0, 0, width, height);
  }

  function centerVisibilityMask(x) {
    if (width < 640) return 0.55 + 0.45 * smoothstep(0.08 * width, 0.34 * width, Math.abs(x - width * 0.5));
    const quietHalf = Math.min(width * 0.27, 360);
    const dist = Math.abs(x - width * 0.5);
    return 0.16 + 0.84 * smoothstep(quietHalf * 0.38, quietHalf * 1.15, dist);
  }

  function drawFrame(now, dt) {
    const timeSec = now * 0.001;
    const reduced = motionQuery.matches;
    const intro = reduced ? 1 : smoothstep(0, 0.9, (now - mountTime) * 0.001);

    // Smooth pointer parallax + interaction fade
    const lerpRate = reduced ? 1 : Math.min(1, dt * 6);
    mouse.normX += (mouse.targetNormX - mouse.normX) * lerpRate;
    mouse.normY += (mouse.targetNormY - mouse.normY) * lerpRate;
    mouse.alpha += (mouse.targetAlpha - mouse.alpha) * lerpRate;

    drawBackgroundGradients(reduced ? 0 : timeSec);

    const margin = 48;
    const linkDistSq = linkDist * linkDist;
    const mouseRadiusSq = mouse.radius * mouse.radius;
    activeEdges.length = 0;

    // 1. Update particle positions & projected coordinates
    for (let i = 0; i < particles.length; i++) {
      const p = particles[i];
      if (!reduced && dt > 0) {
        p.x += (p.vx + Math.sin(timeSec * p.wanderFreq + p.pulsePhase) * p.wanderAmp * 0.35) * dt;
        p.y += (p.vy + Math.cos(timeSec * p.wanderFreq * 0.9 + p.pulsePhase) * p.wanderAmp * 0.35) * dt;

        if (p.x < -margin) p.x = width + margin;
        else if (p.x > width + margin) p.x = -margin;
        if (p.y < -margin) p.y = height + margin;
        else if (p.y > height + margin) p.y = -margin;
      }

      const parallaxScale = p.layer === 0 ? 7 : p.layer === 1 ? 15 : 25;
      p.sx = p.x - mouse.normX * parallaxScale;
      p.sy = p.y - mouse.normY * parallaxScale;

      // Soft edge fade + quiet center breathing room + pulse glow
      const edgeFadeX = smoothstep(-margin, 32, p.sx) * smoothstep(width + margin, width - 32, p.sx);
      const edgeFadeY = smoothstep(-margin, 32, p.sy) * smoothstep(height + margin, height - 32, p.sy);
      const pulse = reduced ? 0.85 : 0.62 + 0.38 * (0.5 + 0.5 * Math.sin(timeSec * p.pulseSpeed + p.pulsePhase));
      const mask = centerVisibilityMask(p.sx);

      let boost = 0;
      if (mouse.alpha > 0.01) {
        const mdx = p.sx - mouse.x;
        const mdy = p.sy - mouse.y;
        const mdSq = mdx * mdx + mdy * mdy;
        if (mdSq < mouseRadiusSq) {
          boost = (1 - Math.sqrt(mdSq) / mouse.radius) * mouse.alpha;
        }
      }
      p.boost = boost;
      p.alpha = Math.min(1, p.baseAlpha * pulse * edgeFadeX * edgeFadeY * mask * intro + boost * 0.35);
    }

    ctx.save();
    ctx.globalCompositeOperation = 'lighter';

    // 2. Dynamic soft translucent connections between nearby particles
    ctx.lineCap = 'round';
    for (let i = 0; i < particles.length; i++) {
      const a = particles[i];
      if (a.alpha < 0.03) continue;
      for (let j = i + 1; j < particles.length; j++) {
        const b = particles[j];
        if (b.alpha < 0.03) continue;
        if (Math.abs(a.layer - b.layer) > 1) continue;

        const dx = b.sx - a.sx;
        const dy = b.sy - a.sy;
        const distSq = dx * dx + dy * dy;
        if (distSq > linkDistSq) continue;

        const distRatio = 1 - Math.sqrt(distSq) / linkDist;
        const midMask = centerVisibilityMask((a.sx + b.sx) * 0.5);
        const lineAlpha = distRatio * Math.min(a.alpha, b.alpha) * midMask * 0.44;
        if (lineAlpha < 0.012) continue;

        const hasOrange = a.kind === 'orange' || b.kind === 'orange';
        ctx.strokeStyle = hasOrange
          ? `rgba(255, 155, 84, ${(lineAlpha * 0.72).toFixed(3)})`
          : `rgba(56, 189, 248, ${lineAlpha.toFixed(3)})`;
        ctx.lineWidth = 0.72 + distRatio * 0.38;
        ctx.beginPath();
        ctx.moveTo(a.sx, a.sy);
        ctx.lineTo(b.sx, b.sy);
        ctx.stroke();

        if (!reduced && distRatio > 0.18 && midMask > 0.25) {
          activeEdges.push(i, j, lineAlpha);
        }
      }
    }

    // 3. Mouse pointer interaction links & cursor glow
    if (mouse.alpha > 0.01 && !reduced) {
      ctx.globalAlpha = mouse.alpha * 0.85;
      ctx.drawImage(sprites.cursor, mouse.x - 48, mouse.y - 48, 96, 96);
      ctx.globalAlpha = 1;

      for (let i = 0; i < particles.length; i++) {
        const p = particles[i];
        if (p.boost <= 0.02 || p.alpha < 0.04) continue;
        const linkAlpha = p.boost * Math.min(1, p.alpha * 1.2) * 0.52;
        ctx.strokeStyle = p.kind === 'orange'
          ? `rgba(255, 168, 108, ${linkAlpha.toFixed(3)})`
          : `rgba(125, 211, 252, ${linkAlpha.toFixed(3)})`;
        ctx.lineWidth = 0.8 + p.boost * 0.65;
        ctx.beginPath();
        ctx.moveTo(mouse.x, mouse.y);
        ctx.lineTo(p.sx, p.sy);
        ctx.stroke();
      }
    }

    // 4. Data Flow pulses gliding smoothly along live connected edges
    if (!reduced && activeEdges.length >= 3) {
      const edgeCount = activeEdges.length / 3;
      for (let i = 0; i < packets.length; i++) {
        const pkt = packets[i];
        if (!pkt.active) {
          const eIdx = Math.floor(Math.random() * edgeCount) * 3;
          pkt.from = activeEdges[eIdx];
          pkt.to = activeEdges[eIdx + 1];
          pkt.progress = 0;
          pkt.active = true;
        }

        const a = particles[pkt.from];
        const b = particles[pkt.to];
        if (!a || !b) {
          pkt.active = false;
          continue;
        }

        const dx = b.sx - a.sx;
        const dy = b.sy - a.sy;
        const dist = Math.hypot(dx, dy);
        if (dist > linkDist * 1.05 || dist < 12) {
          pkt.active = false;
          continue;
        }

        pkt.progress += pkt.speed * dt;
        if (pkt.progress >= 1) {
          // Hop organically to an edge connected to node b when available
          let hopped = false;
          const startScan = (i * 7) % edgeCount;
          for (let k = 0; k < Math.min(14, edgeCount); k++) {
            const eIdx = ((startScan + k) % edgeCount) * 3;
            const u = activeEdges[eIdx];
            const v = activeEdges[eIdx + 1];
            if (u === pkt.to && v !== pkt.from) {
              pkt.from = u;
              pkt.to = v;
              pkt.progress = 0;
              hopped = true;
              break;
            }
            if (v === pkt.to && u !== pkt.from) {
              pkt.from = v;
              pkt.to = u;
              pkt.progress = 0;
              hopped = true;
              break;
            }
          }
          if (!hopped) pkt.active = false;
          continue;
        }

        const headT = pkt.progress;
        const tailT = Math.max(0, headT - 0.22);
        const hx = a.sx + dx * headT;
        const hy = a.sy + dy * headT;
        const tx = a.sx + dx * tailT;
        const ty = a.sy + dy * tailT;
        const flowAlpha = Math.sin(headT * Math.PI) * Math.min(a.alpha, b.alpha) * 1.15;
        if (flowAlpha < 0.03) continue;

        const warmFlow = a.kind === 'orange' || b.kind === 'orange';
        ctx.strokeStyle = warmFlow
          ? `rgba(255, 194, 140, ${Math.min(0.85, flowAlpha).toFixed(3)})`
          : `rgba(186, 230, 253, ${Math.min(0.9, flowAlpha).toFixed(3)})`;
        ctx.lineWidth = 1.45;
        ctx.beginPath();
        ctx.moveTo(tx, ty);
        ctx.lineTo(hx, hy);
        ctx.stroke();

        ctx.globalAlpha = Math.min(0.95, flowAlpha);
        const headSize = 7;
        ctx.drawImage(warmFlow ? sprites.orange : sprites.cyan, hx - headSize, hy - headSize, headSize * 2, headSize * 2);
      }
    }

    // 5. Draw glowing particle nodes
    for (let i = 0; i < particles.length; i++) {
      const p = particles[i];
      if (p.alpha < 0.02) continue;
      const sprite = sprites[p.kind];
      const glowSize = (p.radius * 4.4) * (1 + p.boost * 0.45);
      ctx.globalAlpha = p.alpha;
      ctx.drawImage(sprite, p.sx - glowSize, p.sy - glowSize, glowSize * 2, glowSize * 2);
    }

    ctx.restore();
  }

  function loop(now) {
    frameId = undefined;
    if (document.hidden || motionQuery.matches) {
      lastTime = undefined;
      return;
    }
    const dt = Math.min(0.05, Math.max(0, (now - (lastTime ?? now)) * 0.001));
    lastTime = now;
    drawFrame(now, dt);
    frameId = requestAnimationFrame(loop);
  }

  function start() {
    if (motionQuery.matches) {
      drawFrame(performance.now(), 0);
      return;
    }
    if (!document.hidden && frameId === undefined) {
      lastTime = undefined;
      frameId = requestAnimationFrame(loop);
    }
  }

  function stop() {
    if (frameId !== undefined) {
      cancelAnimationFrame(frameId);
      frameId = undefined;
    }
    lastTime = undefined;
  }

  if (pointerQuery.matches) {
    window.addEventListener('mousemove', event => {
      mouse.x = event.clientX;
      mouse.y = event.clientY;
      mouse.targetNormX = (event.clientX / Math.max(1, width) - 0.5) * 2;
      mouse.targetNormY = (event.clientY / Math.max(1, height) - 0.5) * 2;
      mouse.targetAlpha = 1;
    }, { passive: true });

    document.documentElement.addEventListener('mouseleave', () => {
      mouse.targetAlpha = 0;
      mouse.targetNormX = 0;
      mouse.targetNormY = 0;
    });

    window.addEventListener('blur', () => {
      mouse.targetAlpha = 0;
      mouse.targetNormX = 0;
      mouse.targetNormY = 0;
    });
  }

  window.addEventListener('resize', () => {
    clearTimeout(resizeTimer);
    resizeTimer = setTimeout(resize, 120);
  });

  document.addEventListener('visibilitychange', () => {
    if (document.hidden) stop();
    else start();
  });

  motionQuery.addEventListener('change', () => {
    stop();
    start();
  });

  resize();
  start();
})();
