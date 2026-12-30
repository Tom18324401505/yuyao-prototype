;(function () {
  // 从数据准备原页面抽出同一份原型资料；生产内容仍由原有本地资料库覆盖。
  const inflows = (() => {
  function makePoints(values, stepHours) {
    const step = Number(stepHours || 1)
    return values.map((value, index) => {
      const h = Number((index * step).toFixed(2))
      return { offsetHours: h, time: h + 'h', flow: value }
    })
  }

  // 原型示意数据：入库流量方案关联单一水库 + 控运时段，采用过程历时 + 时间步长 + 相对时刻，便于跨场次复用。
  const SEED = [
    {
      id: '1',
      code: 'IF-YY-001',
      name: '四明湖水库 主汛期入库过程',
      applicableObjects: ['四明湖水库'],
      conditionKey: 'main-flood',
      condition: '主汛期（汛限水位）',
      source: 'measured',
      durationHours: 24,
      stepHours: 2,
      scaleFactor: 1,
      updatedAt: '2026-10-18 09:40',
      sourceDesc: '2026 年汛期实测反推入库过程（整编成果，24h 历时）',
      points: makePoints([18, 24, 34, 48, 66, 84, 96, 88, 74, 60, 48, 38, 30], 2),
    },
    {
      id: '2',
      code: 'IF-YY-002',
      name: '梁辉水库设计入库过程（P=1%）',
      applicableObjects: ['梁辉水库'],
      conditionKey: 'main-flood',
      condition: '主汛期（汛限水位）',
      source: 'design',
      durationHours: 24,
      stepHours: 2,
      scaleFactor: 1.05,
      updatedAt: '2026-09-26 14:10',
      sourceDesc: '设计洪水过程线（P=1%，24h 标准历时）成果表',
      points: makePoints([12, 18, 28, 42, 58, 71, 80, 86, 78, 66, 54, 40, 28], 2),
    },
    {
      id: '3',
      code: 'IF-YY-003',
      name: '陆埠水库后汛期人工入流复核',
      applicableObjects: ['陆埠水库'],
      conditionKey: 'post-flood',
      condition: '后汛期（汛限水位）',
      source: 'manual',
      durationHours: 12,
      stepHours: 1,
      scaleFactor: 0.9,
      updatedAt: '2026-10-30 16:25',
      sourceDesc: '人工录入复核过程（12h 历时）',
      points: makePoints([22, 26, 31, 38, 44, 52, 60, 58, 55, 47, 40, 34, 28], 1),
    },
    {
      id: '4',
      code: 'IF-YY-004',
      name: '四明湖水库后汛期历史洪水入库',
      applicableObjects: ['四明湖水库'],
      conditionKey: 'post-flood',
      condition: '后汛期（汛限水位）',
      source: 'measured',
      durationHours: 48,
      stepHours: 6,
      scaleFactor: 1,
      updatedAt: '2025-12-08 10:05',
      sourceDesc: '2024 年 9 月历史台风洪水反推入库过程（48h 历时）',
      points: makePoints([20, 42, 78, 120, 108, 86, 64, 46, 32], 6),
    },
    {
      id: '5',
      code: 'IF-YY-005',
      name: '双溪口水库主汛期入库估算过程',
      applicableObjects: ['双溪口水库'],
      conditionKey: 'main-flood',
      condition: '主汛期（汛限水位）',
      source: 'manual',
      durationHours: 24,
      stepHours: 3,
      scaleFactor: 1,
      updatedAt: '2026-10-22 11:30',
      sourceDesc: '主汛期入库按工况人工估算（24h 历时）',
      points: makePoints([6, 10, 18, 27, 33, 29, 22, 16, 11], 3),
    },
  ]

    return SEED
  })()
  // 历史暴雨/洪水种子复用此辅助函数构造区域面雨量行。
  const regionRow = (name, total, areaCoef = 1, intensityCoef = 1) => ({ name, total, areaCoef, intensityCoef })
  // 区域面雨量（原型示意值）：核心 7 区域的完整时段数据集。
  // 下游水库预报与平原预报均依赖 record.dataset（calculationState === 'ready'）才可复用。
  const designs = (() => {
    const CORE_REGIONS = [
      { id: 'zone:yaojiang', type: '流域', name: '姚江流域' },
      { id: 'admin:330281', type: '行政区划', name: '余姚市' },
      { id: 'zone:fenghui', type: '平原', name: '丰惠平原' },
      { id: 'zone:siminghu', type: '库区', name: '四明湖水库' },
      { id: 'zone:lianghui', type: '库区', name: '梁辉水库' },
      { id: 'reservoir:x-sxk-reservoir', type: '库区', name: '双溪口水库' },
      { id: 'zone:lubu', type: '库区', name: '陆埠水库' },
    ]
    const FREQ_TO_RETURN = {
      'P=20%': '5年一遇',
      'P=10%': '10年一遇',
      'P=5%': '20年一遇',
      'P=2%': '50年一遇',
      'P=1%': '100年一遇',
      'P=0.5%': '200年一遇',
      'P=0.2%': '500年一遇',
      'P=0.1%': '1000年一遇',
    }
    const PRESET_PARTITION_SET = {
      checkStatus: 'passed',
      updatedAt: '2026-11-28 09:00',
      rows: [{ id: 'cp-330281', code: '330281', name: '余姚市全域', boundaryRef: '余姚市行政边界（adcode 330281）', area: 1542.95 }],
    }
    function pad2(n) { return String(n).padStart(2, '0') }
    function buildTimes(count, step) {
      let cur = 0
      return Array.from({ length: count }, () => {
        const start = cur
        cur = Number((cur + step).toFixed(6))
        const fmt = (h) => {
          const m = Math.round(h * 60)
          return pad2(Math.floor(m / 60)) + ':' + pad2(m % 60)
        }
        return fmt(start) + '—' + fmt(cur)
      })
    }
    // 按基准过程比例缩放至目标累计量，采用累计差分保证 Σseries === total 且各点非负。
    function scaleSeries(baseSeries, targetTotal) {
      const sum = baseSeries.reduce((acc, v) => acc + Number(v || 0), 0)
      if (!(sum > 0) || !(targetTotal > 0)) return baseSeries.map(() => 0)
      const prefix = [0]
      baseSeries.forEach((v) => prefix.push(prefix[prefix.length - 1] + Number(v || 0) / sum))
      prefix[baseSeries.length] = 1
      return baseSeries.map((_, index) => {
        const next = Math.round(targetTotal * prefix[index + 1] * 1e6) / 1e6
        const prev = Math.round(targetTotal * prefix[index] * 1e6) / 1e6
        return Math.max(0, Number((next - prev).toFixed(6)))
      })
    }
    function buildDesignSeed(item) {
      const step = Number(item.step || 1)
      const count = item.baseSeries.length
      const durations = Array.from({ length: count }, () => step)
      const times = buildTimes(count, step)
      const regionRows = CORE_REGIONS.map((def) => {
        const target = Number(item.totals[def.name])
        const series = scaleSeries(item.baseSeries, target)
        let peak = 0
        const intensity = series.map((v, i) => {
          const q = durations[i] > 0 ? v / durations[i] : 0
          if (q > peak) peak = q
          return q
        })
        const peakIndexes = intensity.map((q, i) => (q === peak && peak > 0 ? i : -1)).filter((i) => i >= 0)
        const total = Number(series.reduce((acc, v) => acc + v, 0).toFixed(6))
        return {
          id: def.id,
          type: def.type,
          name: def.name,
          areaCoef: 1,
          intensityCoef: 1,
          partitionId: def.id === 'admin:330281' ? 'cp-330281' : '',
          baseTotal: total,
          stations: [],
          pattern: series.slice(),
          generated: [],
          series,
          edited: false,
          total,
          intensity,
          peakIntensity: peak,
          peakIndexes,
          peakWindow: peakIndexes.length ? durations[peakIndexes[0]] : 0,
        }
      })
      const city = regionRows.find((r) => r.id === 'admin:330281')
      const dataset = {
        ownerType: 'design',
        inputPath: item.inputPath || 'IMPORTED',
        sourceKind: item.inputPath === 'PATTERN' ? 'pattern' : 'region-import',
        step,
        times,
        durations,
        design: null,
        stationInput: [],
        regions: regionRows,
        partitionSet: JSON.parse(JSON.stringify(PRESET_PARTITION_SET)),
        summary: {
          available: true,
          eventMeanTotal: Number(city.total.toFixed(3)),
          method: 'AREA_WEIGHTED',
          quality: 'passed',
          reason: '',
          usedIds: ['admin:330281'],
          totalArea: 1542.95,
        },
        ruleSnapshot: {
          takenAt: item.updatedAt,
          regions: regionRows.map((r) => ({ id: r.id, name: r.name, areaCoef: 1, intensityCoef: 1, area: r.id === 'admin:330281' ? 1542.95 : null, partitionId: r.partitionId, stations: [] })),
          partitionSet: JSON.parse(JSON.stringify(PRESET_PARTITION_SET)),
        },
        validationErrors: [],
        calculationState: 'ready',
        updatedAt: item.updatedAt,
      }
      return {
        id: item.id,
        code: item.code,
        name: item.name,
        note: item.note,
        returnPeriod: item.returnPeriod || FREQ_TO_RETURN[item.freq] || '',
        freq: item.freq,
        duration: item.duration,
        pattern: item.pattern,
        coef: item.coef || 1,
        basis: item.basis,
        editor: item.editor,
        step,
        updatedAt: item.updatedAt,
        inputPath: dataset.inputPath,
        regionId: regionRows[0].id,
        regionType: regionRows[0].type,
        region: regionRows[0].name,
        regionNames: CORE_REGIONS.map((r) => r.name),
        times,
        series: city.series.slice(),
        regions: regionRows.map((r) => ({ id: r.id, name: r.name, total: Number(r.total.toFixed(1)), pattern: r.pattern.slice(), series: r.series.slice() })),
        dataset,
      }
    }
    // 原型示意数据：设计暴雨只维护当前资料，不设业务版本；7 个核心区域全部完整配置并可直接供水库/平原预报复用。
    const SEED = [
      buildDesignSeed({
        id: '1',
        code: 'DS-YY-001',
        name: '四明湖水库 24 小时百年一遇设计暴雨',
        note: '用于四明湖水库防洪调度与流域联合调洪演算（区域面雨量，已含点面折减）。',
        freq: 'P=1%',
        duration: '24h',
        pattern: '烟花雨型',
        inputPath: 'PATTERN',
        coef: 1,
        basis: '《余姚市暴雨强度公式复核报告（2026）》第 4.2 节',
        editor: '王工',
        step: 1,
        updatedAt: '2026-09-10 10:20',
        baseSeries: [2.1, 1.8, 1.6, 1.5, 1.6, 2.4, 3.8, 6.2, 9.4, 13.8, 18.2, 22.6, 19.4, 15.8, 12.6, 9.8, 7.4, 5.6, 4.2, 3.4, 2.8, 2.4, 2.0, 1.8],
        totals: { 姚江流域: 162.5, 余姚市: 168.4, 丰惠平原: 154.0, 四明湖水库: 176.2, 梁辉水库: 164.6, 双溪口水库: 169.8, 陆埠水库: 158.2 },
      }),
      buildDesignSeed({
        id: '2',
        code: 'DS-YY-002',
        name: '姚江干流 24 小时五十年一遇设计暴雨',
        note: '姚江干流洪水演进与河道控制断面防洪复核设计暴雨（区域面雨量）。',
        freq: 'P=2%',
        duration: '24h',
        pattern: '菲特雨型',
        inputPath: 'IMPORTED',
        coef: 1,
        basis: '《姚江流域防洪规划（2024 修编）》表 5-6',
        editor: '张工',
        step: 1,
        updatedAt: '2026-08-28 15:00',
        baseSeries: [1.6, 1.4, 1.3, 1.2, 1.4, 2.2, 3.4, 5.6, 8.2, 12.0, 15.8, 19.2, 16.4, 13.2, 10.6, 8.2, 6.2, 4.8, 3.6, 2.8, 2.4, 2.0, 1.7, 1.4],
        totals: { 姚江流域: 138.6, 余姚市: 142.8, 丰惠平原: 132.4, 四明湖水库: 149.4, 梁辉水库: 148.2, 双溪口水库: 141.9, 陆埠水库: 136.6 },
      }),
      buildDesignSeed({
        id: '3',
        code: 'DS-YY-003',
        name: '梁辉水库 6 小时二十年一遇设计暴雨',
        note: '短历时强降雨情景下的水库入库与城区排涝复合演算设计暴雨。',
        freq: 'P=5%',
        duration: '6h',
        pattern: '烟花雨型',
        inputPath: 'PATTERN',
        coef: 1,
        basis: '《余姚市暴雨强度公式复核报告（2024）》第 3.5 节',
        editor: '李工',
        step: 1,
        updatedAt: '2025-06-18 09:30',
        baseSeries: [6.4, 9.8, 18.6, 26.4, 19.2, 12.4],
        totals: { 姚江流域: 85.2, 余姚市: 88.6, 丰惠平原: 82.0, 四明湖水库: 86.2, 梁辉水库: 92.8, 双溪口水库: 84.7, 陆埠水库: 90.4 },
      }),
      buildDesignSeed({
        id: '4',
        code: 'DS-YY-004',
        name: '余姚全域 3 小时十年一遇短历时暴雨',
        note: '短历时强对流情景，用于围区泵站强排与山丘小流域汇流复核。',
        freq: 'P=10%',
        duration: '3h',
        pattern: '深圳暴雨',
        inputPath: 'IMPORTED',
        coef: 1,
        basis: '《牟山湖围区排涝专项报告（2022）》表 3-2',
        editor: '赵工',
        step: 0.5,
        updatedAt: '2023-04-12 11:10',
        baseSeries: [5.4, 9.2, 13.6, 14.8, 11.9, 6.9],
        totals: { 姚江流域: 58.4, 余姚市: 61.8, 丰惠平原: 60.2, 四明湖水库: 56.4, 梁辉水库: 66.9, 双溪口水库: 54.6, 陆埠水库: 58.3 },
      }),
      buildDesignSeed({
        id: '5',
        code: 'DS-YY-005',
        name: '姚江流域 12 小时五十年一遇设计暴雨',
        note: '中历时流域洪水过程演算与水库群错峰调度对比方案。',
        freq: 'P=2%',
        duration: '12h',
        pattern: '利奇马雨型',
        inputPath: 'IMPORTED',
        coef: 1,
        basis: '《余姚市洪水预报方案（2025）》第 2.4 节',
        editor: '王工',
        step: 1,
        updatedAt: '2025-09-02 16:40',
        baseSeries: [3.2, 2.8, 4.6, 7.4, 11.8, 16.4, 22.6, 20.8, 15.2, 10.4, 6.8, 4.0],
        totals: { 姚江流域: 121.8, 余姚市: 126.4, 丰惠平原: 116.0, 四明湖水库: 128.2, 梁辉水库: 124.6, 双溪口水库: 118.5, 陆埠水库: 114.8 },
      }),
      buildDesignSeed({
        id: '6',
        code: 'DS-YY-006',
        name: '余姚全域 72 小时二百年一遇极端暴雨',
        note: '长历时超标准暴雨情景（P=0.5%），用于大中型水库校核与平原河网持续高水位演算。',
        freq: 'P=0.5%',
        duration: '3d',
        pattern: '烟花雨型',
        inputPath: 'PATTERN',
        coef: 1.15,
        basis: '《四明湖水库超标准洪水预案（征求意见稿）》附表 2',
        editor: '张工',
        step: 1,
        updatedAt: '2026-10-28 14:20',
        baseSeries: [
          1.2, 1.4, 1.6, 1.8, 2.2, 2.8, 3.4, 4.2, 5.1, 6.0, 7.2, 8.4,
          7.6, 6.5, 5.4, 4.6, 3.8, 3.2, 2.8, 2.6, 2.4, 2.5, 2.8, 3.2,
          3.8, 4.5, 5.6, 6.8, 8.2, 9.8, 11.6, 13.4, 15.2, 16.8, 14.9, 12.6,
          10.4, 8.6, 7.2, 6.0, 5.0, 4.2, 3.6, 3.1, 2.7, 2.4, 2.1, 1.9,
          1.7, 1.5, 1.4, 1.3, 1.2, 1.1, 1.0, 0.9, 0.9, 0.8, 0.8, 0.7,
          0.7, 0.6, 0.6, 0.5, 0.5, 0.5, 0.4, 0.4, 0.4, 0.3, 0.3, 0.3,
        ],
        totals: { 姚江流域: 298.4, 余姚市: 312.6, 丰惠平原: 286.0, 四明湖水库: 342.8, 梁辉水库: 325.4, 双溪口水库: 331.2, 陆埠水库: 316.5 },
      }),
    ]

    return SEED
  })()
  const historical = (() => {
  // 原型示意数据：历史暴雨 / 历史洪水两类档案分库保存
  const SEED_ALL = [
    {
      id: '1',
      code: 'HE-2023-001',
      name: '2023·7·26 姚江流域暴雨',
      type: 'storm',
      start: '2023-07-26 08:00',
      end: '2023-07-28 08:00',
      source: '实测整编',
      status: 'available',
      region: '余姚市',
      // 余姚市在区域雨量站配置中暂无代表站，该档案只维护面雨量过程。
      rainRegion: '余姚市',
      regions: [regionRow('余姚市', 186.4), regionRow('四明湖水库', 192.6), regionRow('梁辉水库', 174.8), regionRow('陆埠水库', 168.2), regionRow('双溪口水库', 185.4)],
      summary: '受台风外围环流影响，流域普降大暴雨，面平均降雨 186.4 mm，最大 1h 雨强 42.6 mm/h，为 2013 年以来最强过程。',
      stats: [
        { label: '面平均降雨量', value: '186.4', unit: 'mm' },
        { label: '最大 1h 雨强', value: '42.6', unit: 'mm/h' },
        { label: '最大 3h 雨量', value: '96.8', unit: 'mm' },
        { label: '降雨历时', value: '48', unit: 'h' },
        { label: '最大点雨量', value: '231.5', unit: 'mm' },
        { label: '超 50mm 站数', value: '12', unit: '站' },
      ],
      refs: [
        { obj: '四明湖水库雨量站（606001）', kind: '逐时降雨', version: 'v1.2', status: 'available' },
        { obj: '余姚国家基本雨量站（606015）', kind: '逐时降雨', version: 'v1.2', status: 'available' },
        { obj: '梁辉雨量站（606023）', kind: '逐时降雨', version: 'v1.0', status: 'missing' },
        { obj: '牟山湖泵站运行记录', kind: '开关状态', version: '—', status: 'disabled' },
      ],
    },
    {
      id: '2',
      code: 'HF-2022-003',
      name: '2022·9·14 姚江洪水',
      type: 'flood',
      start: '2022-09-14 06:00',
      end: '2022-09-18 12:00',
      source: '水文年鉴',
      status: 'available',
      region: '姚江干流（丈亭—蜀山闸）',
      summary: '台风“梅花”影响期间姚江干流出现流域性洪水，蜀山闸最高水位 4.86 m，最大下泄流量 1,280 m³/s。',
      stats: [
        { label: '洪峰流量', value: '1280', unit: 'm³/s' },
        { label: '最高水位', value: '4.86', unit: 'm' },
        { label: '洪峰历时', value: '102', unit: 'h' },
        { label: '径流总量', value: '1.86', unit: '亿m³' },
        { label: '重现期（估算）', value: '约 20', unit: '年' },
        { label: '超警时长', value: '36', unit: 'h' },
      ],
      refs: [
        { obj: '蜀山闸上水位站（607102）', kind: '逐时水位', version: 'v2.0', status: 'available' },
        { obj: '丈亭水文站（607088）', kind: '逐时流量', version: 'v2.0', status: 'available' },
        { obj: '姚江干流洪水演进断面', kind: '断面要素', version: 'v1.1', status: 'available' },
        { obj: '蜀山闸闸门开度记录', kind: '逐时开度', version: 'v1.0', status: 'missing' },
      ],
      attachments: [
        { name: '2022-09-14_姚江洪水要素摘录.xlsx', size: '0.9 MB', time: '2022-11-10', ext: 'xlsx' },
        { name: '洪水要素综合过程线.pdf', size: '2.1 MB', time: '2022-11-10', ext: 'pdf' },
        { name: '洪水调查照片.zip', size: '18.4 MB', time: '2022-11-18', ext: 'zip' },
      ],
    },
    {
      id: '3',
      code: 'HE-2021-002',
      name: '2021·6·18 梅雨暴雨',
      type: 'storm',
      start: '2021-06-18 00:00',
      end: '2021-06-21 12:00',
      source: '档案移交',
      status: 'archived',
      region: '梁辉水库',
      regions: [regionRow('余姚市', 139.6), regionRow('四明湖水库', 131.2), regionRow('梁辉水库', 148.2), regionRow('陆埠水库', 142.8), regionRow('双溪口水库', 127.4)],
      summary: '梅雨期连续性强降雨，过程面雨量 148.2 mm，降雨中心位于梁辉溪上游。',
      stats: [
        { label: '面平均降雨量', value: '148.2', unit: 'mm' },
        { label: '最大 1h 雨强', value: '31.4', unit: 'mm/h' },
        { label: '最大 3h 雨量', value: '68.5', unit: 'mm' },
        { label: '降雨历时', value: '84', unit: 'h' },
        { label: '最大点雨量', value: '186.0', unit: 'mm' },
        { label: '超 50mm 站数', value: '7', unit: '站' },
      ],
      refs: [
        { obj: '梁辉雨量站（606023）', kind: '逐时降雨', version: 'v1.0', status: 'available' },
        { obj: '四明湖水库雨量站（606001）', kind: '逐时降雨', version: 'v1.0', status: 'available' },
        { obj: '梁辉水库入库反演', kind: '反演过程线', version: 'v0.9', status: 'missing' },
      ],
    },
    {
      id: '4',
      code: 'HF-2019-001',
      name: '2019·8·9 台风“利奇马”洪水',
      type: 'flood',
      start: '2019-08-09 14:00',
      end: '2019-08-13 08:00',
      source: '实测整编',
      status: 'checking',
      region: '姚江流域',
      summary: '台风“利奇马”带来强降雨，平原河网水位普遍超警，部分站点资料待复核。',
      stats: [
        { label: '洪峰流量', value: '965', unit: 'm³/s' },
        { label: '最高水位', value: '4.52', unit: 'm' },
        { label: '洪峰历时', value: '88', unit: 'h' },
        { label: '径流总量', value: '1.42', unit: '亿m³' },
        { label: '重现期（估算）', value: '约 10', unit: '年' },
        { label: '超警时长', value: '28', unit: 'h' },
      ],
      refs: [
        { obj: '丈亭水文站（607088）', kind: '逐时流量', version: 'v1.1', status: 'available' },
        { obj: '蜀山闸上水位站（607102）', kind: '逐时水位', version: 'v1.1', status: 'available' },
        { obj: '城区内河水位站', kind: '逐时水位', version: 'v0.8', status: 'missing' },
      ],
      attachments: [
        { name: '2019-08-09_台风洪水要素初编.xlsx', size: '1.0 MB', time: '2019-10-08', ext: 'xlsx' },
        { name: '资料复核意见.pdf', size: '320 KB', time: '2020-03-16', ext: 'pdf' },
      ],
    },
    {
      id: '5',
      code: 'HE-2024-004',
      name: '2024·6·22 短历时暴雨',
      type: 'storm',
      start: '2024-06-22 14:00',
      end: '2024-06-23 02:00',
      source: '第三方共享',
      status: 'available',
      region: '牟山湖片区',
      regions: [regionRow('余姚市', 88.2), regionRow('四明湖水库', 61.4), regionRow('梁辉水库', 74.6), regionRow('陆埠水库', 68.9), regionRow('双溪口水库', 57.3)],
      summary: '局地强对流引发的短历时强降雨，1h 最大雨量 56.2 mm，主要用于城市内涝情景分析。',
      stats: [
        { label: '面平均降雨量', value: '92.6', unit: 'mm' },
        { label: '最大 1h 雨强', value: '56.2', unit: 'mm/h' },
        { label: '最大 3h 雨量', value: '84.5', unit: 'mm' },
        { label: '降雨历时', value: '12', unit: 'h' },
        { label: '最大点雨量', value: '108.4', unit: 'mm' },
        { label: '超 50mm 站数', value: '5', unit: '站' },
      ],
      refs: [
        { obj: '牟山湖雨量站（606041）', kind: '逐 5min 降雨', version: 'v1.0', status: 'available' },
        { obj: '第三方格点降雨产品', kind: '格点雨量', version: 'v2.1', status: 'available' },
        { obj: '牟山湖泵站运行记录', kind: '开关状态', version: '—', status: 'disabled' },
      ],
    },
  ]

  function pad(n) {
    return (n < 10 ? '0' : '') + n
  }

  // 原型示意过程：自开始时间至结束时间逐小时生成（末点落在结束时刻），
  // 面雨量合计、最大 1h / 3h 与该档案的特征统计自洽；非真实整编数据。
  function buildRainProcess(record) {
    const stat = (label) => Number(((record.stats || []).find((item) => item.label === label) || {}).value) || 0
    const origin = Date.parse(String(record.start || '').replace(' ', 'T'))
    const end = Date.parse(String(record.end || '').replace(' ', 'T'))
    const count = Number.isFinite(origin) && Number.isFinite(end) && end > origin ? Math.round((end - origin) / 3600000) + 1 : 0
    const total = stat('面平均降雨量'), peak = stat('最大 1h 雨强'), max3 = stat('最大 3h 雨量')
    if (count < 3 || !(total >= max3) || !(max3 >= peak) || !(peak > 0)) return []
    const peakIndex = Math.max(1, Math.min(count - 2, Math.floor(count * 0.42)))
    const shape = (index) => {
      const distance = (index - peakIndex) / (index < peakIndex ? count / 9 : count / 6)
      return Math.max(0.05, Math.exp(-distance * distance))
    }
    const side = shape(peakIndex - 1) + shape(peakIndex + 1)
    // 峰值及其前后一点由最大 3h 雨量控制，其余点按形状分配剩余雨量；分母不含这三点。
    const rest = Array.from({ length: count }, (unused, index) => (Math.abs(index - peakIndex) <= 1 ? 0 : shape(index))).reduce((sum, value) => sum + value, 0)
    const values = Array.from({ length: count }, (unused, index) => {
      if (index === peakIndex) return peak
      if (index === peakIndex - 1) return (max3 - peak) * shape(index) / side
      if (index === peakIndex + 1) return (max3 - peak) * shape(index) / side
      return (total - max3) * shape(index) / rest
    }).map((value) => Number(value.toFixed(2)))
    // 末点吸收逐点取整误差，使合计与「面平均降雨量」一致。
    values[count - 1] = Number(Math.max(0, total - values.reduce((sum, value) => sum + value, 0) + values[count - 1]).toFixed(2))
    return values.map((rainfall, index) => ({ time: stamp(origin + index * 3600000), rainfall }))
  }

  function stamp(ms) {
    const date = new Date(ms)
    return date.getFullYear() + '-' + pad(date.getMonth() + 1) + '-' + pad(date.getDate()) + ' ' + pad(date.getHours()) + ':00'
  }

  function buildFloodProcess(record) {
    const date = String(record.start || '').slice(0, 10)
    const levelStat = (record.stats || []).find((item) => item.label === '最高水位')
    const flowStat = (record.stats || []).find((item) => item.label === '洪峰流量')
    const peakLevel = levelStat ? Number(levelStat.value) : 4.5
    const peakFlow = flowStat ? Number(flowStat.value) : 900
    const bell = (index) => {
      const distance = Math.abs(index - 6) / 6
      return Math.max(0.2, 1 - distance * distance)
    }
    return Array.from({ length: 13 }, (unused, index) => ({
      time: date + ' ' + pad(index + 6) + ':00',
      level: Number((peakLevel * bell(index)).toFixed(2)),
      flow: Math.round(peakFlow * bell(index)),
    }))
  }

  SEED_ALL.forEach((record) => {
    if (record.type === 'storm' && !record.rainProcess) record.rainProcess = buildRainProcess(record)
    if (record.type === 'flood') {
      if (!record.levelFlow) record.levelFlow = buildFloodProcess(record)
      if (!record.dispatchOps) {
        record.dispatchOps = [
          { time: record.start, project: '四明湖水库', action: '控泄', detail: '按控运计划逐步加大出库，兼顾下游河道安全' },
          { time: record.start, project: '蜀山闸', action: '开闸预泄', detail: '按调度指令分级开闸，控制闸上水位涨幅' },
        ]
      }
      if (!record.impacts) {
        record.impacts = [
          { object: '姚江干流', impact: '部分河段水位超警戒', detail: '沿线堤防加密巡查，未发生重大险情' },
          { object: '沿线乡镇', impact: '低洼区域短时积水', detail: '按预案转移人员与物资，灾情待复核' },
        ]
      }
    }
  })

    return SEED_ALL
  })()
  // 出库（下泄）流量方案：供平原河网预报模式作为上游水库出库边界按起报时间匹配。
  const outflows = (() => {
    function makePoints(values, stepHours) {
      const step = Number(stepHours || 1)
      return values.map((value, index) => {
        const h = Number((index * step).toFixed(2))
        return { offsetHours: h, time: h + 'h', flow: value }
      })
    }
    return [
      { id: 'of-1', code: 'OF-YY-001', name: '四明湖水库 主汛期控泄出库过程', applicableObjects: ['四明湖水库'], conditionKey: 'main-flood', condition: '主汛期（汛限水位）', source: 'measured', durationHours: 24, stepHours: 2, scaleFactor: 1, updatedAt: '2026-10-18 10:15', sourceDesc: '2026 年汛期实测下泄流量过程（闸门开度换算，24h 历时）', points: makePoints([22, 30, 42, 55, 68, 80, 80, 74, 65, 55, 45, 36, 28], 2) },
      { id: 'of-2', code: 'OF-YY-002', name: '梁辉水库设计防洪下泄过程（P=1%）', applicableObjects: ['梁辉水库'], conditionKey: 'main-flood', condition: '主汛期（汛限水位）', source: 'design', durationHours: 24, stepHours: 2, scaleFactor: 1, updatedAt: '2026-09-26 14:30', sourceDesc: '按汛期控泄规则演算出库过程（P=1%，24h 历时）', points: makePoints([10, 15, 22, 32, 42, 52, 60, 62, 56, 48, 38, 28, 20], 2) },
      { id: 'of-3', code: 'OF-YY-003', name: '陆埠水库后汛期下泄流量复核', applicableObjects: ['陆埠水库'], conditionKey: 'post-flood', condition: '后汛期（汛限水位）', source: 'manual', durationHours: 12, stepHours: 1, scaleFactor: 1, updatedAt: '2026-10-30 16:45', sourceDesc: '人工录入下泄复核过程（12h 历时）', points: makePoints([16, 18, 22, 28, 35, 40, 45, 44, 42, 35, 30, 24, 18], 1) },
      { id: 'of-4', code: 'OF-YY-004', name: '四明湖水库后汛期滞洪错峰下泄', applicableObjects: ['四明湖水库'], conditionKey: 'post-flood', condition: '后汛期（汛限水位）', source: 'measured', durationHours: 48, stepHours: 6, scaleFactor: 1, updatedAt: '2025-12-08 10:30', sourceDesc: '2024 年 9 月历史台风调洪出库实测过程（48h 历时）', points: makePoints([18, 32, 52, 76, 72, 60, 48, 36, 24], 6) },
      { id: 'of-5', code: 'OF-YY-005', name: '双溪口水库主汛期计划下泄过程', applicableObjects: ['双溪口水库'], conditionKey: 'main-flood', condition: '主汛期（汛限水位）', source: 'manual', durationHours: 24, stepHours: 3, scaleFactor: 1, updatedAt: '2026-10-22 11:50', sourceDesc: '主汛期安全控泄下泄估算过程（24h 历时）', points: makePoints([5, 9, 14, 20, 24, 21, 16, 12, 8], 3) },
    ]
  })()
  const seeds = { inflows, outflows, designs, storms: historical.filter(item => item.type === 'storm'), floods: historical.filter(item => item.type === 'flood') }
  const keys = { inflows: 'yy.monitoringPrep.v1.inflowSchemes.v2', outflows: 'yy.monitoringPrep.v1.outflowSchemes.v1', designs: 'yy.monitoringPrep.v1.designStorms', storms: 'yy.monitoringPrep.v1.historicalStorms', floods: 'yy.monitoringPrep.v1.historicalFloods' }
  const clone = value => JSON.parse(JSON.stringify(value))
  // 适用对象为数组；入库流量现仅关联单一水库，兼容旧资料中的单一 reservoir / 「全部」。
  function objectsOf(record) {
    if (Array.isArray(record.applicableObjects)) return record.applicableObjects.filter(Boolean)
    return record.reservoir ? [record.reservoir] : []
  }
  function conditionOf(record) {
    const key = String(record && record.conditionKey || '')
    const archive = window.EngineeringArchive
    const recipe = archive && Array.isArray(archive.OPERATION_CONDITIONS)
      ? archive.OPERATION_CONDITIONS.find((item) => item.key === key)
      : null
    return {
      conditionKey: key,
      condition: String(record && record.condition || (recipe && recipe.name) || ''),
    }
  }
  function normalizeFlowPoints(rawPoints, stepHours) {
    const step = Math.max(0.5, Number(stepHours || 1))
    const list = Array.isArray(rawPoints) ? rawPoints : []
    if (!list.length) return []
    let baseMs = null
    return list.map((pt, idx) => {
      let h = null
      if (pt && pt.offsetHours !== undefined && pt.offsetHours !== null && pt.offsetHours !== '' && Number.isFinite(Number(pt.offsetHours))) {
        h = Number(pt.offsetHours)
      } else {
        const rawTime = String((pt && pt.time) || '').trim()
        const relMatch = /^(?:T\s*\+\s*)?(\d+(?:\.\d+)?)\s*(?:h|小时)?$/i.exec(rawTime)
        if (relMatch) {
          h = Number(relMatch[1])
        } else {
          const parsed = Date.parse(rawTime.replace(' ', 'T'))
          if (Number.isFinite(parsed)) {
            if (baseMs === null) baseMs = parsed
            h = Number(((parsed - baseMs) / 3600000).toFixed(2))
          } else {
            h = Number((idx * step).toFixed(2))
          }
        }
      }
      if (!Number.isFinite(h) || h < 0) h = Number((idx * step).toFixed(2))
      return { offsetHours: h, time: h + 'h', flow: pt ? pt.flow : null }
    })
  }
  function normalizeInflow(record) {
    const objects = objectsOf(record).filter((name) => name !== '全部').slice(0, 1)
    const step = Math.max(1, Number((record && record.stepHours) || 1))
    const points = normalizeFlowPoints(record && record.points, step)
    let durationHours = Number(record && record.durationHours)
    if (!Number.isFinite(durationHours) || durationHours <= 0) {
      if (points.length >= 2) {
        const span = Number((points[points.length - 1].offsetHours - points[0].offsetHours).toFixed(2))
        durationHours = span > 0 ? span : Math.max(step, (points.length - 1) * step)
      } else {
        durationHours = 24
      }
    }
    const next = Object.assign({}, record, {
      applicableObjects: objects,
      stepHours: step,
      durationHours,
      points,
    }, conditionOf(record))
    delete next.reservoir
    return next
  }
  function appliesTo(record, name) {
    const list = objectsOf(record)
    return list.indexOf(name) > -1
  }
  // 按水库 + 起报时间匹配控运时段对应的入库流量方案（同库同控运时段优先）。
  function matchFlowScheme(kind, reservoirName, datetime) {
    const list = current(kind).filter((record) => appliesTo(record, reservoirName))
    if (!list.length) return null
    const archive = window.EngineeringArchive
    const hit = archive && archive.matchConditionByTime ? archive.matchConditionByTime(datetime) : null
    const key = hit && (hit.conditionKey || '')
    if (key) {
      const matched = list.filter((record) => record.conditionKey === key)
      if (matched.length) return matched[0]
    }
    return list[0]
  }
  function matchInflow(reservoirName, datetime) {
    return matchFlowScheme('inflows', reservoirName, datetime)
  }
  function matchOutflow(reservoirName, datetime) {
    return matchFlowScheme('outflows', reservoirName, datetime)
  }
  // 兼容旧版缓存：若 localStorage 中保留着无 dataset 的未改动种子设计暴雨，自动升级为完整 7 区域 dataset 版本，用户自定义/编辑记录保持不动。
  function hydrateDesign(record) {
    if (!record || (record.dataset && Array.isArray(record.dataset.regions) && record.dataset.regions.length >= 7)) return record
    const seed = designs.find((item) => item.id === record.id && item.code === record.code && item.updatedAt === record.updatedAt)
    return seed ? clone(seed) : record
  }
  function current(kind) {
    if (!keys[kind]) throw new Error('未知资料类型')
    const raw = localStorage.getItem(keys[kind])
    const records = raw ? JSON.parse(raw) : seeds[kind]
    if (!Array.isArray(records)) throw new Error('资料库格式异常，原记录已保留')
    if (kind === 'inflows' || kind === 'outflows') return clone(records.map(normalizeInflow))
    if (kind === 'designs') return clone(records.map(hydrateDesign))
    return clone(records)
  }
  window.ForecastPreparationData = { seeds, keys, current, clone, hydrateDesign, objectsOf, appliesTo, matchFlowScheme, matchInflow, matchOutflow }
})()
