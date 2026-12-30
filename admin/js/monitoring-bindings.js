;(function () {
  const POINT_ORDER = ['rain', 'level', 'flow', 'velocity']

  const POINT_META = {
    rain: { label: '雨量', color: 'purple', unit: 'mm' },
    level: { label: '水位', color: 'arcoblue', unit: 'm' },
    flow: { label: '流量', color: 'cyan', unit: 'm³/s' },
    velocity: { label: '流速', color: 'green', unit: 'm/s' },
  }

  const CATEGORY_META = {
    unknown: { label: '其他', color: 'gray' },
    'river-level': { label: '河道水位站', color: 'arcoblue' },
    rain: { label: '雨量站', color: 'purple' },
    'flow-station': { label: '流量站', color: 'gold' },
    tide: { label: '潮位', color: 'orange' },
    reservoir: { label: '水库站', color: 'cyan' },
    'gate-pump': { label: '闸泵站', color: 'green' },
  }

  // 索引值随监测项目联动
  const INDEX_OPTIONS = {
    rain: ['5分钟', '1小时', '时段'],
    level: ['5分钟', '1小时'],
    flow: ['5分钟', '1小时'],
    velocity: ['5分钟'],
  }

  // 所在河区取空间关系「河区档案」的启用项，不在本页另建河区字典
  function riverZoneOptions() {
    const archive = window.SpatialArchive
    const zones = archive && archive.data && Array.isArray(archive.data.riverZones) ? archive.data.riverZones : []
    return zones.filter((zone) => zone.status === 'enabled').map((zone) => ({ label: zone.name, value: zone.name }))
  }

  function spatialList(name) {
    const archive = window.SpatialArchive
    return archive && archive.data && Array.isArray(archive.data[name]) ? archive.data[name] : []
  }

  // 控制断面取空间关系断面目录；正式环境按断面稳定标识关联
  function sectionOptions() {
    return spatialList('sections').map((section) => ({
      label: section.name + '（' + section.code + '）',
      value: section.key,
    }))
  }

  function sectionByKey(key) {
    if (!key) return null
    return spatialList('sections').find((section) => section.key === key) || null
  }

  function reachInfoOf(section) {
    const link = section && Array.isArray(section.reachLinks) ? section.reachLinks[0] : null
    const reach = link ? spatialList('reaches').find((item) => item.key === link.reachKey) : null
    return { reachName: reach ? reach.name : '', stake: link ? link.stake || '' : '' }
  }

  // 断面几何取断面档案的左、右堤顶与河底高程；河底为按警戒水位推算的原型示意值
  function sectionGeometry(section) {
    const num = (value) => (value === null || value === undefined || value === '' ? null : (Number.isFinite(Number(value)) ? Number(value) : null))
    return {
      bed: num(section && section.bed),
      leftBank: num(section && section.leftCrest),
      rightBank: num(section && section.rightCrest),
    }
  }

  // 视频监控目录统一取自 VideoStore（视频监控管理真源），无 VideoStore 时回落兜底目录
  const FALLBACK_VIDEO_CAMERAS = [
    { id: 'CAM-YY-01', name: '姚江干流-永思桥断面（左岸）', position: '河道断面/水尺', online: true },
    { id: 'CAM-YY-02', name: '姚江干流-永思桥断面（右岸）', position: '河道断面/水尺', online: true },
    { id: 'CAM-YY-03', name: '姚江干流-开丰桥断面（上游）', position: '河道断面/水尺', online: true },
    { id: 'CAM-YY-04', name: '姚江干流-开丰桥断面（下游）', position: '河道断面/水尺', online: false },
    { id: 'CAM-YY-05', name: '姚江大闸-闸上候潮排涝球机', position: '闸门/闸上下游', online: true },
    { id: 'CAM-YY-06', name: '姚江大闸-闸下外江潮位枪机', position: '闸门/闸上下游', online: false },
  ]

  function loadVideoCatalog(includeDisabled) {
    if (window.VideoStore && typeof window.VideoStore.catalogForSelect === 'function') {
      const list = window.VideoStore.catalogForSelect(includeDisabled)
      if (Array.isArray(list) && list.length) return list
    }
    return FALLBACK_VIDEO_CAMERAS.slice()
  }

  function resolveStationVideoIds(station) {
    if (!station) return []
    const base = Array.isArray(station.videos) ? station.videos.map(String).filter(Boolean) : []
    if (window.VideoStore && typeof window.VideoStore.idsForObject === 'function' && station.code) {
      const vsIds = window.VideoStore.idsForObject('station', station.code, station.name)
      if (station.videoStoreSynced) return vsIds
      return Array.from(new Set(base.concat(vsIds)))
    }
    return base
  }

  // 控制断面与水雨情测站台账关联（对齐 13 处控制断面特征参数表，14 个对应水雨情测站）
  const SECTION_BINDING_VERSION_KEY = 'yy.monitoringPrep.v1.sectionBindingVer'
  const SECTION_BINDING_VERSION = 2
  const DEMO_STATION_LINKS = {
    '7030BG08': { sectionKey: 'sec-yj-01', videos: ['CAM-YY-01', 'CAM-YY-02'] }, // 永思桥
    '7031BG76': { sectionKey: 'sec-yj-02', videos: [] },                         // 菁江渡
    '70304100': { sectionKey: 'sec-yj-03', videos: ['CAM-YY-03', 'CAM-YY-04'] }, // 开丰桥
    '70304400': { sectionKey: 'sec-yj-04', videos: [] },                         // 余姚
    '70304700': { sectionKey: 'sec-yj-05', videos: [] },                         // 蜀山大闸上
    '70304701': { sectionKey: 'sec-yj-06', videos: [] },                         // 蜀山大闸下（水位）
    '7030BG30': { sectionKey: 'sec-yj-06', videos: [] },                         // 蜀山大闸下（水位、流量）
    '70311600': { sectionKey: 'sec-yj-07', videos: [] },                         // 丈亭
    '7031BG92': { sectionKey: 'sec-yj-08', videos: [] },                         // 河姆渡（姚江）
    '73300115': { sectionKey: 'sec-yj-09', videos: [] },                         // 东山河闸下
    '70305000': { sectionKey: 'sec-yj-10', videos: ['CAM-YY-05', 'CAM-YY-06'] }, // 姚江大闸上
    '70301200': { sectionKey: 'sec-yj-11', videos: [] },                         // 宁波（宁波三江口）
    '70300800': { sectionKey: 'sec-yj-12', videos: [] },                         // 北渡
    '70301000': { sectionKey: 'sec-yj-13', videos: [] },                         // 澄浪堰
  }

  function readBindingVersion() {
    try { return Number(window.localStorage.getItem(SECTION_BINDING_VERSION_KEY) || 1) } catch (_) { return 1 }
  }

  function writeBindingVersion(ver) {
    try { window.localStorage.setItem(SECTION_BINDING_VERSION_KEY, String(ver)) } catch (_) { /* ignore */ }
  }

  function applyDemoLinks(records) {
    const prevVer = readBindingVersion()
    const needsMigration = prevVer < SECTION_BINDING_VERSION
    let changed = false
    records.forEach((record) => {
      const link = DEMO_STATION_LINKS[record.code]
      const hasProp = 'sectionKey' in record
      // 清理旧版误绑的示范站点（横泾 7011BG04 -> sec-yj-01）
      if (needsMigration && record.code === '7011BG04' && record.sectionKey === 'sec-yj-01') {
        record.sectionKey = ''
        changed = true
      }
      // 旧断面键已不存在：有预设关联的改到新断面，其余清空，避免悬空引用
      if (hasProp && record.sectionKey && !sectionByKey(record.sectionKey)) {
        record.sectionKey = link ? link.sectionKey : ''
        changed = true
      }
      if (link && (!hasProp || (needsMigration && !record.sectionKey))) {
        record.sectionKey = link.sectionKey
        changed = true
      }
      if (!('videos' in record) && link && link.videos.length) {
        record.videos = link.videos.slice()
        changed = true
      }
    })
    if (needsMigration) {
      if (changed && window.MonitoringPrepStore && window.localStorage.getItem(window.MonitoringPrepStore.KEYS.stations)) {
        window.MonitoringPrepStore.saveStations(records)
      }
      writeBindingVersion(SECTION_BINDING_VERSION)
    }
    return records
  }

  function hashCode(str) {
    let h = 0
    const text = String(str || '')
    for (let i = 0; i < text.length; i++) h = (h * 31 + text.charCodeAt(i)) | 0
    return Math.abs(h)
  }

  function round(v, digits) {
    const p = Math.pow(10, digits)
    return Math.round(v * p) / p
  }

  function pad2(n) {
    return n < 10 ? '0' + n : String(n)
  }

  function fmtDateTime(date) {
    return (
      pad2(date.getMonth() + 1) + '-' + pad2(date.getDate()) + ' ' +
      pad2(date.getHours()) + ':' + pad2(date.getMinutes())
    )
  }

  function fmtNum(v, digits) {
    return v === null || v === undefined ? '—' : Number(v).toFixed(digits)
  }

  // ---------- 详情弹窗数据 ----------
  // 观测值统一取自 admin/js/hydrology-dataset.js，此处只负责时间轴与粒度。
  const DETAIL_FLOW_WARNING = 50

  function dateKey(date) {
    return date.getFullYear() + '-' + pad2(date.getMonth() + 1) + '-' + pad2(date.getDate())
  }

  function parseDateKey(text) {
    const parts = String(text || '').split('-')
    return new Date(Number(parts[0]), Number(parts[1]) - 1, Number(parts[2]), 0, 0, 0, 0)
  }

  function fmtCnTime(ts) {
    const date = new Date(ts)
    return (
      (date.getMonth() + 1) + '月' + date.getDate() + '日 ' +
      pad2(date.getHours()) + ':' + pad2(date.getMinutes())
    )
  }

  function datasetToday() {
    return (window.HydrologyDataset && window.HydrologyDataset.TODAY) || '2026-11-28'
  }

  function shiftDayText(text, days) {
    const date = parseDateKey(text)
    date.setDate(date.getDate() + days)
    return dateKey(date)
  }

  // 详情可回溯近一年，默认展示最近 7 天。
  function detailBounds() {
    const today = datasetToday()
    return { from: shiftDayText(today, -364), to: today }
  }

  function defaultDetailRange() {
    const to = detailBounds().to
    return [shiftDayText(to, -6), to]
  }

  function pointTypesOfRecord(record) {
    if (!record || !record.devices) return []
    const adopted = record.devices.filter((d) => d.adopted !== 'no')
    const source = record.localEdited || adopted.length || !record.devices.length ? adopted : record.devices
    const types = []
    source.forEach((d) => {
      if (POINT_META[d.type] && types.indexOf(d.type) === -1) types.push(d.type)
    })
    return POINT_ORDER.filter((key) => types.indexOf(key) !== -1)
  }

  function normalizeCategoryList(list) {
    const raw = Array.isArray(list) ? list : (list ? [list] : [])
    const result = []
    raw.forEach((item) => {
      const key = item === 'mountain-rain' ? 'rain' : item
      if (key && key !== 'unknown' && CATEGORY_META[key] && result.indexOf(key) === -1) result.push(key)
    })
    return result
  }

  // 根据已启用的监测指标自动同步站点类别；sync 模式下关闭全部同类测项时同步取消自动派生类别。
  function syncCategoriesByPoints(list, points, mode) {
    const next = normalizeCategoryList(list)
    const active = Array.isArray(points) ? points : []
    const add = (key) => {
      if (next.indexOf(key) === -1) next.push(key)
    }
    const remove = (key) => {
      const idx = next.indexOf(key)
      if (idx !== -1) next.splice(idx, 1)
    }
    if (active.indexOf('rain') !== -1) add('rain')
    else if (mode === 'sync') remove('rain')

    if (active.indexOf('flow') !== -1) add('flow-station')
    else if (mode === 'sync') remove('flow-station')

    if (active.indexOf('level') !== -1) {
      if (
        next.indexOf('river-level') === -1
        && next.indexOf('reservoir') === -1
        && next.indexOf('tide') === -1
        && next.indexOf('gate-pump') === -1
      ) {
        add('river-level')
      }
    } else if (mode === 'sync' && next.indexOf('gate-pump') === -1) {
      remove('river-level')
    }
    return next
  }

  // 历史与实时数据统一取自统一数据模块；按区间跨度自适应粒度，避免长区间点数过多。
  function buildDetailSeries(station, from, to, stepMinutes) {
    const dataset = window.HydrologyDataset
    const types = pointTypesOfRecord(station)
    if (!dataset || !dataset.sites || !types.length) return []
    const series = {}
    types.forEach((type) => {
      series[type] = dataset.sites.series(station.code, type, from, to, stepMinutes)
    })
    const timeline = series[types[0]] || []
    return timeline.map(function (point, index) {
      const row = { ts: point.ts, time: fmtDateTime(new Date(point.ts)) }
      types.forEach((type) => {
        const item = series[type][index]
        row[type] = item && item.value !== null && item.value !== undefined ? item.value : null
      })
      return row
    })
  }

  function makeDevice(seq, type) {
    const pointType = type || 'level'
    return {
      uid: 'DEV-' + Date.now() + '-' + seq + '-' + Math.floor(Math.random() * 1000),
      name: '新建设备 ' + seq,
      sid: 'SID-NEW-' + pad2(seq),
      adopted: 'yes',
      role: 'main',
      type: pointType,
      index: INDEX_OPTIONS[pointType][0],
    }
  }

  // 原型示意数据：站点类别与设备命名沿用姚江流域示意工程
  const SEED = [
    {
      id: '1',
      code: 'ST-YY-001',
      name: '四明湖水库坝前站',
      category: 'reservoir',
      basin: '四明山区',
      town: '梁弄镇',
      zoom: '二级',
      boundary: 'no',
      visible: 'show',
      lng: '121.1042',
      lat: '29.9031',
      status: 'normal',
      guarantee: 4.2,
      warning: 3.8,
      devices: [
        { uid: 'D1-1', name: '坝前雨量计', sid: 'SID-YY001-01', adopted: 'yes', role: 'main', type: 'rain', index: '5分钟' },
        { uid: 'D1-2', name: '坝前水位计', sid: 'SID-YY001-02', adopted: 'yes', role: 'main', type: 'level', index: '5分钟' },
      ],
    },
    {
      id: '2',
      code: 'ST-YY-002',
      name: '梁辉水库坝下站',
      category: 'reservoir',
      basin: '上姚江',
      town: '梨洲街道',
      zoom: '一级',
      boundary: 'yes',
      visible: 'show',
      lng: '121.1863',
      lat: '29.9968',
      status: 'normal',
      guarantee: 4.6,
      warning: 4.1,
      devices: [
        { uid: 'D2-1', name: '坝下水位计', sid: 'SID-YY002-01', adopted: 'yes', role: 'main', type: 'level', index: '5分钟' },
        { uid: 'D2-2', name: '出库流量计', sid: 'SID-YY002-02', adopted: 'yes', role: 'main', type: 'flow', index: '5分钟' },
      ],
    },
    {
      id: '3',
      code: 'ST-YY-003',
      name: '东排闸上水位站',
      category: 'gate-pump',
      basin: '下姚江',
      town: '凤山街道',
      zoom: '二级',
      boundary: 'no',
      visible: 'show',
      lng: '121.2381',
      lat: '30.0524',
      status: 'normal',
      guarantee: 3.9,
      warning: 3.5,
      devices: [
        { uid: 'D3-1', name: '闸上水位计', sid: 'SID-YY003-01', adopted: 'yes', role: 'main', type: 'level', index: '5分钟' },
        { uid: 'D3-2', name: '闸下流量计', sid: 'SID-YY003-02', adopted: 'yes', role: 'backup', type: 'flow', index: '1小时' },
        { uid: 'D3-3', name: '闸室流速仪', sid: 'SID-YY003-03', adopted: 'yes', role: 'main', type: 'velocity', index: '5分钟' },
      ],
    },
    {
      id: '4',
      code: 'ST-YY-004',
      name: '牟山湖雨量站',
      category: 'mountain-rain',
      basin: '姚西北区',
      town: '牟山镇',
      zoom: '三级',
      boundary: 'yes',
      visible: 'hide',
      lng: '121.0264',
      lat: '30.0642',
      status: 'offline',
      guarantee: 4.0,
      warning: 3.6,
      devices: [
        { uid: 'D4-1', name: '牟山湖雨量计', sid: 'SID-YY004-01', adopted: 'yes', role: 'main', type: 'rain', index: '5分钟' },
        { uid: 'D4-2', name: '牟山湖备用雨量计', sid: 'SID-YY004-02', adopted: 'no', role: 'backup', type: 'rain', index: '1小时' },
      ],
    },
    {
      id: '5',
      code: 'ST-YY-005',
      name: '丈亭闸闸位站',
      category: 'gate-pump',
      basin: '下姚江',
      town: '丈亭镇',
      zoom: '二级',
      boundary: 'no',
      visible: 'show',
      lng: '121.3018',
      lat: '30.0412',
      status: 'offline',
      guarantee: 3.7,
      warning: 3.3,
      devices: [
        { uid: 'D5-1', name: '闸下水位计', sid: 'SID-YY005-01', adopted: 'yes', role: 'main', type: 'level', index: '5分钟' },
        { uid: 'D5-2', name: '闸下流量计', sid: 'SID-YY005-02', adopted: 'yes', role: 'main', type: 'flow', index: '1小时' },
      ],
    },
  ]

  // 供统一数据模块按站点台账生成近一年时序，站点清单仍以本模块为准。
  window.MonitoringBindingsSeed = SEED

  function emptyFilter() {
    return { category: [], pointType: '', keyword: '' }
  }

  function emptyEditor() {
    const devices = [makeDevice(1, 'rain'), makeDevice(2, 'level')]
    return {
      _id: '',
      code: '',
      name: '',
      category: 'river-level',
      categories: ['river-level', 'rain'],
      basin: '',
      town: '梁弄镇',
      sectionKey: '',
      videos: [],
      relatedStations: [],
      relatedStationItems: [],
      zoom: '二级',
      boundary: 'no',
      visible: 'show',
      lng: '121.2000',
      lat: '30.0300',
      mapMode: 'onemap',
      devices: devices,
    }
  }

  const MonitoringBindingsPage = {
    name: 'MonitoringBindingsPage',
    components: {
      AdministrativeSelect: SpatialArchive.AdministrativeSelect,
      StationDetailModal: window.StationDetailModal,
    },
    data() {
      return {
        pointMeta: POINT_META,
        categoryMeta: CATEGORY_META,
        categoryOptions: Object.keys(CATEGORY_META).map((key) => ({ label: CATEGORY_META[key].label, value: key })),
        categoryEditOptions: Object.keys(CATEGORY_META)
          .filter((key) => key !== 'unknown')
          .map((key) => ({ label: CATEGORY_META[key].label, value: key })),
        pointOptions: POINT_ORDER.map((key) => ({ label: POINT_META[key].label, value: key })),
        basinOptions: riverZoneOptions(),
        sectionOptions: sectionOptions(),
        videoOptions: loadVideoCatalog(false).map((cam) => ({
          label: `${cam.name} · ${cam.position}${cam.online ? '' : ' [离线]'}`,
          value: cam.id,
        })),
        zoomOptions: ['一级', '二级', '三级'].map((v) => ({ label: v, value: v })),
        boundaryOptions: [
          { label: '是', value: 'yes' },
          { label: '否', value: 'no' },
        ],
        visibleOptions: [
          { label: '显示', value: 'show' },
          { label: '隐藏', value: 'hide' },
        ],
        adoptedOptions: [
          { label: '待设置', value: 'unknown' },
          { label: '是', value: 'yes' },
          { label: '否', value: 'no' },
        ],
        roleOptions: [
          { label: '待核实', value: 'unknown' },
          { label: '主', value: 'main' },
          { label: '备', value: 'backup' },
        ],
        form: emptyFilter(),
        isMobile: typeof window !== 'undefined' ? window.innerWidth <= 768 : false,
        mockList: applyDemoLinks(window.MonitoringPrepStore
          ? window.MonitoringPrepStore.loadStations(SEED)
          : (window.WaterAssetImport ? window.WaterAssetImport.stations : SEED).map((r) => JSON.parse(JSON.stringify(r)))),
        data: [],
        loading: false,
        pagination: { current: 1, pageSize: 10, total: 0 },
        columns: [
          { title: '站点编码', dataIndex: 'code', width: 130 },
          { title: '站点名称', dataIndex: 'name', minWidth: 190, ellipsis: true, tooltip: true },
          { title: '站点类别', dataIndex: 'category', width: 200, slotName: 'category' },
          { title: '监测指标', dataIndex: 'points', minWidth: 190, slotName: 'points' },
          { title: '关联断面', dataIndex: 'sectionKey', width: 145, slotName: 'section' },
          { title: '所在乡镇', dataIndex: 'town', width: 120, slotName: 'town' },
          { title: '所在河区', dataIndex: 'basin', width: 120, slotName: 'basin' },
          { title: '是否显示', dataIndex: 'visible', width: 100, slotName: 'visible' },
          { title: '是否APP展示', dataIndex: 'appVisible', width: 120, slotName: 'appVisible' },
          { title: '操作', dataIndex: 'operations', width: 140, fixed: 'right', slotName: 'operations' },
        ],
        expandedRowKeys: [],
        deviceColumns: [
          { title: '测项／通道名称', dataIndex: 'name', width: 160, slotName: 'devName' },
          { title: 'SID编码', dataIndex: 'sid', width: 158, slotName: 'devSid' },
          { title: '第二通道', dataIndex: 'isSecondChannel', width: 110, slotName: 'devSecondChannel' },
          { title: '启用状态', dataIndex: 'adopted', width: 112, slotName: 'devAdopted' },
          { title: '主备关系', dataIndex: 'role', width: 96, slotName: 'devRole' },
          { title: '监测项目', dataIndex: 'type', width: 116, slotName: 'devType' },
          { title: '索引值', dataIndex: 'index', width: 126, slotName: 'devIndex' },
        ],
        siteDrawerVisible: false,
        siteDrawerMode: 'edit',
        siteEditor: emptyEditor(),
        saving: false,
        detailVisible: false,
        detailStation: null,
      }
    },
    computed: {
      siteDrawerWidth() {
        return this.isMobile ? '100%' : 980
      },
      siteDrawerTitle() {
        return '编辑测站'
      },
      relatedStationOptions() {
        const selfCode = this.siteEditor && this.siteEditor.code
        return this.mockList
          .filter((r) => !r.deleted && r.code && r.code !== selfCode)
          .map((r) => ({ label: (r.name || r.code) + '（' + r.code + '）', value: r.code }))
      },
      relatedStationItemGroups() {
        const selfCode = this.siteEditor && this.siteEditor.code
        return this.mockList
          .filter((r) => !r.deleted && r.code && r.code !== selfCode && Array.isArray(r.devices) && r.devices.length)
          .map((r) => ({
            code: r.code,
            label: (r.name || r.code) + '（' + r.code + '）',
            items: r.devices.map((d) => {
              const typeLabel = (POINT_META[d.type] && POINT_META[d.type].label) || d.type || '测项'
              const itemId = d.sid || d.uid || d.type
              const devName = d.name || typeLabel
              const stName = r.name || r.code
              const fullDev = devName.indexOf(stName) === 0 ? devName : (stName + ' · ' + devName)
              return {
                value: r.code + '::' + itemId,
                tagLabel: fullDev + '（' + typeLabel + '）',
                optionLabel: devName + '（' + typeLabel + (d.sid ? ' · ' + d.sid : '') + '）',
              }
            }),
          }))
      },
      editorPointTypes() {
        return this.pointTypesOf(this.siteEditor)
      },
      mapPalette() {
        const satellite = this.siteEditor.mapMode === 'satellite'
        return satellite
          ? {
              bg1: '#1b3b2f',
              bg2: '#0d2036',
              terrain: '#2c4a34',
              terrainAlt: '#25402d',
              water: '#2a6f96',
              road: '#c9d6cf',
              road2: '#8fa39a',
              block: '#3b4f42',
            }
          : {
              bg1: '#eaf4e9',
              bg2: '#dfeaf5',
              terrain: '#cfe6c9',
              terrainAlt: '#e3f0d8',
              water: '#9fcfe6',
              road: '#ffffff',
              road2: '#dfe7ee',
              block: '#f4faf3',
            }
      },
      coordText() {
        const lng = Number(this.siteEditor.lng)
        const lat = Number(this.siteEditor.lat)
        if (isNaN(lng) || isNaN(lat) || !this.siteEditor.lng || !this.siteEditor.lat) return '经度 / 纬度 待填写'
        return lng.toFixed(4) + '°E, ' + lat.toFixed(4) + '°N'
      },
      detailPointTypes() {
        return this.detailStation ? this.pointTypesOf(this.detailStation) : []
      },
      detailMainTabs() {
        return [
          { key: 'process', label: '过程数据' },
          { key: 'section', label: '关联断面' },
          { key: 'video', label: '关联视频' },
          { key: 'info', label: '详细信息' },
        ]
      },
      detailSection() {
        return sectionByKey(this.detailStation && this.detailStation.sectionKey)
      },
      detailSectionMeta() {
        const section = this.detailSection
        if (!section) return null
        const water = section.water || {}
        const reach = reachInfoOf(section)
        return {
          key: section.key,
          name: section.name,
          code: section.code,
          reachName: reach.reachName,
          stake: reach.stake,
          warn: Number(water.warn) > 0 ? Number(water.warn) : null,
          ensure: Number(water.ensure) > 0 ? Number(water.ensure) : null,
        }
      },
      // 关联断面后，警戒/保证水位取断面档案，测站自带阈值仅作未关联时的兜底
      detailWarnLevel() {
        const meta = this.detailSectionMeta
        if (meta && meta.warn !== null) return meta.warn
        const legacy = Number(this.detailStation && this.detailStation.warning)
        return legacy > 0 ? legacy : null
      },
      detailEnsureLevel() {
        const meta = this.detailSectionMeta
        if (meta && meta.ensure !== null) return meta.ensure
        const legacy = Number(this.detailStation && this.detailStation.guarantee)
        return legacy > 0 ? legacy : null
      },
      detailLatestLevel() {
        const rows = this.detailFilteredRows
        for (let i = rows.length - 1; i >= 0; i--) {
          if (rows[i].level !== null && rows[i].level !== undefined) return rows[i].level
        }
        return null
      },
      detailRangeMaxLevel() {
        let max = null
        this.detailFilteredRows.forEach((row) => {
          if (row.level === null || row.level === undefined) return
          if (max === null || row.level > max) max = row.level
        })
        return max
      },
      detailVideos() {
        const ids = resolveStationVideoIds(this.detailStation)
        const catalog = loadVideoCatalog(true)
        return ids.map((id) => catalog.find((cam) => cam.id === id)).filter(Boolean)
      },
      activeVideo() {
        const videos = this.detailVideos
        if (!videos.length) return null
        return videos.find((cam) => cam.id === this.activeVideoId) || videos[0]
      },
      videoClock() {
        const dataset = window.HydrologyDataset
        return (dataset ? dataset.TODAY : '2026-11-28') + ' 10:53:44'
      },
      detailInfoItems() {
        const station = this.detailStation
        if (!station) return []
        const categories = this.displayCategories(station).map((type) => this.categoryMeta[type].label).join('、')
        const points = this.pointTypesOf(station).map((type) => this.pointMeta[type].label).join('、')
        const lng = Number(station.lng)
        const lat = Number(station.lat)
        // 关联断面的警戒 / 保证水位优先，未关联断面时回落到站点档案值
        const sectionMeta = this.detailSectionMeta
        const warning = sectionMeta && sectionMeta.warn !== null && sectionMeta.warn !== undefined ? sectionMeta.warn : Number(station.warning)
        const guarantee = sectionMeta && sectionMeta.ensure !== null && sectionMeta.ensure !== undefined ? sectionMeta.ensure : Number(station.guarantee)
        const status = { normal: '正常', offline: '离线', unknown: '未知' }[station.status] || '未知'
        const engRefs = (window.EngineeringArchive && window.EngineeringArchive.engineeringsForStation)
          ? window.EngineeringArchive.engineeringsForStation(station.code)
              .map((e) => {
                const segSuffix = (e.type === 'levee' && Array.isArray(e.segmentNames) && e.segmentNames.length)
                  ? ` · ${e.segmentNames.join(' / ')}`
                  : ''
                return `${e.name}${segSuffix}（${e.roles.join(' / ')}）`
              })
              .join('、')
          : ''
        return [
          { label: '站点编码', value: station.code || '—' },
          { label: '站点名称', value: station.name || '—' },
          { label: '站点类别', value: categories || '—' },
          { label: '监测指标', value: points || '未关联' },
          { label: '所在流域', value: station.basin || '—' },
          { label: '所在乡镇', value: station.town || '—' },
          { label: '经纬度', value: lng && lat ? lng.toFixed(4) + '°E, ' + lat.toFixed(4) + '°N' : '—' },
          { label: '关联断面', value: sectionMeta ? sectionMeta.name + '（' + sectionMeta.code + '）' : '未关联' },
          { label: '关联水利工程', value: engRefs || '未关联' },
          { label: '警戒水位', value: warning > 0 ? Number(warning).toFixed(2) + ' m' : '—' },
          { label: '保证水位', value: guarantee > 0 ? Number(guarantee).toFixed(2) + ' m' : '—' },
          { label: '历史最高水位', value: Number(station.historyMaxLevel) > 0 ? Number(station.historyMaxLevel).toFixed(2) + ' m' : '—' },
          { label: '设备数量', value: (station.devices || []).length + ' 台' },
          { label: '设备状态', value: status },
          { label: '展示设置', value: (station.visible === 'hide' ? '隐藏' : '显示') + ' / ' + (station.appVisible === false ? 'APP 不展示' : 'APP 展示') },
          { label: '关联视频', value: (station.videos || []).length ? station.videos.length + ' 路' : '未关联' },
          {
            label: '关联测站测项',
            value: (Array.isArray(station.relatedStationItems) && station.relatedStationItems.length)
              ? station.relatedStationItems
                  .map((token) => {
                    const parts = String(token || '').split('::')
                    const stCode = parts[0] || ''
                    const itemId = parts[1] || ''
                    const hit = this.mockList.find((r) => r.code === stCode)
                    const dev = hit && Array.isArray(hit.devices)
                      ? hit.devices.find((d) => (d.sid || d.uid || d.type) === itemId)
                      : null
                    if (hit && dev) {
                      const typeLabel = (POINT_META[dev.type] && POINT_META[dev.type].label) || dev.type || '测项'
                      const stName = hit.name || hit.code
                      const devName = dev.name || typeLabel
                      const fullDev = devName.indexOf(stName) === 0 ? devName : (stName + ' · ' + devName)
                      return fullDev + '（' + typeLabel + '）'
                    }
                    return token
                  })
                  .join('、')
              : ((station.relatedStations || []).length
                ? station.relatedStations
                    .map((code) => {
                      const hit = this.mockList.find((r) => r.code === code)
                      return hit ? hit.name + '（' + hit.code + '）' : code
                    })
                    .join('、')
                : '未关联'),
          },
        ]
      },
      // 断面示意：左右堤顶、河底与各水位线按断面档案数值绘制
      sectionView() {
        const meta = this.detailSectionMeta
        if (!meta) return null
        const geom = sectionGeometry(this.detailSection)
        if (geom.bed === null || geom.leftBank === null || geom.rightBank === null) return null
        const latest = this.detailLatestLevel
        const rangeMax = this.detailRangeMaxLevel
        const values = [geom.bed, geom.leftBank, geom.rightBank, meta.warn, meta.ensure, latest, rangeMax]
          .filter((value) => typeof value === 'number' && isFinite(value))
        const min = Math.min.apply(null, values) - 0.2
        const max = Math.max.apply(null, values) + 0.2
        const span = max - min || 1
        const top = 64
        const bottom = 250
        const leftTop = 88
        const rightTop = 632
        const leftBed = 286
        const rightBed = 434
        const yFor = (value) => round(top + ((max - value) / span) * (bottom - top), 1)
        const leftY = yFor(geom.leftBank)
        const rightY = yFor(geom.rightBank)
        const bedY = yFor(geom.bed)
        const clampY = (y) => Math.min(bedY, Math.max(Math.max(leftY, rightY), y))
        const xLeftAt = (y) => round(leftTop + (leftBed - leftTop) * (leftY === bedY ? 0 : (y - leftY) / (bedY - leftY)), 1)
        const xRightAt = (y) => round(rightTop - (rightTop - rightBed) * (rightY === bedY ? 0 : (y - rightY) / (bedY - rightY)), 1)
        const levelLine = (value, key) => {
          if (typeof value !== 'number' || !isFinite(value)) return null
          const y = clampY(yFor(value))
          return {
            key: key,
            y: round(y, 1),
            x1: xLeftAt(y),
            x2: xRightAt(y),
            label: value.toFixed(2),
          }
        }
        const waterY = latest === null ? null : round(clampY(yFor(latest)), 1)
        const status = latest === null ? '' : (meta.ensure !== null && latest >= meta.ensure ? '超保证' : meta.warn !== null && latest >= meta.warn ? '超警戒' : '正常')
        return {
          leftY: round(leftY, 1),
          rightY: round(rightY, 1),
          bedY: round(bedY, 1),
          leftTop: leftTop,
          rightTop: rightTop,
          leftBed: leftBed,
          rightBed: rightBed,
          leftText: geom.leftBank.toFixed(2),
          rightText: geom.rightBank.toFixed(2),
          bedText: geom.bed.toFixed(2),
          warn: levelLine(meta.warn, 'warn'),
          ensure: levelLine(meta.ensure, 'ensure'),
          rangeMax: levelLine(rangeMax, 'max'),
          waterY: waterY,
          waterLeft: waterY === null ? null : xLeftAt(waterY),
          waterRight: waterY === null ? null : xRightAt(waterY),
          latestText: latest === null ? '' : latest.toFixed(2),
          status: status,
        }
      },
      detailAllRows() {
        if (!this.detailStation) return []
        const range = this.detailRange
        const bounds = detailBounds()
        const from = range && range[0] ? range[0] : bounds.from
        const to = range && range[1] ? range[1] : bounds.to
        const spanDays = Math.round((parseDateKey(to) - parseDateKey(from)) / 86400000) + 1
        const step = spanDays <= 3 ? 15 : spanDays <= 40 ? 60 : 1440
        return buildDetailSeries(this.detailStation, from, to, step)
      },
      detailFilteredRows() {
        const rows = this.detailAllRows
        const range = this.detailRange
        if (!rows.length) return []
        if (!range || range.length !== 2 || !range[0] || !range[1]) return rows
        const from = parseDateKey(range[0]).getTime()
        const to = parseDateKey(range[1]).getTime() + 24 * 60 * 60 * 1000 - 1
        return rows.filter((row) => row.ts >= from && row.ts <= to)
      },
      detailTypeTabs() {
        const types = this.detailPointTypes
        const tabs = [{ key: 'all', label: '全部' }]
        if (types.indexOf('rain') !== -1) tabs.push({ key: 'rain', label: '雨量' })
        if (types.indexOf('flow') !== -1) tabs.push({ key: 'flow', label: '流量' })
        if (types.indexOf('level') !== -1) tabs.push({ key: 'level', label: '水位' })
        if (types.indexOf('velocity') !== -1) tabs.push({ key: 'velocity', label: '流速' })
        return tabs
      },
      detailShowRain() {
        return this.detailPointTypes.indexOf('rain') !== -1 &&
          (this.detailTypeTab === 'all' || this.detailTypeTab === 'rain')
      },
      detailShowLevel() {
        return this.detailPointTypes.indexOf('level') !== -1 &&
          (this.detailTypeTab === 'all' || this.detailTypeTab === 'level')
      },
      detailShowFlow() {
        return this.detailPointTypes.indexOf('flow') !== -1 &&
          (this.detailTypeTab === 'all' || this.detailTypeTab === 'flow')
      },
      detailShowVelocity() {
        return this.detailPointTypes.indexOf('velocity') !== -1 && this.detailTypeTab === 'velocity'
      },
      detailBins() {
        const rows = this.detailFilteredRows
        const intervalMs = Number(this.detailInterval) * 60000
        const bucketMap = {}
        const order = []
        rows.forEach((row) => {
          const key = Math.floor(row.ts / intervalMs) * intervalMs
          if (!bucketMap[key]) {
            bucketMap[key] = { ts: key, rain: null, level: null, flow: null, velocity: null }
            order.push(key)
          }
          const bin = bucketMap[key]
          if (row.rain !== null) bin.rain = round((bin.rain || 0) + row.rain, 1)
          if (row.level !== null) bin.level = row.level
          if (row.flow !== null) bin.flow = row.flow
          if (row.velocity !== null) bin.velocity = row.velocity
        })
        order.sort((a, b) => a - b)
        let cum = 0
        return order.map((key) => {
          const bin = bucketMap[key]
          if (bin.rain !== null) cum = round(cum + bin.rain, 1)
          bin.cum = cum
          return bin
        })
      },
      detailLegend() {
        const list = []
        if (this.detailShowRain) {
          list.push({ key: 'rain', label: '实时雨量', shape: 'bar', color: 'rain' })
          list.push({ key: 'cum', label: '累计雨量', shape: 'line', color: 'cum' })
        }
        if (this.detailShowLevel) {
          list.push({ key: 'level', label: '实时水位', shape: 'line', color: 'level' })
          list.push({ key: 'warning', label: '警戒水位', shape: 'dash', color: 'warning' })
          if (this.detailEnsureLevel !== null) list.push({ key: 'ensure', label: '保证水位', shape: 'dash', color: 'ensure' })
        }
        if (this.detailShowFlow) {
          list.push({ key: 'flow', label: '实时流量', shape: 'line', color: 'flow' })
          list.push({ key: 'flowWarning', label: '警戒流量', shape: 'dash', color: 'flowWarning' })
        }
        if (this.detailShowVelocity) {
          list.push({ key: 'velocity', label: '实时流速', shape: 'line', color: 'velocity' })
        }
        return list
      },
      detailStatItems() {
        const rows = this.detailFilteredRows
        if (!rows.length) return []
        const items = []
        if (this.detailShowRain) {
          const totalRain = rows.reduce((sum, row) => sum + (row.rain || 0), 0)
          items.push({ key: 'rain', label: '时间范围累计雨量', value: totalRain.toFixed(1) + 'mm' })
        }
        if (this.detailShowLevel) {
          let maxRow = null
          let lastRow = null
          rows.forEach((row) => {
            if (row.level === null) return
            lastRow = row
            if (!maxRow || row.level > maxRow.level) maxRow = row
          })
          if (maxRow) {
            items.push({
              key: 'levelMax',
              label: '时间范围最高水位',
              value: maxRow.level.toFixed(2) + 'm',
              extra: '（' + fmtCnTime(maxRow.ts) + '）',
            })
          }
          if (lastRow) items.push({ key: 'levelLast', label: '最新水位', value: lastRow.level.toFixed(2) + 'm' })
        }
        if (this.detailShowFlow) {
          let maxRow = null
          let lastRow = null
          rows.forEach((row) => {
            if (row.flow === null) return
            lastRow = row
            if (!maxRow || row.flow > maxRow.flow) maxRow = row
          })
          if (maxRow) {
            items.push({
              key: 'flowMax',
              label: '时间范围最高流量',
              value: maxRow.flow.toFixed(1) + 'm³/s',
            })
          }
          if (lastRow) items.push({ key: 'flowLast', label: '最新流量', value: lastRow.flow.toFixed(1) + 'm³/s' })
        }
        if (this.detailShowVelocity) {
          let maxRow = null
          let lastRow = null
          rows.forEach((row) => {
            if (row.velocity === null) return
            lastRow = row
            if (!maxRow || row.velocity > maxRow.velocity) maxRow = row
          })
          if (maxRow) {
            items.push({
              key: 'velocityMax',
              label: '时间范围最大流速',
              value: maxRow.velocity.toFixed(2) + 'm/s',
              extra: '（' + fmtCnTime(maxRow.ts) + '）',
            })
          }
          if (lastRow) items.push({ key: 'velocityLast', label: '最新流速', value: lastRow.velocity.toFixed(2) + 'm/s' })
        }
        return items
      },
      detailTableColumns() {
        const columns = [{ title: '时间', dataIndex: 'time', width: 150 }]
        if (this.detailShowRain) {
          columns.push({ title: '雨量(mm)', dataIndex: 'rainText', width: 120, align: 'right' })
          columns.push({ title: '累计雨量(mm)', dataIndex: 'cumText', width: 140, align: 'right' })
        }
        if (this.detailShowLevel) columns.push({ title: '水位(m)', dataIndex: 'levelText', width: 120, align: 'right' })
        if (this.detailShowFlow) columns.push({ title: '流量(m³/s)', dataIndex: 'flowText', width: 140, align: 'right' })
        if (this.detailShowVelocity) columns.push({ title: '流速(m/s)', dataIndex: 'velocityText', width: 120, align: 'right' })
        return columns
      },
      detailTableRows() {
        let cum = 0
        return this.detailFilteredRows.map((row) => {
          const item = { time: row.time }
          if (this.detailShowRain) {
            if (row.rain !== null) cum = round(cum + row.rain, 1)
            item.rainText = fmtNum(row.rain, 1)
            item.cumText = cum.toFixed(1)
          }
          if (this.detailShowLevel) item.levelText = fmtNum(row.level, 2)
          if (this.detailShowFlow) item.flowText = fmtNum(row.flow, 1)
          if (this.detailShowVelocity) item.velocityText = fmtNum(row.velocity, 2)
          return item
        })
      },
      detailTableData() {
        const start = (this.detailPage - 1) * this.detailPageSize
        return this.detailTableRows.slice(start, start + this.detailPageSize)
      },
      detailTableTotal() {
        return this.detailTableRows.length
      },
    },
    mounted() {
      this._onResize = () => {
        this.isMobile = window.innerWidth <= 768
        this.syncMonitorViewWidth()
      }
      window.addEventListener('resize', this._onResize)
      let presetCode = ''
      try {
        presetCode = (new URLSearchParams(window.location.search).get('code') || '').trim()
      } catch (_) {
        presetCode = ''
      }
      if (presetCode) {
        this.form.keyword = presetCode
        this.fetchData(1, this.pagination.pageSize)
        const hit = this.mockList.find((r) => !r.deleted && String(r.code) === presetCode)
        if (hit) {
          this.$nextTick(() => this.openDetail(hit))
        }
      } else {
        this.fetchData(1, this.pagination.pageSize)
      }
    },
    beforeUnmount() {
      if (this._onResize) window.removeEventListener('resize', this._onResize)
    },
    methods: {
      chartTimeLabel(ts) {
        const date = new Date(ts)
        return pad2(date.getMonth() + 1) + '-' + pad2(date.getDate()) + ' ' + pad2(date.getHours()) + ':' + pad2(date.getMinutes())
      },
      ensureProcessChart(key, refName, height) {
        const G2Ref = window.G2
        const el = this.$refs[refName]
        if (!G2Ref || !el) return null
        if (!this._processCharts[key]) {
          this._processCharts[key] = new G2Ref.Chart({ container: el, autoFit: true, height: height })
        }
        return this._processCharts[key]
      },
      processChartData() {
        return this.detailBins.map((bin) => ({
          time: this.chartTimeLabel(bin.ts),
          rain: bin.rain === null ? 0 : bin.rain,
          cum: bin.cum,
          level: bin.level,
          flow: bin.flow,
          velocity: bin.velocity,
        }))
      },
      renderProcessCharts() {
        if (!this.detailVisible || this.detailMainTab !== 'process' || this.detailView !== 'chart') return
        if (!this.detailBins.length || !window.G2) return
        const data = this.processChartData()
        if (this.detailShowRain) this.drawRainChart(data)
        if (this.detailShowLevel) {
          this.drawMeasureChart('level', 'chartLevel', data, 'level', {
            title: '水位(m)', color: '#2f7fd8', tooltip: '水位(m)',
            warning: this.detailWarnLevel, warnColor: '#f7ba1e', warnLabel: '警戒水位',
            ensure: this.detailEnsureLevel, ensureColor: '#f53f3f',
          })
        }
        if (this.detailShowFlow) {
          this.drawMeasureChart('flow', 'chartFlow', data, 'flow', {
            title: '流量(m³/s)', color: '#13a8a8', tooltip: '流量(m³/s)',
            warning: 50, warnColor: '#f7ba1e', warnLabel: '警戒流量', zero: true,
          })
        }
        if (this.detailShowVelocity) {
          this.drawMeasureChart('velocity', 'chartVelocity', data, 'velocity', {
            title: '流速(m/s)', color: '#23c343', tooltip: '流速(m/s)',
            warning: null, zero: true,
          })
        }
      },
      // x 轴标签按数据量抽稀，避免长区间标签堆叠
      chartXAxis(data) {
        const step = Math.max(1, Math.ceil(data.length / 7))
        return {
          title: false,
          labelAutoRotate: false,
          labelAutoHide: false,
          labelFontSize: 11,
          labelFormatter: (value, index) => (index % step === 0 ? value : ''),
        }
      },
      // 雨量柱 + 累计雨量折线（右轴）
      drawRainChart(data) {
        const chart = this.ensureProcessChart('rain', 'chartRain', 170)
        if (!chart) return
        const xAxis = this.chartXAxis(data)
        chart.options({
          type: 'view',
          autoFit: true,
          data: data,
          children: [
            {
              type: 'interval',
              encode: { x: 'time', y: 'rain' },
              scale: { x: { type: 'band', padding: 0.2 }, y: { domainMin: 0, nice: true } },
              axis: { x: xAxis, y: { title: false } },
              style: { fill: '#8b7cf6', radiusTopLeft: 1, radiusTopRight: 1 },
              legend: false,
              tooltip: { title: 'time', items: [{ channel: 'y', name: '时段雨量(mm)' }] },
            },
            {
              type: 'line',
              encode: { x: 'time', y: 'cum' },
              scale: { y: { independent: true, domainMin: 0, nice: true } },
              axis: { x: xAxis, y: { title: false, position: 'right' } },
              style: { stroke: '#f2a33c', lineWidth: 2 },
              legend: false,
              tooltip: { title: 'time', items: [{ channel: 'y', name: '累计雨量(mm)' }] },
            },
          ],
          legend: false,
          animate: false,
        })
        chart.render().catch(function () {})
      },
      // 水位 / 流量 / 流速单指标折线，可叠加警戒线
      drawMeasureChart(key, refName, data, field, config) {
        const chart = this.ensureProcessChart(key, refName, 180)
        if (!chart) return
        const values = data
          .map((item) => item[field])
          .filter((value) => value !== null && value !== undefined && Number.isFinite(Number(value)))
          .map(Number)
        if (!values.length) return
        const warn = config.warning === null || config.warning === undefined ? null : Number(config.warning)
        const ensure = config.ensure === null || config.ensure === undefined ? null : Number(config.ensure)
        const extra = []
        if (warn !== null) extra.push(warn)
        if (ensure !== null) extra.push(ensure)
        const domain = [
          config.zero ? 0 : Math.min.apply(null, values.concat(extra)) - 0.1,
          Math.max.apply(null, values.concat(extra)) + 0.1,
        ]
        const xAxis = this.chartXAxis(data)
        chart.options({
          type: 'view',
          autoFit: true,
          data: data,
          scale: { x: { type: 'band', padding: 0.2 }, y: { domain: domain } },
          children: [
            {
              type: 'line',
              encode: { x: 'time', y: field },
              axis: { x: xAxis, y: { title: false } },
              style: { stroke: config.color, lineWidth: 2 },
              legend: false,
              tooltip: { title: 'time', items: [{ channel: 'y', name: config.tooltip }] },
            },
            warn === null ? null : {
              type: 'lineY',
              data: [{ value: warn }],
              encode: { y: 'value' },
              style: { stroke: config.warnColor, lineDash: [6, 4], lineWidth: 1 },
              legend: false,
            },
            ensure === null ? null : {
              type: 'lineY',
              data: [{ value: ensure }],
              encode: { y: 'value' },
              style: { stroke: config.ensureColor, lineDash: [3, 3], lineWidth: 1 },
              legend: false,
            },
          ].filter(Boolean),
          legend: false,
          animate: false,
        })
        chart.render().catch(function () {})
      },
      destroyProcessCharts() {
        const charts = this._processCharts || {}
        Object.keys(charts).forEach((key) => {
          if (charts[key]) charts[key].destroy()
        })
        this._processCharts = {}
      },
      pointTypesOf(record) {
        return pointTypesOfRecord(record)
      },
      sectionNameOf(record) {
        const sec = sectionByKey(record && record.sectionKey)
        return sec ? sec.name : ''
      },
      displayCategories(record) {
        if (!record) return []
        if (Array.isArray(record.categories)) return normalizeCategoryList(record.categories)
        const dataset = window.HydrologyDataset
        if (dataset && dataset.sites && dataset.sites.typesOf) return dataset.sites.typesOf(record)
        return record.category && record.category !== 'unknown' ? [record.category] : []
      },
      detailBinTitle(bin) {
        const parts = [fmtCnTime(bin.ts)]
        if (this.detailShowRain) {
          if (bin.rain !== null) parts.push('雨量 ' + bin.rain.toFixed(1) + 'mm')
          parts.push('累计降雨 ' + bin.cum.toFixed(1) + 'mm')
        }
        if (this.detailShowLevel && bin.level !== null) {
          const warning = this.detailWarnLevel === null ? 3.8 : this.detailWarnLevel
          parts.push('实时水位 ' + bin.level.toFixed(2) + 'm')
          parts.push('警戒水位 ' + warning.toFixed(2) + 'm')
        }
        if (this.detailShowFlow && bin.flow !== null) {
          parts.push('实时流量 ' + bin.flow.toFixed(1) + 'm³/s')
          parts.push('警戒流量 ' + DETAIL_FLOW_WARNING.toFixed(1) + 'm³/s')
        }
        if (this.detailShowVelocity && bin.velocity !== null) {
          parts.push('实时流速 ' + bin.velocity.toFixed(2) + 'm/s')
        }
        return parts.join(' · ')
      },
      filterRows() {
        const f = this.form
        return this.mockList.filter((r) => {
          if (r.deleted) return false
          const picked = Array.isArray(f.category) ? f.category : (f.category ? [f.category] : [])
          if (picked.length) {
            const categories = this.displayCategories(r)
            const matched = picked.some((type) => (type === 'unknown' ? !categories.length : categories.indexOf(type) !== -1))
            if (!matched) return false
          }
          if (f.pointType && this.pointTypesOf(r).indexOf(f.pointType) === -1) return false
          const kw = String(f.keyword || '').trim()
          if (kw && r.code.indexOf(kw) === -1 && r.name.indexOf(kw) === -1) return false
          return true
        })
      },
      fetchData(page, pageSize) {
        this.loading = true
        setTimeout(() => {
          const list = this.filterRows()
          const size = pageSize || this.pagination.pageSize
          const start = (page - 1) * size
          this.data = list.slice(start, start + size)
          this.pagination = { current: page, pageSize: size, total: list.length }
          this.loading = false
          this.$nextTick(() => this.syncMonitorViewWidth())
        }, 160)
      },
      onSearch() {
        this.expandedRowKeys = []
        this.fetchData(1, this.pagination.pageSize)
      },
      onReset() {
        this.form = emptyFilter()
        this.expandedRowKeys = []
        this.fetchData(1, this.pagination.pageSize)
      },
      onExpandedChange(keys) {
        this.expandedRowKeys = keys || []
        this.$nextTick(() => this.syncMonitorViewWidth())
      },
      syncMonitorViewWidth() {
        const content = this.$el && this.$el.querySelector('.mon-station-table .arco-table-content')
        if (!content) return
        content.style.setProperty('--mon-view-width', content.clientWidth + 'px')
      },
      onPageChange(page) {
        this.fetchData(page, this.pagination.pageSize)
      },
      onPageSizeChange(pageSize) {
        this.fetchData(1, pageSize)
      },
      onRefreshTable() {
        this.fetchData(this.pagination.current, this.pagination.pageSize)
        ArcoVue.Message.success('已刷新')
      },
      // 列表内直接切换展示开关，切换即写入本地存储
      onToggleVisible(record, value) {
        record.visible = value ? 'show' : 'hide'
        this.persistStationRows(record)
      },
      onToggleAppVisible(record, value) {
        record.appVisible = value !== false
        this.persistStationRows(record)
      },
      persistStationRows(record) {
        record.localEdited = true
        if (window.MonitoringPrepStore) window.MonitoringPrepStore.saveStations(this.mockList)
      },
      openCreateSite() {
        this.siteDrawerMode = 'create'
        this.siteEditor = emptyEditor()
        this.siteEditor.code = 'ST-YY-' + ('00' + (this.mockList.length + 1)).slice(-3)
        this.siteEditor.name = ''
        this.siteDrawerVisible = true
      },
      openEditSite(record) {
        this.siteDrawerMode = 'edit'
        this.videoOptions = loadVideoCatalog(false).map((cam) => ({
          label: `${cam.name} · ${cam.position}${cam.online ? '' : ' [离线]'}`,
          value: cam.id,
        }))
        const editor = JSON.parse(JSON.stringify(record))
        editor._id = record.id
        editor.mapMode = 'onemap'
        editor.localEdited = true
        editor.videos = resolveStationVideoIds(record)
        editor.devices = (editor.devices || []).map((d) => ({ ...d }))
        const activePoints = pointTypesOfRecord(editor)
        const baseCategories = Array.isArray(record.categories) ? record.categories : this.displayCategories(record)
        editor.categories = syncCategoriesByPoints(baseCategories, activePoints, 'add-only')
        editor.category = editor.categories[0] || 'unknown'
        editor.relatedStations = Array.isArray(record.relatedStations) ? record.relatedStations.slice() : []
        editor.relatedStationItems = Array.isArray(record.relatedStationItems) ? record.relatedStationItems.slice() : []
        this.siteEditor = editor
        this.siteDrawerVisible = true
      },
      onToggleDeviceAdopted(record, enabled) {
        record.adopted = enabled ? 'yes' : 'no'
        this.siteEditor.localEdited = true
      },
      closeSiteDrawer() {
        this.siteDrawerVisible = false
      },
      addDevice() {
        const seq = this.siteEditor.devices.length + 1
        this.siteEditor.devices.push(makeDevice(seq, 'level'))
      },
      removeDevice(index) {
        this.siteEditor.devices.splice(index, 1)
      },
      onDeviceTypeChange(record, value) {
        record.index = INDEX_OPTIONS[value][0]
      },
      indexOptions(record) {
        return (INDEX_OPTIONS[record.type] || INDEX_OPTIONS.level).map((v) => ({ label: v, value: v }))
      },
      onSaveSite() {
        const e = this.siteEditor
        if (!String(e.name || '').trim()) {
          ArcoVue.Message.warning('请填写站点名称')
          return
        }
        if (!String(e.code || '').trim()) {
          ArcoVue.Message.warning('请填写站点编码')
          return
        }
        const duplicated = this.mockList.some((r) => r.code === e.code && r.id !== e._id)
        if (duplicated) {
          ArcoVue.Message.warning('站点编码已存在，请保持全平台唯一')
          return
        }
        this.saving = true
        setTimeout(() => {
          const devices = e.devices.map((d) => ({ ...d }))
          const relatedStationItems = Array.isArray(e.relatedStationItems)
            ? e.relatedStationItems.filter((token) => token && String(token).split('::')[0] !== e.code)
            : []
          const derivedStations = []
          relatedStationItems.forEach((token) => {
            const stCode = String(token).split('::')[0]
            if (stCode && stCode !== e.code && derivedStations.indexOf(stCode) === -1) {
              derivedStations.push(stCode)
            }
          })
          const nextVideos = (e.videos || []).slice()
          if (window.VideoStore && typeof window.VideoStore.syncObjectCameras === 'function' && e.code) {
            window.VideoStore.syncObjectCameras('station', String(e.code), e.name, nextVideos)
          }
          const target = this.mockList.find((r) => r.id === e._id)
          if (target) {
            target.basin = e.basin
            target.sectionKey = e.sectionKey || ''
            target.videos = nextVideos
            target.videoStoreSynced = true
            target.relatedStationItems = relatedStationItems
            target.relatedStations = derivedStations
            target.zoom = e.zoom
            target.boundary = e.boundary
            target.visible = e.visible
            target.appVisible = e.appVisible !== false
            target.devices = devices
            target.localEdited = true
          }
          ArcoVue.Message.success('测站已保存')
          if (window.SpatialArchive && typeof window.SpatialArchive.syncStationSectionBinding === 'function') {
            const pointText = this.pointTypesOf({ devices }).map((t) => (POINT_META[t] ? POINT_META[t].label : t)).join('、') || '水位'
            window.SpatialArchive.syncStationSectionBinding({ code: e.code, name: e.name, pointText }, e.sectionKey || '')
          }
          if (window.MonitoringPrepStore) window.MonitoringPrepStore.saveStations(this.mockList)
          this.saving = false
          this.siteDrawerVisible = false
          this.fetchData(1, this.pagination.pageSize)
        }, 220)
      },
      openDetail(record) {
        this.detailStation = record
        this.detailVisible = true
      },
      closeDetail() {
        this.detailVisible = false
        this.detailStation = null
      },
      deviceState(device, station) {
        if (!device) return { label: '未知', color: 'gray' }
        if (device.adopted === 'no') return { label: '未启用', color: 'gray' }
        if (station && station.status === 'offline') return { label: '离线', color: 'gray' }
        return { label: '正常', color: 'green' }
      },
      latestText(record, type) {
        const dataset = window.HydrologyDataset
        if (!dataset || !dataset.sites) return '—'
        const hourly = dataset.sites.hourly(record.code, type, dataset.TODAY)
        if (!hourly) return '—'
        const value = hourly[hourly.length - 1]
        if (value === null || value === undefined) return '—'
        const unit = (POINT_META[type] && POINT_META[type].unit) || ''
        return Number(value).toFixed(type === 'rain' ? 1 : 2) + unit
      },
      latestTimeText() {
        const dataset = window.HydrologyDataset
        return (dataset ? dataset.TODAY : '2026-11-28') + ' 23:00'
      },
      // 详情内跳到空间关系断面详情，按站内关联断面定位
      openSectionArchive() {
        const meta = this.detailSectionMeta
        if (!meta) return
        window.open('./control-section-archives.html?panel=detail&id=' + encodeURIComponent(meta.key), '_blank')
      },
      // 详情空态直接进入测站编辑，补充关联断面或视频
      openStationEditorFromDetail() {
        const station = this.detailStation
        this.detailVisible = false
        this.detailStation = null
        if (station) this.openEditSite(station)
      },
      deleteSite(record) {
        ArcoVue.Modal.confirm({
          title: '删除测站',
          content: '确定删除「' + record.name + '」？该站点的测点绑定与展示配置将一并移除。',
          okText: '删除',
          cancelText: '取消',
          okButtonProps: { status: 'danger' },
          onOk: () => {
            // 保留删除标记覆盖导入台账，避免刷新后重新合并回来
            record.deleted = true
            if (window.MonitoringPrepStore) window.MonitoringPrepStore.saveStations(this.mockList)
            this.expandedRowKeys = this.expandedRowKeys.filter((item) => item !== record.id)
            const total = this.filterRows().length
            const maxPage = Math.max(1, Math.ceil(total / this.pagination.pageSize))
            this.fetchData(Math.min(this.pagination.current, maxPage), this.pagination.pageSize)
            ArcoVue.Message.success('测站已删除')
          },
        })
      },
      setDetailRangeAll() {
        const bounds = detailBounds()
        this.detailRange = [bounds.from, bounds.to]
      },
      shiftDetailRange(days) {
        const bounds = detailBounds()
        const from = parseDateKey(this.detailRange[0])
        const to = parseDateKey(this.detailRange[1])
        from.setDate(from.getDate() + days)
        to.setDate(to.getDate() + days)
        if (to.getTime() < parseDateKey(bounds.from).getTime() || from.getTime() > parseDateKey(bounds.to).getTime()) return
        this.detailRange = [dateKey(from), dateKey(to)]
      },
      onDetailPageChange(page) {
        this.detailPage = page
      },
    },
    template: `
      <div class="list-search-table-page mon-page">
        <a-card class="general-card pro-page-card">
          <a-row class="pro-search-panel pro-search-panel--single">
            <a-col :flex="isMobile ? '100%' : 1">
              <a-form
                class="pro-search-form"
                :model="form"
                :layout="isMobile ? 'vertical' : 'horizontal'"
                :label-col-props="isMobile ? undefined : { flex: '6em' }"
                :wrapper-col-props="isMobile ? undefined : { flex: 1 }"
                label-align="left"
              >
                <a-row :gutter="16">
                  <a-col :xs="24" :sm="isMobile ? 24 : 12" :md="8">
                    <a-form-item field="category" label="站点类别">
                      <a-select v-model="form.category" :options="categoryOptions" placeholder="全部" multiple :max-tag-count="1" allow-search allow-clear />
                    </a-form-item>
                  </a-col>
                  <a-col :xs="24" :sm="isMobile ? 24 : 12" :md="8">
                    <a-form-item field="pointType" label="监测指标">
                      <a-select v-model="form.pointType" :options="pointOptions" placeholder="全部" allow-clear />
                    </a-form-item>
                  </a-col>
                  <a-col :xs="24" :sm="isMobile ? 24 : 12" :md="8">
                    <a-form-item field="keyword" label="关键词">
                      <a-input v-model="form.keyword" placeholder="站点编码 / 名称" allow-clear @press-enter="onSearch" />
                    </a-form-item>
                  </a-col>
                </a-row>
              </a-form>
            </a-col>
            <a-col :flex="isMobile ? '100%' : 'none'" class="pro-search-actions is-collapsed" :class="{ 'is-mobile': isMobile }">
              <a-button type="primary" @click="onSearch">
                <template #icon><icon-search /></template>查询
              </a-button>
              <a-button @click="onReset">
                <template #icon><icon-refresh /></template>重置
              </a-button>
            </a-col>
          </a-row>
        </a-card>

        <a-card class="general-card">
          <div class="pro-toolbar">
            <div class="pro-toolbar-main">
              <h2 class="pro-menu-title">水雨情测站</h2>
            </div>
            <div class="pro-toolbar-right">
              <a-tooltip content="刷新">
                <a-button class="pro-toolbar-icon-btn" @click="onRefreshTable">
                  <template #icon><icon-refresh /></template>
                </a-button>
              </a-tooltip>
            </div>
          </div>
          <a-table
            class="mon-station-table"
            :columns="columns"
            :data="data"
            :loading="loading"
            :bordered="false"
            :pagination="false"
            :scroll="{ x: 1620 }"
            :expandable="{ width: 48 }"
            :expanded-keys="expandedRowKeys"
            row-key="id"
            @expanded-change="onExpandedChange"
          >
            <template #category="{ record }">
              <span v-if="displayCategories(record).length" class="mon-point-tags">
                <a-tag
                  v-for="type in displayCategories(record)"
                  :key="type"
                  :color="categoryMeta[type].color"
                  size="small"
                >{{ categoryMeta[type].label }}</a-tag>
              </span>
              <span v-else class="mon-point-empty">{{ categoryMeta.unknown.label }}</span>
            </template>
            <template #points="{ record }">
              <span v-if="pointTypesOf(record).length" class="mon-point-tags">
                <a-tag
                  v-for="type in pointTypesOf(record)"
                  :key="type"
                  :color="pointMeta[type].color"
                  size="small"
                >{{ pointMeta[type].label }}</a-tag>
              </span>
              <span v-else class="mon-point-empty">未关联</span>
            </template>
            <template #section="{ record }">
              <a-tag v-if="sectionNameOf(record)" color="arcoblue" size="small">{{ sectionNameOf(record) }}</a-tag>
              <span v-else class="mon-point-empty">—</span>
            </template>
            <template #town="{ record }">{{ record.town || '—' }}</template>
            <template #basin="{ record }">{{ record.basin || '—' }}</template>
            <template #visible="{ record }">
              <a-switch
                :model-value="record.visible !== 'hide'"
                size="small"
                @change="(value) => onToggleVisible(record, value)"
              />
            </template>
            <template #appVisible="{ record }">
              <a-switch
                :model-value="record.appVisible !== false"
                size="small"
                @change="(value) => onToggleAppVisible(record, value)"
              />
            </template>
            <template #operations="{ record }">
              <a-space class="pro-table-ops" :size="4">
                <a-button type="text" size="small" @click.stop="openEditSite(record)"><template #icon><icon-edit /></template>编辑</a-button>
                <a-button type="text" size="small" @click.stop="openDetail(record)"><template #icon><icon-eye /></template>详情</a-button>
              </a-space>
            </template>
            <template #expand-row="{ record }">
              <div class="mon-monitor-panel" @click.stop>
                <div class="mon-expand-head">
                  <span class="mon-expand-title">监测项（{{ (record.devices || []).length }} 个）</span>
                </div>
                <div v-if="record.devices && record.devices.length" class="mon-expand-scroll">
                  <table class="mon-expand-table">
                    <thead>
                      <tr>
                        <th>测点名称</th>
                        <th>SID 编码</th>
                        <th>采用设备</th>
                        <th>监测项目</th>
                        <th>最新测值</th>
                        <th>更新时间</th>
                        <th>操作</th>
                      </tr>
                    </thead>
                    <tbody>
                      <tr v-for="device in record.devices" :key="device.uid || device.type">
                        <td>{{ device.name || '—' }}</td>
                        <td>{{ device.sid || '—' }}</td>
                        <td>
                          <a-switch :model-value="device.adopted !== 'no'" size="small" disabled />
                        </td>
                        <td>
                          <a-tag :color="pointMeta[device.type] ? pointMeta[device.type].color : 'gray'" size="small">
                            {{ pointMeta[device.type] ? pointMeta[device.type].label : device.type }}
                          </a-tag>
                        </td>
                        <td class="mon-expand-value">{{ latestText(record, device.type) }}</td>
                        <td>{{ latestTimeText() }}</td>
                        <td><a-button type="text" size="small" @click.stop="openDetail(record)">查看</a-button></td>
                      </tr>
                    </tbody>
                  </table>
                </div>
                <p v-else class="mon-expand-empty">该测站暂无监测项</p>
              </div>
            </template>
          </a-table>
          <div class="pro-table-footer">
            <a-pagination
              v-model:current="pagination.current"
              :total="pagination.total"
              :page-size="pagination.pageSize"
              show-total
              show-page-size
              @change="onPageChange"
              @page-size-change="onPageSizeChange"
            />
          </div>
        </a-card>

        <a-drawer
          v-if="siteDrawerVisible"
          :visible="true"
          :width="siteDrawerWidth"
          :title="siteDrawerTitle"
          unmount-on-close
          @cancel="closeSiteDrawer"
        >
          <div class="mon-editor">
            <section class="mon-editor-section">
              <div class="mon-editor-head">
                <h4 class="mon-editor-title">基础信息</h4>
                <span class="mon-editor-sub">只读，由测站档案带出</span>
              </div>
              <div class="mon-readonly-grid">
                <div class="mon-readonly-item">
                  <span class="mon-readonly-label">监测指标</span>
                  <span class="mon-readonly-value mon-point-tags">
                    <a-tag
                      v-for="type in editorPointTypes"
                      :key="type"
                      :color="pointMeta[type].color"
                      size="small"
                    >{{ pointMeta[type].label }}</a-tag>
                    <span v-if="!editorPointTypes.length" class="mon-point-empty">未关联</span>
                  </span>
                </div>
              </div>
            </section>

            <section class="mon-editor-section">
              <div class="mon-editor-head">
                <h4 class="mon-editor-title">详细信息</h4>
                <span class="mon-editor-sub">带 * 为必填 · 站点名称、编码、乡镇、站点类别、测点坐标由数据整编平台同步</span>
              </div>
              <a-form :model="siteEditor" layout="vertical">
                <a-row :gutter="16">
                  <a-col :xs="24" :sm="12">
                    <a-form-item label="站点名称" required asterisk-position="end">
                      <a-input v-model="siteEditor.name" placeholder="由数据整编平台同步" disabled title="数据从整编平台同步，此处不可修改" />
                    </a-form-item>
                  </a-col>
                  <a-col :xs="24" :sm="12">
                    <a-form-item label="站点编码" required asterisk-position="end">
                      <a-input v-model="siteEditor.code" placeholder="由数据整编平台同步" disabled title="数据从整编平台同步，此处不可修改" />
                    </a-form-item>
                  </a-col>
                  <a-col :xs="24" :sm="12">
                    <a-form-item label="所在河区">
                      <a-select v-model="siteEditor.basin" :options="basinOptions" placeholder="请选择所在河区" />
                    </a-form-item>
                  </a-col>
                  <a-col :xs="24" :sm="12">
                    <a-form-item label="所在乡镇">
                      <administrative-select v-model="siteEditor.town" value-mode="name" township-only disabled :allow-clear="false" placeholder="由数据整编平台同步" title="数据从整编平台同步，此处不可修改" />
                    </a-form-item>
                  </a-col>
                  <a-col :xs="24" :sm="12">
                    <a-form-item label="站点类别">
                      <a-select
                        v-model="siteEditor.categories"
                        :options="categoryEditOptions"
                        multiple
                        disabled
                        :max-tag-count="3"
                        placeholder="由数据整编平台同步"
                        title="从数据整编平台同步，此处不可修改"
                      />
                    </a-form-item>
                  </a-col>
                  <a-col :xs="24" :sm="12">
                    <a-form-item label="缩放层级">
                      <a-select v-model="siteEditor.zoom" :options="zoomOptions" />
                    </a-form-item>
                  </a-col>
                  <a-col :xs="24" :sm="12">
                    <a-form-item label="是否边界站">
                      <a-radio-group v-model="siteEditor.boundary" :options="boundaryOptions" />
                    </a-form-item>
                  </a-col>
                  <a-col :xs="24" :sm="12">
                    <a-form-item label="是否显示">
                      <a-radio-group v-model="siteEditor.visible" :options="visibleOptions" />
                    </a-form-item>
                  </a-col>
                  <a-col :xs="24" :sm="12">
                    <a-form-item label="关联断面">
                      <a-select v-model="siteEditor.sectionKey" :options="sectionOptions" placeholder="请选择关联断面" allow-search allow-clear />
                    </a-form-item>
                  </a-col>
                  <a-col :span="24">
                    <a-form-item label="关联视频监控">
                      <a-select
                        v-model="siteEditor.videos"
                        :options="videoOptions"
                        multiple
                        allow-search
                        allow-clear
                        :max-tag-count="3"
                        placeholder="可选择多个视频监控"
                      />
                    </a-form-item>
                  </a-col>
                  <a-col :span="24">
                    <a-form-item label="关联测站测项">
                      <a-select
                        v-model="siteEditor.relatedStationItems"
                        multiple
                        allow-search
                        allow-clear
                        :max-tag-count="3"
                        placeholder="可选择其他测站下的监测项"
                      >
                        <a-optgroup
                          v-for="grp in relatedStationItemGroups"
                          :key="grp.code"
                          :label="grp.label"
                        >
                          <a-option
                            v-for="item in grp.items"
                            :key="item.value"
                            :value="item.value"
                            :label="item.tagLabel"
                          >{{ item.optionLabel }}</a-option>
                        </a-optgroup>
                      </a-select>
                    </a-form-item>
                  </a-col>
                  <a-col :span="24">
                    <a-form-item label="测点坐标">
                      <div class="mon-coord-row">
                        <a-input v-model="siteEditor.lng" placeholder="由数据整编平台同步" disabled title="从数据整编平台同步，此处不可修改">
                          <template #prefix>经度</template>
                        </a-input>
                        <a-input v-model="siteEditor.lat" placeholder="由数据整编平台同步" disabled title="从数据整编平台同步，此处不可修改">
                          <template #prefix>纬度</template>
                        </a-input>
                      </div>
                    </a-form-item>
                  </a-col>
                  <a-col :span="24">
                    <div class="mon-map" :style="{ background: mapPalette.bg1 }">
                      <div class="mon-map-switch">
                        <a-radio-group v-model="siteEditor.mapMode" type="button" size="small">
                          <a-radio value="satellite">卫星图</a-radio>
                          <a-radio value="onemap">一张图</a-radio>
                        </a-radio-group>
                      </div>
                      <svg viewBox="0 0 720 240" preserveAspectRatio="xMidYMid slice" role="img" aria-label="测点位置示意">
                        <defs>
                          <linearGradient id="monMapBg" x1="0" y1="0" x2="1" y2="1">
                            <stop offset="0%" :stop-color="mapPalette.bg1" />
                            <stop offset="100%" :stop-color="mapPalette.bg2" />
                          </linearGradient>
                        </defs>
                        <rect width="720" height="240" fill="url(#monMapBg)" />
                        <path d="M0 178 Q120 122 240 164 T480 148 T720 174 L720 240 L0 240 Z" :fill="mapPalette.terrain" />
                        <path d="M0 96 Q140 42 280 82 T560 56 T720 92 L720 0 L0 0 Z" :fill="mapPalette.terrainAlt" />
                        <path d="M-20 212 C120 190 200 222 300 196 C420 168 520 206 740 182" :stroke="mapPalette.water" stroke-width="14" fill="none" stroke-linecap="round" />
                        <path d="M-10 58 L180 92 L360 78 L540 108 L730 84" :stroke="mapPalette.road" stroke-width="5" fill="none" stroke-linecap="round" />
                        <path d="M108 -10 L150 80 L132 170 L190 250" :stroke="mapPalette.road2" stroke-width="4" fill="none" />
                        <path d="M620 -10 L588 92 L640 176 L612 250" :stroke="mapPalette.road2" stroke-width="3" fill="none" />
                        <rect x="56" y="118" width="48" height="30" rx="3" :fill="mapPalette.block" />
                        <rect x="118" y="152" width="38" height="22" rx="3" :fill="mapPalette.block" />
                        <rect x="470" y="112" width="56" height="26" rx="3" :fill="mapPalette.block" />
                        <rect x="526" y="148" width="40" height="22" rx="3" :fill="mapPalette.block" />
                        <g :transform="'translate(360,120)'">
                          <circle r="19" class="mon-map-pin-halo" />
                          <circle r="9" class="mon-map-pin-ring" />
                          <circle r="4" class="mon-map-pin-core" />
                        </g>
                        <text x="378" y="112" class="mon-map-pin-label">{{ siteEditor.name || '测点位置' }}</text>
                      </svg>
                      <div class="mon-map-coord-text">{{ coordText }}</div>
                      <div class="mon-map-scale"><span></span>100 m</div>
                    </div>
                  </a-col>
                </a-row>
              </a-form>
            </section>

            <section class="mon-editor-section">
              <div class="mon-editor-head">
                <h4 class="mon-editor-title">测项与通道信息</h4>
                <span class="mon-editor-sub">由数据整编平台同步固定，支持启用或关闭测项及索引值配置</span>
              </div>
              <a-table
                :columns="deviceColumns"
                :data="siteEditor.devices"
                :pagination="false"
                :bordered="false"
                size="small"
                :scroll="{ x: 800 }"
                row-key="uid"
              >
                <template #devName="{ record }">
                  <span>{{ record.name || '—' }}</span>
                </template>
                <template #devSid="{ record }">
                  <span>{{ record.sid || '—' }}</span>
                </template>
                <template #devSecondChannel="{ record }">
                  {{ typeof record.isSecondChannel === 'boolean' ? (record.isSecondChannel ? '是' : '否') : '—' }}
                </template>
                <template #devAdopted="{ record }">
                  <div style="display: inline-flex; align-items: center; gap: 6px;">
                    <a-switch
                      :model-value="record.adopted !== 'no'"
                      size="small"
                      @change="(val) => onToggleDeviceAdopted(record, val)"
                    />
                    <span style="font-size: 12px; color: var(--color-text-2);">{{ record.adopted === 'no' ? '关闭' : '启用' }}</span>
                  </div>
                </template>
                <template #devRole="{ record }">
                  <a-tag v-if="record.role === 'main'" color="arcoblue" size="small">主</a-tag>
                  <a-tag v-else-if="record.role === 'backup'" color="gray" size="small">备</a-tag>
                  <span v-else class="mon-point-empty">待核实</span>
                </template>
                <template #devType="{ record }">
                  <a-tag :color="pointMeta[record.type] ? pointMeta[record.type].color : 'gray'" size="small">
                    {{ pointMeta[record.type] ? pointMeta[record.type].label : record.type }}
                  </a-tag>
                </template>
                <template #devIndex="{ record }">
                  <a-select v-model="record.index" :options="indexOptions(record)" size="small" :disabled="record.adopted === 'no'" />
                </template>
              </a-table>
              <p class="mon-editor-note">索引值随监测项目联动：雨量可选 5分钟 / 1小时 / 时段，水位与流量可选 5分钟 / 1小时，流速为 5分钟。</p>
            </section>
          </div>
          <template #footer>
            <a-button @click="closeSiteDrawer">取消</a-button>
            <a-button type="primary" :loading="saving" @click="onSaveSite">确认</a-button>
          </template>
        </a-drawer>

        <station-detail-modal
          :visible="detailVisible"
          :station="detailStation"
          :all-stations="mockList"
          :editable="true"
          @close="closeDetail"
          @edit-station="openEditSite"
        />
      </div>
    `,
  }

  mountProPage({
    pageKey: 'monitoring/bindings',
    title: '水雨情测站',
    breadcrumb: true,
    pageComponent: MonitoringBindingsPage,
  })
})()
