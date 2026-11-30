/**
 * 历史洪水档案（ADM-055）。依据 PRD 5.5.5、03 字段字典 1.6 / 1.11、功能清单 14P：
 * - 独立 ID 与入口，不与历史暴雨建立业务关联。
 * - 水位 / 流量响应按对象、测站 / 测项和时间管理，保留单位、高程基准、来源及质量；不以降雨图表代替洪水响应。
 * - 降雨资料为可选项：确有资料时从「可复用」的历史暴雨档案复制最终区域降雨数据集与采用规则，保存为独立副本；
 *   无资料不按洪峰或水位反推雨量、不借用同名暴雨，也不阻止建档。
 * - 可复用工程调度参数与实际调度记录分别管理；按稳定工程标识逐项核对模式、设施、单位、适用时间与参数完整性，
 *   缺项只提示本项不可复用。历史实际操作不自动转为未来执行指令。
 * 原型没有整编 / 观测接口：过程由人工录入或 CSV 导入，数据保存在 localStorage。
 */
;(function () {
  const PAGE_META = { label: '历史洪水', title: '历史洪水档案', pageKey: 'preparation/flood-events' }
  const STORAGE_KEY = 'historicalFloods'

  const STATUS_MAP = {
    available: { label: '可用', color: 'green' },
    archived: { label: '已归档', color: 'arcoblue' },
    checking: { label: '待校验', color: 'orange' },
  }
  const STATUS_OPTIONS = [
    { label: '可用', value: 'available' },
    { label: '已归档', value: 'archived' },
    { label: '待校验', value: 'checking' },
  ]

  const SOURCE_OPTIONS = [
    { label: '水文年鉴', value: '水文年鉴' },
    { label: '实测整编', value: '实测整编' },
    { label: '档案移交', value: '档案移交' },
    { label: '第三方共享', value: '第三方共享' },
  ]

  // 响应过程的来源与质量逐条登记。
  const RESPONSE_SOURCE_OPTIONS = ['水文年鉴', '实测整编', '平台采集', '调度运行记录', '人工录入', '档案移交', '第三方共享']
  const QUALITY_MAP = {
    finalized: { label: '已整编', color: 'green' },
    preliminary: { label: '初步', color: 'arcoblue' },
    checking: { label: '待校核', color: 'orange' },
  }
  const QUALITY_OPTIONS = Object.keys(QUALITY_MAP).map((value) => ({ label: QUALITY_MAP[value].label, value }))

  // 测项与单位固定：水位 m、流量 m³/s。
  const ITEM_MAP = { level: { label: '水位', unit: 'm' }, flow: { label: '流量', unit: 'm³/s' } }
  const ITEM_OPTIONS = [
    { label: '水位（m）', value: 'level' },
    { label: '流量（m³/s）', value: 'flow' },
  ]
  // 高程基准为水利常用基准；本地采用哪一种以整编资料为准（待核定），未注明的在页面显式标出。
  const DATUM_OPTIONS = ['1985 国家高程基准', '1956 黄海高程基准', '吴淞高程基准', '其他']

  const PARAM_SOURCE_OPTIONS = ['调度运行记录', '单工程方案', '人工录入']

  // 旧档案的合并水位流量过程由特征统计生成，仅作原型示意；转入响应条目时如实标注，不当作实测。
  const LEGACY_NOTE = '原型示意过程（按特征统计生成），非实测'

  const SEED = ForecastPreparationData.clone(ForecastPreparationData.seeds.floods)

  const D = () => window.RainfallDataset
  const DP = () => window.DispatchPreset

  function stampNow() {
    return D().stamp(Date.now())
  }

  const hasValue = (value) => value !== null && value !== undefined && value !== ''

  // 时间统一存「YYYY-MM-DD HH:mm」；带秒的输入解析后规范化，无法解析返回空串。
  function normalizeTime(text) {
    const raw = String(text || '').trim().replace('T', ' ')
    const ms = Date.parse(raw.replace(' ', 'T'))
    return Number.isFinite(ms) ? D().stamp(ms) : ''
  }

  // 水位 / 流量站：台账中带水位或流量测项的测站。
  function responseStations() {
    return window.MonitoringPrepStore.loadStations([]).filter((s) => (s.devices || []).some((d) => d.type === 'level' || d.type === 'flow'))
  }

  // 起止时间内的等距时间点（含首尾），须能被步长整除。
  function pointAxis(start, end, step) {
    const from = D().parseTime(start)
    const to = D().parseTime(end)
    const size = Number(step) * 3600000
    if (!Number.isFinite(from) || !Number.isFinite(to) || !(to > from) || !(size > 0)) return null
    const count = (to - from) / size
    if (Math.abs(count - Math.round(count)) > 1e-6 || count > 10000) return null
    return Array.from({ length: Math.round(count) + 1 }, (unused, index) => D().stamp(from + index * size))
  }

  // 过程 CSV：每行「时间,数值」，首行可为表头；数值留空为缺测，不补 0。原型只接受绝对时间，不自行假定相对时刻的起算点。
  function parseResponseCsv(text) {
    const lines = String(text).replace(/^\uFEFF/, '').trim().split(/\r?\n/).map((r) => r.split(/[,，\t]/).map((v) => v.trim())).filter((r) => r.some((v) => v !== ''))
    if (!lines.length) throw Error('文件没有过程数据')
    const second = lines[0][1]
    if (hasValue(second) && !D().valid(second)) lines.shift()
    if (!lines.length) throw Error('文件没有过程数据')
    return lines.map((cells, index) => {
      const time = normalizeTime(cells[0])
      if (!time) throw Error('第 ' + (index + 1) + ' 行时间格式应为 YYYY-MM-DD HH:mm')
      if (hasValue(cells[1]) && !Number.isFinite(Number(cells[1]))) throw Error('第 ' + (index + 1) + ' 行数值不是数字')
      return { time, value: hasValue(cells[1]) ? Number(cells[1]) : null }
    })
  }

  // 旧档案只有一条合并的水位流量过程：原字段保留，转为带 legacy 标记、质量待校核的响应条目，不补测站与高程基准。
  function prepareRecord(record) {
    if (!Array.isArray(record.responses)) {
      const legacy = Array.isArray(record.levelFlow) ? record.levelFlow : []
      const build = (item) => ({
        id: 'rs-' + record.id + '-' + item,
        legacy: true,
        object: record.region || '',
        stationCode: '',
        stationName: '',
        item,
        unit: ITEM_MAP[item].unit,
        datum: '',
        source: '档案原有记录',
        quality: 'checking',
        note: LEGACY_NOTE,
        points: legacy.map((row) => ({ time: normalizeTime(row.time), value: hasValue(row[item]) ? Number(row[item]) : null })),
      })
      record.responses = legacy.length ? [build('level'), build('flow')] : []
    }
    if (!Array.isArray(record.dispatchOps)) record.dispatchOps = []
    if (!Array.isArray(record.impacts)) record.impacts = []
    if (!Array.isArray(record.parameters)) record.parameters = []
    return record
  }

  function emptyForm() {
    return { source: '', range: [], keyword: '' }
  }

  function emptyEditor() {
    return {
      name: '', source: '实测整编', status: 'checking', summary: '',
      start: '', end: '', region: '',
      responses: [],
      dispatchOps: [],
      impacts: [],
      // 降雨资料：{ copiedFrom: 来源档案, capturedAt: 复制时间, dataset: 独立副本 }
      rainfall: null,
      parameters: [],
      _id: '',
    }
  }

  function emptyRefEditor() {
    return { mode: 'platform', obj: '', kind: '逐时降雨', version: 'v1.0', status: 'available' }
  }

  function toDateObj(value) {
    if (!value) return undefined
    const ms = D().parseTime(value)
    return Number.isFinite(ms) ? new Date(ms) : undefined
  }

  function toDateStr(v) {
    if (!v) return ''
    if (typeof v === 'string') return v.slice(0, 10)
    if (v instanceof Date) return v.getFullYear() + '-' + String(v.getMonth() + 1).padStart(2, '0') + '-' + String(v.getDate()).padStart(2, '0')
    return String(v).slice(0, 10)
  }

  const rowsFilled = (rows) => rows.some((row) => hasValue(row.time) || hasValue(row.value))

  // 水位 / 流量过程折线：横轴按时间比例，缺测处断开，最高值处标注。
  const ProcessLineChart = {
    props: { points: { type: Array, default: () => [] }, unit: { type: String, default: '' }, label: { type: String, default: '' } },
    computed: {
      model() {
        const width = 640
        const height = 240
        const padL = 54
        const padR = 40
        const padT = 18
        const padB = 34
        const innerW = width - padL - padR
        const innerH = height - padT - padB
        const rows = (this.points || []).map((point) => {
          const ms = D().parseTime(point.time)
          return { ms: Number.isFinite(ms) ? ms : null, value: D().valid(point.value) ? Number(point.value) : null }
        })
        const known = rows.filter((row) => row.ms !== null)
        const t0 = known.length ? known[0].ms : 0
        const t1 = known.length ? known[known.length - 1].ms : 0
        const values = rows.filter((row) => row.value !== null).map((row) => row.value)
        let min = values.length ? Math.min.apply(null, values) : 0
        let max = values.length ? Math.max.apply(null, values) : 1
        // 水位平稳（最大最小相等）时留出上下边距，避免过程线贴边。
        if (min === max) {
          const pad = Math.max(Math.abs(max) * 0.05, 0.1)
          min -= pad
          max += pad
        }
        const span = t1 - t0
        const x = (ms) => padL + (span > 0 ? ((ms - t0) / span) * innerW : innerW / 2)
        const y = (value) => padT + innerH - ((value - min) / (max - min)) * innerH
        const segments = []
        let current = []
        let peak = null
        rows.forEach((row) => {
          if (row.ms === null || row.value === null) {
            if (current.length) {
              segments.push(current)
              current = []
            }
            return
          }
          const point = [Number(x(row.ms).toFixed(2)), Number(y(row.value).toFixed(2))]
          current.push(point)
          if (!peak || row.value > peak.value) peak = { x: point[0], y: point[1], value: row.value }
        })
        if (current.length) segments.push(current)
        const ticks = [0, 1, 2, 3, 4].map((part) => ({ y: Number((padT + innerH * (1 - part / 4)).toFixed(2)), label: String(Number((min + ((max - min) * part) / 4).toFixed(3))) }))
        const stepN = Math.max(1, Math.ceil(known.length / 6))
        const timeLabels = known.filter((row, index) => index % stepN === 0).map((row) => ({ x: Number(x(row.ms).toFixed(2)), text: D().stamp(row.ms).slice(5) }))
        return { w: width, h: height, padL, padR, padT, padB, ticks, timeLabels, segments, peak }
      },
    },
    template: `<svg class="ds-chart" :viewBox="'0 0 ' + model.w + ' ' + model.h" role="img" :aria-label="label + '过程线'">
      <line v-for="(t, i) in model.ticks" :key="'grid' + i" class="ds-grid-line" :x1="model.padL" :x2="model.w - model.padR" :y1="t.y" :y2="t.y" />
      <text v-for="(t, i) in model.ticks" :key="'ty' + i" class="ds-axis-text" :x="model.padL - 8" :y="t.y + 4" text-anchor="end">{{ t.label }}</text>
      <text class="ds-axis-text" :x="model.padL - 8" :y="model.padT - 6" text-anchor="end">{{ unit }}</text>
      <polyline v-for="(segment, i) in model.segments" :key="'line' + i" class="hf-line" :points="segment.map(p => p.join(',')).join(' ')" />
      <circle v-if="model.peak" class="hf-peak" :cx="model.peak.x" :cy="model.peak.y" r="3.5"><title>最高值 {{ model.peak.value }} {{ unit }}</title></circle>
      <line class="ds-axis-line" :x1="model.padL" :x2="model.w - model.padR" :y1="model.h - model.padB" :y2="model.h - model.padB" />
      <text v-for="(l, i) in model.timeLabels" :key="'tx' + i" class="ds-axis-text" :x="l.x" :y="model.h - model.padB + 18" text-anchor="middle">{{ l.text }}</text>
    </svg>`,
  }

  const HistoricalFloodsPage = {
    name: 'HistoricalFloodsPage',
    components: {
      DatasetView: window.RainfallPageTools.DatasetView,
      ProcessLineChart,
      DispatchParamForm: window.DispatchParamForm,
    },
    data() {
      return {
        pageMeta: PAGE_META,
        statusOptions: STATUS_OPTIONS,
        sourceOptions: SOURCE_OPTIONS,
        itemMap: ITEM_MAP,
        itemOptions: ITEM_OPTIONS,
        qualityOptions: QUALITY_OPTIONS,
        responseSourceOptions: RESPONSE_SOURCE_OPTIONS,
        datumOptions: DATUM_OPTIONS,
        paramSourceOptions: PARAM_SOURCE_OPTIONS,
        refModeOptions: [
          { label: '平台资料引用', value: 'platform' },
          { label: '人工导入', value: 'manual' },
        ],
        refStatusMap: {
          available: { label: '可用', color: 'green' },
          missing: { label: '缺失', color: 'orange' },
          disabled: { label: '停用', color: 'gray' },
        },
        form: emptyForm(),
        searchExpanded: false,
        isMobile: typeof window !== 'undefined' ? window.innerWidth <= 768 : false,
        mockList: (window.MonitoringPrepStore
          ? window.MonitoringPrepStore.load(window.MonitoringPrepStore.KEYS[STORAGE_KEY], SEED)
          : D().clone(SEED)).map(prepareRecord),
        data: [],
        loading: false,
        pagination: { current: 1, pageSize: 10, total: 0 },
        selectedId: SEED[0] ? SEED[0].id : '',
        activeTab: 'dispatch',
        detailResponse: '',
        columns: [
          { title: '事件名', dataIndex: 'name', minWidth: 200, ellipsis: true, tooltip: true },
          { title: '起止时间', dataIndex: 'period', width: 300, slotName: 'period' },
          { title: '覆盖区域', dataIndex: 'region', width: 170, ellipsis: true, tooltip: true },
          { title: '降雨资料', dataIndex: 'rainfall', width: 100, align: 'center', slotName: 'rainfall' },
          { title: '工程参数', dataIndex: 'parameters', width: 130, align: 'center', slotName: 'parameters' },
          { title: '来源', dataIndex: 'source', width: 110 },
          { title: '状态', dataIndex: 'status', width: 90, slotName: 'status' },
          { title: '建档时间', dataIndex: 'createdAt', width: 150 },
          { title: '操作', dataIndex: 'operations', width: 110, fixed: 'right', slotName: 'operations' },
        ],
        refColumns: [
          { title: '引用对象', dataIndex: 'obj', minWidth: 240, ellipsis: true, tooltip: true },
          { title: '数据类别', dataIndex: 'kind', width: 150 },
          { title: '版本', dataIndex: 'version', width: 100 },
          { title: '可用状态', dataIndex: 'status', width: 110, slotName: 'refStatus' },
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
        editor: emptyEditor(),
        saving: false,
        // 响应编辑：逐条弹出，过程数据为时间点 + 数值。
        responseVisible: false,
        responseIndex: -1,
        responseDraft: null,
        // 降雨资料选择：只列出已保存完整区域降雨数据集的历史暴雨档案。
        rainPickerVisible: false,
        rainPickId: '',
        rainCandidates: [],
        // 可复用工程参数的录入与逐项核对。
        paramVisible: false,
        paramIndex: -1,
        paramDraft: null,
        paramSchemeId: '',
        checkVisible: false,
        checkRecord: null,
        refDrawerVisible: false,
        refEditor: emptyRefEditor(),
      }
    },
    computed: {
      // 依赖 isMobile（随 resize 更新）以触发重算：窄屏全宽，宽屏按当前窗口宽度。
      drawerWidth() {
        return this.isMobile ? '100%' : Math.min(1120, window.innerWidth - 80)
      },
      drawerTitle() {
        return this.drawerMode === 'create' ? '新增' + this.pageMeta.label + '档案' : '编辑' + this.pageMeta.label + '档案'
      },
      hasAdvancedFilters() {
        return !!String(this.form.keyword || '').trim()
      },
      selected() {
        return this.mockList.find((r) => r.id === this.selectedId) || null
      },
      responseStationOptions() {
        return responseStations().map((s) => ({ label: s.name + '（' + s.code + '）', value: s.code }))
      },
      projectOptions() {
        return DP().projects().map((p) => ({ label: p.name + '（' + DP().TYPE_LABEL[p.type] + '）', value: p.id }))
      },
      rainCandidate() {
        return this.rainCandidates.find((r) => r.id === this.rainPickId) || null
      },
      rainOptions() {
        return this.rainCandidates.map((r) => ({ label: r.code + ' ' + r.name + '（' + r.start + ' ~ ' + r.end + '）', value: r.id }))
      },
      paramModeOptions() {
        const type = this.paramDraft ? this.paramDraft.projectType : ''
        return type ? DP().modesFor(type).map((value) => ({ label: DP().MODE_LABEL[value], value })) : []
      },
      paramSchemeOptions() {
        const draft = this.paramDraft
        if (!draft || !draft.projectId) return []
        return DP().schemesFor(draft.projectType, draft.projectName).map((s) => ({ label: s.name + (s.isDefault ? '（默认）' : ''), value: s.id }))
      },
      // 核对所用的洪水时段：编辑抽屉打开时以当前表单为准，否则以已保存档案为准。
      checkItems() {
        if (!this.checkRecord) return []
        const period = this.drawerVisible ? [this.editor.start, this.editor.end] : [this.selected ? this.selected.start : '', this.selected ? this.selected.end : '']
        return this.parameterChecks(this.checkRecord, period[0], period[1])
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
      num(value, digits = 2) {
        return D().valid(value) ? Number(Number(value).toFixed(digits)) : '—'
      },
      statusLabel(status) {
        return STATUS_MAP[status] ? STATUS_MAP[status].label : status
      },
      statusColor(status) {
        return STATUS_MAP[status] ? STATUS_MAP[status].color : 'gray'
      },
      qualityLabel(quality) {
        return QUALITY_MAP[quality] ? QUALITY_MAP[quality].label : quality
      },
      qualityColor(quality) {
        return QUALITY_MAP[quality] ? QUALITY_MAP[quality].color : 'gray'
      },
      modeLabel(mode) {
        return DP().MODE_LABEL[mode] || mode
      },
      responseTitle(response) {
        return (response.stationName || '未选择测站') + ' · ' + ITEM_MAP[response.item].label
      },
      responseStats(response) {
        const rows = (response.points || []).filter((point) => D().valid(point.value))
        const reduce = (pick) => rows.reduce((best, point) => (best === null || pick(Number(point.value), Number(best.value)) ? point : best), null)
        const max = reduce((a, b) => a > b)
        const min = reduce((a, b) => a < b)
        return { count: rows.length, max: max ? max.value : null, maxTime: max ? max.time : '', min: min ? min.value : null, minTime: min ? min.time : '' }
      },
      // 降雨数据集的起止时刻：时段标签形如「起始—结束」，取首个时段起点与末个时段终点。
      rainRange(dataset) {
        const times = (dataset && dataset.times) || []
        if (!times.length) return { from: NaN, to: NaN, text: '—' }
        const last = String(times[times.length - 1]).split('—')
        const start = String(times[0]).split('—')[0].trim()
        const end = (last[1] || last[0]).trim()
        return { from: D().parseTime(start), to: D().parseTime(end), text: start + ' ~ ' + end }
      },
      // 降雨时段与洪水时段的关系：只作提示，不阻止保存；洪水时段未填时为待定。
      coverage(dataset, start, end) {
        const range = this.rainRange(dataset)
        const fs = D().parseTime(start)
        const fe = D().parseTime(end)
        if (!Number.isFinite(range.from)) return { label: '无时段', color: 'gray' }
        if (![range.to, fs, fe].every(Number.isFinite) || !(range.to > range.from)) return { label: '时段待定', color: 'gray' }
        if (range.from <= fs && range.to >= fe) return { label: '覆盖洪水时段', color: 'green' }
        if (range.from > fe || range.to < fs) return { label: '与洪水时段不重叠', color: 'red' }
        return { label: '部分覆盖洪水时段', color: 'orange' }
      },
      // 降雨数据集的可复用状态沿用数据集自身的就绪标识。
      rainReady(record) {
        return record.rainfall ? D().readiness({ dataset: record.rainfall.dataset }) : { state: 'none', label: '—', color: 'gray' }
      },
      paramSummary(record) {
        return DP().summary(record)
      },
      // 单条参数的核对结论：全部通过为可复用，否则列出待核对项数。
      paramTag(record, start, end) {
        const failed = this.parameterChecks(record, start, end).filter((item) => !item.ok).length
        return { ok: !failed, failed, label: failed ? failed + ' 项待核对' : '可复用', color: failed ? 'orange' : 'green' }
      },
      // 列表的可复用情况：工程参数逐项核对通过的才计为可复用。
      paramState(record) {
        const list = record.parameters || []
        if (!list.length) return { label: '—', color: 'gray' }
        const ok = list.filter((item) => this.parameterChecks(item, record.start, record.end).every((check) => check.ok)).length
        return { label: ok + '/' + list.length + ' 项可复用', color: ok === list.length ? 'green' : 'orange' }
      },
      // 逐项核对（按稳定工程标识）与调度预案共用同一套规则：工程、模式、设施映射、单位、适用时间、参数完整性。
      // 结果只用于提示可否复用。
      parameterChecks(record, start, end) {
        return DP().parameterChecks(record, start, end)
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
          const startDate = String(record.start || '').slice(0, 10)
          if (from && startDate < from) return false
          if (to && startDate > to) return false
          const keyword = String(form.keyword || '').trim()
          if (keyword && String(record.name).indexOf(keyword) === -1 && String(record.code).indexOf(keyword) === -1) return false
          return true
        })
      },
      fetchData(page, pageSize) {
        // 进入页面即出数，避免首屏先闪「暂无数据」再回填列表。
        this.loading = true
        const list = this.filterRows()
        const size = pageSize || this.pagination.pageSize
        const total = list.length
        const start = (page - 1) * size
        this.data = list.slice(start, start + size)
        this.pagination = { current: page, pageSize: size, total }
        this.loading = false
        if (!this.selected && list.length) this.selectRow(list[0])
        this.syncDetailTab()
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
        this.detailResponse = record.responses && record.responses[0] ? record.responses[0].id : ''
      },
      // 详情的响应页签随选中档案同步：选中键无匹配项时页签内容不显示。
      syncDetailTab() {
        const responses = (this.selected && this.selected.responses) || []
        if (!responses.some((r) => r.id === this.detailResponse)) this.detailResponse = responses[0] ? responses[0].id : ''
      },
      goDetail(record) {
        this.selectRow(record)
        this.activeTab = 'dispatch'
        const card = this.$refs.detailCard && this.$refs.detailCard.$el
        if (card && card.scrollIntoView) card.scrollIntoView({ behavior: 'smooth', block: 'start' })
      },
      openCreate() {
        this.drawerMode = 'create'
        this.editor = emptyEditor()
        this.drawerVisible = true
      },
      openEdit(record) {
        this.drawerMode = 'edit'
        this.editor = {
          name: record.name,
          source: record.source || '实测整编',
          status: record.status || 'checking',
          summary: record.summary === '—' ? '' : record.summary || '',
          start: record.start,
          end: record.end,
          region: record.region || '',
          responses: D().clone(record.responses || []),
          dispatchOps: D().clone(record.dispatchOps || []),
          impacts: D().clone(record.impacts || []),
          rainfall: record.rainfall ? D().clone(record.rainfall) : null,
          parameters: D().clone(record.parameters || []),
          _id: record.id,
        }
        this.drawerVisible = true
      },
      closeDrawer() {
        this.drawerVisible = false
      },
      setTime(field, value) {
        this.editor[field] = value ? D().stamp(value.getTime()) : ''
      },
      pickerDate(value) {
        return toDateObj(value)
      },
      /* ---------- 水位 / 流量响应 ---------- */
      openResponseEditor(index) {
        const current = index > -1 ? this.editor.responses[index] : null
        this.responseIndex = index
        this.responseDraft = {
          legacy: !!(current && current.legacy),
          object: current ? current.object || '' : this.editor.region,
          stationCode: current ? current.stationCode || '' : '',
          stationName: current ? current.stationName || '' : '',
          item: current ? current.item : 'level',
          datum: current ? current.datum || '' : '',
          source: current ? current.source : '实测整编',
          quality: current ? current.quality : 'checking',
          note: current ? current.note || '' : '',
          axis: { start: this.editor.start, end: this.editor.end, step: 1 },
          rows: current ? current.points.map((point) => ({ time: point.time, value: hasValue(point.value) ? point.value : null })) : [],
        }
        this.responseVisible = true
      },
      onResponseStation(value) {
        const station = responseStations().find((s) => s.code === value)
        const draft = this.responseDraft
        draft.stationName = station ? station.name : ''
        // 选定台账测站后按实测资料登记，不再沿用原有记录标记。
        draft.legacy = false
        if (station && !(station.devices || []).some((d) => d.type === draft.item)) {
          draft.item = (station.devices || []).some((d) => d.type === 'level') ? 'level' : 'flow'
        }
      },
      setResponseAxis(field, value) {
        this.responseDraft.axis[field] = value ? D().stamp(value.getTime()) : ''
      },
      buildResponseRows() {
        const axis = this.responseDraft.axis
        const times = pointAxis(axis.start, axis.end, axis.step)
        if (!times) return ArcoVue.Message.warning(axis.start && axis.end ? '起止时间须能被步长整除，且不超过 10000 个时间点' : '请先填写起止时间与步长')
        const apply = () => { this.responseDraft.rows = times.map((time) => ({ time, value: null })) }
        if (!rowsFilled(this.responseDraft.rows)) return apply()
        ArcoVue.Modal.confirm({ title: '按时段建立', content: '将清除已录入的过程数据，按起止时间与步长生成空白时间点。', okText: '确认', onOk: apply })
      },
      pickResponseFile() {
        if (this.$refs.responseFile) this.$refs.responseFile.click()
      },
      onResponseFile(event) {
        const file = event.target.files && event.target.files[0]
        event.target.value = ''
        if (!file) return
        const reader = new FileReader()
        reader.onload = () => {
          try {
            const rows = parseResponseCsv(reader.result)
            const apply = () => { this.responseDraft.rows = rows }
            if (!rowsFilled(this.responseDraft.rows)) return apply()
            ArcoVue.Modal.confirm({ title: '导入过程数据', content: '将替换已录入的 ' + this.responseDraft.rows.length + ' 行过程数据。', okText: '确认', onOk: apply })
          } catch (error) {
            ArcoVue.Message.warning(error.message)
          }
        }
        reader.readAsText(file, 'utf-8')
      },
      // 作为 a-modal 的 on-before-ok：校验不通过返回 false，弹窗保持打开、已填内容不丢失。
      saveResponse() {
        const draft = this.responseDraft
        if (!draft.stationCode && !draft.legacy) { ArcoVue.Message.warning('请选择测站'); return false }
        if (!String(draft.source || '').trim()) { ArcoVue.Message.warning('请选择来源'); return false }
        if (!draft.rows.length) { ArcoVue.Message.warning('请录入过程数据'); return false }
        const points = []
        let previous = -Infinity
        for (let index = 0; index < draft.rows.length; index += 1) {
          const row = draft.rows[index]
          const time = normalizeTime(row.time)
          const value = hasValue(row.value) ? Number(row.value) : null
          if (!time) { ArcoVue.Message.warning('第 ' + (index + 1) + ' 行时间格式应为 YYYY-MM-DD HH:mm'); return false }
          if (D().parseTime(time) <= previous) { ArcoVue.Message.warning('第 ' + (index + 1) + ' 行时间须晚于上一行，且不能重复'); return false }
          if (draft.item === 'flow' && value !== null && value < 0) { ArcoVue.Message.warning('第 ' + (index + 1) + ' 行流量不能为负数'); return false }
          previous = D().parseTime(time)
          points.push({ time, value })
        }
        if (this.editor.responses.some((r, i) => i !== this.responseIndex && r.stationCode && r.stationCode === draft.stationCode && r.item === draft.item)) {
          ArcoVue.Message.warning('该测站的' + ITEM_MAP[draft.item].label + '响应已存在')
          return false }
        const current = this.responseIndex > -1 ? this.editor.responses[this.responseIndex] : null
        const record = {
          id: current ? current.id : 'rs-' + Date.now(),
          legacy: draft.legacy && !draft.stationCode,
          object: String(draft.object || '').trim(),
          stationCode: draft.stationCode || '',
          stationName: draft.stationName || '',
          item: draft.item,
          unit: ITEM_MAP[draft.item].unit,
          datum: draft.item === 'level' ? draft.datum || '' : '',
          source: String(draft.source).trim(),
          quality: draft.quality,
          note: String(draft.note || '').trim(),
          points,
        }
        if (this.responseIndex > -1) this.editor.responses.splice(this.responseIndex, 1, record)
        else this.editor.responses.push(record)
        return true
      },
      removeResponse(index) {
        this.editor.responses.splice(index, 1)
      },
      /* ---------- 降雨资料（可选） ---------- */
      openRainPicker() {
        const storms = window.MonitoringPrepStore.load(window.MonitoringPrepStore.KEYS.historicalStorms, ForecastPreparationData.seeds.storms)
        this.rainCandidates = (Array.isArray(storms) ? storms : []).filter((r) => D().readiness(r).state === 'ready')
        this.rainPickId = this.rainCandidates.length === 1 ? this.rainCandidates[0].id : ''
        this.rainPickerVisible = true
      },
      // 复制为独立副本：记录来源档案与复制时间，之后源档案修改不影响本档案，也不建立业务关联。
      copyRainfall() {
        const candidate = this.rainCandidate
        if (!candidate) return
        this.editor.rainfall = {
          copiedFrom: { ownerType: 'historical', ownerId: candidate.id, code: candidate.code, name: candidate.name, start: candidate.start, end: candidate.end, updatedAt: candidate.updatedAt },
          capturedAt: stampNow(),
          dataset: Object.assign(D().clone(candidate.dataset), { ownerType: 'flood' }),
        }
        this.rainPickerVisible = false
        ArcoVue.Message.success('已复制为本档案的降雨数据集')
      },
      removeRainfall() {
        ArcoVue.Modal.confirm({ title: '移除降雨资料', content: '将移除本档案保存的降雨数据集副本，源档案不受影响。', okText: '确认', onOk: () => { this.editor.rainfall = null } })
      },
      /* ---------- 可复用工程参数 ---------- */
      openParamEditor(index) {
        this.paramIndex = index
        this.paramSchemeId = ''
        this.paramDraft = index > -1
          ? D().clone(this.editor.parameters[index])
          : { id: '', projectId: '', projectType: '', projectName: '', mode: '', params: {}, units: [], from: this.editor.start, to: this.editor.end, source: '调度运行记录', sourceRef: '', note: '' }
        this.paramVisible = true
      },
      setParamTime(field, value) {
        this.paramDraft[field] = value ? D().stamp(value.getTime()) : ''
      },
      onParamProject(value) {
        const draft = this.paramDraft
        const project = DP().projects().find((p) => p.id === value)
        this.paramSchemeId = ''
        draft.projectId = value || ''
        if (!project) {
          Object.assign(draft, { projectType: '', projectName: '', mode: '', params: {} })
          return
        }
        const modes = DP().modesFor(project.type)
        const mode = modes.indexOf(draft.mode) > -1 ? draft.mode : modes[0]
        Object.assign(draft, { projectType: project.type, projectName: project.name, mode, params: DP().emptyParams(project.type, mode, project.name) })
      },
      paramFacilityOptions() {
        return this.paramDraft && this.paramDraft.projectName ? DP().facilityOptions(this.paramDraft.projectName) : []
      },
      onParamScheme(value) {
        const scheme = DP().schemesFor(this.paramDraft.projectType, this.paramDraft.projectName).find((s) => s.id === value)
        if (!scheme) return
        // 带入只作为录入手起点：模式与参数复制为本档案的记录，之后与原方案互不影响。
        Object.assign(this.paramDraft, { mode: scheme.mode, params: D().clone(scheme.params), source: '单工程方案', sourceRef: scheme.name })
      },
      onParamMode(value) {
        this.paramSchemeId = ''
        this.paramDraft.params = DP().emptyParams(this.paramDraft.projectType, value, this.paramDraft.projectName)
      },
      // 作为 a-modal 的 on-before-ok：工程、模式、适用时间与来源必填；参数缺项只影响可否复用，不阻止保存。
      saveParam() {
        const draft = this.paramDraft
        if (!draft.projectId) { ArcoVue.Message.warning('请选择工程'); return false }
        if (!draft.mode) { ArcoVue.Message.warning('请选择调度模式'); return false }
        const from = D().parseTime(draft.from)
        const to = D().parseTime(draft.to)
        if (!Number.isFinite(from) || !Number.isFinite(to) || !(to > from)) { ArcoVue.Message.warning('请填写适用时间，结束须晚于开始'); return false }
        if (!String(draft.source || '').trim()) { ArcoVue.Message.warning('请选择来源'); return false }
        const record = Object.assign({}, draft, { id: draft.id || 'ep-' + Date.now(), units: (DP().PARAM_UNITS[draft.mode] || []).slice() })
        if (this.paramIndex > -1) this.editor.parameters.splice(this.paramIndex, 1, record)
        else this.editor.parameters.push(record)
        return true
      },
      removeParam(index) {
        this.editor.parameters.splice(index, 1)
      },
      openChecks(record) {
        this.checkRecord = D().clone(record)
        this.checkVisible = true
      },
      /* ---------- 资料引用与保存 ---------- */
      openRefEditor() {
        this.refEditor = emptyRefEditor()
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
      cleanRows(list, keys) {
        return (list || []).map((row) => {
          const next = {}
          keys.forEach((key) => { next[key] = String(row[key] || '').trim() })
          return next
        }).filter((row) => keys.some((key) => row[key]))
      },
      onSave() {
        const editor = this.editor
        const name = String(editor.name || '').trim()
        if (!name) return ArcoVue.Message.warning('请填写事件名')
        if (!editor.start || !editor.end) return ArcoVue.Message.warning('请选择发生起止时间')
        if (!(D().parseTime(editor.end) > D().parseTime(editor.start))) return ArcoVue.Message.warning('结束时间须晚于开始时间')
        const broken = editor.responses.find((r) => !r.points || !r.points.length)
        if (broken) return ArcoVue.Message.warning((broken.stationName || '未选择测站的响应') + '没有过程数据，请补充或移除')
        this.saving = true
        // 降雨资料与工程参数的缺项只影响该项能否复用，不阻止保存已有洪水档案。
        setTimeout(() => {
          const createdAt = (this.mockList.find((record) => record.id === editor._id) || {}).createdAt || stampNow()
          const change = {
            type: 'flood',
            name,
            source: editor.source,
            status: editor.status,
            summary: String(editor.summary || '').trim() || '—',
            start: editor.start,
            end: editor.end,
            region: String(editor.region || '').trim(),
            createdAt,
            updatedAt: stampNow(),
            responses: D().clone(editor.responses),
            dispatchOps: this.cleanRows(editor.dispatchOps, ['time', 'project', 'action', 'detail']),
            impacts: this.cleanRows(editor.impacts, ['object', 'impact', 'detail']),
            rainfall: editor.rainfall ? D().clone(editor.rainfall) : null,
            parameters: D().clone(editor.parameters),
          }
          if (this.drawerMode === 'create') {
            const record = Object.assign({ id: String(Date.now()), code: 'HF-' + String(Date.now()).slice(-6), stats: [], refs: [], attachments: [] }, change)
            this.mockList.unshift(record)
            this.selectedId = record.id
            ArcoVue.Message.success(this.pageMeta.label + '档案已新增')
          } else {
            const target = this.mockList.find((record) => record.id === editor._id)
            if (target) Object.assign(target, change)
            ArcoVue.Message.success(this.pageMeta.label + '档案已保存')
          }
          this.persist()
          this.saving = false
          this.drawerVisible = false
          this.activeTab = 'dispatch'
          this.fetchData(1, this.pagination.pageSize)
        }, 220)
      },
    },
    template: `
      <div class="list-search-table-page he-page hf-page">
        <a-card class="general-card pro-page-card">
          <a-row class="pro-search-panel">
            <a-col :flex="isMobile ? '100%' : 1">
              <a-form class="pro-search-form" :class="{ 'is-collapsed': !searchExpanded }" :model="form" :layout="isMobile ? 'vertical' : 'horizontal'" :label-col-props="isMobile ? undefined : { flex: '6em' }" :wrapper-col-props="isMobile ? undefined : { flex: 1 }" label-align="left">
                <a-row :gutter="16">
                  <a-col :xs="24" :sm="isMobile ? 24 : 12" :md="8"><a-form-item field="source" label="来源"><a-select v-model="form.source" :options="sourceOptions" placeholder="全部" allow-clear /></a-form-item></a-col>
                  <a-col :xs="24" :sm="isMobile ? 24 : 12" :md="8"><a-form-item field="range" label="发生时间"><a-range-picker v-model="form.range" class="pro-field-block" /></a-form-item></a-col>
                  <a-col v-show="searchExpanded" :xs="24" :sm="isMobile ? 24 : 12" :md="8"><a-form-item field="keyword" label="关键词"><a-input v-model="form.keyword" placeholder="事件名 / 编码" allow-clear @press-enter="onSearch" /></a-form-item></a-col>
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
              <a-button type="primary" @click="openCreate"><template #icon><icon-plus /></template>新增{{ pageMeta.label }}档案</a-button>
              <a-tooltip content="刷新"><a-button class="pro-toolbar-icon-btn" @click="onRefreshTable"><template #icon><icon-refresh /></template></a-button></a-tooltip>
            </div>
          </div>
          <a-table :columns="columns" :data="data" :loading="loading" :bordered="false" :pagination="false" :scroll="{ x: 1360 }" :row-class="rowClass" row-key="id" @row-click="goDetail">
            <template #period="{ record }"><div class="he-period"><span>{{ record.start }}</span><span>{{ record.end }}</span></div></template>
            <template #rainfall="{ record }"><a-tag v-if="record.rainfall" :color="rainReady(record).color" size="small">{{ rainReady(record).label }}</a-tag><span v-else>—</span></template>
            <template #parameters="{ record }"><a-tag v-if="record.parameters && record.parameters.length" :color="paramState(record).color" size="small">{{ paramState(record).label }}</a-tag><span v-else>—</span></template>
            <template #status="{ record }"><a-tag :color="statusColor(record.status)" size="small">{{ statusLabel(record.status) }}</a-tag></template>
            <template #operations="{ record }">
              <a-space class="pro-table-ops" :size="4">
                <a-button type="text" size="small" @click.stop="goDetail(record)"><template #icon><icon-eye /></template>查看</a-button>
                <a-button type="text" size="small" @click.stop="openEdit(record)"><template #icon><icon-edit /></template>编辑</a-button>
              </a-space>
            </template>
          </a-table>
          <div class="pro-table-footer">
            <a-pagination v-model:current="pagination.current" :total="pagination.total" :page-size="pagination.pageSize" show-total show-page-size @change="onPageChange" @page-size-change="onPageSizeChange" />
          </div>
        </a-card>

        <a-card v-if="selected" ref="detailCard" class="general-card he-detail-card">
          <div class="he-detail-head">
            <div class="he-detail-head-main">
              <h2 class="he-detail-title">{{ selected.name }}</h2>
              <div class="he-tags">
                <span class="he-code">{{ selected.code }}</span>
                <a-tag :color="statusColor(selected.status)" size="small">{{ statusLabel(selected.status) }}</a-tag>
                <a-tag color="gray" size="small">{{ selected.source }}</a-tag>
              </div>
            </div>
            <a-button @click="openEdit(selected)">编辑档案</a-button>
          </div>

          <section class="he-section">
            <h3 class="he-section-title">建档信息</h3>
            <div class="pro-detail">
              <div class="pro-detail-grid">
                <div class="pro-detail-field"><div class="pro-detail-label">档案编码</div><div class="pro-detail-value">{{ selected.code }}</div></div>
                <div class="pro-detail-field"><div class="pro-detail-label">发生起止时间</div><div class="pro-detail-value">{{ selected.start }} ~ {{ selected.end }}</div></div>
                <div class="pro-detail-field"><div class="pro-detail-label">覆盖区域</div><div class="pro-detail-value">{{ selected.region || '—' }}</div></div>
                <div class="pro-detail-field"><div class="pro-detail-label">建档时间</div><div class="pro-detail-value">{{ selected.createdAt || '—' }}</div></div>
                <div class="pro-detail-field"><div class="pro-detail-label">最近修改</div><div class="pro-detail-value">{{ selected.updatedAt || '—' }}</div></div>
                <div class="pro-detail-field"><div class="pro-detail-label">档案来源</div><div class="pro-detail-value">{{ selected.source }}</div></div>
                <div class="pro-detail-field"><div class="pro-detail-label">档案状态</div><div class="pro-detail-value">{{ statusLabel(selected.status) }}</div></div>
                <div class="pro-detail-field pro-detail-field--full"><div class="pro-detail-label">摘要</div><div class="pro-detail-value pro-detail-value--multiline">{{ selected.summary }}</div></div>
              </div>
            </div>
          </section>

          <!-- 水位 / 流量响应：逐条展示对象、测站、测项、单位、高程基准、来源与质量 -->
          <section class="he-section">
            <div class="he-section-head">
              <h3 class="he-section-title">水位 / 流量响应</h3>
              <span v-if="selected.responses.length" class="he-section-meta">{{ selected.responses.length }} 条</span>
            </div>
            <a-tabs v-if="selected.responses.length" v-model:active-key="detailResponse" type="rounded" size="small" class="ds-region-tabs">
              <a-tab-pane v-for="response in selected.responses" :key="response.id" :title="responseTitle(response)">
                <div class="hf-response-meta">
                  <span>对象 <strong>{{ response.object || '—' }}</strong></span>
                  <span>测站 {{ response.stationName || '未注明' }}<template v-if="response.stationCode">（{{ response.stationCode }}）</template></span>
                  <span>单位 {{ response.unit }}</span>
                  <span v-if="response.item === 'level'">高程基准 <strong :class="{ 'hf-missing': !response.datum }">{{ response.datum || '未注明' }}</strong></span>
                  <span>来源 {{ response.source }}</span>
                  <a-tag :color="qualityColor(response.quality)" size="small">{{ qualityLabel(response.quality) }}</a-tag>
                  <a-tag v-if="response.legacy" color="gray" size="small">原有记录</a-tag>
                </div>
                <div class="ds-process-grid">
                  <div class="ds-chart-wrap"><process-line-chart :points="response.points" :unit="response.unit" :label="itemMap[response.item].label" /></div>
                  <div class="ds-process-scroll ds-result-table">
                    <table class="ds-input-table">
                      <thead><tr><th>时间</th><th>{{ itemMap[response.item].label }}（{{ response.unit }}）</th></tr></thead>
                      <tbody>
                        <tr v-for="(point, i) in response.points" :key="response.id + '-' + i"><td>{{ point.time }}</td><td>{{ num(point.value, 3) }}</td></tr>
                      </tbody>
                    </table>
                  </div>
                </div>
                <div class="ds-region-metrics">
                  <span>最高值 <strong>{{ num(responseStats(response).max, 3) }}</strong> {{ response.unit }}<template v-if="responseStats(response).maxTime">（{{ responseStats(response).maxTime }}）</template></span>
                  <span>最低值 <strong>{{ num(responseStats(response).min, 3) }}</strong> {{ response.unit }}</span>
                  <span>有效时间点 <strong>{{ responseStats(response).count }}</strong> / {{ response.points.length }}</span>
                </div>
              </a-tab-pane>
            </a-tabs>
            <div v-else class="he-empty"><a-empty description="暂无水位 / 流量响应" /></div>
          </section>

          <section class="he-section">
            <h3 class="he-section-title">档案内容</h3>
            <a-tabs v-model:active-key="activeTab" type="rounded" class="he-tabs">
              <a-tab-pane key="dispatch" title="实际调度">
                <a-table v-if="selected.dispatchOps && selected.dispatchOps.length" :columns="dispatchColumns" :data="selected.dispatchOps" :pagination="false" :bordered="false" :scroll="{ x: 780 }" row-key="time" size="small" />
                <div v-else class="he-empty"><a-empty description="暂无实际调度记录" /></div>
              </a-tab-pane>
              <a-tab-pane key="impacts" title="影响">
                <a-table v-if="selected.impacts && selected.impacts.length" :columns="impactColumns" :data="selected.impacts" :pagination="false" :bordered="false" :scroll="{ x: 620 }" row-key="object" size="small" />
                <div v-else class="he-empty"><a-empty description="暂无影响记录" /></div>
              </a-tab-pane>
              <a-tab-pane key="refs" title="时序数据引用">
                <div class="he-tab-toolbar"><a-button size="small" @click="openRefEditor"><template #icon><icon-plus /></template>新增引用</a-button></div>
                <a-table v-if="selected.refs && selected.refs.length" :columns="refColumns" :data="selected.refs" :pagination="false" :bordered="false" :scroll="{ x: 640 }" row-key="obj">
                  <template #refStatus="{ record }"><a-tag :color="refStatusMap[record.status] ? refStatusMap[record.status].color : 'gray'" size="small">{{ refStatusMap[record.status] ? refStatusMap[record.status].label : record.status }}</a-tag></template>
                </a-table>
                <div v-else class="he-empty"><a-empty description="暂无时序数据引用" /></div>
              </a-tab-pane>
              <a-tab-pane key="stats" title="特征统计">
                <div v-if="selected.stats && selected.stats.length" class="he-stat-grid">
                  <div v-for="item in selected.stats" :key="item.label" class="he-stat"><div class="he-stat-label">{{ item.label }}</div><div class="he-stat-value">{{ item.value }}<span class="he-stat-unit">{{ item.unit }}</span></div></div>
                </div>
                <div v-else class="he-empty"><a-empty description="暂无特征统计" /></div>
              </a-tab-pane>
              <a-tab-pane key="attachments" title="附件列表">
                <div v-if="selected.attachments && selected.attachments.length" class="he-attach-list">
                  <div v-for="file in selected.attachments" :key="file.name" class="he-attach-item">
                    <div class="he-attach-main"><span class="he-attach-icon">{{ file.ext.toUpperCase() }}</span><div class="he-attach-text"><span class="he-attach-name">{{ file.name }}</span><span class="he-attach-meta">{{ file.size }} · {{ file.time }}</span></div></div>
                    <a-button type="text" size="small">下载</a-button>
                  </div>
                </div>
                <div v-else class="he-empty"><a-empty description="暂无附件" /></div>
              </a-tab-pane>
            </a-tabs>
          </section>

          <!-- 确有降雨资料时才展示：来源档案、复制时间、覆盖关系、逐区过程、场次汇总与采用规则 -->
          <section v-if="selected.rainfall" class="he-section">
            <div class="he-section-head">
              <h3 class="he-section-title">降雨资料</h3>
              <span class="he-section-meta"><a-tag :color="rainReady(selected).color" size="small">{{ rainReady(selected).label }}</a-tag></span>
            </div>
            <div class="hf-rain-meta">
              <span>来源档案 <strong>{{ selected.rainfall.copiedFrom.code }} {{ selected.rainfall.copiedFrom.name }}</strong></span>
              <span>复制时间 {{ selected.rainfall.capturedAt }}</span>
              <a-tag :color="coverage(selected.rainfall.dataset, selected.start, selected.end).color" size="small">{{ coverage(selected.rainfall.dataset, selected.start, selected.end).label }}</a-tag>
            </div>
            <dataset-view :dataset="selected.rainfall.dataset" />
          </section>

          <section class="he-section">
            <h3 class="he-section-title">可复用工程参数</h3>
            <div v-if="selected.parameters.length" class="ds-process-scroll">
              <table class="ds-input-table hf-fit-table">
                <thead><tr><th>工程</th><th>调度模式</th><th>参数摘要</th><th>适用时间</th><th>来源</th><th>核对结果</th><th>操作</th></tr></thead>
                <tbody>
                  <tr v-for="record in selected.parameters" :key="record.id">
                    <td class="hf-nowrap">{{ record.projectName }}</td>
                    <td class="hf-nowrap">{{ modeLabel(record.mode) }}</td>
                    <td>{{ paramSummary(record) }}</td>
                    <td class="hf-time">{{ record.from }}<br />~ {{ record.to }}</td>
                    <td>{{ record.source }}<template v-if="record.sourceRef"> · {{ record.sourceRef }}</template></td>
                    <td class="hf-nowrap"><a-tag :color="paramTag(record, selected.start, selected.end).color" size="small">{{ paramTag(record, selected.start, selected.end).label }}</a-tag></td>
                    <td class="hf-nowrap hf-ops"><a-link size="small" @click="openChecks(record)">核对</a-link></td>
                  </tr>
                </tbody>
              </table>
            </div>
            <div v-else class="he-empty"><a-empty description="暂无可复用工程参数" /></div>
          </section>
        </a-card>
        <a-card v-else class="general-card he-detail-card"><div class="he-empty"><a-empty :description="'请在上方列表中选择一条' + pageMeta.label + '档案'" /></div></a-card>

        <a-drawer v-if="drawerVisible" :visible="true" :width="drawerWidth" :title="drawerTitle" unmount-on-close @cancel="closeDrawer">
          <a-form :model="editor" layout="vertical">
            <a-row :gutter="16">
              <a-col :xs="24" :sm="12"><a-form-item label="事件名" required asterisk-position="end"><a-input v-model="editor.name" placeholder="如 2022·9·14 姚江洪水" allow-clear /></a-form-item></a-col>
              <a-col :xs="24" :sm="12"><a-form-item label="档案来源" required asterisk-position="end"><a-select v-model="editor.source" :options="sourceOptions" /></a-form-item></a-col>
              <a-col :xs="24" :sm="12"><a-form-item label="发生开始时间" required asterisk-position="end"><a-date-picker class="pro-field-block" :model-value="pickerDate(editor.start)" show-time format="YYYY-MM-DD HH:mm" @change="v => setTime('start', v)" /></a-form-item></a-col>
              <a-col :xs="24" :sm="12"><a-form-item label="发生结束时间" required asterisk-position="end"><a-date-picker class="pro-field-block" :model-value="pickerDate(editor.end)" show-time format="YYYY-MM-DD HH:mm" @change="v => setTime('end', v)" /></a-form-item></a-col>
              <a-col :xs="24" :sm="12"><a-form-item label="覆盖区域"><a-input v-model="editor.region" placeholder="如 姚江干流（丈亭—蜀山闸）" allow-clear /></a-form-item></a-col>
              <a-col :xs="24" :sm="12"><a-form-item label="档案状态"><a-select v-model="editor.status" :options="statusOptions" /></a-form-item></a-col>
              <a-col :span="24"><a-form-item label="摘要"><a-textarea v-model="editor.summary" :auto-size="{ minRows: 3, maxRows: 5 }" placeholder="过程概况 / 主要特征" /></a-form-item></a-col>
              <a-col :span="24"><a-form-item label="建档时间"><span class="he-readonly">{{ editor._id ? '沿用原建档时间，修改时更新最近修改时间' : '保存时记录' }}</span></a-form-item></a-col>
            </a-row>

            <div class="ds-sub-head">
              <span class="ds-sub-title">水位 / 流量响应</span>
              <a-button size="small" @click="openResponseEditor(-1)"><template #icon><icon-plus /></template>添加响应</a-button>
            </div>
            <div v-if="editor.responses.length" class="ds-process-scroll">
              <table class="ds-input-table hf-fit-table">
                <thead><tr><th>测站</th><th>对象</th><th>测项</th><th>单位</th><th>高程基准</th><th>来源</th><th>质量</th><th>时间点</th><th>操作</th></tr></thead>
                <tbody>
                  <tr v-for="(response, i) in editor.responses" :key="response.id">
                    <td class="hf-nowrap">{{ response.stationName || '未选择' }}<template v-if="response.stationCode"><br />{{ response.stationCode }}</template></td>
                    <td>{{ response.object || '—' }}</td>
                    <td class="hf-nowrap">{{ itemMap[response.item].label }}</td>
                    <td class="hf-nowrap">{{ response.unit }}</td>
                    <td><template v-if="response.item === 'level'">{{ response.datum || '未注明' }}</template><template v-else>—</template></td>
                    <td class="hf-nowrap">{{ response.source }}</td>
                    <td class="hf-nowrap">{{ qualityLabel(response.quality) }}</td>
                    <td class="hf-nowrap">{{ response.points.length }}</td>
                    <td class="hf-nowrap hf-ops"><a-link size="small" @click="openResponseEditor(i)">编辑</a-link><a-link size="small" status="danger" @click="removeResponse(i)">移除</a-link></td>
                  </tr>
                </tbody>
              </table>
            </div>
            <a-empty v-else description="暂无水位 / 流量响应" />

            <div class="ds-sub-head">
              <span class="ds-sub-title">实际调度记录</span>
              <a-button size="small" @click="editor.dispatchOps.push({ time: '', project: '', action: '', detail: '' })">添加</a-button>
            </div>
            <div v-if="editor.dispatchOps.length" class="ds-process-scroll">
              <table class="ds-input-table hf-edit-table">
                <thead><tr><th>时间</th><th>工程</th><th>操作</th><th class="hf-col-wide">说明</th><th></th></tr></thead>
                <tbody>
                  <tr v-for="(row, i) in editor.dispatchOps" :key="i">
                    <td><a-input v-model="row.time" size="small" placeholder="YYYY-MM-DD HH:mm" :aria-label="'第 ' + (i + 1) + ' 条调度时间'" /></td>
                    <td><a-input v-model="row.project" size="small" :aria-label="'第 ' + (i + 1) + ' 条调度工程'" /></td>
                    <td><a-input v-model="row.action" size="small" :aria-label="'第 ' + (i + 1) + ' 条调度操作'" /></td>
                    <td class="hf-col-wide"><a-input v-model="row.detail" size="small" :aria-label="'第 ' + (i + 1) + ' 条调度说明'" /></td>
                    <td><a-button type="text" status="danger" size="small" @click="editor.dispatchOps.splice(i, 1)">删除</a-button></td>
                  </tr>
                </tbody>
              </table>
            </div>
            <a-empty v-else description="暂无实际调度记录" />

            <div class="ds-sub-head">
              <span class="ds-sub-title">影响记录</span>
              <a-button size="small" @click="editor.impacts.push({ object: '', impact: '', detail: '' })">添加</a-button>
            </div>
            <div v-if="editor.impacts.length" class="ds-process-scroll">
              <table class="ds-input-table hf-edit-table">
                <thead><tr><th>影响对象</th><th>影响</th><th class="hf-col-wide">说明</th><th></th></tr></thead>
                <tbody>
                  <tr v-for="(row, i) in editor.impacts" :key="i">
                    <td><a-input v-model="row.object" size="small" :aria-label="'第 ' + (i + 1) + ' 条影响对象'" /></td>
                    <td><a-input v-model="row.impact" size="small" :aria-label="'第 ' + (i + 1) + ' 条影响'" /></td>
                    <td class="hf-col-wide"><a-input v-model="row.detail" size="small" :aria-label="'第 ' + (i + 1) + ' 条影响说明'" /></td>
                    <td><a-button type="text" status="danger" size="small" @click="editor.impacts.splice(i, 1)">删除</a-button></td>
                  </tr>
                </tbody>
              </table>
            </div>
            <a-empty v-else description="暂无影响记录" />

            <div class="ds-sub-head">
              <span class="ds-sub-title">降雨资料</span>
              <a-space v-if="editor.rainfall"><a-button size="small" @click="openRainPicker">更换</a-button><a-button size="small" status="danger" @click="removeRainfall">移除</a-button></a-space>
              <a-button v-else size="small" @click="openRainPicker">选择降雨资料</a-button>
            </div>
            <template v-if="editor.rainfall">
              <div class="hf-rain-meta">
                <span>来源档案 <strong>{{ editor.rainfall.copiedFrom.code }} {{ editor.rainfall.copiedFrom.name }}</strong></span>
                <span>复制时间 {{ editor.rainfall.capturedAt }}</span>
                <a-tag :color="coverage(editor.rainfall.dataset, editor.start, editor.end).color" size="small">{{ coverage(editor.rainfall.dataset, editor.start, editor.end).label }}</a-tag>
              </div>
              <dataset-view :dataset="editor.rainfall.dataset" />
            </template>
            <a-empty v-else description="未保存降雨资料" />

            <div class="ds-sub-head">
              <span class="ds-sub-title">可复用工程参数</span>
              <a-button size="small" @click="openParamEditor(-1)"><template #icon><icon-plus /></template>添加参数</a-button>
            </div>
            <div v-if="editor.parameters.length" class="ds-process-scroll">
              <table class="ds-input-table hf-fit-table">
                <thead><tr><th>工程</th><th>调度模式</th><th>参数摘要</th><th>适用时间</th><th>来源</th><th>核对结果</th><th>操作</th></tr></thead>
                <tbody>
                  <tr v-for="(record, i) in editor.parameters" :key="record.id">
                    <td class="hf-nowrap">{{ record.projectName }}</td>
                    <td class="hf-nowrap">{{ modeLabel(record.mode) }}</td>
                    <td>{{ paramSummary(record) }}</td>
                    <td class="hf-time">{{ record.from }}<br />~ {{ record.to }}</td>
                    <td>{{ record.source }}<template v-if="record.sourceRef"> · {{ record.sourceRef }}</template></td>
                    <td class="hf-nowrap"><a-tag :color="paramTag(record, editor.start, editor.end).color" size="small">{{ paramTag(record, editor.start, editor.end).label }}</a-tag></td>
                    <td class="hf-nowrap hf-ops"><a-link size="small" @click="openParamEditor(i)">编辑</a-link><a-link size="small" @click="openChecks(record)">核对</a-link><a-link size="small" status="danger" @click="removeParam(i)">移除</a-link></td>
                  </tr>
                </tbody>
              </table>
            </div>
            <a-empty v-else description="暂无可复用工程参数" />
          </a-form>
          <template #footer>
            <a-button @click="closeDrawer">取消</a-button>
            <a-button type="primary" :loading="saving" @click="onSave">保存</a-button>
          </template>
        </a-drawer>

        <a-modal v-model:visible="responseVisible" :title="responseIndex > -1 ? '编辑响应' : '添加水位 / 流量响应'" :width="760" unmount-on-close :on-before-ok="saveResponse" @cancel="responseVisible = false">
          <a-form v-if="responseDraft" :model="responseDraft" layout="vertical">
            <a-row :gutter="16">
              <a-col :xs="24" :sm="12"><a-form-item label="测站" required asterisk-position="end"><a-select v-model="responseDraft.stationCode" :options="responseStationOptions" placeholder="选择水位站 / 流量站" allow-search allow-clear @change="onResponseStation" /></a-form-item></a-col>
              <a-col :xs="24" :sm="12"><a-form-item label="所属对象"><a-input v-model="responseDraft.object" placeholder="如 四明湖水库 / 姚江干流" allow-clear /></a-form-item></a-col>
              <a-col :xs="24" :sm="12"><a-form-item label="测项" required><a-radio-group v-model="responseDraft.item"><a-radio v-for="opt in itemOptions" :key="opt.value" :value="opt.value">{{ opt.label }}</a-radio></a-radio-group></a-form-item></a-col>
              <a-col v-if="responseDraft.item === 'level'" :xs="24" :sm="12"><a-form-item label="高程基准"><a-select v-model="responseDraft.datum" :options="datumOptions" placeholder="选择高程基准" allow-clear /></a-form-item></a-col>
              <a-col :xs="24" :sm="12"><a-form-item label="来源" required asterisk-position="end"><a-select v-model="responseDraft.source" :options="responseSourceOptions" /></a-form-item></a-col>
              <a-col :xs="24" :sm="12"><a-form-item label="质量"><a-select v-model="responseDraft.quality" :options="qualityOptions" /></a-form-item></a-col>
              <a-col :span="24"><a-form-item label="说明"><a-input v-model="responseDraft.note" placeholder="资料依据 / 处理说明" allow-clear /></a-form-item></a-col>
            </a-row>
            <div class="ds-sub-head">
              <span class="ds-sub-title">过程数据</span>
              <a-space>
                <a-button size="small" @click="buildResponseRows">按时段建立</a-button>
                <a-button size="small" @click="pickResponseFile">导入 CSV</a-button>
                <a-button size="small" @click="responseDraft.rows.push({ time: '', value: null })">添加一行</a-button>
              </a-space>
            </div>
            <a-row :gutter="16" class="hf-axis">
              <a-col :xs="24" :sm="8"><a-form-item label="开始时间"><a-date-picker class="pro-field-block" :model-value="pickerDate(responseDraft.axis.start)" show-time format="YYYY-MM-DD HH:mm" @change="v => setResponseAxis('start', v)" /></a-form-item></a-col>
              <a-col :xs="24" :sm="8"><a-form-item label="结束时间"><a-date-picker class="pro-field-block" :model-value="pickerDate(responseDraft.axis.end)" show-time format="YYYY-MM-DD HH:mm" @change="v => setResponseAxis('end', v)" /></a-form-item></a-col>
              <a-col :xs="24" :sm="8"><a-form-item label="时间步长（小时）"><a-input-number v-model="responseDraft.axis.step" :min="0.25" :step="1" :precision="2" style="width: 100%" /></a-form-item></a-col>
            </a-row>
            <input ref="responseFile" type="file" accept=".csv,.txt" hidden @change="onResponseFile" />
            <div v-if="responseDraft.rows.length" class="ds-process-scroll">
              <table class="ds-input-table">
                <thead><tr><th>时间</th><th>{{ itemMap[responseDraft.item].label }}（{{ itemMap[responseDraft.item].unit }}）</th><th>操作</th></tr></thead>
                <tbody>
                  <tr v-for="(row, i) in responseDraft.rows" :key="i">
                    <td><a-input v-model="row.time" size="small" placeholder="YYYY-MM-DD HH:mm" :aria-label="'第 ' + (i + 1) + ' 行时间'" /></td>
                    <td><a-input-number v-model="row.value" :min="responseDraft.item === 'flow' ? 0 : undefined" :precision="3" size="small" class="ds-cell-input" :aria-label="'第 ' + (i + 1) + ' 行数值'" /></td>
                    <td><a-button type="text" status="danger" size="small" @click="responseDraft.rows.splice(i, 1)">删除</a-button></td>
                  </tr>
                </tbody>
              </table>
            </div>
            <a-empty v-else description="尚未录入过程数据" />
          </a-form>
        </a-modal>

        <a-modal v-model:visible="rainPickerVisible" title="选择降雨资料" :width="900" unmount-on-close :ok-button-props="{ disabled: !rainCandidate }" @ok="copyRainfall" @cancel="rainPickerVisible = false">
          <a-form layout="vertical">
            <a-form-item label="历史暴雨档案">
              <a-select v-if="rainCandidates.length" v-model="rainPickId" :options="rainOptions" placeholder="选择已保存完整区域降雨数据集的档案" allow-search />
              <span v-else class="he-readonly">暂无可复用的历史暴雨降雨数据集</span>
            </a-form-item>
          </a-form>
          <template v-if="rainCandidate">
            <div class="hf-rain-meta">
              <span>降雨时段 {{ rainRange(rainCandidate.dataset).text }}</span>
              <a-tag :color="coverage(rainCandidate.dataset, editor.start, editor.end).color" size="small">{{ coverage(rainCandidate.dataset, editor.start, editor.end).label }}</a-tag>
            </div>
            <dataset-view :dataset="rainCandidate.dataset" />
          </template>
        </a-modal>

        <a-modal v-model:visible="paramVisible" :title="paramIndex > -1 ? '编辑工程参数' : '添加工程参数'" :width="760" unmount-on-close :on-before-ok="saveParam" @cancel="paramVisible = false">
          <a-form v-if="paramDraft" :model="paramDraft" layout="vertical">
            <a-row :gutter="16">
              <a-col :xs="24" :sm="12"><a-form-item label="工程" required asterisk-position="end"><a-select :model-value="paramDraft.projectId" :options="projectOptions" placeholder="选择工程" allow-search allow-clear @change="onParamProject" /></a-form-item></a-col>
              <a-col :xs="24" :sm="12"><a-form-item label="调度模式" required asterisk-position="end"><a-select v-model="paramDraft.mode" :options="paramModeOptions" placeholder="先选择工程" @change="onParamMode" /></a-form-item></a-col>
              <a-col :xs="24" :sm="12"><a-form-item label="带入单工程方案"><a-select v-model="paramSchemeId" :options="paramSchemeOptions" placeholder="可选，带入后可修改" allow-clear @change="onParamScheme" /></a-form-item></a-col>
              <a-col :xs="24" :sm="12"><a-form-item label="来源" required asterisk-position="end"><a-select v-model="paramDraft.source" :options="paramSourceOptions" /></a-form-item></a-col>
              <a-col :xs="24" :sm="12"><a-form-item label="适用开始时间" required asterisk-position="end"><a-date-picker class="pro-field-block" :model-value="pickerDate(paramDraft.from)" show-time format="YYYY-MM-DD HH:mm" @change="v => setParamTime('from', v)" /></a-form-item></a-col>
              <a-col :xs="24" :sm="12"><a-form-item label="适用结束时间" required asterisk-position="end"><a-date-picker class="pro-field-block" :model-value="pickerDate(paramDraft.to)" show-time format="YYYY-MM-DD HH:mm" @change="v => setParamTime('to', v)" /></a-form-item></a-col>
              <a-col :xs="24" :sm="12"><a-form-item label="资料依据"><a-input v-model="paramDraft.sourceRef" placeholder="如 方案名称 / 调度记录文件" allow-clear /></a-form-item></a-col>
              <a-col :xs="24" :sm="12"><a-form-item label="说明"><a-input v-model="paramDraft.note" allow-clear /></a-form-item></a-col>
            </a-row>
            <dispatch-param-form v-if="paramDraft.projectId && paramDraft.mode" :scheme="paramDraft" :facility-options="paramFacilityOptions()" />
          </a-form>
        </a-modal>

        <a-modal v-model:visible="checkVisible" title="工程参数逐项核对" :width="760" :footer="false" unmount-on-close @cancel="checkVisible = false">
          <template v-if="checkRecord">
            <div class="hf-rain-meta">
              <span>工程 <strong>{{ checkRecord.projectName }}</strong></span>
              <span>调度模式 {{ modeLabel(checkRecord.mode) }}</span>
              <span>适用时间 {{ checkRecord.from }} ~ {{ checkRecord.to }}</span>
            </div>
            <div class="hf-checks">
              <div v-for="item in checkItems" :key="item.key" class="hf-check">
                <icon-check-circle v-if="item.ok" class="hf-check-icon is-ok" />
                <icon-exclamation-circle v-else class="hf-check-icon is-bad" />
                <span class="hf-check-label">{{ item.label }}</span>
                <span class="hf-check-text">{{ item.ok ? item.passText : item.reason }}</span>
              </div>
            </div>
            <dispatch-param-form :scheme="checkRecord" readonly />
          </template>
        </a-modal>

        <a-drawer v-if="refDrawerVisible" :visible="true" :width="isMobile ? '100%' : 480" title="新增资料引用" unmount-on-close @cancel="closeRefEditor">
          <a-form :model="refEditor" layout="vertical">
            <a-form-item label="引用方式"><a-select v-model="refEditor.mode" :options="refModeOptions" /></a-form-item>
            <a-form-item label="引用对象" required asterisk-position="end"><a-input v-model="refEditor.obj" placeholder="如 蜀山闸上水位站（607102）" allow-clear /></a-form-item>
            <a-form-item label="数据类别"><a-input v-model="refEditor.kind" placeholder="如 逐时水位 / 逐时流量" allow-clear /></a-form-item>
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
    pageComponent: HistoricalFloodsPage,
  })
})()
