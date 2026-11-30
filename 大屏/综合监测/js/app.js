/* 综合监测：专题互斥 + 图层收纳 + 全局统计联动 */
window.App = (() => {
  'use strict';
  const M = window.MONITOR;
  const $ = (s, root = document) => root.querySelector(s);
  const $$ = (s, root = document) => [...root.querySelectorAll(s)];

  const state = {
    theme: 'rain',
    layers: {},
    rainMode: 'point',
    rainBasin: '余姚市',
    rainFrom: '2026-11-17T08:00',
    rainTo: '2026-11-18T20:00',
    rainBin: '',
    rainPage: 1,
    rainSort: 'desc',
    rainBound: 'all',
    weatherRange: 'short',
    waterKind: 'all',
    emergencyTab: 'all',
    search: '',
    selectedId: null,
    listPage: 1
  };

  function initLayers() {
    state.layers = {};
    M.publicLayers.forEach(l => { state.layers[l.id] = !!l.default; });
    Object.values(M.themes).forEach(t => {
      t.layers.forEach(l => { state.layers[l.id] = false; });
      Object.entries(t.defaults || {}).forEach(([id, on]) => { state.layers[id] = on; });
    });
  }

  function fitScreen() {
    const el = document.getElementById('screen');
    const s = Math.min(window.innerWidth / 1920, window.innerHeight / 1080);
    el.style.transform = `translate(${(window.innerWidth - 1920 * s) / 2}px, ${(window.innerHeight - 1080 * s) / 2}px) scale(${s})`;
  }

  function tickClock() {
    const now = new Date();
    const week = ['日', '一', '二', '三', '四', '五', '六'][now.getDay()];
    const p = n => String(n).padStart(2, '0');
    $('#dateText').textContent = `${now.getFullYear()}年${p(now.getMonth() + 1)}月${p(now.getDate())}日 星期${week}`;
    $('#timeText').textContent = `${p(now.getHours())}:${p(now.getMinutes())}:${p(now.getSeconds())}`;
  }

  let toastTimer;
  function toast(msg) {
    const el = $('#toast');
    el.textContent = msg;
    el.classList.add('is-show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => el.classList.remove('is-show'), 2200);
  }

  function themeMeta() {
    return M.themes[state.theme];
  }

  function activeViz() {
    if (state.theme !== 'weather') return null;
    const ids = ['viz-grid', 'viz-iso', 'viz-cloud', 'viz-radar', 'viz-typhoon'];
    return ids.find(id => state.layers[id]) || null;
  }

  function statusChip(status) {
    if (/超设计|超保证|紧张|重点盯防/.test(status)) return 'is-red';
    if (/超汛限|超警戒|运行|可安置/.test(status)) return 'is-orange';
    if (/关闸|停运|空闲/.test(status)) return 'is-cyan';
    if (/充足|正常|可自排|空闲/.test(status)) return 'is-green';
    return 'is-gold';
  }

  /* ---------- 地图标记 ---------- */
  function buildMarkers() {
    const L = state.layers;
    const out = [];
    if (state.theme === 'rain') {
      if (L['ly-rain-point'] || L['ly-rain-label']) {
        M.rainStations.forEach(s => {
          out.push({
            item: s,
            kind: 'rain',
            label: L['ly-rain-label'] ? `${s.rain.toFixed(1)} mm` : null
          });
        });
      }
    } else if (state.theme === 'water') {
      M.waterSites.forEach(s => {
        const showRes = s.kind === 'reservoir' && L['ly-reservoir'];
        const showSec = s.kind === 'section' && L['ly-section'];
        if (!showRes && !showSec) return;
        out.push({
          item: s,
          kind: s.kind,
          label: L['ly-hydro-label'] ? `${s.level.toFixed(2)} m` : null
        });
      });
    } else if (state.theme === 'eng') {
      M.engSites.forEach(s => {
        const show = (s.kind === 'gate' && L['ly-gate']) || (s.kind === 'pump' && L['ly-pump']);
        if (!show) return;
        const label = L['ly-eng-label']
          ? (s.kind === 'pump' ? `${s.flow} m³/s` : (s.open ? '开' : '关'))
          : null;
        out.push({ item: s, kind: s.kind, label });
      });
    } else if (state.theme === 'emergency') {
      if (L['ly-warehouse']) {
        M.warehouses.forEach(s => out.push({ item: s, kind: 'warehouse', label: s.name.replace(/防汛|应急|物资|库|点/g, '').slice(0, 4) }));
      }
      if (L['ly-shelter']) {
        M.shelters.forEach(s => out.push({ item: s, kind: 'shelter', label: `${s.occupied}/${s.capacity}` }));
      }
      if (L['ly-keyobj']) {
        M.keyObjects.forEach(s => out.push({ item: s, kind: 'keyobj', label: s.type }));
      }
    } else if (state.theme === 'weather') {
      M.weatherForecast.regions.forEach((r, i) => {
        const pts = [
          { x: 620, y: 480 }, { x: 480, y: 400 }, { x: 450, y: 700 },
          { x: 380, y: 320 }, { x: 540, y: 460 }
        ];
        out.push({
          item: { id: `wx-${i}`, name: r.name, rain: r.rain, status: '预报', x: pts[i].x, y: pts[i].y },
          kind: 'rain',
          label: `${r.rain} mm`
        });
      });
    }
    return out;
  }

  function refreshMap() {
    /* 地图由态势总览 MapView 绘制，这里只同步勾选，避免重复建图 */
  }

  function markRow(id) {
    state.selectedId = id;
    $$('#statsBody tr').forEach(r => r.classList.toggle('is-sel', r.dataset.id === id));
  }

  function focusRow(row) {
    if (!window.MapView) return;
    const mapId = row.dataset.map;
    if (mapId && window.MapView.locate(mapId)) return;
    if (window.MapView.locate(row.dataset.id)) return;
    const x = Number(row.dataset.x);
    const y = Number(row.dataset.y);
    if (Number.isFinite(x) && Number.isFinite(y)) {
      window.MapView.locateAt(x, y, row.dataset.period != null ? 'rain' : 'hydro');
    }
  }

  function openRow(row) {
    markRow(row.dataset.id);
    const rain = M.rainStations.find(s => s.id === row.dataset.id);
    if (rain && window.SituationApp) {
      if (rain.mapId) window.SituationApp.openObject(rain.mapId);
      else window.SituationApp.openRain({ ...rain, period: Number(row.dataset.period) });
      return;
    }
    if (window.SituationApp) window.SituationApp.openObject(row.dataset.id);
    else if (window.FeaturePop) window.FeaturePop.open(row.dataset.id);
  }

  /* ---------- 图层面板 / 快捷条 ---------- */
  function renderLayerPanel() {
    const theme = themeMeta();
    const themeChecks = theme.layers.map(l => `
      <label class="chk"><input type="checkbox" data-layer="${l.id}" ${state.layers[l.id] ? 'checked' : ''}>${l.name}</label>
    `).join('');
    const pubChecks = M.publicLayers.map(l => `
      <label class="chk"><input type="checkbox" data-layer="${l.id}" ${state.layers[l.id] ? 'checked' : ''}>${l.name}</label>
    `).join('');

    $('#layerBody').innerHTML = `
      <div class="layer-group" data-group="theme">
        <div class="lg-head"><i class="caret"></i>当前专题 · ${theme.name}<span class="tag">主图层</span>
          <span class="all" data-all="theme">全选</span></div>
        <div class="lg-body">${themeChecks}</div>
      </div>
      <div class="layer-group" data-group="public">
        <div class="lg-head"><i class="caret"></i>公共底图<span class="all" data-all="public">全选</span></div>
        <div class="lg-body">${pubChecks}</div>
      </div>
      <p class="muted" style="padding:6px 2px 0;font-size:12px;line-height:1.5;color:var(--text-muted)">
        左侧切换专题会清空其他专题图层，避免图面叠加杂乱；公共底图在专题切换后保留。
      </p>`;

    $$('#layerBody input[data-layer]').forEach(input => {
      input.addEventListener('change', () => setLayer(input.dataset.layer, input.checked, true));
    });
    $$('#layerBody .all').forEach(btn => {
      btn.addEventListener('click', () => {
        const group = btn.closest('.layer-group');
        const inputs = $$('input[data-layer]', group);
        const allOn = inputs.every(i => i.checked);
        inputs.forEach(i => {
          i.checked = !allOn;
          setLayer(i.dataset.layer, i.checked, false);
        });
        syncUI();
      });
    });
    $$('#layerBody .lg-head').forEach(h => {
      h.addEventListener('click', e => {
        if (e.target.classList.contains('all')) return;
        h.parentElement.classList.toggle('is-collapsed');
      });
    });
  }

  function renderLayerHint() {
    const hint = $('#layerHint');
    if (!hint) return;
    hint.innerHTML = '';
    hint.hidden = true;
  }

  function applyCheck(id, on) {
    state.layers[id] = on;
    const input = document.querySelector(`#popLayers input[data-layer="${id}"]`);
    if (input && input.checked !== on) {
      input.checked = on;
      input.dispatchEvent(new Event('change', { bubbles: true }));
    }
  }

  function setLayer(id, on, sync) {
    const theme = themeMeta();
    const def = theme.layers.find(l => l.id === id);
    if (def && def.exclusive === 'viz') {
      theme.layers.filter(l => l.exclusive === 'viz').forEach(l => applyCheck(l.id, false));
    }
    applyCheck(id, on);
    if (sync !== false) syncUI();
  }

  /* ---------- 右侧全局统计 ---------- */
  function kpi(k, v, u, cls, note) {
    return `<div class="kpi-card"><div class="k">${k}</div><div class="v ${cls || ''}">${v}${u ? `<span class="u">${u}</span>` : ''}${note ? `<span class="who">${note}</span>` : ''}</div></div>`;
  }

  function tableWrap(head, rows) {
    return `<div class="table-scroll"><table class="stat-table"><thead>${head}</thead><tbody>${rows}</tbody></table></div>`;
  }

  function pageOf(list) {
    const size = 6;
    const pages = Math.max(1, Math.ceil(list.length / size));
    const page = Math.min(Math.max(1, state.listPage || 1), pages);
    state.listPage = page;
    return { page, pages, size, rows: list.slice((page - 1) * size, page * size) };
  }

  function pager(page, pages) {
    return `<div class="pager">
      <button type="button" data-list-page="${page - 1}" ${page <= 1 ? 'disabled' : ''}>上一页</button>
      <span>${page} / ${pages}</span>
      <button type="button" data-list-page="${page + 1}" ${page >= pages ? 'disabled' : ''}>下一页</button>
    </div>`;
  }

  function renderWeather() {
    const w = M.weatherForecast;
    const range = state.weatherRange;
    const labels = range === 'short' ? w.shortLabels : w.h72Labels;
    const values = range === 'short' ? w.shortValues : w.h72Values;
    return `
      <div class="seg-tabs">
        <button type="button" class="seg-tab ${range === 'short' ? 'is-on' : ''}" data-wx="short">短临</button>
        <button type="button" class="seg-tab ${range === 'h72' ? 'is-on' : ''}" data-wx="h72">未来72小时</button>
      </div>
      <div class="kpi-strip">
        ${kpi('时段雨量', values.reduce((a, b) => a + b, 0).toFixed(1), 'mm', 'is-gold')}
        ${kpi('区域数', w.regions.length, '个')}
        ${kpi('最高片区', Math.max(...w.regions.map(r => r.rain)).toFixed(1), 'mm')}
      </div>
      <div class="block-title">降雨预报<span class="spacer"></span><span class="meta">${w.source}</span></div>
      <div class="chart-box" id="wxChart"></div>
      <div class="block-title">区域统计<span class="spacer"></span><span class="meta">面雨量 mm</span></div>
      ${(() => {
        const pg = pageOf(w.regions);
        return tableWrap(
          '<tr><th>区域</th><th class="num">雨量</th></tr>',
          pg.rows.map(r => `<tr data-row="${r.name}"><td>${r.name}</td><td class="num">${r.rain.toFixed(1)}</td></tr>`).join('')
        ) + pager(pg.page, pg.pages);
      })()}
      <div class="block-title">潮汐预报<span class="spacer"></span><span class="meta">cm</span></div>
      <div class="chart-box" id="tideChart"></div>`;
  }

  function rainHours() {
    const from = new Date(state.rainFrom).getTime();
    const to = new Date(state.rainTo).getTime();
    if (!Number.isFinite(from) || !Number.isFinite(to) || to <= from) return 1;
    return Math.min(72, Math.max(1, (to - from) / 36e5));
  }

  function renderRain() {
    const hours = rainHours();
    const withRain = M.rainStations.map(s => ({ ...s, period: M.periodRain(s, hours) }));
    const scoped = withRain.filter(s => {
      if (state.rainBasin && state.rainBasin !== '余姚市' && s.basin !== state.rainBasin) return false;
      if (state.rainBound === 'bound' && !s.boundary) return false;
      if (state.rainBound === 'inner' && s.boundary) return false;
      return !state.search || s.name.includes(state.search) || s.region.includes(state.search) || s.basin.includes(state.search);
    });
    const bins = M.rainBinCounts(scoped.map(s => s.period));
    const listed = scoped.filter(s => !state.rainBin || M.binOf(s.period).label === state.rainBin);
    const sorted = state.rainSort === 'desc'
      ? listed.slice().sort((a, b) => b.period - a.period)
      : listed.slice();
    const pageSize = 6;
    const pages = Math.max(1, Math.ceil(sorted.length / pageSize));
    const page = Math.min(state.rainPage, pages);
    const pageRows = sorted.slice((page - 1) * pageSize, page * pageSize);
    const top = scoped.reduce((a, s) => (!a || s.period > a.period ? s : a), null);
    const maxRain = top ? top.period : 0;
    const avgRain = scoped.length ? scoped.reduce((a, s) => a + s.period, 0) / scoped.length : 0;
    const mode = state.rainMode;
    return `
      <div class="seg-tabs">
        <button type="button" class="seg-tab ${mode === 'point' ? 'is-on' : ''}" data-rain="point">点雨量</button>
        <button type="button" class="seg-tab ${mode === 'area' ? 'is-on' : ''}" data-rain="area">面雨量</button>
      </div>
      <div class="filter-row">
        <select class="sel" id="rainBasin" aria-label="统计分区">
          ${M.rainBasins.map(name => `<option value="${name}" ${name === state.rainBasin ? 'selected' : ''}>${name}</option>`).join('')}
        </select>
        <select class="sel" id="rainBound" aria-label="边界测站">
          <option value="all" ${state.rainBound === 'all' ? 'selected' : ''}>全部测站</option>
          <option value="bound" ${state.rainBound === 'bound' ? 'selected' : ''}>边界测站</option>
          <option value="inner" ${state.rainBound === 'inner' ? 'selected' : ''}>非边界</option>
        </select>
        <input class="inp" id="rainSearch" placeholder="站名 / 片区" value="${state.search}" aria-label="搜索雨量站">
      </div>
      <div class="filter-row time-row">
        <input class="inp" id="rainFrom" type="datetime-local" value="${state.rainFrom}" aria-label="开始时间">
        <span class="time-to">至</span>
        <input class="inp" id="rainTo" type="datetime-local" value="${state.rainTo}" aria-label="结束时间">
      </div>
      <div class="kpi-strip">
        ${kpi('测站', scoped.length, '个')}
        ${kpi('最大', maxRain.toFixed(1), 'mm', 'is-gold', top ? top.name : '')}
        ${kpi('均值', avgRain.toFixed(1), 'mm')}
      </div>
      ${mode === 'point' ? `
        <div class="block-title">雨量分布<span class="spacer"></span><span class="meta">点击筛选列表</span></div>
        <div class="dist-grid">
          ${bins.map(b => `
            <button type="button" class="dist-cell ${state.rainBin === b.label ? 'is-on' : ''}" data-rain-bin="${b.label}">
              <span class="lab"><i class="dot" style="background:${b.color}"></i>${b.label} mm</span>
              <span class="num">${b.count}<small>站</small></span>
            </button>`).join('')}
        </div>
        <div class="block-title">雨量站点
          <span class="spacer"></span>
          <span class="meta">${sorted.length} 站${state.rainBin ? ' · ' + state.rainBin + ' mm' : ''}</span>
        </div>
        <div class="seg-tabs rain-sort">
          <button type="button" class="seg-tab ${state.rainSort === 'all' ? 'is-on' : ''}" data-rain-sort="all">全部</button>
          <button type="button" class="seg-tab ${state.rainSort === 'desc' ? 'is-on' : ''}" data-rain-sort="desc">累计雨量降序</button>
        </div>
        ${tableWrap(
          '<tr><th class="rank">#</th><th>站名</th><th>片区</th><th>归属</th><th class="num">累计雨量</th></tr>',
          pageRows.map((s, i) => {
            const bin = M.binOf(s.period);
            return `<tr data-id="${s.id}" data-map="${s.mapId || ''}" data-x="${s.x}" data-y="${s.y}" data-period="${s.period.toFixed(1)}" class="${state.selectedId === s.id ? 'is-sel' : ''}">
            <td class="rank">${(page - 1) * pageSize + i + 1}</td>
            <td>${s.name}${s.boundary ? ' · 边界' : ''}</td><td>${s.basin}</td><td>${s.dept}</td>
            <td class="num" style="color:${bin.color}">${s.period.toFixed(1)}</td></tr>`;
          }).join('') || '<tr><td colspan="5" style="text-align:center;color:var(--text-muted)">该条件下无测站</td></tr>'
        )}
        <div class="pager">
          <button type="button" data-rain-page="${page - 1}" ${page <= 1 ? 'disabled' : ''}>上一页</button>
          <span>${page} / ${pages}</span>
          <button type="button" data-rain-page="${page + 1}" ${page >= pages ? 'disabled' : ''}>下一页</button>
        </div>` : `
        <div class="block-title">降雨等值面<span class="spacer"></span><span class="meta">昨日 08:00 至今</span></div>
        ${tableWrap(
          '<tr><th>等级 mm</th><th class="num">面积比</th><th>最大点</th></tr>',
          `<tr><td>0.0—30.0</td><td class="num">100%</td><td>梨洲 · 20 mm</td></tr>
           <tr><td>30.1—50.0</td><td class="num">0%</td><td>—</td></tr>`
        )}
        <div class="block-title">区域面雨量<span class="spacer"></span><span class="meta">河区</span></div>
        ${(() => {
          const pg = pageOf(M.areaRain);
          return tableWrap(
            '<tr><th>区域</th><th class="num">面雨量</th></tr>',
            pg.rows.map(a => `<tr><td>${a.name}</td><td class="num">${a.rain.toFixed(2)}</td></tr>`).join('')
          ) + pager(pg.page, pg.pages);
        })()}`}`;
  }

  function renderWater() {
    const kindSel = state.waterKind || 'all';
    const list = M.waterSites.filter(s => {
      if (kindSel !== 'all' && s.kind !== kindSel) return false;
      return !state.search || s.name.includes(state.search);
    });
    const danger = list.filter(s => /超设计|超保证/.test(s.status)).length;
    const warn = list.filter(s => /超汛限|超警戒/.test(s.status)).length;
    const ok = list.length - danger - warn;
    return `
      <div class="filter-row">
        <select class="sel" id="waterKind" aria-label="对象类型">
          <option value="all" ${kindSel === 'all' ? 'selected' : ''}>全部对象</option>
          <option value="reservoir" ${kindSel === 'reservoir' ? 'selected' : ''}>水库</option>
          <option value="section" ${kindSel === 'section' ? 'selected' : ''}>断面</option>
        </select>
        <input class="inp" id="waterSearch" placeholder="名称检索" value="${state.search}" aria-label="搜索水情对象">
      </div>
      <div class="kpi-strip">
        ${kpi('监测对象', list.length, '个')}
        ${kpi('超警超限', warn + danger, '个', danger ? 'is-danger' : 'is-warn')}
        ${kpi('正常', ok, '个')}
      </div>
      <div class="block-title">状态分布<span class="spacer"></span><span class="meta">全局</span></div>
      <div class="dist-grid">
        <div class="dist-cell"><span class="lab"><i class="dot" style="background:#13f6bb"></i>正常</span><span class="num">${ok}<small>处</small></span></div>
        <div class="dist-cell"><span class="lab"><i class="dot" style="background:#ff9d38"></i>超汛限/警戒</span><span class="num">${warn}<small>处</small></span></div>
        <div class="dist-cell"><span class="lab"><i class="dot" style="background:#ff595c"></i>超保证/设计</span><span class="num">${danger}<small>处</small></span></div>
        <div class="dist-cell"><span class="lab"><i class="dot" style="background:#7ffbf5"></i>水库</span><span class="num">${list.filter(s => s.kind === 'reservoir').length}<small>座</small></span></div>
      </div>
      <div class="block-title">水情明细<span class="spacer"></span><span class="meta">水位 m</span></div>
      ${(() => {
        const pg = pageOf(list);
        return tableWrap(
          '<tr><th>名称</th><th>类型</th><th class="num">水位</th><th>状态</th></tr>',
          pg.rows.map(s => `<tr data-id="${s.id}" data-x="${s.x}" data-y="${s.y}" class="${state.selectedId === s.id ? 'is-sel' : ''}">
            <td>${s.name}</td><td>${s.kind === 'reservoir' ? '水库' : '断面'}</td>
            <td class="num">${s.level.toFixed(2)}</td>
            <td><span class="chip ${statusChip(s.status)}">${s.status}</span></td></tr>`).join('')
            || '<tr><td colspan="4" style="text-align:center;color:var(--text-muted)">无匹配对象</td></tr>'
        ) + pager(pg.page, pg.pages);
      })()}`;
  }

  function renderEng() {
    const list = M.engSites.filter(s => !state.search || s.name.includes(state.search));
    const gates = list.filter(s => s.kind === 'gate');
    const pumps = list.filter(s => s.kind === 'pump');
    return `
      <div class="filter-row">
        <input class="inp" id="engSearch" placeholder="闸站 / 泵站" value="${state.search}" aria-label="搜索工情对象" style="flex:1">
      </div>
      <div class="kpi-strip">
        ${kpi('闸站', gates.length, '座')}
        ${kpi('开闸', gates.filter(g => g.open).length, '座', 'is-gold')}
        ${kpi('泵站运行', pumps.filter(p => p.running).length, '座')}
      </div>
      <div class="block-title">工况分布<span class="spacer"></span><span class="meta">全局</span></div>
      <div class="dist-grid">
        <div class="dist-cell"><span class="lab"><i class="dot" style="background:#13f6bb"></i>开闸</span><span class="num">${gates.filter(g => g.open).length}<small>座</small></span></div>
        <div class="dist-cell"><span class="lab"><i class="dot" style="background:#78a9bb"></i>关闸</span><span class="num">${gates.filter(g => !g.open).length}<small>座</small></span></div>
        <div class="dist-cell"><span class="lab"><i class="dot" style="background:#ff9d38"></i>泵站运行</span><span class="num">${pumps.filter(p => p.running).length}<small>座</small></span></div>
        <div class="dist-cell"><span class="lab"><i class="dot" style="background:#7ffbf5"></i>排涝流量</span><span class="num">${pumps.reduce((a, p) => a + p.flow, 0).toFixed(0)}<small>m³/s</small></span></div>
      </div>
      <div class="block-title">工情明细<span class="spacer"></span><span class="meta">${list.length} 处</span></div>
      ${(() => {
        const pg = pageOf(list);
        return tableWrap(
          '<tr><th>名称</th><th>类型</th><th>工况</th></tr>',
          pg.rows.map(s => `<tr data-id="${s.id}" data-x="${s.x}" data-y="${s.y}" class="${state.selectedId === s.id ? 'is-sel' : ''}">
            <td>${s.name}</td><td>${s.kind === 'gate' ? '闸站' : '泵站'}</td>
            <td><span class="chip ${statusChip(s.status)}">${s.status}</span></td></tr>`).join('')
            || '<tr><td colspan="3" style="text-align:center;color:var(--text-muted)">无匹配对象</td></tr>'
        ) + pager(pg.page, pg.pages);
      })()}`;
  }

  function renderEmergency() {
    const tab = state.emergencyTab;
    const packs = [
      { id: 'warehouse', layer: 'ly-warehouse', name: '物资仓库', data: M.warehouses },
      { id: 'shelter', layer: 'ly-shelter', name: '避灾点', data: M.shelters },
      { id: 'keyobj', layer: 'ly-keyobj', name: '重点防汛对象', data: M.keyObjects }
    ];
    const activePacks = tab === 'all' ? packs.filter(p => state.layers[p.layer]) : packs.filter(p => p.id === tab);
    const allCount = M.warehouses.length + M.shelters.length + M.keyObjects.length;
    const tense = M.warehouses.filter(w => w.status === '紧张').length;
    const used = M.shelters.filter(s => s.occupied > 0).length;

    const detailList = [];
    activePacks.forEach(pack => {
      pack.data
        .filter(s => !state.search || s.name.includes(state.search) || (s.region || '').includes(state.search))
        .forEach(s => {
          let extra = '';
          if (pack.id === 'warehouse') extra = `${s.stock}${s.unit}`;
          if (pack.id === 'shelter') extra = `${s.occupied}/${s.capacity}`;
          if (pack.id === 'keyobj') extra = s.level;
          detailList.push({ s, pack, extra });
        });
    });
    const emPage = pageOf(detailList);
    const detailRows = emPage.rows.map(({ s, pack, extra }) =>
      `<tr data-id="${s.id}" data-x="${s.x}" data-y="${s.y}" class="${state.selectedId === s.id ? 'is-sel' : ''}">
        <td>${s.name}</td><td>${pack.name}</td><td>${s.region || s.type || '—'}</td>
        <td class="num">${extra}</td>
        <td><span class="chip ${statusChip(s.status)}">${s.status}</span></td></tr>`).join('');

    return `
      <div class="sub-layer-row">
        <button type="button" class="sub-layer ${tab === 'all' ? 'is-on' : ''}" data-em="all">全部</button>
        <button type="button" class="sub-layer ${tab === 'warehouse' ? 'is-on' : ''}" data-em="warehouse">物资库</button>
        <button type="button" class="sub-layer ${tab === 'shelter' ? 'is-on' : ''}" data-em="shelter">避灾点</button>
        <button type="button" class="sub-layer ${tab === 'keyobj' ? 'is-on' : ''}" data-em="keyobj">重点对象</button>
      </div>
      <div class="filter-row">
        <input class="inp" id="emSearch" placeholder="名称 / 片区" value="${state.search}" aria-label="搜索应急对象" style="flex:1">
      </div>
      <div class="kpi-strip">
        ${kpi('应急对象', allCount, '处')}
        ${kpi('物资紧张', tense, '库', tense ? 'is-warn' : '')}
        ${kpi('已启用避灾点', used, '处', used ? 'is-gold' : '')}
      </div>
      <div class="block-title">图层统计<span class="spacer"></span><span class="meta">可多选叠加</span></div>
      <div class="dist-grid">
        <div class="dist-cell" data-em-layer="ly-warehouse"><span class="lab"><i class="dot" style="background:#f8c247"></i>物资仓库</span><span class="num">${M.warehouses.length}<small>处</small></span></div>
        <div class="dist-cell" data-em-layer="ly-shelter"><span class="lab"><i class="dot" style="background:#13f6bb"></i>避灾点</span><span class="num">${M.shelters.length}<small>处</small></span></div>
        <div class="dist-cell" data-em-layer="ly-keyobj"><span class="lab"><i class="dot" style="background:#ff595c"></i>重点对象</span><span class="num">${M.keyObjects.length}<small>处</small></span></div>
        <div class="dist-cell"><span class="lab"><i class="dot" style="background:#7ffbf5"></i>总安置容量</span><span class="num">${M.shelters.reduce((a, s) => a + s.capacity, 0)}<small>人</small></span></div>
      </div>
      <div class="block-title">对象明细<span class="spacer"></span><span class="meta">点击定位</span></div>
      ${tableWrap(
        '<tr><th>名称</th><th>类型</th><th>片区</th><th class="num">指标</th><th>状态</th></tr>',
        detailRows || '<tr><td colspan="5" style="color:var(--text-muted);text-align:center;padding:18px">请在图层中勾选应急子层</td></tr>'
      )}
      ${pager(emPage.page, emPage.pages)}`;
  }

  function renderStats() {
    const theme = themeMeta();
    const icon = {
      weather: '#i-weather', rain: '#i-rain', water: '#i-water', eng: '#i-eng', emergency: '#i-emergency'
    }[state.theme];
    $('#statsTitle').textContent = `${theme.name} · 全局统计`;
    $('#statsIco').setAttribute('href', icon);
    $('#statsTime').textContent = M.updatedAt;

    const body = $('#statsBody');
    if (state.theme === 'weather') body.innerHTML = renderWeather();
    else if (state.theme === 'rain') body.innerHTML = renderRain();
    else if (state.theme === 'water') body.innerHTML = renderWater();
    else if (state.theme === 'eng') body.innerHTML = renderEng();
    else body.innerHTML = renderEmergency();

    bindStatsEvents();
    drawCharts();
  }

  function drawCharts() {
    if (state.theme !== 'weather' || !window.Charts) return;
    const w = M.weatherForecast;
    const box = $('#wxChart');
    const tide = $('#tideChart');
    if (box) {
      const labels = state.weatherRange === 'short' ? w.shortLabels : w.h72Labels;
      const values = state.weatherRange === 'short' ? w.shortValues : w.h72Values;
      Charts.bars(box, { labels, values, forecastFrom: 0, height: 110 });
    }
    if (tide && Charts.line) {
      Charts.line(tide, {
        labels: w.tideLabels,
        series: [{ name: '潮位', values: w.tideValues, color: '#12f1e8', area: true }],
        min: 80, max: 280, height: 110, unit: 'cm', splitAt: 0
      });
    }
  }

  function bindStatsEvents() {
    $$('[data-wx]').forEach(b => b.addEventListener('click', () => {
      state.weatherRange = b.dataset.wx;
      renderStats();
    }));
    const rainBasin = $('#rainBasin');
    if (rainBasin) rainBasin.addEventListener('change', () => {
      state.rainBasin = rainBasin.value;
      state.rainPage = 1;
      renderStats();
    });
    const rainFrom = $('#rainFrom');
    const rainTo = $('#rainTo');
    if (rainFrom) rainFrom.addEventListener('change', () => {
      state.rainFrom = rainFrom.value;
      state.rainPage = 1;
      renderStats();
      if (window.MapView) window.MapView.setRainWindow(state.rainFrom, state.rainTo);
    });
    if (rainTo) rainTo.addEventListener('change', () => {
      state.rainTo = rainTo.value;
      state.rainPage = 1;
      renderStats();
      if (window.MapView) window.MapView.setRainWindow(state.rainFrom, state.rainTo);
    });
    $$('[data-rain-bin]').forEach(b => b.addEventListener('click', () => {
      state.rainBin = state.rainBin === b.dataset.rainBin ? '' : b.dataset.rainBin;
      state.rainPage = 1;
      renderStats();
    }));
    $$('[data-rain-page]').forEach(b => b.addEventListener('click', () => {
      if (b.disabled) return;
      state.rainPage = Number(b.dataset.rainPage);
      renderStats();
    }));
    $$('[data-list-page]').forEach(b => b.addEventListener('click', () => {
      if (b.disabled) return;
      state.listPage = Number(b.dataset.listPage);
      renderStats();
    }));
    const rainBound = $('#rainBound');
    if (rainBound) rainBound.addEventListener('change', () => {
      state.rainBound = rainBound.value;
      state.rainPage = 1;
      renderStats();
    });
    $$('[data-rain-sort]').forEach(b => b.addEventListener('click', () => {
      state.rainSort = b.dataset.rainSort;
      state.rainPage = 1;
      renderStats();
    }));
    $$('button[data-rain]').forEach(b => b.addEventListener('click', () => {
      state.rainMode = b.dataset.rain;
      if (state.rainMode === 'area') setLayer('ly-isoline', true, false);
      else setLayer('ly-rain', true, false);
      syncUI();
    }));
    $$('[data-em]').forEach(b => b.addEventListener('click', () => {
      state.listPage = 1;
      state.emergencyTab = b.dataset.em;
      if (b.dataset.em !== 'all') {
        const map = { warehouse: 'ly-warehouse', shelter: 'ly-shelter', keyobj: 'ly-keyobj' };
        const layer = map[b.dataset.em];
        if (layer && !state.layers[layer]) setLayer(layer, true, false);
      }
      renderStats();
      refreshMap();
      renderLayerHint();
    }));
    $$('[data-em-layer]').forEach(cell => {
      cell.addEventListener('click', () => setLayer(cell.dataset.emLayer, !state.layers[cell.dataset.emLayer], true));
    });

    const searchIds = ['#rainSearch', '#waterSearch', '#engSearch', '#emSearch'];
    searchIds.forEach(sel => {
      const el = $(sel);
      if (!el) return;
      el.addEventListener('input', () => {
        state.search = el.value.trim();
        state.listPage = 1;
        state.rainPage = 1;
        renderStats();
      });
    });
    const waterKind = $('#waterKind');
    if (waterKind) waterKind.addEventListener('change', () => {
      state.waterKind = waterKind.value;
      state.listPage = 1;
      renderStats();
    });

    $$('#statsBody [data-id]').forEach(row => {
      row.addEventListener('click', () => {
        markRow(row.dataset.id);
        focusRow(row);
      });
      row.addEventListener('dblclick', e => {
        e.preventDefault();
        openRow(row);
      });
    });
  }

  const THEME_CHECKS = {
    weather: ['ly-isoline'],
    rain: ['ly-rain'],
    water: ['ly-reservoir', 'ly-hydro', 'ly-tide'],
    eng: ['ly-zhan', 'ly-beng', 'ly-difang'],
    emergency: ['ly-warehouse', 'ly-shelter', 'ly-keyobj']
  };

  function applyThemeLayers(id) {
    const on = new Set(THEME_CHECKS[id] || []);
    $$('#popLayers input[data-layer]').forEach(input => {
      applyCheck(input.dataset.layer, on.has(input.dataset.layer));
    });
  }

  function enablePinLabels() {
    const chk = document.getElementById('chkPinLabels');
    if (!chk || chk.checked) return;
    chk.checked = true;
    chk.dispatchEvent(new Event('change', { bubbles: true }));
  }

  function openLayerPanel() {
    const pop = document.getElementById('popLayers');
    const btn = document.querySelector('[data-pop="popLayers"]');
    enablePinLabels();
    if (!pop || !pop.hidden) return;
    if (btn) btn.click();
    else pop.hidden = false;
  }

  function syncChrome() {
    const theme = themeMeta();
    $$('.theme-btn').forEach(b => {
      const on = b.dataset.theme === state.theme;
      b.classList.toggle('is-active', on);
      if (on) b.setAttribute('aria-current', 'true');
      else b.removeAttribute('aria-current');
    });
    $('#stateLine').textContent = `${theme.name}监测 · 图层联动 · 更新 ${M.updatedAt}`;
    const onLayers = theme.layers.filter(l => state.layers[l.id]).map(l => l.name);
    const checked = (THEME_CHECKS[state.theme] || [])
      .map(id => document.querySelector(`#popLayers input[data-layer="${id}"]`))
      .filter(input => input && input.checked)
      .map(input => input.parentElement.textContent.trim());
    const names = checked.length ? checked : onLayers;
    $('#pillTheme').textContent = names.length
      ? `${theme.name}：${names.join(' / ')}`
      : `${theme.name}：未启用子图层`;
  }

  function syncUI() {
    syncChrome();
    renderLayerHint();
    renderStats();
    refreshMap();
  }

  function switchTheme(id) {
    if (!M.themes[id]) return;
    const changed = id !== state.theme;
    state.theme = id;
    state.search = '';
    state.selectedId = null;
    state.listPage = 1;
    state.emergencyTab = 'all';
    if (id === 'rain') state.rainMode = 'point';
    applyThemeLayers(id);
    syncUI();
    setTimeout(openLayerPanel, 0);
    if (changed) toast(`已切换至${M.themes[id].name}专题`);
  }

  function bind() {
    $$('.theme-btn').forEach(b => b.addEventListener('click', () => switchTheme(b.dataset.theme)));
    const fold = $('#statsFold');
    if (fold) fold.addEventListener('click', () => {
      const layout = document.querySelector('.layout-monitor');
      const collapsed = layout.classList.toggle('is-stats-collapsed');
      fold.textContent = collapsed ? '展开' : '收起';
      fold.setAttribute('aria-expanded', String(!collapsed));
    });
  }

  function init() {
    initLayers();
    fitScreen();
    tickClock();
    setInterval(tickClock, 1000);
    window.addEventListener('resize', fitScreen);
    if (window.SituationApp) window.SituationApp.initMapUI();
    else if (window.MapView) window.MapView.init();
    document.addEventListener('mapselect', e => {
      const id = e.detail.id;
      const rain = M.rainStations.find(s => s.mapId === id || s.id === id);
      markRow(rain ? rain.id : id);
    });
    bind();
    applyThemeLayers(state.theme);
    if (window.MapView) window.MapView.setRainWindow(state.rainFrom, state.rainTo);
    syncUI();
  }

  document.addEventListener('DOMContentLoaded', init);
  return { switchTheme, syncUI };
})();
