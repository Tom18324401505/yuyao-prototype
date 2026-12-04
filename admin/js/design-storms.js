;(function () {
  const RETURN_OPTIONS = [
    { label: '5年一遇', value: '5年一遇' },
    { label: '10年一遇', value: '10年一遇' },
    { label: '20年一遇', value: '20年一遇' },
    { label: '50年一遇', value: '50年一遇' },
    { label: '100年一遇', value: '100年一遇' },
    { label: '200年一遇', value: '200年一遇' },
  ]

  const FREQ_TO_RETURN = {
    'P=20%': '5年一遇',
    'P=10%': '10年一遇',
    'P=5%': '20年一遇',
    'P=2%': '50年一遇',
    'P=1%': '100年一遇',
    'P=0.5%': '200年一遇',
  }

  const RETURN_TO_FREQ = {
    '5年一遇': 'P=20%',
    '10年一遇': 'P=10%',
    '20年一遇': 'P=5%',
    '50年一遇': 'P=2%',
    '100年一遇': 'P=1%',
    '200年一遇': 'P=0.5%',
  }

  // 设计暴雨只导入这 7 个区域的降雨，不在系统内生成或换算。
  const IMPORT_REGIONS = [
    { id: 'zone:yaojiang', type: '流域', name: '姚江流域' },
    { id: 'admin:330281', type: '行政区划', name: '余姚市' },
    { id: 'zone:fenghui', type: '平原', name: '丰惠平原' },
    { id: 'zone:siminghu', type: '库区', name: '四明湖水库' },
    { id: 'zone:lianghui', type: '库区', name: '梁辉水库' },
    { id: 'reservoir:x-sxk-reservoir', type: '库区', name: '双溪口水库' },
    { id: 'zone:lubu', type: '库区', name: '陆埠水库' },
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
    return { returnPeriod: '', duration: '', keyword: '' }
  }

  // 默认区域为余姚市与参与水库的库区，代表站取参数预设中已配置的部分；未配置的保持为空。
  function withRuleStations(region) {
    region.stations = RainfallPageTools.defaults(region).map((s) => ({ ...s, _key: s.code }))
    return region
  }

  function importRegions() {
    return IMPORT_REGIONS.map((region) => ({ id: region.id, type: region.type, name: region.name, amount: null, series: [], total: null, pattern: [] }))
  }

  // 命名雨型只提供峰现位置，具体时段权重由历时均分后的相对位置生成。
  function patternAmounts(name, count) {
    if (!(count > 0)) return []
    if (!name || name === '平均') return Array.from({ length: count }, () => 1)
    const peakRatio = { 烟花雨型: 0.42, 菲特雨型: 0.35, 深圳暴雨: 0.55, 利奇马雨型: 0.48 }[name] || 0.4
    const peak = (count - 1) * peakRatio
    return Array.from({ length: count }, (_, index) => {
      const distance = Math.abs(index - peak) / count
      return Number(Math.exp(-distance * 8).toFixed(6))
    })
  }

  function returnLabel(record) {
    if (!record) return '—'
    if (record.returnPeriod) return record.returnPeriod
    return FREQ_TO_RETURN[record.freq] || record.freq || '—'
  }

  function emptyEditor() {
    return {
      inputPath: 'IMPORTED',
      step: 1,
      duration: '24h',
      times: [],
      durations: [],
      regions: importRegions(),
      fileName: '',
      code: '',
      name: '',
      returnPeriod: '20年一遇',
      pattern: '平均',
      coef: 1,
      basis: '',
      note: '',
      activeRegion: IMPORT_REGIONS[0].id,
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
        freqOptions: RETURN_OPTIONS,
        importRegions: IMPORT_REGIONS,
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
          { title: '重现期', dataIndex: 'returnPeriod', width: 110, slotName: 'returnPeriod' },
          { title: '历时', dataIndex: 'duration', width: 70 },
          { title: '场次总量 (mm)', dataIndex: 'eventTotal', width: 120, align: 'right', slotName: 'eventTotal' },
          { title: '更新时间', dataIndex: 'updatedAt', width: 160 },
          { title: '操作', dataIndex: 'operations', width: 200, fixed: 'right', slotName: 'operations' },
        ],
        drawerVisible: false,
        drawerMode: 'create',
        editor: emptyEditor(),
        saving: false,
        editorProcessPage: 1,
        detailProcessPage: 1,
        legacyProcessPage: 1,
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
      editorProcess() {
        return this.editor.regions.find((region) => region.id === this.editor.activeRegion) || this.editor.regions[0] || null
      },
      editorProcessRows() {
        const process = this.editorProcess
        const times = (this.editor && this.editor.times) || []
        if (!process || !process.series) return []
        return times.map((time, index) => ({
          key: time + '-' + index,
          time,
          value: this.num(process.series[index]),
        }))
      },
      editorProcessPageRows() {
        const start = (this.editorProcessPage - 1) * 8
        return this.editorProcessRows.slice(start, start + 8)
      },
      detailProcess() {
        const picked = IMPORT_REGIONS.find((region) => region.id === this.detailRegion) || IMPORT_REGIONS[0]
        const rows = (this.dataset && this.dataset.regions) || (this.selected && this.selected.regions) || []
        return rows.find((region) => region.name === picked.name) || null
      },
      detailProcessRows() {
        const process = this.detailProcess
        const times = (this.dataset && this.dataset.times) || []
        const durations = (this.dataset && this.dataset.durations) || []
        if (!process || !process.series) return []
        return times.map((time, index) => ({
          key: time + '-' + index,
          time,
          value: this.num(process.series[index]),
          intensity: this.num(durations[index] ? process.series[index] / durations[index] : null),
        }))
      },
      detailProcessPageRows() {
        const start = (this.detailProcessPage - 1) * 8
        return this.detailProcessRows.slice(start, start + 8)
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
      legacyPageRows() {
        const start = (this.legacyProcessPage - 1) * 8
        return this.legacyRows.slice(start, start + 8)
      },
    },
    watch: {
      'editor.activeRegion'() { this.editorProcessPage = 1 },
      'editor.times'() { this.editorProcessPage = 1 },
      detailRegion() { this.detailProcessPage = 1 },
      selectedId() { this.legacyProcessPage = 1 },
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
          if (form.returnPeriod && returnLabel(record) !== form.returnPeriod) return false
          if (form.duration && record.duration !== form.duration) return false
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
        this.detailRegion = IMPORT_REGIONS[0].id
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
        const source = (record.dataset && record.dataset.regions) || record.regions || []
        Object.assign(editor, {
          code: record.code,
          name: record.name,
          returnPeriod: returnLabel(record),
          pattern: record.pattern || '平均',
          coef: record.coef > 0 ? Number(record.coef) : 1,
          duration: record.duration,
          basis: record.basis || '',
          note: record.note || '',
          step: Number(record.step) || 1,
          _id: record.id,
        })
        editor.regions.forEach((region) => {
          const hit = source.find((item) => item.name === region.name)
          if (!hit) return
          if (hit.series && hit.series.length) region.series = hit.series.slice()
          if (hit.pattern && hit.pattern.length) region.pattern = hit.pattern.slice()
          if (hit.total !== undefined && hit.total !== null) {
            region.total = Number(hit.total)
            region.amount = Number(hit.total)
          }
        })
        const count = editor.regions[0] && editor.regions[0].series ? editor.regions[0].series.length : 0
        if (count) {
          editor.durations = RainfallDataset.durations(count * editor.step, editor.step)
          editor.times = RainfallDataset.timeAxis(editor.durations)
        }
        this.editor = editor
        this.drawerVisible = true
      },
      closeDrawer() {
        this.drawerVisible = false
      },
      returnText(record) {
        return returnLabel(record)
      },
      regionAmount(record, name) {
        const rows = (record && record.dataset && record.dataset.regions) || (record && record.regions) || []
        const hit = rows.find((item) => item.name === name)
        if (!hit) return null
        if (hit.series && hit.series.length) return Number(hit.series.reduce((sum, value) => sum + Number(value || 0), 0).toFixed(1))
        if (hit.total !== undefined && hit.total !== null && hit.total !== '') return Number(hit.total)
        return null
      },
      amountText(record, name) {
        const value = this.regionAmount(record, name)
        return value === null || Number.isNaN(value) ? '0.0' : value.toFixed(1)
      },
      editorAmount(region) {
        if (region.series && region.series.length) return region.series.reduce((sum, value) => sum + Number(value || 0), 0).toFixed(1)
        if (region.total !== undefined && region.total !== null && region.total !== '') return Number(region.total).toFixed(1)
        return '0.0'
      },
      downloadImportTemplate() {
        const count = RainfallDataset.durations(durationHours(this.editor.duration), this.editor.step).length
        if (!(count > 0) || count > 10000) return ArcoVue.Message.warning('请先选择有效的历时和步长')
        const header = ['时段'].concat(IMPORT_REGIONS.map((region) => region.name))
        const rows = []
        for (let i = 1; i <= count; i += 1) rows.push([i].concat(IMPORT_REGIONS.map(() => '')))
        RainfallPageTools.downloadCsv('设计暴雨区域降雨模板.csv', header, rows)
      },
      pickImportFile() {
        if (this.$refs.importFile) this.$refs.importFile.click()
      },
      onImportFile(event) {
        const file = event.target.files && event.target.files[0]
        event.target.value = ''
        if (!file) return
        const reader = new FileReader()
        reader.onload = () => {
          try {
            const series = this.parseRegionCsv(String(reader.result || ''))
            const count = series[0].length
            this.editor.regions.forEach((region, index) => {
              region.series = series[index]
              region.pattern = []
              region.total = Number(series[index].reduce((sum, value) => sum + value, 0).toFixed(1))
              region.amount = region.total
            })
            this.editor.durations = this.editor.regions[0].series.map(() => this.editor.step)
            this.editor.times = RainfallDataset.timeAxis(this.editor.durations)
            this.editor.fileName = file.name
            this.editor.inputPath = 'IMPORTED'
            this.editor.activeRegion = IMPORT_REGIONS[0].id
            ArcoVue.Message.success('已导入 ' + count + ' 个时段的区域降雨')
          } catch (error) {
            ArcoVue.Message.warning(error.message)
          }
        }
        reader.readAsText(file, 'utf-8')
      },
      parseRegionCsv(text) {
        const lines = String(text || '').replace(/^\uFEFF/, '').split(/\r?\n/).map((line) => line.trim()).filter(Boolean)
        if (lines.length < 2) throw new Error('导入文件至少包含表头和一行雨量')
        const header = lines[0].split(',').map((cell) => cell.trim())
        const indexes = IMPORT_REGIONS.map((region) => header.indexOf(region.name))
        if (indexes.some((index) => index < 0)) throw new Error('表头须包含：' + IMPORT_REGIONS.map((region) => region.name).join('、'))
        const series = IMPORT_REGIONS.map(() => [])
        lines.slice(1).forEach((line, rowIndex) => {
          const cols = line.split(',').map((cell) => cell.trim())
          indexes.forEach((col, index) => {
            if (cols[col] === '' || cols[col] === undefined) throw new Error('第 ' + (rowIndex + 2) + ' 行存在未填写的雨量')
            const value = Number(cols[col])
            if (!Number.isFinite(value) || value < 0) throw new Error('第 ' + (rowIndex + 2) + ' 行雨量须为不小于 0 的数字')
            series[index].push(value)
          })
        })
        return series
      },
      ensureAxis() {
        const list = RainfallDataset.durations(durationHours(this.editor.duration), this.editor.step)
        if (!(list.length > 0) || list.length > 10000) {
          ArcoVue.Message.warning('请先选择有效的历时和步长')
          return false
        }
        this.editor.durations = list
        this.editor.times = RainfallDataset.timeAxis(list)
        return true
      },
      convertByPattern() {
        if (!this.ensureAxis()) return
        const coef = Number(this.editor.coef)
        if (!Number.isFinite(coef) || coef <= 0) return ArcoVue.Message.warning('相关系数须大于 0')
        const missing = this.editor.regions.filter((region) => region.amount === null || region.amount === '' || !Number.isFinite(Number(region.amount)) || Number(region.amount) < 0)
        if (missing.length) return ArcoVue.Message.warning('请填写各区域降雨量')
        const amounts = patternAmounts(this.editor.pattern, this.editor.durations.length)
        try {
          this.editor.regions.forEach((region) => {
            const result = RainfallDataset.generate(region.amount, { amounts, coef }, this.editor.durations)
            region.series = result.series
            region.pattern = result.original
            region.total = Number(result.series.reduce((sum, value) => sum + value, 0).toFixed(1))
          })
          this.editor.inputPath = 'PATTERN'
          this.editor.fileName = ''
          if (!this.editor.activeRegion) this.editor.activeRegion = IMPORT_REGIONS[0].id
          ArcoVue.Message.success('已按雨型换算各区域降雨过程')
        } catch (error) {
          ArcoVue.Message.warning(error.message)
        }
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
        if (!editor.returnPeriod) return ArcoVue.Message.warning('请选择重现期')
        if (this.mockList.some((record) => record.id !== editor._id && record.code === editor.code.trim())) return ArcoVue.Message.warning('方案编码重复')
        const imported = editor.regions.every((region) => region.series && region.series.length)
        const previous = this.mockList.find((record) => record.id === editor._id)
        if (!imported && !(previous && (previous.dataset || (previous.regions && previous.regions.length)))) {
          return ArcoVue.Message.warning('请导入降雨，或填写雨量后按雨型换算')
        }
        let dataset = previous && previous.dataset
        if (imported) {
          dataset = {
            ownerType: 'design',
            inputPath: editor.inputPath === 'PATTERN' ? 'PATTERN' : 'IMPORTED',
            sourceKind: editor.inputPath === 'PATTERN' ? 'pattern' : 'region-import',
            step: Number(editor.step || 1),
            times: editor.times.slice(),
            durations: editor.durations.slice(),
            design: null,
            stationInput: [],
            regions: editor.regions.map((region) => ({
              id: region.id,
              type: region.type,
              name: region.name,
              areaCoef: 1,
              intensityCoef: 1,
              partitionId: '',
              baseTotal: null,
              stations: [],
              pattern: (region.pattern || []).slice(),
              generated: [],
              series: region.series.slice(),
              edited: false,
            })),
            partitionSet: { checkStatus: 'pending', rows: [], updatedAt: '' },
            ruleSnapshot: [],
            updatedAt: stampNow(),
          }
          RainfallDataset.finalize(dataset)
          if (dataset.validationErrors.length) return ArcoVue.Message.warning(dataset.validationErrors[0])
        }
        this.saving = true
        setTimeout(() => {
          const primary = (dataset && dataset.regions && dataset.regions[0]) || editor.regions[0]
          const change = {
            code: editor.code.trim(),
            name: editor.name.trim(),
            returnPeriod: editor.returnPeriod,
            freq: RETURN_TO_FREQ[editor.returnPeriod] || '',
            pattern: editor.pattern,
            coef: Number(editor.coef) || 1,
            duration: editor.duration,
            basis: editor.basis,
            note: editor.note,
            step: Number(editor.step || 1),
            regionId: primary.id,
            regionType: primary.type,
            region: primary.name,
            regionNames: IMPORT_REGIONS.map((region) => region.name),
            inputPath: editor.inputPath === 'PATTERN' ? 'PATTERN' : 'IMPORTED',
            times: dataset && dataset.times ? dataset.times.slice() : [],
            series: primary.series ? primary.series.slice() : [],
            regions: (dataset ? dataset.regions : editor.regions).map((region) => ({
              id: region.id,
              name: region.name,
              total: region.total,
              pattern: region.pattern || [],
              series: region.series || [],
            })),
            dataset,
            editor: '当前用户',
            updatedAt: stampNow(),
          }
          if (this.drawerMode === 'create') {
            const record = Object.assign({ id: String(Date.now()) }, change)
            this.mockList.unshift(record)
            this.selectedId = record.id
            ArcoVue.Message.success('设计暴雨已新增')
          } else if (previous) {
            Object.assign(previous, change)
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
                  <a-col :xs="24" :sm="isMobile ? 24 : 12" :md="8">
                    <a-form-item field="returnPeriod" label="重现期">
                      <a-select v-model="form.returnPeriod" :options="freqOptions" placeholder="全部" allow-clear />
                    </a-form-item>
                  </a-col>
                  <a-col :xs="24" :sm="isMobile ? 24 : 12" :md="8">
                    <a-form-item field="duration" label="历时">
                      <a-select v-model="form.duration" :options="durationOptions" placeholder="全部" allow-clear />
                    </a-form-item>
                  </a-col>
                  <a-col :xs="24" :sm="isMobile ? 24 : 12" :md="8">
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
            <template #returnPeriod="{ record }">{{ returnText(record) }}</template>
            <template #regionText="{ record }">{{ regionText(record) }}</template>
            <template #eventTotal="{ record }"><span class="ds-num">{{ eventTotalOf(record) === null ? '—' : Number(eventTotalOf(record)).toFixed(1) }}</span></template>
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
                <a-tag color="arcoblue" size="small">{{ returnText(selected) }}</a-tag>
                <a-tag color="purple" size="small">{{ selected.duration }}</a-tag>
              </div>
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
                  <div class="pro-detail-label">重现期</div>
                  <div class="pro-detail-value">{{ returnText(selected) }}</div>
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
                  <div class="pro-detail-label">来源依据</div>
                  <div class="pro-detail-value">{{ selected.basis || '—' }}</div>
                </div>
                <div class="pro-detail-field pro-detail-field--full">
                  <div class="pro-detail-label">说明</div>
                  <div class="pro-detail-value">{{ selected.note || '—' }}</div>
                </div>
                <div class="pro-detail-field">
                  <div class="pro-detail-label">场次总量 (mm)</div>
                  <div class="pro-detail-value pro-detail-value--strong">{{ eventTotalOf(selected) === null ? '不可用' : Number(eventTotalOf(selected)).toFixed(1) }}</div>
                </div>
                <div class="pro-detail-field">
                  <div class="pro-detail-label">维护人 / 时间</div>
                  <div class="pro-detail-value">{{ selected.editor }} · {{ selected.updatedAt }}</div>
                </div>
              </div>
            </div>
          </section>

          <section class="ds-section">
            <h3 class="ds-section-title">区域降雨</h3>
            <div class="ds-import-grid">
              <div
                v-for="region in importRegions"
                :key="region.id"
                class="ds-import-card"
                :class="{ 'is-active': region.id === detailRegion }"
                @click="detailRegion = region.id"
              >
                <div class="ds-import-name">{{ region.name }}</div>
                <div class="ds-import-value">{{ amountText(selected, region.name) }}<span>(mm)</span></div>
              </div>
            </div>
          </section>

          <section v-if="dataset && detailProcess && detailProcess.series && detailProcess.series.length" class="ds-section">
            <div class="ds-section-head">
              <h3 class="ds-section-title">{{ detailProcess.name }}</h3>
              <span class="ds-section-meta">{{ dataset.times.length }} 个时段</span>
            </div>
            <div class="ds-process-grid">
              <div class="ds-chart-wrap ds-chart-fill">
                <rain-process-chart :series="detailProcess.series" :compare="detailProcess.pattern" :times="dataset.times" />
              </div>
              <div class="ds-process-scroll ds-result-table">
                <a-table
                  size="small"
                  :columns="[{ title: '时段', dataIndex: 'time' }, { title: '时段雨量 (mm)', dataIndex: 'value' }, { title: '平均雨强 (mm/h)', dataIndex: 'intensity' }]"
                  :data="detailProcessPageRows"
                  :pagination="false"
                  :bordered="false"
                  row-key="key"
                />
                <div class="ds-process-total"><span>合计</span><span>{{ num(detailProcess.total, 3) }}</span></div>
                <div v-if="detailProcessRows.length > 8" class="ds-process-pager">
                  <a-pagination :total="detailProcessRows.length" :current="detailProcessPage" :page-size="8" size="small" show-total @change="page => detailProcessPage = page" />
                </div>
              </div>
            </div>
          </section>

          <template v-else>
            <a-alert type="warning" :closable="false" class="ds-legacy-alert">该资料尚未导入完整区域降雨。</a-alert>
            <section class="ds-section">
              <h3 class="ds-section-title">降雨过程</h3>
              <div v-if="legacyRows.length" class="ds-process-grid">
                <div class="ds-chart-wrap ds-chart-fill"><rain-process-chart :series="selected.series" :times="legacyTimes" /></div>
                <div class="ds-process-scroll ds-result-table">
                  <a-table
                    size="small"
                    :columns="[{ title: '时段', dataIndex: 'time' }, { title: '雨量 (mm)', dataIndex: 'value' }, { title: '累计 (mm)', dataIndex: 'cum' }]"
                    :data="legacyPageRows"
                    :pagination="false"
                    :bordered="false"
                    row-key="time"
                  />
                  <div v-if="legacyRows.length > 8" class="ds-process-pager">
                    <a-pagination :total="legacyRows.length" :current="legacyProcessPage" :page-size="8" size="small" show-total @change="page => legacyProcessPage = page" />
                  </div>
                </div>
              </div>
              <div v-else class="ds-empty"><a-empty description="尚未录入雨量时序" /></div>
            </section>
          </template>

          <template #footer>
            <a-button @click="closeDetail">关闭</a-button>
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
              <a-col :xs="24" :sm="8">
                <a-form-item label="重现期" required asterisk-position="end">
                  <a-select v-model="editor.returnPeriod" :options="freqOptions" />
                </a-form-item>
              </a-col>
              <a-col :xs="24" :sm="8">
                <a-form-item label="历时" required asterisk-position="end">
                  <a-select v-model="editor.duration" :options="durationOptions" />
                </a-form-item>
              </a-col>
              <a-col :xs="24" :sm="8">
                <a-form-item label="雨型" required asterisk-position="end">
                  <a-select v-model="editor.pattern" :options="patternOptions" />
                </a-form-item>
              </a-col>
              <a-col :xs="24" :sm="8">
                <a-form-item label="相关系数" required asterisk-position="end">
                  <a-input-number v-model="editor.coef" :min="0.01" :precision="2" style="width: 100%" />
                </a-form-item>
              </a-col>
              <a-col :xs="24" :sm="8">
                <a-form-item label="时间步长（分钟）" required>
                  <a-input-number :model-value="editor.step*60" :min="1" :max="1440" @update:model-value="onStepInput" />
                </a-form-item>
              </a-col>
              <a-col :span="24">
                <a-form-item label="来源依据">
                  <a-input v-model="editor.basis" placeholder="如 暴雨强度公式复核报告" allow-clear />
                </a-form-item>
              </a-col>
            </a-row>

            <div class="ds-sub-head">
              <span class="ds-sub-title">区域降雨</span>
              <a-space>
                <a-button size="small" @click="downloadImportTemplate">下载模板</a-button>
                <a-button size="small" @click="pickImportFile">导入降雨</a-button>
                <a-button size="small" type="primary" @click="convertByPattern">换算降雨过程</a-button>
              </a-space>
            </div>
            <input ref="importFile" type="file" accept=".csv,.txt" hidden @change="onImportFile" />
            <div class="ds-import-grid">
              <div
                v-for="region in editor.regions"
                :key="region.id"
                class="ds-import-card"
                :class="{ 'is-active': region.id === editor.activeRegion }"
                @click="editor.activeRegion = region.id"
              >
                <div class="ds-import-name">{{ region.name }}</div>
                <a-input-number
                  v-model="region.amount"
                  class="ds-import-input"
                  :min="0"
                  :precision="1"
                  hide-button
                  placeholder="0.0"
                  @click.stop
                />
                <div class="ds-import-unit">(mm)</div>
              </div>
            </div>
            <div v-if="editor.fileName" class="ds-import-file">{{ editor.fileName }}</div>
            <section v-if="editorProcess && editorProcess.series && editorProcess.series.length" class="ds-section">
              <div class="ds-section-head">
                <h3 class="ds-section-title">{{ editorProcess.name }}</h3>
                <span class="ds-section-meta">{{ editor.times.length }} 个时段</span>
              </div>
              <div class="ds-process-grid">
                <div class="ds-chart-wrap ds-chart-fill">
                  <rain-process-chart :series="editorProcess.series" :compare="editorProcess.pattern" :times="editor.times" />
                </div>
                <div class="ds-process-scroll ds-result-table">
                  <a-table
                    size="small"
                    :columns="[{ title: '时段', dataIndex: 'time' }, { title: '时段雨量 (mm)', dataIndex: 'value' }]"
                    :data="editorProcessPageRows"
                    :pagination="false"
                    :bordered="false"
                    row-key="key"
                  />
                  <div v-if="editorProcessRows.length > 8" class="ds-process-pager">
                    <a-pagination :total="editorProcessRows.length" :current="editorProcessPage" :page-size="8" size="small" show-total @change="page => editorProcessPage = page" />
                  </div>
                </div>
              </div>
            </section>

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
