/* 四预推演 · 页面逻辑
   数据与地图复用态势总览模块：window.DEMO / window.GEO / window.Charts / window.MapView
   本页只做「预报 → 预警 → 预演 → 预案」推演编排；所有数据均为演示示意。 */
window.App = (() => {
  'use strict';
  const D = window.DEMO;
  const GEO = window.GEO;
  const $ = s => document.querySelector(s);
  const $$ = s => [...document.querySelectorAll(s)];

  const START = new Date(2026, 10, 15, 8, 0); // 起报 11-15 08:00

  /* ---------- 推演参数（演示工况） ---------- */
  const SCN = {
    base: { name: '基准预演方案', rain: D.scenarios.find(s => s.id === 'base').rain, adj: 0, atDelta: 0, rise: 0.18 },
    p30: { name: '基准预演方案 +30mm', rain: D.scenarios.find(s => s.id === 'p30').rain, adj: 0.08, atDelta: -1, rise: 0.30 },
    p50: { name: '基准预演方案 +50mm', rain: D.scenarios.find(s => s.id === 'p50').rain, adj: 0.15, atDelta: -2, rise: 0.42 }
  };
  /* 调度批次：一个预报任务下预设三个批次（重演站点：丈亭，达标判据 = 峰值 ≤ 保证水位） */
  const PLANS = {
    plan1: { name: '方案一 · 现状规程', peakOff: 0, dur: { base: 9.5, p30: 12.0, p50: 14.5 }, measure: '按现行规程调度，四库按控制水位运行' },
    plan2: { name: '方案二 · 预泄预降', peakOff: -0.20, dur: { base: 2.0, p30: 5.5, p50: 8.0 }, measure: '四库预泄预降 0.2m，泵站满负荷强排' },
    plan3: { name: '方案三 · 预泄 + 强排组合', peakOff: -0.28, dur: { base: 0, p30: 2.5, p50: 4.5 }, measure: '四库预泄预降 0.28m，闸泵联排、错峰下泄' }
  };

  const state = {
    scn: 'base', plan: 'plan2', hour: 0, playing: false, timer: null, stage: 'fc',
    alertSteps: {}, tasks: {}
  };

  /* ---------- 工具 ---------- */
  const pad2 = n => String(n).padStart(2, '0');
  const parseAt = str => {
    const [md, hm] = str.split(' ');
    const [m, d] = md.split('-').map(Number);
    const [h, mi] = hm.split(':').map(Number);
    return new Date(2026, m - 1, d, h, mi);
  };
  const diffH = date => Math.round((date - START) / 36e5);
  const fmt1 = n => (Math.round(n * 100) / 100).toFixed(2);
  const smooth = t => t * t * (3 - 2 * t);

  /* 预报峰值 = 基准值 + 工况雨量修正（模型预报成果，不含调度削峰）。
     调度方案的削峰量只作用于方案对比表中的「预测最高水位」与总结结论，
     避免出现「当前水位 > 预报峰值」的口径矛盾。 */
  const peakOf = sec => sec.peak + SCN[state.scn].adj;
  const peakAtOf = sec => new Date(parseAt(sec.peakAt).getTime() + SCN[state.scn].atDelta * 36e5);
  const statusOf = (v, sec) => v > sec.guar ? 'guar' : v > sec.warn ? 'warn' : 'safe';
  const STC = { guar: '#ff595c', warn: '#ffdf6e', safe: '#22bbcf' };
  const STL = { guar: '超保证', warn: '超警戒', safe: '警戒以下' };
  const ALERT_STAGES = ['待生成', '已生成', '已复核', '已发布', '已反馈'];
  const ALERT_ACTIONS = ['生成', '复核', '发布', '反馈'];
  /* 标签避让：dx/dy 为标签框「底边中点」相对断面点的位移，引线由断面点连到该锚点。
     六个断面在城区段密集，按左上/左下/右上错位摆放，避免相互压盖同名注记 */
  const TAG_OFF = {
    linhaipu: { dx: 0, dy: -26 },
    xihenghe: { dx: -6, dy: -30 },
    chengqu: { dx: -96, dy: -18 },
    shushan: { dx: 2, dy: -30 },
    zhangting: { dx: 112, dy: -4 },
    yaojiangzha: { dx: 34, dy: -8 }
  };

  function startLevel(sec) {
    const st = D.stations.find(s => s.id === (sec.stationIds || [])[0]);
    return st ? st.level : sec.warn - 0.2;
  }
  /* 预演过程水位：实测起涨 → 峰值（峰现时间）→ 回落 */
  function levelAt(sec, h) {
    const start = startLevel(sec);
    const peak = peakOf(sec);
    const tp = Math.min(70, Math.max(2, diffH(peakAtOf(sec))));
    if (h <= 0) return start;
    if (h < tp) return start + (peak - start) * smooth(h / tp);
    const end = Math.min(start, sec.warn - 0.15);
    const k = Math.min(1, (h - tp) / Math.max(6, 72 - tp));
    return peak + (end - peak) * k;
  }
  /* 预警断面：沿用态势总览的审定清单（D.scenarioRiskIds），保证两页口径一致 */
  const riskSecs = () => D.scenarioRiskIds[state.scn]
    .map(id => D.sections.find(s => s.id === id)).filter(Boolean);
  /* 某一时刻的风险河段长度：按风险断面当前水位对应堤防长度累计 */
  function liveRisk(h) {
    let guar = 0, warn = 0, cnt = 0;
    const total = D.sections.reduce((n, s) => n + (s.leveeLen || 0), 0);
    riskSecs().forEach(sec => {
      const st = statusOf(levelAt(sec, h), sec);
      if (st === 'guar') { guar += sec.leveeLen || 0; cnt += 1; }
      else if (st === 'warn') { warn += sec.leveeLen || 0; cnt += 1; }
    });
    return { guar, warn, safe: Math.max(0, total - guar - warn), total, cnt };
  }
  let toastTimer = null;
  function toast(msg) {
    const el = $('#toast');
    el.textContent = msg;
    el.classList.add('is-show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => el.classList.remove('is-show'), 2600);
  }

  /* ---------- 1920×1080 等比缩放（与态势总览一致） ---------- */
  function fitScreen() {
    const s = Math.min(window.innerWidth / 1920, window.innerHeight / 1080);
    $('#screen').style.transform =
      `translate(${(window.innerWidth - 1920 * s) / 2}px, ${(window.innerHeight - 1080 * s) / 2}px) scale(${s})`;
  }

  /* ---------- 顶部时钟 ---------- */
  const WEEK = ['星期日', '星期一', '星期二', '星期三', '星期四', '星期五', '星期六'];
  function tick() {
    const n = new Date();
    $('#dateText').textContent = `${n.getFullYear()}年${n.getMonth() + 1}月${n.getDate()}日 ${WEEK[n.getDay()]}`;
    $('#timeText').textContent = `${pad2(n.getHours())}:${pad2(n.getMinutes())}:${pad2(n.getSeconds())}`;
  }

  /* ---------- 面板一：预报清单 ---------- */
  function renderChips() {
    $('#scnChips').innerHTML = Object.keys(SCN).map(id =>
      `<button class="scn-chip${id === state.scn ? ' is-on' : ''}" data-scn="${id}" aria-pressed="${id === state.scn}">${SCN[id].name}</button>`
    ).join('');
  }
  function renderFacts() {
    const s = SCN[state.scn];
    const f = D.forecast[state.scn];
    /* 面雨量与风险断面已在降雨分布、洪水预演面板呈现，此处只留本次预报的基本口径 */
    const cells = [
      { k: '起报时间', v: '<span class="num">11-15 08:00</span>' },
      { k: '预见期', v: '未来 <span class="num">72</span> h' }
    ];
    $('#scnFacts').innerHTML = cells.map(c =>
      `<div class="cell"><span class="k">${c.k}</span><span class="v">${c.v}</span></div>`).join('');
    $('#scnNote').innerHTML = `<b>研判</b>${f.overview.summary}`;
    $('#scnNote').title = f.overview.summary;
  }

  /* ---------- 面板二：降雨分布 ---------- */
  /* 剩余预报累计：按降雨趋势中各时段权重积分，播放推进时已落地时段从累计中扣除 */
  function rainRemain() {
    const rt = D.rainTrend;
    const idx = [];
    for (let i = rt.forecastFrom; i < rt.values.length; i++) idx.push(i);
    const seg = 72 / idx.length;
    const totalW = idx.reduce((n, i) => n + rt.values[i], 0) || 1;
    let remainW = 0;
    idx.forEach((i, k) => {
      const st = k * seg, ed = st + seg;
      if (state.hour <= st) remainW += rt.values[i];
      else if (state.hour < ed) remainW += rt.values[i] * (ed - state.hour) / seg;
    });
    return SCN[state.scn].rain * remainW / totalW;
  }
  function renderRainKpi() {
    const add = SCN[state.scn].rain - SCN.base.rain;
    $('#rainLabel').textContent = state.hour >= 72
      ? '预报累计面雨量（已结束）'
      : `预报累计面雨量 · 剩余 ${72 - state.hour}h`;
    $('#rainValue').textContent = rainRemain().toFixed(1);
    $('#rainDelta').textContent = add > 0 ? `较基准 +${add.toFixed(0)} mm` : '';
  }
  function renderRain() {
    const s = SCN[state.scn];
    renderRainKpi();
    const add = s.rain - SCN.base.rain;
    const rt = D.rainTrend;
    const futureCnt = rt.values.length - rt.forecastFrom;
    const values = rt.values.map((v, i) => i >= rt.forecastFrom ? v + add / futureCnt : v);
    /* 按容器实测高度绘制：不设过高的下限，避免 SVG 高于容器导致横轴刻度被裁 */
    const box = $('#rainTrendChart');
    const hgt = Math.max(64, Math.round(box.clientHeight || 150));
    Charts.bars(box, { labels: rt.labels, values, forecastFrom: rt.forecastFrom, height: hgt });
  }

  /* ---------- 面板三：洪水预演 ---------- */
  /* 四类阈值站点统计：以水位站为口径（并非所有水位站都有断面数据，无断面关联的站不参与判别），
     断面类判超警戒/超保证，水库判超汛限/超设计，均随播放时刻推进 */
  const RISK_CATS = [
    { k: 'warn', name: '超警戒', scope: '水位站', color: '#ffe27a' },
    { k: 'guar', name: '超保证', scope: '水位站', color: '#ff9d38' },
    { k: 'flood', name: '超汛限', scope: '水库', color: '#f8c247' },
    { k: 'design', name: '超设计', scope: '水库', color: '#ff595c' }
  ];
  /* 水库水位过程：起涨 → +24h 峰现 → 退水，涨落幅度随工况雨量放大 */
  function reservoirLevelAt(res, h) {
    const rise = SCN[state.scn].rise || 0;
    const peak = res.level + rise;
    const tp = 24;
    if (h <= 0) return res.level;
    if (h < tp) return res.level + (peak - res.level) * smooth(h / tp);
    const end = res.level - rise * 0.55;
    return peak + (end - peak) * Math.min(1, (h - tp) / 48);
  }
  /* 水位站阈值台账：一个水位计只归属一个断面，用该断面阈值；未关联断面的不参与统计 */
  function stationThresholds(st) {
    const sec = st.section ? D.sections.find(x => x.id === st.section) : null;
    return sec ? { warn: sec.warn, guar: sec.guar } : null;
  }
  function limitStats(h) {
    const out = { warn: 0, guar: 0, flood: 0, design: 0 };
    D.stations.filter(st => (st.items || []).includes('level')).forEach(st => {
      const th = stationThresholds(st);
      if (!th) return;
      const sec = D.sections.find(x => x.id === st.section);
      const v = levelAt(sec, h);
      if (v > th.warn) out.warn += 1;
      if (v > th.guar) out.guar += 1;
    });
    /* 水库以起报时的运行状态为基线：已判定超汛限的继续计入，未超的须高于起报水位才算新增 */
    D.reservoirs.forEach(res => {
      const v = reservoirLevelAt(res, h);
      if (v > Math.max(res.flood, res.level) || (res.status || '').includes('超汛限')) out.flood += 1;
      if (v > res.design) out.design += 1;
    });
    return out;
  }
  function renderSteps() {
    const st = limitStats(state.hour);
    $('#fourSteps').innerHTML = RISK_CATS.map(c => {
      const n = st[c.k];
      return `<div class="step-node${n ? ' is-hit' : ''}" style="--risk:${c.color}" data-cat="${c.k}">
        <span class="step-dot">${n}</span>
        <span class="step-name">${c.name}</span>
        <span class="step-cnt">${c.scope}</span>
      </div>`;
    }).join('');
    const stEl = $('#simState');
    if (state.stage === 'fc') { stEl.textContent = '待推演'; stEl.className = 'sub-state'; }
    else if (state.stage === 'yy') { stEl.textContent = `预演中 +${state.hour}h`; stEl.className = 'sub-state is-gold'; }
    else { stEl.textContent = '预演完成 · 预案待执行'; stEl.className = 'sub-state is-green'; }
  }
  function renderRisk() {
    const total = D.sections.reduce((n, s) => n + (s.leveeLen || 0), 0);
    let guar = 0, warn = 0;
    /* 只统计预警断面在预报峰值下的堤防长度，与「风险断面 N 处」口径一致 */
    riskSecs().forEach(s => {
      const st = statusOf(peakOf(s), s);
      if (st === 'guar') guar += s.leveeLen || 0;
      else if (st === 'warn') warn += s.leveeLen || 0;
    });
    const safe = Math.max(0, total - guar - warn);
    const pc = v => `${(v / total * 100).toFixed(1)}%`;
    $('#riskSub').textContent = `累计 ${total.toFixed(1)} km · 预报峰值`;
    $('#riskBar').innerHTML = `
      <span class="seg guar" style="width:${pc(guar)}" title="超保证 ${guar.toFixed(1)} km"></span>
      <span class="seg warn" style="width:${pc(warn)}" title="超警戒 ${warn.toFixed(1)} km"></span>
      <span class="seg safe" style="width:${pc(safe)}" title="警戒以下 ${safe.toFixed(1)} km"></span>`;
    $('#riskLegend').innerHTML = `
      <span class="li"><i style="background:#c2333a"></i>超保证 <b>${guar.toFixed(1)}</b> km</span>
      <span class="li"><i style="background:#d9a934"></i>超警戒 <b>${warn.toFixed(1)}</b> km</span>
      <span class="li"><i style="background:#1b7f9c"></i>警戒以下 <b>${safe.toFixed(1)}</b> km</span>`;
  }

  /* ---------- 面板四：调度总结 ---------- */
  function renderSummary() {
    const f = D.forecast[state.scn];
    const pick = (arr, k) => (arr || []).find(m => m.k.includes(k)) || { v: '—', u: '' };
    const cut = pick(f.overview.metrics, '削峰率');
    const store = pick(f.reservoir.metrics, '拦蓄');
    const items = [
      { ico: '#i-gate', num: D.overview.exec.gateTotal, unit: '座', label: '参与水闸' },
      { ico: '#i-pump', num: D.overview.exec.pumpTotal, unit: '台', label: '联排泵站' },
      { ico: '#i-drop', num: cut.v, unit: cut.u, label: '预计削峰率' },
      { ico: '#i-reservoir', num: store.v, unit: store.u.replace('万', ''), label: '可拦蓄水量' }
    ];
    $('#sumGrid').innerHTML = items.map(it => `
      <div class="sum-item">
        <span class="sum-ico"><svg><use href="${it.ico}"/></svg></span>
        <span class="sum-num">${it.num}<small>${it.unit}</small></span>
        <span class="sum-label">${it.label}</span>
      </div>`).join('');

    $('#sumPlan').textContent = PLANS[state.plan].name;
    const zt = D.sections.find(s => s.id === 'zhangting');
    const base = zt.peak + SCN[state.scn].adj;
    const p1 = base + PLANS.plan1.peakOff;
    const p2 = base + PLANS.plan2.peakOff;
    const p3 = base + PLANS.plan3.peakOff;
    const d1 = PLANS.plan1.dur[state.scn], d2 = PLANS.plan2.dur[state.scn], d3 = PLANS.plan3.dur[state.scn];
    const over = p2 - zt.guar;
    let note;
    if (state.plan === 'plan3') {
      const ok3 = p3 <= zt.guar;
      note = ok3
        ? `<b>方案三</b>通过四库预泄与闸泵联排，把丈亭峰值压到 ${fmt1(p3)} m，低于保证水位 ${zt.guar.toFixed(2)} m，最大超警时长归零，建议作为优先执行批次。`
        : `<b>方案三</b>峰值 ${fmt1(p3)} m 仍超保证 ${fmt1(p3 - zt.guar)} m，建议在方案三基础上追加非常强排与堤防分段值守。`;
    } else if (state.plan === 'plan2' && over <= 0) {
      note = `<b>方案二</b>把丈亭峰值压到 ${fmt1(p2)} m，低于保证水位 ${zt.guar.toFixed(2)} m；最大超警时长 ${d1}h → ${d2}h，建议按方案二执行联合调度。`;
    } else if (state.plan === 'plan2') {
      note = `<b>方案二</b>峰值 ${fmt1(p2)} m 仍超保证 ${fmt1(over)} m，建议追加四库预泄与泵站满排，并落实堤防分段值守。`;
    } else {
      note = `<b>方案一</b>峰值 ${fmt1(p1)} m，超保证 ${fmt1(p1 - zt.guar)} m、超警 ${d1}h，未达调度目标，建议切换方案二或方案三。`;
    }
    $('#sumNote').innerHTML = note;
  }

  /* ---------- 调度批次表（并入播放条，点击批次名滑出） ---------- */
  function renderPlans() {
    const zt = D.sections.find(s => s.id === 'zhangting');
    $('#planSub').textContent = `演示工况 · ${SCN[state.scn].name}`;
    /* 播放条上的批次名随选中批次同步 */
    $('#pbName').textContent = PLANS[state.plan].name;
    $('#planRows').innerHTML = Object.keys(PLANS).map(pid => {
      const p = PLANS[pid];
      const peak = zt.peak + SCN[state.scn].adj + p.peakOff;
      const dur = p.dur[state.scn];
      const ok = peak <= zt.guar;
      return `<tr data-plan="${pid}" class="${pid === state.plan ? 'is-on' : ''}">
        <td class="plan-name">${p.name.split(' · ')[0]}<small>${p.name.split(' · ')[1]}</small></td>
        <td><span class="num">${fmt1(peak)}</span><small>m</small></td>
        <td><span class="num">${dur.toFixed(1)}</span><small>h</small></td>
        <td><span class="tag ${ok ? 'ok' : 'no'}">${ok ? '达到目标' : '未达目标'}</span></td>
      </tr>`;
    }).join('');
  }

  /* ---------- 地图层：预报标签 + 风险河段 ---------- */
  let fcLayer = null;
  function buildFcLayer() {
    fcLayer = document.createElementNS('http://www.w3.org/2000/svg', 'g');
    fcLayer.id = 'fcLayer';
    /* 挂到相机组内，跟随后续平移/缩放/旋转，避免拖动地图时标签与河段脱图 */
    const host = $('#mapSvg').querySelector('#camera-all') || $('#mapSvg');
    host.appendChild(fcLayer);
    renderInundation();
    renderTags();
    renderRiskRiver();
  }

  /* 淹没范围为演示模型面：以风险断面为中心，随当前水位起涨、峰后回落。 */
  function inundationAt(h) {
    return riskSecs().map(sec => {
      const cur = levelAt(sec, h);
      const base = sec.warn - 0.3;
      const k = Math.min(1, Math.max(0, (cur - base) / Math.max(0.2, peakOf(sec) - base)));
      return { sec, k, st: statusOf(cur, sec), area: 0.12 + 1.48 * k };
    });
  }
  function renderInundation() {
    if (!fcLayer) return;
    fcLayer.querySelectorAll('.fc-inund').forEach(el => el.remove());
    const NS = 'http://www.w3.org/2000/svg';
    const g = document.createElementNS(NS, 'g');
    g.setAttribute('class', 'fc-inund');
    inundationAt(state.hour).forEach(({ sec, k, st }) => {
      if (k <= 0.02) return;
      const rx = 24 + 44 * k, ry = 13 + 27 * k;
      const item = document.createElementNS(NS, 'g');
      item.setAttribute('transform', `translate(${sec.x} ${sec.y}) rotate(-12)`);
      item.innerHTML = `
        <ellipse class="inund-outer" rx="${rx.toFixed(1)}" ry="${ry.toFixed(1)}" fill="${STC[st]}" fill-opacity=".10" stroke="${STC[st]}" stroke-opacity=".58"/>
        <ellipse class="inund-inner" rx="${(rx * .66).toFixed(1)}" ry="${(ry * .66).toFixed(1)}" fill="${STC[st]}" fill-opacity=".10"/>`;
      g.appendChild(item);
    });
    fcLayer.insertBefore(g, fcLayer.firstChild);
    syncFcVisibility();
  }
  /* 紧凑标签卡：104×34，两行显示「站名 + 预报峰值 / 当前水位」，用引线回连断面点 */
  const TAG_W = 104, TAG_H = 34;
  function renderTags() {
    if (!fcLayer) return;
    fcLayer.querySelectorAll('.fc-tag').forEach(el => el.remove());
    const frag = document.createDocumentFragment();
    const NS = 'http://www.w3.org/2000/svg';
    D.sections.forEach(sec => {
      const peak = peakOf(sec);
      const cur = levelAt(sec, state.hour);
      const st = statusOf(cur, sec);
      const off = TAG_OFF[sec.id] || { dx: 0, dy: -34 };
      const g = document.createElementNS(NS, 'g');
      g.setAttribute('class', `fc-tag is-${st}`);
      g.setAttribute('transform', `translate(${sec.x} ${sec.y})`);
      g.dataset.id = sec.id;
      g.innerHTML = `
        <line class="tag-lead" x1="0" y1="0" x2="${off.dx}" y2="${off.dy}"/>
        <circle class="tag-dot" cx="0" cy="0" r="2.6"/>
        <g class="tag-box" transform="translate(${off.dx} ${off.dy})">
          <rect class="tag-bg" x="${-TAG_W / 2}" y="${-TAG_H}" width="${TAG_W}" height="${TAG_H}" rx="3"/>
          <rect class="tag-strip" x="${-TAG_W / 2}" y="${-TAG_H}" width="${TAG_W}" height="3" fill="${STC[st]}"/>
          <text class="t-name" x="${-TAG_W / 2 + 8}" y="-21">${sec.short}站</text>
          <text class="t-peak" x="${TAG_W / 2 - 8}" y="-21" text-anchor="end">峰 ${fmt1(peak)}</text>
          <text class="t-cur" x="${-TAG_W / 2 + 8}" y="-6">当前 <tspan class="tn-cur">${fmt1(cur)}</tspan> m</text>
        </g>`;
      g.addEventListener('click', () => { MapView.locate(sec.id); openSection(sec); });
      frag.appendChild(g);
    });
    fcLayer.appendChild(frag);
    syncFcVisibility();
  }
  /* 风险河段：沿干流等距采样，仅保留落在超警断面影响半径内的河段，按状态分段着色 */
  const RISK_R = 58;      // 影响半径（地图单位，约 2 km 河段）
  const RISK_STEP = 7;    // 采样步长
  function renderRiskRiver() {
    if (!fcLayer) return;
    fcLayer.querySelectorAll('.fc-risk').forEach(el => el.remove());
    const secs = riskSecs().map(sec => ({ x: sec.x, y: sec.y, st: statusOf(peakOf(sec), sec) }));
    if (!secs.length) return;
    const NS = 'http://www.w3.org/2000/svg';
    const meas = document.createElementNS(NS, 'path');
    meas.setAttribute('visibility', 'hidden');
    fcLayer.appendChild(meas);
    const frag = document.createDocumentFragment();
    const drawRun = (pts, st) => {
      const d = pts.map((p, i) => `${i ? 'L' : 'M'}${p.x.toFixed(1)} ${p.y.toFixed(1)}`).join('');
      const g = document.createElementNS(NS, 'g');
      g.setAttribute('class', 'fc-risk');
      [['pre', '28', 'rgba(127,251,245,.16)'], ['halo', '16', STC[st]], ['core flow', '6', STC[st]]]
        .forEach(([cls, w, color]) => {
          const p = document.createElementNS(NS, 'path');
          p.setAttribute('class', `fc-risk-glow ${cls}`);
          p.setAttribute('d', d);
          p.setAttribute('stroke-width', w);
          p.setAttribute('stroke', color);
          g.appendChild(p);
        });
      return g;
    };
    (GEO.rivers || []).filter(r => r.w >= 6).forEach(r => {
      meas.setAttribute('d', r.d);
      const total = meas.getTotalLength();
      let run = [], runSt = null;
      const flush = () => {
        if (run.length > 1) frag.appendChild(drawRun(run, runSt));
        run = []; runSt = null;
      };
      for (let d = 0; d <= total; d += RISK_STEP) {
        const p = meas.getPointAtLength(d);
        let best = null, bd = Infinity;
        secs.forEach(s => {
          const dist = Math.hypot(p.x - s.x, p.y - s.y);
          if (dist < bd) { bd = dist; best = s; }
        });
        const st = bd <= RISK_R ? best.st : null;
        if (st && st === runSt) { run.push(p); }
        else { flush(); if (st) { runSt = st; run.push(p); } }
      }
      flush();
    });
    meas.remove();
    fcLayer.insertBefore(frag, fcLayer.firstChild);
    syncFcVisibility();
  }
  function syncFcVisibility() {
    if (!fcLayer) return;
    /* 水情标签从属于断面图层：不再单独占一个开关，关闭断面即隐藏标签 */
    const tagsOn = $(`input[data-layer="ly-section"]`).checked;
    const riskOn = $(`input[data-layer="fc-risk"]`).checked;
    const inundOn = $(`input[data-layer="fc-inund"]`).checked;
    fcLayer.classList.toggle('is-hidden', !tagsOn && !riskOn && !inundOn);
    fcLayer.querySelectorAll('.fc-tag').forEach(el => el.classList.toggle('is-hidden-el', !tagsOn));
    fcLayer.querySelectorAll('.fc-risk').forEach(el => el.classList.toggle('is-hidden-el', !riskOn));
    fcLayer.querySelectorAll('.fc-inund').forEach(el => el.classList.toggle('is-hidden-el', !inundOn));
  }
  /* 播放/切换联动：地图标签当前值、风险河段实时长度、预警断面数、调度总结当前水位 */
  function refreshLive() {
    const h = state.hour;
    renderInundation();
    if ($('#objDialog').open && activeSectionId) {
      const sec = D.sections.find(s => s.id === activeSectionId);
      if (sec) {
        renderHydroChart(sec);
        const key = $('.chart-key span:last-child');
        if (key) key.innerHTML = `<i></i>当前 +${h}h`;
        const cur = $('#sectionCurrent');
        if (cur) cur.textContent = `${fmt1(levelAt(sec, h))} m`;
      }
    }
    if ($('#objDialog').open && activeEngineeringId) {
      const obj = D.mapObjects.find(o => o.id === activeEngineeringId);
      if (obj) $('#objBody').innerHTML = engineeringHtml(obj);
    }
    updateCrossDynamic();
    if (fcLayer) {
      fcLayer.querySelectorAll('.fc-tag').forEach(el => {
        const sec = D.sections.find(s => s.id === el.dataset.id);
        if (!sec) return;
        const cur = levelAt(sec, h);
        const st = statusOf(cur, sec);
        el.classList.remove('is-guar', 'is-warn', 'is-safe');
        el.classList.add(`is-${st}`);
        const strip = el.querySelector('.tag-strip');
        if (strip) strip.setAttribute('fill', STC[st]);
        const v = el.querySelector('.tn-cur');
        if (v) v.textContent = fmt1(cur);
      });
    }
    renderSteps();
    renderRainKpi();
    const zt = D.sections.find(s => s.id === 'zhangting');
    const cur = levelAt(zt, h);
    const st = statusOf(cur, zt);
    const sumLive = $('#sumLive');
    if (sumLive) sumLive.innerHTML =
      `<span class="sl-t">+${h}h</span>丈亭当前<b style="color:${STC[st]}">${fmt1(cur)}</b>m（${STL[st]}）`;
  }

  /* ---------- 播放控制 ---------- */
  function setStage(stage) { state.stage = stage; renderSteps(); }
  function setPlayBtn(playing) {
    const btn = $('#pbPlay');
    btn.innerHTML = `<svg><use href="#i-${playing ? 'pause' : 'play'}"/></svg><span>${playing ? '暂停' : '播放'}</span>`;
    btn.setAttribute('aria-label', playing ? '暂停预演' : '播放预演');
    btn.classList.toggle('is-playing', playing);
  }
  function renderPlayback() {
    $('#pbRange').value = String(state.hour);
    $('#pbRange').style.setProperty('--p', `${(state.hour / 72 * 100).toFixed(1)}%`);
    $('#pbNow').textContent = `+${state.hour}h`;
    const t = new Date(START.getTime() + state.hour * 36e5);
    $('#pbTime').textContent = `推演时刻 ${pad2(t.getMonth() + 1)}-${pad2(t.getDate())} ${pad2(t.getHours())}:00`;
    let txt;
    if (state.playing) txt = `预演中 +${state.hour}h`;
    else if (state.hour >= 72) txt = '预演完成 · 预案待执行';
    else if (state.hour > 0) txt = `预演暂停 +${state.hour}h`;
    else txt = '预报已审 · 预演待启动';
    $('#pillScenario').textContent = txt;
    if (state.stage === 'yy') $('#simState').textContent = `预演中 +${state.hour}h`;
    refreshLive();
  }
  function play() {
    if (state.playing) { pause(); return; }
    if (state.hour >= 72) state.hour = 0;
    state.playing = true;
    setPlayBtn(true);
    setStage('yy');
    renderPlayback();
    state.timer = setInterval(() => {
      state.hour = Math.min(72, state.hour + 1);
      renderPlayback();
      if (state.hour >= 72) finishPlay();
    }, 700 / Number($('#pbSpeed').value));
  }
  function pause() {
    state.playing = false;
    clearInterval(state.timer);
    state.timer = null;
    setPlayBtn(false);
  }
  function finishPlay() {
    pause();
    state.hour = 72;
    setStage('ya');
    renderPlayback();
    toast('预演完成：请查看调度总结与预案措施');
  }
  function resetPlay() {
    pause();
    state.hour = 0;
    setStage('fc');
    renderPlayback();
  }

  /* ---------- 弹窗 ---------- */
  let hydroChart = null;
  let activeSectionId = null;
  let activeEngineeringId = null;
  function destroyHydroChart() {
    if (hydroChart) hydroChart.destroy();
    hydroChart = null;
  }
  function openDialog(dlg, title, sub, bodyHtml) {
    destroyHydroChart();
    activeSectionId = null;
    activeEngineeringId = null;
    $('#objTitle').textContent = title;
    $('#objSub').textContent = sub || '';
    $('#objBody').innerHTML = bodyHtml;
    if (!dlg.open) dlg.showModal();
  }
  function renderHydroChart(sec) {
    const box = $('#hydroChart');
    if (!box || !window.G2) return;
    destroyHydroChart();
    const tp = Math.min(70, Math.max(2, diffH(peakAtOf(sec))));
    const hours = new Set(Array.from({ length: 37 }, (_, i) => i * 2));
    hours.add(state.hour);
    hours.add(tp);
    const data = [...hours].sort((a, b) => a - b).map(hour => ({ hour, level: Number(levelAt(sec, hour).toFixed(3)) }));
    const ymin = Math.min(startLevel(sec), sec.warn) - 0.18;
    const ymax = Math.max(peakOf(sec), sec.guar) + 0.16;
    hydroChart = new G2.Chart({ container: box, autoFit: true, theme: 'classicDark', padding: 'auto' });
    hydroChart.options({
      type: 'view',
      theme: 'classicDark',
      data,
      animate: false,
      padding: 'auto',
      scale: {
        x: { type: 'linear', domain: [0, 72], tickCount: 7 },
        y: { type: 'linear', domain: [ymin, ymax], nice: true }
      },
      axis: {
        x: { title: '预见期（h）', labelFontSize: 11 },
        y: { title: '水位（m）', labelFontSize: 11, labelFormatter: v => Number(v).toFixed(2) }
      },
      legend: false,
      children: [
        {
          type: 'line', encode: { x: 'hour', y: 'level' },
          style: { stroke: '#63e6ee', lineWidth: 2 },
          tooltip: { title: d => `+${d.hour}h`, items: [{ field: 'level', name: '水位（m）' }] }
        },
        {
          type: 'point',
          data: [{ hour: state.hour, level: levelAt(sec, state.hour) }, { hour: tp, level: peakOf(sec) }],
          encode: { x: 'hour', y: 'level' }, style: { fill: '#f8c247', stroke: '#fff2c2', r: 4 }, tooltip: false
        },
        { type: 'lineY', data: [{ level: sec.warn }], encode: { y: 'level' }, style: { stroke: '#ffdf6e', lineDash: [5, 4], lineWidth: 1.2 }, tooltip: false },
        { type: 'lineY', data: [{ level: sec.guar }], encode: { y: 'level' }, style: { stroke: '#ff595c', lineDash: [5, 4], lineWidth: 1.2 }, tooltip: false },
        { type: 'lineX', data: [{ hour: state.hour }], encode: { x: 'hour' }, style: { stroke: '#f8c247', lineDash: [3, 4], lineWidth: 1 }, tooltip: false }
      ]
    });
    hydroChart.render();
  }
  function openSection(sec) {
    const peak = peakOf(sec);
    const st = statusOf(peak, sec);
    const pkAt = peakAtOf(sec);
    openDialog($('#objDialog'), `${sec.name} · 水位过程`, `${SCN[state.scn].name} · 断面 ${sec.code}`, `
      <div class="section-detail">
        <div>
          <div class="hydro-chart" id="hydroChart" role="img" aria-label="${sec.name}未来72小时水位过程线"></div>
          <div class="chart-key">
            <span style="color:#63e6ee"><i></i>预报水位</span>
            <span class="dash" style="color:#ffdf6e"><i></i>警戒 ${sec.warn.toFixed(2)}m</span>
            <span class="dash" style="color:#ff595c"><i></i>保证 ${sec.guar.toFixed(2)}m</span>
            <span class="dash" style="color:#f8c247"><i></i>当前 +${state.hour}h</span>
          </div>
        </div>
        <div class="section-facts">
          <table class="fact-table"><tbody>
            <tr><td>所在河道</td><td>${sec.river}（${sec.chainage}）</td></tr>
            <tr><td>当前水位</td><td><span class="num" id="sectionCurrent">${fmt1(levelAt(sec, state.hour))} m</span></td></tr>
            <tr><td>预报最高水位</td><td><span class="num" style="color:${STC[st]}">${fmt1(peak)} m</span>（${STL[st]}）</td></tr>
            <tr><td>峰现时间</td><td>${pad2(pkAt.getMonth() + 1)}-${pad2(pkAt.getDate())} ${pad2(pkAt.getHours())}:${pad2(pkAt.getMinutes())}</td></tr>
            <tr><td>警戒 / 保证</td><td>${sec.warn.toFixed(2)} / ${sec.guar.toFixed(2)} m</td></tr>
            <tr><td>堤防长度</td><td>${sec.leveeLen} km</td></tr>
            <tr><td>历史最高</td><td>${sec.histMax.toFixed(2)} m</td></tr>
          </tbody></table>
        </div>
      </div>`);
    activeSectionId = sec.id;
    renderHydroChart(sec);
  }
  /* 方案详情：把原「情景关联」与「风险演进」合并为一个弹窗，用分段切换 */
  let detailTab = 'risk';
  function linkHtml() {
    const f = D.forecast[state.scn];
    return `<table class="fact-table"><tbody>
      <tr><td>起报时间</td><td>2026-11-15 08:00（未来 72 小时）</td></tr>
      <tr><td>预报雨量</td><td><span class="num">${SCN[state.scn].rain.toFixed(1)}</span> mm（面平均）</td></tr>
      <tr><td>风险断面</td><td>${riskSecs().map(s => `${s.short}（${STL[statusOf(peakOf(s), s)]}）`).join('、')}</td></tr>
      <tr><td>调度批次</td><td>${PLANS[state.plan].name} · ${PLANS[state.plan].measure}</td></tr>
      <tr><td>调度建议</td><td>${f.overview.advice.map(a => `· ${a}`).join('<br>')}</td></tr>
      <tr><td>预案措施</td><td>${f.outlet.advice.map(a => `· ${a}`).join('<br>')}</td></tr>
    </tbody></table>`;
  }
  function riskHtml() {
    const riskIds = new Set(riskSecs().map(s => s.id));
    const area = inundationAt(state.hour).reduce((n, d) => n + d.area, 0);
    const closed = riskSecs().filter(s => (state.alertSteps[s.id] || 0) >= 4).length;
    const rows = D.sections.map(s => {
      const peak = peakOf(s);
      const st = statusOf(peak, s);
      const dur = s.dur * (state.scn === 'p30' ? 1.26 : state.scn === 'p50' ? 1.53 : 1);
      const isRisk = riskIds.has(s.id);
      const step = state.alertSteps[s.id] || 0;
      const done = step >= 4;
      return `<tr>
        <td>${s.name}</td><td>${s.river} ${s.chainage}</td>
        <td class="num">${s.warn.toFixed(2)}</td><td class="num">${s.guar.toFixed(2)}</td>
        <td class="num" style="color:${STC[st]}">${fmt1(peak)}</td>
        <td>${st === 'safe' ? '—' : `${dur.toFixed(1)} h`}</td>
        <td><em class="${st === 'guar' ? 'no' : st === 'warn' ? 'warn' : 'ok'}">${STL[st]}</em></td>
        <td>${isRisk ? `<span class="alert-state ${done ? 'is-done' : step ? 'is-active' : ''}">${ALERT_STAGES[step]}</span>` : '—'}</td>
        <td>${isRisk ? `<button class="btn btn-sm ${done ? '' : 'btn-gold'}" data-alert="${s.id}" ${done ? 'disabled' : ''}>${done ? '完成' : ALERT_ACTIONS[step]}</button>` : '—'}</td>
      </tr>`;
    }).join('');
    return `<div class="risk-overview">
        <div class="ov-cell"><span class="ov-k">当前超警断面</span><span class="ov-v">${liveRisk(state.hour).cnt}<small>处</small></span></div>
        <div class="ov-cell"><span class="ov-k">演示淹没范围</span><span class="ov-v">${area.toFixed(2)}<small>km²</small></span></div>
        <div class="ov-cell"><span class="ov-k">预警反馈闭环</span><span class="ov-v">${closed} / ${riskSecs().length}<small>处</small></span></div>
      </div>
      <table class="fact-table alert-table">
        <thead><tr><th>断面</th><th>河道 · 桩号</th><th>警戒(m)</th><th>保证(m)</th><th>预报最高(m)</th><th>超警时长</th><th>状态</th><th>预警进度</th><th>操作</th></tr></thead>
        <tbody>${rows}</tbody>
      </table>`;
  }
  function renderDetail() {
    openDialog($('#objDialog'), '方案详情',
      `${SCN[state.scn].name} · ${PLANS[state.plan].name} · 当前 +${state.hour}h`, `
      <div class="detail-tabs" role="tablist" aria-label="方案详情分类">
        <button role="tab" data-detail-tab="link" class="${detailTab === 'link' ? 'is-on' : ''}" aria-selected="${detailTab === 'link'}">情景关联</button>
        <button role="tab" data-detail-tab="risk" class="${detailTab === 'risk' ? 'is-on' : ''}" aria-selected="${detailTab === 'risk'}">风险与预警闭环</button>
      </div>
      <div id="detailPane">${detailTab === 'risk' ? riskHtml() : linkHtml()}</div>`);
  }
  function openDetail(tab) {
    if (tab) detailTab = tab;
    renderDetail();
  }
  function openCompare() {
    const zt = D.sections.find(s => s.id === 'zhangting');
    const card = pid => {
      const p = PLANS[pid];
      const peak = zt.peak + SCN[state.scn].adj + p.peakOff;
      const dur = p.dur[state.scn];
      const ok = peak <= zt.guar;
      return `<div class="cmp-card${pid === state.plan ? ' is-on' : ''}">
        <h4>${p.name}</h4>
        <div class="row"><span class="k">重演站点</span><span class="v">丈亭（K12+350）</span></div>
        <div class="row"><span class="k">预测最高水位</span><span class="v"><span class="num">${fmt1(peak)}</span> m</span></div>
        <div class="row"><span class="k">最大超警时长</span><span class="v"><span class="num">${dur}</span> h</span></div>
        <div class="row"><span class="k">与保证水位</span><span class="v"><em class="${ok ? 'ok' : 'no'}">${ok ? '低于 ' + fmt1(zt.guar - peak) + ' m' : '超保证 ' + fmt1(peak - zt.guar) + ' m'}</em></span></div>
        <div class="row"><span class="k">达标情况</span><span class="v"><em class="${ok ? 'ok' : 'no'}">${ok ? '达到目标' : '未达目标'}</em></span></div>
        <div class="row"><span class="k">主要措施</span><span class="v" style="max-width:150px;text-align:right">${p.measure}</span></div>
      </div>`;
    };
    $('#cmpSub').textContent = `${SCN[state.scn].name} · 起报 11-15 08:00`;
    $('#cmpBody').innerHTML = `<div class="cmp-cols cmp-cols-3">${Object.keys(PLANS).map(card).join('')}</div>`;
    $('#compareDialog').showModal();
  }

  /* ---------- 工程调度、预案任务与成果导出 ---------- */
  function engineeringState(obj) {
    const h = state.hour;
    const early = h < 2;
    const middleEnd = obj.type === 'reservoir' ? 18 : 48;
    const active = h >= 2 && h < middleEnd;
    const phase = early ? 0 : active ? 1 : 2;
    if (obj.type === 'reservoir') {
      return {
        phase,
        status: early ? '预泄指令已下达' : active ? '预泄拦洪执行中' : '退水复核阶段',
        command: state.plan === 'plan2' ? '预泄预降 0.20 m，洪峰期控制出库，避免与下游洪峰叠加' : '按现状规程控泄，保留后续拦洪库容',
        feedback: early ? '等待首轮执行反馈' : '执行反馈已回传，过程监测正常',
        steps: state.plan === 'plan2' ? ['预泄预降', '拦洪错峰', '退水复核'] : ['规程控泄', '洪峰拦蓄', '退水复核']
      };
    }
    if (obj.type === 'pump') {
      return {
        phase,
        status: early ? '机组检查与待命' : active ? '联合强排运行中' : '停机复核阶段',
        command: state.plan === 'plan2' ? '按联合调度令满负荷强排，动态复核前池水位' : '按现行规程启停机组',
        feedback: early ? '待命反馈已回传' : '运行反馈已回传，设备状态正常',
        steps: ['机组待命', '联合强排', '停机复核']
      };
    }
    return {
      phase,
      status: early ? '闸门工况复核' : active ? '联合泄流执行中' : '闸门归位复核',
      command: state.plan === 'plan2' ? '按联排时序调整开度，与上游预泄和下游潮位窗口联动' : '按现状规程控制闸门开度',
      feedback: early ? '工况复核已完成' : '开度反馈已回传，泄流状态正常',
      steps: ['闸门复核', '联合泄流', '归位复核']
    };
  }
  function engineeringHtml(obj) {
    const es = engineeringState(obj);
    const typeName = { reservoir: '水库工程', pump: '泵站工程', gate: '水闸工程', tide: '入海闸口' }[obj.type] || '调度工程';
    return `
      <div class="eng-grid">
        <div class="eng-card"><span class="eng-k">工程类型</span><span class="eng-v">${typeName}</span></div>
        <div class="eng-card"><span class="eng-k">监测值 / 原工况</span><span class="eng-v num">${obj.value}<small> ${obj.unit}</small></span></div>
        <div class="eng-card is-command"><span class="eng-k">+${state.hour}h 调度状态</span><span class="eng-v"><em>${es.status}</em></span></div>
        <div class="eng-card"><span class="eng-k">执行反馈</span><span class="eng-v">${es.feedback}</span></div>
      </div>
      <div class="eng-card is-command" style="margin-top:10px"><span class="eng-k">${PLANS[state.plan].name} · 调度指令</span><span class="eng-v">${es.command}</span></div>
      <div class="eng-timeline">
        ${es.steps.map((name, i) => `<div class="eng-step${i === es.phase ? ' is-now' : ''}"><b>${name}</b>${i === es.phase ? `当前 +${state.hour}h` : i < es.phase ? '已完成' : '待执行'}</div>`).join('')}
      </div>`;
  }
  function openEngineering(obj) {
    openDialog($('#objDialog'), `${obj.name} · 调度联动`, `${PLANS[state.plan].name} · 当前 +${state.hour}h`, engineeringHtml(obj));
    activeEngineeringId = obj.id;
  }

  function taskDefs() {
    return [
      { id: 'reservoir', name: state.plan === 'plan2' ? '四库预泄预降' : '四库规程控泄', desc: state.plan === 'plan2' ? '复核库水位与出库流量，按时反馈预泄执行成果' : '按控制水位运行，记录出入库过程', owner: '水库调度组', due: '+2h' },
      { id: 'gatepump', name: '闸泵联合调度', desc: '核对闸门开度、泵站启停与入海潮位窗口', owner: '闸泵运行组', due: '+4h' },
      { id: 'levee', name: '风险堤防巡护', desc: `落实${riskSecs().map(s => s.short).join('、')}等风险断面分段值守`, owner: '属地防汛组', due: '+6h' },
      { id: 'feedback', name: '预警反馈与复盘', desc: '汇总预警签收、工程反馈和险情处置记录', owner: '防汛值班组', due: '+72h' }
    ];
  }
  function openTasks() {
    const defs = taskDefs();
    const done = defs.filter(t => state.tasks[t.id]).length;
    openDialog($('#objDialog'), '预案任务闭环', `${PLANS[state.plan].name} · 当前 +${state.hour}h`, `
      <div class="task-summary">
        <span class="task-score">${done} / ${defs.length}</span>
        <div class="task-meta">任务办结进度<div class="task-progress"><i style="width:${done / defs.length * 100}%"></i></div></div>
        <button class="btn btn-sm" id="taskExport">导出演示成果</button>
      </div>
      <div class="task-list">
        ${defs.map((t, i) => {
          const isDone = !!state.tasks[t.id];
          return `<div class="task-item${isDone ? ' is-done' : ''}">
            <span class="task-index">${isDone ? '✓' : i + 1}</span>
            <div><div class="task-name">${t.name}</div><div class="task-desc">${t.desc}</div></div>
            <span class="task-owner">${t.owner}</span><span class="task-due">时限 ${t.due}</span>
            <button class="btn btn-sm ${isDone ? '' : 'btn-gold'}" data-task="${t.id}" ${isDone ? 'disabled' : ''}>${isDone ? '已办结' : '办结'}</button>
          </div>`;
        }).join('')}
      </div>`);
  }

  /* ---------- 纵剖面：干支流 / 水库沿程剖面，随主播放时刻联动（样式复用态势总览 profile-*） ---------- */
  let crossType = 'river';
  let crossRiver = 'yaojiang';
  let crossReservoir = 'siminghu';

  function crossConfig() {
    const adj = SCN[state.scn].adj;
    const withSection = p => {
      const sec = p.id ? D.sections.find(s => s.id === p.id) : null;
      return {
        ...p,
        level: sec ? startLevel(sec) : p.level,
        hist: sec ? sec.histMax : p.hist,
        peak: (sec ? sec.peak : p.peak) + adj,
        warn: sec ? sec.warn : p.warn,
        guar: sec ? sec.guar : p.guar,
        peakHour: p.peakHour || 24
      };
    };
    if (crossType === 'reservoir') {
      const r = D.reservoirs.find(x => x.id === crossReservoir) || D.reservoirs[0];
      const peak = r.level + SCN[state.scn].rise;
      const points = [
        { s: 0, bed: r.level - 8, left: r.design + 0.7, right: r.design + 0.5, name: `${r.short}坝址` },
        { s: 2.4, bed: r.level - 6, left: r.design + 1.0, right: r.design + 0.8, name: `${r.short}库中` },
        { s: 4.8, bed: r.level - 3, left: r.design + 1.4, right: r.design + 1.1, name: `${r.short}库尾` }
      ].map(p => withSection({ ...p, level: r.level, hist: r.level + 0.35, peak, warn: r.flood, guar: r.design, peakHour: 24 }));
      return { name: `${r.name} · 库盆纵剖面`, points, kind: 'reservoir' };
    }
    const branchDefs = {
      houqing: [
        { s: 0, bed: 1.3, left: 4.2, right: 4.1, id: 'chengqu', name: '余姚城区', level: 3.42, hist: 3.72, peak: 3.58, warn: 3.40, guar: 3.90 },
        { s: 1.6, bed: 0.8, left: 4.2, right: 4.0, id: 'xihenghe', name: '西横河', level: 2.86, hist: 3.14, peak: 3.02, warn: 3.00, guar: 3.20 },
        { s: 3.2, bed: 0.5, left: 4.0, right: 3.9, name: '西横河闸', level: 2.88, hist: 3.22, peak: 3.16, warn: 3.00, guar: 3.30 },
        { s: 4.8, bed: 0.4, left: 4.1, right: 4.0, name: '姚江汇入口', level: 3.42, hist: 3.72, peak: 3.62, warn: 3.60, guar: 3.90 }
      ],
      xihenghe: [
        { s: 0, bed: 1.1, left: 3.8, right: 3.6, name: '西横河闸', level: 2.88, hist: 3.22, peak: 3.16, warn: 3.00, guar: 3.30 },
        { s: 1.2, bed: 0.8, left: 3.6, right: 3.5, id: 'xihenghe', name: '西横河', level: 2.86, hist: 3.14, peak: 3.02, warn: 3.00, guar: 3.20 },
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
        level: cs.water[i], hist: cs.water[i] + 0.24, peak: cs.peakWater[i] + adj, peakHour: 18 + i * 3
      })),
      risk: cs.risk,
      kind: 'river'
    };
  }

  /* 沿程水位过程：起排水位起涨 → 峰现时刻 → 退水，与断面 levelAt 同节奏 */
  function crossLevelAt(p, hour) {
    const delta = p.peak - p.level;
    const ph = p.peakHour || 24;
    if (hour <= 0) return p.level;
    if (hour <= ph) return p.level + delta * smooth(hour / ph);
    const end = p.level + delta * 0.2;
    return p.peak + (end - p.peak) * Math.min(1, (hour - ph) / Math.max(6, 72 - ph));
  }

  function crossChart(cfg) {
    const pts = cfg.points;
    const levels = pts.map(p => crossLevelAt(p, state.hour));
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
      <polyline points="${current}" fill="none" stroke="#74b9ff" stroke-width="2.4" stroke-dasharray="8 4"/>
      ${pts.map((p, i) => {
        const px = x(p.s), py = y(levels[i]), color = stateColor(p, levels[i]);
        const attrs = p.id ? `data-section-id="${p.id}" role="button" tabindex="0" aria-label="定位${p.name}"` : '';
        return `<g class="profile-station" ${attrs}>
          <line x1="${px}" y1="72" x2="${px}" y2="${y(p.bed)}" stroke="${color}" stroke-opacity=".42" stroke-dasharray="3 5"/>
          <path d="M${px - 6} 66 L${px + 6} 66 L${px} 76 Z" fill="${color}"/>
          <text x="${px}" y="27" text-anchor="middle" fill="#e9feff" font-size="14" font-weight="600">${p.name}</text>
          <text x="${px}" y="48" text-anchor="middle" fill="#78a9bb" font-size="11">最高水位 ${p.peak.toFixed(2)} m</text>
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
    const levels = cfg.points.map(p => crossLevelAt(p, state.hour));
    const overWarn = levels.filter((v, i) => v >= cfg.points[i].warn && v < cfg.points[i].guar).length;
    const overGuar = levels.filter((v, i) => v >= cfg.points[i].guar).length;
    const overHist = levels.filter((v, i) => v > cfg.points[i].hist).length;
    const maxLevel = Math.max(...levels);
    return `<strong>风险研判</strong><span>${SCN[state.scn].name} · +${state.hour}h</span><span>超警戒 <b class="is-gold">${overWarn}</b> 个</span>
      <span>超保证 <b class="is-red">${overGuar}</b> 个</span><span>超历史最高 <b class="is-cyan">${overHist}</b> 个</span>
      <span class="profile-risk-focus">当前沿程最高 ${maxLevel.toFixed(2)} m</span>`;
  }

  function updateCrossDynamic() {
    const chart = $('#crossChart');
    if (!chart || !$('#objDialog').open) return;
    const cfg = crossConfig();
    chart.innerHTML = crossChart(cfg);
    $('#crossSummary').innerHTML = crossSummary(cfg);
    $('#objSub').textContent = `${cfg.name} · ${SCN[state.scn].name} · +${state.hour}h`;
  }

  function renderCrossDialog() {
    const cfg = crossConfig();
    const objects = crossType === 'river'
      ? [{ id: 'yaojiang', name: '姚江干流' }, { id: 'houqing', name: '候青江支流' }, { id: 'xihenghe', name: '西横河支流' }]
      : D.reservoirs.map(r => ({ id: r.id, name: r.name }));
    const selected = crossType === 'river' ? crossRiver : crossReservoir;
    openDialog($('#objDialog'), '纵剖面', `${cfg.name} · ${SCN[state.scn].name} · +${state.hour}h`, `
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
            <span><i style="--c:#c18ae8"></i>右岸高程</span><span><i style="--c:#12f1e8"></i>起排水位</span>
            <span><i class="is-dash" style="--c:#ff9d38"></i>历史最高</span>
            <span><i class="is-dash" style="--c:#74b9ff"></i>推演水位</span>
          </div>
        </div>
        <div class="section-cross profile-chart" id="crossChart">${crossChart(cfg)}</div>
        <div class="profile-risk-summary" id="crossSummary">${crossSummary(cfg)}</div>
      </div>`);
    $$('[data-cross-type]').forEach(b => b.addEventListener('click', () => {
      crossType = b.dataset.crossType;
      renderCrossDialog();
    }));
    $('#crossObject').addEventListener('change', e => {
      if (crossType === 'river') crossRiver = e.target.value;
      else crossReservoir = e.target.value;
      renderCrossDialog();
    });
    $$('[data-section-id]').forEach(el => {
      const locate = () => {
        const sec = D.sections.find(s => s.id === el.dataset.sectionId);
        if (sec) { $('#objDialog').close(); openSection(sec); return; }
        MapView.locate(el.dataset.sectionId);
        toast(`已定位${sec?.name || '对象'}`);
      };
      el.addEventListener('click', locate);
      if (el.getAttribute('role') === 'button') el.addEventListener('keydown', e => {
        if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); locate(); }
      });
    });
  }

  function exportResult() {
    const defs = taskDefs();
    const risks = riskSecs();
    const area = inundationAt(state.hour).reduce((n, d) => n + d.area, 0).toFixed(2);
    const esc = s => String(s).replace(/[&<>]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' }[c]));
    const rows = D.sections.map(sec => `<tr><td>${esc(sec.name)}</td><td>${sec.warn.toFixed(2)}</td><td>${sec.guar.toFixed(2)}</td><td>${fmt1(peakOf(sec))}</td><td>${fmt1(levelAt(sec, state.hour))}</td><td>${STL[statusOf(levelAt(sec, state.hour), sec)]}</td></tr>`).join('');
    const taskRows = defs.map(t => `<tr><td>${esc(t.name)}</td><td>${esc(t.owner)}</td><td>${t.due}</td><td>${state.tasks[t.id] ? '已办结' : '待执行'}</td></tr>`).join('');
    const alertRows = risks.map(sec => `<tr><td>${esc(sec.name)}</td><td>${ALERT_STAGES[state.alertSteps[sec.id] || 0]}</td></tr>`).join('');
    const html = `<!doctype html><html lang="zh-CN"><head><meta charset="utf-8"><title>四预推演成果</title>
      <style>body{max-width:1080px;margin:36px auto;padding:0 24px;color:#173542;font:14px/1.7 "Microsoft YaHei",sans-serif}h1{font-size:26px}h2{margin-top:28px;font-size:18px;border-left:4px solid #159bb3;padding-left:10px}.meta{padding:14px 18px;background:#eef7f9;border-radius:6px}table{width:100%;border-collapse:collapse}th,td{padding:8px 10px;border:1px solid #c8dce2;text-align:left}th{background:#eaf4f7}.note{color:#617b85;font-size:12px}</style></head><body>
      <h1>余姚市联合防洪调度 · 四预推演成果</h1><p class="note">演示示意数据，不作为正式调度指令。</p>
      <div class="meta">预报情景：${esc(SCN[state.scn].name)}<br>调度方案：${esc(PLANS[state.plan].name)}<br>推演时刻：起报后 +${state.hour}h<br>演示淹没范围：${area} km²</div>
      <h2>断面水位成果</h2><table><thead><tr><th>断面</th><th>警戒(m)</th><th>保证(m)</th><th>预报峰值(m)</th><th>当前水位(m)</th><th>状态</th></tr></thead><tbody>${rows}</tbody></table>
      <h2>预警闭环</h2><table><thead><tr><th>风险断面</th><th>预警进度</th></tr></thead><tbody>${alertRows}</tbody></table>
      <h2>预案任务</h2><table><thead><tr><th>任务</th><th>责任组</th><th>时限</th><th>状态</th></tr></thead><tbody>${taskRows}</tbody></table>
      </body></html>`;
    const blob = new Blob([html], { type: 'text/html;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `四预推演成果_${state.scn}_${state.plan}_+${state.hour}h.html`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    toast('推演成果已导出（HTML，演示）');
  }

  /* ---------- 情景切换 ---------- */
  function applyScenario() {
    state.alertSteps = {};
    state.tasks = {};
    resetPlay();
    renderChips();
    renderFacts();
    renderRain();
    renderSteps();
    renderRisk();
    renderSummary();
    renderPlans();
    renderTags();
    renderRiskRiver();
    $('#stateLine').textContent = `推演工况：${SCN[state.scn].name} · 起报 11-15 08:00`;
  }

  /* ---------- 事件绑定 ---------- */
  function bindEvents() {
    $('#scnChips').addEventListener('click', e => {
      const b = e.target.closest('[data-scn]');
      if (!b || b.dataset.scn === state.scn) return;
      state.scn = b.dataset.scn;
      applyScenario();
    });
    $('#planRows').addEventListener('click', e => {
      const tr = e.target.closest('[data-plan]');
      if (!tr) return;
      state.plan = tr.dataset.plan;
      renderPlans();
      renderSummary();
      renderFacts();
      renderSteps();
      renderRisk();
      renderTags();
      renderRiskRiver();
      refreshLive();
      /* 已选定批次即收起面板 */
      $('#fcPlan').classList.remove('is-open');
      $('#pbPlanBtn').setAttribute('aria-expanded', 'false');
    });
    $('#pbPlay').addEventListener('click', play);
    $('#pbLive').addEventListener('click', resetPlay);
    $('#pbRange').addEventListener('input', e => {
      pause();
      state.hour = Number(e.target.value);
      /* 拖动进度条同样推进四预步骤：中间时刻视为预演中，到达末端进入预案 */
      if (state.hour >= 72) setStage('ya');
      else if (state.hour > 0) setStage('yy');
      else setStage('fc');
      renderPlayback();
    });
    $('#btnDetail').addEventListener('click', () => openDetail('risk'));
    $('#btnCompare').addEventListener('click', openCompare);
    $('#btnTasks').addEventListener('click', openTasks);
    $('#btnExport').addEventListener('click', exportResult);
    $('#btnCross').addEventListener('click', renderCrossDialog);
    /* 调度批次：点击播放条上的批次名滑出全部批次，点击外部收起 */
    $('#pbPlanBtn').addEventListener('click', e => {
      e.stopPropagation();
      const open = $('#fcPlan').classList.toggle('is-open');
      $('#pbPlanBtn').setAttribute('aria-expanded', String(open));
    });
    $('#fcPlan').addEventListener('click', e => e.stopPropagation());
    document.addEventListener('click', e => {
      if (!e.target.closest('#consoleBar')) {
        $('#fcPlan').classList.remove('is-open');
        $('#pbPlanBtn').setAttribute('aria-expanded', 'false');
      }
    });
    $('#objBody').addEventListener('click', e => {
      const tabBtn = e.target.closest('[data-detail-tab]');
      if (tabBtn) {
        detailTab = tabBtn.dataset.detailTab;
        renderDetail();
        return;
      }
      const alertBtn = e.target.closest('[data-alert]');
      if (alertBtn) {
        const id = alertBtn.dataset.alert;
        const step = state.alertSteps[id] || 0;
        if (step >= 4) return;
        state.alertSteps[id] = step + 1;
        renderDetail();
        toast(`预警已${ALERT_ACTIONS[step]}（演示）`);
        return;
      }
      const taskBtn = e.target.closest('[data-task]');
      if (taskBtn) {
        state.tasks[taskBtn.dataset.task] = true;
        openTasks();
        toast('预案任务已办结（演示）');
        return;
      }
      if (e.target.closest('#taskExport')) exportResult();
    });

    /* 地图工具条 */
    $$('.map-toolbar [data-pop]').forEach(btn => {
      btn.addEventListener('click', () => {
        const pop = document.getElementById(btn.dataset.pop);
        const show = pop.hasAttribute('hidden');
        $$('.map-pop').forEach(p => p.setAttribute('hidden', ''));
        if (show) pop.removeAttribute('hidden');
      });
    });
    document.addEventListener('click', e => {
      if (!e.target.closest('.map-pop') && !e.target.closest('.map-toolbar')) {
        $$('.map-pop').forEach(p => p.setAttribute('hidden', ''));
      }
    });
    $('#btnReset').addEventListener('click', () => MapView.reset());
    [['toolMeasureLine', 'line', '测线：在地图上依次点选两点'], ['toolMeasureArea', 'area', '测面：依次点选边界顶点']].forEach(([id, mode, tip]) => {
      const btn = document.getElementById(id);
      if (!btn) return;
      btn.addEventListener('click', () => {
        const on = !btn.classList.contains('is-on');
        ['toolMeasureLine', 'toolMeasureArea'].forEach(key => {
          const el = document.getElementById(key);
          if (el) el.classList.toggle('is-on', on && el === btn);
        });
        MapView.setMeasure(on ? mode : false);
        toast(on ? tip : '已结束测量');
      });
    });
    $('#btnGh').addEventListener('click', () => MapView.toggleGh($('#btnGh')));
    $$('.scope').forEach(b => b.addEventListener('click', () => MapView.setView(b.dataset.scope)));
    $$('.base-list [data-base]').forEach(b => b.addEventListener('click', () => {
      MapView.setBase(b.dataset.base);
      toast(`底图切换为${b.textContent.trim()}`);
    }));

    /* 推演图层开关；断面图层同时控制水情标签，二者不拆成两个开关 */
    $$('input[data-layer="ly-section"],input[data-layer="fc-risk"],input[data-layer="fc-inund"]').forEach(cb =>
      cb.addEventListener('change', syncFcVisibility));

    /* 图钉选中（地图层派发） */
    document.addEventListener('mapopen', e => {
      const sec = D.sections.find(s => s.id === e.detail.id);
      if (sec) { openSection(sec); return; }
      const obj = D.mapObjects.find(o => o.id === e.detail.id);
      if (obj && ['reservoir', 'pump', 'gate', 'tide'].includes(obj.type)) {
        openEngineering(obj);
        return;
      }
      const st = D.stations.find(s => s.id === e.detail.id);
      if (st) {
        const linked = st.type === 'hydro' && st.section
          ? D.sections.find(s => s.id === st.section)
          : null;
        if (linked) { openSection(linked); return; }
        openDialog($('#objDialog'), st.name, `站码 ${st.code}`, `
          <table class="fact-table"><tbody>
            <tr><td>当前水位</td><td><span class="num">${Number(st.level).toFixed(2)}</span> m（${st.levelAt || '—'}）</td></tr>
            <tr><td>在线状态</td><td><em class="${st.online ? 'ok' : 'no'}">${st.online ? '在线' : '离线'}</em></td></tr>
          </tbody></table>`);
      }
    });

    /* 专题导航 */
    $$('[data-topic]').forEach(b => b.addEventListener('click', () => {
      if (b.dataset.topic === '态势总览') { location.href = '../态势总览/index.html'; return; }
      if (b.dataset.topic === '综合监测') { location.href = '../综合监测/index.html'; return; }
      toast(`演示原型已实现态势总览、综合监测与四预推演；${b.dataset.topic}沿用项目既有页面`);
    }));
    const agentBtn = $('#btnAgent');
    if (agentBtn) agentBtn.addEventListener('click', () => toast('智能体值班台在态势总览，可从顶部「态势总览」进入'));
    $('#btnFull').addEventListener('click', () => {
      if (document.fullscreenElement) document.exitFullscreen();
      else document.documentElement.requestFullscreen();
    });
    $('#btnAdmin').addEventListener('click', () => {
      // 与态势总览一致：写入演示登录态（模拟单点登录）后直达业务工作台
      try {
        localStorage.setItem('arco-pro-user-status', 'login');
        sessionStorage.setItem('arco-pro-user-status', 'login');
      } catch (_) { /* 存储不可用时由后台登录页兜底 */ }
      const url = '../../../../admin/dashboard.html';
      const win = window.open(url, '_blank');
      if (win) win.opener = null;
      else window.location.href = url;
    });
    $('#btnLogout').addEventListener('click', () => {
      try {
        localStorage.removeItem('arco-pro-user-status');
        sessionStorage.removeItem('arco-pro-user-status');
      } catch (_) { /* ignore */ }
      window.location.href = '../../../../admin/login-cover.html';
    });

    $$('dialog [data-close]').forEach(b => b.addEventListener('click', e => e.target.closest('dialog').close()));
    $('#objDialog').addEventListener('close', () => {
      destroyHydroChart();
      activeSectionId = null;
      activeEngineeringId = null;
    });

    let rz;
    window.addEventListener('resize', () => {
      fitScreen();
      clearTimeout(rz);
      rz = setTimeout(renderRain, 200);
    });
  }

  /* ---------- 启动 ---------- */
  function init() {
    // 承接态势总览选中的预报任务：?scn=base|p30|p50
    const scnFromUrl = new URLSearchParams(location.search).get('scn');
    if (SCN[scnFromUrl]) state.scn = scnFromUrl;
    fitScreen();
    tick();
    setInterval(tick, 1000);
    MapView.init();
    buildFcLayer();
    bindEvents();
    applyScenario();
  }

  document.addEventListener('DOMContentLoaded', init);
  return { init };
})();
