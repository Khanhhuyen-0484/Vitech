(() => {
  'use strict';

  const image = document.querySelector('.earth-image');
  const canvas = document.getElementById('globe-arcs');
  const ctx = canvas.getContext('2d');
  const imageSize = Number(image.getAttribute('width'));
  const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const isSubpage = document.body.classList.contains('subpage');
  const isHeroGlobeOnly = document.body.dataset.globe === 'hero';
  // Scroll progress, horizontal position, vertical position, scale and axial tilt.
  const stops = isHeroGlobeOnly
    ? [
        [0, 0, -4.95, 2.54, .12],
        [1, 0, -4.95, 2.54, .12]
      ]
    : isSubpage
    ? [
        [0, 2.2, -.35, 1.24, .22],
        [.45, -2.2, .35, 1.16, .18],
        [.85, 2.1, .25, 1.22, .38],
        [1, 0, .15, 1.20, .28]
      ]
    : [
        [0, 0, -4.95, 2.54, .12],
        [.18, -2.7, -.25, 1.24, .16],
        [.36, -2.2, .55, 1.08, .23],
        [.64, 2.9, .45, 1.28, .58],
        [.82, 1.55, .33, 1.12, .49],
        [1, 0, .15, 1.26, .37]
      ];
  const camera = 22;
  const tau = Math.PI * 2;
  const surface = createSurface(document.getElementById('earth-surface'));
  const hubs = [
    [-2, 53],      // 0: UK / North Atlantic
    [15, 58],      // 1: Scandinavia / Northern Europe
    [32, 48],      // 2: Eastern Europe / Black Sea
    [30, 29],      // 3: Cairo / NE Africa
    [-12, 13],     // 4: West Africa
    [22, 2],       // 5: Central Africa
    [26, -26],     // 6: Southern Africa
    [55, 25],      // 7: Dubai / Middle East
    [78, 22],      // 8: India
    [106, 11],     // 9: Vietnam / SE Asia
    [139, 36],     // 10: Tokyo / East Asia
    [149, -32],    // 11: Australia
    [-46, -21],    // 12: Brazil / South America
    [-68, -32],    // 13: Southern South America
    [-75, 40],     // 14: US East Coast
    [-116, 36],    // 15: US West Coast
    [-38, 48],     // 16: North Atlantic Relay
    [-156, 21]     // 17: Mid-Pacific / Hawaii
  ];
  const satellites = [
    [-98, 19], [-55, 4], [12, 36], [42, -3], [67, 41],
    [92, 34], [120, 31], [104, 1], [-28, -15], [-36, -8],
    [15, -14], [48, -19], [-62, 52], [-18, 64], [68, -12],
    [168, 12]
  ];
  // Balanced 360-degree mesh covering continents and major ocean corridors.
  const networkEdges = [
    [0, 2], [0, 12], [0, 13], [1, 4], [1, 13], [2, 2], [2, 3],
    [3, 1], [3, 8], [4, 3], [4, 9], [5, 10], [6, 10], [6, 11], [6, 14],
    [7, 3], [7, 4], [7, 14], [8, 4], [8, 5], [8, 14],
    [9, 5], [9, 6], [9, 7], [10, 5], [10, 6], [10, 15],
    [11, 7], [11, 11], [11, 15], [12, 1], [12, 8], [12, 9],
    [13, 1], [13, 8], [14, 0], [14, 12], [15, 0],
    [16, 12], [16, 13], [17, 15]
  ];
  const meshEdges = [
    [0, 1], [0, 16], [0, 4], [1, 2], [1, 16],
    [2, 3], [2, 7], [3, 5], [3, 7],
    [4, 5], [4, 12], [4, 16], [5, 6], [5, 7],
    [6, 12], [6, 13], [7, 8], [8, 9], [8, 10],
    [9, 10], [9, 11], [10, 11], [10, 17], [11, 17],
    [12, 13], [12, 14], [13, 15], [14, 15], [14, 16],
    [15, 17], [16, 1]
  ];
  let networkArcSamples;
  const segments = 40;
  const arcPoints = new Float32Array((segments + 1) * 3);
  let width, height, focal, scrollRange = 0, lastTime, frameRequest;
  let progress = 0, x = stops[0][1], y = stops[0][2], scale = stops[0][3], tilt = stops[0][4], spin = 0;
  const start = performance.now();

  function createGlowSprite(size, stopsList) {
    const offscreen = document.createElement('canvas');
    offscreen.width = size;
    offscreen.height = size;
    const octx = offscreen.getContext('2d');
    const half = size / 2;
    const grad = octx.createRadialGradient(half, half, 0, half, half, half);
    for (const [offset, color] of stopsList) grad.addColorStop(offset, color);
    octx.fillStyle = grad;
    octx.fillRect(0, 0, size, size);
    return offscreen;
  }

  function createStarburstSprite(size) {
    const offscreen = document.createElement('canvas');
    offscreen.width = size;
    offscreen.height = size;
    const octx = offscreen.getContext('2d');
    const half = size / 2;
    const grad = octx.createRadialGradient(half, half, 0, half, half, half);
    grad.addColorStop(0, 'rgba(255,255,255,1)');
    grad.addColorStop(.16, 'rgba(186,230,253,.95)');
    grad.addColorStop(.45, 'rgba(56,189,248,.42)');
    grad.addColorStop(1, 'rgba(56,189,248,0)');
    octx.fillStyle = grad;
    octx.fillRect(0, 0, size, size);

    // Subtle 4-point flare rays
    octx.save();
    octx.translate(half, half);
    for (const angle of [0, Math.PI / 2]) {
      octx.save();
      octx.rotate(angle);
      const rayGrad = octx.createLinearGradient(-half * .9, 0, half * .9, 0);
      rayGrad.addColorStop(0, 'rgba(125,211,252,0)');
      rayGrad.addColorStop(.5, 'rgba(255,255,255,.92)');
      rayGrad.addColorStop(1, 'rgba(125,211,252,0)');
      octx.fillStyle = rayGrad;
      octx.beginPath();
      octx.ellipse(0, 0, half * .9, size * .028, 0, 0, tau);
      octx.fill();
      octx.restore();
    }
    octx.restore();
    return offscreen;
  }

  const atmosphereSprite = createGlowSprite(256, [
    [0, 'rgba(14,165,233,0)'],
    [.66, 'rgba(14,165,233,0)'],
    [.76, 'rgba(56,189,248,.16)'],
    [.81, 'rgba(125,211,252,.44)'],
    [.87, 'rgba(56,189,248,.18)'],
    [1, 'rgba(14,165,233,0)']
  ]);
  const starburstSprite = createStarburstSprite(64);
  const cyanGlowSprite = createGlowSprite(48, [
    [0, 'rgba(255,255,255,.98)'],
    [.22, '#7dd3fc'],
    [.58, 'rgba(56,189,248,.42)'],
    [1, 'rgba(56,189,248,0)']
  ]);
  const orangeGlowSprite = createGlowSprite(48, [
    [0, 'rgba(255,244,230,.98)'],
    [.22, '#f97316'],
    [.58, 'rgba(249,115,22,.36)'],
    [1, 'rgba(249,115,22,0)']
  ]);
  const pulseHeadSprite = createGlowSprite(24, [
    [0, '#ffffff'],
    [.35, 'rgba(224,242,254,.95)'],
    [.68, 'rgba(56,189,248,.48)'],
    [1, 'rgba(56,189,248,0)']
  ]);

  const ambientCount = 26;
  const ambientNodes = Array.from({length: ambientCount}, (_, i) => ({
    bx: ((i * 0.61803398875) % 1) * 0.92 + 0.04,
    by: ((i * 0.38196601125 + 0.13) % 1) * 0.92 + 0.04,
    ampX: 20 + (i % 5) * 9,
    ampY: 16 + (i % 4) * 8,
    freqX: 0.16 + (i % 6) * 0.035,
    freqY: 0.14 + (i % 5) * 0.04,
    driftSpeed: 6 + (i % 4) * 2.5,
    phase: i * 1.17,
    size: 5 + (i % 5) * 1.8,
    warm: i % 3 === 0,
    sparkle: i % 5 === 0,
    parallax: 0.05 + (i % 4) * 0.03
  }));
  const ambientX = new Float32Array(ambientCount);
  const ambientY = new Float32Array(ambientCount);
  const ambientAlpha = new Float32Array(ambientCount);

  const toVector = ([longitude, latitude]) => {
    const lat = latitude * Math.PI / 180;
    const lon = (longitude + 232) * Math.PI / 180;
    return [Math.cos(lat) * Math.sin(lon), Math.sin(lat), Math.cos(lat) * Math.cos(lon)];
  };

  const hubVectors = hubs.map(toVector);
  const satelliteVectors = satellites.map(toVector);

  function createSurface(layer) {
    const gl = layer.getContext('webgl', {alpha:true, premultipliedAlpha:false, antialias:true});
    const asset = window.vitechEarthSurface;
    if (!gl || !asset) return null;

    const vertex = `
      attribute vec3 position;
      attribute vec2 uv;
      uniform vec2 view;
      uniform vec3 center;
      uniform float radius;
      uniform float angle;
      uniform float tilt;
      uniform float pitch;
      varying vec2 texCoord;
      varying vec3 localPos;
      varying vec3 normal;
      varying vec3 surface;
      void main() {
        float c = cos(angle), s = sin(angle);
        vec3 p = vec3(c * position.x + s * position.z, position.y, c * position.z - s * position.x);
        float cp = cos(pitch), sp = sin(pitch);
        p = vec3(p.x, cp * p.y + sp * p.z, cp * p.z - sp * p.y);
        c = cos(tilt);
        s = sin(tilt);
        normal = vec3(c * p.x - s * p.y, s * p.x + c * p.y, p.z);
        localPos = position;
        texCoord = uv;
        surface = center + normal * radius;
        float w = -surface.z;
        gl_Position = vec4(surface.xy / view, 1.105263 * w - 4.210526, w);
      }
    `;
    const fragment = `
      #ifdef GL_FRAGMENT_PRECISION_HIGH
      precision highp float;
      #else
      precision mediump float;
      #endif
      uniform sampler2D map;
      uniform float time;
      uniform float heroBreath;
      varying vec2 texCoord;
      varying vec3 localPos;
      varying vec3 normal;
      varying vec3 surface;
      void main() {
        vec3 p = normalize(localPos);
        vec3 n = normalize(normal);
        vec3 viewDir = normalize(-surface);
        vec3 albedo = texture2D(map, texCoord).rgb;

        float warmth = max(albedo.r, albedo.g) - albedo.b * 0.92;
        float snow = smoothstep(0.32, 0.52, min(albedo.r, min(albedo.g, albedo.b)));
        float isLand = max(smoothstep(-0.005, 0.045, warmth), snow);

        float lat = asin(clamp(p.y, -0.9999, 0.9999));
        float lon = atan(p.x, p.z + 0.00001);

        // Lat/lon wireframe grid (12 deg spacing) + crisp intersection pins
        float latCell = abs(fract(lat / 0.20943951 + 0.5) - 0.5);
        float lonCell = abs(fract(lon / 0.20943951 + 0.5) - 0.5);
        float lonScaled = lonCell * max(0.22, cos(lat));
        float latLine = 1.0 - smoothstep(0.012, 0.036, latCell);
        float lonLine = 1.0 - smoothstep(0.012, 0.036, lonScaled);
        float gridLine = max(latLine, lonLine);
        float gridPin = 1.0 - smoothstep(0.03, 0.085, length(vec2(lonScaled, latCell)));

        // Cool sapphire/cyan dot-matrix with gentle center breathing room on hero
        float rows = mix(270.0, 200.0, heroBreath);
        float rowIdx = floor(lat * (rows / 3.14159265) + 0.5);
        float cellLat = rowIdx * (3.14159265 / rows);
        float cosLat = max(0.08, cos(cellLat));
        float cols = max(12.0, floor(rows * 2.0 * cosLat + 0.5));
        float colIdx = floor(lon * (cols / 6.28318530) + 0.5);
        float cellLon = colIdx * (6.28318530 / cols);
        float dLat = (lat - cellLat) * (rows / 3.14159265);
        float dLonRaw = mod(lon - cellLon + 3.14159265, 6.28318530) - 3.14159265;
        float dLon = dLonRaw * (cols / 6.28318530);
        float dist = length(vec2(dLon, dLat));

        float ndotv = clamp(dot(n, viewDir), 0.0, 1.0);
        float centerAtten = mix(1.0, 1.0 - 0.42 * smoothstep(0.50, 0.96, ndotv), heroBreath);
        float centerDrop = mix(0.0, 0.28 * smoothstep(0.55, 0.95, ndotv), heroBreath);

        float hash = fract(sin(rowIdx * 127.1 + colIdx * 311.7) * 43758.5453);
        float keepDot = step(centerDrop, hash);
        float checker = mod(abs(rowIdx + colIdx), 2.0);
        float isBright = step(0.76, hash) * max(checker, step(0.92, hash));
        float isBeacon = step(0.955, hash);
        float dotRadius = mix(0.145, 0.21, isBright);
        float dotMask = (1.0 - smoothstep(dotRadius - 0.06, dotRadius + 0.05, dist)) * keepDot;
        float beaconGlow = (1.0 - smoothstep(0.0, 0.42, dist)) * isBeacon * isLand * keepDot;

        float topLit = smoothstep(-0.45, 0.85, n.y);
        float sun = max(dot(n, normalize(vec3(0.0, 0.62, 0.78))), 0.0);
        vec3 oceanBase = mix(vec3(0.007, 0.018, 0.054), vec3(0.022, 0.098, 0.26), (0.22 + 0.50 * sun + 0.18 * topLit) * centerAtten);

        float shimmer = 0.72 + 0.28 * sin(time * 2.2 + hash * 6.28318);
        vec3 landDotColor = mix(vec3(0.20, 0.68, 0.98), vec3(0.86, 0.97, 1.0), isBright * 0.85);
        float landDotAlpha = dotMask * (0.64 + 0.36 * sun + 0.28 * isBright) * mix(1.0, shimmer, isBeacon) * centerAtten;
        float oceanDotAlpha = dotMask * step(0.82, hash) * (0.16 + 0.14 * sun) * mix(0.85, shimmer, isBeacon) * centerAtten;

        // Faint coastline contour glow
        float coast = isLand * (1.0 - isLand) * 4.0;

        vec3 color = oceanBase;
        color += vec3(0.12, 0.56, 0.95) * (gridLine * (0.15 + 0.11 * isLand) * (0.45 + 0.55 * topLit) * centerAtten);
        color += vec3(0.55, 0.90, 1.0) * (gridPin * (0.28 + 0.22 * sun) * centerAtten);
        color += vec3(0.18, 0.62, 0.96) * ((1.0 - isLand) * oceanDotAlpha);
        color += vec3(0.10, 0.56, 0.94) * (coast * 0.22 * (0.4 + 0.6 * sun) * centerAtten);
        color += landDotColor * (isLand * landDotAlpha);
        color += vec3(0.55, 0.92, 1.0) * (beaconGlow * 0.55 * shimmer * centerAtten);

        float rim = pow(1.0 - ndotv, 3.2);
        float sharpRim = pow(1.0 - ndotv, 9.5);
        float horizonGlow = 0.35 + 0.65 * smoothstep(-0.25, 0.65, n.y);
        color += vec3(0.09, 0.54, 0.96) * (rim * 1.04 * horizonGlow);
        color += vec3(0.70, 0.94, 1.0) * (sharpRim * 1.35 * horizonGlow);

        gl_FragColor = vec4(color, 1.0);
      }
    `;

    const program = gl.createProgram();
    for (const [type, source] of [[gl.VERTEX_SHADER, vertex], [gl.FRAGMENT_SHADER, fragment]]) {
      const shader = gl.createShader(type);
      gl.shaderSource(shader, source);
      gl.compileShader(shader);
      if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) return null;
      gl.attachShader(program, shader);
      gl.deleteShader(shader);
    }
    gl.linkProgram(program);
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) return null;
    gl.useProgram(program);
    const decode = value => Uint8Array.from(atob(value), character => character.charCodeAt(0));
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ARRAY_BUFFER, decode(asset.vertices), gl.STATIC_DRAW);
    for (const [name, size, type, offset] of [['position', 3, gl.SHORT, 0], ['uv', 2, gl.UNSIGNED_SHORT, 6]]) {
      const location = gl.getAttribLocation(program, name);
      gl.enableVertexAttribArray(location);
      gl.vertexAttribPointer(location, size, type, true, 10, offset);
    }
    const indices = decode(asset.indices);
    if (asset.indexBytes === 4 && !gl.getExtension('OES_element_index_uint')) return null;
    const indexType = asset.indexBytes === 4 ? gl.UNSIGNED_INT : gl.UNSIGNED_SHORT;
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, indices, gl.STATIC_DRAW);
    gl.enable(gl.DEPTH_TEST);
    gl.enable(gl.CULL_FACE);

    const uniforms = Object.fromEntries(['view', 'center', 'radius', 'angle', 'tilt', 'pitch', 'time', 'heroBreath'].map(name =>
      [name, gl.getUniformLocation(program, name)]));
    const texture = new Image();
    let ready = false;
    texture.onload = () => {
      gl.bindTexture(gl.TEXTURE_2D, gl.createTexture());
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, texture);
      ready = gl.getError() === gl.NO_ERROR;
      if (ready) queue();
    };
    texture.src = asset.texture;
    layer.addEventListener('webglcontextlost', () => {
      ready = false;
      layer.hidden = true;
      image.hidden = false;
      queue();
    });

    return {
      resize(w, h) {
        layer.width = w;
        layer.height = h;
        gl.viewport(0, 0, w, h);
      },
      draw(x, y, radius, angle, tilt, pitch, timeSeconds) {
        if (!ready) return false;
        gl.uniform2f(uniforms.view, width / (2 * focal), height / (2 * focal));
        gl.uniform3f(uniforms.center, x, y, -camera);
        gl.uniform1f(uniforms.radius, radius);
        gl.uniform1f(uniforms.angle, angle);
        gl.uniform1f(uniforms.tilt, tilt);
        gl.uniform1f(uniforms.pitch, pitch);
        gl.uniform1f(uniforms.time, timeSeconds);
        gl.uniform1f(uniforms.heroBreath, isSubpage ? 0.0 : 1.0);
        gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
        gl.drawElements(gl.TRIANGLES, indices.length / asset.indexBytes, indexType, 0);
        layer.hidden = false;
        return true;
      }
    };
  }

  function mix(a, b, t) {
    return a + (b - a) * t;
  }

  function updateScrollRange() {
    scrollRange = Math.max(0, document.documentElement.scrollHeight - innerHeight);
  }

  let heroVisible = true;
  function queue() {
    if (document.hidden || !heroVisible) return;
    if (frameRequest === undefined) frameRequest = requestAnimationFrame(draw);
  }

  function resize() {
    width = canvas.clientWidth;
    height = canvas.clientHeight;
    focal = (height / (2 * Math.tan(Math.PI / 9))) * 3.0;
    const ratio = Math.min(devicePixelRatio || 1, 1.5);
    canvas.width = Math.round(width * ratio);
    canvas.height = Math.round(height * ratio);
    ctx?.setTransform(ratio, 0, 0, ratio, 0, 0);
    surface?.resize(canvas.width, canvas.height);
    if (!isSubpage && width && scrollY < 20) {
      const heroFit = Math.max(.34, Math.min(1, width / 1150));
      y = stops[0][2] * (.30 + .70 * heroFit);
      scale = stops[0][3] * heroFit;
    }
    updateScrollRange();
    queue();
  }

  function draw(now) {
    frameRequest = undefined;
    if (document.hidden || !heroVisible) {
      lastTime = undefined;
      return;
    }
    const dt = Math.min(.05, (now - (lastTime ?? now)) / 1000);
    lastTime = now;
    const target = scrollRange > 0 ? Math.max(0, Math.min(1, scrollY / scrollRange)) : 0;
    progress = mix(progress, target, reducedMotion ? 1 : Math.min(1, dt * 4.5));
    const index = stops.findIndex((stop, i) => i && stop[0] >= progress);
    const [a, b] = [stops[index - 1], stops[index]];
    const t = (progress - a[0]) / (b[0] - a[0]);
    const blend = t * t * (3 - 2 * t);
    const ease = reducedMotion ? 1 : Math.min(1, dt * 3.2);
    const heroWeight = isSubpage ? 0 : (isHeroGlobeOnly ? 1 : 1 - Math.min(1, progress / .18));
    const heroFit = Math.max(.34, Math.min(1, width / 1150));
    const yFit = mix(1, .30 + .70 * heroFit, heroWeight);
    const scaleFit = mix(1, heroFit, heroWeight);
    x = mix(x, mix(a[1], b[1], blend) * Math.max(.5, Math.min(1, width / 1200)), ease);
    y = mix(y, mix(a[2], b[2], blend) * yFit, ease);
    scale = mix(scale, mix(a[3], b[3], blend) * scaleFit, ease);
    tilt = mix(tilt, mix(a[4], b[4], blend), ease);
    if (!reducedMotion) spin = (spin + dt * (isSubpage ? .05 : .042)) % tau;

    const entry = (reducedMotion || isSubpage || isHeroGlobeOnly) ? 0 : -6.5 * Math.max(0, 1 - (now - start) / 1900) ** 3;
    const viewY = y + entry;
    const radius = 1.95 * scale;
    const rotation = 2.24 + spin + (isHeroGlobeOnly ? 0 : progress * 1.1);
    const pitch = isHeroGlobeOnly ? .28 : isSubpage ? .06 : .28 * Math.max(0, 1 - progress / .22);
    const timeSeconds = reducedMotion ? 0 : now * .001;
    image.hidden = surface?.draw(x, viewY, radius, rotation, tilt, pitch, timeSeconds) ?? false;
    if (!image.hidden) positionFallback(viewY, radius);

    if (ctx) {
      ctx.clearRect(0, 0, width, height);
      drawAmbientParticles(timeSeconds);
      drawNetworkArcs(timeSeconds, viewY, radius, rotation, pitch);
    }
    if (!reducedMotion) queue();
  }

  function positionFallback(viewY, radius) {
    const square = camera ** 2 - radius ** 2;
    const centerX = width / 2 + focal * camera * x / square;
    const centerY = height / 2 - focal * camera * viewY / square;
    const tangent = 2 * focal * radius / (Math.sqrt(square) * imageSize);
    const stretch = tangent / (square * (Math.sqrt(1 + (x * x + viewY * viewY) / square) + 1));
    const cross = -stretch * x * viewY;
    image.style.transform = `translate3d(${centerX}px,${centerY}px,0) matrix(${tangent + stretch * x * x},${cross},${cross},${tangent + stretch * viewY * viewY},0,0) translate(-50%,-50%)`;

  }

  function drawGlowSprite(sprite, px, py, size, intensity) {
    if (intensity <= 0 || px < -size || px > width + size || py < -size || py > height + size) return;
    ctx.globalAlpha = intensity;
    ctx.drawImage(sprite, px - size, py - size, size * 2, size * 2);
  }

  function drawAmbientParticles(time) {
    if (!width || !height) return;
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    const scrollOffset = window.scrollY || 0;
    const pad = 40;
    const spanW = width + pad * 2;
    const spanH = height + pad * 2;

    for (let i = 0; i < ambientCount; i++) {
      const node = ambientNodes[i];
      const rawX = node.bx * width + Math.sin(time * node.freqX + node.phase) * node.ampX;
      const rawY = node.by * height + Math.cos(time * node.freqY + node.phase * 1.3) * node.ampY
        - time * node.driftSpeed - scrollOffset * node.parallax;
      ambientX[i] = ((rawX + pad) % spanW + spanW) % spanW - pad;
      ambientY[i] = ((rawY + pad) % spanH + spanH) % spanH - pad;
      ambientAlpha[i] = reducedMotion
        ? .48
        : .26 + .52 * (.5 + .5 * Math.sin(time * 1.35 + node.phase));
    }

    ctx.lineWidth = .8;
    const maxDist = 140;
    const maxDistSq = maxDist * maxDist;
    for (let i = 0; i < ambientCount; i++) {
      const ax = ambientX[i], ay = ambientY[i];
      for (let j = i + 1; j < ambientCount; j++) {
        const dx = ambientX[j] - ax, dy = ambientY[j] - ay;
        const distSq = dx * dx + dy * dy;
        if (distSq > maxDistSq) continue;
        const linkAlpha = (1 - Math.sqrt(distSq) / maxDist) * Math.min(ambientAlpha[i], ambientAlpha[j]) * .22;
        if (linkAlpha <= .01) continue;
        ctx.globalAlpha = linkAlpha;
        ctx.strokeStyle = (ambientNodes[i].warm && ambientNodes[j].warm) ? '#fb923c' : '#7dd3fc';
        ctx.beginPath();
        ctx.moveTo(ax, ay);
        ctx.lineTo(ambientX[j], ambientY[j]);
        ctx.stroke();
      }
    }

    for (let i = 0; i < ambientCount; i++) {
      const node = ambientNodes[i];
      const sprite = node.warm ? orangeGlowSprite : (node.sparkle ? starburstSprite : cyanGlowSprite);
      const size = node.sparkle ? node.size * 1.35 : node.size;
      const inHeroCenter = !isSubpage && Math.abs(ambientX[i] - width * .5) < 340 && ambientY[i] < height * .62;
      drawGlowSprite(sprite, ambientX[i], ambientY[i], size, ambientAlpha[i] * (inHeroCenter ? .34 : 1));
    }
    ctx.restore();
  }

  function drawNetworkArcs(time, viewY, radius, rotation, pitch) {
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    const halfW = width * .5, halfH = height * .5;
    const square = camera * camera - radius * radius;
    if (square > 0) {
      const centerX = halfW + focal * camera * x / square;
      const centerY = halfH - focal * camera * viewY / square;
      const haloRadius = (focal * radius / Math.sqrt(square)) * 1.22;
      drawGlowSprite(atmosphereSprite, centerX, centerY, haloRadius, .98);
    }

    const tiltCos = Math.cos(tilt), tiltSin = Math.sin(tilt);
    const pitchCos = Math.cos(pitch), pitchSin = Math.sin(pitch);
    const rotationCos = Math.cos(rotation), rotationSin = Math.sin(rotation);
    const smoothDepth = depth => {
      const amount = Math.max(0, Math.min(1, (depth - .02) / .32));
      return amount * amount * (3 - 2 * amount);
    };

    if (!networkArcSamples) {
      const arcPoint = (from, to, amount, lift, out, offset) => {
        const dot = Math.max(-1, Math.min(1, from[0] * to[0] + from[1] * to[1] + from[2] * to[2]));
        const arcAngle = Math.acos(dot);
        const sine = Math.sin(arcAngle);
        const a = sine < .0001 ? 1 - amount : Math.sin((1 - amount) * arcAngle) / sine;
        const b = sine < .0001 ? amount : Math.sin(amount * arcAngle) / sine;
        const px = from[0] * a + to[0] * b;
        const py = from[1] * a + to[1] * b;
        const pz = from[2] * a + to[2] * b;
        const invNorm = 1 / Math.hypot(px, py, pz);
        out[offset] = px * invNorm;
        out[offset + 1] = py * invNorm;
        out[offset + 2] = pz * invNorm;
        out[offset + 3] = lift * Math.sin(Math.PI * amount);
      };
      const edges = [
        ...networkEdges.map(([hubIndex, satelliteIndex]) => [hubVectors[hubIndex], satelliteVectors[satelliteIndex]]),
        ...meshEdges.map(([fromIndex, toIndex]) => [hubVectors[fromIndex], hubVectors[toIndex]])
      ];
      networkArcSamples = edges.map(([from, to], edgeIndex) => {
        const buf = new Float32Array((segments + 1) * 4);
        const lift = .09 + (edgeIndex % 3) * .025;
        for (let i = 0; i <= segments; i++) {
          arcPoint(from, to, i / segments, lift, buf, i * 4);
        }
        return buf;
      });
    }

    const tailLength = Math.round(segments * .28);
    ctx.lineCap = 'round';

    for (let edgeIndex = 0; edgeIndex < networkArcSamples.length; edgeIndex++) {
      const sample = networkArcSamples[edgeIndex];
      for (let i = 0; i <= segments; i++) {
        const sIdx = i * 4, pIdx = i * 3;
        const sx0 = sample[sIdx], sy0 = sample[sIdx + 1], sz0 = sample[sIdx + 2];
        const radial = 1 + sample[sIdx + 3];
        const nx = sx0 * rotationCos + sz0 * rotationSin;
        const rz = sz0 * rotationCos - sx0 * rotationSin;
        const ny = sy0 * pitchCos + rz * pitchSin;
        const pz = rz * pitchCos - sy0 * pitchSin;
        const px = nx * tiltCos - ny * tiltSin;
        const py = nx * tiltSin + ny * tiltCos;
        const depth = pz * radial;
        const distance = camera - radius * depth;
        arcPoints[pIdx] = halfW + focal * (x + radius * radial * px) / distance;
        arcPoints[pIdx + 1] = halfH - focal * (viewY + radius * radial * py) / distance;
        arcPoints[pIdx + 2] = depth;
      }

      let totalDepthAlpha = 0, visibleSegments = 0, drawing = false;
      ctx.beginPath();
      for (let i = 0; i < segments; i++) {
        const aIdx = i * 3, bIdx = (i + 1) * 3;
        const depthAlpha = (smoothDepth(arcPoints[aIdx + 2]) + smoothDepth(arcPoints[bIdx + 2])) * .5;
        if (depthAlpha <= 0) {
          drawing = false;
          continue;
        }
        totalDepthAlpha += depthAlpha;
        visibleSegments++;
        if (!drawing) ctx.moveTo(arcPoints[aIdx], arcPoints[aIdx + 1]);
        ctx.lineTo(arcPoints[bIdx], arcPoints[bIdx + 1]);
        drawing = true;
      }
      if (visibleSegments) {
        const depthAlpha = totalDepthAlpha / visibleSegments;
        const baseWidth = 1.65 + (edgeIndex % 3) * .3;
        ctx.globalAlpha = .16 * depthAlpha;
        ctx.lineWidth = baseWidth * 2.2;
        ctx.strokeStyle = '#0ea5e9';
        ctx.stroke();
        ctx.globalAlpha = .42 * depthAlpha;
        ctx.lineWidth = baseWidth;
        ctx.strokeStyle = 'rgba(56,189,248,.52)';
        ctx.stroke();
        ctx.globalAlpha = .82 * depthAlpha;
        ctx.lineWidth = .9;
        ctx.strokeStyle = 'rgba(186,230,253,.88)';
        ctx.stroke();
      }

      const pulseCount = edgeIndex % 4 === 0 ? 2 : 3;
      const phase = reducedMotion ? .5 : (time * (.14 + edgeIndex % 5 * .025) + edgeIndex * .137) % 1;
      for (let pulseIndex = 0; pulseIndex < pulseCount; pulseIndex++) {
        const p = (phase + pulseIndex / pulseCount) % 1;
        const headIndex = Math.floor(p * segments);
        const startIndex = Math.max(0, headIndex - tailLength);
        const headOffset = headIndex * 3;
        const headDepth = arcPoints[headOffset + 2];
        if (headIndex <= startIndex || headDepth <= .02) continue;

        const headAlpha = smoothDepth(headDepth);
        const midIndex = Math.floor((startIndex + headIndex) * .5);

        ctx.beginPath();
        let tailDrawing = false;
        for (let i = midIndex; i <= headIndex; i++) {
          const pIdx = i * 3;
          if (arcPoints[pIdx + 2] > .02) {
            if (!tailDrawing) ctx.moveTo(arcPoints[pIdx], arcPoints[pIdx + 1]);
            else ctx.lineTo(arcPoints[pIdx], arcPoints[pIdx + 1]);
            tailDrawing = true;
          } else {
            tailDrawing = false;
          }
        }
        ctx.globalAlpha = .26 * headAlpha;
        ctx.lineWidth = 4.6;
        ctx.strokeStyle = '#38bdf8';
        ctx.stroke();

        if (midIndex > startIndex) {
          ctx.beginPath();
          tailDrawing = false;
          for (let i = startIndex; i <= midIndex; i++) {
            const pIdx = i * 3;
            if (arcPoints[pIdx + 2] > .02) {
              if (!tailDrawing) ctx.moveTo(arcPoints[pIdx], arcPoints[pIdx + 1]);
              else ctx.lineTo(arcPoints[pIdx], arcPoints[pIdx + 1]);
              tailDrawing = true;
            } else {
              tailDrawing = false;
            }
          }
          ctx.globalAlpha = .48 * headAlpha;
          ctx.lineWidth = 1.75;
          ctx.strokeStyle = '#38bdf8';
          ctx.stroke();
        }

        ctx.beginPath();
        tailDrawing = false;
        for (let i = midIndex; i <= headIndex; i++) {
          const pIdx = i * 3;
          if (arcPoints[pIdx + 2] > .02) {
            if (!tailDrawing) ctx.moveTo(arcPoints[pIdx], arcPoints[pIdx + 1]);
            else ctx.lineTo(arcPoints[pIdx], arcPoints[pIdx + 1]);
            tailDrawing = true;
          } else {
            tailDrawing = false;
          }
        }
        ctx.globalAlpha = .95 * headAlpha;
        ctx.lineWidth = 2.0;
        ctx.strokeStyle = '#e0f2fe';
        ctx.stroke();

        drawGlowSprite(pulseHeadSprite, arcPoints[headOffset], arcPoints[headOffset + 1], 3.6, headAlpha);
      }
    }

    for (let i = 0; i < hubVectors.length; i++) {
      const [vx, vy, vz] = hubVectors[i];
      const nx = vx * rotationCos + vz * rotationSin;
      const rz = vz * rotationCos - vx * rotationSin;
      const ny = vy * pitchCos + rz * pitchSin;
      const depth = rz * pitchCos - vy * pitchSin;
      const px = nx * tiltCos - ny * tiltSin;
      const py = nx * tiltSin + ny * tiltCos;
      const distance = camera - radius * depth;
      const size = 11 + (i % 3);
      drawGlowSprite(
        starburstSprite,
        halfW + focal * (x + radius * px) / distance,
        halfH - focal * (viewY + radius * py) / distance,
        size * 1.8,
        smoothDepth(depth)
      );
    }
    for (let i = 0; i < satelliteVectors.length; i++) {
      const [vx, vy, vz] = satelliteVectors[i];
      const nx = vx * rotationCos + vz * rotationSin;
      const rz = vz * rotationCos - vx * rotationSin;
      const ny = vy * pitchCos + rz * pitchSin;
      const depth = rz * pitchCos - vy * pitchSin;
      const px = nx * tiltCos - ny * tiltSin;
      const py = nx * tiltSin + ny * tiltCos;
      const distance = camera - radius * depth;
      const size = 2.4 + (i % 4) * .55;
      drawGlowSprite(
        cyanGlowSprite,
        halfW + focal * (x + radius * px) / distance,
        halfH - focal * (viewY + radius * py) / distance,
        size * 2,
        smoothDepth(depth)
      );
    }
    ctx.restore();
  }

  const stageEl = document.querySelector('.earth-stage');
  if (isHeroGlobeOnly && stageEl && 'IntersectionObserver' in window) {
    new IntersectionObserver(entries => {
      heroVisible = entries[0]?.isIntersecting ?? true;
      if (heroVisible) {
        lastTime = undefined;
        queue();
      } else if (frameRequest !== undefined) {
        cancelAnimationFrame(frameRequest);
        frameRequest = undefined;
      }
    }).observe(stageEl);
  }
  addEventListener('resize', resize);
  if ('ResizeObserver' in window) {
    new ResizeObserver(updateScrollRange).observe(document.documentElement);
    if (stageEl) new ResizeObserver(resize).observe(stageEl);
  }
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) {
      if (frameRequest !== undefined) {
        cancelAnimationFrame(frameRequest);
        frameRequest = undefined;
      }
      lastTime = undefined;
    } else {
      lastTime = undefined;
      queue();
    }
  });
  if (reducedMotion) addEventListener('scroll', queue, {passive:true});
  resize();
})();
