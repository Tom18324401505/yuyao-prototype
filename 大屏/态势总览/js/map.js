/* 中央一张图：三维质感行政区、河网、工程点位、图层与视角联动 */
window.MapView = (() => {
  const D = window.DEMO;
  const VB = { x: 150, y: 25, w: 780, h: 930 };
  const C = { x: 540, y: 490 };

  let svg, viewport, measureLayer;
  const BASE = { s: 1.06, tx: -32.4, ty: -25.4 };
  // 卫星影像向外扩 50%：边界线外同样有影像，行政边界只作为业务轮廓。
  const SATELLITE = { x: -62.4, y: -360, w: 1204.8, h: 1700 };
  const SATELLITE_IMAGE = new URL('../assets/images/yuyao-satellite-context.jpg', document.currentScript.src).href;
  let state = { ...BASE };
  let angle = { bearing: 0, tilt: 0 };
  let view = 'city';
  let measureMode = false;
  let measurePts = [];
  let drag = null;
  let northPrefs = null;
  let locateTimer = 0;

  // 类型靠“外形 + 白色符号”区分，状态靠填充色区分。
  const TYPE_SHAPE = {
    reservoir: '<rect class="pin-body" x="-12" y="-12" width="24" height="24" rx="5.2"/>',
    gate: '<path class="pin-body" d="M0 -12.6 10.9 -6.3v12.6L0 12.6-10.9 6.3v-12.6z"/>',
    pump: '<circle class="pin-body" r="11.4"/>',
    hydro: '<path class="pin-body" d="M0-12.4 11.6 10.2H-11.6z"/>',
    section: '<path class="pin-body" d="M-11.8-8.4H11.8l1.6 8.4-1.6 8.4H-11.8l-1.6-8.4z"/>',
    tide: '<path class="pin-body" d="M0 -12.2 10.4 -8.2v5.8c0 5.4-4 9.5-10.4 12.6C-6.4 7.1-10.4 3-10.4-2.4v-5.8z"/>',
    rain: '<path class="pin-body" d="M0 12.2C-4.4 7-7.4 3.4-7.4 0a7.4 7.4 0 0 1 14.8 0c0 3.4-3 7-7.4 12.2z"/>',
    flow: '<path class="pin-body" d="M0 -12.2 12.2 0 0 12.2-12.2 0z"/>',
    video: '<circle class="pin-body" r="10"/>',
    drone: '<circle class="pin-body" r="10"/>',
    dock: '<path class="pin-body" d="M0-11 11-4.5v12.5H-11V-4.5z"/>',
    warehouse: '<path class="pin-body" d="M0-12 12-5v13H-12V-5z"/>',
    shelter: '<path class="pin-body" d="M0-12 11.2-5.2v13.2H-11.2V-5.2z"/>',
    keyobj: '<path class="pin-body" d="M0-12.4 11.2 8.4H-11.2z"/>'
  };
  const TYPE_GLYPH = {
    reservoir: 'glyph-reservoir', hydro: 'glyph-hydro', section: 'glyph-section', tide: 'glyph-tide',
    gate: 'glyph-gate', pump: 'glyph-pump', rain: 'glyph-rain', flow: 'glyph-flow',
    video: 'glyph-video', drone: 'glyph-drone', dock: 'glyph-drone',
    warehouse: 'glyph-warehouse', shelter: 'glyph-shelter', keyobj: 'glyph-keyobj'
  };
  const GLYPH_SIZE = {
    reservoir: 15, gate: 14.5, pump: 15, hydro: 14, section: 14, tide: 15,
    rain: 15, flow: 15, video: 12.5, drone: 12.5, dock: 14,
    warehouse: 14, shelter: 14, keyobj: 14
  };

  const TYPE_NAME = {
    reservoir: '水库工程', hydro: '水位站', section: '重要断面', tide: '潮位站',
    gate: '拦河闸坝', pump: '泵站', rain: '雨量站', flow: '流量站',
    video: '视频监控', drone: '无人机', dock: '无人机机场',
    warehouse: '物资仓库', shelter: '避灾点', keyobj: '重点防汛对象'
  };

  const RAIN_REF = new Date('2026-11-18T20:00').getTime();
  let rainWindow = { from: new Date('2026-11-17T08:00').getTime(), to: RAIN_REF };

  function rainHourly(o) {
    const h1 = Number(o.rain1) || 0;
    const h3 = Math.max(h1, Number(o.rain3) || 0);
    const h24 = Math.max(h3, Number(o.rain24) || Number(o.rain) || 0);
    const hours = new Array(24);
    const mid = (h3 - h1) / 2;
    const early = (h24 - h3) / 21;
    for (let i = 0; i < 21; i++) hours[i] = early;
    hours[21] = mid;
    hours[22] = mid;
    hours[23] = h1;
    return hours;
  }

  function rainLookback(o, hoursBack) {
    const hours = rainHourly(o);
    const from = rainWindow.from;
    const to = rainWindow.to;
    let sum = 0;
    for (let k = 0; k < hoursBack; k++) {
      const hourEnd = to - k * 36e5;
      const hourStart = hourEnd - 36e5;
      if (hourEnd <= from) continue;
      const age = Math.round((RAIN_REF - hourEnd) / 36e5);
      const idx = 23 - age;
      if (idx < 0 || idx > 23) continue;
      const overlap = Math.min(hourEnd, to) - Math.max(hourStart, from);
      if (overlap <= 0) continue;
      sum += hours[idx] * Math.min(1, overlap / 36e5);
    }
    return sum;
  }

  function rainStatus(o) {
    if ((o.status || '').includes('离线') || o.online === false) return 'offline';
    const h24 = rainLookback(o, 24);
    const h3 = rainLookback(o, 3);
    const h1 = rainLookback(o, 1);
    if (h24 > 100) return 'rain-red';
    if (h3 > 50) return 'rain-yellow';
    if (h1 > 30) return 'rain-blue';
    return 'offline';
  }

  function refreshRainPins() {
    if (!svg) return;
    svg.querySelectorAll('.pin[data-type="rain"]').forEach(g => {
      const o = findMapObject(g.dataset.id);
      if (!o) return;
      g.classList.remove('st-normal', 'st-warn', 'st-danger', 'st-info', 'st-offline', 'st-rain-blue', 'st-rain-yellow', 'st-rain-red');
      g.classList.add('st-' + rainStatus(o));
    });
  }

  function setRainWindow(from, to) {
    const a = new Date(from).getTime();
    const b = new Date(to).getTime();
    if (!Number.isFinite(a) || !Number.isFinite(b) || b <= a) return;
    rainWindow = { from: a, to: b };
    refreshRainPins();
  }

  function statusKey(o) {
    const s = o.status || '';
    if (o.type === 'reservoir') {
      if (s.includes('超设计')) return 'danger';
      if (s.includes('超汛限')) return 'warn';
      if (s.includes('离线')) return 'offline';
      return 'normal';
    }
    if (o.type === 'section') {
      if (s.includes('超保证')) return 'danger';
      if (s.includes('超警戒')) return 'warn';
      if (s.includes('离线')) return 'offline';
      return 'normal';
    }
    if (o.type === 'tide') {
      if (s.includes('离线')) return 'offline';
      if (s.includes('暂无')) return 'info';
      return 'normal';
    }
    if (o.type === 'gate') {
      if (s.includes('离线')) return 'offline';
      if (s.includes('关闸')) return 'info';
      return 'normal';
    }
    if (o.type === 'pump') {
      if (s.includes('离线')) return 'offline';
      if (s.includes('停运')) return 'info';
      return 'normal';
    }
    if (o.type === 'flow') {
      if (s.includes('离线')) return 'offline';
      if (s.includes('流量预警')) return 'danger';
      if (s.includes('水位预警') || s.includes('超')) return 'warn';
      return 'normal';
    }
    if (o.type === 'rain') return rainStatus(o);
    if (o.type === 'warehouse') {
      if (s.includes('紧张')) return 'warn';
      return 'normal';
    }
    if (o.type === 'shelter') return 'normal';
    if (o.type === 'keyobj') {
      if (s.includes('超保证') || s.includes('重点')) return 'danger';
      if (s.includes('超警戒') || s.includes('运行')) return 'warn';
      return 'info';
    }
    if (o.type === 'video' || o.type === 'dock') return s.includes('离线') ? 'offline' : 'normal';
    if (o.type === 'drone') {
      if (s.includes('离线') || s.includes('待命')) return 'offline';
      if (s.includes('飞行')) return 'warn';
      return 'normal';
    }
    return 'info';
  }

  function defs() {
    return `<defs>
      <radialGradient id="mapAmbient" cx="50%" cy="47%" r="52%">
        <stop offset="0" stop-color="rgba(30,160,186,.34)"/>
        <stop offset=".62" stop-color="rgba(10,72,94,.18)"/>
        <stop offset="1" stop-color="rgba(3,22,32,0)"/>
      </radialGradient>
      <linearGradient id="landTop" x1=".18" y1="0" x2=".82" y2="1">
        <stop offset="0" stop-color="#14627a"/>
        <stop offset=".38" stop-color="#0e5269"/>
        <stop offset=".72" stop-color="#093e53"/>
        <stop offset="1" stop-color="#062d3f"/>
      </linearGradient>
      <linearGradient id="landSide" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0" stop-color="#0a4a63"/>
        <stop offset="1" stop-color="#031c28"/>
      </linearGradient>
      <linearGradient id="riverMain" x1="0" y1="0" x2="1" y2="0">
        <stop offset="0" stop-color="#39d7e8"/>
        <stop offset=".55" stop-color="#7ffbf5"/>
        <stop offset="1" stop-color="#22bbcf"/>
      </linearGradient>
      <linearGradient id="pinGrad" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0" stop-color="#c9ffff"/><stop offset=".55" stop-color="#39cfe0"/><stop offset="1" stop-color="#0b5c78"/>
      </linearGradient>
      <linearGradient id="pinGradGold" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0" stop-color="#fff2c2"/><stop offset=".55" stop-color="#f8c247"/><stop offset="1" stop-color="#96690e"/>
      </linearGradient>
      <linearGradient id="pinGradBlue" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0" stop-color="#d5ecff"/><stop offset=".55" stop-color="#4b9dff"/><stop offset="1" stop-color="#123d7a"/>
      </linearGradient>
      <linearGradient id="pinGradGreen" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0" stop-color="#dcfff5"/><stop offset=".55" stop-color="#13f6bb"/><stop offset="1" stop-color="#0a6b58"/>
      </linearGradient>
      <linearGradient id="pinGradRed" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0" stop-color="#ffd9da"/><stop offset=".55" stop-color="#ff595c"/><stop offset="1" stop-color="#8c1f22"/>
      </linearGradient>
      <linearGradient id="pinGradGray" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0" stop-color="#d9e4e8"/><stop offset=".55" stop-color="#7d97a3"/><stop offset="1" stop-color="#3d4f57"/>
      </linearGradient>
      <radialGradient id="landLight" gradientUnits="userSpaceOnUse" cx="560" cy="380" r="340">
        <stop offset="0" stop-color="rgba(130,242,255,.20)"/>
        <stop offset=".55" stop-color="rgba(30,140,165,.07)"/>
        <stop offset="1" stop-color="rgba(2,30,42,0)"/>
      </radialGradient>
      <filter id="glowSoft" x="-30%" y="-30%" width="160%" height="160%">
        <feGaussianBlur stdDeviation="7" result="b"/>
        <feMerge><feMergeNode in="b"/><feMergeNode in="SourceGraphic"/></feMerge>
      </filter>
      <filter id="glowTight" x="-30%" y="-30%" width="160%" height="160%">
        <feGaussianBlur stdDeviation="2.4" result="b"/>
        <feMerge><feMergeNode in="b"/><feMergeNode in="SourceGraphic"/></feMerge>
      </filter>
      <clipPath id="clipYY"><path d="${window.GEO.boundary}"/></clipPath>
      <mask id="outsideYY" maskUnits="userSpaceOnUse" x="${SATELLITE.x}" y="${SATELLITE.y}" width="${SATELLITE.w}" height="${SATELLITE.h}">
        <rect x="${SATELLITE.x}" y="${SATELLITE.y}" width="${SATELLITE.w}" height="${SATELLITE.h}" fill="#fff"/>
        <path d="${window.GEO.boundary}" fill="#000"/>
      </mask>
      <linearGradient id="waterFill" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0" stop-color="#4fd8e8" stop-opacity=".55"/>
        <stop offset="1" stop-color="#0a4a66" stop-opacity=".82"/>
      </linearGradient>
      <pattern id="dotGrid" width="15" height="15" patternUnits="userSpaceOnUse">
        <circle cx="1" cy="1" r=".7" fill="rgba(127,251,245,.16)"/>
      </pattern>
      <pattern id="diagHatch" width="8" height="8" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
        <line x1="0" y1="0" x2="0" y2="8" stroke="rgba(248,194,71,.5)" stroke-width="2"/>
      </pattern>
      <marker id="arrowGold" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
        <path d="M0 0L10 5L0 10z" fill="rgba(248,194,71,.9)"/>
      </marker>
      <marker id="arrowCyan" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
        <path d="M0 0L10 5L0 10z" fill="rgba(127,251,245,.9)"/>
      </marker>
      <path id="yyShape" d="${window.GEO.boundary}"/>
      <radialGradient id="satFade" gradientUnits="userSpaceOnUse" cx="540" cy="490" r="760">
        <stop offset=".62" stop-color="#031620" stop-opacity="0"/>
        <stop offset=".85" stop-color="#031620" stop-opacity=".18"/>
        <stop offset="1" stop-color="#031620" stop-opacity=".55"/>
      </radialGradient>
      <!-- 界内分层设色（行政区 y≈65–915）：北部平原深青 → 中部丘陵绿 → 四明山黄橙；color 混合只换色相，明暗仍由晕渲决定。 -->
      <linearGradient id="simingRelief" gradientUnits="userSpaceOnUse" x1="0" y1="65" x2="0" y2="915">
        <stop offset="0%" stop-color="#0f4f55" stop-opacity=".92"/>
        <stop offset="34%" stop-color="#1b6a5c" stop-opacity=".88"/>
        <stop offset="52%" stop-color="#2a7645" stop-opacity=".84"/>
        <stop offset="72%" stop-color="#5a9636" stop-opacity=".86"/>
        <stop offset="86%" stop-color="#c9a632" stop-opacity=".9"/>
        <stop offset="100%" stop-color="#e2672a" stop-opacity=".92"/>
      </linearGradient>
      <!-- 北部平原压暗为深青，与界外蓝灰影像拉开。 -->
      <linearGradient id="lidPlainShade" gradientUnits="userSpaceOnUse" x1="0" y1="65" x2="0" y2="620">
        <stop offset="0%" stop-color="#3f767a" stop-opacity="1"/>
        <stop offset="45%" stop-color="#5f8f88" stop-opacity=".8"/>
        <stop offset="100%" stop-color="#ffffff" stop-opacity="0"/>
      </linearGradient>
      <!-- 山势阴影：以影像亮度为高程近似，西北向光源生成晕渲；arithmetic 合成保留原图亮度，只加明暗起伏。 -->
      <filter id="hillShade" x="0" y="0" width="100%" height="100%" color-interpolation-filters="sRGB">
        <feColorMatrix in="SourceGraphic" type="luminanceToAlpha" result="height"/>
        <feGaussianBlur in="height" stdDeviation="2.2" result="hs"/>
        <feDiffuseLighting in="hs" surfaceScale="15" diffuseConstant="1.1" lighting-color="#ffffff" result="light">
          <feDistantLight azimuth="315" elevation="32"/>
        </feDiffuseLighting>
        <feComponentTransfer in="light" result="lightAdj">
          <feFuncR type="linear" slope="1.5" intercept="-.22"/>
          <feFuncG type="linear" slope="1.5" intercept="-.22"/>
          <feFuncB type="linear" slope="1.5" intercept="-.22"/>
        </feComponentTransfer>
        <feComposite in="SourceGraphic" in2="lightAdj" operator="arithmetic" k1="1.12" k2=".16" k3="0" k4="0"/>
      </filter>
      <!-- 边界外：保留影像细节的自然蓝灰冷调，饱和度低于界内。 -->
      <filter id="satOutsideTone" x="-2%" y="-2%" width="104%" height="104%" color-interpolation-filters="sRGB">
        <feColorMatrix type="matrix" values="0.26 0.30 0.10 0 0
                                             0.24 0.40 0.16 0 0.02
                                             0.24 0.38 0.40 0 0.07
                                             0    0    0    1 0"/>
      </filter>
      <filter id="cloudBlur" x="-40%" y="-40%" width="180%" height="180%">
        <feGaussianBlur stdDeviation="24"/>
      </filter>
      <!-- 卫星影像统一使用深青蓝高对比冷色调。 -->
      <filter id="satTone" x="-2%" y="-2%" width="104%" height="104%" color-interpolation-filters="sRGB">
        <feColorMatrix type="matrix" values="0.38 0.16 0.12 0 -0.02
                                             0.16 0.62 0.24 0  0.01
                                             0.14 0.34 0.86 0  0.05
                                             0    0    0    1  0"/>
      </filter>
      <filter id="satCoastGlow" x="-40%" y="-40%" width="180%" height="180%" color-interpolation-filters="sRGB">
        <feGaussianBlur stdDeviation="5"/>
      </filter>
      <symbol id="glyph-reservoir" viewBox="0 0 24 24">
        <path d="M4 18.4h16M6.3 17l1.9-8h7.6l1.9 8M3.4 8.4c2-1.4 4-1.4 6 0s4 1.4 6 0"/>
      </symbol>
      <symbol id="glyph-gate" viewBox="0 0 24 24">
        <path d="M5.4 19V7.4L12 4l6.6 3.4V19M7.8 10.4h8.4M7.8 13.6h8.4M7.8 16.8h8.4M3.4 19h17.2"/>
      </symbol>
      <symbol id="glyph-pump" viewBox="0 0 24 24">
        <circle cx="12" cy="12" r="6.2"/>
        <path d="M12 9.6V5.2M13.7 13l3.8 2.2M10.3 13l-3.8 2.2"/>
      </symbol>
      <symbol id="glyph-hydro" viewBox="0 0 24 24">
        <path d="M9.8 4.6h4.4v13.6H9.8zM11.2 7.4h1.6M11.2 10.2h1.6M11.2 13h1.6M11.2 15.8h1.6"/>
      </symbol>
      <symbol id="glyph-section" viewBox="0 0 24 24">
        <path d="M3 5.5h4l3 12h4l3-12h4M7.5 11.5h9M9 15h6"/>
      </symbol>
      <symbol id="glyph-tide" viewBox="0 0 24 24">
        <path d="M3.2 14.6c2.4-1.8 4.8-1.8 7.2 0s4.8 1.8 7.2 0M4.4 19c2.2-1.5 4.4-1.5 6.6 0s4.4 1.5 6.4.1M12.2 11.6V4.2M9.4 7l2.8-2.8L15 7"/>
      </symbol>
      <symbol id="glyph-rain" viewBox="0 0 24 24">
        <path d="M7.2 13.6a3.5 3.5 0 0 1 .3-7 4.9 4.9 0 0 1 9.3 1.2 3.1 3.1 0 0 1-.4 5.8M8.6 16.8l-.9 2.6M12 16.8l-.9 2.6M15.4 16.8l-.9 2.6"/>
      </symbol>
      <symbol id="glyph-flow" viewBox="0 0 24 24">
        <path d="M4 12h11.6M12.4 8.4 16 12l-3.6 3.6M5 8.4h5.6M5 15.6h5.6"/>
      </symbol>
      <symbol id="glyph-warehouse" viewBox="0 0 24 24">
        <path d="M4 10.2 12 5l8 5.2V19H4zM9.2 19v-5.2h5.6V19"/>
      </symbol>
      <symbol id="glyph-shelter" viewBox="0 0 24 24">
        <path d="M4 11 12 4.5 20 11M6.2 10.2V19h11.6v-8.8M10 19v-4.2h4V19"/>
      </symbol>
      <symbol id="glyph-keyobj" viewBox="0 0 24 24">
        <path d="M12 3.6 21 19.4H3zM12 9.2v5"/>
      </symbol>
      <symbol id="glyph-video" viewBox="0 0 24 24">
        <rect x="3.6" y="6.6" width="11.2" height="10.8" rx="2"/>
        <path d="M14.8 10.6 20 7.8v8.4l-5.2-2.8"/>
      </symbol>
      <symbol id="glyph-drone" viewBox="0 0 24 24">
        <circle cx="6.2" cy="6.8" r="2.6"/><circle cx="17.8" cy="6.8" r="2.6"/>
        <circle cx="6.2" cy="17.2" r="2.6"/><circle cx="17.8" cy="17.2" r="2.6"/>
        <rect x="9.4" y="9.4" width="5.2" height="5.2" rx="1.6"/>
      </symbol>
    </defs>`;
  }

  function boundaryStack() {
    let depth = '';
    for (let i = 16; i >= 1; i--) {
      const t = i / 16;
      const fill = i > 10 ? '#031b26' : (i > 5 ? '#063a4f' : '#0b4b61');
      depth += `<use href="#yyShape" transform="translate(0 ${(i * 1.85).toFixed(1)})" fill="${fill}" opacity="${(0.55 + t * 0.45).toFixed(2)}"/>`;
    }
    return `
      <g id="mapExtrusion">
        <ellipse id="mapAmbientEllipse" cx="540" cy="520" rx="430" ry="430" fill="url(#mapAmbient)"/>
        <g mask="url(#outsideYY)">
          <use href="#yyShape" transform="translate(0 34)" fill="rgba(18,241,232,.24)" filter="url(#glowSoft)"/>
          <g>${depth}</g>
        </g>
      </g>
      <use id="landSurface" href="#yyShape" fill="url(#landTop)" stroke="#7ffbf5" stroke-width="1.8" filter="url(#glowTight)"/>
      <use id="landHighlight" href="#yyShape" fill="none" stroke="rgba(255,255,255,.42)" stroke-width=".7" transform="translate(-1.4 -1.4)" opacity=".7"/>`;
  }

  /* 3D 卫星顶面：影像裁到行政区，盖在抬升体之上，侧壁仍用挤压层。 */
  function satelliteLid() {
    const b = window.GEO.boundary;
    const { x, y, w, h } = SATELLITE;
    let sides = '';
    for (let i = 6; i >= 1; i--) {
      const fill = i > 3 ? '#031c28' : '#0a4a5e';
      sides += `<use href="#yyShape" transform="translate(0 ${(i * 1.1).toFixed(1)})" fill="${fill}" opacity=".92"/>`;
    }
    return `<g id="satLid">
      <g class="sat-lid-sides">
        <use href="#yyShape" transform="translate(0 9)" fill="rgba(0,8,14,.55)" filter="url(#glowSoft)"/>
        ${sides}
      </g>
      <g clip-path="url(#clipYY)">
        <image href="${SATELLITE_IMAGE}" x="${x}" y="${y}" width="${w}" height="${h}" preserveAspectRatio="none" filter="url(#satTone)"/>
        <rect x="${x}" y="${y}" width="${w}" height="${h}" fill="url(#lidPlainShade)" style="mix-blend-mode:multiply"/>
        <rect x="${x}" y="${y}" width="${w}" height="${h}" fill="url(#simingRelief)" style="mix-blend-mode:color"/>
      </g>
      <path d="${b}" fill="none" stroke="rgba(0,10,16,.3)" stroke-width="10" clip-path="url(#clipYY)" filter="url(#satCoastGlow)" pointer-events="none"/>
      <g fill="none" stroke-linejoin="round" pointer-events="none">
        <path d="${b}" stroke="rgba(44,226,240,.4)" stroke-width="4" filter="url(#satCoastGlow)"/>
        <path d="${b}" stroke="rgba(104,241,248,.85)" stroke-width="1.4"/>
        <path d="${b}" stroke="rgba(226,255,255,.96)" stroke-width=".65"/>
      </g>
    </g>`;
  }

  /* 卫星底图风格化：行政边界外加深蒙层，界内保留完整地形的明暗与纹理；
     边线采用细亮青白主线与独立柔光，避免粗光带淹没地形。 */
  function satelliteLayer() {
    const b = window.GEO.boundary;
    const cx = 535, cy = 515;
    return `<g id="satelliteLayer">
      <image id="satelliteBase" href="${SATELLITE_IMAGE}" x="${SATELLITE.x}" y="${SATELLITE.y}" width="${SATELLITE.w}" height="${SATELLITE.h}" preserveAspectRatio="none" filter="url(#satOutsideTone)"/>
      <g mask="url(#outsideYY)">
        <rect id="satelliteOutside" x="${SATELLITE.x}" y="${SATELLITE.y}" width="${SATELLITE.w}" height="${SATELLITE.h}" fill="#04182a" opacity=".34"/>
        <rect id="satelliteFade" x="${SATELLITE.x}" y="${SATELLITE.y}" width="${SATELLITE.w}" height="${SATELLITE.h}" fill="url(#satFade)"/>
      </g>
      <g id="satRadarHalo" transform="translate(${cx} ${cy})" fill="none" pointer-events="none">
        <circle r="348" stroke="rgba(127,251,245,.26)" stroke-width="1"/>
        <circle r="348" stroke="rgba(127,251,245,.45)" stroke-width="2.5" stroke-dasharray="2 36"/>
        <circle r="262" stroke="rgba(148,248,255,.52)" stroke-width="3.2" stroke-dasharray="180 48 90 52 140 60"/>
        <g stroke="rgba(179,255,255,.78)" stroke-width="4.2" stroke-linecap="round">
          <line x1="-290" y1="-98" x2="-268" y2="-90"/>
          <line x1="268" y1="90" x2="290" y2="98"/>
          <line x1="-102" y1="268" x2="-94" y2="290"/>
          <line x1="94" y1="-290" x2="102" y2="-268"/>
        </g>
      </g>
      <g id="satClouds" fill="rgba(225,244,255,.26)" filter="url(#cloudBlur)" pointer-events="none">
        <g transform="translate(835 160)">
          <ellipse cx="0" cy="0" rx="105" ry="44"/><ellipse cx="52" cy="22" rx="74" ry="34"/><ellipse cx="-48" cy="18" rx="60" ry="28"/>
        </g>
        <g transform="translate(790 660)">
          <ellipse cx="0" cy="0" rx="88" ry="38"/><ellipse cx="42" cy="26" rx="68" ry="32"/><ellipse cx="-34" cy="20" rx="54" ry="26"/>
        </g>
        <g transform="translate(185 835)">
          <ellipse cx="0" cy="0" rx="130" ry="48"/><ellipse cx="64" cy="-16" rx="84" ry="34"/>
        </g>
      </g>
      <g id="satCoast" fill="none" stroke-linejoin="round" pointer-events="none">
        <path d="${b}" stroke="rgba(44,226,240,.62)" stroke-width="5" filter="url(#satCoastGlow)"/>
        <path d="${b}" stroke="rgba(104,241,248,.92)" stroke-width="1.8"/>
        <path d="${b}" stroke="rgba(226,255,255,.96)" stroke-width=".65"/>
      </g>
    </g>`;
  }

  /* 乡镇、河区叠在市界内。河区填色在下，乡镇界线在上。 */
  function zoneLayers(G) {
    const Z = window.ZONES;
    if (!Z) return '';
    const basinColor = {
      '西上河区': '#f8c247',
      '姚西北河区': '#7ffbf5',
      '上姚江': '#13f6bb',
      '下姚江': '#3ad7ff',
      '四明山区': '#ff9d38'
    };
    const known = new Set((G.townLabels || []).map(t => t.name));
    const basinNudge = { '四明山区': [400, 808] };
    const hequ = Z.basins.map(b => {
      const towns = Z.towns.filter(t => t.basin === b.name);
      const c = basinColor[b.name] || '#7ffbf5';
      const fills = towns.map(t =>
        `<path d="${t.d}" fill="${c}" fill-opacity=".18" stroke="${c}" stroke-opacity=".28" stroke-width="1"/>`
      ).join('');
      const at = basinNudge[b.name] || [b.x, b.y];
      return `${fills}<text class="map-label zone-label" x="${at[0]}" y="${at[1]}" text-anchor="middle">${b.name}</text>`;
    }).join('');
    const xiang = Z.towns.map(t => {
      const label = known.has(t.name) ? '' : `<text class="town-label" x="${t.x}" y="${t.y}" text-anchor="middle">${t.name}</text>`;
      return `<path d="${t.d}" fill="none" stroke="rgba(198,252,255,.82)" stroke-width="1.25"/>${label}`;
    }).join('');
    return `<g id="ly-hequ" style="display:none">${hequ}</g><g id="ly-xiangzhen" style="display:none">${xiang}</g>`;
  }

  function innerGeography() {
    const G = window.GEO;
    const waterGlow = G.water.map(w => `<path d="${w.d}" fill="none" stroke="rgba(90,236,255,.55)" stroke-width="6" filter="url(#glowSoft)"/>`).join('');
    /* 水网优先用已换算的 OSM 河道/运河；没有这份数据时退回精简水系。北排江段不画。 */
    const osm = window.WATERWAYS;
    const drawn = osm && osm.length
      ? osm.map(w => ({ d: w.d, rank: w.n === '姚江' ? 3 : (w.k === 'river' ? 2 : 1) }))
          .concat((G.rivers || []).filter(r => r.name === '临泗江').map(r => ({ d: r.d, rank: 2 })))
      : (G.rivers || []).map(r => ({ d: r.d, rank: r.w >= 6 ? 3 : (r.w >= 3.2 ? 2 : 1) }));
    const riverTier = r => r.rank >= 3
      ? { width: 3.6, color: '#7EFBFF' }
      : (r.rank === 2 ? { width: 2.15, color: '#3AD7FF' } : { width: 1.25, color: '#2EC4F5' });
    const riverGlow = drawn.filter(r => r.rank >= 2)
      .map(r => `<path d="${r.d}" stroke="rgba(58,215,255,.28)" stroke-width="${r.rank >= 3 ? 10 : 6}" fill="none" stroke-linecap="round" filter="url(#glowSoft)"/>`).join('');
    const riverCasing = drawn.map(r => `<path d="${r.d}" stroke="rgba(0,22,32,.42)" stroke-width="${(riverTier(r).width + 1.4).toFixed(1)}" fill="none" stroke-linecap="round" stroke-linejoin="round"/>`).join('');
    const riverPaths = drawn.map(r => {
      const t = riverTier(r);
      return `<path d="${r.d}" stroke="${t.color}" stroke-width="${t.width}" fill="none" stroke-linecap="round" stroke-linejoin="round"/>`;
    }).join('');
    const waterPaths = G.water.map(w => `<path d="${w.d}"/>`).join('');
    const roadPaths = G.roads.map(d => `<path d="${d}"/>`).join('');
    const damPaths = G.dams.map(d => `<path d="${d}"/>`).join('');
    return `<g clip-path="url(#clipYY)">
      <rect id="baseDotGrid" x="${VB.x}" y="${VB.y}" width="${VB.w}" height="${VB.h}" fill="url(#dotGrid)" opacity=".5"/>
      <rect id="landLightOverlay" x="${VB.x}" y="${VB.y}" width="${VB.w}" height="${VB.h}" fill="url(#landLight)"/>
      <g id="ly-quhua" style="display:none">
        <path d="${G.boundary}" fill="rgba(34,187,207,.10)" stroke="rgba(127,251,245,.45)" stroke-width="2" stroke-dasharray="8 6"/>
        <text class="map-label" x="330" y="620" style="letter-spacing:2px">姚江分区</text>
      </g>
      ${zoneLayers(G)}
      <g id="ly-water-glow">${waterGlow}</g>
      <g id="ly-water" fill="#2AD4F5" stroke="#8AF6FF" stroke-width="1.1">${waterPaths}</g>
      <g id="ly-shuiwang" fill="none" stroke-linecap="round">${riverGlow}${riverCasing}${riverPaths}</g>
      <g id="ly-luwang" style="display:none" fill="none" stroke="rgba(127,251,245,.22)" stroke-width="1.1">${roadPaths}</g>
      <g id="ly-difang" style="display:none" fill="none" stroke="rgba(255,157,56,.8)" stroke-width="2" stroke-dasharray="8 5">${damPaths}</g>
      <g opacity=".9">
        ${G.riverLabels.map(l => `<text class="river-label ${l.strong ? 'is-strong' : ''}" x="${l.x}" y="${l.y}">${l.name}</text>`).join('')}
        ${G.townLabels.map(t => `<text class="town-label" x="${t.x}" y="${t.y}">${t.name}</text>`).join('')}
        <text class="map-label" x="380" y="820" text-anchor="middle">南部山区</text>
        <text class="map-label" x="560" y="330" text-anchor="middle">平原河网区</text>
      </g>
      <g id="ly-isoline" style="display:none" fill="none" stroke="rgba(127,251,245,.28)" stroke-width="1" stroke-dasharray="3 4">
        <path d="M320 700 Q420 650 520 690 T720 650"/>
        <path d="M340 750 Q440 700 540 740 T740 700"/>
        <path d="M380 800 Q480 750 580 790 T760 750"/>
      </g>
      <g id="ly-cloud" style="display:none">
        <ellipse cx="380" cy="600" rx="150" ry="70" fill="rgba(210,240,255,.10)"/>
        <ellipse cx="470" cy="640" rx="120" ry="58" fill="rgba(210,240,255,.08)"/>
        <ellipse cx="300" cy="540" rx="100" ry="48" fill="rgba(210,240,255,.07)"/>
      </g>
      <g id="ly-radar" style="display:none" fill="none">
        <circle cx="534" cy="442" r="70" stroke="rgba(127,251,245,.35)" stroke-width="1"/>
        <circle cx="534" cy="442" r="120" stroke="rgba(127,251,245,.24)" stroke-width="1" stroke-dasharray="4 6"/>
        <circle cx="534" cy="442" r="170" stroke="rgba(127,251,245,.16)" stroke-width="1" stroke-dasharray="2 8"/>
        <path d="M534 442 L654 362 A170 170 0 0 1 664 432 Z" fill="rgba(19,246,187,.12)" stroke="none"/>
      </g>
    </g>
    <text class="map-label" x="520" y="104" text-anchor="middle" opacity=".85">杭 州 湾</text>`;
  }

  function chainNode(n, kind, full) {
    const isC02 = kind === 'c02';
    const label = n.short || n.name;
    const anchor = full && n.fullAnchor ? n.fullAnchor : n.anchor;
    const dx = full && n.fullDx !== undefined ? n.fullDx : n.dx;
    const dy = full && n.fullDy !== undefined ? n.fullDy : n.dy;
    const color = isC02 ? 'rgba(198,252,255,.96)' : 'rgba(255,236,190,.96)';
    const p = (window.GEO?.positions?.[n.id]) || n;
    return `<g class="chain-node ${n.key ? '' : 'is-minor'}" transform="translate(${p.x} ${p.y})">
      <title>${n.name}</title>
      <text class="${full && !n.key ? 'cn-minor' : ''}" x="${dx}" y="${dy}" text-anchor="${anchor}" fill="${color}" font-size="9"
        stroke="rgba(2,18,26,.88)" stroke-width="2.6" paint-order="stroke">${label}</text>
    </g>`;
  }

  function stationNode(o) {
    const label = o.label ? `<text x="${o.dx}" y="${o.dy}" text-anchor="${o.anchor}" fill="rgba(255,236,190,.9)" font-size="8.4"
          stroke="rgba(2,18,26,.88)" stroke-width="2.2" paint-order="stroke">${o.name}</text>` : '';
    const p = (window.GEO?.stationPositions?.[o.name]) || o;
    return `<g transform="translate(${p.x} ${p.y})">
      <title>${o.name} 沿程监测站</title>
      ${label}
    </g>`;
  }

  /* 北排示意站名已去掉，闸站、泵站由各自图层控制 */
  function chainLayer() {
    return '';
  }

  function northGroup() {
    return `<g id="gNorth" style="display:none">${chainLayer(true)}</g>`;
  }

  function northContext() {
    return `<g id="gNorthContext">${chainLayer(false)}</g>`;
  }

  // 断面使用自己的符号坐标；站点优先取地理点位。点位一律收进行政边界，并留出图标半径。
  let boundaryPoly = null;
  function boundaryPoints() {
    if (boundaryPoly) return boundaryPoly;
    const nums = [...String(window.GEO?.boundary || '').matchAll(/-?\d+(?:\.\d+)?/g)].map(m => +m[0]);
    boundaryPoly = [];
    for (let i = 0; i < nums.length; i += 2) boundaryPoly.push([nums[i], nums[i + 1]]);
    return boundaryPoly;
  }
  function pointInside(x, y, poly) {
    let c = false;
    for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
      const [xi, yi] = poly[i];
      const [xj, yj] = poly[j];
      if (((yi > y) !== (yj > y)) && (x < ((xj - xi) * (y - yi)) / ((yj - yi) || 1e-9) + xi)) c = !c;
    }
    return c;
  }
  function containPoint(x, y, margin = 16) {
    const poly = boundaryPoints();
    if (poly.length < 3 || !Number.isFinite(x) || !Number.isFinite(y)) return { x, y };
    const cx = poly.reduce((s, p) => s + p[0], 0) / poly.length;
    const cy = poly.reduce((s, p) => s + p[1], 0) / poly.length;
    const edge = (px, py) => {
      let best = Infinity;
      let qx = px;
      let qy = py;
      for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
        const [x1, y1] = poly[j];
        const [x2, y2] = poly[i];
        const dx = x2 - x1;
        const dy = y2 - y1;
        const l2 = dx * dx + dy * dy || 1;
        let t = ((px - x1) * dx + (py - y1) * dy) / l2;
        t = Math.max(0, Math.min(1, t));
        const ex = x1 + t * dx;
        const ey = y1 + t * dy;
        const d = Math.hypot(px - ex, py - ey);
        if (d < best) { best = d; qx = ex; qy = ey; }
      }
      return { best, qx, qy };
    };
    let pt;
    if (pointInside(x, y, poly)) {
      const { best, qx, qy } = edge(x, y);
      if (best >= margin) return { x, y };
      const vx = x - qx;
      const vy = y - qy;
      const len = Math.hypot(vx, vy) || 1;
      pt = { x: +(x + (vx / len) * (margin - best)).toFixed(1), y: +(y + (vy / len) * (margin - best)).toFixed(1) };
    } else {
      let lo = 0;
      let hi = 1;
      for (let k = 0; k < 24; k++) {
        const mid = (lo + hi) / 2;
        if (pointInside(x + (cx - x) * mid, y + (cy - y) * mid, poly)) hi = mid;
        else lo = mid;
      }
      const ix = x + (cx - x) * hi;
      const iy = y + (cy - y) * hi;
      const vx = cx - ix;
      const vy = cy - iy;
      const len = Math.hypot(vx, vy) || 1;
      pt = { x: +(ix + (vx / len) * margin).toFixed(1), y: +(iy + (vy / len) * margin).toFixed(1) };
    }
    // 贴着另一侧边界时，沿向心方向再收一截，保证图标半径不压出界线。
    for (let i = 0; i < 24; i++) {
      if (!pointInside(pt.x, pt.y, poly)) break;
      const { best } = edge(pt.x, pt.y);
      if (best >= margin) return pt;
      const vx = cx - pt.x;
      const vy = cy - pt.y;
      const len = Math.hypot(vx, vy) || 1;
      const step = Math.min(8, margin - best + 1);
      const nx = +(pt.x + (vx / len) * step).toFixed(1);
      const ny = +(pt.y + (vy / len) * step).toFixed(1);
      if (!pointInside(nx, ny, poly)) return pt;
      pt = { x: nx, y: ny };
    }
    return pt;
  }
  const pinPos = o => {
    const p = o.layer === 'ly-section' ? o : (window.GEO?.positions?.[o.geoKey || o.id] || o);
    return containPoint(Number(p.x), Number(p.y));
  };

  /* 断面标签卡：沿用四预推演大屏的紧凑卡片，实况显示当前水位，预报显示峰值 */
  let secScenario = null;
  const SEC_TAG_OFF = {
    zhangting: { dx: 44, dy: -40 },
    shushan: { dx: 0, dy: -46 },
    chengqu: { dx: -58, dy: -40 },
    xihenghe: { dx: -52, dy: 38 },
    yaojiangzha: { dx: 52, dy: 38 },
    linhaipu: { dx: 46, dy: -36 }
  };
  function secTagState(sec) {
    const scn = secScenario ? (D.scenarios || []).find(s => s.id === secScenario) : null;
    if (scn) {
      const hasMapped = scn.sectionPeaks && scn.sectionPeaks[sec.id] != null;
      const peak = hasMapped ? Number(scn.sectionPeaks[sec.id]) : (sec.peak + (scn.peakAdj || 0));
      const lim = scn.sectionLimits && scn.sectionLimits[sec.id];
      const warn = lim ? lim.warn : sec.warn;
      const guar = lim ? lim.guar : sec.guar;
      return { label: '预报峰值', value: peak, cls: peak >= guar ? 'is-guar' : (peak >= warn ? 'is-warn' : 'is-normal') };
    }
    return {
      label: '当前水位',
      value: sec.level,
      cls: sec.level >= sec.guar ? 'is-guar' : (sec.level >= sec.warn ? 'is-warn' : 'is-normal')
    };
  }
  function secTag(o) {
    const v = secTagState(o);
    const off = SEC_TAG_OFF[o.id] || { dx: 0, dy: -38 };
    return `<g class="sec-tag ${v.cls}" data-sec="${o.id}">
      <line class="tag-lead" x1="0" y1="0" x2="${off.dx}" y2="${off.dy}"/>
      <circle class="tag-dot" r="2.4"/>
      <g class="tag-box" transform="translate(${off.dx} ${off.dy})">
        <rect class="tag-bg" x="-52" y="-30" width="104" height="30" rx="3"/>
        <rect class="tag-strip" x="-52" y="-30" width="104" height="2.6"/>
        <text class="t-name" x="-44" y="-17">${o.short || o.name}</text>
        <text class="t-mode" x="-44" y="-6">${v.label}</text>
        <text class="t-val" x="44" y="-6" text-anchor="end">${v.value.toFixed(2)}<tspan class="t-unit"> m</tspan></text>
      </g>
    </g>`;
  }
  function updateSecTags() {
    if (!svg) return;
    svg.querySelectorAll('.sec-tag').forEach(g => {
      const sec = (D.sections || []).find(s => s.id === g.dataset.sec);
      if (!sec) return;
      const v = secTagState(sec);
      g.setAttribute('class', `sec-tag ${v.cls}`);
      const mode = g.querySelector('.t-mode');
      if (mode) mode.textContent = v.label;
      const val = g.querySelector('.t-val');
      if (val) val.innerHTML = `${v.value.toFixed(2)}<tspan class="t-unit"> m</tspan>`;
    });
  }
  function setScenario(id) {
    secScenario = id || null;
    updateSecTags();
    applyTaskLayers(secScenario);
    refreshTaskPins();
  }

  const TASK_LAYERS = ['ly-reservoir', 'ly-hydro'];
  let layerSnapshot = null;

  function applyTaskLayers(id) {
    const inputs = [...document.querySelectorAll('#popLayers input[data-layer]')];
    const labelChk = document.getElementById('chkPinLabels');
    if (!inputs.length) return;
    if (id) {
      if (!layerSnapshot) {
        layerSnapshot = {
          layers: inputs.map(i => ({ id: i.dataset.layer, on: i.checked })),
          labels: labelChk ? labelChk.checked : false
        };
      }
      inputs.forEach(i => presetLayer(i.dataset.layer, TASK_LAYERS.includes(i.dataset.layer)));
      if (labelChk && !labelChk.checked) {
        labelChk.checked = true;
        labelChk.dispatchEvent(new Event('change', { bubbles: true }));
      }
      return;
    }
    if (!layerSnapshot) return;
    layerSnapshot.layers.forEach(s => presetLayer(s.id, s.on));
    if (labelChk && labelChk.checked !== layerSnapshot.labels) {
      labelChk.checked = layerSnapshot.labels;
      labelChk.dispatchEvent(new Event('change', { bubbles: true }));
    }
    layerSnapshot = null;
  }

  function findMapObject(id) {
    return D.mapObjects.find(m => m.id === id)
      || (D.stations || []).find(m => m.id === id)
      || (D.sections || []).find(m => m.id === id);
  }

  let playHour = 0;
  let playing = false;

  function isReservoir(o) {
    return o.layer === 'ly-reservoir' || o.type === 'reservoir';
  }

  function isHydro(o) {
    return o.layer === 'ly-hydro' || o.type === 'hydro';
  }

  function peakHourOf(id) {
    const s = String(id || '');
    let n = 0;
    for (let i = 0; i < s.length; i++) n = (n + s.charCodeAt(i) * (i + 1)) % 97;
    return 14 + (n % 22);
  }

  /* 从当前水位涨到过程最高水位，过峰后再回落，和纵剖面同一条过程线 */
  function levelAt(now, peak, hour, peakHour) {
    const delta = peak - now;
    const ph = peakHour || 24;
    if (hour <= 0) return +Number(now).toFixed(2);
    const span = Math.max(1, 72 - ph);
    const factor = hour <= ph ? hour / ph : Math.max(0.2, 1 - ((hour - ph) / span) * 0.8);
    return +(Number(now) + delta * factor).toFixed(2);
  }

  function waterState(o, value) {
    if (isReservoir(o)) {
      const r = (D.reservoirs || []).find(x => x.id === o.id);
      if (r && value >= r.design) return 'danger';
      if (r && value >= r.flood) return 'warn';
      return 'normal';
    }
    const sec = (D.sections || []).find(s => s.id === o.section || (s.stationIds || []).includes(o.id));
    if (sec && value >= sec.guar) return 'danger';
    if (sec && value >= sec.warn) return 'warn';
    return 'normal';
  }

  /* 未播放时给出过程最高水位；播放或拖动时间后改为该时刻的预报水位 */
  function forecastPin(o) {
    if (!secScenario || !o || (!isReservoir(o) && !isHydro(o))) return null;
    const scn = (D.scenarios || []).find(s => s.id === secScenario);
    if (!scn) return null;
    let now;
    let peak;
    let customLimits = null;
    let customPeakState = null;
    if (isReservoir(o)) {
      const r = (D.reservoirs || []).find(x => x.id === o.id);
      if (scn.reservoirPeaks && scn.reservoirPeaks[o.id] != null) {
        peak = Number(scn.reservoirPeaks[o.id]);
        now = (scn.reservoirStarts && scn.reservoirStarts[o.id] != null) ? Number(scn.reservoirStarts[o.id]) : peak;
        customLimits = (scn.reservoirLimits && scn.reservoirLimits[o.id]) || null;
        customPeakState = (scn.reservoirStates && scn.reservoirStates[o.id]) || null;
      } else {
        now = r ? r.level : parseFloat(o.value);
        peak = +(now + (scn.rise || 0)).toFixed(2);
      }
    } else {
      const sec = (D.sections || []).find(s => s.id === o.section || (s.stationIds || []).includes(o.id));
      const secId = sec ? sec.id : null;
      if (secId && scn.sectionPeaks && scn.sectionPeaks[secId] != null) {
        peak = Number(scn.sectionPeaks[secId]);
        now = (scn.sectionStarts && scn.sectionStarts[secId] != null) ? Number(scn.sectionStarts[secId]) : peak;
        customLimits = (scn.sectionLimits && scn.sectionLimits[secId]) || null;
        customPeakState = (scn.sectionStates && scn.sectionStates[secId]) || null;
      } else {
        now = Number(o.level);
        if (!Number.isFinite(now)) now = parseFloat(o.value);
        peak = +((sec ? sec.peak : now) + (scn.peakAdj || 0)).toFixed(2);
      }
    }
    const live = playing || playHour > 0;
    const value = live ? levelAt(now, peak, playHour, peakHourOf(o.id)) : peak;
    const known = Number.isFinite(value);
    let state = 'offline';
    if (known) {
      if (!live && customPeakState) state = customPeakState;
      else if (customLimits && isReservoir(o)) state = value >= customLimits.design ? 'danger' : (value >= customLimits.flood ? 'warn' : 'normal');
      else if (customLimits && !isReservoir(o)) state = value >= customLimits.guar ? 'danger' : (value >= customLimits.warn ? 'warn' : 'normal');
      else state = waterState(o, value);
    }
    return {
      name: o.name,
      label: live ? '预报水位' : '最高水位',
      text: known ? `${value.toFixed(2)}m` : '--m',
      state,
      kind: isReservoir(o) ? 'res' : 'hydro'
    };
  }

  function forecastCard(fc) {
    const boxW = Math.max(148, fc.name.length * 13 + 20);
    const boxH = 46;
    return `<g class="pin-label-wrap is-fc-card">
      <g class="pin-label" transform="translate(${-boxW / 2} ${-16 - boxH})">
        <rect class="fc-bg" width="${boxW}" height="${boxH}" rx="2"/>
        <rect class="fc-bar" width="${boxW}" height="3"/>
        <text class="fc-name" x="8" y="22">${fc.name}</text>
        <text class="fc-line" x="8" y="38"><tspan class="fc-k">${fc.label}：</tspan><tspan class="fc-v">${fc.text}</tspan></text>
      </g>
    </g>`;
  }

  function itemLinesOf(o) {
    const items = o.items || [];
    if (items.length) {
      return [
        items.includes('level') ? `水位 <tspan class="lv">${o.level.toFixed(2)} m</tspan>` : '',
        items.includes('flow') ? `流量 <tspan class="lv">${o.flow} m³/s</tspan>` : '',
        items.includes('rain') ? `雨量 <tspan class="lv">${o.rain.toFixed(1)} mm</tspan>` : ''
      ].filter(Boolean);
    }
    const k = o.type === 'reservoir' ? '水位'
      : (o.type === 'tide' ? '潮位'
        : ((o.type === 'pump' || o.type === 'flow') ? '流量'
          : (o.type === 'rain' ? '雨量'
            : (o.type === 'warehouse' ? '库存'
              : (o.type === 'shelter' ? '在册' : (o.type === 'keyobj' ? '等级' : '水位'))))));
    return [`${k} <tspan class="lv">${o.value} ${o.unit}</tspan>`];
  }

  function labelWrap(o) {
    const visualType = o.layer === 'ly-hydro' ? 'hydro' : o.type;
    if (visualType === 'section') return '';
    const fc = forecastPin(o);
    if (fc) return forecastCard(fc);
    const itemLines = itemLinesOf(o);
    const boxW = Math.max(96, o.name.length * 12 + 16);
    const boxH = 14 + itemLines.length * 12;
    return `<g class="pin-label-wrap">
      <line class="pin-tick" x1="0" y1="-17" x2="0" y2="-26"/>
      <g class="pin-label" transform="translate(${-boxW / 2} ${-27 - boxH})">
        <rect width="${boxW}" height="${boxH}" rx="2.5"/>
        <text x="7" y="12">${o.name}</text>
        ${itemLines.map((l, i) => `<text x="7" y="${24 + i * 12}">${l}</text>`).join('')}
      </g>
    </g>`;
  }

  function refreshTaskPins() {
    if (!svg) return;
    svg.querySelectorAll('.pin').forEach(g => {
      const o = findMapObject(g.dataset.id);
      if (!o) return;
      const water = o.layer === 'ly-reservoir' || o.type === 'reservoir' || o.layer === 'ly-hydro' || o.type === 'hydro';
      if (!water) return;
      const fc = forecastPin(o);
      g.classList.remove('is-fc', 'fc-res', 'fc-hydro', 'st-normal', 'st-warn', 'st-danger', 'st-info', 'st-offline');
      if (fc) {
        g.classList.add('is-fc', fc.kind === 'res' ? 'fc-res' : 'fc-hydro', 'st-' + fc.state);
        const card = g.querySelector('.pin-label-wrap.is-fc-card');
        const nameEl = card && card.querySelector('.fc-name');
        if (card && nameEl) {
          nameEl.textContent = fc.name;
          const key = card.querySelector('.fc-k');
          const val = card.querySelector('.fc-v');
          if (key) key.textContent = `${fc.label}：`;
          if (val) val.textContent = fc.text;
        } else {
          const wrap = g.querySelector('.pin-label-wrap');
          if (wrap) wrap.outerHTML = forecastCard(fc);
        }
        return;
      }
      g.classList.add('st-' + statusKey(o));
      const wrap = g.querySelector('.pin-label-wrap');
      if (wrap) wrap.outerHTML = labelWrap(o);
    });
  }

  function setPlay(hour, isPlaying) {
    playHour = Number(hour) || 0;
    playing = Boolean(isPlaying);
    if (secScenario) refreshTaskPins();
  }

  function pin(o, from) {
    const visualType = o.layer === 'ly-hydro' ? 'hydro' : o.type;
    const glyph = TYPE_GLYPH[visualType] || 'glyph-section';
    const size = GLYPH_SIZE[visualType] || 14;
    const half = size / 2;
    const label = labelWrap(o);
    const pulse = o.cls === 'alert' ? `<circle class="pulse" r="${visualType === 'section' ? 10 : 16}"/>` : '';
    const p = pinPos(o);
    const linkFrom = from ? pinPos(from) : null;
    const st = statusKey(o);
    return `<g class="pin type-${visualType} st-${st} ${o.cls === 'alert' ? 'is-alert' : ''}"
        data-id="${o.id}" data-type="${o.type}" transform="translate(${p.x} ${p.y})" role="button" tabindex="0"
        aria-label="${o.name} ${o.status}">
        <title>${o.name} · ${TYPE_NAME[visualType] || ''} · ${o.status} · ${o.value} ${o.unit}</title>
      ${linkFrom ? `<line class="pin-link" x1="${(linkFrom.x - p.x).toFixed(1)}" y1="${(linkFrom.y - p.y).toFixed(1)}" x2="0" y2="0"/>` : ''}
      <circle class="pin-halo" r="15"/>
      ${pulse}
      <g class="pin-core">
        ${visualType === 'section'
          ? `<g transform="rotate(${o.angle || 0})">
               <rect class="pin-body" x="-9" y="-2.2" width="18" height="4.4" rx="1.4"/>
               <path class="pin-bar-tick" d="M-9 -4.4V4.4M9 -4.4V4.4"/>
             </g>
             <rect class="pin-hit" x="-11" y="-11" width="22" height="22" fill="transparent"/>`
          : `${TYPE_SHAPE[visualType] || TYPE_SHAPE.section}
             <use class="pin-glyph glyph-outline" href="#${glyph}" x="${(-half - .5).toFixed(2)}" y="${(-half - .5).toFixed(2)}" width="${(size + 1).toFixed(2)}" height="${(size + 1).toFixed(2)}"/>
             <use class="pin-glyph glyph-line" href="#${glyph}" x="${(-half).toFixed(2)}" y="${(-half).toFixed(2)}" width="${size}" height="${size}"/>`}
      </g>
      ${label}
      ${visualType === 'section' ? secTag(o) : ''}
    </g>`;
  }

  function pins() {
    const groups = {};
    D.mapObjects.forEach(o => {
      groups[o.layer] = groups[o.layer] || [];
      groups[o.layer].push(pin(o));
    });
    // 水位站/流量站/雨量站同属站点台账，按各自图层渲染；断面用独立符号坐标并以引线关联绑定站
    (D.stations || []).forEach(st => {
      groups[st.layer] = groups[st.layer] || [];
      groups[st.layer].push(pin(st));
    });
    groups['ly-section'] = (D.sections || []).map(sec =>
      pin(sec, (D.stations || []).find(st => st.id === (sec.stationIds || [])[0])));
    const hiddenByDefault = new Set(['ly-warehouse', 'ly-shelter', 'ly-keyobj', 'ly-video', 'ly-drone']);
    return Object.entries(groups).map(([layer, list]) =>
      `<g id="${layer}"${hiddenByDefault.has(layer) ? ' style="display:none"' : ''}>${list.join('')}</g>`).join('');
  }

  function ghOverlay() {
    const key = ['siminghu', 'lianghui', 'lubu', 'shuangxikou', 'chengqu', 'yaojienong', 'siment', 'taojialu-pump',
      'shushan-gate', 'yaojiang-tide'];
    const byId = Object.fromEntries([...D.mapObjects, ...(D.stations || []), ...D.sections]
      .map(o => [o.id, { ...o, ...(window.GEO?.positions?.[o.geoKey || o.id] || {}) }]));
    const edges = [
      ['siminghu', 'lianghui'], ['lianghui', 'lubu'], ['lubu', 'shuangxikou'],
      ['siminghu', 'chengqu'], ['lubu', 'chengqu'], ['chengqu', 'shushan-gate'],
      ['shushan-gate', 'yaojiang-tide'], ['yaojienong', 'siment'], ['siment', 'taojialu-pump']
    ];
    const lines = edges.map(([a, b]) => {
      const p = byId[a], q = byId[b];
      if (!p || !q) return '';
      return `<path class="gh-line" d="M${p.x} ${p.y} L${q.x} ${q.y}" marker-end="url(#arrowGold)" opacity=".85"/>`;
    }).join('');
    const boxes = key.map(k => {
      const o = byId[k];
      if (!o) return '';
      const w = o.name.length * 11 + 12;
      return `<g transform="translate(${o.x} ${o.y})">
        <rect class="gh-box" x="${-w / 2}" y="14" width="${w}" height="18" rx="2"/>
        <text x="0" y="27" text-anchor="middle">${o.name}</text>
      </g>`;
    }).join('');
    return `<g id="ly-gh">${lines}${boxes}</g>`;
  }

  function build() {
    svg.innerHTML = `${defs()}
      <g id="view-all">
        <g id="camera-all">
          ${satelliteLayer()}
          ${boundaryStack()}
          ${satelliteLid()}
          ${innerGeography()}
          ${northGroup()}
          ${northContext()}
          ${pins()}
          ${ghOverlay()}
          <g id="measureLayer"></g>
          <g id="locateLayer"></g>
        </g>
      </g>`;
    measureLayer = svg.querySelector('#measureLayer');
  }

  // 倾角用纵向压缩模拟俯视透视，方位角绕视口中心旋转；两者都参与拖拽与缩放的坐标换算。
  function outerTransform() {
    const k = Math.cos(angle.tilt * Math.PI / 180).toFixed(4);
    return `translate(${C.x} ${C.y}) scale(1 ${k}) rotate(${angle.bearing.toFixed(2)}) translate(${-C.x} ${-C.y})`;
  }

  function rootToCam(p) {
    const k = Math.cos(angle.tilt * Math.PI / 180) || 1;
    const dx = p.x - C.x;
    const dy = (p.y - C.y) / k;
    const rad = -angle.bearing * Math.PI / 180;
    const cos = Math.cos(rad), sin = Math.sin(rad);
    return {
      x: C.x + dx * cos - dy * sin,
      y: C.y + dx * sin + dy * cos
    };
  }

  function applyCamera() {
    const all = svg.querySelector('#camera-all');
    if (all) all.setAttribute('transform', `translate(${state.tx} ${state.ty}) scale(${state.s})`);
    const viewAll = svg.querySelector('#view-all');
    if (viewAll) viewAll.setAttribute('transform', outerTransform());
    syncAngleUI();
  }

  function syncAngleUI() {
    const needle = document.getElementById('camNeedle');
    if (needle) needle.setAttribute('transform', `rotate(${angle.bearing.toFixed(1)})`);
    const val = document.getElementById('camTiltVal');
    if (val) val.textContent = `倾角 ${Math.round(angle.tilt)}°`;
    const slider = document.getElementById('camTilt');
    if (slider && Number(slider.value) !== Math.round(angle.tilt)) slider.value = String(Math.round(angle.tilt));
    const dial = document.getElementById('camDial');
    if (dial) dial.setAttribute('aria-valuenow', String(Math.round(angle.bearing)));
  }

  function setAngle(next) {
    if (next.bearing !== undefined) {
      let b = next.bearing % 360;
      if (b > 180) b -= 360;
      if (b < -180) b += 360;
      angle.bearing = b;
    }
    if (next.tilt !== undefined) angle.tilt = Math.min(60, Math.max(0, next.tilt));
    applyCamera();
  }

  function clamp(s) { return Math.min(2.8, Math.max(0.9, s)); }

  function reset() {
    angle = { bearing: 0, tilt: 0 };
    setView('city');
    applyCamera();
  }

  function setView(v, silent) {
    view = v;
    if (v === 'north') {
      state.s = 1.78;
      state.tx = C.x - state.s * 388;
      state.ty = C.y - state.s * 292;
      const zhan = document.querySelector('input[data-layer="ly-zhan"]');
      const beng = document.querySelector('input[data-layer="ly-beng"]');
      if (!northPrefs && zhan && beng) northPrefs = { zhan: zhan.checked, beng: beng.checked };
      presetLayer('ly-zhan', true);
      presetLayer('ly-beng', true);
    } else {
      state = { ...BASE };
      if (northPrefs) {
        presetLayer('ly-zhan', northPrefs.zhan);
        presetLayer('ly-beng', northPrefs.beng);
        northPrefs = null;
      }
    }
    applyCamera();
    const g = svg.querySelector('#gNorth');
    if (g) g.style.display = v === 'north' ? '' : 'none';
    const ctx = svg.querySelector('#gNorthContext');
    if (ctx) ctx.style.display = v === 'north' ? 'none' : '';
    svg.classList.toggle('view-north', v === 'north');
    if (!silent) {
      document.querySelectorAll('.scope').forEach(b => {
        const on = b.dataset.scope === v;
        b.classList.toggle('is-active', on);
        b.setAttribute('aria-selected', on ? 'true' : 'false');
      });
    }
    document.dispatchEvent(new CustomEvent('mapviewchange', { detail: { view: v } }));
  }

  function setLayer(id, on) {
    const g = svg.querySelector(`#${id}`);
    if (!g) return;
    g.style.display = on ? '' : 'none';
  }

  function presetLayer(id, on) {
    const cb = document.querySelector(`input[data-layer="${id}"]`);
    if (!cb || cb.checked === on) return;
    cb.checked = on;
    cb.dispatchEvent(new Event('change', { bubbles: true }));
  }

  function bindLayerPanel() {
    const panel = document.getElementById('popLayers');
    if (!panel) return;
    panel.querySelectorAll('input[data-layer]').forEach(input => {
      setLayer(input.dataset.layer, input.checked);
      input.addEventListener('change', () => setLayer(input.dataset.layer, input.checked));
    });
    const labelChk = document.getElementById('chkPinLabels');
    if (labelChk) {
      const applyLabels = () => svg.classList.toggle('show-pin-labels', labelChk.checked);
      labelChk.addEventListener('change', applyLabels);
      applyLabels();
    }
    panel.querySelectorAll('.lg-head').forEach(head => {
      head.addEventListener('click', e => {
        if (e.target.closest('[data-all]')) return;
        head.parentElement.classList.toggle('is-collapsed');
      });
    });
    panel.querySelectorAll('[data-all]').forEach(btn => {
      btn.addEventListener('click', e => {
        e.stopPropagation();
        const group = btn.dataset.all;
        const inputs = [...panel.querySelectorAll(`.layer-group[data-group="${group}"] input[data-layer]`)];
        const allOn = inputs.every(i => i.checked);
        inputs.forEach(i => { i.checked = !allOn; setLayer(i.dataset.layer, i.checked); });
        syncGroupState(group);
      });
    });
    panel.querySelectorAll('.layer-group').forEach(g => syncGroupState(g.dataset.group));

    function syncGroupState(group) {
      const inputs = [...panel.querySelectorAll(`.layer-group[data-group="${group}"] input[data-layer]`)];
      const on = inputs.filter(i => i.checked).length;
      const all = panel.querySelector(`[data-all="${group}"]`);
      if (all) all.textContent = on === inputs.length ? '取消全选' : '全选';
    }
    panel.addEventListener('change', e => {
      const g = e.target.closest('.layer-group');
      if (g) syncGroupState(g.dataset.group);
    });
  }

  function bindCamera() {
    viewport.addEventListener('wheel', e => {
      e.preventDefault();
      const pt = rootToCam(toSvg(e));
      const factor = e.deltaY > 0 ? 0.9 : 1.1;
      const ns = clamp(state.s * factor);
      const k = ns / state.s;
      state.tx = pt.x - (pt.x - state.tx) * k;
      state.ty = pt.y - (pt.y - state.ty) * k;
      state.s = ns;
      applyCamera();
    }, { passive: false });

    viewport.addEventListener('contextmenu', e => e.preventDefault());

    viewport.addEventListener('pointerdown', e => {
      if (e.target.closest('.pin')) return;
      if (measureMode) return;
      if (e.shiftKey || e.altKey || e.button === 2) {
        drag = {
          mode: e.altKey && !e.shiftKey ? 'tilt' : 'rotate',
          x: e.clientX,
          y: e.clientY,
          bearing: angle.bearing,
          tilt: angle.tilt
        };
        viewport.classList.add('is-dragging');
        viewport.setPointerCapture(e.pointerId);
        return;
      }
      drag = {
        mode: 'pan',
        x: e.clientX,
        y: e.clientY,
        start: rootToCam(toSvg(e)),
        tx: state.tx,
        ty: state.ty,
        moved: false
      };
      viewport.classList.add('is-dragging');
      viewport.setPointerCapture(e.pointerId);
    });
    viewport.addEventListener('pointermove', e => {
      if (!drag) return;
      if (drag.mode === 'rotate') {
        setAngle({ bearing: drag.bearing + (e.clientX - drag.x) * 0.35 });
        return;
      }
      if (drag.mode === 'tilt') {
        setAngle({ tilt: drag.tilt + (e.clientY - drag.y) * 0.3 });
        return;
      }
      const p = rootToCam(toSvg(e));
      const dx = p.x - drag.start.x;
      const dy = p.y - drag.start.y;
      if (Math.abs(dx) + Math.abs(dy) > 3) drag.moved = true;
      state.tx = drag.tx + dx;
      state.ty = drag.ty + dy;
      applyCamera();
    });
    const end = () => { drag = null; viewport.classList.remove('is-dragging'); };
    viewport.addEventListener('pointerup', end);
    viewport.addEventListener('pointercancel', end);

    viewport.addEventListener('click', e => {
      const pinEl = e.target.closest('.pin');
      if (pinEl) {
        const id = pinEl.dataset.id;
        locate(id);
        document.dispatchEvent(new CustomEvent('mapselect', { detail: { id } }));
        document.dispatchEvent(new CustomEvent('mapopen', { detail: { id } }));
        return;
      }
      if (measureMode) addMeasurePoint(e);
    });

    viewport.addEventListener('keydown', e => {
      if (e.key === 'Enter' || e.key === ' ') {
        const pinEl = e.target.closest('.pin');
        if (pinEl) {
          e.preventDefault();
          const id = pinEl.dataset.id;
          locate(id);
          document.dispatchEvent(new CustomEvent('mapopen', { detail: { id } }));
        }
      }
    });
  }

  function bindAngle() {
    const dial = document.getElementById('camDial');
    const slider = document.getElementById('camTilt');
    if (slider) slider.addEventListener('input', () => setAngle({ tilt: Number(slider.value) }));

    if (!dial) return;
    let ax = null;
    const center = () => {
      const r = dial.getBoundingClientRect();
      return { x: r.left + r.width / 2, y: r.top + r.height / 2 };
    };
    const pointerAngle = e => {
      const c = center();
      return Math.atan2(e.clientY - c.y, e.clientX - c.x) * 180 / Math.PI;
    };

    dial.addEventListener('pointerdown', e => {
      e.preventDefault();
      ax = {
        x: e.clientX,
        y: e.clientY,
        start: pointerAngle(e),
        bearing: angle.bearing,
        moved: false
      };
      dial.setPointerCapture(e.pointerId);
      dial.classList.add('is-dragging');
    });
    dial.addEventListener('pointermove', e => {
      if (!ax) return;
      if (Math.hypot(e.clientX - ax.x, e.clientY - ax.y) > 3) ax.moved = true;
      let d = pointerAngle(e) - ax.start;
      if (d > 180) d -= 360;
      if (d < -180) d += 360;
      setAngle({ bearing: ax.bearing + d });
    });
    const end = () => {
      if (!ax) return;
      const moved = ax.moved;
      ax = null;
      dial.classList.remove('is-dragging');
      if (!moved) setAngle({ bearing: 0, tilt: 0 });
    };
    dial.addEventListener('pointerup', end);
    dial.addEventListener('pointercancel', () => { ax = null; dial.classList.remove('is-dragging'); });
    dial.addEventListener('keydown', e => {
      const step = e.shiftKey ? 15 : 5;
      if (e.key === 'ArrowLeft') { e.preventDefault(); setAngle({ bearing: angle.bearing - step }); }
      if (e.key === 'ArrowRight') { e.preventDefault(); setAngle({ bearing: angle.bearing + step }); }
      if (e.key === 'Home') { e.preventDefault(); setAngle({ bearing: 0, tilt: 0 }); }
    });
  }

  function toSvg(e) {
    const pt = svg.createSVGPoint();
    pt.x = e.clientX;
    pt.y = e.clientY;
    return pt.matrixTransform(svg.getScreenCTM().inverse());
  }

  function rootToWorld(p) {
    const cp = rootToCam(p);
    return { x: (cp.x - state.tx) / state.s, y: (cp.y - state.ty) / state.s };
  }

  function addMeasurePoint(e) {
    if (!measureMode) return;
    const p = rootToWorld(toSvg(e));
    measurePts.push({ x: p.x, y: p.y });
    if (measureMode === 'line' && measurePts.length > 2) measurePts = [measurePts[1]];
    drawMeasure();
  }

  function measureLabel(x, y, text) {
    const w = Math.max(88, text.length * 7.2);
    return `<g transform="translate(${x} ${y})">
      <rect x="${-w / 2}" y="-12" width="${w}" height="19" rx="2" fill="rgba(4,30,40,.92)" stroke="rgba(248,194,71,.75)"/>
      <text x="0" y="1.5" text-anchor="middle" fill="#ffdf6e" font-size="10">${text}</text>
    </g>`;
  }

  function drawMeasure() {
    measureLayer.innerHTML = '';
    measurePts.forEach(p => {
      measureLayer.insertAdjacentHTML('beforeend',
        `<circle cx="${p.x}" cy="${p.y}" r="3.4" fill="#f8c247" stroke="#fff" stroke-width="1"/>`);
    });
    if (measureMode === 'line' && measurePts.length === 2) {
      const [a, b] = measurePts;
      const dist = Math.hypot(b.x - a.x, b.y - a.y) * 0.07;
      measureLayer.insertAdjacentHTML('beforeend', `
        <line x1="${a.x}" y1="${a.y}" x2="${b.x}" y2="${b.y}" stroke="#f8c247" stroke-width="1.8" stroke-dasharray="6 4"/>
        ${measureLabel((a.x + b.x) / 2, (a.y + b.y) / 2 - 10, `${dist.toFixed(1)} km（示意）`)}`);
    }
    if (measureMode === 'area' && measurePts.length >= 2) {
      const d = measurePts.map((p, i) => `${i ? 'L' : 'M'}${p.x} ${p.y}`).join(' ') + (measurePts.length >= 3 ? ' Z' : '');
      measureLayer.insertAdjacentHTML('beforeend',
        `<path d="${d}" fill="rgba(248,194,71,.16)" stroke="#f8c247" stroke-width="1.6" stroke-dasharray="6 4"/>`);
      if (measurePts.length >= 3) {
        let sum = 0;
        for (let i = 0; i < measurePts.length; i++) {
          const a = measurePts[i];
          const b = measurePts[(i + 1) % measurePts.length];
          sum += a.x * b.y - b.x * a.y;
        }
        const area = Math.abs(sum) / 2 * 0.07 * 0.07;
        const cx = measurePts.reduce((s, p) => s + p.x, 0) / measurePts.length;
        const cy = measurePts.reduce((s, p) => s + p.y, 0) / measurePts.length;
        measureLayer.insertAdjacentHTML('beforeend', measureLabel(cx, cy, `${area.toFixed(1)} km²（示意）`));
      }
    }
  }

  function setMeasure(mode) {
    measureMode = mode === true ? 'line' : (mode || false);
    measurePts = [];
    if (measureLayer) measureLayer.innerHTML = '';
    if (viewport) viewport.style.cursor = measureMode ? 'crosshair' : '';
  }

  function clearFlash() {
    if (!svg) return;
    svg.querySelectorAll('.pin.is-flash').forEach(el => el.classList.remove('is-flash'));
  }

  function focusPoint(p, id, glyph) {
    const s = 1.6;
    state.s = s;
    state.tx = C.x - s * p.x;
    state.ty = C.y - s * p.y;
    applyCamera();
    clearFlash();
    const pin = id ? svg.querySelector(`.pin[data-id="${id}"]`) : null;
    if (pin) pin.classList.add('is-flash');
    const layer = svg.querySelector('#locateLayer');
    const ring = `<circle r="18" fill="none" stroke="#f8c247" stroke-width="2">
        <animate attributeName="r" values="12;22;12" dur="0.55s" repeatCount="2"/>
        <animate attributeName="opacity" values="1;.2;1" dur="0.55s" repeatCount="2"/>
      </circle>`;
    if (layer) {
      layer.innerHTML = pin
        ? `<g transform="translate(${p.x} ${p.y})">${ring}</g>`
        : `<g class="pin type-${glyph || 'rain'} st-info is-flash" transform="translate(${p.x} ${p.y})">
            ${TYPE_SHAPE[glyph] || TYPE_SHAPE.rain}
            ${ring}
          </g>`;
    }
    clearTimeout(locateTimer);
    locateTimer = setTimeout(() => {
      if (layer) layer.innerHTML = '';
      clearFlash();
    }, 1300);
    document.querySelectorAll('.scope').forEach(b => {
      const on = b.dataset.scope === view;
      b.classList.toggle('is-active', on);
      b.setAttribute('aria-selected', on ? 'true' : 'false');
    });
  }

  function locate(id) {
    const o = D.mapObjects.find(m => m.id === id)
      || (D.stations || []).find(m => m.id === id)
      || (D.sections || []).find(m => m.id === id);
    if (!o || !svg) return false;
    if (o.north && view !== 'north') setView('north', true);
    focusPoint(pinPos(o), o.id, o.type);
    return true;
  }

  function locateAt(x, y, glyph) {
    if (!svg || !Number.isFinite(x) || !Number.isFinite(y)) return false;
    focusPoint(containPoint(x, y), null, glyph || 'rain');
    return true;
  }

  function toggleGh(btn) {
    const g = svg.querySelector('#ly-gh');
    if (!g) return;
    const on = !g.classList.contains('is-on');
    g.classList.toggle('is-on', on);
    btn.classList.toggle('is-on', on);
  }

  function setBase(kind) {
    // 底图只替换底图图层，不改动相机；切换前后显式回写一次，保证平移、缩放、旋转和倾角一致。
    const cam = { tx: state.tx, ty: state.ty, s: state.s, bearing: angle.bearing, tilt: angle.tilt };
    const satellite = kind === 'satellite';
    svg.classList.toggle('base-satellite', satellite);
    svg.dataset.base = satellite ? 'satellite' : 'standard';
    document.querySelectorAll('[data-base]').forEach(b => {
      const on = b.dataset.base === (satellite ? 'satellite' : 'standard');
      b.classList.toggle('is-on', on);
      b.setAttribute('aria-pressed', on ? 'true' : 'false');
    });
    const attrib = document.getElementById('mapAttrib');
    if (attrib) {
      attrib.textContent = satellite
        ? '卫星影像 © Esri / Maxar / Earthstar Geographics · 水系 © OpenStreetMap contributors'
        : '水系底图 © OpenStreetMap contributors · ODbL';
    }
    state.tx = cam.tx;
    state.ty = cam.ty;
    state.s = cam.s;
    angle = { bearing: cam.bearing, tilt: cam.tilt };
    applyCamera();
  }

  function setMode(mode) {
    const flat = mode === '2d';
    svg.classList.toggle('mode-2d', flat);
    svg.classList.toggle('mode-3d', !flat);
    svg.dataset.mapMode = flat ? '2d' : '3d';
    document.querySelectorAll('[data-map-mode]').forEach(b => {
      const on = (b.dataset.mapMode === '2d') === flat;
      b.classList.toggle('is-active', on);
      b.setAttribute('aria-pressed', on ? 'true' : 'false');
    });
  }

  function init() {
    svg = document.getElementById('mapSvg');
    viewport = document.getElementById('mapViewport');
    build();
    bindCamera();
    bindAngle();
    bindLayerPanel();
    document.querySelectorAll('[data-map-mode]').forEach(b => {
      b.addEventListener('click', () => setMode(b.dataset.mapMode));
    });
    setBase('satellite');
    setMode('3d');
    applyCamera();
  }

  return { init, reset, setView, locate, locateAt, setMeasure, toggleGh, setBase, setMode, setScenario, setPlay, setRainWindow, get view() { return view; } };
})();
