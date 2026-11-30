;(function () {
  // 从数据准备原页面抽出同一份原型资料；生产内容仍由原有本地资料库覆盖。
  const inflows = (() => {
  function pad(n) {
    return n < 10 ? '0' + n : String(n)
  }

  function makePoints(date, startHour, values, stepHours) {
    const step = Number(stepHours || 1)
    return values.map((value, index) => ({
      time: date + ' ' + pad(startHour + index * step) + ':00',
      flow: value,
    }))
  }

  // 原型示意数据：入库流量方案为当前资料，不设业务版本。
  const SEED = [
    {
      id: '1',
      code: 'IF-YY-001',
      name: '四明湖水库 2026 年汛期入库过程',
      applicableObjects: ['四明湖水库'],
      source: 'measured',
      timeStart: '2026-09-12 08:00',
      timeEnd: '2026-09-12 19:00',
      stepHours: 1,
      scaleFactor: 1,
      updatedAt: '2026-10-18 09:40',
      sourceDesc: '2026 年汛期实测反推入库过程（整编成果）',
      points: makePoints('2026-09-12', 8, [18, 24, 32, 46, 63, 82, 96, 88, 74, 60, 48, 38], 1),
    },
    {
      id: '2',
      code: 'IF-YY-002',
      name: '梁辉水库设计入库过程（P=1%）',
      applicableObjects: ['梁辉水库'],
      source: 'design',
      timeStart: '2026-07-01 06:00',
      timeEnd: '2026-07-01 17:00',
      stepHours: 1,
      scaleFactor: 1.05,
      updatedAt: '2026-09-26 14:10',
      sourceDesc: '设计洪水过程线（P=1%）成果表',
      points: makePoints('2026-07-01', 6, [12, 18, 28, 42, 58, 71, 80, 86, 78, 66, 54, 40], 1),
    },
    {
      id: '3',
      code: 'IF-YY-003',
      name: '东排闸上游人工入流复核',
      applicableObjects: ['东排闸'],
      source: 'manual',
      timeStart: '2026-10-05 08:00',
      timeEnd: '2026-10-05 15:00',
      stepHours: 1,
      scaleFactor: 0.9,
      updatedAt: '2026-10-30 16:25',
      sourceDesc: '人工录入复核过程',
      points: makePoints('2026-10-05', 8, [26, 31, 38, 44, 52, 60, 55, 47], 1),
    },
    {
      id: '4',
      code: 'IF-YY-004',
      name: '四明湖水库历史洪水入库（2024-09）',
      applicableObjects: ['四明湖水库'],
      source: 'measured',
      timeStart: '2024-09-15 07:00',
      timeEnd: '2024-09-15 16:00',
      stepHours: 1,
      scaleFactor: 1,
      updatedAt: '2025-12-08 10:05',
      sourceDesc: '2024 年 9 月历史洪水反推入库过程',
      points: makePoints('2024-09-15', 7, [20, 35, 55, 78, 102, 120, 110, 92, 70, 52], 1),
    },
    {
      id: '5',
      code: 'IF-YY-005',
      name: '牟山湖泵站入库估算过程',
      applicableObjects: ['牟山湖泵站'],
      source: 'manual',
      timeStart: '2026-08-20 09:00',
      timeEnd: '2026-08-20 18:00',
      stepHours: 1,
      scaleFactor: 1,
      updatedAt: '2026-10-22 11:30',
      sourceDesc: '泵站入流按工况人工估算',
      points: makePoints('2026-08-20', 9, [6, 9, 14, 20, 27, 33, 30, 25, 19, 13], 1),
    },
  ]

    return SEED
  })()
  // 区域面雨量（原型示意值）：余姚市与水库预报各库区的累计面雨量、面雨量系数、雨强系数。
  // 发起页采用时直接读取 record.regions；适用区域所在行由页面按面雨量过程合计同步。
  const regionRow = (name, total, areaCoef = 1, intensityCoef = 1) => ({ name, total, areaCoef, intensityCoef })
  const designs = (() => {
    function spaceRow(zone, ratio) { return { zone, ratio } }
    // 原型示意数据：设计暴雨只维护当前资料，不设业务版本。
  const SEED = [
    {
      id: '1',
      code: 'DS-YY-001',
      name: '四明湖水库 24 小时设计暴雨',
      note: '用于四明湖水库防洪调度与调洪演算的入库设计暴雨。',
      freq: 'P=1%',
      duration: '24h',
      pattern: '烟花雨型',
      combo: '烟花雨型，按 1h 步长离散，雨峰位置 r=0.42',
      basis: '《余姚市暴雨强度公式复核报告（2026）》第 4.2 节',
      editor: '王工',
      step: 1,
      updatedAt: '2026-09-10 10:20',
      series: [2.1, 1.8, 1.6, 1.5, 1.6, 2.4, 3.8, 6.2, 9.4, 13.8, 18.2, 22.6, 19.4, 15.8, 12.6, 9.8, 7.4, 5.6, 4.2, 3.4, 2.8, 2.4, 2.0, 1.8],
      spatial: [spaceRow('四明湖库区', 65), spaceRow('梁弄片区', 35)],
      regions: [regionRow('余姚市', 168.4), regionRow('四明湖水库', 172.2), regionRow('梁辉水库', 158.6), regionRow('陆埠水库', 151.2, 1.08), regionRow('双溪口水库', 164.8)],
    },
    {
      id: '2',
      code: 'DS-YY-002',
      name: '姚江干流 24 小时设计暴雨',
      note: '姚江干流洪水演进与河道控制断面设计暴雨。',
      freq: 'P=2%',
      duration: '24h',
      pattern: '同频率放大',
      combo: '以 2022 年典型暴雨为原型，按同频率放大法分时段控制',
      basis: '《姚江流域防洪规划（2024 修编）》表 5-6',
      editor: '张工',
      step: 1,
      updatedAt: '2026-08-28 15:00',
      series: [1.6, 1.4, 1.3, 1.2, 1.4, 2.2, 3.4, 5.6, 8.2, 12.0, 15.8, 19.2, 16.4, 13.2, 10.6, 8.2, 6.2, 4.8, 3.6, 2.8, 2.4, 2.0, 1.7, 1.4],
      spatial: [spaceRow('丈亭以上', 45), spaceRow('丈亭—蜀山', 35), spaceRow('蜀山以下', 20)],
      regions: [regionRow('余姚市', 142.8), regionRow('四明湖水库', 139.4), regionRow('梁辉水库', 148.2), regionRow('陆埠水库', 131.6), regionRow('双溪口水库', 135.9)],
    },
    {
      id: '3',
      code: 'DS-YY-003',
      name: '梁辉水库 6 小时设计暴雨',
      note: '短历时强降雨情景下的入库设计暴雨。',
      freq: 'P=5%',
      duration: '6h',
      pattern: '烟花雨型',
      combo: '烟花雨型，按 1h 步长离散，雨峰位置 r=0.45',
      basis: '《余姚市暴雨强度公式复核报告（2024）》第 3.5 节',
      editor: '李工',
      step: 1,
      updatedAt: '2025-06-18 09:30',
      series: [6.4, 9.8, 18.6, 26.4, 19.2, 12.4],
      spatial: [spaceRow('梁辉库区', 100)],
      regions: [regionRow('余姚市', 88.6), regionRow('四明湖水库', 84.2), regionRow('梁辉水库', 92.8), regionRow('陆埠水库', 90.4), regionRow('双溪口水库', 81.7)],
    },
    {
      id: '4',
      code: 'DS-YY-004',
      name: '牟山湖片区 3 小时设计暴雨',
      note: '牟山湖围区排涝设计暴雨，用于泵站规模复核。',
      freq: 'P=10%',
      duration: '3h',
      pattern: '菲特雨型',
      combo: '以 2013 年“菲特”过程为原型同倍比放大',
      basis: '《牟山湖围区排涝专项报告（2022）》表 3-2',
      editor: '赵工',
      step: 1,
      updatedAt: '2023-04-12 11:10',
      series: [14.6, 28.4, 21.5],
      spatial: [spaceRow('牟山湖围区', 100)],
      regions: [regionRow('余姚市', 61.8), regionRow('四明湖水库', 52.4), regionRow('梁辉水库', 66.9), regionRow('陆埠水库', 58.3), regionRow('双溪口水库', 49.6)],
    },
    {
      id: '5',
      code: 'DS-YY-005',
      name: '姚江中游 12 小时设计暴雨',
      note: '姚江中游控制断面设计暴雨，用于洪水预报修正。',
      freq: 'P=2%',
      duration: '12h',
      pattern: '同频率放大',
      combo: '以 2021 年“6·18”暴雨为原型，按同频率放大法控制总量',
      basis: '《余姚市洪水预报方案（2025）》第 2.4 节',
      editor: '王工',
      step: 1,
      updatedAt: '2025-09-02 16:40',
      series: [3.2, 2.8, 4.6, 7.4, 11.8, 16.4, 22.6, 20.8, 15.2, 10.4, 6.8, 4.0],
      spatial: [spaceRow('姚江中游', 100)],
      regions: [regionRow('余姚市', 126.4), regionRow('四明湖水库', 118.2), regionRow('梁辉水库', 124.6), regionRow('陆埠水库', 109.8), regionRow('双溪口水库', 112.5)],
    },
    {
      id: '6',
      code: 'DS-YY-006',
      name: '四明湖水库 24 小时极端暴雨',
      note: '极端情景（P=0.5%）入库暴雨，仅用于超标准洪水分析。',
      freq: 'P=0.5%',
      duration: '24h',
      pattern: '平均',
      combo: '平均，按 1h 步长均化后按峰值系数修正',
      basis: '《四明湖水库超标准洪水预案（征求意见稿）》附表 2',
      editor: '张工',
      step: 1,
      updatedAt: '2026-10-28 14:20',
      series: [2.6, 2.2, 2.0, 1.9, 2.0, 3.0, 4.7, 7.7, 11.7, 17.1, 22.6, 28.0, 24.1, 19.6, 15.6, 12.2, 9.2, 6.9, 5.2, 4.2, 3.5, 3.0, 2.5, 2.2],
      spatial: [spaceRow('四明湖库区', 100)],
      regions: [regionRow('余姚市', 205.2), regionRow('四明湖水库', 213.7), regionRow('梁辉水库', 192.4, 0.95), regionRow('陆埠水库', 181.6), regionRow('双溪口水库', 198.3, 1, 1.1)],
    },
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
      attachments: [
        { name: '2023-07-26_姚江流域雨量摘录.xlsx', size: '1.2 MB', time: '2023-08-02', ext: 'xlsx' },
        { name: '暴雨等值线图_20230726.pdf', size: '3.6 MB', time: '2023-08-02', ext: 'pdf' },
        { name: '过程雨量整编说明.docx', size: '286 KB', time: '2023-08-05', ext: 'docx' },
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
      attachments: [
        { name: '2021年梅雨期雨量整编表.xlsx', size: '0.7 MB', time: '2021-12-20', ext: 'xlsx' },
        { name: '档案移交清单.pdf', size: '412 KB', time: '2021-12-20', ext: 'pdf' },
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
      attachments: [
        { name: '短历时暴雨过程摘录.xlsx', size: '0.5 MB', time: '2024-07-01', ext: 'xlsx' },
        { name: '第三方数据共享协议.pdf', size: '268 KB', time: '2024-07-01', ext: 'pdf' },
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
  const seeds = { inflows, designs, storms: historical.filter(item => item.type === 'storm'), floods: historical.filter(item => item.type === 'flood') }
  const keys = { inflows: 'yy.monitoringPrep.v1.inflowSchemes', designs: 'yy.monitoringPrep.v1.designStorms', storms: 'yy.monitoringPrep.v1.historicalStorms', floods: 'yy.monitoringPrep.v1.historicalFloods' }
  const clone = value => JSON.parse(JSON.stringify(value))
  // 适用对象为数组；兼容旧资料中的单一 reservoir 字段。
  function objectsOf(record) {
    if (Array.isArray(record.applicableObjects)) return record.applicableObjects.filter(Boolean)
    return record.reservoir ? [record.reservoir] : []
  }
  function normalizeInflow(record) {
    const next = Object.assign({}, record, { applicableObjects: objectsOf(record) })
    delete next.reservoir
    return next
  }
  // 「全部」表示适用于任意对象。
  function appliesTo(record, name) {
    const list = objectsOf(record)
    return list.indexOf('全部') > -1 || list.indexOf(name) > -1
  }
  function current(kind) {
    if (!keys[kind]) throw new Error('未知资料类型')
    const raw = localStorage.getItem(keys[kind])
    const records = raw ? JSON.parse(raw) : seeds[kind]
    if (!Array.isArray(records)) throw new Error('资料库格式异常，原记录已保留')
    return clone(kind === 'inflows' ? records.map(normalizeInflow) : records)
  }
  window.ForecastPreparationData = { seeds, keys, current, clone, objectsOf, appliesTo }
})()
