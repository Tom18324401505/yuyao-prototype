;(function () {
  const FREQ_OPTIONS = [
    { label: 'P=0.5%', value: 'P=0.5%' },
    { label: 'P=1%', value: 'P=1%' },
    { label: 'P=2%', value: 'P=2%' },
    { label: 'P=5%', value: 'P=5%' },
    { label: 'P=10%', value: 'P=10%' },
    { label: 'P=20%', value: 'P=20%' },
  ]

  const DURATION_OPTIONS = [
    { label: '1 h', value: '1h' },
    { label: '3 h', value: '3h' },
    { label: '6 h', value: '6h' },
    { label: '12 h', value: '12h' },
    { label: '24 h', value: '24h' },
    { label: '3 d', value: '3d' },
  ]

  const PATTERN_OPTIONS = [
    { label: '平均', value: '平均' },
    { label: '烟花雨型', value: '烟花雨型' },
    { label: '菲特雨型', value: '菲特雨型' },
    { label: '深圳暴雨', value: '深圳暴雨' },
    { label: '利奇马雨型', value: '利奇马雨型' },
  ]

  // 历时选项形如「24h」「3d」，统一换算为小时。
  function durationHours(value) {
    const text = String(value || '').trim().toLowerCase()
    if (text.endsWith('d')) return Number(text.slice(0, -1)) * 24
    if (text.endsWith('h')) return Number(text.slice(0, -1))
    return Number(text)
  }

  const SEED = ForecastPreparationData.seeds.designs

  // 旧资料（无区域数据集）保留原字段，不再补造适用区域、站点或过程；能否供预报采用以就绪状态为准。
  function prepareRecord(record) {
    return record
  }

  function emptyForm() {
    return { freq: '', duration: '', pattern: '', keyword: '', regionType: '', regionId: '' }
  }

  // 默认区域为余姚市与参与水库的库区，代表站取参数预设中已配置的部分；未配置的保持为空。
  function withRuleStations(region) {
    region.stations = RainfallPageTools.defaults(region).map((s) => ({ ...s, _key: s.code }))
    return region
  }

  function emptyEditor() {
    return {
      inputPath: 'DESIGN_CONDITIONS',
      step: 1,
      duration: '24h',
      times: [],
      durations: [],
      regions: RainfallDataset.defaultRegionDefs().map((def) => withRuleStations(RainfallDataset.regionDef(def))),
      stationInput: [],
      seriesName: '',
      // 设计条件：总量控制方式、场次总量、雨型时间分布与统一雨强调整系数。
      design: { totalControlMode: 'EVENT', targetEventTotal: null, amounts: [], coef: 1 },
      result: null,
      resultSignature: '',
      processError: '',
      activeRegion: '',
      code: '',
      name: '',
      freq: 'P=5%',
      pattern: '平均',
      combo: '',
      note: '',
      _id: '',
    }
  }

  function stampNow() {
    const now = new Date()
    const pad = (n) => (n < 10 ? '0' : '') + n
    return now.getFullYear() + '-' + pad(now.getMonth() + 1) + '-' + pad(now.getDate()) + ' ' + pad(now.getHours()) + ':' + pad(now.getMinutes())
  }

  function nextCode(list) {
    let seq = list.length + 1
    const used = list.map((item) => String(item.code || ''))
    let code = 'DS-YY-' + String(seq).padStart(3, '0')
    while (used.indexOf(code) > -1) {
      seq += 1
      code = 'DS-YY-' + String(seq).padStart(3, '0')
    }
    return code
  }

  const DesignStormsPage = {
    name: 'DesignStormsPage',
    // 区域集合、站点过程录入与结果展示与历史暴雨页共用。
    mixins: [RainfallPageTools.DatasetEditor],
    data() {
      return {
        freqOptions: FREQ_OPTIONS,
        durationOptions: DURATION_OPTIONS,
        patternOptions: PATTERN_OPTIONS,
        form: emptyForm(),
        searchExpanded: false,
        isMobile: typeof window !== 'undefined' ? window.innerWidth <= 768 : false,
        mockList: (window.MonitoringPrepStore
          ? window.MonitoringPrepStore.load(window.MonitoringPrepStore.KEYS.designStorms, SEED)
          : JSON.parse(JSON.stringify(SEED))).map(prepareRecord),
        data: [],
        loading: false,
        pagination: { current: 1, pageSize: 10, total: 0 },
        selectedId: '',
        detailVisible: false,
        detailRegion: '',
        columns: [
          { title: '编码', dataIndex: 'code', width: 110 },
          { title: '名称', dataIndex: 'name', width: 200, ellipsis: true, tooltip: true },
          { title: '适用区域', dataIndex: 'regionText', width: 190, ellipsis: true, tooltip: true, slotName: 'regionText' },
          { title: '频率', dataIndex: 'freq', width: 90 },
          { title: '历时', dataIndex: 'duration', width: 70 },
          { title: '场次总量 (mm)', dataIndex: 'eventTotal', width: 120, align: 'right', slotName: 'eventTotal' },
          { title: '雨型', dataIndex: 'pattern', width: 110 },
          { title: '输入方式', dataIndex: 'inputPath', width: 120, slotName: 'inputPath' },
          { title: '就绪状态', dataIndex: 'readiness', width: 100, slotName: 'readiness' },
          { title: '更新时间', dataIndex: 'updatedAt', width: 160 },
          { title: '操作', dataIndex: 'operations', width: 200, fixed: 'right', slotName: 'operations' },
        ],
        drawerVisible: false,
        drawerMode: 'create',
        editor: emptyEditor(),
        saving: false,
      }
    },
    computed: {
      // 依赖 isMobile（随 resize 更新）以触发重算：窄屏全宽，宽屏按当前窗口宽度。
      drawerWidth() {
        return this.isMobile ? '100%' : Math.min(1120, window.innerWidth - 80)
      },
      drawerTitle() {
        return this.drawerMode === 'create' ? '新增设计暴雨' : '编辑设计暴雨'
      },
      hasAdvancedFilters() {
        return !!String(this.form.keyword || '').trim()
      },
      selected() {
        return this.mockList.find((record) => record.id === this.selectedId) || null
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
      eventControlled() {
        return this.editor.inputPath === 'DESIGN_CONDITIONS' && this.editor.design.totalControlMode === 'EVENT'
      },
      totalLocked() {
        return this.editor.inputPath !== 'DESIGN_CONDITIONS' || this.eventControlled
      },
      regionColumns() {
        return this.editor.inputPath === 'DESIGN_CONDITIONS' ? RainfallPageTools.DESIGN_COLUMNS : RainfallPageTools.STATION_COLUMNS
      },
      // 只有设计条件生成的过程可人工编辑；站点过程换算的结果由代表站权重折算得到，只读。
      editableResult() {
        return this.editor.inputPath === 'DESIGN_CONDITIONS'
      },
      // 时段须与当前历时、步长一致；修改后需重新建立时段。
      axisCurrent() {
        const expected = RainfallDataset.timeAxis(RainfallDataset.durations(durationHours(this.editor.duration), this.editor.step))
        return this.editor.times.length > 0 && JSON.stringify(this.editor.times) === JSON.stringify(expected)
      },
      liveSummary() {
        return RainfallDataset.summarize(this.editor.regions, this.editor.durations, this.partitionSet)
      },
      eventTotalText() {
        const summary = this.liveSummary
        return summary.available ? summary.eventMeanTotal + ' mm' : '不可用 · ' + summary.reason
      },
      // 场次总量控制时，区域分配后的面积加权结果与输入场次总量的偏差。
      // 存在人工编辑偏差时不重复提示：此时的偏差来自人工改值，由人工编辑提示负责，不由系数归一处理。
      eventDeviation() {
        if (this.manualDeviations.length) return null
        const target = Number(this.editor.design.targetEventTotal)
        return this.eventControlled && this.liveSummary.available && RainfallDataset.valid(this.editor.design.targetEventTotal)
          ? Number((this.liveSummary.eventMeanTotal - target).toFixed(3))
          : null
      },
      legacyTimes() {
        const selected = this.selected
        if (!selected || this.dataset) return []
        return (selected.times && selected.times.length ? selected.times : RainfallDataset.timeAxis(RainfallDataset.durations(durationHours(selected.duration), Number(selected.step) || 1)))
      },
      legacyRows() {
        const selected = this.selected
        if (!selected || this.dataset) return []
        const durations = RainfallDataset.durations(durationHours(selected.duration), Number(selected.step) || 1)
        let cumulative = 0
        return (selected.series || []).map((value, index) => {
          const amount = Number(value || 0)
          cumulative += amount
          return { time: this.legacyTimes[index] || '', value: amount.toFixed(2), intensity: durations[index] > 0 ? (amount / durations[index]).toFixed(2) : '—', cum: cumulative.toFixed(2) }
        })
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
          window.MonitoringPrepStore.save(window.MonitoringPrepStore.KEYS.designStorms, this.mockList)
        }
      },
      regionText(record) {
        return record.dataset ? record.dataset.regions.map((r) => r.name).join('、') : record.region || '—'
      },
      // 场次总量只取不重叠分区面积加权结果；分区未配置或校核异常时为空，不以主区域过程合计代替。
      eventTotalOf(record) {
        if (record.dataset) return record.dataset.summary && record.dataset.summary.available ? record.dataset.summary.eventMeanTotal : null
        return Number((record.series || []).reduce((sum, value) => sum + Number(value || 0), 0).toFixed(3))
      },
      pathLabel(record) {
        if (record.dataset) return RainfallDataset.PATH[record.dataset.inputPath] || record.dataset.inputPath
        return record.inputMode === 'stations' ? '多站过程输入' : '面雨量过程输入'
      },
      readiness(record) {
        return RainfallDataset.readiness(record)
      },
      stationText(region) {
        return region.stations && region.stations.length ? region.stations.map((s) => s.name + ' ' + Number(s.weight).toFixed(2) + '%').join('、') : '—'
      },
      partitionName(id) {
        const rows = (this.dataset && this.dataset.partitionSet && this.dataset.partitionSet.rows) || []
        const hit = rows.find((row) => row.id === id)
        return hit ? hit.name : '—'
      },
      toggleSearchExpand() {
        this.searchExpanded = !this.searchExpanded
      },
      // 按区域筛选：数据集资料匹配区域集合中的任一区域，旧资料按原适用区域匹配。
      inRegion(record) {
        const type = this.form.regionType, id = this.form.regionId
        if (!type && !id) return true
        if (record.dataset) return record.dataset.regions.some((r) => (!type || r.type === type) && (!id || r.id === id))
        return (!type || record.regionType === type) && (!id || record.regionId === id)
      },
      filterRows() {
        const form = this.form
        return this.mockList.filter((record) => {
          if (!this.inRegion(record)) return false
          if (form.freq && record.freq !== form.freq) return false
          if (form.duration && record.duration !== form.duration) return false
          if (form.pattern && record.pattern !== form.pattern) return false
          const keyword = String(form.keyword || '').trim()
          if (keyword && String(record.code).indexOf(keyword) === -1 && String(record.name).indexOf(keyword) === -1) return false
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
      goDetail(record) {
        this.selectRow(record)
        this.detailRegion = record.dataset && record.dataset.regions[0] ? record.dataset.regions[0].id : ''
        this.detailVisible = true
      },
      closeDetail() {
        this.detailVisible = false
      },
      onDelete(record) {
        this.mockList = this.mockList.filter((item) => item.id !== record.id)
        if (this.selectedId === record.id) {
          this.selectedId = ''
          this.detailVisible = false
        }
        this.persist()
        ArcoVue.Message.success('已删除 ' + record.name)
        this.fetchData(1, this.pagination.pageSize)
      },
      openCreate() {
        this.drawerMode = 'create'
        this.editor = emptyEditor()
        this.editor.code = nextCode(this.mockList)
        this.editor.activeRegion = this.editor.regions[0] ? this.editor.regions[0].id : ''
        this.drawerVisible = true
      },
      // 旧资料只有单一区域过程与其他区域的累计量：原过程作为雨型时间分布或站点过程主输入带入，各区域总量沿用已保存值。
      applyLegacy(editor, record) {
        const series = (record.series || []).map(Number)
        const step = Number(record.step) || 1
        const oldRegions = Array.isArray(record.regions) ? record.regions : []
        editor.regions.forEach((region) => {
          const hit = oldRegions.find((r) => RainfallDataset.regionName(r.name) === RainfallDataset.regionName(region.name))
          if (!hit) return
          if (RainfallDataset.valid(hit.total)) region.baseTotal = Number(hit.total)
          if (hit.areaCoef !== undefined && hit.areaCoef !== null) region.areaCoef = Number(hit.areaCoef)
          if (hit.intensityCoef !== undefined && hit.intensityCoef !== null) region.intensityCoef = Number(hit.intensityCoef)
        })
        const stationMode = record.inputMode === 'stations' || (!record.inputMode && Array.isArray(record.stations) && record.stations.length > 0)
        editor.inputPath = stationMode ? 'STATION_PROCESS' : 'DESIGN_CONDITIONS'
        if (!stationMode) editor.design.amounts = (record.inputMode === 'areal' ? record.arealInput || series : series).map(Number)
        const match = this.regionCatalog.find((r) => r.id === record.regionId || (!record.regionId && r.name === record.region))
        if (match && !editor.regions.some((r) => r.id === match.id)) editor.regions.unshift(withRuleStations(RainfallDataset.regionDef(match)))
        if (stationMode) {
          const owner = match ? editor.regions.find((r) => r.id === match.id) : null
          if (owner && Array.isArray(record.stations) && record.stations.length) {
            owner.stations = record.stations.map((s) => ({ code: s.code, name: s.name, weight: Number(s.weight || 0), _key: s.code }))
            editor.stationInput = record.stations.map((s) => ({ code: s.code, name: s.name, series: (s.series || []).map((row) => Number(row.rainfall)) }))
          }
          const count = editor.stationInput[0] ? editor.stationInput[0].series.length : 0
          editor.durations = RainfallDataset.durations(count * step, step)
        } else {
          editor.durations = RainfallDataset.durations(durationHours(record.duration), step)
        }
        const count = stationMode ? (editor.stationInput[0] ? editor.stationInput[0].series.length : 0) : series.length
        if (count > 0 && editor.durations.length === count) editor.times = RainfallDataset.timeAxis(editor.durations)
        editor.design.totalControlMode = 'PARTITION'
      },
      openEdit(record) {
        this.drawerMode = 'edit'
        const editor = emptyEditor()
        const dataset = record.dataset
        Object.assign(editor, {
          code: record.code,
          name: record.name,
          freq: record.freq,
          pattern: record.pattern,
          duration: record.duration,
          combo: record.combo || '',
          note: record.note || '',
          step: Number(record.step) || 1,
          _id: record.id,
        })
        if (dataset) {
          editor.inputPath = dataset.inputPath
          editor.times = (dataset.times || []).slice()
          editor.durations = (dataset.durations || []).slice()
          editor.regions = dataset.regions.map((r) => ({
            id: r.id, type: r.type, name: r.name,
            areaCoef: r.areaCoef, intensityCoef: r.intensityCoef, partitionId: r.partitionId || '', baseTotal: r.baseTotal,
            stations: (r.stations || []).map((s) => ({ code: s.code, name: s.name, weight: Number(s.weight), _key: s.code })),
            pattern: (r.pattern || []).slice(), generated: (r.generated || []).slice(), series: (r.series || []).slice(), edited: !!r.edited,
          }))
          if (dataset.design) editor.design = RainfallPageTools.clone(dataset.design)
          if (dataset.inputPath === 'STATION_PROCESS') editor.stationInput = (dataset.stationInput || []).map((s) => ({ code: s.code, name: s.name, series: (s.series || []).slice() }))
        } else {
          this.applyLegacy(editor, record)
        }
        editor.activeRegion = editor.regions[0] ? editor.regions[0].id : ''
        this.editor = editor
        if (dataset) {
          editor.result = { at: Date.now() }
          editor.resultSignature = this.inputSignature
        }
        this.drawerVisible = true
      },
      closeDrawer() {
        this.drawerVisible = false
      },
      selectInputPath(path) {
        if (path === this.editor.inputPath) return
        const apply = () => {
          const editor = this.editor
          editor.inputPath = path
          editor.result = null; editor.resultSignature = ''; editor.processError = ''
          editor.regions.forEach((r) => { r.series = []; r.generated = []; r.pattern = []; r.edited = false })
          if (path === 'STATION_PROCESS') this.syncStationInput()
          else if (editor.pattern === '平均' && editor.times.length) editor.design.amounts = editor.times.map(() => 1)
        }
        this.confirmChange('切换输入路径', '切换后需重新生成或计算各区域过程，已录入的站点过程与雨型时间分布保留。', apply)
      },
      // 步长以分钟录入、按小时保存；清空或非法时保留原值，由重新建立时段时的校验提示。
      onStepInput(value) {
        const minutes = Number(value)
        if (Number.isFinite(minutes) && minutes > 0) this.editor.step = minutes / 60
      },
      rebuildIntervals() {
        const list = RainfallDataset.durations(durationHours(this.editor.duration), this.editor.step)
        if (!(list.length > 0) || list.length > 10000) return ArcoVue.Message.warning(this.editor.duration && this.editor.step ? '时段数须在 1–10000 之间' : '请填写历时与时间步长')
        this.editor.durations = list
        this.editor.times = RainfallDataset.timeAxis(list)
        this.editor.design.amounts = this.editor.pattern === '平均' ? list.map(() => 1) : []
        this.editor.activeRegion = this.editor.regions[0] ? this.editor.regions[0].id : ''
        this.afterIntervalsBuilt()
      },
      // 「平均」为均匀分布；切换到其他雨型时，均匀的数值不能当作该雨型的时间分布，须重新填写或导入。
      onPatternChange(value) {
        const amounts = this.editor.design.amounts
        if (value === '平均') this.editor.design.amounts = this.editor.times.map(() => 1)
        else if (amounts.length && amounts.every((v) => Number(v) === Number(amounts[0]))) this.editor.design.amounts = this.editor.times.map(() => null)
      },
      downloadPatternTemplate() {
        RainfallPageTools.downloadCsv('面雨量过程模板.csv', ['时段', '面雨量(mm)'], this.editor.times.map((t) => [t, '']))
      },
      pickPatternFile() {
        if (this.$refs.patternFile) this.$refs.patternFile.click()
      },
      onPatternFile(event) {
        const file = event.target.files && event.target.files[0]
        event.target.value = ''
        if (!file) return
        const reader = new FileReader()
        reader.onload = () => {
          try {
            this.editor.design.amounts = RainfallPageTools.parseAmountCsv(reader.result, this.editor)
            this.editor.seriesName = file.name; this.editor.processError = ''
            ArcoVue.Message.success('面雨量过程已导入，请生成各区域过程')
          } catch (error) { this.editor.processError = error.message; ArcoVue.Message.warning(error.message) }
        }
        reader.readAsText(file, 'utf-8')
      },
      applyIntensityCoef() {
        const coef = Number(this.editor.design.coef)
        if (!(coef > 0)) return ArcoVue.Message.warning('雨强调整系数须大于 0')
        const apply = () => this.editor.regions.forEach((r) => { r.intensityCoef = coef })
        if (this.editor.regions.every((r) => Number(r.intensityCoef) === coef)) return apply()
        ArcoVue.Modal.confirm({ title: '应用到各区', content: '将覆盖各区域已单独设置的雨强调整系数。', okText: '覆盖', onOk: apply })
      },
      // 场次总量控制下，按面积加权结果同比例缩放各区域面雨量系数，使场次总量与输入一致；缩放后的系数可见。
      normalizeCoefs() {
        const summary = this.liveSummary, target = Number(this.editor.design.targetEventTotal)
        if (!summary.available || !(target > 0)) return
        const ratio = target / summary.eventMeanTotal
        this.editor.regions.forEach((r) => { r.areaCoef = Number((Number(r.areaCoef) * ratio).toFixed(4)) })
      },
      regionTarget(region) {
        if (this.editor.inputPath !== 'DESIGN_CONDITIONS') return this.processTotal(region.series)
        return this.eventControlled ? this.eventRegionTotal(region) : region.baseTotal
      },
      eventRegionTotal(region) {
        const raw = this.editor.design.targetEventTotal
        return RainfallDataset.valid(raw) && RainfallDataset.valid(region.areaCoef) ? Math.round(Number(raw) * Number(region.areaCoef) * 1000) / 1000 : null
      },
      extraSignature() {
        const editor = this.editor
        if (editor.inputPath !== 'DESIGN_CONDITIONS') return ''
        return JSON.stringify({ mode: editor.design.totalControlMode, target: editor.design.targetEventTotal, amounts: editor.design.amounts, coefs: editor.regions.map((r) => [r.id, r.intensityCoef, this.regionTarget(r)]) })
      },
      generateDesign() {
        const editor = this.editor
        if (!this.axisCurrent) { editor.processError = editor.times.length ? '历时或步长已变化，请重新建立时段' : '请先建立时段'; return ArcoVue.Message.warning(editor.processError) }
        if (!editor.regions.length) { editor.processError = '请至少选择一个区域'; return ArcoVue.Message.warning(editor.processError) }
        if (this.eventControlled && !RainfallDataset.valid(editor.design.targetEventTotal)) { editor.processError = '请填写场次总量'; return ArcoVue.Message.warning(editor.processError) }
        const run = () => this.runGenerate()
        // 人工编辑过的过程不因参数变化被静默覆盖。
        if (editor.regions.some((r) => r.edited && r.series.length)) {
          ArcoVue.Modal.confirm({ title: '存在人工编辑的过程', content: '重新生成将覆盖人工编辑的时段雨量。', okText: '覆盖并生成', cancelText: '保留手工过程', onOk: run })
          return
        }
        run()
      },
      runGenerate() {
        const editor = this.editor
        try {
          const uniform = []
          editor.regions.forEach((region) => {
            const output = RainfallDataset.generate(this.regionTarget(region), { amounts: editor.design.amounts, coef: region.intensityCoef }, editor.durations)
            region.series = output.series
            region.generated = output.series.slice()
            region.pattern = output.original
            region.edited = false
            if (output.uniform && Number(region.intensityCoef) !== 1) uniform.push(region.name)
          })
          editor.result = { at: Date.now() }
          editor.resultSignature = this.inputSignature
          editor.processError = ''
          if (uniform.length) ArcoVue.Message.info('均匀雨型下调整系数不改变过程形态：' + uniform.join('、'))
        } catch (error) { editor.processError = error.message; ArcoVue.Message.warning(error.message) }
      },
      onManualTotalsAccepted() {
        // 改用手工累计量后，场次总量不再是输入值，改为按分区面积加权汇总。
        this.editor.design.totalControlMode = 'PARTITION'
        ArcoVue.Message.success('已按当前累计量更新各区域总量，场次总量改为面积加权汇总')
      },
      buildDataset() {
        const editor = this.editor
        return {
          ownerType: 'design',
          inputPath: editor.inputPath,
          sourceKind: editor.inputPath === 'DESIGN_CONDITIONS' ? 'design' : 'station-import',
          step: Number(editor.step || 1),
          times: editor.times.slice(),
          durations: editor.durations.slice(),
          design: editor.inputPath === 'DESIGN_CONDITIONS' ? RainfallPageTools.clone(editor.design) : null,
          stationInput: editor.inputPath === 'STATION_PROCESS' ? editor.stationInput.map((s) => ({ code: s.code, name: s.name, series: s.series.slice() })) : [],
          regions: editor.regions.map((r) => ({
            id: r.id, type: r.type, name: r.name,
            areaCoef: Number(r.areaCoef), intensityCoef: Number(r.intensityCoef), partitionId: r.partitionId || '',
            // 目标累计量：场次总量控制下 = 场次总量 × 本区域面雨量系数；分区独立填报与站点换算下 = 已保存的目标或过程合计。
            baseTotal: this.regionTarget(r),
            stations: r.stations.map((s) => ({ code: s.code, name: s.name, weight: Number(s.weight) })),
            pattern: r.pattern.slice(), generated: r.generated.slice(), series: r.series.slice(), edited: !!r.edited,
          })),
          partitionSet: RainfallPageTools.clone(this.partitionSet),
          ruleSnapshot: RainfallDataset.ruleSnapshot(editor.regions),
          updatedAt: stampNow(),
        }
      },
      onSave() {
        const editor = this.editor
        if (!String(editor.code || '').trim()) return ArcoVue.Message.warning('请填写编码')
        if (!String(editor.name || '').trim()) return ArcoVue.Message.warning('请填写名称')
        if (!editor.regions.length) return ArcoVue.Message.warning('请至少选择一个区域')
        if (this.mockList.some((r) => r.id !== editor._id && r.code === editor.code.trim())) return ArcoVue.Message.warning('方案编码重复')
        if (!this.axisCurrent) return ArcoVue.Message.warning(editor.times.length ? '历时或步长已变化，请重新建立时段' : '请先建立时段')
        if (!editor.result) return ArcoVue.Message.warning(editor.inputPath === 'DESIGN_CONDITIONS' ? '请先生成各区域过程' : '请先计算面雨量')
        if (!this.resultCurrent) return ArcoVue.Message.warning('输入已修改，请重新生成或重新计算')
        if (editor.regions.some((r) => !r.series.length)) return ArcoVue.Message.warning('存在缺少降雨过程的区域，请重新生成或计算')
        const dataset = this.buildDataset()
        RainfallDataset.finalize(dataset)
        if (dataset.validationErrors.length) return ArcoVue.Message.warning(dataset.validationErrors[0])
        this.saving = true
        setTimeout(() => {
          const primary = dataset.regions[0]
          const change = {
            code: editor.code.trim(),
            name: editor.name.trim(),
            freq: editor.freq,
            duration: editor.duration,
            pattern: editor.pattern,
            combo: editor.combo,
            note: editor.note,
            step: Number(editor.step || 1),
            regionId: primary.id, regionType: primary.type, region: primary.name,
            regionNames: dataset.regions.map((r) => r.name),
            inputPath: dataset.inputPath,
            times: dataset.times.slice(),
            series: primary.series.slice(),
            // 兼容投影：旧读取方按「区域名＋累计量＋系数」使用；完整过程以 dataset 为准。
            regions: dataset.regions.map((r) => ({ id: r.id, name: r.name, total: r.total, areaCoef: r.areaCoef, intensityCoef: r.intensityCoef })),
            dataset,
            editor: '当前用户',
            updatedAt: stampNow(),
          }
          if (this.drawerMode === 'create') {
            const record = Object.assign({ id: String(Date.now()) }, change)
            this.mockList.unshift(record)
            this.selectedId = record.id
            ArcoVue.Message.success('设计暴雨已新增')
          } else {
            const target = this.mockList.find((record) => record.id === editor._id)
            if (target) {
              ;['inputMode', 'distribution', 'arealInput', 'stations'].forEach((key) => { delete target[key] })
              Object.assign(target, change)
            }
            ArcoVue.Message.success('设计暴雨已保存')
          }
          this.persist()
          this.saving = false
          this.drawerVisible = false
          this.fetchData(1, this.pagination.pageSize)
        }, 220)
      },
    },
    template: `
      <div class="list-search-table-page ds-page">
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
                  <a-col :xs="24" :md="8"><a-form-item label="区域类型"><a-select v-model="form.regionType" :options="['行政区划','河区','库区']" placeholder="全部" allow-clear @change="form.regionId=''" /></a-form-item></a-col>
                  <a-col :xs="24" :md="8"><a-form-item label="适用区域"><administrative-select v-if="form.regionType==='行政区划'" v-model="form.regionId" value-mode="rainfall" placeholder="全部" /><a-select v-else v-model="form.regionId" :options="filterRegionOptions" placeholder="全部" allow-clear /></a-form-item></a-col>
                  <a-col :xs="24" :sm="isMobile ? 24 : 12" :md="8">
                    <a-form-item field="freq" label="频率">
                      <a-select v-model="form.freq" :options="freqOptions" placeholder="全部" allow-clear />
                    </a-form-item>
                  </a-col>
                  <a-col :xs="24" :sm="isMobile ? 24 : 12" :md="8">
                    <a-form-item field="duration" label="历时">
                      <a-select v-model="form.duration" :options="durationOptions" placeholder="全部" allow-clear />
                    </a-form-item>
                  </a-col>
                  <a-col :xs="24" :sm="isMobile ? 24 : 12" :md="8">
                    <a-form-item field="pattern" label="雨型">
                      <a-select v-model="form.pattern" :options="patternOptions" placeholder="全部" allow-clear />
                    </a-form-item>
                  </a-col>
                  <a-col v-show="searchExpanded" :xs="24" :sm="isMobile ? 24 : 12" :md="8">
                    <a-form-item field="keyword" label="关键词">
                      <a-input v-model="form.keyword" placeholder="编码 / 名称" allow-clear @press-enter="onSearch" />
                    </a-form-item>
                  </a-col>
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

        <a-card class="general-card ds-table-card">
          <div class="pro-toolbar">
            <h2 class="pro-menu-title">设计暴雨</h2>
            <div class="pro-toolbar-right">
              <a-button type="primary" @click="openCreate">
                <template #icon><icon-plus /></template>新增设计暴雨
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
            :scroll="{ x: 1470 }"
            :row-class="rowClass"
            row-key="id"
            @row-click="goDetail"
          >
            <template #regionText="{ record }">{{ regionText(record) }}</template>
            <template #eventTotal="{ record }"><span class="ds-num">{{ eventTotalOf(record) === null ? '—' : Number(eventTotalOf(record)).toFixed(1) }}</span></template>
            <template #inputPath="{ record }">{{ pathLabel(record) }}</template>
            <template #readiness="{ record }"><a-tag :color="readiness(record).color" size="small">{{ readiness(record).label }}</a-tag></template>
            <template #operations="{ record }">
              <a-space class="pro-table-ops" :size="4">
                <a-button type="text" size="small" @click.stop="goDetail(record)"><template #icon><icon-eye /></template>查看</a-button>
                <a-button type="text" size="small" @click.stop="openEdit(record)"><template #icon><icon-edit /></template>编辑</a-button>
                <a-popconfirm content="删除后不可恢复，确认删除该设计暴雨？" position="left" @ok="onDelete(record)">
                  <a-button type="text" status="danger" size="small" @click.stop><template #icon><icon-delete /></template>删除</a-button>
                </a-popconfirm>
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

        <a-drawer
          v-if="detailVisible && selected"
          :visible="true"
          :width="isMobile ? '100%' : 960"
          title="设计暴雨详情"
          unmount-on-close
          @cancel="closeDetail"
        >
          <div class="ds-detail-head">
            <div class="ds-detail-head-main">
              <h2 class="ds-detail-title">{{ selected.name }}</h2>
              <div class="ds-tags">
                <span class="ds-code">{{ selected.code }}</span>
                <a-tag color="arcoblue" size="small">{{ selected.freq }}</a-tag>
                <a-tag color="purple" size="small">{{ selected.duration }}</a-tag>
                <a-tag color="gray" size="small">{{ selected.pattern }}</a-tag>
                <a-tag :color="readiness(selected).color" size="small">{{ readiness(selected).label }}</a-tag>
              </div>
            </div>
            <div class="ds-version-row">
              <a-button @click="openEdit(selected)">编辑</a-button>
            </div>
          </div>

          <section class="ds-section">
            <h3 class="ds-section-title">方案信息</h3>
            <div class="pro-detail">
              <div class="pro-detail-grid">
                <div class="pro-detail-field pro-detail-field--full">
                  <div class="pro-detail-label">适用区域</div>
                  <div class="pro-detail-value">{{ regionText(selected) }}</div>
                </div>
                <div class="pro-detail-field">
                  <div class="pro-detail-label">频率</div>
                  <div class="pro-detail-value">{{ selected.freq }}</div>
                </div>
                <div class="pro-detail-field">
                  <div class="pro-detail-label">历时</div>
                  <div class="pro-detail-value">{{ selected.duration }}</div>
                </div>
                <div class="pro-detail-field">
                  <div class="pro-detail-label">时间步长</div>
                  <div class="pro-detail-value">{{ selected.step }} 小时</div>
                </div>
                <div class="pro-detail-field">
                  <div class="pro-detail-label">输入方式</div>
                  <div class="pro-detail-value">{{ pathLabel(selected) }}</div>
                </div>
                <div class="pro-detail-field">
                  <div class="pro-detail-label">场次总量 (mm)</div>
                  <div class="pro-detail-value pro-detail-value--strong">{{ eventTotalOf(selected) === null ? '不可用' : Number(eventTotalOf(selected)).toFixed(1) }}</div>
                </div>
                <div class="pro-detail-field">
                  <div class="pro-detail-label">维护人 / 时间</div>
                  <div class="pro-detail-value">{{ selected.editor }} · {{ selected.updatedAt }}</div>
                </div>
                <div class="pro-detail-field pro-detail-field--full">
                  <div class="pro-detail-label">雨型组合方式</div>
                  <div class="pro-detail-value">{{ selected.combo || '—' }}</div>
                </div>
                <div class="pro-detail-field pro-detail-field--full">
                  <div class="pro-detail-label">说明</div>
                  <div class="pro-detail-value">{{ selected.note || '—' }}</div>
                </div>
              </div>
            </div>
          </section>

          <template v-if="dataset">
            <section class="ds-section">
              <div class="ds-section-head">
                <h3 class="ds-section-title">区域降雨过程</h3>
                <span class="ds-section-meta">{{ dataset.regions.length }} 个区域 · {{ dataset.times.length }} 个时段</span>
              </div>
              <a-tabs v-model:active-key="detailRegion" type="rounded" size="small" class="ds-region-tabs">
                <a-tab-pane v-for="region in dataset.regions" :key="region.id" :title="region.name + ' · ' + num(region.total, 2) + ' mm'">
                  <div class="ds-process-grid">
                    <div class="ds-chart-wrap">
                      <rain-process-chart :series="region.series" :compare="region.pattern" :times="dataset.times" />
                      <div class="ds-legend">
                        <span class="ds-legend-item"><span class="ds-legend-dot"></span>时段雨量（mm）</span>
                        <span v-if="region.pattern.length" class="ds-legend-item"><span class="ds-legend-dot is-compare"></span>原雨型过程（mm）</span>
                      </div>
                    </div>
                    <div class="ds-process-scroll ds-result-table">
                      <table class="ds-input-table">
                        <thead><tr><th>时段</th><th>时段雨量 (mm)</th><th class="ds-intensity-col">平均雨强 (mm/h)</th><th v-if="region.pattern.length" class="ds-compare-col">原雨型 (mm)</th></tr></thead>
                        <tbody>
                          <tr v-for="(time, i) in dataset.times" :key="time">
                            <td>{{ time }}</td><td>{{ num(region.series[i]) }}</td>
                            <td class="ds-intensity-col">{{ num(region.series[i] / dataset.durations[i]) }}</td>
                            <td v-if="region.pattern.length" class="ds-compare-col">{{ num(region.pattern[i]) }}</td>
                          </tr>
                          <tr class="ds-total-row"><td>合计</td><td>{{ num(region.total, 3) }}</td><td></td><td v-if="region.pattern.length">{{ num(region.pattern.reduce((s, v) => s + Number(v), 0), 3) }}</td></tr>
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

            <section class="ds-section">
              <h3 class="ds-section-title">场次汇总</h3>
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

            <section class="ds-section">
              <h3 class="ds-section-title">采用规则</h3>
              <div class="ds-process-scroll">
                <table class="ds-input-table">
                  <thead><tr><th>区域</th><th>类型</th><th>代表站及权重</th><th>面雨量系数</th><th>雨强调整系数</th><th>计算分区</th></tr></thead>
                  <tbody>
                    <tr v-for="region in dataset.regions" :key="region.id">
                      <td>{{ region.name }}</td><td>{{ region.type }}</td><td>{{ stationText(region) }}</td>
                      <td>{{ num(region.areaCoef, 4) }}</td><td>{{ num(region.intensityCoef, 2) }}</td><td>{{ partitionName(region.partitionId) }}</td>
                    </tr>
                  </tbody>
                </table>
              </div>
            </section>
          </template>

          <template v-else>
            <a-alert type="warning" :closable="false" class="ds-legacy-alert">该资料仅有单一区域过程，缺少完整的区域降雨过程；编辑并重新生成后方可供预报采用。</a-alert>
            <section class="ds-section">
              <h3 class="ds-section-title">降雨过程</h3>
              <div v-if="legacyRows.length" class="ds-process-grid">
                <div class="ds-chart-wrap"><rain-process-chart :series="selected.series" :times="legacyTimes" /></div>
                <div class="ds-process-scroll ds-result-table">
                  <table class="ds-input-table">
                    <thead><tr><th>时段</th><th>雨量 (mm)</th><th>累计 (mm)</th></tr></thead>
                    <tbody><tr v-for="(row, i) in legacyRows" :key="i"><td>{{ row.time }}</td><td>{{ row.value }}</td><td>{{ row.cum }}</td></tr></tbody>
                  </table>
                </div>
              </div>
              <div v-else class="ds-empty"><a-empty description="尚未录入雨量时序" /></div>
            </section>
            <section v-if="selected.regions && selected.regions.length" class="ds-section">
              <h3 class="ds-section-title">原区域累计量</h3>
              <div class="ds-process-scroll">
                <table class="ds-input-table">
                  <thead><tr><th>区域</th><th>累计面雨量 (mm)</th><th>面雨量系数</th><th>雨强系数</th></tr></thead>
                  <tbody><tr v-for="row in selected.regions" :key="row.name"><td>{{ row.name }}</td><td>{{ num(row.total, 3) }}</td><td>{{ num(row.areaCoef) }}</td><td>{{ num(row.intensityCoef) }}</td></tr></tbody>
                </table>
              </div>
            </section>
          </template>

          <template #footer>
            <a-button @click="closeDetail">关闭</a-button>
            <a-button type="primary" @click="openEdit(selected)">编辑</a-button>
          </template>
        </a-drawer>

        <a-drawer
          v-if="drawerVisible"
          :visible="true"
          :width="drawerWidth"
          :title="drawerTitle"
          unmount-on-close
          @cancel="closeDrawer"
        >
          <a-form :model="editor" layout="vertical">
            <a-row :gutter="16">
              <a-col :xs="24" :sm="12">
                <a-form-item label="编码" required asterisk-position="end">
                  <a-input v-model="editor.code" placeholder="如 DS-YY-007" allow-clear />
                </a-form-item>
              </a-col>
              <a-col :xs="24" :sm="12">
                <a-form-item label="名称" required asterisk-position="end">
                  <a-input v-model="editor.name" placeholder="如 四明湖水库 24 小时设计暴雨" allow-clear />
                </a-form-item>
              </a-col>
              <a-col :xs="24" :sm="6"><a-form-item label="时间步长（分钟）" required><a-input-number :model-value="editor.step*60" :min="1" :max="1440" @update:model-value="onStepInput" /></a-form-item></a-col>
              <a-col :xs="24" :sm="6">
                <a-form-item label="频率" required asterisk-position="end">
                  <a-select v-model="editor.freq" :options="freqOptions" />
                </a-form-item>
              </a-col>
              <a-col :xs="24" :sm="6">
                <a-form-item label="历时" required asterisk-position="end">
                  <a-select v-model="editor.duration" :options="durationOptions" />
                </a-form-item>
              </a-col>
              <a-col :xs="24" :sm="6">
                <a-form-item label="雨型" required asterisk-position="end">
                  <a-select v-model="editor.pattern" :options="patternOptions" @change="onPatternChange" />
                </a-form-item>
              </a-col>
              <a-col :span="24">
                <a-form-item label="雨型组合方式">
                  <a-input v-model="editor.combo" placeholder="如 烟花雨型，按 1h 步长离散" allow-clear />
                </a-form-item>
              </a-col>
            </a-row>

            <div class="ds-sub-head">
              <span class="ds-sub-title">区域集合</span>
              ${RainfallPageTools.REGION_ADD}
            </div>
            ${RainfallPageTools.REGION_TABLE}
            <region-stations-modal v-if="stationRegion" v-model:visible="regionStationVisible" :region="stationRegion" @change="onRegionStationsChange" />

            <div class="ds-input-switch">
              <span>输入路径</span>
              <a-radio-group :model-value="editor.inputPath" @change="selectInputPath">
                <a-radio value="DESIGN_CONDITIONS">设计条件生成</a-radio>
                <a-radio value="STATION_PROCESS">站点过程换算</a-radio>
              </a-radio-group>
              <span v-if="!axisCurrent && editor.times.length" class="ds-dirty">历时或步长已变化，请重新建立时段</span>
            </div>

            <div v-if="editor.inputPath === 'DESIGN_CONDITIONS'" class="ds-design">
              <a-row :gutter="16">
                <a-col :xs="24" :sm="12">
                  <a-form-item label="总量控制方式">
                    <a-radio-group v-model="editor.design.totalControlMode" type="button" size="small">
                      <a-radio value="EVENT">场次总量控制</a-radio>
                      <a-radio value="PARTITION">分区独立填报</a-radio>
                    </a-radio-group>
                  </a-form-item>
                </a-col>
                <a-col :xs="24" :sm="12">
                  <a-form-item v-if="eventControlled" label="场次总量（mm）" required>
                    <a-input-number v-model="editor.design.targetEventTotal" :min="0" :precision="3" style="width: 100%" />
                  </a-form-item>
                  <a-form-item v-else label="场次平均累计面雨量（mm）">
                    <span class="ds-region-fixed">{{ eventTotalText }}</span>
                  </a-form-item>
                </a-col>
                <a-col :xs="24" :sm="12">
                  <a-form-item label="雨强调整系数">
                    <a-input-number v-model="editor.design.coef" :min="0.01" :step="0.1" :precision="2" style="width: 100%" />
                  </a-form-item>
                </a-col>
                <a-col :xs="24" :sm="6">
                  <div class="ds-design-action"><a-button long @click="applyIntensityCoef">应用到各区</a-button></div>
                </a-col>
                <a-col v-if="eventControlled && eventDeviation !== null && Math.abs(eventDeviation) > 0.01" :span="24">
                  <div class="ds-manual"><icon-info-circle /><span>区域分配后面积加权场次总量与输入偏差 {{ eventDeviation > 0 ? '+' : '' }}{{ eventDeviation }} mm</span><a-link @click="normalizeCoefs">归一面雨量系数</a-link></div>
                </a-col>
              </a-row>

              <div class="ds-sub-head">
                <span class="ds-sub-title">雨型时间分布</span>
                <a-space>
                  <a-button size="small" class="ds-build-intervals" @click="buildIntervals">{{ editor.times.length ? '重新建立时段' : '建立时段' }}</a-button>
                  <a-button size="small" :disabled="!editor.times.length" @click="downloadPatternTemplate">下载模板</a-button>
                  <a-button size="small" :disabled="!editor.times.length" @click="pickPatternFile">导入面雨量过程</a-button>
                </a-space>
              </div>
              <input ref="patternFile" type="file" accept=".csv,.txt" hidden @change="onPatternFile" />
              <div v-if="editor.times.length" class="ds-process-scroll">
                <table class="ds-input-table">
                  <thead><tr><th>时段</th><th>分布雨量 (mm)</th></tr></thead>
                  <tbody><tr v-for="(time, i) in editor.times" :key="time"><td>{{ time }}</td><td><a-input-number v-model="editor.design.amounts[i]" :min="0" :precision="2" size="small" :aria-label="time + '分布雨量'" /></td></tr></tbody>
                </table>
              </div>
              <a-empty v-else description="请建立时段" />
              <div class="ds-calculate">
                <span v-if="editor.result && !resultCurrent" class="ds-dirty">输入已修改，待重新生成</span>
                <a-button type="primary" :disabled="!editor.times.length" @click="generateDesign">生成各区域过程</a-button>
              </div>
              <a-alert v-if="editor.processError" type="error" :show-icon="true">{{ editor.processError }}</a-alert>
            </div>

            <template v-else>
              ${RainfallPageTools.STATION_INPUT}
            </template>

            ${RainfallPageTools.RESULT_VIEW}

            <a-form-item label="说明">
              <a-input v-model="editor.note" placeholder="用途 / 适用范围" allow-clear />
            </a-form-item>
          </a-form>
          <template #footer>
            <a-button @click="closeDrawer">取消</a-button>
            <a-button type="primary" :loading="saving" @click="onSave">保存</a-button>
          </template>
        </a-drawer>
      </div>
    `,
  }

  mountProPage({
    pageKey: 'preparation/design-storms',
    title: '设计暴雨',
    breadcrumb: true,
    pageComponent: DesignStormsPage,
  })
})()
