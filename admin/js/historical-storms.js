/**
 * 历史暴雨档案（ADM-054）。依据 PRD 5.5.4、03 字段字典 1.8 / 1.10：
 * - 发生时间与建档时间分别保存；按发生时段查询系统雨量时序，不在本模块做质量校核或人工导入。
 * - 参与区域固定为余姚市和一大三中（四明湖、梁辉、陆埠、双溪口）；权重取参数预设。
 * - 各区域按代表站权重换算降雨总量和过程。重算已保存档案时先展示差异，不回写监测源。
 * 数据保存在 localStorage。
 */
;(function () {
  const PAGE_META = { label: '历史暴雨', title: '历史暴雨', pageKey: 'preparation/storm-events' }
  const STORAGE_KEY = 'historicalStorms'

  const STATUS_MAP = {
    available: { label: '可用', color: 'green' },
    archived: { label: '已归档', color: 'arcoblue' },
    checking: { label: '待校验', color: 'orange' },
  }

  const SOURCE_OPTIONS = [
    { label: '系统观测查询', value: '系统观测查询' },
    { label: '实测整编', value: '实测整编' },
    { label: '水文年鉴', value: '水文年鉴' },
    { label: '档案移交', value: '档案移交' },
    { label: '第三方共享', value: '第三方共享' },
  ]

  // 一大三中：四明湖为大型，梁辉、陆埠、双溪口为参与预报的三座水库。
  const FIXED_REGIONS = ['余姚市', '四明湖水库', '梁辉水库', '陆埠水库', '双溪口水库']
  const RESERVOIR_REGIONS = ['四明湖水库', '梁辉水库', '陆埠水库', '双溪口水库']
  const CAUSE_OPTIONS = [
    { label: '台风暴雨', value: '台风暴雨' },
    { label: '梅雨', value: '梅雨' },
    { label: '局地强对流', value: '局地强对流' },
    { label: '锋面降雨', value: '锋面降雨' },
    { label: '其他', value: '其他' },
  ]

  function round1(value) {
    return Math.round(Number(value) * 10) / 10
  }

  function maxRainWindow(series, durations, hours) {
    let best = null
    let start = -1
    const values = series || []
    const spans = durations || []
    for (let i = 0; i < values.length; i += 1) {
      let sum = 0
      let span = 0
      for (let j = i; j < values.length; j += 1) {
        const amount = Number(values[j])
        if (!Number.isFinite(amount)) break
        sum += amount
        span += Number(spans[j])
        if (span > hours + 1e-6) break
        if (Math.abs(span - hours) < 1e-6) {
          if (best === null || sum > best) { best = sum; start = i }
          break
        }
      }
    }
    return best === null ? null : { value: round1(best), start }
  }

  const STEP_OPTIONS = [
    { label: '15 分钟', value: 0.25 },
    { label: '30 分钟', value: 0.5 },
    { label: '1 小时', value: 1 },
    { label: '3 小时', value: 3 },
    { label: '6 小时', value: 6 },
    { label: '24 小时', value: 24 },
  ]

  const OBSERVATION_PAGE_SIZE = 12

  const SEED = ForecastPreparationData.clone(ForecastPreparationData.seeds.storms)

  const D = () => window.RainfallDataset

  function stampNow() {
    return D().stamp(Date.now())
  }

  function buildIntervalLabel(time, duration) {
    const start = D().parseTime(time)
    if (!Number.isFinite(start)) return time
    const end = D().stamp(start + Number(duration) * 3600000)
    return String(time).slice(5, 16) + '–' + end.slice(5, 16)
  }

  function calcSeriesTotal(series) {
    const values = (series || []).filter((value) => value !== null && value !== undefined && value !== '' && Number.isFinite(Number(value)))
    if (!values.length) return null
    return Math.round(values.reduce((sum, value) => sum + Number(value), 0) * 10) / 10
  }

  function getFixedRegionDefs() {
    const catalog = RainfallPageTools.catalog()
    const defaults = D().defaultRegionDefs()
    return FIXED_REGIONS.map((name) => catalog.find((item) => item.name === name) || defaults.find((item) => item.name === name)).filter(Boolean)
  }

  function computeStats(dataset, gapCount) {
    const city = dataset.regions.find((region) => region.name === '余姚市') || dataset.regions[0]
    const hours = (dataset.durations || []).reduce((sum, value) => sum + Number(value), 0)
    const rainy = city && city.series ? city.series.reduce((sum, value, index) => sum + (Number(value) > 0 ? Number(dataset.durations[index]) : 0), 0) : 0
    const areaName = city && city.name ? city.name : ''
    const stats = [
      { label: '降雨历时', value: String(round1(hours)), unit: 'h' },
      { label: (areaName ? areaName : '') + '实际降雨历时', value: String(round1(rainy)), unit: 'h' },
    ]
    ;[1, 3, 6, 24].forEach((windowHours) => {
      if (!city) return
      const hit = maxRainWindow(city.series, dataset.durations, windowHours)
      if (!hit) return
      const startTime = dataset.times[hit.start]
      stats.push({ label: areaName + '最大' + windowHours + 'h面雨量', value: hit.value.toFixed(1), unit: 'mm', time: buildIntervalLabel(startTime, windowHours) })
    })
    const stations = (dataset.rawStationSeries || []).map((station) => ({ name: station.name, total: calcSeriesTotal(station.series) })).filter((station) => station.total !== null)
    const center = stations.slice().sort((a, b) => b.total - a.total)[0]
    if (center) stats.push({ label: '暴雨中心', value: center.name + ' ' + center.total.toFixed(1), unit: 'mm' })
    ;[50, 100, 250].forEach((limit) => stats.push({ label: '≥' + limit + 'mm站数', value: String(stations.filter((station) => station.total >= limit).length), unit: '站' }))
    if (gapCount) stats.push({ label: '缺测时段', value: String(gapCount), unit: '个' })
    return stats
  }

  function inferCause(record) {
    if (record.cause) return record.cause
    const text = String(record.name || '') + String(record.summary || '')
    if (text.indexOf('台风') > -1) return '台风暴雨'
    if (text.indexOf('梅雨') > -1) return '梅雨'
    if (text.indexOf('强对流') > -1 || text.indexOf('短历时') > -1) return '局地强对流'
    return '其他'
  }

  // 内置示意记录若尚未生成 dataset，按其发生时段与参数预设自动补齐站点时序和区域降雨过程，便于详情与编辑一致查看。
  function prepareRecord(record) {
    if (!record) return record
    delete record.attachments
    if (!record.cause) record.cause = inferCause(record)
    if (record.typhoonId === undefined) record.typhoonId = ''
    if (record.typhoonName === undefined) record.typhoonName = ''
    if (record.dataset) {
      record.stats = computeStats(record.dataset, Array.isArray(record.gaps) ? record.gaps.length : 0)
      return record
    }
    if (!record.start || !record.end || !window.HydrologyDataset || !window.HydrologyDataset.rain) return record
    const step = Number(record.step || 1)
    const axis = D().realAxis(record.start, record.end, step)
    if (!axis || !axis.times || !axis.times.length) return record
    const regions = getFixedRegionDefs().map((def) => withRuleStations(D().regionDef({ id: def.id, type: def.type, name: def.name })))
    const seen = new Set()
    const stations = []
    regions.forEach((region) => (region.stations || []).forEach((s) => {
      if (seen.has(s.code)) return
      seen.add(s.code)
      stations.push({ code: s.code, name: s.name })
    }))
    const rawStationSeries = stations.map((s) => ({
      code: s.code,
      name: s.name,
      series: window.HydrologyDataset.rain.intervalSeries(s.code, axis.times, axis.durations),
    }))
    if (rawStationSeries.some((s) => s.series.some((v) => v === null || v === undefined || !Number.isFinite(Number(v))))) return record
    let regionRows
    try {
      regionRows = regions.map((r) => {
        const series = D().convert(axis.durations, rawStationSeries, r.stations)
        return {
          id: r.id, type: r.type, name: r.name,
          areaCoef: Number(r.areaCoef), intensityCoef: Number(r.intensityCoef), partitionId: r.partitionId || '',
          baseTotal: null,
          stations: r.stations.map((s) => ({ code: s.code, name: s.name, weight: Number(s.weight) })),
          pattern: [], generated: series.slice(), series, edited: false,
        }
      })
    } catch (_) {
      return record
    }
    const partitionSet = D().loadPartitions()
    const dataset = D().finalize({
      ownerType: 'historical',
      inputPath: 'STATION_PROCESS',
      sourceKind: 'observation',
      step,
      times: axis.times.slice(),
      durations: axis.durations.slice(),
      stationInput: rawStationSeries.map((s) => ({ code: s.code, name: s.name, series: s.series.slice() })),
      rawStationSeries: rawStationSeries.map((s) => ({ code: s.code, name: s.name, series: s.series.slice() })),
      revisions: [],
      quality: null,
      retrieve: { mode: 'system', retrievedAt: record.updatedAt || record.end, sourceFile: '', semantics: 'interval' },
      regions: regionRows,
      partitionSet: RainfallPageTools.clone(partitionSet),
      ruleSnapshot: D().ruleSnapshot(regions),
      updatedAt: record.updatedAt || record.end,
    })
    record.step = step
    record.createdAt = record.createdAt || record.start
    record.updatedAt = record.updatedAt || record.end
    record.times = dataset.times.slice()
    record.rainProcess = dataset.regions[0] ? dataset.regions[0].series.map((value, i) => ({ time: dataset.times[i], rainfall: value })) : []
    record.regions = dataset.regions.map((r) => ({ id: r.id, name: r.name, total: r.total, areaCoef: r.areaCoef, intensityCoef: r.intensityCoef }))
    record.stats = computeStats(dataset, 0)
    record.dataset = dataset
    return record
  }

  function emptyForm() {
    return { source: '', range: [], regionId: '', keyword: '', cause: '', typhoonId: '' }
  }

  function withRuleStations(region) {
    region.stations = RainfallPageTools.defaults(region).map((s) => ({ ...s, _key: s.code }))
    return region
  }

  // 编辑对象：建档信息 + 发生时段 + 取数 + 区域集合 + 站点观测（原始 / 修订）+ 质量校核。
  function emptyEditor() {
    return {
      inputPath: 'STATION_PROCESS',
      name: '', cause: '', typhoonId: '', source: '系统观测查询', status: 'available', summary: '',
      start: '', end: '', step: 1,
      retrieveMode: 'system', retrievedAt: '', sourceFile: '', semantics: 'interval',
      times: [], durations: [],
      regions: D().defaultRegionDefs().map((def) => withRuleStations(D().regionDef(def))),
      stationInput: [],
      originalInput: [],
      revisions: [],
      quality: null,
      result: null, resultSignature: '', processError: '',
      activeRegion: '',
      _id: '',
    }
  }

  function toDateObj(value) {
    if (!value) return undefined
    const ms = D().parseTime(value)
    return Number.isFinite(ms) ? new Date(ms) : undefined
  }

  const HistoricalStormsPage = {
    name: 'HistoricalStormsPage',
    mixins: [RainfallPageTools.DatasetEditor],
    data() {
      return {
        pageMeta: PAGE_META,
        statusMap: STATUS_MAP,
        sourceOptions: SOURCE_OPTIONS,
        causeOptions: CAUSE_OPTIONS,
        stepOptions: STEP_OPTIONS,
        typhoons: window.FieldTyphoonStore ? window.FieldTyphoonStore.read() : [],
        form: emptyForm(),
        searchExpanded: false,
        isMobile: typeof window !== 'undefined' ? window.innerWidth <= 768 : false,
        mockList: (window.MonitoringPrepStore
          ? window.MonitoringPrepStore.load(window.MonitoringPrepStore.KEYS[STORAGE_KEY], SEED)
          : D().clone(SEED)).map(prepareRecord),
        data: [],
        loading: false,
        pagination: { current: 1, pageSize: 10, total: 0 },
        selectedId: '',
        detailVisible: false,
        activeTab: 'stats',
        detailRegion: '',
        columns: [
          { title: '事件名', dataIndex: 'name', width: 164, ellipsis: true, tooltip: true },
          { title: '成因', dataIndex: 'cause', width: 92, slotName: 'cause' },
          { title: '关联台风', dataIndex: 'typhoonId', width: 112, ellipsis: true, tooltip: true, slotName: 'typhoon' },
          { title: '发生时间', dataIndex: 'start', width: 152, slotName: 'period' },
          { title: '历时 (h)', dataIndex: 'durationHours', width: 76, align: 'right', slotName: 'duration' },
          { title: '余姚市 (mm)', dataIndex: 'cityRain', width: 96, align: 'right', slotName: 'cityRain' },
          { title: '最大库区', dataIndex: 'maxZone', width: 140, ellipsis: true, tooltip: true, slotName: 'maxZone' },
          { title: '最大1h (mm)', dataIndex: 'max1h', width: 96, align: 'right', slotName: 'max1h' },
          { title: '来源', dataIndex: 'source', width: 104, ellipsis: true, tooltip: true },
          { title: '就绪状态', dataIndex: 'readiness', width: 86, slotName: 'readiness' },
          { title: '操作', dataIndex: 'operations', width: 156, fixed: 'right', slotName: 'operations' },
        ],
        refStatusMap: {
          available: { label: '可用', color: 'green' },
          missing: { label: '缺失', color: 'orange' },
          disabled: { label: '停用', color: 'gray' },
        },
        refColumns: [
          { title: '引用对象', dataIndex: 'obj', minWidth: 240, ellipsis: true, tooltip: true },
          { title: '数据类别', dataIndex: 'kind', width: 150 },
          { title: '版本', dataIndex: 'version', width: 100 },
          { title: '可用状态', dataIndex: 'status', width: 110, slotName: 'refStatus' },
        ],
        revisionColumns: [
          { title: '雨量站', dataIndex: 'name', width: 140 },
          { title: '时段', dataIndex: 'time', width: 180 },
          { title: '原始值 (mm)', dataIndex: 'original', width: 120, align: 'right' },
          { title: '修订值 (mm)', dataIndex: 'value', width: 120, align: 'right' },
          { title: '理由', dataIndex: 'reason', minWidth: 220, ellipsis: true, tooltip: true },
          { title: '修订人 / 时间', dataIndex: 'byAt', width: 230 },
          { title: '操作', dataIndex: 'operations', width: 80, slotName: 'operations' },
        ],
        refDrawerVisible: false,
        refEditor: { mode: 'platform', obj: '', kind: '逐时降雨', version: 'v1.0', status: 'available' },
        refModeOptions: [{ label: '平台资料引用', value: 'platform' }, { label: '人工导入', value: 'manual' }],
        drawerVisible: false,
        drawerMode: 'create',
        editor: emptyEditor(),
        saving: false,
        // 修订弹窗：逐条填写修订值与理由。
        revisionVisible: false,
        revisionDraft: null,
        // 重算差异：展示原始观测与修订后过程的差异，确认后才保存。
        diffVisible: false,
        diffRows: [],
        gapVisible: false,
        gapRows: [],
        observationPage: 1,
        detailObservationPage: 1,
      }
    },
    computed: {
      // 依赖 isMobile（随 resize 更新）以触发重算：窄屏全宽，宽屏按当前窗口宽度。
      drawerWidth() {
        return this.isMobile ? '100%' : Math.min(1120, window.innerWidth - 80)
      },
      drawerTitle() {
        return this.drawerMode === 'create' ? '新增' + this.pageMeta.label : '编辑' + this.pageMeta.label
      },
      typhoonOptions() {
        return this.typhoons.map((item) => ({ label: (window.FieldTyphoonStore && FieldTyphoonStore.eventDisplayLabel ? FieldTyphoonStore.eventDisplayLabel(item) : item.name), value: item.id }))
      },
      hasAdvancedFilters() {
        return !!String(this.form.keyword || '').trim() || !!this.form.source || !!this.form.regionId || !!this.form.typhoonId
      },
      selected() {
        return this.mockList.find((r) => r.id === this.selectedId) || null
      },
      dataset() {
        return (this.selected && this.selected.dataset) || null
      },
      // 数据集缺少汇总（未校核或旧数据）时按「不可用」展示，不让模板解引用空值。
      summary() {
        return (this.dataset && this.dataset.summary) || { available: false, reason: '数据集尚未完成校核', totalArea: null, eventMeanTotal: null }
      },
      summaryRows() {
        if (!this.dataset) return []
        const rows = (this.dataset.partitionSet && this.dataset.partitionSet.rows) || []
        return this.dataset.regions
          .filter((region) => region.partitionId && rows.some((row) => row.id === region.partitionId))
          .map((region) => {
            const partition = rows.find((row) => row.id === region.partitionId)
            return { id: region.id, partition: partition.name, code: partition.code, area: partition.area, region: region.name, total: region.total }
          })
      },
      filterRegionOptions() {
        return this.regionCatalog.filter((r) => !this.form.regionType || r.type === this.form.regionType).map((r) => ({ label: r.name, value: r.id }))
      },
      regionColumns() {
        return RainfallPageTools.STATION_COLUMNS.filter((column) => column.dataIndex !== 'ops')
      },
      // 时段须与当前起止时间、步长一致。
      axisCurrent() {
        return this.editor.times.length > 0 && JSON.stringify(this.editor.times) === JSON.stringify(this.axisOf().times || [])
      },
      timeRange() {
        const start = toDateObj(this.editor.start)
        const end = toDateObj(this.editor.end)
        return start && end ? [start, end] : []
      },
      observationTotals() {
        return (this.editor.originalInput || []).map((station) => this.seriesTotal(station.series))
      },
      observationPageRows() {
        const start = (this.observationPage - 1) * OBSERVATION_PAGE_SIZE
        return this.editor.times.slice(start, start + OBSERVATION_PAGE_SIZE).map((time, offset) => ({ time, index: start + offset }))
      },
      detailStations() {
        return (this.dataset && this.dataset.rawStationSeries) || []
      },
      detailObservationTotals() {
        return this.detailStations.map((station) => this.seriesTotal(station.series))
      },
      detailObservationPageRows() {
        const times = (this.dataset && this.dataset.times) || []
        const start = (this.detailObservationPage - 1) * OBSERVATION_PAGE_SIZE
        return times.slice(start, start + OBSERVATION_PAGE_SIZE).map((time, offset) => ({ time, index: start + offset }))
      },
      qualityIssues() {
        return this.editor.quality ? this.editor.quality.issues : []
      },
      revisionCount() {
        return this.editor.revisions.length
      },
      detailRevisions() {
        return (this.dataset && this.dataset.revisions) || []
      },
      detailQuality() {
        return (this.dataset && this.dataset.quality) || null
      },
      detailRetrieve() {
        return (this.dataset && this.dataset.retrieve) || null
      },
      detailRegionRows() {
        if (!this.dataset) return []
        return this.dataset.regions.map((r) => ({
          id: r.id, name: r.name, type: r.type, stations: this.stationText(r), areaCoef: r.areaCoef, intensityCoef: r.intensityCoef, partition: this.partitionName(r.partitionId), total: r.total, peak: r.peakIntensity, peakText: this.peakText(r, this.dataset.times),
        }))
      },
      legacyRegionRows() {
        const selected = this.selected
        if (!selected || this.dataset || !Array.isArray(selected.regions)) return []
        return selected.regions
      },
    },
    mounted() {
      this._onResize = () => {
        this.isMobile = window.innerWidth <= 768
      }
      window.addEventListener('resize', this._onResize)
      this.fetchData(1, this.pagination.pageSize)
    },
    beforeUnmount() {
      if (this._onResize) window.removeEventListener('resize', this._onResize)
    },
    methods: {
      persist() {
        if (window.MonitoringPrepStore) {
          window.MonitoringPrepStore.save(window.MonitoringPrepStore.KEYS[STORAGE_KEY], this.mockList)
        }
      },
      num(value, digits = 1) {
        return D().valid(value) ? Number(value).toFixed(digits) : '—'
      },
      readiness(record) {
        return D().readiness(record)
      },
      stationText(region) {
        return region.stations && region.stations.length ? region.stations.map((s) => s.name + ' ' + Number(s.weight).toFixed(2) + '%').join('、') : '—'
      },
      partitionName(id) {
        const rows = (this.dataset && this.dataset.partitionSet && this.dataset.partitionSet.rows) || []
        const hit = rows.find((row) => row.id === id)
        return hit ? hit.name : '—'
      },
      regionCountOf(record) {
        return record.dataset ? record.dataset.regions.length : '—'
      },
      // 场次平均累计面雨量只取不重叠分区面积加权结果；未配置或校核异常时为空。
      eventTotalOf(record) {
        return record.dataset && record.dataset.summary && record.dataset.summary.available ? record.dataset.summary.eventMeanTotal : null
      },
      issueLabel(kind) {
        return this.issueMap[kind] ? this.issueMap[kind].label : kind
      },
      issueColor(kind) {
        return this.issueMap[kind] ? this.issueMap[kind].color : 'gray'
      },
      toDateStr(v) {
        if (!v) return ''
        if (typeof v === 'string') return v.slice(0, 10)
        if (v instanceof Date) return v.getFullYear() + '-' + String(v.getMonth() + 1).padStart(2, '0') + '-' + String(v.getDate()).padStart(2, '0')
        return String(v).slice(0, 10)
      },
      toggleSearchExpand() {
        this.searchExpanded = !this.searchExpanded
      },
      filterRows() {
        const form = this.form
        const from = form.range && form.range.length === 2 ? this.toDateStr(form.range[0]) : ''
        const to = form.range && form.range.length === 2 ? this.toDateStr(form.range[1]) : ''
        return this.mockList.filter((record) => {
          if (form.source && record.source !== form.source) return false
          if (form.cause && record.cause !== form.cause) return false
          if (form.typhoonId && record.typhoonId !== form.typhoonId) return false
          if (form.regionId && !(record.dataset ? record.dataset.regions.some((region) => region.id === form.regionId) : false)) return false
          const startDate = String(record.start || '').slice(0, 10)
          if (from && startDate < from) return false
          if (to && startDate > to) return false
          const keyword = String(form.keyword || '').trim()
          if (keyword && String(record.name).indexOf(keyword) === -1 && String(record.code).indexOf(keyword) === -1) return false
          return true
        })
      },
      fetchData(page, pageSize) {
        this.loading = true
        const list = this.filterRows()
        const size = pageSize || this.pagination.pageSize
        const total = list.length
        const start = (page - 1) * size
        this.data = list.slice(start, start + size)
        this.pagination = { current: page, pageSize: size, total }
        this.loading = false
        if (this.selected) this.syncDetailTab()
      },
      onSearch() {
        this.fetchData(1, this.pagination.pageSize)
      },
      onReset() {
        this.form = emptyForm()
        this.searchExpanded = false
        this.fetchData(1, this.pagination.pageSize)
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
      rowClass(record) {
        return record.id === this.selectedId ? 'is-selected-row' : ''
      },
      selectRow(record) {
        this.selectedId = record.id
        this.detailObservationPage = 1
      },
      stepLabel(step) {
        const hit = STEP_OPTIONS.find((item) => item.value === Number(step))
        return hit ? hit.label : (step ? step + ' 小时' : '—')
      },
      typhoonText(record) {
        if (!record) return '—'
        const hit = this.typhoons.find((item) => item.id === record.typhoonId)
        return hit ? ((window.FieldTyphoonStore && FieldTyphoonStore.eventDisplayLabel) ? FieldTyphoonStore.eventDisplayLabel(hit) : hit.name) : (record.typhoonName || '—')
      },
      typhoonShortName(record) {
        if (!record) return '—'
        const hit = this.typhoons.find((item) => item.id === record.typhoonId)
        return hit ? hit.name : (record.typhoonName || '—')
      },
      // 详情的区域页签随选中档案同步：选中键无匹配项时页签内容不显示。
      syncDetailTab() {
        const regions = (this.selected && this.selected.dataset && this.selected.dataset.regions) || []
        if (!regions.some((r) => r.id === this.detailRegion)) this.detailRegion = regions[0] ? regions[0].id : ''
      },
      goDetail(record) {
        this.typhoons = window.FieldTyphoonStore ? window.FieldTyphoonStore.read() : []
        this.selectRow(record)
        this.detailRegion = record.dataset && record.dataset.regions[0] ? record.dataset.regions[0].id : ''
        this.activeTab = 'stats'
        this.detailVisible = true
      },
      closeDetail() {
        this.detailVisible = false
      },
      editFromDetail() {
        const target = this.selected
        this.detailVisible = false
        if (target) this.openEdit(target)
      },
      openCreate() {
        this.drawerMode = 'create'
        this.typhoons = window.FieldTyphoonStore ? window.FieldTyphoonStore.read() : []
        this.regionCatalog = RainfallPageTools.catalog()
        this.partitionSet = D().loadPartitions()
        const editor = emptyEditor()
        editor.regions = this.fixedRegions()
        editor.activeRegion = editor.regions[0] ? editor.regions[0].id : ''
        this.editor = editor
        this.observationPage = 1
        this.syncStationInput()
        this.drawerVisible = true
      },
      openEdit(record) {
        this.drawerMode = 'edit'
        this.typhoons = window.FieldTyphoonStore ? window.FieldTyphoonStore.read() : []
        const editor = emptyEditor()
        const dataset = record.dataset
        Object.assign(editor, {
          name: record.name, cause: record.cause || '', typhoonId: record.typhoonId || '', source: record.source, status: record.status || 'available', summary: record.summary || '',
          start: record.start, end: record.end, step: Number(record.step) || 1, _id: record.id,
        })
        if (dataset) {
          const retrieve = dataset.retrieve || {}
          editor.retrieveMode = retrieve.mode || 'import'
          editor.retrievedAt = retrieve.retrievedAt || ''
          editor.sourceFile = retrieve.sourceFile || ''
          editor.semantics = retrieve.semantics || 'interval'
          editor.times = (dataset.times || []).slice()
          editor.durations = (dataset.durations || []).slice()
          editor.regions = (dataset.regions || []).map((r) => ({
            id: r.id, type: r.type, name: r.name,
            areaCoef: r.areaCoef, intensityCoef: r.intensityCoef, partitionId: r.partitionId || '', baseTotal: r.baseTotal,
            stations: (r.stations || []).map((s) => ({ code: s.code, name: s.name, weight: Number(s.weight), _key: s.code })),
            series: (r.series || []).slice(), generated: (r.series || []).slice(), pattern: [], edited: false,
          }))
          editor.originalInput = (dataset.rawStationSeries || []).map((s) => ({ code: s.code, name: s.name, series: (s.series || []).slice() }))
          editor.revisions = D().clone(dataset.revisions || [])
          editor.stationInput = D().applyRevisions(editor.originalInput, editor.revisions)
          editor.quality = dataset.quality ? D().clone(dataset.quality) : null
        } else {
          // 旧资料只有示意面雨量过程：带入发生时段与原区域累计量，站点观测须重新取数或导入。
          const series = record.rainProcess || []
          const step = Number(record.step) || 1
          editor.start = record.start; editor.end = record.end; editor.step = step
          const axis = D().realAxis(record.start, record.end, step)
          if (axis) { editor.times = axis.times; editor.durations = axis.durations }
          ;(Array.isArray(record.regions) ? record.regions : []).forEach((old) => {
            const hit = editor.regions.find((r) => D().regionName(r.name) === D().regionName(old.name))
            if (!hit) return
            if (D().valid(old.total)) hit.baseTotal = Number(old.total)
            if (old.areaCoef !== undefined && old.areaCoef !== null) hit.areaCoef = Number(old.areaCoef)
          })
        }
        editor.activeRegion = editor.regions[0] ? editor.regions[0].id : ''
        if (dataset) {
          editor.result = { at: Date.now() }
          editor.resultSignature = this.inputSignature
        }
        this.syncStationInput()
        this.editor = editor
        this.drawerVisible = true
      },
      closeDrawer() {
        this.drawerVisible = false
      },
      setTime(field, value) {
        if (!value) {
          this.editor[field] = ''
          return
        }
        if (value instanceof Date) this.editor[field] = D().stamp(value.getTime())
        else this.editor[field] = String(value).replace('T', ' ').slice(0, 16)
      },
      onTimeRange(value) {
        const range = value || []
        this.setTime('start', range[0])
        this.setTime('end', range[1])
      },
      datasetToday() {
        return (window.HydrologyDataset && window.HydrologyDataset.TODAY) || '2026-11-28'
      },
      shiftDate(text, days) {
        const parts = String(text || '').split('-')
        const date = new Date(Number(parts[0]), Number(parts[1]) - 1, Number(parts[2]))
        date.setDate(date.getDate() + days)
        const pad = (n) => String(n).padStart(2, '0')
        return date.getFullYear() + '-' + pad(date.getMonth() + 1) + '-' + pad(date.getDate())
      },
      applyPreset(hours) {
        const today = this.datasetToday()
        const days = Math.round(Number(hours) / 24)
        this.editor.end = today + ' 08:00'
        this.editor.start = this.shiftDate(today, -days) + ' 08:00'
      },
      disableFutureDate(date) {
        if (!date) return false
        const pad = (n) => String(n).padStart(2, '0')
        const key = date.getFullYear() + '-' + pad(date.getMonth() + 1) + '-' + pad(date.getDate())
        return key > this.shiftDate(this.datasetToday(), 1)
      },
      onStepOption(value) {
        const step = Number(value)
        if (step > 0) this.editor.step = step
      },
      seriesTotal(series) {
        const values = (series || []).filter((value) => value !== null && value !== undefined && value !== '' && Number.isFinite(Number(value)))
        if (!values.length) return null
        return Math.round(values.reduce((sum, value) => sum + Number(value), 0) * 10) / 10
      },
      fixedRegionDefs() {
        const catalog = RainfallPageTools.catalog()
        const defaults = D().defaultRegionDefs()
        return FIXED_REGIONS.map((name) => catalog.find((item) => item.name === name) || defaults.find((item) => item.name === name)).filter(Boolean)
      },
      regionScale(def) {
        if (!def || def.name === '余姚市') return '行政区'
        if (def.name === '四明湖水库') return '大型'
        return '中型'
      },
      fixedRegionOptions() {
        const selected = new Set((this.editor.regions || []).map((region) => region.id))
        return this.fixedRegionDefs().map((def) => ({ id: def.id, name: def.name, type: def.type, scale: this.regionScale(def), on: selected.has(def.id) }))
      },
      fixedRegions() {
        return this.fixedRegionDefs().map((def) => withRuleStations(D().regionDef({ id: def.id, type: def.type, name: def.name })))
      },
      toggleFixedRegion(option) {
        const current = this.editor.regions.findIndex((region) => region.id === option.id)
        const apply = () => {
          if (current > -1) {
            if (this.editor.regions.length === 1) return ArcoVue.Message.warning('至少保留一个区域')
            const removed = this.editor.regions[current]
            this.editor.regions.splice(current, 1)
            if (this.editor.activeRegion === removed.id) this.editor.activeRegion = this.editor.regions[0].id
          } else {
            const def = this.fixedRegionDefs().find((item) => item.id === option.id)
            if (!def) return
            const order = this.fixedRegionDefs().map((item) => item.id)
            const region = withRuleStations(D().regionDef({ id: def.id, type: def.type, name: def.name }))
            this.editor.regions = this.editor.regions.concat([region]).sort((a, b) => order.indexOf(a.id) - order.indexOf(b.id))
            this.editor.activeRegion = region.id
          }
          this.syncStationInput()
          this.editor.result = null
          this.editor.resultSignature = ''
          this.editor.originalInput = []
          this.editor.retrievedAt = ''
          this.observationPage = 1
        }
        if (this.editor.result || this.editor.originalInput.length) this.confirmChange('调整区域', '调整参与区域后，已查询的降雨和换算结果会清除。', apply)
        else apply()
      },
      syncRuleRegions() {
        const apply = () => {
          this.regionCatalog = RainfallPageTools.catalog()
          this.partitionSet = D().loadPartitions()
          const fresh = this.fixedRegions()
          this.editor.regions = this.editor.regions.map((region) => fresh.find((item) => item.id === region.id) || region)
          this.editor.originalInput = []
          this.editor.revisions = []
          this.editor.quality = null
          this.editor.result = null
          this.editor.resultSignature = ''
          this.editor.retrievedAt = ''
          this.observationPage = 1
          this.syncStationInput()
          ArcoVue.Message.success('已按参数预设更新代表站权重')
        }
        if (this.editor.originalInput.length || this.editor.result) {
          ArcoVue.Modal.confirm({ title: '同步参数预设', content: '将用参数预设中的代表站与权重更新当前区域，已查询的降雨和换算结果会清除。', okText: '确认', onOk: apply })
          return
        }
        apply()
      },
      prepareAxis() {
        const axis = D().realAxis(this.editor.start, this.editor.end, this.editor.step)
        if (!axis) {
          ArcoVue.Message.warning(this.editor.start && this.editor.end ? '起止时间须能被步长整除，且结束晚于开始' : '请先选择发生时间')
          return false
        }
        if (axis.count > 10000) {
          ArcoVue.Message.warning('时段数不超过 10000')
          return false
        }
        if (!this.editor.regions.length) {
          ArcoVue.Message.warning('请至少选择一个已配置代表站的区域')
          return false
        }
        const invalid = this.editor.regions.find((region) => {
          try { RainfallPageTools.validateWeights(region.stations); return false } catch (error) { this.editor.processError = region.name + '：' + error.message; return true }
        })
        if (invalid) {
          ArcoVue.Message.warning(this.editor.processError)
          return false
        }
        this.editor.times = axis.times
        this.editor.durations = axis.durations
        if (!this.editor.regions.some((region) => region.id === this.editor.activeRegion)) this.editor.activeRegion = this.editor.regions[0].id
        this.syncStationInput()
        this.observationPage = 1
        return true
      },
      pickerDate(value) {
        return toDateObj(value)
      },
      axisOf() {
        return D().realAxis(this.editor.start, this.editor.end, this.editor.step) || { times: [] }
      },
      onStepInput(value) {
        const minutes = Number(value)
        if (Number.isFinite(minutes) && minutes > 0) this.editor.step = minutes / 60
      },
      // 建立时段：按发生起止时间与步长；起止须能被步长整除。
      rebuildIntervals() {
        const axis = D().realAxis(this.editor.start, this.editor.end, this.editor.step)
        if (!axis) return ArcoVue.Message.warning(this.editor.start && this.editor.end ? '起止时间须能被步长整除，且不超过 10000 个时段' : '请先选择发生起止时间')
        if (axis.count > 10000) return ArcoVue.Message.warning('时段数不超过 10000')
        this.editor.times = axis.times
        this.editor.durations = axis.durations
        this.editor.activeRegion = this.editor.regions[0] ? this.editor.regions[0].id : ''
        this.afterIntervalsBuilt()
      },
      extraSignature() {
        return JSON.stringify({ revisions: this.editor.revisions })
      },
      onRetrieveModeChange() {
        this.editor.retrievedAt = ''; this.editor.sourceFile = ''
        this.editor.originalInput = []; this.editor.revisions = []; this.editor.quality = null
        this.afterIntervalsBuilt()
      },
      // 按发生时间范围读取统一雨量时序，再按各区域代表站权重换算区域总量和过程。
      queryObservations() {
        if (!this.prepareAxis()) return
        const rain = window.HydrologyDataset && window.HydrologyDataset.rain
        if (!rain || typeof rain.intervalSeries !== 'function') return ArcoVue.Message.warning('降雨时序数据未接入')
        if (!this.editor.stationInput.length) return ArcoVue.Message.warning('参与区域没有代表雨量站，请先在参数预设中配置')
        const original = this.editor.stationInput.map((station) => ({
          code: station.code,
          name: station.name,
          series: rain.intervalSeries(station.code, this.editor.times, this.editor.durations),
        }))
        this.editor.originalInput = original
        this.editor.revisions = []
        this.editor.sourceFile = ''
        this.editor.retrievedAt = stampNow()
        this.editor.originalInput = original
        this.editor.stationInput = original.map((station) => ({ code: station.code, name: station.name, series: station.series.slice() }))
        const gaps = []
        original.forEach((station) => station.series.forEach((value, index) => {
          if (value === null || value === undefined || value === '') gaps.push({ code: station.code, name: station.name, index, time: this.editor.times[index] })
        }))
        this.gapRows = gaps
        if (gaps.length) {
          this.gapVisible = true
          return
        }
        this.finishConvert()
      },
      confirmGaps() {
        this.gapVisible = false
        this.finishConvert()
      },
      convertAvailable(durations, input, stations) {
        if (!stations.length) throw Error('缺少代表雨量站')
        return durations.map((unused, index) => {
          const available = stations.filter((station) => {
            const row = input.find((item) => item.code === station.code)
            return row && D().valid(row.series[index])
          })
          if (!available.length) throw Error('第 ' + (index + 1) + ' 时段代表站全部缺测')
          const weightSum = available.reduce((sum, station) => sum + Number(station.weight), 0)
          const areal = available.reduce((sum, station) => {
            const row = input.find((item) => item.code === station.code)
            return sum + Number(row.series[index]) * Number(station.weight) / weightSum
          }, 0)
          return Number(areal.toFixed(6))
        })
      },
      finishConvert() {
        const editor = this.editor
        try {
          editor.regions.forEach((region) => {
            const series = this.gapRows.length
              ? this.convertAvailable(editor.durations, editor.stationInput, region.stations)
              : D().convert(editor.durations, editor.stationInput, region.stations)
            region.series = series
            region.generated = series.slice()
            region.pattern = []
            region.edited = false
          })
          editor.result = { at: Date.now() }
          editor.resultSignature = this.inputSignature
          editor.processError = ''
        } catch (error) {
          editor.processError = error.message
          ArcoVue.Message.warning(error.message)
          return
        }
        const original = editor.originalInput
        const allZero = original.every((station) => station.series.every((value) => Number(value) === 0))
        if (allZero) ArcoVue.Message.info('所选时段内各站累计雨量为 0 mm，可调整时间范围重新查询')
        else ArcoVue.Message.success('已查询 ' + original.length + ' 个雨量站、' + this.editor.times.length + ' 个时段，并完成区域换算')
      },
      // 宽松导入：按时段对齐，缺测、负值、非数值原样保留为 null / 原值，交由质量校核标记；缺测不按零处理。
      lenientImport(text) {
        const lines = String(text).replace(/^\uFEFF/, '').trim().split(/\r?\n/).map((r) => r.split(/[,，\t]/).map((v) => v.trim()))
        if (lines.length < 2) throw Error('文件需要表头与观测数据')
        const header = lines.shift()
        const input = this.editor.stationInput
        const columns = input.map((s) => {
          const found = header.map((h, i) => h === s.code || h === s.name ? i : -1).filter((i) => i > 0)
          if (found.length !== 1) throw Error(s.name + '列缺失或重复，请使用模板站点编码')
          return found[0]
        })
        if (lines.length !== this.editor.times.length) throw Error('观测行数（' + lines.length + '）与时段数（' + this.editor.times.length + '）不一致')
        const seen = new Set()
        return lines.map((cells, i) => {
          const label = RainfallPageTools.normalizeLabel(cells[0])
          if (seen.has(label)) throw Error('存在重复时段')
          seen.add(label)
          if (label !== RainfallPageTools.normalizeLabel(this.editor.times[i])) throw Error('第 ' + (i + 1) + ' 行时段与当前时段不一致，请使用当前模板')
          return columns.map((c) => (cells[c] === '' || cells[c] === undefined ? null : (Number.isFinite(Number(cells[c])) ? Number(cells[c]) : null)))
        })
      },
      importObservations(file) {
        const reader = new FileReader()
        reader.onload = () => {
          try {
            const values = this.lenientImport(reader.result)
            this.editor.originalInput = this.editor.stationInput.map((s, i) => ({ code: s.code, name: s.name, series: values.map((row) => row[i]) }))
            this.editor.revisions = []
            this.editor.retrievedAt = stampNow()
            this.editor.sourceFile = file.name
            this.runQualityCheck()
            this.afterIntervalsBuilt()
            ArcoVue.Message.success('站点观测已导入，请查看质量校核结果')
          } catch (error) { this.editor.processError = error.message; ArcoVue.Message.warning(error.message) }
        }
        reader.readAsText(file, 'utf-8')
      },
      pickObservationFile() {
        if (this.$refs.observationFile) this.$refs.observationFile.click()
      },
      onObservationFile(event) {
        const file = event.target.files && event.target.files[0]
        event.target.value = ''
        if (file) this.importObservations(file)
      },
      downloadTemplate() {
        RainfallPageTools.downloadCsv('历史暴雨站点观测模板.csv', ['时段'].concat(this.editor.stationInput.map((s) => s.code)), this.editor.times.map((t) => [t].concat(this.editor.stationInput.map(() => ''))))
      },
      runQualityCheck() {
        this.editor.quality = D().qualityCheck(this.editor.originalInput, { times: this.editor.times }, { sourceKind: this.editor.semantics })
      },
      // 校核项是否已有修订（同一站同一时段）；计数复位只作提示，不阻止保存。
      isRevised(issue) {
        return this.editor.revisions.some((r) => r.code === issue.code && r.index === issue.index)
      },
      unresolvedIssues() {
        return this.qualityIssues.filter((issue) => issue.kind !== 'reset' && !this.isRevised(issue))
      },
      onSemanticsChange() {
        if (this.editor.originalInput.length) this.runQualityCheck()
      },
      openRevision(row) {
        const station = this.editor.originalInput.find((s) => s.code === row.code)
        const current = this.editor.revisions.find((r) => r.code === row.code && r.index === row.index)
        this.revisionDraft = { code: row.code, name: station ? station.name : row.name, index: row.index, time: row.time, original: station ? station.series[row.index] : null, value: current ? current.value : null, reason: current ? current.reason : '' }
        this.revisionVisible = true
      },
      // 作为 a-modal 的 on-before-ok：校验不通过返回 false，弹窗保持打开、已填内容不丢失。
      saveRevision() {
        const draft = this.revisionDraft
        if (!D().valid(draft.value)) { ArcoVue.Message.warning('请填写不小于 0 的修订值'); return false }
        if (!String(draft.reason || '').trim()) { ArcoVue.Message.warning('请填写修订理由'); return false }
        const list = this.editor.revisions.filter((r) => !(r.code === draft.code && r.index === draft.index))
        list.push({ key: draft.code + '-' + draft.index, code: draft.code, name: draft.name, index: draft.index, time: draft.time, original: draft.original, value: Number(draft.value), reason: String(draft.reason).trim(), by: '当前用户', at: stampNow(), byAt: '当前用户 · ' + stampNow() })
        this.editor.revisions = list
        this.editor.stationInput = D().applyRevisions(this.editor.originalInput, this.editor.revisions)
        this.runQualityCheck()
        this.editor.result = null; this.editor.resultSignature = ''
        return true
      },
      removeRevision(row) {
        this.editor.revisions = this.editor.revisions.filter((r) => !(r.code === row.code && r.index === row.index))
        this.editor.stationInput = D().applyRevisions(this.editor.originalInput, this.editor.revisions)
        this.runQualityCheck()
        this.editor.result = null; this.editor.resultSignature = ''
      },
      // 计算面雨量前先把修订应用到站点输入；存在未处理的缺测 / 负值时由 convert 逐区域拦截。
      calculateProcess() {
        this.editor.stationInput = D().applyRevisions(this.editor.originalInput, this.editor.revisions)
        return this.calculateStations()
      },
      onSave() {
        const editor = this.editor
        const name = String(editor.name || '').trim()
        if (!name) return ArcoVue.Message.warning('请填写事件名')
        if (!editor.cause) return ArcoVue.Message.warning('请选择成因类型')
        if (!editor.start || !editor.end) return ArcoVue.Message.warning('请选择发生起止时间')
        if (!this.axisCurrent) return ArcoVue.Message.warning(editor.times.length ? '起止时间或步长已变化，请重新建立时段' : '请先建立时段')
        if (!editor.regions.length) return ArcoVue.Message.warning('请至少选择一个区域')
        if (!editor.originalInput.length) return ArcoVue.Message.warning('请先查询站点时序')
        if (!editor.result) return ArcoVue.Message.warning('请先完成区域换算')
        if (!this.resultCurrent) return ArcoVue.Message.warning('时间、区域或权重已变化，请重新查询并换算')
        const dataset = this.buildDataset()
        D().finalize(dataset)
        if (dataset.validationErrors.length) return ArcoVue.Message.warning(dataset.validationErrors[0])
        // 已保存过的档案：重算前展示与当前保存过程的差异。
        const target = this.mockList.find((record) => record.id === editor._id)
        if (target && target.dataset) return this.showDiff(target.dataset, dataset)
        this.commit(dataset)
      },
      showDiff(previous, next) {
        const rows = []
        next.regions.forEach((region) => {
          const old = previous.regions.find((r) => r.id === region.id)
          rows.push({ key: region.id, region: region.name, before: old ? old.total : null, after: region.total, delta: old ? Number((region.total - old.total).toFixed(3)) : null, peakBefore: old ? old.peakIntensity : null, peakAfter: region.peakIntensity })
        })
        this.diffRows = rows
        this.diffVisible = true
      },
      // 确认差异后提交：重新校核数据集（汇总、守恒与就绪状态），校核不通过则不保存。
      confirmDiff() {
        this.diffVisible = false
        const dataset = this.buildDataset()
        RainfallDataset.finalize(dataset)
        if (dataset.validationErrors.length) return ArcoVue.Message.warning(dataset.validationErrors[0])
        this.commit(dataset)
      },
      buildDataset() {
        const editor = this.editor
        return {
          ownerType: 'historical',
          inputPath: 'STATION_PROCESS',
          sourceKind: 'observation',
          step: Number(editor.step || 1),
          times: editor.times.slice(),
          durations: editor.durations.slice(),
          stationInput: editor.stationInput.map((s) => ({ code: s.code, name: s.name, series: s.series.slice() })),
          rawStationSeries: editor.originalInput.map((s) => ({ code: s.code, name: s.name, series: s.series.slice() })),
          revisions: D().clone(editor.revisions),
          quality: editor.quality ? D().clone(editor.quality) : null,
          retrieve: { mode: editor.retrieveMode, retrievedAt: editor.retrievedAt, sourceFile: editor.sourceFile, semantics: editor.semantics },
          regions: editor.regions.map((r) => ({
            id: r.id, type: r.type, name: r.name,
            areaCoef: Number(r.areaCoef), intensityCoef: Number(r.intensityCoef), partitionId: r.partitionId || '',
            baseTotal: null,
            stations: r.stations.map((s) => ({ code: s.code, name: s.name, weight: Number(s.weight) })),
            pattern: [], generated: r.series.slice(), series: r.series.slice(), edited: false,
          })),
          partitionSet: RainfallPageTools.clone(this.partitionSet),
          ruleSnapshot: D().ruleSnapshot(editor.regions),
          updatedAt: stampNow(),
        }
      },
      intervalLabel(time, duration) {
        const start = D().parseTime(time)
        if (!Number.isFinite(start)) return time
        const end = D().stamp(start + Number(duration) * 3600000)
        return String(time).slice(5, 16) + '–' + end.slice(5, 16)
      },
      durationOf(record) {
        const hours = (D().parseTime(record.end) - D().parseTime(record.start)) / 3600000
        return Number.isFinite(hours) && hours > 0 ? round1(hours) : null
      },
      cityRainOf(record) {
        const region = record.dataset && record.dataset.regions.find((item) => item.name === '余姚市')
        return region && region.total !== undefined && region.total !== null ? region.total : null
      },
      maxZoneOf(record) {
        const regions = ((record.dataset && record.dataset.regions) || []).filter((item) => RESERVOIR_REGIONS.indexOf(item.name) > -1 && item.total !== undefined && item.total !== null)
        if (!regions.length) return null
        return regions.slice().sort((a, b) => Number(b.total) - Number(a.total))[0]
      },
      max1hOf(record) {
        const hit = (record.stats || []).find((item) => item.label.endsWith('最大1h面雨量'))
        return hit ? hit.value : null
      },
      buildStats(dataset) {
        return computeStats(dataset, this.gapRows.length)
      },
      onDelete(record) {
        this.mockList = this.mockList.filter((item) => item.id !== record.id)
        if (this.selectedId === record.id) {
          this.detailVisible = false
          this.selectedId = ''
        }
        this.persist()
        this.fetchData(1, this.pagination.pageSize)
        ArcoVue.Message.success('已删除')
      },
      commit(dataset) {
        const editor = this.editor
        const createdAt = (this.mockList.find((record) => record.id === editor._id) || {}).createdAt || stampNow()
        const typhoon = this.typhoons.find((item) => item.id === editor.typhoonId)
        const change = {
          type: 'storm',
          name: String(editor.name || '').trim(),
          cause: editor.cause,
          typhoonId: editor.typhoonId || '',
          typhoonName: typhoon ? typhoon.name : '',
          source: editor.source,
          status: editor.status,
          summary: String(editor.summary || '').trim() || '—',
          start: editor.start,
          end: editor.end,
          step: Number(editor.step || 1),
          createdAt,
          updatedAt: stampNow(),
          times: dataset.times.slice(),
          // 兼容投影：原面雨量过程字段取首个区域过程；完整过程以 dataset 为准。
          rainProcess: dataset.regions[0] ? dataset.regions[0].series.map((value, i) => ({ time: dataset.times[i], rainfall: value })) : [],
          regions: dataset.regions.map((r) => ({ id: r.id, name: r.name, total: r.total, areaCoef: r.areaCoef, intensityCoef: r.intensityCoef })),
          region: dataset.regions[0] ? dataset.regions[0].name : '—',
          regionId: dataset.regions[0] ? dataset.regions[0].id : '',
          regionType: dataset.regions[0] ? dataset.regions[0].type : '',
          dataset,
        }
        if (this.drawerMode === 'create') {
          const record = Object.assign({
            id: String(Date.now()),
            code: 'HS-' + String(Date.now()).slice(-6),
            stats: this.buildStats(dataset), refs: [], gaps: this.gapRows.slice(),
          }, change)
          this.mockList.unshift(record)
          this.selectedId = record.id
          ArcoVue.Message.success(this.pageMeta.label + '已新增')
        } else {
          const target = this.mockList.find((record) => record.id === editor._id)
          if (target) {
            ;['stations', 'inputMode', 'distribution'].forEach((key) => { delete target[key] })
            Object.assign(target, change, { stats: this.buildStats(dataset), gaps: this.gapRows.slice() })
          }
          ArcoVue.Message.success(this.pageMeta.label + '已保存')
        }
        this.persist()
        this.drawerVisible = false
        this.activeTab = 'stats'
        this.fetchData(1, this.pagination.pageSize)
      },
      openRefEditor() {
        this.refEditor = { mode: 'platform', obj: '', kind: '逐时降雨', version: 'v1.0', status: 'available' }
        this.refDrawerVisible = true
      },
      closeRefEditor() {
        this.refDrawerVisible = false
      },
      saveRef() {
        if (!this.selected) return ArcoVue.Message.warning('请先选择档案')
        if (!String(this.refEditor.obj || '').trim()) return ArcoVue.Message.warning('请填写引用对象')
        const ref = { obj: this.refEditor.obj, kind: this.refEditor.kind, version: this.refEditor.version || '—', status: this.refEditor.status, source: this.refEditor.mode === 'manual' ? '人工导入' : '平台引用' }
        if (!this.selected.refs) this.selected.refs = []
        this.selected.refs.push(ref)
        this.persist()
        this.refDrawerVisible = false
        ArcoVue.Message.success('资料引用已新增')
      },
    },
    template: `
      <div class="list-search-table-page he-page">
        <a-card class="general-card pro-page-card">
          <a-row class="pro-search-panel">
            <a-col :flex="isMobile ? '100%' : 1">
              <a-form class="pro-search-form" :class="{ 'is-collapsed': !searchExpanded }" :model="form" :layout="isMobile ? 'vertical' : 'horizontal'" :label-col-props="isMobile ? undefined : { flex: '6em' }" :wrapper-col-props="isMobile ? undefined : { flex: 1 }" label-align="left">
                <a-row :gutter="16">
                  <a-col :xs="24" :md="8"><a-form-item field="cause" label="成因"><a-select v-model="form.cause" :options="causeOptions" placeholder="全部" allow-clear /></a-form-item></a-col>
                  <a-col :xs="24" :md="16"><a-form-item field="range" label="发生时间"><a-range-picker v-model="form.range" class="pro-field-block" /></a-form-item></a-col>
                  <a-col v-show="searchExpanded" :xs="24" :sm="isMobile ? 24 : 12" :md="6"><a-form-item field="typhoonId" label="关联台风"><a-select v-model="form.typhoonId" :options="typhoonOptions" placeholder="全部" allow-clear allow-search /></a-form-item></a-col>
                  <a-col v-show="searchExpanded" :xs="24" :sm="isMobile ? 24 : 12" :md="6"><a-form-item field="regionId" label="区域"><a-select v-model="form.regionId" :options="fixedRegionDefs().map(item => ({ label: item.name, value: item.id }))" placeholder="全部" allow-clear /></a-form-item></a-col>
                  <a-col v-show="searchExpanded" :xs="24" :sm="isMobile ? 24 : 12" :md="6"><a-form-item field="source" label="来源"><a-select v-model="form.source" :options="sourceOptions" placeholder="全部" allow-clear /></a-form-item></a-col>
                  <a-col v-show="searchExpanded" :xs="24" :sm="isMobile ? 24 : 12" :md="6"><a-form-item field="keyword" label="关键词"><a-input v-model="form.keyword" placeholder="事件名 / 编码" allow-clear @press-enter="onSearch" /></a-form-item></a-col>
                </a-row>
              </a-form>
            </a-col>
            <a-divider v-if="!isMobile" class="pro-search-divider" direction="vertical" />
            <a-col :flex="isMobile ? '100%' : searchExpanded ? '86px' : 'none'" class="pro-search-actions" :class="{ 'is-collapsed': !searchExpanded || isMobile, 'is-mobile': isMobile }">
              <a-button type="primary" @click="onSearch"><template #icon><icon-search /></template>查询</a-button>
              <a-button @click="onReset"><template #icon><icon-refresh /></template>重置</a-button>
              <a-button type="text" class="pro-search-toggle" @click="toggleSearchExpand">
                <span class="pro-search-toggle-text">{{ searchExpanded ? '收起' : '展开' }}<span v-if="!searchExpanded && hasAdvancedFilters" class="pro-search-toggle-dot"></span></span>
                <icon-up v-if="searchExpanded" class="pro-search-toggle-icon" /><icon-down v-else class="pro-search-toggle-icon" />
              </a-button>
            </a-col>
          </a-row>
        </a-card>

        <a-card class="general-card he-table-card">
          <div class="pro-toolbar">
            <h2 class="pro-menu-title">{{ pageMeta.title }}</h2>
            <div class="pro-toolbar-right">
              <a-button type="primary" @click="openCreate"><template #icon><icon-plus /></template>新增{{ pageMeta.label }}</a-button>
              <a-tooltip content="刷新"><a-button class="pro-toolbar-icon-btn" @click="onRefreshTable"><template #icon><icon-refresh /></template></a-button></a-tooltip>
            </div>
          </div>
          <a-table :columns="columns" :data="data" :loading="loading" :bordered="false" :pagination="false" :scroll="{ x: 1220 }" :row-class="rowClass" row-key="id">
            <template #cause="{ record }">{{ record.cause || '—' }}</template>
            <template #typhoon="{ record }">{{ typhoonShortName(record) }}</template>
            <template #period="{ record }"><div class="he-period"><span>{{ record.start }}</span><span>{{ record.end }}</span></div></template>
            <template #duration="{ record }">{{ durationOf(record) === null ? '—' : durationOf(record).toFixed(1) }}</template>
            <template #cityRain="{ record }">{{ cityRainOf(record) === null ? '—' : Number(cityRainOf(record)).toFixed(1) }}</template>
            <template #maxZone="{ record }"><span v-if="maxZoneOf(record)">{{ maxZoneOf(record).name }} {{ Number(maxZoneOf(record).total).toFixed(1) }}</span><span v-else>—</span></template>
            <template #max1h="{ record }">{{ max1hOf(record) === null ? '—' : max1hOf(record) }}</template>
            <template #readiness="{ record }"><a-tag :color="readiness(record).color" size="small">{{ readiness(record).label }}</a-tag></template>
            <template #operations="{ record }">
              <a-space class="pro-table-ops" :size="4">
                <a-button type="text" size="small" @click.stop="goDetail(record)"><template #icon><icon-eye /></template>详情</a-button>
                <a-button type="text" size="small" @click.stop="openEdit(record)"><template #icon><icon-edit /></template>编辑</a-button>
                <a-popconfirm content="删除后不可恢复，确认删除该记录？" position="left" @ok="onDelete(record)"><a-button type="text" status="danger" size="small" @click.stop><template #icon><icon-delete /></template>删除</a-button></a-popconfirm>
              </a-space>
            </template>
          </a-table>
          <div class="pro-table-footer">
            <a-pagination v-model:current="pagination.current" :total="pagination.total" :page-size="pagination.pageSize" show-total show-page-size @change="onPageChange" @page-size-change="onPageSizeChange" />
          </div>
        </a-card>

        <a-drawer v-if="detailVisible && selected" :visible="true" :width="drawerWidth" :title="selected.name" unmount-on-close @cancel="closeDetail">
          <div class="he-detail-card">
            <div class="he-tags" style="margin-bottom: 16px;">
              <span class="he-code">{{ selected.code }}</span>
              <a-tag :color="statusMap[selected.status] ? statusMap[selected.status].color : 'gray'" size="small">{{ statusMap[selected.status] ? statusMap[selected.status].label : selected.status }}</a-tag>
              <a-tag color="gray" size="small">{{ selected.source }}</a-tag>
              <a-tag :color="readiness(selected).color" size="small">{{ readiness(selected).label }}</a-tag>
            </div>

            <section class="he-section">
              <h3 class="he-section-title">建档信息</h3>
              <div class="pro-detail">
                <div class="pro-detail-grid">
                  <div class="pro-detail-field"><div class="pro-detail-label">档案编码</div><div class="pro-detail-value">{{ selected.code }}</div></div>
                  <div class="pro-detail-field"><div class="pro-detail-label">成因类型</div><div class="pro-detail-value">{{ selected.cause || '—' }}</div></div>
                  <div class="pro-detail-field"><div class="pro-detail-label">关联台风</div><div class="pro-detail-value">{{ typhoonText(selected) }}</div></div>
                  <div class="pro-detail-field"><div class="pro-detail-label">发生起止时间</div><div class="pro-detail-value">{{ selected.start }} ~ {{ selected.end }}</div></div>
                  <div class="pro-detail-field"><div class="pro-detail-label">时间步长</div><div class="pro-detail-value">{{ stepLabel(selected.step) }}</div></div>
                  <div class="pro-detail-field"><div class="pro-detail-label">档案来源</div><div class="pro-detail-value">{{ selected.source }}</div></div>
                  <div class="pro-detail-field"><div class="pro-detail-label">档案状态</div><div class="pro-detail-value">{{ statusMap[selected.status] ? statusMap[selected.status].label : selected.status }}</div></div>
                  <div class="pro-detail-field"><div class="pro-detail-label">建档时间</div><div class="pro-detail-value">{{ selected.createdAt || '—' }}</div></div>
                  <div class="pro-detail-field"><div class="pro-detail-label">最近修改</div><div class="pro-detail-value">{{ selected.updatedAt || '—' }}</div></div>
                  <div v-if="detailRetrieve" class="pro-detail-field"><div class="pro-detail-label">取用时间</div><div class="pro-detail-value">{{ detailRetrieve.retrievedAt || '—' }}</div></div>
                  <div class="pro-detail-field pro-detail-field--full"><div class="pro-detail-label">摘要</div><div class="pro-detail-value pro-detail-value--multiline">{{ selected.summary }}</div></div>
                </div>
              </div>
            </section>

            <section class="he-section">
              <h3 class="he-section-title">特征统计</h3>
              <div v-if="selected.stats && selected.stats.length" class="he-stat-grid">
                <div v-for="item in selected.stats" :key="item.label" class="he-stat"><div class="he-stat-label">{{ item.label }}</div><div class="he-stat-value">{{ item.value }}<span class="he-stat-unit">{{ item.unit }}</span></div><div v-if="item.time" class="he-stat-label">{{ item.time }}</div></div>
              </div>
              <div v-else class="he-empty"><a-empty description="暂无特征统计" /></div>
            </section>

            <template v-if="dataset">
              <section class="he-section">
                <div class="ds-section-head"><h3 class="he-section-title">参与区域</h3><span class="ds-section-meta">{{ dataset.regions.length }} 个区域</span></div>
                <div class="ds-process-scroll">
                  <table class="ds-input-table he-wrap-table">
                    <thead><tr><th>区域</th><th>代表站及权重</th><th>累计面雨量 (mm)</th></tr></thead>
                    <tbody><tr v-for="row in detailRegionRows" :key="row.id"><td>{{ row.name }}</td><td class="he-station-text">{{ row.stations }}</td><td>{{ num(row.total) }}</td></tr></tbody>
                  </table>
                </div>
              </section>

              <section class="he-section">
                <div class="ds-section-head"><h3 class="he-section-title">站点时序降雨</h3><span class="ds-section-meta">{{ detailStations.length }} 个雨量站 · {{ dataset.times.length }} 个时段</span></div>
                <div class="ds-process-scroll he-observation">
                  <table class="ds-input-table">
                    <thead><tr><th>时段</th><th v-for="station in detailStations" :key="station.code">{{ station.name }} (mm)</th></tr></thead>
                    <tbody>
                      <tr v-for="row in detailObservationPageRows" :key="row.time">
                        <td>{{ intervalLabel(row.time, dataset.durations[row.index]) }}</td>
                        <td v-for="station in detailStations" :key="station.code">
                          <span :class="{ 'he-cell-missing': station.series[row.index] === null || station.series[row.index] === undefined || station.series[row.index] === '' }">{{ station.series[row.index] === null || station.series[row.index] === undefined || station.series[row.index] === '' ? '缺测' : num(station.series[row.index]) }}</span>
                        </td>
                      </tr>
                      <tr class="ds-total-row"><td>合计</td><td v-for="(total, i) in detailObservationTotals" :key="detailStations[i].code">{{ total === null ? '—' : total.toFixed(1) }}</td></tr>
                    </tbody>
                  </table>
                </div>
                <div v-if="dataset.times.length > ${OBSERVATION_PAGE_SIZE}" class="ds-process-pager"><a-pagination :total="dataset.times.length" :current="detailObservationPage" :page-size="${OBSERVATION_PAGE_SIZE}" size="small" show-total @change="page => detailObservationPage = page" /></div>
              </section>

              <section class="he-section">
                <div class="ds-section-head">
                  <h3 class="he-section-title">区域降雨过程</h3>
                  <span class="ds-section-meta">{{ dataset.regions.length }} 个区域 · {{ dataset.times.length }} 个时段</span>
                </div>
                <div class="ds-import-grid he-region-cards">
                  <div v-for="region in dataset.regions" :key="region.id" class="ds-import-card" :class="{ 'is-active': region.id === detailRegion }" @click="detailRegion = region.id">
                    <div class="ds-import-name">{{ region.name }}</div>
                    <div class="ds-import-value">{{ num(region.total) }}<span>mm</span></div>
                  </div>
                </div>
                <template v-for="region in dataset.regions" :key="'detail-process-' + region.id">
                  <div v-if="region.id === detailRegion">
                    <div class="ds-process-grid">
                      <div class="ds-chart-wrap"><rain-process-chart :series="region.series" :times="dataset.times" cumulative /><div class="ds-legend"><span class="ds-legend-item"><span class="ds-legend-dot"></span>时段雨量</span><span class="ds-legend-item"><span class="ds-legend-dot is-compare"></span>累计雨量</span></div></div>
                      <div class="ds-process-scroll ds-result-table he-process-scroll">
                        <table class="ds-input-table">
                          <thead><tr><th>时段</th><th>面雨量 (mm)</th><th class="ds-intensity-col">平均雨强 (mm/h)</th></tr></thead>
                          <tbody>
                            <tr v-for="(time, i) in dataset.times" :key="time"><td>{{ intervalLabel(time, dataset.durations[i]) }}</td><td>{{ num(region.series[i]) }}</td><td class="ds-intensity-col">{{ num(dataset.durations[i] ? region.series[i] / dataset.durations[i] : null) }}</td></tr>
                            <tr class="ds-total-row"><td>合计</td><td>{{ num(region.total) }}</td><td></td></tr>
                          </tbody>
                        </table>
                      </div>
                    </div>
                    <div class="ds-region-metrics">
                      <span>峰值时段雨强 <strong>{{ num(region.peakIntensity) }}</strong> mm/h<template v-if="region.peakIntensity">（{{ region.peakWindow }} 小时时段）</template></span>
                      <span>峰现时段 <strong>{{ peakText(region, dataset.times) }}</strong></span>
                    </div>
                  </div>
                </template>
              </section>
            </template>
            <a-alert v-else type="warning" :closable="false" class="he-legacy-alert">该记录缺少站点时序和完整区域过程；编辑后按发生时间查询并换算，才可供预报采用。</a-alert>
          </div>
          <template #footer>
            <a-button @click="closeDetail">关闭</a-button>
            <a-button type="primary" @click="editFromDetail">编辑</a-button>
          </template>
        </a-drawer>

        <a-drawer v-if="drawerVisible" :visible="true" :width="drawerWidth" :title="drawerTitle" unmount-on-close @cancel="closeDrawer">
          <a-form :model="editor" layout="vertical">
            <a-row :gutter="16">
              <a-col :xs="24" :sm="12"><a-form-item label="事件名" required asterisk-position="end"><a-input v-model="editor.name" placeholder="如 2013·10·菲特台风暴雨" allow-clear /></a-form-item></a-col>
              <a-col :xs="24" :sm="12"><a-form-item label="成因类型" required asterisk-position="end"><a-select v-model="editor.cause" :options="causeOptions" placeholder="选择成因" /></a-form-item></a-col>
              <a-col :xs="24" :sm="12"><a-form-item label="关联台风"><a-select v-model="editor.typhoonId" :options="typhoonOptions" placeholder="可选，关联台风事件" allow-clear allow-search /></a-form-item></a-col>
              <a-col :xs="24" :sm="12"><a-form-item label="档案来源"><a-select v-model="editor.source" :options="sourceOptions" /></a-form-item></a-col>
              <a-col :span="24"><a-form-item label="发生时间" required asterisk-position="end"><a-range-picker class="pro-field-block" :model-value="timeRange" show-time format="YYYY-MM-DD HH:mm" :disabled-date="disableFutureDate" @change="onTimeRange" /></a-form-item><div class="he-range-actions"><a-button size="small" @click="applyPreset(24)">近 24 小时</a-button><a-button size="small" @click="applyPreset(48)">近 48 小时</a-button><a-button size="small" @click="applyPreset(72)">近 72 小时</a-button></div></a-col>
              <a-col :xs="24" :sm="12"><a-form-item label="时间步长" required asterisk-position="end"><a-select :model-value="editor.step" :options="stepOptions" @change="onStepOption" /></a-form-item></a-col>
              <a-col :xs="24" :sm="12"><a-form-item label="档案状态"><a-select v-model="editor.status" :options="[{label:'可用',value:'available'},{label:'已归档',value:'archived'}]" /></a-form-item></a-col>
              <a-col :span="24"><a-form-item label="摘要"><a-textarea v-model="editor.summary" :auto-size="{ minRows: 2, maxRows: 4 }" placeholder="过程概况 / 主要特征" /></a-form-item></a-col>
            </a-row>

            <div class="ds-sub-head"><span class="ds-sub-title">参与区域</span><a-button size="small" @click="syncRuleRegions">同步参数预设</a-button></div>
            <div class="he-region-picks">
              <button v-for="item in fixedRegionOptions()" :key="item.id" type="button" class="he-region-pick" :class="{ 'is-on': item.on }" @click="toggleFixedRegion(item)">
                <span>{{ item.name }}</span><small>{{ item.scale }}</small>
              </button>
            </div>
            <div class="ds-process-scroll">
              <table class="ds-input-table he-wrap-table">
                <thead><tr><th>区域</th><th>代表站及权重</th><th>累计面雨量 (mm)</th></tr></thead>
                <tbody>
                  <tr v-for="region in editor.regions" :key="region.id"><td>{{ region.name }}</td><td class="he-station-text">{{ stationText(region) }}</td><td>{{ region.series.length ? num(processTotal(region.series), 1) : '—' }}</td></tr>
                </tbody>
              </table>
            </div>

            <div class="ds-sub-head"><span class="ds-sub-title">站点时序降雨</span><span class="ds-result-meta">按发生时间查询各雨量站，并按区域权重换算</span></div>
            <a-space class="he-retrieve-actions" wrap>
              <a-button size="small" type="primary" @click="queryObservations">查询并换算</a-button>
            </a-space>
            <div v-if="editor.retrievedAt" class="he-retrieve-meta">取用时间 {{ editor.retrievedAt }}</div>

            <div v-if="editor.originalInput.length" class="ds-process-scroll he-observation">
              <table class="ds-input-table">
                <thead><tr><th>时段</th><th v-for="s in editor.originalInput" :key="s.code">{{ s.name }} (mm)</th></tr></thead>
                <tbody>
                  <tr v-for="row in observationPageRows" :key="row.time">
                    <td>{{ intervalLabel(row.time, editor.durations[row.index]) }}</td>
                    <td v-for="s in editor.originalInput" :key="s.code">
                      <span :class="{ 'he-cell-missing': s.series[row.index] === null || s.series[row.index] === undefined || s.series[row.index] === '' }">{{ s.series[row.index] === null || s.series[row.index] === undefined || s.series[row.index] === '' ? '缺测' : num(s.series[row.index]) }}</span>
                    </td>
                  </tr>
                  <tr class="ds-total-row"><td>合计</td><td v-for="(total, i) in observationTotals" :key="editor.originalInput[i].code">{{ total === null ? '—' : total.toFixed(1) }}</td></tr>
                </tbody>
              </table>
            </div>
            <div v-if="editor.originalInput.length && editor.times.length > ${OBSERVATION_PAGE_SIZE}" class="ds-process-pager"><a-pagination :total="editor.times.length" :current="observationPage" :page-size="${OBSERVATION_PAGE_SIZE}" size="small" show-total @change="page => observationPage = page" /></div>
            <a-empty v-if="!editor.originalInput.length" description="选择发生时间后查询各雨量站时序" />

            <div class="ds-calculate">
              <span v-if="editor.result && !resultCurrent" class="ds-dirty">条件已变化，待重新换算</span>
            </div>
            <a-alert v-if="editor.processError" type="error" :show-icon="true">{{ editor.processError }}</a-alert>

            <div v-if="editor.result" class="ds-result-preview" :class="{ 'is-stale': !resultCurrent }">
              <div class="ds-import-grid he-region-cards">
                <div v-for="region in editor.regions" :key="region.id" class="ds-import-card" :class="{ 'is-active': region.id === editor.activeRegion }" @click="editor.activeRegion = region.id">
                  <div class="ds-import-name">{{ region.name }}</div>
                  <div class="ds-import-value">{{ num(processTotal(region.series)) }}<span>mm</span></div>
                </div>
              </div>
              <template v-for="region in editor.regions" :key="'process-' + region.id">
                <div v-if="region.id === editor.activeRegion">
                  <div class="ds-process-grid">
                    <div class="ds-chart-wrap">
                      <rain-process-chart :series="region.series" :times="editor.times" cumulative />
                      <div class="ds-legend"><span class="ds-legend-item"><span class="ds-legend-dot"></span>时段雨量</span><span class="ds-legend-item"><span class="ds-legend-dot is-compare"></span>累计雨量</span></div>
                    </div>
                    <div class="ds-process-scroll ds-result-table he-process-scroll">
                      <table class="ds-input-table">
                        <thead><tr><th>时段</th><th>面雨量 (mm)</th><th>平均雨强 (mm/h)</th></tr></thead>
                        <tbody>
                          <tr v-for="(time, i) in editor.times" :key="time"><td>{{ intervalLabel(time, editor.durations[i]) }}</td><td>{{ num(region.series[i]) }}</td><td>{{ num(editor.durations[i] ? region.series[i] / editor.durations[i] : null) }}</td></tr>
                          <tr class="ds-total-row"><td>合计</td><td>{{ num(processTotal(region.series)) }}</td><td></td></tr>
                        </tbody>
                      </table>
                    </div>
                  </div>
                  <div class="ds-region-metrics">
                    <span>峰值时段雨强 <strong>{{ num(peakOf(region).peakIntensity) }}</strong> mm/h</span>
                    <span>峰现时段 <strong>{{ peakText(region) }}</strong></span>
                  </div>
                </div>
              </template>
            </div>
          </a-form>
          <template #footer>
            <a-button @click="closeDrawer">取消</a-button>
            <a-button type="primary" :loading="saving" @click="onSave">保存</a-button>
          </template>
        </a-drawer>

        <a-modal v-model:visible="gapVisible" title="存在缺测" :width="640" @ok="confirmGaps" @cancel="gapVisible = false">
          <p class="ds-hint">共 {{ gapRows.length }} 个站时缺测。确认后，缺测时段按该区域其余有效代表站的权重重新归一计算，并在档案中保留缺测记录。</p>
          <div class="ds-process-scroll he-process-scroll">
            <table class="ds-input-table">
              <thead><tr><th>雨量站</th><th>时段</th></tr></thead>
              <tbody><tr v-for="(row, index) in gapRows.slice(0, 12)" :key="row.code + index"><td>{{ row.name }}</td><td>{{ intervalLabel(row.time, editor.step) }}</td></tr></tbody>
            </table>
          </div>
          <p v-if="gapRows.length > 12" class="ds-hint">仅展示前 12 条，共 {{ gapRows.length }} 条。</p>
        </a-modal>
        <a-modal v-model:visible="diffVisible" title="重新计算差异" :width="860" unmount-on-close @ok="confirmDiff" @cancel="diffVisible = false">
          <div class="ds-process-scroll">
            <table class="ds-input-table he-wrap-table">
              <thead><tr><th>区域</th><th>原累计面雨量 (mm)</th><th>新累计面雨量 (mm)</th><th>变化 (mm)</th><th>原峰值 (mm/h)</th><th>新峰值 (mm/h)</th></tr></thead>
              <tbody><tr v-for="row in diffRows" :key="row.key"><td>{{ row.region }}</td><td>{{ num(row.before) }}</td><td>{{ num(row.after) }}</td><td>{{ row.delta === null ? '—' : num(row.delta) }}</td><td>{{ num(row.peakBefore) }}</td><td>{{ num(row.peakAfter) }}</td></tr></tbody>
            </table>
          </div>
          <p class="ds-hint">确认后以新过程覆盖档案中的区域过程，监测源数据不受影响。</p>
        </a-modal>

        <a-drawer v-if="refDrawerVisible" :visible="true" :width="isMobile ? '100%' : 480" title="新增资料引用" unmount-on-close @cancel="closeRefEditor">
          <a-form :model="refEditor" layout="vertical">
            <a-form-item label="引用方式"><a-select v-model="refEditor.mode" :options="refModeOptions" /></a-form-item>
            <a-form-item label="引用对象" required asterisk-position="end"><a-input v-model="refEditor.obj" placeholder="如 四明湖水库雨量站（606001）" allow-clear /></a-form-item>
            <a-form-item label="数据类别"><a-input v-model="refEditor.kind" placeholder="如 逐时降雨" allow-clear /></a-form-item>
            <a-form-item label="版本"><a-input v-model="refEditor.version" placeholder="如 v1.0" allow-clear /></a-form-item>
            <a-form-item label="可用状态"><a-select v-model="refEditor.status" :options="[{ label: '可用', value: 'available' }, { label: '缺失', value: 'missing' }, { label: '停用', value: 'disabled' }]" /></a-form-item>
          </a-form>
          <template #footer><a-button @click="closeRefEditor">取消</a-button><a-button type="primary" @click="saveRef">保存</a-button></template>
        </a-drawer>
      </div>
    `,
  }

  mountProPage({
    pageKey: PAGE_META.pageKey,
    title: PAGE_META.label,
    breadcrumb: true,
    pageComponent: HistoricalStormsPage,
  })
})()
