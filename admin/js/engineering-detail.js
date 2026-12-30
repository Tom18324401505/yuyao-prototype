;(function () {
  const store = window.EngineeringArchive
  const spatialStore = window.SpatialArchive
  const currentType = store.currentType()
  const config = store.typeConfig[currentType]
  const params = new URLSearchParams(window.location.search)
  const records = store.load()
  const info = records.find((record) => record.type === currentType && record.id === params.get('id'))
    || records.find((record) => record.type === currentType)
    || store.emptyRecord(currentType)
  const requestedTab = params.get('tab') || 'master'
  const initialTab = requestedTab === 'spatial' ? 'master' : (requestedTab === 'equipment' ? 'monitor' : requestedTab)

  function loadEngineeringSpatial() {
    const id = String(info.id || params.get('id') || '')
    const fromShared = spatialStore && spatialStore.data.engineeringSpatial[id]
    if (typeof info.adminRegionKey === 'string') {
      return { ...(fromShared ? spatialStore.clone(fromShared) : {id, name:info.name, type:currentType, riverZoneKey:info.riverZoneKey || '', reachLinks:info.reachLinks || []}), townshipKey:info.adminRegionKey==='city'?'':info.adminRegionKey, adminRegionKey:info.adminRegionKey }
    }
    if (fromShared) return spatialStore.clone(fromShared)
    if (info.sourceFile) return { id, name: info.name, type: currentType, townshipKey: '', riverZoneKey: '', reachLinks: [] }
    return {
      id,
      name: info.name,
      type: currentType,
      townshipKey: info.townshipKey || '',
      riverZoneKey: info.riverZoneKey || '',
      reachLinks: info.reachLinks || [
        { reachKey: 'reach-yj-up', role: '既有关系说明', source: '工程档案' },
        { reachKey: 'reach-yj-mid', role: '既有关系说明', source: '工程档案' },
      ],
    }
  }

  const CURVE_TYPE_MAP = {
    'level-capacity': { label: '水位—库容', color: 'arcoblue', x: '水位 (m)', y: '库容 (万m³)' },
    discharge: { label: '泄流能力', color: 'purple', x: '水位 (m)', y: '泄流流量 (m³/s)' },
    'flow-head': { label: '流量—扬程', color: 'orange', x: '流量 (m³/s)', y: '扬程 (m)' },
  }
  const CURVE_TYPES = {
    reservoir: ['level-capacity', 'discharge'],
    sluice: ['discharge'],
    pump: ['flow-head'],
  }
  // 特征曲线种子与读取统一在 engineering-shared.js（EngineeringArchive.curvesOf），供档案详情页与统计分析页签共用。
  const CURVE_SEED = window.EngineeringArchive && Array.isArray(window.EngineeringArchive.curveSeed) ? window.EngineeringArchive.curveSeed : []

  function formatCurveTime(date) {
    const pad = (value) => String(value).padStart(2, '0')
    return date.getFullYear() + '-' + pad(date.getMonth() + 1) + '-' + pad(date.getDate())
      + ' ' + pad(date.getHours()) + ':' + pad(date.getMinutes())
  }

  // 控运计划：控运时期名称固定（EngineeringArchive.OPERATION_CONDITIONS），水位/适用期可按库维护。
  const OPERATION_CONDITIONS = store.OPERATION_CONDITIONS || []

  // 泵站机械电气台账：按档案机组台数/设计流量/扬程/功率动态生成（全部完好示意）。
  function buildPumpDevices(record) {
    const count = Math.max(1, Number(record && record.unitCount) || 2)
    const perFlow = record && Number(record.designFlow) ? (Number(record.designFlow) / count).toFixed(1) : '20.0'
    const head = record && Number(record.designHead) ? Number(record.designHead).toFixed(2) : '4.20'
    const perPower = record && Number(record.installedPower) ? Math.round(Number(record.installedPower) / count) : 1800
    const pumpType = (record && record.pumpType) || '竖井贯流泵'
    const opDate = (record && record.operationDate) || '2021-05-01'
    const rows = []
    for (let i = 1; i <= count; i += 1) {
      rows.push({
        key: `EQ-BZ-${i}-P`,
        code: `EQ-${record.code || 'BZ'}-P${String(i).padStart(2, '0')}`,
        name: `${i}号${pumpType}机组`,
        type: '水泵机组',
        model: pumpType === '竖井贯流泵' ? 'GLP-1800' : 'ZLQ-1200',
        rating: `单机流量 ${perFlow} m³/s；设计扬程 ${head} m`,
        operationDate: opDate,
      })
      rows.push({
        key: `EQ-BZ-${i}-M`,
        code: `EQ-${record.code || 'BZ'}-M${String(i).padStart(2, '0')}`,
        name: `${i}号配套异步电机`,
        type: '电气设备',
        model: `YKS-${perPower}`,
        rating: `额定功率 ${perPower} kW；额定电压 10 kV`,
        operationDate: opDate,
      })
    }
    return rows
  }

  // 视频监控目录统一取自 VideoStore（视频监控管理真源），无 VideoStore 时回落至兜底目录。
  const FALLBACK_VIDEO_CAMERAS = [
    { id: 'CAM-YY-01', name: '姚江干流-永思桥断面（左岸）', position: '河道断面/水尺', online: true },
    { id: 'CAM-YY-02', name: '姚江干流-永思桥断面（右岸）', position: '河道断面/水尺', online: true },
    { id: 'CAM-YY-03', name: '姚江干流-开丰桥断面（上游）', position: '河道断面/水尺', online: true },
    { id: 'CAM-YY-04', name: '姚江干流-开丰桥断面（下游）', position: '河道断面/水尺', online: false },
    { id: 'CAM-YY-05', name: '姚江大闸-闸上候潮排涝球机', position: '闸门/闸上下游', online: true },
    { id: 'CAM-YY-06', name: '姚江大闸-闸下外江潮位枪机', position: '闸门/闸上下游', online: false },
  ]

  function loadVideoCatalog() {
    if (window.VideoStore && typeof window.VideoStore.catalogForSelect === 'function') {
      const list = window.VideoStore.catalogForSelect(true)
      if (Array.isArray(list) && list.length) return list
    }
    return FALLBACK_VIDEO_CAMERAS.slice()
  }

  const STATION_TYPE_LABEL = {
    reservoir: '水库站',
    'gate-pump': '闸泵站',
    tide: '潮位',
    'flow-station': '流量站',
    'river-level': '河道水位站',
    rain: '雨量站',
    'mountain-rain': '雨量站',
    unknown: '待核实',
  }

  const ARCHIVE_EXTRA_KEY = 'yy.engineering.archiveExtra.v1'

  function readArchiveExtra(id) {
    try {
      const all = JSON.parse(window.localStorage.getItem(ARCHIVE_EXTRA_KEY) || '{}')
      return all[String(id)] || null
    } catch (error) {
      return null
    }
  }

  function writeArchiveExtra(id, patch) {
    let all = {}
    try {
      all = JSON.parse(window.localStorage.getItem(ARCHIVE_EXTRA_KEY) || '{}') || {}
    } catch (error) {
      all = {}
    }
    all[String(id)] = Object.assign({}, all[String(id)] || {}, patch)
    try {
      window.localStorage.setItem(ARCHIVE_EXTRA_KEY, JSON.stringify(all))
    } catch (error) {
      // 存储不可用时保留当前页内结果。
    }
  }

  function hashText(text) {
    let hash = 0
    const source = String(text || '')
    for (let index = 0; index < source.length; index++) hash = (hash * 31 + source.charCodeAt(index)) | 0
    return Math.abs(hash)
  }

  function formatStamp(date) {
    const pad = (value) => String(value).padStart(2, '0')
    return date.getFullYear() + '-' + pad(date.getMonth() + 1) + '-' + pad(date.getDate())
      + ' ' + pad(date.getHours()) + ':' + pad(date.getMinutes())
  }

  const PRIMARY_ROLE_VALUES = ['primary-station', 'reservoir-main']
  const POINT_ITEM_META = {
    rain: { label: '雨量', color: 'purple' },
    level: { label: '水位', color: 'arcoblue' },
    flow: { label: '流量', color: 'cyan' },
    velocity: { label: '流速', color: 'green' },
  }

  function loadStationCatalog() {
    const seed = window.MonitoringBindingsSeed || []
    return window.MonitoringPrepStore ? window.MonitoringPrepStore.loadStations(seed) : seed.slice()
  }

  function engineeringKeyword(name) {
    return String(name || '').replace(/水库|水闸|大闸|泵站|堤防|闸$/g, '')
  }

  function defaultStationCodes(record, stations) {
    const keyword = engineeringKeyword(record.name)
    if (!keyword || keyword.length < 2) return []
    return stations
      .filter((station) => String(station.name || '').indexOf(keyword) !== -1)
      .slice(0, 6)
      .map((station) => station.code)
  }

  function defaultVideoIds(record) {
    if (store && typeof store.videoIdsOf === 'function') {
      const ids = store.videoIdsOf(record)
      if (Array.isArray(ids) && ids.length) return ids
    }
    const name = String((record && record.name) || '')
    if (name.indexOf('姚江大闸') !== -1) return ['CAM-YY-05', 'CAM-YY-06']
    if (name.indexOf('开丰') !== -1) return ['CAM-YY-03', 'CAM-YY-04']
    if (name.indexOf('姚江') !== -1 && record && record.type === 'levee') return ['CAM-LV-01', 'CAM-YY-01']
    return []
  }

  function defaultSegments(record) {
    if (record.type !== 'levee' || record.sourceFile) return []
    const start = record.startStake || ''
    const end = record.endStake || ''
    if (record.id === '11') {
      return [
        {
          key: 'seg-1',
          segment: '上游—余姚城区左岸',
          startStake: 'K0+000',
          endStake: 'K20+000',
          indicator: '设计 / 实测(1985基准)',
          designCrest: 4.13,
          actualCrest: 4.11,
          floodLevel: 3.20,
          surveyDate: '2026-08-01',
          sectionKeys: ['sec-yj-01', 'sec-yj-03', 'sec-yj-04'],
        },
        {
          key: 'seg-2',
          segment: '蜀山—丈亭—河姆渡—大闸左岸',
          startStake: 'K20+000',
          endStake: 'K38+200',
          indicator: '设计 / 实测(1985基准)',
          designCrest: 3.90,
          actualCrest: 3.69,
          floodLevel: 2.60,
          surveyDate: '2026-08-01',
          sectionKeys: ['sec-yj-05', 'sec-yj-07', 'sec-yj-08', 'sec-yj-10'],
        },
      ]
    }
    if (record.id === '29') {
      return [
        {
          key: 'seg-1',
          segment: '菁江渡—余姚城区右岸',
          startStake: 'K0+000',
          endStake: 'K20+000',
          indicator: '设计 / 实测(1985基准)',
          designCrest: 4.13,
          actualCrest: 3.96,
          floodLevel: 2.60,
          surveyDate: '2026-08-01',
          sectionKeys: ['sec-yj-02', 'sec-yj-04'],
        },
        {
          key: 'seg-2',
          segment: '蜀山—丈亭低洼右岸',
          startStake: 'K20+000',
          endStake: 'K38+200',
          indicator: '设计 / 实测(1985基准)',
          designCrest: 3.90,
          actualCrest: 3.73,
          floodLevel: 2.50,
          surveyDate: '2026-08-01',
          sectionKeys: ['sec-yj-05', 'sec-yj-07'],
        },
      ]
    }
    return [
      {
        key: 'seg-1',
        segment: '第一堤段',
        startStake: start,
        endStake: '中段',
        indicator: '设计 / 实测(1985基准)',
        designCrest: 3.90,
        actualCrest: 3.73,
        floodLevel: record.designFloodLevel || 3.00,
        surveyDate: '2026-08-01',
        sectionKeys: ['sec-yj-07', 'sec-yj-09'],
      },
      {
        key: 'seg-2',
        segment: '第二堤段',
        startStake: '中段',
        endStake: end,
        indicator: '设计 / 实测(1985基准)',
        designCrest: 3.85,
        actualCrest: 3.78,
        floodLevel: record.designFloodLevel || 3.00,
        surveyDate: '2026-08-01',
        sectionKeys: ['sec-yj-09'],
      },
    ]
  }

  const DOCUMENT_CATEGORIES = [
    '勘设资料',
    '控运计划',
    '管理保护范围',
    '竣工验收',
    '安全鉴定',
    '运行维护',
    '改造加固',
    '应急预案',
    '其他',
  ]

  function defaultDocuments(record) {
    if (!record || record.sourceFile) return []
    return [
      { key: 'design', category: '勘设资料', name: record.name + '初步设计文件', date: '2018-03-20', source: '工程资料室', attachmentName: '', attachmentSize: '', attachmentDataUrl: '', uploadedAt: '', remark: '' },
      { key: 'operation', category: '控运计划', name: record.name + '2026年度控制运用计划', date: '2026-04-15', source: '调度管理机构', attachmentName: '', attachmentSize: '', attachmentDataUrl: '', uploadedAt: '', remark: '' },
      { key: 'scope', category: '管理保护范围', name: '管理范围与保护范围公告', date: '2024-09-01', source: '行政区划公告', attachmentName: '', attachmentSize: '', attachmentDataUrl: '', uploadedAt: '', remark: '' },
    ]
  }

  function loadDocuments(record) {
    const saved = readArchiveExtra(record.id)
    if (saved && Array.isArray(saved.documents)) return saved.documents
    return defaultDocuments(record)
  }

  function formatDocFileSize(bytes) {
    const n = Number(bytes || 0)
    if (!n) return ''
    if (n < 1024) return n + ' B'
    if (n < 1024 * 1024) return (n / 1024).toFixed(1) + ' KB'
    return (n / (1024 * 1024)).toFixed(2) + ' MB'
  }

  function loadSegments(record) {
    if (store && typeof store.segmentsOf === 'function') {
      return store.segmentsOf(record)
    }
    const saved = readArchiveExtra(record.id)
    if (saved && Array.isArray(saved.segments)) return saved.segments
    return defaultSegments(record)
  }

  function loadMonitorLinks(record) {
    const saved = readArchiveExtra(record.id)
    const stations = loadStationCatalog()
    // 统一通过 store.monitorBindingsOf / store.videoIdsOf 读取，与 VideoStore 保持双向同步
    const roleBindings = store.monitorBindingsOf ? store.monitorBindingsOf(record) : []
    const iotBindings = store.iotBindingsOf ? store.iotBindingsOf(record) : []
    const resolvedVideos = store.videoIdsOf ? store.videoIdsOf(record) : defaultVideoIds(record)
    if (saved && saved.monitor) {
      return {
        stationCodes: roleBindings.map((b) => b.code),
        stationBindings: roleBindings,
        videoIds: resolvedVideos,
        videoStoreSynced: Boolean(saved.monitor.videoStoreSynced),
        iotBindings,
      }
    }
    // 堤防工程的测站配置已下沉到「实时监测 → 分堤段配置」，工程级参考测站不做模糊默认匹配
    const seedCodes = roleBindings.length
      ? roleBindings.map((b) => b.code)
      : (record && record.type === 'levee' ? [] : defaultStationCodes(record, stations))
    const bindings = roleBindings.length
      ? roleBindings
      : seedCodes.map((c) => ({ code: c, role: 'reference', note: '' }))
    return {
      stationCodes: seedCodes,
      stationBindings: bindings,
      videoIds: resolvedVideos,
      videoStoreSynced: false,
      iotBindings,
    }
  }

  function latestPoint(code, type) {
    const dataset = window.HydrologyDataset
    if (!dataset || !dataset.sites) return null
    const hourly = dataset.sites.hourly(code, type, dataset.TODAY)
    if (!hourly || !hourly.length) {
      const daily = dataset.sites.daily(code, type, dataset.TODAY)
      return daily === null || daily === undefined ? null : daily
    }
    const hour = Math.min(new Date().getHours(), hourly.length - 1)
    const value = hourly[hour]
    return value === null || value === undefined ? null : value
  }

  function formatPoint(value, digits) {
    if (value === null || value === undefined || value === '') return '—'
    const number = Number(value)
    return Number.isFinite(number) ? number.toFixed(digits) : '—'
  }

  const EngineeringDetailPage = {
    name: 'EngineeringDetailPage',
    components: { AdministrativeSelect: SpatialArchive.AdministrativeSelect },
    data() {
      return {
        currentType,
        config,
        info,
        commonFields: store.commonFields,
        activeTab: initialTab,
        engineeringSpatial: loadEngineeringSpatial(),
        basicForm: null,
        spatialEditorVisible: false,
        spatialEditorForm: null,
        spatialEditorDirty: false,
        spatialEditorSaving: false,
        structureConfigs: store.structureConfigs,
        runStatusMap: store.runStatusMap,
        waterLevelData: (() => (info.sourceFile || currentType !== 'reservoir' ? [] : store.waterLevelPlansOf(info.id)))(),
        planYearAttachments: (() => (info.sourceFile || currentType !== 'reservoir' || !store.planYearAttachmentsOf ? {} : store.planYearAttachmentsOf(info.id)))(),
        selectedPlanYear: (() => {
          const list = info.sourceFile || currentType !== 'reservoir' ? [] : store.waterLevelPlansOf(info.id)
          const yrs = list.map((it) => Number(it.year) || (store.DEFAULT_PLAN_YEAR || 2026))
          return yrs.length ? Math.max(...yrs) : (store.DEFAULT_PLAN_YEAR || 2026)
        })(),
        waterLevelModalVisible: false,
        waterLevelMode: 'edit',
        waterLevelEditingKey: '',
        waterLevelForm: {},
        yearPlanModalVisible: false,
        yearPlanMode: 'create',
        yearPlanForm: { year: (store.DEFAULT_PLAN_YEAR || 2026) + 1, copyFromYear: store.DEFAULT_PLAN_YEAR || 2026, rows: [], attachment: null, attachmentCleared: false },
        operationConditions: OPERATION_CONDITIONS,
        waterLevelColumns: [
          { title: '控运时期', dataIndex: 'condition', width: 220 },
          { title: '控制水位（m）', dataIndex: 'level', width: 135 },
          { title: '升限', dataIndex: 'upLimit', width: 85 },
          { title: '降限', dataIndex: 'downLimit', width: 85 },
          { title: '适用起', dataIndex: 'start', width: 110 },
          { title: '适用止', dataIndex: 'end', width: 120 },
          { title: '来源', dataIndex: 'source', minWidth: 125 },
          { title: '操作', dataIndex: 'operations', width: 130, slotName: 'operations' },
        ],
        gateColumns: [
          { title: '稳定闸孔 ID', dataIndex: 'gateId', width: 155 },
          { title: '编码 / 名称', dataIndex: 'name', width: 145, slotName: 'gateName' },
          { title: '顺序', dataIndex: 'order', width: 70 },
          { title: '净宽（m）', dataIndex: 'width', width: 100 },
          { title: '最大开度（m）', dataIndex: 'maxOpening', width: 125 },
          { title: '闸门型式', dataIndex: 'gateType', width: 135 },
          { title: '启闭机型式', dataIndex: 'hoistType', width: 145 },
          { title: '设备引用', dataIndex: 'deviceRef', width: 150 },
          { title: '闸底高程（m）', dataIndex: 'bottomElevation', width: 135 },
        ],
        responsibilityColumns: [
          { title: '责任角色', dataIndex: 'role', width: 130 },
          { title: '人员', dataIndex: 'person', width: 110 },
          { title: '责任单位', dataIndex: 'unit', minWidth: 180 },
          { title: '联系方式', dataIndex: 'contact', width: 145 },
          { title: '有效期', dataIndex: 'period', width: 190 },
          { title: '操作', dataIndex: 'operations', width: 80, slotName: 'responsibilityOperations' },
        ],
        responsibilityData: info.sourceFile ? [] : [
          { key: 'safe', role: '安全责任人', person: '王工', unit: info.manageUnit || '—', contact: '0574-****3210', period: '2026-01-01 至 2026-12-31' },
          { key: 'tech', role: '技术责任人', person: '李工', unit: info.supervisingUnit || '—', contact: '0574-****5680', period: '2026-01-01 至 长期' },
          { key: 'equipment', role: '设备责任人', person: '陈工', unit: info.manageUnit || '—', contact: '按权限查看', period: '2026-01-01 至 长期' },
        ],
        responsibilityModalVisible: false,
        responsibilityEditingKey: '',
        responsibilityForm: {},
        documentColumns: [
          { title: '资料类别', dataIndex: 'category', width: 130 },
          { title: '资料名称', dataIndex: 'name', minWidth: 210, ellipsis: true, tooltip: true },
          { title: '批准日期', dataIndex: 'date', width: 120 },
          { title: '来源', dataIndex: 'source', width: 150, ellipsis: true, tooltip: true },
          { title: '附件', dataIndex: 'attachmentName', minWidth: 210, slotName: 'documentAttachment' },
          { title: '操作', dataIndex: 'operations', width: 168, fixed: 'right', slotName: 'documentOperations' },
        ],
        documentFilter: { category: '', keyword: '' },
        documentModalVisible: false,
        documentDetailVisible: false,
        documentDetailRecord: null,
        documentMode: 'create',
        documentEditingKey: '',
        documentForm: {},
        documentData: loadDocuments(info),
        curveTypeMap: CURVE_TYPE_MAP,
        curves: window.MonitoringPrepStore
          ? window.MonitoringPrepStore.loadCurves(info.id, CURVE_SEED.filter((item) => item.engineeringId === String(info.id)))
          : CURVE_SEED.filter((item) => item.engineeringId === String(info.id)).map((item) => ({ ...item })),
        curveSelectedId: '',
        curvePointVisible: false,
        curvePointEditingId: '',
        curvePointDraft: [],
        curveUploadVisible: false,
        curveUploadMode: 'create',
        curveUploadSaving: false,
        curveEditingId: '',
        curveForm: { type: '', fileName: '' },
        _curveChart: null,
        equipmentColumns: [
          { title: '设备编码', dataIndex: 'code', width: 135 },
          { title: '设备名称', dataIndex: 'name', width: 165 },
          { title: '设备类型', dataIndex: 'type', width: 135 },
          { title: '型号', dataIndex: 'model', width: 130 },
          { title: '额定参数', dataIndex: 'rating', minWidth: 210 },
          { title: '投运日期', dataIndex: 'operationDate', width: 120 },
        ],
        equipmentData: currentType === 'pump' && !info.sourceFile ? buildPumpDevices(info) : [],
        segmentColumns: [
          { title: '堤段', dataIndex: 'segment', width: 185 },
          { title: '起止桩号', dataIndex: 'stakes', width: 155 },
          { title: '堤段长度（km）', dataIndex: 'lengthKmText', width: 120 },
          { title: '保护面积（km²）', dataIndex: 'protectedAreaText', width: 126 },
          { title: '保护人口（万人）', dataIndex: 'protectedPopText', width: 128 },
          { title: '设计堤顶（m）', dataIndex: 'designCrestText', width: 112 },
          { title: '实测堤顶（m）', dataIndex: 'actualCrestText', width: 112 },
          { title: '设计洪水位（m）', dataIndex: 'floodLevelText', width: 122 },
          { title: '关联断面', dataIndex: 'sections', minWidth: 170 },
          { title: '操作', dataIndex: 'operations', width: 108, fixed: 'right', slotName: 'segmentOps' },
        ],
        leveeSegmentStationColumns: [
          { title: '堤段', dataIndex: 'segment', width: 215, slotName: 'leveeSegName' },
          { title: '代表水位站', dataIndex: 'repStationText', minWidth: 270, slotName: 'leveeRepStation' },
          { title: '本段参考测站', dataIndex: 'refStations', minWidth: 200, slotName: 'leveeRefStations' },
          { title: '操作', dataIndex: 'ops', width: 108, align: 'center', slotName: 'leveeSegOps' },
        ],
        leveeVideoColumns: [
          { title: '归属范围', dataIndex: 'scopeText', width: 210, slotName: 'videoScope' },
          { title: '监控点', dataIndex: 'name', minWidth: 220 },
          { title: '位置', dataIndex: 'position', width: 130 },
          { title: '状态', dataIndex: 'onlineText', width: 90, slotName: 'videoOnline' },
          { title: '操作', dataIndex: 'ops', width: 84, align: 'center', slotName: 'videoOps' },
        ],
        basinRainColumns: [
          { title: '雨量站编码', dataIndex: 'code', width: 120 },
          { title: '雨量站名称', dataIndex: 'name', minWidth: 150 },
          { title: '泰森权重（%）', dataIndex: 'weightText', width: 130, align: 'right' },
        ],
        segmentData: loadSegments(info),
        segmentModalVisible: false,
        segmentMode: 'create',
        segmentEditingKey: '',
        segmentForm: {},
        stationCatalog: loadStationCatalog(),
        videoCatalog: loadVideoCatalog(),
        monitorLinks: loadMonitorLinks(info),
        monitorModalVisible: false,
        monitorRoleOptions: store.MONITOR_ROLES || [],
        monitorForm: { coreSlots: {}, extraSlots: {}, videoIds: [], iotSwitchPointId: '', iotCountPointId: '' },
        leveeMonitorForm: { segments: [], extraRefCodes: [], commonVideoIds: [], focusSegmentKey: '' },
        stationColumns: [
          { title: '业务角色', slotName: 'role', width: 170 },
          { title: '站点名称', dataIndex: 'name', minWidth: 145 },
          { title: '编码', dataIndex: 'code', width: 112 },
          { title: '站点测项', dataIndex: 'measureItemsText', width: 140 },
          { title: '类别', dataIndex: 'category', width: 105 },
          { title: '说明', dataIndex: 'roleNote', minWidth: 150 },
          { title: '操作', slotName: 'ops', width: 120, align: 'center' },
        ],
        videoColumns: [
          { title: '监控点', dataIndex: 'name', minWidth: 200 },
          { title: '位置', dataIndex: 'position', width: 100 },
          { title: '状态', dataIndex: 'onlineText', width: 90 },
        ],
        iotPointColumns: [
          { title: '点位名称', dataIndex: 'name', minWidth: 200 },
          { title: '点位编码 / SID', dataIndex: 'sid', width: 175 },
          { title: '监测类型', dataIndex: 'typeLabel', width: 140 },
          { title: '最新值', dataIndex: 'valueText', width: 120, slotName: 'iotValue' },
          { title: '更新时间', dataIndex: 'updatedAt', width: 155 },
          { title: '通信状态', dataIndex: 'commText', width: 95, slotName: 'iotComm' },
          { title: '操作', slotName: 'iotOps', width: 80, align: 'center' },
        ],
      }
    },
    computed: {
      typeLabel() {
        return config.label
      },
      runStatusText() {
        return (store.runStatusMap[this.info.runStatus] || {}).label || '—'
      },
      adminLabel() {
        const spatial = this.engineeringSpatial || {}
        if (spatial.adminRegionKey === '') return '—'
        if (!spatialStore || !spatial.townshipKey) return '余姚市'
        return spatialStore.nameOf('township', spatial.townshipKey) || '余姚市'
      },
      editorCommonFields() {
        return store.commonFields.filter((field) => {
          if (field.key === 'district') return false
          if (field.key === 'runStatus' && this.currentType === 'reservoir') return false
          return true
        })
      },
      adminTree() {
        return spatialStore ? spatialStore.administrativeTree({ titleOf: r => r.name + '（' + r.code + '）' }) : []
      },
      adminKey: {
        get() {
          if (this.spatialEditorForm && typeof this.spatialEditorForm.adminRegionKey === 'string') return this.spatialEditorForm.adminRegionKey
          const key = this.spatialEditorForm && this.spatialEditorForm.townshipKey
          return key || 'city'
        },
        set(value) {
          if (!this.spatialEditorForm) return
          this.spatialEditorForm.adminRegionKey = value || ''
          this.spatialEditorForm.townshipKey = !value || value === 'city' ? '' : value
          this.spatialEditorDirty = true
        },
      },
      runStatusOptions() {
        return Object.entries(store.runStatusMap).map(([value, item]) => ({ label: item.label, value }))
      },
      commonDetailFields() {
        return store.commonFields.filter((field) => {
          if (field.key === 'runStatus' && this.currentType === 'reservoir') return false
          return true
        }).map((field) => {
          let value = this.info[field.key]
          if (field.key === 'district') value = this.adminLabel
          if (field.kind === 'runStatus') value = this.runStatusText
          return { key: field.key, label: field.label, value: value || '—' }
        })
      },
      spatialReachRows() {
        const links = (this.engineeringSpatial && this.engineeringSpatial.reachLinks) || []
        if (!spatialStore) return []
        return links.map((link, index) => ({
          key: link.reachKey + '-' + index,
          reach: spatialStore.nameOf('reach', link.reachKey),
          river: this.riverNameOfReach(link.reachKey),
          basin: this.basinNameOfReach(link.reachKey),
          zone: this.zoneNameOfReach(link.reachKey),
          role: link.role || '—',
        }))
      },
      editorZoneSummary() {
        return this.zoneSummary(this.spatialEditorForm && this.spatialEditorForm.reachLinks)
      },
      editorRiverSummary() {
        return this.lineageSummary(this.spatialEditorForm && this.spatialEditorForm.reachLinks, 'river')
      },
      editorBasinSummary() {
        return this.lineageSummary(this.spatialEditorForm && this.spatialEditorForm.reachLinks, 'basin')
      },
      spatialTownshipOptions() {
        return spatialStore ? spatialStore.options('township') : []
      },
      spatialZoneOptions() {
        return spatialStore ? spatialStore.options('riverZone') : []
      },
      cascadeBasinOptions() {
        if (!spatialStore) return []
        return spatialStore.data.basins.map((item) => ({ label: item.name, value: item.key }))
      },
      cascadeSubBasinOptions() {
        const basinKey = this.spatialEditorForm && this.spatialEditorForm.basinKey
        if (!spatialStore || !basinKey) return []
        return spatialStore.data.subBasins
          .filter((item) => item.basinKey === basinKey)
          .map((item) => ({ label: item.name, value: item.key }))
      },
      cascadeRiverOptions() {
        const form = this.spatialEditorForm
        if (!spatialStore || !form || !form.basinKey) return []
        const basinKey = form.basinKey
        const subBasinKey = form.subBasinKey
        return spatialStore.data.rivers
          .filter((item) => {
            if (spatialStore.riverEffectiveBasinKeys(item).indexOf(basinKey) < 0) return false
            if (!subBasinKey) return true
            if ((item.basinKeys || []).indexOf(basinKey) >= 0) return true
            return spatialStore.riverEffectiveSubBasinKeys(item).indexOf(subBasinKey) >= 0
          })
          .map((item) => ({ label: item.name, value: item.key }))
      },
      spatialReachOptions() {
        const riverKeys = (this.spatialEditorForm && this.spatialEditorForm.riverKeys) || []
        if (!spatialStore || !riverKeys.length) return []
        return spatialStore.data.reaches
          .filter((item) => riverKeys.indexOf(item.riverKey) >= 0)
          .map((item) => ({
            label: item.name + (item.code ? '（' + item.code + '）' : ''),
            value: item.key,
          }))
      },
      spatialSelectedReachKeys: {
        get() {
          return ((this.spatialEditorForm && this.spatialEditorForm.reachLinks) || []).map((link) => link.reachKey)
        },
        set(keys) {
          if (!this.spatialEditorForm) return
          this.spatialEditorForm.reachLinks = (keys || []).map((reachKey) => {
            const old = (this.spatialEditorForm.reachLinks || []).find((link) => link.reachKey === reachKey)
            return old || { reachKey, role: '', source: '工程档案' }
          })
          this.syncRiverZone(this.spatialEditorForm.reachLinks)
          this.spatialEditorDirty = true
        },
      },
      currentExtendFields() {
        return config.editorFields.map((field) => ({
          key: field.key,
          label: field.label + (field.unit ? '（' + field.unit + '）' : ''),
          value: store.display(this.info, field),
        }))
      },
      typeExtendTitle() {
        return this.typeLabel + '工程特征字段'
      },
      specialTitle() {
        return {
          reservoir: '控运计划',
          sluice: '闸孔明细',
          pump: '机械电气设备',
          levee: '堤段沿程资料',
        }[this.currentType]
      },
      curveTypeLabels() {
        return (CURVE_TYPES[this.currentType] || []).map((key) => CURVE_TYPE_MAP[key].label).join('、')
      },
      curveTypeOptions() {
        return (CURVE_TYPES[this.currentType] || []).map((key) => ({ label: CURVE_TYPE_MAP[key].label, value: key }))
      },
      selectedCurve() {
        return this.curves.find((item) => item.id === this.curveSelectedId) || null
      },
      curveColumns() {
        return [
          { title: '曲线名称', dataIndex: 'name', minWidth: 180 },
          { title: '类型', dataIndex: 'typeLabel', width: 120 },
          { title: '文件', dataIndex: 'fileName', minWidth: 160 },
          { title: '上传人', dataIndex: 'uploader', width: 90 },
          { title: '上传时间', dataIndex: 'uploadTime', width: 150 },
          { title: '操作', dataIndex: 'operations', width: 168, slotName: 'curveOps' },
        ]
      },
      curveRows() {
        return this.curves.map((item) => ({
          ...item,
          typeLabel: CURVE_TYPE_MAP[item.type] ? CURVE_TYPE_MAP[item.type].label : item.type,
        }))
      },
      curvePoints() {
        const curve = this.selectedCurve
        if (!curve) return []
        return (curve.points || []).map((point, index) => ({ seq: index + 1, x: point[0], y: point[1] }))
      },
      curvePointColumns() {
        const meta = this.selectedCurve && CURVE_TYPE_MAP[this.selectedCurve.type]
        return [
          { title: '序号', dataIndex: 'seq', width: 80 },
          { title: meta ? meta.x : 'X', dataIndex: 'x', align: 'right' },
          { title: meta ? meta.y : 'Y', dataIndex: 'y', align: 'right' },
        ]
      },
      curvePointEditing() {
        return this.curves.find((item) => item.id === this.curvePointEditingId) || null
      },
      curvePointEditColumns() {
        const meta = this.curvePointEditing && CURVE_TYPE_MAP[this.curvePointEditing.type]
        return [
          { title: '序号', dataIndex: 'seq', width: 70 },
          { title: meta ? meta.x : 'X', dataIndex: 'x', width: 150, slotName: 'pointX' },
          { title: meta ? meta.y : 'Y', dataIndex: 'y', width: 150, slotName: 'pointY' },
          { title: '操作', dataIndex: 'ops', width: 76, slotName: 'pointOps' },
        ]
      },
      gateDetailComplete() {
        return Number(this.info.gateCount) === (this.info.gates || []).length
      },
      sectionOptions() {
        const sections = spatialStore && spatialStore.data && Array.isArray(spatialStore.data.sections)
          ? spatialStore.data.sections
          : []
        return sections.map((section) => ({
          label: section.name + (section.code ? '（' + section.code + '）' : ''),
          value: section.key,
        }))
      },
      segmentRows() {
        const fmtNum = (val, digits) => {
          if (val === null || val === undefined || val === '') return '—'
          const n = Number(val)
          return Number.isFinite(n) ? n.toFixed(digits) : '—'
        }
        return this.segmentData.map((row) => {
          const repCode = String(row.repStationCode || '')
          const repSt = repCode ? this.stationCatalog.find((s) => String(s.code) === repCode) : null
          const repSec = repSt ? this.stationEnabledSection(repSt) : null
          const refCodes = Array.isArray(row.refStationCodes) ? row.refStationCodes.map(String).filter(Boolean) : []
          const refStations = refCodes.map((c) => {
            const st = this.stationCatalog.find((s) => String(s.code) === c)
            return { code: c, name: st ? st.name : c }
          })
          return {
            ...row,
            stakes: (row.startStake || '—') + '—' + (row.endStake || '—'),
            lengthKmText: fmtNum(row.lengthKm, 2),
            protectedAreaText: fmtNum(row.protectedArea, 2),
            protectedPopText: fmtNum(row.protectedPop, 2),
            repStationCode: repCode,
            repStationName: repSt ? repSt.name : repCode,
            repSectionName: repSec ? repSec.name : '',
            repStationItems: repCode ? this.monitorStationItems(repCode) : [],
            repStationText: repSt
              ? `${repSt.name}（${repCode}）`
              : (repCode || '待配置'),
            repSectionValid: Boolean(repSec),
            refStations,
            designCrestText: this.elevationText(row.designCrest),
            actualCrestText: this.elevationText(row.actualCrest),
            floodLevelText: this.elevationText(row.floodLevel),
            sections: this.sectionNames(row.sectionKeys),
          }
        })
      },
      leveeVideoRows() {
        if (this.currentType !== 'levee') return []
        const vs = window.VideoStore
        const segOrder = {}
        this.segmentData.forEach((s, idx) => { segOrder[String(s.key)] = idx })
        if (vs && typeof vs.leveeBindingsForArchive === 'function') {
          // 依赖 videoCatalog 以保持响应式刷新
          const catalog = this.videoCatalog || []
          const byId = {}
          catalog.forEach((c) => { byId[c.id] = c })
          const pack = vs.leveeBindingsForArchive(this.info.id)
          return (pack.rows || [])
            .map((r) => {
              const cam = byId[r.camera.id] || r.camera
              return {
                key: `${r.scopeType}:${r.segmentKey || 'common'}:${cam.id}`,
                cameraId: cam.id,
                scopeType: r.scopeType,
                segmentKey: r.segmentKey || '',
                scopeText: r.scopeType === 'segment' ? r.segmentName : '整条堤防通用',
                name: cam.name,
                position: cam.position || '—',
                online: Boolean(cam.online),
                onlineText: cam.online ? '在线' : '离线',
                _ord: r.scopeType === 'segment' ? (segOrder[String(r.segmentKey)] ?? 99) : 999,
              }
            })
            .sort((a, b) => a._ord - b._ord)
        }
        return this.linkedVideoRows.map((r) => ({
          ...r,
          cameraId: r.key,
          scopeType: 'common',
          segmentKey: '',
          scopeText: '整条堤防通用',
          online: r.onlineText === '在线',
        }))
      },
      leveeRepStationOptions() {
        // 强校验：仅允许选择含水位测项且已关联启用断面的水位站
        const list = (this.stationCatalog || []).filter((st) => {
          if (!st || !st.code) return false
          const pts = this.stationPoints(st)
          if (pts.indexOf('level') === -1) return false
          return Boolean(this.stationEnabledSection(st))
        })
        return list.map((st) => ({
          label: `${st.name}（${st.code}）`,
          value: String(st.code),
        }))
      },
      basinRainfallRows() {
        if (this.currentType !== 'reservoir' || !window.RainfallStationUtils || typeof window.RainfallStationUtils.loadMappings !== 'function') {
          return []
        }
        const all = window.RainfallStationUtils.loadMappings() || []
        const resName = String(this.info.name || '')
        const resId = String(this.info.id || '')
        return all
          .filter((row) => row && row.regionType === '库区' && (row.region === resName || row.regionId === `reservoir:${resId}` || (resName && row.region && resName.indexOf(row.region.replace(/水库$/, '')) !== -1)))
          .map((row, idx) => ({
            key: `${row.code}-${idx}`,
            code: row.code,
            name: row.name,
            weight: Number(row.weight || 0),
            weightText: `${Number(row.weight || 0)}%`,
          }))
      },
      stationOptions() {
        return this.stationCatalog.map((station) => ({
          label: station.name + '（' + station.code + '）',
          value: station.code,
        }))
      },
      videoOptions() {
        return this.videoCatalog
          .filter((camera) => camera && camera.status !== 'disabled')
          .map((camera) => ({
            label: `${camera.name} · ${camera.position}${camera.online ? '' : ' [离线]'}`,
            value: camera.id,
          }))
      },
      currentRoleSchema() {
        return store.monitorRoleSchemaOf
          ? store.monitorRoleSchemaOf(this.currentType)
          : { primaryRole: 'reservoir-main', coreSlots: [], extraSlots: [] }
      },
      linkedStationRows() {
        const schema = this.currentRoleSchema
        const coreRoles = (schema.coreSlots || []).map((s) => s.role)
        const extraRoles = (schema.extraSlots || []).map((s) => s.role)
        const roleOrder = coreRoles.concat(extraRoles)
        const bindings = Array.isArray(this.monitorLinks.stationBindings) && this.monitorLinks.stationBindings.length
          ? this.monitorLinks.stationBindings
          : (this.monitorLinks.stationCodes || []).map((code) => ({ code, role: 'reference', note: '' }))
        const rows = bindings.map((bind, idx) => {
          const code = bind.code
          const station = this.stationCatalog.find((item) => item.code === code)
          const points = this.stationPoints(station)
          const normRole = bind.role === 'primary-station' ? (schema.primaryRole || 'reservoir-main') : (bind.role || 'reference')
          const slotDef = (schema.coreSlots || []).find((s) => s.role === normRole)
            || (schema.extraSlots || []).find((s) => s.role === normRole)
          const roleLabel = slotDef
            ? slotDef.label
            : (store.monitorRoleLabel ? store.monitorRoleLabel(normRole) : normRole)
          const isCore = coreRoles.includes(normRole)
          const measureItems = this.monitorStationItems(code)
          const ord = roleOrder.indexOf(normRole)
          return {
            key: `${code}-${normRole}-${idx}`,
            code,
            role: normRole,
            name: station ? station.name : code,
            measureItemsText: measureItems.map((it) => it.label).join('、') || '—',
            isCore,
            isRequired: Boolean(slotDef && slotDef.required),
            isPrimary: !!bind.isPrimary || normRole === schema.primaryRole,
            roleLabel,
            roleOrder: ord === -1 ? 99 : ord,
            roleNote: bind.note || '—',
            category: this.stationCategory(station),
            level: points.indexOf('level') === -1 ? '—' : formatPoint(latestPoint(code, 'level'), 2),
            rain: points.indexOf('rain') === -1 ? '—' : formatPoint(latestPoint(code, 'rain'), 1),
            flow: points.indexOf('flow') === -1 ? '—' : formatPoint(latestPoint(code, 'flow'), 1),
          }
        })
        return rows.sort((a, b) => a.roleOrder - b.roleOrder)
      },
      linkedVideoRows() {
        const ids = this.monitorLinks.videoIds || []
        return ids.map((id) => {
          const camera = this.videoCatalog.find((item) => item.id === id)
          return {
            key: id,
            name: camera ? camera.name : id,
            position: camera ? camera.position : '—',
            onlineText: camera ? (camera.online ? '在线' : '离线') : '—',
          }
        })
      },
      supportsDispatchIot() {
        return ['reservoir', 'sluice', 'pump'].includes(this.currentType)
      },
      iotSwitchFieldLabel() {
        return this.currentType === 'pump' ? '工程启停状态点位（开启/关闭）' : '工程启闭状态点位（开启/关闭）'
      },
      iotCountFieldLabel() {
        if (this.currentType === 'reservoir') return '开启泄洪孔数点位'
        if (this.currentType === 'sluice') return '开启闸门/孔数点位'
        if (this.currentType === 'pump') return '运行机组台数点位'
        return '开启数量点位'
      },
      iotSwitchOptions() {
        const list = (store.IOT_POINT_CATALOG || []).filter(
          (p) => p.projectType === this.currentType && p.pointType === 'switch-status'
        )
        const pid = String(this.info.id || '')
        list.sort((a, b) => (a.recommendedProjectId === pid ? -1 : (b.recommendedProjectId === pid ? 1 : 0)))
        return list.map((p) => ({
          label: `${p.name}（${p.sid}）${p.comm === 'offline' ? ' [中断]' : ''}`,
          value: p.pointId,
        }))
      },
      iotCountOptions() {
        const list = (store.IOT_POINT_CATALOG || []).filter(
          (p) => p.projectType === this.currentType && p.pointType === 'open-count'
        )
        const pid = String(this.info.id || '')
        list.sort((a, b) => (a.recommendedProjectId === pid ? -1 : (b.recommendedProjectId === pid ? 1 : 0)))
        return list.map((p) => ({
          label: `${p.name}（${p.sid}）${p.comm === 'offline' ? ' [中断]' : ''}`,
          value: p.pointId,
        }))
      },
      linkedIotRows() {
        if (!this.supportsDispatchIot) return []
        const bindings = Array.isArray(this.monitorLinks.iotBindings) ? this.monitorLinks.iotBindings : []
        return bindings
          .map((bind) => {
            const pt = store.iotPointById ? store.iotPointById(bind.pointId) : null
            if (!pt) return null
            const online = pt.comm === 'online'
            let valueText = '—'
            if (online && pt.latestValue !== null && pt.latestValue !== undefined) {
              valueText = pt.pointType === 'switch-status'
                ? String(pt.latestValue)
                : `${pt.latestValue}${pt.unit ? ' ' + pt.unit : ''}`
            }
            return {
              key: pt.pointId,
              pointId: pt.pointId,
              pointType: pt.pointType,
              name: pt.name,
              sid: pt.sid,
              typeLabel: store.iotPointTypeLabel ? store.iotPointTypeLabel(pt.pointType, this.currentType) : pt.pointType,
              latestValue: online ? pt.latestValue : null,
              valueText,
              updatedAt: pt.updatedAt || '—',
              online,
              commText: online ? '在线' : '中断',
            }
          })
          .filter(Boolean)
      },
      planYears() {
        const defaultYr = store.DEFAULT_PLAN_YEAR || 2026
        const set = new Set((this.waterLevelData || []).map((item) => Number(item.year) || defaultYr))
        return Array.from(set).sort((a, b) => b - a)
      },
      latestPlanYear() {
        return this.planYears.length ? this.planYears[0] : (store.DEFAULT_PLAN_YEAR || 2026)
      },
      selectedYearPlans() {
        const defaultYr = store.DEFAULT_PLAN_YEAR || 2026
        const yr = Number(this.selectedPlanYear) || this.latestPlanYear
        const orderMap = {}
        ;(this.operationConditions || []).forEach((c, idx) => { orderMap[c.name] = idx })
        return (this.waterLevelData || [])
          .filter((item) => Number(item.year || defaultYr) === yr)
          .slice()
          .sort((a, b) => (orderMap[a.condition] ?? 99) - (orderMap[b.condition] ?? 99))
      },
      selectedYearAttachment() {
        const yr = String(Number(this.selectedPlanYear) || this.latestPlanYear)
        return (this.planYearAttachments && this.planYearAttachments[yr]) || null
      },
      usedConditionNames() {
        const yr = Number(this.waterLevelForm && this.waterLevelForm.year) || (store.DEFAULT_PLAN_YEAR || 2026)
        return new Set(
          (this.waterLevelData || [])
            .filter((item) => Number(item.year || (store.DEFAULT_PLAN_YEAR || 2026)) === yr && item.key !== this.waterLevelEditingKey)
            .map((item) => item.condition)
        )
      },
      availableConditionOptions() {
        return (this.operationConditions || [])
          .filter((item) => !this.usedConditionNames.has(item.name) || this.waterLevelForm.condition === item.name)
          .map((item) => ({ label: item.name, value: item.name, key: item.key, start: item.start, end: item.end, source: item.source }))
      },
      canAddWaterLevel() {
        return this.currentType === 'reservoir'
      },
      documentCategoryOptions() {
        const set = new Set(DOCUMENT_CATEGORIES)
        ;(this.documentData || []).forEach((item) => {
          if (item && item.category) set.add(item.category)
        })
        return Array.from(set).map((label) => ({ label, value: label }))
      },
      filteredDocuments() {
        const cat = String((this.documentFilter && this.documentFilter.category) || '').trim()
        const kw = String((this.documentFilter && this.documentFilter.keyword) || '').trim().toLowerCase()
        return (this.documentData || []).filter((item) => {
          if (cat && item.category !== cat) return false
          if (kw) {
            const hay = [item.category, item.name, item.source, item.attachmentName, item.remark]
              .map((v) => String(v || '').toLowerCase())
              .join(' ')
            if (hay.indexOf(kw) === -1) return false
          }
          return true
        })
      },
      hasDocumentFilter() {
        return Boolean(
          String((this.documentFilter && this.documentFilter.category) || '').trim()
          || String((this.documentFilter && this.documentFilter.keyword) || '').trim()
        )
      },
    },
    watch: {
      spatialEditorForm: {
        deep: true,
        handler() {
          if (this.spatialEditorVisible) this.spatialEditorDirty = true
        },
      },
      activeTab(tab) {
        if (tab === 'curves') this.$nextTick(() => this.renderCurveChart())
      },
      curveSelectedId() {
        this.$nextTick(() => this.renderCurveChart())
      },
    },
    mounted() {
      if (!this.curveSelectedId && this.curves[0]) this.curveSelectedId = this.curves[0].id
      if (params.get('editSpatial') === '1') this.openBasicEditor()
      if (this.activeTab === 'curves') this.$nextTick(() => this.renderCurveChart())
    },
    beforeUnmount() {
      this.destroyCurveChart()
    },
    methods: {
      goBack() {
        window.location.href = store.listUrl(this.currentType)
      },
      toggleStatus() {
        const enable = this.info.enabled === false
        const records = store.load()
        const target = records.find((record) => record.id === this.info.id)
        if (!target) return
        target.enabled = enable
        store.save(records)
        this.info.enabled = enable
        ArcoVue.Message.success((enable ? '已启用：' : '已停用：') + this.info.name)
      },
      removeEngineering() {
        const name = this.info.name || '该工程'
        ArcoVue.Modal.confirm({
          title: '删除' + this.typeLabel,
          content: this.info.referenced ? '该工程被方案或任务引用。确定删除「' + name + '」？' : '确定删除「' + name + '」？',
          okText: '删除',
          cancelText: '取消',
          okButtonProps: { status: 'danger' },
          onOk: () => {
            store.save(store.load().filter((record) => record.id !== this.info.id))
            ArcoVue.Message.success('已删除')
            this.goBack()
          },
        })
      },
      spatialStoreName(entity, key) {
        return spatialStore ? spatialStore.nameOf(entity, key) : key
      },
      openCurveUpload(record) {
        const current = record && record.id ? record : null
        const types = CURVE_TYPES[this.currentType] || []
        this.curveUploadMode = current ? 'replace' : 'create'
        this.curveEditingId = current ? current.id : ''
        this.curveForm = {
          type: current ? current.type : types.length === 1 ? types[0] : '',
          fileName: '',
        }
        this.curveUploadVisible = true
      },
      closeCurveUpload() {
        this.curveUploadVisible = false
        this.curveUploadSaving = false
      },
      onCurveFile(event) {
        const file = event.target.files && event.target.files[0]
        this.curveForm.fileName = file ? file.name : ''
      },
      saveCurveUpload() {
        const form = this.curveForm
        const types = CURVE_TYPES[this.currentType] || []
        if (!form.type || !form.fileName) {
          ArcoVue.Message.warning('请选择曲线类型和上传文件')
          return
        }
        if (!types.includes(form.type)) {
          ArcoVue.Message.warning('该工程类型不支持维护所选曲线')
          return
        }
        const duplicate = this.curves.find((item) => item.type === form.type && item.id !== this.curveEditingId)
        if (duplicate) {
          ArcoVue.Message.warning('该工程已有此类型曲线，请使用重新上传替换')
          return
        }
        this.curveUploadSaving = true
        const payload = {
          engineeringId: String(this.info.id),
          type: form.type,
          name: this.info.name + CURVE_TYPE_MAP[form.type].label + '曲线',
          fileName: form.fileName,
          uploader: '当前用户',
          uploadTime: formatCurveTime(new Date()),
          points: [],
        }
        const index = this.curves.findIndex((item) => item.id === this.curveEditingId)
        if (this.curveUploadMode === 'replace' && index !== -1) {
          this.curves.splice(index, 1, { ...this.curves[index], ...payload })
        } else {
          const id = 'CUR-' + Date.now()
          this.curves.unshift({ id, ...payload })
          this.curveSelectedId = id
        }
        this.curveUploadSaving = false
        this.curveUploadVisible = false
        this.persistCurves()
        ArcoVue.Message.success(this.curveUploadMode === 'replace' ? '已替换为当前最终版' : '已上传为当前最终版')
        this.$nextTick(() => this.renderCurveChart())
      },
      persistCurves() {
        if (window.MonitoringPrepStore) window.MonitoringPrepStore.saveCurves(this.info.id, this.curves)
      },
      openCurvePoints(record) {
        this.curvePointEditingId = record.id
        this.curvePointDraft = (record.points || []).map((point, index) => ({
          _key: 'cp-' + index + '-' + Date.now(),
          seq: index + 1,
          x: Number(point[0]),
          y: Number(point[1]),
        }))
        this.curvePointVisible = true
      },
      addCurvePoint() {
        const last = this.curvePointDraft[this.curvePointDraft.length - 1]
        this.curvePointDraft.push({
          _key: 'cp-' + Date.now(),
          seq: this.curvePointDraft.length + 1,
          x: last ? Number(last.x) + 1 : 0,
          y: last ? Number(last.y) : 0,
        })
      },
      removeCurvePoint(index) {
        this.curvePointDraft.splice(index, 1)
        this.curvePointDraft.forEach((row, rowIndex) => { row.seq = rowIndex + 1 })
      },
      saveCurvePoints() {
        const curve = this.curvePointEditing
        if (!curve) return
        const points = this.curvePointDraft
          .filter((row) => Number.isFinite(Number(row.x)) && Number.isFinite(Number(row.y)))
          .map((row) => [Number(row.x), Number(row.y)])
          .sort((a, b) => a[0] - b[0])
        if (!points.length) {
          ArcoVue.Message.warning('请至少保留一个有效曲线点')
          return
        }
        curve.points = points
        this.persistCurves()
        this.curvePointVisible = false
        ArcoVue.Message.success('曲线点已保存')
        this.$nextTick(() => this.renderCurveChart())
      },
      deleteCurve(record) {
        const index = this.curves.findIndex((item) => item.id === record.id)
        if (index === -1) return
        this.curves.splice(index, 1)
        if (this.curveSelectedId === record.id) {
          this.curveSelectedId = this.curves[0] ? this.curves[0].id : ''
          if (!this.curveSelectedId) this.destroyCurveChart()
        }
        this.persistCurves()
        ArcoVue.Message.success('已删除特征曲线')
      },
      destroyCurveChart() {
        if (this._curveChart && window.ProShadcnCharts) ProShadcnCharts.destroy(this._curveChart)
        this._curveChart = null
      },
      renderCurveChart() {
        this.destroyCurveChart()
        const curve = this.selectedCurve
        if (!window.ProShadcnCharts || !this.$refs.curveChart || !curve || !(curve.points || []).length) return
        const meta = CURVE_TYPE_MAP[curve.type]
        this._curveChart = ProShadcnCharts.mountLineChart(this.$refs.curveChart, {
          data: curve.points.map((point) => ({ x: point[0], y: point[1] })),
          height: 280,
          margin: { top: 6, bottom: 22, right: 8 },
          autoMargin: false,
          yLabelMinWidth: 36,
          yLabelMaxWidth: 56,
          curveType: 'linear',
          lineWidth: 2,
          series: [{ key: 'y', label: meta ? meta.y : 'Y', color: 'var(--chart-1)' }],
        })
      },
      onEditMaster(tab) {
        const back = {
          master: 'master',
          typed: 'extend',
          dam: 'dam',
          discharge: 'discharge',
          gates: 'special',
        }[tab] || tab || 'master'
        if (tab === 'master' || tab === 'spatial') {
          this.openBasicEditor()
          return
        }
        window.location.href = store.listUrl(this.currentType, this.info.id, tab, back)
      },
      adminName(townshipKey) {
        if (!spatialStore || !townshipKey) return '余姚市'
        return spatialStore.nameOf('township', townshipKey) || '余姚市'
      },
      reachRecord(reachKey) {
        if (!spatialStore) return null
        return spatialStore.byKey(spatialStore.data.reaches, reachKey)
      },
      zoneNameOfReach(reachKey) {
        const reach = this.reachRecord(reachKey)
        if (!reach || !reach.zoneKey) return '未划区'
        return spatialStore.nameOf('riverZone', reach.zoneKey) || '未划区'
      },
      riverNameOfReach(reachKey) {
        const reach = this.reachRecord(reachKey)
        if (!reach || !reach.riverKey) return '—'
        return spatialStore.nameOf('river', reach.riverKey) || '—'
      },
      basinNameOfReach(reachKey) {
        const reach = this.reachRecord(reachKey)
        if (!reach || !reach.riverKey) return '—'
        const river = spatialStore.byKey(spatialStore.data.rivers, reach.riverKey)
        const names = []
        spatialStore.riverEffectiveBasinKeys(river).forEach((key) => {
          const name = spatialStore.nameOf('basin', key)
          if (name && name !== '—' && names.indexOf(name) === -1) names.push(name)
        })
        if (!names.length && reach.zoneKey) {
          const zone = spatialStore.byKey(spatialStore.data.riverZones, reach.zoneKey)
          const sub = zone && spatialStore.byKey(spatialStore.data.subBasins, zone.subBasinKey)
          const name = sub && sub.basinKey ? spatialStore.nameOf('basin', sub.basinKey) : ''
          if (name && name !== '—') names.push(name)
        }
        return names.length ? names.join('、') : '—'
      },
      zoneSummary(links) {
        return this.lineageSummary(links, 'zone')
      },
      lineageSummary(links, kind) {
        const names = []
        ;(links || []).forEach((link) => {
          const text = kind === 'river'
            ? this.riverNameOfReach(link.reachKey)
            : kind === 'basin'
              ? this.basinNameOfReach(link.reachKey)
              : this.zoneNameOfReach(link.reachKey)
          String(text || '').split('、').forEach((name) => {
            if (name && name !== '—' && names.indexOf(name) === -1) names.push(name)
          })
        })
        if (!names.length) return '待关联河段'
        return names.join('、')
      },
      syncRiverZone(links) {
        if (!this.spatialEditorForm || !spatialStore) return
        const zones = []
        ;(links || []).forEach((link) => {
          const reach = spatialStore.byKey(spatialStore.data.reaches, link.reachKey)
          if (reach && reach.zoneKey && zones.indexOf(reach.zoneKey) === -1) zones.push(reach.zoneKey)
        })
        this.spatialEditorForm.riverZoneKey = zones.length === 1 ? zones[0] : ''
      },
      openBasicEditor() {
        this.basicForm = store.clone(this.info)
        this.openSpatialEditor()
      },
      hydrateCascade(form) {
        if (!spatialStore || !form) return
        if (!form.riverKeys) form.riverKeys = []
        const riverKeys = []
        const basinKeys = []
        const subKeys = []
        ;(form.reachLinks || []).forEach((link) => {
          const reach = spatialStore.byKey(spatialStore.data.reaches, link.reachKey)
          if (!reach || !reach.riverKey) return
          if (riverKeys.indexOf(reach.riverKey) < 0) riverKeys.push(reach.riverKey)
          const river = spatialStore.byKey(spatialStore.data.rivers, reach.riverKey)
          spatialStore.riverEffectiveBasinKeys(river).forEach((key) => {
            if (basinKeys.indexOf(key) < 0) basinKeys.push(key)
          })
          spatialStore.riverEffectiveSubBasinKeys(river).forEach((key) => {
            if (subKeys.indexOf(key) < 0) subKeys.push(key)
          })
          if (reach.zoneKey) {
            const zone = spatialStore.byKey(spatialStore.data.riverZones, reach.zoneKey)
            const sub = zone && spatialStore.byKey(spatialStore.data.subBasins, zone.subBasinKey)
            if (sub && subKeys.indexOf(sub.key) < 0) subKeys.push(sub.key)
            if (sub && sub.basinKey && basinKeys.indexOf(sub.basinKey) < 0) basinKeys.push(sub.basinKey)
          }
        })
        if (!form.basinKey) form.basinKey = basinKeys[0] || ''
        if (!form.subBasinKey && form.basinKey) {
          const matched = subKeys.find((key) => {
            const sub = spatialStore.byKey(spatialStore.data.subBasins, key)
            return sub && sub.basinKey === form.basinKey
          })
          form.subBasinKey = matched || ''
        }
        if (!form.riverKeys.length && form.basinKey) {
          form.riverKeys = riverKeys.filter((key) => {
            const river = spatialStore.byKey(spatialStore.data.rivers, key)
            return river && spatialStore.riverEffectiveBasinKeys(river).indexOf(form.basinKey) >= 0
          })
        }
      },
      onCascadeBasin(value) {
        const form = this.spatialEditorForm
        if (!form) return
        form.basinKey = value || ''
        form.subBasinKey = ''
        form.riverKeys = []
        form.reachLinks = []
        this.syncRiverZone([])
        this.spatialEditorDirty = true
      },
      onCascadeSubBasin(value) {
        const form = this.spatialEditorForm
        if (!form) return
        form.subBasinKey = value || ''
        form.riverKeys = []
        form.reachLinks = []
        this.syncRiverZone([])
        this.spatialEditorDirty = true
      },
      onCascadeRivers(values) {
        const form = this.spatialEditorForm
        if (!form) return
        const keys = values || []
        form.riverKeys = keys
        form.reachLinks = (form.reachLinks || []).filter((link) => {
          const reach = spatialStore.byKey(spatialStore.data.reaches, link.reachKey)
          return reach && keys.indexOf(reach.riverKey) >= 0
        })
        this.syncRiverZone(form.reachLinks)
        this.spatialEditorDirty = true
      },
      openSpatialEditor() {
        const current = loadEngineeringSpatial()
        this.hydrateCascade(current)
        this.spatialEditorForm = spatialStore.clone(current)
        this.spatialEditorDirty = false
        this.spatialEditorVisible = true
      },
      closeSpatialEditor() {
        const leave = () => {
          this.spatialEditorVisible = false
          this.spatialEditorDirty = false
          this.basicForm = null
        }
        if (!this.spatialEditorDirty) return leave()
        ArcoVue.Modal.confirm({
          simple: true,
          titleAlign: 'start',
          modalClass: 'pro-confirm-modal',
          width: 360,
          title: '放弃未保存内容？',
          content: '当前空间关联有未保存修改。',
          okText: '放弃',
          cancelText: '继续编辑',
          onOk: leave,
        })
      },
      saveSpatialEditor() {
        const form = this.basicForm
        if (!this.adminKey) { ArcoVue.Message.warning('请选择行政区划'); return }
        if (form) {
          const missing = this.editorCommonFields.find((field) => field.required && !String(form[field.key] || '').trim())
          if (missing) {
            ArcoVue.Message.warning('请填写' + missing.label)
            return
          }
          const duplicated = store.load().some((record) => record.code === form.code && record.id !== this.info.id)
          if (duplicated) {
            ArcoVue.Message.warning('工程代码已存在，请使用全平台唯一代码')
            return
          }
        }
        this.syncRiverZone(this.spatialEditorForm.reachLinks)
        if (form) {
          form.district = this.adminName(this.spatialEditorForm.townshipKey)
          form.adminRegionKey = this.adminKey
        }
        this.spatialEditorSaving = true
        window.setTimeout(() => {
          if (form) {
            Object.assign(this.info, store.clone(form))
            const records = store.load()
            const index = records.findIndex((record) => record.id === this.info.id && record.type === this.currentType)
            if (index !== -1) records.splice(index, 1, store.clone(this.info))
            store.save(records)
          }
          const id = String(this.info.id || '')
          spatialStore.data.engineeringSpatial[id] = spatialStore.clone(this.spatialEditorForm)
          this.engineeringSpatial = spatialStore.clone(this.spatialEditorForm)
          this.spatialEditorSaving = false
          this.spatialEditorDirty = false
          this.basicForm = null
          this.spatialEditorVisible = false
          ArcoVue.Message.success('基础信息已保存')
        }, 220)
      },
      persistWaterLevels() {
        if (this.currentType === 'reservoir' && this.info && this.info.id) {
          store.saveWaterLevelPlans(this.info.id, this.waterLevelData)
          this.waterLevelData = store.waterLevelPlansOf(this.info.id)
          if (this.planYears.length && !this.planYears.includes(Number(this.selectedPlanYear))) {
            this.selectedPlanYear = this.planYears[0]
          }
        }
      },
      buildYearPlanRows(sourceYear) {
        const defaultYr = store.DEFAULT_PLAN_YEAR || 2026
        const refYr = Number(sourceYear) || this.latestPlanYear
        const refList = (this.waterLevelData || []).filter((item) => Number(item.year || defaultYr) === refYr)
        return (this.operationConditions || []).map((c) => {
          const hit = refList.find((it) => it.condition === c.name || it.conditionKey === c.key)
          return {
            conditionKey: c.key,
            condition: c.name,
            level: hit && hit.level != null ? Number(hit.level) : null,
            upLimit: hit ? (hit.upLimit || '+0.10') : '+0.10',
            downLimit: hit ? (hit.downLimit || '-0.10') : '-0.10',
            start: hit ? (hit.start || c.start) : c.start,
            end: hit ? (hit.end || c.end) : c.end,
            source: hit ? (hit.source || c.source) : c.source,
          }
        })
      },
      onCopyYearPlanChange(srcYear) {
        this.yearPlanForm.rows = this.buildYearPlanRows(srcYear)
      },
      openWaterLevelCreate() {
        const nextYr = this.latestPlanYear + 1
        this.yearPlanMode = 'create'
        this.yearPlanForm = {
          year: nextYr,
          copyFromYear: this.latestPlanYear,
          rows: this.buildYearPlanRows(this.latestPlanYear),
          attachment: null,
          attachmentCleared: false,
        }
        this.yearPlanModalVisible = true
      },
      openYearPlanEdit() {
        const yr = Number(this.selectedPlanYear) || this.latestPlanYear
        const existAtt = this.planYearAttachments && this.planYearAttachments[String(yr)]
        this.yearPlanMode = 'edit'
        this.yearPlanForm = {
          year: yr,
          copyFromYear: yr,
          rows: this.buildYearPlanRows(yr),
          attachment: existAtt ? { ...existAtt } : null,
          attachmentCleared: false,
        }
        this.yearPlanModalVisible = true
      },
      triggerDirectPlanFileUpload() {
        if (this.$refs.planYearDirectFileInput) this.$refs.planYearDirectFileInput.click()
      },
      onDirectPlanFileSelected(event) {
        const file = event.target.files && event.target.files[0]
        event.target.value = ''
        if (!file || !store.savePlanYearAttachment) return
        const yr = Number(this.selectedPlanYear) || this.latestPlanYear
        const payload = {
          year: yr,
          fileName: file.name,
          fileSize: formatDocFileSize(file.size),
          dataUrl: '',
          uploadedAt: formatStamp(new Date()),
        }
        const finalize = () => {
          store.savePlanYearAttachment(this.info.id, yr, payload)
          this.planYearAttachments = store.planYearAttachmentsOf(this.info.id)
          ArcoVue.Message.success(`已上传 ${yr} 年度控运计划附件：${file.name}`)
        }
        if (file.size <= 2 * 1024 * 1024 && typeof FileReader !== 'undefined') {
          const reader = new FileReader()
          reader.onload = () => {
            if (typeof reader.result === 'string') payload.dataUrl = reader.result
            finalize()
          }
          reader.onerror = () => finalize()
          reader.readAsDataURL(file)
        } else {
          finalize()
        }
      },
      onModalPlanFileSelected(event) {
        const file = event.target.files && event.target.files[0]
        event.target.value = ''
        if (!file) return
        const att = {
          fileName: file.name,
          fileSize: formatDocFileSize(file.size),
          dataUrl: '',
          uploadedAt: formatStamp(new Date()),
        }
        this.yearPlanForm.attachment = att
        this.yearPlanForm.attachmentCleared = false
        if (file.size <= 2 * 1024 * 1024 && typeof FileReader !== 'undefined') {
          const reader = new FileReader()
          reader.onload = () => {
            if (typeof reader.result === 'string' && this.yearPlanForm.attachment === att) {
              this.yearPlanForm.attachment = { ...att, dataUrl: reader.result }
            }
          }
          reader.readAsDataURL(file)
        }
      },
      clearModalPlanAttachment() {
        this.yearPlanForm.attachment = null
        this.yearPlanForm.attachmentCleared = true
        if (this.$refs.yearPlanModalFileInput) this.$refs.yearPlanModalFileInput.value = ''
      },
      downloadPlanYearAttachment(att) {
        if (!att || !att.fileName) return
        const a = document.createElement('a')
        let revokeUrl = ''
        if (att.dataUrl && att.dataUrl.startsWith('data:')) {
          a.href = att.dataUrl
        } else {
          const content = [
            `工程名称：${this.info.name || ''}`,
            `控运年度：${att.year || this.selectedPlanYear} 年`,
            `附件名称：${att.fileName}`,
            `上传时间：${att.uploadedAt || '—'}`,
          ].join('\n')
          const blob = new Blob([content], { type: 'text/plain;charset=utf-8' })
          revokeUrl = URL.createObjectURL(blob)
          a.href = revokeUrl
        }
        a.download = att.fileName
        document.body.appendChild(a)
        a.click()
        document.body.removeChild(a)
        if (revokeUrl) setTimeout(() => URL.revokeObjectURL(revokeUrl), 1000)
        ArcoVue.Message.success('已开始下载：' + att.fileName)
      },
      removeSelectedYearAttachment() {
        if (!store.removePlanYearAttachment) return
        const yr = Number(this.selectedPlanYear) || this.latestPlanYear
        store.removePlanYearAttachment(this.info.id, yr)
        this.planYearAttachments = store.planYearAttachmentsOf(this.info.id)
        ArcoVue.Message.success(`已移除 ${yr} 年度控运计划附件`)
      },
      saveYearPlan() {
        const yr = Number(this.yearPlanForm.year)
        if (!Number.isInteger(yr) || yr < 2000 || yr > 2099) {
          ArcoVue.Message.warning('请填写有效的归属年份（如 2027）')
          return
        }
        if (this.yearPlanMode === 'create' && this.planYears.includes(yr)) {
          ArcoVue.Message.warning(`${yr} 年度控运计划已存在，请更换年份或切换至该年度直接编辑`)
          return
        }
        const rows = this.yearPlanForm.rows || []
        const missing = rows.find((r) => r.level === null || r.level === '' || !Number.isFinite(Number(r.level)))
        if (missing) {
          ArcoVue.Message.warning(`请填写「${missing.condition}」的控制水位`)
          return
        }
        const defaultYr = store.DEFAULT_PLAN_YEAR || 2026
        const kept = (this.waterLevelData || []).filter((item) => Number(item.year || defaultYr) !== yr)
        const created = rows.map((r, idx) => ({
          key: `water-${yr}-${r.conditionKey || idx}`,
          year: yr,
          conditionKey: r.conditionKey,
          condition: r.condition,
          level: Number(r.level),
          upLimit: String(r.upLimit || '+0.10').trim(),
          downLimit: String(r.downLimit || '-0.10').trim(),
          start: String(r.start || '').trim(),
          end: String(r.end || '').trim(),
          source: String(r.source || '调度规程').trim(),
          order: idx,
        }))
        this.waterLevelData = kept.concat(created)
        this.persistWaterLevels()
        if (this.yearPlanForm.attachment && this.yearPlanForm.attachment.fileName && store.savePlanYearAttachment) {
          store.savePlanYearAttachment(this.info.id, yr, this.yearPlanForm.attachment)
          this.planYearAttachments = store.planYearAttachmentsOf(this.info.id)
        } else if (this.yearPlanForm.attachmentCleared && store.removePlanYearAttachment) {
          store.removePlanYearAttachment(this.info.id, yr)
          this.planYearAttachments = store.planYearAttachmentsOf(this.info.id)
        }
        this.selectedPlanYear = yr
        this.yearPlanModalVisible = false
        ArcoVue.Message.success(this.yearPlanMode === 'create' ? `已新增 ${yr} 年度控运计划（${created.length} 个控运时期）` : `已保存 ${yr} 年度控运计划`)
      },
      deleteSelectedYearPlans() {
        if (this.planYears.length <= 1) {
          ArcoVue.Message.warning('至少须保留 1 个年度的控运计划')
          return
        }
        const defaultYr = store.DEFAULT_PLAN_YEAR || 2026
        const yr = Number(this.selectedPlanYear)
        this.waterLevelData = (this.waterLevelData || []).filter((item) => Number(item.year || defaultYr) !== yr)
        this.persistWaterLevels()
        if (store.removePlanYearAttachment) {
          store.removePlanYearAttachment(this.info.id, yr)
          this.planYearAttachments = store.planYearAttachmentsOf(this.info.id)
        }
        this.selectedPlanYear = this.latestPlanYear
        ArcoVue.Message.success(`已删除 ${yr} 年度控运计划`)
      },
      openWaterLevelEdit(record) {
        this.waterLevelMode = 'edit'
        this.waterLevelEditingKey = record.key
        this.waterLevelForm = { ...record, year: Number(record.year) || (store.DEFAULT_PLAN_YEAR || 2026) }
        this.waterLevelModalVisible = true
      },
      saveWaterLevel() {
        const yr = Number(this.waterLevelForm.year)
        if (!Number.isInteger(yr) || yr < 2000 || yr > 2099) {
          ArcoVue.Message.warning('请填写有效的归属年份（如 2026）')
          return
        }
        if (!this.waterLevelForm.condition || this.waterLevelForm.level === null || this.waterLevelForm.level === '') {
          ArcoVue.Message.warning('请选择控运时期并填写控制水位')
          return
        }
        const fixed = (this.operationConditions || []).some((item) => item.name === this.waterLevelForm.condition)
        if (!fixed) {
          ArcoVue.Message.warning('控运时期名称须为固定枚举项，不可自定义')
          return
        }
        const defaultYr = store.DEFAULT_PLAN_YEAR || 2026
        const duplicate = this.waterLevelData.some(
          (item) => Number(item.year || defaultYr) === yr && item.condition === this.waterLevelForm.condition && item.key !== this.waterLevelEditingKey
        )
        if (duplicate) {
          ArcoVue.Message.warning(`${yr} 年该控运时期已存在，不可重复`)
          return
        }
        const recipe = (this.operationConditions || []).find((item) => item.name === this.waterLevelForm.condition)
        const next = {
          ...this.waterLevelForm,
          year: yr,
          conditionKey: recipe ? recipe.key : this.waterLevelForm.conditionKey,
          condition: recipe ? recipe.name : this.waterLevelForm.condition,
        }
        if (this.waterLevelMode === 'create') {
          this.waterLevelData.push({ ...next, key: `water-${yr}-${recipe ? recipe.key : Date.now()}` })
        } else {
          const index = this.waterLevelData.findIndex((item) => item.key === this.waterLevelEditingKey)
          if (index !== -1) this.waterLevelData.splice(index, 1, { ...next, key: this.waterLevelEditingKey })
        }
        this.persistWaterLevels()
        this.waterLevelModalVisible = false
        ArcoVue.Message.success(this.waterLevelMode === 'create' ? `${yr} 年控运计划已新增` : `${yr} 年控运计划已保存`)
      },
      deleteWaterLevel(record) {
        const index = this.waterLevelData.findIndex((item) => item.key === record.key)
        if (index !== -1) {
          this.waterLevelData.splice(index, 1)
          this.persistWaterLevels()
          ArcoVue.Message.success('控运计划已删除')
        }
      },
      openResponsibilityEdit(record) {
        this.responsibilityEditingKey = record.key
        this.responsibilityForm = { ...record }
        this.responsibilityModalVisible = true
      },
      saveResponsibility() {
        const form = this.responsibilityForm
        if (![form.role, form.person, form.unit, form.period].every((value) => String(value || '').trim())) {
          ArcoVue.Message.warning('请填写责任角色、人员、责任单位和有效期')
          return
        }
        const index = this.responsibilityData.findIndex((item) => item.key === this.responsibilityEditingKey)
        if (index !== -1) this.responsibilityData.splice(index, 1, { ...form })
        this.responsibilityModalVisible = false
        ArcoVue.Message.success('责任角色已保存')
      },
      persistDocuments() {
        writeArchiveExtra(this.info.id, { documents: this.documentData })
      },
      resetDocumentFilter() {
        this.documentFilter = { category: '', keyword: '' }
      },
      openDocumentDetail(record) {
        this.documentDetailRecord = record ? { ...record } : null
        this.documentDetailVisible = true
      },
      openDocumentCreate() {
        const now = new Date()
        const today = now.getFullYear() + '-' + String(now.getMonth() + 1).padStart(2, '0') + '-' + String(now.getDate()).padStart(2, '0')
        this.documentMode = 'create'
        this.documentEditingKey = ''
        this.documentForm = {
          category: '',
          name: '',
          date: today,
          source: '',
          attachmentName: '',
          attachmentSize: '',
          attachmentDataUrl: '',
          uploadedAt: '',
          remark: '',
        }
        this.documentModalVisible = true
      },
      openDocumentEdit(record) {
        this.documentMode = 'edit'
        this.documentEditingKey = record.key
        this.documentForm = Object.assign({
          category: '',
          name: '',
          date: '',
          source: '',
          attachmentName: '',
          attachmentSize: '',
          attachmentDataUrl: '',
          uploadedAt: '',
          remark: '',
        }, record)
        this.documentModalVisible = true
      },
      saveDocument() {
        const category = String(this.documentForm.category || '').trim()
        const name = String(this.documentForm.name || '').trim()
        if (!category || !name) {
          ArcoVue.Message.warning('请填写资料类别和资料名称')
          return
        }
        const payload = {
          category,
          name,
          date: this.documentForm.date || '',
          source: String(this.documentForm.source || '').trim(),
          attachmentName: this.documentForm.attachmentName || '',
          attachmentSize: this.documentForm.attachmentSize || '',
          attachmentDataUrl: this.documentForm.attachmentDataUrl || '',
          uploadedAt: this.documentForm.uploadedAt || '',
          remark: String(this.documentForm.remark || '').trim(),
        }
        if (this.documentMode === 'create') {
          this.documentData.unshift(Object.assign({ key: 'document-' + Date.now() }, payload))
        } else {
          const index = this.documentData.findIndex((item) => item.key === this.documentEditingKey)
          if (index !== -1) this.documentData.splice(index, 1, Object.assign({ key: this.documentEditingKey }, payload))
        }
        this.persistDocuments()
        this.documentModalVisible = false
        ArcoVue.Message.success(this.documentMode === 'create' ? '资料文档已新增' : '资料文档已保存')
      },
      deleteDocument(record) {
        const index = this.documentData.findIndex((item) => item.key === record.key)
        if (index === -1) return
        this.documentData.splice(index, 1)
        this.persistDocuments()
        if (this.documentDetailRecord && this.documentDetailRecord.key === record.key) {
          this.documentDetailVisible = false
          this.documentDetailRecord = null
        }
        ArcoVue.Message.success('资料文档已删除')
      },
      onDocumentFileSelected(event) {
        const file = event.target.files && event.target.files[0]
        if (!file) return
        this.documentForm.attachmentName = file.name
        this.documentForm.attachmentSize = formatDocFileSize(file.size)
        this.documentForm.uploadedAt = formatStamp(new Date())
        this.documentForm.attachmentDataUrl = ''
        if (file.size <= 1.5 * 1024 * 1024 && typeof FileReader !== 'undefined') {
          const reader = new FileReader()
          reader.onload = () => {
            if (typeof reader.result === 'string') {
              this.documentForm.attachmentDataUrl = reader.result
            }
          }
          reader.readAsDataURL(file)
        }
        event.target.value = ''
      },
      clearDocumentAttachment() {
        this.documentForm.attachmentName = ''
        this.documentForm.attachmentSize = ''
        this.documentForm.attachmentDataUrl = ''
        this.documentForm.uploadedAt = ''
        if (this.$refs.documentFileInput) this.$refs.documentFileInput.value = ''
      },
      downloadDocumentAttachment(record) {
        if (!record || !record.attachmentName) return
        const a = document.createElement('a')
        let revokeUrl = ''
        if (record.attachmentDataUrl && record.attachmentDataUrl.startsWith('data:')) {
          a.href = record.attachmentDataUrl
        } else {
          const content = [
            `工程名称：${this.info.name || ''}`,
            `资料类别：${record.category || ''}`,
            `资料名称：${record.name || ''}`,
            `批准日期：${record.date || '—'}`,
            `资料来源：${record.source || '—'}`,
            `附件文件：${record.attachmentName}`,
          ].join('\n')
          const blob = new Blob([content], { type: 'text/plain;charset=utf-8' })
          revokeUrl = URL.createObjectURL(blob)
          a.href = revokeUrl
        }
        a.download = record.attachmentName
        document.body.appendChild(a)
        a.click()
        document.body.removeChild(a)
        if (revokeUrl) setTimeout(() => URL.revokeObjectURL(revokeUrl), 1000)
        ArcoVue.Message.success('已开始下载：' + record.attachmentName)
      },
      displayStructureField(record, field) {
        return store.display(record, field)
      },
      elevationText(value) {
        if (value === null || value === undefined || value === '') return '—'
        const number = Number(value)
        return Number.isFinite(number) ? String(number) : '—'
      },
      sectionNames(keys) {
        const list = keys || []
        if (!list.length) return '—'
        return list.map((key) => {
          const section = spatialStore && spatialStore.byKey
            ? spatialStore.byKey(spatialStore.data.sections, key)
            : null
          return section ? section.name : key
        }).join('、')
      },
      stationCategory(station) {
        if (!station) return STATION_TYPE_LABEL.unknown
        const sites = window.HydrologyDataset && window.HydrologyDataset.sites
        const type = sites && sites.typeOf ? sites.typeOf(station) : station.category
        return STATION_TYPE_LABEL[type] || STATION_TYPE_LABEL.unknown
      },
      stationPoints(station) {
        if (!station) return []
        if (window.HydrologyDataset && window.HydrologyDataset.sites) {
          return window.HydrologyDataset.sites.points(station)
        }
        const devices = station.devices || []
        return ['rain', 'level', 'flow', 'velocity'].filter((type) => devices.some((device) => device.type === type))
      },
      persistSegments() {
        writeArchiveExtra(this.info.id, { segments: this.segmentData, segmentsSchemaV2: true })
      },
      emptySegmentForm() {
        return {
          segment: '',
          startStake: '',
          endStake: '',
          lengthKm: null,
          protectedArea: null,
          protectedPop: null,
          indicator: '设计 / 实测',
          designCrest: null,
          actualCrest: null,
          floodLevel: this.info.designFloodLevel === null || this.info.designFloodLevel === undefined ? null : Number(this.info.designFloodLevel),
          surveyDate: '',
          sectionKeys: [],
        }
      },
      openSegmentCreate() {
        this.segmentMode = 'create'
        this.segmentEditingKey = ''
        this.segmentForm = this.emptySegmentForm()
        this.segmentModalVisible = true
      },
      openSegmentEdit(record) {
        this.segmentMode = 'edit'
        this.segmentEditingKey = record.key
        this.segmentForm = {
          segment: record.segment,
          startStake: record.startStake,
          endStake: record.endStake,
          lengthKm: record.lengthKm === undefined ? null : record.lengthKm,
          protectedArea: record.protectedArea === undefined ? null : record.protectedArea,
          protectedPop: record.protectedPop === undefined ? null : record.protectedPop,
          indicator: record.indicator || '设计 / 实测',
          designCrest: record.designCrest,
          actualCrest: record.actualCrest,
          floodLevel: record.floodLevel,
          surveyDate: record.surveyDate || '',
          sectionKeys: (record.sectionKeys || []).slice(),
        }
        this.segmentModalVisible = true
      },
      saveSegment() {
        const form = this.segmentForm
        if (!String(form.segment || '').trim() || !String(form.startStake || '').trim() || !String(form.endStake || '').trim()) {
          ArcoVue.Message.warning('请填写堤段名称和起止桩号')
          return
        }
        const prevRow = this.segmentMode === 'edit'
          ? (this.segmentData.find((item) => item.key === this.segmentEditingKey) || {})
          : {}
        const numOrNull = (v) => (v === '' || v === undefined || v === null ? null : Number(v))
        const payload = {
          ...prevRow,
          segment: String(form.segment).trim(),
          startStake: String(form.startStake).trim(),
          endStake: String(form.endStake).trim(),
          lengthKm: numOrNull(form.lengthKm),
          protectedArea: numOrNull(form.protectedArea),
          protectedPop: numOrNull(form.protectedPop),
          indicator: form.indicator || '设计 / 实测',
          designCrest: numOrNull(form.designCrest),
          actualCrest: numOrNull(form.actualCrest),
          floodLevel: numOrNull(form.floodLevel),
          surveyDate: form.surveyDate || '',
          repStationCode: prevRow.repStationCode != null ? String(prevRow.repStationCode) : '',
          refStationCodes: Array.isArray(prevRow.refStationCodes) ? prevRow.refStationCodes.slice() : [],
          sectionKeys: (form.sectionKeys || []).slice(),
        }
        if (this.segmentMode === 'create') {
          this.segmentData.push(Object.assign({ key: 'seg-' + Date.now() }, payload))
        } else {
          const index = this.segmentData.findIndex((item) => item.key === this.segmentEditingKey)
          if (index !== -1) this.segmentData.splice(index, 1, Object.assign({ key: this.segmentEditingKey }, payload))
        }
        this.persistSegments()
        this.videoCatalog = loadVideoCatalog()
        this.segmentModalVisible = false
        ArcoVue.Message.success(this.segmentMode === 'create' ? '堤段沿程资料已新增，请前往「实时监测」配置代表水位站与监控' : '堤段沿程资料已保存')
      },
      deleteSegment(record) {
        const index = this.segmentData.findIndex((item) => item.key === record.key)
        if (index === -1) return
        this.segmentData.splice(index, 1)
        this.persistSegments()
        if (window.VideoStore && typeof window.VideoStore.removeLeveeSegmentBindings === 'function') {
          window.VideoStore.removeLeveeSegmentBindings(this.info.id, record.key)
          this.videoCatalog = loadVideoCatalog()
        }
        ArcoVue.Message.success('堤段及对应监测关联已删除')
      },
      repStationSectionText(code) {
        const c = String(code || '').trim()
        if (!c) return ''
        const st = this.stationCatalog.find((s) => String(s.code) === c)
        const sec = st ? this.stationEnabledSection(st) : null
        return sec ? `${sec.name}（${sec.code || sec.key}）` : ''
      },
      openMonitorEditor(focusSegKey) {
        this.videoCatalog = loadVideoCatalog()
        if (this.currentType === 'levee') {
          const vs = window.VideoStore
          const vidPack = (vs && typeof vs.leveeBindingsForArchive === 'function')
            ? vs.leveeBindingsForArchive(this.info.id)
            : { commonIds: (this.monitorLinks.videoIds || []).slice(), segmentMap: {} }
          const existing = Array.isArray(this.monitorLinks.stationBindings) ? this.monitorLinks.stationBindings : []
          const extraRefCodes = Array.from(new Set(
            existing
              .filter((b) => b && b.code && b.role === 'reference')
              .map((b) => String(b.code))
          ))
          this.leveeMonitorForm = {
            segments: this.segmentData.map((seg) => ({
              key: seg.key,
              segment: seg.segment,
              stakes: (seg.startStake || '—') + '—' + (seg.endStake || '—'),
              repStationCode: seg.repStationCode ? String(seg.repStationCode) : '',
              refStationCodes: Array.isArray(seg.refStationCodes) ? seg.refStationCodes.map(String) : [],
              videoIds: Array.isArray(vidPack.segmentMap[seg.key]) ? vidPack.segmentMap[seg.key].slice() : [],
            })),
            extraRefCodes,
            commonVideoIds: Array.isArray(vidPack.commonIds) ? vidPack.commonIds.slice() : [],
            focusSegmentKey: typeof focusSegKey === 'string' ? focusSegKey : '',
          }
          this.monitorModalVisible = true
          return
        }
        const schema = this.currentRoleSchema
        const existing = Array.isArray(this.monitorLinks.stationBindings) ? this.monitorLinks.stationBindings : []
        const iotList = Array.isArray(this.monitorLinks.iotBindings) ? this.monitorLinks.iotBindings : []
        const swHit = iotList.find((b) => b && b.pointType === 'switch-status')
        const cntHit = iotList.find((b) => b && b.pointType === 'open-count')
        const coreSlots = {}
        const coreRoles = (schema.coreSlots || []).map((s) => s.role)
        const extraRoles = (schema.extraSlots || []).map((s) => s.role)
        ;(schema.coreSlots || []).forEach((slot) => {
          const hit = existing.find((b) => {
            if (!b || !b.code) return false
            if (b.role === slot.role) return true
            if (slot.isPrimary && (b.isPrimary || b.role === 'primary-station')) return true
            if (slot.role === 'reservoir-main' && b.role === 'reservoir-level') return true
            return false
          })
          coreSlots[slot.role] = hit ? String(hit.code) : ''
        })
        const extraSlots = {}
        ;(schema.extraSlots || []).forEach((slot) => {
          const matched = existing
            .filter((b) => {
              if (!b || !b.code) return false
              if (b.role === slot.role) return true
              if (slot.role === 'reference' && !coreRoles.includes(b.role) && !extraRoles.includes(b.role) && !b.isPrimary && b.role !== 'primary-station') {
                return true
              }
              return false
            })
            .map((b) => String(b.code))
          extraSlots[slot.role] = Array.from(new Set(matched))
        })
        this.monitorForm = {
          coreSlots,
          extraSlots,
          videoIds: (this.monitorLinks.videoIds || []).slice(),
          iotSwitchPointId: swHit ? swHit.pointId : '',
          iotCountPointId: cntHit ? cntHit.pointId : '',
        }
        this.monitorModalVisible = true
      },
      stationEnabledSection(station) {
        if (!station) return null
        const spatial = window.SpatialArchive
        const secs = (spatial && spatial.data && Array.isArray(spatial.data.sections)) ? spatial.data.sections : []
        const hit = secs.find((s) => s && s.status !== 'disabled' && (
          (station.sectionKey && s.key === station.sectionKey)
          || (station.sectionCode && s.code === station.sectionCode)
          || (Array.isArray(s.stations) && s.stations.some((st) => st && String(st.code) === String(station.code)))
        ))
        return hit || null
      },
      stationSectionLabel(station) {
        const hit = this.stationEnabledSection(station)
        return hit ? hit.name : ''
      },
      isTideStation(station) {
        if (!station) return false
        const cats = Array.isArray(station.categories) ? station.categories : []
        if (cats.indexOf('tide') !== -1) return true
        if (station.category === 'tide') return true
        const catLabel = this.stationCategory(station)
        return /潮位/.test(catLabel || '') || /潮位|三江口|镇海|宁波/.test(station.name || '')
      },
      slotStationOptions(slot, currentVal) {
        const curList = Array.isArray(currentVal) ? currentVal.map(String) : (currentVal ? [String(currentVal)] : [])
        const pointType = slot && slot.pointType
        const allowTide = Boolean(slot && slot.allowTide)
        const preferSec = Boolean(slot && slot.preferSection)
        const list = (this.stationCatalog || []).filter((st) => {
          if (!st || !st.code) return false
          if (curList.includes(String(st.code))) return true
          if (!pointType) return true
          const pts = this.stationPoints(st)
          if (pts.indexOf(pointType) !== -1) return true
          if (allowTide && this.isTideStation(st)) return true
          return false
        })
        if (preferSec) {
          list.sort((a, b) => {
            const sa = this.stationSectionLabel(a) ? 0 : 1
            const sb = this.stationSectionLabel(b) ? 0 : 1
            return sa - sb
          })
        } else if (allowTide) {
          list.sort((a, b) => (this.isTideStation(a) ? 0 : 1) - (this.isTideStation(b) ? 0 : 1))
        }
        return list.map((st) => {
          const pts = this.stationPoints(st)
          const isTide = allowTide && this.isTideStation(st)
          const secName = preferSec ? this.stationSectionLabel(st) : ''
          const missTip = pointType && pts.indexOf(pointType) === -1 && !isTide ? ' [缺少对应测项]' : ''
          const metaParts = [st.code]
          if (isTide) metaParts.push('潮位站')
          if (secName) metaParts.push(secName)
          return {
            label: `${st.name}（${metaParts.join(' · ')}）${missTip}`,
            value: String(st.code),
          }
        })
      },
      monitorStationItems(code) {
        const station = this.stationCatalog.find((item) => item.code === code)
        if (!station) return []
        const devices = Array.isArray(station.devices) ? station.devices.filter((d) => d && d.enabled !== false) : []
        if (devices.length) {
          return devices.map((d, idx) => {
            const meta = POINT_ITEM_META[d.type] || { label: d.type || '测项', color: 'gray' }
            const rawName = String(d.name || '').trim()
            const shortBase = rawName.includes('·') ? rawName.split('·').pop().trim() : (rawName || meta.label)
            const label = shortBase + (d.isSecondChannel ? '（备）' : '')
            return {
              key: d.uid || `${code}-${idx}`,
              label,
              fullName: rawName || label,
              color: meta.color,
            }
          })
        }
        return this.stationPoints(station).map((type) => {
          const meta = POINT_ITEM_META[type] || { label: type, color: 'gray' }
          return { key: `${code}-${type}`, label: meta.label, fullName: meta.label, color: meta.color }
        })
      },
      monitorStationName(code) {
        const st = this.stationCatalog.find((item) => item.code === code)
        return st ? `${st.name}（${code}）` : code
      },
      openStationDetail(code) {
        if (!code) return
        window.open(`./monitoring-bindings.html?code=${encodeURIComponent(code)}`, '_blank')
      },
      clearCoreMonitorSlot(role) {
        if (!role || !this.monitorForm || !this.monitorForm.coreSlots) return
        this.monitorForm.coreSlots[role] = ''
      },
      removeMonitorStationBinding(record) {
        if (!record || !record.code) return
        if (record.isRequired) {
          ArcoVue.Message.warning(`「${record.roleLabel}」为核心必选角色，请在「维护关联」中更换测站`)
          return
        }
        const nextBindings = (this.monitorLinks.stationBindings || []).filter(
          (b) => !(String(b.code) === String(record.code) && (b.role || 'reference') === record.role)
        )
        const nextCodes = Array.from(new Set(nextBindings.map((b) => String(b.code))))
        this.monitorLinks = {
          ...this.monitorLinks,
          stationCodes: nextCodes,
          stationBindings: nextBindings,
        }
        writeArchiveExtra(this.info.id, { monitor: this.monitorLinks })
        ArcoVue.Message.success(`已移除「${record.name}」的关联`)
      },
      removeLeveeVideoBinding(record) {
        if (!record || !record.cameraId) return
        const vs = window.VideoStore
        if (vs && typeof vs.leveeBindingsForArchive === 'function' && typeof vs.syncLeveeCameras === 'function') {
          const pack = vs.leveeBindingsForArchive(this.info.id)
          const commonIds = (pack.commonIds || []).slice()
          const segmentMap = {}
          const segmentNameMap = {}
          this.segmentData.forEach((s) => {
            segmentMap[s.key] = (pack.segmentMap[s.key] || []).slice()
            segmentNameMap[s.key] = s.segment
          })
          if (record.scopeType === 'segment' && record.segmentKey && Array.isArray(segmentMap[record.segmentKey])) {
            segmentMap[record.segmentKey] = segmentMap[record.segmentKey].filter((id) => id !== record.cameraId)
          } else {
            const idx = commonIds.indexOf(record.cameraId)
            if (idx !== -1) commonIds.splice(idx, 1)
          }
          vs.syncLeveeCameras(this.info.id, this.info.name, { commonIds, segmentMap, segmentNameMap })
          this.videoCatalog = loadVideoCatalog()
          const allIds = Array.from(new Set(commonIds.concat(...Object.values(segmentMap))))
          this.monitorLinks = { ...this.monitorLinks, videoIds: allIds, videoStoreSynced: true }
          writeArchiveExtra(this.info.id, { monitor: this.monitorLinks })
          ArcoVue.Message.success(`已移除「${record.name}」的视频关联`)
        }
      },
      saveMonitorLinks() {
        if (this.currentType === 'levee') {
          const form = this.leveeMonitorForm || { segments: [], extraRefCodes: [], commonVideoIds: [] }
          const formSegs = Array.isArray(form.segments) ? form.segments : []
          // 1) 校验每个堤段均已选择有效的代表水位站（含水位测项且关联启用断面）
          for (let i = 0; i < formSegs.length; i += 1) {
            const s = formSegs[i]
            const repCode = String(s.repStationCode || '').trim()
            const repSt = repCode ? this.stationCatalog.find((x) => String(x.code) === repCode) : null
            const repSec = repSt ? this.stationEnabledSection(repSt) : null
            if (!repCode || !repSt || !repSec) {
              ArcoVue.Message.warning(`请为「${s.segment}」选择已关联启用断面的代表水位站`)
              return
            }
          }
          // 2) 更新各堤段的代表水位站、本段参考测站，并自动确保代表站所属断面包含在关联断面中
          const segmentMap = {}
          const segmentNameMap = {}
          const nextSegs = this.segmentData.map((orig) => {
            const edited = formSegs.find((x) => x.key === orig.key)
            if (!edited) return orig
            const repCode = String(edited.repStationCode || '').trim()
            const repSt = this.stationCatalog.find((x) => String(x.code) === repCode)
            const repSec = repSt ? this.stationEnabledSection(repSt) : null
            const secKeys = Array.isArray(orig.sectionKeys) ? orig.sectionKeys.slice() : []
            if (repSec && repSec.key && secKeys.indexOf(repSec.key) === -1) {
              secKeys.push(repSec.key)
            }
            const refCodes = Array.from(new Set(
              (Array.isArray(edited.refStationCodes) ? edited.refStationCodes : [])
                .map((c) => String(c || '').trim())
                .filter((c) => c && c !== repCode)
            ))
            segmentMap[orig.key] = Array.from(new Set((Array.isArray(edited.videoIds) ? edited.videoIds : []).map(String).filter(Boolean)))
            segmentNameMap[orig.key] = orig.segment
            return {
              ...orig,
              repStationCode: repCode,
              refStationCodes: refCodes,
              sectionKeys: secKeys,
            }
          })
          this.segmentData = nextSegs
          this.persistSegments()

          // 3) 保存工程级补充参考测站
          const existing = Array.isArray(this.monitorLinks.stationBindings) ? this.monitorLinks.stationBindings : []
          const extraRefCodes = Array.from(new Set((Array.isArray(form.extraRefCodes) ? form.extraRefCodes : []).map(String).filter(Boolean)))
          const bindings = extraRefCodes.map((code) => {
            const prev = existing.find((b) => b && String(b.code) === code && b.role === 'reference')
            return { code, role: 'reference', isPrimary: false, note: (prev && prev.note) || '' }
          })

          // 4) 双向同步堤段专属视频 + 整条堤防通用视频至 VideoStore
          const commonIds = Array.from(new Set((Array.isArray(form.commonVideoIds) ? form.commonVideoIds : []).map(String).filter(Boolean)))
          if (window.VideoStore && typeof window.VideoStore.syncLeveeCameras === 'function') {
            window.VideoStore.syncLeveeCameras(String(this.info.id), this.info.name, {
              commonIds,
              segmentMap,
              segmentNameMap,
            })
            this.videoCatalog = loadVideoCatalog()
          }
          const allVideoIds = Array.from(new Set(commonIds.concat(...Object.values(segmentMap))))
          this.monitorLinks = {
            stationCodes: extraRefCodes,
            stationBindings: bindings,
            videoIds: allVideoIds,
            videoStoreSynced: true,
            iotBindings: [],
          }
          writeArchiveExtra(this.info.id, { monitor: this.monitorLinks })
          this.monitorModalVisible = false
          ArcoVue.Message.success('堤防监测关联配置已保存')
          return
        }
        const schema = this.currentRoleSchema
        const coreSlots = this.monitorForm.coreSlots || {}
        const extraSlots = this.monitorForm.extraSlots || {}
        const existing = Array.isArray(this.monitorLinks.stationBindings) ? this.monitorLinks.stationBindings : []

        // 1) 必填核心槽位校验
        for (let i = 0; i < (schema.coreSlots || []).length; i += 1) {
          const slot = schema.coreSlots[i]
          if (slot.required && !coreSlots[slot.role]) {
            ArcoVue.Message.warning(`请选择「${slot.label}」`)
            return
          }
        }
        // 2) 同类互斥槽位校验（如闸上/闸下、站前/出水池不可选同一站）
        if (this.currentType === 'sluice' && coreSlots['upstream-level'] && coreSlots['upstream-level'] === coreSlots['downstream-level']) {
          ArcoVue.Message.warning('「闸上 / 内河水位」与「闸下 / 外江潮水位」不能为同一测站')
          return
        }
        if (this.currentType === 'pump' && coreSlots['intake-level'] && coreSlots['intake-level'] === coreSlots['outlet-level']) {
          ArcoVue.Message.warning('「站前 / 进水池水位」与「出水池 / 外河水位」不能为同一测站')
          return
        }

        const bindings = []
        const coreUsedCodes = new Set()
        ;(schema.coreSlots || []).forEach((slot) => {
          const code = String(coreSlots[slot.role] || '').trim()
          if (!code) return
          coreUsedCodes.add(code)
          const prev = existing.find((b) => b && String(b.code) === code && b.role === slot.role)
          const st = this.stationCatalog.find((x) => String(x.code) === code)
          const secName = slot.preferSection ? this.stationSectionLabel(st) : ''
          const autoNote = secName ? `${st ? st.name : code}（${secName}）` : (prev && prev.note) || ''
          bindings.push({
            code,
            role: slot.role,
            isPrimary: !!slot.isPrimary,
            note: (prev && prev.note) || autoNote,
          })
        })
        ;(schema.extraSlots || []).forEach((slot) => {
          const arr = Array.isArray(extraSlots[slot.role]) ? extraSlots[slot.role] : []
          arr.forEach((rawCode) => {
            const code = String(rawCode || '').trim()
            if (!code) return
            if (slot.role === 'reference' && coreUsedCodes.has(code)) return
            if (slot.role === 'section-level' && coreSlots['levee-rep-level'] === code) return
            if (bindings.some((b) => b.code === code && b.role === slot.role)) return
            const prev = existing.find((b) => b && String(b.code) === code && b.role === slot.role)
            const st = this.stationCatalog.find((x) => String(x.code) === code)
            const secName = slot.preferSection ? this.stationSectionLabel(st) : ''
            bindings.push({
              code,
              role: slot.role,
              isPrimary: false,
              note: (prev && prev.note) || (secName ? `${st ? st.name : code}（${secName}）` : ''),
            })
          })
        })

        const codes = Array.from(new Set(bindings.map((b) => b.code)))
        const iotBindings = []
        if (this.supportsDispatchIot) {
          if (this.monitorForm.iotSwitchPointId) {
            iotBindings.push({ pointId: this.monitorForm.iotSwitchPointId, pointType: 'switch-status' })
          }
          if (this.monitorForm.iotCountPointId) {
            iotBindings.push({ pointId: this.monitorForm.iotCountPointId, pointType: 'open-count' })
          }
        }
        const nextVideoIds = (this.monitorForm.videoIds || []).slice()
        if (window.VideoStore && typeof window.VideoStore.syncObjectCameras === 'function') {
          window.VideoStore.syncObjectCameras(this.currentType, String(this.info.id), this.info.name, nextVideoIds)
          this.videoCatalog = loadVideoCatalog()
        }
        this.monitorLinks = {
          stationCodes: codes,
          stationBindings: bindings,
          videoIds: nextVideoIds,
          videoStoreSynced: true,
          iotBindings,
        }
        writeArchiveExtra(this.info.id, { monitor: this.monitorLinks })
        this.monitorModalVisible = false
        ArcoVue.Message.success('监测关联配置已保存')
      },
      removeIotBinding(pointId) {
        const next = (this.monitorLinks.iotBindings || []).filter((b) => b.pointId !== pointId)
        this.monitorLinks = { ...this.monitorLinks, iotBindings: next }
        writeArchiveExtra(this.info.id, { monitor: this.monitorLinks })
        ArcoVue.Message.success('已移除该物联网点位关联')
      },
    },
    template: `
      <div class="profile-page profile-advanced engineering-detail-page">
        <div class="eng-detail-actions">
          <a-space>
            <a-button @click="goBack"><template #icon><icon-left /></template>返回{{ typeLabel }}列表</a-button>
            <a-popconfirm
              :content="info.enabled === false ? '启用后，该工程恢复在相关页面和下拉选择中显示。' : '停用后，该工程不在相关页面和下拉选择中显示，档案本身仍保留。'"
              @ok="toggleStatus"
            >
              <a-button><template #icon><icon-poweroff /></template>{{ info.enabled === false ? '启用' : '停用' }}</a-button>
            </a-popconfirm>
            <a-button status="danger" @click="removeEngineering"><template #icon><icon-delete /></template>删除</a-button>
          </a-space>
        </div>

        <a-card class="pro-page-card profile-header-card" :bordered="false">
          <div class="profile-header">
            <div class="profile-header-top">
              <div class="profile-header-main">
                <h2 class="pro-menu-title">{{ info.name || '未命名' + typeLabel }}</h2>
              </div>
              <a-tag :color="info.enabled === false ? 'gray' : 'green'">{{ info.enabled === false ? '停用' : '启用' }}</a-tag>
              <a-tag v-if="currentType !== 'reservoir'" :color="(runStatusMap[info.runStatus] || {}).color || 'gray'">{{ runStatusText }}</a-tag>
            </div>
            <div class="profile-header-meta">
              <div class="profile-meta-item"><span class="profile-meta-label">工程代码</span><span class="profile-meta-value">{{ info.code || '—' }}</span></div>
              <div class="profile-meta-item"><span class="profile-meta-label">行政区划</span><span class="profile-meta-value">{{ adminLabel }}</span></div>
              <div class="profile-meta-item"><span class="profile-meta-label">管理单位</span><span class="profile-meta-value">{{ info.manageUnit || '—' }}</span></div>
            </div>
          </div>
        </a-card>

        <a-card class="pro-page-card profile-tabs-card" :bordered="false">
          <a-tabs v-model:active-key="activeTab" type="rounded" class="profile-tabs">
            <template #extra>
              <a-button v-if="activeTab === 'master'" type="primary" @click="openBasicEditor">编辑基础信息</a-button>
              <a-button v-else-if="activeTab === 'extend'" type="primary" @click="onEditMaster('typed')">编辑工程特征</a-button>
              <a-button v-else-if="activeTab === 'curves'" type="primary" @click="openCurveUpload()"><template #icon><icon-upload /></template>上传曲线</a-button>
              <a-button v-else-if="activeTab === 'dam'" type="primary" @click="onEditMaster('dam')">编辑挡水建筑物</a-button>
              <a-button v-else-if="activeTab === 'discharge'" type="primary" @click="onEditMaster('discharge')">编辑泄水建筑物</a-button>
              <a-button v-else-if="activeTab === 'special' && currentType === 'reservoir'" type="primary" :disabled="!canAddWaterLevel" @click="openWaterLevelCreate">新增控运计划</a-button>
              <a-button v-else-if="activeTab === 'special' && currentType === 'sluice'" type="primary" @click="onEditMaster('gates')">编辑闸孔明细</a-button>
              <a-button v-else-if="activeTab === 'special' && currentType === 'levee'" type="primary" @click="openSegmentCreate">新增堤段</a-button>
              <a-button v-else-if="activeTab === 'documents'" type="primary" @click="openDocumentCreate">新增资料文档</a-button>
              <a-button v-else-if="activeTab === 'monitor'" type="primary" @click="openMonitorEditor">维护关联</a-button>
            </template>
            <a-tab-pane key="master" title="基础信息">
              <div class="pro-detail">
                <section class="pro-detail-section">
                  <div class="pro-detail-grid">
                    <div class="pro-detail-field" v-for="field in commonDetailFields" :key="field.key">
                      <div class="pro-detail-label">{{ field.label }}</div>
                      <div class="pro-detail-value">{{ field.value }}</div>
                    </div>
                  </div>
                </section>
                <section class="pro-detail-section">
                  <h3 class="profile-section-title">空间关联</h3>
                  <a-table
                    :columns="[
                      { title: '河段', dataIndex: 'reach', minWidth: 180 },
                      { title: '所属河流', dataIndex: 'river', width: 140 },
                      { title: '所属流域', dataIndex: 'basin', width: 140 },
                      { title: '所属河区', dataIndex: 'zone', width: 140 },
                      { title: '位置／作用', dataIndex: 'role', minWidth: 160 },
                    ]"
                    :data="spatialReachRows"
                    :pagination="false"
                    :bordered="false"
                    row-key="key"
                  />
                </section>
              </div>
              <a-divider />
              <a-typography-title :heading="6" class="profile-section-title">责任角色与有效期</a-typography-title>
              <a-table :columns="responsibilityColumns" :data="responsibilityData" :pagination="false" :scroll="{ x: 980 }" row-key="key">
                <template #responsibilityOperations="{ record }"><a-link @click="openResponsibilityEdit(record)">编辑</a-link></template>
              </a-table>
              <div class="eng-hint"><icon-info-circle />责任角色按有效期维护，联系信息按权限保护。</div>
            </a-tab-pane>

            <a-tab-pane key="extend" title="工程特征">
              <a-typography-title :heading="6" class="profile-section-title">{{ typeExtendTitle }}</a-typography-title>
              <div class="pro-detail">
                <section class="pro-detail-section">
                  <div class="pro-detail-grid">
                    <div class="pro-detail-field" v-for="field in currentExtendFields" :key="field.key">
                      <div class="pro-detail-label">{{ field.label }}</div>
                      <div class="pro-detail-value">{{ field.value }}</div>
                    </div>
                  </div>
                </section>
              </div>
              <p class="eng-note">仅展示当前{{ typeLabel }}字段，缺项显示“—”，不混入其他工程类型字段。</p>
            </a-tab-pane>

            <a-tab-pane v-if="currentType !== 'levee'" key="curves" title="特征曲线">
              <a-table
                v-if="curves.length"
                row-key="id"
                :columns="curveColumns"
                :data="curveRows"
                :pagination="false"
                :bordered="false"
                :row-class="(record) => record.id === curveSelectedId ? 'eng-curve-current' : ''"
                @row-click="(record) => { curveSelectedId = record.id }"
              >
                <template #curveOps="{ record }">
                  <div class="pro-table-ops">
                    <a-button type="text" size="small" @click.stop="openCurveUpload(record)"><template #icon><icon-upload /></template>重新上传</a-button>
                    <a-popconfirm content="删除后不可恢复，确认删除该曲线？" position="left" @ok="deleteCurve(record)">
                      <a-button type="text" status="danger" size="small" @click.stop><template #icon><icon-delete /></template>删除</a-button>
                    </a-popconfirm>
                  </div>
                </template>
              </a-table>
              <a-empty v-else description="暂无特征曲线" />
              <div v-if="selectedCurve" class="eng-curve-board">
                <div class="eng-curve-chart-pane">
                  <h3 class="profile-section-title">{{ selectedCurve.name }}</h3>
                  <div v-if="curvePoints.length" ref="curveChart" class="shadcn-chart-host eng-curve-chart"></div>
                  <a-empty v-else description="当前文件尚未解析曲线点" />
                </div>
                <div class="eng-curve-point-pane">
                  <div class="eng-curve-point-head">
                    <h3 class="profile-section-title">曲线点</h3>
                    <a-button size="small" :disabled="!curvePoints.length" @click="openCurvePoints(selectedCurve)"><template #icon><icon-edit /></template>编辑曲线点</a-button>
                  </div>
                  <a-table v-if="curvePoints.length" row-key="seq" size="small" :columns="curvePointColumns" :data="curvePoints" :pagination="false" :bordered="false" :scroll="{ y: 280 }" />
                  <a-empty v-else description="无曲线点" />
                </div>
              </div>
            </a-tab-pane>

            <a-tab-pane v-if="currentType === 'reservoir'" key="dam" title="挡水建筑物">
              <a-typography-title :heading="6" class="profile-section-title">挡水建筑物明细</a-typography-title>
              <a-empty v-if="!(info.damStructures || []).length" description="暂无挡水建筑物资料" />
              <div v-for="(record, index) in info.damStructures || []" :key="record.structureId || record.code || index" class="eng-structure-card">
                <h3 class="profile-section-title">{{ record.name || '未命名挡水建筑物' }}</h3>
                <div class="pro-detail">
                  <div class="pro-detail-grid">
                    <div class="pro-detail-field" v-for="field in structureConfigs.dam.fields" :key="field.key">
                      <div class="pro-detail-label">{{ field.label + (field.unit ? '（' + field.unit + '）' : '') }}</div>
                      <div class="pro-detail-value">{{ displayStructureField(record, field) }}</div>
                    </div>
                  </div>
                </div>
              </div>
              <p class="eng-note">最大坝高、坝顶高程等仅在挡水建筑物明细维护，不与水库主表重复。</p>
            </a-tab-pane>

            <a-tab-pane v-if="currentType === 'reservoir'" key="discharge" title="泄水建筑物">
              <a-typography-title :heading="6" class="profile-section-title">泄水建筑物明细</a-typography-title>
              <a-empty v-if="!(info.dischargeStructures || []).length" description="暂无泄水建筑物资料" />
              <div v-for="(record, index) in info.dischargeStructures || []" :key="record.structureId || record.code || index" class="eng-structure-card">
                <h3 class="profile-section-title">{{ record.name || '未命名泄水建筑物' }}</h3>
                <div class="pro-detail">
                  <div class="pro-detail-grid">
                    <div class="pro-detail-field" v-for="field in structureConfigs.discharge.fields" :key="field.key">
                      <div class="pro-detail-label">{{ field.label + (field.unit ? '（' + field.unit + '）' : '') }}</div>
                      <div class="pro-detail-value">{{ displayStructureField(record, field) }}</div>
                    </div>
                  </div>
                </div>
              </div>
            </a-tab-pane>

            <a-tab-pane key="special" :title="specialTitle">
              <template v-if="currentType === 'reservoir'">
                <div style="display:flex;align-items:center;justify-content:space-between;flex-wrap:wrap;gap:10px;margin-bottom:12px;">
                  <a-space size="small" wrap>
                    <span style="font-size:13px;font-weight:500;color:var(--color-text-2);">控运年份：</span>
                    <a-radio-group v-model="selectedPlanYear" type="button" size="small">
                      <a-radio v-for="yr in planYears" :key="yr" :value="yr">{{ yr }} 年</a-radio>
                    </a-radio-group>
                    <a-tag v-if="Number(selectedPlanYear) === Number(latestPlanYear)" size="small" color="green">最近年份 · 预报优先采用</a-tag>
                  </a-space>
                  <a-space size="small">
                    <a-button size="small" @click="openYearPlanEdit"><template #icon><icon-edit /></template>编辑本年全部</a-button>
                    <a-popconfirm v-if="planYears.length > 1" :content="'确认删除 ' + selectedPlanYear + ' 年度全部控运计划？'" @ok="deleteSelectedYearPlans">
                      <a-button size="small" status="danger">删除本年计划</a-button>
                    </a-popconfirm>
                  </a-space>
                </div>
                <div style="display:flex;align-items:center;justify-content:space-between;flex-wrap:wrap;gap:10px;padding:10px 14px;margin-bottom:12px;border-radius:6px;background:var(--color-fill-1);border:1px solid var(--color-border-2);">
                  <input ref="planYearDirectFileInput" type="file" accept=".pdf,.doc,.docx,.xls,.xlsx,.png,.jpg,.jpeg" style="display:none" @change="onDirectPlanFileSelected" />
                  <a-space size="small" wrap>
                    <span style="font-size:13px;font-weight:500;color:var(--color-text-1);">{{ selectedPlanYear }} 年度控运计划批复附件：</span>
                    <template v-if="selectedYearAttachment">
                      <a-tag color="arcoblue" size="small">{{ selectedYearAttachment.fileName }}</a-tag>
                      <span style="font-size:12px;color:var(--color-text-3);">
                        <template v-if="selectedYearAttachment.fileSize">{{ selectedYearAttachment.fileSize }} · </template>上传于 {{ selectedYearAttachment.uploadedAt || '—' }}
                      </span>
                    </template>
                    <span v-else style="font-size:13px;color:var(--color-text-3);">暂未上传该年度控运计划附件</span>
                  </a-space>
                  <a-space size="small">
                    <a-button size="small" type="outline" @click="triggerDirectPlanFileUpload">
                      <template #icon><icon-upload /></template>{{ selectedYearAttachment ? '重新上传' : '上传本年附件' }}
                    </a-button>
                    <a-button v-if="selectedYearAttachment" size="small" @click="downloadPlanYearAttachment(selectedYearAttachment)">下载附件</a-button>
                    <a-popconfirm v-if="selectedYearAttachment" :content="'确认移除 ' + selectedPlanYear + ' 年度控运计划附件？'" @ok="removeSelectedYearAttachment">
                      <a-button size="small" type="text" status="danger">移除</a-button>
                    </a-popconfirm>
                  </a-space>
                </div>
                <a-table :columns="waterLevelColumns" :data="selectedYearPlans" :pagination="false" :scroll="{ x: 1120 }" row-key="key">
                  <template #operations="{ record }">
                    <a-space :size="12">
                      <a-link @click="openWaterLevelEdit(record)">编辑</a-link>
                      <a-popconfirm content="确认删除该控运时期记录？" @ok="deleteWaterLevel(record)">
                        <a-link status="danger">删除</a-link>
                      </a-popconfirm>
                    </a-space>
                  </template>
                </a-table>
                <div class="eng-hint"><icon-info-circle />控运计划按年份归档维护，新增时一次性配置该年度全部 5 个固定控运时期；预报调度与控运校核优先取最近年份的控运要求。</div>
              </template>
              <template v-else-if="currentType === 'sluice'">
                <a-alert :type="gateDetailComplete ? 'success' : 'warning'" class="engineering-detail-alert">
                  闸孔数量 {{ info.gateCount || 0 }}，有效明细 {{ (info.gates || []).length }} 条；{{ gateDetailComplete ? '数量与明细一致。' : '资料不完整，不以虚构闸孔补齐。' }}
                </a-alert>
                <a-table :columns="gateColumns" :data="info.gates || []" :pagination="false" :scroll="{ x: 1320 }" row-key="gateId">
                  <template #gateName="{ record }">{{ record.code }} / {{ record.name }}</template>
                </a-table>
                <div class="eng-hint"><icon-info-circle />稳定闸孔 ID 不随排序改变，设备引用仅限本工程。</div>
              </template>
              <template v-else-if="currentType === 'pump'">
                <a-table :columns="equipmentColumns" :data="equipmentData" :pagination="false" :scroll="{ x: 1100 }" row-key="key" />
                <div class="eng-hint"><icon-info-circle />额定参数与泵组实时监测分开，实时数据在「实时监测」页签。</div>
              </template>
              <template v-else>
                <a-table v-if="segmentRows.length" :columns="segmentColumns" :data="segmentRows" :pagination="false" :scroll="{ x: 1360 }" row-key="key">
                  <template #segmentOps="{ record }">
                    <a-space :size="12">
                      <a-link @click="openSegmentEdit(record)">编辑</a-link>
                      <a-popconfirm content="删除该堤段将同时移除其在「实时监测」中的测站与视频关联，确认删除？" @ok="deleteSegment(record)">
                        <a-link status="danger">删除</a-link>
                      </a-popconfirm>
                    </a-space>
                  </template>
                </a-table>
                <a-empty v-else description="暂无堤段沿程资料" />
              </template>
            </a-tab-pane>

            <a-tab-pane key="documents" title="资料档案">
              <div style="display:flex;align-items:center;justify-content:space-between;flex-wrap:wrap;gap:12px;margin-bottom:14px;">
                <a-typography-title :heading="6" class="profile-section-title" style="margin-bottom:0 !important;">工程资料文档（{{ filteredDocuments.length }}）</a-typography-title>
                <a-space size="small" wrap>
                  <a-select
                    v-model="documentFilter.category"
                    :options="documentCategoryOptions"
                    placeholder="全部类别"
                    allow-search
                    allow-clear
                    size="small"
                    style="width:150px;"
                  />
                  <a-input-search
                    v-model="documentFilter.keyword"
                    placeholder="搜索资料名称 / 来源 / 附件"
                    allow-clear
                    size="small"
                    style="width:230px;"
                  />
                  <a-button v-if="hasDocumentFilter" size="small" @click="resetDocumentFilter">重置</a-button>
                </a-space>
              </div>
              <a-table v-if="filteredDocuments.length" :columns="documentColumns" :data="filteredDocuments" :pagination="false" :scroll="{ x: 1120 }" row-key="key">
                <template #documentAttachment="{ record }">
                  <div v-if="record.attachmentName" class="eng-doc-attach">
                    <span class="eng-doc-attach-name" :title="record.attachmentName">{{ record.attachmentName }}</span>
                    <a-link @click="downloadDocumentAttachment(record)">下载</a-link>
                  </div>
                  <span v-else>—</span>
                </template>
                <template #documentOperations="{ record }">
                  <a-space :size="12">
                    <a-link @click="openDocumentDetail(record)">查看</a-link>
                    <a-link @click="openDocumentEdit(record)">编辑</a-link>
                    <a-popconfirm content="确认删除该资料文档？" @ok="deleteDocument(record)">
                      <a-link status="danger">删除</a-link>
                    </a-popconfirm>
                  </a-space>
                </template>
              </a-table>
              <a-empty v-else :description="hasDocumentFilter ? '未找到匹配的资料文档' : '暂无工程资料文档'" />
            </a-tab-pane>

            <a-tab-pane key="monitor" title="实时监测">
              <template v-if="currentType === 'levee'">
                <a-typography-title :heading="6" class="profile-section-title">分堤段水雨情站点</a-typography-title>
                <a-table v-if="segmentRows.length" :columns="leveeSegmentStationColumns" :data="segmentRows" :pagination="false" :scroll="{ x: 860 }" row-key="key">
                  <template #leveeSegName="{ record }">
                    <div style="font-weight:500;color:var(--color-text-1);">{{ record.segment }}</div>
                    <div style="font-size:12px;color:var(--color-text-3);">{{ record.stakes }}</div>
                  </template>
                  <template #leveeRepStation="{ record }">
                    <template v-if="record.repStationCode">
                      <div style="display:flex;align-items:center;gap:6px;flex-wrap:wrap;">
                        <a-link @click="openStationDetail(record.repStationCode)">{{ record.repStationName }}（{{ record.repStationCode }}）</a-link>
                        <a-tag v-if="record.repSectionName" size="small" color="arcoblue">{{ record.repSectionName }}</a-tag>
                        <a-tag v-else size="small" color="orange">未关联启用断面</a-tag>
                      </div>
                      <a-space v-if="record.repStationItems && record.repStationItems.length" wrap :size="4" style="margin-top:4px;">
                        <a-tag v-for="it in record.repStationItems" :key="it.key" size="small" :color="it.color" :title="it.fullName">{{ it.label }}</a-tag>
                      </a-space>
                    </template>
                    <a-tag v-else size="small" color="orange">待配置</a-tag>
                  </template>
                  <template #leveeRefStations="{ record }">
                    <a-space v-if="record.refStations && record.refStations.length" wrap :size="4">
                      <a-tag
                        v-for="st in record.refStations"
                        :key="st.code"
                        size="small"
                        color="gray"
                        style="cursor:pointer;"
                        @click="openStationDetail(st.code)"
                      >{{ st.name }}（{{ st.code }}）</a-tag>
                    </a-space>
                    <span v-else style="color:var(--color-text-3);">—</span>
                  </template>
                  <template #leveeSegOps="{ record }">
                    <a-button type="text" size="small" @click="openMonitorEditor(record.key)">配置本段</a-button>
                  </template>
                </a-table>
                <a-empty v-else description="尚未维护堤段沿程资料">
                  <a-button size="small" type="outline" style="margin-top:8px;" @click="activeTab = 'special'">前往堤段沿程资料</a-button>
                </a-empty>

                <a-typography-title :heading="6" class="profile-section-title eng-monitor-title">工程级补充参考测站</a-typography-title>
                <a-table v-if="linkedStationRows.length" :columns="stationColumns" :data="linkedStationRows" :pagination="false" :scroll="{ x: 760 }" row-key="key">
                  <template #role="{ record }">
                    <a-tag size="small" color="gray">{{ record.roleLabel }}</a-tag>
                  </template>
                  <template #ops="{ record }">
                    <a-space :size="4">
                      <a-button type="text" size="small" @click="openStationDetail(record.code)">详情</a-button>
                      <a-popconfirm :content="'确认移除「' + record.name + '」的监测关联？'" @ok="removeMonitorStationBinding(record)">
                        <a-button type="text" status="danger" size="small">移除</a-button>
                      </a-popconfirm>
                    </a-space>
                  </template>
                </a-table>
                <a-empty v-else description="未关联工程级补充参考测站" />

                <a-typography-title :heading="6" class="profile-section-title eng-monitor-title">视频监控</a-typography-title>
                <a-table v-if="leveeVideoRows.length" :columns="leveeVideoColumns" :data="leveeVideoRows" :pagination="false" :scroll="{ x: 760 }" row-key="key">
                  <template #videoScope="{ record }">
                    <a-tag size="small" :color="record.scopeType === 'segment' ? 'arcoblue' : 'gray'">{{ record.scopeText }}</a-tag>
                  </template>
                  <template #videoOnline="{ record }">
                    <a-tag size="small" :color="record.online ? 'green' : 'gray'">{{ record.onlineText }}</a-tag>
                  </template>
                  <template #videoOps="{ record }">
                    <a-popconfirm :content="'确认移除「' + record.name + '」的视频关联？'" @ok="removeLeveeVideoBinding(record)">
                      <a-button type="text" status="danger" size="small">移除</a-button>
                    </a-popconfirm>
                  </template>
                </a-table>
                <a-empty v-else description="未关联视频监控" />
              </template>
              <template v-else>
                <a-typography-title :heading="6" class="profile-section-title">水雨情站点</a-typography-title>
                <a-table v-if="linkedStationRows.length" :columns="stationColumns" :data="linkedStationRows" :pagination="false" :scroll="{ x: 760 }" row-key="key">
                  <template #role="{ record }">
                    <a-tag size="small" :color="record.isPrimary ? 'arcoblue' : (record.isCore ? 'cyan' : 'gray')">{{ record.roleLabel }}</a-tag>
                  </template>
                  <template #ops="{ record }">
                    <a-space :size="4">
                      <a-button type="text" size="small" @click="openStationDetail(record.code)">详情</a-button>
                      <a-popconfirm v-if="!record.isRequired" :content="'确认移除「' + record.name + '」的监测关联？'" @ok="removeMonitorStationBinding(record)">
                        <a-button type="text" status="danger" size="small">移除</a-button>
                      </a-popconfirm>
                    </a-space>
                  </template>
                </a-table>
                <a-empty v-else description="未关联水雨情站点" />
                <template v-if="currentType === 'reservoir'">
                  <div style="display:flex;align-items:center;justify-content:space-between;margin:18px 0 8px;">
                    <a-typography-title :heading="6" class="profile-section-title" style="margin:0 !important;">库区面雨量站（引自预报计算参数）</a-typography-title>
                    <a-link href="./data-preparation-rules.html?tab=rainfall">前往区域权重配置 &gt;</a-link>
                  </div>
                  <a-table v-if="basinRainfallRows.length" :columns="basinRainColumns" :data="basinRainfallRows" :pagination="false" size="small" row-key="key" />
                  <a-empty v-else description="暂未在「预报计算参数 → 区域权重（库区）」配置面雨量站" />
                </template>
                <a-typography-title :heading="6" class="profile-section-title eng-monitor-title">视频监控</a-typography-title>
                <a-table v-if="linkedVideoRows.length" :columns="videoColumns" :data="linkedVideoRows" :pagination="false" row-key="key" />
                <a-empty v-else description="未关联视频监控" />
                <template v-if="supportsDispatchIot">
                  <a-typography-title :heading="6" class="profile-section-title eng-monitor-title">物联点位配置</a-typography-title>
                  <a-table v-if="linkedIotRows.length" :columns="iotPointColumns" :data="linkedIotRows" :pagination="false" :scroll="{ x: 960 }" row-key="key">
                    <template #iotValue="{ record }">
                      <template v-if="!record.online">—</template>
                      <a-tag v-else-if="record.pointType === 'switch-status'" size="small" :color="record.latestValue === '开启' ? 'green' : 'gray'">{{ record.valueText }}</a-tag>
                      <strong v-else>{{ record.valueText }}</strong>
                    </template>
                    <template #iotComm="{ record }">
                      <a-tag size="small" :color="record.online ? 'green' : 'orange'">{{ record.commText }}</a-tag>
                    </template>
                    <template #iotOps="{ record }">
                      <a-popconfirm content="确认移除该物联网点位关联？" @ok="removeIotBinding(record.pointId)">
                        <a-button type="text" status="danger" size="small">移除</a-button>
                      </a-popconfirm>
                    </template>
                  </a-table>
                  <a-empty v-else description="未关联工情物联网点位" />
                </template>
              </template>
            </a-tab-pane>
          </a-tabs>
        </a-card>

        <a-modal
          v-model:visible="responsibilityModalVisible"
          title="编辑责任角色"
          :width="620"
          unmount-on-close
          @cancel="responsibilityModalVisible = false"
        >
          <a-form :model="responsibilityForm" layout="vertical">
            <a-row :gutter="16">
              <a-col :span="12"><a-form-item label="责任角色" required><a-input v-model="responsibilityForm.role" placeholder="请输入责任角色" /></a-form-item></a-col>
              <a-col :span="12"><a-form-item label="人员" required><a-input v-model="responsibilityForm.person" placeholder="请输入人员" /></a-form-item></a-col>
              <a-col :span="24"><a-form-item label="责任单位" required><a-input v-model="responsibilityForm.unit" placeholder="请输入责任单位" /></a-form-item></a-col>
              <a-col :span="12"><a-form-item label="联系方式"><a-input v-model="responsibilityForm.contact" placeholder="请输入联系方式" /></a-form-item></a-col>
              <a-col :span="12"><a-form-item label="有效期" required><a-input v-model="responsibilityForm.period" placeholder="如 2026-01-01 至 2026-12-31" /></a-form-item></a-col>
            </a-row>
          </a-form>
          <template #footer>
            <a-button @click="responsibilityModalVisible = false">取消</a-button>
            <a-button type="primary" @click="saveResponsibility">保存</a-button>
          </template>
        </a-modal>

        <a-modal
          v-model:visible="documentModalVisible"
          :title="documentMode === 'create' ? '新增资料文档' : '编辑资料文档'"
          :width="680"
          unmount-on-close
          @cancel="documentModalVisible = false"
        >
          <a-form :model="documentForm" layout="vertical">
            <a-row :gutter="16">
              <a-col :span="12">
                <a-form-item label="资料类别" required>
                  <a-select
                    v-model="documentForm.category"
                    :options="documentCategoryOptions"
                    placeholder="选择或输入资料类别"
                    allow-search
                    allow-create
                    allow-clear
                  />
                </a-form-item>
              </a-col>
              <a-col :span="12">
                <a-form-item label="批准日期">
                  <a-date-picker v-model="documentForm.date" value-format="YYYY-MM-DD" style="width: 100%" placeholder="请选择批准日期" />
                </a-form-item>
              </a-col>
              <a-col :span="24">
                <a-form-item label="资料名称" required>
                  <a-input v-model="documentForm.name" placeholder="请输入工程资料文档名称" allow-clear />
                </a-form-item>
              </a-col>
              <a-col :span="24">
                <a-form-item label="来源">
                  <a-input v-model="documentForm.source" placeholder="请输入资料来源" allow-clear />
                </a-form-item>
              </a-col>
              <a-col :span="24">
                <a-form-item label="附件">
                  <input ref="documentFileInput" type="file" style="display:none" @change="onDocumentFileSelected" />
                  <a-space wrap>
                    <a-button @click="$refs.documentFileInput.click()"><template #icon><icon-upload /></template>{{ documentForm.attachmentName ? '重新选择' : '选择附件' }}</a-button>
                    <span v-if="documentForm.attachmentName">{{ documentForm.attachmentName }}<template v-if="documentForm.attachmentSize">（{{ documentForm.attachmentSize }}）</template></span>
                    <span v-else style="color:var(--color-text-3);">未选择文件</span>
                    <a-button v-if="documentForm.attachmentName" type="text" status="danger" size="small" @click="clearDocumentAttachment">移除</a-button>
                  </a-space>
                </a-form-item>
              </a-col>
              <a-col :span="24">
                <a-form-item label="备注">
                  <a-textarea v-model="documentForm.remark" :auto-size="{ minRows: 2, maxRows: 4 }" placeholder="可选填写版本或归档说明" allow-clear />
                </a-form-item>
              </a-col>
            </a-row>
          </a-form>
          <template #footer>
            <a-button @click="documentModalVisible = false">取消</a-button>
            <a-button type="primary" @click="saveDocument">保存</a-button>
          </template>
        </a-modal>

        <a-modal
          v-model:visible="documentDetailVisible"
          title="资料文档详情"
          :width="620"
          :footer="false"
          unmount-on-close
          @cancel="documentDetailVisible = false"
        >
          <div v-if="documentDetailRecord" class="pro-detail">
            <div class="pro-detail-grid" style="grid-template-columns:repeat(2, minmax(0, 1fr));">
              <div class="pro-detail-field">
                <div class="pro-detail-label">资料类别</div>
                <div class="pro-detail-value">{{ documentDetailRecord.category || '—' }}</div>
              </div>
              <div class="pro-detail-field">
                <div class="pro-detail-label">批准日期</div>
                <div class="pro-detail-value">{{ documentDetailRecord.date || '—' }}</div>
              </div>
              <div class="pro-detail-field" style="grid-column:1 / -1;">
                <div class="pro-detail-label">资料名称</div>
                <div class="pro-detail-value">{{ documentDetailRecord.name || '—' }}</div>
              </div>
              <div class="pro-detail-field" style="grid-column:1 / -1;">
                <div class="pro-detail-label">来源</div>
                <div class="pro-detail-value">{{ documentDetailRecord.source || '—' }}</div>
              </div>
              <div class="pro-detail-field" style="grid-column:1 / -1;">
                <div class="pro-detail-label">附件</div>
                <div class="pro-detail-value">
                  <div v-if="documentDetailRecord.attachmentName" class="eng-doc-attach">
                    <span class="eng-doc-attach-name">{{ documentDetailRecord.attachmentName }}<template v-if="documentDetailRecord.attachmentSize">（{{ documentDetailRecord.attachmentSize }}）</template></span>
                    <a-link @click="downloadDocumentAttachment(documentDetailRecord)">下载</a-link>
                  </div>
                  <span v-else>—</span>
                </div>
              </div>
              <div v-if="documentDetailRecord.uploadedAt" class="pro-detail-field" style="grid-column:1 / -1;">
                <div class="pro-detail-label">上传时间</div>
                <div class="pro-detail-value">{{ documentDetailRecord.uploadedAt }}</div>
              </div>
              <div class="pro-detail-field" style="grid-column:1 / -1;">
                <div class="pro-detail-label">备注</div>
                <div class="pro-detail-value">{{ documentDetailRecord.remark || '—' }}</div>
              </div>
            </div>
          </div>
        </a-modal>

        <a-modal
          v-model:visible="yearPlanModalVisible"
          :title="yearPlanMode === 'create' ? '新增年度控运计划' : (yearPlanForm.year + ' 年度控运计划')"
          :width="920"
          unmount-on-close
          @cancel="yearPlanModalVisible = false"
        >
          <a-form :model="yearPlanForm" layout="inline" style="margin-bottom:12px;row-gap:10px;">
            <a-form-item label="归属年份" required>
              <a-input-number
                v-model="yearPlanForm.year"
                :disabled="yearPlanMode === 'edit'"
                :min="2020"
                :max="2035"
                :precision="0"
                style="width: 120px"
                placeholder="如 2027"
              />
            </a-form-item>
            <a-form-item v-if="yearPlanMode === 'create' && planYears.length" label="套用参考年份初值">
              <a-select
                v-model="yearPlanForm.copyFromYear"
                style="width: 140px"
                @change="onCopyYearPlanChange"
              >
                <a-option v-for="yr in planYears" :key="yr" :value="yr">{{ yr }} 年</a-option>
              </a-select>
            </a-form-item>
            <a-form-item label="本年控运计划附件">
              <input ref="yearPlanModalFileInput" type="file" accept=".pdf,.doc,.docx,.xls,.xlsx,.png,.jpg,.jpeg" style="display:none" @change="onModalPlanFileSelected" />
              <a-space size="small" wrap>
                <a-button size="small" @click="$refs.yearPlanModalFileInput.click()">
                  <template #icon><icon-upload /></template>{{ yearPlanForm.attachment ? '重新选择' : '上传附件' }}
                </a-button>
                <span v-if="yearPlanForm.attachment" style="font-size:12px;color:var(--color-text-1);">
                  {{ yearPlanForm.attachment.fileName }}<template v-if="yearPlanForm.attachment.fileSize">（{{ yearPlanForm.attachment.fileSize }}）</template>
                </span>
                <span v-else style="font-size:12px;color:var(--color-text-3);">可选上传批复文件</span>
                <a-button v-if="yearPlanForm.attachment" type="text" status="danger" size="mini" @click="clearModalPlanAttachment">移除</a-button>
              </a-space>
            </a-form-item>
          </a-form>
          <a-table :data="yearPlanForm.rows" :pagination="false" :bordered="true" size="small" row-key="conditionKey">
            <template #columns>
              <a-table-column title="控运时期" data-index="condition" :width="195" />
              <a-table-column title="控制水位（m）" :width="135">
                <template #cell="{ record }">
                  <a-input-number v-model="record.level" :precision="2" :step="0.05" size="small" style="width:100%;" placeholder="必填" />
                </template>
              </a-table-column>
              <a-table-column title="升限" :width="92">
                <template #cell="{ record }">
                  <a-input v-model="record.upLimit" size="small" placeholder="+0.10" />
                </template>
              </a-table-column>
              <a-table-column title="降限" :width="92">
                <template #cell="{ record }">
                  <a-input v-model="record.downLimit" size="small" placeholder="-0.10" />
                </template>
              </a-table-column>
              <a-table-column title="适用起" :width="108">
                <template #cell="{ record }">
                  <a-input v-model="record.start" size="small" placeholder="04-15" />
                </template>
              </a-table-column>
              <a-table-column title="适用止" :width="118">
                <template #cell="{ record }">
                  <a-input v-model="record.end" size="small" placeholder="06-14" />
                </template>
              </a-table-column>
              <a-table-column title="来源" :min-width="110">
                <template #cell="{ record }">
                  <a-input v-model="record.source" size="small" placeholder="调度规程" />
                </template>
              </a-table-column>
            </template>
          </a-table>
          <div class="eng-hint" style="margin-top:8px;"><icon-info-circle />新增年度计划时一次性设置全年 5 个固定控运时期的控制水位及适用时段，保存后预报调度将优先采用最近年份的控运要求。</div>
          <template #footer>
            <a-button @click="yearPlanModalVisible = false">取消</a-button>
            <a-button type="primary" @click="saveYearPlan">保存全年控运计划</a-button>
          </template>
        </a-modal>

        <a-modal
          v-model:visible="waterLevelModalVisible"
          title="编辑单期控运计划"
          :width="620"
          unmount-on-close
          @cancel="waterLevelModalVisible = false"
        >
          <a-form :model="waterLevelForm" layout="vertical">
            <a-row :gutter="16">
              <a-col :span="12">
                <a-form-item label="归属年份" required>
                  <a-input :model-value="(waterLevelForm.year || 2026) + ' 年'" disabled />
                </a-form-item>
              </a-col>
              <a-col :span="12">
                <a-form-item label="控运时期" required>
                  <a-input :model-value="waterLevelForm.condition" disabled />
                </a-form-item>
              </a-col>
              <a-col :span="12"><a-form-item label="控制水位（m）" required><a-input-number v-model="waterLevelForm.level" :precision="2" style="width: 100%" placeholder="请输入控制水位" /></a-form-item></a-col>
              <a-col :span="6"><a-form-item label="升限"><a-input v-model="waterLevelForm.upLimit" placeholder="如 +0.10" /></a-form-item></a-col>
              <a-col :span="6"><a-form-item label="降限"><a-input v-model="waterLevelForm.downLimit" placeholder="如 -0.10" /></a-form-item></a-col>
              <a-col :span="12"><a-form-item label="适用起"><a-input v-model="waterLevelForm.start" placeholder="如 04-15" /></a-form-item></a-col>
              <a-col :span="12"><a-form-item label="适用止"><a-input v-model="waterLevelForm.end" placeholder="如 06-14" /></a-form-item></a-col>
              <a-col :span="24"><a-form-item label="来源"><a-input v-model="waterLevelForm.source" placeholder="请输入来源" /></a-form-item></a-col>
            </a-row>
          </a-form>
          <template #footer>
            <a-button @click="waterLevelModalVisible = false">取消</a-button>
            <a-button type="primary" @click="saveWaterLevel">保存</a-button>
          </template>
        </a-modal>

        <a-modal
          v-model:visible="curveUploadVisible"
          :title="curveUploadMode === 'replace' ? '重新上传特征曲线' : '上传特征曲线'"
          :width="560"
          unmount-on-close
          @cancel="closeCurveUpload"
        >
          <a-form :model="curveForm" layout="vertical">
            <a-form-item label="所属工程">
              <a-input :model-value="info.name" disabled />
            </a-form-item>
            <a-form-item label="曲线类型" required>
              <a-select v-model="curveForm.type" :options="curveTypeOptions" placeholder="请选择曲线类型" />
            </a-form-item>
            <a-form-item label="上传文件" required>
              <input ref="curveFileInput" type="file" accept=".csv,.xlsx,.xls,.txt" style="display:none" @change="onCurveFile" />
              <a-space>
                <a-button @click="$refs.curveFileInput.click()"><template #icon><icon-upload /></template>选择文件</a-button>
                <span>{{ curveForm.fileName || '未选择文件' }}</span>
              </a-space>
            </a-form-item>
          </a-form>
          <template #footer>
            <a-button @click="closeCurveUpload">取消</a-button>
            <a-button type="primary" :loading="curveUploadSaving" @click="saveCurveUpload">{{ curveUploadMode === 'replace' ? '替换当前曲线' : '确认上传' }}</a-button>
          </template>
        </a-modal>

        <a-modal
          v-model:visible="curvePointVisible"
          title="编辑曲线点"
          :width="640"
          unmount-on-close
        >
          <a-table
            :columns="curvePointEditColumns"
            :data="curvePointDraft"
            :pagination="false"
            :bordered="false"
            :scroll="{ y: 320 }"
            row-key="_key"
            size="small"
          >
            <template #pointX="{ record }">
              <a-input-number v-model="record.x" :precision="3" class="eng-curve-point-input" />
            </template>
            <template #pointY="{ record }">
              <a-input-number v-model="record.y" :precision="3" class="eng-curve-point-input" />
            </template>
            <template #pointOps="{ record, rowIndex }">
              <a-button type="text" status="danger" size="small" @click="removeCurvePoint(rowIndex)"><template #icon><icon-delete /></template></a-button>
            </template>
          </a-table>
          <a-button class="eng-curve-point-add" @click="addCurvePoint"><template #icon><icon-plus /></template>新增点</a-button>
          <template #footer>
            <a-button @click="curvePointVisible = false">取消</a-button>
            <a-button type="primary" @click="saveCurvePoints">保存</a-button>
          </template>
        </a-modal>

        <a-modal
          v-model:visible="segmentModalVisible"
          :title="segmentMode === 'create' ? '新增堤段沿程资料' : '编辑堤段沿程资料'"
          :width="720"
          unmount-on-close
          @cancel="segmentModalVisible = false"
        >
          <a-form :model="segmentForm" layout="vertical">
            <a-row :gutter="16">
              <a-col :span="12"><a-form-item label="堤段" required><a-input v-model="segmentForm.segment" placeholder="请输入堤段名称" /></a-form-item></a-col>
              <a-col :span="12"><a-form-item label="指标"><a-input v-model="segmentForm.indicator" placeholder="如 设计 / 实测" /></a-form-item></a-col>
              <a-col :span="12"><a-form-item label="起点桩号" required><a-input v-model="segmentForm.startStake" placeholder="请输入起点桩号" /></a-form-item></a-col>
              <a-col :span="12"><a-form-item label="终点桩号" required><a-input v-model="segmentForm.endStake" placeholder="请输入终点桩号" /></a-form-item></a-col>
              <a-col :span="8"><a-form-item label="堤段长度（km）"><a-input-number v-model="segmentForm.lengthKm" :precision="2" :min="0" style="width: 100%" placeholder="可留空" /></a-form-item></a-col>
              <a-col :span="8"><a-form-item label="保护面积（km²）"><a-input-number v-model="segmentForm.protectedArea" :precision="2" :min="0" style="width: 100%" placeholder="可留空" /></a-form-item></a-col>
              <a-col :span="8"><a-form-item label="保护人口（万人）"><a-input-number v-model="segmentForm.protectedPop" :precision="2" :min="0" style="width: 100%" placeholder="可留空" /></a-form-item></a-col>
              <a-col :span="8"><a-form-item label="设计堤顶高程（m）"><a-input-number v-model="segmentForm.designCrest" :precision="2" style="width: 100%" placeholder="可留空" /></a-form-item></a-col>
              <a-col :span="8"><a-form-item label="实测堤顶高程（m）"><a-input-number v-model="segmentForm.actualCrest" :precision="2" style="width: 100%" placeholder="缺测留空" /></a-form-item></a-col>
              <a-col :span="8"><a-form-item label="设计洪水位（m）"><a-input-number v-model="segmentForm.floodLevel" :precision="2" style="width: 100%" placeholder="可留空" /></a-form-item></a-col>
              <a-col :span="12"><a-form-item label="测量日期"><a-date-picker v-model="segmentForm.surveyDate" value-format="YYYY-MM-DD" style="width: 100%" placeholder="请选择测量日期" /></a-form-item></a-col>
              <a-col :span="12">
                <a-form-item label="关联断面">
                  <a-select v-model="segmentForm.sectionKeys" :options="sectionOptions" multiple allow-search allow-clear placeholder="选择断面" />
                </a-form-item>
              </a-col>
            </a-row>
          </a-form>
          <template #footer>
            <a-button @click="segmentModalVisible = false">取消</a-button>
            <a-button type="primary" @click="saveSegment">保存</a-button>
          </template>
        </a-modal>

        <a-modal
          v-model:visible="monitorModalVisible"
          title="维护监测关联"
          :width="currentType === 'levee' ? 860 : 780"
          unmount-on-close
          @cancel="monitorModalVisible = false"
        >
          <template v-if="currentType === 'levee'">
            <a-form :model="leveeMonitorForm" layout="vertical">
              <div style="font-size:13px;font-weight:600;margin-bottom:10px;color:var(--color-text-1);">分堤段测站与视频配置</div>
              <template v-if="leveeMonitorForm.segments && leveeMonitorForm.segments.length">
                <div
                  v-for="seg in leveeMonitorForm.segments"
                  :key="seg.key"
                  :style="{
                    padding: '12px 14px 4px',
                    marginBottom: '12px',
                    borderRadius: '6px',
                    border: leveeMonitorForm.focusSegmentKey === seg.key ? '1px solid rgb(var(--primary-6))' : '1px solid var(--color-border-2)',
                    background: leveeMonitorForm.focusSegmentKey === seg.key ? 'var(--color-primary-light-1)' : 'var(--color-fill-1)',
                  }"
                >
                  <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;margin-bottom:10px;">
                    <span style="font-weight:600;color:var(--color-text-1);">{{ seg.segment }}</span>
                    <a-tag size="small">{{ seg.stakes }}</a-tag>
                  </div>
                  <a-row :gutter="14">
                    <a-col :span="12">
                      <a-form-item label="代表水位站" required asterisk-position="end">
                        <div style="width:100%;">
                          <a-select
                            v-model="seg.repStationCode"
                            :options="leveeRepStationOptions"
                            allow-search
                            placeholder="必选，限已关联启用断面的水位站"
                          />
                          <div v-if="seg.repStationCode" style="margin-top:6px;display:flex;align-items:center;gap:6px;flex-wrap:wrap;">
                            <a-tag v-if="repStationSectionText(seg.repStationCode)" size="small" color="arcoblue">断面：{{ repStationSectionText(seg.repStationCode) }}</a-tag>
                            <a-tag v-for="it in monitorStationItems(seg.repStationCode)" :key="it.key" size="small" :color="it.color" :title="it.fullName">{{ it.label }}</a-tag>
                          </div>
                        </div>
                      </a-form-item>
                    </a-col>
                    <a-col :span="12">
                      <a-form-item label="本段参考测站">
                        <a-select
                          v-model="seg.refStationCodes"
                          :options="stationOptions"
                          multiple
                          allow-search
                          allow-clear
                          placeholder="可选，补充本堤段辅助测站"
                        />
                      </a-form-item>
                    </a-col>
                    <a-col :span="24">
                      <a-form-item label="本段视频监控">
                        <a-select
                          v-model="seg.videoIds"
                          :options="videoOptions"
                          multiple
                          allow-search
                          allow-clear
                          placeholder="可选，绑定本堤段专属监控点位"
                        />
                      </a-form-item>
                    </a-col>
                  </a-row>
                </div>
              </template>
              <a-empty v-else description="暂无堤段，请先在「堤段沿程资料」新增堤段" style="margin-bottom:12px;" />

              <a-divider style="margin: 8px 0 12px;" />
              <div style="font-size:13px;font-weight:600;margin-bottom:10px;color:var(--color-text-1);">工程级补充关联</div>
              <a-row :gutter="16">
                <a-col :span="12">
                  <a-form-item label="工程级参考 / 备用测站">
                    <a-select
                      v-model="leveeMonitorForm.extraRefCodes"
                      :options="stationOptions"
                      multiple
                      allow-search
                      allow-clear
                      placeholder="可选，整条堤防共用参考测站"
                    />
                  </a-form-item>
                </a-col>
                <a-col :span="12">
                  <a-form-item label="整条堤防通用视频">
                    <a-select
                      v-model="leveeMonitorForm.commonVideoIds"
                      :options="videoOptions"
                      multiple
                      allow-search
                      allow-clear
                      placeholder="可选，整条堤防共用监控点位"
                    />
                  </a-form-item>
                </a-col>
              </a-row>
            </a-form>
          </template>
          <a-form v-else :model="monitorForm" layout="vertical">
            <template v-if="currentRoleSchema.coreSlots && currentRoleSchema.coreSlots.length">
              <div style="font-size:13px;font-weight:600;margin-bottom:10px;color:var(--color-text-1);">核心业务角色（按工程类型固定）</div>
              <a-row :gutter="16">
                <a-col v-for="slot in currentRoleSchema.coreSlots" :key="slot.role" :span="currentRoleSchema.coreSlots.length === 1 ? 24 : 12">
                  <a-form-item :label="slot.label" :required="!!slot.required" asterisk-position="end">
                    <div style="width:100%;">
                      <a-select
                        v-model="monitorForm.coreSlots[slot.role]"
                        :options="slotStationOptions(slot, monitorForm.coreSlots[slot.role])"
                        allow-search
                        :allow-clear="!slot.required"
                        :placeholder="slot.placeholder"
                      />
                      <div v-if="monitorForm.coreSlots[slot.role]" style="margin-top:6px;display:flex;align-items:center;justify-content:space-between;gap:8px;flex-wrap:wrap;">
                        <a-space wrap :size="4">
                          <a-tag v-for="it in monitorStationItems(monitorForm.coreSlots[slot.role])" :key="it.key" size="small" :color="it.color" :title="it.fullName">{{ it.label }}</a-tag>
                        </a-space>
                        <a-link v-if="!slot.required" status="danger" style="font-size:12px;" @click="clearCoreMonitorSlot(slot.role)">移除关联</a-link>
                      </div>
                    </div>
                  </a-form-item>
                </a-col>
              </a-row>
            </template>
            <template v-if="currentRoleSchema.extraSlots && currentRoleSchema.extraSlots.length">
              <a-divider v-if="currentRoleSchema.coreSlots && currentRoleSchema.coreSlots.length" style="margin: 8px 0 12px;" />
              <div style="font-size:13px;font-weight:600;margin-bottom:10px;color:var(--color-text-1);">扩展测站关联</div>
              <a-row :gutter="16">
                <a-col v-for="slot in currentRoleSchema.extraSlots" :key="slot.role" :span="currentRoleSchema.extraSlots.length === 1 ? 24 : 12">
                  <a-form-item :label="slot.label">
                    <a-select
                      v-model="monitorForm.extraSlots[slot.role]"
                      :options="slotStationOptions(slot, monitorForm.extraSlots[slot.role])"
                      multiple
                      allow-search
                      allow-clear
                      :placeholder="slot.placeholder"
                    />
                  </a-form-item>
                </a-col>
              </a-row>
            </template>
            <template v-if="supportsDispatchIot">
              <a-divider style="margin: 8px 0 12px;" />
              <div style="font-size:13px;font-weight:600;margin-bottom:10px;color:var(--color-text-1);">物联点位配置</div>
              <a-row :gutter="16">
                <a-col :span="12">
                  <a-form-item :label="iotSwitchFieldLabel">
                    <a-select v-model="monitorForm.iotSwitchPointId" :options="iotSwitchOptions" allow-search allow-clear placeholder="未接入可留空" />
                  </a-form-item>
                </a-col>
                <a-col :span="12">
                  <a-form-item :label="iotCountFieldLabel">
                    <a-select v-model="monitorForm.iotCountPointId" :options="iotCountOptions" allow-search allow-clear placeholder="未接入可留空" />
                  </a-form-item>
                </a-col>
              </a-row>
            </template>
            <a-divider style="margin: 8px 0 12px;" />
            <a-form-item label="视频监控">
              <a-select v-model="monitorForm.videoIds" :options="videoOptions" multiple allow-search allow-clear placeholder="选择视频监控" />
            </a-form-item>
          </a-form>
          <template #footer>
            <a-button @click="monitorModalVisible = false">取消</a-button>
            <a-button type="primary" @click="saveMonitorLinks">保存</a-button>
          </template>
        </a-modal>

        <a-drawer
          v-model:visible="spatialEditorVisible"
          title="编辑基础信息"
          :width="780"
          unmount-on-close
          :mask-closable="false"
          @cancel="closeSpatialEditor"
        >
          <a-form v-if="basicForm" :model="basicForm" layout="vertical">
            <a-row :gutter="16">
              <a-col :span="12">
                <a-form-item label="行政区划" required asterisk-position="end">
                  <administrative-select v-model="adminKey" :allow-clear="false" placeholder="选择余姚市或乡镇街道" />
                </a-form-item>
              </a-col>
              <a-col v-for="field in editorCommonFields" :key="field.key" :span="field.span || 12">
                <a-form-item :label="field.label" :required="field.required" asterisk-position="end">
                  <a-select v-if="field.kind === 'runStatus'" v-model="basicForm[field.key]" :options="runStatusOptions" />
                  <a-input v-else v-model="basicForm[field.key]" :placeholder="field.kind === 'date' ? 'YYYY-MM-DD' : '请输入' + field.label" allow-clear />
                </a-form-item>
              </a-col>
            </a-row>
          </a-form>
          <a-form v-if="spatialEditorForm" layout="vertical" :model="spatialEditorForm">
            <div class="form-section-title">空间关联</div>
            <a-row :gutter="16">
              <a-col :span="12">
                <a-form-item label="所属流域">
                  <a-select :model-value="spatialEditorForm.basinKey" :options="cascadeBasinOptions" placeholder="选择流域" allow-clear @change="onCascadeBasin" />
                </a-form-item>
              </a-col>
              <a-col :span="12">
                <a-form-item label="所属子流域">
                  <a-select :model-value="spatialEditorForm.subBasinKey" :options="cascadeSubBasinOptions" :disabled="!spatialEditorForm.basinKey" :placeholder="spatialEditorForm.basinKey ? '选择子流域' : '请先选择流域'" allow-clear @change="onCascadeSubBasin" />
                </a-form-item>
              </a-col>
              <a-col :span="12">
                <a-form-item label="所属河流">
                  <a-select :model-value="spatialEditorForm.riverKeys" :options="cascadeRiverOptions" :disabled="!spatialEditorForm.basinKey" :placeholder="spatialEditorForm.basinKey ? '选择流域内河流' : '请先选择流域'" multiple allow-clear @change="onCascadeRivers" />
                </a-form-item>
              </a-col>
              <a-col :span="12">
                <a-form-item label="所属河区">
                  <a-input :model-value="editorZoneSummary" disabled />
                </a-form-item>
              </a-col>
              <a-col :span="24">
                <a-form-item label="关联河段">
                  <a-select v-model="spatialSelectedReachKeys" :options="spatialReachOptions" :disabled="!(spatialEditorForm.riverKeys && spatialEditorForm.riverKeys.length)" :placeholder="spatialEditorForm.riverKeys && spatialEditorForm.riverKeys.length ? '选择已选河流下的河段' : '请先选择河流'" multiple allow-clear />
                </a-form-item>
              </a-col>
            </a-row>
            <div v-for="link in spatialEditorForm.reachLinks" :key="link.reachKey" class="spatial-link-row" style="grid-template-columns: minmax(220px, 1.6fr) minmax(160px, 1fr)">
              <div class="spatial-link-name">{{ spatialStoreName('reach', link.reachKey) }} · {{ riverNameOfReach(link.reachKey) }} · {{ basinNameOfReach(link.reachKey) }} · {{ zoneNameOfReach(link.reachKey) }}</div>
              <a-input v-model="link.role" placeholder="位置／作用" allow-clear />
            </div>
          </a-form>
          <template #footer>
            <a-button @click="closeSpatialEditor">取消</a-button>
            <a-button type="primary" :loading="spatialEditorSaving" @click="saveSpatialEditor">保存</a-button>
          </template>
        </a-drawer>
      </div>
    `,
  }

  mountProPage({
    pageKey: 'engineering/' + currentType,
    title: config.label + '档案详情',
    pageComponent: EngineeringDetailPage,
    breadcrumb: true,
  })
})()
