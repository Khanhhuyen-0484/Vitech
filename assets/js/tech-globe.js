(function () {
  const canvas = document.getElementById('techGlobe');
  if (!canvas) return;
  const ctx = canvas.getContext('2d');

  let width, height, dpr, radius, cx, cy;
  let baseRotation = -0.75;
  let scrollRotation = 0;
  let targetScrollRotation = 0;
  let rotation = baseRotation;
  let scrollOffset = 0;

  // Dữ liệu tọa độ các mảng lục địa (lat, lon) dạng polygon đơn giản hóa để sinh hạt chấm chuẩn xác
  const continents = [
    // Châu Phi
    [[-34,18],[-28,31],[-12,40],[11,51],[15,39],[31,32],[36,10],[35,-5],[21,-17],[14,-17],[5,-7],[4,9],[-6,12],[-18,12],[-34,18]],
    // Châu Âu
    [[36,-9],[43,-9],[48,-4],[51,2],[54,8],[58,10],[62,5],[70,25],[68,40],[60,30],[55,38],[46,38],[42,28],[38,23],[41,16],[44,12],[43,3],[36,-5],[36,-9]],
    // Châu Á & Trung Đông
    [[30,34],[22,39],[13,44],[17,54],[24,56],[27,50],[30,48],[25,62],[20,72],[8,77],[13,80],[22,88],[16,97],[1,103],[12,109],[22,114],[31,121],[38,121],[40,124],[35,129],[43,132],[53,140],[62,163],[66,175],[72,140],[73,105],[70,68],[68,45],[55,40],[45,40],[40,28],[36,35],[30,34]],
    // Úc
    [[-12,131],[-18,122],[-28,114],[-34,115],[-35,137],[-38,146],[-33,151],[-20,148],[-11,142],[-15,136],[-12,131]],
    // Bắc Mỹ
    [[15,-92],[21,-87],[25,-80],[35,-75],[45,-66],[52,-56],[60,-64],[68,-82],[71,-110],[70,-155],[60,-165],[58,-137],[48,-124],[34,-118],[23,-110],[15,-92]],
    // Nam Mỹ
    [[11,-74],[6,-58],[-3,-41],[-8,-35],[-23,-43],[-35,-56],[-54,-68],[-46,-75],[-18,-71],[-4,-81],[8,-77],[11,-74]]
  ];

  // Kiểm tra điểm (lat, lon) có nằm trong lục địa không (Ray-casting)
  function isLand(lat, lon) {
    for (let c = 0; c < continents.length; c++) {
      const poly = continents[c];
      let inside = false;
      for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
        const yi = poly[i][0], xi = poly[i][1];
        const yj = poly[j][0], xj = poly[j][1];
        const intersect = ((yi > lat) !== (yj > lat)) &&
          (lon < (xj - xi) * (lat - yi) / (yj - yi + 0.00001) + xi);
        if (intersect) inside = !inside;
      }
      if (inside) return true;
    }
    return false;
  }

  // Tạo lưới hạt điểm trên bề mặt cầu
  const globeDots = [];
  for (let lat = -75; lat <= 80; lat += 1.35) {
    const cosLat = Math.cos((lat * Math.PI) / 180);
    const lonStep = Math.max(1.35, 1.35 / Math.max(0.25, cosLat));
    for (let lon = -180; lon < 180; lon += lonStep) {
      const land = isLand(lat, lon);
      if (land || Math.random() < 0.06) {
        globeDots.push({
          lat: (lat * Math.PI) / 180,
          lon: (lon * Math.PI) / 180,
          isLand: land,
          bright: land && Math.random() < 0.14,
          phase: Math.random() * Math.PI * 2
        });
      }
    }
  }

  // Các điểm hub kết nối chính (Châu Âu, Trung Đông, Ấn Độ, Đông Nam Á, Đông Á, Bắc Phi)
  const hubs = [
    { lat: 51.5, lon: -0.1 },   // London
    { lat: 48.8, lon: 2.3 },    // Paris
    { lat: 52.5, lon: 13.4 },   // Berlin
    { lat: 25.2, lon: 55.3 },   // Dubai
    { lat: 28.6, lon: 77.2 },   // New Delhi
    { lat: 10.8, lon: 106.7 },  // TP.HCM
    { lat: 1.3,  lon: 103.8 },  // Singapore
    { lat: 35.6, lon: 139.7 },  // Tokyo
    { lat: 30.0, lon: 31.2 },   // Cairo
    { lat: 40.7, lon: -74.0 }   // New York
  ].map(h => ({
    lat: (h.lat * Math.PI) / 180,
    lon: (h.lon * Math.PI) / 180
  }));

  // Danh sách các tuyến đường cung bay vòm
  const arcs = [
    [0, 3], [1, 4], [2, 5], [3, 5], [3, 7],
    [1, 8], [8, 3], [4, 6], [5, 7], [0, 9], [2, 3]
  ].map(([from, to], idx) => ({
    from: hubs[from],
    to: hubs[to],
    progress: (idx * 0.17) % 1,
    speed: 0.0028 + (idx % 3) * 0.0007,
    altitude: 1.05 + (idx % 4) * 0.022
  }));

  function resize() {
    dpr = Math.min(window.devicePixelRatio || 1, 2);
    width = canvas.clientWidth;
    height = canvas.parentElement.clientHeight || 460;
    canvas.width = width * dpr;
    canvas.height = height * dpr;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    // Bán kính quả cầu lớn tạo đường chân trời cong đẹp ở nửa dưới
    radius = Math.min(Math.max(width * 0.45, 380), 660);
    cx = width / 2;
    cy = radius + 68;
  }

  // Chiếu tọa độ cầu 3D sang 2D
  function project(lat, lon, rScale = 1) {
    const r = radius * rScale;
    const rotLon = lon + rotation;
    // Nghiêng trục cầu nhẹ 18 độ để thấy rõ Bắc bán cầu & đường chân trời
    const tilt = 0.32;
    const x0 = r * Math.cos(lat) * Math.sin(rotLon);
    const y0 = -r * Math.sin(lat);
    const z0 = r * Math.cos(lat) * Math.cos(rotLon);

    const y = y0 * Math.cos(tilt) - z0 * Math.sin(tilt);
    const z = y0 * Math.sin(tilt) + z0 * Math.cos(tilt);

    return {
      x: cx + x0,
      y: cy + y + scrollOffset,
      z: z
    };
  }

  function isLightMode() {
    return document.body.classList.contains('light-mode') ||
           document.documentElement.getAttribute('data-theme') === 'light';
  }

  function drawStarburst(x, y, size, isLight) {
    const grad = ctx.createRadialGradient(x, y, 0, x, y, size * 4.5);
    if (isLight) {
      grad.addColorStop(0, 'rgba(234, 88, 12, 0.95)');
      grad.addColorStop(0.4, 'rgba(249, 115, 22, 0.35)');
      grad.addColorStop(1, 'rgba(249, 115, 22, 0)');
    } else {
      grad.addColorStop(0, 'rgba(255, 255, 255, 1)');
      grad.addColorStop(0.25, 'rgba(125, 211, 252, 0.85)');
      grad.addColorStop(0.6, 'rgba(14, 165, 233, 0.25)');
      grad.addColorStop(1, 'rgba(14, 165, 233, 0)');
    }
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(x, y, size * 4.5, 0, Math.PI * 2);
    ctx.fill();

    // Lõi trắng sắc nét
    ctx.fillStyle = isLight ? '#ea580c' : '#ffffff';
    ctx.beginPath();
    ctx.arc(x, y, size * 0.75, 0, Math.PI * 2);
    ctx.fill();
  }

  function render(time) {
    scrollRotation += (targetScrollRotation - scrollRotation) * 0.1;
    baseRotation += 0.0012;
    rotation = baseRotation + scrollRotation;

    const light = isLightMode();
    ctx.clearRect(0, 0, width, height);

    const currentCy = cy + scrollOffset;

    // 1. Vẽ khối cầu nền & Vầng hào quang đường chân trời (Atmospheric Horizon Glow)
    ctx.save();
    if (!light) {
      // Hào quang xanh điện tử tỏa lên không gian phía trên vòm cầu
      const outerGlow = ctx.createRadialGradient(cx, currentCy, radius * 0.92, cx, currentCy, radius * 1.18);
      outerGlow.addColorStop(0, 'rgba(56, 189, 248, 0.42)');
      outerGlow.addColorStop(0.45, 'rgba(14, 165, 233, 0.14)');
      outerGlow.addColorStop(1, 'rgba(5, 8, 17, 0)');
      ctx.fillStyle = outerGlow;
      ctx.beginPath();
      ctx.arc(cx, currentCy, radius * 1.18, 0, Math.PI * 2);
      ctx.fill();

      // Lõi khối cầu xanh biển sâu 3D
      const sphereGrad = ctx.createRadialGradient(cx, currentCy - radius * 0.65, radius * 0.1, cx, currentCy, radius);
      sphereGrad.addColorStop(0, 'rgba(14, 116, 144, 0.55)');
      sphereGrad.addColorStop(0.45, 'rgba(7, 25, 52, 0.92)');
      sphereGrad.addColorStop(1, 'rgba(3, 7, 18, 0.98)');
      ctx.fillStyle = sphereGrad;
      ctx.beginPath();
      ctx.arc(cx, currentCy, radius, 0, Math.PI * 2);
      ctx.fill();

      // Viền sáng rực ở mép vòm trên
      ctx.strokeStyle = 'rgba(186, 230, 253, 0.85)';
      ctx.lineWidth = 2;
      ctx.shadowColor = '#38bdf8';
      ctx.shadowBlur = 22;
      ctx.beginPath();
      ctx.arc(cx, currentCy, radius, Math.PI * 1.12, Math.PI * 1.88);
      ctx.stroke();
    } else {
      // Light Mode: Quả cầu trong suốt thanh thoát, viền xám mảnh
      const lightSphere = ctx.createRadialGradient(cx, currentCy - radius * 0.5, 10, cx, currentCy, radius);
      lightSphere.addColorStop(0, 'rgba(226, 232, 240, 0.45)');
      lightSphere.addColorStop(0.7, 'rgba(248, 250, 252, 0.15)');
      lightSphere.addColorStop(1, 'rgba(248, 250, 252, 0)');
      ctx.fillStyle = lightSphere;
      ctx.beginPath();
      ctx.arc(cx, currentCy, radius, 0, Math.PI * 2);
      ctx.fill();

      ctx.strokeStyle = 'rgba(100, 116, 139, 0.35)';
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.arc(cx, currentCy, radius, Math.PI * 1.12, Math.PI * 1.88);
      ctx.stroke();
    }
    ctx.restore();

    // 2. Vẽ các hạt điểm châu lục (Dot-Matrix Continents)
    ctx.save();
    if (!light) ctx.globalCompositeOperation = 'lighter';

    for (let i = 0; i < globeDots.length; i++) {
      const d = globeDots[i];
      const p = project(d.lat, d.lon, 1);
      if (p.z < -radius * 0.12) continue; // Ẩn mặt khuất phía sau

      const depthAlpha = Math.max(0.08, Math.min(1, (p.z + radius * 0.2) / (radius * 0.95)));
      const twinkle = d.bright ? (0.75 + 0.25 * Math.sin(time * 0.004 + d.phase)) : 1;

      if (light) {
        ctx.fillStyle = d.isLand
          ? `rgba(71, 85, 105, ${0.52 * depthAlpha})`
          : `rgba(148, 163, 184, ${0.22 * depthAlpha})`;
      } else {
        if (d.bright) {
          ctx.fillStyle = `rgba(224, 242, 254, ${0.95 * depthAlpha * twinkle})`;
        } else if (d.isLand) {
          ctx.fillStyle = `rgba(56, 189, 248, ${0.68 * depthAlpha})`;
        } else {
          ctx.fillStyle = `rgba(14, 165, 233, ${0.22 * depthAlpha})`;
        }
      }

      const dotRadius = d.bright ? 1.85 : (d.isLand ? 1.45 : 1.0);
      ctx.beginPath();
      ctx.arc(p.x, p.y, dotRadius, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();

    // 3. Vẽ các đường cung bay vòm phát sáng (Orbital Data Arcs) & Điểm lóe sáng
    ctx.save();
    if (!light) ctx.globalCompositeOperation = 'lighter';

    arcs.forEach((arc) => {
      arc.progress = (arc.progress + arc.speed) % 1;

      const steps = 42;
      const pts = [];
      let visibleCount = 0;

      for (let s = 0; s <= steps; s++) {
        const t = s / steps;
        const lat = arc.from.lat + (arc.to.lat - arc.from.lat) * t;
        const lon = arc.from.lon + (arc.to.lon - arc.from.lon) * t;
        // Độ cao vòng cung vồng lên theo hình sin
        const alt = 1 + Math.sin(t * Math.PI) * (arc.altitude - 1);
        const pt = project(lat, lon, alt);
        pts.push(pt);
        if (pt.z > -radius * 0.15) visibleCount++;
      }

      if (visibleCount < 10) return;

      // Vẽ đường cung chính
      ctx.beginPath();
      pts.forEach((pt, idx) => {
        if (idx === 0) ctx.moveTo(pt.x, pt.y);
        else ctx.lineTo(pt.x, pt.y);
      });

      if (light) {
        ctx.strokeStyle = 'rgba(71, 85, 105, 0.36)';
        ctx.lineWidth = 1.15;
        ctx.shadowBlur = 0;
      } else {
        ctx.strokeStyle = 'rgba(56, 189, 248, 0.52)';
        ctx.lineWidth = 1.4;
        ctx.shadowColor = '#0ea5e9';
        ctx.shadowBlur = 12;
      }
      ctx.stroke();

      // Vẽ tia sáng chạy dọc đường cung
      const headIdx = Math.floor(arc.progress * steps);
      const tailLen = 10;
      const startIdx = Math.max(0, headIdx - tailLen);

      if (headIdx > startIdx) {
        ctx.beginPath();
        for (let k = startIdx; k <= headIdx; k++) {
          if (k === startIdx) ctx.moveTo(pts[k].x, pts[k].y);
          else ctx.lineTo(pts[k].x, pts[k].y);
        }
        ctx.strokeStyle = light ? '#f97316' : '#e0f2fe';
        ctx.lineWidth = light ? 1.8 : 2.2;
        ctx.shadowColor = light ? '#f97316' : '#7dd3fc';
        ctx.shadowBlur = 14;
        ctx.stroke();

        // Điểm lóe sáng ở đầu tia
        const headPt = pts[headIdx];
        if (headPt && headPt.z > -radius * 0.1) {
          drawStarburst(headPt.x, headPt.y, light ? 2.2 : 2.6, light);
        }
      }
    });

    // Vẽ điểm lóe sáng cố định tại các Hub đang ở mặt trước
    hubs.forEach((h) => {
      const p = project(h.lat, h.lon, 1);
      if (p.z > radius * 0.12) {
        drawStarburst(p.x, p.y, light ? 2.4 : 3.2, light);
      }
    });

    ctx.restore();

    requestAnimationFrame(render);
  }

  function updateScrollMotion() {
    const scrollY = window.scrollY || window.pageYOffset;
    targetScrollRotation = scrollY * 0.0025;
    scrollOffset = Math.min(scrollY * 0.18, 95);
  }

  window.addEventListener('scroll', updateScrollMotion, { passive: true });
  window.addEventListener('resize', resize);
  resize();
  updateScrollMotion();
  scrollRotation = targetScrollRotation;
  requestAnimationFrame(render);
})();