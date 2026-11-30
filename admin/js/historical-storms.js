/**
 * 历史暴雨档案（ADM-054）。依据 PRD 5.5.4、03 字段字典 1.8 / 1.10：
 * - 发生时间与建档时间分别保存；按发生时段查询系统真实观测，人工导入作为有来源依据的补充。
 * - 质量校核只标记缺测 / 负值 / 重复 / 计数复位 / 时间未对齐，不补 0、不自动归一化剩余站点权重。
 * - 原始观测与修订值分开保存，修订须填写理由；重算前先展示差异，不回写监测源。
 * - 真实历史时序不通过换雨型或雨强系数重建；各区域按代表站权重折算并保存完整区域降雨数据集。
 * 原型没有观测接口：「系统查询」返回空并提示，人工导入为可用路径。数据保存在 localStorage。
 */
;(function () {
  const PAGE_META = { label: '历史暴雨', title: '历史暴雨档案', pageKey: 'preparation/storm-events' }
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

  // 取数方式：系统查询读取平台真实采集；人工导入为有来源依据的观测补充。
  const RETRIEVE_OPTIONS = [
    { label: '系统观测查询', value: 'system' },
    { label: '人工导入补充', value: 'import' },
  ]

  // 源数据语义：时段雨量可直接使用；累计计数须按核定采集口径转换，原型只标记不自动转换。
  const SEMANTICS_OPTIONS = [
    { label: '时段雨量', value: 'interval' },
    { label: '累计计数', value: 'counter' },
  ]

  const SEED = ForecastPreparationData.clone(ForecastPreparationData.seeds.storms)

  const D = () => window.RainfallDataset

  function stampNow() {
    return D().stamp(Date.now())
  }

  // 旧资料只有示意面雨量过程、没有真实站点观测：原字段保留，不再补造站点过程，就绪状态为缺输入。
  function prepareRecord(record) {
    return record
  }

  function emptyForm() {
    return { source: '', range: [], regionType: '', regionId: '', keyword: '' }
  }

  function withRuleStations(region) {
    region.stations = RainfallPageTools.defaults(region).map((s) => ({ ...s, _key: s.code }))
    return region
  }

  // 编辑对象：建档信息 + 发生时段 + 取数 + 区域集合 + 站点观测（原始 / 修订）+ 质量校核。
  function emptyEditor() {
    return {
      inputPath: 'STATION_PROCESS',
      name: '', source: '实测整编', status: 'available', summary: '',
      start: '', end: '', step: 1,
      retrieveMode: 'import', retrievedAt: '', sourceFile: '', semantics: 'interval',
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
        retrieveOptions: RETRIEVE_OPTIONS,
        semanticsOptions: SEMANTICS_OPTIONS,
        issueMap: D().ISSUE,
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
        activeTab: 'refs',
        detailRegion: '',
        columns: [
          { title: '事件名', dataIndex: 'name', minWidth: 200, ellipsis: true, tooltip: true },
          { title: '发生时间', dataIndex: 'start', width: 320, slotName: 'period' },
          { title: '场次平均面雨量 (mm)', dataIndex: 'eventTotal', width: 170, align: 'right', slotName: 'eventTotal' },
          { title: '区域数', dataIndex: 'regionCount', width: 90, align: 'right' },
          { title: '来源', dataIndex: 'source', width: 130 },
          { title: '建档时间', dataIndex: 'createdAt', width: 160 },
          { title: '就绪状态', dataIndex: 'readiness', width: 100, slotName: 'readiness' },
          { title: '操作', dataIndex: 'operations', width: 110, fixed: 'right', slotName: 'operations' },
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
        return !!String(this.form.keyword || '').trim() || !!this.form.regionType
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
        return RainfallPageTools.STATION_COLUMNS
      },
      // 时段须与当前起止时间、步长一致。
      axisCurrent() {
        return this.editor.times.length > 0 && JSON.stringify(this.editor.times) === JSON.stringify(this.axisOf().times || [])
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
      num(value, digits = 2) {
        return D().valid(value) ? Number(Number(value).toFixed(digits)) : '—'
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
          const type = form.regionType, id = form.regionId
          if ((type || id) && !(record.dataset ? record.dataset.regions.some((r) => (!type || r.type === type) && (!id || r.id === id)) : false)) return false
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
      },
      // 详情的区域页签随选中档案同步：选中键无匹配项时页签内容不显示。
      syncDetailTab() {
        const regions = (this.selected && this.selected.dataset && this.selected.dataset.regions) || []
        if (!regions.some((r) => r.id === this.detailRegion)) this.detailRegion = regions[0] ? regions[0].id : ''
      },
      goDetail(record) {
        this.selectRow(record)
        this.detailRegion = record.dataset && record.dataset.regions[0] ? record.dataset.regions[0].id : ''
        this.activeTab = 'refs'
        const card = this.$refs.detailCard && this.$refs.detailCard.$el
        if (card && card.scrollIntoView) card.scrollIntoView({ behavior: 'smooth', block: 'start' })
      },
      openCreate() {
        this.drawerMode = 'create'
        const editor = emptyEditor()
        editor.activeRegion = editor.regions[0] ? editor.regions[0].id : ''
        this.editor = editor
        this.syncStationInput()
        this.drawerVisible = true
      },
      openEdit(record) {
        this.drawerMode = 'edit'
        const editor = emptyEditor()
        const dataset = record.dataset
        Object.assign(editor, {
          name: record.name, source: record.source, status: record.status || 'available', summary: record.summary || '',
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
        this.editor[field] = value ? D().stamp(value.getTime()) : ''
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
      // 系统观测查询：原型没有观测接口，如实返回空并提示，不生成示例观测。
      queryObservations() {
        if (!this.editor.times.length) return ArcoVue.Message.warning('请先建立时段')
        this.editor.retrievedAt = stampNow()
        this.editor.sourceFile = ''
        this.editor.originalInput = []
        this.editor.revisions = []; this.editor.quality = null
        this.afterIntervalsBuilt()
        ArcoVue.Message.warning('观测接口未接入，未查询到站点观测；可改用人工导入补充')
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
        if (!editor.start || !editor.end) return ArcoVue.Message.warning('请选择发生起止时间')
        if (!this.axisCurrent) return ArcoVue.Message.warning(editor.times.length ? '起止时间或步长已变化，请重新建立时段' : '请先建立时段')
        if (!editor.regions.length) return ArcoVue.Message.warning('请至少选择一个区域')
        if (!editor.originalInput.length) return ArcoVue.Message.warning('请先查询或导入站点观测')
        if (!editor.result) return ArcoVue.Message.warning('请先计算面雨量')
        if (!this.resultCurrent) return ArcoVue.Message.warning('输入或修订已变化，请重新计算面雨量')
        // 校核清单针对原始观测，已修订的项视为已处理；仅未修订的缺测 / 负值 / 重复 / 未对齐阻止保存。
        if (this.unresolvedIssues().length) return ArcoVue.Message.warning('存在未处理的缺测、负值或重复记录，请修订后再保存')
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
      commit(dataset) {
        const editor = this.editor
        const createdAt = (this.mockList.find((record) => record.id === editor._id) || {}).createdAt || stampNow()
        const change = {
          type: 'storm',
          name: String(editor.name || '').trim(),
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
            stats: [], refs: [], attachments: [],
          }, change)
          this.mockList.unshift(record)
          this.selectedId = record.id
          ArcoVue.Message.success(this.pageMeta.label + '档案已新增')
        } else {
          const target = this.mockList.find((record) => record.id === editor._id)
          if (target) {
            ;['stations', 'inputMode', 'distribution'].forEach((key) => { delete target[key] })
            Object.assign(target, change)
          }
          ArcoVue.Message.success(this.pageMeta.label + '档案已保存')
        }
        this.persist()
        this.drawerVisible = false
        this.activeTab = 'refs'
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
                  <a-col :xs="24" :sm="isMobile ? 24 : 12" :md="8"><a-form-item field="source" label="来源"><a-select v-model="form.source" :options="sourceOptions" placeholder="全部" allow-clear /></a-form-item></a-col>
                  <a-col :xs="24" :sm="isMobile ? 24 : 12" :md="8"><a-form-item field="range" label="发生时间"><a-range-picker v-model="form.range" class="pro-field-block" /></a-form-item></a-col>
                  <a-col v-show="searchExpanded" :xs="24" :sm="isMobile ? 24 : 12" :md="8"><a-form-item field="keyword" label="关键词"><a-input v-model="form.keyword" placeholder="事件名 / 编码" allow-clear @press-enter="onSearch" /></a-form-item></a-col>
                  <a-col v-show="searchExpanded" :xs="24" :sm="isMobile ? 24 : 12" :md="8"><a-form-item field="regionType" label="区域类型"><a-select v-model="form.regionType" :options="['行政区划','河区','库区']" placeholder="全部" allow-clear @change="form.regionId = ''" /></a-form-item></a-col>
                  <a-col v-show="searchExpanded" :xs="24" :sm="isMobile ? 24 : 12" :md="8"><a-form-item field="regionId" label="区域"><administrative-select v-if="form.regionType==='行政区划'" v-model="form.regionId" value-mode="rainfall" placeholder="全部" /><a-select v-else v-model="form.regionId" :options="filterRegionOptions" placeholder="全部" allow-clear /></a-form-item></a-col>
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
          <a-table :columns="columns" :data="data" :loading="loading" :bordered="false" :pagination="false" :scroll="{ x: 1300 }" :row-class="rowClass" row-key="id" @row-click="goDetail">
            <template #period="{ record }"><div class="he-period"><span>{{ record.start }}</span><span>{{ record.end }}</span></div></template>
            <template #eventTotal="{ record }"><span>{{ eventTotalOf(record) === null ? '—' : Number(eventTotalOf(record)).toFixed(1) }}</span></template>
            <template #readiness="{ record }"><a-tag :color="readiness(record).color" size="small">{{ readiness(record).label }}</a-tag></template>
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
                <a-tag :color="statusMap[selected.status] ? statusMap[selected.status].color : 'gray'" size="small">{{ statusMap[selected.status] ? statusMap[selected.status].label : selected.status }}</a-tag>
                <a-tag color="gray" size="small">{{ selected.source }}</a-tag>
                <a-tag :color="readiness(selected).color" size="small">{{ readiness(selected).label }}</a-tag>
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
                <div class="pro-detail-field"><div class="pro-detail-label">建档时间</div><div class="pro-detail-value">{{ selected.createdAt || '—' }}</div></div>
                <div class="pro-detail-field"><div class="pro-detail-label">最近修改</div><div class="pro-detail-value">{{ selected.updatedAt || '—' }}</div></div>
                <div class="pro-detail-field"><div class="pro-detail-label">档案来源</div><div class="pro-detail-value">{{ selected.source }}</div></div>
                <div class="pro-detail-field"><div class="pro-detail-label">档案状态</div><div class="pro-detail-value">{{ statusMap[selected.status] ? statusMap[selected.status].label : selected.status }}</div></div>
                <div v-if="detailRetrieve" class="pro-detail-field"><div class="pro-detail-label">取数方式</div><div class="pro-detail-value">{{ detailRetrieve.mode === 'system' ? '系统观测查询' : '人工导入补充' }}<template v-if="detailRetrieve.sourceFile"> · {{ detailRetrieve.sourceFile }}</template></div></div>
                <div v-if="detailRetrieve" class="pro-detail-field"><div class="pro-detail-label">取用时间 / 数据语义</div><div class="pro-detail-value">{{ detailRetrieve.retrievedAt || '—' }} · {{ detailRetrieve.semantics === 'counter' ? '累计计数' : '时段雨量' }}</div></div>
                <div class="pro-detail-field pro-detail-field--full"><div class="pro-detail-label">摘要</div><div class="pro-detail-value pro-detail-value--multiline">{{ selected.summary }}</div></div>
              </div>
            </div>
          </section>

          <template v-if="dataset">
            <section class="he-section">
              <div class="ds-section-head">
                <h3 class="he-section-title">区域降雨过程</h3>
                <span class="ds-section-meta">{{ dataset.regions.length }} 个区域 · {{ dataset.times.length }} 个时段</span>
              </div>
              <a-tabs v-model:active-key="detailRegion" type="rounded" size="small" class="ds-region-tabs">
                <a-tab-pane v-for="region in dataset.regions" :key="region.id" :title="region.name + ' · ' + num(region.total, 2) + ' mm'">
                  <div class="ds-process-grid">
                    <div class="ds-chart-wrap"><rain-process-chart :series="region.series" :times="dataset.times" /></div>
                    <div class="ds-process-scroll ds-result-table">
                      <table class="ds-input-table">
                        <thead><tr><th>时段</th><th>面雨量 (mm)</th><th class="ds-intensity-col">平均雨强 (mm/h)</th></tr></thead>
                        <tbody>
                          <tr v-for="(time, i) in dataset.times" :key="time"><td>{{ time }}</td><td>{{ num(region.series[i]) }}</td><td class="ds-intensity-col">{{ num(region.series[i] / dataset.durations[i]) }}</td></tr>
                          <tr class="ds-total-row"><td>合计</td><td>{{ num(region.total, 3) }}</td><td></td></tr>
                        </tbody>
                      </table>
                    </div>
                  </div>
                  <div class="ds-region-metrics">
                    <span>峰值时段雨强 <strong>{{ num(region.peakIntensity) }}</strong> mm/h<template v-if="region.peakIntensity">（{{ region.peakWindow }} 小时时段）</template></span>
                    <span>峰现时段 <strong>{{ peakText(region, dataset.times) }}</strong></span>
                  </div>
                </a-tab-pane>
              </a-tabs>
            </section>

            <section class="he-section">
              <h3 class="he-section-title">场次汇总</h3>
              <a-alert v-if="!summary.available" type="warning" :closable="false">场次汇总不可用：{{ summary.reason }}</a-alert>
              <div v-else class="ds-process-scroll">
                <table class="ds-input-table">
                  <thead><tr><th>计算分区</th><th>分区编码</th><th>面积（km²）</th><th>映射区域</th><th>区域累计面雨量 (mm)</th></tr></thead>
                  <tbody>
                    <tr v-for="row in summaryRows" :key="row.id"><td>{{ row.partition }}</td><td>{{ row.code }}</td><td>{{ row.area }}</td><td>{{ row.region }}</td><td>{{ num(row.total, 3) }}</td></tr>
                    <tr class="ds-total-row"><td colspan="2">场次平均累计面雨量</td><td>{{ num(summary.totalArea, 2) }}</td><td>不重叠分区面积加权</td><td>{{ summary.eventMeanTotal }}</td></tr>
                  </tbody>
                </table>
              </div>
            </section>

            <section class="he-section">
              <h3 class="he-section-title">站点观测与质量</h3>
              <div class="ds-process-scroll">
                <table class="ds-input-table">
                  <thead><tr><th>雨量站</th><th>编码</th><th>观测时段数</th><th>缺测</th><th>修订</th></tr></thead>
                  <tbody>
                    <tr v-for="station in dataset.rawStationSeries" :key="station.code">
                      <td>{{ station.name }}</td><td>{{ station.code }}</td><td>{{ station.series.length }}</td>
                      <td>{{ num(dataset.quality && dataset.quality.byCode[station.code] || 0, 0) }}</td>
                      <td>{{ dataset.revisions.filter(r => r.code === station.code).length }}</td>
                    </tr>
                  </tbody>
                </table>
              </div>
              <a-table v-if="detailRevisions.length" class="he-revision-table" :columns="revisionColumns.filter(c => c.dataIndex !== 'operations')" :data="detailRevisions" :pagination="false" :bordered="false" size="small" row-key="key" />
            </section>

            <section class="he-section">
              <h3 class="he-section-title">采用规则</h3>
              <div class="ds-process-scroll">
                <table class="ds-input-table">
                  <thead><tr><th>区域</th><th>类型</th><th>代表站及权重</th><th>面雨量系数</th><th>雨强调整系数</th><th>计算分区</th></tr></thead>
                  <tbody><tr v-for="row in detailRegionRows" :key="row.id"><td>{{ row.name }}</td><td>{{ row.type }}</td><td>{{ row.stations }}</td><td>{{ num(row.areaCoef, 4) }}</td><td>{{ num(row.intensityCoef, 2) }}</td><td>{{ row.partition }}</td></tr></tbody>
                </table>
              </div>
            </section>
          </template>
          <a-alert v-else type="warning" :closable="false" class="he-legacy-alert">该档案为示意资料，没有真实站点观测与完整区域过程；编辑并导入观测、计算后可供预报采用。</a-alert>

          <section class="he-section">
            <h3 class="he-section-title">档案资料</h3>
            <a-tabs v-model:active-key="activeTab" type="rounded" class="he-tabs">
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
        </a-card>
        <a-card v-else class="general-card he-detail-card"><div class="he-empty"><a-empty :description="'请在上方列表中选择一条' + pageMeta.label + '档案'" /></div></a-card>

        <a-drawer v-if="drawerVisible" :visible="true" :width="drawerWidth" :title="drawerTitle" unmount-on-close @cancel="closeDrawer">
          <a-form :model="editor" layout="vertical">
            <a-row :gutter="16">
              <a-col :xs="24" :sm="12"><a-form-item label="事件名" required asterisk-position="end"><a-input v-model="editor.name" placeholder="如 2013·10·菲特台风暴雨" allow-clear /></a-form-item></a-col>
              <a-col :xs="24" :sm="12"><a-form-item label="档案来源" required asterisk-position="end"><a-select v-model="editor.source" :options="sourceOptions" /></a-form-item></a-col>
              <a-col :xs="24" :sm="12"><a-form-item label="发生开始时间" required asterisk-position="end"><a-date-picker class="pro-field-block" :model-value="pickerDate(editor.start)" show-time format="YYYY-MM-DD HH:mm" @change="v => setTime('start', v)" /></a-form-item></a-col>
              <a-col :xs="24" :sm="12"><a-form-item label="发生结束时间" required asterisk-position="end"><a-date-picker class="pro-field-block" :model-value="pickerDate(editor.end)" show-time format="YYYY-MM-DD HH:mm" @change="v => setTime('end', v)" /></a-form-item></a-col>
              <a-col :xs="24" :sm="12"><a-form-item label="时间步长（分钟）" required><a-input-number :model-value="editor.step*60" :min="1" :max="1440" @update:model-value="onStepInput" /></a-form-item></a-col>
              <a-col :xs="24" :sm="12"><a-form-item label="档案状态"><a-select v-model="editor.status" :options="[{label:'可用',value:'available'},{label:'已归档',value:'archived'},{label:'待校验',value:'checking'}]" /></a-form-item></a-col>
              <a-col :span="24"><a-form-item label="摘要"><a-textarea v-model="editor.summary" :auto-size="{ minRows: 3, maxRows: 5 }" placeholder="过程概况 / 主要特征" /></a-form-item></a-col>
              <a-col :span="24"><a-form-item label="建档时间"><span class="he-readonly">{{ editor._id ? '沿用原建档时间，修改时更新最近修改时间' : '保存时记录' }}</span></a-form-item></a-col>
            </a-row>

            <div class="ds-sub-head"><span class="ds-sub-title">区域集合</span>${RainfallPageTools.REGION_ADD}</div>
            ${RainfallPageTools.REGION_TABLE}
            <region-stations-modal v-if="stationRegion" v-model:visible="regionStationVisible" :region="stationRegion" @change="onRegionStationsChange" />

            <div class="ds-sub-head"><span class="ds-sub-title">站点观测</span><span class="ds-result-meta">建立时段后查询或导入观测</span></div>
            <a-radio-group v-model="editor.retrieveMode" type="button" size="small" @change="onRetrieveModeChange">
              <a-radio v-for="opt in retrieveOptions" :key="opt.value" :value="opt.value">{{ opt.label }}</a-radio>
            </a-radio-group>
            <a-space class="he-retrieve-actions" wrap>
              <a-button size="small" class="ds-build-intervals" @click="buildIntervals">{{ editor.times.length ? '重新建立时段' : '建立时段' }}</a-button>
              <a-button v-if="editor.retrieveMode === 'system'" size="small" :disabled="!editor.times.length" @click="queryObservations">查询观测</a-button>
              <template v-else>
                <a-button size="small" :disabled="!editor.stationInput.length" @click="downloadTemplate">下载模板</a-button>
                <a-button size="small" :disabled="!editor.times.length || !editor.stationInput.length" @click="pickObservationFile">导入观测</a-button>
              </template>
            </a-space>
            <input ref="observationFile" type="file" accept=".csv,.txt" hidden @change="onObservationFile" />
            <div v-if="editor.retrieveMode === 'import'" class="he-retrieve-row">
              <span class="he-retrieve-label">数据语义</span>
              <a-radio-group v-model="editor.semantics" size="small" @change="onSemanticsChange"><a-radio v-for="opt in semanticsOptions" :key="opt.value" :value="opt.value">{{ opt.label }}</a-radio></a-radio-group>
              <span class="ds-result-meta">累计计数须按核定采集口径转换为时段量，原型只标记不自动转换</span>
            </div>
            <div v-if="editor.retrievedAt" class="he-retrieve-meta">取用时间 {{ editor.retrievedAt }}<template v-if="editor.sourceFile"> · 来源文件 {{ editor.sourceFile }}</template></div>

            <div v-if="editor.originalInput.length" class="ds-process-scroll he-observation">
              <table class="ds-input-table">
                <thead><tr><th>时段</th><th v-for="s in editor.originalInput" :key="s.code">{{ s.name }} (mm)</th></tr></thead>
                <tbody>
                  <tr v-for="(time, i) in editor.times" :key="time">
                    <td>{{ time }}</td>
                    <td v-for="s in editor.originalInput" :key="s.code">
                      <span :class="{ 'he-cell-missing': s.series[i] === null || s.series[i] === undefined || s.series[i] === '', 'he-cell-negative': s.series[i] !== null && s.series[i] !== undefined && !(Number(s.series[i]) >= 0) }">{{ s.series[i] === null || s.series[i] === undefined || s.series[i] === '' ? '缺测' : s.series[i] }}</span>
                    </td>
                  </tr>
                </tbody>
              </table>
            </div>
            <a-empty v-else-if="editor.retrieveMode === 'import'" description="尚未导入站点观测" />

            <div v-if="qualityIssues.length" class="he-quality">
              <div class="ds-sub-head"><span class="ds-sub-title">质量校核</span><span class="ds-result-meta">共 {{ qualityIssues.length }} 项<template v-if="unresolvedIssues().length"> · 未处理 {{ unresolvedIssues().length }} 项</template><template v-else> · 已全部处理</template></span></div>
              <div class="ds-process-scroll">
                <table class="ds-input-table">
                  <thead><tr><th>雨量站</th><th>时段</th><th>问题</th><th>原始值</th><th>状态</th><th>操作</th></tr></thead>
                  <tbody>
                    <tr v-for="(issue, i) in qualityIssues" :key="i">
                      <td>{{ issue.name }}</td><td>{{ issue.time }}</td>
                      <td><a-tag :color="issueColor(issue.kind)" size="small">{{ issueLabel(issue.kind) }}</a-tag></td>
                      <td>{{ issue.kind === 'missing' ? '缺测' : issue.kind === 'duplicate' ? '重复' : issue.kind === 'misaligned' ? '未对齐' : issue.kind === 'reset' ? '计数回落' : editor.originalInput.find(s => s.code === issue.code).series[issue.index] }}</td>
                      <td>
                        <a-tag v-if="issue.kind === 'reset'" color="gray" size="small">仅提示</a-tag>
                        <a-tag v-else-if="isRevised(issue)" color="green" size="small">已修订</a-tag>
                        <a-tag v-else color="orange" size="small">未处理</a-tag>
                      </td>
                      <td><a-link size="small" @click="openRevision(issue)">{{ isRevised(issue) ? '查看修订' : '修订' }}</a-link></td>
                    </tr>
                  </tbody>
                </table>
              </div>
            </div>
            <div v-if="revisionCount" class="ds-sub-head"><span class="ds-sub-title">修订记录（{{ revisionCount }}）</span></div>
            <a-table v-if="revisionCount" :columns="revisionColumns" :data="editor.revisions" :pagination="false" :bordered="false" size="small" row-key="key">
              <template #operations="{ record }"><a-button type="text" status="danger" size="small" @click="removeRevision(record)">撤销</a-button></template>
            </a-table>

            <div class="ds-calculate">
              <span v-if="editor.result && !resultCurrent" class="ds-dirty">观测或修订已变化，待重新计算</span>
              <a-button type="primary" :disabled="!editor.times.length || !editor.originalInput.length" @click="calculateProcess">计算面雨量</a-button>
            </div>
            <a-alert v-if="editor.processError" type="error" :show-icon="true">{{ editor.processError }}</a-alert>

            ${RainfallPageTools.RESULT_VIEW}
          </a-form>
          <template #footer>
            <a-button @click="closeDrawer">取消</a-button>
            <a-button type="primary" :loading="saving" @click="onSave">保存</a-button>
          </template>
        </a-drawer>

        <a-modal v-model:visible="revisionVisible" title="修订观测值" :width="520" unmount-on-close :on-before-ok="saveRevision" @cancel="revisionVisible = false">
          <a-form :model="revisionDraft" layout="vertical" v-if="revisionDraft">
            <a-form-item label="雨量站 / 时段"><span>{{ revisionDraft.name }} · {{ revisionDraft.time }}</span></a-form-item>
            <a-form-item label="原始值（mm）"><span>{{ revisionDraft.original === null || revisionDraft.original === undefined ? '缺测' : revisionDraft.original }}</span></a-form-item>
            <a-form-item label="修订值（mm）" required><a-input-number v-model="revisionDraft.value" :min="0" :precision="2" style="width: 100%" /></a-form-item>
            <a-form-item label="修订理由" required><a-textarea v-model="revisionDraft.reason" :auto-size="{ minRows: 2, maxRows: 4 }" placeholder="如 缺测插补依据、异常值核实结论" /></a-form-item>
          </a-form>
        </a-modal>

        <a-modal v-model:visible="diffVisible" title="重新计算差异" :width="720" unmount-on-close @ok="confirmDiff" @cancel="diffVisible = false">
          <div class="ds-process-scroll">
            <table class="ds-input-table">
              <thead><tr><th>区域</th><th>原累计面雨量 (mm)</th><th>新累计面雨量 (mm)</th><th>变化 (mm)</th><th>原峰值 (mm/h)</th><th>新峰值 (mm/h)</th></tr></thead>
              <tbody><tr v-for="row in diffRows" :key="row.key"><td>{{ row.region }}</td><td>{{ num(row.before, 3) }}</td><td>{{ num(row.after, 3) }}</td><td>{{ row.delta === null ? '—' : (row.delta > 0 ? '+' : '') + row.delta }}</td><td>{{ num(row.peakBefore) }}</td><td>{{ num(row.peakAfter) }}</td></tr></tbody>
            </table>
          </div>
          <p class="ds-hint">确认后以新过程覆盖档案中的区域过程；原始观测与修订记录保留，监测源数据不受影响。</p>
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
