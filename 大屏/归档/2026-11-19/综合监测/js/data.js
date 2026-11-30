/* 综合监测演示数据：气象 / 雨情 / 水情 / 工情 / 应急
   坐标与态势总览 SVG 视图一致；数值、时间均为示意口径。 */
window.MONITOR = (() => {
  const rainStations = [
    { id: 'rs-01', mapId: 'rain-siming', name: '四明山', region: '南部山区', basin: '四明山区', dept: '水文', rain: 68.4, boundary: false, x: 436, y: 629 },
    { id: 'rs-02', mapId: 'rain-liangnong', name: '梁弄', region: '南部山区', basin: '南部山区', dept: '水文', rain: 52.6, boundary: false, x: 470, y: 601 },
    { id: 'rs-03', name: '陆埠', region: '姚东', basin: '下姚江', dept: '水文', rain: 41.8, boundary: false, x: 655, y: 585 },
    { id: 'rs-04', mapId: 'rain-zhangting', name: '丈亭', region: '姚江上游', basin: '上姚江', dept: '水文', rain: 36.2, boundary: false, x: 702, y: 542 },
    { id: 'rs-05', name: '梁辉库区', region: '姚江上游', basin: '上姚江', dept: '水库', rain: 38.4, boundary: false, x: 568, y: 648 },
    { id: 'rs-06', name: '城区', region: '城区片', basin: '西上河区', dept: '水文', rain: 28.6, boundary: false, x: 544, y: 454 },
    { id: 'rs-07', mapId: 'rain-simen', name: '泗门', region: '姚西北', basin: '姚西北河区', dept: '水文', rain: 20.0, boundary: true, x: 372, y: 322 },
    { id: 'rs-08', name: '临海浦', region: '姚北', basin: '姚西北河区', dept: '水文', rain: 12.4, boundary: true, x: 366, y: 255 },
    { id: 'rs-09', name: '双溪口', region: '姚东', basin: '下姚江', dept: '水库', rain: 26.4, boundary: false, x: 720, y: 512 },
    { id: 'rs-10', name: '西横河', region: '城区片', basin: '西上河区', dept: '水文', rain: 18.2, boundary: false, x: 490, y: 411 },
    { id: 'rs-11', name: '梨洲', region: '城区片', basin: '西上河区', dept: '气象', rain: 22.0, boundary: false, x: 520, y: 480 },
    { id: 'rs-12', name: '低塘', region: '姚西北', basin: '姚西北河区', dept: '气象', rain: 14.6, boundary: true, x: 430, y: 360 },
    { id: 'rs-13', name: '三七市', region: '姚江上游', basin: '上姚江', dept: '气象', rain: 31.2, boundary: false, x: 640, y: 520 },
    { id: 'rs-14', name: '大岚', region: '南部山区', basin: '四明山区', dept: '气象', rain: 55.0, boundary: true, x: 467, y: 671 },
    { id: 'rs-15', name: '河姆渡', region: '姚东', basin: '下姚江', dept: '水文', rain: 24.8, boundary: true, x: 755.1, y: 560.1 }
  ];

  const areaRain = [
    { name: '余姚市', rain: 6.80 },
    { name: '姚西北片', rain: 3.9 },
    { name: '下姚江', rain: 7.3 },
    { name: '四明山区', rain: 7.7 },
    { name: '南部山区', rain: 8.7 },
    { name: '城区片', rain: 5.2 }
  ];

  const rainBins = [
    { label: '0—30', range: [0, 30], color: '#13f6bb' },
    { label: '30.1—50', range: [30.1, 50], color: '#7ffbf5' },
    { label: '50.1—80', range: [50.1, 80], color: '#ffdf6e' },
    { label: '80.1—100', range: [80.1, 100], color: '#ff9d38' },
    { label: '100.1—150', range: [100.1, 150], color: '#ff595c' },
    { label: '>150.1', range: [150.1, Infinity], color: '#c084fc' }
  ];

  const weatherForecast = {
    source: '宁波气象',
    shortLabels: ['08时', '11时', '14时', '17时', '20时', '23时', '02时', '05时'],
    shortValues: [2.4, 6.8, 12.6, 18.4, 22.0, 16.2, 9.4, 4.2],
    h72Labels: ['11/18', '11/19', '11/20', '11/21'],
    h72Values: [42.6, 68.4, 78.2, 40.8],
    regions: [
      { name: '下姚江', rain: 36.2 },
      { name: '西上河区', rain: 28.4 },
      { name: '南部山区', rain: 52.6 },
      { name: '姚西北', rain: 18.2 },
      { name: '城区片', rain: 24.8 }
    ],
    tideLabels: ['08', '10', '12', '14', '16', '18', '20', '22', '00', '02', '04', '06'],
    tideValues: [142, 168, 210, 248, 226, 186, 154, 128, 116, 132, 168, 198]
  };

  const waterSites = [
    { id: 'siminghu', kind: 'reservoir', name: '四明湖水库', level: 22.18, flood: 21.80, design: 24.20, status: '超汛限', x: 444.1, y: 594.1 },
    { id: 'lianghui', kind: 'reservoir', name: '梁辉水库', level: 16.42, flood: 16.20, design: 18.50, status: '正常', x: 568, y: 648 },
    { id: 'shuangxikou', kind: 'reservoir', name: '双溪口水库', level: 12.86, flood: 12.70, design: 14.80, status: '正常', x: 720, y: 512 },
    { id: 'lubu', kind: 'reservoir', name: '陆埠水库', level: 15.24, flood: 15.40, design: 17.60, status: '正常', x: 655, y: 585 },
    { id: 'zhangting', kind: 'section', name: '丈亭断面', level: 4.16, warn: 3.80, guar: 4.10, status: '超保证', x: 682.5, y: 484.3 },
    { id: 'shushan', kind: 'section', name: '蜀山闸上', level: 4.12, warn: 4.00, guar: 4.30, status: '超警戒', x: 602, y: 468.5 },
    { id: 'chengqu', kind: 'section', name: '余姚城区', level: 3.42, warn: 3.60, guar: 3.90, status: '正常', x: 545.4, y: 456.6 },
    { id: 'yaojiangzha', kind: 'section', name: '姚江大闸上', level: 3.28, warn: 3.20, guar: 3.50, status: '超警戒', x: 777.2, y: 519.8 },
    { id: 'linhaipu', kind: 'section', name: '临海浦', level: 2.94, warn: 2.90, guar: 3.10, status: '超警戒', x: 415.9, y: 229 },
    { id: 'xihenghe', kind: 'section', name: '西横河', level: 2.86, warn: 3.00, guar: 3.20, status: '正常', x: 469.2, y: 435.9 }
  ];

  const engSites = [
    { id: 'shushan-gate', kind: 'gate', name: '蜀山大闸', status: '开启 3 孔', open: true, x: 618, y: 508 },
    { id: 'xihanghe-gate', kind: 'gate', name: '西横河闸', status: '开启 1 孔', open: true, x: 462, y: 432 },
    { id: 'doumen', kind: 'gate', name: '斗门闸', status: '关闸', open: false, x: 545, y: 455 },
    { id: 'houhai', kind: 'gate', name: '后海闸', status: '关闸', open: false, x: 350, y: 255 },
    { id: 'xianggongtan', kind: 'gate', name: '相公坛东节制闸', status: '开闸', open: true, x: 405, y: 250 },
    { id: 'yaojienong', kind: 'gate', name: '瑶街弄调控枢纽', status: '开启 2 孔', open: true, x: 335, y: 350 },
    { id: 'siment', kind: 'pump', name: '泗门泵站', status: '运行 · 4 台', flow: 42.6, running: true, x: 385, y: 300 },
    { id: 'taojialu-pump', kind: 'pump', name: '陶家路江出海口泵站', status: '运行 · 6 台', flow: 86.0, running: true, x: 438, y: 188 },
    { id: 'houqing', kind: 'pump', name: '候青江泵闸', status: '运行 · 2 台', flow: 18.2, running: true, x: 575, y: 470 },
    { id: 'leanhu', kind: 'pump', name: '乐安湖泵站', status: '停运', flow: 0, running: false, x: 344.5, y: 311.2 }
  ];

  const warehouses = [
    { id: 'wh-01', name: '城西防汛物资库', region: '城区片', stock: 1280, unit: '件', status: '充足', x: 480, y: 460 },
    { id: 'wh-02', name: '泗门应急物资库', region: '姚西北', stock: 860, unit: '件', status: '充足', x: 360, y: 310 },
    { id: 'wh-03', name: '梁弄山区物资库', region: '南部山区', stock: 420, unit: '件', status: '紧张', x: 468.5, y: 674.6 },
    { id: 'wh-04', name: '丈亭堤防物资点', region: '姚江上游', stock: 310, unit: '件', status: '正常', x: 690, y: 500 },
    { id: 'wh-05', name: '临海浦排涝物资库', region: '姚北', stock: 540, unit: '件', status: '充足', x: 400, y: 240 },
    { id: 'wh-06', name: '陆埠库区物资库', region: '姚东', stock: 280, unit: '件', status: '正常', x: 670, y: 600 }
  ];

  const shelters = [
    { id: 'sh-01', name: '梨洲街道避灾点', region: '城区片', capacity: 800, occupied: 120, status: '可安置', x: 530, y: 470 },
    { id: 'sh-02', name: '低塘社区避灾点', region: '姚西北', capacity: 500, occupied: 0, status: '空闲', x: 420, y: 350 },
    { id: 'sh-03', name: '梁弄镇避灾中心', region: '南部山区', capacity: 600, occupied: 86, status: '可安置', x: 483.1, y: 678 },
    { id: 'sh-04', name: '丈亭镇避灾点', region: '姚江上游', capacity: 450, occupied: 0, status: '空闲', x: 700, y: 530 },
    { id: 'sh-05', name: '泗门镇避灾点', region: '姚西北', capacity: 550, occupied: 40, status: '可安置', x: 380, y: 330 },
    { id: 'sh-06', name: '河姆渡避灾点', region: '姚东', capacity: 380, occupied: 0, status: '空闲', x: 750, y: 570 }
  ];

  const keyObjects = [
    { id: 'ko-01', name: '四明湖大坝', region: '南部山区', type: '水库枢纽', level: '一级', status: '重点盯防', x: 452.8, y: 663.2 },
    { id: 'ko-02', name: '丈亭堤防段', region: '姚江上游', type: '堤防', level: '二级', status: '超保证河段', x: 685, y: 490 },
    { id: 'ko-03', name: '姚江大闸', region: '姚东', type: '水闸', level: '一级', status: '重点盯防', x: 754.5, y: 563.2 },
    { id: 'ko-04', name: '陶家路出海口', region: '姚北', type: '排涝通道', level: '一级', status: '可自排', x: 430, y: 190 },
    { id: 'ko-05', name: '城区候青江泵闸', region: '城区片', type: '泵闸', level: '二级', status: '运行中', x: 575, y: 475 },
    { id: 'ko-06', name: '陆埠库区村庄', region: '姚东', type: '居民点', level: '二级', status: '已通知', x: 640, y: 610 },
    { id: 'ko-07', name: '蜀山闸上片区', region: '姚江上游', type: '低洼片区', level: '二级', status: '超警戒', x: 610, y: 475 },
    { id: 'ko-08', name: '梁弄镇区', region: '南部山区', type: '集镇', level: '三级', status: '关注', x: 469.1, y: 673.9 }
  ];

  const themes = {
    weather: {
      id: 'weather', name: '气象',
      layers: [
        { id: 'ly-cloud', name: '云图', exclusive: 'viz' },
        { id: 'ly-radar', name: '雷达图', exclusive: 'viz' },
        { id: 'ly-isoline', name: '等值面', exclusive: 'viz' }
      ],
      defaults: { 'ly-isoline': true }
    },
    rain: {
      id: 'rain', name: '雨情',
      layers: [
        { id: 'ly-rain', name: '雨量站' }
      ],
      defaults: { 'ly-rain': true }
    },
    water: {
      id: 'water', name: '水情',
      layers: [
        { id: 'ly-reservoir', name: '水库站' },
        { id: 'ly-hydro', name: '水位站' },
        { id: 'ly-section', name: '断面' },
        { id: 'ly-tide', name: '潮汐站' }
      ],
      defaults: { 'ly-reservoir': true, 'ly-hydro': true, 'ly-tide': true }
    },
    eng: {
      id: 'eng', name: '工情',
      layers: [
        { id: 'ly-zhan', name: '闸站' },
        { id: 'ly-beng', name: '泵站' }
      ],
      defaults: { 'ly-zhan': true, 'ly-beng': true, 'ly-difang': true }
    },
    emergency: {
      id: 'emergency', name: '应急',
      layers: [
        { id: 'ly-warehouse', name: '物资仓库' },
        { id: 'ly-shelter', name: '避灾点' },
        { id: 'ly-keyobj', name: '重点防汛对象' }
      ],
      defaults: { 'ly-warehouse': true, 'ly-shelter': true, 'ly-keyobj': true }
    }
  };

  const publicLayers = [
    { id: 'ly-town', name: '乡镇边界', default: false },
    { id: 'ly-basin', name: '河区边界', default: true }
  ];

  const rainBasins = ['余姚市', '上姚江', '下姚江', '西上河区', '姚西北河区', '南部山区', '四明山区'];

  function periodRain(station, hours) {
    const span = Math.min(72, Math.max(1, Number(hours) || 30));
    if (span >= 30) return station.rain;
    const seed = [...station.id].reduce((sum, ch) => sum + ch.charCodeAt(0), 0);
    let part = 0;
    let total = 0;
    for (let i = 0; i < 30; i++) {
      const weight = 0.35 + 0.65 * (0.5 + 0.5 * Math.sin((i + seed) / 3.2));
      total += weight;
      if (i >= 30 - span) part += weight;
    }
    return +((station.rain * part) / total).toFixed(1);
  }

  function binOf(value) {
    return rainBins.find(bin => value >= bin.range[0] && value <= bin.range[1]) || rainBins[0];
  }

  function rainBinCounts(values) {
    const nums = values || rainStations.map(s => s.rain);
    return rainBins.map(bin => ({
      ...bin,
      count: nums.filter(v => v >= bin.range[0] && v <= bin.range[1]).length
    }));
  }

  return {
    rainStations, areaRain, rainBins, rainBasins, periodRain, binOf, rainBinCounts, weatherForecast,
    waterSites, engSites, warehouses, shelters, keyObjects, themes, publicLayers,
    updatedAt: '11-18 14:20'
  };
})();
