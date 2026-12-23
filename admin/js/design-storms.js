;(function () {
  const RETURN_OPTIONS = [
    { label: '5年一遇（P=20%）', value: '5年一遇' },
    { label: '10年一遇（P=10%）', value: '10年一遇' },
    { label: '20年一遇（P=5%）', value: '20年一遇' },
    { label: '50年一遇（P=2%）', value: '50年一遇' },
    { label: '100年一遇（P=1%）', value: '100年一遇' },
    { label: '200年一遇（P=0.5%）', value: '200年一遇' },
    { label: '500年一遇（P=0.2%）', value: '500年一遇' },
    { label: '1000年一遇（P=0.1%）', value: '1000年一遇' },
    { label: '超标准自定义', value: '超标准自定义' },
  ]

  const FREQ_TO_RETURN = {
    'P=20%': '5年一遇',
    'P=10%': '10年一遇',
    'P=5%': '20年一遇',
    'P=2%': '50年一遇',
    'P=1%': '100年一遇',
    'P=0.5%': '200年一遇',
    'P=0.2%': '500年一遇',
    'P=0.1%': '1000年一遇',
    超标准: '超标准自定义',
  }

  const RETURN_TO_FREQ = {
    '5年一遇': 'P=20%',
    '10年一遇': 'P=10%',
    '20年一遇': 'P=5%',
    '50年一遇': 'P=2%',
    '100年一遇': 'P=1%',
    '200年一遇': 'P=0.5%',
    '500年一遇': 'P=0.2%',
    '1000年一遇': 'P=0.1%',
    超标准自定义: '超标准',
  }

  // 固定 7 个核心区域（全部必填，录入/导入口径为已含点面折减的区域面雨量）。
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
    { label: '48 h（2 d）', value: '48h' },
    { label: '72 h（3 d）', value: '3d' },
    { label: '120 h（5 d）', value: '5d' },
    { label: '168 h（7 d）', value: '7d' },
  ]

  // 水文/水动力标准离散时间步长（分钟）。
  const STEP_OPTIONS = [
    { label: '5 分钟', value: 5 },
    { label: '15 分钟', value: 15 },
    { label: '30 分钟', value: 30 },
    { label: '1 小时（60 分钟）', value: 60 },
    { label: '3 小时（180 分钟）', value: 180 },
    { label: '6 小时（360 分钟）', value: 360 },
  ]

  // 原型典型无量纲雨型锚点（含双峰/偏态特征，待模型平台核定正式典型雨型表 V-07）。
  const PATTERN_PROFILES = {
    平均: [1, 1],
    // 2021 烟花型：前期次峰 + 中后期主峰的双峰长历时分布
    烟花雨型: [0.18, 0.28, 0.52, 0.68, 0.48, 0.34, 0.30, 0.45, 0.72, 1.00, 0.92, 0.66, 0.44, 0.30, 0.20, 0.14],
    // 2013 菲特型：前偏型强单峰（冷空气叠加后主峰偏前）
    菲特雨型: [0.15, 0.32, 0.65, 0.95, 1.00, 0.82, 0.60, 0.45, 0.35, 0.28, 0.22, 0.18, 0.14, 0.11, 0.09, 0.08],
    // 深圳短历时暴雨型：中后段尖锐集中峰
    深圳暴雨: [0.10, 0.14, 0.20, 0.30, 0.46, 0.72, 1.00, 0.88, 0.56, 0.34, 0.22, 0.15, 0.11, 0.08, 0.06, 0.05],
    // 2019 利奇马型：中段非对称厚肩峰
    利奇马雨型: [0.14, 0.22, 0.36, 0.55, 0.78, 0.96, 1.00, 0.86, 0.70, 0.54, 0.40, 0.30, 0.22, 0.16, 0.12, 0.10],
  }

  const PATTERN_OPTIONS = [
    { label: '平均（均匀分布）', value: '平均' },
    { label: '烟花雨型（双峰长历时）', value: '烟花雨型' },
    { label: '菲特雨型（前偏强峰）', value: '菲特雨型' },
    { label: '深圳暴雨（中后尖峰）', value: '深圳暴雨' },
    { label: '利奇马雨型（中段偏态峰）', value: '利奇马雨型' },
  ]

  function durationHours(value) {
    const text = String(value || '').trim().toLowerCase()
    if (text.endsWith('d')) return Number(text.slice(0, -1)) * 24
    if (text.endsWith('h')) return Number(text.slice(0, -1))
    return Number(text)
  }

  function recommendedStepMinutes(duration) {
    const hours = durationHours(duration)
    if (hours <= 3) return 15
    if (hours <= 12) return 30
    return 60
  }

  function isValidStepForDuration(stepMinutes, duration) {
    const hours = durationHours(duration)
    const stepHours = Number(stepMinutes) / 60
    if (!(hours > 0) || !(stepHours > 0) || stepHours > hours + 1e-9) return false
    const count = hours / stepHours
    return count >= 1 && count <= 10000 && Math.abs(count - Math.round(count)) < 1e-6
  }

  function formatStep(stepHours) {
    const h = Number(stepHours)
    if (!Number.isFinite(h) || !(h > 0)) return '—'
    const mins = Math.round(h * 60)
    if (mins < 60) return mins + ' 分钟'
    if (mins % 60 === 0) return (mins / 60) + ' 小时'
    return mins + ' 分钟'
  }

  // 将无量纲雨型锚点线性插值到任意时段数。
  function patternAmounts(name, count) {
    if (!(count > 0)) return []
    const profile = PATTERN_PROFILES[name] || PATTERN_PROFILES.平均
    if (!name || name === '平均' || profile.length < 2) return Array.from({ length: count }, () => 1)
    if (count === 1) return [1]
    const maxIdx = profile.length - 1
    return Array.from({ length: count }, (_, index) => {
      const pos = (index / (count - 1)) * maxIdx
      const lo = Math.floor(pos)
      const hi = Math.min(maxIdx, Math.ceil(pos))
      const t = pos - lo
      const value = profile[lo] * (1 - t) + profile[hi] * t
      return Number(Math.max(0.001, value).toFixed(6))
    })
  }

  function returnLabel(record) {
    if (!record) return '—'
    if (record.returnPeriod) return record.returnPeriod
    return FREQ_TO_RETURN[record.freq] || record.freq || '—'
  }

  function returnWithFreq(record) {
    const ret = returnLabel(record)
    const freq = (record && record.freq) || RETURN_TO_FREQ[ret] || ''
    if (ret === '—') return '—'
    return freq && freq !== ret && ret !== '超标准自定义' ? ret + '（' + freq + '）' : ret
  }

  function importRegions() {
    return IMPORT_REGIONS.map((region) => ({
      id: region.id,
      type: region.type,
      name: region.name,
      amount: null,
      series: [],
      total: null,
      pattern: [],
    }))
  }

  function emptyForm() {
    return { returnPeriod: '', duration: '', keyword: '' }
  }

  function emptyEditor() {
    return {
      inputPath: 'IMPORTED',
      stepMinutes: 60,
      step: 1,
      duration: '3d',
      times: [],
      durations: [],
      regions: importRegions(),
      fileName: '',
      code: '',
      name: '',
      returnPeriod: '100年一遇',
      pattern: '烟花雨型',
      coef: 1,
      basis: '',
      note: '',
      activeTab: 'core',
      activeRegion: IMPORT_REGIONS[0].id,
      activeRiverZone: '',
      activeAdminRegion: '',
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

  function hydrateRecord(record) {
    if (window.ForecastPreparationData && typeof window.ForecastPreparationData.hydrateDesign === 'function') {
      return window.ForecastPreparationData.hydrateDesign(record)
    }
    return record
  }

  const SEED = ForecastPreparationData.seeds.designs

  const DesignStormsPage = {
    name: 'DesignStormsPage',
    components: {
      RainProcessChart: RainfallPageTools.RainProcessChart,
    },
    data() {
      const loaded = (window.MonitoringPrepStore
        ? window.MonitoringPrepStore.load(window.MonitoringPrepStore.KEYS.designStorms, SEED)
        : JSON.parse(JSON.stringify(SEED))).map(hydrateRecord)
      return {
        freqOptions: RETURN_OPTIONS,
        importRegions: IMPORT_REGIONS,
        durationOptions: DURATION_OPTIONS,
        patternOptions: PATTERN_OPTIONS,
        regionCatalog: RainfallPageTools.catalog(),
        form: emptyForm(),
        isMobile: typeof window !== 'undefined' ? window.innerWidth <= 768 : false,
        mockList: loaded,
        data: [],
        loading: false,
        pagination: { current: 1, pageSize: 10, total: 0 },
        selectedId: '',
        detailVisible: false,
        detailTab: 'core',
        detailRegion: IMPORT_REGIONS[0].id,
        detailRiverZone: '',
        detailAdminRegion: '',
        showCumulative: true,
        columns: [
          { title: '编码', dataIndex: 'code', width: 110 },
          { title: '名称', dataIndex: 'name', minWidth: 210, ellipsis: true, tooltip: true },
          { title: '重现期（频率）', dataIndex: 'returnPeriod', width: 155, slotName: 'returnPeriod' },
          { title: '历时 / 步长', dataIndex: 'duration', width: 130, slotName: 'durationStep' },
          { title: '录入方式', dataIndex: 'inputPath', width: 115, slotName: 'inputPath' },
          { title: '场次总量 (mm)', dataIndex: 'eventTotal', width: 125, align: 'right', slotName: 'eventTotal' },
          { title: '更新时间', dataIndex: 'updatedAt', width: 155 },
          { title: '操作', dataIndex: 'operations', width: 185, fixed: 'right', slotName: 'operations' },
        ],
        drawerVisible: false,
        drawerMode: 'create',
        editor: emptyEditor(),
        saving: false,
        editorProcessPage: 1,
        detailProcessPage: 1,
      }
    },
    computed: {
      drawerWidth() {
        return this.isMobile ? '100%' : Math.min(1160, window.innerWidth - 80)
      },
      drawerTitle() {
        return this.drawerMode === 'create' ? '新增设计暴雨' : '编辑设计暴雨'
      },
      availableStepOptions() {
        return STEP_OPTIONS.filter((opt) => isValidStepForDuration(opt.value, this.editor.duration))
      },
      selected() {
        return this.mockList.find((record) => record.id === this.selectedId) || null
      },
      dataset() {
        return (this.selected && this.selected.dataset) || null
      },
      summary() {
        return (this.dataset && this.dataset.summary) || { available: false, reason: '数据集尚未完成校核', totalArea: null, eventMeanTotal: null }
      },
      // 详情抽屉空间分配结果：优先读保存时固化的 allocation 快照，旧种子未固化时按当前预报计算参数实时预览并标明。
      detailAllocation() {
        if (!this.dataset) return null
        if (this.dataset.allocation && this.dataset.allocation.riverZones && this.dataset.allocation.adminRegions) {
          return Object.assign({ isSnapshot: true }, this.dataset.allocation)
        }
        const city = (this.dataset.regions || []).find((r) => r.id === 'admin:330281' || r.name === '余姚市')
        if (!city || !Array.isArray(city.series) || !city.series.length) return null
        const live = RainfallDataset.allocateFromCity(city.series, this.dataset.durations || [], this.regionCatalog)
        return live ? Object.assign({ isSnapshot: false }, live) : null
      },
      detailActiveTarget() {
        if (!this.dataset) return null
        if (this.detailTab === 'core') {
          const picked = IMPORT_REGIONS.find((r) => r.id === this.detailRegion) || IMPORT_REGIONS[0]
          const row = (this.dataset.regions || []).find((r) => r.id === picked.id || r.name === picked.name)
          return row ? { ...row, sourceKind: 'core' } : null
        }
        const alloc = this.detailAllocation
        if (!alloc) return null
        const group = this.detailTab === 'river' ? alloc.riverZones : alloc.adminRegions
        const activeId = this.detailTab === 'river' ? this.detailRiverZone : this.detailAdminRegion
        const hit = (group.items || []).find((item) => item.id === activeId) || (group.items || [])[0]
        return hit ? { ...hit, sourceKind: this.detailTab } : null
      },
      detailMetrics() {
        const target = this.detailActiveTarget
        if (!target || !Array.isArray(target.series) || !target.series.length || !this.dataset) return null
        return RainfallDataset.hydroMetrics(target.series, this.dataset.durations || [], this.dataset.times || [])
      },
      detailProcessRows() {
        const target = this.detailActiveTarget
        const times = (this.dataset && this.dataset.times) || []
        const durations = (this.dataset && this.dataset.durations) || []
        if (!target || !Array.isArray(target.series) || !target.series.length) return []
        let cum = 0
        return times.map((time, index) => {
          const val = Number(target.series[index] || 0)
          cum += val
          return {
            key: time + '-' + index,
            time,
            value: this.num(val, 2),
            intensity: this.num(durations[index] > 0 ? val / durations[index] : null, 2),
            cum: this.num(cum, 2),
          }
        })
      },
      detailProcessPageRows() {
        const start = (this.detailProcessPage - 1) * 8
        return this.detailProcessRows.slice(start, start + 8)
      },
      // 编辑抽屉：根据当前「余姚市」面雨量过程实时计算 6 河区与 21 行政区划分配预览。
      editorAllocation() {
        const city = (this.editor.regions || []).find((r) => r.id === 'admin:330281')
        if (!city || !Array.isArray(city.series) || !city.series.length || !this.editor.durations.length) return null
        return RainfallDataset.allocateFromCity(city.series, this.editor.durations, this.regionCatalog)
      },
      editorActiveTarget() {
        if (this.editor.activeTab === 'core') {
          const hit = (this.editor.regions || []).find((r) => r.id === this.editor.activeRegion) || this.editor.regions[0]
          return hit ? { ...hit, sourceKind: 'core' } : null
        }
        const alloc = this.editorAllocation
        if (!alloc) return null
        const group = this.editor.activeTab === 'river' ? alloc.riverZones : alloc.adminRegions
        const activeId = this.editor.activeTab === 'river' ? this.editor.activeRiverZone : this.editor.activeAdminRegion
        const hit = (group.items || []).find((item) => item.id === activeId) || (group.items || [])[0]
        return hit ? { ...hit, sourceKind: this.editor.activeTab } : null
      },
      editorMetrics() {
        const target = this.editorActiveTarget
        if (!target || !Array.isArray(target.series) || !target.series.length || !this.editor.durations.length) return null
        return RainfallDataset.hydroMetrics(target.series, this.editor.durations, this.editor.times)
      },
      editorProcessRows() {
        const target = this.editorActiveTarget
        const times = (this.editor && this.editor.times) || []
        const durations = (this.editor && this.editor.durations) || []
        if (!target || !Array.isArray(target.series) || !target.series.length) return []
        let cum = 0
        return times.map((time, index) => {
          const val = Number(target.series[index] || 0)
          cum += val
          return {
            key: time + '-' + index,
            time,
            value: this.num(val, 2),
            intensity: this.num(durations[index] > 0 ? val / durations[index] : null, 2),
            cum: this.num(cum, 2),
          }
        })
      },
      editorProcessPageRows() {
        const start = (this.editorProcessPage - 1) * 8
        return this.editorProcessRows.slice(start, start + 8)
      },
    },
    watch: {
      'editor.activeTab'() { this.editorProcessPage = 1 },
      'editor.activeRegion'() { this.editorProcessPage = 1 },
      'editor.activeRiverZone'() { this.editorProcessPage = 1 },
      'editor.activeAdminRegion'() { this.editorProcessPage = 1 },
      'editor.times'() { this.editorProcessPage = 1 },
      detailTab() { this.detailProcessPage = 1 },
      detailRegion() { this.detailProcessPage = 1 },
      detailRiverZone() { this.detailProcessPage = 1 },
      detailAdminRegion() { this.detailProcessPage = 1 },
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
      num(value, digits = 2) {
        return RainfallDataset.valid(value) ? Number(Number(value).toFixed(digits)) : '—'
      },
      formatStep,
      returnText(record) {
        return returnWithFreq(record)
      },
      pathLabel(record) {
        const key = (record && record.dataset && record.dataset.inputPath) || (record && record.inputPath) || ''
        return RainfallDataset.PATH[key] || (key === 'PATTERN' ? '雨型换算' : '区域降雨导入')
      },
      persist() {
        if (window.MonitoringPrepStore) {
          window.MonitoringPrepStore.save(window.MonitoringPrepStore.KEYS.designStorms, this.mockList)
        }
      },
      eventTotalOf(record) {
        if (record && record.dataset) {
          return record.dataset.summary && record.dataset.summary.available ? record.dataset.summary.eventMeanTotal : null
        }
        return null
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
        return value === null || Number.isNaN(value) ? '—' : value.toFixed(1)
      },
      filterRows() {
        const form = this.form
        return this.mockList.filter((record) => {
          if (form.returnPeriod && returnLabel(record) !== form.returnPeriod) return false
          if (form.duration && record.duration !== form.duration) return false
          const keyword = String(form.keyword || '').trim()
          if (keyword && String(record.code).indexOf(keyword) === -1 && String(record.name).indexOf(keyword) === -1) return false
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
        if (!this.selected && list.length) this.selectedId = list[0].id
      },
      onSearch() {
        this.fetchData(1, this.pagination.pageSize)
      },
      onReset() {
        this.form = emptyForm()
        this.fetchData(1, this.pagination.pageSize)
      },
      onPageChange(page) {
        this.fetchData(page, this.pagination.pageSize)
      },
      onPageSizeChange(pageSize) {
        this.fetchData(1, pageSize)
      },
      onRefreshTable() {
        this.regionCatalog = RainfallPageTools.catalog()
        this.fetchData(this.pagination.current, this.pagination.pageSize)
        ArcoVue.Message.success('已刷新')
      },
      rowClass(record) {
        return record.id === this.selectedId ? 'is-selected-row' : ''
      },
      goDetail(record) {
        this.selectedId = record.id
        this.detailTab = 'core'
        this.detailRegion = IMPORT_REGIONS[0].id
        this.detailRiverZone = ''
        this.detailAdminRegion = ''
        this.detailProcessPage = 1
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
        ArcoVue.Message.success('已删除 ' + record.name + '（已采用的历史预报任务副本不受影响）')
        this.fetchData(1, this.pagination.pageSize)
      },
      openCreate() {
        this.regionCatalog = RainfallPageTools.catalog()
        this.drawerMode = 'create'
        this.editor = emptyEditor()
        this.editor.code = nextCode(this.mockList)
        this.drawerVisible = true
      },
      openEdit(record) {
        this.regionCatalog = RainfallPageTools.catalog()
        this.drawerMode = 'edit'
        const editor = emptyEditor()
        const source = (record.dataset && record.dataset.regions) || record.regions || []
        const stepHours = Number(record.step) || 1
        const stepMinutes = Math.round(stepHours * 60)
        Object.assign(editor, {
          code: record.code,
          name: record.name,
          returnPeriod: returnLabel(record),
          pattern: PATTERN_PROFILES[record.pattern] ? record.pattern : '烟花雨型',
          coef: record.coef >= 0.2 && record.coef <= 5 ? Number(record.coef) : 1,
          duration: record.duration,
          basis: record.basis || '',
          note: record.note || '',
          step: stepHours,
          stepMinutes: isValidStepForDuration(stepMinutes, record.duration) ? stepMinutes : recommendedStepMinutes(record.duration),
          inputPath: (record.dataset && record.dataset.inputPath) || record.inputPath || 'IMPORTED',
          _id: record.id,
        })
        editor.step = editor.stepMinutes / 60
        editor.regions.forEach((region) => {
          const hit = source.find((item) => item.id === region.id || item.name === region.name)
          if (!hit) return
          if (hit.series && hit.series.length) region.series = hit.series.slice()
          if (hit.pattern && hit.pattern.length) region.pattern = hit.pattern.slice()
          if (hit.total !== undefined && hit.total !== null) {
            region.total = Number(hit.total)
            region.amount = Number(Number(hit.total).toFixed(1))
          }
        })
        if (record.dataset && Array.isArray(record.dataset.durations) && record.dataset.durations.length) {
          editor.durations = record.dataset.durations.slice()
          editor.times = (record.dataset.times && record.dataset.times.length)
            ? record.dataset.times.slice()
            : RainfallDataset.timeAxis(editor.durations)
        } else {
          const count = editor.regions[0] && editor.regions[0].series ? editor.regions[0].series.length : 0
          if (count) {
            editor.durations = RainfallDataset.durations(count * editor.step, editor.step)
            editor.times = RainfallDataset.timeAxis(editor.durations)
          }
        }
        this.editor = editor
        this.drawerVisible = true
      },
      closeDrawer() {
        this.drawerVisible = false
      },
      onDurationChange(duration) {
        if (!isValidStepForDuration(this.editor.stepMinutes, duration)) {
          this.editor.stepMinutes = recommendedStepMinutes(duration)
          this.editor.step = this.editor.stepMinutes / 60
          ArcoVue.Message.info('已按所选历时自动调整步长为 ' + formatStep(this.editor.step))
        }
        this.clearStaleSeries()
      },
      onStepMinutesChange(minutes) {
        this.editor.stepMinutes = Number(minutes)
        this.editor.step = Number(minutes) / 60
        this.clearStaleSeries()
      },
      // 修改历时或步长后，若已有过程与新时段数不匹配，清空旧过程避免「标 24h 存 6h」错配。
      clearStaleSeries() {
        const expected = RainfallDataset.durations(durationHours(this.editor.duration), this.editor.step).length
        const current = this.editor.durations.length
        if (current > 0 && current !== expected) {
          this.editor.durations = []
          this.editor.times = []
          this.editor.fileName = ''
          this.editor.regions.forEach((r) => { r.series = []; r.pattern = []; r.total = null })
          this.editor.activeTab = 'core'
          ArcoVue.Message.info('历时或步长已变更，请重新导入模板或换算降雨过程')
        }
      },
      ensureAxis() {
        if (!isValidStepForDuration(this.editor.stepMinutes, this.editor.duration)) {
          ArcoVue.Message.warning('时间步长须不超过历时且能整除历时')
          return false
        }
        const list = RainfallDataset.durations(durationHours(this.editor.duration), this.editor.step)
        if (!(list.length > 0) || list.length > 10000) {
          ArcoVue.Message.warning('请先选择有效的历时和步长')
          return false
        }
        this.editor.durations = list
        this.editor.times = RainfallDataset.timeAxis(list)
        return true
      },
      downloadImportTemplate() {
        if (!this.ensureAxis()) return
        const header = ['时段'].concat(IMPORT_REGIONS.map((region) => region.name))
        const rows = this.editor.times.map((label) => [label].concat(IMPORT_REGIONS.map(() => '')))
        RainfallPageTools.downloadCsv('设计暴雨7区域降雨模板_' + this.editor.duration + '_' + this.editor.stepMinutes + 'min.csv', header, rows)
      },
      pickImportFile() {
        if (!this.ensureAxis()) return
        if (this.$refs.importFile) this.$refs.importFile.click()
      },
      onImportFile(event) {
        const file = event.target.files && event.target.files[0]
        event.target.value = ''
        if (!file) return
        const reader = new FileReader()
        reader.onload = () => {
          try {
            if (!this.ensureAxis()) return
            const series = this.parseRegionCsv(String(reader.result || ''), this.editor.times)
            const count = series[0].length
            this.editor.regions.forEach((region, index) => {
              region.series = series[index]
              region.pattern = []
              region.total = Number(series[index].reduce((sum, value) => sum + value, 0).toFixed(2))
              region.amount = Number(region.total.toFixed(1))
            })
            this.editor.fileName = file.name
            this.editor.inputPath = 'IMPORTED'
            this.editor.activeTab = 'core'
            this.editor.activeRegion = IMPORT_REGIONS[0].id
            ArcoVue.Message.success('已导入 7 区域共 ' + count + ' 个时段的降雨过程')
          } catch (error) {
            ArcoVue.Message.warning(error.message)
          }
        }
        reader.readAsText(file, 'utf-8')
      },
      parseRegionCsv(text, expectedTimes) {
        const lines = String(text || '').replace(/^\uFEFF/, '').split(/\r?\n/).map((line) => line.trim()).filter(Boolean)
        if (lines.length < 2) throw new Error('导入文件至少包含表头和一行雨量')
        const splitRow = (line) => line.split(/[,，\t]/).map((cell) => cell.trim())
        const header = splitRow(lines[0])
        const indexes = IMPORT_REGIONS.map((region) => header.indexOf(region.name))
        const missingCols = IMPORT_REGIONS.filter((_, i) => indexes[i] < 0).map((r) => r.name)
        if (missingCols.length) throw new Error('表头缺少必填区域列：' + missingCols.join('、'))
        const dataLines = lines.slice(1)
        if (dataLines.length !== expectedTimes.length) {
          throw new Error('数据行数（' + dataLines.length + ' 行）与当前历时/步长时段数（' + expectedTimes.length + ' 时段）不一致，请使用当前模板')
        }
        const series = IMPORT_REGIONS.map(() => [])
        const seenLabels = new Set()
        dataLines.forEach((line, rowIndex) => {
          const cols = splitRow(line)
          const firstCol = RainfallPageTools.normalizeLabel(cols[0])
          if (!firstCol) throw new Error('第 ' + (rowIndex + 2) + ' 行缺少时段标识')
          if (seenLabels.has(firstCol)) throw new Error('第 ' + (rowIndex + 2) + ' 行存在重复时段：' + firstCol)
          seenLabels.add(firstCol)
          const expectedLabel = RainfallPageTools.normalizeLabel(expectedTimes[rowIndex])
          if (firstCol !== String(rowIndex + 1) && firstCol !== expectedLabel) {
            throw new Error('第 ' + (rowIndex + 2) + ' 行时段（' + firstCol + '）与模板时段（' + expectedLabel + '）不一致')
          }
          indexes.forEach((col, index) => {
            if (cols[col] === '' || cols[col] === undefined) {
              throw new Error('第 ' + (rowIndex + 2) + ' 行「' + IMPORT_REGIONS[index].name + '」雨量为空（7 区域全部必填）')
            }
            const value = Number(cols[col])
            if (!Number.isFinite(value) || value < 0) {
              throw new Error('第 ' + (rowIndex + 2) + ' 行「' + IMPORT_REGIONS[index].name + '」雨量须为不小于 0 的数字')
            }
            series[index].push(value)
          })
        })
        return series
      },
      convertByPattern() {
        if (!this.ensureAxis()) return
        const coef = Number(this.editor.coef)
        if (!Number.isFinite(coef) || coef < 0.2 || coef > 5) {
          return ArcoVue.Message.warning('雨强调整系数须在 0.20 – 5.00 之间')
        }
        const missing = this.editor.regions.filter(
          (region) => region.amount === null || region.amount === '' || !Number.isFinite(Number(region.amount)) || Number(region.amount) < 0
        )
        if (missing.length) {
          return ArcoVue.Message.warning('7 个核心区域全部必填，请补充：' + missing.map((r) => r.name).join('、'))
        }
        const runConvert = () => {
          const amounts = patternAmounts(this.editor.pattern, this.editor.durations.length)
          try {
            this.editor.regions.forEach((region) => {
              const result = RainfallDataset.generate(Number(region.amount), { amounts, coef }, this.editor.durations)
              region.series = result.series
              region.pattern = result.original
              region.total = Number(result.series.reduce((sum, value) => sum + value, 0).toFixed(2))
            })
            this.editor.inputPath = 'PATTERN'
            this.editor.fileName = ''
            if (!this.editor.activeRegion) this.editor.activeRegion = IMPORT_REGIONS[0].id
            ArcoVue.Message.success('已按「' + this.editor.pattern + '」（雨强调整系数 ' + coef.toFixed(2) + '）换算 7 区域降雨过程')
          } catch (error) {
            ArcoVue.Message.warning(error.message)
          }
        }
        const hasImported = this.editor.inputPath === 'IMPORTED' && this.editor.regions.some((r) => r.series && r.series.length)
        if (hasImported) {
          ArcoVue.Modal.confirm({
            title: '覆盖已导入降雨过程',
            content: '当前方案已有导入的逐时段降雨过程，按雨型换算将覆盖原有逐时段过程，是否继续？',
            okText: '确认覆盖',
            cancelText: '取消',
            onOk: runConvert,
          })
          return
        }
        runConvert()
      },
      openRulesPage() {
        window.open('./data-preparation-rules.html?tab=rainfall', '_blank')
      },
      // 水文合理性软校核：防误将累计雨量表或 0.1mm 整数导入为时段雨量。
      collectSanityWarnings(regions, durations) {
        const warnings = []
        regions.forEach((region) => {
          const m = RainfallDataset.hydroMetrics(region.series, durations, [])
          if (m.peakIntensity > 150) {
            warnings.push(region.name + ' 峰值时段雨强达 ' + m.peakIntensity + ' mm/h（超过 150 mm/h 常见极值参考）')
          }
          if (m.max24h !== null && m.max24h > 600) {
            warnings.push(region.name + ' 最大 24h 雨量达 ' + m.max24h + ' mm（超过 600 mm 历史极值参考）')
          }
        })
        return warnings
      },
      onSave() {
        const editor = this.editor
        if (!String(editor.code || '').trim()) return ArcoVue.Message.warning('请填写方案编码')
        if (!String(editor.name || '').trim()) return ArcoVue.Message.warning('请填写方案名称')
        if (!editor.returnPeriod) return ArcoVue.Message.warning('请选择重现期')
        if (!isValidStepForDuration(editor.stepMinutes, editor.duration)) return ArcoVue.Message.warning('时间步长与历时不匹配，请重新选择')
        if (this.mockList.some((record) => record.id !== editor._id && record.code === editor.code.trim())) {
          return ArcoVue.Message.warning('方案编码重复')
        }
        const expectedCount = RainfallDataset.durations(durationHours(editor.duration), editor.step).length
        const missingRegions = editor.regions.filter((r) => !Array.isArray(r.series) || r.series.length !== expectedCount)
        if (missingRegions.length) {
          return ArcoVue.Message.warning('7 个核心区域全部必填且须完成过程生成或导入，缺失：' + missingRegions.map((r) => r.name).join('、'))
        }
        const warnings = this.collectSanityWarnings(editor.regions, editor.durations)
        if (warnings.length) {
          ArcoVue.Modal.confirm({
            title: '水文量级复核提醒',
            content: '检测到以下异常高值，请核对单位（mm）及是否误将累计读数当作时段雨量：' + warnings.slice(0, 3).join('；') + '。确认无误后仍可保存。',
            okText: '确认无误并保存',
            cancelText: '返回检查',
            onOk: () => this.commitSave(),
          })
          return
        }
        this.commitSave()
      },
      commitSave() {
        const editor = this.editor
        const previous = this.mockList.find((record) => record.id === editor._id)
        const partitionSet = RainfallDataset.loadPartitions()
        const catalog = RainfallPageTools.catalog()
        const regionRows = editor.regions.map((region) => {
          const param = RainfallDataset.regionParam(region.id)
          const total = Number(region.series.reduce((sum, v) => sum + Number(v || 0), 0).toFixed(6))
          return {
            id: region.id,
            type: region.type,
            name: region.name,
            areaCoef: param.areaCoef,
            intensityCoef: editor.inputPath === 'PATTERN' ? Number(editor.coef) || 1 : param.intensityCoef,
            area: param.area,
            partitionId: param.partitionId || '',
            baseTotal: total,
            stations: [],
            pattern: (region.pattern || []).slice(),
            generated: editor.inputPath === 'PATTERN' ? region.series.slice() : [],
            series: region.series.slice(),
            edited: false,
          }
        })
        const cityRow = regionRows.find((r) => r.id === 'admin:330281')
        const allocation = cityRow ? RainfallDataset.allocateFromCity(cityRow.series, editor.durations, catalog) : null
        const dataset = {
          ownerType: 'design',
          inputPath: editor.inputPath === 'PATTERN' ? 'PATTERN' : 'IMPORTED',
          sourceKind: editor.inputPath === 'PATTERN' ? 'pattern' : 'region-import',
          step: Number(editor.step || 1),
          times: editor.times.slice(),
          durations: editor.durations.slice(),
          design: editor.inputPath === 'PATTERN' ? { pattern: editor.pattern, intensityCoef: Number(editor.coef) || 1 } : null,
          stationInput: [],
          regions: regionRows,
          partitionSet: RainfallDataset.clone(partitionSet),
          allocation,
          ruleSnapshot: RainfallDataset.ruleSnapshot(regionRows),
          updatedAt: stampNow(),
        }
        RainfallDataset.finalize(dataset)
        if (dataset.validationErrors.length) return ArcoVue.Message.warning(dataset.validationErrors[0])

        this.saving = true
        setTimeout(() => {
          const primary = cityRow || dataset.regions[0]
          const change = {
            code: editor.code.trim(),
            name: editor.name.trim(),
            returnPeriod: editor.returnPeriod,
            freq: RETURN_TO_FREQ[editor.returnPeriod] || '',
            pattern: editor.inputPath === 'PATTERN' ? editor.pattern : '自定义导入',
            coef: editor.inputPath === 'PATTERN' ? (Number(editor.coef) || 1) : 1,
            duration: editor.duration,
            basis: editor.basis,
            note: editor.note,
            step: Number(editor.step || 1),
            regionId: primary.id,
            regionType: primary.type,
            region: primary.name,
            regionNames: IMPORT_REGIONS.map((region) => region.name),
            inputPath: dataset.inputPath,
            times: dataset.times.slice(),
            series: primary.series.slice(),
            regions: dataset.regions.map((region) => ({
              id: region.id,
              name: region.name,
              total: Number(region.total.toFixed(1)),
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
            ArcoVue.Message.success('设计暴雨已新增（已固化 7 核心区域及河区/行政区划分配结果）')
          } else if (previous) {
            Object.assign(previous, change)
            ArcoVue.Message.success('设计暴雨已保存')
          }
          this.persist()
          this.saving = false
          this.drawerVisible = false
          this.fetchData(1, this.pagination.pageSize)
        }, 180)
      },
    },
    template: `
      <div class="list-search-table-page ds-page">
        <a-card class="general-card pro-page-card">
          <a-row class="pro-search-panel">
            <a-col :flex="isMobile ? '100%' : 1">
              <a-form
                class="pro-search-form"
                :model="form"
                :layout="isMobile ? 'vertical' : 'horizontal'"
                :label-col-props="isMobile ? undefined : { flex: '5em' }"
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
            :scroll="{ x: 1180 }"
            :row-class="rowClass"
            row-key="id"
            @row-click="goDetail"
          >
            <template #returnPeriod="{ record }">{{ returnText(record) }}</template>
            <template #durationStep="{ record }">{{ record.duration }} / {{ formatStep(record.step) }}</template>
            <template #inputPath="{ record }">
              <a-tag :color="record.inputPath === 'PATTERN' ? 'arcoblue' : 'green'" size="small">{{ pathLabel(record) }}</a-tag>
            </template>
            <template #eventTotal="{ record }">
              <span class="ds-num">{{ eventTotalOf(record) === null ? '—' : Number(eventTotalOf(record)).toFixed(1) }}</span>
            </template>
            <template #operations="{ record }">
              <a-space class="pro-table-ops" :size="4">
                <a-button type="text" size="small" @click.stop="goDetail(record)"><template #icon><icon-eye /></template>查看</a-button>
                <a-button type="text" size="small" @click.stop="openEdit(record)"><template #icon><icon-edit /></template>编辑</a-button>
                <a-popconfirm content="删除后不可恢复（不影响已采用的预报副本），确认删除？" position="left" @ok="onDelete(record)">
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
          :width="isMobile ? '100%' : 1040"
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
                <a-tag color="purple" size="small">{{ selected.duration }} · {{ formatStep(selected.step) }}</a-tag>
                <a-tag :color="selected.inputPath === 'PATTERN' ? 'cyan' : 'green'" size="small">{{ pathLabel(selected) }}</a-tag>
              </div>
            </div>
          </div>

          <section class="ds-section">
            <h3 class="ds-section-title">方案信息</h3>
            <div class="pro-detail">
              <div class="pro-detail-grid">
                <div class="pro-detail-field">
                  <div class="pro-detail-label">重现期（频率）</div>
                  <div class="pro-detail-value">{{ returnText(selected) }}</div>
                </div>
                <div class="pro-detail-field">
                  <div class="pro-detail-label">历时 / 时间步长</div>
                  <div class="pro-detail-value">{{ selected.duration }} / {{ formatStep(selected.step) }}</div>
                </div>
                <div class="pro-detail-field">
                  <div class="pro-detail-label">场次总量 (mm)</div>
                  <div class="pro-detail-value pro-detail-value--strong">
                    {{ eventTotalOf(selected) === null ? '不可用（' + summary.reason + '）' : Number(eventTotalOf(selected)).toFixed(1) + ' mm（面积加权）' }}
                  </div>
                </div>
                <div class="pro-detail-field">
                  <div class="pro-detail-label">雨型 / 雨强调整系数</div>
                  <div class="pro-detail-value">{{ selected.inputPath === 'PATTERN' ? (selected.pattern + ' / ' + Number(selected.coef || 1).toFixed(2)) : '按 7 区域模板导入' }}</div>
                </div>
                <div class="pro-detail-field">
                  <div class="pro-detail-label">数据口径</div>
                  <div class="pro-detail-value">区域面雨量（已含点面折减）</div>
                </div>
                <div class="pro-detail-field">
                  <div class="pro-detail-label">维护人 / 时间</div>
                  <div class="pro-detail-value">{{ selected.editor }} · {{ selected.updatedAt }}</div>
                </div>
                <div class="pro-detail-field pro-detail-field--full">
                  <div class="pro-detail-label">来源依据</div>
                  <div class="pro-detail-value">{{ selected.basis || '—' }}</div>
                </div>
                <div class="pro-detail-field pro-detail-field--full">
                  <div class="pro-detail-label">说明</div>
                  <div class="pro-detail-value">{{ selected.note || '—' }}</div>
                </div>
              </div>
            </div>
          </section>

          <section class="ds-section">
            <div class="ds-section-head">
              <h3 class="ds-section-title">区域降雨与空间分配</h3>
              <a-button size="mini" type="text" @click="openRulesPage">配置预报计算参数</a-button>
            </div>
            <a-tabs v-model:active-key="detailTab" size="small" class="ds-region-tabs">
              <a-tab-pane key="core" title="核心 7 区域（必填）">
                <div class="ds-import-grid">
                  <div
                    v-for="region in importRegions"
                    :key="region.id"
                    class="ds-import-card"
                    :class="{ 'is-active': region.id === detailRegion }"
                    @click="detailRegion = region.id"
                  >
                    <div class="ds-import-name">{{ region.name }}</div>
                    <div class="ds-import-value">{{ amountText(selected, region.name) }}<span>mm</span></div>
                  </div>
                </div>
              </a-tab-pane>

              <a-tab-pane key="river" :title="'河区分配（' + (detailAllocation ? detailAllocation.riverZones.items.length : 0) + '）'">
                <template v-if="detailAllocation && detailAllocation.riverZones.items.length">
                  <div class="ds-alloc-bar">
                    <a-tag :color="detailAllocation.riverZones.closureMode === 'area-weighted' ? 'green' : 'orange'" size="small">
                      {{ detailAllocation.riverZones.closureLabel }}
                    </a-tag>
                    <span class="ds-alloc-meta">
                      基准：余姚市 {{ detailAllocation.riverZones.cityTotal }} mm
                      <template v-if="detailAllocation.riverZones.closureMode === 'area-weighted'">
                        · 分配加权均值 {{ detailAllocation.riverZones.allocatedMeanTotal }} mm（闭合误差 {{ detailAllocation.riverZones.closureError }} mm）
                      </template>
                      <template v-else>
                        · 尚有 {{ detailAllocation.riverZones.missingAreaCount }} 个河区未配置面积
                      </template>
                      · {{ detailAllocation.isSnapshot ? '采用保存时参数快照' : '按当前预报计算参数实时预览' }}
                    </span>
                  </div>
                  <div class="ds-alloc-grid">
                    <div
                      v-for="item in detailAllocation.riverZones.items"
                      :key="item.id"
                      class="ds-import-card"
                      :class="{ 'is-active': detailActiveTarget && detailActiveTarget.id === item.id }"
                      @click="detailRiverZone = item.id"
                    >
                      <div class="ds-import-name">{{ item.name }}</div>
                      <div class="ds-import-value">{{ item.total.toFixed(1) }}<span>mm</span></div>
                      <div class="ds-param-meta">系数 {{ item.areaCoef.toFixed(2) }} · 实际比 {{ item.effectiveRatio.toFixed(2) }}</div>
                    </div>
                  </div>
                </template>
                <a-empty v-else description="暂无河区分配数据" />
              </a-tab-pane>

              <a-tab-pane key="admin" :title="'行政区划分配（' + (detailAllocation ? detailAllocation.adminRegions.items.length : 0) + '）'">
                <template v-if="detailAllocation && detailAllocation.adminRegions.items.length">
                  <div class="ds-alloc-bar">
                    <a-tag :color="detailAllocation.adminRegions.closureMode === 'area-weighted' ? 'green' : 'orange'" size="small">
                      {{ detailAllocation.adminRegions.closureLabel }}
                    </a-tag>
                    <span class="ds-alloc-meta">
                      基准：余姚市 {{ detailAllocation.adminRegions.cityTotal }} mm
                      <template v-if="detailAllocation.adminRegions.closureMode === 'area-weighted'">
                        · 分配加权均值 {{ detailAllocation.adminRegions.allocatedMeanTotal }} mm（闭合误差 {{ detailAllocation.adminRegions.closureError }} mm）
                      </template>
                      <template v-else>
                        · 尚有 {{ detailAllocation.adminRegions.missingAreaCount }} 个乡镇/街道未配置面积
                      </template>
                      · {{ detailAllocation.isSnapshot ? '采用保存时参数快照' : '按当前预报计算参数实时预览' }}
                    </span>
                  </div>
                  <div class="ds-alloc-grid ds-alloc-grid--compact">
                    <div
                      v-for="item in detailAllocation.adminRegions.items"
                      :key="item.id"
                      class="ds-import-card"
                      :class="{ 'is-active': detailActiveTarget && detailActiveTarget.id === item.id }"
                      @click="detailAdminRegion = item.id"
                    >
                      <div class="ds-import-name">{{ item.name }}</div>
                      <div class="ds-import-value">{{ item.total.toFixed(1) }}<span>mm</span></div>
                      <div class="ds-param-meta">系数 {{ item.areaCoef.toFixed(2) }} · 实际比 {{ item.effectiveRatio.toFixed(2) }}</div>
                    </div>
                  </div>
                </template>
                <a-empty v-else description="暂无行政区划分配数据" />
              </a-tab-pane>
            </a-tabs>
          </section>

          <section v-if="dataset && detailActiveTarget && detailActiveTarget.series && detailActiveTarget.series.length" class="ds-section">
            <div class="ds-section-head">
              <div>
                <h3 class="ds-section-title">{{ detailActiveTarget.name }} · 降雨过程与水文特征</h3>
              </div>
              <a-space :size="12">
                <span class="ds-section-meta">{{ dataset.times.length }} 个时段</span>
                <label class="ds-cum-toggle"><a-switch v-model="showCumulative" size="small" /><span>累计曲线</span></label>
              </a-space>
            </div>

            <div v-if="detailMetrics" class="ds-metrics-bar">
              <div class="ds-metric-item"><span>累计雨量</span><strong>{{ detailMetrics.total.toFixed(1) }} mm</strong></div>
              <div class="ds-metric-item"><span>峰值雨强</span><strong>{{ detailMetrics.peakIntensity }} mm/h</strong></div>
              <div class="ds-metric-item"><span>峰现时段 / 峰现比</span><strong>{{ detailMetrics.peakTime }}（r={{ detailMetrics.peakRatio === null ? '—' : detailMetrics.peakRatio }}）</strong></div>
              <div class="ds-metric-item"><span>最大 1h</span><strong>{{ detailMetrics.max1h === null ? '—' : detailMetrics.max1h + ' mm' }}</strong></div>
              <div class="ds-metric-item"><span>最大 3h</span><strong>{{ detailMetrics.max3h === null ? '—' : detailMetrics.max3h + ' mm' }}</strong></div>
              <div class="ds-metric-item"><span>最大 6h</span><strong>{{ detailMetrics.max6h === null ? '—' : detailMetrics.max6h + ' mm' }}</strong></div>
              <div class="ds-metric-item"><span>最大 24h</span><strong>{{ detailMetrics.max24h === null ? '—' : detailMetrics.max24h + ' mm' }}</strong></div>
            </div>

            <div class="ds-process-grid">
              <div class="ds-chart-wrap ds-chart-fill">
                <rain-process-chart
                  :series="detailActiveTarget.series"
                  :compare="detailTab === 'core' ? (detailActiveTarget.pattern || []) : []"
                  :times="dataset.times"
                  :cumulative="showCumulative"
                />
                <div class="ds-legend">
                  <span class="ds-legend-item"><i class="ds-legend-dot"></i>时段雨量</span>
                  <span class="ds-legend-item"><i class="ds-legend-dot is-peak"></i>峰值时段</span>
                  <span v-if="detailTab === 'core' && detailActiveTarget.pattern && detailActiveTarget.pattern.length" class="ds-legend-item"><i class="ds-legend-dot is-compare"></i>原雨型对照</span>
                  <span v-if="showCumulative" class="ds-legend-item"><i class="ds-legend-dot is-cum"></i>累计雨量</span>
                </div>
              </div>
              <div class="ds-process-scroll ds-result-table">
                <a-table
                  size="small"
                  :columns="[{ title: '时段', dataIndex: 'time' }, { title: '雨量 (mm)', dataIndex: 'value', align: 'right' }, { title: '雨强 (mm/h)', dataIndex: 'intensity', align: 'right' }, { title: '累计 (mm)', dataIndex: 'cum', align: 'right' }]"
                  :data="detailProcessPageRows"
                  :pagination="false"
                  :bordered="false"
                  row-key="key"
                />
                <div class="ds-process-total"><span>合计</span><span>{{ num(detailActiveTarget.total, 2) }} mm</span></div>
                <div v-if="detailProcessRows.length > 8" class="ds-process-pager">
                  <a-pagination :total="detailProcessRows.length" :current="detailProcessPage" :page-size="8" size="small" show-total @change="page => detailProcessPage = page" />
                </div>
              </div>
            </div>
          </section>

          <a-alert v-else type="warning" :closable="false">该资料尚未完成 7 区域完整降雨过程配置。</a-alert>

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
              <a-col :xs="24" :sm="8">
                <a-form-item label="编码" required asterisk-position="end">
                  <a-input v-model="editor.code" placeholder="如 DS-YY-007" allow-clear />
                </a-form-item>
              </a-col>
              <a-col :xs="24" :sm="16">
                <a-form-item label="名称" required asterisk-position="end">
                  <a-input v-model="editor.name" placeholder="如 余姚全域 24 小时百年一遇设计暴雨" allow-clear />
                </a-form-item>
              </a-col>
              <a-col :xs="24" :sm="8">
                <a-form-item label="重现期（频率）" required asterisk-position="end">
                  <a-select v-model="editor.returnPeriod" :options="freqOptions" />
                </a-form-item>
              </a-col>
              <a-col :xs="24" :sm="8">
                <a-form-item label="历时" required asterisk-position="end">
                  <a-select v-model="editor.duration" :options="durationOptions" @change="onDurationChange" />
                </a-form-item>
              </a-col>
              <a-col :xs="24" :sm="8">
                <a-form-item label="时间步长" required asterisk-position="end">
                  <a-select :model-value="editor.stepMinutes" :options="availableStepOptions" @change="onStepMinutesChange" />
                </a-form-item>
              </a-col>
              <a-col :xs="24" :sm="8">
                <a-form-item label="典型雨型（换算用）">
                  <a-select v-model="editor.pattern" :options="patternOptions" />
                </a-form-item>
              </a-col>
              <a-col :xs="24" :sm="8">
                <a-form-item label="雨强调整系数（0.2–5.0）">
                  <a-input-number v-model="editor.coef" :min="0.2" :max="5" :step="0.1" :precision="2" style="width: 100%" />
                </a-form-item>
              </a-col>
              <a-col :xs="24" :sm="8">
                <a-form-item label="来源依据">
                  <a-input v-model="editor.basis" placeholder="如 浙江省暴雨图集 / 暴雨强度复核报告" allow-clear />
                </a-form-item>
              </a-col>
            </a-row>

            <div class="ds-sub-head">
              <span class="ds-sub-title">区域降雨（7 核心区域全部必填 · 区域面雨量）</span>
              <a-space wrap>
                <a-button size="small" @click="downloadImportTemplate">下载 7 区模板</a-button>
                <a-button size="small" @click="pickImportFile">导入 7 区 CSV</a-button>
                <a-button size="small" type="primary" @click="convertByPattern">按雨型换算过程</a-button>
              </a-space>
            </div>
            <input ref="importFile" type="file" accept=".csv,.txt" hidden @change="onImportFile" />

            <a-tabs v-model:active-key="editor.activeTab" size="small" class="ds-region-tabs">
              <a-tab-pane key="core" title="核心 7 区域（必填）">
                <div class="ds-import-grid">
                  <div
                    v-for="region in editor.regions"
                    :key="region.id"
                    class="ds-import-card"
                    :class="{ 'is-active': region.id === editor.activeRegion }"
                    @click="editor.activeRegion = region.id"
                  >
                    <div class="ds-import-name">{{ region.name }} <span class="ds-req-star">*</span></div>
                    <a-input-number
                      v-model="region.amount"
                      class="ds-import-input"
                      :min="0"
                      :precision="1"
                      hide-button
                      placeholder="必填 mm"
                      @click.stop
                    />
                    <div class="ds-import-unit">面雨量 (mm) · {{ region.series.length ? region.series.length + ' 时段' : '待生成/导入' }}</div>
                  </div>
                </div>
                <div v-if="editor.fileName" class="ds-import-file">已导入文件：{{ editor.fileName }}</div>
              </a-tab-pane>

              <a-tab-pane key="river" :title="'河区分配预览（' + (editorAllocation ? editorAllocation.riverZones.items.length : 0) + '）'">
                <template v-if="editorAllocation && editorAllocation.riverZones.items.length">
                  <div class="ds-alloc-bar">
                    <a-tag :color="editorAllocation.riverZones.closureMode === 'area-weighted' ? 'green' : 'orange'" size="small">
                      {{ editorAllocation.riverZones.closureLabel }}
                    </a-tag>
                    <span class="ds-alloc-meta">
                      由余姚市（{{ editorAllocation.riverZones.cityTotal }} mm）按预报计算参数派生
                    </span>
                    <a-button size="mini" type="text" @click="openRulesPage">调整参数</a-button>
                  </div>
                  <div class="ds-alloc-grid">
                    <div
                      v-for="item in editorAllocation.riverZones.items"
                      :key="item.id"
                      class="ds-import-card"
                      :class="{ 'is-active': editorActiveTarget && editorActiveTarget.id === item.id }"
                      @click="editor.activeRiverZone = item.id"
                    >
                      <div class="ds-import-name">{{ item.name }}</div>
                      <div class="ds-import-value">{{ item.total.toFixed(1) }}<span>mm</span></div>
                      <div class="ds-param-meta">系数 {{ item.areaCoef.toFixed(2) }} · 实际比 {{ item.effectiveRatio.toFixed(2) }}</div>
                    </div>
                  </div>
                </template>
                <a-empty v-else description="请先完成 7 区域降雨导入或雨型换算，系统将自动按预报计算参数分配至 6 河区" />
              </a-tab-pane>

              <a-tab-pane key="admin" :title="'行政区划分配预览（' + (editorAllocation ? editorAllocation.adminRegions.items.length : 0) + '）'">
                <template v-if="editorAllocation && editorAllocation.adminRegions.items.length">
                  <div class="ds-alloc-bar">
                    <a-tag :color="editorAllocation.adminRegions.closureMode === 'area-weighted' ? 'green' : 'orange'" size="small">
                      {{ editorAllocation.adminRegions.closureLabel }}
                    </a-tag>
                    <span class="ds-alloc-meta">
                      由余姚市（{{ editorAllocation.adminRegions.cityTotal }} mm）按预报计算参数派生
                    </span>
                    <a-button size="mini" type="text" @click="openRulesPage">调整参数</a-button>
                  </div>
                  <div class="ds-alloc-grid ds-alloc-grid--compact">
                    <div
                      v-for="item in editorAllocation.adminRegions.items"
                      :key="item.id"
                      class="ds-import-card"
                      :class="{ 'is-active': editorActiveTarget && editorActiveTarget.id === item.id }"
                      @click="editor.activeAdminRegion = item.id"
                    >
                      <div class="ds-import-name">{{ item.name }}</div>
                      <div class="ds-import-value">{{ item.total.toFixed(1) }}<span>mm</span></div>
                      <div class="ds-param-meta">系数 {{ item.areaCoef.toFixed(2) }} · 实际比 {{ item.effectiveRatio.toFixed(2) }}</div>
                    </div>
                  </div>
                </template>
                <a-empty v-else description="请先完成 7 区域降雨导入或雨型换算，系统将自动按预报计算参数分配至各乡镇/街道" />
              </a-tab-pane>
            </a-tabs>

            <section v-if="editorActiveTarget && editorActiveTarget.series && editorActiveTarget.series.length" class="ds-section">
              <div class="ds-section-head">
                <h3 class="ds-section-title">{{ editorActiveTarget.name }} · 过程预览</h3>
                <a-space :size="12">
                  <span class="ds-section-meta">{{ editor.times.length }} 个时段</span>
                  <label class="ds-cum-toggle"><a-switch v-model="showCumulative" size="small" /><span>累计曲线</span></label>
                </a-space>
              </div>
              <div v-if="editorMetrics" class="ds-metrics-bar">
                <div class="ds-metric-item"><span>累计雨量</span><strong>{{ editorMetrics.total.toFixed(1) }} mm</strong></div>
                <div class="ds-metric-item"><span>峰值雨强</span><strong>{{ editorMetrics.peakIntensity }} mm/h</strong></div>
                <div class="ds-metric-item"><span>峰现时段</span><strong>{{ editorMetrics.peakTime }}（r={{ editorMetrics.peakRatio === null ? '—' : editorMetrics.peakRatio }}）</strong></div>
                <div class="ds-metric-item"><span>最大 1h</span><strong>{{ editorMetrics.max1h === null ? '—' : editorMetrics.max1h + ' mm' }}</strong></div>
                <div class="ds-metric-item"><span>最大 3h</span><strong>{{ editorMetrics.max3h === null ? '—' : editorMetrics.max3h + ' mm' }}</strong></div>
                <div class="ds-metric-item"><span>最大 24h</span><strong>{{ editorMetrics.max24h === null ? '—' : editorMetrics.max24h + ' mm' }}</strong></div>
              </div>
              <div class="ds-process-grid">
                <div class="ds-chart-wrap ds-chart-fill">
                  <rain-process-chart
                    :series="editorActiveTarget.series"
                    :compare="editor.activeTab === 'core' ? (editorActiveTarget.pattern || []) : []"
                    :times="editor.times"
                    :cumulative="showCumulative"
                  />
                </div>
                <div class="ds-process-scroll ds-result-table">
                  <a-table
                    size="small"
                    :columns="[{ title: '时段', dataIndex: 'time' }, { title: '雨量 (mm)', dataIndex: 'value', align: 'right' }, { title: '雨强 (mm/h)', dataIndex: 'intensity', align: 'right' }]"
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

            <a-form-item label="说明" style="margin-top: 12px">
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
