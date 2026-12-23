/* 演示数据：仅用于态势总览大屏原型，数值、时间与站点位置均为示意 */
window.DEMO = (() => {
  const rainTrend = {
    labels: ['11/09', '11/10', '11/11', '11/12', '11/13', '11/14', '11/15', '11/16', '11/17', '11/18'],
    values: [6.4, 0, 13.8, 38.2, 42.6, 18.4, 9.2, 26.4, 78.2, 64.0],
    forecastFrom: 7
  };

  const rainTrend24h = {
    labels: ['14时', '17时', '20时', '23时', '02时', '05时', '08时', '11时', '14时', '17时', '20时', '23时', '02时', '05时', '08时', '11时'],
    values: [1.8, 3.6, 5.4, 4.2, 3.1, 2.5, 4.6, 3.4, 6.2, 11.4, 16.8, 22.5, 19.8, 14.2, 9.6, 5.4],
    forecastFrom: 8
  };

  const rainPeriods = {
    past: {
      24: { total: 28.6, label: '近24小时雨量' },
      3: { total: 70.2, label: '近3天雨量' },
      5: { total: 112.6, label: '近5天雨量' },
      7: { total: 123.0, label: '近7天雨量' }
    },
    future: {
      24: { total: 68.4, label: '未来24小时降雨' },
      48: { total: 156.8, label: '未来48小时降雨' },
      72: { total: 230.0, label: '未来72小时降雨' }
    }
  };

  const areaHistory = {
    '南部山区': { 24: 20.0, 48: 36.0, 72: 50.0, 3: 20.0, 5: 34.0, 7: 46.0 },
    '姚江上游': { 24: 16.0, 48: 29.0, 72: 40.0, 3: 24.0, 5: 32.0, 7: 42.0 },
    '城区片': { 24: 14.0, 48: 26.0, 72: 36.0, 3: 14.0, 5: 24.0, 7: 34.0 },
    '姚东': { 24: 10.0, 48: 19.0, 72: 26.0, 3: 11.0, 5: 19.0, 7: 27.0 },
    '姚西北': { 24: 10.0, 48: 18.0, 72: 25.0, 3: 8.0, 5: 16.0, 7: 23.0 },
    '姚北': { 24: 8.0, 48: 14.0, 72: 20.0, 3: 6.0, 5: 13.0, 7: 18.0 }
  };

  const areas = [
    { name: '南部山区', v: 42.6 },
    { name: '姚江上游', v: 36.2 },
    { name: '城区片', v: 31.8 },
    { name: '姚东', v: 28.4 },
    { name: '姚西北', v: 22.6 },
    { name: '姚北', v: 18.2 }
  ];

  const areasPast = [
    { name: '南部山区', v: 18.2 },
    { name: '姚江上游', v: 21.4 },
    { name: '城区片', v: 12.6 },
    { name: '姚东', v: 9.8 },
    { name: '姚西北', v: 7.2 },
    { name: '姚北', v: 5.4 }
  ];

  const reservoirs = [
    {
      id: 'siminghu', name: '四明湖水库', short: '四明湖', x: 444.1, y: 594.1,
      level: 22.18, flood: 21.80, design: 24.20, storage: 6820, out: 68, rain: 46.2,
      status: '超汛限', statusClass: 'orange', capFlood: 268, capDesign: 1420, rainFlood: 0, rainDesign: 138, inflow: 96,
      damType: '粘土斜墙坝', damProfile: 'clay-slope'
    },
    {
      id: 'lianghui', name: '梁辉水库', short: '梁辉', x: 550.2, y: 530.6,
      level: 16.42, flood: 16.20, design: 18.50, storage: 2180, out: 22, rain: 38.4,
      status: '正常', statusClass: 'green', capFlood: 186, capDesign: 960, rainFlood: 34, rainDesign: 178, inflow: 34,
      damType: '混凝土面板堆石坝', damProfile: 'cfrd'
    },
    {
      id: 'shuangxikou', name: '双溪口水库', short: '双溪口', x: 734.7, y: 594.1,
      level: 12.86, flood: 12.70, design: 14.80, storage: 1120, out: 12, rain: 26.4,
      status: '正常', statusClass: 'green', capFlood: 154, capDesign: 820, rainFlood: 38, rainDesign: 200, inflow: 20,
      damType: '混凝土重力坝', damProfile: 'gravity'
    },
    {
      id: 'lubu', name: '陆埠水库', short: '陆埠', x: 635.7, y: 569.5,
      level: 15.24, flood: 15.40, design: 17.60, storage: 1640, out: 0, rain: 32.8,
      status: '正常', statusClass: 'green', capFlood: 312, capDesign: 1180, rainFlood: 46, rainDesign: 174, inflow: 28,
      damType: '粘土心墙砂壳坝', damProfile: 'clay-core'
    }
  ];

  /* 水文站台账：一个站可接入水位 / 流量 / 降雨中的一项或多项，并可关联视频；
     水位计与断面为一对多关系中的“多”侧：一个水位计只归属一个断面，一个断面可挂多个水位计 */
  const stations = [
    { id: 'st-zhangting', geoKey: 'zhangting', code: '3302810012', name: '丈亭水位站', x: 681.3, y: 463.5,
      items: ['level'], level: 4.16, levelAt: '14:20', online: true,
      section: 'zhangting', videos: [{ name: '丈亭河段球机', status: '在线' }] },
    { id: 'st-shushan', geoKey: 'shushan', code: '3302810018', name: '蜀山闸上水位站', x: 603.2, y: 472.9,
      items: ['level'], level: 4.12, levelAt: '14:15', online: true,
      section: 'shushan', videos: [{ name: '蜀山大闸枪机', status: '在线' }] },
    { id: 'st-chengqu', geoKey: 'chengqu', code: '3302810025', name: '余姚城区水位站', x: 544, y: 453.9,
      items: ['level', 'rain'], level: 3.42, levelAt: '14:20', rain: 28.6, rainWindow: '近 24 小时', online: true,
      section: 'chengqu', videos: [{ name: '城区河道枪机', status: '在线' }] },
    { id: 'st-xihenghe', geoKey: 'xihenghe', code: '3302810031', name: '西横河水位站', x: 490, y: 410.7,
      items: ['level'], level: 2.86, levelAt: '14:10', online: true,
      section: 'xihenghe', videos: [{ name: '西横河闸枪机', status: '在线' }] },
    { id: 'st-yaojiangzha', geoKey: 'yaojiangzha', code: '3302810037', name: '姚江大闸上水位站', x: 777.2, y: 519.8,
      items: ['level', 'flow', 'rain'], level: 3.28, levelAt: '14:18', flow: 320, flowStatus: '流量预警',
      rain: 22.4, rainWindow: '近 24 小时', online: true,
      section: 'yaojiangzha', videos: [{ name: '闸上球机', status: '在线' }, { name: '闸下枪机', status: '在线' }] },
    { id: 'st-linhaipu', geoKey: 'linhaipu', code: '3302810044', name: '临海浦水位站', x: 366, y: 255.2,
      items: ['level'], level: 2.94, levelAt: '14:12', online: true,
      section: 'linhaipu', videos: [{ name: '临海浦闸上枪机', status: '在线' }] },
    { id: 'flow-zhangting', code: 'SID-YY-0201', name: '丈亭流量站', x: 690, y: 471,
      items: ['flow'], flow: 186, online: true, section: null, videos: [] },
    { id: 'flow-yaojiang', code: 'SID-YY-0202', name: '姚江大闸流量站', x: 776.8, y: 534.5,
      items: ['flow'], flow: 320, flowStatus: '流量预警', status: '流量预警', cls: 'alert', online: true,
      section: null, videos: [] },
    { id: 'rain-siming', code: 'SID-YY-0401', name: '四明山雨量站', x: 436.1, y: 628.5,
      items: ['rain'], rain: 68.4, rainWindow: '未来 72 小时', status: '未来72h', online: true, section: null, videos: [] },
    { id: 'rain-liangnong', code: 'SID-YY-0402', name: '梁弄雨量站', x: 469.7, y: 601,
      items: ['rain'], rain: 52.6, rainWindow: '未来 72 小时', status: '未来72h', online: true, section: null, videos: [] },
    { id: 'rain-zhangting', code: 'SID-YY-0403', name: '丈亭雨量站', x: 681.3, y: 463.5,
      items: ['rain'], rain: 41.8, rainWindow: '未来 72 小时', status: '未来72h', online: true, section: null, videos: [] },
    { id: 'rain-simen', code: 'SID-YY-0404', name: '泗门雨量站', x: 422.7, y: 302.1,
      items: ['rain'], rain: 33.2, rainWindow: '未来 72 小时', status: '未来72h', online: true, section: null, videos: [] },
    { id: 'rain-xiajialing', code: 'SID-YY-0405', name: '夏家岭雨量站', x: 464, y: 666,
      items: ['rain'], rain: 61.2, rainWindow: '未来 72 小时', status: '未来72h', online: true, section: null, videos: [] },
    { id: 'rain-luting', code: 'SID-YY-0406', name: '鹿亭雨量站', x: 441, y: 658,
      items: ['rain'], rain: 48.6, rainWindow: '未来 72 小时', status: '未来72h', online: true, section: null, videos: [] },
    { id: 'rain-dalan', code: 'SID-YY-0407', name: '大岚雨量站', x: 467, y: 671,
      items: ['rain'], rain: 57.4, rainWindow: '未来 72 小时', status: '未来72h', online: true, section: null, videos: [] },
    { id: 'rain-liangnongzhen', code: 'SID-YY-0408', name: '梁弄镇雨量站', x: 489, y: 682,
      items: ['rain'], rain: 44.8, rainWindow: '未来 72 小时', status: '未来72h', online: true, section: null, videos: [] },
    { id: 'rain-lizhou', code: 'SID-YY-0409', name: '梨洲雨量站', x: 512, y: 468,
      items: ['rain'], rain: 24.2, rainWindow: '未来 72 小时', status: '未来72h', online: true, section: null, videos: [] },
    { id: 'rain-yangming', code: 'SID-YY-0410', name: '阳明雨量站', x: 548, y: 438,
      items: ['rain'], rain: 26.8, rainWindow: '未来 72 小时', status: '未来72h', online: true, section: null, videos: [] },
    { id: 'rain-fengshan', code: 'SID-YY-0411', name: '凤山雨量站', x: 572, y: 472,
      items: ['rain'], rain: 21.4, rainWindow: '未来 72 小时', status: '未来72h', online: true, section: null, videos: [] },
    { id: 'rain-lanjiang', code: 'SID-YY-0412', name: '兰江雨量站', x: 528, y: 492,
      items: ['rain'], rain: 19.6, rainWindow: '未来 72 小时', status: '未来72h', online: true, section: null, videos: [] },
    { id: 'rain-ditang', code: 'SID-YY-0413', name: '低塘雨量站', x: 404, y: 348,
      items: ['rain'], rain: 16.8, rainWindow: '未来 72 小时', status: '未来72h', online: true, section: null, videos: [] },
    { id: 'rain-xiaocaoe', code: 'SID-YY-0414', name: '小曹娥雨量站', x: 348, y: 286,
      items: ['rain'], rain: 14.2, rainWindow: '未来 72 小时', status: '未来72h', online: true, section: null, videos: [] },
    { id: 'rain-langxia', code: 'SID-YY-0415', name: '朗霞雨量站', x: 428, y: 388,
      items: ['rain'], rain: 18.4, rainWindow: '未来 72 小时', status: '未来72h', online: true, section: null, videos: [] },
    { id: 'rain-hemudu', code: 'SID-YY-0416', name: '河姆渡雨量站', x: 748, y: 548,
      items: ['rain'], rain: 23.6, rainWindow: '未来 72 小时', status: '未来72h', online: true, section: null, videos: [] },
    { id: 'rain-lubuzhen', code: 'SID-YY-0417', name: '陆埠镇雨量站', x: 688, y: 608,
      items: ['rain'], rain: 34.2, rainWindow: '未来 72 小时', status: '未来72h', online: true, section: null, videos: [] }
  ];

  /* 断面台账：记录防洪对象（断面编码、桩号、独立符号坐标、堤防与阈值）；
     一个断面可关联多个水位计，stationIds 首个为该断面的代表水位计 */
  const sections = [
    {
      id: 'zhangting', name: '丈亭', code: 'DM-YJ-001', stationIds: ['st-zhangting'],
      x: 682.5, y: 484.3, chainage: 'K12+350', angle: 58,
      river: '姚江 · 丈亭段', leveeLen: 3.2, short: '丈亭',
      histMax: 4.38, warn: 3.80, guar: 4.10, peak: 4.26, peakAt: '11-16 03:00',
      first: '11-15 18:00', dur: 9.5, fcDur: 14.0, status: '超保证', risk: true
    },
    {
      id: 'shushan', name: '蜀山闸上', code: 'DM-YJ-002', stationIds: ['st-shushan'],
      x: 602, y: 468.5, chainage: 'K9+800', angle: 75,
      river: '姚江 · 蜀山闸上', leveeLen: 2.6, short: '蜀山',
      histMax: 4.28, warn: 4.00, guar: 4.30, peak: 4.18, peakAt: '11-16 01:00',
      first: '11-15 17:00', dur: 4.0, fcDur: 9.5, status: '超警戒', risk: true
    },
    {
      id: 'chengqu', name: '余姚城区', code: 'DM-HQ-001', stationIds: ['st-chengqu'],
      x: 545.4, y: 456.6, chainage: 'K4+600', angle: 63,
      river: '候青江 · 城区段', leveeLen: 2.4, short: '城区',
      histMax: 3.72, warn: 3.60, guar: 3.90, peak: 3.58, peakAt: '11-16 00:00',
      first: '—', dur: 0, fcDur: 0, status: '正常', risk: false
    },
    {
      id: 'xihenghe', name: '西横河', code: 'DM-XH-001', stationIds: ['st-xihenghe'],
      x: 469.2, y: 435.9, chainage: 'K2+100', angle: -50,
      river: '西横河 · 城西片', leveeLen: 1.8, short: '西横河',
      histMax: 3.14, warn: 3.00, guar: 3.20, peak: 3.02, peakAt: '11-16 02:00',
      first: '—', dur: 0, fcDur: 0, status: '正常', risk: false
    },
    {
      id: 'yaojiangzha', name: '姚江大闸上', code: 'DM-YJ-003', stationIds: ['st-yaojiangzha'],
      x: 777.2, y: 519.8, chainage: 'K18+900', angle: 51,
      river: '姚江 · 大闸上游', leveeLen: 2.5, short: '大闸上',
      histMax: 3.46, warn: 3.20, guar: 3.50, peak: 3.52, peakAt: '11-16 05:00',
      first: '11-15 22:00', dur: 2.5, fcDur: 11.0, status: '超警戒', risk: true
    },
    {
      id: 'linhaipu', name: '临海浦', code: 'DM-LH-001', stationIds: ['st-linhaipu'],
      x: 415.9, y: 229, chainage: 'K1+750', angle: -28,
      river: '临海浦 · 北排通道', leveeLen: 1.6, short: '临海浦',
      histMax: 3.02, warn: 2.90, guar: 3.10, peak: 3.06, peakAt: '11-16 04:00',
      first: '11-15 20:00', dur: 1.5, fcDur: 8.0, status: '超警戒', risk: true
    }
  ];

  // 派生字段：站点类型/图层/监测项、地图展示值，以及所属断面与视频的默认值
  // 雨量着色：筛选时段终点往回的 1h / 3h / 24h 累计（mm）。红 > 黄 > 蓝。
  const RAIN_GRADE = {
    'rain-siming': [36, 46, 68.4],
    'rain-liangnong': [20, 52.6, 52.6],
    'rain-zhangting': [12, 28, 41.8],
    'rain-simen': [8, 18, 33.2],
    'rain-xiajialing': [22, 48, 118],
    'rain-luting': [33, 42, 48.6],
    'rain-dalan': [14, 54, 57.4],
    'rain-liangnongzhen': [26, 60, 126],
    'rain-lizhou': [6, 14, 24.2],
    'rain-yangming': [7, 16, 26.8],
    'rain-fengshan': [5, 12, 21.4],
    'rain-lanjiang': [4, 11, 19.6],
    'rain-ditang': [6, 12, 16.8],
    'rain-xiaocaoe': [4, 9, 14.2],
    'rain-langxia': [5, 11, 18.4],
    'rain-hemudu': [8, 20, 23.6],
    'rain-lubuzhen': [32, 34.2, 34.2]
  };

  stations.forEach(st => {
    st.type = st.type || (st.id.startsWith('flow-') ? 'flow' : (st.id.startsWith('rain-') ? 'rain' : 'hydro'));
    st.layer = st.layer || (st.type === 'flow' ? 'ly-flow' : (st.type === 'rain' ? 'ly-rain' : 'ly-hydro'));
    st.items = st.items && st.items.length ? st.items : ['level'];
    st.online = st.online !== false;
    st.videos = st.videos || [];
    // 一个水位计只归属一个断面：未显式配置时，按断面台账反查
    if (!st.section) {
      const owner = sections.find(sec => (sec.stationIds || []).includes(st.id));
      st.section = owner ? owner.id : null;
    }
    if (!st.status) st.status = st.online ? '在线' : '离线';
    if (st.type === 'rain') {
      const g = RAIN_GRADE[st.id] || [0, 0, st.rain];
      st.rain1 = g[0];
      st.rain3 = g[1];
      st.rain24 = g[2];
      st.rain = g[2];
    }
    if (st.items.includes('level')) { st.value = st.level.toFixed(2); st.unit = 'm'; }
    else if (st.items.includes('flow')) { st.value = String(st.flow); st.unit = 'm³/s'; }
    else { st.value = st.rain.toFixed(1); st.unit = 'mm'; }
  });
  sections.forEach(sec => {
    // 断面可关联多个水位计，首个为代表水位计；未配置时按站点所属断面反查
    sec.stationIds = sec.stationIds && sec.stationIds.length
      ? sec.stationIds
      : stations.filter(st => st.section === sec.id).map(st => st.id);
    const st = stations.find(x => x.id === sec.stationIds[0]);
    ['level', 'levelAt'].forEach(k => Object.defineProperty(sec, k, { get: () => st[k], enumerable: true }));
    sec.type = 'section'; sec.layer = 'ly-section';
    sec.value = st.level.toFixed(2); sec.unit = 'm';
    sec.cls = sec.risk ? 'alert' : '';
  });

  const outlets = [
    {
      name: '陶家路老闸', short: '陶家路', type: 'gate', sub: '陶家路江出海口 · 潮位站',
      inner: 2.86, outer: 2.42, can: true, window: '16:20—20:40',
      gateOpen: 2, gateTotal: 4, pumpRun: 0, pumpTotal: 0, flow: 86
    },
    {
      name: '临海浦闸', short: '临海浦', type: 'pump', sub: '临海浦通道 · 潮位站',
      inner: 2.94, outer: 2.68, can: true, window: '17:00—20:10',
      gateOpen: 1, gateTotal: 2, pumpRun: 2, pumpTotal: 3, flow: 42
    },
    {
      name: '姚江大闸', short: '姚江大闸', type: 'gate', sub: '姚江干流东泄 · 潮位站',
      inner: 3.28, outer: 2.75, can: false, window: '—',
      gateOpen: 0, gateTotal: 6, pumpRun: 0, pumpTotal: 4, flow: 0
    },
    {
      name: '泗门闸', short: '泗门闸', type: 'pump', sub: '泗门通道 · 潮位站',
      inner: 2.71, outer: 2.48, can: true, window: '15:40—19:50',
      gateOpen: 1, gateTotal: 3, pumpRun: 1, pumpTotal: 2, flow: 28
    }
  ];

  /* 易涝点示意，片区与断面、重点防汛对象一致，供智能播报统计。 */
  const waterlogs = [
    { name: '丈亭镇区', status: '积水' },
    { name: '蜀山闸上片', status: '积水' },
    { name: '临海浦两岸', status: '积水' },
    { name: '陆埠库区村庄', status: '关注' },
    { name: '城区候青江', status: '正常' },
    { name: '西横河片', status: '正常' }
  ];

  const health = [
    { id: 'device', name: '设备在线率', value: 88.6, num: 2184, den: 2215, color: '#12f1e8', source: '物联网平台', window: '当前在线／纳入监测设备', offline: { hydro: 12, video: 8, gate: 6, other: 5 } },
    { id: 'missing', name: '数据缺测率', value: 0.8, num: 37, den: 4600, color: '#f8c247', source: '数据整编平台', window: '当前缺测／应报测项' },
    { id: 'patrol', name: '工程巡查率', value: 96.0, num: 388, den: 404, color: '#13f6bb', source: '业务平台', window: '近30天 10-17 — 11-15' }
  ];

  /* origin: system=系统发起 / agent=智能体发起 / manual=人工发起 */
  const scenarios = [
    {
      id: 'base', name: '自动滚动基线', kind: 'rolling', badge: '滚动预报', taskNo: 'T-20260810-1800', assumed: false, rain: 128.4, start: '08-10 18:00',
      origin: 'system', status: '滚动预报', audit: '自动滚动', risk: 2, first: '08-11 04:00', usable: true, current: true,
      stats: { flood: 4, design: 0, warn: 6, guar: 1 },
      rise: 0.18, outAdd: 12, peakAdj: 0,
      /* 预报方案弹层默认滚动基线口径（与业务后台预报调度任务 1:1 对齐） */
      report: {
        title: '烟花/72h/128.4mm/自动（08/10 18:00）',
        subtitle: '自动滚动基线 ｜ 正算① · 常规汛限控泄基线',
        issued: '08/10 18:00',
        startAt: '2026/08/10 18:00:00',
        horizon: '72小时',
        areaRain: 128.40,
        river: {
          warn: 6, guar: 1,
          peakStation: '余姚站', peakLevel: 3.16, peakAt: '2026/08/11 19:00:00'
        },
        reservoir: {
          flood: 4, design: 0,
          peaks: [
            { name: '四明湖', level: 16.90, at: '2026/08/12 05:00:00' },
            { name: '双溪口', level: 60.95, at: '2026/08/12 03:00:00' },
            { name: '梁辉', level: 43.56, at: '2026/08/12 04:00:00' },
            { name: '陆埠', level: 48.44, at: '2026/08/12 03:00:00' }
          ]
        },
        levee: { overTop: 0, guarToTop: 8.6 }
      }
    },
    {
      id: 'p30', name: '基准 +30 mm', taskNo: 'FCT-20261112-02', assumed: true, rain: 230.0, start: '11-12 15:00',
      origin: 'agent', status: '未审核', audit: '—', risk: 2, first: '11-12 19:00', usable: true, current: true,
      stats: { flood: 5, design: 3, warn: 5, guar: 3 },
      rise: 0.30, outAdd: 24, peakAdj: 0.08
    },
    {
      id: 'p50', name: '基准 +50 mm', taskNo: 'FCT-20261112-03', assumed: true, rain: 250.0, start: '11-12 15:00',
      origin: 'manual', status: '未审核', audit: '—', risk: 2, first: '11-12 18:00', usable: true, current: true,
      stats: { flood: 5, design: 3, warn: 5, guar: 3 },
      rise: 0.42, outAdd: 36, peakAdj: 0.15
    }
  ];

  /* 调度运行双模式内容：live 为未选任务时的实况分析，base/p30/p50 为预报任务分域成果 */
  const forecast = {
    live: {
      overview: '一大三中入库 234、出库 198 m³/s；四明湖超汛限 0.38 m。',
      reservoir: '4 座水库合计蓄水 11,760 万 m³，占汛限库容 53.2%；四明湖超汛限，可纳库容 268 万 m³。',
      plain: '6 个重要断面中 4 个超警、1 个超保证，丈亭压力最大；城区、西横河断面仍低于警戒。',
      outlet: '陶家路老闸、临海浦闸当前具备自排条件，姚江大闸受下游潮位顶托暂无自排窗口。'
    },
    base: {
      overview: {
        summary: '基准降雨 200.0 mm 下，一大三中按现控制水位运行，平原河网整体可控，需重点盯防丈亭断面。',
        advice: [
          '四明湖 16:00 前闸门开度由 30% 提至 45%，控制库水位不超过 22.40 m',
          '姚江大闸提前预降 0.15 m，为 16 日东泄留出通道'
        ],
        metrics: [
          { k: '最大入库流量', v: '268', u: 'm³/s' },
          { k: '预计削峰率', v: '16.8', u: '%' },
          { k: '风险断面', v: '2', u: '个' }
        ]
      },
      reservoir: {
        inflowVol: 1460, outflowVol: 1142,
        summary: '未来 72 小时四库入库洪量 1,460 万 m³、下泄 1,142 万 m³，预计拦蓄 318 万 m³。',
        advice: [
          '四明湖高于汛限 0.38 m，16:00 前下泄增至 80 m³/s',
          '梁辉、双溪口保持现状，预留 0.3 m 调蓄空间'
        ],
        metrics: [
          { k: '最高库水位', v: '22.40', u: 'm' },
          { k: '最高超汛限', v: '0.60', u: 'm' },
          { k: '可拦蓄水量', v: '318', u: '万m³' }
        ]
      },
      plain: {
        summary: '丈亭、蜀山闸上 17:00 起进入超警时段，平原河网水位整体上涨 0.15—0.25 m。',
        advice: [
          '丈亭、蜀山闸上堤防巡查加密至 2 小时 1 次',
          '城区片提前关闭沿江闸门，防止河水倒灌'
        ],
        metrics: [
          { k: '最高断面水位', v: '4.26', u: 'm' },
          { k: '超警历时', v: '9.5', u: 'h' },
          { k: '风险断面', v: '2', u: '个' }
        ]
      },
      outlet: {
        summary: '陶家路、临海浦两处自排窗口合计约 14.5 小时，可外排涝水约 1,120 万 m³。',
        advice: [
          '16:20—20:40 潮位窗口抢排，陶家路老闸保持全开',
          '临海浦闸 17:00 开闸，优先降低北排河网水位'
        ],
        metrics: [
          { k: '可自排时长', v: '14.5', u: 'h' },
          { k: '外排总量', v: '1,120', u: '万m³' },
          { k: '最大外排流量', v: '128', u: 'm³/s' }
        ]
      }
    },
    p30: {
      overview: {
        summary: '基准 +30 mm 情景下，入库洪量增加约 11%，2 个重点风险断面需关注，城区与陆埠水库开始承压。',
        advice: [
          '四明湖 15:00 前将开度提至 45%，控制库水位不超过 22.52 m',
          '蜀山闸上关注 16:00 前后峰值，提前转移沿江低洼人员'
        ],
        metrics: [
          { k: '最大入库流量', v: '296', u: 'm³/s' },
          { k: '预计削峰率', v: '14.2', u: '%' },
          { k: '风险断面', v: '2', u: '个' }
        ]
      },
      reservoir: {
        inflowVol: 1624, outflowVol: 1268,
        summary: '未来 72 小时四库入库洪量 1,624 万 m³、下泄 1,268 万 m³，预计拦蓄 356 万 m³。',
        advice: [
          '四明湖 15:00 前开度提至 45%，控制库水位不超 22.52 m',
          '陆埠预留 0.25 m 调蓄空间，避免与丈亭洪峰叠加'
        ],
        metrics: [
          { k: '最高库水位', v: '22.52', u: 'm' },
          { k: '最高超汛限', v: '0.72', u: 'm' },
          { k: '可拦蓄水量', v: '356', u: '万m³' }
        ]
      },
      plain: {
        summary: '平原河网预报水位整体再抬高 0.08 m，城区片与陆埠片新增超警风险。',
        advice: [
          '城区片 16:00 前关闭沿江闸门，启动候青江泵站',
          '陆埠、丈亭低洼片区提前布防，转移物资与设备'
        ],
        metrics: [
          { k: '最高断面水位', v: '4.34', u: 'm' },
          { k: '超警历时', v: '12.0', u: 'h' },
          { k: '风险断面', v: '2', u: '个' }
        ]
      },
      outlet: {
        summary: '潮位窗口压缩至约 12 小时，外排总量约 1,240 万 m³，需泵站补充强排。',
        advice: [
          '增开临海浦闸，力争 20:00 前完成第一轮抢排',
          '陶家路泵站保持 6 台运行，窗口结束后转强排'
        ],
        metrics: [
          { k: '可自排时长', v: '12.0', u: 'h' },
          { k: '外排总量', v: '1,240', u: '万m³' },
          { k: '最大外排流量', v: '142', u: 'm³/s' }
        ]
      }
    },
    p50: {
      overview: {
        summary: '基准 +50 mm 情景下，入库洪量增加约 20%，2 个重点断面需联合防控，建议启动联合预泄。',
        advice: [
          '四明湖、梁辉同步加大下泄，预腾防洪库容 320 万 m³',
          '启动平原二级响应，陶家路、临海浦泵站满负荷外排'
        ],
        metrics: [
          { k: '最大入库流量', v: '312', u: 'm³/s' },
          { k: '预计削峰率', v: '12.6', u: '%' },
          { k: '风险断面', v: '2', u: '个' }
        ]
      },
      reservoir: {
        inflowVol: 1748, outflowVol: 1392,
        summary: '未来 72 小时四库入库洪量 1,748 万 m³、下泄 1,392 万 m³，预计拦蓄 398 万 m³。',
        advice: [
          '四库按“先蓄后泄”错峰调度，四明湖、梁辉优先预泄',
          '加密坝体巡查至 1 小时 1 次，重点检查渗流与坝坡'
        ],
        metrics: [
          { k: '最高库水位', v: '22.64', u: 'm' },
          { k: '最高超汛限', v: '0.84', u: 'm' },
          { k: '可拦蓄水量', v: '398', u: '万m³' }
        ]
      },
      plain: {
        summary: '平原河网预报水位再抬高 0.15 m，超保证断面可能增至 2 个，堤防压力显著加大。',
        advice: [
          '平原河网全面预降 0.2 m，低洼片区提前布防',
          '丈亭、姚江大闸段堤防 24 小时值守，备足抢险物资'
        ],
        metrics: [
          { k: '最高断面水位', v: '4.41', u: 'm' },
          { k: '超警历时', v: '14.5', u: 'h' },
          { k: '风险断面', v: '2', u: '个' }
        ]
      },
      outlet: {
        summary: '自排窗口压缩至约 9.5 小时，外排总量约 1,310 万 m³，需全程泵站强排保障。',
        advice: [
          '泵站提前启排并延长运行，弥补窗口缩短影响',
          '姚江大闸下游潮位回落前，暂缓东泄避免顶托'
        ],
        metrics: [
          { k: '可自排时长', v: '9.5', u: 'h' },
          { k: '外排总量', v: '1,310', u: '万m³' },
          { k: '最大外排流量', v: '156', u: 'm³/s' }
        ]
      }
    }
  };

  const scenarioRiskIds = {
    base: ['zhangting', 'shushan'],
    p30: ['zhangting', 'yaojiangzha'],
    p50: ['zhangting', 'shushan']
  };

  const overview = {
    exec: {
      name: '联合调度方案 v3.2', state: '执行中', issued: '11-15 08:00',
      gateOpen: 2, gateTotal: 23, pumpRun: 3, pumpTotal: 12, reserve: 80, outletFlow: 23.88,
      progress: 62,
      next: '14:00 四明湖 闸门开度 30% → 45%', feedback: '3/5 已反馈', deviation: '+0.2 m'
    },
    summary: { inflow: 234, outflow: 198, storage: 36, peakCut: 15.4 },
    storage: { total: 10234.5, floodPct: 53.2, normalPct: 49.6, totalPct: 46.4, utilityPct: 76.8 },
    small: { s1Count: 22, s1: 1667.7, s1Pct: 70.7, s2Count: 41, s2: 167.7, s2Pct: 62.4 }
  };

  const mapObjects = [
    { id: 'siminghu', type: 'reservoir', layer: 'ly-reservoir', name: '四明湖水库', x: 444.1, y: 594.1, value: '22.18', unit: 'm', status: '超汛限', cls: 'alert', showLabel: true },
    { id: 'lianghui', type: 'reservoir', layer: 'ly-reservoir', name: '梁辉水库', x: 550.2, y: 530.6, value: '16.42', unit: 'm', status: '正常', cls: '', showLabel: true },
    { id: 'lubu', type: 'reservoir', layer: 'ly-reservoir', name: '陆埠水库', x: 635.7, y: 569.5, value: '15.24', unit: 'm', status: '正常', cls: '', showLabel: true },
    { id: 'shuangxikou', type: 'reservoir', layer: 'ly-reservoir', name: '双溪口水库', x: 734.7, y: 594.1, value: '12.86', unit: 'm', status: '正常', cls: '', showLabel: true },
    { id: 'taojialu-old', type: 'tide', layer: 'ly-tide', name: '陶家路闸下', x: 382.4, y: 176.1, value: '2.42', unit: 'm', status: '可自排', cls: '', showLabel: false },
    { id: 'linhaipu-tide', type: 'tide', layer: 'ly-tide', name: '临海浦闸下', x: 320.8, y: 211.5, value: '2.68', unit: 'm', status: '可自排', cls: '', showLabel: false },
    { id: 'yaojiang-tide', type: 'tide', layer: 'ly-tide', name: '姚江大闸', x: 775.1, y: 535.6, value: '2.75', unit: 'm', status: '暂无窗口', cls: '', showLabel: false },
    { id: 'yaojienong', type: 'gate', layer: 'ly-zhan', name: '瑶街弄调控枢纽', x: 387.6, y: 361, value: '2.64', unit: 'm', status: '闸门 2 孔开启', cls: '', showLabel: false, north: true },
    { id: 'houhai', type: 'gate', layer: 'ly-zhan', name: '后海闸', x: 419.9, y: 249, value: '2.52', unit: 'm', status: '关闸', cls: '', showLabel: false, north: true },
    { id: 'xianggongtan', type: 'gate', layer: 'ly-zhan', name: '相公坛东节制闸', x: 457.7, y: 261.4, value: '2.58', unit: 'm', status: '开闸', cls: '', showLabel: false, north: true },
    { id: 'xihanghe-gate', type: 'gate', layer: 'ly-zhan', name: '西横河闸', x: 490, y: 410.7, value: '2.88', unit: 'm', status: '闸门 1 孔开启', cls: '', showLabel: false },
    { id: 'doumen', type: 'gate', layer: 'ly-zhan', name: '斗门闸', x: 543.9, y: 417, value: '3.02', unit: 'm', status: '关闸', cls: '', showLabel: false },
    { id: 'shushan-gate', type: 'gate', layer: 'ly-zhan', name: '蜀山大闸', x: 603.2, y: 472.9, value: '4.12', unit: 'm', status: '闸门 3 孔开启', cls: '', showLabel: false },
    { id: 'siment', type: 'pump', layer: 'ly-beng', name: '泗门泵站', x: 430.7, y: 286.3, value: '42.6', unit: 'm³/s', status: '运行 · 4 台', cls: '', showLabel: true, north: true },
    { id: 'leanhu', type: 'pump', layer: 'ly-beng', name: '乐安湖泵站', x: 344.5, y: 311.2, value: '12.4', unit: 'm³/s', status: '运行 · 2 台', cls: '', showLabel: false, north: true },
    { id: 'taojialu-pump', type: 'pump', layer: 'ly-beng', name: '陶家路江出海口泵站', x: 430, y: 172, value: '86.0', unit: 'm³/s', status: '运行 · 6 台', cls: '', showLabel: true, north: true },
    { id: 'houqing', type: 'pump', layer: 'ly-beng', name: '候青江泵闸', x: 554.7, y: 448.1, value: '18.2', unit: 'm³/s', status: '运行 · 2 台', cls: '', showLabel: false },
    { id: 'wh-01', type: 'warehouse', layer: 'ly-warehouse', name: '城西防汛物资库', x: 480, y: 460, value: '1280', unit: '件', status: '充足', cls: '', showLabel: false, region: '城区片' },
    { id: 'wh-02', type: 'warehouse', layer: 'ly-warehouse', name: '泗门应急物资库', x: 360, y: 310, value: '860', unit: '件', status: '充足', cls: '', showLabel: false, region: '姚西北' },
    { id: 'wh-03', type: 'warehouse', layer: 'ly-warehouse', name: '梁弄山区物资库', x: 468.5, y: 674.6, value: '420', unit: '件', status: '紧张', cls: 'alert', showLabel: false, region: '南部山区' },
    { id: 'wh-04', type: 'warehouse', layer: 'ly-warehouse', name: '丈亭堤防物资点', x: 690, y: 500, value: '310', unit: '件', status: '正常', cls: '', showLabel: false, region: '姚江上游' },
    { id: 'wh-05', type: 'warehouse', layer: 'ly-warehouse', name: '临海浦排涝物资库', x: 400, y: 240, value: '540', unit: '件', status: '充足', cls: '', showLabel: false, region: '姚北' },
    { id: 'wh-06', type: 'warehouse', layer: 'ly-warehouse', name: '陆埠库区物资库', x: 670, y: 600, value: '280', unit: '件', status: '正常', cls: '', showLabel: false, region: '姚东' },
    { id: 'sh-01', type: 'shelter', layer: 'ly-shelter', name: '梨洲街道避灾点', x: 530, y: 470, value: '120/800', unit: '人', status: '可安置', cls: '', showLabel: false, region: '城区片' },
    { id: 'sh-02', type: 'shelter', layer: 'ly-shelter', name: '低塘社区避灾点', x: 420, y: 350, value: '0/500', unit: '人', status: '空闲', cls: '', showLabel: false, region: '姚西北' },
    { id: 'sh-03', type: 'shelter', layer: 'ly-shelter', name: '梁弄镇避灾中心', x: 483.1, y: 678, value: '86/600', unit: '人', status: '可安置', cls: '', showLabel: false, region: '南部山区' },
    { id: 'sh-04', type: 'shelter', layer: 'ly-shelter', name: '丈亭镇避灾点', x: 700, y: 530, value: '0/450', unit: '人', status: '空闲', cls: '', showLabel: false, region: '姚江上游' },
    { id: 'sh-05', type: 'shelter', layer: 'ly-shelter', name: '泗门镇避灾点', x: 380, y: 330, value: '40/550', unit: '人', status: '可安置', cls: '', showLabel: false, region: '姚西北' },
    { id: 'sh-06', type: 'shelter', layer: 'ly-shelter', name: '河姆渡避灾点', x: 750, y: 570, value: '0/380', unit: '人', status: '空闲', cls: '', showLabel: false, region: '姚东' },
    { id: 'ko-01', type: 'keyobj', layer: 'ly-keyobj', name: '四明湖大坝', x: 464.1, y: 667.2, value: '一级', unit: '', status: '重点盯防', cls: 'alert', showLabel: false, region: '南部山区' },
    { id: 'ko-02', type: 'keyobj', layer: 'ly-keyobj', name: '丈亭堤防段', x: 705, y: 490, value: '二级', unit: '', status: '超保证河段', cls: 'alert', showLabel: false, region: '姚江上游' },
    { id: 'ko-03', type: 'keyobj', layer: 'ly-keyobj', name: '姚江大闸', x: 771.5, y: 540.8, value: '一级', unit: '', status: '重点盯防', cls: 'alert', showLabel: false, region: '姚东' },
    { id: 'ko-04', type: 'keyobj', layer: 'ly-keyobj', name: '陶家路出海口', x: 430, y: 175, value: '一级', unit: '', status: '可自排', cls: '', showLabel: false, region: '姚北' },
    { id: 'ko-05', type: 'keyobj', layer: 'ly-keyobj', name: '城区候青江泵闸', x: 590, y: 488, value: '二级', unit: '', status: '运行中', cls: '', showLabel: false, region: '城区片' },
    { id: 'ko-06', type: 'keyobj', layer: 'ly-keyobj', name: '陆埠库区村庄', x: 640, y: 610, value: '二级', unit: '', status: '已通知', cls: '', showLabel: false, region: '姚东' },
    { id: 'ko-07', type: 'keyobj', layer: 'ly-keyobj', name: '蜀山闸上片区', x: 630, y: 490, value: '二级', unit: '', status: '超警戒', cls: 'alert', showLabel: false, region: '姚江上游' },
    { id: 'ko-08', type: 'keyobj', layer: 'ly-keyobj', name: '梁弄镇区', x: 449.4, y: 663.7, value: '三级', unit: '', status: '关注', cls: '', showLabel: false, region: '南部山区' }
  ];

  const northObjects = [
    { name: '东浦', x: 332, y: 292, dx: 8, dy: 5, anchor: 'start', label: true },
    { name: '全佳桥', x: 356, y: 280, dx: 8, dy: -5, anchor: 'start', label: true },
    { name: '张家', x: 378, y: 268, dx: -8, dy: -12, anchor: 'end' },
    { name: '狮山', x: 398, y: 258, dx: 8, dy: 20, anchor: 'start' },
    { name: '湖塘江', x: 318, y: 262, dx: -8, dy: -5, anchor: 'end', label: true },
    { name: '渚北', x: 368, y: 240, dx: -8, dy: 12, anchor: 'end' },
    { name: '开元', x: 390, y: 232, dx: 8, dy: -6, anchor: 'start' },
    { name: '奖嘉隆江', x: 344, y: 246, dx: 0, dy: 0, anchor: 'start' },
    { name: '陶家路老闸', x: 455, y: 200, dx: 8, dy: 5, anchor: 'start', label: true }
  ];

  const northCorridor = 'M338 366 C320 340 312 318 316 296 C320 272 334 256 352 244 C378 228 406 218 438 204';

  /* 北排二通道 C03 与西分来水 C02：现阶段标注范围，正式边界与对象清单后续补充 */
  const northChain = {
    c02: {
      name: 'C02 西分来水',
      path: 'M338 366 C326 346 314 330 306 308',
      tail: '',
      nodes: [
        { id: 'yaojienong', name: '瑶街弄调控枢纽', short: '瑶街弄', x: 387.6, y: 361, dx: 9, dy: 12, anchor: 'start', key: true },
        { id: 'xifen', name: '西分输排水通道', short: '西分通道', x: 369.3, y: 336.1, dx: 8, dy: -6, anchor: 'start', key: true },
        { id: 'leanhu', name: '乐安湖泵站', short: '乐安湖', x: 344.5, y: 311.2, dx: 8, dy: -6, anchor: 'start', key: true, fullAnchor: 'end', fullDx: -8, fullDy: -6 }
      ]
    },
    c03: {
      name: 'C03 北排二通道',
      path: northCorridor,
      nodes: [
        { id: 'qingshangang', name: '青山港／奖嘉隆江', short: '青山港', x: 376.8, y: 273.9, dx: -8, dy: -8, anchor: 'end', key: true },
        { id: 'houhai', name: '后海闸', x: 419.9, y: 249, dx: 9, dy: 3, anchor: 'start', key: true },
        { id: 'xianggongtan', name: '相公坛东节制闸', short: '相公坛东', x: 457.7, y: 261.4, dx: 8, dy: 12, anchor: 'start', key: false },
        { id: 'siment', name: '泗门泵站', x: 430.7, y: 286.3, dx: 9, dy: -6, anchor: 'start', key: true, pinLabel: true },
        { id: 'taojialujiang', name: '陶家路江整治工程', short: '陶家路江', x: 451.8, y: 227.1, dx: 8, dy: -6, anchor: 'start', key: false },
        { id: 'taojialu-pump', name: '陶家路江出海口泵站', short: '陶家路出海口', x: 430, y: 172, dx: -8, dy: -10, anchor: 'end', key: true, pinLabel: true }
      ]
    }
  };

  const constraints = [
    {
      name: '水库调蓄', count: 2,
      rows: [
        { nm: '四明湖水库', why: '库水位 22.18 m，超汛限 0.38 m', loc: 'siminghu', time: '14:20' },
        { nm: '梁辉水库', why: '库水位距汛限 0.22 m，纳雨空间有限', loc: 'lianghui', time: '14:18' }
      ]
    },
    {
      name: '河道与堤防', count: 2,
      rows: [
        { nm: '丈亭断面', why: '预报峰值 4.26 m，超保证 0.16 m', loc: 'zhangting', time: '11-16 03:00' },
        { nm: '姚江大闸上', why: '预报峰值 3.52 m，超警戒 0.32 m', loc: 'yaojiangzha', time: '11-16 05:00' }
      ]
    },
    {
      name: '平原排涝', count: 2,
      rows: [
        { nm: '泗门泵站', why: '4 台机组运行，排水流量 42.6 m³/s', loc: 'siment', time: '14:22' },
        { nm: '陶家路江通道', why: '高水位运行，自排窗口 16:20 开启', loc: 'taojialu-old', time: '预报' }
      ]
    }
  ];

  const chat = [
    {
      time: '14:12', tag: '值班摘要', cls: '', type: 'summary',
      text: '未来 72 小时全市面雨量 <b>230 mm</b>，南部山区 <b>42.6 mm</b> 最大。基准情景下 <span class="hl-gold">5 个重要断面</span>存在超警风险，最早超限为丈亭，预计 <b>11-15 18:00</b>。',
      actions: ['查看断面风险', '查看影响', '查看依据']
    },
    {
      time: '14:18', tag: '风险分析', cls: 'gold', type: 'risk',
      text: '四明湖当前 <b>22.18 m</b>，超汛限 <span class="hl-orange">0.38 m</span>；按起报时工况持续，超汛限可纳库容 <b>268 万 m³</b>。建议会商确认预泄流量，避免与下游丈亭洪峰叠加。',
      actions: ['定位对象', '查看依据', '查看断面风险']
    },
    {
      time: '14:22', tag: '任务提醒', cls: '', type: 'task',
      text: '自动预报下一轮次 <b>15:00</b> 排队中，当前成果标记<span class="hl-gold">未审核</span>，仅作研判参考；审核动作沿用业务端。',
      actions: ['查看预报方案']
    }
  ];

  const quickQuestions = ['现在什么情况', '和烟花像吗', '方案能比吗', '泗门提前开机'];

  /* 智能体值班台预演脚本。数值取自本文件既有示意数据；
     「泗门提前开机」的峰值变化只属于推演草稿，不是已审核成果。 */
  const evidence = {
    now: [
      ['实测水位', '四明湖水库 22.18 m', '11-15 14:20', '超汛限 0.38 m'],
      ['气象预报', '宁波气象 · 未来 72 小时 230 mm', '起报 11-15 08:00', '已接收'],
      ['断面成果', '丈亭峰值 4.26 m', '峰现 11-16 03:00', '超保证 0.16 m'],
      ['审核状态', '基准降雨 FCT-20261112-01', '起报 11-12 15:00', '已审核']
    ],
    history: [
      ['历史洪水', '2021 年「烟花」归档', '历史洪水库', '可调阅'],
      ['本次降雨', '未来 72 小时 230 mm，南部山区最大', '起报 11-15 08:00', '形态参照'],
      ['本次工情', '泗门泵站 4 台 · 42.6 m³/s', '11-15 14:22', '北排二通道已接入']
    ],
    compare: [
      ['基准降雨', 'FCT-20261112-01 · 200.0 mm', '11-12 15:00', '已审核'],
      ['基准 +30 mm', 'FCT-20261112-02 · 230.0 mm', '11-12 15:00', '未审核'],
      ['基准 +50 mm', 'FCT-20261112-03 · 250.0 mm', '11-12 15:00', '未审核'],
      ['可比性', '三组降雨不同，入库过程不同', '同一起报时刻', '不排名']
    ],
    whatif: [
      ['推演草稿', '泗门提前 2 小时、4 台满负荷', '未生成调度号', '未审核'],
      ['对照成果', '基准情景丈亭峰值 4.26 m', 'FCT-20261112-01', '已审核'],
      ['草稿结果', '丈亭峰值 4.18 m，仍超保证 0.08 m', '同一入库过程', '需人工复核'],
      ['现状工况', '泗门泵站 4 台 · 42.6 m³/s', '11-15 14:22', '只读']
    ],
    next: [
      ['执行方案', '联合调度方案 v3.2', '11-15 08:00 交付', '执行中 · 62%'],
      ['下一动作', '四明湖闸门开度 30% → 45%', '计划 14:00', '待核对'],
      ['现场反馈', '5 处中 3 处已反馈', '11-15 14:20', '2 处待反馈'],
      ['计划偏差', '水位 +0.2 m', '11-15 14:20', '是否调整由人判断']
    ],
    outlet: [
      ['自排窗口', '陶家路老闸 16:20—20:40', '11-15 14:20', '当前可自排'],
      ['自排窗口', '临海浦闸 17:00—20:10', '11-15 14:20', '当前可自排'],
      ['自排窗口', '姚江大闸', '11-15 14:20', '暂无窗口']
    ],
    daily: [
      ['实测水位', '四明湖水库 22.18 m', '11-15 14:20', '超汛限 0.38 m'],
      ['断面水位', '重要断面均低于警戒', '11-15 14:20', '无预警'],
      ['气象预报', '未来 72 小时 12.4 mm', '宁波气象常规预报', '无强降雨'],
      ['工程健康', '设备在线率 88.6%', '当前统计', '常规值守']
    ]
  };

  const agentDemo = {
    typhoon: {
      feed: [
        {
          time: '14:12', tag: '值班摘要', cls: '',
          text: '未来 72 小时全市面雨量 <b>230 mm</b>。四明湖 <b>22.18 m</b>，超汛限 <span class="hl-orange">0.38 m</span>；丈亭预报峰值 <b>4.26 m</b>，超保证 <span class="hl-orange">0.16 m</span>。',
          actions: ['查看断面风险', '查看依据'],
          evidence: 'now', locate: 'zhangting'
        },
        {
          time: '14:18', tag: '相似场次', cls: 'gold',
          text: '降雨偏南、东排受潮位顶托，过程形态与 2021 年<span class="hl-gold">「烟花」</span>相近。可调阅当时预泄和抢排记录，不直接套用当时出库流量。',
          actions: ['查看依据', '定位对象'],
          evidence: 'history', locate: 'siment'
        },
        {
          time: '14:22', tag: '执行跟踪', cls: '',
          text: '联合调度方案 v3.2 执行中，进度 <b>62%</b>。下一动作：四明湖闸门开度 30% → 45%。反馈 3/5，水位偏差 <b>+0.2 m</b>，是否调整由值班员判断。',
          actions: ['定位对象', '查看依据'],
          evidence: 'next', locate: 'siminghu'
        }
      ],
      questions: [
        { q: '现在什么情况', id: 'now' },
        { q: '和烟花像吗', id: 'history' },
        { q: '方案能比吗', id: 'compare' },
        { q: '泗门提前开机', id: 'whatif' }
      ],
      answers: {
        now: {
          html: `情况：未来 72 小时全市面雨量 <b>230 mm</b>，南部山区 <b>42.6 mm</b> 最大。四明湖 <b>22.18 m</b>，超汛限 <span class="hl-orange">0.38 m</span>，超汛限可纳库容 <b>268 万 m³</b>。6 个重要断面中 4 个有预警，其中丈亭超保证，峰值 <b>4.26 m</b>（超 <b>0.16 m</b>），预计 <b>11-15 18:00</b> 起超限。<br>
            建议：先会商四明湖预泄，再加密丈亭段巡查。未审核情景只作研判，不作为下令依据。<br>
            依据：四明湖 14:20 实测；宁波气象起报 11-15 08:00；基准降雨已审核。`,
          actions: ['查看断面风险', '定位对象', '查看依据'],
          evidence: 'now', locate: 'siminghu'
        },
        history: {
          html: `情况：本次雨量大、南部山区偏强，姚江东排还受杭州湾潮位顶托，与 2021 年<span class="hl-gold">「烟花」</span>的过程形态相近。历史洪水库有该场归档。不同点是北排二通道已经接入，泗门泵站当前 <b>4 台、42.6 m³/s</b>。<br>
            建议：会商时调出「烟花」的预泄和抢排记录对照，不直接套用当时的出库流量。<br>
            依据：历史洪水库「2021 烟花」；泗门 14:22 工况。`,
          actions: ['查看依据', '定位对象'],
          evidence: 'history', locate: 'siment'
        },
        compare: {
          html: `情况：三张情景卡起报都是 <b>11-12 15:00</b>，降雨不同。基准 <b>200.0 mm</b> 已审核；+30 mm 为 <b>230.0 mm</b>、+50 mm 为 <b>250.0 mm</b>，均未审核。入库过程随降雨变化，削峰率和最高库水位<b>不能横向排名</b>。<br>
            建议：要比较调度方式，需在同一降雨下另算一版。未审核情景不作为下令依据。<br>
            依据：FCT-20261112-01／02／03。`,
          actions: ['查看预报方案', '查看依据'],
          evidence: 'compare', locate: ''
        },
        whatif: {
          html: `情况：按「泗门泵站提前 2 小时、4 台满负荷」生成<b>推演草稿</b>。相对已审核的基准情景，丈亭峰值由 <b>4.26 m</b> 降到 <b>4.18 m</b>，仍超保证 <span class="hl-orange">0.08 m</span>。草稿未审核，不是执行方案。<br>
            建议：会商若采纳，转到四预推演，由预报调度员确认参数后再算正式调度。<br>
            依据：基准情景 FCT-20261112-01；泗门现状 14:22。`,
          actions: ['定位对象', '查看依据', '查看断面风险'],
          evidence: 'whatif', locate: 'siment'
        },
        outlet: {
          html: `情况：陶家路老闸、临海浦闸当前<b>可自排</b>，窗口分别为 16:20—20:40、17:00—20:10；姚江大闸暂无自排窗口。<br>
            建议：窗口开启前保持内河水位，避免错过自排时段。能否自排以预报调度模型结果为准。<br>
            依据：各潮位站 14:20 实测与模型窗口。`,
          actions: ['查看依据', '定位对象'],
          evidence: 'outlet', locate: 'taojialu-old'
        }
      }
    },
    daily: {
      feed: [
        {
          time: '14:20', tag: '值守', cls: '',
          text: '日常运行：无台风或强降雨预报，未生成预报方案。四明湖 <b>22.18 m</b>，超汛限 <span class="hl-orange">0.38 m</span>，其余工程按常规值守。',
          actions: ['定位对象', '查看依据'],
          evidence: 'daily', locate: 'siminghu'
        }
      ],
      questions: [
        { q: '今天关注什么', id: 'focus' },
        { q: '降雨大不大', id: 'rain' },
        { q: '断面有预警吗', id: 'section' },
        { q: '什么时候自排', id: 'outlet' }
      ],
      answers: {
        focus: {
          html: `情况：日常运行，无台风或强降雨预报。四明湖超汛限 <span class="hl-orange">0.38 m</span>，设备在线率 <b>88.6%</b>。<br>
            建议：跟踪四明湖水位回落，按计划完成巡检，不启动预报调度。<br>
            依据：实时水情 14:20，工程健康当前统计。`,
          actions: ['定位对象', '查看依据'],
          evidence: 'daily', locate: 'siminghu'
        },
        rain: {
          html: `情况：未来 72 小时全市面雨量 <b>12.4 mm</b>，无强降雨过程。<br>
            建议：按常规值守，关注局地短时阵雨。<br>
            依据：宁波气象常规预报。`,
          actions: ['查看依据'],
          evidence: 'daily', locate: ''
        },
        section: {
          html: `情况：当前各重要断面水位均在警戒以下，<b>无预警断面</b>。<br>
            建议：保持日常巡查，重点看超汛限水库的水位变化。<br>
            依据：实时水情 14:20。`,
          actions: ['查看依据'],
          evidence: 'daily', locate: 'zhangting'
        },
        outlet: {
          html: `情况：陶家路老闸、临海浦闸当前<b>可自排</b>，窗口分别为 16:20—20:40、17:00—20:10；姚江大闸暂无自排窗口。<br>
            建议：窗口开启前保持内河水位不高于内河现状。<br>
            依据：潮位站 14:20 实测。`,
          actions: ['查看依据', '定位对象'],
          evidence: 'outlet', locate: 'taojialu-old'
        }
      }
    }
  };

  const media = {
    groups: ['重点关注', '四明湖水库', '陆埠水库', '双溪口水库', '梁辉水库', '姚西北水闸所', '浙东引水'],
    cameras: [
      { id: 'cam-focus-1', name: '四明湖管理房取水口', group: '重点关注', online: false, star: true, x: 442.5, y: 660.8, scene: 'dam' },
      { id: 'cam-focus-2', name: '候青江闸站上层', group: '重点关注', online: true, star: true, x: 582, y: 458, scene: 'gate' },
      { id: 'cam-focus-3', name: '人居山水库坝体', group: '重点关注', online: true, star: true, x: 463.9, y: 668.3, scene: 'dam' },
      { id: 'cam-focus-4', name: '梅山大闸西边', group: '重点关注', online: true, star: false, x: 500, y: 430, scene: 'gate' },
      { id: 'cam-focus-5', name: '四明湖堰顶大溪入库站球机', group: '重点关注', online: true, star: true, x: 469.2, y: 674, scene: 'river' },
      { id: 'cam-focus-6', name: '陆埠水库洪山中学入库站', group: '重点关注', online: true, star: true, x: 640, y: 600, scene: 'river' },
      { id: 'cam-focus-7', name: '四明湖城东大溪球机', group: '重点关注', online: true, star: true, x: 493.7, y: 684.3, scene: 'river' },
      { id: 'cam-focus-8', name: '丈亭河道球机', group: '重点关注', online: true, star: false, x: 690, y: 490, scene: 'river' },
      { id: 'cam-focus-9', name: '余姚（上）球机', group: '重点关注', online: true, star: true, x: 540, y: 455, scene: 'river' },
      { id: 'cam-smh-1', name: '坝顶全景', group: '四明湖水库', online: true, star: false, x: 449.9, y: 663.7, scene: 'dam' },
      { id: 'cam-smh-2', name: '溢洪道', group: '四明湖水库', online: true, star: false, x: 448.3, y: 663.1, scene: 'gate' },
      { id: 'cam-smh-3', name: '上游库区', group: '四明湖水库', online: true, star: false, x: 451.2, y: 663.1, scene: 'dam' },
      { id: 'cam-smh-4', name: '下游河道', group: '四明湖水库', online: false, star: false, x: 477.4, y: 675.7, scene: 'river' },
      { id: 'cam-smh-5', name: '管理房枪机', group: '四明湖水库', online: true, star: false, x: 438, y: 658.1, scene: 'dam' },
      { id: 'cam-smh-6', name: '放空洞', group: '四明湖水库', online: false, star: false, x: 469.1, y: 673.9, scene: 'gate' },
      { id: 'cam-lb-1', name: '陆埠坝顶', group: '陆埠水库', online: true, star: false, x: 655, y: 585, scene: 'dam' },
      { id: 'cam-lb-2', name: '陆埠入库口', group: '陆埠水库', online: true, star: false, x: 672, y: 570, scene: 'river' },
      { id: 'cam-lb-3', name: '陆埠泄洪闸', group: '陆埠水库', online: true, star: false, x: 640, y: 598, scene: 'gate' },
      { id: 'cam-lb-4', name: '陆埠库尾', group: '陆埠水库', online: false, star: false, x: 688, y: 610, scene: 'dam' },
      { id: 'cam-sx-1', name: '双溪口坝顶', group: '双溪口水库', online: true, star: false, x: 720, y: 512, scene: 'dam' },
      { id: 'cam-sx-2', name: '双溪口溢洪道', group: '双溪口水库', online: true, star: false, x: 736, y: 498, scene: 'gate' },
      { id: 'cam-sx-3', name: '双溪口入库', group: '双溪口水库', online: false, star: false, x: 704, y: 526, scene: 'river' },
      { id: 'cam-lh-1', name: '梁辉坝顶', group: '梁辉水库', online: true, star: false, x: 568, y: 648, scene: 'dam' },
      { id: 'cam-lh-2', name: '梁辉放空洞', group: '梁辉水库', online: true, star: false, x: 552, y: 662, scene: 'gate' },
      { id: 'cam-lh-3', name: '梁辉入库', group: '梁辉水库', online: true, star: false, x: 584, y: 634, scene: 'river' },
      { id: 'cam-yx-1', name: '临海浦闸上', group: '姚西北水闸所', online: true, star: false, x: 328, y: 220, scene: 'gate' },
      { id: 'cam-yx-2', name: '陶家路闸视频', group: '姚西北水闸所', online: true, star: false, x: 451, y: 225.3, scene: 'gate' },
      { id: 'cam-yx-3', name: '泗门泵站房', group: '姚西北水闸所', online: false, star: false, x: 372, y: 312, scene: 'gate' },
      { id: 'cam-zd-1', name: '浙东引水口', group: '浙东引水', online: true, star: false, x: 760, y: 540, scene: 'channel' },
      { id: 'cam-zd-2', name: '倒虹吸井', group: '浙东引水', online: true, star: false, x: 754.2, y: 561.2, scene: 'channel' },
      { id: 'cam-zd-3', name: '管线检修阀', group: '浙东引水', online: false, star: false, x: 742, y: 572, scene: 'channel' }
    ],
    drones: [
      { id: 'drone-1', name: '巡查无人机 01', online: true, star: true, x: 533.1, y: 429.4, scene: 'air', task: '城区河道巡查', lng: '121.1542', lat: '30.0376', yaw: '46.2', heading: '135', clock: '14:26:08', duration: '00:18:42', alt: '120', speed: '8.2', dist: '6.4', battery: '76' },
      { id: 'drone-smh', name: '四明湖巡查机', online: true, star: false, x: 451.2, y: 663.1, scene: 'air', task: '库区堤防巡查', lng: '121.0784', lat: '29.9682', yaw: '12.0', heading: '210', clock: '14:26:11', duration: '00:09:15', alt: '86', speed: '6.4', dist: '3.1', battery: '81' },
      { id: 'drone-standby', name: '梁辉备勤机', online: false, star: false, x: 568, y: 660, scene: 'air', task: '机库待命', lng: '—', lat: '—', yaw: '—', heading: '—', clock: '—', duration: '—', alt: '—', speed: '—', dist: '—', battery: '100' }
    ],
    docks: [
      { id: 'dock-city', name: '城区机场', droneId: 'drone-1', x: 505, y: 448, windDir: '东北', wind: '3.2', rain: '0.0', charge: '充电中', ac: '制冷', env: '正常', lng: '121.1560', lat: '30.0391', altEnv: '正常', altLng: '121.1572', altLat: '30.0404', sn: 'DOCK-YY-01' },
      { id: 'dock-smh', name: '四明湖机场', droneId: 'drone-smh', x: 447, y: 663.3, windDir: '东', wind: '4.6', rain: '0.4', charge: '未充电', ac: '待机', env: '正常', lng: '121.0761', lat: '29.9704', altEnv: '正常', altLng: '121.0770', altLat: '29.9718', sn: 'DOCK-SMH-02' }
    ]
  };

  media.cameras.forEach(c => mapObjects.push({
    id: c.id, type: 'video', layer: 'ly-video', name: c.name, x: c.x, y: c.y,
    value: c.online ? '在线' : '离线', unit: '', status: c.online ? '视频监控' : '离线', cls: '', showLabel: false
  }));
  media.drones.forEach(d => mapObjects.push({
    id: d.id, type: 'drone', layer: 'ly-drone', name: d.name, x: d.x, y: d.y,
    value: d.online ? d.alt : '—', unit: d.online ? 'm' : '', status: d.online ? '飞行中' : '待命', cls: '', showLabel: false
  }));
  media.docks.forEach(d => mapObjects.push({
    id: d.id, type: 'dock', layer: 'ly-drone', name: d.name, x: d.x, y: d.y,
    value: '值守', unit: '', status: '机库值守', cls: '', showLabel: false
  }));

  const crossSection = {
    name: '姚江干流 · 蜀山 — 姚江大闸段',
    points: [
      { s: 0, bed: 1.2, left: 4.6, right: 4.4, id: 'shushan', name: '蜀山闸上' },
      { s: 1.2, bed: 0.8, left: 4.4, right: 4.2 },
      { s: 2.4, bed: 0.4, left: 4.2, right: 4.0, id: 'chengqu', name: '余姚城区' },
      { s: 3.6, bed: 0.2, left: 4.1, right: 3.9 },
      { s: 4.8, bed: 0.5, left: 4.3, right: 4.1, id: 'zhangting', name: '丈亭' },
      { s: 6.0, bed: 0.9, left: 4.5, right: 4.3 },
      { s: 7.2, bed: 1.4, left: 4.8, right: 4.5, id: 'yaojiangzha', name: '姚江大闸上' }
    ],
    water: [4.12, 3.75, 3.42, 3.55, 3.86, 3.60, 3.28],
    peakWater: [4.18, 3.90, 3.58, 3.80, 4.26, 3.85, 3.52],
    risk: { from: 4.0, to: 5.6, label: '丈亭超保证段' }
  };

  return {
    rainTrend, rainTrend24h, rainPeriods, areaHistory, areas, areasPast, reservoirs, sections, outlets, health, waterlogs, scenarios, scenarioRiskIds, forecast,
    overview, stations, mapObjects, northObjects, northCorridor, northChain, constraints, chat, quickQuestions, agentDemo, evidence, crossSection, media
  };
})();



