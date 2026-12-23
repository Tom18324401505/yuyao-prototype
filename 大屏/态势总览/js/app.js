/* 态势总览大屏交互层 */
(() => {
  const D = window.DEMO;
  const SECTION_INFO = {
    zhangting: { reason: '上游来水叠加，预报峰值超保证 0.16 m', impact: '丈亭镇区、沿江堤防及农田', protect: '丈亭镇区、杭甬运河沿线', levee: '丈亭段堤防', leveeTop: 4.60 },
    shushan: { reason: '姚江上游来水与城区排水叠加', impact: '蜀山闸上两岸堤防', protect: '城区东部、沿线企业', levee: '蜀山段堤防', leveeTop: 4.45 },
    chengqu: { reason: '当前未超警戒，预报过程平稳', impact: '—', protect: '余姚城区', levee: '城区堤防', leveeTop: 4.20 },
    xihenghe: { reason: '当前未超警戒，上游来水可控', impact: '—', protect: '西横河片区', levee: '西横河堤防', leveeTop: 3.40 },
    yaojiangzha: { reason: '下游潮位顶托，东泄不畅', impact: '姚江大闸上游两岸', protect: '河姆渡镇、沿线农田', levee: '姚江大闸段堤防', leveeTop: 4.00 },
    linhaipu: { reason: '北排河网高水位，外排受限', impact: '临海浦两岸', protect: '临山镇区', levee: '临海浦堤防', leveeTop: 3.50 }
  };
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => [...r.querySelectorAll(s)];

  // 坝型与剖面表达：按真实坝型区分体型、防渗体与坝体材质。
  const DAM_TYPES = {
    'clay-slope': { label: '粘土斜墙坝', kind: 'earth', core: 'slope' },
    'clay-core': { label: '粘土心墙砂壳坝', kind: 'earth', core: 'center' },
    'cfrd': { label: '混凝土面板堆石坝', kind: 'rockfill' },
    'gravity': { label: '混凝土重力坝', kind: 'concrete' }
  };
  const damInfo = r => DAM_TYPES[r.damProfile] || { label: r.damType || '土石坝', kind: 'earth', core: 'slope' };

  // 全局预报任务：右侧预报情景选中后驱动调度运行切换为预报模式。
  const scenarioById = id => D.scenarios.find(s => s.id === id) || null;
  function dispatchTask() {
    const scn = activeScenario ? scenarioById(activeScenario) : null;
    return scn ? { scn, fc: D.forecast[scn.id] } : null;
  }

  function dispatchModeBar() {
    const t = dispatchTask();
    if (!t) return '';
    return `<div class="dispatch-mode is-forecast">
      <span class="dm-tag">预报任务</span><b>${t.scn.name}</b>
      <span class="dm-note">起报 ${t.scn.start} · 累计降雨 ${t.scn.rain.toFixed(1)} mm · ${t.scn.status}</span>
      <button class="dm-link" data-goto="clear">退出预报 ×</button>
    </div>`;
  }

  function forecastMetrics(metrics) {
    return `<div class="metric-row is-forecast">
      ${metrics.map(m => `<div class="metric"><span class="k">${m.k}</span><div class="v">${m.v}<small>${m.u}</small></div></div>`).join('')}
    </div>`;
  }

  function forecastAdvice(fc, scn) {
    return `<div class="fc-advice">
      <div class="fc-advice-head">调度建议<span>${scn.name} · 起报 ${scn.start}</span></div>
      <ol>${fc.advice.map(a => `<li>${a}</li>`).join('')}</ol>
    </div>`;
  }

  // 预报任务的风险对象：断面取预报峰值，水库取当前水位叠加情景涨幅。
  function riskItems(t) {
    return (D.scenarioRiskIds[t.scn.id] || []).map(id => {
      const s = D.sections.find(x => x.id === id);
      if (s) {
        const lv = s.peak + (t.scn.peakAdj || 0);
        return {
          name: s.short || s.name,
          v: lv.toFixed(2),
          tag: lv >= s.guar ? '超保证' : '超警戒',
          cls: lv >= s.guar ? 'is-guar' : 'is-warn'
        };
      }
      const r = D.reservoirs.find(x => x.id === id);
      if (r) {
        return { name: r.short || r.name, v: (r.level + t.scn.rise).toFixed(2), tag: '水库', cls: 'is-res' };
      }
      return null;
    }).filter(Boolean);
  }

  function riskGrid(t) {
    const items = riskItems(t);
    return `<div class="fc-risk">
      ${items.slice(0, 6).map(x => `<div class="fr ${x.cls}" title="${x.name} ${x.v} m · ${x.tag}">
        <i></i><span class="nm">${x.name}</span><b>${x.v}</b><small>m</small>
      </div>`).join('')}
    </div>`;
  }

  function syncDispatchTask() {
    const t = dispatchTask();
    const chip = $('#dispatchTask');
    if (!chip) return;
    chip.hidden = !t;
    if (!t) { chip.innerHTML = ''; return; }
    chip.innerHTML = `<i></i>${t.scn.name}<span>${t.scn.status}</span><b>×</b>`;
    chip.title = `当前预报任务：${t.scn.name} · 起报 ${t.scn.start} · 点击退出预报`;
  }

  /* ---------- 舞台缩放与时钟 ---------- */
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

  /* ---------- 轻提示 ---------- */
  let toastTimer;
  function toast(msg) {
    const el = $('#toast');
    el.textContent = msg;
    el.classList.add('is-show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => el.classList.remove('is-show'), 2400);
  }

  /* ---------- 气象预报 ---------- */
  let weatherBound = false; // 场景切换会重绘气象面板，交互只绑定一次
  function renderWeather() {
    // 日常运行场景下预报降雨按弱降雨口径收敛（约 12 mm），已雨历史与实况保持不变
    const daily = sceneMode === 'daily';
    const fcScale = 0.054;
    const drawRainTrend = () => {
      const src = $('#pastWindow').value === '24' && D.rainTrend24h ? D.rainTrend24h : D.rainTrend;
      Charts.bars($('#rainTrend'), {
        labels: src.labels,
        values: src.values.map((v, i) => (daily && i >= src.forecastFrom) ? +(v * fcScale).toFixed(1) : v),
        forecastFrom: src.forecastFrom,
        height: 96
      });
    };
    drawRainTrend();
    const initPast = D.rainPeriods.past[$('#pastWindow').value];
    if (initPast) {
      $('#pastRainValue').textContent = initPast.total.toFixed(1);
      $('#pastKpi').title = `${initPast.label} ${initPast.total.toFixed(1)} mm · ${$('#wxSource').value}`;
    }
    const initFuture = D.rainPeriods.future[$('#futureWindow').value];
    const initTotal = daily ? initFuture.total * fcScale : initFuture.total;
    $('#futureRainValue').textContent = initTotal.toFixed(1);
    $('#futureKpi').title = `${initFuture.label} ${initTotal.toFixed(1)} mm · ${$('#wxSource').value}`;
    const fcNum = $('#futureRainValue').closest('.kpi-num');
    if (fcNum) fcNum.classList.toggle('is-gold', !daily);

    let rainMode = 'past';
    const renderAreaRain = list => {
      const scale = daily && rainMode === 'future' ? fcScale : 1;
      const rows = list.map(a => ({ ...a, v: +(a.v * scale).toFixed(1) }));
      const max = Math.max(...rows.map(a => a.v));
      const period = rainMode === 'past' ? $('#pastWindow').value : $('#futureWindow').value;
      const win = D.rainPeriods[rainMode][period].label;
      $('#areaRain').innerHTML = rows.map((a, i) => {
        const history = D.areaHistory[a.name][period];
        const diff = a.v - history;
        const pct = diff / history * 100;
        const state = a.v > history ? 'is-over' : (Math.abs(pct) < 10 ? 'is-near' : '');
        const stateText = state === 'is-over' ? '超历史' : (state === 'is-near' ? '偏差<10%' : '');
        const sign = diff > 0 ? '+' : '';
        const isMax = a.v === max;
        return `
        <button class="area-cell ${isMax ? 'is-max' : ''} ${state}" data-area="${a.name}"
          aria-label="${a.name}，${win}，本时段雨量 ${a.v.toFixed(1)} mm，历史最高 ${history.toFixed(1)} mm，偏差 ${sign}${diff.toFixed(1)} mm，${sign}${pct.toFixed(1)}%"
          title="${a.name} · ${win}&#10;历史最高 ${history.toFixed(1)} mm&#10;偏差 ${sign}${diff.toFixed(1)} mm · ${sign}${pct.toFixed(1)}%${stateText ? ' · ' + stateText : ''}">
          <span class="area-name">${a.name}</span>
          <b>${a.v.toFixed(1)}<small>mm</small></b>
        </button>`;
      }).join('');
      $$('.area-cell', $('#areaRain')).forEach(b => b.addEventListener('click', () => openImpact()));
    };
    // 面雨量概览口径：日常运行场景下无超 30mm / 50mm 站点
    const syncAreaStats = () => {
      const past = rainMode === 'past';
      $('#th30').textContent = past ? '6' : (daily ? '0' : '12');
      $('#th50').textContent = past ? '1' : (daily ? '0' : '5');
      $('#thStation').textContent = past ? '龙潭' : (daily ? '南部山区' : '梁辉');
      $('#thMax').textContent = past ? '38.20' : (daily ? '2.30' : '68.44');
    };
    const setRainMode = mode => {
      rainMode = mode;
      $$('#rainSeg button').forEach(b => b.classList.toggle('is-on', b.dataset.rain === mode));
      const past = mode === 'past';
      const period = past ? $('#pastWindow').value : $('#futureWindow').value;
      $('#areaWindow').textContent = D.rainPeriods[mode][period].label;
      syncAreaStats();
      renderAreaRain(past ? D.areasPast : D.areas);
    };
    setRainMode('past');

    if (weatherBound) return;
    weatherBound = true;

    $('#rainSeg').addEventListener('click', e => {
      const b = e.target.closest('[data-rain]');
      if (!b) return;
      setRainMode(b.dataset.rain);
      toast(b.dataset.rain === 'past' ? '已切换历史统计，采用头部历史降雨时间段' : '已切换预报雨量统计，采用头部预报降雨时间段');
    });

    $('#wxSource').addEventListener('change', e => {
      toast(`气象来源切换为${e.target.value}，不改变后台既有预报批次`);
    });

    const bindRainPeriod = (id, kind, valueId, cardId) => {
      $(id).addEventListener('change', e => {
        const p = D.rainPeriods[kind][e.target.value];
        const shown = kind === 'future' && daily ? p.total * fcScale : p.total;
        $(valueId).textContent = shown.toFixed(1);
        $(cardId).title = `${p.label} ${shown.toFixed(1)} mm · ${$('#wxSource').value}`;
        if (kind === 'past') drawRainTrend();
        if ((kind === 'future' && rainMode === 'future') || (kind === 'past' && rainMode === 'past')) {
          $('#areaWindow').textContent = p.label;
          renderAreaRain(kind === 'future' ? D.areas : D.areasPast);
        }
        toast(`已切换为${p.label}，卡片雨量同步更新`);
      });
    };
    bindRainPeriod('#pastWindow', 'past', '#pastRainValue', '#pastKpi');
    bindRainPeriod('#futureWindow', 'future', '#futureRainValue', '#futureKpi');
  }

  /* ---------- 调度运行 ---------- */
  const dispatchTabs = [
    { id: 'reservoir', name: '上游水库' },
    { id: 'plain', name: '平原' },
    { id: 'outlet', name: '入海口' }
  ];
  const DISPATCH_ROTATE_MS = 5 * 60 * 1000;
  let dIndex = 0;
  let dTimer = null;
  let dPaused = false;
  let plainIndex = 0;
  let plainTimer = null;
  let resGroup = 'major';
  let activeReservoir = 'siminghu';

  function renderDispatchTabs() {
    const wrap = $('#dispatchTabs');
    wrap.style.setProperty('--dispatch-rotate', `${DISPATCH_ROTATE_MS}ms`);
    wrap.innerHTML = dispatchTabs.map((t, i) => `
      <button class="dtab ${i === dIndex ? 'is-active' : ''}" role="tab" aria-selected="${i === dIndex}" data-dtab="${t.id}">
        ${t.name}<i class="prog"></i>
      </button>`).join('');
    wrap.classList.remove('is-paused');
  }

  function activateDispatch(index, manual = false) {
    dIndex = index % dispatchTabs.length;
    renderDispatchTabs();
    renderDispatchView();
    if (manual) restartDispatchTimer();
  }

  function restartDispatchTimer() {
    clearInterval(dTimer);
    dTimer = setInterval(() => {
      if (!dPaused) activateDispatch(dIndex + 1);
    }, DISPATCH_ROTATE_MS);
  }

  function bindDispatchActions(el) {
    if (!el) return;
    $$('[data-goto]', el).forEach(b => b.addEventListener('click', () => {
      if (b.dataset.goto === 'clear') { live(); return; }
      if (openSchemePop()) toast('已打开并选中已审预报方案');
      else toast('当前没有已审核的预报方案');
    }));
    $$('[data-open]', el).forEach(b => b.addEventListener('click', () => handleOpen(b.dataset.open)));
    $$('[data-obj]', el).forEach(node => {
      const open = () => openObject(node.dataset.obj);
      node.addEventListener('click', open);
      node.addEventListener('keydown', e => {
        if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); open(); }
      });
    });
  }

  function renderDispatchOverview() {
    const el = $('#dispatchOverview');
    if (!el) return;
    // 调度总览固定展示实况运行，不因选中预报方案切换为方案摘要
    el.innerHTML = dispatchOverview();
    const chip = $('#overviewTask');
    if (chip) {
      chip.hidden = true;
      chip.innerHTML = '';
    }
    bindDispatchActions(el);
  }

  function reservoirRunHtml() {
    const st = D.overview.storage;
    const small = D.overview.small;
    const totalOut = D.reservoirs.reduce((s, r) => s + r.out, 0);
    const summary = resGroup === 'major'
      ? `<div class="rs-major">
          <div class="rs-num"><span>当前总下泄</span><b>${totalOut}<small>m³/s</small></b></div>
          <div class="rs-num"><span>当前总蓄水量</span><b>${Math.round(st.total).toLocaleString()}<small>万m³</small></b></div>
          ${percentRing(st.floodPct, '占汛限库容')}
          ${percentRing(st.normalPct, '占正常库容')}
        </div>`
      : `<div class="rs-small">
          <section class="rs-small-card">
            <div>
              <b>${small.s1.toLocaleString()}</b>
              <span>万m³ · 当前库容</span>
              <em>小（一）${small.s1Count}座</em>
            </div>
            ${percentRing(small.s1Pct, '占正常库容')}
          </section>
          <section class="rs-small-card">
            <div>
              <b>${small.s2.toLocaleString()}</b>
              <span>万m³ · 当前库容</span>
              <em>小（二）${small.s2Count}座</em>
            </div>
            ${percentRing(small.s2Pct, '占正常库容')}
          </section>
        </div>`;
    const r = D.reservoirs.find(x => x.id === activeReservoir) || D.reservoirs[0];
    const chips = D.reservoirs.map(item => `
      <button type="button" class="rs-chip ${item.id === r.id ? 'is-on' : ''}" data-res="${item.id}">${item.short}</button>`).join('');
    return `
      <div class="rs-switch" role="tablist" aria-label="水库分组">
        <button type="button" class="${resGroup === 'major' ? 'is-on' : ''}" data-rgroup="major" role="tab" aria-selected="${resGroup === 'major'}">一大三中</button>
        <button type="button" class="${resGroup === 'small' ? 'is-on' : ''}" data-rgroup="small" role="tab" aria-selected="${resGroup === 'small'}">小型水库</button>
      </div>
      ${summary}
      <div class="rs-chips" role="tablist" aria-label="水库">${chips}</div>
      <div class="res-kpi-row">
        <div class="res-kpi is-storage"><span class="k">当前库容</span><span class="v">${r.storage.toLocaleString()}<small>万m³</small></span></div>
        <div class="res-kpi is-flood"><span class="k">超汛限可纳雨量</span><span class="v">${r.rainFlood.toLocaleString()}<small>mm</small></span></div>
        <div class="res-kpi is-design"><span class="k">超设计可纳雨量</span><span class="v">${r.rainDesign.toLocaleString()}<small>mm</small></span></div>
      </div>
      <div class="res-profile">${damProfilePanel(r)}</div>`;
  }

  function renderDispatchView() {
    const el = $('#dispatchView');
    renderDispatchOverview();
    if (!el) return;
    el.innerHTML = reservoirRunHtml();
    syncDispatchTask();
    bindReservoirTabs();
    $$('[data-rgroup]', el).forEach(b => b.addEventListener('click', () => {
      resGroup = b.dataset.rgroup;
      renderDispatchView();
    }));
    bindDispatchActions(el);
  }

  function dispatchOverview() {
    const e = D.overview.exec;
    const canDrain = D.outlets.filter(ol => ol.can).length;
    return `
      <div class="run-kpis">
        <div class="rk"><span>自排窗口</span><b>${canDrain}<small>/${D.outlets.length}</small></b></div>
        <div class="rk"><span>闸门开启</span><b>${e.gateOpen}<small>/${e.gateTotal}</small></b></div>
        <div class="rk"><span>泵站运行</span><b>${e.pumpRun}<small>/${e.pumpTotal}</small></b></div>
        <div class="rk is-flow"><span>外排总流量</span><b>${e.outletFlow.toFixed(2)}<small>m³/s</small></b></div>
      </div>
      ${engineeringTopology()}`;
  }

  function engineeringTopology() {
    const attrs = id => id ? `data-obj="${id}" role="button" tabindex="0"` : '';
    const label = (name, x = 0, y = -22, anchor = 'middle') => {
      const w = name.length * 16 + 18;
      const rx = anchor === 'start' ? x - 6 : (anchor === 'end' ? x - w + 6 : x - w / 2);
      return `<g class="tp-caption"><rect class="tp-label-bg" x="${rx}" y="${y - 16}" width="${w}" height="23" rx="11.5"/>
        <text class="tp-label" x="${x}" y="${y}" text-anchor="${anchor}">${name}</text></g>`;
    };
    const gate = (x, y, name, id = '', lx = 0, ly = -22, anchor = 'middle', open = false, showLabel = false) => `<g class="tp-node tp-gate ${open ? 'is-open' : 'is-closed'}" ${attrs(id)} transform="translate(${x} ${y})">
      <title>${name}（${open ? '开启' : '关闭'}）</title>
      <rect class="tp-shape" x="-13" y="-8" width="26" height="16" rx="2"/>
      ${open
        ? '<path class="tp-gate-pass" d="M-11 0H11"/><path class="tp-icon tp-gate-icon" d="M-11-5-5 0-11 5zM11-5 5 0 11 5z"/>'
        : '<path class="tp-icon tp-gate-icon" d="M-10-5 0 0-10 5zM10-5 0 0 10 5z"/><line class="tp-gate-bar" x1="0" y1="-7" x2="0" y2="7"/>'}
      ${showLabel ? label(name, lx, ly, anchor) : ''}
    </g>`;
    const pump = (x, y, name, id = '', lx = 0, ly = -22, anchor = 'middle', running = false, showLabel = false) => `<g class="tp-node tp-pump ${running ? 'is-running' : 'is-stopped'}" ${attrs(id)} transform="translate(${x} ${y})">
      <title>${name}（${running ? '运行中' : '停运'}）</title>
      <circle class="tp-shape" r="12"/>
      <g class="tp-blades">
        <circle class="tp-icon" r="2.2"/>
        <path class="tp-icon" d="M0-2C-2-8 1-11 5-9 8-6 5-3 0-2ZM2 1C8-1 11 2 9 6 6 9 3 6 2 1ZM-2 1C-1 7-4 10-8 7-10 4-6 1-2 1Z"/>
      </g>
      ${showLabel ? label(name, lx, ly, anchor) : ''}
    </g>`;
    const resOut = id => (D.reservoirs.find(r => r.id === id) || {}).out || 0;
    const water = (x, y, name, id = '', lx = 20, ly = 4, anchor = 'start') => {
      const releasing = resOut(id) > 0;
      return `<g class="tp-node tp-water ${releasing ? 'is-releasing' : 'is-holding'}" ${attrs(id)} transform="translate(${x} ${y})">
        <title>${name}（${releasing ? `下泄 ${resOut(id)} m³/s` : '蓄水未下泄'}）</title>
        ${releasing ? '<path class="tp-release-flow" d="M0-14V-32"/>' : ''}
        <circle class="tp-shape" r="13"/><path class="tp-wave" d="M-8-2q4-3 8 0t8 0M-8 4q4-3 8 0t8 0"/>
        ${label(name, lx, ly, anchor)}
      </g>`;
    };
    const secStatus = id => (D.sections.find(s => s.id === id) || {}).status || '正常';
    const section = (x, y, name, id = '', ly = 32) => {
      const st = secStatus(id);
      const cls = st === '超保证' ? 'is-guar' : (st === '超警戒' ? 'is-warn' : 'is-ok');
      return `<g class="tp-node tp-section ${cls}" ${attrs(id)} transform="translate(${x} ${y})">
        <title>${name}（${st}）</title>
        <path class="tp-shape" d="M0-17 15 11H-15z"/>${label(name, 0, ly)}
      </g>`;
    };
    return `<section class="topology">
      <div class="topology-canvas">
        <svg viewBox="0 0 560 252" role="img" aria-label="余姚工程运行拓扑，包含主要河道、水闸、泵站、水库与断面">
          <defs><marker id="tpArrow" viewBox="0 0 8 8" refX="7" refY="4" markerWidth="5" markerHeight="5" orient="auto"><path d="M0 0 8 4 0 8z" fill="#12f1e8"/></marker></defs>
          <path class="tp-river" d="M20 190H540M60 55V226M190 55V190M285 55V125H190M330 145H430V220H330V145M470 190V226M370 220V228M60 190V226"/>
          <path class="tp-river is-dashed" d="M85 105H190M320 90H415V45M415 90V145M155 150H190"/>
          <path class="tp-flow" d="M25 190H120M145 190H245M270 190H325M440 190H535M330 165V205M350 220H410M190 135V180M60 120V180"/>
          ${gate(60, 55, '临海浦新闸', 'linhaipu-gate', 0, -22, 'middle', true, true)}
          ${pump(190, 55, '陶家路新泵闸', 'taojialu-pump', 0, -22, 'middle', true, true)}
          ${gate(285, 55, '周家路江闸')}
          ${gate(415, 45, '人民闸')}
          ${pump(85, 105, '小湖头堰泵闸')}
          ${pump(190, 105, '泗门泵站', 'siment', 0, -22, 'middle', true)}
          ${pump(320, 90, '百丈江泵闸', '', 0, 28, 'middle', true)}
          ${pump(155, 150, '乐安湖泵站', 'leanhu', -18, 4, 'end', true)}
          ${gate(200, 140, '西横河闸', 'xihanghe-gate', 18, 4, 'start')}
          ${gate(200, 190, '斗门闸', 'doumen', 18, 4, 'start')}
          ${pump(415, 135, '候青江泵闸', 'houqing', 18, 4, 'start', true)}
          ${gate(470, 190, '蜀山大闸', 'shushan-gate', 0, -22, 'middle', true)}
          ${section(375, 158, '余姚', 'chengqu', 30)}
          ${section(525, 182, '丈亭', 'zhangting', 32)}
          ${water(60, 226, '四明湖', 'siminghu', 20, 5, 'start')}
          ${water(370, 228, '梁辉', 'lianghui', -20, 5, 'end')}
          ${water(470, 226, '陆埠', 'lubu', -20, 5, 'end')}
        </svg>
      </div>
    </section>`;
  }

  // 环形占比：stroke-dashoffset 由百分比换算，统一用于小型水库库容卡片。
  function percentRing(pct, label) {
    const r = 20;
    const c = 2 * Math.PI * r;
    const off = (c * (1 - pct / 100)).toFixed(1);
    return `<div class="sc-ring">
      <div class="pct-ring" title="${pct}% ${label}">
        <svg viewBox="0 0 52 52" aria-hidden="true">
          <circle class="pr-track" cx="26" cy="26" r="${r}"/>
          <circle class="pr-fill" cx="26" cy="26" r="${r}" stroke-dasharray="${c.toFixed(1)}" stroke-dashoffset="${off}"/>
        </svg>
        <b>${pct.toFixed(1)}%</b>
      </div>
      <span>${label}</span>
    </div>`;
  }

  // 单库剖面：按坝型绘制不同坝体，突出设计、汛限、当前三组水位。
  function damProfilePanel(r) {
    const info = damInfo(r);
    const top = 38;
    const bottom = 166;
    const base = Math.max(0, Math.min(r.level, r.flood) - 8);
    const crest = Math.max(r.design + 0.6, r.level + 1.2);
    const span = crest - base;
    const y = v => top + ((crest - v) / span) * (bottom - top);
    const yc = y(r.level);
    const yd = y(r.design);
    const yf = y(r.flood);
    const tOf = v => (crest - v) / span;

    const geo = {
      'clay-slope': { crestL: 272, crestR: 314, baseL: 212, baseR: 366 },
      'clay-core': { crestL: 274, crestR: 316, baseL: 216, baseR: 370 },
      'cfrd': { crestL: 278, crestR: 320, baseL: 232, baseR: 376 },
      'gravity': { crestL: 284, crestR: 326, baseL: 284, baseR: 356 }
    }[r.damProfile] || { crestL: 272, crestR: 314, baseL: 212, baseR: 366 };
    const faceX = v => geo.crestL + (geo.baseL - geo.crestL) * tOf(v);
    const xc = faceX(r.level);
    const delta = r.level - r.flood;
    const deltaText = delta >= 0
      ? `超汛限 +${delta.toFixed(2)} m`
      : `低于汛限 ${Math.abs(delta).toFixed(2)} m`;
    const deltaColor = delta >= 0 ? '#f8c247' : '#13f6bb';

    const wave = (x1, x2, yy, amp = 1.4) => {
      const seg = 10;
      const dx = (x2 - x1) / seg;
      let d = `M${x1.toFixed(1)} ${yy.toFixed(1)}`;
      for (let i = 1; i <= seg; i++) {
        const px = x1 + dx * i;
        const py = yy + Math.sin(i * 1.4) * amp;
        d += ` Q${(px - dx / 2).toFixed(1)} ${(yy - amp * 1.6).toFixed(1)} ${px.toFixed(1)} ${py.toFixed(1)}`;
      }
      return d;
    };
    const surface = wave(34, xc, yc, 1.3);

    let body = '';
    if (info.kind === 'concrete') {
      const s1 = geo.crestR, s2 = s1 + 6, s3 = s1 + 12, s4 = s1 + 18;
      body = `<path d="M${geo.crestL} ${top} L${s1} ${top} L${s1} ${top + 14} L${s2} ${top + 14} L${s2} ${top + 38} L${s3} ${top + 38} L${s3} ${top + 62} L${s4} ${top + 62} L${s4} ${bottom} L${geo.crestL} ${bottom} Z"
          fill="url(#panelConcrete)" stroke="rgba(127,251,245,.24)"/>
        <path d="M${geo.crestL + 14} ${top} V${bottom} M${geo.crestL + 28} ${top} V${bottom}" stroke="rgba(217,255,255,.1)"/>
        <rect x="${geo.crestL + 18}" y="${top - 10}" width="26" height="10" rx="1.5" fill="rgba(6,32,42,.9)" stroke="rgba(127,251,245,.55)"/>
        <path d="M${geo.crestL + 21} ${top - 5} H${geo.crestL + 41}" stroke="rgba(127,251,245,.55)"/>`;
    } else {
      body = `<path d="M${geo.crestL} ${top} L${geo.crestR} ${top} L${geo.baseR} ${bottom} L${geo.baseL} ${bottom} Z"
        fill="url(#panelBody)" stroke="rgba(127,251,245,.2)"/>`;
      if (info.kind === 'rockfill') {
        body += `<path d="M${geo.crestL} ${top} L${geo.baseL} ${bottom}" stroke="#d9f9ff" stroke-width="3"/>
          <path d="M${geo.crestL + 1} ${top + 1} L${geo.baseL + 1} ${bottom}" stroke="#7ffbf5" stroke-width="1"/>
          <path d="M${geo.crestR} ${top} L${geo.baseR} ${bottom}" stroke="rgba(127,251,245,.42)" stroke-width="1"/>
          <path d="M${geo.crestL + 26} ${top + 20} L${geo.baseL + 74} ${bottom - 12} M${geo.crestL + 42} ${top + 20} L${geo.baseL + 96} ${bottom - 12}"
            stroke="rgba(217,255,255,.07)"/>`;
      } else {
        const core = info.core === 'center'
          ? `M${geo.crestL + 13} ${top + 3} L${geo.crestL + 25} ${top + 3} L${geo.crestL + 25} ${bottom} L${geo.crestL + 11} ${bottom} Z`
          : `M${geo.crestL + 7} ${top + 3} L${geo.crestL + 15} ${top + 3} L${geo.baseL + 34} ${bottom} L${geo.baseL + 22} ${bottom} Z`;
        body += `<path d="${core}" fill="url(#panelCore)" stroke="rgba(248,194,71,.45)" stroke-width=".8"/>
          <path d="M${geo.crestL + 24} ${top + 18} L${geo.baseL + 70} ${bottom - 10} M${geo.crestL + 40} ${top + 18} L${geo.baseL + 92} ${bottom - 10}"
            stroke="rgba(217,255,255,.06)"/>`;
      }
      body += `<path d="M${geo.crestL} ${top} L${geo.baseL} ${bottom}" stroke="#7ffbf5" stroke-width="1.8"/>`;
    }

    const tagX = Math.round(faceX(r.flood) - 10);
    const lvlTag = (v, yv, color, soft, label) => `
      <g>
        <line x1="34" y1="${yv.toFixed(1)}" x2="${(faceX(v) - 2).toFixed(1)}" y2="${yv.toFixed(1)}"
          stroke="${color}" stroke-width=".9" stroke-dasharray="5 4" opacity=".8"/>
        <circle cx="${tagX}" cy="${yv.toFixed(1)}" r="2.4" fill="${color}"/>
        <text x="${tagX - 6}" y="${(yv - 5).toFixed(1)}" text-anchor="end" font-size="11" fill="${soft}">${label}
          <tspan fill="${color}" font-weight="700" font-size="12"> ${v.toFixed(2)} m</tspan>
        </text>
      </g>`;

    const cardY = Math.min(yc + 10, bottom - 48);

    return `<svg viewBox="0 0 430 200" role="img" aria-label="${r.name}${info.label}剖面与特征水位">
      <defs>
        <linearGradient id="panelWater" gradientUnits="userSpaceOnUse" x1="0" y1="${yc.toFixed(1)}" x2="0" y2="${bottom}">
          <stop offset="0" stop-color="#2bd8ef" stop-opacity=".4"/>
          <stop offset="1" stop-color="#042430" stop-opacity=".08"/>
        </linearGradient>
        <linearGradient id="panelBody" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stop-color="#2c6a78"/><stop offset="1" stop-color="#071f29"/>
        </linearGradient>
        <linearGradient id="panelConcrete" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stop-color="#416d78"/><stop offset="1" stop-color="#0a2832"/>
        </linearGradient>
        <linearGradient id="panelCore" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stop-color="rgba(248,194,71,.55)"/><stop offset="1" stop-color="rgba(120,78,16,.25)"/>
        </linearGradient>
        <linearGradient id="panelCrest" x1="0" y1="0" x2="1" y2="0">
          <stop offset="0" stop-color="#39b9c6"/><stop offset=".5" stop-color="#bffcff"/><stop offset="1" stop-color="#2b8fa0"/>
        </linearGradient>
        <linearGradient id="panelHalo" gradientUnits="userSpaceOnUse" x1="0" y1="${(yc - 12).toFixed(1)}" x2="0" y2="${(yc + 22).toFixed(1)}">
          <stop offset="0" stop-color="#12f1e8" stop-opacity="0"/>
          <stop offset=".5" stop-color="#12f1e8" stop-opacity=".15"/>
          <stop offset="1" stop-color="#12f1e8" stop-opacity="0"/>
        </linearGradient>
        <filter id="panelGlow" x="-40%" y="-40%" width="180%" height="180%">
          <feGaussianBlur stdDeviation="2" result="b"/>
          <feMerge><feMergeNode in="b"/><feMergeNode in="SourceGraphic"/></feMerge>
        </filter>
      </defs>

      <text x="34" y="22" fill="rgba(120,169,187,.6)" font-size="10">高程 m</text>
      <line x1="34" y1="${top + 42}" x2="406" y2="${top + 42}" stroke="rgba(109,217,226,.05)"/>
      <line x1="34" y1="${top + 84}" x2="406" y2="${top + 84}" stroke="rgba(109,217,226,.05)"/>
      <line x1="34" y1="${top - 4}" x2="34" y2="${bottom + 4}" stroke="rgba(127,251,245,.2)"/>

      <rect x="34" y="${(yc - 12).toFixed(1)}" width="${(xc - 34).toFixed(1)}" height="34" fill="url(#panelHalo)"/>
      <path d="${surface} L${xc.toFixed(1)} ${bottom} L34 ${bottom} Z" fill="url(#panelWater)"/>
      <path d="${wave(46, Math.min(faceX(r.flood) - 10, 232), yf + 18, 1.1)}" fill="none" stroke="rgba(127,251,245,.12)"/>
      <path d="${surface}" fill="none" stroke="#12f1e8" stroke-width="1.6" filter="url(#panelGlow)"/>
      <path d="${surface}" fill="none" stroke="rgba(217,255,255,.85)" stroke-width=".6"/>

      ${body}
      <rect x="${geo.crestL - 4}" y="${top - 6}" width="${geo.crestR - geo.crestL + 8}" height="6" rx="1.5"
        fill="url(#panelCrest)" stroke="#d9ffff" stroke-width=".8"/>

      <rect x="34" y="${bottom}" width="372" height="8" fill="#041a22"/>
      <line x1="34" y1="${bottom}" x2="406" y2="${bottom}" stroke="rgba(127,251,245,.36)"/>

      ${lvlTag(r.design, yd, '#ff6b6f', '#ff9a9d', '设计洪水位')}
      ${lvlTag(r.flood, yf, '#f8c247', '#ffdf8a', '汛限水位')}

      <circle cx="38" cy="${yc.toFixed(1)}" r="3" fill="#12f1e8" stroke="#d9ffff" stroke-width=".8"/>
      <line x1="38" y1="${(yc + 3).toFixed(1)}" x2="38" y2="${cardY.toFixed(1)}" stroke="rgba(18,241,232,.6)" stroke-width="1"/>
      <g>
        <rect x="38" y="${cardY.toFixed(1)}" width="244" height="40" rx="4" fill="rgba(3,26,36,.88)" stroke="rgba(18,241,232,.44)"/>
        <circle cx="49" cy="${(cardY + 14).toFixed(1)}" r="2.8" fill="#12f1e8"/>
        <text x="57" y="${(cardY + 18).toFixed(1)}" fill="#b3e3eb" font-size="12">当前水位</text>
        <text x="111" y="${(cardY + 19).toFixed(1)}" fill="#7ffbf5" font-size="18" font-weight="700" font-family="Bahnschrift, Microsoft YaHei">${r.level.toFixed(2)}</text>
        <text x="160" y="${(cardY + 18).toFixed(1)}" fill="#b3e3eb" font-size="12">m</text>
        <text x="176" y="${(cardY + 18).toFixed(1)}" fill="${deltaColor}" font-size="12" font-weight="600">${deltaText}</text>
        <text x="57" y="${(cardY + 34).toFixed(1)}" fill="#8fb8c6" font-size="12">下泄 <tspan fill="#7ffbf5" font-size="15" font-weight="700" font-family="Bahnschrift, Microsoft YaHei">${r.out}</tspan> <tspan fill="#b3e3eb" font-size="12">m³/s</tspan></text>
      </g>

      <text x="${geo.crestR + 8}" y="${top - 4}" fill="#8fb8c6" font-size="10">坝顶 ${crest.toFixed(2)} m</text>

      <text x="38" y="190" fill="rgba(179,227,235,.58)" font-size="10">上游库区</text>
      <text x="408" y="190" text-anchor="end" fill="#d9f9ff" font-size="12" font-weight="600">${info.label}</text>
    </svg>`;
  }

  function dispatchReservoir() {
    const tabs = [{ id: 'all', short: '总体' }, ...D.reservoirs.map(r => ({ id: r.id, short: r.short }))];
    const sub = `<div class="sub-tabs">${tabs.map(t => `
      <button class="stab ${activeReservoir === t.id ? 'is-active' : ''}" data-res="${t.id}">${t.short}</button>`).join('')}</div>`;
    const fcArrow = up => `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="${up ? 'M12 19V6M6.5 11.5 12 6l5.5 5.5' : 'M12 5v13M6.5 12.5 12 18l5.5-5.5'}" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>`;

    if (activeReservoir === 'all') {
      const t = dispatchTask();
      if (t) {
        const fc = t.fc.reservoir;
        const volSum = fc.inflowVol + fc.outflowVol;
        const inPct = (fc.inflowVol / volSum * 100).toFixed(1);
        const outPct = (100 - Number(inPct)).toFixed(1);
        return `${sub}
          <div class="res-sum">
            <section class="res-fc">
              <header class="res-fc-head"><div class="res-head"><i></i>未来 72 小时预测</div><em>${t.scn.name} · 起报 ${t.scn.start}</em></header>
              <div class="res-fc-grid">
                <div class="fc-item is-in">
                  <span class="fc-ico">${fcArrow(true)}</span>
                  <div class="fc-txt"><span class="k">入库洪量</span><span class="v">${fc.inflowVol.toLocaleString()}<small>万m³</small></span></div>
                </div>
                <div class="fc-item is-out">
                  <span class="fc-ico">${fcArrow(false)}</span>
                  <div class="fc-txt"><span class="k">下泄水量</span><span class="v">${fc.outflowVol.toLocaleString()}<small>万m³</small></span></div>
                </div>
              </div>
              <div class="res-fc-bar" aria-hidden="true">
                <i class="is-in" style="width:${inPct}%"></i>
                <i class="is-out" style="width:${outPct}%"></i>
              </div>
              <div class="res-fc-foot">
                <span>入库</span>
                <span class="hold">预计拦蓄 <b>${(fc.inflowVol - fc.outflowVol).toLocaleString()}</b> 万m³</span>
                <span>下泄</span>
              </div>
            </section>
            ${forecastMetrics(fc.metrics)}
            ${forecastAdvice(fc, t.scn)}
          </div>`;
      }
      const st = D.overview.storage;
      const small = D.overview.small;
      const totalOut = D.reservoirs.reduce((s, r) => s + r.out, 0);
      const inflow = D.reservoirs.reduce((s, r) => s + r.inflow, 0);
      return `${sub}
        <div class="res-sum">
          <div class="res-head"><i></i>一大三中</div>
          <section class="res-hero">
            <div class="rh-copy">
              <span class="rh-k">当前总下泄流量</span>
              <span class="rh-sub">入库 ${inflow} · 拦蓄 ${inflow - totalOut} m³/s</span>
              <span class="res-cnt">4 座水库</span>
            </div>
            <div class="rh-val"><b>${totalOut}</b><small>m³/s</small></div>
          </section>

          <div class="res-kpis">
            <div class="rk is-storage">
              <span class="k">当前总蓄水量</span>
              <span class="v">${st.total.toLocaleString()}<small>万m³</small></span>
            </div>
            <div class="rk is-flood">
              <span class="k">占汛限库容</span>
              <span class="v">${st.floodPct.toFixed(1)}<small>%</small></span>
            </div>
            <div class="rk">
              <span class="k">占正常库容</span>
              <span class="v">${st.normalPct.toFixed(1)}<small>%</small></span>
            </div>
            <div class="rk">
              <span class="k">占总库容</span>
              <span class="v">${st.totalPct.toFixed(1)}<small>%</small></span>
            </div>
          </div>

          <div class="res-small">
            <section>
              <div class="res-head"><i></i>小(一)型</div>
              <div class="small-card is-s1">
                <div class="sc-val">
                  <b>${small.s1.toLocaleString()}</b>
                  <span>万m³ · 当前库容</span>
                  <em class="res-cnt">${small.s1Count} 座</em>
                </div>
                ${percentRing(small.s1Pct, '占正常库容')}
              </div>
            </section>
            <section>
              <div class="res-head"><i></i>小(二)型</div>
              <div class="small-card is-s2">
                <div class="sc-val">
                  <b>${small.s2.toLocaleString()}</b>
                  <span>万m³ · 当前库容</span>
                  <em class="res-cnt">${small.s2Count} 座</em>
                </div>
                ${percentRing(small.s2Pct, '占正常库容')}
              </div>
            </section>
          </div>
        </div>`;
    }

    const r = D.reservoirs.find(x => x.id === activeReservoir) || D.reservoirs[0];
    const t = dispatchTask();
    return `${sub}
      <div class="res-detail">
        <div class="res-kpi-row">
          <div class="res-kpi is-storage">
            <i class="res-kpi-ico"><svg><use href="#i-drop"/></svg></i>
            <span class="k">当前库容</span>
            <span class="v">${r.storage.toLocaleString()}<small>万m³</small></span>
          </div>
          <div class="res-kpi is-flood">
            <i class="res-kpi-ico"><svg><use href="#i-reservoir"/></svg></i>
            <span class="k">超汛限可纳雨量</span>
            <span class="v">${r.rainFlood.toLocaleString()}<small>mm</small></span>
          </div>
          <div class="res-kpi is-design">
            <i class="res-kpi-ico"><svg><use href="#i-level"/></svg></i>
            <span class="k">超设计可纳雨量</span>
            <span class="v">${r.rainDesign.toLocaleString()}<small>mm</small></span>
          </div>
        </div>
        ${t ? `<div class="res-fc-strip">
          <span class="k">预报最高水位</span><b>${(r.level + t.scn.rise).toFixed(2)} m</b>
          <span class="k">较当前</span><b>+${t.scn.rise.toFixed(2)} m</b>
          <span class="k">建议下泄</span><b>${r.out + t.scn.outAdd} m³/s</b>
          <span class="strip-tag">${t.scn.name}</span>
        </div>` : ''}
        <div class="res-profile">${damProfilePanel(r)}</div>
      </div>`;
  }

  /* ---------- 平原：河道水位预警 · 预警堤防长度 · 重要断面剖面 ---------- */
  const SEC_STATE = {
    guar: { label: '超保证', cls: 'is-red', color: '#ff6b6f' },
    warn: { label: '超警戒', cls: 'is-orange', color: '#f8c247' },
    ok: { label: '正常', cls: 'is-green', color: '#13f6bb' }
  };
  const leveeTopOf = s => (SECTION_INFO[s.id] || {}).leveeTop || Math.max(s.guar, s.level) + 0.5;

  function plainStats(t) {
    const rows = D.sections.map(s => {
      const lv = t ? s.peak + (t.scn.peakAdj || 0) : s.level;
      const state = t
        ? (lv >= s.guar ? 'guar' : (lv >= s.warn ? 'warn' : 'ok'))
        : (s.status === '超保证' ? 'guar' : (s.status === '超警戒' ? 'warn' : 'ok'));
      return { s, lv, state };
    });
    const lenOf = key => rows.filter(r => r.state === key).reduce((a, r) => a + r.s.leveeLen, 0);
    const counts = {
      guar: rows.filter(r => r.state === 'guar').length,
      warn: rows.filter(r => r.state === 'warn').length,
      ok: rows.filter(r => r.state === 'ok').length
    };
    const lenTotal = D.sections.reduce((a, s) => a + s.leveeLen, 0);
    const lenGuar = lenOf('guar');
    const lenWarn = lenOf('warn');
    return {
      rows, counts, lenTotal, lenGuar, lenWarn,
      lenAlert: lenGuar + lenWarn,
      pct: (lenGuar + lenWarn) / lenTotal * 100
    };
  }

  // 河道横断面：梯形复式断面，叠加当前水位、警戒、保证与预报峰值。
  // opts.annotate：站详情弹窗内使用——水面线直接标注实时水位与状态，阈值线右端标注名称，省去外部图例。
  function sectionProfile(s, row, t, opts = {}) {
    const info = SECTION_INFO[s.id] || {};
    const uid = `sp${s.id}`;
    const crest = leveeTopOf(s);
    const peak = t ? row.lv : null;
    const hist = s.histMax;
    const hi = Math.max(crest, s.level, peak || 0, hist || 0) + 0.14;
    const lo = Math.min(s.level, s.warn, peak || s.level) - 1.0;
    const top = 24, bottom = 196;
    const span = hi - lo;
    const y = v => top + ((hi - v) / span) * (bottom - top);
    const bankL = 104, bedL = 178, bedR = 252, bankR = 326;
    const yC = y(crest);
    const tL = (y(s.level) - yC) / (bottom - yC);
    const xL = bankL + (bedL - bankL) * tL;
    const xR = bankR + (bedR - bankR) * tL;
    const wave = (x1, x2, yy, amp = 1.2) => {
      const seg = 12, dx = (x2 - x1) / seg;
      let d = `M${x1.toFixed(1)} ${yy.toFixed(1)}`;
      for (let i = 1; i <= seg; i++) {
        const px = x1 + dx * i;
        const py = yy + Math.sin(i * 1.35) * amp;
        d += ` Q${(px - dx / 2).toFixed(1)} ${(yy - amp * 1.5).toFixed(1)} ${px.toFixed(1)} ${py.toFixed(1)}`;
      }
      return d;
    };
    const lvlLine = (v, color, dash, width = 1) =>
      `<line x1="18" y1="${y(v).toFixed(1)}" x2="412" y2="${y(v).toFixed(1)}" stroke="${color}"
        stroke-width="${width}" ${dash ? `stroke-dasharray="${dash}"` : ''}/>`;

    const annotate = Boolean(opts.annotate);
    const mainVal = peak != null ? peak : s.level;
    const mainLabel = peak != null ? '预报峰值' : '实时水位';
    const mainState = mainVal >= s.guar ? '超保证' : (mainVal >= s.warn ? '超警戒' : '正常');
    const mainColor = mainVal >= s.guar ? '#ff8588' : (mainVal >= s.warn ? '#ffdf6e' : '#7ffbf5');
    // 标注：水面线中央主标签 + 阈值线右端名称（仅 annotate 模式）
    const tagY = Math.max(top + 10, y(mainVal) - 8);
    const annotations = annotate ? `
      <g>
        <rect x="${(215 - 66).toFixed(1)}" y="${(tagY - 13).toFixed(1)}" width="132" height="17" rx="2.5"
          fill="rgba(4,42,56,.92)" stroke="${mainColor}" stroke-opacity=".55"/>
        <text x="215" y="${(tagY - 1).toFixed(1)}" text-anchor="middle" fill="#eafeff" font-size="10.5" font-weight="600">${mainLabel} ${mainVal.toFixed(2)} m · <tspan fill="${mainColor}">${mainState}</tspan></text>
      </g>
      ${hist != null ? `<text x="408" y="${(y(hist) - 3).toFixed(1)}" text-anchor="end" fill="#9db8ff" font-size="9.5">历史最高 ${hist.toFixed(2)}</text>` : ''}
      <text x="408" y="${(y(s.guar) - 3).toFixed(1)}" text-anchor="end" fill="#ff9d9f" font-size="9.5">保证 ${s.guar.toFixed(2)}</text>
      <text x="408" y="${(y(s.warn) - 3).toFixed(1)}" text-anchor="end" fill="#ffe29a" font-size="9.5">警戒 ${s.warn.toFixed(2)}</text>
      ${peak != null ? `<text x="408" y="${(y(peak) + 11).toFixed(1)}" text-anchor="end" fill="#ffd76a" font-size="9.5">预报峰值 ${peak.toFixed(2)}</text>` : ''}` : '';

    return `<svg viewBox="0 0 430 230" preserveAspectRatio="xMidYMid meet" role="img" aria-label="${s.name}河道横断面与特征水位">
      <defs>
        <linearGradient id="${uid}Land" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stop-color="#2e6a78"/><stop offset=".55" stop-color="#123f4e"/><stop offset="1" stop-color="#071f29"/>
        </linearGradient>
        <linearGradient id="${uid}Water" gradientUnits="userSpaceOnUse" x1="0" y1="${y(s.level).toFixed(1)}" x2="0" y2="${bottom}">
          <stop offset="0" stop-color="#38e6f6" stop-opacity=".62"/>
          <stop offset=".45" stop-color="#1a9ec4" stop-opacity=".34"/>
          <stop offset="1" stop-color="#0a4a68" stop-opacity=".2"/>
        </linearGradient>
        <filter id="${uid}Glow" x="-40%" y="-40%" width="180%" height="180%">
          <feGaussianBlur stdDeviation="1.8" result="b"/>
          <feMerge><feMergeNode in="b"/><feMergeNode in="SourceGraphic"/></feMerge>
        </filter>
        <clipPath id="${uid}Chan">
          <path d="M${bankL} ${yC.toFixed(1)} L${bedL} ${bottom} L${bedR} ${bottom} L${bankR} ${yC.toFixed(1)} Z"/>
        </clipPath>
      </defs>

      ${[0, 1, 2].map(i => {
        const yy = top + ((bottom - top) / 2) * i;
        return `<line x1="18" y1="${yy.toFixed(1)}" x2="412" y2="${yy.toFixed(1)}" stroke="rgba(109,217,226,.09)" stroke-dasharray="2 5"/>`;
      }).join('')}

      <path d="M18 ${yC.toFixed(1)} H${bankL} L${bedL} ${bottom} H${bedR} L${bankR} ${yC.toFixed(1)} H412 V230 H18 Z"
        fill="url(#${uid}Land)" stroke="rgba(127,251,245,.42)" stroke-width="1.2"/>
      <path d="M${bedL} ${bottom} H${bedR}" stroke="rgba(179,227,235,.5)" stroke-width="1.4"/>
      <rect x="${bankL - 16}" y="${(yC - 3).toFixed(1)}" width="26" height="5" rx="1.5" fill="#bffcff" opacity=".85"/>
      <rect x="${bankR - 10}" y="${(yC - 3).toFixed(1)}" width="26" height="5" rx="1.5" fill="#bffcff" opacity=".85"/>

      <g clip-path="url(#${uid}Chan)">
        <rect x="${bankL}" y="${y(s.level).toFixed(1)}" width="${bankR - bankL}" height="${(230 - y(s.level)).toFixed(1)}" fill="url(#${uid}Water)"/>
      </g>
      ${xR > xL ? `<path d="${wave(xL, xR, y(s.level))}" fill="none" stroke="#12f1e8" stroke-width="1.6" filter="url(#${uid}Glow)"/>
      <path d="${wave(xL, xR, y(s.level))}" fill="none" stroke="rgba(217,255,255,.8)" stroke-width=".6"/>` : ''}
      ${lvlLine(s.level, '#12f1e8', '', 1.4)}
      ${hist != null ? lvlLine(hist, '#9db8ff', '4 3', 1.4) : ''}

      ${lvlLine(s.guar, 'rgba(255,107,111,.9)', '7 4')}
      ${lvlLine(s.warn, 'rgba(248,194,71,.9)', '7 4')}
      ${peak != null ? lvlLine(peak, '#ffd76a', '3 4', 2) : ''}

      <text x="22" y="${(yC - 6).toFixed(1)}" fill="#9fd4e0" font-size="10">左岸高度 ${crest.toFixed(2)} m</text>
      <text x="408" y="${(yC - 6).toFixed(1)}" text-anchor="end" fill="#9fd4e0" font-size="10">右岸高度 ${crest.toFixed(2)} m</text>
      <text x="22" y="218" fill="rgba(120,169,187,.8)" font-size="10">左岸</text>
      <text x="212" y="218" text-anchor="middle" fill="rgba(120,169,187,.8)" font-size="10">河底 ${lo.toFixed(2)} m</text>
      <text x="408" y="218" text-anchor="end" fill="rgba(120,169,187,.8)" font-size="10">右岸</text>
      ${annotations}
    </svg>`;
  }

  function dispatchPlain() {
    const t = dispatchTask();
    const st = plainStats(t);
    const idx = plainIndex % D.sections.length;
    const row = st.rows[idx];
    const s = row.s;
    const state = SEC_STATE[row.state];

    const alertCard = `<section class="plain-alert">
      <div class="pa-sec">
        <div class="pa-head"><i></i>河道水位预警</div>
        <div class="pa-counts">
          <span class="pc is-guar"><b>${st.counts.guar}</b>超保证</span>
          <span class="pc is-warn"><b>${st.counts.warn}</b>超警戒</span>
          <span class="pc is-ok"><b>${st.counts.ok}</b>正常</span>
        </div>
      </div>
      <div class="pa-sec is-levee">
        <div class="pa-head"><i></i>正常堤防长度占比</div>
        <div class="pa-len is-normal">
          <b>13.7</b><small>/ 14.8 km</small>
          <em>92.8%</em>
        </div>
        <div class="pa-bar"><i class="is-ok" style="width:92.8%"></i></div>
      </div>
    </section>`;

    const chips = `<div class="plain-chips">
      ${st.rows.map((r, i) => `<button class="sec-chip is-${r.state} ${i === idx ? 'is-active' : ''}" data-sec="${r.s.id}"
        title="${r.s.name} ${r.lv.toFixed(2)} m · ${SEC_STATE[r.state].label}">
        <i></i><span>${r.s.short || r.s.name}</span>
      </button>`).join('')}
    </div>`;

    return `${alertCard}${chips}
      <section class="sec-card">
        <div class="sec-head">
          <span class="nm">${s.name}</span>
          <span class="riv">${s.river}</span>
          <span class="upd">数据更新 ${s.levelAt}</span>
          <span class="cur"><b>${s.level.toFixed(2)}</b><small>m</small></span>
          <span class="chip ${state.cls}">${t ? '预报' : ''}${state.label}</span>
        </div>
        <div class="sec-plot">${sectionProfile(s, row, t)}</div>
        <div class="sec-legend">
          <span><i style="--c:#12f1e8"></i>实时 ${s.level.toFixed(2)} m</span>
          <span><i style="--c:#9db8ff"></i>历史最高 ${s.histMax.toFixed(2)} m</span>
          <span><i style="--c:#f8c247"></i>警戒 ${s.warn.toFixed(2)} m</span>
          <span><i style="--c:#ff6b6f"></i>保证 ${s.guar.toFixed(2)} m</span>
        </div>
      </section>`;
  }

  function outletOpenRatio(o) {
    if (!o.gateTotal) return 0;
    return Math.max(0, Math.min(1, o.gateOpen / o.gateTotal));
  }

  /** 闸上/闸下共用竖向比例尺，水位线按真实高低落位（高水位在上） */
  function outletLevelScale(o) {
    const a = Number(o.inner) || 0;
    const b = Number(o.outer) || 0;
    const span = Math.max(0.35, Math.abs(a - b) * 2.2);
    const mid = (a + b) / 2;
    const lo = mid - span / 2;
    const hi = mid + span / 2;
    const toLvl = (v) => {
      const t = (v - lo) / (hi - lo);
      return Math.max(0.12, Math.min(0.88, t));
    };
    return { innerLvl: toLvl(a), outerLvl: toLvl(b) };
  }

  function outletDeviceHtml(o) {
    const open = outletOpenRatio(o);
    const shut = o.gateOpen <= 0;
    const isPump = o.type === 'pump';
    const tag = isPump
      ? `泵 ${o.pumpRun}/${o.pumpTotal} · 闸 ${o.gateOpen}/${o.gateTotal}`
      : `${shut ? '关' : '开'} ${o.gateOpen}/${o.gateTotal}`;
    return `
      <div class="ol-dev${isPump ? ' is-pump' : ''}${shut ? ' is-shut' : ''}" style="--open:${open.toFixed(2)}" title="${tag}">
        <div class="ol-dev-box">
          <span class="ol-dev-bar"></span>
          <span class="ol-dev-gap"></span>
          ${isPump ? '<span class="ol-dev-pump"></span>' : ''}
        </div>
        <div class="ol-dev-tag">${tag}</div>
      </div>`;
  }

  function outletSideHtml(label, value, lvl, side) {
    return `
      <div class="ol-side is-${side}" style="--lvl:${lvl.toFixed(3)}">
        <div class="lab">${label}</div>
        <div class="num">${value.toFixed(2)}</div>
        <div class="ol-track" aria-hidden="true">
          <i class="ol-fill"></i>
          <i class="ol-surface"></i>
        </div>
      </div>`;
  }

  function outletCardHtml(o) {
    const isPump = o.type === 'pump';
    const typeLabel = isPump ? '闸泵站' : '水闸';
    const status = o.can ? '可自排' : '暂无窗口';
    const { innerLvl, outerLvl } = outletLevelScale(o);
    const run = isPump
      ? `当前运行：泵组运行 <b>${o.pumpRun}/${o.pumpTotal}</b>；闸门开启 <b>${o.gateOpen}/${o.gateTotal}</b>；外排流量：<b>${o.flow} m³/s</b>`
      : `当前运行：闸门开启 <b>${o.gateOpen}/${o.gateTotal}</b>；外排流量：<b>${o.flow} m³/s</b>`;
    return `
      <article class="outlet-card" data-outlet="${o.name}" title="${o.sub}">
        <div class="ol-row1">
          <span class="nm">${o.short || o.name}</span>
          <span class="ol-type${isPump ? ' is-pump' : ''}">${typeLabel}</span>
          <span class="ol-st${o.can ? '' : ' is-off'}">${status}</span>
          <span class="ol-win">自排窗口：${o.window}</span>
        </div>
        <div class="ol-gate">
          ${outletSideHtml('闸上水位', o.inner, innerLvl, 'up')}
          ${outletDeviceHtml(o)}
          ${outletSideHtml('闸下水位', o.outer, outerLvl, 'down')}
        </div>
        <div class="ol-run">${run}</div>
      </article>`;
  }

  function dispatchOutlet() {
    const t = dispatchTask();
    const totalOut = D.outlets.reduce((a, o) => a + o.flow, 0);
    const canCount = D.outlets.filter(o => o.can).length;
    const maxDiff = Math.max(...D.outlets.map(o => Math.abs(o.inner - o.outer)));
    const kpis = `
      <div class="outlet-kpis">
        <div class="outlet-kpi"><div class="k">可自排口门</div><div class="v">${canCount}/${D.outlets.length}</div></div>
        <div class="outlet-kpi"><div class="k">实时外排总量</div><div class="v">${totalOut}<small>m³/s</small></div></div>
        <div class="outlet-kpi"><div class="k">最大内外水位差</div><div class="v">${maxDiff.toFixed(2)}<small>m</small></div></div>
      </div>`;
    const list = `<div class="outlet-list is-scheme-a${t ? ' is-fc' : ''}">${D.outlets.map(outletCardHtml).join('')}</div>`;

    if (t) {
      const fc = t.fc.outlet;
      return `${kpis}${list}${forecastMetrics(fc.metrics)}${forecastAdvice(fc, t.scn)}`;
    }
    return `${kpis}${list}`;
  }

  function bindReservoirTabs() {
    $$('[data-res]').forEach(b => b.addEventListener('click', () => {
      activeReservoir = b.dataset.res;
      renderDispatchView();
    }));
  }

  function bindPlainChips() {
    $$('.sec-chip').forEach(chip => chip.addEventListener('click', () => {
      plainIndex = D.sections.findIndex(s => s.id === chip.dataset.sec);
      renderDispatchView();
    }));
  }

  function startPlainTimer() {
    clearInterval(plainTimer);
    plainTimer = setInterval(() => {
      if (!dPaused && dispatchTabs[dIndex].id === 'plain') {
        plainIndex = (plainIndex + 1) % D.sections.length;
        renderDispatchView();
      }
    }, 10000);
  }

  function initDispatch() {
    renderDispatchView();
    const chip = $('#dispatchTask');
    if (chip) chip.addEventListener('click', () => live());
    const overviewChip = $('#overviewTask');
    if (overviewChip) overviewChip.addEventListener('click', () => live());
  }

  /* ---------- 智能播报 ---------- */
  // 日常运行场景下的值守消息：不出现台风与预报方案口径
  const DAILY_CHAT = [{
    time: '14:20', tag: '值守', cls: '',
    text: '当前为日常运行场景：无台风或强降雨预报，未生成预报方案。工程运行正常，设备在线率 88.6%，四明湖水库超汛限 0.38 m 持续跟踪。',
    actions: ['查看依据']
  }];

  const BROADCAST_MS = 5 * 60 * 1000;
  let bcIndex = 0;
  let bcTimer = null;

  function broadcastTopics() {
    const dev = D.health.find(h => h.id === 'device') || { offline: {}, value: 0, num: 0, den: 0 };
    const miss = D.health.find(h => h.id === 'missing') || { value: 0, num: 0, den: 0 };
    const patrol = D.health.find(h => h.id === 'patrol') || { value: 0, num: 0, den: 0 };
    const off = dev.offline || {};
    const alarm = (off.hydro || 0) + (off.video || 0) + (off.gate || 0) + (off.other || 0);
    const guar = D.sections.filter(s => s.status === '超保证');
    const warn = D.sections.filter(s => s.status === '超警戒');
    const okLevee = D.sections.filter(s => s.status === '正常');
    const km = list => list.reduce((sum, s) => sum + (s.leveeLen || 0), 0);
    const logs = D.waterlogs || [];
    const pond = logs.filter(w => w.status === '积水');
    const watch = logs.filter(w => w.status === '关注');
    const calm = logs.filter(w => w.status === '正常');
    const names = list => list.map(item => item.short || item.name).join('、') || '无';
    return [
      {
        id: 'device', name: '设备告警', count: alarm, unit: '台',
        cells: [
          ['告警设备', alarm, '台'],
          ['水文站', off.hydro || 0, '台'],
          ['视频', off.video || 0, '台'],
          ['闸泵站', off.gate || 0, '台']
        ],
        note: `其他设备 ${off.other || 0} 台离线。在线率 ${dev.value.toFixed(1)}%，在线 ${dev.num.toLocaleString()} / ${dev.den.toLocaleString()} 台。`
      },
      {
        id: 'levee', name: '堤防风险', count: guar.length + warn.length, unit: '段',
        cells: [
          ['超保证', guar.length, '段'],
          ['超保证长度', km(guar).toFixed(1), 'km'],
          ['超警戒', warn.length, '段'],
          ['超警戒长度', km(warn).toFixed(1), 'km']
        ],
        note: `超保证 ${names(guar)}。超警戒 ${names(warn)}。正常堤防 ${okLevee.length} 段、${km(okLevee).toFixed(1)} km。`
      },
      {
        id: 'waterlog', name: '易涝点', count: pond.length, unit: '处',
        cells: [
          ['积水', pond.length, '处'],
          ['关注', watch.length, '处'],
          ['正常', calm.length, '处'],
          ['在册', logs.length, '处']
        ],
        note: pond.length ? `积水点：${names(pond)}。` : '当前无积水点。'
      },
      {
        id: 'health', name: '工程健康', count: miss.num, unit: '项缺测',
        cells: [
          ['在线率', dev.value.toFixed(1), '%'],
          ['缺测率', miss.value.toFixed(1), '%'],
          ['巡查率', patrol.value.toFixed(1), '%'],
          ['缺测项', miss.num, '项']
        ],
        note: `巡查 ${patrol.num} / ${patrol.den} 处。缺测 ${miss.num} / ${miss.den.toLocaleString()} 项。`
      }
    ];
  }

  function renderBroadcast() {
    const feed = $('#agentFeed');
    if (!feed) return;
    const topics = broadcastTopics();
    bcIndex = bcIndex % topics.length;
    const times = ['14:20', '14:25', '14:30', '14:35'];
    const toneOf = (label) => {
      if (label === '超保证' || label === '积水' || label === '告警设备') return 'hl-red';
      if (label === '超警戒' || label === '关注' || label === '缺测项' || label === '缺测率') return 'hl-gold';
      return '';
    };
    feed.innerHTML = topics.map((topic, index) => `
      <article class="msg ${index === bcIndex ? 'is-current' : ''} ${toneOf(topic.cells[0][0]) === 'hl-red' ? 'is-alert' : ''}" data-bc="${index}">
        <div class="msg-head"><span class="t">${times[index]}</span><span class="tag ${toneOf(topic.cells[0][0]) === 'hl-red' ? 'red' : (toneOf(topic.cells[0][0]) === 'hl-gold' ? 'gold' : '')}">${topic.name}</span></div>
        <div class="bc-fields">
          ${topic.cells.map(([label, value, unit]) => `
            <span class="bc-field"><em>${label}</em><b class="${toneOf(label)}">${value}</b><small>${unit}</small></span>`).join('')}
        </div>
        <p>${topic.note}</p>
      </article>`).join('');
    const current = feed.querySelector('.msg.is-current');
    if (current) current.scrollIntoView({ block: 'nearest' });
  }

  function restartBroadcastTimer() {
    clearInterval(bcTimer);
    if (document.querySelector('.layout.is-broadcast-expand')) return;
    bcTimer = setInterval(() => {
      bcIndex = (bcIndex + 1) % broadcastTopics().length;
      renderBroadcast();
    }, BROADCAST_MS);
  }

  function setBroadcastExpand(on) {
    const layout = $('.layout');
    const btn = $('#btnBroadcastMore');
    if (!layout) return;
    layout.classList.toggle('is-broadcast-expand', on);
    if (btn) {
      btn.textContent = on ? '收起' : '更多';
      btn.setAttribute('aria-expanded', on ? 'true' : 'false');
    }
    if (on) {
      clearInterval(bcTimer);
      bcTimer = null;
      renderBroadcast();
      const feed = $('#agentFeed');
      if (feed) feed.scrollTop = 0;
      toast('智能播报已全量展开');
    } else {
      restartBroadcastTimer();
      toast('已恢复两侧面板');
    }
  }

  function toggleBroadcastExpand() {
    setBroadcastExpand(!$('.layout')?.classList.contains('is-broadcast-expand'));
  }

  function renderAgent() {
    const feed = $('#agentFeed');
    if (!feed) return;
    renderBroadcast();
    if (!feed.dataset.bound) {
      feed.dataset.bound = '1';
      feed.addEventListener('click', event => {
        const tab = event.target.closest('[data-bc]');
        if (!tab) return;
        bcIndex = Number(tab.dataset.bc);
        renderBroadcast();
        restartBroadcastTimer();
      });
      const panel = feed.closest('.panel-broadcast');
      if (panel) {
        panel.addEventListener('mouseenter', () => clearInterval(bcTimer));
        panel.addEventListener('mouseleave', restartBroadcastTimer);
      }
    }
    if (!bcTimer) restartBroadcastTimer();
  }

  function appendUser(text) {
    const feed = $('#agentFeed');
    const el = document.createElement('article');
    el.className = 'msg is-user';
    el.innerHTML = `<div class="msg-head"><span class="t">值守人员</span><span class="tag">提问</span></div><p>${escapeHtml(text)}</p>`;
    feed.appendChild(el);
    feed.scrollTop = feed.scrollHeight;
  }

  function appendAnswer(q) {
    const feed = $('#agentFeed');
    let html;
    if (sceneMode === 'daily') {
      // 日常运行场景回答口径：无台风、未生成预报方案
      if (/自排|潮位|出海口/.test(q)) {
        html = `情况：陶家路老闸、临海浦闸当前<b>可自排</b>，窗口分别为 16:20—20:40、17:00—20:10；姚江大闸暂无自排窗口计算结果。<br>
          建议：在窗口开启前保持内河水位不高于 2.90 m，避免错过自排时段。<br>
          依据：潮位站 14:20 实测。`;
      } else if (/降雨|雨量|天气/.test(q)) {
        html = `情况：日常运行场景，未来 72 小时全市面雨量 <b>12.4 mm</b>，无强降雨过程。<br>
          建议：按常规值守安排巡查，关注局地短时阵雨。<br>
          依据：宁波气象常规预报。`;
      } else if (/断面|预警|风险/.test(q)) {
        html = `情况：当前各重要断面水位均在警戒以下，<b>无预警断面</b>。<br>
          建议：保持日常巡查频次，重点核对超汛限水库水位变化。<br>
          依据：实时水情 14:20。`;
      } else if (/做什么|重点|建议/.test(q)) {
        html = `情况：日常运行场景，无台风或强降雨预报；四明湖水库超汛限 0.38 m，其余工程运行正常。<br>
          建议：①跟踪四明湖水位回落；②按计划完成设备巡检；③无需启动预报调度。<br>
          依据：实时水情与工程健康统计。`;
      } else {
        html = `情况：当前为日常运行场景，未生成预报方案；雨情、水情与工程状态正常。<br>
          建议：如需推演台风影响，可在左上角日期处切换至台风来临调度场景。<br>
          依据：实时监测数据。`;
      }
    } else if (/自排|潮位|出海口/.test(q)) {
      html = `情况：陶家路老闸、临海浦闸当前<b>可自排</b>，窗口分别为 16:20—20:40、17:00—20:10；姚江大闸暂无自排窗口计算结果。<br>
        建议：在窗口开启前保持内河水位不高于 2.90 m，避免错过自排时段。<br>
        依据：预报调度模型成果 · 14:20 · 按潮位站给出。`;
    } else if (/降雨|雨量|天气/.test(q)) {
      html = `情况：未来 72 小时全市面雨量 <b>230 mm</b>，南部山区 42.6 mm 最大；＞30 mm 站点 12 个、＞50 mm 站点 5 个。<br>
        建议：重点关注南部山区与姚江上游叠加来水，提前核对水库预泄空间。<br>
        依据：宁波气象起报 11-15 08:00。`;
    } else if (/断面|预警|风险/.test(q)) {
      html = `情况：基准情景下 <span class="hl-gold">5 个重要断面</span>存在预警，丈亭为超保证，蜀山闸上、姚江大闸上、临海浦、西横河为超警戒。<br>
        建议：优先核查丈亭 11-16 03:00 峰现前的堤防巡查与闸泵调度。<br>
        依据：自动预报 11-15 08:00 批次，成果未审核。`;
    } else if (/做什么|重点|建议/.test(q)) {
      html = `情况：四明湖超汛限 0.38 m，丈亭预报超保证 0.16 m；自动预报 15:00 轮次排队中。<br>
        建议：①会商确认四明湖预泄流量；②核对丈亭段堤防巡查；③等待 15:00 轮次成果后复核。<br>
        依据：实时水情 14:20、基准情景预报成果（未审核）。`;
    } else {
      html = `情况：已核对当前雨情、水库与断面状态；全市暂无台风影响，1 座小型水库超汛限。<br>
        建议：可先查看「预报方案」三组成果，再进入四预推演比较方案。<br>
        依据：物联网平台、数据整编平台与模型平台 14:20—14:25 数据。`;
    }
    const el = document.createElement('article');
    el.className = 'msg';
    el.innerHTML = `<div class="msg-head"><span class="t">智能体</span><span class="tag">分析</span></div>
      <p>${html}</p>
      <div class="msg-actions"><button data-act="定位对象">定位对象</button><button data-act="查看依据">查看依据</button><button data-act="查看断面风险">查看断面风险</button></div>`;
    feed.appendChild(el);
    el.querySelectorAll('[data-act]').forEach(b => b.addEventListener('click', () => handleAgentAction(b.dataset.act)));
  }

  function handleAgentAction(act) {
    if (act === '查看断面风险') openRisk('base');
    else if (act === '查看预报方案') {
      if (openSchemePop()) toast('已打开预报方案');
      else toast('当前没有已审核的预报方案');
    }
    else if (act === '定位对象') { window.MapView.locate('siminghu'); toast('已定位四明湖水库'); }
    else if (act === '查看依据') openEvidence();
    else if (act === '查看影响') handleOpen('impact');
    else toast('演示原型：该入口沿用业务平台对应页面');
  }

  /* ---------- 预演场景配置（点击左上角日期时间进入） ---------- */
  const SCENE_KEY = 'yy-demo-scene-mode';
  let sceneMode = 'typhoon';
  try {
    const saved = localStorage.getItem(SCENE_KEY);
    if (saved === 'daily' || saved === 'typhoon') sceneMode = saved;
  } catch (e) { /* 隐私模式下存储不可用时按默认场景运行 */ }
  let scenePick = sceneMode;

  const SCENE_META = {
    typhoon: {
      name: '台风来临调度场景', icon: 'i-cloud', tag: '强降雨预报 · 自动生成 3 个预报方案',
      desc: '接入宁波气象未来 72 小时强降雨预报，系统按基准降雨、+30 mm、+50 mm 自动生成三个预报方案，驱动预警研判、四预推演与预案编排。',
      facts: [['预报面雨量', '230 mm'], ['预报方案', '3 套'], ['风险断面', '5 处']]
    },
    daily: {
      name: '日常运行场景', icon: 'i-sun', tag: '无台风 · 无强降雨预报',
      desc: '当前无台风或强降雨影响，系统不生成预报方案，按常规调度值守，持续监测雨情、水情与工程运行状态。',
      facts: [['未来 72 小时', '无强降雨'], ['预报方案', '未生成'], ['调度模式', '常规运行']]
    }
  };

  const TYPHOON_BULLETINS = [
    '距余姚东南约 180 km，西北行 15 km/h',
    '预计 11-15 14:00 起影响余姚，72h 过程面雨量约 230 mm',
    '杭州湾潮位顶托叠加，姚江大闸需关注低潮窗口抢排时机'
  ];
  let bulletinIdx = 0;
  let bulletinTimer = null;

  function floodHouseIcon() {
    const line = '#1c2430';
    return `<path d="M6.4 13.6 16 5.6l9.6 8" fill="none" stroke="${line}" stroke-width="1.5" stroke-linejoin="round"/>
      <path d="M8.4 13.4V22.2h15.2V13.4" fill="#fff" stroke="${line}" stroke-width="1.5" stroke-linejoin="round"/>
      <rect x="12.3" y="15.3" width="7.4" height="5.2" fill="none" stroke="${line}" stroke-width="1.1"/>
      <path d="M16 15.3v5.2M12.3 17.9h7.4" stroke="${line}" stroke-width="1"/>
      <path d="M5.2 24.6c2-1.5 3.1-1.5 4.8 0s2.8 1.5 4.8 0 2.8-1.5 4.8 0 2.8 1.5 4.8 0" fill="none" stroke="${line}" stroke-width="1.25" stroke-linecap="round"/>
      <path d="M5.2 27.4c2-1.5 3.1-1.5 4.8 0s2.8 1.5 4.8 0 2.8-1.5 4.8 0 2.8 1.5 4.8 0" fill="none" stroke="${line}" stroke-width="1.25" stroke-linecap="round"/>`;
  }

  function wxBadgeSvg(kind, levelName, color, en, note) {
    const typeTitle = kind === 'typhoon' ? ['台', '风'] : kind === 'flood' ? ['洪', '水'] : ['暴', '雨'];
    const ink = color === '#f2c91d' ? '#2c2200' : '#fff';
    const icon = kind === 'typhoon'
      ? `<circle cx="16" cy="13" r="4.2" fill="none" stroke="${color}" stroke-width="2"/><path d="M16 8.8C16 5.6 19.6 4.6 22 7M16 17.2C16 20.4 12.4 21.4 10 19" fill="none" stroke="${color}" stroke-width="1.8" stroke-linecap="round"/>`
      : kind === 'flood'
        ? floodHouseIcon()
        : `<path d="M10 14.2a3.6 3.6 0 0 1 .6-7.1 4.6 4.6 0 0 1 8.8 1.3 3 3 0 0 1-.2 5.8Z" fill="${color}"/><path d="M11 17.6l-.8 2.6M14.6 17.6l-.8 2.6M18.2 17.6l-.8 2.6M21.8 17.6l-.8 2.6" stroke="${color}" stroke-width="1.5" stroke-linecap="round"/>`;
    const face = kind === 'flood'
      ? `<rect x="2" y="2" width="31" height="27.2" fill="${color}"/>
         <rect x="33" y="2" width="19" height="27.2" fill="${color}"/>
         <rect x="2" y="29.2" width="50" height="10.8" fill="${color}"/>
         ${icon}
         <text x="42.5" y="13" text-anchor="middle" fill="${ink}" font-size="10.5" font-weight="700">洪</text>
         <text x="42.5" y="25" text-anchor="middle" fill="${ink}" font-size="10.5" font-weight="700">水</text>
         <text x="9" y="37.2" text-anchor="middle" fill="${ink}" font-size="8" font-weight="700">${levelName}</text>
         <text x="32" y="37.2" text-anchor="middle" fill="${ink}" font-size="6.6" font-weight="700">${en}</text>`
      : `<rect x="33" y="2" width="19" height="27" rx="1.5" fill="${color}"/>
         <rect x="2" y="31" width="50" height="9" rx="1.5" fill="#5b6973"/>
         <rect x="2" y="31" width="12" height="9" rx="1.5" fill="${color}"/>
         ${icon}
         <text x="42.5" y="13" text-anchor="middle" fill="${ink}" font-size="10.5" font-weight="700">${typeTitle[0]}</text>
         <text x="42.5" y="25.5" text-anchor="middle" fill="${ink}" font-size="10.5" font-weight="700">${typeTitle[1]}</text>
         <text x="8" y="38" text-anchor="middle" fill="${ink}" font-size="8" font-weight="700">${levelName}</text>
         <text x="33" y="38" text-anchor="middle" fill="#fff" font-size="6.8" font-weight="700">${en}</text>`;
    return `<span class="wx-badge" title="${typeTitle.join('')}${levelName}色预警${note ? ` · ${note}` : ''}">
      <svg viewBox="0 0 54 42" aria-hidden="true">
        <rect x="0.5" y="0.5" width="53" height="41" rx="3" fill="#dfe8ee" stroke="#607380"/>
        ${face}
      </svg>
    </span>`;
  }

  /* 洪水四色预警：按断面代表水位站最高等级取一枚标牌（红 > 橙 > 黄 > 蓝） */
  const FLOOD_LEVELS = [
    { key: 'blue', name: '蓝', color: '#2f7fe0' },
    { key: 'yellow', name: '黄', color: '#f2c91d' },
    { key: 'orange', name: '橙', color: '#ef7b16' },
    { key: 'red', name: '红', color: '#e23b3b' }
  ];

  function topFloodLevel() {
    const task = dispatchTask();
    let best = -1;
    let trigger = '';
    D.sections.forEach(sec => {
      const lv = task ? sec.peak + (task.scn.peakAdj || 0) : sec.level;
      let rank = -1;
      if (sec.histMax && lv >= sec.histMax) rank = 3;
      else if (lv >= sec.guar) rank = 2;
      else if (lv >= sec.warn) rank = 1;
      else if (lv >= sec.warn - 0.30) rank = 0;
      if (rank > best) {
        best = rank;
        const st = D.stations.find(s => s.id === (sec.stationIds || [])[0]);
        trigger = `${(st && st.name) || sec.name} ${lv.toFixed(2)} m`;
      }
    });
    return best >= 0 ? { ...FLOOD_LEVELS[best], trigger } : null;
  }

  function floodBadgeHtml() {
    const lv = topFloodLevel();
    if (!lv) return '';
    return wxBadgeSvg('flood', lv.name, lv.color, 'FLOOD', lv.trigger);
  }

  function renderMapStatusBanner() {
    const daily = sceneMode === 'daily';
    const warn = $('#warnPill');
    const line = $('#mapStateLine');
    if (warn) {
      warn.classList.toggle('is-warn', !daily);
      warn.classList.toggle('is-wx-badges', !daily);
      warn.innerHTML = daily
        ? '<i class="dot"></i>无预警'
        : `${wxBadgeSvg('typhoon', '橙', '#ef7b16', 'TYPHOON')}${wxBadgeSvg('rain', '黄', '#f2c91d', 'RAIN STORM')}`;
    }
    if (line) {
      line.classList.toggle('is-typhoon', !daily);
      line.innerHTML = daily
        ? '<i class="dot" style="color:#13f6bb"></i><span>当前暂无台风 · 常规运行监测</span>'
        : `<em class="ms-ty"><svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="4" fill="none" stroke="currentColor" stroke-width="2"/><path d="M12 8c0-3.5 3.5-5 6-2.5M12 16c0 3.5-3.5 5-6 2.5" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>烟花 · 强台风级 (14级)</em><i class="ms-sep"></i><span>${TYPHOON_BULLETINS[bulletinIdx % TYPHOON_BULLETINS.length]}</span>`;
    }
  }

  function updateSceneChip() {
    const chip = $('#sceneChip');
    if (chip) {
      const daily = sceneMode === 'daily';
      chip.innerHTML = `<svg><use href="#${daily ? 'i-sun' : 'i-cloud'}"/></svg>${daily ? '日常运行' : '台风调度'}`;
      chip.classList.toggle('is-daily', daily);
      chip.title = `当前预演场景：${SCENE_META[sceneMode].name}`;
    }
    syncSchemeDock();
    renderMapStatusBanner();
    clearInterval(bulletinTimer);
    if (sceneMode !== 'daily') {
      bulletinTimer = setInterval(() => {
        bulletinIdx = (bulletinIdx + 1) % TYPHOON_BULLETINS.length;
        renderMapStatusBanner();
      }, 6000);
    }
  }

  function sceneCardsHtml() {
    return Object.entries(SCENE_META).map(([id, m]) => `
      <button type="button" class="scene-card${scenePick === id ? ' is-on' : ''}" data-scene="${id}"
        aria-pressed="${scenePick === id}">
        <span class="scn-ico"><svg><use href="#${m.icon}"/></svg></span>
        <span class="scn-text">
          <b>${m.name}${sceneMode === id ? '<em class="scn-now">当前</em>' : ''}</b>
          <span class="scn-tag">${m.tag}</span>
          <p>${m.desc}</p>
          <span class="scn-facts">${m.facts.map(([k, v]) => `<span><em>${k}</em><b>${v}</b></span>`).join('')}</span>
        </span>
        <span class="scn-check" aria-hidden="true">✓</span>
      </button>`).join('');
  }

  function bindSceneCards() {
    $$('[data-scene]', $('#sceneBody')).forEach(b => b.addEventListener('click', () => {
      scenePick = b.dataset.scene;
      $('#sceneBody').innerHTML = sceneCardsHtml();
      bindSceneCards();
    }));
  }

  function openSceneDialog() {
    scenePick = sceneMode;
    $('#sceneBody').innerHTML = sceneCardsHtml();
    bindSceneCards();
    openDialog($('#sceneDialog'));
  }

  function applyScene() {
    const mode = scenePick;
    if (mode === sceneMode) { closeDialog($('#sceneDialog')); return; }
    sceneMode = mode;
    try { localStorage.setItem(SCENE_KEY, mode); } catch (e) { /* 忽略写入失败 */ }
    closeDialog($('#sceneDialog'));
    // 退出已有预报方案选择与播放，避免场景与方案不一致
    if (mode === 'daily') live();
    updateSceneChip();
    renderWeather();
    if (mode !== 'daily') openSchemePop();
    renderAgent();
    renderDispatchView();
    updateMapState();
    toast(mode === 'daily'
      ? '已切换至日常运行场景：无强降雨预报，未生成预报方案'
      : '已切换至台风来临调度场景：按气象预报自动生成 3 个预报方案');
  }

  function initSceneUI() {
    const btn = $('#clockBtn');
    if (btn) btn.addEventListener('click', openSceneDialog);
    const apply = $('#sceneApply');
    if (apply) apply.addEventListener('click', applyScene);
    // 空态里的「切换场景」入口统一走事件委托，避免内容重绘后失效
    $('#healthBody').addEventListener('click', e => {
      if (e.target.closest('[data-scene-open]')) openSceneDialog();
    });
    updateSceneChip();
  }

  /* ---------- 工程健康与准备 ---------- */
  let healthTab = 'health';

  function renderDevicePie3D(pct) {
    const p = Math.max(0, Math.min(100, Number(pct) || 0));
    const cx = 74, cy = 58, R = 54, r = 32, ryR = 29, ryr = 17, depth = 13;
    const rad = d => d * Math.PI / 180;
    const pt = (rx, ry, a, dy = 0) => [
      (cx + rx * Math.cos(a)).toFixed(2),
      (cy + dy + ry * Math.sin(a)).toFixed(2)
    ];

    // 外侧壁可见区间：前半圈 [0, PI] / [2PI, 3PI]
    const frontWalls = (a0, a1, fill, stroke) => {
      const segs = [];
      for (const [f0, f1] of [[0, Math.PI], [2 * Math.PI, 3 * Math.PI]]) {
        const s = Math.max(a0, f0), e = Math.min(a1, f1);
        if (e - s > 0.01) segs.push([s, e]);
      }
      return segs.map(([s, e]) => {
        const large = e - s > Math.PI ? 1 : 0;
        const [x0, y0] = pt(R, ryR, s, 0), [x1, y1] = pt(R, ryR, e, 0);
        const [xb1, yb1] = pt(R, ryR, e, depth), [xb0, yb0] = pt(R, ryR, s, depth);
        return `<path d="M${x0},${y0} A${R},${ryR} 0 ${large} 1 ${x1},${y1} L${xb1},${yb1} A${R},${ryR} 0 ${large} 0 ${xb0},${yb0} Z" fill="${fill}" stroke="${stroke}" stroke-width="0.6"/>`;
      }).join('');
    };

    // 内侧壁可见区间：后半圈 [PI, 2PI] / [-PI, 0]
    const backInnerWalls = (a0, a1, fill) => {
      const segs = [];
      for (const [b0, b1] of [[Math.PI, 2 * Math.PI], [-Math.PI, 0]]) {
        const s = Math.max(a0, b0), e = Math.min(a1, b1);
        if (e - s > 0.01) segs.push([s, e]);
      }
      return segs.map(([s, e]) => {
        const large = e - s > Math.PI ? 1 : 0;
        const [x0, y0] = pt(r, ryr, s, 0), [x1, y1] = pt(r, ryr, e, 0);
        const [xb1, yb1] = pt(r, ryr, e, depth), [xb0, yb0] = pt(r, ryr, s, depth);
        return `<path d="M${x0},${y0} A${r},${ryr} 0 ${large} 1 ${x1},${y1} L${xb1},${yb1} A${r},${ryr} 0 ${large} 0 ${xb0},${yb0} Z" fill="${fill}"/>`;
      }).join('');
    };

    const ringArc = (a0, a1, fill, stroke) => {
      if (a1 - a0 >= 2 * Math.PI - 0.001) {
        return `<path d="M${cx - R},${cy} A${R},${ryR} 0 1 0 ${cx + R},${cy} A${R},${ryR} 0 1 0 ${cx - R},${cy} Z M${cx - r},${cy} A${r},${ryr} 0 1 1 ${cx + r},${cy} A${r},${ryr} 0 1 1 ${cx - r},${cy} Z" fill="${fill}" fill-rule="evenodd" stroke="${stroke}" stroke-width="0.8"/>`;
      }
      const large = a1 - a0 > Math.PI ? 1 : 0;
      const [x0, y0] = pt(R, ryR, a0), [x1, y1] = pt(R, ryR, a1);
      const [ix1, iy1] = pt(r, ryr, a1), [ix0, iy0] = pt(r, ryr, a0);
      return `<path d="M${x0},${y0} A${R},${ryR} 0 ${large} 1 ${x1},${y1} L${ix1},${iy1} A${r},${ryr} 0 ${large} 0 ${ix0},${iy0} Z" fill="${fill}" stroke="${stroke}" stroke-width="0.8" stroke-linejoin="round"/>`;
    };

    const offSpan = Math.max(0, Math.min(360, (100 - p) * 3.6));
    const a0 = rad(28);
    const a1 = a0 + rad(offSpan);
    const on0 = a1;
    const on1 = a0 + 2 * Math.PI;

    return `
      <svg class="pie3d-svg" viewBox="0 0 148 118" role="img" aria-label="设备在线率 ${p.toFixed(1)}%">
        <defs>
          <radialGradient id="pieOnTop" cx="38%" cy="32%" r="72%">
            <stop offset="0%" stop-color="#a6fff9"/>
            <stop offset="48%" stop-color="#18e7df"/>
            <stop offset="100%" stop-color="#0b7794"/>
          </radialGradient>
          <linearGradient id="pieOnWall" x1="0%" y1="0%" x2="100%" y2="0%">
            <stop offset="0%" stop-color="#06475c"/>
            <stop offset="45%" stop-color="#0f7c98"/>
            <stop offset="100%" stop-color="#053849"/>
          </linearGradient>
          <radialGradient id="pieOffTop" cx="40%" cy="35%" r="75%">
            <stop offset="0%" stop-color="#ffe18c"/>
            <stop offset="55%" stop-color="#ff9d38"/>
            <stop offset="100%" stop-color="#d46610"/>
          </radialGradient>
          <linearGradient id="pieOffWall" x1="0%" y1="0%" x2="100%" y2="0%">
            <stop offset="0%" stop-color="#9b440a"/>
            <stop offset="50%" stop-color="#cc6012"/>
            <stop offset="100%" stop-color="#7c3306"/>
          </linearGradient>
          <radialGradient id="pieBaseGlow" cx="50%" cy="50%" r="50%">
            <stop offset="0%" stop-color="rgba(18,241,232,0.42)"/>
            <stop offset="65%" stop-color="rgba(18,241,232,0.12)"/>
            <stop offset="100%" stop-color="rgba(18,241,232,0)"/>
          </radialGradient>
          <radialGradient id="pieCoreDark" cx="50%" cy="50%" r="50%">
            <stop offset="0%" stop-color="rgba(3,26,38,0.88)"/>
            <stop offset="100%" stop-color="rgba(5,40,54,0.2)"/>
          </radialGradient>
        </defs>
        <ellipse cx="${cx}" cy="80" rx="64" ry="29" fill="url(#pieBaseGlow)"/>
        <ellipse cx="${cx}" cy="60" rx="62" ry="33" fill="none" stroke="rgba(109,217,226,0.22)" stroke-dasharray="2 5"/>
        <ellipse cx="${cx}" cy="61" rx="30" ry="16" fill="url(#pieCoreDark)"/>
        ${p > 0 ? backInnerWalls(on0, on1, '#064a61') : ''}
        ${offSpan > 0.2 ? backInnerWalls(a0, a1, '#8c400a') : ''}
        ${p > 0 ? frontWalls(on0, on1, 'url(#pieOnWall)', 'rgba(127,251,245,0.25)') : ''}
        ${offSpan > 0.2 ? frontWalls(a0, a1, 'url(#pieOffWall)', 'rgba(255,205,120,0.4)') : ''}
        ${p > 0 ? ringArc(on0, on1, 'url(#pieOnTop)', 'rgba(168,255,250,0.65)') : ''}
        ${offSpan > 0.2 ? ringArc(a0, a1, 'url(#pieOffTop)', 'rgba(255,232,165,0.8)') : ''}
        <text x="${cx}" y="61" text-anchor="middle" fill="#ffffff" stroke="rgba(3,28,40,0.78)" stroke-width="3" paint-order="stroke"
          font-family="var(--font-num)" font-size="23" font-weight="700"
          style="filter:drop-shadow(0 2px 6px rgba(2,20,30,0.9))">${p.toFixed(1)}<tspan font-size="11.5" font-weight="400" fill="#d8f9ff">%</tspan></text>
      </svg>`;
  }

  let tidePick = '姚江大闸';
  let tideChart = null;

  function renderHealth() {
    const body = $('#healthBody');
    if (!body) return;
    const list = D.outlets || [];
    if (!list.some(o => o.name === tidePick) && list[0]) tidePick = list[0].name;
    const current = list.find(o => o.name === tidePick) || list[0];
    if (tideChart) {
      tideChart.destroy();
      tideChart = null;
    }
    body.innerHTML = `
      <div class="tide-tabs" role="tablist" aria-label="潮位站">
        ${list.map(o => `<button type="button" class="tide-tab${o.name === tidePick ? ' is-on' : ''}" data-tide="${o.name}" role="tab" aria-selected="${o.name === tidePick}">${o.short || o.name}</button>`).join('')}
      </div>
      <div class="tide-chart" id="tideChart" role="img" aria-label="闸上水位与闸下潮位过程"></div>
      <div class="tide-legend">
        <span><i class="gold"></i>闸上水位</span>
        <span><i class="live"></i>闸下实况</span>
        <span><i class="cast"></i>闸下预报</span>
      </div>
      <div class="tide-metrics" id="tideMetrics"></div>`;
    const sub = $('#tideSub');
    if (sub && current) sub.textContent = String(current.sub || '').replace(' · 潮位站', '');
    $$('[data-tide]', body).forEach(b => b.addEventListener('click', () => {
      tidePick = b.dataset.tide;
      renderHealth();
    }));
    if (current) {
      paintTideMetrics(current);
      drawTideChart(current);
    }
  }

  function paintTideMetrics(st) {
    const low = tideLevel(15, st.outer);
    const box = $('#tideMetrics');
    if (!box) return;
    const cards = [
      { cls: 'is-level', k: '闸上水位', v: st.inner.toFixed(2), u: 'm', s: '近段上涨，止于当前' },
      { cls: '', k: '闸下潮位', v: st.outer.toFixed(2), u: 'm', s: `11-20 01:00 低点 ${low.toFixed(2)} m` },
      { cls: 'is-flow', k: '外排流量', v: String(st.flow), u: 'm³/s', s: st.flow > 0 ? '当前外排' : '当前无外排' },
      st.can
        ? { cls: 'is-ok', k: '自排判定', v: '可自排', u: '', s: `窗口 ${st.window}` }
        : { cls: 'is-off', k: '自排判定', v: '暂无窗口', u: '', s: '下游潮位顶托' }
    ];
    box.innerHTML = cards.map(c => `
      <div class="tide-metric ${c.cls}">
        <div class="k">${c.k}</div>
        <div class="v">${c.v}${c.u ? `<small>${c.u}</small>` : ''}</div>
      </div>`).join('');
  }

  function tideLevel(h, outer) {
    const period = 12.4;
    const amp = 0.42;
    const phase = t => Math.PI * 2 * (t - 15) / period - Math.PI / 2;
    return outer + amp * (Math.sin(phase(h)) - Math.sin(phase(13)));
  }

  /* 过程线由该站当前闸上水位、闸下潮位按潮周期展开，供会商看走势。 */
  function tideStamp(hour) {
    const start = new Date(2026, 10, 19, 10, 0, 0).getTime() + hour * 3600000;
    const t = new Date(start);
    const p = n => String(n).padStart(2, '0');
    return `${p(t.getMonth() + 1)}-${p(t.getDate())} ${p(t.getHours())}:${p(t.getMinutes())}`;
  }

  function drawTideChart(st) {
    const box = document.getElementById('tideChart');
    if (!box || !window.G2) return;
    const nowHour = 13;
    const endHour = 72;
    const inner = [];
    const live = [];
    const cast = [];
    for (let hour = 0; hour <= endHour; hour += 1) {
      const row = { hour, time: tideStamp(hour) };
      if (hour <= nowHour) {
        inner.push({ ...row, value: +(st.inner - 0.16 * (1 - hour / nowHour)).toFixed(2) });
      }
      if (hour >= 6 && hour <= nowHour) {
        live.push({ ...row, value: +tideLevel(hour, st.outer).toFixed(2) });
      }
      if (hour >= nowHour) {
        cast.push({ ...row, value: +tideLevel(hour, st.outer).toFixed(2) });
      }
    }
    const series = [
      { name: '闸上水位', rows: inner, stroke: '#F8C247', dash: null },
      { name: '闸下实况', rows: live, stroke: '#13F6BB', dash: null },
      { name: '闸下预报', rows: cast, stroke: '#12F1E8', dash: [5, 3] }
    ];
    tideChart = new G2.Chart({ container: box, autoFit: true, theme: 'classicDark', padding: 'auto' });
    tideChart.options({
      type: 'view',
      theme: 'classicDark',
      animate: false,
      padding: 'auto',
      scale: {
        x: { type: 'linear', domain: [0, endHour], tickCount: 4 },
        y: { type: 'linear', nice: true }
      },
      axis: {
        x: {
          title: false,
          labelFontSize: 12,
          labelFill: '#B3E3EB',
          labelFormatter: hour => tideStamp(hour)
        },
        y: {
          title: '水位 m',
          titleFill: '#B3E3EB',
          labelFontSize: 12,
          labelFill: '#B3E3EB',
          labelFormatter: value => Number(value).toFixed(1)
        }
      },
      legend: false,
      children: [
        ...series.map(item => ({
          type: 'line',
          data: item.rows,
          encode: { x: 'hour', y: 'value' },
          style: { stroke: item.stroke, lineWidth: 2, lineDash: item.dash || [0, 0] },
          tooltip: {
            title: datum => datum.time,
            items: [{ field: 'value', name: item.name }]
          }
        })),
        {
          type: 'lineX',
          data: [{ hour: nowHour }],
          encode: { x: 'hour' },
          style: { stroke: 'rgba(255,255,255,.72)', lineWidth: 1, lineDash: [3, 3] },
          tooltip: false
        }
      ]
    });
    tideChart.render();
  }


  const BIGSCREEN_BRIDGE_KEY = 'yy.forecast2.bigscreen.v1';
  let backendBridge = null;
  let schemeTab = 'rolling'; // 'pushed' | 'rolling'

  function readBackendBridge() {
    try {
      const raw = localStorage.getItem(BIGSCREEN_BRIDGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (parsed && typeof parsed === 'object') return parsed;
      }
    } catch (_) { /* ignore */ }
    return null;
  }

  function syncBackendSchemes(opts = {}) {
    backendBridge = readBackendBridge();
    const baseFallback = (D.scenarios || []).find(s => s.id === 'base') || null;
    const baseForecast = (D.forecast && D.forecast.base) || null;
    const baseRiskIds = (D.scenarioRiskIds && D.scenarioRiskIds.base) || ['zhangting', 'shushan', 'siminghu'];

    // 移除旧动态条目，保留静态演示条目作兜底
    D.scenarios = (D.scenarios || []).filter(s => s.id !== 'pushed-plan' && s.id !== 'rolling-latest');

    const rollingEntry = backendBridge && backendBridge.rolling
      ? { ...backendBridge.rolling, id: 'rolling-latest', kind: 'rolling', badge: '滚动预报', status: '滚动预报' }
      : (baseFallback ? { ...baseFallback, id: 'rolling-latest', kind: 'rolling', badge: '滚动预报', status: '滚动预报' } : null);

    const pushedEntry = backendBridge && backendBridge.pushed
      ? { ...backendBridge.pushed, id: 'pushed-plan', kind: 'pushed', badge: '推送方案', status: '已推送' }
      : null;

    if (rollingEntry) {
      D.scenarios.unshift(rollingEntry);
      D.forecast['rolling-latest'] = rollingEntry.forecast || baseForecast;
      if (D.scenarioRiskIds) D.scenarioRiskIds['rolling-latest'] = baseRiskIds;
    }
    if (pushedEntry) {
      D.scenarios.unshift(pushedEntry);
      D.forecast['pushed-plan'] = pushedEntry.forecast || baseForecast;
      if (D.scenarioRiskIds) D.scenarioRiskIds['pushed-plan'] = baseRiskIds;
    }

    if (pushedEntry) {
      if (opts.autoSelect || !opts.preserveTab) schemeTab = 'pushed';
    } else {
      schemeTab = 'rolling';
    }

    syncSchemeDock();
    if (opts.autoSelect && pushedEntry) {
      selectScenario('pushed-plan', { silent: !opts.notify });
      if (opts.notify) toast(`已同步后台推送方案：${pushedEntry.runName || pushedEntry.name}`);
    } else if (activeScenario && D.scenarios.some(s => s.id === activeScenario)) {
      selectScenario(activeScenario, { silent: true });
    }
  }

  function approvedSchemes() {
    const pushed = (D.scenarios || []).find(s => s.id === 'pushed-plan') || null;
    const rolling = (D.scenarios || []).find(s => s.id === 'rolling-latest')
      || (D.scenarios || []).find(s => s.id === 'base')
      || null;
    if (sceneMode === 'daily') return pushed ? [pushed] : [];
    return [pushed, rolling].filter(Boolean);
  }

  function syncSchemeDock() {
    const btn = $('#scnDock');
    const pop = $('#popSchemes');
    if (!btn) return;
    const list = approvedSchemes();
    const show = list.length > 0;
    btn.hidden = !show;
    if (!show && pop) {
      pop.hidden = true;
      btn.classList.remove('is-on');
      btn.setAttribute('aria-expanded', 'false');
    }
    const hasPushed = list.some(s => s.kind === 'pushed');
    btn.title = hasPushed ? '包含后台最新推送方案与滚动预报方案' : '查看滚动预报方案与后台推送方案';
    const meta = $('#scnPopMeta');
    if (meta) meta.textContent = hasPushed ? '已推送 · 滚动同步' : (show ? '滚动预报' : '');
    renderSchemePop();
  }

  function ensureApprovedSchemeSelected(opts = {}) {
    const list = approvedSchemes();
    if (!list.length) return null;
    const preferred = list.find(s => s.kind === schemeTab) || list[0];
    if (preferred && activeScenario !== preferred.id) selectScenario(preferred.id, opts);
    else renderSchemePop();
    return preferred ? preferred.id : null;
  }

  function openSchemePop() {
    const btn = $('#scnDock');
    const pop = $('#popSchemes');
    if (!btn || btn.hidden || !pop) return false;
    ensureApprovedSchemeSelected({ silent: true });
    if (pop.hidden) btn.click();
    return true;
  }

  function schemeReportHtml(s) {
    const r = s.report;
    if (!r) return '';
    const isPushed = s.kind === 'pushed';
    const badgeText = isPushed ? '推送方案' : '滚动预报';
    const badgeCls = isPushed ? 'is-pushed' : 'is-rolling';
    const metaDesc = r.subtitle || (isPushed
      ? `调度方案：${s.runName || s.name}${s.pushedBy ? ' ｜ 推送人：' + s.pushedBy : ''}`
      : `自动滚动基线 ｜ ${s.runName || s.name}`);
    const peaks = (r.reservoir.peaks || []).map(p =>
      `<li><span class="nm">${p.name}</span>最高水位: <b>${Number(p.level).toFixed(2)}m</b>, 峰现时间: <b>${p.at}</b></li>`
    ).join('');
    return `
      <article class="scheme-report${activeScenario === s.id ? ' is-active' : ''}" data-scn="${s.id}"
        role="button" tabindex="0" aria-label="${badgeText} ${r.title}">
        <header class="sr-head">
          <span class="sr-ico" aria-hidden="true">i</span>
          <span class="sr-title" title="${escapeHtml(r.title)}">${escapeHtml(r.title)}</span>
          <span class="sr-time">${escapeHtml(r.issued || '')}</span>
        </header>
        <div class="sr-meta-bar" title="${escapeHtml(metaDesc)}${isPushed && s.pushedAt ? ' · 推送时间：' + escapeHtml(s.pushedAt) : ''}">
          <span class="sr-badge ${badgeCls}">${badgeText}</span>
          <span class="sr-meta-txt">${escapeHtml(metaDesc)}</span>
        </div>
        <div class="sr-body">
          <p>预报开始时间：<b>${r.startAt}</b>, 预报未来<b>${r.horizon}</b>, 预报面雨量<b>${Number(r.areaRain).toFixed(2)}mm</b>。</p>
          <div class="sr-sec">
            <div class="sr-sec-title">河道水情预报：</div>
            <p>超警戒: <b>${r.river.warn}</b>个, 超保证: <b>${r.river.guar}</b>个。</p>
            <p>预报最高水位${r.river.peakStation}: <b>${Number(r.river.peakLevel).toFixed(2)}m</b>, 峰现时间: <b>${r.river.peakAt}</b>。</p>
          </div>
          <div class="sr-sec">
            <div class="sr-sec-title">水库水情预报：</div>
            <p>水库: 超汛限: <b>${r.reservoir.flood}</b>个, 超设计: <b>${r.reservoir.design}</b>个。</p>
            <ul class="sr-list">${peaks}</ul>
          </div>
          <div class="sr-sec">
            <div class="sr-sec-title">风险堤防：</div>
            <p>超过堤顶: <b>${r.levee.overTop}</b>km; 保证至堤顶: <b>${r.levee.guarToTop}</b>km</p>
          </div>
        </div>
        <footer class="sr-actions">
          <button type="button" class="sr-act" data-sr-act="more" data-scn="${s.id}">
            <svg viewBox="0 0 24 24" aria-hidden="true"><rect x="3" y="3" width="7" height="7" rx="1" fill="currentColor"/><rect x="14" y="3" width="7" height="7" rx="1" fill="currentColor"/><rect x="3" y="14" width="7" height="7" rx="1" fill="currentColor"/><rect x="14" y="14" width="7" height="7" rx="1" fill="currentColor"/></svg>
            更多
          </button>
          <button type="button" class="sr-act" data-sr-act="export" data-scn="${s.id}">
            <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3v10m0 0l-3.5-3.5M12 13l3.5-3.5M5 15.5V19a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1v-3.5" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>
            导出
          </button>
          <button type="button" class="sr-act" data-sr-act="play" data-scn="${s.id}">
            <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 17V7l6 5-6 5zm8-1.5V8.5L20 12l-8 3.5z" fill="currentColor"/></svg>
            推演
          </button>
        </footer>
      </article>`;
  }

  function renderSchemePop() {
    const body = $('#scnPopBody');
    if (!body) return;
    const list = approvedSchemes();
    const pushed = list.find(s => s.kind === 'pushed') || null;
    const rolling = list.find(s => s.kind === 'rolling') || null;
    if (!pushed && !rolling) {
      body.innerHTML = '<div class="scheme-empty">当前暂无滚动预报或后台推送方案</div>';
      return;
    }
    if (schemeTab === 'pushed' && !pushed && rolling) schemeTab = 'rolling';
    if (schemeTab === 'rolling' && !rolling && pushed) schemeTab = 'pushed';
    const current = schemeTab === 'pushed' ? pushed : rolling;
    const tabHtml = `
      <div class="sr-tabs" role="tablist" aria-label="预报方案来源切换">
        <button type="button" class="sr-tab${schemeTab === 'pushed' ? ' is-active' : ''}" data-sr-tab="pushed" role="tab" aria-selected="${schemeTab === 'pushed'}">
          <i class="sr-dot${pushed ? ' is-pushed' : ''}"></i>推送方案${pushed ? '<span class="sr-count">最新</span>' : ''}
        </button>
        <button type="button" class="sr-tab${schemeTab === 'rolling' ? ' is-active' : ''}" data-sr-tab="rolling" role="tab" aria-selected="${schemeTab === 'rolling'}">
          <i class="sr-dot${rolling ? ' is-rolling' : ''}"></i>滚动预报
        </button>
      </div>`;
    const contentHtml = current
      ? `<div class="scenario-list">${schemeReportHtml(current)}</div>`
      : '<div class="scheme-empty">暂未从业务后台推送调度方案，可在「预报调度任务」点击推送后同步至此</div>';
    body.innerHTML = tabHtml + contentHtml;

    $$('[data-sr-tab]', body).forEach(tabBtn => tabBtn.addEventListener('click', e => {
      e.stopPropagation();
      const nextTab = tabBtn.dataset.srTab;
      schemeTab = nextTab;
      const target = nextTab === 'pushed' ? pushed : rolling;
      if (target) selectScenario(target.id);
      else renderSchemePop();
    }));
    $$('[data-scn]', body).forEach(el => {
      el.addEventListener('click', e => {
        if (e.target.closest('[data-sr-act]')) return;
        e.stopPropagation();
        selectScenario(el.dataset.scn);
      });
      el.addEventListener('keydown', e => {
        if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); selectScenario(el.dataset.scn); }
      });
    });
    $$('[data-sr-act]', body).forEach(b => b.addEventListener('click', e => {
      e.stopPropagation();
      const id = b.dataset.scn;
      const act = b.dataset.srAct;
      const scn = D.scenarios.find(x => x.id === id);
      if (act === 'play') {
        selectScenario(id);
        location.href = `../四预推演/index.html?scn=${encodeURIComponent(id)}`;
        return;
      }
      if (act === 'export') {
        selectScenario(id);
        toast(`已导出「${scn && scn.report ? scn.report.title : '当前预报方案'}」成果简报`);
        return;
      }
      selectScenario(id);
      if (scn && scn.taskId && scn.runId) {
        try {
          localStorage.setItem('arco-pro-user-status', 'login');
          sessionStorage.setItem('arco-pro-user-status', 'login');
        } catch (_) { /* ignore */ }
        const url = `../../admin/forecast2-diagnosis.html?task=${encodeURIComponent(scn.taskId)}&run=${encodeURIComponent(scn.runId)}`;
        const win = window.open(url, '_blank');
        if (win) win.opener = null;
        else window.location.href = url;
        return;
      }
      toast('已打开方案明细（示意）');
    }));
  }

  function switchHealthTab(tab) {
    if (tab === 'scenario') { openSchemePop(); return; }
    healthTab = 'health';
    renderHealth();
  }

  function initHealth() {
    healthTab = 'health';
    renderHealth();
  }

  /* ---------- 预报播放 ---------- */
  let activeScenario = null;
  let playHour = 0;
  let playing = false;
  let playTimer = null;
  let speed = 1;
  const stateLine = $('.map-state-line');
  const stateLineDefault = stateLine ? stateLine.innerHTML : '';

  function selectScenario(id, opts = {}) {
    const scn = D.scenarios.find(s => s.id === id);
    if (!scn) return;
    activeScenario = id;
    if (window.MapView) window.MapView.setScenario(id);
    playHour = 0;
    // 播放时收起底部图层面板，避免与播放条重叠
    ['popLayers', 'popLegend'].forEach(pid => {
      const p = document.getElementById(pid);
      if (p) p.hidden = true;
      const b = document.querySelector(`[data-pop="${pid}"]`);
      if (b) b.classList.remove('is-on');
    });
    renderHealth();
    renderSchemePop();
    renderDispatchView();
    const playbar = $('#playbar');
    const stage = $('.map-stage');
    if (stage && playbar) stage.classList.add('has-playbar');
    if (playbar) {
      playbar.hidden = false;
      $('#pbName').textContent = scn.name;
      $('#pbTime').textContent = `起报 ${scn.start} · ${scn.status}`;
      updatePlaybar();
    }
    refreshForecastSurfaces();
    if (!opts.silent) toast(`已选择${scn.name}，地图保留水库站与水位站，图标显示最高水位`);
  }

  function updateMapState() {
    if (!stateLine) return;
    const scn = D.scenarios.find(s => s.id === activeScenario);
    if (scn) {
      const tag = scn.badge || scn.status || '预报方案';
      const who = scn.kind === 'pushed' && scn.pushedBy ? ` · 推送人 ${scn.pushedBy}` : '';
      stateLine.innerHTML = `<i class="dot" style="color:#f8c247"></i>${escapeHtml(tag)} · ${escapeHtml(scn.name)} · +${playHour}h${escapeHtml(who)}`;
      return;
    }
    if (window.MapView && window.MapView.view === 'north') {
      stateLine.innerHTML = '<i class="dot" style="color:#f8c247"></i>北排二期展示范围 · C03 北排二通道 + C02 西分来水';
    } else {
      stateLine.innerHTML = stateLineDefault;
    }
  }

  function updatePlaybar() {
    const range = $('#pbRange');
    range.value = String(playHour);
    range.style.setProperty('--p', `${(playHour / 72 * 100).toFixed(1)}%`);
    $('#pbNow').textContent = `+${playHour}h`;
    updateMapState();
    updateCrossDynamic();
    if (window.MapView && window.MapView.setPlay) window.MapView.setPlay(playHour, playing);
  }

  function togglePlay() {
    if (!activeScenario) { toast('请先在地图左侧「预报方案」中选择方案'); return; }
    playing = !playing;
    $('#pbPlay').innerHTML = playing
      ? '<svg style="width:11px;height:11px;display:inline-block;vertical-align:-1px"><use href="#i-pause"/></svg> 暂停'
      : '<svg style="width:11px;height:11px;display:inline-block;vertical-align:-1px"><use href="#i-play"/></svg> 播放';
    updatePlaybar();
    clearInterval(playTimer);
    if (playing) {
      playTimer = setInterval(() => {
        playHour = (playHour + 1) % 73;
        updatePlaybar();
        if (playHour === 72) { playing = false; togglePlayLabel(); }
      }, 700 / speed);
    }
  }

  function togglePlayLabel() {
    clearInterval(playTimer);
    $('#pbPlay').innerHTML = '<svg style="width:11px;height:11px;display:inline-block;vertical-align:-1px"><use href="#i-play"/></svg> 播放';
    updateCrossDynamic();
    if (window.MapView && window.MapView.setPlay) window.MapView.setPlay(playHour, false);
  }

  function live() {
    playing = false;
    playHour = 0;
    activeScenario = null;
    if (window.MapView) window.MapView.setScenario(null);
    clearInterval(playTimer);
    $('#playbar').hidden = true;
    const stage = $('.map-stage');
    if (stage) stage.classList.remove('has-playbar');
    if (stateLine) stateLine.innerHTML = stateLineDefault;
    renderHealth();
    renderSchemePop();
    renderDispatchView();
    refreshForecastSurfaces();
    toast('已退出预报任务，回到实测');
  }

  /* ---------- 弹窗 ---------- */
  function openDialog(dlg) {
    if (dlg.id === 'genericDialog') {
      dlg.classList.toggle('is-profile', Boolean($('.profile-longitudinal', $('#genericBody'))));
    }
    if (dlg.open) return;
    if (typeof dlg.showModal === 'function') dlg.showModal();
    else dlg.setAttribute('open', '');
  }
  function closeDialog(dlg) { dlg.close(); }

  function bindDialogs() {
    $$('dialog').forEach(d => {
      d.addEventListener('click', e => { if (e.target === d) d.close(); });
      $$('[data-close]', d).forEach(b => b.addEventListener('click', () => d.close()));
      $$('[data-max]', d).forEach(b => b.addEventListener('click', () => setDialogMax(d, !d.classList.contains('is-max'))));
      d.addEventListener('close', () => setDialogMax(d, false));
    });
  }

  // 最大化：正文撑满剩余高度，按钮在“最大化/还原”之间切换图标。
  function setDialogMax(d, on) {
    d.classList.toggle('is-max', on);
    const btn = $('[data-max]', d);
    if (!btn) return;
    btn.title = on ? '还原' : '最大化';
    btn.setAttribute('aria-label', btn.title);
    const use = $('use', btn);
    if (use) use.setAttribute('href', on ? '#i-restore' : '#i-fullscreen');
  }

  function damSectionSvg(r) {
    const info = damInfo(r);
    const base = Math.max(0, Math.min(r.level, r.flood) - 8);
    const crest = Math.max(r.design + 0.6, r.level + 1.2);
    const top = 76;
    const bottom = 388;
    const span = crest - base;
    const y = v => top + ((crest - v) / span) * (bottom - top);
    const tOf = yy => (yy - top) / (bottom - top);
    const baseL = info.kind === 'concrete' ? 612 : (info.kind === 'rockfill' ? 574 : 532);
    const faceX = v => 612 + (baseL - 612) * ((crest - v) / span);
    const yc = y(r.level);
    const yd = y(r.design);
    const yf = y(r.flood);
    const xc = faceX(r.level);
    const toeX = info.kind === 'concrete' ? 784 : 842;
    const delta = r.level - r.flood;
    const deltaText = delta >= 0
      ? `超汛限 +${delta.toFixed(2)} m`
      : `低于汛限 ${Math.abs(delta).toFixed(2)} m`;
    const deltaColor = delta >= 0 ? '#f8c247' : '#13f6bb';

    // 水面波纹：用连续二次曲线生成轻微起伏，填充与描边共用同一条路径。
    const wave = (x1, x2, yy, amp = 2.4) => {
      const seg = 14;
      const dx = (x2 - x1) / seg;
      let d = `M${x1.toFixed(1)} ${yy.toFixed(1)}`;
      for (let i = 1; i <= seg; i++) {
        const px = x1 + dx * i;
        const py = yy + Math.sin(i * 1.35) * amp;
        d += ` Q${(px - dx / 2).toFixed(1)} ${(yy - amp * 1.5).toFixed(1)} ${px.toFixed(1)} ${py.toFixed(1)}`;
      }
      return d;
    };
    const surface = wave(80, xc, yc);

    const step = span > 18 ? 5 : (span > 9 ? 2 : 1);
    const ticks = [];
    for (let v = Math.ceil(base / step) * step; v <= crest + 1e-6; v += step) ticks.push(v);
    const grid = ticks.map(v => {
      const yy = y(v);
      return `<line x1="80" y1="${yy.toFixed(1)}" x2="900" y2="${yy.toFixed(1)}" stroke="rgba(109,217,226,.055)"/>
        <text x="70" y="${(yy + 3.6).toFixed(1)}" text-anchor="end" fill="rgba(120,169,187,.62)" font-size="11" font-family="Bahnschrift, Microsoft YaHei">${v}</text>`;
    }).join('');

    const caustics = [26, 64, 104, 146].map(dy => {
      const yy = yc + dy;
      if (yy > bottom - 14) return '';
      const xx = 612 + (baseL - 612) * tOf(yy);
      return `<path d="${wave(96, Math.min(xx - 10, 560), yy, 1.8)}" fill="none" stroke="rgba(127,251,245,.10)" stroke-width="1.1"/>`;
    }).join('');

    const cardY = Math.min(yc + 14, bottom - 60);

    let bodyMarkup = '';
    if (info.kind === 'concrete') {
      const s1 = 706, s2 = 730, s3 = 754, s4 = 784;
      bodyMarkup = `<path d="M612 ${top} L${s1} ${top} L${s1} ${top + 40} L${s2} ${top + 40} L${s2} ${top + 96} L${s3} ${top + 96} L${s3} ${bottom} L612 ${bottom} Z"
          fill="url(#damConcrete)" stroke="rgba(127,251,245,.22)"/>
        <path d="M634 ${top + 6} V${bottom} M662 ${top + 6} V${bottom} M690 ${top - 4} V${bottom}" stroke="rgba(217,255,255,.09)"/>
        <rect x="642" y="${top - 20}" width="40" height="14" rx="2" fill="rgba(6,32,42,.9)" stroke="rgba(127,251,245,.55)"/>
        <path d="M646 ${top - 13} H678" stroke="rgba(127,251,245,.55)"/>
        <rect x="602" y="${top - 10}" width="112" height="12" rx="2.5" fill="url(#damCrest)" stroke="#d9ffff" stroke-width="1"/>`;
    } else {
      const facets = `<path d="M706 ${top} L688 ${top} L824 ${bottom} L842 ${bottom} Z" fill="rgba(127,251,245,.05)"/>
        <path d="M688 ${top} L670 ${top} L806 ${bottom} L824 ${bottom} Z M670 ${top} L652 ${top} L788 ${bottom} L806 ${bottom} Z" fill="rgba(127,251,245,.035)"/>
        <path d="M688 ${top} L824 ${bottom} M670 ${top} L806 ${bottom} M652 ${top} L788 ${bottom}" stroke="rgba(127,251,245,.09)" stroke-width="1"/>`;
      let extra = '';
      if (info.kind === 'rockfill') {
        extra = `<path d="M612 ${top} L${baseL} ${bottom}" stroke="#d9f9ff" stroke-width="4"/>
          <path d="M612 ${top} L${baseL} ${bottom}" stroke="#7ffbf5" stroke-width="1.4"/>
          <path d="M660 ${top + 44} L${baseL + 156} ${bottom - 24} M700 ${top + 30} L${baseL + 196} ${bottom - 24}"
            stroke="rgba(217,255,255,.06)" stroke-width="1.2"/>
          <rect x="606" y="${top - 16}" width="20" height="8" rx="1.5" fill="rgba(217,255,255,.18)" stroke="rgba(217,255,255,.4)"/>`;
      } else {
        const core = info.core === 'center'
          ? `M648 ${top + 2} L668 ${top + 2} L690 ${bottom} L666 ${bottom} Z`
          : `M646 ${top + 2} L666 ${top + 2} L648 ${bottom} L620 ${bottom} Z`;
        extra = `<path d="${core}" fill="url(#damCore)" stroke="rgba(248,194,71,.3)" stroke-width="1"/>`;
      }
      bodyMarkup = `<path d="M612 ${top} L706 ${top} L842 ${bottom} L${baseL} ${bottom} Z" fill="url(#damBody)" stroke="rgba(127,251,245,.18)"/>
        ${facets}
        ${info.kind === 'earth' ? `<path d="M612 ${top} L${baseL} ${bottom} L${baseL + 14} ${bottom} L624 ${top} Z" fill="rgba(127,251,245,.07)"/>` : ''}
        <path d="M612 ${top} L${baseL} ${bottom}" stroke="#7ffbf5" stroke-width="2.2" filter="url(#damGlow)"/>
        ${extra}
        <rect x="602" y="${top - 10}" width="112" height="12" rx="2.5" fill="url(#damCrest)" stroke="#d9ffff" stroke-width="1"/>
        <path d="M710 ${top - 2} L842 ${bottom}" stroke="rgba(127,251,245,.42)" stroke-width="1.2"/>`;
    }

    return `<svg viewBox="0 0 960 480" role="img" aria-label="${r.name}坝体横剖面与特征水位示意">
      <defs>
        <linearGradient id="damBody" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stop-color="#2c6a78"/>
          <stop offset=".44" stop-color="#164a57"/>
          <stop offset="1" stop-color="#071f29"/>
        </linearGradient>
        <linearGradient id="damConcrete" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stop-color="#416d78"/>
          <stop offset=".5" stop-color="#23505c"/>
          <stop offset="1" stop-color="#0a2832"/>
        </linearGradient>
        <linearGradient id="damCrest" x1="0" y1="0" x2="1" y2="0">
          <stop offset="0" stop-color="#39b9c6"/>
          <stop offset=".5" stop-color="#bffcff"/>
          <stop offset="1" stop-color="#2b8fa0"/>
        </linearGradient>
        <linearGradient id="damCore" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stop-color="rgba(248,194,71,.5)"/>
          <stop offset="1" stop-color="rgba(120,78,16,.22)"/>
        </linearGradient>
        <linearGradient id="damWater" gradientUnits="userSpaceOnUse" x1="0" y1="${yc.toFixed(1)}" x2="0" y2="${bottom}">
          <stop offset="0" stop-color="#2bd8ef" stop-opacity=".42"/>
          <stop offset=".5" stop-color="#0d6f8b" stop-opacity=".24"/>
          <stop offset="1" stop-color="#042430" stop-opacity=".1"/>
        </linearGradient>
        <linearGradient id="waterHalo" gradientUnits="userSpaceOnUse" x1="0" y1="${(yc - 22).toFixed(1)}" x2="0" y2="${(yc + 34).toFixed(1)}">
          <stop offset="0" stop-color="#12f1e8" stop-opacity="0"/>
          <stop offset=".5" stop-color="#12f1e8" stop-opacity=".16"/>
          <stop offset="1" stop-color="#12f1e8" stop-opacity="0"/>
        </linearGradient>
        <filter id="damGlow" x="-40%" y="-40%" width="180%" height="180%">
          <feGaussianBlur stdDeviation="3.2" result="b"/>
          <feMerge><feMergeNode in="b"/><feMergeNode in="SourceGraphic"/></feMerge>
        </filter>
        <pattern id="damRock" width="9" height="9" patternUnits="userSpaceOnUse" patternTransform="rotate(35)">
          <line x1="0" y1="0" x2="0" y2="9" stroke="rgba(127,251,245,.18)" stroke-width="1"/>
        </pattern>
        <marker id="damArrowGold" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto">
          <path d="M0 0L10 5L0 10z" fill="#f8c247"/>
        </marker>
      </defs>

      <rect x="0" y="0" width="960" height="480" fill="rgba(3,28,38,.06)"/>
      ${grid}
      <line x1="80" y1="${top - 8}" x2="80" y2="${bottom + 8}" stroke="rgba(127,251,245,.22)"/>

      <!-- 库区水体 -->
      <rect x="80" y="${(yc - 24).toFixed(1)}" width="${(xc - 80).toFixed(1)}" height="60" fill="url(#waterHalo)"/>
      <path d="${surface} L${xc.toFixed(1)} ${bottom} L80 ${bottom} Z" fill="url(#damWater)"/>
      ${caustics}
      <path d="${surface}" fill="none" stroke="#12f1e8" stroke-width="2.2" filter="url(#damGlow)"/>
      <path d="${surface}" fill="none" stroke="rgba(217,255,255,.9)" stroke-width=".9"/>

      <!-- 坝体 -->
      ${bodyMarkup}

      <!-- 坝基 -->
      <rect x="80" y="${bottom}" width="860" height="16" fill="#041a22"/>
      <rect x="80" y="${bottom}" width="860" height="16" fill="url(#damRock)"/>
      <line x1="80" y1="${bottom}" x2="940" y2="${bottom}" stroke="rgba(127,251,245,.42)" stroke-width="1.2"/>

      <!-- 特征水位 -->
      <g>
        <line x1="80" y1="${yd.toFixed(1)}" x2="${(faceX(r.design) - 2).toFixed(1)}" y2="${yd.toFixed(1)}"
          stroke="#ff6b6f" stroke-width="1.1" stroke-dasharray="6 5" opacity=".8"/>
        <circle cx="578" cy="${yd.toFixed(1)}" r="3.2" fill="#ff6b6f"/>
        <text x="566" y="${(yd - 8).toFixed(1)}" text-anchor="end" font-size="12" fill="#ff9a9d">设计洪水位
          <tspan fill="#ff6b6f" font-weight="700" font-size="13"> ${r.design.toFixed(2)} m</tspan>
        </text>
      </g>
      <g>
        <line x1="80" y1="${yf.toFixed(1)}" x2="${(faceX(r.flood) - 2).toFixed(1)}" y2="${yf.toFixed(1)}"
          stroke="#f8c247" stroke-width="1.1" stroke-dasharray="6 5" opacity=".8"/>
        <circle cx="578" cy="${yf.toFixed(1)}" r="3.2" fill="#f8c247"/>
        <text x="566" y="${(yf - 8).toFixed(1)}" text-anchor="end" font-size="12" fill="#ffdf8a">汛限水位
          <tspan fill="#f8c247" font-weight="700" font-size="13"> ${r.flood.toFixed(2)} m</tspan>
        </text>
      </g>

      <!-- 当前水位与当前库容 -->
      <circle cx="92" cy="${yc.toFixed(1)}" r="4.2" fill="#12f1e8" stroke="#d9ffff" stroke-width="1"/>
      <line x1="92" y1="${(yc + 4).toFixed(1)}" x2="92" y2="${cardY.toFixed(1)}" stroke="rgba(18,241,232,.7)" stroke-width="1.2"/>
      <g>
        <rect x="92" y="${cardY.toFixed(1)}" width="286" height="52" rx="5"
          fill="rgba(3,26,36,.86)" stroke="rgba(18,241,232,.42)"/>
        <circle cx="108" cy="${(cardY + 18).toFixed(1)}" r="3.4" fill="#12f1e8"/>
        <text x="118" y="${(cardY + 22).toFixed(1)}" fill="#b3e3eb" font-size="12">当前水位</text>
        <text x="178" y="${(cardY + 23).toFixed(1)}" fill="#7ffbf5" font-size="20" font-weight="700" font-family="Bahnschrift, Microsoft YaHei">${r.level.toFixed(2)}</text>
        <text x="234" y="${(cardY + 22).toFixed(1)}" fill="#b3e3eb" font-size="12">m</text>
        <text x="250" y="${(cardY + 22).toFixed(1)}" fill="${deltaColor}" font-size="12">${deltaText}</text>
        <text x="108" y="${(cardY + 42).toFixed(1)}" fill="#8fb8c6" font-size="12">当前蓄水量 ${r.storage.toLocaleString()} 万m³</text>
      </g>

      <!-- 下泄与方位 -->
      <g>
        <circle cx="${toeX}" cy="352" r="4" fill="#04222e" stroke="#f8c247" stroke-width="1.2"/>
        <path d="M${toeX + 6} 352 H${toeX + 46}" stroke="#f8c247" stroke-width="1.5" stroke-dasharray="5 4" marker-end="url(#damArrowGold)"/>
        <text x="${toeX + 8}" y="342" fill="#f8c247" font-size="12">下泄 ${r.out} m³/s</text>
      </g>
      <text x="96" y="374" fill="rgba(179,227,235,.6)" font-size="11">上游库区</text>
      <text x="864" y="374" fill="rgba(179,227,235,.6)" font-size="11" text-anchor="end">下游</text>

      <text x="80" y="52" fill="rgba(120,169,187,.65)" font-size="11">高程 m</text>
      <text x="720" y="62" fill="#8fb8c6" font-size="11">坝顶 ${crest.toFixed(2)} m</text>
      <text x="908" y="436" text-anchor="end" fill="#d9f9ff" font-size="13" font-weight="600">${info.label}</text>
      <line x1="812" y1="432" x2="826" y2="432" stroke="rgba(127,251,245,.7)" stroke-width="1.4"/>
      <text x="80" y="464" fill="#638b9c" font-size="11">竖向比例已放大，不作为施工图</text>
    </svg>`;
  }

  function videoTile(title, icon = 'i-video') {
    return `<div class="video-tile">
      <svg><use href="#${icon}"/></svg>
      <div><b>${title}</b><span>在线 · 主码流 · 14:20</span></div>
      <em>LIVE</em>
    </div>`;
  }

  /* 预报时刻取当前选中任务的起报时间；未选任务时全过程都是实测。 */
  function parseTaskStart(start) {
    const m = String(start || '').match(/(\d+)-(\d+)\s+(\d+):(\d+)/);
    if (!m) return new Date(2026, 10, 15, 8, 0, 0);
    return new Date(2026, Number(m[1]) - 1, Number(m[2]), Number(m[3]), Number(m[4]), 0);
  }

  function tagForecast(rows) {
    const task = dispatchTask();
    if (!task) {
      rows.forEach(d => { d.forecast = false; d.forecastAt = ''; });
      return rows[rows.length - 1];
    }
    const at = parseTaskStart(task.scn.start);
    rows.forEach(d => {
      d.forecast = d.dt.getTime() > at.getTime();
      d.forecastAt = task.scn.start;
    });
    return rows.find(d => d.dt.getTime() >= at.getTime()) || rows[rows.length - 1];
  }

  /* 水库过程数据：生成 11-01 至 11-16 14:00 的逐小时雨量、水位、库容与出入库过程 */
  function reservoirSeries(r) {
    const seed = [...r.id].reduce((a, c) => a + c.charCodeAt(0), 0);
    const start = new Date(2026, 10, 1, 0, 0, 0);
    const end = new Date(2026, 10, 16, 14, 0, 0);
    const riseFrom = new Date(2026, 10, 13, 0, 0, 0).getTime();
    const total = Math.round((end - start) / 3600000);
    const lowLevel = r.level - 0.92;
    const rows = [];
    for (let i = 0; i <= total; i++) {
      const dt = new Date(start.getTime() + i * 3600000);
      const h = dt.getHours(), day = dt.getDate();
      let rain = 0;
      if (day === 14 && h >= 13 && h <= 21) rain = 2.6 + Math.sin((h - 13) / 1.9 + seed) * 1.8;
      else if (day === 15 && h >= 3 && h <= 16) rain = 3.2 + Math.cos((h - 3) / 1.7 + seed) * 1.7;
      else if (day === 16 && h >= 1 && h <= 7) rain = 1.1 + Math.sin(h * 1.3 + seed) * 0.6;
      rain = Math.max(0, +rain.toFixed(1));
      const rise = Math.max(0, Math.min(1, (dt.getTime() - riseFrom) / (end.getTime() - riseFrom)));
      const level = lowLevel + 0.92 * Math.pow(rise, 1.35) + Math.sin(i / 5.5 + seed) * 0.03;
      const storage = Math.round(r.storage * (0.74 + 0.26 * Math.pow(Math.max(0, level - lowLevel) / 0.92, 0.75)));
      const inflow = Math.max(0, Math.round(r.inflow * (0.55 + 0.45 * Math.sin(i / 7 + seed)) + (rain > 0 ? rain * 5.5 : 0)));
      const out = Math.max(0, Math.round(r.out * (0.62 + 0.42 * Math.cos(i / 9 + seed))));
      rows.push({
        dt,
        m: dt.getMonth() + 1,
        dd: String(day).padStart(2, '0'),
        hh: `${String(h).padStart(2, '0')}:00`,
        mmdd: `${dt.getMonth() + 1}-${String(day).padStart(2, '0')}`,
        dtText: `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, '0')}-${String(day).padStart(2, '0')} ${String(h).padStart(2, '0')}:00:00`,
        rain, level: +level.toFixed(2), storage, inflow, out
      });
    }
    const origin = tagForecast(rows);
    const dLevel = r.level - origin.level;
    const dStore = r.storage - origin.storage;
    const dIn = r.inflow - origin.inflow;
    const dOut = r.out - origin.out;
    rows.forEach(d => {
      if (d.dt.getTime() < origin.dt.getTime()) return;
      d.level = +(d.level + dLevel).toFixed(2);
      d.storage = Math.max(0, Math.round(d.storage + dStore));
      d.inflow = Math.max(0, Math.round(d.inflow + dIn));
      d.out = Math.max(0, Math.round(d.out + dOut));
      d.vsLevel = +(d.level - r.level).toFixed(2);
    });
    origin.forecast = false;
    origin.vsLevel = 0;
    return rows;
  }

  /* 按日期范围与采样间隔取过程数据，保留区间末点 */
  function resRowsFilter(series, state) {
    const from = new Date(`${state.from}T00:00:00`);
    const to = new Date(`${state.to}T23:59:59`);
    const inRange = series.filter(d => d.dt >= from && d.dt <= to);
    if (!inRange.length) return [series[series.length - 1]];
    const step = Math.max(1, Number(state.step) || 3);
    const rows = inRange.filter((_, i) => i % step === 0);
    const last = inRange[inRange.length - 1];
    if (rows[rows.length - 1] !== last) rows.push(last);
    return rows;
  }

  /* 站点过程数据：按站点实际接入的监测项生成，未接入项为空 */
  function stationProcess(o) {
    const seed = [...o.id].reduce((a, c) => a + c.charCodeAt(0), 0);
    const items = o.items || ['level'];
    const hasLevel = items.includes('level');
    const hasFlow = items.includes('flow');
    const hasRain = items.includes('rain');
    const start = new Date(2026, 10, 1, 0, 0, 0);
    const end = new Date(2026, 10, 16, 14, 0, 0);
    const riseFrom = new Date(2026, 10, 13, 0, 0, 0).getTime();
    const total = Math.round((end - start) / 3600000);
    const levelNow = Number.isFinite(o.level) ? o.level : 3.12;
    const flowNow = hasFlow ? (Number(o.flow) || 0) : null;
    const rows = [];
    for (let i = 0; i <= total; i++) {
      const dt = new Date(start.getTime() + i * 3600000);
      const h = dt.getHours(), day = dt.getDate();
      const rise = Math.max(0, Math.min(1, (dt.getTime() - riseFrom) / (end.getTime() - riseFrom)));
      let rain = 0;
      if (hasRain) {
        if (day === 14 && h >= 13 && h <= 21) rain = 2.4 + Math.sin((h - 13) / 1.9 + seed) * 1.7;
        else if (day === 15 && h >= 3 && h <= 16) rain = 3.0 + Math.cos((h - 3) / 1.7 + seed) * 1.5;
        else if (day === 16 && h >= 1 && h <= 7) rain = 1.0 + Math.sin(h * 1.3 + seed) * 0.5;
        rain = Math.max(0, +rain.toFixed(1));
      }
      const level = levelNow - 0.52 + 0.52 * Math.pow(rise, 1.3) + Math.sin(i / 6.4 + seed) * 0.025;
      const flow = flowNow == null ? null : flowNow * (0.62 + 0.42 * Math.pow(rise, 1.45)) + Math.sin(i / 7.2 + seed) * flowNow * 0.06;
      rows.push({
        dt,
        m: dt.getMonth() + 1,
        dd: String(day).padStart(2, '0'),
        hh: `${String(h).padStart(2, '0')}:00`,
        mmdd: `${dt.getMonth() + 1}-${String(day).padStart(2, '0')}`,
        dtText: `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, '0')}-${String(day).padStart(2, '0')} ${String(h).padStart(2, '0')}:00:00`,
        level: hasLevel ? +level.toFixed(2) : null,
        flow: flow == null ? null : +flow.toFixed(1),
        rain,
        state: '正常'
      });
    }
    const origin = tagForecast(rows);
    if (hasLevel) {
      const dLevel = levelNow - origin.level;
      rows.forEach(d => {
        if (d.dt.getTime() < origin.dt.getTime() || d.level == null) return;
        d.level = +(d.level + dLevel).toFixed(2);
        d.vsLevel = +(d.level - levelNow).toFixed(2);
      });
    }
    if (flowNow != null) {
      const dFlow = flowNow - origin.flow;
      rows.forEach(d => {
        if (d.dt.getTime() < origin.dt.getTime() || d.flow == null) return;
        d.flow = +(d.flow + dFlow).toFixed(1);
        d.vsFlow = +(d.flow - flowNow).toFixed(1);
      });
    }
    let rainAfter = 0;
    rows.forEach(d => {
      if (!d.forecast) { d.rainAfter = null; return; }
      rainAfter += d.rain;
      d.rainAfter = +rainAfter.toFixed(1);
    });
    origin.forecast = false;
    origin.vsLevel = hasLevel ? 0 : null;
    origin.vsFlow = flowNow != null ? 0 : null;
    origin.rainAfter = null;
    return rows;
  }

  function phaseCell(d) {
    return d.forecast
      ? '<td class="tag-forecast">预报</td>'
      : '<td class="tag-actual">实测</td>';
  }

  function afterOnly(d, text) {
    return d.forecast ? text : '<span class="is-na">—</span>';
  }

  function stTableHtml(rows, mode) {
    const showForecast = rows.some(d => d.forecast);
    if (mode === 'all') {
      let acc = 0;
      const hasLevel = rows.some(d => d.level != null);
      const hasFlow = rows.some(d => d.flow != null);
      const body = rows.map(d => {
        acc += d.rain || 0;
        return `<tr class="${d.forecast ? 'is-forecast' : 'is-actual'}">
          <td class="t">${d.dd}日 ${d.hh}</td>
          <td class="c-rain">${Number(d.rain || 0).toFixed(1)}</td>
          <td class="c-cap">${acc.toFixed(1)}</td>
          ${hasLevel ? `<td class="c-level">${d.level == null ? '—' : d.level.toFixed(2)}</td>` : ''}
          ${hasFlow ? `<td class="c-out">${d.flow == null ? '—' : d.flow.toFixed(1)}</td>` : ''}
          ${showForecast ? phaseCell(d) : ''}
        </tr>`;
      }).join('');
      return `<table class="res-table">
        <thead><tr><th>时间</th><th>时段降雨量<small>(mm)</small></th><th>累计降雨量<small>(mm)</small></th>${hasLevel ? '<th>水位<small>(m)</small></th>' : ''}${hasFlow ? '<th>流量<small>(m³/s)</small></th>' : ''}${showForecast ? '<th>数据性质</th>' : ''}</tr></thead>
        <tbody>${body}</tbody></table>`;
    }
    if (mode === 'rain') {
      let acc = 0;
      const body = rows.map(d => {
        acc += d.rain;
        return `<tr class="${d.forecast ? 'is-forecast' : 'is-actual'}">
          <td class="t">${d.dd}日 ${d.hh}</td>
          <td class="c-rain">${d.rain.toFixed(1)}</td>
          <td class="c-cap">${acc.toFixed(1)}</td>
          ${showForecast ? phaseCell(d) : ''}
          ${showForecast ? `<td class="c-after">${afterOnly(d, `${(d.rainAfter ?? d.rain).toFixed(1)} mm`)}</td>` : ''}
        </tr>`;
      }).join('');
      return `<table class="res-table">
        <thead><tr><th>时间</th><th>时段降雨量<small>(mm)</small></th><th>累计降雨量<small>(mm)</small></th>${showForecast ? '<th>数据性质</th><th>起报后累计<small>预报后生成</small></th>' : ''}</tr></thead>
        <tbody>${body}</tbody></table>`;
    }
    const isFlow = mode === 'flow';
    const body = rows.map(d => {
      const value = isFlow
        ? (d.flow == null ? '—' : d.flow.toFixed(1))
        : (d.level == null ? '—' : d.level.toFixed(2));
      const delta = isFlow ? d.vsFlow : d.vsLevel;
      const deltaText = delta == null ? '—' : `${delta > 0 ? '+' : ''}${isFlow ? delta.toFixed(1) : delta.toFixed(2)}`;
      return `<tr class="${d.forecast ? 'is-forecast' : 'is-actual'}">
        <td class="t">${d.dd}日 ${d.hh}</td>
        ${isFlow ? `<td class="c-out">${value}</td>` : `<td class="c-level">${value}</td>`}
        ${showForecast ? phaseCell(d) : ''}
        ${showForecast ? `<td class="c-after">${afterOnly(d, deltaText)}</td>` : ''}
      </tr>`;
    }).join('');
    return `<table class="res-table">
      <thead><tr>
        <th>时间</th>
        <th>${isFlow ? '流量<small>(m³/s)</small>' : '水位<small>(m)</small>'}</th>
        ${showForecast ? '<th>数据性质</th><th>较起报<small>预报后生成</small></th>' : ''}
      </tr></thead>
      <tbody>${body}</tbody>
    </table>`;
  }

  function resTableHtml(rows) {
    const showForecast = rows.some(d => d.forecast);
    const body = rows.map(d => `
      <tr class="${d.forecast ? 'is-forecast' : 'is-actual'}">
        <td class="t">${d.dd}日 ${d.hh}</td>
        <td class="c-rain">${d.rain.toFixed(1)}</td>
        <td class="c-level">${d.level.toFixed(2)}</td>
        <td class="c-cap">${d.storage.toLocaleString()}</td>
        <td class="c-out">${d.out.toFixed(1)}</td>
        <td class="c-in">${d.inflow.toFixed(1)}</td>
        ${showForecast ? phaseCell(d) : ''}
        ${showForecast ? `<td class="c-after">${afterOnly(d, `${d.vsLevel > 0 ? '+' : ''}${Number(d.vsLevel || 0).toFixed(2)} m`)}</td>` : ''}
      </tr>`).join('');
    return `<table class="res-table">
      <thead><tr>
        <th>时间</th><th>面雨量<small>(mm)</small></th><th>水位<small>(m)</small></th>
        <th>库容<small>(万m³)</small></th><th>出库流量<small>(m³/s)</small></th><th>入库流量<small>(m³/s)</small></th>
        ${showForecast ? '<th>数据性质</th><th>较起报水位<small>预报后生成</small></th>' : ''}
      </tr></thead>
      <tbody>${body}</tbody>
    </table>`;
  }

  function downloadCsv(filename, content) {
    const blob = new Blob(['\ufeff' + content], { type: 'text/csv;charset=utf-8' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 0);
  }

  function resCsv(r, rows) {
    const head = ['时间', '面雨量(mm)', '水位(m)', '库容(万m³)', '出库流量(m³/s)', '入库流量(m³/s)'];
    return [head.join(','), ...rows.map(d => [
      d.dtText, d.rain.toFixed(1), d.level.toFixed(2), d.storage, d.out.toFixed(1), d.inflow.toFixed(1)
    ].join(','))].join('\r\n');
  }

  function resVideoScene() {
    return `<svg class="rv-scene" viewBox="0 0 960 470" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
      <defs>
        <linearGradient id="rvSky" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stop-color="#0a2b42"/><stop offset="1" stop-color="#124a63"/>
        </linearGradient>
        <linearGradient id="rvWater" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stop-color="#1d6d8d"/><stop offset="1" stop-color="#0a3348"/>
        </linearGradient>
      </defs>
      <rect width="960" height="470" fill="url(#rvSky)"/>
      <path d="M0 300 L120 210 L230 292 L340 200 L470 300 L620 214 L760 300 L880 236 L960 300 Z" fill="#0b2f42" opacity=".9"/>
      <rect y="298" width="960" height="172" fill="url(#rvWater)"/>
      <path d="M330 300 L420 208 H548 L640 300 Z" fill="#14435a" stroke="rgba(127,251,245,.6)" stroke-width="2"/>
      <rect x="418" y="204" width="132" height="8" rx="2" fill="#2f8fa8"/>
      <path d="M420 208 L330 300 M548 208 L640 300" stroke="rgba(127,251,245,.45)" stroke-width="1.4" stroke-dasharray="7 5"/>
      <g stroke="rgba(127,251,245,.32)" stroke-width="1.2" fill="none">
        <path d="M0 340 q60 -10 120 0 t120 0 t120 0 t120 0 t120 0 t120 0 t120 0"/>
        <path d="M0 384 q60 -10 120 0 t120 0 t120 0 t120 0 t120 0 t120 0 t120 0"/>
        <path d="M0 428 q60 -10 120 0 t120 0 t120 0 t120 0 t120 0 t120 0 t120 0"/>
      </g>
    </svg>`;
  }

  function openReservoirDetail(o, r) {
    const delta = r.level - r.flood;
    const base = Math.max(0, Math.min(r.level, r.flood) - 8);
    const crest = Math.max(r.design + 0.6, r.level + 1.2);
    const row = (k, v, cls = '') => `<div><span>${k}</span><b class="${cls}">${v}</b></div>`;
    const group = (title, rows) => `<section class="dam-data-group"><h4>${title}</h4>${rows.join('')}</section>`;

    const series = reservoirSeries(r);
    const d0 = series[0].dt, d1 = series[series.length - 1].dt;
    const iso = d => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
    const from = new Date(d1); from.setDate(from.getDate() - 2);
    const state = { from: iso(from), to: iso(d1), step: 3, view: 'chart' };

    const code = { siminghu: 'SK-SMX', lianghui: 'SK-LH', shuangxikou: 'SK-SXK', lubu: 'SK-LB' }[r.id] || 'SK-YY';
    const now = new Date();
    const p2 = n => String(n).padStart(2, '0');
    const liveTime = `${now.getFullYear()}-${p2(now.getMonth() + 1)}-${p2(now.getDate())} ${p2(now.getHours())}:${p2(now.getMinutes())}:${p2(now.getSeconds())}`;
    const cams = [
      { name: '坝顶全景', state: 'on', text: '在线', ptz: '方位 0.0° · 俯仰 0.0° · 变倍 1.0x' },
      { name: '溢洪道', state: 'on', text: '在线', ptz: '方位 12.0° · 俯仰 -4.0° · 变倍 1.0x' },
      { name: '上游库区', state: 'on', text: '在线', ptz: '方位 36.0° · 俯仰 2.0° · 变倍 2.0x' },
      { name: '下游河道', state: 'on', text: '在线', ptz: '方位 198.0° · 俯仰 -6.0° · 变倍 1.5x' },
      { name: '启闭机房', state: 'weak', text: '信号弱', ptz: '方位 88.0° · 俯仰 1.0° · 变倍 1.0x' },
      { name: '水位尺', state: 'off', text: '离线', ptz: '—' }
    ];

    // 与水文站弹窗统一：类型与状态不进标题栏，超汛限由库水位卡表达，不再重复状态标签
    $('#objSub').textContent = '';
    const last24 = series[series.length - 25];
    const dStore = r.storage - (last24 ? last24.storage : r.storage);
    const storeTrend = dStore === 0 ? '<b class="trend is-flat">较昨日持平</b>'
      : (dStore > 0 ? `<b class="trend is-up">较昨日 +${dStore} 万m³ ▲</b>` : `<b class="trend is-down">较昨日 ${dStore} 万m³ ▼</b>`);
    // 雨量卡补充最大小时雨强，比数据来源更有研判价值
    const maxRain = Math.max(...series.slice(-24).map(d => d.rain));
    $('#objBody').innerHTML = `
      <div class="obj-head-line">
        <span class="type">水库站</span>
        <span class="time">站码 ${code} · 最近更新 ${liveTime}</span>
      </div>
      <div class="obj-kv reservoir-kpis">
        <div class="kv"><span class="k">库水位</span><div class="v">${r.level.toFixed(2)}<small> m</small></div><span class="kv-sub">${delta >= 0 ? `<b class="st-tag is-guar">超汛限 +${delta.toFixed(2)} m</b>` : `<b class="st-tag is-safe">距汛限 ${delta.toFixed(2)} m</b>`}</span></div>
        <div class="kv"><span class="k">蓄水量</span><div class="v">${r.storage.toLocaleString()}<small> 万m³</small></div><span class="kv-sub">${storeTrend}</span></div>
        <div class="kv"><span class="k">库区面雨量</span><div class="v">${r.rain.toFixed(1)}<small> mm</small></div><span class="kv-sub">最大 1 小时雨强 <b class="trend is-up">${maxRain.toFixed(1)} mm</b></span></div>
        <div class="kv"><span class="k">出库流量</span><div class="v">${r.out}<small> m³/s</small></div><span class="kv-sub">入库 ${r.inflow} m³/s</span></div>
      </div>
      <div class="dam-tabs" role="tablist" aria-label="水库数据视图">
        <button role="tab" aria-selected="false" data-dam-tab="hydro">降雨-水位-出入库</button>
        <button role="tab" aria-selected="false" data-dam-tab="capacity">库容曲线</button>
        <button role="tab" aria-selected="true" class="is-on" data-dam-tab="profile">坝体剖面</button>
        <button role="tab" aria-selected="false" data-dam-tab="video">视频监控</button>
      </div>
      <section class="dam-panel" data-dam-panel="profile">
        <div class="dam-profile-layout">
          <div class="dam-profile-canvas">${damSectionSvg(r)}</div>
          <aside class="dam-data-column">
            ${group('坝体特征（示意）', [
              row('坝顶高程', `${crest.toFixed(2)} m`),
              row('坝基高程', `${base.toFixed(2)} m`),
              row('最大坝高', `${(crest - base).toFixed(2)} m`),
              row('坝型', damInfo(r).label)
            ])}
            ${group('特征水位与可纳雨量', [
              row('汛限水位', `${r.flood.toFixed(2)} m`, 'is-gold'),
              row('设计洪水位', `${r.design.toFixed(2)} m`),
              row('超汛限可纳雨量', `${r.rainFlood} mm`),
              row('超设计可纳雨量', `${r.rainDesign} mm`)
            ])}
          </aside>
        </div>
      </section>
      <section class="dam-panel" data-dam-panel="hydro" hidden>
        <div class="res-toolbar">
          <div class="rt-dates">
            <input type="date" id="resFrom" value="${state.from}" min="${iso(d0)}" max="${iso(d1)}" aria-label="起始日期">
            <span>至</span>
            <input type="date" id="resTo" value="${state.to}" min="${iso(d0)}" max="${iso(d1)}" aria-label="结束日期">
          </div>
          <div class="seg" role="group" aria-label="日期快捷">
            <button data-res-shift="-1">前一天</button>
            <button data-res-all>全部</button>
            <button data-res-shift="1">后一天</button>
          </div>
          <select class="sel" id="resStep" aria-label="数据间隔">
            <option value="1">1 小时</option>
            <option value="3" selected>3 小时</option>
            <option value="6">6 小时</option>
            <option value="24">1 天</option>
          </select>
          <div class="rt-right">
            <div class="seg" role="group" aria-label="视图切换">
              <button data-res-view="chart" class="is-on">图</button>
              <button data-res-view="table">表</button>
            </div>
            <button class="btn btn-sm" id="resExport">导出</button>
          </div>
        </div>
        <div class="res-chart-wrap" id="resChartWrap"><div class="dam-chart-lg" id="resChart"></div></div>
        <div class="res-table-wrap" id="resTableWrap" hidden></div>
      </section>
      <section class="dam-panel" data-dam-panel="capacity" hidden>
        <div class="split-title">水位—库容曲线<span class="line"></span><span class="link">当前水位 ${r.level.toFixed(2)} m · 库容 ${r.storage.toLocaleString()} 万m³</span></div>
        <div class="curve-box dam-chart-lg" id="objCapCurve"></div>
      </section>
      <section class="dam-panel dam-video-panel" data-dam-panel="video" hidden>
        <div class="res-video">
          <div class="rv-stage" id="rvStage">
            ${resVideoScene()}
            <div class="rv-top">
              <span class="rv-name" id="rvName">坝顶全景<small>1080P · 4Mbps</small></span>
              <span class="rv-live"><i></i>LIVE ${liveTime}</span>
            </div>
            <div class="rv-off"><b>信号中断</b><span>设备离线，请切换其他通道或检查供电</span></div>
            <div class="rv-bottom">
              <span>${o.name}<small>${code}</small></span>
              <span id="rvPtz">云台 方位 0.0° · 俯仰 0.0° · 变倍 1.0x</span>
            </div>
          </div>
          <aside class="rv-list">
            <h4>摄像机列表<span>${cams.length} 路</span></h4>
            ${cams.map((c, i) => `<button class="rv-item ${i === 0 ? 'is-on' : ''} is-${c.state}" data-cam="${c.name}" data-state="${c.state}" data-ptz="${c.ptz}">
              <i class="dot"></i><span>${c.name}</span><em>${c.text}</em>
            </button>`).join('')}
          </aside>
        </div>
      </section>`;

    openDialog($('#objDialog'));

    const hydroPanel = $('[data-dam-panel="hydro"]', $('#objBody'));
    const visible = () => !hydroPanel.hidden;
    const rowsNow = () => resRowsFilter(series, state);
    const renderHydro = () => {
      const rows = rowsNow();
      $('#resChartWrap').hidden = state.view !== 'chart';
      $('#resTableWrap').hidden = state.view !== 'table';
      if (state.view === 'chart') Charts.reservoirChart($('#resChart'), rows, r);
      else $('#resTableWrap').innerHTML = resTableHtml(rows);
    };
    const syncToolbar = () => {
      $('#resFrom').value = state.from;
      $('#resTo').value = state.to;
      $('#resStep').value = String(state.step);
      $$('[data-res-view]', $('#objBody')).forEach(b => b.classList.toggle('is-on', b.dataset.resView === state.view));
    };

    $('#resFrom').addEventListener('change', e => {
      if (!e.target.value) return;
      state.from = e.target.value;
      if (state.from > state.to) state.to = state.from;
      syncToolbar();
      if (visible()) renderHydro();
    });
    $('#resTo').addEventListener('change', e => {
      if (!e.target.value) return;
      state.to = e.target.value;
      if (state.to < state.from) state.from = state.to;
      syncToolbar();
      if (visible()) renderHydro();
    });
    $$('[data-res-shift]', $('#objBody')).forEach(b => b.addEventListener('click', () => {
      const n = Number(b.dataset.resShift);
      const f = new Date(`${state.from}T00:00:00`); f.setDate(f.getDate() + n);
      const t = new Date(`${state.to}T00:00:00`); t.setDate(t.getDate() + n);
      if (iso(t) < iso(d0) || iso(f) > iso(d1)) return;
      state.from = iso(f) < iso(d0) ? iso(d0) : iso(f);
      state.to = iso(t) > iso(d1) ? iso(d1) : iso(t);
      syncToolbar();
      if (visible()) renderHydro();
    }));
    $('[data-res-all]', $('#objBody')).addEventListener('click', () => {
      state.from = iso(d0);
      state.to = iso(d1);
      syncToolbar();
      if (visible()) renderHydro();
    });
    $('#resStep').addEventListener('change', e => {
      state.step = Number(e.target.value);
      if (visible()) renderHydro();
    });
    $$('[data-res-view]', $('#objBody')).forEach(b => b.addEventListener('click', () => {
      state.view = b.dataset.resView;
      syncToolbar();
      if (visible()) renderHydro();
    }));
    $('#resExport').addEventListener('click', () => {
      downloadCsv(`${r.name}-降雨水位出入库-${state.from}_${state.to}.csv`, resCsv(r, rowsNow()));
      toast('已导出当前时段数据');
    });

    $$('.rv-item', $('#objBody')).forEach(btn => btn.addEventListener('click', () => {
      $$('.rv-item', $('#objBody')).forEach(b => b.classList.toggle('is-on', b === btn));
      $('#rvStage').classList.toggle('is-off', btn.dataset.state === 'off');
      $('#rvName').innerHTML = `${btn.dataset.cam}<small>1080P · 4Mbps</small>`;
      $('#rvPtz').textContent = btn.dataset.state === 'off' ? '云台 —' : `云台 ${btn.dataset.ptz}`;
    }));

    const draw = tab => {
      if (tab === 'hydro') renderHydro();
      if (tab === 'capacity') Charts.capacityCurve($('#objCapCurve'), r);
    };
    $$('[data-dam-tab]', $('#objBody')).forEach(btn => btn.addEventListener('click', () => {
      const tab = btn.dataset.damTab;
      $$('[data-dam-tab]', $('#objBody')).forEach(b => {
        const on = b === btn;
        b.classList.toggle('is-on', on);
        b.setAttribute('aria-selected', String(on));
      });
      $$('[data-dam-panel]', $('#objBody')).forEach(p => { p.hidden = p.dataset.damPanel !== tab; });
      draw(tab);
    }));
  }

  /* 水文站详情：按接入的监测项、关联断面与视频动态生成页签 */
  function openStationDetail(o, sec) {
    const items = o.items && o.items.length ? o.items : ['level'];
    const tabs = [];
    /* 水文站可能同时有水位、流量、雨量多类型数据，过程类页签统一为「过程数据」，内部按测项切换 */
    if (items.length) tabs.push({ id: 'proc', label: '过程数据' });
    const secList = o.section ? D.sections.filter(s => s.id === o.section) : [];
    if (secList.length) tabs.push({ id: 'section', label: '关联断面' });
    if (o.videos && o.videos.length) tabs.push({ id: 'video', label: '关联视频' });

    const series = stationProcess(o);
    const isPureRain = o.type === 'rain' || (items.length === 1 && items[0] === 'rain');
    const hasCombo = items.includes('rain') && (items.includes('level') || items.includes('flow'));
    const procKeys = hasCombo ? ['all', ...items] : items;
    const procName = { all: '全部', level: '水位', flow: '流量', rain: '雨量' };
    const d0 = series[0].dt, d1 = series[series.length - 1].dt;
    const iso = d => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
    const from = new Date(d1); from.setDate(from.getDate() - (isPureRain ? 1 : 2));
    const state = { from: iso(from), to: iso(d1), step: isPureRain ? 1 : 3, view: 'chart', tab: tabs[0].id, proc: procKeys[0], range: isPureRain ? '24h' : 'custom' };
    const code = o.code || '—';
    const thSec = sec || secList[0] || null;
    const p2 = n => String(n).padStart(2, '0');
    const now = new Date();
    const liveTime = `${now.getFullYear()}-${p2(now.getMonth() + 1)}-${p2(now.getDate())} ${p2(now.getHours())}:${p2(now.getMinutes())}:${p2(now.getSeconds())}`;

    // 水位预警状态：优先按关联断面阈值判定
    const lvlState = v => {
      const g = thSec ? thSec.guar : null, w = thSec ? thSec.warn : null;
      if (g != null && v >= g) return { t: '超保证', c: 'is-guar' };
      if (w != null && v >= w) return { t: '超警戒', c: 'is-warn' };
      return { t: '正常', c: 'is-safe' };
    };
    const card = (k, v, u, sub, small) => `<div class="kv"><span class="k">${k}</span><div class="v"${small ? ' style="font-size:15px"' : ''}>${v}${u ? `<small> ${u}</small>` : ''}</div><span class="kv-sub">${sub}</span></div>`;
    /* 监测值提炼：实测值 + 预警状态；时段最高水位独立成卡，趋势随实测卡展示 */
    const win = series.slice(-25); // 统计窗口：最近 24 小时
    const winMax = key => Math.max(...win.map(r => r[key]).filter(Number.isFinite));
    const trendOf = key => {
      const now = Number.isFinite(o[key]) ? o[key] : win[win.length - 1][key];
      const base = win[0][key];
      const diff = now - base;
      if (!Number.isFinite(diff) || Math.abs(diff) < 0.005) return { text: '较昨日持平', cls: 'flat' };
      return diff > 0
        ? { text: `较昨日 +${key === 'flow' ? diff.toFixed(0) : diff.toFixed(2)} ▲`, cls: 'up' }
        : { text: `较昨日 ${key === 'flow' ? diff.toFixed(0) : diff.toFixed(2)} ▼`, cls: 'down' };
    };
    const kpis = [];
    if (items.includes('level')) {
      const t = trendOf('level');
      const st = lvlState(o.level);
      kpis.push(card('实测水位', o.level.toFixed(2), 'm', `<b class="st-tag ${st.c}">${st.t}</b> · <b class="trend is-${t.cls}">${t.text}</b>`));
      kpis.push(card('时段最高水位', winMax('level').toFixed(2), 'm', '近 24 小时内出现'));
    }
    if (items.includes('flow')) {
      const t = trendOf('flow');
      const fs = o.flowStatus ? `<b class="st-tag is-guar">${o.flowStatus}</b> · ` : '';
      kpis.push(card('实测流量', o.flow, 'm³/s', `${fs}<b class="trend is-${t.cls}">${t.text}</b>`));
    }
    if (isPureRain) {
      const actualWin = series.filter(r => !r.forecast).slice(-24);
      const latest1h = actualWin.length ? actualWin[actualWin.length - 1].rain : 0;
      const sumRain = actualWin.reduce((s, r) => s + (r.rain || 0), 0);
      const maxRow = actualWin.reduce((a, r) => (r.rain > a.rain ? r : a), actualWin[0] || { rain: 0, dtText: '—' });
      kpis.push(card('近1小时雨量', latest1h.toFixed(1), 'mm', '最新实测时段'));
      kpis.push(card('累计雨量', sumRain.toFixed(1), 'mm', '近 24 小时实测累计'));
      kpis.push(card('最大1小时雨量', maxRow.rain.toFixed(1), 'mm', '近 24 小时峰值'));
      kpis.push(card('最大1小时雨量出现时间', maxRow.dtText.slice(0, 16), '', '实测极值时刻', true));
    } else if (items.includes('rain')) {
      kpis.push(card(items.length > 1 ? '面雨量' : '时段雨量', o.rain.toFixed(1), 'mm', `${o.rainWindow || '近 24 小时'}累计`));
    }

    // 关联断面沿用横断面剖面：卡片头部只留断面与河道信息，数值与状态直接标注在剖面图内
    const fcTask = dispatchTask();
    const secCards = secList.map(s => {
      const peak = fcTask ? s.peak + (fcTask.scn.peakAdj || 0) : null;
      return `<article class="sec-card">
        <header class="sec-card-head">
          <b class="nm">${s.name}</b>
          <span class="rv">${s.river || ''}${s.chainage ? ` · ${s.chainage}` : ''}</span>
        </header>
        <div class="sec-card-chart">${sectionProfile(s, peak != null ? { lv: peak } : null, fcTask, { annotate: true })}</div>
        <div class="sec-card-actions">
          <button class="btn btn-sm" data-st-sec-locate="${s.id}">定位断面</button>
        </div>
      </article>`;
    }).join('');

    const videoHtml = (o.videos && o.videos.length) ? `
      <div class="res-video">
        <div class="rv-stage" id="stRvStage">
          ${resVideoScene()}
          <div class="rv-top">
            <span class="rv-name" id="stRvName">${o.videos[0].name}<small>1080P · 2Mbps</small></span>
            <span class="rv-live"><i></i>LIVE ${liveTime}</span>
          </div>
          <div class="rv-off"><b>信号中断</b><span>设备离线，请切换其他通道或检查供电</span></div>
          <div class="rv-bottom">
            <span>${o.name}<small>${code}</small></span>
            <span id="stRvPtz">云台 方位 0.0° · 俯仰 0.0° · 变倍 1.0x</span>
          </div>
        </div>
        <aside class="rv-list">
          <h4>关联视频<span>${o.videos.length} 路</span></h4>
          ${o.videos.map((v, i) => {
            const st = v.status === '在线' ? 'on' : (v.status === '信号弱' ? 'weak' : 'off');
            return `<button class="rv-item ${i === 0 ? 'is-on' : ''} is-${st}" data-st-cam="${v.name}" data-st-state="${st}">
              <i class="dot"></i><span>${v.name}</span><em>${v.status}</em>
            </button>`;
          }).join('')}
        </aside>
      </div>` : '';

    $('#objBody').innerHTML = `
      <div class="obj-head-line">
        <span class="type">${o.type === 'rain' ? '雨量站' : (o.type === 'flow' ? '流量站' : (o.type === 'tide' ? '潮位站' : '水位站'))}</span>
        <span class="time">站码 ${code} · 最近更新 ${liveTime}</span>
      </div>
      <div class="obj-kv reservoir-kpis" style="grid-template-columns:repeat(${Math.min(kpis.length, 4)},1fr)">${kpis.join('')}</div>
      <div class="dam-tabs" id="stTabs" role="tablist" aria-label="站点数据视图">
        ${tabs.map((t, i) => `<button role="tab" data-st-tab="${t.id}" class="${i === 0 ? 'is-on' : ''}" aria-selected="${i === 0}">${t.label}</button>`).join('')}
      </div>
      <section class="dam-panel" data-st-panel="data">
        <div class="res-toolbar" id="stToolbar">
          ${procKeys.length > 1 ? `<div class="seg" role="group" aria-label="数据类型">
            ${procKeys.map(k => `<button data-st-proc="${k}" class="${state.proc === k ? 'is-on' : ''}">${procName[k]}</button>`).join('')}
          </div>` : ''}
          ${isPureRain ? `<div class="seg" role="group" aria-label="快捷时段">
            <button data-st-range="24h" class="${state.range === '24h' ? 'is-on' : ''}">近24小时</button>
            <button data-st-range="3d" class="${state.range === '3d' ? 'is-on' : ''}">近3天</button>
            <button data-st-range="custom" class="${state.range === 'custom' ? 'is-on' : ''}">自定义</button>
          </div>` : ''}
          <div class="rt-dates" id="stDatesWrap" ${isPureRain && state.range !== 'custom' ? 'hidden' : ''}>
            <input type="date" id="stFrom" value="${state.from}" min="${iso(d0)}" max="${iso(d1)}" aria-label="起始日期">
            <span>至</span>
            <input type="date" id="stTo" value="${state.to}" min="${iso(d0)}" max="${iso(d1)}" aria-label="结束日期">
          </div>
          ${isPureRain ? '' : `<div class="seg" role="group" aria-label="日期快捷">
            <button data-st-shift="-1">前一天</button>
            <button data-st-all>全部</button>
            <button data-st-shift="1">后一天</button>
          </div>`}
          <select class="sel" id="stStep" aria-label="数据间隔">
            <option value="1"${state.step === 1 ? ' selected' : ''}>1 小时</option>
            <option value="3"${state.step === 3 ? ' selected' : ''}>3 小时</option>
            <option value="6"${state.step === 6 ? ' selected' : ''}>6 小时</option>
            <option value="24"${state.step === 24 ? ' selected' : ''}>1 天</option>
          </select>
          <div class="rt-right">
            <div class="seg" role="group" aria-label="视图切换">
              <button data-st-view="chart" class="is-on">图</button>
              <button data-st-view="table">表</button>
            </div>
          </div>
        </div>
        <div class="res-chart-wrap" id="stChartWrap"><div class="dam-chart-lg" id="stChart"></div></div>
        <div class="res-table-wrap" id="stTableWrap" hidden></div>
      </section>
      <section class="dam-panel" data-st-panel="section" hidden>
        <div class="st-sec-grid${secList.length === 1 ? ' is-single' : ''}">${secCards}</div>
      </section>
      <section class="dam-panel" data-st-panel="video" id="stVideoWrap" hidden>${videoHtml}</section>`;

    // 与水库详情保持同一弹窗规格；在线状态在正文首行展示，标题栏不再重复
    $('#objSub').textContent = '';
    $('#objDialog').classList.add('is-engineering');
    openDialog($('#objDialog'));

    const isDataTab = () => state.tab === 'proc';
    const render = () => {
      const activePanel = isDataTab() ? 'data' : state.tab;
      $$('[data-st-panel]', $('#objBody')).forEach(p => { p.hidden = p.dataset.stPanel !== activePanel; });
      if (!isDataTab()) return;
      const rows = resRowsFilter(series, state);
      $('#stChartWrap').hidden = state.view !== 'chart';
      $('#stTableWrap').hidden = state.view !== 'table';
      if (state.view === 'chart') {
        const levelThresholds = thSec ? [
          { name: '警戒', value: thSec.warn, color: 'rgba(255,223,110,.85)' },
          { name: '保证', value: thSec.guar, color: 'rgba(255,89,92,.85)' }
        ] : [];
        Charts.stationChart($('#stChart'), rows, {
          mode: state.proc,
          showLevel: items.includes('level'),
          showFlow: items.includes('flow'),
          label: { all: '雨量与水位流量', level: '水位过程', flow: '流量过程', rain: '降雨过程' }[state.proc],
          thresholds: (state.proc === 'level' || state.proc === 'all') && items.includes('level') ? levelThresholds
            : (state.proc === 'flow' ? [{ name: '警戒', value: 280, color: 'rgba(255,223,110,.85)' }] : [])
        });
      } else {
        $('#stTableWrap').innerHTML = stTableHtml(rows, state.proc);
      }
    };
    const sync = () => {
      $('#stFrom').value = state.from;
      $('#stTo').value = state.to;
      $('#stStep').value = String(state.step);
      const dw = $('#stDatesWrap');
      if (dw && isPureRain) dw.hidden = state.range !== 'custom';
      $$('[data-st-range]', $('#objBody')).forEach(b => b.classList.toggle('is-on', b.dataset.stRange === state.range));
      $$('[data-st-view]', $('#objBody')).forEach(b => b.classList.toggle('is-on', b.dataset.stView === state.view));
      $$('[data-st-proc]', $('#objBody')).forEach(b => b.classList.toggle('is-on', b.dataset.stProc === state.proc));
    };

    $$('[data-st-tab]', $('#objBody')).forEach(btn => btn.addEventListener('click', () => {
      state.tab = btn.dataset.stTab;
      $$('[data-st-tab]', $('#objBody')).forEach(b => {
        const on = b === btn;
        b.classList.toggle('is-on', on);
        b.setAttribute('aria-selected', String(on));
      });
      render();
    }));

    $$('[data-st-proc]', $('#objBody')).forEach(btn => btn.addEventListener('click', () => {
      state.proc = btn.dataset.stProc;
      sync(); render();
    }));

    $('#stFrom').addEventListener('change', e => {
      if (!e.target.value) return;
      state.from = e.target.value;
      if (state.from > state.to) state.to = state.from;
      sync(); render();
    });
    $('#stTo').addEventListener('change', e => {
      if (!e.target.value) return;
      state.to = e.target.value;
      if (state.to < state.from) state.from = state.to;
      sync(); render();
    });
    $$('[data-st-range]', $('#objBody')).forEach(b => b.addEventListener('click', () => {
      state.range = b.dataset.stRange;
      if (state.range === '24h' || state.range === '3d') {
        const f = new Date(d1);
        f.setDate(f.getDate() - (state.range === '24h' ? 1 : 3));
        state.from = iso(f) < iso(d0) ? iso(d0) : iso(f);
        state.to = iso(d1);
      }
      sync(); render();
    }));
    $$('[data-st-shift]', $('#objBody')).forEach(b => b.addEventListener('click', () => {
      const n = Number(b.dataset.stShift);
      const f = new Date(`${state.from}T00:00:00`); f.setDate(f.getDate() + n);
      const t = new Date(`${state.to}T00:00:00`); t.setDate(t.getDate() + n);
      if (iso(t) < iso(d0) || iso(f) > iso(d1)) return;
      state.from = iso(f) < iso(d0) ? iso(d0) : iso(f);
      state.to = iso(t) > iso(d1) ? iso(d1) : iso(t);
      sync(); render();
    }));
    const allBtn = $('[data-st-all]', $('#objBody'));
    if (allBtn) allBtn.addEventListener('click', () => {
      state.from = iso(d0);
      state.to = iso(d1);
      sync(); render();
    });
    $('#stStep').addEventListener('change', e => { state.step = Number(e.target.value); render(); });
    $$('[data-st-view]', $('#objBody')).forEach(b => b.addEventListener('click', () => {
      state.view = b.dataset.stView;
      sync(); render();
    }));

    $$('[data-st-sec-risk]', $('#objBody')).forEach(b => b.addEventListener('click', () => {
      closeDialog($('#objDialog'));
      openRisk('base', b.dataset.stSecRisk);
    }));
    $$('[data-st-sec-locate]', $('#objBody')).forEach(b => b.addEventListener('click', () => {
      const s = D.sections.find(x => x.id === b.dataset.stSecLocate);
      if (!s) return;
      window.MapView.locate(s.id);
      toast(`已定位${s.name}`);
    }));

    $$('.rv-item', $('#stVideoWrap')).forEach(btn => btn.addEventListener('click', () => {
      $$('.rv-item', $('#stVideoWrap')).forEach(b => b.classList.toggle('is-on', b === btn));
      $('#stRvStage').classList.toggle('is-off', btn.dataset.stState === 'off');
      $('#stRvName').innerHTML = `${btn.dataset.stCam}<small>1080P · 2Mbps</small>`;
      $('#stRvPtz').textContent = btn.dataset.stState === 'off' ? '云台 —' : '云台 方位 0.0° · 俯仰 0.0° · 变倍 1.0x';
    }));

    render();
  }

  /* 闸站工程档案：孔数、高程与管理信息，供基础信息页与立面图共用 */
  const GATE_BASE = {
    yaojienong: { river: '姚江', grade: '中型', built: '2016年', holes: 4, bay: 6, sill: -0.80, crest: 5.60, designQ: 120, hoist: '液压启闭', org: '余姚市姚江水利管理处' },
    houhai: { river: '后海塘河', grade: '中型', built: '2008年', holes: 3, bay: 6, sill: -1.00, crest: 5.20, designQ: 90, hoist: '卷扬式', org: '余姚市水利局' },
    xianggongtan: { river: '姚江', grade: '中型', built: '2012年', holes: 4, bay: 8, sill: -0.60, crest: 5.40, designQ: 150, hoist: '卷扬式', org: '余姚市姚江水利管理处' },
    'xihanghe-gate': { river: '西横河', grade: '中型', built: '1998年', holes: 4, bay: 6, sill: -0.50, crest: 5.80, designQ: 110, hoist: '卷扬式', org: '余姚市水利局' },
    doumen: { river: '姚江', grade: '中型', built: '2003年', holes: 5, bay: 8, sill: -0.40, crest: 6.00, designQ: 180, hoist: '卷扬式', org: '余姚市姚江水利管理处' },
    'shushan-gate': { river: '姚江', grade: '大（2）型', built: '1959年', holes: 5, bay: 8, sill: -1.50, crest: 6.80, designQ: 860, hoist: '卷扬式', org: '余姚市姚江水利管理处' }
  };

  function openHoleSet(total, count) {
    if (count <= 0) return new Set();
    if (count >= total) return new Set(Array.from({ length: total }, (_, i) => i));
    const start = Math.floor((total - count) / 2);
    return new Set(Array.from({ length: count }, (_, i) => start + i));
  }

  function gateLevelSeries(upstream, downstream, flowNow, seed) {
    const start = new Date(2026, 10, 1, 0, 0, 0);
    const end = new Date(2026, 10, 16, 14, 0, 0);
    const total = Math.round((end - start) / 3600000);
    const riseFrom = new Date(2026, 10, 13, 0, 0, 0).getTime();
    const rows = [];
    for (let i = 0; i <= total; i++) {
      const dt = new Date(start.getTime() + i * 3600000);
      const rise = Math.max(0, Math.min(1, (dt.getTime() - riseFrom) / (end.getTime() - riseFrom)));
      const up = upstream - 0.42 + 0.42 * Math.pow(rise, 1.25) + Math.sin(i / 6.2 + seed) * 0.035;
      const down = downstream - 0.3 + 0.3 * Math.pow(rise, 1.2) + Math.cos(i / 7.1 + seed) * 0.028;
      const flow = Math.max(0, flowNow * (0.62 + 0.38 * Math.pow(rise, 1.15)) + Math.sin(i / 5.4 + seed) * flowNow * 0.06);
      const day = dt.getDate();
      const h = dt.getHours();
      rows.push({
        dt,
        mmdd: `${dt.getMonth() + 1}-${String(day).padStart(2, '0')}`,
        hh: `${String(h).padStart(2, '0')}:00`,
        dtText: `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, '0')}-${String(day).padStart(2, '0')} ${String(h).padStart(2, '0')}:00`,
        up: +up.toFixed(2),
        down: +down.toFixed(2),
        flow: +flow.toFixed(1)
      });
    }
    const last = rows[rows.length - 1];
    const dUp = upstream - last.up;
    const dDown = downstream - last.down;
    const dFlow = flowNow - last.flow;
    rows.forEach(r => {
      r.up = +(r.up + dUp).toFixed(2);
      r.down = +(r.down + dDown).toFixed(2);
      r.flow = +Math.max(0, r.flow + dFlow).toFixed(1);
    });
    tagForecast(rows);
    return rows;
  }

  function gateFaceSvg(name, meta, openSet, upstream, downstream) {
    const n = meta.holes;
    const left = 48, right = 680, top = 46, bot = 236;
    const pier = 12;
    const bay = (right - left - pier * (n + 1)) / n;
    const yOf = lv => {
      const lo = meta.sill - 0.35;
      const hi = meta.crest + 0.15;
      return bot - ((lv - lo) / (hi - lo)) * (bot - top - 18);
    };
    const yUp = yOf(upstream);
    const yDown = yOf(downstream);
    const yDownLabel = Math.min(bot - 6, yDown + (Math.abs(yDown - yUp) < 16 ? 18 : 14));
    let bays = '';
    let piers = '';
    for (let i = 0; i <= n; i++) {
      const x = left + i * (bay + pier);
      piers += `<rect x="${x.toFixed(1)}" y="${top - 10}" width="${pier}" height="${bot - top + 18}" fill="#245e6c" stroke="rgba(217,255,255,.5)"/>`;
    }
    for (let i = 0; i < n; i++) {
      const x = left + pier + i * (bay + pier);
      const open = openSet.has(i);
      const leafTop = open ? top + 8 : yUp + 2;
      const leafBot = open ? top + 36 : bot - 2;
      bays += `<rect x="${x.toFixed(1)}" y="${top}" width="${bay.toFixed(1)}" height="${(bot - top).toFixed(1)}" fill="${open ? 'rgba(18,241,232,.14)' : 'rgba(6,28,38,.45)'}"/>
        <rect x="${(x + 3).toFixed(1)}" y="${leafTop.toFixed(1)}" width="${(bay - 6).toFixed(1)}" height="${Math.max(8, leafBot - leafTop).toFixed(1)}" fill="${open ? 'rgba(127,251,245,.42)' : '#1a4d5e'}" stroke="rgba(217,255,255,.7)"/>
        <text x="${(x + bay / 2).toFixed(1)}" y="${bot + 20}" text-anchor="middle" fill="${open ? '#7ffbf5' : '#9ec9d4'}" font-size="13">${i + 1}# ${open ? '开启' : '关闭'}</text>`;
    }
    return `<svg viewBox="0 0 720 280" role="img" aria-label="${name}闸门立面，${openSet.size}孔开启，${n - openSet.size}孔关闭">
      <rect width="720" height="280" fill="rgba(3,24,34,.2)"/>
      <text x="16" y="18" fill="#8fc4d2" font-size="12">高程 m</text>
      <line x1="36" y1="${top}" x2="36" y2="${bot}" stroke="rgba(127,251,245,.28)"/>
      <text x="32" y="${(yOf(meta.crest) + 4).toFixed(1)}" text-anchor="end" fill="#8fc4d2" font-size="11">${meta.crest.toFixed(2)}</text>
      <text x="32" y="${(yOf(meta.sill) + 4).toFixed(1)}" text-anchor="end" fill="#8fc4d2" font-size="11">${meta.sill.toFixed(2)}</text>
      <rect x="${left - 8}" y="${yUp.toFixed(1)}" width="${right - left + 28}" height="${(bot - yUp).toFixed(1)}" fill="rgba(18,241,232,.1)"/>
      <line x1="${left}" y1="${yUp.toFixed(1)}" x2="${right}" y2="${yUp.toFixed(1)}" stroke="#12f1e8" stroke-width="1.6"/>
      <text x="${(left + 8).toFixed(1)}" y="${(yUp - 6).toFixed(1)}" fill="#12f1e8" font-size="12">闸上 ${upstream.toFixed(2)} m</text>
      <line x1="${left}" y1="${yDown.toFixed(1)}" x2="${right}" y2="${yDown.toFixed(1)}" stroke="#f8c247" stroke-width="1.6" stroke-dasharray="6 4"/>
      <text x="${(right - 8).toFixed(1)}" y="${yDownLabel.toFixed(1)}" text-anchor="end" fill="#f8c247" font-size="12">闸下 ${downstream.toFixed(2)} m</text>
      ${bays}
      ${piers}
      <rect x="${left - 6}" y="${top - 16}" width="${right - left + 24}" height="14" fill="#39b9c6" stroke="#d9ffff"/>
    </svg>`;
  }

  function openGateDetail(o) {
    const status = String(o.status || '');
    const openMatch = status.match(/(\d+)\s*孔开启/);
    const meta = GATE_BASE[o.id] || {
      river: '姚江', grade: '中型', built: '—', holes: 4, bay: 6, sill: -0.5, crest: 5.5, designQ: 100, hoist: '卷扬式', org: '余姚市水利局'
    };
    const holes = meta.holes;
    const openHoles = status.includes('关闸') ? 0 : (openMatch ? Math.min(Number(openMatch[1]), holes) : (status.includes('开') ? 1 : 0));
    const openSet = openHoleSet(holes, openHoles);
    const openPct = holes ? Math.round(openHoles / holes * 100) : 0;
    const upstream = Number(o.value);
    const downstream = +(upstream - 0.18).toFixed(2);
    const flow = openHoles ? Math.round(28 + openHoles * meta.bay * 1.6) : 0;
    const task = dispatchTask();
    const now = new Date();
    const p2 = n => String(n).padStart(2, '0');
    const liveTime = `${now.getFullYear()}-${p2(now.getMonth() + 1)}-${p2(now.getDate())} ${p2(now.getHours())}:${p2(now.getMinutes())}:${p2(now.getSeconds())}`;
    const code = `SZ-${String(o.id).replace(/[^a-z0-9]/gi, '').slice(0, 6).toUpperCase()}`;
    const seed = [...o.id].reduce((a, c) => a + c.charCodeAt(0), 0);
    const series = gateLevelSeries(upstream, downstream, flow, seed);
    const d0 = series[0].dt;
    const d1 = series[series.length - 1].dt;
    const iso = d => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
    const from = new Date(d1);
    from.setDate(from.getDate() - 2);
    const state = { from: iso(from), to: iso(d1), step: 3, view: 'chart' };
    const hasBoth = Number.isFinite(upstream) && Number.isFinite(downstream);
    const cams = [
      { name: '闸上', state: 'on', text: '在线' },
      { name: '闸下', state: 'on', text: '在线' },
      { name: '启闭机房', state: 'on', text: '在线' },
      { name: '交通桥', state: 'off', text: '离线' }
    ];
    const kpi = (k, v, u, sub) => `<div class="kv"><span class="k">${k}</span><div class="v">${v}<small> ${u}</small></div><span class="kv-sub">${sub}</span></div>`;
    const row = (k, v) => `<div><span>${k}</span><b>${v}</b></div>`;
    const holeRows = Array.from({ length: holes }, (_, i) => {
      const open = openSet.has(i);
      return row(`${i + 1}# 孔`, open ? '开启' : '关闭');
    }).join('');
    const archive = [
      row('工程名称', o.name),
      row('所在河道', meta.river),
      row('工程等别', meta.grade),
      row('建成时间', meta.built),
      row('闸孔', `${holes} 孔 × ${meta.bay} m`),
      row('闸底 / 闸顶', `${meta.sill.toFixed(2)} / ${meta.crest.toFixed(2)} m`),
      row('设计流量', `${meta.designQ} m³/s`),
      row('启闭型式', meta.hoist),
      row('管理单位', meta.org)
    ].join('');

    $('#objSub').textContent = '';
    $('#objBody').innerHTML = `
      <div class="obj-head-line">
        <span class="type">水闸</span>
        <span class="time">站码 ${code} · 最近更新 ${liveTime}</span>
      </div>
      <div class="obj-kv reservoir-kpis">
        ${[
          kpi('闸上水位', upstream.toFixed(2), 'm', `较闸下 +${(upstream - downstream).toFixed(2)} m`),
          kpi('闸下水位', downstream.toFixed(2), 'm', '下游侧'),
          kpi('闸门开度', openPct, '%', status),
          kpi('过闸流量', flow, 'm³/s', openHoles ? `${openHoles} 孔开启` : '关闸')
        ].join('')}
      </div>
      <div class="dam-tabs" role="tablist" aria-label="水闸数据视图">
        <button role="tab" data-wk-tab="process" class="is-on" aria-selected="true">过程数据</button>
        <button role="tab" data-wk-tab="video" aria-selected="false">视频监控</button>
        <button role="tab" data-wk-tab="base" aria-selected="false">基础信息</button>
      </div>
      <section class="dam-panel" data-wk-panel="process">
        <div class="res-toolbar">
          <div class="rt-dates">
            <input type="date" id="wkFrom" value="${state.from}" min="${iso(d0)}" max="${iso(d1)}" aria-label="起始日期">
            <span>至</span>
            <input type="date" id="wkTo" value="${state.to}" min="${iso(d0)}" max="${iso(d1)}" aria-label="结束日期">
          </div>
          <div class="seg" role="group" aria-label="日期快捷">
            <button type="button" data-wk-shift="-1">前一天</button>
            <button type="button" data-wk-all>全部</button>
            <button type="button" data-wk-shift="1">后一天</button>
          </div>
          <select class="sel" id="wkStep" aria-label="数据间隔">
            <option value="1">1 小时</option>
            <option value="3" selected>3 小时</option>
            <option value="6">6 小时</option>
            <option value="24">1 天</option>
          </select>
          <div class="rt-right">
            <div class="seg" role="group" aria-label="视图切换">
              <button type="button" data-wk-view="chart" class="is-on">图</button>
              <button type="button" data-wk-view="table">表</button>
            </div>
          </div>
        </div>
        <div class="res-chart-wrap" id="wkChartWrap"><div class="dam-chart-lg" id="wkChart"></div></div>
        <div class="res-table-wrap" id="wkTable" hidden></div>
      </section>
      <section class="dam-panel" data-wk-panel="video" hidden>
        <div class="res-video">
          <div class="rv-stage" id="wkStage">
            ${resVideoScene()}
            <div class="rv-top">
              <span class="rv-name" id="wkName">${cams[0].name}<small>1080P · 2Mbps</small></span>
              <span class="rv-live"><i></i>LIVE ${liveTime}</span>
            </div>
            <div class="rv-off"><b>信号中断</b><span>设备离线，请切换其他通道或检查供电</span></div>
            <div class="rv-bottom"><span>${o.name}<small>${code}</small></span><span id="wkPtz">云台 方位 0.0° · 俯仰 0.0° · 变倍 1.0x</span></div>
          </div>
          <aside class="rv-list">
            <h4>摄像机列表<span>${cams.length} 路</span></h4>
            ${cams.map((c, i) => `<button class="rv-item ${i === 0 ? 'is-on' : ''} is-${c.state}" data-wk-cam="${c.name}" data-wk-state="${c.state}">
              <i class="dot"></i><span>${c.name}</span><em>${c.text}</em>
            </button>`).join('')}
          </aside>
        </div>
      </section>
      <section class="dam-panel" data-wk-panel="base" hidden>
        <div class="dam-profile-layout">
          <div class="dam-profile-canvas gate-face">${gateFaceSvg(o.name, meta, openSet, upstream, downstream)}</div>
          <aside class="dam-data-column">
            <section class="dam-data-group"><h4>闸孔</h4>${holeRows}</section>
            <section class="dam-data-group"><h4>工程档案</h4>${archive}</section>
          </aside>
        </div>
      </section>`;
    openDialog($('#objDialog'));

    const draw = () => {
      const rows = resRowsFilter(series, state);
      $('#wkChartWrap').hidden = state.view !== 'chart';
      $('#wkTable').hidden = state.view !== 'table';
      if (state.view === 'table') {
        $('#wkTable').innerHTML = `<table class="res-table"><thead><tr>
          <th>时间</th><th>闸上水位<small>(m)</small></th>${hasBoth ? '<th>闸下水位<small>(m)</small></th>' : ''}<th>过闸流量<small>(m³/s)</small></th>${task ? '<th>数据性质</th>' : ''}
        </tr></thead><tbody>
          ${rows.map(r => `<tr class="${r.forecast ? 'is-forecast' : 'is-actual'}"><td class="t">${r.dtText}</td><td class="c-level">${r.up.toFixed(2)}</td>${hasBoth ? `<td class="c-after">${r.down.toFixed(2)}</td>` : ''}<td class="c-out">${r.flow.toFixed(1)}</td>${task ? `<td class="${r.forecast ? 'tag-forecast' : 'tag-actual'}">${r.forecast ? '预报' : '实测'}</td>` : ''}</tr>`).join('')}
        </tbody></table>`;
        return;
      }
      Charts.gateChart($('#wkChart'), rows, { hasDown: hasBoth, mark: task ? `预报 ${task.scn.start}` : '' });
    };
    const sync = () => {
      $('#wkFrom').value = state.from;
      $('#wkTo').value = state.to;
      $('#wkStep').value = String(state.step);
      $$('[data-wk-view]', $('#objBody')).forEach(b => b.classList.toggle('is-on', b.dataset.wkView === state.view));
    };
    draw();
    $$('[data-wk-tab]', $('#objBody')).forEach(btn => btn.addEventListener('click', () => {
      const tab = btn.dataset.wkTab;
      $$('[data-wk-tab]', $('#objBody')).forEach(b => {
        const on = b === btn;
        b.classList.toggle('is-on', on);
        b.setAttribute('aria-selected', String(on));
      });
      $$('[data-wk-panel]', $('#objBody')).forEach(p => { p.hidden = p.dataset.wkPanel !== tab; });
      if (tab === 'process') draw();
    }));
    $('#wkFrom').addEventListener('change', e => {
      if (!e.target.value) return;
      state.from = e.target.value;
      if (state.from > state.to) state.to = state.from;
      sync(); draw();
    });
    $('#wkTo').addEventListener('change', e => {
      if (!e.target.value) return;
      state.to = e.target.value;
      if (state.to < state.from) state.from = state.to;
      sync(); draw();
    });
    $$('[data-wk-shift]', $('#objBody')).forEach(b => b.addEventListener('click', () => {
      const n = Number(b.dataset.wkShift);
      const f = new Date(`${state.from}T00:00:00`); f.setDate(f.getDate() + n);
      const t = new Date(`${state.to}T00:00:00`); t.setDate(t.getDate() + n);
      if (iso(t) < iso(d0) || iso(f) > iso(d1)) return;
      state.from = iso(f) < iso(d0) ? iso(d0) : iso(f);
      state.to = iso(t) > iso(d1) ? iso(d1) : iso(t);
      sync(); draw();
    }));
    $('[data-wk-all]', $('#objBody')).addEventListener('click', () => {
      state.from = iso(d0);
      state.to = iso(d1);
      sync(); draw();
    });
    $('#wkStep').addEventListener('change', e => { state.step = Number(e.target.value); draw(); });
    $$('[data-wk-view]', $('#objBody')).forEach(b => b.addEventListener('click', () => {
      state.view = b.dataset.wkView;
      sync(); draw();
    }));
    $$('[data-wk-cam]', $('#objBody')).forEach(btn => btn.addEventListener('click', () => {
      $$('[data-wk-cam]', $('#objBody')).forEach(b => b.classList.toggle('is-on', b === btn));
      $('#wkStage').classList.toggle('is-off', btn.dataset.wkState === 'off');
      $('#wkName').innerHTML = `${btn.dataset.wkCam}<small>1080P · 2Mbps</small>`;
      $('#wkPtz').textContent = btn.dataset.wkState === 'off' ? '云台 —' : '云台 方位 0.0° · 俯仰 0.0° · 变倍 1.0x';
    }));
  }

  function openWorksDetail(o) {
    if (o.type === 'gate') {
      openGateDetail(o);
      return;
    }
    const isPump = o.type === 'pump';
    const status = String(o.status || '');
    const openMatch = status.match(/(\d+)\s*孔开启/);
    const unitMatch = status.match(/(\d+)\s*台/);
    const units = unitMatch ? Number(unitMatch[1]) : 4;
    const totalUnits = Math.max(units + 2, 6);
    const holes = openMatch ? Math.max(Number(openMatch[1]) + 2, 4) : 4;
    const openHoles = status.includes('关闸') ? 0 : (openMatch ? Number(openMatch[1]) : (status.includes('开') ? 1 : 0));
    const openPct = isPump ? 0 : (status.includes('关闸') ? 0 : (openMatch ? openHoles * 15 : 40));
    const upstream = isPump ? 2.86 : Number(o.value);
    const downstream = +(isPump ? 2.42 : Number(o.value) - 0.12).toFixed(2);
    const flow = isPump ? Number(o.value) : (openPct ? Math.round(42 + openPct * 0.8) : 0);
    const task = dispatchTask();
    const now = new Date();
    const p2 = n => String(n).padStart(2, '0');
    const liveTime = `${now.getFullYear()}-${p2(now.getMonth() + 1)}-${p2(now.getDate())} ${p2(now.getHours())}:${p2(now.getMinutes())}:${p2(now.getSeconds())}`;
    const code = `${isPump ? 'BZ' : 'SZ'}-${String(o.id).replace(/[^a-z0-9]/gi, '').slice(0, 6).toUpperCase()}`;
    const labels = ['08:00', '12:00', '16:00', '20:00', '00:00', '04:00', '08:00', '12:00', '16:00'];
    const values = labels.map((_, i) => Math.max(0, flow * (0.72 + 0.28 * Math.sin(i / 2.1)) + (i > 5 ? flow * 0.08 : 0)));
    const max = Math.max(...values) * 1.15 || 1;
    const cams = isPump
      ? [
        { name: '泵房全景', state: 'on', text: '在线' },
        { name: '进水池', state: 'on', text: '在线' },
        { name: '出水池', state: 'on', text: '在线' },
        { name: '机组间', state: 'weak', text: '信号弱' }
      ]
      : [
        { name: '闸上', state: 'on', text: '在线' },
        { name: '闸下', state: 'on', text: '在线' },
        { name: '启闭机房', state: 'on', text: '在线' },
        { name: '交通桥', state: 'off', text: '离线' }
      ];
    const row = (k, v) => `<div><span>${k}</span><b>${v}</b></div>`;
    const kpi = (k, v, u, sub) => `<div class="kv"><span class="k">${k}</span><div class="v">${v}<small> ${u}</small></div><span class="kv-sub">${sub}</span></div>`;
    const head = isPump
      ? [
        kpi('内河水位', upstream.toFixed(2), 'm', `较外江 +${(upstream - downstream).toFixed(2)} m`),
        kpi('外江水位', downstream.toFixed(2), 'm', '出水侧'),
        kpi('运行机组', `${units}/${totalUnits}`, '台', status),
        kpi('排水流量', flow, 'm³/s', task ? `${task.scn.name} 起报后见虚线` : '当前排水')
      ]
      : [
        kpi('闸上水位', upstream.toFixed(2), 'm', `较闸下 +${(upstream - downstream).toFixed(2)} m`),
        kpi('闸下水位', downstream.toFixed(2), 'm', '下游侧'),
        kpi('闸门开度', openPct, '%', status),
        kpi('过闸流量', flow, 'm³/s', task ? `${task.scn.name} 起报后见虚线` : (openHoles ? `${openHoles} 孔开启` : '关闸'))
      ];
    const duty = isPump
      ? `<section class="dam-data-group"><h4>机组</h4>${[
        row('装机', `${totalUnits} 台`),
        row('运行', `${units} 台`),
        row('停机', `${totalUnits - units} 台`),
        row('执行反馈', '已反馈 14:22')
      ].join('')}</section>`
      : `<section class="dam-data-group"><h4>闸门</h4>${[
        row('闸孔', `${holes} 孔`),
        row('开启', `${openHoles} 孔`),
        row('开度', `${openPct} %`),
        row('执行反馈', '已反馈 14:22')
      ].join('')}</section>`;
    const water = `<section class="dam-data-group"><h4>上下游水位</h4>${[
      row(isPump ? '内河水位' : '闸上水位', `${upstream.toFixed(2)} m`),
      row(isPump ? '外江水位' : '闸下水位', `${downstream.toFixed(2)} m`),
      row('水位差', `${(upstream - downstream).toFixed(2)} m`),
      row(isPump ? '排水流量' : '过闸流量', `${flow} m³/s`)
    ].join('')}</section>`;

    $('#objSub').textContent = '';
    $('#objBody').innerHTML = `
      <div class="obj-head-line">
        <span class="type">${isPump ? '泵站' : '水闸'}</span>
        <span class="time">站码 ${code} · 最近更新 ${liveTime}</span>
      </div>
      <div class="obj-kv reservoir-kpis">${head.join('')}</div>
      <div class="dam-tabs" role="tablist" aria-label="${isPump ? '泵站' : '水闸'}数据视图">
        <button role="tab" data-wk-tab="process" class="is-on" aria-selected="true">过程数据</button>
        <button role="tab" data-wk-tab="video" aria-selected="false">视频监控</button>
        <button role="tab" data-wk-tab="duty" aria-selected="false">运行工况</button>
      </div>
      <section class="dam-panel" data-wk-panel="process">
        <div class="res-toolbar">
          <div class="rt-right">
            <div class="seg" role="group" aria-label="视图切换">
              <button data-wk-view="chart" class="is-on">图</button>
              <button data-wk-view="table">表</button>
            </div>
          </div>
        </div>
        <div class="curve-box" id="wkChart" style="height:240px"></div>
        <div id="wkTable" hidden></div>
      </section>
      <section class="dam-panel" data-wk-panel="video" hidden>
        <div class="res-video">
          <div class="rv-stage" id="wkStage">
            ${resVideoScene()}
            <div class="rv-top">
              <span class="rv-name" id="wkName">${cams[0].name}<small>1080P · 2Mbps</small></span>
              <span class="rv-live"><i></i>LIVE ${liveTime}</span>
            </div>
            <div class="rv-off"><b>信号中断</b><span>设备离线，请切换其他通道或检查供电</span></div>
            <div class="rv-bottom"><span>${o.name}<small>${code}</small></span><span id="wkPtz">云台 方位 0.0° · 俯仰 0.0° · 变倍 1.0x</span></div>
          </div>
          <aside class="rv-list">
            <h4>摄像机列表<span>${cams.length} 路</span></h4>
            ${cams.map((c, i) => `<button class="rv-item ${i === 0 ? 'is-on' : ''} is-${c.state}" data-wk-cam="${c.name}" data-wk-state="${c.state}">
              <i class="dot"></i><span>${c.name}</span><em>${c.text}</em>
            </button>`).join('')}
          </aside>
        </div>
      </section>
      <section class="dam-panel" data-wk-panel="duty" hidden>
        <div class="dam-profile-layout">
          ${duty}
          ${water}
        </div>
      </section>`;
    openDialog($('#objDialog'));

    const state = { view: 'chart' };
    const draw = () => {
      $('#wkChart').hidden = state.view !== 'chart';
      $('#wkTable').hidden = state.view !== 'table';
      if (state.view === 'table') {
        const split = task ? 6 : labels.length;
        $('#wkTable').innerHTML = `<table class="res-table"><thead><tr><th>时间</th><th>${isPump ? '排水流量' : '过闸流量'}<small>(m³/s)</small></th>${task ? '<th>数据性质</th>' : ''}</tr></thead><tbody>
          ${labels.map((lb, i) => `<tr class="${task && i > split ? 'is-forecast' : 'is-actual'}"><td class="t">${lb}</td><td class="c-out">${values[i].toFixed(1)}</td>${task ? `<td class="${i > split ? 'tag-forecast' : 'tag-actual'}">${i > split ? '预报' : '实测'}</td>` : ''}</tr>`).join('')}
        </tbody></table>`;
        return;
      }
      const splitAt = task ? 6 : 0;
      Charts.line($('#wkChart'), {
        labels, min: 0, max, height: 240, unit: 'm³/s', splitAt, mark: task ? `预报 ${task.scn.start}` : '',
        series: task ? [
          { values: values.map((v, i) => (i <= splitAt ? v : null)), color: '#4aa3ff', width: 2, area: true, dotEvery: 2 },
          { values: values.map((v, i) => (i >= splitAt ? v : null)), color: '#4aa3ff', width: 2, dash: '6 4', dotEvery: 2 }
        ] : [
          { values, color: '#4aa3ff', width: 2, area: true, dotEvery: 2 }
        ]
      });
    };
    draw();
    $$('[data-wk-tab]', $('#objBody')).forEach(btn => btn.addEventListener('click', () => {
      const tab = btn.dataset.wkTab;
      $$('[data-wk-tab]', $('#objBody')).forEach(b => {
        const on = b === btn;
        b.classList.toggle('is-on', on);
        b.setAttribute('aria-selected', String(on));
      });
      $$('[data-wk-panel]', $('#objBody')).forEach(p => { p.hidden = p.dataset.wkPanel !== tab; });
      if (tab === 'process') draw();
    }));
    $$('[data-wk-view]', $('#objBody')).forEach(btn => btn.addEventListener('click', () => {
      state.view = btn.dataset.wkView;
      $$('[data-wk-view]', $('#objBody')).forEach(b => b.classList.toggle('is-on', b.dataset.wkView === state.view));
      draw();
    }));
    $$('[data-wk-cam]', $('#objBody')).forEach(btn => btn.addEventListener('click', () => {
      $$('[data-wk-cam]', $('#objBody')).forEach(b => b.classList.toggle('is-on', b === btn));
      $('#wkStage').classList.toggle('is-off', btn.dataset.wkState === 'off');
      $('#wkName').innerHTML = `${btn.dataset.wkCam}<small>1080P · 2Mbps</small>`;
      $('#wkPtz').textContent = btn.dataset.wkState === 'off' ? '云台 —' : '云台 方位 0.0° · 俯仰 0.0° · 变倍 1.0x';
    }));
  }

  let openedObjectId = null;

  function refreshForecastSurfaces() {
    renderMapStatusBanner();
    renderAgent();
    const obj = $('#objDialog');
    if (openedObjectId && obj && obj.open) openObject(openedObjectId);
    const risk = $('#riskDialog');
    if (risk && risk.open) openRisk(activeScenario);
  }

  function openObject(id) {
    openedObjectId = id;
    const st = (D.stations || []).find(x => x.id === id);
    const o = D.mapObjects.find(x => x.id === id) || st || D.sections.find(x => x.id === id);
    if (!o) return;
    if (window.MediaPop && ['video', 'drone', 'dock'].includes(o.type)) {
      window.MediaPop.open(o.id);
      return;
    }
    $('#objDialog').classList.remove('is-media');
    $('#objDialog')?.querySelector('.media-tabs')?.remove();
    if (window.FeaturePop && ['warehouse', 'shelter', 'keyobj'].includes(o.type)) {
      window.FeaturePop.open(id);
      return;
    }
    const r = D.reservoirs.find(x => x.id === id);
    const sec = D.sections.find(x => x.id === id || (st && (x.stationIds || []).includes(st.id)));
    const isMedia = o.type === 'video' || o.type === 'drone';
    const typeName = o.type === 'reservoir' ? '水库工程'
      : o.type === 'section' ? '重要断面'
      : o.type === 'hydro' ? '水位站'
      : o.type === 'tide' ? '潮位站'
      : o.type === 'gate' ? '拦河闸坝'
      : o.type === 'pump' ? '泵站'
      : o.type === 'flow' ? '流量站'
      : o.type === 'rain' ? '雨量站'
      : o.type === 'video' ? '视频点位'
      : o.type === 'drone' ? '无人机'
      : '监测站点';
    const kpiLabel = o.type === 'tide' ? '当前潮位'
      : o.type === 'pump' ? '排水流量'
      : o.type === 'flow' ? '流量'
      : o.type === 'rain' ? '时段雨量'
      : o.type === 'video' ? '运行状态'
      : o.type === 'drone' ? '飞行高度'
      : '当前水位';
    $('#objTitle').textContent = o.name;
    // 标题栏只留对象名称；类型、状态与最近更新时间统一在正文首行表达
    $('#objSub').textContent = '';
    $('#objDialog').classList.toggle('is-engineering', Boolean(r) || o.type === 'gate' || o.type === 'pump');
    if (r) {
      openReservoirDetail(o, r);
      return;
    }
    // 断面与其代表水位站共用同一套站点详情，避免两套弹窗内容不一致。
    if (o.type === 'section') {
      const rep = (D.stations || []).find(x => x.id === (sec.stationIds || [])[0]);
      if (rep) {
        $('#objTitle').textContent = rep.name;
        openStationDetail(rep, sec);
        return;
      }
    }
    if (o.type === 'hydro' || o.type === 'flow' || o.type === 'rain' || o.type === 'tide') {
      const station = o.type === 'tide'
        ? { ...o, items: ['level'], level: Number(o.value), online: true }
        : o;
      openStationDetail(station, sec);
      return;
    }
    if (o.type === 'gate' || o.type === 'pump') {
      openWorksDetail(o);
      return;
    }

    const labels = ['08:00', '12:00', '16:00', '20:00', '00:00', '04:00', '08:00', '12:00', '16:00'];
    const base = sec ? sec.level : (Number(o.value) || 2.5);
    const values = labels.map((_, i) => base + Math.sin(i / 2.2) * 0.18 + (i > 5 ? 0.22 : 0));
    const max = Math.max(...values) + 0.6, min = Math.min(...values) - 0.6;
    const curveTitle = o.type === 'pump' ? '排水流量过程' : (o.type === 'flow' ? '流量过程' : (o.type === 'tide' ? '潮位过程' : (o.type === 'rain' ? '时段雨量过程' : '水位过程')));
    const curveUnit = (o.type === 'pump' || o.type === 'flow') ? 'm³/s' : (o.type === 'rain' ? 'mm' : 'm');
    const showCurve = !isMedia;

    /* 指标卡：按对象类型提炼研判信息，去掉数据时刻/来源/质量等平台字段 */
    const kpi = (k, v, u, sub) => `<div class="kv"><span class="k">${k}</span><div class="v">${v}${u ? `<small> ${u}</small>` : ''}</div><span class="kv-sub">${sub}</span></div>`;
    const vHi = Math.max(...values), vLo = Math.min(...values);
    const vDlt = values[values.length - 1] - values[0];
    const dltNum = Math.abs(vDlt).toFixed(curveUnit === 'm³/s' ? 0 : 2);
    const dltCls = Math.abs(vDlt) < 0.005 ? 'is-flat' : (vDlt > 0 ? 'is-up' : 'is-down');
    const dltTxt = Math.abs(vDlt) < 0.005 ? '较昨日持平' : (vDlt > 0 ? `较昨日 +${dltNum} ▲` : `较昨日 -${dltNum} ▼`);
    let kpis = '', kpiCount = 4;
    if (sec) {
      const task = dispatchTask();
      const peak = task ? sec.peak + (task.scn.peakAdj || 0) : null;
      const pkState = peak == null ? '' : (peak >= sec.guar ? '超保证' : (peak >= sec.warn ? '超警戒' : '警戒以下'));
      const cards = [
        kpi('实测水位', sec.level.toFixed(2), 'm', sec.status),
        kpi('警戒 / 保证', `${sec.warn.toFixed(2)} / ${sec.guar.toFixed(2)}`, 'm', '特征水位')
      ];
      if (task) {
        cards.push(kpi('预报峰值', peak.toFixed(2), 'm', pkState));
        cards.push(kpi('首次超限', sec.first, '', `${task.scn.name} · 起报 ${task.scn.start}`));
      } else {
        cards.push(kpi('近 24 小时最高', vHi.toFixed(2), 'm', '实测过程'));
        cards.push(kpi('24 小时变幅', dltNum, 'm', dltTxt));
      }
      kpis = cards.join('');
    } else if (o.type === 'tide') {
      kpis = [
        kpi('当前潮位', o.value, o.unit, `<b class="trend ${dltCls}">${dltTxt}</b>`),
        kpi('近 24 小时最高', vHi.toFixed(2), 'm', '潮位过程'),
        kpi('近 24 小时最低', vLo.toFixed(2), 'm', '潮位过程'),
        kpi('排涝窗口', o.status, '', '闸下潮位')
      ].join('');
    } else if (o.type === 'video') {
      kpis = [
        kpi('运行状态', '在线', '', '实时'),
        kpi('码流', '主码流', '', '1080P'),
        kpi('视频质量', '正常', '', '无遮挡'),
        kpi('录像存储', '30 天', '', '不间断')
      ].join('');
    } else if (o.type === 'drone') {
      kpis = [
        kpi('飞行高度', '120', 'm', '当前'),
        kpi('飞行速度', '8.2', 'm/s', '当前'),
        kpi('剩余电量', '76', '%', '可安全返航'),
        kpi('航向', '135', '°', '东南')
      ].join('');
    } else {
      kpis = [
        kpi(kpiLabel, o.value, o.unit, `<b class="trend ${dltCls}">${dltTxt}</b>`),
        kpi('近 24 小时最高', vHi.toFixed(2), curveUnit, '过程峰值'),
        kpi('近 24 小时最低', vLo.toFixed(2), curveUnit, '过程谷值'),
        kpi('24 小时变幅', dltNum, curveUnit, '较上一日')
      ].join('');
    }

    let extra = '';
    if (sec) {
      const info = SECTION_INFO[sec.id] || {};
      extra = `
        <div class="risk-info">
          <div><span>预警原因</span><b>${info.reason || '暂无有效说明'}</b></div>
          <div><span>影响对象</span><b>${info.impact || '—'}</b></div>
          <div><span>保护对象</span><b>${info.protect || '—'}</b></div>
          <div><span>堤防</span><b>${info.levee || '—'} · 堤顶 ${info.leveeTop ?? '—'} m</b></div>
        </div>
        <div class="risk-actions">
          <button class="btn btn-sm" data-obj-risk>查看断面风险</button>
          <button class="btn btn-sm" data-obj-locate>定位断面</button>
        </div>`;
    } else if (o.type === 'video') {
      extra = `<div class="split-title" style="margin:8px 0 4px">实时画面<span class="line"></span><span class="link">在线</span></div>
        ${videoTile(o.name)}`;
    } else if (o.type === 'drone') {
      extra = `<div class="split-title" style="margin:8px 0 4px">实时画面与航迹<span class="line"></span><span class="link">最近上报 14:20</span></div>
        ${videoTile(o.name, 'i-drone')}
        <table class="dtable" style="margin-top:8px"><thead><tr><th>经纬度</th><th>飞行状态</th><th>任务</th><th>上报时间</th></tr></thead>
        <tbody><tr><td class="num">121.1501, 30.0403</td><td>飞行中</td><td>城区河道巡查</td><td class="num">14:20</td></tr></tbody></table>`;
    }

    const nowT = new Date();
    const p2t = n => String(n).padStart(2, '0');
    const updTime = `${nowT.getFullYear()}-${p2t(nowT.getMonth() + 1)}-${p2t(nowT.getDate())} ${p2t(nowT.getHours())}:${p2t(nowT.getMinutes())}:${p2t(nowT.getSeconds())}`;
    const statusChip = (sec || o.type === 'drone')
      ? `<span class="type ${String(o.status).includes('超') ? 'is-warn' : 'is-normal'}">${o.status}</span>` : '';
    $('#objBody').innerHTML = `
      <div class="obj-head-line">
        <span class="type">${typeName}</span>${statusChip}
        <span class="time">${sec && sec.chainage ? `桩号 ${sec.chainage} · ` : ''}最近更新 ${updTime}</span>
      </div>
      ${kpiCount ? `<div class="obj-kv" style="grid-template-columns:repeat(${kpiCount},1fr)">${kpis}</div>` : ''}
      ${showCurve ? `<div class="split-title" style="margin-bottom:4px">${curveTitle}<span class="line"></span><span class="link">前24小时 · ${curveUnit}</span></div>
      <div class="curve-box" id="objCurve"></div>` : ''}
      ${extra}`;
    openDialog($('#objDialog'));
    if (showCurve) {
      const task = dispatchTask();
      const splitAt = task ? 6 : 0;
      Charts.line($('#objCurve'), {
        labels, min, max, height: 190, unit: curveUnit, splitAt, mark: task ? `预报 ${task.scn.start}` : '',
        series: task ? [
          { values: values.map((v, i) => (i <= splitAt ? v : null)), color: '#12f1e8', width: 2, area: true, dotEvery: 2 },
          { values: values.map((v, i) => (i >= splitAt ? v : null)), color: '#12f1e8', width: 2, dash: '6 4', dotEvery: 2 }
        ] : [
          { values, color: '#12f1e8', width: 2, area: true, dotEvery: 2 }
        ],
        thresholds: sec ? [
          { name: '警戒', value: sec.warn, color: 'rgba(255,223,110,.85)' },
          { name: '保证', value: sec.guar, color: 'rgba(255,89,92,.85)' }
        ] : []
      });
    }
    const riskBtn = $('[data-obj-risk]');
    if (riskBtn) riskBtn.addEventListener('click', () => {
      closeDialog($('#objDialog'));
      openRisk('base', sec.id);
    });
    const locBtn = $('[data-obj-locate]');
    if (locBtn) locBtn.addEventListener('click', () => {
      window.MapView.locate(sec.id);
      toast(`已定位${sec.name}`);
    });
  }

  function openRisk(scnId = activeScenario, focusId = null) {
    const scn = scnId ? D.scenarios.find(s => s.id === scnId) : null;
    $$('[data-risk-scn]').forEach(b => b.classList.toggle('btn-gold', Boolean(scn) && b.dataset.riskScn === scn.id));
    $('#riskSub').textContent = scn ? `${scn.name} · 起报 ${scn.start} · ${scn.status}` : '未选择预报任务 · 仅显示实测';
    const riskSet = new Set(scn ? (D.scenarioRiskIds[scn.id] || []) : D.sections.filter(s => s.level >= s.warn).map(s => s.id));
    const list = [...D.sections].sort((a, b) => (riskSet.has(b.id) ? 1 : 0) - (riskSet.has(a.id) ? 1 : 0));
    let current = list.find(s => riskSet.has(s.id)) || list[0];
    if (focusId) current = list.find(s => s.id === focusId) || current;

    function detailHtml(sec) {
      const labels = ['15日14时', '15日20时', '16日02时', '16日08时', '16日14时', '16日20时', '17日02时', '17日08时', '17日14时', '17日20时', '18日02时', '18日08时', '18日14时'];
      const factors = [0, .12, .38, .68, .9, 1, .93, .8, .66, .5, .36, .25, .18];
      const fc = labels.map((_, i) => sec.level + (sec.peak - sec.level) * factors[i]);
      const info = SECTION_INFO[sec.id] || {};
      return `
        <div class="risk-detail">
          <div class="obj-head-line" style="margin-bottom:0">
            <span class="nm" style="font-size:18px">${sec.name}</span>
            <span class="type">${scn ? scn.name : '实测'}</span>
            <span class="time">实测 ${sec.levelAt}</span>
          </div>
          <div class="risk-kv">
            <div class="kv"><span class="k">实测水位</span><div class="v">${sec.level.toFixed(2)}<small> m</small></div></div>
            ${scn ? `<div class="kv"><span class="k">预报峰值</span><div class="v">${(sec.peak + (scn.peakAdj || 0)).toFixed(2)}<small> m</small></div></div>
            <div class="kv"><span class="k">峰现时刻</span><div class="v" style="font-size:14px">${sec.peakAt}</div></div>
            <div class="kv"><span class="k">首次超限</span><div class="v" style="font-size:14px">${sec.first}</div></div>
            <div class="kv"><span class="k">预报超限时长</span><div class="v">${sec.fcDur.toFixed(1)}<small> h</small></div></div>` : `<div class="kv"><span class="k">实测超限时长</span><div class="v">${sec.dur.toFixed(1)}<small> h</small></div></div>`}
            <div class="kv"><span class="k">警戒水位</span><div class="v">${sec.warn.toFixed(2)}<small> m</small></div></div>
            <div class="kv"><span class="k">保证水位</span><div class="v">${sec.guar.toFixed(2)}<small> m</small></div></div>
          </div>
          <div class="risk-info">
            <div><span>预警原因</span><b>${info.reason || '暂无有效说明'}</b></div>
            <div><span>影响对象</span><b>${info.impact || '—'}</b></div>
            <div><span>保护对象</span><b>${info.protect || '—'}</b></div>
            <div><span>堤防</span><b>${info.levee || '—'} · 堤顶 ${info.leveeTop ?? '—'} m</b></div>
          </div>
          <div class="risk-actions">
            <button class="btn btn-sm" data-risk-act="locate">定位断面</button>
            <button class="btn btn-sm" data-risk-act="cross">查看纵剖面</button>
            <button class="btn btn-sm" data-risk-act="four">进入四预推演</button>
          </div>
          <div class="curve-box" id="riskCurve"></div>
          <div class="risk-note">${scn ? `实测与预报以 ${scn.start} 起报分界。` : '未选择预报任务，不显示预报峰值和预报过程。'}阈值由后台预警配置模块设置，当前配置版本 v2026-11-15。</div>
        </div>`;
    }

    $('#riskBody').innerHTML = `
      <div class="risk-layout">
        <div class="risk-list">
          <div class="rl-head"><span>断面</span><span>实测水位</span><span>状态</span></div>
          <div id="riskRows"></div>
        </div>
        <div id="riskDetail"></div>
      </div>`;

    function renderRows() {
      $('#riskRows').innerHTML = list.map(sec => {
        const risk = riskSet.has(sec.id);
        return `<button class="risk-item ${sec.id === current.id ? 'is-active' : ''}" data-sec="${sec.id}">
          <span class="nm">${sec.name}</span>
          <span class="lv ${risk ? 'is-warn' : ''}">${sec.level.toFixed(2)}</span>
          <span><span class="chip ${risk ? 'is-orange' : 'is-green'}" style="height:19px;font-size:10px">${risk ? '有预警' : '无预警'}</span></span>
        </button>`;
      }).join('');
    }

    function selectSec(id) {
      current = D.sections.find(s => s.id === id) || current;
      renderRows();
      $('#riskDetail').innerHTML = detailHtml(current);
      $$('[data-risk-act]', $('#riskDetail')).forEach(b => b.addEventListener('click', () => {
        if (b.dataset.riskAct === 'locate') { window.MapView.locate(current.id); toast(`已定位${current.name}`); }
        else if (b.dataset.riskAct === 'cross') openCross();
        else toast('演示原型：进入四预推演沿用业务平台页面');
      }));
      const labels = ['15日14时', '15日20时', '16日02时', '16日08时', '16日14时', '16日20时', '17日02时', '17日08时', '17日14时', '17日20时', '18日02时', '18日08时', '18日14时'];
      const factors = [0, .12, .38, .68, .9, 1, .93, .8, .66, .5, .36, .25, .18];
      const fc = labels.map((_, i) => current.level + (current.peak - current.level) * factors[i]);
      const measured = scn
        ? fc.map((v, i) => i <= 1 ? current.level + (v - current.level) * .18 : null)
        : labels.map(() => current.level);
      Charts.line($('#riskCurve'), {
        labels, min: Math.min(current.warn, current.level) - 0.3, max: Math.max(current.guar, scn ? current.peak : current.level) + 0.3,
        height: 208, unit: 'm', splitAt: scn ? 1 : 0, mark: scn ? `预报 ${scn.start}` : '',
        thresholds: [
          { name: '警戒', value: current.warn, color: 'rgba(255,223,110,.85)' },
          { name: '保证', value: current.guar, color: 'rgba(255,89,92,.85)' }
        ],
        series: scn ? [
          { values: measured, color: '#13f6bb', width: 2.6, dotEvery: 1 },
          { values: fc, color: 'rgba(255,223,110,.9)', width: 2, dotEvery: 2, dash: '5 4' }
        ] : [
          { values: measured, color: '#13f6bb', width: 2.6, dotEvery: 2 }
        ]
      });
    }

    renderRows();
    selectSec(current.id);
    $('#riskRows').addEventListener('click', e => {
      const b = e.target.closest('[data-sec]');
      if (b) selectSec(b.dataset.sec);
    });
    openDialog($('#riskDialog'));
  }

  function bindRiskSwitch() {
    $$('[data-risk-scn]').forEach(b => b.addEventListener('click', () => {
      selectScenario(b.dataset.riskScn);
      openRisk(b.dataset.riskScn);
    }));
  }

  function openEvidence() {
    $('#genericTitle').textContent = '智能体回答依据';
    $('#genericSub').textContent = '站点 · 批次 · 数据时间';
    $('#genericBody').innerHTML = `
      <table class="dtable">
        <thead><tr><th>依据类型</th><th>对象</th><th>数据时间</th><th>状态</th></tr></thead>
        <tbody>
          <tr><td>实测水位</td><td class="nm">四明湖水库</td><td class="num">11-15 14:20</td><td>正常</td></tr>
          <tr><td>气象预报</td><td class="nm">宁波气象 · 未来72小时</td><td class="num">起报 11-15 08:00</td><td>已接收</td></tr>
          <tr><td>自动预报批次</td><td class="nm">基准／+30／+50 mm</td><td class="num">11-15 08:00</td><td>未审核</td></tr>
          <tr><td>断面阈值</td><td class="nm">预警配置 v2026-11-15</td><td class="num">11-15 生效</td><td>只读引用</td></tr>
          <tr><td>调度执行</td><td class="nm">联合调度方案 v3.2</td><td class="num">11-15 08:00</td><td>执行中</td></tr>
        </tbody>
      </table>
      <div class="risk-note" style="margin-top:10px">智能体仅辅助研判，建议由人复核；不伪造失败原因，不自动执行调度。</div>`;
    $('#genericDialog .dlg-foot').hidden = true;
    openDialog($('#genericDialog'));
  }

  function openHealth(id) {
    const meta = {
      risk: { name: '工程风险', sub: '未销号风险清单', rows: [['丈亭堤段', '一般', '11-14 巡查发现', '整改中'], ['陶家路江右岸', '一般', '11-15 巡查发现', '待复核']] },
      model: { name: '模型接口', sub: '最近检测 14:20', rows: [['水库洪水预报调度模型', '正常', '14:20', '10/10'], ['平原洪水预报调度模型', '正常', '14:20', '10/10']] },
      plan: { name: '预设调度方案', sub: 'v3.2 · 共 12 套', rows: [['联合调度方案 v3.2', '启用', '11-14', '12 套'], ['四明湖单库预泄方案', '启用', '11-12', '3 套']] },
      case: { name: '历史洪水案例', sub: '已归档 36 例', rows: [['2024-09 台风“普拉桑”', '已归档', '2024-09', '可复盘'], ['2023-07 梅雨洪水', '已归档', '2023-07', '可复盘']] }
    };
    const h = D.health.find(x => x.id === id);
    if (h) {
      $('#genericTitle').textContent = h.name;
      // 副标题只表达统计范围，不出现平台名称
      $('#genericSub').textContent = h.window;
      $('#genericBody').innerHTML = `
        <div class="risk-kv" style="margin-bottom:10px">
          <div class="kv"><span class="k">当前值</span><div class="v">${h.value.toFixed(1)}<small>%</small></div></div>
          <div class="kv"><span class="k">分子</span><div class="v">${h.num.toLocaleString()}</div></div>
          <div class="kv"><span class="k">分母</span><div class="v">${h.den.toLocaleString()}</div></div>
          <div class="kv"><span class="k">统计时点</span><div class="v" style="font-size:14px">14:25</div></div>
        </div>
        <table class="dtable">
          <thead><tr><th>统计对象</th><th>状态</th><th>数据时刻</th><th>说明</th></tr></thead>
          <tbody>
            <tr><td class="nm">应收数测项</td><td>${h.num.toLocaleString()} 已报</td><td class="num">14:25</td><td>${h.den - h.num} 项缺测</td></tr>
            <tr><td class="nm">明细清单</td><td>进入筛选</td><td class="num">14:25</td><td>按来源与时间范围带入</td></tr>
          </tbody>
        </table>
        <div class="risk-note" style="margin-top:10px">三项比率分别按设备、测项、巡查任务统计，分母不混用；分母为 0 时显示「暂无统计对象」，不显示 0% 或 100%。</div>`;
    } else {
      const m = meta[id];
      if (!m) return;
      $('#genericTitle').textContent = m.name;
      $('#genericSub').textContent = m.sub;
      $('#genericBody').innerHTML = `<table class="dtable">
        <thead><tr><th>对象</th><th>状态</th><th>时间</th><th>备注</th></tr></thead>
        <tbody>${m.rows.map(r => `<tr><td class="nm">${r[0]}</td><td>${r[1]}</td><td class="num">${r[2]}</td><td>${r[3]}</td></tr>`).join('')}</tbody>
      </table>`;
    }
    $('#genericFoot').hidden = true;
    $('#genericDialog .dlg-foot').hidden = true;
    openDialog($('#genericDialog'));
  }

  let crossType = 'river';
  let crossRiver = 'yaojiang';
  let crossReservoir = 'siminghu';

  function crossConfig() {
    const t = dispatchTask();
    const adj = t ? (t.scn.peakAdj || 0) : 0;
    const withSection = p => {
      const sec = p.id ? D.sections.find(s => s.id === p.id) : null;
      return {
        ...p,
        level: sec ? sec.level : p.level,
        hist: sec ? sec.histMax : p.hist,
        peak: (sec ? sec.peak : p.peak) + adj,
        warn: sec ? sec.warn : p.warn,
        guar: sec ? sec.guar : p.guar,
        peakHour: p.peakHour || 24
      };
    };
    if (crossType === 'reservoir') {
      const r = D.reservoirs.find(x => x.id === crossReservoir) || D.reservoirs[0];
      const peak = r.level + (t ? t.scn.rise : 0.18);
      const points = [
        { s: 0, bed: r.level - 8, left: r.design + 0.7, right: r.design + 0.5, name: `${r.short}坝址` },
        { s: 2.4, bed: r.level - 6, left: r.design + 1.0, right: r.design + 0.8, name: `${r.short}库中` },
        { s: 4.8, bed: r.level - 3, left: r.design + 1.4, right: r.design + 1.1, name: `${r.short}库尾` }
      ].map(p => withSection({ ...p, level: r.level, hist: r.level + 0.35, peak, warn: r.flood, guar: r.design, peakHour: 24 }));
      return { name: `${r.name} · 库盆纵剖面`, points, kind: 'reservoir' };
    }
    const branchDefs = {
      houqing: [
        { s: 0, bed: 1.3, left: 4.2, right: 4.1, id: 'houqing', name: '候青江泵闸', level: 3.18, hist: 3.62, peak: 3.55, warn: 3.40, guar: 3.80 },
        { s: 1.6, bed: 0.8, left: 4.2, right: 4.0, id: 'chengqu', name: '余姚城区', level: 3.42, hist: 3.72, peak: 3.58 },
        { s: 3.2, bed: 0.5, left: 4.0, right: 3.9, id: 'xihanghe-gate', name: '西横河闸', level: 2.88, hist: 3.22, peak: 3.16, warn: 3.00, guar: 3.30 },
        { s: 4.8, bed: 0.4, left: 4.1, right: 4.0, name: '姚江汇入口', level: 3.42, hist: 3.72, peak: 3.62, warn: 3.60, guar: 3.90 }
      ],
      xihenghe: [
        { s: 0, bed: 1.1, left: 3.8, right: 3.6, id: 'xihanghe-gate', name: '西横河闸', level: 2.88, hist: 3.22, peak: 3.16, warn: 3.00, guar: 3.30 },
        { s: 1.2, bed: 0.8, left: 3.6, right: 3.5, id: 'xihenghe', name: '西横河', level: 2.86, hist: 3.14, peak: 3.02 },
        { s: 2.4, bed: 0.6, left: 3.5, right: 3.4, name: '城西片', level: 2.96, hist: 3.30, peak: 3.18, warn: 3.10, guar: 3.40 },
        { s: 3.6, bed: 0.4, left: 3.9, right: 3.7, name: '候青江汇入口', level: 3.18, hist: 3.48, peak: 3.36, warn: 3.30, guar: 3.60 }
      ]
    };
    if (crossRiver !== 'yaojiang') {
      return {
        name: crossRiver === 'houqing' ? '候青江支流 · 沿程纵剖面' : '西横河支流 · 沿程纵剖面',
        points: branchDefs[crossRiver].map((p, i) => withSection({ ...p, peakHour: 18 + i * 4 })),
        kind: 'river'
      };
    }
    const cs = D.crossSection;
    return {
      name: '姚江干流 · 蜀山 — 姚江大闸段',
      points: cs.points.map((p, i) => withSection({
        ...p,
        name: p.name || `沿程 K${p.s.toFixed(1)}`,
        level: cs.water[i], hist: cs.water[i] + 0.24, peak: cs.peakWater[i], peakHour: 18 + i * 3
      })),
      risk: cs.risk,
      kind: 'river'
    };
  }

  function crossLevelAt(p, hour) {
    if (!dispatchTask()) return p.level;
    const delta = p.peak - p.level;
    const ph = p.peakHour || 24;
    const factor = hour <= ph ? hour / ph : Math.max(0.2, 1 - ((hour - ph) / (72 - ph)) * 0.8);
    return p.level + delta * factor;
  }

  function crossChart(cfg) {
    const t = dispatchTask();
    const pts = cfg.points;
    const levels = pts.map(p => crossLevelAt(p, playHour));
    const W = 1320, H = 450, padL = 58, padR = 52, padT = 100, padB = 62;
    const maxS = pts[pts.length - 1].s || 1;
    const minE = Math.floor(Math.min(...pts.map(p => p.bed)) - 1);
    const maxE = Math.ceil(Math.max(...pts.flatMap(p => [p.left, p.right, p.hist, p.peak, p.level])) + 0.5);
    const x = s => padL + (s / maxS) * (W - padL - padR);
    const y = e => H - padB - ((e - minE) / (maxE - minE)) * (H - padT - padB);
    const line = getter => pts.map((p, i) => `${x(p.s)},${y(getter(p, i))}`).join(' ');
    const bed = line(p => p.bed);
    const left = line(p => p.left);
    const right = line(p => p.right);
    const measured = line(p => p.level);
    const current = line((p, i) => levels[i]);
    const history = line(p => p.hist);
    const terrainPoly = `${bed} ${x(maxS)},${y(minE)} ${x(0)},${y(minE)}`;
    const waterPoly = `${current} ${pts.map(p => `${x(p.s)},${y(p.bed)}`).reverse().join(' ')}`;
    const tickStep = (maxE - minE) / 5;
    const stateColor = (p, lv) => lv >= p.guar ? '#ff666a' : (lv >= p.warn ? '#f8c247' : '#12f1e8');
    return `<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="${cfg.name}沿程纵剖面">
      <defs>
        <linearGradient id="bedG" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="rgba(183,154,61,.76)"/><stop offset="1" stop-color="rgba(83,75,36,.9)"/></linearGradient>
        <linearGradient id="waterG" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="rgba(34,187,207,.6)"/><stop offset="1" stop-color="rgba(18,104,150,.2)"/></linearGradient>
      </defs>
      ${Array.from({ length: 6 }, (_, i) => {
        const e = minE + tickStep * i;
        return `<line x1="${padL}" y1="${y(e)}" x2="${W - padR}" y2="${y(e)}" stroke="rgba(109,217,226,.14)" stroke-dasharray="2 5"/>
          <text x="${padL - 10}" y="${y(e) + 4}" text-anchor="end" fill="#78a9bb" font-size="12">${e.toFixed(1)}</text>`;
      }).join('')}
      ${pts.map(p => `<line x1="${x(p.s)}" y1="${padT}" x2="${x(p.s)}" y2="${H - padB}" stroke="rgba(109,217,226,.07)"/>`).join('')}
      ${cfg.risk ? `<rect x="${x(cfg.risk.from)}" y="${padT}" width="${x(cfg.risk.to) - x(cfg.risk.from)}" height="${H - padT - padB}" fill="rgba(255,89,92,.075)"/>
        <text x="${x((cfg.risk.from + cfg.risk.to) / 2)}" y="${padT + 20}" text-anchor="middle" fill="#ff8588" font-size="12">${cfg.risk.label}</text>` : ''}
      <polygon points="${terrainPoly}" fill="url(#bedG)" opacity=".9"/>
      <polygon points="${waterPoly}" fill="url(#waterG)"/>
      <polyline points="${left}" fill="none" stroke="#7ffbf5" stroke-width="1.5"/>
      <polyline points="${right}" fill="none" stroke="#c18ae8" stroke-width="1.5"/>
      <polyline points="${bed}" fill="none" stroke="#f8c247" stroke-width="1.6"/>
      <polyline points="${measured}" fill="none" stroke="rgba(18,241,232,.5)" stroke-width="1.4"/>
      <polyline points="${history}" fill="none" stroke="#ff9d38" stroke-width="1.5" stroke-dasharray="5 5"/>
      ${t ? `<polyline points="${current}" fill="none" stroke="#74b9ff" stroke-width="2.4" stroke-dasharray="8 4"/>` : `<polyline points="${current}" fill="none" stroke="#12f1e8" stroke-width="2.4"/>`}
      ${pts.map((p, i) => {
        const px = x(p.s), py = y(levels[i]), color = stateColor(p, levels[i]);
        const attrs = p.id ? `data-section-id="${p.id}" role="button" tabindex="0" aria-label="定位${p.name}"` : '';
        return `<g class="profile-station" ${attrs}>
          <line x1="${px}" y1="72" x2="${px}" y2="${y(p.bed)}" stroke="${color}" stroke-opacity=".42" stroke-dasharray="3 5"/>
          <path d="M${px - 6} 66 L${px + 6} 66 L${px} 76 Z" fill="${color}"/>
          <text x="${px}" y="27" text-anchor="middle" fill="#e9feff" font-size="14" font-weight="600">${p.name}</text>
          <text x="${px}" y="48" text-anchor="middle" fill="#78a9bb" font-size="11">${t ? `最高水位 ${p.peak.toFixed(2)} m` : `历史最高 ${p.hist.toFixed(2)} m`}</text>
          <circle cx="${px}" cy="${py}" r="4.5" fill="${color}" stroke="#eaffff" stroke-width="1"/>
          <rect x="${px - 29}" y="${py - 31}" width="58" height="21" rx="3" fill="rgba(4,55,72,.94)" stroke="${color}" stroke-opacity=".55"/>
          <text x="${px}" y="${py - 16}" text-anchor="middle" fill="#e9feff" font-size="12" font-family="var(--font-num)">${levels[i].toFixed(2)}</text>
        </g>`;
      }).join('')}
      ${pts.map(p => `<text x="${x(p.s)}" y="${H - 31}" text-anchor="middle" fill="#78a9bb" font-size="11">${p.s.toFixed(1)}</text>
        <line x1="${x(p.s)}" y1="${H - 25}" x2="${x(p.s)}" y2="${H - 20}" stroke="rgba(109,217,226,.45)"/>`).join('')}
      <text x="${W - padR}" y="${H - 6}" text-anchor="end" fill="#78a9bb" font-size="11">里程（km）</text>
      <text x="8" y="84" fill="#78a9bb" font-size="11">高程（m）</text>
    </svg>`;
  }

  function crossSummary(cfg) {
    const t = dispatchTask();
    const levels = cfg.points.map(p => crossLevelAt(p, playHour));
    const overWarn = levels.filter((v, i) => v >= cfg.points[i].warn && v < cfg.points[i].guar).length;
    const overGuar = levels.filter((v, i) => v >= cfg.points[i].guar).length;
    const overHist = levels.filter((v, i) => v > cfg.points[i].hist).length;
    const maxLevel = Math.max(...levels);
    if (!t) {
      return `<strong>运行实况</strong><span>数据更新 14:20</span><span>超警戒 <b class="is-gold">${overWarn}</b> 个</span>
        <span>超保证 <b class="is-red">${overGuar}</b> 个</span><span>超历史最高 <b class="is-cyan">${overHist}</b> 个</span>
        <span class="profile-risk-focus">沿程最高 ${maxLevel.toFixed(2)} m</span>`;
    }
    return `<strong>风险研判</strong><span>${t.scn.name} · +${playHour}h</span><span>超警戒 <b class="is-gold">${overWarn}</b> 个</span>
      <span>超保证 <b class="is-red">${overGuar}</b> 个</span><span>超历史最高 <b class="is-cyan">${overHist}</b> 个</span>
      <span class="profile-risk-focus">当前沿程最高 ${maxLevel.toFixed(2)} m</span>`;
  }

  function updateCrossDynamic() {
    const chart = $('#crossChart');
    if (!chart) return;
    const cfg = crossConfig();
    chart.innerHTML = crossChart(cfg);
    $('#crossSummary').innerHTML = crossSummary(cfg);
    const range = $('#crossRange');
    if (range) {
      range.value = String(playHour);
      range.style.setProperty('--p', `${(playHour / 72 * 100).toFixed(1)}%`);
    }
    if ($('#crossNow')) $('#crossNow').textContent = `+${playHour}h`;
    if ($('#crossPlay')) $('#crossPlay').textContent = playing ? '暂停' : '播放';
  }

  function renderCrossDialog() {
    const dlg = $('#genericDialog');
    const t = dispatchTask();
    const cfg = crossConfig();
    const objects = crossType === 'river'
      ? [{ id: 'yaojiang', name: '姚江干流' }, { id: 'houqing', name: '候青江支流' }, { id: 'xihenghe', name: '西横河支流' }]
      : D.reservoirs.map(r => ({ id: r.id, name: r.name }));
    const selected = crossType === 'river' ? crossRiver : crossReservoir;
    $('#genericTitle').textContent = '纵剖面';
    $('#genericSub').textContent = `${cfg.name} · ${t ? '实时 + 未来72小时运行展望' : '实时运行'}`;
    $('#genericBody').innerHTML = `
      <div class="profile-longitudinal">
        <div class="profile-toolbar">
          <div class="profile-controls">
            <div class="profile-tabs" role="tablist" aria-label="纵剖面类型">
              <button class="${crossType === 'river' ? 'is-on' : ''}" data-cross-type="river" role="tab" aria-selected="${crossType === 'river'}">主要干支流</button>
              <button class="${crossType === 'reservoir' ? 'is-on' : ''}" data-cross-type="reservoir" role="tab" aria-selected="${crossType === 'reservoir'}">水库</button>
            </div>
            <select class="sel profile-object" id="crossObject" aria-label="纵剖面对象">
              ${objects.map(o => `<option value="${o.id}" ${o.id === selected ? 'selected' : ''}>${o.name}</option>`).join('')}
            </select>
          </div>
          <div class="profile-legend" aria-label="图例">
            <span><i style="--c:#f8c247"></i>河床高程</span><span><i style="--c:#7ffbf5"></i>左岸高程</span>
            <span><i style="--c:#c18ae8"></i>右岸高程</span><span><i style="--c:#12f1e8"></i>实测水位</span>
            <span><i class="is-dash" style="--c:#ff9d38"></i>历史最高</span>
            ${t ? '<span><i class="is-dash" style="--c:#74b9ff"></i>预报水位</span>' : ''}
          </div>
        </div>
        <div class="section-cross profile-chart" id="crossChart">${crossChart(cfg)}</div>
        <div class="profile-risk-summary" id="crossSummary">${crossSummary(cfg)}</div>
        ${t ? `<div class="profile-playbar">
          <button class="btn btn-sm is-gold" id="crossPlay">${playing ? '暂停' : '播放'}</button>
          <span class="pp-time">${t.scn.name} · 起报 ${t.scn.start}</span>
          <input id="crossRange" type="range" min="0" max="72" step="1" value="${playHour}" aria-label="纵剖面预报时刻">
          <select class="sel" id="crossSpeed" aria-label="播放倍速"><option value="1">1×</option><option value="2">2×</option><option value="4">4×</option></select>
          <span class="pp-now" id="crossNow">+${playHour}h</span>
        </div>` : ''}
      </div>`;
    $('#genericDialog .dlg-foot').hidden = false;
    $('#genericFoot').hidden = false;
    $('#genericFoot').textContent = '来源：工程档案／数据整编平台／模型平台 · 1985 国家高程基准';
    if (!dlg.open) openDialog(dlg);

    $$('[data-cross-type]', $('#genericBody')).forEach(b => b.addEventListener('click', () => {
      crossType = b.dataset.crossType;
      renderCrossDialog();
    }));
    $('#crossObject').addEventListener('change', e => {
      if (crossType === 'river') crossRiver = e.target.value;
      else crossReservoir = e.target.value;
      renderCrossDialog();
    });
    if ($('#crossRange')) $('#crossRange').addEventListener('input', e => {
      playHour = Number(e.target.value);
      updatePlaybar();
    });
    if ($('#crossPlay')) $('#crossPlay').addEventListener('click', () => {
      togglePlay();
      updateCrossDynamic();
    });
    if ($('#crossSpeed')) {
      $('#crossSpeed').value = String(speed);
      $('#crossSpeed').addEventListener('change', e => {
        speed = Number(e.target.value);
        if (playing) { clearInterval(playTimer); playing = false; togglePlay(); }
      });
    }
    $$('[data-section-id]', $('#genericBody')).forEach(el => {
      const locate = () => {
        const sec = D.sections.find(s => s.id === el.dataset.sectionId);
        window.MapView.locate(el.dataset.sectionId);
        toast(`已定位${sec?.name || '断面'}`);
      };
      el.addEventListener('click', locate);
      if (el.getAttribute('role') === 'button') el.addEventListener('keydown', e => {
        if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); locate(); }
      });
    });
  }

  function openCross() {
    renderCrossDialog();
  }

  function openConstraint() {
    $('#genericTitle').textContent = '承载约束';
    $('#genericSub').textContent = '水库调蓄／河道与堤防／平原排涝';
    const taskOn = Boolean(dispatchTask());
    $('#genericBody').innerHTML = `
      <div class="constraint-body">
        ${D.constraints.map(g => `
          <div class="cons-group">
            <div class="cons-head">${g.name}<span class="count">${g.count} 项</span></div>
            ${g.rows.map(r => {
              const forecastRow = !taskOn && (r.time === '预报' || String(r.why).includes('预报'));
              const why = forecastRow ? '按实测监视，预报峰值在选定预报任务后显示' : r.why;
              const time = forecastRow ? '实测' : r.time;
              return `<div class="cons-row" data-loc="${r.loc}"><span class="nm">${r.nm}</span><span class="why">${why}</span><span class="loc">定位 · ${time}</span></div>`;
            }).join('')}
          </div>`).join('')}
      </div>
      <div class="risk-note" style="margin-top:8px">首版采用定性限制清单：展示限制对象、限制原因、影响范围、观测或结果时刻与数据来源；不生成推测性结论，不将三类限制合成为一个全市结论。</div>`;
    $('#genericDialog .dlg-foot').hidden = false;
    $('#genericFoot').hidden = false;
    $('#genericFoot').textContent = '来源：物联网平台／模型平台／业务平台';
    openDialog($('#genericDialog'));
    $$('[data-loc]', $('#genericBody')).forEach(row => row.addEventListener('click', () => {
      window.MapView.locate(row.dataset.loc);
      $('#genericDialog').close();
      toast('已定位限制对象');
    }));
  }

  function openImpact() {
    const task = dispatchTask();
    $('#genericTitle').textContent = '降雨影响';
    $('#genericSub').textContent = task ? `${task.scn.name} · 起报 ${task.scn.start}` : '未来72小时 · 宁波气象';
    $('#genericBody').innerHTML = `
      <table class="dtable">
        <thead><tr><th>分区</th><th>面雨量</th><th>受影响对象</th><th>依据批次</th><th>状态</th></tr></thead>
        <tbody>
          <tr><td class="nm">南部山区</td><td class="num">42.6 mm</td><td>四明湖、梁辉水库库区</td><td>${task ? task.scn.name : '宁波气象'}</td><td><span class="chip ${task ? 'is-orange' : 'is-green'}" style="height:19px;font-size:10px">${task ? '超汛限风险' : '气象雨量'}</span></td></tr>
          <tr><td class="nm">姚江上游</td><td class="num">36.2 mm</td><td>丈亭、蜀山闸上断面</td><td>${task ? task.scn.name : '宁波气象'}</td><td><span class="chip ${task ? 'is-orange' : 'is-green'}" style="height:19px;font-size:10px">${task ? '超保证风险' : '气象雨量'}</span></td></tr>
          <tr><td class="nm">城区片</td><td class="num">31.8 mm</td><td>城区堤防、候青江泵闸</td><td>${task ? task.scn.name : '宁波气象'}</td><td><span class="chip is-green" style="height:19px;font-size:10px">${task ? '可控' : '气象雨量'}</span></td></tr>
          <tr><td class="nm">姚东</td><td class="num">28.4 mm</td><td>陆埠水库、姚江大闸上</td><td>${task ? task.scn.name : '宁波气象'}</td><td><span class="chip is-green" style="height:19px;font-size:10px">${task ? '可控' : '气象雨量'}</span></td></tr>
          <tr><td class="nm">姚西北</td><td class="num">22.6 mm</td><td>泗门泵站、陶家路江通道</td><td>${task ? task.scn.name : '宁波气象'}</td><td><span class="chip is-green" style="height:19px;font-size:10px">${task ? '可控' : '气象雨量'}</span></td></tr>
          <tr><td class="nm">姚北</td><td class="num">18.2 mm</td><td>临海浦闸、北排河网</td><td>${task ? task.scn.name : '宁波气象'}</td><td><span class="chip is-green" style="height:19px;font-size:10px">${task ? '可控' : '气象雨量'}</span></td></tr>
        </tbody>
      </table>
      <div class="risk-note" style="margin-top:8px">${task ? `${task.scn.name}起报 ${task.scn.start}，预报成果${task.scn.status}，仅作研判参考。` : '未选择预报任务，这里只显示气象面雨量，不展示预报调度风险。'}</div>`;
    $('#genericDialog .dlg-foot').hidden = false;
    $('#genericFoot').hidden = false;
    $('#genericFoot').textContent = '来源：宁波气象／模型平台';
    openDialog($('#genericDialog'));
  }

  /* ---------- 地图工具栏与面板 ---------- */
  function initMapUI() {
    window.MapView.init();

    document.addEventListener('mapopen', e => openObject(e.detail.id));
    document.addEventListener('mapviewchange', updateMapState);

    $$('.scope').forEach(b => b.addEventListener('click', () => {
      window.MapView.setView(b.dataset.scope);
      toast(b.dataset.scope === 'north' ? '已切换北排二期视角 · 按知识拓扑 C03 链路展示' : '已切换全市视角');
    }));

    $$('[data-topic]').forEach(b => b.addEventListener('click', () => {
      if (b.dataset.topic === '态势总览') {
        location.href = '../态势总览/index.html';
        return;
      }
      if (b.dataset.topic === '四预推演') {
        location.href = `../四预推演/index.html${activeScenario ? `?scn=${encodeURIComponent(activeScenario)}` : ''}`;
        return;
      }
      if (b.dataset.topic === '综合监测' || b.dataset.topic.startsWith('综合监测')) {
        location.href = '../综合监测/index.html';
        return;
      }
      if (b.dataset.topic === '智能播报') {
        setBroadcastExpand(true);
        return;
      }
      toast(`演示原型已实现态势总览、综合监测与四预推演；${b.dataset.topic}沿用项目既有页面`);
    }));

    const btnBroadcastMore = $('#btnBroadcastMore');
    if (btnBroadcastMore) btnBroadcastMore.addEventListener('click', toggleBroadcastExpand);

    const pops = ['popLayers', 'popLegend', 'popTools', 'popBase', 'popConstraint', 'popSchemes'];
    function closePops(except) {
      pops.forEach(id => {
        if (id === except) return;
        const el = document.getElementById(id);
        if (el) el.hidden = true;
        const btn = document.querySelector(`[data-pop="${id}"]`);
        if (btn) {
          btn.classList.remove('is-on');
          btn.setAttribute('aria-expanded', 'false');
        }
      });
    }
    $$('[data-pop]').forEach(btn => btn.addEventListener('click', e => {
      e.stopPropagation();
      const id = btn.dataset.pop;
      const el = document.getElementById(id);
      const willOpen = el.hidden;
      closePops(id);
      el.hidden = !willOpen;
      btn.classList.toggle('is-on', willOpen);
      btn.setAttribute('aria-expanded', willOpen ? 'true' : 'false');
      // 点开预报方案即同步最新后台推送与滚动方案并默认选中，调度总览仍保持实况
      if (willOpen && id === 'popSchemes') {
        syncBackendSchemes({ autoSelect: false, notify: false });
        ensureApprovedSchemeSelected({ silent: true });
      }
    }));

    document.addEventListener('click', e => {
      if (e.target.closest('.map-pop') || e.target.closest('[data-pop]') || e.target.closest('.map-toolbar')) return;
      closePops();
    });

    $('#btnReset').addEventListener('click', () => {
      window.MapView.reset();
      closePops();
      toast('已恢复当前视角默认范围，图层勾选保持有效');
    });

    $('#btnGh').addEventListener('click', e => {
      window.MapView.toggleGh(e.currentTarget);
      toast('概化图叠加已切换');
    });

    $$('.base-list [data-base]').forEach(b => b.addEventListener('click', () => {
      window.MapView.setBase(b.dataset.base);
      toast(`底图切换为${b.textContent.trim()}`);
    }));

    $('#toolSearchBtn').addEventListener('click', runSearch);
    $('#toolSearch').addEventListener('keydown', e => { if (e.key === 'Enter') runSearch(); });

    function runSearch() {
      const q = $('#toolSearch').value.trim();
      const pool = [...D.mapObjects, ...(D.stations || []), ...D.sections];
      const list = pool.filter(o => !q || o.name.includes(q)).slice(0, 8);
      $('#toolResult').innerHTML = list.length
        ? list.map(o => `<button data-loc-id="${o.id}">${o.name} · ${o.value}${o.unit}</button>`).join('')
        : '<div class="muted" style="padding:4px 6px">未找到匹配对象</div>';
      $$('[data-loc-id]', $('#toolResult')).forEach(b => b.addEventListener('click', () => {
        window.MapView.locate(b.dataset.locId);
        toast(`已定位${b.textContent.split(' · ')[0]}`);
      }));
    }

    function bindMeasure(id, mode, onTip) {
      const btn = document.getElementById(id);
      if (!btn) return;
      btn.addEventListener('click', () => {
        const on = !btn.classList.contains('is-on');
        ['toolMeasure', 'toolMeasureLine', 'toolMeasureArea'].forEach(key => {
          const el = document.getElementById(key);
          if (el) el.classList.toggle('is-on', on && el === btn);
        });
        window.MapView.setMeasure(on ? mode : false);
        toast(on ? onTip : '已结束测量');
      });
    }
    bindMeasure('toolMeasure', 'line', '测线：在地图上依次点选两点');
    bindMeasure('toolMeasureLine', 'line', '测线：在地图上依次点选两点');
    bindMeasure('toolMeasureArea', 'area', '测面：依次点选边界顶点');

    $$('[data-open]').forEach(b => b.addEventListener('click', () => handleOpen(b.dataset.open)));

    // 右上角工具组：页面最大化 / 智能体 / 业务后台 / 退出登录
    $('#btnFull').addEventListener('click', () => {
      if (!document.fullscreenElement) document.documentElement.requestFullscreen?.().catch(() => toast('当前环境不支持全屏'));
      else document.exitFullscreen?.();
    });

    $('#btnAgent').addEventListener('click', () => {
      setBroadcastExpand(true);
      const input = $('#askInput');
      if (input) input.focus();
    });

    $('#btnAdmin').addEventListener('click', () => {
      // 大屏与业务后台同源：写入演示登录态模拟单点登录，点击后直达业务工作台
      try {
        localStorage.setItem('arco-pro-user-status', 'login');
        sessionStorage.setItem('arco-pro-user-status', 'login');
      } catch (_) { /* 存储不可用时由后台登录页兜底 */ }
      const url = '../../admin/dashboard.html';
      const win = window.open(url, '_blank');
      if (win) win.opener = null;
      else window.location.href = url;
    });

    $('#btnLogout').addEventListener('click', () => {
      toast('正在退出登录');
      try {
        localStorage.removeItem('arco-pro-user-status');
        sessionStorage.removeItem('arco-pro-user-status');
      } catch (_) { /* ignore */ }
      setTimeout(() => { window.location.href = '../../admin/login-cover.html'; }, 600);
    });
  }

  function handleOpen(kind) {
    if (kind === 'cross') openCross();
    else if (kind === 'constraint') openConstraint();
    else if (kind === 'impact') openImpact();
    else if (kind === 'evidence') openEvidence();
    else toast('演示原型：该入口沿用业务平台对应页面');
  }

  /* ---------- 播放条事件 ---------- */
  function initPlaybar() {
    $('#pbPlay').addEventListener('click', togglePlay);
    $('#pbRange').addEventListener('input', e => {
      playHour = Number(e.target.value);
      updatePlaybar();
    });
    $('#pbSpeed').addEventListener('change', e => {
      speed = Number(e.target.value);
      if (playing) { clearInterval(playTimer); playing = false; togglePlay(); }
    });
    $('#pbLive').addEventListener('click', live);
  }

  /* ---------- 工具 ---------- */
  function escapeHtml(s) {
    return s.replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  }

  /* ---------- 启动 ---------- */
  function openRain(s) {
    const rain = Number(s.period != null ? s.period : s.rain) || 0;
    const o = {
      id: s.id,
      type: 'rain',
      name: /站$/.test(s.name) ? s.name : `${s.name}雨量站`,
      code: String(s.id || '').toUpperCase(),
      items: ['rain'],
      rain,
      rainWindow: '统计时段',
      online: true,
      x: s.x,
      y: s.y,
      section: null,
      videos: []
    };
    openedObjectId = o.id;
    $('#objDialog').classList.remove('is-media', 'is-engineering');
    $('#objTitle').textContent = o.name;
    $('#objSub').textContent = '';
    openStationDetail(o, null);
  }

  window.SituationApp = { openObject, openRain, initMapUI };

  function boot() {
    // 综合监测复用本文件的地图要素弹窗，不启动态势总览自己的面板
    if (!document.getElementById('wxTitle')) {
      bindDialogs();
      bindRiskSwitch();
      if (document.getElementById('warnPill')) {
        renderMapStatusBanner();
        if (sceneMode !== 'daily') {
          bulletinTimer = setInterval(() => {
            bulletinIdx = (bulletinIdx + 1) % TYPHOON_BULLETINS.length;
            renderMapStatusBanner();
          }, 6000);
        }
      }
      return;
    }
    fitScreen();
    window.addEventListener('resize', fitScreen);
    tickClock();
    setInterval(tickClock, 1000);

    renderWeather();
    initDispatch();
    renderAgent();
    syncBackendSchemes({ autoSelect: false, notify: false });
    initSceneUI();
    initHealth();
    initPlaybar();
    bindDialogs();
    bindRiskSwitch();
    initMapUI();

    window.addEventListener('storage', e => {
      if (e.key === BIGSCREEN_BRIDGE_KEY) {
        syncBackendSchemes({ autoSelect: true, notify: true });
      }
    });

    window.addEventListener('keydown', e => {
      if (e.key === 'Escape') {
        $$('.map-pop').forEach(p => { if (!['popLayers', 'popLegend'].includes(p.id)) p.hidden = true; });
      }
    });
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
  else boot();
})();
