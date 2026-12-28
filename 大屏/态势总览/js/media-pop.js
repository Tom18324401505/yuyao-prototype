/* 视频 / 无人机 / 机场统一弹窗：监控页签支持 1/4/9/16 分屏、视角方案、分组树、云台与回放（画面内不叠加监测数据） */
window.MediaPop = (() => {
  const STORE_KEY = 'yy.video.aggregation.store.v1';
  const $ = (s, root = document) => root.querySelector(s);
  const $$ = (s, root = document) => [...root.querySelectorAll(s)];

  const state = {
    tab: 'cam',
    qCam: '',
    qDrone: '',
    dim: 'group', // 'group' | 'town'
    onlyOnline: false,
    onlyFocus: false,
    favOnly: false,
    layout: 4, // 1 | 4 | 9 | 16
    page: 0,
    maxCam: null,
    activePreset: 'focus',
    selected: [],
    activeCam: null,
    activeDrone: null,
    activeDock: null,
    dockView: 'live',
    collapsed: {},
    locatedId: null,
    ptzCam: null,
    replayCam: null,
    replaySpeed: '1x',
    replayPlaying: true,
    savingPreset: false,
    saveName: '',
    playing: true,
    muted: false,
    seconds: 0
  };
  let syncing = false;
  let clockTimer = null;
  let bound = false;
  let ignoreClick = false;

  function catalog() {
    return window.DEMO && window.DEMO.media;
  }
  function cameras() { return catalog()?.cameras || []; }
  function presets() { return catalog()?.presets || []; }
  function drones() { return catalog()?.drones || []; }
  function docks() { return catalog()?.docks || []; }
  function camById(id) { return cameras().find(c => c.id === id); }
  function droneById(id) { return drones().find(d => d.id === id); }
  function dockById(id) { return docks().find(d => d.id === id); }

  function persistStarToStore(kind, id, val) {
    try {
      const raw = window.localStorage && window.localStorage.getItem(STORE_KEY);
      if (!raw) return;
      const parsed = JSON.parse(raw);
      if (kind === 'cam' && Array.isArray(parsed.cameras)) {
        const hit = parsed.cameras.find(c => c.id === id);
        if (hit) hit.isFocus = val;
      } else if (kind === 'drone' && Array.isArray(parsed.drones)) {
        const hit = parsed.drones.find(d => d.id === id);
        if (hit) hit.star = val;
      }
      window.localStorage.setItem(STORE_KEY, JSON.stringify(parsed));
    } catch (_) { /* ignore */ }
  }

  function persistPresetToStore(preset) {
    try {
      const raw = window.localStorage && window.localStorage.getItem(STORE_KEY);
      if (!raw) return;
      const parsed = JSON.parse(raw);
      if (!Array.isArray(parsed.presets)) parsed.presets = [];
      parsed.presets.push(preset);
      window.localStorage.setItem(STORE_KEY, JSON.stringify(parsed));
    } catch (_) { /* ignore */ }
  }

  function esc(s) {
    return String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  }

  function dlg() { return $('#objDialog'); }

  function ensureLayer(layerId) {
    const input = document.querySelector(`input[data-layer="${layerId}"]`);
    if (!input || input.checked) return;
    syncing = true;
    input.checked = true;
    input.dispatchEvent(new Event('change', { bubbles: true }));
    syncing = false;
  }

  function locate(id) {
    state.locatedId = id;
    if (id && window.MapView) window.MapView.locate(id);
  }

  function openDialog(node) {
    if (!node || node.open) return;
    if (typeof node.showModal === 'function') node.showModal();
    else node.setAttribute('open', '');
  }

  function fmt(sec) {
    const s = Math.max(0, sec | 0);
    return `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`;
  }

  function wallClockText() {
    const d = new Date();
    const p = n => String(n).padStart(2, '0');
    return `${p(d.getHours())}:${p(d.getMinutes())}:${p(d.getSeconds())}`;
  }

  function tick() {
    clearInterval(clockTimer);
    clockTimer = setInterval(() => {
      const node = dlg();
      if (!node || !node.open || !node.classList.contains('is-media')) return;
      const nowTxt = wallClockText();
      $$('.media-cell-clock').forEach(el => { el.textContent = nowTxt; });
      if (!state.playing) return;
      state.seconds += 1;
      $$('.media-clock').forEach(el => { el.textContent = fmt(state.seconds); });
    }, 1000);
  }

  function sceneSvg(kind, uid) {
    const id = `ms${uid}`;
    const sky = kind === 'air' || kind === 'route' ? '#10283a' : (kind === 'cockpit' ? '#123044' : '#0c3348');
    const land = kind === 'channel' ? '#0e4e48' : '#0d3a4e';
    const water = kind === 'channel' ? '#147a72' : '#1a6d8c';
    if (kind === 'cockpit') {
      return `<svg class="media-scene" viewBox="0 0 960 540" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
        <defs><linearGradient id="${id}h" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#163e58"/><stop offset=".5" stop-color="#1c6d86"/><stop offset=".5" stop-color="#0c3a32"/><stop offset="1" stop-color="#08261f"/></linearGradient></defs>
        <rect width="960" height="540" fill="url(#${id}h)"/>
        <path d="M0 270 H960" stroke="rgba(255,255,255,.55)" stroke-width="1.4"/>
        <g fill="none" stroke="rgba(127,251,245,.75)" stroke-width="1.4">
          <path d="M480 250 V310 M450 270 H510"/>
          <circle cx="480" cy="270" r="74"/>
          <path d="M406 270 H430 M530 270 H554 M480 196 V220 M480 320 V344"/>
        </g>
        <text x="480" y="86" text-anchor="middle" fill="#d8fbff" font-size="28" font-family="Microsoft YaHei">135°</text>
        <text x="78" y="250" fill="#9fd7e4" font-size="18">86 m</text>
        <text x="860" y="250" text-anchor="end" fill="#9fd7e4" font-size="18">8.2 m/s</text>
      </svg>`;
    }
    if (kind === 'dock') {
      return `<svg class="media-scene" viewBox="0 0 960 540" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
        <rect width="960" height="540" fill="#10283a"/>
        <rect x="80" y="300" width="800" height="180" fill="#16384a"/>
        <rect x="250" y="150" width="280" height="170" fill="#14506a" stroke="rgba(127,251,245,.6)"/>
        <rect x="560" y="210" width="150" height="110" fill="#0e3e36" stroke="rgba(19,246,187,.55)"/>
        <circle cx="620" cy="265" r="28" fill="none" stroke="#7ffbf5" stroke-width="2"/>
      </svg>`;
    }
    const route = kind === 'route'
      ? `<polyline points="180,390 320,300 470,250 640,210 790,160" fill="none" stroke="#f8c247" stroke-width="3" stroke-dasharray="10 7"/>
         <g fill="#f8c247"><circle cx="180" cy="390" r="6"/><circle cx="320" cy="300" r="5"/><circle cx="470" cy="250" r="5"/><circle cx="640" cy="210" r="5"/><circle cx="790" cy="160" r="7"/></g>`
      : '';
    const craft = kind === 'air' || kind === 'route'
      ? `<g transform="translate(470 250)" stroke="#7ffbf5" fill="none" stroke-width="2"><circle r="18"/><path d="M0-28 V28 M-28 0 H28"/></g>`
      : '';
    const structure = kind === 'gate'
      ? `<g fill="#14506a" stroke="rgba(127,251,245,.55)"><rect x="250" y="250" width="28" height="120"/><rect x="390" y="250" width="28" height="120"/><rect x="530" y="250" width="28" height="120"/><rect x="670" y="250" width="28" height="120"/><rect x="220" y="236" width="520" height="16"/></g>`
      : (kind === 'channel'
        ? `<rect x="250" y="150" width="90" height="280" fill="${water}" opacity=".85"/><rect x="620" y="120" width="70" height="300" fill="${water}" opacity=".7"/>`
        : `<path d="M300 340 L430 210 H560 L690 340 Z" fill="#14445c" stroke="rgba(127,251,245,.55)" stroke-width="2"/>`);
    return `<svg class="media-scene" viewBox="0 0 960 540" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
      <rect width="960" height="540" fill="${sky}"/>
      <path d="M0 250 L140 180 L250 240 L390 160 L520 250 L680 170 L820 240 L960 190 V540 H0 Z" fill="${land}"/>
      <rect y="330" width="960" height="210" fill="${water}" opacity=".92"/>
      <g fill="none" stroke="rgba(214,246,255,.28)" stroke-width="1.3">
        <path d="M0 370 q70 -12 140 0 t140 0 t140 0 t140 0 t140 0 t140 0"/>
        <path d="M0 420 q70 -12 140 0 t140 0 t140 0 t140 0 t140 0 t140 0"/>
        <path d="M0 470 q70 -12 140 0 t140 0 t140 0 t140 0 t140 0 t140 0"/>
      </g>
      ${kind === 'air' || kind === 'route' ? '' : structure}
      ${route}${craft}
    </svg>`;
  }

  function stageHtml(item, kind, offlineText) {
    const offline = item && item.online === false;
    const title = item ? item.name : '未选择设备';
    const sub = item ? (item.task || item.group || '') : '';
    return `<div class="media-stage ${offline ? 'is-off' : 'is-live'} ${state.playing ? '' : 'is-paused'}">
      ${item ? sceneSvg(kind, item.id) : ''}
      <div class="media-hud-top"><b>${esc(title)}</b><span>${offline ? '离线' : '在线 · 主码流'}</span></div>
      <div class="media-hud-bottom"><span>${esc(sub)}</span><span class="media-live">${offline ? 'OFF' : 'LIVE'}</span></div>
      <div class="media-off"><b>${esc(offlineText || '信号中断')}</b><span>${esc(title)} 当前离线</span></div>
      ${item ? '' : '<div class="media-empty">选择左侧设备</div>'}
    </div>`;
  }

  function playerHtml() {
    return `<div class="media-player">
      <button type="button" data-media-play aria-label="${state.playing ? '暂停' : '播放'}" aria-pressed="${state.playing ? 'true' : 'false'}">
        <svg viewBox="0 0 24 24" aria-hidden="true">${state.playing
          ? '<rect x="6" y="5" width="4" height="14" fill="currentColor"/><rect x="14" y="5" width="4" height="14" fill="currentColor"/>'
          : '<path d="M7 5l12 7-12 7z" fill="currentColor"/>'}</svg>
      </button>
      <span class="media-clock">${fmt(state.seconds)}</span>
      <span class="media-bar" aria-hidden="true"><i style="width:${Math.min(96, 8 + (state.seconds % 40) * 2)}%"></i></span>
      <button type="button" data-media-mute aria-label="${state.muted ? '取消静音' : '静音'}" aria-pressed="${state.muted ? 'true' : 'false'}">
        <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 9h4l5-4v14l-5-4H4z" fill="currentColor"/>${state.muted ? '<path d="M16 9l5 6M21 9l-5 6" stroke="currentColor" stroke-width="1.6" fill="none"/>' : '<path d="M16 9c1.4 1.2 1.4 4.8 0 6M18.5 7c2.2 2 2.2 8 0 10" stroke="currentColor" stroke-width="1.4" fill="none"/>'}</svg>
      </button>
      <button type="button" data-media-full aria-label="最大化">
        <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 9V5h4M15 5h4v4M19 15v4h-4M9 19H5v-4" fill="none" stroke="currentColor" stroke-width="1.6"/></svg>
      </button>
    </div>`;
  }

  function groupedCameras() {
    const q = state.qCam.trim().toLowerCase();
    const eligible = cameras().filter(c => {
      if (state.onlyOnline && !c.online) return false;
      if (state.onlyFocus && !c.star) return false;
      if (q) {
        const hay = `${c.name} ${c.group || ''} ${c.town || ''}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
    if (state.dim === 'town') {
      const map = new Map();
      eligible.forEach(c => {
        const key = c.town || '未分配乡镇';
        if (!map.has(key)) map.set(key, { name: key, list: [] });
        map.get(key).list.push(c);
      });
      return Array.from(map.values());
    }
    const gNames = catalog()?.groups || [];
    const out = gNames.map(name => ({
      name,
      list: eligible.filter(c => (Array.isArray(c.groups) ? c.groups.includes(name) : c.group === name))
    })).filter(g => g.list.length > 0);
    const ungrouped = eligible.filter(c => !gNames.includes(c.group) && (!Array.isArray(c.groups) || !c.groups.some(g => gNames.includes(g))));
    if (ungrouped.length) out.push({ name: '未分组点位', list: ungrouped });
    return out;
  }

  function camListHtml() {
    const groups = groupedCameras();
    if (!groups.length) return '<div class="media-empty">无匹配监控点</div>';
    return groups.map(g => {
      const on = g.list.filter(c => c.online).length;
      const selCount = g.list.filter(c => state.selected.includes(c.id)).length;
      const allSel = g.list.length > 0 && selCount === g.list.length;
      const collapsed = state.collapsed[g.name];
      return `<section class="media-group ${collapsed ? 'is-collapsed' : ''}">
        <div class="media-ghead-row">
          <button type="button" class="media-gcheck ${allSel ? 'is-on' : (selCount > 0 ? 'is-part' : '')}" data-media-gsel="${esc(g.name)}" aria-label="全选 ${esc(g.name)}"></button>
          <button type="button" class="media-ghead" data-media-group="${esc(g.name)}" aria-expanded="${collapsed ? 'false' : 'true'}">
            <i></i><span>${esc(g.name)}</span>
            <em class="is-on">${selCount}/${g.list.length}</em>
            <em class="is-off">在线 ${on}</em>
          </button>
        </div>
        <div class="media-gbody">
          ${g.list.map(c => {
            const isSel = state.selected.includes(c.id);
            return `<div class="media-row ${c.id === state.activeCam ? 'is-on' : ''} ${isSel ? 'is-sel' : ''}">
              <button type="button" class="media-check ${isSel ? 'is-on' : ''}" data-media-toggle="${c.id}" aria-pressed="${isSel ? 'true' : 'false'}" aria-label="选择 ${esc(c.name)}"></button>
              <button type="button" class="media-pick" data-media-toggle="${c.id}">
                <i class="media-mark ${c.online ? 'is-on' : 'is-off'}"></i>
                <span title="${esc(c.name)}">${esc(c.name)}</span>
                ${c.ptz ? '<b class="media-ptz-badge">球</b>' : ''}
                <em>${c.online ? '在线' : '离线'}</em>
              </button>
              <button type="button" class="media-star ${c.star ? 'is-on' : ''}" data-media-star="${c.id}" aria-pressed="${c.star ? 'true' : 'false'}" aria-label="${c.star ? '取消收藏' : '收藏'}"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3.6l2.4 5.2 5.6.7-4.2 3.8 1.1 5.6L12 16.2 7.1 18.9l1.1-5.6L4 9.5l5.6-.7z" fill="currentColor"/></svg></button>
            </div>`;
          }).join('')}
        </div>
      </section>`;
    }).join('');
  }

  function pickedHtml() {
    const rows = state.selected.map(id => camById(id)).filter(Boolean);
    return `<header><span>已选上墙 <b>${rows.length}/16</b></span><button type="button" data-media-clear>一键清空</button></header>`;
  }

  function wallBarHtml() {
    const effLayout = state.maxCam ? 1 : state.layout;
    const totalPages = state.maxCam ? 1 : Math.max(1, Math.ceil(state.selected.length / state.layout));
    const safePage = Math.min(state.page, totalPages - 1);
    const saveRow = state.savingPreset
      ? `<div class="media-save-row">
          <input type="text" data-media-save-input value="${esc(state.saveName)}" placeholder="输入视角方案名称" maxlength="20">
          <button type="button" data-media-save-ok class="is-gold">确定</button>
          <button type="button" data-media-save-cancel>取消</button>
        </div>`
      : '';
    return `<div class="media-wall-bar">
      <div class="media-wall-row">
        <div class="media-presets">
          <button type="button" class="media-preset ${state.activePreset === 'focus' ? 'is-on' : ''}" data-media-preset="focus">重点关注</button>
          ${presets().map(p => `<button type="button" class="media-preset ${state.activePreset === p.id ? 'is-on' : ''}" data-media-preset="${esc(p.id)}">${esc(p.name)}</button>`).join('')}
          <button type="button" class="media-preset-add" data-media-save-open>保存视角</button>
        </div>
        <div class="media-layouts">
          ${[1, 4, 9, 16].map(n => `<button type="button" class="media-layout ${effLayout === n ? 'is-on' : ''}" data-media-layout="${n}">${n}画面</button>`).join('')}
          ${totalPages > 1 ? `<span class="media-pager">
            <button type="button" data-media-page="prev" ${safePage <= 0 ? 'disabled' : ''}>上一页</button>
            <b>${safePage + 1}/${totalPages}</b>
            <button type="button" data-media-page="next" ${safePage >= totalPages - 1 ? 'disabled' : ''}>下一页</button>
          </span>` : ''}
        </div>
      </div>
      ${saveRow}
    </div>`;
  }

  function ptzPadHtml(cam) {
    if (state.ptzCam !== cam.id || !cam.online) return '';
    return `<div class="media-ptz">
      <div class="media-ptz-head"><span>云台控制</span><button type="button" data-media-ptz-close>×</button></div>
      <div class="media-ptz-grid">
        ${['左上','上','右上','左','复位','右','左下','下','右下'].map(d =>
          `<button type="button" data-media-ptz-cmd="${d}">${d}</button>`).join('')}
      </div>
      <div class="media-ptz-zoom">
        <button type="button" data-media-ptz-cmd="变倍+">变倍 +</button>
        <button type="button" data-media-ptz-cmd="变倍-">变倍 -</button>
      </div>
    </div>`;
  }

  function replayBarHtml(cam) {
    if (state.replayCam !== cam.id) return '';
    return `<div class="media-replay-bar">
      <span>回放</span>
      ${['1x', '2x', '4x'].map(sp =>
        `<button type="button" class="${state.replaySpeed === sp ? 'is-on' : ''}" data-media-rspeed="${sp}">${sp}</button>`).join('')}
      <button type="button" data-media-rplay>${state.replayPlaying ? '暂停' : '播放'}</button>
      <button type="button" data-media-rclose>退出</button>
    </div>`;
  }

  function wallGridHtml() {
    const effLayout = state.maxCam ? 1 : state.layout;
    const selCams = state.selected.map(id => camById(id)).filter(Boolean);
    const slots = [];
    if (state.maxCam) {
      slots.push(camById(state.maxCam) || null);
    } else {
      const totalPages = Math.max(1, Math.ceil(selCams.length / state.layout));
      const safePage = Math.min(state.page, totalPages - 1);
      const start = safePage * state.layout;
      selCams.slice(start, start + state.layout).forEach(c => slots.push(c));
      while (slots.length < state.layout) slots.push(null);
    }
    const clock = wallClockText();
    return `<div class="media-grid media-grid--${effLayout}">
      ${slots.map(c => {
        if (!c) return '<div class="media-cell is-empty"><span>空闲窗口 · 从左侧勾选点位</span></div>';
        const isMax = state.maxCam === c.id;
        return `<div class="media-cell ${c.online ? 'is-live' : 'is-off'}" data-media-cell="${c.id}">
          ${sceneSvg(c.scene || 'dam', `${c.id}-${effLayout}`)}
          <div class="media-cell-top">
            <div class="media-cell-name">
              <i class="media-mark ${c.online ? 'is-on' : 'is-off'}"></i>
              <span title="${esc(c.name)}">${esc(c.name)}</span>
              <b>${effLayout === 1 ? '主码流' : '子码流'}</b>
            </div>
            <div class="media-cell-actions">
              <button type="button" class="${c.star ? 'is-gold' : ''}" data-media-star="${c.id}" title="${c.star ? '取消重点' : '设为重点'}">${c.star ? '★' : '☆'}</button>
              ${c.ptz && c.online ? `<button type="button" class="${state.ptzCam === c.id ? 'is-on' : ''}" data-media-ptz="${c.id}">云台</button>` : ''}
              ${c.playback ? `<button type="button" class="${state.replayCam === c.id ? 'is-on' : ''}" data-media-replay="${c.id}">回放</button>` : ''}
              <button type="button" data-media-maxcell="${c.id}">${isMax ? '还原' : '放大'}</button>
              <button type="button" data-media-remove="${c.id}" title="移出画面">移出</button>
            </div>
          </div>
          ${ptzPadHtml(c)}
          ${replayBarHtml(c)}
          ${c.online ? '' : `<div class="media-cell-off"><b>信号中断</b><span>${esc(c.name)} 当前离线</span></div>`}
          <span class="media-cell-clock">${clock}</span>
        </div>`;
      }).join('')}
    </div>`;
  }

  function droneListHtml() {
    const q = state.qDrone.trim().toLowerCase();
    const list = drones().filter(d => (!state.favOnly || d.star) && (!q || d.name.toLowerCase().includes(q) || (d.group || '').toLowerCase().includes(q)));
    return list.map(d => `<div class="media-drone ${d.id === state.activeDrone ? 'is-on' : ''}">
      <button type="button" data-media-drone="${d.id}">
        <i class="media-mark ${d.online ? 'is-on' : 'is-off'}"></i>
        <span>${esc(d.name)}</span>
        <em>${d.flying ? '巡航中' : (d.online ? '待命' : '离线')}</em>
      </button>
      <button type="button" class="media-star ${d.star ? 'is-on' : ''}" data-media-dstar="${d.id}" aria-label="收藏"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3.6l2.4 5.2 5.6.7-4.2 3.8 1.1 5.6L12 16.2 7.1 18.9l1.1-5.6L4 9.5l5.6-.7z" fill="currentColor"/></svg></button>
    </div>`).join('') || '<div class="media-empty">无匹配无人机</div>';
  }

  function telemetryHtml(d) {
    if (!d) return '';
    const cells = [
      ['经度', d.lng !== '—' ? `${d.lng}°` : '—'],
      ['偏航角', d.online && d.flying && d.yaw !== '—' ? `${d.yaw}°` : '—'],
      ['飞行时刻', d.clock || '—'],
      ['飞行时长', d.duration || '—'],
      ['飞行高度', d.online && d.flying && d.alt !== '—' ? `${d.alt} m` : '—'],
      ['纬度', d.lat !== '—' ? `${d.lat}°` : '—'],
      ['航向角', d.online && d.flying && d.heading !== '—' ? `${d.heading}°` : '—'],
      ['飞行速度', d.online && d.flying && d.speed !== '—' ? `${d.speed} m/s` : '—'],
      ['飞行距离', d.online && d.flying && d.dist !== '—' ? `${d.dist} km` : '—'],
      ['电池电量', `${d.battery}%`]
    ];
    return `<div class="media-telem">
      ${cells.map(([k, v]) => `<span><em>${k}</em><b>${esc(v)}</b></span>`).join('')}
      ${d.dockId ? `<button type="button" class="media-jump-dock" data-media-goto-dock="${esc(d.dockId)}">查看所属机场</button>` : ''}
    </div>`;
  }

  function dockFieldsHtml(dock) {
    if (!dock) return '';
    const rows = [
      ['风向', dock.windDir],
      ['风速', `${dock.wind} m/s`],
      ['降雨量', `${dock.rain} mm`],
      ['充电状态', dock.charge],
      ['空调状态', dock.ac],
      ['机库环境', dock.env],
      ['机库经度', `${dock.lng}°`],
      ['机库纬度', `${dock.lat}°`],
      ['备降点环境', dock.altEnv],
      ['备降点经纬度', `${dock.altLng}° , ${dock.altLat}°`],
      ['序列号', dock.sn]
    ];
    return rows.map(([k, v]) => `<div class="media-field"><i class="media-mark is-on"></i><span>${k}</span><b>${esc(v)}</b></div>`).join('');
  }

  function paintCam() {
    const pane = $('[data-media-pane="cam"]');
    if (!pane) return;
    const box = $('.media-groups', pane);
    const picked = $('.media-picked', pane);
    const view = $('.media-view', pane);
    const onlineBtn = $('[data-media-f="online"]', pane);
    const focusBtn = $('[data-media-f="focus"]', pane);
    if (onlineBtn) onlineBtn.classList.toggle('is-on', state.onlyOnline);
    if (focusBtn) focusBtn.classList.toggle('is-on', state.onlyFocus);
    $$('[data-media-dim]', pane).forEach(b => b.classList.toggle('is-on', b.dataset.mediaDim === state.dim));
    if (box) box.innerHTML = camListHtml();
    if (picked) picked.innerHTML = pickedHtml();
    if (view) view.innerHTML = wallBarHtml() + wallGridHtml();
  }

  function paintDrone() {
    const list = $('[data-media-pane="drone"] .media-drones');
    const main = $('[data-media-pane="drone"] .media-main');
    if (list) list.innerHTML = droneListHtml();
    if (!state.activeDrone) state.activeDrone = (drones().find(d => d.online) || drones()[0])?.id || null;
    const d = droneById(state.activeDrone);
    const fav = $('[data-media-fav]');
    if (fav) fav.classList.toggle('is-on', state.favOnly);
    const slot = $('[data-media-pane="drone"] .media-thumb-slot');
    if (slot && d) slot.innerHTML = `<div class="media-thumb">${sceneSvg('air', d.id + 't')}<span>${esc(d.name)}</span></div>`;
    if (!main || !d) return;
    main.innerHTML = `${telemetryHtml(d)}
      <div class="media-screen">
        ${stageHtml(d, 'air', '无人机未起飞或离线')}
        ${playerHtml()}
      </div>`;
  }

  function paintDock() {
    const side = $('[data-media-pane="dock"] .media-dock-fields');
    const main = $('[data-media-pane="dock"] .media-main');
    if (!state.activeDock) state.activeDock = docks()[0]?.id || null;
    const dock = dockById(state.activeDock) || docks()[0];
    if (side) {
      side.innerHTML = `<div class="media-dock-switch">${docks().map(d =>
        `<button type="button" data-media-dock="${d.id}" class="${d.id === dock?.id ? 'is-on' : ''}">${esc(d.name)}</button>`).join('')}</div>
        ${dockFieldsHtml(dock)}`;
    }
    if (!main || !dock) return;
    const drone = droneById(dock.droneId);
    const kind = state.dockView === 'route' ? 'route' : (state.dockView === 'cockpit' ? 'cockpit' : 'dock');
    const subject = state.dockView === 'live' ? { ...dock, online: true, task: '机场直播' } : (drone || { ...dock, online: false, name: dock.name, task: '未挂飞机关联' });
    if (state.dockView !== 'live' && drone) subject.task = state.dockView === 'route' ? (drone.route || drone.task) : '驾驶舱画面';
    main.innerHTML = `<div class="media-dock-tabs">
        <button type="button" data-media-view="live" class="${state.dockView === 'live' ? 'is-on' : ''}" aria-pressed="${state.dockView === 'live'}">机场直播</button>
        <button type="button" data-media-view="route" class="${state.dockView === 'route' ? 'is-on' : ''}" aria-pressed="${state.dockView === 'route'}">执行航线</button>
        <button type="button" data-media-view="cockpit" class="${state.dockView === 'cockpit' ? 'is-on' : ''}" aria-pressed="${state.dockView === 'cockpit'}">进入驾驶舱</button>
      </div>
      <div class="media-screen">${stageHtml(subject, kind, '无机库画面')}${playerHtml()}</div>`;
  }

  function paintTabs() {
    const node = dlg();
    if (!node) return;
    let tabs = $('.media-tabs', node);
    if (!tabs) {
      tabs = document.createElement('div');
      tabs.className = 'media-tabs';
      tabs.setAttribute('role', 'tablist');
      tabs.setAttribute('aria-label', '视频与无人机');
      const actions = $('.dlg-actions', node);
      node.querySelector('.dlg-head').insertBefore(tabs, actions);
    }
    const camOn = cameras().filter(c => c.online).length;
    const droneOn = drones().filter(d => d.online).length;
    const items = [
      ['cam', `监控 ${camOn}/${cameras().length}`],
      ['drone', `无人机 ${droneOn}/${drones().length}`],
      ['dock', `机场管理 ${docks().length}`]
    ];
    tabs.innerHTML = items.map(([id, label]) =>
      `<button type="button" role="tab" class="media-tab ${state.tab === id ? 'is-on' : ''}" data-media-tab="${id}" aria-selected="${state.tab === id ? 'true' : 'false'}">${label}</button>`).join('');
  }

  function shell() {
    return `<div class="media-console">
      <section class="media-pane" data-media-pane="cam" ${state.tab === 'cam' ? '' : 'hidden'}>
        <aside class="media-side">
          <label class="media-search"><span class="sr">搜索监控</span><input type="search" data-media-q="cam" value="${esc(state.qCam)}" placeholder="搜索点位 / 乡镇" aria-label="搜索监控"></label>
          <div class="media-dim">
            <button type="button" data-media-dim="group" class="${state.dim === 'group' ? 'is-on' : ''}">自定义分区</button>
            <button type="button" data-media-dim="town" class="${state.dim === 'town' ? 'is-on' : ''}">按业务区域</button>
          </div>
          <div class="media-filters">
            <button type="button" data-media-f="online" class="${state.onlyOnline ? 'is-on' : ''}">仅看在线</button>
            <button type="button" data-media-f="focus" class="${state.onlyFocus ? 'is-on' : ''}">仅看重点</button>
          </div>
          <div class="media-groups scroll"></div>
          <div class="media-picked"></div>
        </aside>
        <div class="media-view"></div>
      </section>
      <section class="media-pane" data-media-pane="drone" ${state.tab === 'drone' ? '' : 'hidden'}>
        <aside class="media-side">
          <label class="media-search"><span class="sr">搜索无人机</span><input type="search" data-media-q="drone" value="${esc(state.qDrone)}" placeholder="搜索无人机 / 航线" aria-label="搜索无人机"></label>
          <button type="button" class="media-fav ${state.favOnly ? 'is-on' : ''}" data-media-fav aria-pressed="${state.favOnly}">仅看收藏</button>
          <div class="media-drones scroll"></div>
          <div class="media-thumb-slot"></div>
        </aside>
        <div class="media-main"></div>
      </section>
      <section class="media-pane" data-media-pane="dock" ${state.tab === 'dock' ? '' : 'hidden'}>
        <aside class="media-side media-dock-fields scroll"></aside>
        <div class="media-main"></div>
      </section>
    </div>`;
  }

  function render() {
    const node = dlg();
    if (!node) return;
    node.classList.add('is-media');
    node.classList.remove('is-engineering');
    $('#objTitle').textContent = state.tab === 'cam' ? '视频监控' : (state.tab === 'drone' ? '无人机' : '机场管理');
    $('#objSub').textContent = '';
    paintTabs();
    $('#objBody').innerHTML = shell();
    paintCam();
    paintDrone();
    paintDock();
    tick();
  }

  function applyFocusSelection() {
    const ids = cameras().filter(c => c.star).map(c => c.id).slice(0, 16);
    state.selected = ids.length ? ids : cameras().slice(0, 4).map(c => c.id);
    state.activeCam = state.selected[0] || null;
    state.activePreset = 'focus';
    state.page = 0;
    state.maxCam = null;
  }

  function focusDevice(kind, id) {
    if (kind === 'cam') {
      state.tab = 'cam';
      state.ptzCam = null;
      state.replayCam = null;
      if (id) {
        const cam = camById(id);
        if (cam) {
          state.activeCam = cam.id;
          state.selected = [cam.id];
          state.layout = 1;
          state.activePreset = 'custom';
          state.maxCam = null;
          state.page = 0;
          state.collapsed[cam.group] = false;
          locate(cam.id);
        }
      } else {
        if (!state.selected.length) applyFocusSelection();
        if (state.layout === 1 && state.selected.length > 1) state.layout = 4;
      }
      ensureLayer('ly-video');
    } else if (kind === 'drone') {
      const drone = droneById(id) || drones().find(d => d.online) || drones()[0];
      if (!drone) return;
      state.tab = 'drone';
      state.activeDrone = drone.id;
      state.seconds = 0;
      ensureLayer('ly-drone');
      locate(drone.id);
    } else {
      const dock = dockById(id) || docks()[0];
      if (!dock) return;
      state.tab = 'dock';
      state.activeDock = dock.id;
      state.dockView = 'live';
      state.seconds = 0;
      ensureLayer('ly-drone');
      locate(dock.id);
    }
  }

  function open(target) {
    if (!catalog() || !dlg()) return;
    if (target === 'video') {
      state.layout = 4;
      applyFocusSelection();
      focusDevice('cam');
    } else if (target === 'drone') focusDevice('drone');
    else if (target === 'dock') focusDevice('dock');
    else if (camById(target)) focusDevice('cam', target);
    else if (droneById(target)) focusDevice('drone', target);
    else if (dockById(target)) focusDevice('dock', target);
    else {
      state.layout = 4;
      applyFocusSelection();
      focusDevice('cam');
    }
    ignoreClick = true;
    render();
    setTimeout(() => { ignoreClick = false; }, 0);
    openDialog(dlg());
    const tab = $(`.media-tab[data-media-tab="${state.tab}"]`);
    if (tab) tab.focus();
  }

  function toast(msg) {
    const el = $('#toast');
    if (!el) return;
    el.textContent = msg;
    el.classList.add('show');
    clearTimeout(toast._t);
    toast._t = setTimeout(() => el.classList.remove('show'), 2200);
  }

  function onClick(e) {
    if (ignoreClick) return;
    const tab = e.target.closest('[data-media-tab]');
    if (tab && dlg()?.contains(tab)) {
      if (tab.dataset.mediaTab === 'drone') focusDevice('drone', state.activeDrone);
      else if (tab.dataset.mediaTab === 'dock') focusDevice('dock', state.activeDock);
      else focusDevice('cam');
      render();
      return;
    }
    const dimBtn = e.target.closest('[data-media-dim]');
    if (dimBtn) { state.dim = dimBtn.dataset.mediaDim; paintCam(); return; }
    const fBtn = e.target.closest('[data-media-f]');
    if (fBtn) {
      if (fBtn.dataset.mediaF === 'online') state.onlyOnline = !state.onlyOnline;
      else state.onlyFocus = !state.onlyFocus;
      paintCam();
      return;
    }
    const group = e.target.closest('[data-media-group]');
    if (group) {
      state.collapsed[group.dataset.mediaGroup] = !state.collapsed[group.dataset.mediaGroup];
      paintCam();
      return;
    }
    const gsel = e.target.closest('[data-media-gsel]');
    if (gsel) {
      const grp = groupedCameras().find(g => g.name === gsel.dataset.mediaGsel);
      if (!grp) return;
      state.activePreset = 'custom';
      const allSel = grp.list.every(c => state.selected.includes(c.id));
      if (allSel) {
        const ids = new Set(grp.list.map(c => c.id));
        state.selected = state.selected.filter(id => !ids.has(id));
      } else {
        for (const c of grp.list) {
          if (!state.selected.includes(c.id)) {
            if (state.selected.length >= 16) { toast('已达 16 路上墙上限'); break; }
            state.selected.push(c.id);
          }
        }
      }
      state.page = 0;
      paintCam();
      return;
    }
    const toggle = e.target.closest('[data-media-toggle]');
    if (toggle) {
      const id = toggle.dataset.mediaToggle;
      state.activePreset = 'custom';
      const idx = state.selected.indexOf(id);
      if (idx >= 0) {
        state.selected.splice(idx, 1);
        if (state.maxCam === id) state.maxCam = null;
      } else {
        if (state.selected.length >= 16) { toast('最多同时选择 16 路视频'); return; }
        state.selected.push(id);
        state.activeCam = id;
        locate(id);
      }
      paintCam();
      return;
    }
    const star = e.target.closest('[data-media-star]');
    if (star) {
      const cam = camById(star.dataset.mediaStar);
      if (cam) {
        cam.star = !cam.star;
        persistStarToStore('cam', cam.id, cam.star);
        paintCam();
      }
      return;
    }
    const dstar = e.target.closest('[data-media-dstar]');
    if (dstar) {
      const dr = droneById(dstar.dataset.mediaDstar);
      if (dr) {
        dr.star = !dr.star;
        persistStarToStore('drone', dr.id, dr.star);
        paintDrone();
      }
      return;
    }
    const presetBtn = e.target.closest('[data-media-preset]');
    if (presetBtn) {
      const key = presetBtn.dataset.mediaPreset;
      if (key === 'focus') {
        applyFocusSelection();
      } else {
        const p = presets().find(x => x.id === key);
        if (p) {
          state.activePreset = p.id;
          state.layout = p.layout || 4;
          state.selected = (p.videoIds || []).filter(id => camById(id)).slice(0, 16);
          state.page = 0;
          state.maxCam = null;
        }
      }
      paintCam();
      return;
    }
    const layoutBtn = e.target.closest('[data-media-layout]');
    if (layoutBtn) {
      state.layout = Number(layoutBtn.dataset.mediaLayout) || 4;
      state.maxCam = null;
      state.page = 0;
      paintCam();
      return;
    }
    const pageBtn = e.target.closest('[data-media-page]');
    if (pageBtn) {
      const total = Math.max(1, Math.ceil(state.selected.length / state.layout));
      if (pageBtn.dataset.mediaPage === 'prev') state.page = Math.max(0, state.page - 1);
      else state.page = Math.min(total - 1, state.page + 1);
      paintCam();
      return;
    }
    if (e.target.closest('[data-media-save-open]')) {
      if (!state.selected.length) { toast('请先勾选至少一路视频'); return; }
      state.savingPreset = true;
      state.saveName = '';
      paintCam();
      const inp = $('[data-media-save-input]');
      if (inp) inp.focus();
      return;
    }
    if (e.target.closest('[data-media-save-cancel]')) { state.savingPreset = false; paintCam(); return; }
    if (e.target.closest('[data-media-save-ok]')) {
      const name = state.saveName.trim();
      if (!name) { toast('请输入视角方案名称'); return; }
      const preset = { id: 'preset-' + Date.now(), name, scope: 'personal', layout: state.layout, videoIds: state.selected.slice(0, 16) };
      if (!Array.isArray(catalog().presets)) catalog().presets = [];
      catalog().presets.push(preset);
      persistPresetToStore(preset);
      state.activePreset = preset.id;
      state.savingPreset = false;
      paintCam();
      toast(`已保存视角方案「${name}」`);
      return;
    }
    if (e.target.closest('[data-media-clear]')) {
      state.selected = [];
      state.activeCam = null;
      state.maxCam = null;
      state.ptzCam = null;
      state.replayCam = null;
      state.activePreset = 'custom';
      paintCam();
      return;
    }
    const remove = e.target.closest('[data-media-remove]');
    if (remove) {
      const rid = remove.dataset.mediaRemove;
      state.selected = state.selected.filter(id => id !== rid);
      if (state.maxCam === rid) state.maxCam = null;
      if (state.ptzCam === rid) state.ptzCam = null;
      if (state.replayCam === rid) state.replayCam = null;
      state.activePreset = 'custom';
      paintCam();
      return;
    }
    const maxBtn = e.target.closest('[data-media-maxcell]');
    if (maxBtn) {
      const cid = maxBtn.dataset.mediaMaxcell;
      state.maxCam = state.maxCam === cid ? null : cid;
      if (state.maxCam) locate(cid);
      paintCam();
      return;
    }
    const ptzBtn = e.target.closest('[data-media-ptz]');
    if (ptzBtn) {
      const cid = ptzBtn.dataset.mediaPtz;
      state.ptzCam = state.ptzCam === cid ? null : cid;
      paintCam();
      return;
    }
    if (e.target.closest('[data-media-ptz-close]')) { state.ptzCam = null; paintCam(); return; }
    const ptzCmd = e.target.closest('[data-media-ptz-cmd]');
    if (ptzCmd) {
      const cam = camById(state.ptzCam);
      toast(`已发送云台指令：${cam ? cam.name : ''} · ${ptzCmd.dataset.mediaPtzCmd}`);
      return;
    }
    const rpBtn = e.target.closest('[data-media-replay]');
    if (rpBtn) {
      const cid = rpBtn.dataset.mediaReplay;
      state.replayCam = state.replayCam === cid ? null : cid;
      state.replayPlaying = true;
      paintCam();
      return;
    }
    if (e.target.closest('[data-media-rclose]')) { state.replayCam = null; paintCam(); return; }
    if (e.target.closest('[data-media-rplay]')) { state.replayPlaying = !state.replayPlaying; paintCam(); return; }
    const rsBtn = e.target.closest('[data-media-rspeed]');
    if (rsBtn) { state.replaySpeed = rsBtn.dataset.mediaRspeed; paintCam(); return; }

    const droneBtn = e.target.closest('[data-media-drone]');
    if (droneBtn) { focusDevice('drone', droneBtn.dataset.mediaDrone); render(); return; }
    const gotoDock = e.target.closest('[data-media-goto-dock]');
    if (gotoDock) { focusDevice('dock', gotoDock.dataset.mediaGotoDock); render(); return; }
    if (e.target.closest('[data-media-fav]')) { state.favOnly = !state.favOnly; paintDrone(); return; }
    const dockBtn = e.target.closest('[data-media-dock]');
    if (dockBtn) { focusDevice('dock', dockBtn.dataset.mediaDock); render(); return; }
    const view = e.target.closest('[data-media-view]');
    if (view) {
      state.dockView = view.dataset.mediaView;
      state.seconds = 0;
      const dock = dockById(state.activeDock);
      if (dock) locate(state.dockView === 'live' ? dock.id : (dock.droneId || dock.id));
      paintDock();
      return;
    }
    if (e.target.closest('[data-media-play]')) { state.playing = !state.playing; paintDrone(); paintDock(); return; }
    if (e.target.closest('[data-media-mute]')) { state.muted = !state.muted; paintDrone(); paintDock(); return; }
    if (e.target.closest('[data-media-full]')) {
      const node = dlg();
      const max = node && $('[data-max]', node);
      if (max) max.click();
    }
  }

  function onDblClick(e) {
    const cell = e.target.closest('[data-media-cell]');
    if (!cell || e.target.closest('button')) return;
    const cid = cell.dataset.mediaCell;
    state.maxCam = state.maxCam === cid ? null : cid;
    paintCam();
  }

  function onInput(e) {
    const saveInp = e.target.closest('[data-media-save-input]');
    if (saveInp) { state.saveName = saveInp.value; return; }
    const input = e.target.closest('[data-media-q]');
    if (!input) return;
    if (input.dataset.mediaQ === 'cam') { state.qCam = input.value; paintCam(); }
    else { state.qDrone = input.value; paintDrone(); }
  }

  function onClose() {
    clearInterval(clockTimer);
    const node = dlg();
    if (!node || !node.classList.contains('is-media')) return;
    const id = state.locatedId;
    node.classList.remove('is-media');
    node.querySelector('.media-tabs')?.remove();
    if (id && window.MapView) window.MapView.locate(id);
  }

  function boot() {
    const node = dlg();
    if (!node || bound) return;
    bound = true;
    node.addEventListener('click', onClick);
    node.addEventListener('dblclick', onDblClick);
    node.addEventListener('input', onInput);
    node.addEventListener('close', onClose);
    document.querySelectorAll('input[data-layer="ly-video"],input[data-layer="ly-drone"]').forEach(input => {
      input.addEventListener('change', () => {
        if (syncing || !input.checked) return;
        open(input.dataset.layer === 'ly-video' ? 'video' : 'drone');
      });
    });
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
  else boot();

  return { open };
})();
