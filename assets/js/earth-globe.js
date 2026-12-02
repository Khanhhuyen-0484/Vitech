(() => {
  'use strict';

  const image = document.querySelector('.earth-image');
  const canvas = document.getElementById('globe-arcs');
  const ctx = canvas.getContext('2d');
  const imageSize = Number(image.getAttribute('width'));
  const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;
  // Scroll progress, horizontal position, vertical position, scale and axial tilt.
  const stops = [
    [0, 0, -4.5, 2.15, .37],
    [.18, -2.7, -.25, 1.05, .16],
    [.36, -2.2, .55, .91, .23],
    [.64, 2.9, .45, 1.12, .58],
    [.82, 1.55, .33, .95, .49],
    [1, 0, .15, 1.12, .37]
  ];
  const nodes = [[-136, 23], [-76, -15], [-19, 30], [41, -22], [103, 18], [162, -8]];
  const camera = 8;
  const tau = Math.PI * 2;
  const surface = createSurface(document.getElementById('earth-surface'));
  let width, height, focal, lastTime, frameRequest;
  let progress = 0, x = 0, y = -4.5, scale = 2.15, tilt = .37, spin = 0;
  const start = performance.now();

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
      varying vec2 texCoord;
      varying vec3 normal;
      varying vec3 surface;
      void main() {
        float c = cos(angle), s = sin(angle);
        vec3 p = vec3(c * position.x + s * position.z, position.y, c * position.z - s * position.x);
        c = cos(tilt);
        s = sin(tilt);
        normal = vec3(c * p.x - s * p.y, s * p.x + c * p.y, p.z);
        texCoord = uv;
        surface = center + normal * radius;
        float w = -surface.z;
        gl_Position = vec4(surface.xy / view, 1.01 * w - .201, w);
      }
    `;
    const fragment = `
      precision mediump float;
      uniform sampler2D map;
      varying vec2 texCoord;
      varying vec3 normal;
      varying vec3 surface;
      void main() {
        vec3 n = normalize(normal);
        vec3 albedo = texture2D(map, texCoord).rgb;
        float sun = max(dot(n, normalize(vec3(-.48, .82, .48))), 0.0);
        float rim = pow(1.0 - clamp(dot(n, normalize(-surface)), 0.0, 1.0), 4.0);
        vec3 color = albedo * (.27 + sun * .81);
        color = mix(color, vec3(.21, .43, .68), rim * (.12 + .24 * sun));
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

    const uniforms = Object.fromEntries(['view', 'center', 'radius', 'angle', 'tilt'].map(name =>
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
      draw(x, y, radius, angle, tilt) {
        if (!ready) return false;
        gl.uniform2f(uniforms.view, width / (2 * focal), height / (2 * focal));
        gl.uniform3f(uniforms.center, x, y, -camera);
        gl.uniform1f(uniforms.radius, radius);
        gl.uniform1f(uniforms.angle, angle);
        gl.uniform1f(uniforms.tilt, tilt);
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

  function queue() {
    if (frameRequest === undefined) frameRequest = requestAnimationFrame(draw);
  }

  function resize() {
    width = canvas.clientWidth;
    height = canvas.clientHeight;
    focal = height / (2 * Math.tan(Math.PI / 9));
    const ratio = Math.min(devicePixelRatio, 2);
    canvas.width = Math.round(width * ratio);
    canvas.height = Math.round(height * ratio);
    ctx?.setTransform(ratio, 0, 0, ratio, 0, 0);
    surface?.resize(canvas.width, canvas.height);
    queue();
  }

  function draw(now) {
    frameRequest = undefined;
    const dt = Math.min(.05, (now - (lastTime ?? now)) / 1000);
    lastTime = now;
    const range = document.documentElement.scrollHeight - innerHeight;
    const target = range > 0 ? Math.max(0, Math.min(1, scrollY / range)) : 0;
    progress = mix(progress, target, reducedMotion ? 1 : Math.min(1, dt * 4.5));
    const index = stops.findIndex((stop, i) => i && stop[0] >= progress);
    const [a, b] = [stops[index - 1], stops[index]];
    const t = (progress - a[0]) / (b[0] - a[0]);
    const blend = t * t * (3 - 2 * t);
    const ease = reducedMotion ? 1 : Math.min(1, dt * 3.2);
    x = mix(x, mix(a[1], b[1], blend) * Math.max(.5, Math.min(1, width / 1200)), ease);
    y = mix(y, mix(a[2], b[2], blend), ease);
    scale = mix(scale, mix(a[3], b[3], blend), ease);
    tilt = mix(tilt, mix(a[4], b[4], blend), ease);
    if (!reducedMotion) spin = (spin + dt * .23) % tau;

    const entry = reducedMotion ? 0 : -6.5 * Math.max(0, 1 - (now - start) / 1900) ** 3;
    const viewY = y + entry;
    const radius = 1.95 * scale;
    const rotation = 2.07 + spin + progress * tau;
    image.hidden = surface?.draw(x, viewY, radius, rotation, tilt) ?? false;
    if (!image.hidden) positionFallback(viewY, radius);

    if (ctx) {
      ctx.clearRect(0, 0, width, height);
      drawOrbit(now / 1000, viewY, radius, rotation);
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

  function drawOrbit(time, viewY, radius, rotation) {
    function project([px, py, pz]) {
      const wx = x + radius * px, wy = viewY + radius * py, distance = camera - radius * pz;
      const rayLength = wx * wx + wy * wy + distance * distance;
      const along = x * wx + viewY * wy + camera * distance;
      const centerLength = x * x + viewY * viewY + camera * camera;
      if (along > 0 && along < rayLength && centerLength - along * along / rayLength < .985 * radius * radius) return null;
      return [width / 2 + focal * wx / distance, height / 2 - focal * wy / distance];
    }

    function orbit(angle) {
      const u = Math.cos(angle) * 1.19, v = Math.sin(angle) * 1.19;
      const depth = v * Math.cos(.48);
      return [u * Math.cos(.23) - depth * Math.sin(.23), u * Math.sin(.23) + depth * Math.cos(.23), v * Math.sin(.48)];
    }

    function glow(point, size, intensity) {
      if (!point) return;
      const [px, py] = point;
      if (px < -size || px > width + size || py < -size || py > height + size) return;
      const halo = ctx.createRadialGradient(px, py, 0, px, py, size);
      halo.addColorStop(0, '#ffead3');
      halo.addColorStop(.22, '#f97316');
      halo.addColorStop(1, 'rgba(249,115,22,0)');
      ctx.globalAlpha = intensity;
      ctx.fillStyle = halo;
      ctx.fillRect(px - size, py - size, size * 2, size * 2);
    }

    ctx.beginPath();
    let connected = false;
    for (let i = 0; i <= 180; i++) {
      const point = project(orbit(tau * i / 180));
      if (point) {
        if (connected) ctx.lineTo(...point);
        else ctx.moveTo(...point);
      }
      connected = Boolean(point);
    }
    ctx.lineWidth = 1;
    ctx.strokeStyle = 'rgba(249,115,22,.42)';
    ctx.stroke();
    glow(project(orbit(1.28 + (reducedMotion ? 0 : time * .52))), 8, .9);

    nodes.forEach(([lon, lat], i) => {
      const latitude = lat * Math.PI / 180, longitude = lon * Math.PI / 180 + rotation;
      const pz = Math.cos(latitude) * Math.cos(longitude);
      const nx = Math.cos(latitude) * Math.sin(longitude), ny = Math.sin(latitude);
      const px = nx * Math.cos(tilt) - ny * Math.sin(tilt);
      const py = nx * Math.sin(tilt) + ny * Math.cos(tilt);
      if (camera * pz - x * px - viewY * py < radius) return;
      glow(project([px, py, pz]), 7, reducedMotion ? .65 : .65 + .26 * Math.sin(time * 2 + i));
    });
    ctx.globalAlpha = 1;
  }

  addEventListener('resize', resize);
  if (reducedMotion) addEventListener('scroll', queue, {passive:true});
  resize();
})();
