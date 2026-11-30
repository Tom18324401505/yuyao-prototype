/* 视频 / 无人机 / 机场弹窗：点图层或点位后定位设备，并显示对应画面 */
window.MediaPop = (() => {
  const $ = (s, root = document) => root.querySelector(s);
  const $$ = (s, root = document) => [...root.querySelectorAll(s)];

  const state = {
    tab: 'cam',
    qCam: '',
    qDrone: '',
    favOnly: false,
    selected: [],
    activeCam: null,
    activeDrone: null,
    activeDock: null,
    dockView: 'live',
    collapsed: {},
    locatedId: null,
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
  function drones() { return catalog()?.drones || []; }
  function docks() { return catalog()?.docks || []; }
  function camById(id) { return cameras().find(c => c.id === id); }
  function droneById(id) { return drones().find(d => d.id === id); }
  function dockById(id) { return docks().find(d => d.id === id); }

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

  function tick() {
    clearInterval(clockTimer);
    clockTimer = setInterval(() => {
      if (!state.playing) return;
      const node = dlg();
      if (!node || !node.open || !node.classList.contains('is-media')) return;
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
        <text x="480" y="86" text-anchor="middle" fill="#d8fbff" font-size="28" font-family="Bahnschrift, Microsoft YaHei">135°</text>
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

  function camListHtml() {
    const q = state.qCam.trim();
    const groups = catalog()?.groups || [];
    return groups.map(name => {
      const list = cameras().filter(c => c.group === name && (!q || c.name.includes(q)));
      if (!list.length) return '';
      const on = list.filter(c => c.online).length;
      const collapsed = state.collapsed[name];
      return `<section class="media-group ${collapsed ? 'is-collapsed' : ''}">
        <button type="button" class="media-ghead" data-media-group="${esc(name)}" aria-expanded="${collapsed ? 'false' : 'true'}">
          <i></i><span>${esc(name)}</span><b>${list.length}</b>
          <em class="is-on">在线 ${on}</em><em class="is-off">离线 ${list.length - on}</em>
        </button>
        <div class="media-gbody">
          ${list.map(c => `<div class="media-row ${c.id === state.activeCam ? 'is-on' : ''}">
            <button type="button" class="media-pick" data-media-cam="${c.id}">
              <i class="media-mark ${c.online ? 'is-on' : 'is-off'}"></i>
              <span>${esc(c.name)}</span>
              <em>${c.online ? '在线' : '离线'}</em>
            </button>
            <button type="button" class="media-star ${c.star ? 'is-on' : ''}" data-media-star="${c.id}" aria-pressed="${c.star ? 'true' : 'false'}" aria-label="${c.star ? '取消收藏' : '收藏'}"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3.6l2.4 5.2 5.6.7-4.2 3.8 1.1 5.6L12 16.2 7.1 18.9l1.1-5.6L4 9.5l5.6-.7z" fill="currentColor"/></svg></button>
          </div>`).join('')}
        </div>
      </section>`;
    }).join('') || '<div class="media-empty">无匹配监控点</div>';
  }

  function pickedHtml() {
    const rows = state.selected.map(id => camById(id)).filter(Boolean);
    return `<header><span>已选中 <b>${rows.length}</b></span><button type="button" data-media-clear>一键清空</button></header>
      <div class="media-picked-list scroll">
        ${rows.map(c => `<div class="media-picked ${c.id === state.activeCam ? 'is-on' : ''}">
          <button type="button" data-media-cam="${c.id}"><i class="media-mark ${c.online ? 'is-on' : 'is-off'}"></i>${esc(c.name)}</button>
          <button type="button" data-media-remove="${c.id}" aria-label="移出 ${esc(c.name)}">×</button>
        </div>`).join('') || '<div class="media-empty">尚未选择</div>'}
      </div>`;
  }

  function droneListHtml() {
    const q = state.qDrone.trim();
    const list = drones().filter(d => (!state.favOnly || d.star) && (!q || d.name.includes(q)));
    return list.map(d => `<div class="media-drone ${d.id === state.activeDrone ? 'is-on' : ''}">
      <button type="button" data-media-drone="${d.id}">
        <i class="media-mark ${d.online ? 'is-on' : 'is-off'}"></i>
        <span>${esc(d.name)}</span>
        <em>${d.online ? '飞行中' : '待命'}</em>
      </button>
      <button type="button" data-media-drone="${d.id}">详情</button>
    </div>`).join('') || '<div class="media-empty">无匹配无人机</div>';
  }

  function telemetryHtml(d) {
    if (!d) return '';
    const cells = [
      ['经度', d.online ? `${d.lng}°` : '—'],
      ['偏航角', d.online ? `${d.yaw}°` : '—'],
      ['飞行时刻', d.clock],
      ['飞行时长', d.duration],
      ['飞行高度', d.online ? `${d.alt} m` : '—'],
      ['纬度', d.online ? `${d.lat}°` : '—'],
      ['航向角', d.online ? `${d.heading}°` : '—'],
      ['飞行速度', d.online ? `${d.speed} m/s` : '—'],
      ['飞行距离', d.online ? `${d.dist} km` : '—'],
      ['电池电量', `${d.battery}%`]
    ];
    return `<div class="media-telem">${cells.map(([k, v]) => `<span><em>${k}</em><b>${esc(v)}</b></span>`).join('')}</div>`;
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
    const box = $('[data-media-pane="cam"] .media-groups');
    const picked = $('[data-media-pane="cam"] .media-picked');
    const view = $('[data-media-pane="cam"] .media-view');
    if (box) box.innerHTML = camListHtml();
    if (picked) picked.innerHTML = pickedHtml();
    if (!view) return;
    const cam = camById(state.activeCam);
    view.innerHTML = stageHtml(cam, cam ? cam.scene : 'dam', '信号中断');
    const row = $('.media-row.is-on', box);
    if (row) row.scrollIntoView({ block: 'nearest' });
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
        ${stageHtml(d, 'air', '无人机未起飞')}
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
    if (state.dockView !== 'live' && drone) subject.task = state.dockView === 'route' ? drone.task : '驾驶舱画面';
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
    const items = [['cam', '监控'], ['drone', '无人机'], ['dock', '机场管理']];
    tabs.innerHTML = items.map(([id, label]) =>
      `<button type="button" role="tab" class="media-tab ${state.tab === id ? 'is-on' : ''}" data-media-tab="${id}" aria-selected="${state.tab === id ? 'true' : 'false'}">${label}</button>`).join('');
  }

  function shell() {
    return `<div class="media-console">
      <section class="media-pane" data-media-pane="cam" ${state.tab === 'cam' ? '' : 'hidden'}>
        <aside class="media-side">
          <label class="media-search"><span class="sr">搜索监控</span><input type="search" data-media-q="cam" value="${esc(state.qCam)}" placeholder="请输入搜索内容" aria-label="搜索监控"></label>
          <div class="media-groups scroll"></div>
          <div class="media-picked"></div>
        </aside>
        <div class="media-view"></div>
      </section>
      <section class="media-pane" data-media-pane="drone" ${state.tab === 'drone' ? '' : 'hidden'}>
        <aside class="media-side">
          <label class="media-search"><span class="sr">搜索无人机</span><input type="search" data-media-q="drone" value="${esc(state.qDrone)}" placeholder="请输入搜索内容" aria-label="搜索无人机"></label>
          <button type="button" class="media-fav ${state.favOnly ? 'is-on' : ''}" data-media-fav aria-pressed="${state.favOnly}">收藏</button>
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

  function focusDevice(kind, id) {
    if (kind === 'cam') {
      const cam = camById(id) || cameras().find(c => c.online) || cameras()[0];
      if (!cam) return;
      state.tab = 'cam';
      state.activeCam = cam.id;
      state.collapsed[cam.group] = false;
      if (!state.selected.includes(cam.id)) state.selected.push(cam.id);
      state.seconds = 0;
      ensureLayer('ly-video');
      locate(cam.id);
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
    if (target === 'video') focusDevice('cam');
    else if (target === 'drone') focusDevice('drone');
    else if (target === 'dock') focusDevice('dock');
    else if (camById(target)) focusDevice('cam', target);
    else if (droneById(target)) focusDevice('drone', target);
    else if (dockById(target)) focusDevice('dock', target);
    else focusDevice('cam');
    const cam = camById(state.activeCam);
    (catalog()?.groups || []).forEach(name => {
      if (state.collapsed[name] === undefined) state.collapsed[name] = !cam || name !== cam.group;
    });
    ignoreClick = true;
    render();
    setTimeout(() => { ignoreClick = false; }, 0);
    openDialog(dlg());
    const tab = $(`.media-tab[data-media-tab="${state.tab}"]`);
    if (tab) tab.focus();
  }

  function onClick(e) {
    if (ignoreClick) return;
    const tab = e.target.closest('[data-media-tab]');
    if (tab && dlg()?.contains(tab)) {
      if (tab.dataset.mediaTab === 'drone') focusDevice('drone', state.activeDrone);
      else if (tab.dataset.mediaTab === 'dock') focusDevice('dock', state.activeDock);
      else focusDevice('cam', state.activeCam);
      render();
      return;
    }
    const group = e.target.closest('[data-media-group]');
    if (group) {
      state.collapsed[group.dataset.mediaGroup] = !state.collapsed[group.dataset.mediaGroup];
      paintCam();
      return;
    }
    const star = e.target.closest('[data-media-star]');
    if (star) {
      const cam = camById(star.dataset.mediaStar);
      if (cam) cam.star = !cam.star;
      paintCam();
      return;
    }
    const camBtn = e.target.closest('[data-media-cam]');
    if (camBtn) {
      focusDevice('cam', camBtn.dataset.mediaCam);
      render();
      return;
    }
    if (e.target.closest('[data-media-clear]')) {
      state.selected = [];
      state.activeCam = null;
      paintCam();
      return;
    }
    const remove = e.target.closest('[data-media-remove]');
    if (remove) {
      state.selected = state.selected.filter(id => id !== remove.dataset.mediaRemove);
      if (state.activeCam === remove.dataset.mediaRemove) state.activeCam = state.selected[0] || null;
      if (state.activeCam) locate(state.activeCam);
      paintCam();
      return;
    }
    const droneBtn = e.target.closest('[data-media-drone]');
    if (droneBtn) {
      focusDevice('drone', droneBtn.dataset.mediaDrone);
      render();
      return;
    }
    if (e.target.closest('[data-media-fav]')) {
      state.favOnly = !state.favOnly;
      paintDrone();
      return;
    }
    const dockBtn = e.target.closest('[data-media-dock]');
    if (dockBtn) {
      focusDevice('dock', dockBtn.dataset.mediaDock);
      render();
      return;
    }
    const view = e.target.closest('[data-media-view]');
    if (view) {
      state.dockView = view.dataset.mediaView;
      state.seconds = 0;
      const dock = dockById(state.activeDock);
      if (dock) {
        locate(state.dockView === 'live' ? dock.id : (dock.droneId || dock.id));
      }
      paintDock();
      return;
    }
    if (e.target.closest('[data-media-play]')) {
      state.playing = !state.playing;
      paintDrone();
      paintDock();
      return;
    }
    if (e.target.closest('[data-media-mute]')) {
      state.muted = !state.muted;
      paintDrone();
      paintDock();
      return;
    }
    if (e.target.closest('[data-media-full]')) {
      const node = dlg();
      const max = node && $('[data-max]', node);
      if (max) max.click();
    }
  }

  function onInput(e) {
    const input = e.target.closest('[data-media-q]');
    if (!input) return;
    if (input.dataset.mediaQ === 'cam') {
      state.qCam = input.value;
      paintCam();
    } else {
      state.qDrone = input.value;
      paintDrone();
    }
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
