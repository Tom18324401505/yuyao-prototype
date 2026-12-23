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

  // 泵站机械电气台账，不含安全等级评定。
  const pumpDevices = [
    { key: 'EQ-BZ-01', code: 'EQ-BZ-01', name: '1号轴流泵机组', type: '机械设备', model: 'ZLQ-900', rating: '单机流量 3.75 m³/s；设计扬程 5.20 m', operationDate: '2019-05-01' },
    { key: 'EQ-BZ-02', code: 'EQ-BZ-02', name: '1号配套电机', type: '电气设备', model: 'Y900-12', rating: '额定功率 900 kW；额定电压 10 kV', operationDate: '2019-05-01' },
  ]

  // 视频目录与水雨情测站管理页保持同一套示意摄像头，正式档案由视频平台提供。
  const VIDEO_CAMERAS = [
    { id: 'CAM-YY-01', name: '姚江干流上游（左岸）', position: '左岸', online: true },
    { id: 'CAM-YY-02', name: '姚江干流上游（右岸）', position: '右岸', online: true },
    { id: 'CAM-YY-03', name: '开丰桥断面（上游）', position: '上游', online: true },
    { id: 'CAM-YY-04', name: '开丰桥断面（下游）', position: '下游', online: false },
    { id: 'CAM-YY-05', name: '姚江大闸（闸上）', position: '闸上', online: true },
    { id: 'CAM-YY-06', name: '姚江大闸（闸下）', position: '闸下', online: true },
  ]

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
    const name = String(record.name || '')
    if (name.indexOf('姚江大闸') !== -1) return ['CAM-YY-05', 'CAM-YY-06']
    if (name.indexOf('开丰') !== -1) return ['CAM-YY-03', 'CAM-YY-04']
    if (name.indexOf('姚江') !== -1 && record.type === 'levee') return ['CAM-YY-01', 'CAM-YY-02']
    return []
  }

  function defaultSegments(record) {
    if (record.type !== 'levee' || record.sourceFile) return []
    const start = record.startStake || ''
    const end = record.endStake || ''
    const linked = record.id === '11' ? ['sec-yj-04', 'sec-yj-05'] : []
    return [
      {
        key: 'seg-1',
        segment: '第一堤段',
        startStake: start,
        endStake: '中段',
        indicator: '设计 / 实测',
        designCrest: 7.2,
        actualCrest: 7.12,
        floodLevel: record.designFloodLevel || 6.45,
        surveyDate: '2026-03-15',
        sectionKeys: linked.slice(0, 1),
      },
      {
        key: 'seg-2',
        segment: '第二堤段',
        startStake: '中段',
        endStake: end,
        indicator: '设计 / 实测',
        designCrest: 7.1,
        actualCrest: null,
        floodLevel: record.designFloodLevel ? Number((Number(record.designFloodLevel) - 0.07).toFixed(2)) : 6.38,
        surveyDate: '2026-03-15',
        sectionKeys: linked.slice(1),
      },
    ]
  }

  function loadSegments(record) {
    const saved = readArchiveExtra(record.id)
    if (saved && Array.isArray(saved.segments)) return saved.segments
    return defaultSegments(record)
  }

  function loadMonitorLinks(record) {
    const saved = readArchiveExtra(record.id)
    const stations = loadStationCatalog()
    if (saved && saved.monitor) {
      return {
        stationCodes: saved.monitor.stationCodes || [],
        videoIds: saved.monitor.videoIds || [],
      }
    }
    return {
      stationCodes: defaultStationCodes(record, stations),
      videoIds: defaultVideoIds(record),
    }
  }

  // 水闸孔、泵组的物联读数按设备标识生成稳定示意值；正式环境替换为物联平台最新报文。
  function buildSluiceIot(record) {
    const gates = (record.gates && record.gates.length)
      ? record.gates
      : Array.from({ length: Number(record.gateCount) || 0 }, (_, index) => ({
        gateId: 'GATE-' + (index + 1),
        name: '第 ' + (index + 1) + ' 孔',
        maxOpening: 8,
      }))
    const stamp = formatStamp(new Date())
    return gates.map((gate, index) => {
      const hash = hashText(record.id + '|' + (gate.gateId || index))
      const online = hash % 11 !== 0
      const max = Number(gate.maxOpening) > 0 ? Number(gate.maxOpening) : 8
      const opening = Math.round((hash % 1000) / 1000 * max * 100) / 100
      const up = Math.round((1.6 + (hash % 80) / 100) * 100) / 100
      const down = Math.round((up - 0.18 - (hash % 25) / 100) * 100) / 100
      const flow = Math.round(opening * 18.6 * 10) / 10
      return {
        key: gate.gateId || ('gate-' + index),
        name: gate.name || gate.code || ('第 ' + (index + 1) + ' 孔'),
        opening: online ? opening.toFixed(2) : '—',
        upLevel: online ? up.toFixed(2) : '—',
        downLevel: online ? down.toFixed(2) : '—',
        flow: online ? flow.toFixed(1) : '—',
        time: stamp,
        comm: online ? '在线' : '中断',
      }
    })
  }

  function buildPumpIot(record) {
    const count = Math.max(0, Number(record.unitCount) || 0)
    const stamp = formatStamp(new Date())
    const design = Number(record.designFlow) || 0
    const perFlow = count ? design / count : 0
    const perPower = count ? (Number(record.installedPower) || 0) / count : 0
    return Array.from({ length: count }, (_, index) => {
      const hash = hashText(record.id + '|pump|' + index)
      const roll = hash % 10
      const state = roll === 0 ? '故障' : roll < 4 ? '停机' : '运行'
      const running = state === '运行'
      return {
        key: 'unit-' + (index + 1),
        name: (index + 1) + '号泵组',
        state,
        flow: state === '故障' ? '—' : running ? (perFlow * (0.72 + (hash % 25) / 100)).toFixed(2) : '0.00',
        current: state === '故障' ? '—' : running ? String(80 + (hash % 140)) : '0',
        power: state === '故障' ? '—' : running ? String(Math.round(perPower * (0.7 + (hash % 20) / 100))) : '0',
        time: stamp,
        comm: state === '故障' ? '中断' : '在线',
      }
    })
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
        waterLevelData: info.sourceFile || currentType !== 'reservoir' ? [] : store.waterLevelPlansOf(info.id),
        waterLevelModalVisible: false,
        waterLevelMode: 'create',
        waterLevelEditingKey: '',
        waterLevelForm: {},
        operationConditions: OPERATION_CONDITIONS,
        waterLevelColumns: [
          { title: '控运时期', dataIndex: 'condition', width: 230 },
          { title: '控制水位（m）', dataIndex: 'level', width: 145 },
          { title: '升限', dataIndex: 'upLimit', width: 85 },
          { title: '降限', dataIndex: 'downLimit', width: 85 },
          { title: '适用起', dataIndex: 'start', width: 115 },
          { title: '适用止', dataIndex: 'end', width: 125 },
          { title: '来源', dataIndex: 'source', minWidth: 130 },
          { title: '操作', dataIndex: 'operations', width: 140, slotName: 'operations' },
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
          { title: '资料名称', dataIndex: 'name', minWidth: 210 },
          { title: '批准日期', dataIndex: 'date', width: 120 },
          { title: '来源', dataIndex: 'source', width: 150 },
          { title: '附件', dataIndex: 'attachmentName', minWidth: 180, slotName: 'documentAttachment' },
          { title: '操作', dataIndex: 'operations', width: 80, slotName: 'documentOperations' },
        ],
        documentModalVisible: false,
        documentMode: 'create',
        documentEditingKey: '',
        documentForm: {},
        documentData: info.sourceFile ? [] : [
          { key: 'design', category: '勘设资料', name: info.name + '初步设计文件', date: '2018-03-20', source: '工程资料室', attachmentName: '' },
          { key: 'operation', category: '控运计划', name: info.name + '2026年度控制运用计划', date: '2026-04-15', source: '调度管理机构', attachmentName: '' },
          { key: 'scope', category: '管理保护范围', name: '管理范围与保护范围公告', date: '2024-09-01', source: '行政区划公告', attachmentName: '' },
        ],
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
        equipmentData: currentType === 'pump' && !info.sourceFile ? pumpDevices : [],
        segmentColumns: [
          { title: '堤段', dataIndex: 'segment', width: 130 },
          { title: '起止桩号', dataIndex: 'stakes', minWidth: 180 },
          { title: '指标', dataIndex: 'indicator', width: 120 },
          { title: '设计堤顶高程（m）', dataIndex: 'designCrestText', width: 155 },
          { title: '实测堤顶高程（m）', dataIndex: 'actualCrestText', width: 155 },
          { title: '设计洪水位（m）', dataIndex: 'floodLevelText', width: 140 },
          { title: '测量日期', dataIndex: 'surveyDate', width: 120 },
          { title: '关联断面', dataIndex: 'sections', minWidth: 180 },
          { title: '操作', dataIndex: 'operations', width: 120, slotName: 'segmentOps' },
        ],
        segmentData: loadSegments(info),
        segmentModalVisible: false,
        segmentMode: 'create',
        segmentEditingKey: '',
        segmentForm: {},
        stationCatalog: loadStationCatalog(),
        videoCatalog: VIDEO_CAMERAS,
        monitorLinks: loadMonitorLinks(info),
        monitorModalVisible: false,
        monitorForm: { stationCodes: [], videoIds: [] },
        stationColumns: [
          { title: '站点名称', dataIndex: 'name', minWidth: 160 },
          { title: '编码', dataIndex: 'code', width: 120 },
          { title: '类别', dataIndex: 'category', width: 120 },
          { title: '水位（m）', dataIndex: 'level', width: 110 },
          { title: '雨量（mm）', dataIndex: 'rain', width: 110 },
          { title: '流量（m³/s）', dataIndex: 'flow', width: 120 },
        ],
        videoColumns: [
          { title: '监控点', dataIndex: 'name', minWidth: 200 },
          { title: '位置', dataIndex: 'position', width: 100 },
          { title: '状态', dataIndex: 'onlineText', width: 90 },
        ],
        sluiceIotColumns: [
          { title: '闸孔', dataIndex: 'name', minWidth: 140 },
          { title: '开度（m）', dataIndex: 'opening', width: 110 },
          { title: '闸上水位（m）', dataIndex: 'upLevel', width: 130 },
          { title: '闸下水位（m）', dataIndex: 'downLevel', width: 130 },
          { title: '过闸流量（m³/s）', dataIndex: 'flow', width: 150 },
          { title: '采集时间', dataIndex: 'time', width: 160 },
          { title: '通信', dataIndex: 'comm', width: 90 },
        ],
        pumpIotColumns: [
          { title: '泵组', dataIndex: 'name', minWidth: 120 },
          { title: '运行状态', dataIndex: 'state', width: 110 },
          { title: '瞬时流量（m³/s）', dataIndex: 'flow', width: 150 },
          { title: '电流（A）', dataIndex: 'current', width: 110 },
          { title: '有功功率（kW）', dataIndex: 'power', width: 140 },
          { title: '采集时间', dataIndex: 'time', width: 160 },
          { title: '通信', dataIndex: 'comm', width: 90 },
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
        return this.segmentData.map((row) => ({
          ...row,
          stakes: (row.startStake || '—') + '—' + (row.endStake || '—'),
          designCrestText: this.elevationText(row.designCrest),
          actualCrestText: this.elevationText(row.actualCrest),
          floodLevelText: this.elevationText(row.floodLevel),
          sections: this.sectionNames(row.sectionKeys),
        }))
      },
      stationOptions() {
        return this.stationCatalog.map((station) => ({
          label: station.name + '（' + station.code + '）',
          value: station.code,
        }))
      },
      videoOptions() {
        return this.videoCatalog.map((camera) => ({
          label: camera.name + ' · ' + camera.position,
          value: camera.id,
        }))
      },
      linkedStationRows() {
        const codes = this.monitorLinks.stationCodes || []
        return codes.map((code) => {
          const station = this.stationCatalog.find((item) => item.code === code)
          const points = this.stationPoints(station)
          return {
            key: code,
            code,
            name: station ? station.name : code,
            category: this.stationCategory(station),
            level: points.indexOf('level') === -1 ? '—' : formatPoint(latestPoint(code, 'level'), 2),
            rain: points.indexOf('rain') === -1 ? '—' : formatPoint(latestPoint(code, 'rain'), 1),
            flow: points.indexOf('flow') === -1 ? '—' : formatPoint(latestPoint(code, 'flow'), 1),
          }
        })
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
      sluiceIotRows() {
        return this.currentType === 'sluice' ? buildSluiceIot(this.info) : []
      },
      pumpIotRows() {
        return this.currentType === 'pump' ? buildPumpIot(this.info) : []
      },
      usedConditionNames() {
        return new Set((this.waterLevelData || []).map((item) => item.condition))
      },
      availableConditionOptions() {
        return (this.operationConditions || [])
          .filter((item) => !this.usedConditionNames.has(item.name) || this.waterLevelForm.condition === item.name)
          .map((item) => ({ label: item.name, value: item.name, key: item.key, start: item.start, end: item.end, source: item.source }))
      },
      canAddWaterLevel() {
        return this.currentType === 'reservoir' && this.availableConditionOptions.some((item) => !this.usedConditionNames.has(item.value))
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
        }
      },
      applyConditionTemplate(name) {
        const recipe = (this.operationConditions || []).find((item) => item.name === name)
        if (!recipe) return
        this.waterLevelForm.conditionKey = recipe.key
        this.waterLevelForm.condition = recipe.name
        if (this.waterLevelMode === 'create') {
          this.waterLevelForm.start = recipe.start
          this.waterLevelForm.end = recipe.end
          this.waterLevelForm.source = recipe.source
        }
      },
      openWaterLevelCreate() {
        if (!this.canAddWaterLevel) {
          ArcoVue.Message.warning('固定控运时期均已录入')
          return
        }
        const first = this.availableConditionOptions.find((item) => !this.usedConditionNames.has(item.value))
        this.waterLevelMode = 'create'
        this.waterLevelEditingKey = ''
        this.waterLevelForm = {
          conditionKey: first ? first.key : '',
          condition: first ? first.value : '',
          level: null,
          upLimit: '+0.10',
          downLimit: '-0.10',
          start: first ? first.start : '',
          end: first ? first.end : '',
          source: first ? first.source : '',
        }
        this.waterLevelModalVisible = true
      },
      openWaterLevelEdit(record) {
        this.waterLevelMode = 'edit'
        this.waterLevelEditingKey = record.key
        this.waterLevelForm = { ...record }
        this.waterLevelModalVisible = true
      },
      saveWaterLevel() {
        if (!this.waterLevelForm.condition || this.waterLevelForm.level === null || this.waterLevelForm.level === '') {
          ArcoVue.Message.warning('请选择控运时期并填写控制水位')
          return
        }
        const fixed = (this.operationConditions || []).some((item) => item.name === this.waterLevelForm.condition)
        if (!fixed) {
          ArcoVue.Message.warning('控运时期名称须为固定枚举项，不可自定义')
          return
        }
        const duplicate = this.waterLevelData.some((item) => item.condition === this.waterLevelForm.condition && item.key !== this.waterLevelEditingKey)
        if (duplicate) {
          ArcoVue.Message.warning('该控运时期已存在，不可重复')
          return
        }
        const recipe = (this.operationConditions || []).find((item) => item.name === this.waterLevelForm.condition)
        const next = {
          ...this.waterLevelForm,
          conditionKey: recipe ? recipe.key : this.waterLevelForm.conditionKey,
          condition: recipe ? recipe.name : this.waterLevelForm.condition,
        }
        if (this.waterLevelMode === 'create') {
          this.waterLevelData.push({ ...next, key: 'water-' + (recipe ? recipe.key : Date.now()) })
        } else {
          const index = this.waterLevelData.findIndex((item) => item.key === this.waterLevelEditingKey)
          if (index !== -1) this.waterLevelData.splice(index, 1, { ...next, key: this.waterLevelEditingKey })
        }
        this.persistWaterLevels()
        this.waterLevelModalVisible = false
        ArcoVue.Message.success(this.waterLevelMode === 'create' ? '控运计划已新增' : '控运计划已保存')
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
      openDocumentCreate() {
        const now = new Date()
        const today = now.getFullYear() + '-' + String(now.getMonth() + 1).padStart(2, '0') + '-' + String(now.getDate()).padStart(2, '0')
        this.documentMode = 'create'
        this.documentEditingKey = ''
        this.documentForm = { category: '', name: '', date: today, source: '', attachmentName: '' }
        this.documentModalVisible = true
      },
      openDocumentEdit(record) {
        this.documentMode = 'edit'
        this.documentEditingKey = record.key
        this.documentForm = { ...record }
        this.documentModalVisible = true
      },
      saveDocument() {
        if (!String(this.documentForm.category || '').trim() || !String(this.documentForm.name || '').trim()) {
          ArcoVue.Message.warning('请填写资料类别和资料名称')
          return
        }
        if (this.documentMode === 'create') {
          this.documentData.push({ ...this.documentForm, key: 'document-' + Date.now() })
        } else {
          const index = this.documentData.findIndex((item) => item.key === this.documentEditingKey)
          if (index !== -1) this.documentData.splice(index, 1, { ...this.documentForm })
        }
        this.documentModalVisible = false
        ArcoVue.Message.success(this.documentMode === 'create' ? '资料文档已新增' : '资料文档已保存')
      },
      onDocumentFileSelected(event) {
        const file = event.target.files && event.target.files[0]
        this.documentForm.attachmentName = file ? file.name : ''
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
        writeArchiveExtra(this.info.id, { segments: this.segmentData })
      },
      emptySegmentForm() {
        return {
          segment: '',
          startStake: '',
          endStake: '',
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
        const payload = {
          segment: String(form.segment).trim(),
          startStake: String(form.startStake).trim(),
          endStake: String(form.endStake).trim(),
          indicator: form.indicator || '设计 / 实测',
          designCrest: form.designCrest === '' || form.designCrest === undefined ? null : form.designCrest,
          actualCrest: form.actualCrest === '' || form.actualCrest === undefined ? null : form.actualCrest,
          floodLevel: form.floodLevel === '' || form.floodLevel === undefined ? null : form.floodLevel,
          surveyDate: form.surveyDate || '',
          sectionKeys: (form.sectionKeys || []).slice(),
        }
        if (this.segmentMode === 'create') {
          this.segmentData.push(Object.assign({ key: 'seg-' + Date.now() }, payload))
        } else {
          const index = this.segmentData.findIndex((item) => item.key === this.segmentEditingKey)
          if (index !== -1) this.segmentData.splice(index, 1, Object.assign({ key: this.segmentEditingKey }, payload))
        }
        this.persistSegments()
        this.segmentModalVisible = false
        ArcoVue.Message.success(this.segmentMode === 'create' ? '堤段沿程资料已新增' : '堤段沿程资料已保存')
      },
      deleteSegment(record) {
        const index = this.segmentData.findIndex((item) => item.key === record.key)
        if (index === -1) return
        this.segmentData.splice(index, 1)
        this.persistSegments()
        ArcoVue.Message.success('堤段沿程资料已删除')
      },
      openMonitorEditor() {
        this.monitorForm = {
          stationCodes: (this.monitorLinks.stationCodes || []).slice(),
          videoIds: (this.monitorLinks.videoIds || []).slice(),
        }
        this.monitorModalVisible = true
      },
      saveMonitorLinks() {
        this.monitorLinks = {
          stationCodes: (this.monitorForm.stationCodes || []).slice(),
          videoIds: (this.monitorForm.videoIds || []).slice(),
        }
        writeArchiveExtra(this.info.id, { monitor: this.monitorLinks })
        this.monitorModalVisible = false
        ArcoVue.Message.success('监测关联已保存')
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
                <a-table :columns="waterLevelColumns" :data="waterLevelData" :pagination="false" :scroll="{ x: 1140 }" row-key="key">
                  <template #operations="{ record }">
                    <a-space :size="12">
                      <a-link @click="openWaterLevelEdit(record)">编辑</a-link>
                      <a-popconfirm content="确认删除该控运计划？" @ok="deleteWaterLevel(record)">
                        <a-link status="danger">删除</a-link>
                      </a-popconfirm>
                    </a-space>
                  </template>
                </a-table>
                <div class="eng-hint"><icon-info-circle />控运时期名称为固定枚举，不可修改；预报按起报时间匹配适用控运时期，控运-规程校核取关联控运时期水位。</div>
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
                <a-table v-if="segmentRows.length" :columns="segmentColumns" :data="segmentRows" :pagination="false" :scroll="{ x: 1280 }" row-key="key">
                  <template #segmentOps="{ record }">
                    <a-space :size="12">
                      <a-link @click="openSegmentEdit(record)">编辑</a-link>
                      <a-popconfirm content="确认删除该堤段沿程资料？" @ok="deleteSegment(record)">
                        <a-link status="danger">删除</a-link>
                      </a-popconfirm>
                    </a-space>
                  </template>
                </a-table>
                <a-empty v-else description="暂无堤段沿程资料" />
                <div class="eng-hint"><icon-info-circle />实测缺项留空，不补 0。断面关联取控制断面目录。</div>
              </template>
            </a-tab-pane>

            <a-tab-pane key="documents" title="资料档案">
              <a-typography-title :heading="6" class="profile-section-title">工程资料文档</a-typography-title>
              <a-table :columns="documentColumns" :data="documentData" :pagination="false" :scroll="{ x: 1100 }" row-key="key">
                <template #documentAttachment="{ record }">{{ record.attachmentName || '—' }}</template>
                <template #documentOperations="{ record }"><a-link @click="openDocumentEdit(record)">编辑</a-link></template>
              </a-table>
              <div class="eng-hint"><icon-info-circle />仅维护当前工程相关的资料文档，不维护责任角色；资料不自动成为可执行规则或门户权限。</div>
            </a-tab-pane>

            <a-tab-pane key="monitor" title="实时监测">
              <a-typography-title :heading="6" class="profile-section-title">水雨情站点</a-typography-title>
              <a-table v-if="linkedStationRows.length" :columns="stationColumns" :data="linkedStationRows" :pagination="false" :scroll="{ x: 860 }" row-key="key" />
              <a-empty v-else description="未关联水雨情站点" />
              <a-typography-title :heading="6" class="profile-section-title eng-monitor-title">视频监控</a-typography-title>
              <a-table v-if="linkedVideoRows.length" :columns="videoColumns" :data="linkedVideoRows" :pagination="false" row-key="key" />
              <a-empty v-else description="未关联视频监控" />
              <template v-if="currentType === 'sluice'">
                <a-typography-title :heading="6" class="profile-section-title eng-monitor-title">闸门物联网监测</a-typography-title>
                <a-table v-if="sluiceIotRows.length" :columns="sluiceIotColumns" :data="sluiceIotRows" :pagination="false" :scroll="{ x: 980 }" row-key="key" />
                <a-empty v-else description="当前水闸没有闸孔明细" />
              </template>
              <template v-else-if="currentType === 'pump'">
                <a-typography-title :heading="6" class="profile-section-title eng-monitor-title">泵组物联网监测</a-typography-title>
                <a-table v-if="pumpIotRows.length" :columns="pumpIotColumns" :data="pumpIotRows" :pagination="false" :scroll="{ x: 980 }" row-key="key" />
                <a-empty v-else description="当前泵站没有泵组台数" />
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
              <a-col :span="24"><a-form-item label="资料类别" required><a-input v-model="documentForm.category" placeholder="如 勘设资料" /></a-form-item></a-col>
              <a-col :span="24"><a-form-item label="资料名称" required><a-input v-model="documentForm.name" placeholder="请输入工程资料文档名称" /></a-form-item></a-col>
              <a-col :span="24"><a-form-item label="批准日期"><a-date-picker v-model="documentForm.date" value-format="YYYY-MM-DD" style="width: 100%" placeholder="请选择批准日期" /></a-form-item></a-col>
              <a-col :span="24"><a-form-item label="来源"><a-input v-model="documentForm.source" placeholder="请输入资料来源" /></a-form-item></a-col>
              <a-col :span="24">
                <a-form-item label="附件">
                  <input ref="documentFileInput" type="file" style="display:none" @change="onDocumentFileSelected" />
                  <a-space>
                    <a-button @click="$refs.documentFileInput.click()">选择附件</a-button>
                    <span>{{ documentForm.attachmentName || '未选择文件' }}</span>
                  </a-space>
                  <div class="eng-hint"><icon-info-circle />原型仅记录所选附件的文件名，不上传服务器。</div>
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
          v-model:visible="waterLevelModalVisible"
          :title="waterLevelMode === 'create' ? '新增控运计划' : '编辑控运计划'"
          :width="620"
          unmount-on-close
          @cancel="waterLevelModalVisible = false"
        >
          <a-form :model="waterLevelForm" layout="vertical">
            <a-row :gutter="16">
              <a-col :span="12">
                <a-form-item label="控运时期" required>
                  <a-select
                    v-if="waterLevelMode === 'create'"
                    v-model="waterLevelForm.condition"
                    :options="availableConditionOptions"
                    placeholder="请选择固定控运时期"
                    @change="applyConditionTemplate"
                  />
                  <a-input v-else :model-value="waterLevelForm.condition" disabled />
                </a-form-item>
              </a-col>
              <a-col :span="12"><a-form-item label="控制水位（m）" required><a-input-number v-model="waterLevelForm.level" :precision="2" style="width: 100%" placeholder="请输入控制水位" /></a-form-item></a-col>
              <a-col :span="12"><a-form-item label="升限"><a-input v-model="waterLevelForm.upLimit" placeholder="如 +0.10" /></a-form-item></a-col>
              <a-col :span="12"><a-form-item label="降限"><a-input v-model="waterLevelForm.downLimit" placeholder="如 -0.10" /></a-form-item></a-col>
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
              <a-col :span="8"><a-form-item label="设计堤顶高程（m）"><a-input-number v-model="segmentForm.designCrest" :precision="2" style="width: 100%" placeholder="可留空" /></a-form-item></a-col>
              <a-col :span="8"><a-form-item label="实测堤顶高程（m）"><a-input-number v-model="segmentForm.actualCrest" :precision="2" style="width: 100%" placeholder="缺测留空" /></a-form-item></a-col>
              <a-col :span="8"><a-form-item label="设计洪水位（m）"><a-input-number v-model="segmentForm.floodLevel" :precision="2" style="width: 100%" placeholder="可留空" /></a-form-item></a-col>
              <a-col :span="12"><a-form-item label="测量日期"><a-date-picker v-model="segmentForm.surveyDate" value-format="YYYY-MM-DD" style="width: 100%" placeholder="请选择测量日期" /></a-form-item></a-col>
              <a-col :span="12">
                <a-form-item label="关联断面">
                  <a-select v-model="segmentForm.sectionKeys" :options="sectionOptions" multiple allow-search allow-clear placeholder="选择控制断面" />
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
          :width="640"
          unmount-on-close
          @cancel="monitorModalVisible = false"
        >
          <a-form :model="monitorForm" layout="vertical">
            <a-form-item label="水雨情站点">
              <a-select v-model="monitorForm.stationCodes" :options="stationOptions" multiple allow-search allow-clear placeholder="选择水雨情站点" />
            </a-form-item>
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
