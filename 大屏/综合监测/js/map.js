/* 综合监测一张图：卫星底图 + 专题图层标记，与态势总览坐标体系统一 */
window.MonitorMap = (() => {
  const VB = { x: 150, y: 25, w: 780, h: 930 };
  const C = { x: 540, y: 490 };
  const BASE = { s: 1.06, tx: -32.4, ty: -25.4 };
  const SATELLITE = { x: -62.4, y: -360, w: 1204.8, h: 1700 };
  const SATELLITE_IMAGE = new URL('../../态势总览/assets/images/yuyao-satellite-context.jpg', document.currentScript.src).href;

  let svg, viewport, overlay;
  let state = { ...BASE };
  let angle = { bearing: 0, tilt: 0 };
  let onSelect = null;

  const SHAPE = {
    rain: '<path class="pin-body" d="M0 11C-4 6.4-6.6 3.2-6.6 0a6.6 6.6 0 0 1 13.2 0c0 3.2-2.6 6.4-6.6 11z"/>',
    reservoir: '<rect class="pin-body" x="-11" y="-11" width="22" height="22" rx="4.5"/>',
    section: '<path class="pin-body" d="M-10.5-7.5H10.5l1.4 7.5-1.4 7.5H-10.5l-1.4-7.5z"/>',
    gate: '<path class="pin-body" d="M0 -11.4 9.8 -5.7v11.4L0 11.4-9.8 5.7v-11.4z"/>',
    pump: '<circle class="pin-body" r="10.2"/>',
    warehouse: '<path class="pin-body" d="M0-11 11-4.5v12.5H-11V-4.5z"/>',
    shelter: '<path class="pin-body" d="M0-11.2 10.5-5.2v12.4H-10.5V-5.2z"/>',
    keyobj: '<path class="pin-body" d="M0-12 10.4 6.8H-10.4z"/>'
  };

  function applyCamera() {
    const cam = svg.querySelector('#camRoot');
    if (!cam) return;
    const rad = angle.bearing * Math.PI / 180;
    const skew = Math.tan(angle.tilt * Math.PI / 180) * 0.35;
    cam.setAttribute('transform',
      `translate(${C.x} ${C.y}) rotate(${angle.bearing}) matrix(1 0 ${skew} ${1 - angle.tilt / 180} 0 0) translate(${-C.x} ${-C.y}) translate(${state.tx} ${state.ty}) scale(${state.s})`);
    const needle = document.getElementById('camNeedle');
    if (needle) needle.setAttribute('transform', `rotate(${-angle.bearing})`);
    const tiltVal = document.getElementById('camTiltVal');
    if (tiltVal) tiltVal.textContent = `倾角 ${angle.tilt}°`;
  }

  function buildBase() {
    const b = window.GEO.boundary;
    const { x, y, w, h } = SATELLITE;
    svg.innerHTML = `
      <defs>
        <filter id="satTone"><feColorMatrix type="matrix" values="
          .55 .15 .15 0 .02
          .12 .62 .18 0 .04
          .10 .22 .70 0 .08
          0 0 0 1 0"/></filter>
        <clipPath id="clipYY"><path d="${b}"/></clipPath>
        <radialGradient id="ringGlow" cx="50%" cy="50%" r="50%">
          <stop offset=".62" stop-color="rgba(18,241,232,0)"/>
          <stop offset=".82" stop-color="rgba(18,241,232,.07)"/>
          <stop offset="1" stop-color="rgba(18,241,232,0)"/>
        </radialGradient>
      </defs>
      <g id="camRoot">
        <image href="${SATELLITE_IMAGE}" x="${x}" y="${y}" width="${w}" height="${h}"
          preserveAspectRatio="none" filter="url(#satTone)" opacity=".92"/>
        <path d="${b}" fill="rgba(4,24,40,.18)" stroke="rgba(127,251,245,.78)" stroke-width="2.4"/>
        <path d="${b}" fill="none" stroke="rgba(34,187,207,.35)" stroke-width="6" opacity=".55"/>
        <g id="basinLayer" class="ly" data-ly="ly-basin"></g>
        <g id="townLayer" class="ly" data-ly="ly-town" hidden></g>
        <g id="vizLayer"></g>
        <g id="overlayLayer"></g>
        <g id="locateLayer"></g>
      </g>`;
    overlay = svg.querySelector('#overlayLayer');
    drawBasins();
  }

  function drawBasins() {
    const layer = svg.querySelector('#basinLayer');
    if (!layer) return;
    const zones = [
      { d: 'M360 280 L480 260 L520 360 L420 400 Z', c: '#22bbcf' },
      { d: 'M480 420 L620 400 L660 520 L520 540 Z', c: '#13f6bb' },
      { d: 'M620 480 L780 500 L760 620 L640 600 Z', c: '#ff9d38' },
      { d: 'M400 620 L560 600 L540 760 L400 760 Z', c: '#c084fc' },
      { d: 'M340 200 L460 180 L480 280 L360 300 Z', c: '#7ffbf5' }
    ];
    layer.innerHTML = zones.map(z =>
      `<path d="${z.d}" fill="${z.c}" fill-opacity=".08" stroke="${z.c}" stroke-width="1.6" stroke-opacity=".75"/>`
    ).join('');
  }

  function statusClass(status) {
    if (!status) return 'is-normal';
    if (/超设计|超保证|紧张|重点盯防/.test(status)) return 'is-danger';
    if (/超汛限|超警戒|运行/.test(status)) return 'is-warn';
    if (/关闸|停运|空闲/.test(status)) return 'is-muted';
    return 'is-normal';
  }

  function pin(item, kind, label) {
    const cls = statusClass(item.status);
    const shape = SHAPE[kind] || SHAPE.rain;
    const lab = label
      ? `<g class="bubble" transform="translate(0 -22)">
           <rect x="${-Math.max(28, label.length * 5.2)}" y="-14" width="${Math.max(56, label.length * 10.4)}" height="18" rx="4" fill="rgba(255,255,255,.94)"/>
           <text text-anchor="middle" y="-1" fill="#062433" font-size="11" font-family="Bahnschrift, Microsoft YaHei, sans-serif">${label}</text>
         </g>`
      : '';
    return `<g class="pin ${cls}" data-id="${item.id}" transform="translate(${item.x} ${item.y})" role="button" tabindex="0">
      ${shape}
      <circle r="2.2" fill="#eafeff"/>
      ${lab}
    </g>`;
  }

  function setPublicLayer(id, on) {
    const el = svg.querySelector(`[data-ly="${id}"]`);
    if (el) el.hidden = !on;
  }

  function setViz(mode) {
    const layer = svg.querySelector('#vizLayer');
    if (!layer) return;
    if (!mode) { layer.innerHTML = ''; return; }
    const cells = [];
    if (mode === 'viz-grid') {
      for (let i = 0; i < 8; i++) {
        for (let j = 0; j < 10; j++) {
          const x = 300 + i * 60, y = 180 + j * 70;
          cells.push(`<text x="${x}" y="${y}" fill="rgba(255,255,255,.78)" font-size="11" text-anchor="middle">0</text>`);
        }
      }
    } else if (mode === 'viz-iso') {
      cells.push(`<path d="M320 300 Q480 220 640 300 T900 420" fill="none" stroke="rgba(19,246,187,.45)" stroke-width="18" opacity=".5"/>`);
      cells.push(`<path d="M340 420 Q520 360 700 450 T880 560" fill="none" stroke="rgba(255,223,110,.4)" stroke-width="22" opacity=".45"/>`);
      cells.push(`<path d="M380 620 Q520 560 640 680" fill="none" stroke="rgba(255,157,56,.35)" stroke-width="26" opacity=".4"/>`);
    } else if (mode === 'viz-cloud') {
      cells.push(`<ellipse cx="520" cy="420" rx="180" ry="90" fill="rgba(180,220,255,.18)"/>`);
      cells.push(`<ellipse cx="640" cy="560" rx="140" ry="70" fill="rgba(160,200,255,.14)"/>`);
    } else if (mode === 'viz-radar') {
      cells.push(`<circle cx="540" cy="480" r="120" fill="none" stroke="rgba(19,246,187,.35)" stroke-width="1.5"/>`);
      cells.push(`<circle cx="540" cy="480" r="200" fill="none" stroke="rgba(19,246,187,.22)" stroke-width="1.5"/>`);
      cells.push(`<path d="M540 480 L660 360" stroke="rgba(248,194,71,.55)" stroke-width="2"/>`);
    } else if (mode === 'viz-typhoon') {
      cells.push(`<g transform="translate(780 220)">
        <circle r="28" fill="none" stroke="#f8c247" stroke-width="2"/>
        <circle r="10" fill="rgba(248,194,71,.35)" stroke="#ffdf6e"/>
        <text y="48" text-anchor="middle" fill="#ffdf6e" font-size="12">暂无影响</text>
      </g>`);
    }
    layer.innerHTML = cells.join('');
  }

  function render(markers, vizMode) {
    setViz(vizMode);
    overlay.innerHTML = markers.map(m => pin(m.item, m.kind, m.label)).join('');
    overlay.querySelectorAll('.pin').forEach(g => {
      g.addEventListener('click', () => {
        overlay.querySelectorAll('.pin').forEach(p => p.classList.remove('is-sel'));
        g.classList.add('is-sel');
        const id = g.dataset.id;
        onSelect && onSelect(id);
        document.dispatchEvent(new CustomEvent('mapopen', { detail: { id } }));
      });
    });
  }

  function locate(id) {
    const g = overlay.querySelector(`[data-id="${id}"]`);
    if (!g) return;
    const t = g.getAttribute('transform').match(/translate\(([^ ]+) ([^)]+)\)/);
    if (!t) return;
    const px = +t[1], py = +t[2];
    const s = 1.55;
    state.s = s;
    state.tx = C.x - s * px;
    state.ty = C.y - s * py;
    applyCamera();
    const layer = svg.querySelector('#locateLayer');
    layer.innerHTML = `<g transform="translate(${px} ${py})">
      <circle r="18" fill="none" stroke="#f8c247" stroke-width="2">
        <animate attributeName="r" values="12;24;12" dur="1.6s" repeatCount="indefinite"/>
        <animate attributeName="opacity" values="1;.25;1" dur="1.6s" repeatCount="indefinite"/>
      </circle>
    </g>`;
    setTimeout(() => { layer.innerHTML = ''; }, 4200);
  }

  function reset() {
    state = { ...BASE };
    angle = { bearing: 0, tilt: 0 };
    const tilt = document.getElementById('camTilt');
    if (tilt) tilt.value = 0;
    applyCamera();
  }

  function bindCamera() {
    let drag = null;
    viewport.addEventListener('pointerdown', e => {
      if (e.button !== 0) return;
      drag = { x: e.clientX, y: e.clientY, tx: state.tx, ty: state.ty };
      viewport.setPointerCapture(e.pointerId);
    });
    viewport.addEventListener('pointermove', e => {
      if (!drag) return;
      const k = 1 / state.s;
      state.tx = drag.tx + (e.clientX - drag.x) * k * 0.85;
      state.ty = drag.ty + (e.clientY - drag.y) * k * 0.85;
      applyCamera();
    });
    viewport.addEventListener('pointerup', () => { drag = null; });
    viewport.addEventListener('wheel', e => {
      e.preventDefault();
      const next = Math.min(2.4, Math.max(0.7, state.s * (e.deltaY < 0 ? 1.08 : 0.92)));
      const ratio = next / state.s;
      state.tx = C.x - (C.x - state.tx) * ratio;
      state.ty = C.y - (C.y - state.ty) * ratio;
      state.s = next;
      applyCamera();
    }, { passive: false });

    const dial = document.getElementById('camDial');
    const tilt = document.getElementById('camTilt');
    if (tilt) tilt.addEventListener('input', () => {
      angle.tilt = +tilt.value;
      applyCamera();
    });
    if (dial) {
      let ax = null;
      dial.addEventListener('pointerdown', e => {
        ax = e.clientX;
        dial.setPointerCapture(e.pointerId);
      });
      dial.addEventListener('pointermove', e => {
        if (ax == null) return;
        angle.bearing = (angle.bearing + (e.clientX - ax) * 0.4) % 360;
        ax = e.clientX;
        applyCamera();
      });
      dial.addEventListener('pointerup', e => {
        if (ax != null && Math.abs(e.clientX - ax) < 2) {
          angle = { bearing: 0, tilt: 0 };
          if (tilt) tilt.value = 0;
          applyCamera();
        }
        ax = null;
      });
    }
  }

  function init(opts = {}) {
    svg = document.getElementById('mapSvg');
    viewport = document.getElementById('mapViewport');
    onSelect = opts.onSelect || null;
    buildBase();
    bindCamera();
    applyCamera();
  }

  return { init, render, locate, reset, setPublicLayer, setViz, applyCamera };
})();
