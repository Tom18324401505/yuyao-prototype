;(function () {
  const PAGE_KIND = window.HISTORY_KIND === 'flood' ? 'flood' : 'storm'
  const PAGE_META = PAGE_KIND === 'flood'
    ? { label: '历史洪水', title: '历史洪水档案', pageKey: 'preparation/flood-events' }
    : { label: '历史暴雨', title: '历史暴雨档案', pageKey: 'preparation/storm-events' }
  const STORAGE_KEY = PAGE_KIND === 'flood' ? 'historicalFloods' : 'historicalStorms'

  const STATUS_MAP = {
    available: { label: '可用', color: 'green' },
    archived: { label: '已归档', color: 'arcoblue' },
    checking: { label: '待校验', color: 'orange' },
  }

  const REF_STATUS_MAP = {
    available: { label: '可用', color: 'green' },
    missing: { label: '缺失', color: 'orange' },
    disabled: { label: '停用', color: 'gray' },
  }

  const SOURCE_OPTIONS = [
    { label: '水文年鉴', value: '水文年鉴' },
    { label: '实测整编', value: '实测整编' },
    { label: '档案移交', value: '档案移交' },
    { label: '第三方共享', value: '第三方共享' },
  ]

  const SEED_ALL = ForecastPreparationData.clone(ForecastPreparationData.seeds.storms.concat(ForecastPreparationData.seeds.floods))

  function pad(n) {
    return (n < 10 ? '0' : '') + n
  }

  function buildRainProcess(record) {
    const date = String(record.start || '').slice(0, 10)
    return Array.from({ length: 12 }, (unused, index) => ({
      time: date + ' ' + pad(index) + ':00',
      rainfall: Number((index === 7 ? 42.6 : index % 3 === 0 ? 8.4 : 2.1).toFixed(1)),
    }))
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

  const SEED = SEED_ALL.filter((record) => record.type === PAGE_KIND)

  // 历史暴雨页挂载 RainfallPageTools（与设计暴雨页共用同一套过程录入）；历史洪水页不挂载，沿用原逻辑。
  const RAIN_TOOLS = window.RainfallPageTools || null

  // 面雨量过程（rainProcess）是水库发起页采用副本直接读取的数据；旧资料无站点时只补展示用站点过程，不改写过程。
  function prepareStormRecord(record) {
    if (record.type !== 'storm') return record
    const process = record.rainProcess || []
    const values = process.map((row) => Number(row.rainfall || 0))
    record.rainRegion = record.rainRegion || RainfallStationUtils.inferRegion(record.region || record.name)
    record.times = process.map((row) => row.time)
    if (!Array.isArray(record.stations) || !record.stations.length) {
      // 仅当资料区域在区域雨量站配置中有代表站时才补站点过程，否则不生成示例站点。
      record.stations = RainfallStationUtils.regions().indexOf(record.rainRegion) > -1
        ? RainfallStationUtils.buildStations(record.rainRegion, values, record.times)
        : []
    }
    if (!RAIN_TOOLS) {
      const rows = RainfallStationUtils.computeRows(record.stations)
      if (rows.length) record.rainProcess = rows.map((row) => ({ time: row.time, rainfall: row.areal }))
      return record
    }
    const match = RAIN_TOOLS.catalog().find((r) => r.id === record.regionId || (!record.regionId && r.name === record.region))
    if (match) { record.regionId = match.id; record.regionType = match.type }
    // 适用区域即面雨量过程所属区域，其区域面雨量恒为过程合计。
    record.regions = RainfallStationUtils.regionRows(record.regions)
    RainfallStationUtils.syncApplicableRegion(record.regions, record.region, values)
    return record
  }

  function emptyForm() {
    return PAGE_KIND === 'flood'
      ? { source: '', range: [], keyword: '' }
      : { source: '', range: [], regionType: '', regionId: '', keyword: '' }
  }

  // 历史暴雨编辑对象：按水库预报采用所需入参组织——起止时间、适用区域、面雨量过程、区域面雨量。
  function emptyStormEditor() {
    const region = RainfallStationUtils.regions()[0] || '四明湖水库'
    return {
      name: '', source: '实测整编', start: '', end: '', summary: '',
      regionType: '库区', regionId: '', region: region, rainRegion: region,
      step: 1,
      inputMode: 'stations', distribution: 'uniform', arealInput: [], result: null, resultSignature: '', seriesName: '', series: [],
      times: [],
      stations: RainfallStationUtils.defaultsFor(region).map((station) => ({ ...station, series: [] })),
      regions: RainfallStationUtils.regionRows(),
    }
  }

  // 起止时间统一存「YYYY-MM-DD HH:mm」字符串，与发起页采用副本的时间解析一致。
  function toStamp(value) {
    if (!value) return ''
    if (typeof value === 'string') return value.slice(0, 16)
    return RAIN_TOOLS.stamp(value instanceof Date ? value.getTime() : value.valueOf())
  }

  function toDateObj(value) {
    if (!value) return undefined
    const ms = typeof value === 'string' ? Date.parse(value.replace(' ', 'T')) : new Date(value).getTime()
    return Number.isFinite(ms) ? new Date(ms) : undefined
  }

  function emptyEditor() {
    return { name: '', source: '实测整编', start: '', end: '', region: '', summary: '' }
  }

  function emptyStationEditor() {
    const region = RainfallStationUtils.regions()[0] || '四明湖水库'
    return {
      rainRegion: region,
      rainProcess: [],
      stations: RainfallStationUtils.defaultsFor(region).map((station) => ({ ...station, series: [] })),
    }
  }

  function emptyRefEditor() {
    return { mode: 'platform', obj: '', kind: '逐时降雨', version: 'v1.0', status: 'available' }
  }

  function toDateStr(v) {
    if (!v) return ''
    if (typeof v === 'string') return v.slice(0, 10)
    if (typeof v.format === 'function') return v.format('YYYY-MM-DD')
    if (v instanceof Date) {
      const m = v.getMonth() + 1
      const d = v.getDate()
      return v.getFullYear() + '-' + (m < 10 ? '0' : '') + m + '-' + (d < 10 ? '0' : '') + d
    }
    return String(v).slice(0, 10)
  }

  const HistoricalEventsPage = {
    name: 'HistoricalEventsPage',
    components: RAIN_TOOLS ? { StationPicker: RAIN_TOOLS.StationPicker, AdministrativeSelect: SpatialArchive.AdministrativeSelect } : {},
    // 历史暴雨的过程录入、站点与区域切换、结果计算与模板导入，与设计暴雨页共用。
    mixins: RAIN_TOOLS ? [RAIN_TOOLS.ProcessEditor] : [],
    data() {
      return {
        pageMeta: PAGE_META,
        isFlood: PAGE_KIND === 'flood',
        statusMap: STATUS_MAP,
        refStatusMap: REF_STATUS_MAP,
        sourceOptions: SOURCE_OPTIONS,
        refModeOptions: [
          { label: '平台资料引用', value: 'platform' },
          { label: '人工导入', value: 'manual' },
        ],
        form: emptyForm(),
        searchExpanded: false,
        isMobile: typeof window !== 'undefined' ? window.innerWidth <= 768 : false,
        mockList: (window.MonitoringPrepStore
          ? window.MonitoringPrepStore.load(window.MonitoringPrepStore.KEYS[STORAGE_KEY], SEED)
          : JSON.parse(JSON.stringify(SEED))).map(prepareStormRecord),
        data: [],
        loading: false,
        pagination: { current: 1, pageSize: 10, total: 0 },
        selectedId: SEED[0] ? SEED[0].id : '',
        activeTab: PAGE_KIND === 'flood' ? 'levelFlow' : 'refs',
        regionCatalog: RAIN_TOOLS ? RAIN_TOOLS.catalog() : [],
        regionTypeOptions: RAIN_TOOLS ? RAIN_TOOLS.TYPES : [],
        stationPickerVisible: false,
        processError: '',
        editor: PAGE_KIND === 'flood' ? Object.assign(emptyEditor(), emptyStationEditor()) : emptyStormEditor(),
        // 列表直接给出水库采用时最关心的三项：起止时间、适用区域、余姚市累计面雨量。
        columns: PAGE_KIND === 'flood'
          ? [
            { title: '事件名', dataIndex: 'name', minWidth: 230, ellipsis: true, tooltip: true },
            { title: '起止时间', dataIndex: 'start', width: 210, slotName: 'period' },
            { title: '来源', dataIndex: 'source', width: 120 },
            { title: '状态', dataIndex: 'status', width: 100, slotName: 'status' },
            { title: '操作', dataIndex: 'operations', width: 110, fixed: 'right', slotName: 'operations' },
          ]
          : [
            { title: '事件名', dataIndex: 'name', minWidth: 220, ellipsis: true, tooltip: true },
            { title: '起止时间', dataIndex: 'start', width: 210, slotName: 'period' },
            { title: '适用区域', dataIndex: 'region', width: 130 },
            { title: '余姚市面雨量 (mm)', dataIndex: 'cityTotal', width: 160, align: 'right', slotName: 'cityTotal' },
            { title: '来源', dataIndex: 'source', width: 110 },
            { title: '状态', dataIndex: 'status', width: 90, slotName: 'status' },
            { title: '操作', dataIndex: 'operations', width: 110, fixed: 'right', slotName: 'operations' },
          ],
        refColumns: [
          { title: '引用对象', dataIndex: 'obj', minWidth: 240, ellipsis: true, tooltip: true },
          { title: '数据类别', dataIndex: 'kind', width: 150 },
          { title: '版本', dataIndex: 'version', width: 100 },
          { title: '可用状态', dataIndex: 'status', width: 110, slotName: 'refStatus' },
        ],
        rainColumns: [
          { title: '时间', dataIndex: 'time', width: 180 },
          { title: '时段雨量 (mm)', dataIndex: 'rainfall', width: 140, align: 'right' },
        ],
        levelFlowColumns: [
          { title: '时间', dataIndex: 'time', width: 180 },
          { title: '水位 (m)', dataIndex: 'level', width: 120, align: 'right' },
          { title: '流量 (m³/s)', dataIndex: 'flow', width: 130, align: 'right' },
        ],
        dispatchColumns: [
          { title: '时间', dataIndex: 'time', width: 170 },
          { title: '工程', dataIndex: 'project', width: 140 },
          { title: '操作', dataIndex: 'action', width: 120 },
          { title: '说明', dataIndex: 'detail', minWidth: 260, ellipsis: true, tooltip: true },
        ],
        impactColumns: [
          { title: '影响对象', dataIndex: 'object', width: 140 },
          { title: '影响', dataIndex: 'impact', width: 180 },
          { title: '说明', dataIndex: 'detail', minWidth: 260, ellipsis: true, tooltip: true },
        ],
        drawerVisible: false,
        drawerMode: 'create',
        refDrawerVisible: false,
        refEditor: emptyRefEditor(),
        saving: false,
      }
    },
    computed: {
      drawerWidth() {
        if (this.isMobile) return '100%'
        return this.isFlood ? 520 : Math.min(1120, window.innerWidth - 80)
      },
      drawerTitle() {
        return this.drawerMode === 'create' ? '新增' + this.pageMeta.label + '档案' : '编辑' + this.pageMeta.label + '档案'
      },
      hasAdvancedFilters() {
        return !!String(this.form.keyword || '').trim() || (!this.isFlood && !!this.form.regionType)
      },
      selected() {
        return this.mockList.find((r) => r.id === this.selectedId) || null
      },
      filterRegionOptions() { return this.regionCatalog.filter(r => !this.form.regionType || r.type === this.form.regionType).map(r => ({ label: r.name, value: r.id })) },
      // 过程特征：合计、峰值及出现时间、时段长，直接取面雨量过程。
      rainStats() {
        const process = (this.selected && this.selected.rainProcess) || []
        let peak = 0
        process.forEach((point, index) => { if (Number(point.rainfall || 0) > Number(process[peak].rainfall || 0)) peak = index })
        const ms = process.length > 1 ? Date.parse(String(process[process.length - 1].time).replace(' ', 'T')) - Date.parse(String(process[0].time).replace(' ', 'T')) : 0
        return {
          count: process.length,
          total: RainfallStationUtils.roundTotal(process.map((point) => point.rainfall)),
          peak: Number(process[peak] ? process[peak].rainfall || 0 : 0).toFixed(1),
          peakTime: process[peak] ? process[peak].time : '—',
          hours: Number.isFinite(ms) ? Math.round(ms / 3600000) : null,
        }
      },
      chart() {
        const points = (this.selected && this.selected.rainProcess) || []
        const width = 640, height = 240, padL = 44, padR = 12, padT = 18, padB = 34
        const innerH = height - padT - padB
        const max = Math.max.apply(null, points.map((point) => Number(point.rainfall || 0)).concat([1]))
        const bw = points.length ? (width - padL - padR) / points.length : 0
        let peak = 0
        const bars = points.map((point, index) => {
          const value = Number(point.rainfall || 0)
          if (value > Number(points[peak].rainfall || 0)) peak = index
          const h = (value / max) * innerH
          return { index, x: +(padL + index * bw + bw * 0.18).toFixed(2), y: +(padT + innerH - h).toFixed(2), w: +Math.max(1, bw * 0.64).toFixed(2), h: +h.toFixed(2), value: value.toFixed(1), time: point.time }
        })
        const ticks = [0, 0.25, 0.5, 0.75, 1].map((part) => ({ y: +(padT + innerH * (1 - part)).toFixed(2), label: (max * part).toFixed(1) }))
        const step = Math.max(1, Math.ceil(points.length / 6))
        const labels = points.map((point, index) => ({ x: +(padL + index * bw + bw / 2).toFixed(2), text: String(point.time || '').slice(5, 16) })).filter((item, index) => index % step === 0)
        return { w: width, h: height, padL: padL, padR: padR, padB: padB, bars, ticks, labels, peakIndex: peak }
      },
      rainStationColumns() {
        return [
          { title: '时间', dataIndex: 'time', width: 150 },
          { title: '面雨量 (mm)', dataIndex: 'areal', width: 110, align: 'right' },
        ].concat(this.detailStations.map((station) => ({
          title: station.name + ' [' + station.code + '] (' + Number(station.weight || 0).toFixed(2) + '%)',
          dataIndex: 's_' + station.code,
          width: 170,
          align: 'right',
        })))
      },
      detailStations() {
        return (this.selected && this.selected.stations) || []
      },
      // 过程表放在半宽面板内，横向滚动宽度取实际列宽之和，保证面雨量列默认可见。
      rainTableWidth() {
        return this.rainStationColumns.reduce((sum, column) => sum + column.width, 0)
      },
      // 面雨量取 rainProcess（采用副本读取的数据），各站列为该站过程；未配置代表站的资料只显示面雨量。
      rainStationRows() {
        const record = this.selected
        if (!record) return []
        const stations = record.stations || []
        const process = record.rainProcess || []
        const list = process.map((point, index) => {
          const item = { key: index + 1, time: point.time, areal: Number(point.rainfall || 0).toFixed(2) }
          stations.forEach((station) => { item['s_' + station.code] = Number(((station.series || [])[index] || {}).rainfall || 0).toFixed(1) })
          return item
        })
        const totalItem = { key: 'total', time: '合计', areal: this.rainStats.total.toFixed(2), isTotal: true }
        stations.forEach((station) => { totalItem['s_' + station.code] = (station.series || []).reduce((sum, row) => sum + Number(row.rainfall || 0), 0).toFixed(1) })
        return list.concat([totalItem])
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
      toggleSearchExpand() {
        this.searchExpanded = !this.searchExpanded
      },
      filterRows() {
        const form = this.form
        const from = form.range && form.range.length === 2 ? toDateStr(form.range[0]) : ''
        const to = form.range && form.range.length === 2 ? toDateStr(form.range[1]) : ''
        return this.mockList.filter((record) => {
          if (record.type !== PAGE_KIND) return false
          if (form.source && record.source !== form.source) return false
          if (form.regionId && record.regionId !== form.regionId) return false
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
        setTimeout(() => {
          const list = this.filterRows()
          const size = pageSize || this.pagination.pageSize
          const total = list.length
          const start = (page - 1) * size
          this.data = list.slice(start, start + size)
          this.pagination = { current: page, pageSize: size, total }
          this.loading = false
          if (!this.selected && list.length) this.selectRow(list[0])
        }, 180)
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
        this.activeTab = PAGE_KIND === 'flood' ? 'levelFlow' : 'refs'
      },
      onRowClick(record) {
        this.selectRow(record)
      },
      goDetail(record) {
        this.selectRow(record)
        const card = this.$refs.detailCard && this.$refs.detailCard.$el
        if (card && card.scrollIntoView) card.scrollIntoView({ behavior: 'smooth', block: 'start' })
      },
      openCreate() {
        this.drawerMode = 'create'
        if (this.isFlood) {
          this.editor = Object.assign(emptyEditor(), emptyStationEditor())
        } else {
          this.editor = emptyStormEditor()
          const region = this.regionCatalog.find(r => r.name === this.editor.region)
          if (region) { this.editor.regionId = region.id; this.editor.regionType = region.type; this.editor.stations = RAIN_TOOLS.defaults(region) } else { this.editor.regionType = ''; this.editor.regionId = ''; this.editor.stations = [] }
          this.processError = ''
        }
        this.drawerVisible = true
      },
      openEdit(record) {
        this.drawerMode = 'edit'
        if (this.isFlood) {
          this.editor = {
            name: record.name,
            source: record.source,
            start: record.start,
            end: record.end,
            region: record.region,
            summary: record.summary,
            _id: record.id,
          }
          this.drawerVisible = true
          return
        }
        const editor = emptyStormEditor()
        const process = record.rainProcess || []
        const match = this.regionCatalog.find(r => r.id === record.regionId || (!record.regionId && r.name === record.region))
        this.editor = Object.assign(editor, {
          name: record.name,
          source: record.source,
          start: record.start,
          end: record.end,
          summary: record.summary,
          regionType: match ? match.type : '',
          regionId: match ? match.id : '',
          region: match ? match.name : '',
          rainRegion: match ? match.name : '',
          step: Number(record.step) || 1,
          inputMode: record.inputMode || 'stations',
          distribution: record.distribution || 'uniform',
          series: process.map((row) => Number(row.rainfall || 0)),
          times: process.map((row) => row.time),
          stations: (record.stations || []).map((station, index) => ({
            code: station.code,
            name: station.name,
            factor: station.factor === undefined ? 1 : station.factor,
            weight: Number(station.weight || 0),
            series: (station.series || []).map((row) => ({ time: row.time, rainfall: Number(row.rainfall || 0) })),
            _key: station._key || 'rs-' + index + '-' + Date.now(),
          })),
          regions: RainfallStationUtils.regionRows(record.regions),
          _id: record.id,
        })
        RainfallStationUtils.syncApplicableRegion(this.editor.regions, this.editor.region, this.editor.series)
        this.processError = ''
        this.drawerVisible = true
      },
      closeDrawer() {
        this.drawerVisible = false
      },
      setTime(field, value) {
        this.editor[field] = toStamp(value)
      },
      pickerDate(value) {
        return toDateObj(value)
      },
      cityTotalOf(record) {
        return this.num(RainfallStationUtils.regionRows(record.regions)[0].total)
      },
      // 历史暴雨保存：校验口径与水库采用一致——起止时间、适用区域、过程覆盖起止时间、各区域面雨量。
      saveStorm() {
        const editor = this.editor
        const name = String(editor.name || '').trim()
        if (!name) return ArcoVue.Message.warning('请填写事件名')
        const start = toStamp(editor.start)
        const end = toStamp(editor.end)
        if (!start || !end) return ArcoVue.Message.warning('请选择起止时间')
        if (!(Date.parse(end.replace(' ', 'T')) > Date.parse(start.replace(' ', 'T')))) return ArcoVue.Message.warning('结束时间须晚于开始时间')
        const region = this.regionCatalog.find(r => r.id === editor.regionId)
        if (!region) return ArcoVue.Message.warning('请选择有效的适用区域')
        try { RAIN_TOOLS.validateWeights(editor.stations) } catch (error) { return ArcoVue.Message.warning(error.message) }
        if (!this.resultCurrent) return ArcoVue.Message.warning('参数已修改，请重新计算结果')
        const rows = editor.result.rows
        if (!rows.length) return ArcoVue.Message.warning('请导入多站雨量过程')
        // 过程首末点须落在起止时间上（末点含结束时刻），保证发起页采用时的时段覆盖校验。
        if (rows[0].time !== start || rows[rows.length - 1].time !== end) return ArcoVue.Message.warning('过程时段须与起止时间一致，请重新建立时段')
        const process = rows.map((row) => ({ time: row.time, rainfall: Number(row.areal) }))
        const regions = this.validatedRegions(process.map((row) => row.rainfall))
        if (!regions) return
        const stations = editor.stations.map((station) => ({
          code: String(station.code || '').trim(),
          name: String(station.name || '').trim(),
          factor: station.factor === undefined ? 1 : station.factor,
          weight: Number(station.weight || 0),
          series: (station.series || []).map((row) => ({ time: row.time, rainfall: Number(row.rainfall || 0) })),
        }))
        this.saving = true
        setTimeout(() => {
          const change = {
            name: name,
            source: editor.source,
            start: start,
            end: end,
            region: region.name,
            regionId: region.id,
            regionType: region.type,
            rainRegion: region.name,
            summary: String(editor.summary || '').trim() || '—',
            step: editor.step,
            inputMode: editor.inputMode,
            distribution: editor.distribution,
            stations: stations,
            rainProcess: process,
            times: process.map((row) => row.time),
            regions: regions,
          }
          let target
          if (this.drawerMode === 'create') {
            target = Object.assign({
              id: String(Date.now()),
              code: 'HE-NEW-' + String(Date.now()).slice(-4),
              type: PAGE_KIND,
              status: 'available',
              stats: [],
              refs: [],
              attachments: [],
            }, change)
            this.mockList.unshift(target)
            ArcoVue.Message.success(this.pageMeta.label + '档案已新增')
          } else {
            target = this.mockList.find((record) => record.id === editor._id)
            if (target) Object.assign(target, change)
            ArcoVue.Message.success(this.pageMeta.label + '档案已保存')
          }
          this.persist()
          this.saving = false
          this.drawerVisible = false
          this.selectedId = target.id
          this.activeTab = 'refs'
          this.fetchData(1, this.pagination.pageSize)
        }, 220)
      },
      // 历史洪水档案保存；历史暴雨走 saveStorm。
      onSave() {
        if (PAGE_KIND === 'storm') return this.saveStorm()
        const e = this.editor
        if (!String(e.name || '').trim()) {
          ArcoVue.Message.warning('请填写事件名')
          return
        }
        if (!String(e.start || '').trim() || !String(e.end || '').trim()) {
          ArcoVue.Message.warning('请填写起止时间')
          return
        }
        this.saving = true
        setTimeout(() => {
          if (this.drawerMode === 'create') {
            const record = {
              id: String(Date.now()),
              code: (PAGE_KIND === 'flood' ? 'HF-NEW-' : 'HE-NEW-') + String(Date.now()).slice(-4),
              name: e.name,
              type: PAGE_KIND,
              start: e.start,
              end: e.end,
              source: e.source,
              status: 'checking',
              region: e.region || '—',
              summary: e.summary || '—',
              stats: [],
              refs: [],
              attachments: [],
              rainRegion: undefined,
              stations: undefined,
              rainProcess: undefined,
              levelFlow: PAGE_KIND === 'flood' ? [] : undefined,
              dispatchOps: PAGE_KIND === 'flood' ? [] : undefined,
              impacts: PAGE_KIND === 'flood' ? [] : undefined,
            }
            this.mockList.unshift(record)
            this.selectedId = record.id
            this.activeTab = PAGE_KIND === 'flood' ? 'levelFlow' : 'refs'
            ArcoVue.Message.success(this.pageMeta.label + '档案已新增')
          } else {
            const target = this.mockList.find((record) => record.id === e._id)
            if (target) {
              target.name = e.name
              target.source = e.source
              target.start = e.start
              target.end = e.end
              target.region = e.region || target.region
              target.summary = e.summary || target.summary
            }
            ArcoVue.Message.success(this.pageMeta.label + '档案已保存')
          }
          this.persist()
          this.saving = false
          this.drawerVisible = false
          this.fetchData(1, this.pagination.pageSize)
        }, 220)
      },
      openRefEditor() {
        this.refEditor = emptyRefEditor()
        this.refDrawerVisible = true
      },
      closeRefEditor() {
        this.refDrawerVisible = false
      },
      saveRef() {
        if (!this.selected) {
          ArcoVue.Message.warning('请先选择档案')
          return
        }
        if (!String(this.refEditor.obj || '').trim()) {
          ArcoVue.Message.warning('请填写引用对象')
          return
        }
        const ref = {
          obj: this.refEditor.obj,
          kind: this.refEditor.kind,
          version: this.refEditor.version || '—',
          status: this.refEditor.status,
          source: this.refEditor.mode === 'manual' ? '人工导入' : '平台引用',
        }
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
              <a-form
                class="pro-search-form"
                :class="{ 'is-collapsed': !searchExpanded }"
                :model="form"
                :layout="isMobile ? 'vertical' : 'horizontal'"
                :label-col-props="isMobile ? undefined : { flex: '6em' }"
                :wrapper-col-props="isMobile ? undefined : { flex: 1 }"
                label-align="left"
              >
                <a-row :gutter="16">
                  <a-col :xs="24" :sm="isMobile ? 24 : 12" :md="8">
                    <a-form-item field="source" label="来源">
                      <a-select v-model="form.source" :options="sourceOptions" placeholder="全部" allow-clear />
                    </a-form-item>
                  </a-col>
                  <a-col :xs="24" :sm="isMobile ? 24 : 12" :md="8">
                    <a-form-item field="range" label="时间">
                      <a-range-picker v-model="form.range" class="pro-field-block" />
                    </a-form-item>
                  </a-col>
                  <a-col v-show="searchExpanded" :xs="24" :sm="isMobile ? 24 : 12" :md="8">
                    <a-form-item field="keyword" label="关键词">
                      <a-input v-model="form.keyword" placeholder="事件名 / 编码" allow-clear @press-enter="onSearch" />
                    </a-form-item>
                  </a-col>
                  <template v-if="!isFlood">
                    <a-col v-show="searchExpanded" :xs="24" :sm="isMobile ? 24 : 12" :md="8">
                      <a-form-item field="regionType" label="区域类型">
                        <a-select v-model="form.regionType" :options="regionTypeOptions" placeholder="全部" allow-clear @change="form.regionId = ''" />
                      </a-form-item>
                    </a-col>
                    <a-col v-show="searchExpanded" :xs="24" :sm="isMobile ? 24 : 12" :md="8">
                      <a-form-item field="regionId" label="适用区域">
                        <administrative-select v-if="form.regionType==='行政区划'" v-model="form.regionId" value-mode="rainfall" class="ds-admin-region-filter" placeholder="全部" />
                        <a-select v-else v-model="form.regionId" :options="filterRegionOptions" placeholder="全部" allow-clear />
                      </a-form-item>
                    </a-col>
                  </template>
                </a-row>
              </a-form>
            </a-col>
            <a-divider v-if="!isMobile" class="pro-search-divider" direction="vertical" />
            <a-col
              :flex="isMobile ? '100%' : searchExpanded ? '86px' : 'none'"
              class="pro-search-actions"
              :class="{ 'is-collapsed': !searchExpanded || isMobile, 'is-mobile': isMobile }"
            >
              <a-button type="primary" @click="onSearch">
                <template #icon><icon-search /></template>查询
              </a-button>
              <a-button @click="onReset">
                <template #icon><icon-refresh /></template>重置
              </a-button>
              <a-button type="text" class="pro-search-toggle" @click="toggleSearchExpand">
                <span class="pro-search-toggle-text">
                  {{ searchExpanded ? '收起' : '展开' }}
                  <span v-if="!searchExpanded && hasAdvancedFilters" class="pro-search-toggle-dot"></span>
                </span>
                <icon-up v-if="searchExpanded" class="pro-search-toggle-icon" />
                <icon-down v-else class="pro-search-toggle-icon" />
              </a-button>
            </a-col>
          </a-row>
        </a-card>

        <a-card class="general-card he-table-card">
          <div class="pro-toolbar">
            <h2 class="pro-menu-title">{{ pageMeta.title }}</h2>
            <div class="pro-toolbar-right">
              <a-button type="primary" @click="openCreate">
                <template #icon><icon-plus /></template>新增{{ pageMeta.label }}档案
              </a-button>
              <a-tooltip content="刷新">
                <a-button class="pro-toolbar-icon-btn" @click="onRefreshTable">
                  <template #icon><icon-refresh /></template>
                </a-button>
              </a-tooltip>
            </div>
          </div>
          <a-table
            :columns="columns"
            :data="data"
            :loading="loading"
            :bordered="false"
            :pagination="false"
            :scroll="{ x: isFlood ? 820 : 1040 }"
            :row-class="rowClass"
            row-key="id"
            @row-click="onRowClick"
          >
            <template #period="{ record }">
              <div class="he-period">
                <span>{{ record.start }}</span>
                <span>{{ record.end }}</span>
              </div>
            </template>
            <template #status="{ record }">
              <a-tag :color="statusMap[record.status].color" size="small">{{ statusMap[record.status].label }}</a-tag>
            </template>
            <template #cityTotal="{ record }">
              <span>{{ cityTotalOf(record) }}</span>
            </template>
            <template #operations="{ record }">
              <a-space class="pro-table-ops" :size="4">
                <a-button type="text" size="small" @click.stop="goDetail(record)"><template #icon><icon-eye /></template>查看</a-button>
                <a-button type="text" size="small" @click.stop="openEdit(record)"><template #icon><icon-edit /></template>编辑</a-button>
              </a-space>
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

        <a-card v-if="selected" ref="detailCard" class="general-card he-detail-card">
          <div class="he-detail-head">
            <div class="he-detail-head-main">
              <h2 class="he-detail-title">{{ selected.name }}</h2>
              <div class="he-tags">
                <span class="he-code">{{ selected.code }}</span>
                <a-tag :color="statusMap[selected.status].color" size="small">{{ statusMap[selected.status].label }}</a-tag>
                <a-tag color="gray" size="small">{{ selected.source }}</a-tag>
              </div>
            </div>
            <a-button @click="openEdit(selected)">编辑档案</a-button>
          </div>

          <section class="he-section">
            <h3 class="he-section-title">{{ isFlood ? '档案摘要' : '基本信息' }}</h3>
            <div class="pro-detail">
              <div class="pro-detail-grid">
                <div v-if="isFlood" class="pro-detail-field">
                  <div class="pro-detail-label">事件名称</div>
                  <div class="pro-detail-value">{{ selected.name }}</div>
                </div>
                <div class="pro-detail-field">
                  <div class="pro-detail-label">档案编码</div>
                  <div class="pro-detail-value">{{ selected.code }}</div>
                </div>
                <div class="pro-detail-field">
                  <div class="pro-detail-label">起止时间</div>
                  <div class="pro-detail-value">{{ selected.start }} ~ {{ selected.end }}</div>
                </div>
                <div class="pro-detail-field">
                  <div class="pro-detail-label">{{ isFlood ? '覆盖区域' : '适用区域' }}</div>
                  <div class="pro-detail-value">{{ selected.region }}</div>
                </div>
                <div class="pro-detail-field">
                  <div class="pro-detail-label">档案来源</div>
                  <div class="pro-detail-value">{{ selected.source }}</div>
                </div>
                <div class="pro-detail-field">
                  <div class="pro-detail-label">档案状态</div>
                  <div class="pro-detail-value">{{ statusMap[selected.status].label }}</div>
                </div>
                <div class="pro-detail-field pro-detail-field--full">
                  <div class="pro-detail-label">摘要</div>
                  <div class="pro-detail-value pro-detail-value--multiline">{{ selected.summary }}</div>
                </div>
              </div>
            </div>
            <div v-if="isFlood" class="he-hint">
              <icon-info-circle />
              <span>{{ pageMeta.label }}档案独立维护，不与另一类历史档案建立关联，需分别检索与引用。</span>
            </div>
          </section>

          <!-- 历史暴雨：面雨量过程、区域面雨量、采用站点，即水库发起页采用所需的入参 -->
          <template v-if="!isFlood">
            <section class="he-section">
              <div class="he-section-head">
                <h3 class="he-section-title">面雨量过程</h3>
                <span v-if="rainStats.count" class="he-section-meta">{{ rainStats.count }} 个时段 · 合计 {{ rainStats.total }} mm</span>
              </div>
              <div v-if="rainStats.count" class="ds-process-grid">
                <div class="ds-chart-wrap">
                  <svg class="ds-chart" :viewBox="'0 0 ' + chart.w + ' ' + chart.h" role="img" aria-label="面雨量过程柱状图">
                    <g v-for="(t, i) in chart.ticks" :key="'ty' + i">
                      <line class="ds-grid-line" :x1="chart.padL" :x2="chart.w - chart.padR" :y1="t.y" :y2="t.y" />
                      <text class="ds-axis-text" :x="chart.padL - 8" :y="t.y + 4" text-anchor="end">{{ t.label }}</text>
                    </g>
                    <text class="ds-axis-text" :x="chart.padL - 8" :y="18" text-anchor="end">mm</text>
                    <rect
                      v-for="(b, i) in chart.bars"
                      :key="'bar' + i"
                      class="ds-bar"
                      :class="{ 'is-peak': b.index === chart.peakIndex }"
                      :x="b.x"
                      :y="b.y"
                      :width="b.w"
                      :height="b.h"
                      rx="1.5"
                    >
                      <title>{{ b.time }}：{{ b.value }} mm</title>
                    </rect>
                    <line class="ds-axis-line" :x1="chart.padL" :x2="chart.w - chart.padR" :y1="chart.h - chart.padB" :y2="chart.h - chart.padB" />
                    <text v-for="(l, i) in chart.labels" :key="'tx' + i" class="ds-axis-text" :x="l.x" :y="chart.h - chart.padB + 18" text-anchor="middle">{{ l.text }}</text>
                  </svg>
                  <div class="ds-legend">
                    <span class="ds-legend-item"><span class="ds-legend-dot"></span>时段面雨量（mm）</span>
                    <span class="ds-legend-item"><span class="ds-legend-dot is-peak"></span>峰值 {{ rainStats.peak }} mm · {{ rainStats.peakTime }}</span>
                  </div>
                </div>
                <div class="ds-process-table">
                  <a-table
                    :columns="rainStationColumns"
                    :data="rainStationRows"
                    :pagination="false"
                    :bordered="false"
                    :scroll="{ x: rainTableWidth, y: 240 }"
                    :row-class="(record) => record.isTotal ? 'is-total-row' : ''"
                    row-key="key"
                    size="small"
                  />
                </div>
              </div>
              <div v-else class="he-empty"><a-empty description="暂无降雨过程" /></div>
            </section>

            <section class="he-section">
              <h3 class="he-section-title">区域面雨量</h3>
              ${RAIN_TOOLS?.REGION_DETAIL || ''}
            </section>

            <section v-if="selected.stations && selected.stations.length" class="he-section">
              <h3 class="he-section-title">采用站点及权重</h3>
              <div class="ds-process-scroll ds-region-scroll">
                <table class="ds-input-table">
                  <thead><tr><th>雨量站</th><th>编码</th><th>权重 (%)</th></tr></thead>
                  <tbody>
                    <tr v-for="station in selected.stations" :key="station.code">
                      <td>{{ station.name }}</td><td>{{ station.code }}</td><td>{{ Number(station.weight).toFixed(2) }}</td>
                    </tr>
                  </tbody>
                </table>
              </div>
            </section>
          </template>

          <section class="he-section">
            <h3 class="he-section-title">{{ isFlood ? '档案内容' : '档案资料' }}</h3>
            <a-tabs v-model:active-key="activeTab" type="rounded" class="he-tabs">
              <a-tab-pane v-if="isFlood" key="levelFlow" title="水位流量演进">
                <a-table
                  v-if="selected.levelFlow && selected.levelFlow.length"
                  :columns="levelFlowColumns"
                  :data="selected.levelFlow"
                  :pagination="false"
                  :bordered="false"
                  :scroll="{ x: 520 }"
                  row-key="time"
                  size="small"
                />
                <div v-else class="he-empty"><a-empty description="暂无水位流量过程" /></div>
              </a-tab-pane>

              <a-tab-pane v-if="isFlood" key="dispatch" title="工程调度">
                <a-table
                  v-if="selected.dispatchOps && selected.dispatchOps.length"
                  :columns="dispatchColumns"
                  :data="selected.dispatchOps"
                  :pagination="false"
                  :bordered="false"
                  :scroll="{ x: 780 }"
                  row-key="time"
                  size="small"
                />
                <div v-else class="he-empty"><a-empty description="暂无工程调度记录" /></div>
              </a-tab-pane>

              <a-tab-pane v-if="isFlood" key="impacts" title="影响">
                <a-table
                  v-if="selected.impacts && selected.impacts.length"
                  :columns="impactColumns"
                  :data="selected.impacts"
                  :pagination="false"
                  :bordered="false"
                  :scroll="{ x: 620 }"
                  row-key="object"
                  size="small"
                />
                <div v-else class="he-empty"><a-empty description="暂无影响记录" /></div>
              </a-tab-pane>

              <a-tab-pane key="refs" title="时序数据引用">
                <div class="he-tab-toolbar">
                  <a-button size="small" @click="openRefEditor"><template #icon><icon-plus /></template>新增引用</a-button>
                </div>
                <a-table
                  v-if="selected.refs && selected.refs.length"
                  :columns="refColumns"
                  :data="selected.refs"
                  :pagination="false"
                  :bordered="false"
                  :scroll="{ x: 640 }"
                  row-key="obj"
                >
                  <template #refStatus="{ record }">
                    <a-tag :color="refStatusMap[record.status].color" size="small">
                      {{ refStatusMap[record.status].label }}
                    </a-tag>
                  </template>
                </a-table>
                <div v-else class="he-empty">
                  <a-empty description="暂无时序数据引用" />
                </div>
              </a-tab-pane>

              <a-tab-pane key="stats" title="特征统计">
                <div v-if="selected.stats && selected.stats.length" class="he-stat-grid">
                  <div v-for="item in selected.stats" :key="item.label" class="he-stat">
                    <div class="he-stat-label">{{ item.label }}</div>
                    <div class="he-stat-value">{{ item.value }}<span class="he-stat-unit">{{ item.unit }}</span></div>
                  </div>
                </div>
                <div v-else class="he-empty">
                  <a-empty description="暂无特征统计" />
                </div>
              </a-tab-pane>

              <a-tab-pane key="attachments" title="附件列表">
                <div v-if="selected.attachments && selected.attachments.length" class="he-attach-list">
                  <div v-for="file in selected.attachments" :key="file.name" class="he-attach-item">
                    <div class="he-attach-main">
                      <span class="he-attach-icon">{{ file.ext.toUpperCase() }}</span>
                      <div class="he-attach-text">
                        <span class="he-attach-name">{{ file.name }}</span>
                        <span class="he-attach-meta">{{ file.size }} · {{ file.time }}</span>
                      </div>
                    </div>
                    <a-button type="text" size="small">下载</a-button>
                  </div>
                </div>
                <div v-else class="he-empty">
                  <a-empty description="暂无附件" />
                </div>
              </a-tab-pane>
            </a-tabs>
          </section>
        </a-card>
        <a-card v-else class="general-card he-detail-card">
          <div class="he-empty">
            <a-empty :description="'请在上方列表中选择一条' + pageMeta.label + '档案'" />
          </div>
        </a-card>

        <a-drawer
          v-if="drawerVisible"
          :visible="true"
          :width="drawerWidth"
          :title="drawerTitle"
          unmount-on-close
          @cancel="closeDrawer"
        >
          <!-- 历史洪水：沿用原档案表单 -->
          <a-form v-if="isFlood" :model="editor" layout="vertical">
            <a-form-item label="事件名" required asterisk-position="end">
              <a-input v-model="editor.name" :placeholder="isFlood ? '如 2022·9·14 姚江洪水' : '如 2023·7·26 姚江流域暴雨'" allow-clear />
            </a-form-item>
            <a-form-item label="档案来源" required asterisk-position="end">
              <a-select v-model="editor.source" :options="sourceOptions" />
            </a-form-item>
            <a-form-item label="开始时间" required asterisk-position="end">
              <a-input v-model="editor.start" placeholder="如 2023-07-26 08:00" allow-clear />
            </a-form-item>
            <a-form-item label="结束时间" required asterisk-position="end">
              <a-input v-model="editor.end" placeholder="如 2023-07-28 08:00" allow-clear />
            </a-form-item>
            <a-form-item label="覆盖区域">
              <a-input v-model="editor.region" placeholder="如 姚江流域（余姚站以上）" allow-clear />
            </a-form-item>
            <a-form-item label="摘要">
              <a-input v-model="editor.summary" type="textarea" :auto-size="{ minRows: 3, maxRows: 5 }" placeholder="过程概况 / 主要特征" />
            </a-form-item>
          </a-form>
          <!-- 历史暴雨：按水库采用入参组织——起止时间、适用区域、面雨量过程、区域面雨量 -->
          <a-form v-else :model="editor" layout="vertical">
            <a-row :gutter="16">
              <a-col :xs="24" :sm="12">
                <a-form-item label="事件名" required asterisk-position="end">
                  <a-input v-model="editor.name" placeholder="如 2023·7·26 姚江流域暴雨" allow-clear />
                </a-form-item>
              </a-col>
              <a-col :xs="24" :sm="12">
                <a-form-item label="档案来源" required asterisk-position="end">
                  <a-select v-model="editor.source" :options="sourceOptions" />
                </a-form-item>
              </a-col>
              <a-col :xs="24" :sm="12">
                <a-form-item label="开始时间" required asterisk-position="end">
                  <a-date-picker class="pro-field-block" :model-value="pickerDate(editor.start)" show-time format="YYYY-MM-DD HH:mm" @change="v => setTime('start', v)" />
                </a-form-item>
              </a-col>
              <a-col :xs="24" :sm="12">
                <a-form-item label="结束时间" required asterisk-position="end">
                  <a-date-picker class="pro-field-block" :model-value="pickerDate(editor.end)" show-time format="YYYY-MM-DD HH:mm" @change="v => setTime('end', v)" />
                </a-form-item>
              </a-col>
              <a-col :xs="24" :sm="6"><a-form-item label="区域类型"><a-select :model-value="editor.regionType" :options="['行政区划','河区','库区']" @change="selectRegionType" /></a-form-item></a-col>
              <a-col :xs="24" :sm="10"><a-form-item label="适用区域" required><administrative-select v-if="editor.regionType==='行政区划'" :model-value="editor.regionId" value-mode="rainfall" :allow-clear="false" placeholder="选择余姚市或乡镇街道" @change="onRegionChange" /><a-select v-else :model-value="editor.regionId" :options="editorRegionOptions" placeholder="选择区域" @change="onRegionChange" /></a-form-item></a-col>
              <a-col :xs="24" :sm="8"><a-form-item label="时间步长（分钟）" required><a-input-number :model-value="editor.step*60" :min="1" :max="1440" @change="v=>editor.step=v/60" /></a-form-item></a-col>
              <a-col :span="24">
                <a-form-item label="摘要">
                  <a-input v-model="editor.summary" type="textarea" :auto-size="{ minRows: 3, maxRows: 5 }" placeholder="过程概况 / 主要特征" />
                </a-form-item>
              </a-col>
              <a-col :span="24">
              ${RAIN_TOOLS?.PROCESS_EDITOR || ''}
              </a-col>
              <a-col :span="24">
              ${RAIN_TOOLS?.REGION_EDITOR || ''}
              </a-col>
            </a-row>
          </a-form>
          <div v-if="isFlood" class="he-hint">
            <icon-info-circle />
            <span>{{ pageMeta.label }}档案单独保存，创建后不再变更档案类型。</span>
          </div>
          <template #footer>
            <a-button @click="closeDrawer">取消</a-button>
            <a-button type="primary" :loading="saving" @click="onSave">保存</a-button>
          </template>
        </a-drawer>
        <station-picker v-if="!isFlood" v-model:visible="stationPickerVisible" :excluded="editor.stations.map(s=>s.code)" @select="pickedEditorStations" />

        <a-drawer
          v-if="refDrawerVisible"
          :visible="true"
          :width="isMobile ? '100%' : 480"
          title="新增资料引用"
          unmount-on-close
          @cancel="closeRefEditor"
        >
          <a-form :model="refEditor" layout="vertical">
            <a-form-item label="引用方式">
              <a-select v-model="refEditor.mode" :options="refModeOptions" />
            </a-form-item>
            <a-form-item label="引用对象" required asterisk-position="end">
              <a-input v-model="refEditor.obj" placeholder="如 四明湖水库雨量站（606001）" allow-clear />
            </a-form-item>
            <a-form-item label="数据类别">
              <a-input v-model="refEditor.kind" placeholder="如 逐时降雨 / 逐时水位" allow-clear />
            </a-form-item>
            <a-form-item label="版本">
              <a-input v-model="refEditor.version" placeholder="如 v1.0" allow-clear />
            </a-form-item>
            <a-form-item label="可用状态">
              <a-select v-model="refEditor.status" :options="[
                { label: '可用', value: 'available' },
                { label: '缺失', value: 'missing' },
                { label: '停用', value: 'disabled' }
              ]" />
            </a-form-item>
          </a-form>
          <template #footer>
            <a-button @click="closeRefEditor">取消</a-button>
            <a-button type="primary" @click="saveRef">保存</a-button>
          </template>
        </a-drawer>
      </div>
    `,
  }

  mountProPage({
    pageKey: PAGE_META.pageKey,
    title: PAGE_META.label,
    pageComponent: HistoricalEventsPage,
    breadcrumb: true,
  })
})()
