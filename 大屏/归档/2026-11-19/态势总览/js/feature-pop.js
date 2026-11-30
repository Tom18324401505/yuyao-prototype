/* 地图要素弹窗：态势总览与综合监测共用同一套对象卡、过程线与定位 */
window.FeaturePop = (() => {
  const $ = (s, root = document) => root.querySelector(s);
  const $$ = (s, root = document) => [...root.querySelectorAll(s)];

  const TYPE_NAME = {
    reservoir: '水库工程', section: '重要断面', hydro: '水位站', tide: '潮位站',
    gate: '拦河闸坝', pump: '泵站', flow: '流量站', rain: '雨量站',
    video: '视频点位', drone: '无人机',
    warehouse: '物资仓库', shelter: '避灾点', keyobj: '重点防汛对象'
  };

  function find(id) {
    const D = window.DEMO;
    if (!D) return null;
    const st = (D.stations || []).find(x => x.id === id);
    const o = (D.mapObjects || []).find(x => x.id === id) || st || (D.sections || []).find(x => x.id === id);
    if (!o) return null;
    const r = (D.reservoirs || []).find(x => x.id === id);
    const sec = (D.sections || []).find(x => x.id === id || (st && (x.stationIds || []).includes(st.id)));
    return { o, r, sec, st };
  }

  function kpi(k, v, u, sub) {
    return `<div class="kv"><span class="k">${k}</span><div class="v">${v}${u ? `<small> ${u}</small>` : ''}</div><span class="kv-sub">${sub || ''}</span></div>`;
  }

  function openDialog(dlg) {
    if (!dlg || dlg.open) return;
    if (typeof dlg.showModal === 'function') dlg.showModal();
    else dlg.setAttribute('open', '');
  }

  function bindOnce() {
    const dlg = $('#objDialog');
    if (!dlg || dlg.dataset.featureBound) return;
    dlg.dataset.featureBound = '1';
    dlg.addEventListener('click', e => { if (e.target === dlg) dlg.close(); });
    $$('[data-close]', dlg).forEach(b => b.addEventListener('click', () => dlg.close()));
    $$('[data-max]', dlg).forEach(b => b.addEventListener('click', () => {
      const on = !dlg.classList.contains('is-max');
      dlg.classList.toggle('is-max', on);
      b.title = on ? '还原' : '最大化';
      b.setAttribute('aria-label', b.title);
      const use = $('use', b);
      if (use) use.setAttribute('href', on ? '#i-restore' : '#i-fullscreen');
    }));
  }

  function open(id) {
    const hit = find(id);
    const dlg = $('#objDialog');
    if (!hit || !dlg) return;
    dlg.classList.remove('is-media');
    dlg.querySelector('.media-tabs')?.remove();
    bindOnce();
    const { o, r, sec } = hit;
    const now = new Date();
    const p2 = n => String(n).padStart(2, '0');
    const upd = `${now.getFullYear()}-${p2(now.getMonth() + 1)}-${p2(now.getDate())} ${p2(now.getHours())}:${p2(now.getMinutes())}:${p2(now.getSeconds())}`;
    $('#objTitle').textContent = o.name;
    $('#objSub').textContent = '';
    dlg.classList.toggle('is-engineering', Boolean(r) || o.type === 'gate' || o.type === 'pump' || o.type === 'warehouse');

    const cards = [];
    let unit = o.unit || '';
    let curveName = '过程';
    let base = Number(o.value) || 0;
    if (r) {
      cards.push(kpi('库水位', r.level.toFixed(2), 'm', r.status));
      cards.push(kpi('汛限 / 设计', `${r.flood.toFixed(2)} / ${r.design.toFixed(2)}`, 'm', '特征水位'));
      cards.push(kpi('蓄水量', r.storage, '万m³', '当前'));
      cards.push(kpi('出库', r.out, 'm³/s', '当前'));
      base = r.level; unit = 'm'; curveName = '库水位过程';
    } else if (sec && (o.type === 'section' || o.type === 'hydro')) {
      cards.push(kpi('实测水位', sec.level.toFixed(2), 'm', sec.status));
      cards.push(kpi('警戒 / 保证', `${sec.warn.toFixed(2)} / ${sec.guar.toFixed(2)}`, 'm', '特征水位'));
      cards.push(kpi('桩号', sec.chainage || '—', '', sec.river || ''));
      cards.push(kpi('堤防长度', sec.leveeLen, 'km', '保护范围'));
      base = sec.level; unit = 'm'; curveName = '水位过程';
    } else if (o.type === 'warehouse') {
      cards.push(kpi('库存', o.value, o.unit, o.status));
      cards.push(kpi('片区', o.region || '—', '', '物资布点'));
      cards.push(kpi('状态', o.status, '', o.status === '紧张' ? '优先补库' : '可调用'));
      cards.push(kpi('类型', '防汛物资', '', '编织袋 / 水泵 / 照明'));
      curveName = '库存变化';
    } else if (o.type === 'shelter') {
      cards.push(kpi('在册 / 容量', o.value, '人', o.status));
      cards.push(kpi('片区', o.region || '—', '', '避灾安置'));
      cards.push(kpi('状态', o.status, '', o.status === '空闲' ? '未启用' : '可继续安置'));
      cards.push(kpi('类型', '避灾点', '', '镇街安置点'));
      curveName = '在册人数';
    } else if (o.type === 'keyobj') {
      cards.push(kpi('防护等级', o.value, '', o.status));
      cards.push(kpi('片区', o.region || '—', '', '重点防汛对象'));
      cards.push(kpi('状态', o.status, '', '值守关注'));
      cards.push(kpi('类型', '重点对象', '', '堤防 / 枢纽 / 片区'));
      curveName = '关注指数';
      base = o.status.includes('超保证') ? 4.2 : (o.status.includes('超警戒') ? 3.4 : 2.2);
      unit = '';
    } else if (o.type === 'gate' || o.type === 'pump') {
      cards.push(kpi(o.type === 'pump' ? '排水流量' : '闸上水位', o.value, o.unit, o.status));
      cards.push(kpi('工况', o.status, '', o.type === 'pump' ? '泵站' : '闸门'));
      cards.push(kpi('所属', '工情', '', '调度对象'));
      cards.push(kpi('最近更新', p2(now.getHours()) + ':' + p2(now.getMinutes()), '', '实况'));
      curveName = o.type === 'pump' ? '排水流量过程' : '闸上水位过程';
      unit = o.unit || '';
    } else {
      cards.push(kpi('当前值', o.value, o.unit, o.status || ''));
      cards.push(kpi('类型', TYPE_NAME[o.type] || '监测对象', '', ''));
      cards.push(kpi('状态', o.status || '—', '', ''));
      cards.push(kpi('最近更新', `${p2(now.getHours())}:${p2(now.getMinutes())}`, '', '实况'));
      curveName = o.type === 'rain' ? '时段雨量过程' : (o.type === 'tide' ? '潮位过程' : '监测过程');
    }

    const warnCls = String(o.status || '').includes('超') || o.status === '紧张' || o.status === '重点盯防';
    $('#objBody').innerHTML = `
      <div class="obj-head-line">
        <span class="type">${TYPE_NAME[o.type] || '监测对象'}</span>
        <span class="type ${warnCls ? 'is-warn' : 'is-normal'}">${o.status || '—'}</span>
        <span class="time">${o.region ? o.region + ' · ' : ''}最近更新 ${upd}</span>
      </div>
      <div class="obj-kv" style="grid-template-columns:repeat(4,1fr)">${cards.join('')}</div>
      <div class="split-title" style="margin-bottom:4px">${curveName}<span class="line"></span><span class="link">前24小时${unit ? ' · ' + unit : ''}</span></div>
      <div class="curve-box" id="objCurve"></div>
      <div class="risk-actions">
        <button class="btn btn-sm" type="button" data-feature-locate>定位到地图</button>
      </div>`;
    openDialog(dlg);

    const labels = ['08:00', '12:00', '16:00', '20:00', '00:00', '04:00', '08:00', '12:00', '16:00'];
    const values = labels.map((_, i) => +(base + Math.sin(i / 2.2) * (unit === 'm' ? 0.18 : Math.max(base * 0.08, 1)) + (i > 5 ? (unit === 'm' ? 0.12 : 2) : 0)).toFixed(2));
    const max = Math.max(...values);
    const min = Math.min(...values);
    const pad = Math.max((max - min) * 0.35, unit === 'm' ? 0.4 : 1);
    if (window.Charts && $('#objCurve')) {
      const thresholds = [];
      if (r) {
        thresholds.push({ name: '汛限', value: r.flood, color: 'rgba(255,157,56,.9)' });
        thresholds.push({ name: '设计', value: r.design, color: 'rgba(255,89,92,.9)' });
      } else if (sec && unit === 'm') {
        thresholds.push({ name: '警戒', value: sec.warn, color: 'rgba(255,223,110,.85)' });
        thresholds.push({ name: '保证', value: sec.guar, color: 'rgba(255,89,92,.85)' });
      }
      Charts.line($('#objCurve'), {
        labels,
        min: Math.min(min, ...(thresholds.map(t => t.value))) - pad * 0.2,
        max: Math.max(max, ...(thresholds.map(t => t.value))) + pad * 0.15,
        height: 190,
        unit: unit || '',
        splitAt: 0,
        series: [{ values, color: '#12f1e8', width: 2, area: true, dotEvery: 2 }],
        thresholds
      });
    }
    const loc = $('[data-feature-locate]', dlg);
    if (loc) loc.addEventListener('click', () => {
      if (window.MapView) window.MapView.locate(id);
    });
  }

  return { open, find };
})();
