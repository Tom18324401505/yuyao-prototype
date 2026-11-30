/* 轻量 SVG 图表：不依赖外部库，符合大屏离线与青蓝金属视觉约束 */
window.Charts = (() => {
  const NS = 'http://www.w3.org/2000/svg';
  const fmt = (v, d = 1) => Number(v).toFixed(d);

  function svgEl(name, attrs = {}) {
    const el = document.createElementNS(NS, name);
    Object.entries(attrs).forEach(([k, v]) => el.setAttribute(k, v));
    return el;
  }

  /* 柱状图：已雨 + 预报，起报点用虚线与金色斜纹区分 */
  function bars(container, opts) {
    const { labels, values, forecastFrom = values.length, height = 160 } = opts;
    const width = Math.max(container.clientWidth || 420, 260);
    const padL = 32, padR = 6, padT = 8, padB = 22;
    const plotW = width - padL - padR;
    const plotH = height - padT - padB;
    const max = Math.ceil(Math.max(...values) / 20) * 20 || 20;
    const svg = svgEl('svg', { viewBox: `0 0 ${width} ${height}`, width: '100%', height: String(height), role: 'img' });

    const defs = svgEl('defs');
    defs.innerHTML = `
      <linearGradient id="barActual" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0" stop-color="#9ffcff"/><stop offset=".45" stop-color="#38cfe6"/><stop offset="1" stop-color="#0c5f7f"/>
      </linearGradient>
      <pattern id="barForecast" width="5" height="5" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
        <rect width="5" height="5" fill="rgba(248,194,71,.16)"/>
        <rect width="2" height="5" fill="rgba(248,194,71,.75)"/>
      </pattern>`;
    svg.appendChild(defs);

    for (let i = 0; i <= 4; i++) {
      const y = padT + (plotH / 4) * i;
      const val = Math.round(max - (max / 4) * i);
      svg.appendChild(svgEl('line', { x1: padL, y1: y, x2: width - padR, y2: y, stroke: 'rgba(109,217,226,.16)', 'stroke-dasharray': '2 4' }));
      const t = svgEl('text', { x: padL - 5, y: y + 4, 'text-anchor': 'end', fill: '#8fc4d2', 'font-size': '12', 'font-family': 'Bahnschrift, Microsoft YaHei, sans-serif' });
      t.textContent = String(val);
      svg.appendChild(t);
    }

    const slot = plotW / values.length;
    const barW = Math.min(16, slot * 0.46);
    const labelStep = Math.max(1, Math.ceil((values.length - 1) / 4));
    const splitX = padL + slot * (forecastFrom - 0.5);

    values.forEach((v, i) => {
      const h = Math.max(1, (v / max) * plotH);
      const x = padL + slot * i + (slot - barW) / 2;
      const y = padT + plotH - h;
      const isForecast = i >= forecastFrom;
      const rect = svgEl('rect', {
        x, y, width: barW, height: h, rx: 1.5,
        fill: isForecast ? 'url(#barForecast)' : 'url(#barActual)',
        stroke: isForecast ? 'rgba(248,194,71,.55)' : 'rgba(127,251,245,.35)',
        'stroke-width': '.8'
      });
      const title = svgEl('title');
      title.textContent = `${labels[i]} ${isForecast ? '预报' : '已雨'} ${fmt(v)} mm`;
      rect.appendChild(title);
      svg.appendChild(rect);

      const showLabel = i % labelStep === 0;
      if (!showLabel) return;
      const t = svgEl('text', { x: padL + slot * i + slot / 2, y: height - 6, 'text-anchor': 'middle', fill: isForecast ? 'rgba(255,223,110,.9)' : 'rgba(143,196,210,.95)', 'font-size': '12' });
      t.textContent = labels[i];
      svg.appendChild(t);
    });

    svg.appendChild(svgEl('line', { x1: splitX, y1: padT - 2, x2: splitX, y2: padT + plotH, stroke: 'rgba(248,194,71,.55)', 'stroke-dasharray': '3 3' }));
    const st = svgEl('text', { x: splitX + 3, y: padT + 10, fill: 'rgba(255,223,110,.95)', 'font-size': '12' });
    st.textContent = '起报';
    svg.appendChild(st);

    container.textContent = '';
    container.appendChild(svg);
  }

  /* 过程线：实测 + 预报，带阈值线与实测/预报分界 */
  function line(container, opts) {
    const {
      series = [], labels = [], min = 0, max = 5, height = 214, thresholds = [],
      splitAt = 0, unit = 'm', yTicks = 4, mark = '起报'
    } = opts;
    const width = Math.max(container.clientWidth || 520, 320);
    const padL = 34, padR = 10, padT = 12, padB = 22;
    const plotW = width - padL - padR;
    const plotH = height - padT - padB;
    const svg = svgEl('svg', { viewBox: `0 0 ${width} ${height}`, width: '100%', height: String(height), role: 'img' });

    const defs = svgEl('defs');
    defs.innerHTML = `
      <linearGradient id="lineArea" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0" stop-color="rgba(18,241,232,.28)"/><stop offset="1" stop-color="rgba(18,241,232,0)"/>
      </linearGradient>`;
    svg.appendChild(defs);

    const x = i => padL + (plotW / Math.max(1, labels.length - 1)) * i;
    const y = v => padT + plotH - ((v - min) / (max - min)) * plotH;

    for (let i = 0; i <= yTicks; i++) {
      const val = min + ((max - min) / yTicks) * i;
      const yy = y(val);
      svg.appendChild(svgEl('line', { x1: padL, y1: yy, x2: width - padR, y2: yy, stroke: 'rgba(109,217,226,.14)', 'stroke-dasharray': '2 4' }));
      const t = svgEl('text', { x: padL - 5, y: yy + 3.5, 'text-anchor': 'end', fill: '#78a9bb', 'font-size': '9.5', 'font-family': 'Bahnschrift, sans-serif' });
      t.textContent = fmt(val, 1);
      svg.appendChild(t);
    }

    thresholds.forEach(th => {
      const yy = y(th.value);
      svg.appendChild(svgEl('line', { x1: padL, y1: yy, x2: width - padR, y2: yy, stroke: th.color, 'stroke-width': '1', 'stroke-dasharray': '5 4', opacity: '.85' }));
      const t = svgEl('text', { x: width - padR - 2, y: yy - 3, 'text-anchor': 'end', fill: th.color, 'font-size': '9' });
      t.textContent = `${th.name} ${fmt(th.value, 2)} ${unit}`;
      svg.appendChild(t);
    });

    if (splitAt > 0) {
      const sx = x(splitAt);
      svg.appendChild(svgEl('line', { x1: sx, y1: padT - 2, x2: sx, y2: padT + plotH, stroke: 'rgba(248,194,71,.5)', 'stroke-dasharray': '3 3' }));
      const t = svgEl('text', { x: sx + 3, y: padT + 8, fill: 'rgba(255,223,110,.9)', 'font-size': '9' });
      t.textContent = mark;
      svg.appendChild(t);
    }

    series.forEach(s => {
      const pts = s.values.map((v, i) => (v === null || v === undefined ? null : [x(i), y(v)]));
      const valid = pts.filter(Boolean);
      if (!valid.length) return;
      if (s.area) {
        const area = [`M${valid[0][0]},${padT + plotH}`].concat(valid.map(p => `L${p[0]},${p[1]}`)).concat([`L${valid[valid.length - 1][0]},${padT + plotH}Z`]).join(' ');
        svg.appendChild(svgEl('path', { d: area, fill: 'url(#lineArea)', opacity: s.areaOpacity || 1 }));
      }
      let d = '';
      pts.forEach((p, i) => {
        if (!p) { d += ''; return; }
        const prev = pts[i - 1];
        d += `${prev ? 'L' : 'M'}${p[0]},${p[1]} `;
      });
      svg.appendChild(svgEl('path', { d: d.trim(), fill: 'none', stroke: s.color, 'stroke-width': s.width || 2, 'stroke-linejoin': 'round', 'stroke-linecap': 'round', 'stroke-dasharray': s.dash || '' }));
      pts.forEach((p, i) => {
        if (!p) return;
        if (i % (s.dotEvery || 1) !== 0 && i !== pts.length - 1) return;
        const c = svgEl('circle', { cx: p[0], cy: p[1], r: s.dotR || 2.2, fill: '#04202c', stroke: s.color, 'stroke-width': '1.4' });
        const title = svgEl('title');
        title.textContent = `${labels[i]} ${fmt(s.values[i], 2)} ${unit}`;
        c.appendChild(title);
        svg.appendChild(c);
      });
    });

    labels.forEach((lb, i) => {
      if (labels.length > 9 && i % 2 !== 0 && i !== labels.length - 1) return;
      const t = svgEl('text', { x: x(i), y: height - 6, 'text-anchor': 'middle', fill: 'rgba(120,169,187,.9)', 'font-size': '9' });
      t.textContent = lb;
      svg.appendChild(t);
    });

    container.textContent = '';
    container.appendChild(svg);
  }

  /* 半环仪表：用于工程健康三项比率 */
  function ring(value, color) {
    const p = Math.max(0, Math.min(100, value)) / 100;
    const cx = 39, cy = 50, r = 29;
    const end = Math.PI * (1 - p);
    const ex = cx + r * Math.cos(end);
    const ey = cy - r * Math.sin(end);
    const d = p > 0 ? `M${cx - r} ${cy} A${r} ${r} 0 0 1 ${ex.toFixed(2)} ${ey.toFixed(2)}` : '';
    return `<svg viewBox="0 0 78 62" aria-hidden="true">
      <path d="M${cx - r} ${cy} A${r} ${r} 0 0 1 ${cx + r} ${cy}" fill="none" stroke="rgba(109,217,226,.18)" stroke-width="6" stroke-linecap="round"/>
      <path d="${d}" fill="none" stroke="${color}" stroke-width="6" stroke-linecap="round" style="filter:drop-shadow(0 0 4px ${color})"/>
      <text class="g-val" x="39" y="43" text-anchor="middle">${Number(value).toFixed(1)}<tspan class="g-unit">%</tspan></text>
    </svg>`;
  }

  /* 水位—库容曲线：面积填充 + 空心节点，并标注实时水位与对应库容 */
  function capacityCurve(container, reservoir) {
    const r = reservoir;
    const width = Math.max(container.clientWidth || 900, 480);
    const height = 350;
    const padL = 60, padR = 26, padT = 30, padB = 44;
    const plotW = width - padL - padR;
    const plotH = height - padT - padB;

    // 以当前水位对应库容为锚点，按水位—库容幂函数关系重建整条曲线
    const h0 = r.flood - 3.2;
    const hMax = r.design + 0.8;
    const k = Math.log((r.storage + r.capDesign) / r.storage) / Math.log((r.design - h0) / (r.level - h0));
    const capAt = lv => r.storage * Math.pow(Math.max(lv - h0, 0.001) / (r.level - h0), k);
    const capMax = capAt(hMax);
    const x = c => padL + (c / capMax) * plotW;
    const y = lv => padT + plotH - ((lv - h0) / (hMax - h0)) * plotH;

    const N = 17;
    const pts = Array.from({ length: N }, (_, i) => {
      const t = i / (N - 1);
      const lv = h0 + (hMax - h0) * t;
      return [x(capAt(lv)), y(lv)];
    });
    const curve = pts.map((p, i) => `${i ? 'L' : 'M'}${p[0].toFixed(1)},${p[1].toFixed(1)}`).join(' ');
    const area = `${curve} L${pts[N - 1][0].toFixed(1)},${padT + plotH} L${pts[0][0].toFixed(1)},${padT + plotH} Z`;

    const xNow = x(r.storage), yNow = y(r.level);

    const grid = [];
    for (let i = 0; i <= 4; i++) {
      const lv = h0 + ((hMax - h0) / 4) * i;
      const yy = y(lv);
      grid.push(`<line x1="${padL}" y1="${yy.toFixed(1)}" x2="${width - padR}" y2="${yy.toFixed(1)}" stroke="rgba(109,217,226,.14)" stroke-dasharray="2 4"/>`);
      grid.push(`<text x="${padL - 6}" y="${(yy + 4).toFixed(1)}" text-anchor="end" fill="#78a9bb" font-size="11" font-family="Bahnschrift, sans-serif">${lv.toFixed(2)}</text>`);
    }
    const xTicks = [];
    for (let i = 0; i <= 7; i++) {
      const c = (capMax / 7) * i;
      const xx = x(c);
      xTicks.push(`<line x1="${xx.toFixed(1)}" y1="${padT + plotH}" x2="${xx.toFixed(1)}" y2="${padT + plotH + 4}" stroke="rgba(109,217,226,.4)"/>`);
      xTicks.push(`<text x="${xx.toFixed(1)}" y="${height - padB + 20}" text-anchor="middle" fill="#78a9bb" font-size="11" font-family="Bahnschrift, sans-serif">${Math.round(c).toLocaleString()}</text>`);
    }

    const svg = svgEl('svg', { viewBox: `0 0 ${width} ${height}`, width: '100%', height: String(height), role: 'img', 'aria-label': '水位库容曲线' });
    svg.innerHTML = `
      <defs>
        <linearGradient id="capFill" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stop-color="rgba(74,168,232,.42)"/>
          <stop offset="1" stop-color="rgba(74,168,232,.02)"/>
        </linearGradient>
      </defs>
      ${grid.join('')}
      ${xTicks.join('')}
      <path d="${area}" fill="url(#capFill)"/>
      <path d="${curve}" fill="none" stroke="#7ffbf5" stroke-width="2" style="filter:drop-shadow(0 0 4px rgba(18,241,232,.45))"/>
      ${pts.map(p => `<circle cx="${p[0].toFixed(1)}" cy="${p[1].toFixed(1)}" r="3" fill="#04202c" stroke="#7ffbf5" stroke-width="1.4"/>`).join('')}
      <line x1="${padL}" y1="${yNow.toFixed(1)}" x2="${(xNow - 6).toFixed(1)}" y2="${yNow.toFixed(1)}" stroke="#13f6bb" stroke-width="1.2" stroke-dasharray="6 4"/>
      <circle cx="${xNow.toFixed(1)}" cy="${yNow.toFixed(1)}" r="4" fill="#13f6bb" stroke="#d9ffff" stroke-width="1"/>
      <text x="${(xNow - 10).toFixed(1)}" y="${(yNow - 10).toFixed(1)}" text-anchor="end" fill="#13f6bb" font-size="13" font-weight="600">实时水位：${r.level.toFixed(2)} m（对应库容：${r.storage.toLocaleString()} 万m³）</text>
      <line x1="${xNow.toFixed(1)}" y1="${padT}" x2="${xNow.toFixed(1)}" y2="${padT + plotH}" stroke="rgba(127,251,245,.4)" stroke-dasharray="3 4"/>
      <rect x="${(xNow - 32).toFixed(1)}" y="${padT + plotH + 26}" width="64" height="17" rx="2" fill="rgba(3,26,36,.92)" stroke="rgba(127,251,245,.6)"/>
      <text x="${xNow.toFixed(1)}" y="${padT + plotH + 38}" text-anchor="middle" fill="#d9ffff" font-size="11" font-family="Bahnschrift, sans-serif">${r.storage.toLocaleString()}</text>
      <text x="10" y="16" fill="#8fc4d2" font-size="12">水位 (m)</text>
      <text x="${width - 10}" y="${height - 6}" text-anchor="end" fill="#8fc4d2" font-size="12">库容 (万m³)</text>
      <g transform="translate(${padL + 6} ${height - 6})">
        <line x1="0" y1="-4" x2="18" y2="-4" stroke="#7ffbf5" stroke-width="2"/>
        <text x="24" y="0" fill="#b3e3eb" font-size="12">库容曲线</text>
      </g>`;
    container.textContent = '';
    container.appendChild(svg);
  }

  /* 降雨—水位—出入库复合过程线：上部倒挂雨量柱、中部水位、下部流量，支持悬浮取值 */
  function reservoirChart(container, rows, reservoir) {
    const width = Math.max(container.clientWidth || 900, 560);
    const height = 378;
    const padL = 52, padR = 58, padT = 18, padB = 52;
    const plotW = width - padL - padR;
    const plotH = height - padT - padB;
    const rainH = plotH * 0.22;
    const lvTop = padT + rainH + 26;
    const lvBot = padT + plotH - 86;
    const flowTop = lvBot + 20;
    const flowBot = padT + plotH;

    const rainMax = Math.max(5, Math.ceil(Math.max(...rows.map(d => d.rain)) / 5) * 5);
    const lvValues = rows.map(d => d.level);
    const lvMin = Math.floor((Math.min(...lvValues) - 0.1) * 10) / 10;
    const lvMax = Math.ceil((Math.max(...lvValues) + 0.1) * 10) / 10;
    const flowMax = Math.max(10, Math.ceil(Math.max(...rows.map(d => Math.max(d.inflow, d.out))) / 10) * 10);

    const n = Math.max(1, rows.length - 1);
    const x = i => padL + (plotW / n) * i;
    const yRain = v => padT + (v / rainMax) * rainH;
    const yLv = v => lvBot - ((v - lvMin) / (lvMax - lvMin)) * (lvBot - lvTop);
    const yFlow = v => flowBot - (v / flowMax) * (flowBot - flowTop);

    const svg = svgEl('svg', { viewBox: `0 0 ${width} ${height}`, width: '100%', height: String(height), role: 'img', 'aria-label': '水库降雨水位出入库过程线' });

    const grid = [];
    [0, 0.5, 1].forEach(t => {
      const yy = padT + rainH * t;
      grid.push(`<line x1="${padL}" y1="${yy.toFixed(1)}" x2="${width - padR}" y2="${yy.toFixed(1)}" stroke="rgba(109,217,226,.12)" stroke-dasharray="2 4"/>`);
      grid.push(`<text x="${padL - 6}" y="${(yy + 4).toFixed(1)}" text-anchor="end" fill="#6f9aab" font-size="10" font-family="Bahnschrift, sans-serif">${Math.round(rainMax * t)}</text>`);
    });
    [0, 0.5, 1].forEach(t => {
      const yy = flowBot - (flowBot - flowTop) * t;
      grid.push(`<line x1="${padL}" y1="${yy.toFixed(1)}" x2="${width - padR}" y2="${yy.toFixed(1)}" stroke="rgba(109,217,226,.12)" stroke-dasharray="2 4"/>`);
      grid.push(`<text x="${padL - 6}" y="${(yy + 4).toFixed(1)}" text-anchor="end" fill="#6f9aab" font-size="10" font-family="Bahnschrift, sans-serif">${Math.round(flowMax * t)}</text>`);
    });
    for (let i = 0; i <= 3; i++) {
      const v = lvMin + ((lvMax - lvMin) / 3) * i;
      const yy = yLv(v);
      grid.push(`<line x1="${padL}" y1="${yy.toFixed(1)}" x2="${width - padR}" y2="${yy.toFixed(1)}" stroke="rgba(109,217,226,.12)" stroke-dasharray="2 4"/>`);
      grid.push(`<text x="${width - padR + 6}" y="${(yy + 4).toFixed(1)}" fill="#8fc4d2" font-size="10" font-family="Bahnschrift, sans-serif">${v.toFixed(2)}</text>`);
    }

    const barW = Math.max(1.4, (plotW / Math.max(1, rows.length)) * 0.52);
    const bars = rows.map((d, i) => d.rain > 0
      ? `<rect x="${(x(i) - barW / 2).toFixed(1)}" y="${padT}" width="${barW.toFixed(1)}" height="${(yRain(d.rain) - padT).toFixed(1)}" fill="${d.forecast ? 'rgba(248,194,71,.35)' : 'rgba(74,163,255,.8)'}" stroke="${d.forecast ? 'rgba(248,194,71,.9)' : 'none'}" stroke-dasharray="${d.forecast ? '3 2' : '0'}" rx=".6"><title>${d.mmdd} ${d.hh} ${d.forecast ? '预报' : '实测'}降雨 ${d.rain.toFixed(1)} mm</title></rect>`
      : '').join('');
    const rainPeak = rows.reduce((a, d) => (d.rain > a.rain ? d : a), rows[0]);
    const peakText = rainPeak && rainPeak.rain > 0
      ? `<text x="${x(rows.indexOf(rainPeak)).toFixed(1)}" y="${(padT - 6).toFixed(1)}" text-anchor="middle" fill="#6db3ff" font-size="12" font-family="Bahnschrift, sans-serif">${rainPeak.rain.toFixed(1)}</text>` : '';

    const splitAt = rows.findIndex(d => d.forecast);
    const join = splitAt < 0 ? rows.length - 1 : Math.max(0, splitAt - 1);
    const seg = (key, mapY, from, to) => {
      let d = '';
      for (let i = from; i <= to; i++) {
        d += `${d ? 'L' : 'M'}${x(i).toFixed(1)},${mapY(rows[i][key]).toFixed(1)}`;
      }
      return d;
    };
    const solid = key => seg(key, key === 'level' ? yLv : yFlow, 0, join);
    const dashed = key => (splitAt < 0 ? '' : seg(key, key === 'level' ? yLv : yFlow, join, rows.length - 1));
    const last = rows[rows.length - 1];

    const ticks = [];
    const step = Math.max(1, Math.ceil(rows.length / 8));
    rows.forEach((d, i) => {
      if (i % step !== 0 && i !== rows.length - 1) return;
      const label = d.hh === '00:00' ? `${d.m}月${d.dd}日` : d.hh;
      ticks.push(`<text x="${x(i).toFixed(1)}" y="${height - 30}" text-anchor="middle" fill="rgba(120,169,187,.9)" font-size="9.5">${label}</text>`);
    });

    svg.innerHTML = `
      <defs>
        <linearGradient id="resLvFill" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stop-color="rgba(18,241,232,.2)"/><stop offset="1" stop-color="rgba(18,241,232,0)"/>
        </linearGradient>
      </defs>
      ${grid.join('')}
      ${bars}${peakText}
      <path d="${solid('level')} L${x(join).toFixed(1)},${lvBot} L${padL},${lvBot} Z" fill="url(#resLvFill)"/>
      <path d="${solid('level')}" fill="none" stroke="#12f1e8" stroke-width="1.9" stroke-linejoin="round"/>
      ${dashed('level') ? `<path d="${dashed('level')}" fill="none" stroke="#12f1e8" stroke-width="1.9" stroke-linejoin="round" stroke-dasharray="6 4"/>` : ''}
      <path d="${solid('out')}" fill="none" stroke="#4aa3ff" stroke-width="1.5"/>
      ${dashed('out') ? `<path d="${dashed('out')}" fill="none" stroke="#4aa3ff" stroke-width="1.5" stroke-dasharray="6 4"/>` : ''}
      <path d="${solid('inflow')}" fill="none" stroke="#13f6bb" stroke-width="1.5"/>
      ${dashed('inflow') ? `<path d="${dashed('inflow')}" fill="none" stroke="#13f6bb" stroke-width="1.5" stroke-dasharray="6 4"/>` : ''}
      ${splitAt < 0 ? '' : `<line x1="${x(join).toFixed(1)}" y1="${padT}" x2="${x(join).toFixed(1)}" y2="${padT + plotH}" stroke="rgba(248,194,71,.7)" stroke-dasharray="3 3"/>
      <text x="${(x(join) + 4).toFixed(1)}" y="${padT + 12}" fill="#ffdf6e" font-size="11">预报 ${rows.find(d => d.forecastAt)?.forecastAt || ''}</text>`}
      <circle cx="${x(rows.length - 1).toFixed(1)}" cy="${yLv(last.level).toFixed(1)}" r="3.6" fill="#ff595c" stroke="#ffd7d8" stroke-width="1"/>
      <text x="${(x(rows.length - 1) - 6).toFixed(1)}" y="${(yLv(last.level) - 8).toFixed(1)}" text-anchor="end" fill="#ff6b6f" font-size="12" font-weight="600" font-family="Bahnschrift, sans-serif">${last.level.toFixed(2)}</text>
      <text x="${padL}" y="${(padT + 12).toFixed(1)}" fill="#8fc4d2" font-size="11">降雨量 (mm)</text>
      <text x="${padL}" y="${(flowTop + 12).toFixed(1)}" fill="#8fc4d2" font-size="11">流量 (m³/s)</text>
      <text x="${(width - padR)}" y="${(lvTop + 12).toFixed(1)}" text-anchor="end" fill="#8fc4d2" font-size="11">水位 (m)</text>
      <g transform="translate(${padL} ${height - 14})" font-size="11">
        <rect x="0" y="-8" width="9" height="9" fill="rgba(74,163,255,.8)"/>
        <text x="13" y="0" fill="#d5eef6">降雨</text>
        <line x1="48" y1="-3" x2="64" y2="-3" stroke="#12f1e8" stroke-width="2"/>
        <text x="68" y="0" fill="#d5eef6">水位</text>
        <line x1="102" y1="-3" x2="118" y2="-3" stroke="#13f6bb" stroke-width="1.6"/>
        <text x="122" y="0" fill="#d5eef6">入库</text>
        <line x1="154" y1="-3" x2="170" y2="-3" stroke="#4aa3ff" stroke-width="1.6"/>
        <text x="174" y="0" fill="#d5eef6">出库</text>
        ${splitAt < 0 ? '' : `<line x1="210" y1="-3" x2="226" y2="-3" stroke="#d9f9ff" stroke-width="1.6" stroke-dasharray="6 4"/>
        <text x="230" y="0" fill="#ffdf6e">预报</text>`}
      </g>
      ${ticks.join('')}
      <g id="resCursor" style="display:none">
        <line x1="0" y1="${padT}" x2="0" y2="${padT + plotH}" stroke="rgba(255,255,255,.45)" stroke-dasharray="4 3"/>
      </g>`;

    container.textContent = '';
    container.appendChild(svg);

    // 悬浮取值：竖线定位 + 数据卡片
    const tip = document.createElement('div');
    tip.className = 'res-chart-tip';
    tip.hidden = true;
    container.appendChild(tip);
    const cursor = svg.querySelector('#resCursor');
    const overlay = svgEl('rect', { x: padL, y: padT, width: plotW, height: plotH, fill: 'transparent' });
    svg.appendChild(overlay);

    const move = e => {
      const rect = svg.getBoundingClientRect();
      if (!rect.width) return;
      const vx = ((e.clientX - rect.left) * width) / rect.width;
      const i = Math.max(0, Math.min(rows.length - 1, Math.round(((vx - padL) / plotW) * n)));
      const d = rows[i];
      const px = (x(i) / width) * rect.width;
      cursor.style.display = '';
      cursor.querySelector('line').setAttribute('x1', x(i));
      cursor.querySelector('line').setAttribute('x2', x(i));
      tip.hidden = false;
      tip.innerHTML = `
        <b class="tt-title">${d.m}月${d.dd}日 ${d.hh} · ${d.forecast ? '预报' : '实测'}</b>
        <span class="tt-row"><em>时段雨量</em><b>${d.rain.toFixed(1)} mm</b></span>
        <span class="tt-row"><em>水库水位</em><b>${d.level.toFixed(2)} m</b></span>
        <span class="tt-row"><em>库容</em><b>${d.storage.toLocaleString()} 万m³</b></span>
        <span class="tt-row"><em>出库流量</em><b>${d.out.toFixed(1)} m³/s</b></span>
        <span class="tt-row"><em>入库流量</em><b>${d.inflow.toFixed(1)} m³/s</b></span>
        <small class="tt-time">${d.dtText}</small>`;
      const tw = tip.offsetWidth || 190;
      const left = Math.max(6, Math.min(container.clientWidth - tw - 6, px + 14));
      tip.style.left = `${left}px`;
      tip.style.top = '18px';
    };
    overlay.addEventListener('pointermove', move);
    overlay.addEventListener('pointerleave', () => { tip.hidden = true; cursor.style.display = 'none'; });
  }

  /* 雨量在上、水位/流量在下：时段柱向下生长，累计雨量走右轴，下方叠加水位与流量 */
  function stationComboChart(container, rows, opts = {}) {
    const { thresholds = [], showLevel = true, showFlow = false, label = '雨量与水位流量' } = opts;
    const width = Math.max(container.clientWidth || 900, 640);
    const height = 446;
    const padL = 50, padR = 52, padT = 8, padB = 52;
    const rainH = 126, gap = 20;
    const rainTop = padT + 6;
    const levelTop = rainTop + rainH + gap;
    const levelBot = height - padB;
    const levelH = Math.max(80, levelBot - levelTop);
    const plotW = width - padL - padR;
    const n = Math.max(1, rows.length - 1);
    const x = i => padL + (plotW / n) * i;
    const num = (v, d) => (v == null || !Number.isFinite(Number(v)) ? null : Number(v));

    let acc = 0;
    const accRain = rows.map(d => (acc = +((acc + (d.rain || 0)).toFixed(1))));
    const rainMaxRaw = Math.max(...rows.map(d => d.rain || 0), 0.1);
    const rainMax = rainMaxRaw <= 6 ? Math.max(2, Math.ceil(rainMaxRaw)) : Math.max(5, Math.ceil(rainMaxRaw / 5) * 5);
    const accMax = Math.max(5, Math.ceil(Math.max(...accRain, 0.1) / 5) * 5);
    const yRain = v => rainTop + (v / rainMax) * rainH;
    const yAcc = v => rainTop + (v / accMax) * rainH;

    const levels = showLevel ? rows.map(d => num(d.level)).filter(v => v != null) : [];
    const flows = showFlow ? rows.map(d => num(d.flow)).filter(v => v != null) : [];
    const thVals = showLevel ? thresholds.map(t => num(t.value)).filter(v => v != null) : [];
    const lvLo = levels.length ? Math.min(...levels, ...(thVals.length ? thVals : levels)) : 0;
    const lvHi = levels.length ? Math.max(...levels, ...(thVals.length ? thVals : levels)) : 1;
    const lvSpan = (lvHi - lvLo) || 1;
    const lv0 = Math.max(0, lvLo - lvSpan * 0.2);
    const lv1 = lvHi + lvSpan * 0.16;
    const yLv = v => levelTop + levelH - ((v - lv0) / (lv1 - lv0)) * levelH;
    const flLo = flows.length ? Math.min(...flows) : 0;
    const flHi = flows.length ? Math.max(...flows) : 1;
    const flSpan = (flHi - flLo) || 1;
    const fl0 = Math.max(0, flLo - flSpan * 0.15);
    const fl1 = flHi + flSpan * 0.18;
    const yFl = v => levelTop + levelH - ((v - fl0) / (fl1 - fl0)) * levelH;

    const splitAt = rows.findIndex(d => d.forecast);
    const join = splitAt < 0 ? rows.length - 1 : Math.max(0, splitAt - 1);
    const seg = (from, to, pick, yOf) => {
      let d = '';
      for (let i = from; i <= to; i++) {
        const val = pick(rows[i], i);
        if (val == null || !Number.isFinite(val)) continue;
        d += `${d ? 'L' : 'M'}${x(i).toFixed(1)},${yOf(val).toFixed(1)}`;
      }
      return d;
    };
    const axis = (count, yOf, min, max, digits, xPos, anchor, fill) => {
      let out = '';
      for (let i = 0; i <= count; i++) {
        const v = min + ((max - min) / count) * i;
        const yy = yOf(v);
        out += `<text x="${xPos}" y="${(yy + 3).toFixed(1)}" text-anchor="${anchor}" fill="${fill}" font-size="10" font-family="Bahnschrift, sans-serif">${v.toFixed(digits)}</text>`;
      }
      return out;
    };
    const hLines = (count, yOf, min, max) => {
      let out = '';
      for (let i = 0; i <= count; i++) {
        const yy = yOf(min + ((max - min) / count) * i);
        out += `<line x1="${padL}" y1="${yy.toFixed(1)}" x2="${width - padR}" y2="${yy.toFixed(1)}" stroke="rgba(109,217,226,.12)" stroke-dasharray="2 4"/>`;
      }
      return out;
    };

    const barW = Math.max(2.5, Math.min(12, (plotW / Math.max(1, rows.length)) * 0.42));
    const bars = rows.map((d, i) => {
      if (!(d.rain > 0)) return '';
      const top = yRain(0);
      const h = Math.max(1, yRain(d.rain) - top);
      return `<rect x="${(x(i) - barW / 2).toFixed(1)}" y="${top.toFixed(1)}" width="${barW.toFixed(1)}" height="${h.toFixed(1)}" fill="${d.forecast ? 'url(#stRainFc)' : '#3aa0ff'}" opacity=".92"/>`;
    }).join('');
    const accSolid = seg(0, join, (_, i) => accRain[i], yAcc);
    const accDash = splitAt < 0 ? '' : seg(join, rows.length - 1, (_, i) => accRain[i], yAcc);
    const lvSolid = showLevel ? seg(0, join, d => num(d.level), yLv) : '';
    const lvDash = showLevel && splitAt >= 0 ? seg(join, rows.length - 1, d => num(d.level), yLv) : '';
    const flSolid = showFlow ? seg(0, join, d => num(d.flow), yFl) : '';
    const flDash = showFlow && splitAt >= 0 ? seg(join, rows.length - 1, d => num(d.flow), yFl) : '';
    const area = lvSolid
      ? `<path d="${lvSolid} L${x(join).toFixed(1)},${(levelTop + levelH).toFixed(1)} L${x(0).toFixed(1)},${(levelTop + levelH).toFixed(1)} Z" fill="url(#stFill)"/>`
      : '';
    const th = showLevel ? thresholds.map(t => {
      const v = num(t.value);
      if (v == null || v < lv0 || v > lv1) return '';
      const yy = yLv(v);
      return `<line x1="${padL}" y1="${yy.toFixed(1)}" x2="${width - padR}" y2="${yy.toFixed(1)}" stroke="${t.color}" stroke-width="1.1" stroke-dasharray="5 4"/>
        <text x="${padL + 4}" y="${(yy - 4).toFixed(1)}" fill="${t.color}" font-size="10">${t.name} ${v.toFixed(2)}</text>`;
    }).join('') : '';
    const mark = splitAt < 0 ? '' : `<line x1="${x(join).toFixed(1)}" y1="${rainTop}" x2="${x(join).toFixed(1)}" y2="${(levelTop + levelH).toFixed(1)}" stroke="rgba(248,194,71,.7)" stroke-dasharray="3 3"/>
      <text x="${(x(join) + 4).toFixed(1)}" y="${(rainTop + 12).toFixed(1)}" fill="#ffdf6e" font-size="11">预报</text>`;
    const ticks = [];
    const step = Math.max(1, Math.ceil(rows.length / 8));
    rows.forEach((d, i) => {
      if (i % step !== 0 && i !== rows.length - 1) return;
      const lb = d.hh === '00:00' ? `${d.m}-${d.dd} ${d.hh}` : d.hh;
      ticks.push(`<text x="${x(i).toFixed(1)}" y="${height - 32}" text-anchor="middle" fill="rgba(120,169,187,.9)" font-size="9.5">${lb}</text>`);
    });

    const svg = svgEl('svg', { viewBox: `0 0 ${width} ${height}`, width: '100%', height: String(height), class: 'is-combo', role: 'img', 'aria-label': label });
    svg.innerHTML = `
      <defs>
        <linearGradient id="stFill" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stop-color="rgba(18,241,232,.28)"/><stop offset="1" stop-color="rgba(18,241,232,0)"/>
        </linearGradient>
        <pattern id="stRainFc" width="5" height="5" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
          <rect width="5" height="5" fill="rgba(58,160,255,.28)"/>
          <line x1="0" y1="0" x2="0" y2="5" stroke="#7ec8ff" stroke-width="1.6"/>
        </pattern>
      </defs>
      <text x="8" y="${rainTop + 4}" fill="#8fc4d2" font-size="11">雨量 mm</text>
      <text x="${width - 8}" y="${rainTop + 4}" text-anchor="end" fill="#ffd76a" font-size="11">累计 mm</text>
      <text x="8" y="${levelTop + 4}" fill="#9ffcf6" font-size="11">${showLevel ? '水位 m' : '流量 m³/s'}</text>
      ${showLevel && showFlow ? `<text x="${width - 8}" y="${levelTop + 4}" text-anchor="end" fill="#f8c247" font-size="11">流量 m³/s</text>` : ''}
      ${hLines(4, yRain, 0, rainMax)}
      ${axis(4, yRain, 0, rainMax, rainMax <= 10 ? 1 : 0, padL - 6, 'end', '#78a9bb')}
      ${axis(4, yAcc, 0, accMax, 0, width - padR + 6, 'start', '#ffd76a')}
      ${bars}
      ${accSolid ? `<path d="${accSolid}" fill="none" stroke="#ffd76a" stroke-width="1.8" stroke-linejoin="round"/>` : ''}
      ${accDash ? `<path d="${accDash}" fill="none" stroke="#ffd76a" stroke-width="1.8" stroke-dasharray="6 4" stroke-linejoin="round"/>` : ''}
      <line x1="${padL}" y1="${(rainTop + rainH + gap / 2).toFixed(1)}" x2="${width - padR}" y2="${(rainTop + rainH + gap / 2).toFixed(1)}" stroke="rgba(109,217,226,.28)"/>
      ${hLines(4, showLevel ? yLv : yFl, showLevel ? lv0 : fl0, showLevel ? lv1 : fl1)}
      ${showLevel ? axis(4, yLv, lv0, lv1, 2, padL - 6, 'end', '#9ffcf6') : axis(4, yFl, fl0, fl1, 0, padL - 6, 'end', '#f8c247')}
      ${showLevel && showFlow ? axis(4, yFl, fl0, fl1, 0, width - padR + 6, 'start', '#f8c247') : ''}
      ${area}
      ${th}
      ${lvSolid ? `<path d="${lvSolid}" fill="none" stroke="#12f1e8" stroke-width="2" stroke-linejoin="round"/>` : ''}
      ${lvDash ? `<path d="${lvDash}" fill="none" stroke="#12f1e8" stroke-width="2" stroke-dasharray="6 4" stroke-linejoin="round"/>` : ''}
      ${flSolid ? `<path d="${flSolid}" fill="none" stroke="#f8c247" stroke-width="1.8" stroke-linejoin="round"/>` : ''}
      ${flDash ? `<path d="${flDash}" fill="none" stroke="#f8c247" stroke-width="1.8" stroke-dasharray="6 4" stroke-linejoin="round"/>` : ''}
      ${mark}
      ${ticks.join('')}
      <g transform="translate(${padL} ${height - 10})" font-size="11">
        <rect x="0" y="-8" width="9" height="9" fill="#3aa0ff"/><text x="13" y="0" fill="#b7dbe6">时段雨量</text>
        <line x1="74" y1="-3" x2="90" y2="-3" stroke="#ffd76a" stroke-width="2"/><text x="94" y="0" fill="#ffd76a">累计雨量</text>
        ${showLevel ? `<line x1="164" y1="-3" x2="180" y2="-3" stroke="#12f1e8" stroke-width="2"/><text x="184" y="0" fill="#9ffcf6">水位</text>` : ''}
        ${showFlow ? `<line x1="${showLevel ? 228 : 164}" y1="-3" x2="${showLevel ? 244 : 180}" y2="-3" stroke="#f8c247" stroke-width="2"/><text x="${showLevel ? 248 : 184}" y="0" fill="#f8c247">流量</text>` : ''}
      </g>
      <g id="stCursor" style="display:none">
        <line x1="0" y1="${rainTop}" x2="0" y2="${levelTop + levelH}" stroke="rgba(255,255,255,.45)" stroke-dasharray="4 3"/>
      </g>`;

    container.textContent = '';
    container.appendChild(svg);
    const tip = document.createElement('div');
    tip.className = 'res-chart-tip';
    tip.hidden = true;
    container.appendChild(tip);
    const cursor = svg.querySelector('#stCursor');
    const overlay = svgEl('rect', { x: padL, y: rainTop, width: plotW, height: levelTop + levelH - rainTop, fill: 'transparent' });
    svg.appendChild(overlay);
    overlay.addEventListener('pointermove', e => {
      const rect = svg.getBoundingClientRect();
      if (!rect.width) return;
      const vx = ((e.clientX - rect.left) * width) / rect.width;
      const i = Math.max(0, Math.min(rows.length - 1, Math.round(((vx - padL) / plotW) * n)));
      const d = rows[i];
      cursor.style.display = '';
      cursor.querySelector('line').setAttribute('x1', x(i));
      cursor.querySelector('line').setAttribute('x2', x(i));
      const thRows = showLevel ? thresholds.map(t => `<span class="tt-row"><em>${t.name}水位</em><b>${Number(t.value).toFixed(2)} m</b></span>`).join('') : '';
      tip.hidden = false;
      tip.innerHTML = `
        <b class="tt-title">${d.m}月${d.dd}日 ${d.hh} · ${d.forecast ? '预报' : '实测'}</b>
        <span class="tt-row"><em>雨量</em><b>${Number(d.rain || 0).toFixed(1)} mm</b></span>
        <span class="tt-row"><em>累计降雨</em><b>${accRain[i].toFixed(1)} mm</b></span>
        ${showLevel && num(d.level) != null ? `<span class="tt-row"><em>水位</em><b>${num(d.level).toFixed(2)} m</b></span>` : ''}
        ${showFlow && num(d.flow) != null ? `<span class="tt-row"><em>流量</em><b>${num(d.flow).toFixed(1)} m³/s</b></span>` : ''}
        ${thRows}
        <small class="tt-time">${d.dtText}</small>`;
      const px = (x(i) / width) * rect.width;
      const tw = tip.offsetWidth || 190;
      tip.style.left = `${Math.max(6, Math.min(container.clientWidth - tw - 6, px + 14))}px`;
      tip.style.top = '8px';
    });
    overlay.addEventListener('pointerleave', () => { tip.hidden = true; cursor.style.display = 'none'; });
  }

  /* 水位站 / 流量站过程线：站点详情统一的图表样式（网格、阈值、悬浮取值） */
  function stationChart(container, rows, opts = {}) {
    if (opts.mode === 'all') {
      stationComboChart(container, rows, opts);
      return;
    }
    const { mode = 'level', thresholds = [], label = '水位过程' } = opts;
    const unit = mode === 'flow' ? 'm³/s' : 'm';
    const width = Math.max(container.clientWidth || 900, 520);
    const height = 320;
    const padL = 54, padR = 52, padT = 16, padB = 50;
    const plotW = width - padL - padR;
    const plotH = height - padT - padB;

    const isRain = mode === 'rain';
    const key = isRain ? 'rain' : (mode === 'flow' ? 'flow' : 'level');
    let accSum = 0;
    const accRain = isRain ? rows.map(d => (accSum = +(accSum + (d.rain || 0)).toFixed(1))) : [];
    const vals = isRain
      ? [...rows.map(d => d.rain || 0), ...accRain]
      : rows.map(d => d[key]).filter(v => v != null);
    const vMin = Math.min(...vals), vMax = Math.max(...vals);
    const span = (vMax - vMin) || 1;
    const min = isRain ? 0 : Math.max(0, vMin - span * 0.25);
    const rainTop = vMax <= 6 ? Math.max(2, Math.ceil(vMax)) : Math.max(5, Math.ceil(vMax / 5) * 5);
    const max = isRain ? rainTop : vMax + span * 0.2;

    const n = Math.max(1, rows.length - 1);
    const x = i => padL + (plotW / n) * i;
    const y = v => padT + plotH - ((v - min) / (max - min)) * plotH;
    const color = isRain ? '#13f6bb' : (mode === 'flow' ? '#f8c247' : '#12f1e8');

    const grid = [];
    for (let i = 0; i <= 4; i++) {
      const v = min + ((max - min) / 4) * i;
      const yy = y(v);
      grid.push(`<line x1="${padL}" y1="${yy.toFixed(1)}" x2="${width - padR}" y2="${yy.toFixed(1)}" stroke="rgba(109,217,226,.14)" stroke-dasharray="2 4"/>`);
      grid.push(`<text x="${padL - 6}" y="${(yy + 4).toFixed(1)}" text-anchor="end" fill="#78a9bb" font-size="10.5" font-family="Bahnschrift, sans-serif">${v.toFixed(isRain ? (rainTop <= 10 ? 1 : 0) : (mode === 'flow' ? 0 : 2))}</text>`);
    }

    const ticks = [];
    const step = Math.max(1, Math.ceil(rows.length / 8));
    rows.forEach((d, i) => {
      if (i % step !== 0 && i !== rows.length - 1) return;
      const lb = d.hh === '00:00' ? `${d.m}-${d.dd} ${d.hh}` : d.hh;
      ticks.push(`<text x="${x(i).toFixed(1)}" y="${height - 30}" text-anchor="middle" fill="rgba(120,169,187,.9)" font-size="9.5">${lb}</text>`);
    });

    const splitAt = rows.findIndex(d => d.forecast);
    const join = splitAt < 0 ? rows.length - 1 : Math.max(0, splitAt - 1);
    const seg = (from, to, arr) => {
      let d = '';
      for (let i = from; i <= to; i++) {
        const val = arr ? arr[i] : rows[i][key];
        if (val == null) continue;
        d += `${d ? 'L' : 'M'}${x(i).toFixed(1)},${y(val).toFixed(1)}`;
      }
      return d;
    };
    const solidPath = seg(0, join);
    const dashPath = splitAt < 0 ? '' : seg(join, rows.length - 1);
    const accSolid = isRain ? seg(0, join, accRain) : '';
    const accDash = isRain && splitAt >= 0 ? seg(join, rows.length - 1, accRain) : '';
    const last = rows[rows.length - 1];
    const lastV = last[key];

    const th = thresholds.map(t => {
      const yy = y(t.value);
      return `<line x1="${padL}" y1="${yy.toFixed(1)}" x2="${width - padR}" y2="${yy.toFixed(1)}" stroke="${t.color}" stroke-width="1" stroke-dasharray="5 4" opacity=".85"/>
        <text x="${(padL + 4)}" y="${(yy - 5).toFixed(1)}" fill="${t.color}" font-size="10">${t.name} ${t.value.toFixed(2)} ${unit}</text>`;
    }).join('');

    const barW = Math.max(3, Math.min(18, (plotW / Math.max(1, rows.length)) * 0.45));
    const bars = isRain ? rows.map((d, i) => d.rain > 0
      ? `<rect x="${(x(i) - barW / 2).toFixed(1)}" y="${y(d.rain).toFixed(1)}" width="${barW.toFixed(1)}" height="${(padT + plotH - y(d.rain)).toFixed(1)}" fill="${d.forecast ? 'url(#stRainFc)' : 'url(#stRainBar)'}" stroke="${d.forecast ? 'rgba(248,194,71,.95)' : 'none'}" stroke-dasharray="${d.forecast ? '3 2' : '0'}" rx="1.5"><title>${d.mmdd} ${d.hh} ${d.forecast ? '预报' : '实测'}雨量 ${d.rain.toFixed(1)} mm · 累计 ${accRain[i].toFixed(1)} mm</title></rect>`
      : '').join('') : '';
    const mark = splitAt < 0 ? '' : `<line x1="${x(join).toFixed(1)}" y1="${padT}" x2="${x(join).toFixed(1)}" y2="${padT + plotH}" stroke="rgba(248,194,71,.7)" stroke-dasharray="3 3"/>
      <text x="${(x(join) + 4).toFixed(1)}" y="${padT + 12}" fill="#ffdf6e" font-size="11">预报 ${rows.find(d => d.forecastAt)?.forecastAt || ''}</text>`;

    const rainMarkup = `
      ${bars}
      ${accSolid ? `<path d="${accSolid}" fill="none" stroke="#f8c247" stroke-width="2.2" stroke-linejoin="round"/>` : ''}
      ${accDash ? `<path d="${accDash}" fill="none" stroke="#f8c247" stroke-width="2.2" stroke-linejoin="round" stroke-dasharray="6 4"/>` : ''}
      ${mark}`;

    const lineMarkup = `
      <path d="${solidPath} L${x(join).toFixed(1)},${padT + plotH} L${padL},${padT + plotH} Z" fill="url(#stFill)"/>
      <path d="${solidPath}" fill="none" stroke="${color}" stroke-width="2" stroke-linejoin="round"/>
      ${dashPath ? `<path d="${dashPath}" fill="none" stroke="${color}" stroke-width="2" stroke-linejoin="round" stroke-dasharray="6 4"/>` : ''}
      ${rows.map((d, i) => (d[key] == null ? '' : `<circle cx="${x(i).toFixed(1)}" cy="${y(d[key]).toFixed(1)}" r="2" fill="#04202c" stroke="${d.forecast ? '#ffdf6e' : color}" stroke-width="1.2"><title>${d.mmdd} ${d.hh} ${d.forecast ? '预报' : '实测'} ${d[key].toFixed(2)} ${unit}</title></circle>`)).join('')}
      ${lastV == null ? '' : `<circle cx="${x(rows.length - 1).toFixed(1)}" cy="${y(lastV).toFixed(1)}" r="3.6" fill="#ff595c" stroke="#ffd7d8" stroke-width="1"/>
      <text x="${(x(rows.length - 1) - 6).toFixed(1)}" y="${(y(lastV) - 8).toFixed(1)}" text-anchor="end" fill="#ff6b6f" font-size="12" font-weight="600" font-family="Bahnschrift, sans-serif">${mode === 'flow' ? lastV.toFixed(0) : lastV.toFixed(2)}</text>`}
      ${mark}`;

    const svg = svgEl('svg', { viewBox: `0 0 ${width} ${height}`, width: '100%', height: String(height), role: 'img', 'aria-label': label });
    svg.innerHTML = `
      <defs>
        <linearGradient id="stFill" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stop-color="${mode === 'flow' ? 'rgba(248,194,71,.3)' : 'rgba(18,241,232,.28)'}"/>
          <stop offset="1" stop-color="${mode === 'flow' ? 'rgba(248,194,71,0)' : 'rgba(18,241,232,0)'}"/>
        </linearGradient>
        <linearGradient id="stRainBar" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stop-color="#22eb9c"/><stop offset="1" stop-color="rgba(14,110,96,.55)"/>
        </linearGradient>
        <pattern id="stRainFc" width="5" height="5" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
          <rect width="5" height="5" fill="rgba(248,194,71,.24)"/>
          <line x1="0" y1="0" x2="0" y2="5" stroke="#f8c247" stroke-width="1.8"/>
        </pattern>
      </defs>
      ${grid.join('')}
      ${th}
      ${isRain ? rainMarkup : lineMarkup}
      <text x="${padL}" y="${(padT + 12).toFixed(1)}" fill="#8fc4d2" font-size="11">${isRain ? '降雨量 (mm)' : (mode === 'flow' ? '流量 (m³/s)' : '水位 (m)')}</text>
      <g transform="translate(${padL} ${height - 12})" font-size="11">
        ${isRain
          ? `<line x1="0" y1="-4" x2="16" y2="-4" stroke="#f8c247" stroke-width="2"/><circle cx="8" cy="-4" r="2.5" fill="#f8c247"/><text x="22" y="0" fill="#ffd76a">累计降雨量</text>
             <rect x="100" y="-9" width="9" height="9" rx="1.5" fill="#22eb9c"/><text x="114" y="0" fill="#d5eef6">时段降雨量</text>`
          : `<line x1="0" y1="-4" x2="16" y2="-4" stroke="${color}" stroke-width="2"/><text x="22" y="0" fill="#d5eef6">${splitAt < 0 ? label : '实测实线'}</text>`}
        ${splitAt < 0 ? '' : `<line x1="${isRain ? 186 : 86}" y1="-4" x2="${isRain ? 202 : 102}" y2="-4" stroke="${isRain ? '#ffdf6e' : color}" stroke-width="2" stroke-dasharray="6 4"/>
        <text x="${isRain ? 208 : 108}" y="0" fill="#ffdf6e">预报虚线</text>`}
      </g>
      ${ticks.join('')}
      <g id="stCursor" style="display:none">
        <line x1="0" y1="${padT}" x2="0" y2="${padT + plotH}" stroke="rgba(255,255,255,.45)" stroke-dasharray="4 3"/>
      </g>`;

    container.textContent = '';
    container.appendChild(svg);

    const tip = document.createElement('div');
    tip.className = 'res-chart-tip';
    tip.hidden = true;
    container.appendChild(tip);
    const cursor = svg.querySelector('#stCursor');
    const overlay = svgEl('rect', { x: padL, y: padT, width: plotW, height: plotH, fill: 'transparent' });
    svg.appendChild(overlay);

    overlay.addEventListener('pointermove', e => {
      const rect = svg.getBoundingClientRect();
      if (!rect.width) return;
      const vx = ((e.clientX - rect.left) * width) / rect.width;
      const i = Math.max(0, Math.min(rows.length - 1, Math.round(((vx - padL) / plotW) * n)));
      const d = rows[i];
      cursor.style.display = '';
      cursor.querySelector('line').setAttribute('x1', x(i));
      cursor.querySelector('line').setAttribute('x2', x(i));
      tip.hidden = false;
      tip.innerHTML = `
        <b class="tt-title">${d.m}月${d.dd}日 ${d.hh} · ${d.forecast ? '预报' : '实测'}</b>
        ${isRain
          ? `<span class="tt-row"><em>累计降雨量</em><b>${accRain[i].toFixed(1)} mm</b></span>
             <span class="tt-row"><em>时段降雨量</em><b>${d.rain.toFixed(1)} mm</b></span>`
          : `<span class="tt-row"><em>${mode === 'flow' ? '流量' : '水位'}</em><b>${mode === 'flow' ? `${d.flow.toFixed(1)} m³/s` : `${d.level.toFixed(2)} m`}</b></span>`}
        ${d.forecast ? `<span class="tt-row"><em>${isRain ? '起报后累计' : '较起报'}</em><b>${isRain ? `${Number(d.rainAfter ?? d.rain).toFixed(1)} mm` : (mode === 'flow' ? (d.vsFlow > 0 ? '+' : '') + Number(d.vsFlow || 0).toFixed(1) : (d.vsLevel > 0 ? '+' : '') + Number(d.vsLevel || 0).toFixed(2))}</b></span>` : ''}
        <small class="tt-time">${d.dtText}</small>`;
      const px = (x(i) / width) * rect.width;
      const tw = tip.offsetWidth || 190;
      tip.style.left = `${Math.max(6, Math.min(container.clientWidth - tw - 6, px + 14))}px`;
      tip.style.top = '18px';
    });
    overlay.addEventListener('pointerleave', () => { tip.hidden = true; cursor.style.display = 'none'; });
  }

  /* 闸站过程线：左轴闸上/闸下水位，右轴过闸流量；图例在曲线下方 */
  function gateChart(container, rows, opts = {}) {
    const { hasDown = true, mark = '' } = opts;
    const width = Math.max(container.clientWidth || 900, 560);
    const height = 340;
    const padL = 48, padR = 52, padT = 16, padB = 58;
    const plotW = width - padL - padR;
    const plotH = height - padT - padB;
    const n = Math.max(1, rows.length - 1);
    const x = i => padL + (plotW / n) * i;

    const ups = rows.map(d => d.up);
    const downs = hasDown ? rows.map(d => d.down) : [];
    const flows = rows.map(d => d.flow || 0);
    let lvMin = Math.min(...ups, ...(downs.length ? downs : ups));
    let lvMax = Math.max(...ups, ...(downs.length ? downs : ups));
    if (lvMax - lvMin < 0.4) { lvMin -= 0.25; lvMax += 0.25; }
    else { const span = lvMax - lvMin; lvMin -= span * 0.12; lvMax += span * 0.12; }
    const flowMax = Math.max(10, Math.ceil(Math.max(...flows, 1) / 10) * 10);
    const yLv = v => padT + plotH - ((v - lvMin) / (lvMax - lvMin)) * plotH;
    const yFlow = v => padT + plotH - (v / flowMax) * plotH;

    const splitAt = rows.findIndex(d => d.forecast);
    const join = splitAt < 0 ? rows.length - 1 : Math.max(0, splitAt - 1);
    const seg = (key, mapY, from, to) => {
      let d = '';
      for (let i = from; i <= to; i++) {
        const v = rows[i][key];
        if (v == null) continue;
        d += `${d ? 'L' : 'M'}${x(i).toFixed(1)},${mapY(v).toFixed(1)}`;
      }
      return d;
    };
    const linePair = (key, mapY, color, widthPx) => {
      const solid = seg(key, mapY, 0, join);
      const dash = splitAt < 0 ? '' : seg(key, mapY, join, rows.length - 1);
      return `${solid ? `<path d="${solid}" fill="none" stroke="${color}" stroke-width="${widthPx}" stroke-linejoin="round"/>` : ''}
        ${dash ? `<path d="${dash}" fill="none" stroke="${color}" stroke-width="${widthPx}" stroke-linejoin="round" stroke-dasharray="6 4"/>` : ''}`;
    };

    const grid = [];
    for (let i = 0; i <= 4; i++) {
      const lv = lvMin + ((lvMax - lvMin) / 4) * i;
      const flow = (flowMax / 4) * i;
      const yy = yLv(lv);
      grid.push(`<line x1="${padL}" y1="${yy.toFixed(1)}" x2="${width - padR}" y2="${yy.toFixed(1)}" stroke="rgba(109,217,226,.14)" stroke-dasharray="2 4"/>`);
      grid.push(`<text x="${padL - 6}" y="${(yy + 4).toFixed(1)}" text-anchor="end" fill="#78a9bb" font-size="10.5" font-family="Bahnschrift, sans-serif">${lv.toFixed(2)}</text>`);
      grid.push(`<text x="${width - padR + 6}" y="${(yFlow(flow) + 4).toFixed(1)}" fill="#7eb6ff" font-size="10.5" font-family="Bahnschrift, sans-serif">${Math.round(flow)}</text>`);
    }
    const step = Math.max(1, Math.ceil(rows.length / 8));
    const ticks = [];
    rows.forEach((d, i) => {
      if (i % step !== 0 && i !== rows.length - 1) return;
      const lb = d.hh === '00:00' ? `${d.mmdd}` : `${d.mmdd.slice(d.mmdd.indexOf('-') + 1)} ${d.hh.slice(0, 2)}`;
      ticks.push(`<text x="${x(i).toFixed(1)}" y="${height - 36}" text-anchor="middle" fill="rgba(120,169,187,.9)" font-size="9.5">${lb}</text>`);
    });
    const splitMark = splitAt < 0 ? '' : `<line x1="${x(join).toFixed(1)}" y1="${padT}" x2="${x(join).toFixed(1)}" y2="${padT + plotH}" stroke="rgba(248,194,71,.7)" stroke-dasharray="3 3"/>
      <text x="${(x(join) + 4).toFixed(1)}" y="${padT + 12}" fill="#ffdf6e" font-size="11">${mark || '预报'}</text>`;

    const svg = svgEl('svg', { viewBox: `0 0 ${width} ${height}`, width: '100%', height: String(height), role: 'img', 'aria-label': '闸上水位、闸下水位与过闸流量过程线' });
    svg.innerHTML = `
      <text x="${padL}" y="12" fill="#8fc4d2" font-size="11">水位 (m)</text>
      <text x="${width - padR}" y="12" text-anchor="end" fill="#7eb6ff" font-size="11">流量 (m³/s)</text>
      ${grid.join('')}
      ${linePair('up', yLv, '#12f1e8', 2)}
      ${hasDown ? linePair('down', yLv, '#f8c247', 2) : ''}
      ${linePair('flow', yFlow, '#4aa3ff', 1.8)}
      ${splitMark}
      ${ticks.join('')}
      <g transform="translate(${padL} ${height - 14})" font-size="11" aria-label="图例">
        <line x1="0" y1="-4" x2="16" y2="-4" stroke="#12f1e8" stroke-width="2"/>
        <text x="22" y="0" fill="#d5eef6">闸上水位</text>
        ${hasDown ? `<line x1="86" y1="-4" x2="102" y2="-4" stroke="#f8c247" stroke-width="2"/>
        <text x="108" y="0" fill="#d5eef6">闸下水位</text>` : ''}
        <line x1="${hasDown ? 176 : 86}" y1="-4" x2="${hasDown ? 192 : 102}" y2="-4" stroke="#4aa3ff" stroke-width="2"/>
        <text x="${hasDown ? 198 : 108}" y="0" fill="#d5eef6">过闸流量</text>
        ${splitAt < 0 ? '' : `<line x1="${hasDown ? 270 : 180}" y1="-4" x2="${hasDown ? 286 : 196}" y2="-4" stroke="#d9f9ff" stroke-width="1.6" stroke-dasharray="6 4"/>
        <text x="${hasDown ? 292 : 202}" y="0" fill="#ffdf6e">预报</text>`}
      </g>`;
    container.textContent = '';
    container.appendChild(svg);
  }

  return { bars, line, ring, capacityCurve, reservoirChart, stationChart, gateChart };
})();
