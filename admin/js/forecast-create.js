;(function () {
  const EVENT_OPTIONS = [
    { label: '2026 年第 9 号洪水场次（11-08）', value: 'E2026-09' },
    { label: '2026 年第 8 号洪水场次（10-19）', value: 'E2026-08' },
    { label: '2026 年第 7 号洪水场次（09-26）', value: 'E2026-07' },
  ]

  const MODEL_OPTIONS = [
    { label: '经验水文模型', value: 'experience' },
    { label: '改进分布式新安江模型', value: 'improved-xinanjiang' },
  ]

  const STAGE_OPTIONS = [
    { label: '洪水前期', value: 'pre' },
    { label: '洪水期', value: 'flood' },
    { label: '洪水后期', value: 'post' },
  ]

  const RAIN_SOURCE_OPTIONS = [
    { label: '天气预报', value: 'forecast' },
    { label: '历史暴雨', value: 'history' },
    { label: '设计暴雨', value: 'design' },
    { label: '人工填报', value: 'manual' },
    { label: '复用洪水场次的降雨序列', value: 'historical-flood' },
  ]

  const REGION_OPTIONS = [
    { label: '余姚市', value: '余姚市' },
    { label: '姚江流域（全域）', value: '姚江流域' },
  ]

  const PATTERN_OPTIONS = [
    { label: '气象网格数值预报', value: 'grid-nwp' },
    { label: '平均', value: 'average' },
    { label: '烟花雨型', value: 'yanhua' },
    { label: '菲特雨型', value: 'feite' },
    { label: '深圳暴雨', value: 'shenzhen' },
    { label: '利奇马雨型', value: 'lekima' },
  ]

  const METHOD_OPTIONS = [
    { label: '水位控制', value: 'level' },
    { label: '流量控制', value: 'flow' },
    // 定开度控制已全局移除
    { label: '流量指令调度', value: 'directive' },
    { label: '规则调度', value: 'rule' },
  ]

  // 单工程调度方案与联合调度场景取自「调度预案」（dispatch-preset-shared.js），按本库名称匹配

  // 默认初值按土壤状态与对应水库取自数据准备；预报内逐库调整仅作用于当前任务。
  const INITIAL_ENGINEERING_NAMES = ['四明湖水库', '双溪口水库', '陆埠水库', '梁辉水库']

  function parseTime(value) {
    if (!value) return null
    const d = new Date(String(value).replace(/-/g, '/'))
    return isNaN(d.getTime()) ? null : d
  }

  function pad(n) {
    return n < 10 ? '0' + n : String(n)
  }

  function formatTime(date) {
    if (!date) return ''
    return (
      date.getFullYear() +
      '-' +
      pad(date.getMonth() + 1) +
      '-' +
      pad(date.getDate()) +
      ' ' +
      pad(date.getHours()) +
      ':' +
      pad(date.getMinutes())
    )
  }

  function addHours(value, hours) {
    const d = parseTime(value)
    const h = Number(hours)
    if (!d || !isFinite(h)) return ''
    return formatTime(new Date(d.getTime() + h * 3600 * 1000))
  }

  const ForecastCreatePage = {
    // DatasetView：降雨资料采用前预览已保存的最终区域过程（rainfall-page-tools.js）
    components:{ForecastRainChart,ForecastInputSeries,DatasetView:window.RainfallPageTools?RainfallPageTools.DatasetView:null},
    mixins: [ForecastProcessEditor, ReservoirConfigOptions],
    name: 'ForecastCreatePage',
    data() {
      return {
        step: 1,
        eventOptions: EVENT_OPTIONS,
        modelOptions: MODEL_OPTIONS,
        stageOptions: STAGE_OPTIONS,
        rainSourceOptions: RAIN_SOURCE_OPTIONS,
        regionOptions: REGION_OPTIONS,
        patternOptions: PATTERN_OPTIONS,
        methodOptions: METHOD_OPTIONS,
        editingTaskKey: new URLSearchParams(location.search).get('waterTask') || '',
        fixedLocked: false, storageError: '', activePeriod: 'pre', periodPlans: {},
        submitRound: crypto.randomUUID(), lastSubmittedId: '',
        sourceModalVisible: false, sourceRecords: [], sourceSelectedId: '', sourceType: '', sourceMemberKey: '', sourcePreviewOnly: false,
        basic: {
          name: '姚江流域 2026 年第 9 号洪水场次预报',
          event: 'E2026-09',
          model: 'experience',
          condition: '',
          scheme: '',
          scenario: '设计情景 A（P=5%）',
        },
        stage: {
          timeBasis: 'duration',
          phase: 'pre',
          startTime: '2026-11-08 08:00',
          preHours: 12,
          typhoonDays: 3,
          floodHours: 12,
          recessionHours: 12,
          runoffCoefficient: 0.85,
        },
        inputMode: 'RAINFALL',
        rainfall: {
          source: 'forecast',
          range: ['2026-11-08 08:00', '2026-11-10 08:00'],
          region: '姚江流域',
        },
        directRows: [],
        initialEntryMode: 'manual',
        initialSoilState: 'humid',
        initialRows: window.LandSurfaceInitials.createRows(INITIAL_ENGINEERING_NAMES, 'humid'),
        unified: {
          pattern: 'grid-nwp',
          areaCoef: 1.0,
          intensityCoef: 1.0,
          evap: 2.4,
        },
        unifiedModalVisible: false,
        overwriteChoice: 'keep',
        zones: [
          { key: 'Z1', name: '四明湖以上', state: 'inherit', source: '分区雨型 v2.1', total: 96.4, pattern: 'grid-nwp', areaCoef: 1.0, intensityCoef: 1.0, evap: 2.4, reason: '' },
          { key: 'Z2', name: '梁辉—陆埠区间', state: 'adjusted', source: '分区雨型 v2.1', total: 88.2, pattern: 'grid-nwp', areaCoef: 1.08, intensityCoef: 1.0, evap: 2.4, reason: '城区实测雨量偏高，面雨量系数按 1.08 调整' },
          { key: 'Z3', name: '陆埠以上', state: 'inherit', source: '分区雨型 v2.1', total: 91.6, pattern: 'grid-nwp', areaCoef: 1.0, intensityCoef: 1.0, evap: 2.4, reason: '' },
          { key: 'Z4', name: '双溪口以上', state: 'inherit', source: '分区雨型 v2.1', total: 84.3, pattern: 'grid-nwp', areaCoef: 1.0, intensityCoef: 1.0, evap: 2.4, reason: '' },
        ],
        zoneDrawerVisible: false,
        zoneForm: null,
        plans: [
          // 默认逐库调度参数为示意值，水位口径与档案特征水位一致（四明湖汛限 15.28 m）。
          {
            key: 'R1',
            name: '四明湖水库',
            schemeName: '',
            mode: 'rule',
            startLevel: 14.75,
            controlLevel: 16.3,
            afterFloodLevel: 15.6,
            controlFlow: 100,
            warningFlow: 120,
            warningLevel: 16.3,
            openingRows: [],
            directiveRows: [],
            ruleRows: [
              { min: 15.5, max: 16.0, flow: 100, limitInflow: true, warning: 120 },
              { min: 16.0, max: 16.3, flow: 120, limitInflow: true, warning: 120 },
            ],
          },
          {
            key: 'R2',
            name: '梁辉水库',
            schemeName: '',
            mode: 'level',
            startLevel: 41.0,
            controlLevel: 41.9,
            afterFloodLevel: 41.1,
            controlFlow: 80,
            warningFlow: 80,
            warningLevel: 42.0,
            openingRows: [],
            directiveRows: [],
            ruleRows: [],
          },
          {
            key: 'R3',
            name: '陆埠水库',
            schemeName: '',
            mode: 'flow',
            startLevel: 45.9,
            controlLevel: 46.9,
            afterFloodLevel: 46.0,
            controlFlow: 60,
            warningFlow: 60,
            warningLevel: 47.0,
            openingRows: [],
            directiveRows: [],
            ruleRows: [],
          },
          {
            key: 'sample-SXK', name: '双溪口水库', schemeName: '', mode: 'rule',
            startLevel: 59.6, controlLevel: null, afterFloodLevel: null, controlFlow: null,
            warningFlow: 140, warningLevel: null, openingRows: [], directiveRows: [],
            ruleRows: [{ min: 60.2, max: 61.0, flow: 140, limitInflow: true, warning: 140 }],
          },
        ],
        planDrawerVisible: false,
        planForm: null,
        planOriginal: null,
        planSchemeRef: '',
        // 所选洪水场次中本库工程参数的带入：先看差异再确认
        planFloodRef: '',
        floodDiffVisible: false,
        floodDiffParam: null,
        scenarioRef: '',
        submitting: false,
        successVisible: false,
        created: { taskNo: 'FB20261108001', batchNo: 'FB20261108001-01' },
      }
    },
    created() {
      // 稳定工程ID映射；未匹配档案或缺少能力值时留空，不能从预警流量臆填。双溪口沿用示例工程键，对应新增的档案记录。
      const archiveIds = { R1: '1', R2: '2', R3: '4', 'sample-SXK': '13' }
      const archives = window.EngineeringArchive ? window.EngineeringArchive.load() : []
      this.plans.forEach(plan => {
        plan.confirmed = false
        const archive = archives.find(item => item.type === 'reservoir' && item.id === archiveIds[plan.key])
        const capacity = archive && archive.maxDischarge
        const value = capacity !== null && capacity !== undefined && capacity !== '' && Number.isFinite(Number(capacity)) ? Number(capacity) : null
        plan.engineeringId = archive ? archive.id : null
        plan.archiveMaxDischarge = value
        plan.allowedMaxFlow = value
      })
      this.zones.forEach(zone => { zone.total = null; zone.source = '参数预设（空间映射待核）' })
      this.directRows = this.plans.map(plan => ({ key: plan.key, name: plan.name, adoption: null }))
      this.periodPlans = { pre: ReservoirTaskStore.clone(this.plans), flood: ReservoirTaskStore.clone(this.plans), post: ReservoirTaskStore.clone(this.plans) }
      this.memberOptions=this.plans.map(row=>({label:row.name,value:row.key}))
      this.memberPool=ReservoirTaskStore.clone(this.periodPlans)
      try {
        const copyKey = new URLSearchParams(location.search).get('copyTask')
        if (this.editingTaskKey || copyKey) {
          const saved = ReservoirTaskStore.read().find(task => task.key === (this.editingTaskKey || copyKey)) || window.ReservoirForecastData && ReservoirForecastData.seed[this.editingTaskKey || copyKey]
          if (!saved) throw new Error('未找到指定水库任务，原记录未改变')
          const snapshot = saved.draft || (saved.dispatches.filter(d=>d.fullSnapshot).slice(-1)[0] || {}).fullSnapshot
          if (!snapshot) {
            this.basic.name=saved.name; this.basic.event=saved.event; this.stage.startTime=saved.startTime
            this.stage.phase=({'洪水前期':'pre','洪水期':'flood','洪水后期':'post'})[saved.stage] || 'flood'
            this.rainfall.source='history'; this.rainfall.range=[]; this.rainfall.rows=[]
            this.initialRows.forEach(row=>['wu0','wl0','wd0','s0','fr0'].forEach(key=>row[key]=null))
            ArcoVue.Message.warning('历史任务缺少完整入参快照，前序资料只读，需补齐原始档案后才能提交')
          }
          const draft = snapshot ? ReservoirTaskStore.clone(snapshot) : {}
          ;['basic','stage','inputMode','rainfall','directRows','initialRows','initialEntryMode','initialSoilState','initialOriginRows','initialModeCache','soilStateCache','unified','zones','periodPlans'].forEach(key => { if (draft[key] !== undefined) this[key] = draft[key] })
          this.fixedLocked = !!this.editingTaskKey && (!!saved.fixedSnapshot || saved.dispatches.length > 0)
          if (this.fixedLocked) this.step=4
          if (copyKey) this.basic.name += '（复制）'
          if (copyKey || this.fixedLocked) Object.values(this.periodPlans).flat().forEach(plan => { plan.confirmed = false })
        }
        if(!this.fixedLocked){this.stage.timeBasis='duration';delete this.stage.calculationEndTime}
        this.onPhaseChange()
        if (!this.editingTaskKey && !copyKey) this.rainfall.range = [this.stage.startTime, this.stageEndTime]
        this.setupConfigOptions(!!this.editingTaskKey||!!copyKey)
        if (!this.fixedLocked) this.syncConditionByStartTime()
      } catch (error) { this.storageError = error.message }
    },
    computed: {
      stageLabel() {
        const hit = STAGE_OPTIONS.find((option) => option.value === this.stage.phase)
        return hit ? hit.label : '未选择阶段'
      },
      periods() { return ReservoirTaskStore.periods(this.stage) },
      activeStagePeriod() { return this.periods.find(part => part.key === this.activePeriod) || this.periods[0] || null },
      continuedState() { return !!this.activeStagePeriod && !!this.activeStagePeriod.continuation },
      stageDurationHours() { return this.periods.length ? (Date.parse(this.periods[this.periods.length-1].end.replace(' ','T')) - Date.parse(this.periods[0].start.replace(' ','T')))/3600000 : 0 },
      stageEndTime() { return this.periods.length ? this.periods[this.periods.length-1].end : '' },
      stageTimeSummary() {
        return (this.stage.startTime || '—') + ' → ' + (this.stageEndTime || '—') + '（' + this.stageDurationHours + ' h）'
      },
      inputModeLabel() {
        return this.inputMode === 'RAINFALL' ? '降雨驱动' : '水库直接入流'
      },
      rainfallSourceLabel() {
        const hit = RAIN_SOURCE_OPTIONS.find((o) => o.value === this.rainfall.source)
        return hit ? hit.label : '—'
      },
      directSummary() { return this.directRows.map(row => row.name + '：' + (row.adoption ? row.adoption.sourceCode + ' / ' + row.adoption.name : '资料待补充')).join('；') },
      sourceSelected() { return this.sourceRecords.find(record => record.id === this.sourceSelectedId) || null },
      sourcePreviewRows() {
        const record = this.sourceSelected
        if (!record) return []
        if (this.sourceType === 'inflow') return (record.points || []).map(point => ({ time: point.time, value: point.flow }))
        if (record.rainProcess) return record.rainProcess.map(point => ({ time: point.time, value: point.rainfall }))
        return (record.series || []).map((value,index) => ({ time: '第' + (index+1) + '时段', value }))
      },
      initialSoilStateOptions() {
        return window.LandSurfaceInitials.getOptions()
      },
      initialSoilStateLabel() {
        const hit = window.LandSurfaceInitials.STATES.find((item) => item.value === this.initialSoilState)
        return hit ? hit.label : '未选择'
      },
      adjustedZoneCount() {
        return this.zones.filter((z) => z.state === 'adjusted').length
      },
      planSummary() {
        return this.plans
          .map((p) => {
            const m = METHOD_OPTIONS.find((o) => o.value === p.mode)
            return p.name + '：' + (m ? m.label : '方式未选')
          })
          .join('；')
      },
      missingItems() { return this.storageError ? [this.storageError] : ReservoirTaskStore.issues(this.payload(), true) },
      canSubmit() {
        return this.missingItems.length === 0
      },
      needsAdjustmentReason() { return this.fixedLocked && this.planForm && this.planOriginal && ReservoirTaskStore.signature(ReservoirTaskStore.controls(this.planForm)) !== ReservoirTaskStore.signature(ReservoirTaskStore.controls(this.planOriginal)) },
      zoneDrawerTitle() {
        return this.zoneForm ? '分区调整 · ' + this.zoneForm.name : '分区调整'
      },
      planDrawerTitle() {
        return this.planForm ? '逐库调度设置 · ' + this.planForm.name : '逐库调度设置'
      },
      scenarioOptions() {
        if (!window.DispatchPreset) return []
        return DispatchPreset.load().scenarios.map((scenario) => ({ label: scenario.name, value: scenario.id, scenario }))
      },
      // 采用含完整区域降雨数据集的资料：过程只读，雨型与系数仅作来源依据。
      datasetAdopted() { return !!(this.rainfall.adoption && this.rainfall.adoption.datasetAdoption) },
      floodRecord() {
        const option = this.historyOptions.find(item => item.value === this.basic.reuseFloodId)
        return option ? option.record : null
      },
      sourceDataset() { return this.sourceSelected ? ReservoirTaskStore.adoptedDataset(this.sourceSelected) : null },
      // 降雨类资料的选项：只有「可复用」的完整区域数据集可选，其余保留在列表中并标明原因。
      sourceRecordOptions() {
        return this.sourceRecords.map(record => {
          if (this.sourceType === 'inflow') return { label: record.code + ' · ' + record.name, value: record.id }
          const readiness = ReservoirTaskStore.rainReadiness(record)
          const disabled = !readiness || readiness.state !== 'ready'
          return { label: record.code + ' · ' + record.name + '（' + (disabled ? (readiness ? readiness.label : '缺输入') : '可复用') + '）', value: record.id, disabled }
        })
      },
      // 采用前预览：所选资料对本次计算的余姚市与各库区覆盖、历时是否够用。
      sourceCoverage() {
        const record = this.sourceSelected
        if (!record || this.sourceType === 'inflow' || ['forecast', 'manual'].includes(this.sourceType)) return null
        const readiness = ReservoirTaskStore.rainReadiness(record)
        const dataset = ReservoirTaskStore.adoptedDataset(record)
        if (!dataset || !readiness || readiness.state !== 'ready') return { ready: false, label: readiness ? readiness.label : '缺输入', regions: [], issues: ['该资料没有可复用的完整区域降雨数据集（' + (readiness ? readiness.label : '缺输入') + '），请先在资料页重新生成或计算'] }
        const normal = name => String(name || '').replace(/水库|库区|以上/g, '').trim()
        const find = name => dataset.regions.find(region => normal(region.name) === normal(name))
        const regions = [{ key: 'city', name: '余姚市' }].concat(this.zones.map(zone => ({ key: zone.key, name: zone.name }))).map(target => {
          const hit = find(target.name)
          return { key: target.key, name: target.name, region: hit ? hit.name : '', total: hit ? hit.total : null, covered: !!hit && !!(hit.series || []).length }
        })
        const span = (dataset.durations || []).reduce((sum, value) => sum + Number(value || 0), 0)
        const need = this.stageDurationHours
        const issues = regions.filter(region => !region.covered).map(region => region.name + '在所采用资料中没有最终区域过程，请移除该水库或改用其他资料')
        if (!(span > 0) || span < need - 1e-6) issues.push('资料历时 ' + span + ' h 小于计算时段 ' + need + ' h，不自动拉伸或补零')
        return { ready: !issues.length, label: readiness.label, regions, span, need, period: this.datasetPeriod(dataset), issues }
      },
      // 所选洪水场次中本库的工程参数：按稳定工程标识匹配，不可复用的保留并标明原因。
      planParamOptions() {
        if (!this.planForm || !window.DispatchPreset) return []
        return this.floodParamCandidates(this.planForm).map(param => ({ label: (DispatchPreset.MODE_LABEL[param.mode] || param.mode) + ' · ' + DispatchPreset.summary(param) + ' · ' + param.from + ' ~ ' + param.to + (param.ok ? '' : '（不可复用：' + param.reason + '）'), value: param.id, disabled: !param.ok }))
      },
      // 带入前差异：当前设置与洪水场次参数逐项对照；模式不同时当前值按「其他模式」显示。
      floodDiffRows() {
        const form = this.planForm, param = this.floodDiffParam
        if (!form || !param) return []
        const p = param.params || {}
        const same = form.mode === param.mode
        const text = value => value === null || value === undefined || value === '' ? '未填写' : String(value)
        const fields = { level: [['controlLevel', '控制水位（m）'], ['afterFloodLevel', '洪后水位（m）'], ['allowedMaxFlow', '允许最大流量（m³/s）'], ['warningFlow', '预警流量（m³/s）']], flow: [['controlFlow', '控制流量（m³/s）'], ['afterFloodLevel', '后期控制水位（m）']], opening: [['warningLevel', '预警水位（m）']], directive: [['warningLevel', '预警水位（m）']], rule: [['warningFlow', '预警流量（m³/s）']] }[param.mode] || []
        const other = '当前为' + this.methodLabel(form.mode)
        const rows = fields.map(([key, label]) => ({ label, current: same ? text(form[key]) : other, next: text(p[key]), changed: !(same && String(form[key] === null || form[key] === undefined ? '' : form[key]) === String(p[key] === null || p[key] === undefined ? '' : p[key])) }))
        if (param.mode === 'opening') rows.push({ label: '泄洪设施', current: same && form.openingTarget ? form.openingTarget.facilityName : other, next: (this.facilityHit(form.engineeringId, p.facilityId) || {}).name || '—', changed: true })
        if (param.mode === 'opening' || param.mode === 'directive') {
          const current = same ? (param.mode === 'opening' ? form.openingRows : form.directiveRows) : []
          rows.push({ label: param.mode === 'opening' ? '开度过程' : '指令流量过程', current: current.length ? current.length + ' 个时段（' + current[0].time + ' ~ ' + current[current.length - 1].time + '）' : other, next: (p.rows || []).length + ' 个时段（相对时刻 ' + (p.rows || []).map(row => row.offset).join('、') + ' h，按本阶段开始时间换算）', changed: true })
        }
        if (param.mode === 'rule') rows.push({ label: '水位区间规则', current: same ? (form.ruleRows || []).map(row => row.min + '≤水位<' + row.max + ' → ' + row.flow).join('；') || '未填写' : other, next: (p.rows || []).map(row => row.min + '≤水位<' + row.max + ' → ' + row.flow + (row.limitInflow ? '（不大于入库）' : '')).join('；'), changed: true })
        return rows
      },
      rainfallSourceText() {
        const copy = this.rainfall.adoption
        if (!copy) return this.rainfallSourceLabel
        const base = this.rainfallSourceLabel + ' · ' + copy.sourceCode + ' ' + copy.name
        if (!copy.datasetAdoption) return base
        const mapping = copy.datasetAdoption.timeMapping || {}
        const hours = mapping.type === 'shift' ? Math.round((mapping.offsetMilliseconds / 3600000) * 100) / 100 : null
        return base + '（复制最终区域过程 ' + copy.datasetAdoption.adoptedRegions.filter(region => region.regionId).length + ' 个区域' + (hours === null ? '' : '，时间平移 ' + (hours >= 0 ? '+' : '') + hours + ' h') + '）'
      },
      planSourceSummary() { return this.plans.map(plan => plan.name + '：' + this.planSourceLabel(plan)).join('；') },
      // 复制最终区域过程的采用依据：取用时间、来源状态与时间映射方式，随任务保存。
      adoptionBasisText() {
        const copy = this.rainfall.adoption
        if (!copy || !copy.datasetAdoption) return '—'
        const adoption = copy.datasetAdoption, mapping = adoption.timeMapping || {}
        return '取用时间 ' + this.adoptionTime(adoption.capturedAt) + '；来源状态 ' + (adoption.sourceQuality === 'ready' ? '可复用' : adoption.sourceQuality) + '；' + adoption.transformationBasis + (mapping.type === 'shift' ? '（平移 ' + Math.round((mapping.offsetMilliseconds / 3600000) * 100) / 100 + ' h）' : '')
      },
    },
    methods: {
      // 数据集自身的时段：绝对时间给出起止，相对历时只标注类型。
      datasetPeriod(dataset) {
        const times = (dataset && dataset.times) || []
        const first = String(times[0] || '').split('—')[0].trim()
        const last = String(times[times.length - 1] || '').split('—')
        return Number.isFinite(Date.parse(first.replace(' ', 'T'))) ? first + ' ~ ' + (last[1] || last[0]).trim() : '相对历时'
      },
      payload() {
        const input=ReservoirTaskStore.clone({ schema:1,basic:this.basic,stage:this.stage,inputMode:this.inputMode,rainfall:this.rainfall,directRows:this.directRows,initialRows:this.initialRows,initialOriginRows:this.initialOriginRows,initialModeCache:{...this.initialModeCache,[this.initialEntryMode]:this.initialRows},soilStateCache:this.initialEntryMode==='soil'?this.initialSoilState:this.soilStateCache,initialEntryMode:this.initialEntryMode,initialSoilState:this.initialSoilState,unified:this.unified,zones:this.zones,periodPlans:this.periodPlans,modelTemplateVersion:null,masterDataVersion:null })
        input.inputProcesses=ForecastInputProcesses.build(input);return input
      },
      invalidateConfirmations() { Object.values(this.periodPlans).flat().forEach(plan=>{plan.confirmed=false}) },
      syncConditionByStartTime() {
        if (this.fixedLocked) return
        const name = window.EngineeringArchive && EngineeringArchive.matchConditionNameByTime
          ? EngineeringArchive.matchConditionNameByTime(this.stage.startTime)
          : ''
        this.basic.condition = name || '未匹配到适用控运时期'
      },
      stageEdited() { if(this.fixedLocked)return;this.stage.timeBasis='duration';delete this.stage.calculationEndTime;this.syncConditionByStartTime();this.onPhaseChange(); this.invalidateConfirmations();this.receiveWeather();if(this.rainfall.source==='manual'){this.rainfall.range=[this.stage.startTime,this.stageEndTime];this.syncManualRain()} },
      onPhaseChange() {
        const key = this.periods.some(part=>part.key===this.activePeriod) ? this.activePeriod : this.periods[0] && this.periods[0].key || this.stage.phase
        this.activePeriod = key
        this.plans = this.periodPlans[key] || []
      },
      changePeriod(key) { this.activePeriod=key;this.plans=this.periodPlans[key] || [] },
      confirmPeriod() {
        const problems=this.plans.flatMap(plan=>this.planMissing(plan))
        if(problems.length){ArcoVue.Message.warning(problems[0]);return}
        this.plans.forEach(plan=>{plan.confirmed=true;plan.confirmedAt=new Date().toISOString()})
        ArcoVue.Message.success('本阶段四库调度参数已确认')
      },
      useCalculationRange() { if(!this.fixedLocked)this.rainfall.range=[this.stage.startTime,this.stageEndTime];this.rainfall.adoption=null },
      onRainSourceChange() { this.rainfall.adoption=null;this.rainfall.editedPoints=[];this.rainfall.adoptedSeries=[];this.rainfall.manualTotal=null;this.rainfall.patternBasis=null;this.rainfall.regionalMode=!['forecast','manual'].includes(this.rainfall.source);this.unified.pattern=this.rainfall.source==='forecast'?'grid-nwp':'';if(this.rainfall.source==='manual'){this.rainfall.range=[this.stage.startTime,this.stageEndTime];this.rainfall.region='余姚市'}; this.invalidateConfirmations();if(this.rainfall.source==='historical-flood'&&this.basic.reuseFloodId)this.changeHistory();else this.receiveWeather();this.syncManualRain();this.syncZoneRain() },
      openInputSource(type, row) {
        try {
          this.sourceType=type==='rain'?this.rainfall.source:'inflow'
          this.sourceMemberKey=row?row.key:''
          this.sourceRecords=ReservoirTaskStore.sourceOptions(this.sourceType,row&&row.name)
          if(this.sourceType==='historical-flood'&&this.basic.reuseFloodId)this.sourceRecords=this.sourceRecords.filter(record=>record.id===this.basic.reuseFloodId)
          // 只有一份可用资料时直接预选，进入即可看到区域与时段覆盖预览。
          const usable=this.sourceRecords.filter(record=>this.sourceType==='inflow'||(()=>{const readiness=ReservoirTaskStore.rainReadiness(record);return readiness&&readiness.state==='ready'})())
          this.sourceSelectedId=usable.length===1?usable[0].id:'';this.sourcePreviewOnly=false;this.sourceModalVisible=true
        }catch(error){ArcoVue.Message.error(error.message)}
      },
      viewInputCopy(copy) {
        if(!copy)return
        this.sourceType=copy.type;this.sourceRecords=[ReservoirTaskStore.clone(copy.sourceRecord)];this.sourceSelectedId=copy.sourceId;this.sourcePreviewOnly=true;this.sourceModalVisible=true
      },
      adoptInputSource() {
        const record=this.sourceSelected
        if(!record || this.fixedLocked)return
        
        if(this.sourceType==='inflow'){
          const row=this.directRows.find(item=>item.key===this.sourceMemberKey)
          if(!row||!ForecastPreparationData.appliesTo(record,row.name)){ArcoVue.Message.warning('所选资料不适用于本库');return}
          row.adoption=ReservoirTaskStore.adopt(record,'inflow')
        }else{
          // 只有可复用的完整区域数据集才能采用；覆盖预览不通过（缺区域、历时不足）时不复制，也不按总量和雨型生成。
          const coverage=this.sourceCoverage
          if(!coverage||!coverage.ready){ArcoVue.Message.warning(coverage&&coverage.issues.length?coverage.issues[0]:'该资料没有可复用的完整区域降雨数据集');return}
          this.rainfall.range=[this.stage.startTime,this.stageEndTime]
          if(!this.adoptDataset(this.sourceSelected)){ArcoVue.Message.warning('采用失败，请重新选择资料');return}
        }
        this.syncRainCalculation();this.sourceModalVisible=false;ArcoVue.Message.success('已保存本次采用副本')
        this.invalidateConfirmations()
      },
      copyAsNew() { if(this.editingTaskKey)location.href='./forecast-create.html?copyTask='+encodeURIComponent(this.editingTaskKey) },
      viewCreated() { location.href='./reservoir-forecast-task-detail.html?task='+encodeURIComponent(this.editingTaskKey)+'&dispatch='+encodeURIComponent(this.lastSubmittedId) },
      startAnotherDispatch() { this.successVisible=false;this.lastSubmittedId='';this.submitRound=crypto.randomUUID();this.periods.forEach(part=>(this.periodPlans[part.key]||[]).forEach(plan=>{plan.confirmed=false}));this.step=4 },
      goList() {
        window.location.href = './forecast-tasks.html' + (this.editingTaskKey ? '?task='+encodeURIComponent(this.editingTaskKey) : '')
      },
      formatPattern(value) {
        const hit = PATTERN_OPTIONS.find((o) => o.value === value)
        return hit ? hit.label : '—'
      },
      adoptionTime(value) {
        const date = new Date(value)
        return Number.isFinite(date.getTime()) ? formatTime(date) : '—'
      },
      methodLabel(value) {
        const hit = METHOD_OPTIONS.find((o) => o.value === value)
        return hit ? hit.label : '未选择'
      },
      methodTagColor(value) {
        if (value === 'level') return 'arcoblue'
        if (value === 'flow') return 'cyan'
        if (value === 'opening') return 'purple'
        if (value === 'directive') return 'orange'
        if (value === 'rule') return 'green'
        return 'gray'
      },
      // 五种模式各自的必填参数与过程完整性校验
      planMissing(plan) { return ReservoirTaskStore.planIssues(plan, this.activeStagePeriod || {}).map(message => plan.name + '：' + message) },
      planParamSummary(plan) {
        if (!plan.mode) return '—'
        if (plan.mode === 'level') {
          return '控制水位 ' + this.numText(plan.controlLevel) + ' m / 洪后 ' + this.numText(plan.afterFloodLevel) + ' m / 允许最大流量 ' + ((plan.allowedMaxFlow === null || plan.allowedMaxFlow === undefined || plan.allowedMaxFlow === '') ? '未设置' : plan.allowedMaxFlow + ' m³/s')
        }
        if (plan.mode === 'flow') {
          return '控制流量 ' + this.numText(plan.controlFlow) + ' m³/s / 后期水位 ' + this.numText(plan.afterFloodLevel) + ' m'
        }
        if (plan.mode === 'opening') {
          const n = (plan.openingRows || []).filter((r) => r.time && r.value !== null && r.value !== '').length
          return '预警水位 ' + this.numText(plan.warningLevel) + ' m / 开度过程 ' + n + ' 个时段'
        }
        if (plan.mode === 'directive') {
          const n = (plan.directiveRows || []).filter((r) => r.time && r.value !== null && r.value !== '').length
          return '预警水位 ' + this.numText(plan.warningLevel) + ' m / 指令过程 ' + n + ' 个时段'
        }
        if (plan.mode === 'rule') {
          const n = (plan.ruleRows || []).length
          return '规则 ' + n + ' 条 / 预警 ' + this.numText(plan.warningFlow) + ' m³/s'
        }
        return '—'
      },
      numText(v) {
        return v === null || v === undefined || v === '' ? '待补' : v
      },
      onModeChange() {
        if (this.fixedLocked) return
        this.invalidateConfirmations()
        if (this.inputMode === 'RAINFALL') this.directRows.forEach(row => { row.adoption = null })
        else {this.rainfall = { source: '', range: [], region: '', adoption: null };delete this.stage.calculationEndTime;this.onPhaseChange()}
      },
      applyInitialDefaults() {
        this.invalidateConfirmations()
        this.initialRows = window.LandSurfaceInitials.createRows(INITIAL_ENGINEERING_NAMES, this.initialSoilState)
        ArcoVue.Message.success('已带入数据准备中的' + this.initialSoilStateLabel + '默认值')
      },
      validateStep(step) {
        let problems = []
        if (this.storageError) problems.push(this.storageError)
        if (step === 1) {
          if (!this.basic.name.trim() || !this.basic.model || !this.periods.length || !this.selectedMembers.length) problems.push('请补齐任务名称、参与水库、模型和有效阶段时段')
          if (this.stage.runoffCoefficient === null || this.stage.runoffCoefficient === '' || !Number.isFinite(Number(this.stage.runoffCoefficient)) || this.stage.runoffCoefficient < 0 || this.stage.runoffCoefficient > 1) problems.push('径流系数须为0到1')
        }
        if (step === 2 || step === 3) problems.push(...ReservoirTaskStore.inputIssues(this.payload(),step===2?'rain':'surface'))
        if (step === 4) this.periods.forEach(part => (this.periodPlans[part.key] || []).forEach(plan => { problems.push(...ReservoirTaskStore.planIssues(plan,part).map(issue => part.label+' / '+plan.name+'：'+issue)) }))
        if (problems.length) { ArcoVue.Message.warning(problems[0]); return false }
        return true
      },
      next() {
        if (!(this.fixedLocked && this.step<4) && !this.validateStep(this.step)) return
        if(this.step===4){
          const confirmedAt=new Date().toISOString()
          this.periods.forEach(part=>(this.periodPlans[part.key]||[]).forEach(plan=>{plan.confirmed=true;plan.confirmedAt=confirmedAt}))
        }
        if (this.step < 5) this.step += 1
      },
      prev() {
        if (this.step > 1) this.step -= 1
      },
      syncUnifiedEvap() {
        if(this.fixedLocked)return
        this.invalidateConfirmations()
        this.zones.forEach(z=>{z.evap=this.unified.evap})
        ;(this.zonePool||[]).forEach(z=>{z.evap=this.unified.evap})
      },
      openUnifiedApply() {
        if (!this.unified.pattern) {
          ArcoVue.Message.warning('请选择统一雨型')
          return
        }
        this.overwriteChoice = this.adjustedZoneCount ? 'keep' : 'overwrite'
        this.unifiedModalVisible = true
      },
      confirmUnifiedApply() {
        this.invalidateConfirmations()
        const keep = this.overwriteChoice === 'keep'
        this.zones.forEach((z) => {
          z.pattern = this.unified.pattern
          if (keep && z.state === 'adjusted') return
          z.areaCoef = this.unified.areaCoef
          z.intensityCoef = this.unified.intensityCoef
          if (!keep) {
            z.state = 'inherit'
            z.reason = ''
          }
        })
        this.unifiedModalVisible = false
        ArcoVue.Message.success(keep ? '已应用至继承分区，已调整分区保留原值' : '已覆盖全部分区')
      },
      openZoneDrawer(record) {
        this.zoneForm = { ...record }
        this.zoneDrawerVisible = true
      },
      saveZone() {
        const form = this.zoneForm
        if (!form) return
        if (form.areaCoef === null || form.intensityCoef === null || !form.pattern) {
          ArcoVue.Message.warning('请补齐雨型与系数')
          return
        }
        if (!String(form.reason || '').trim()) {
          ArcoVue.Message.warning('逐区调整须填写调整原因')
          return
        }
        const index = this.zones.findIndex((z) => z.key === form.key)
        this.invalidateConfirmations()
        if (index >= 0) {
          this.zones.splice(index, 1, { ...form, state: 'adjusted' })
        }
        this.zoneDrawerVisible = false
        ArcoVue.Message.success('已保存分区调整，标记为已调整')
      },
      openPlanDrawer(record) {
        const copy = JSON.parse(JSON.stringify(record))
        copy.openingRows = copy.openingRows || []
        copy.directiveRows = copy.directiveRows || []
        copy.ruleRows = copy.ruleRows || []
        this.planForm = copy
        this.planOriginal = ReservoirTaskStore.clone(record)
        this.planSchemeRef = this.defaultSchemeRef(copy)
        this.planFloodRef = ''
        this.planDrawerVisible = true
      },
      restoreArchiveMaxFlow() {
        if (this.planForm) this.planForm.allowedMaxFlow = this.planForm.archiveMaxDischarge
      },
      schemeOptionsFor(plan) {
        if (!plan || !window.DispatchPreset) return []
        return DispatchPreset.schemesFor('reservoir', plan.name).map((s) => ({ label: s.name + (s.isDefault ? '（默认）' : ''), value: s.id, scheme: s }))
      },
      // 抽屉内直接复用：打开时预选本库默认方案
      defaultSchemeRef(plan) {
        const defaults = this.schemeOptionsFor(plan).find((s) => s.scheme.isDefault)
        return defaults ? defaults.value : ''
      },
      onPlanModeChange() {
        const form = this.planForm
        if (!form) return
        form.confirmed = false
        if ((form.mode === 'opening' && !form.openingRows.length) || (form.mode === 'directive' && !form.directiveRows.length)) {
          const period = this.activeStagePeriod || {}
          const rows = [{time:period.start || '',value:null},{time:period.end || '',value:null}]
          if (form.mode === 'opening') form.openingRows = rows
          else form.directiveRows = rows
        }
        if (form.mode === 'rule' && !form.ruleRows.length) {
          form.ruleRows = [{ min: null, max: null, flow: null, limitInflow: true, warning: null }]
        }
      },
      // 调度预案带入：预设不含起调水位；过程类按本阶段开始时间换算相对时刻
      applyPresetParams(form, preset) {
        const p = preset.params || {}
        if (preset.mode === 'level') {
          form.controlLevel = p.controlLevel
          form.afterFloodLevel = p.afterFloodLevel
          form.warningFlow = p.warningFlow
          if (p.allowedMaxFlow !== null && p.allowedMaxFlow !== undefined && p.allowedMaxFlow !== '') form.allowedMaxFlow = p.allowedMaxFlow
        } else if (preset.mode === 'flow') {
          form.controlFlow = p.controlFlow
          form.afterFloodLevel = p.afterFloodLevel
        } else if (preset.mode === 'opening' || preset.mode === 'directive') {
          form.warningLevel = p.warningLevel
          const rows = (p.rows || []).map((row) => ({ time: addHours(this.activeStagePeriod && this.activeStagePeriod.start, row.offset), value: row.value }))
          if (form.processBasis) delete form.processBasis[preset.mode]
          if (preset.mode === 'directive') form.directiveRows = rows
          else {
            const hit = this.facilityHit(form.engineeringId, p.facilityId)
            form.openingTarget = hit ? { engineeringId: form.engineeringId, facilityId: hit.structureId, facilityName: hit.name, gateId: '', unit: 'm', sourceSnapshot: ReservoirTaskStore.clone(hit), modelMappingStatus: 'pending' } : null
            form.openingRows = rows
          }
        } else if (preset.mode === 'rule') {
          form.warningFlow = p.warningFlow
          form.ruleRows = ReservoirTaskStore.clone(p.rows || [])
        }
      },
      facilityHit(engineeringId, facilityId) {
        const archive = window.EngineeringArchive ? EngineeringArchive.load().find((row) => row.type === 'reservoir' && row.id === engineeringId) : null
        return archive && (archive.dischargeStructures || []).find((row) => row.structureId === facilityId) || null
      },
      applyScheme() {
        const form = this.planForm
        if (!form) return
        const option = this.schemeOptionsFor(form).find((s) => s.value === this.planSchemeRef)
        if (!option) {
          ArcoVue.Message.warning('请选择本库可用的单工程调度方案')
          return
        }
        form.mode = option.scheme.mode
        this.applyPresetParams(form, option.scheme)
        // 复用快照仅留作追溯，页面不展示所复用的方案及版本；调度参数方案名称由人工填写
        form.schemeAdoption = ReservoirTaskStore.clone(option.scheme)
        form.confirmed = false
        ArcoVue.Message.success('已带入方案参数')
      },
      // 联合调度场景：把场景内各水库的默认调度参数带入当前阶段，仍需逐库核对确认
      applyScenario() {
        const option = this.scenarioOptions.find((s) => s.value === this.scenarioRef)
        if (!option) {
          ArcoVue.Message.warning('请选择联合调度场景')
          return
        }
        const members = option.scenario.members || []
        let count = 0
        this.plans.forEach((plan, index) => {
          const member = members.find((item) => item.projectType === 'reservoir' && item.projectName === plan.name)
          if (!member) return
          const next = ReservoirTaskStore.clone(plan)
          next.mode = member.mode
          this.applyPresetParams(next, member)
          next.schemeAdoption = ReservoirTaskStore.clone(member)
          next.confirmed = false
          this.plans.splice(index, 1, next)
          count++
        })
        this.basic.scheme = option.scenario.name
        this.invalidateConfirmations()
        ArcoVue.Message.success('已带入「' + option.scenario.name + '」的本阶段调度参数（' + count + ' 座水库），仍需逐库核对确认')
      },
      // 所选洪水场次中与当前水库对应的工程参数：按调度预案的稳定工程标识匹配并逐项核对；
      // 定开度另需本库确有对应泄洪设施档案。带入后为待确认值，历史操作不自动成为执行指令。
      floodParamCandidates(plan) {
        const record = this.floodRecord
        const project = window.DispatchPreset ? DispatchPreset.projects().find(item => item.type === 'reservoir' && item.name === plan.name) : null
        if (!record || !project) return []
        return (record.parameters || []).filter(param => param.projectId === project.id).map(param => {
          const checks = DispatchPreset.parameterChecks(param)
          const facilityMissing = param.mode === 'opening' && param.params && !this.facilityHit(plan.engineeringId, param.params.facilityId)
          const failed = checks.find(item => !item.ok)
          return Object.assign({}, param, { checks, ok: !facilityMissing && !failed, reason: facilityMissing ? '本库缺少对应的泄洪设施档案' : failed ? failed.reason : '' })
        })
      },
      planSourceLabel(plan) { return plan.floodParamAdoption ? '洪水场次参数（' + plan.floodParamAdoption.floodCode + '）' : plan.schemeAdoption ? '复用调度预案' : '人工配置' },
      openFloodDiff() {
        const param = this.planForm && this.floodParamCandidates(this.planForm).find(item => item.id === this.planFloodRef)
        if (!param || !param.ok) { ArcoVue.Message.warning('请选择本库可复用的洪水场次参数'); return }
        this.floodDiffParam = param
        this.floodDiffVisible = true
      },
      // 确认带入：模式与参数复制为本阶段的待确认值并记录来源；起调水位属任务初始条件，不从场次参数带入。
      applyFloodParams() {
        const form = this.planForm, param = this.floodDiffParam, flood = this.floodRecord
        if (!form || !param || !flood) return
        form.mode = param.mode
        this.applyPresetParams(form, param)
        form.schemeAdoption = { id: 'flood-' + flood.id + '-' + param.id, projectId: param.projectId, projectName: param.projectName, mode: param.mode, params: ReservoirTaskStore.clone(param.params), name: '洪水场次参数' }
        form.floodParamAdoption = { floodId: flood.id, floodCode: flood.code, floodName: flood.name, parameterId: param.id, projectName: param.projectName, mode: param.mode, takenAt: new Date().toISOString(), sourceSnapshot: ReservoirTaskStore.clone(param) }
        form.confirmed = false
        this.floodDiffVisible = false
        ArcoVue.Message.success('已带入洪水场次参数，仍需逐库核对确认')
      },
      addProcessRow(kind) {
        const form = this.planForm
        if (!form) return
        const rows = kind === 'opening' ? form.openingRows : form.directiveRows
        if (rows.length >= ForecastProcessTools.MAX_ROWS) { ArcoVue.Message.warning('过程点数不能超过10000'); return }
        rows.push({ time: '', value: null })
      },
      removeProcessRow(kind, index) {
        const form = this.planForm
        if (!form) return
        const rows = kind === 'opening' ? form.openingRows : form.directiveRows
        rows.splice(index, 1)
      },
      addRuleRow() {
        if (!this.planForm) return
        this.planForm.ruleRows.push({ min: null, max: null, flow: null, limitInflow: true, warning: null })
      },
      removeRuleRow(index) {
        if (!this.planForm) return
        this.planForm.ruleRows.splice(index, 1)
      },
      savePlan() {
        const form = this.planForm
        if (!form) return
        const problems = this.planMissing(form)
        if (problems.length) { ArcoVue.Message.warning('请补齐：' + problems.join('、')); return }
        const changed = this.planOriginal && ReservoirTaskStore.signature(ReservoirTaskStore.controls(this.planOriginal)) !== ReservoirTaskStore.signature(ReservoirTaskStore.controls(form))
        if (changed && this.fixedLocked && !String(form.adjustmentReason || '').trim()) { ArcoVue.Message.warning('请填写本次调度调整依据'); return }
        if (changed && String(form.adjustmentReason || '').trim()) {
          form.adjustments = (form.adjustments || []).concat({ from:ReservoirTaskStore.controls(this.planOriginal), to:ReservoirTaskStore.controls(form), reason:form.adjustmentReason.trim(), time:new Date().toISOString() })
        }
        const index = this.plans.findIndex(plan => plan.key === form.key)
        this.captureManualProcess()
        form.confirmed = true
        form.confirmedAt = new Date().toISOString()
        if (index >= 0) this.plans.splice(index,1,ReservoirTaskStore.clone(form))
        this.planDrawerVisible = false
        ArcoVue.Message.success('已保存并确认本库调度参数')
      },
      onSubmit() { this.saveTask(true) },
      saveTask(submit) {
        if (this.submitting || this.storageError) return
        if (submit && !this.canSubmit) { ArcoVue.Message.warning(this.missingItems[0]); return }
        this.submitting = true
        try {
          const task = ReservoirTaskStore.persist(this.payload(),this.editingTaskKey,submit,this.submitRound)
          this.editingTaskKey = task.key; this.fixedLocked = !!task.fixedSnapshot
          history.replaceState(null,'','./forecast-create.html?waterTask='+encodeURIComponent(task.key))
          if (submit) { const dispatch=task.dispatches[task.dispatches.length-1];this.created={taskNo:task.no,batchNo:dispatch.id};this.lastSubmittedId=dispatch.id;this.successVisible=true }
          else ArcoVue.Message.success('水库任务草稿已保存')
        } catch(error) { ArcoVue.Message.error(error.message) }
        finally { this.submitting = false }
      },
    },
    template: `
      <div class="fc-page">
        <div class="fc-topbar">
          <a-button @click="goList">
            <template #icon><icon-left /></template>返回任务列表
          </a-button>
          <span class="fc-topbar-title">{{fixedLocked ? '配置水库调度' : '发起水库预报'}}</span>
          <a-tag color="arcoblue">水库任务</a-tag>
        </div>

        <a-card class="general-card pro-page-card fc-steps-card">
          <a-steps :current="step" @change="value=>{if(fixedLocked && value<=4)step=value}" small label-placement="vertical" class="fc-steps">
            <a-step title="基本/阶段/参数" />
            <a-step :title="inputMode==='DIRECT_INFLOW'?'直接入流资料':'统一雨型/各区雨量'" />
            <a-step :title="inputMode==='DIRECT_INFLOW'?'入流检查':'下垫面/蒸发量'" />
            <a-step title="逐库起调/方式/约束" />
            <a-step title="参数确认提交" />
          </a-steps>
        </a-card>

        <a-card class="general-card fc-body-card">
          <a-alert v-if="storageError" type="error" :closable="false" class="fc-alert">{{storageError}}</a-alert>
          <a-alert v-if="fixedLocked" type="info" :closable="false" class="fc-alert">任务固定输入已锁定，可调整逐库调度参数。<a-link @click="copyAsNew">复制为新任务</a-link></a-alert>
          <div v-if="step === 1" :inert="fixedLocked" class="fc-step-body">
            <h3 class="fc-section-title">基本信息</h3>
            <a-form :model="basic" layout="vertical" class="fc-form-grid">
              <a-form-item label="预报任务名称" required>
                <a-input v-model="basic.name" :disabled="fixedLocked" placeholder="如 姚江流域 2026 年第 9 号洪水场次预报" allow-clear />
              </a-form-item>
              <a-form-item label="参与计算水库" required><a-checkbox-group v-model="selectedMembers" :disabled="fixedLocked" :options="memberOptions" @change="changeMembers" /></a-form-item>
              <a-form-item label="复用洪水场次数据（可选）">
                <a-select v-model="basic.reuseFloodId" :disabled="fixedLocked" :options="historyOptions" placeholder="选择需要复用数据的洪水场次" allow-clear @change="changeHistory" />
              </a-form-item>
              <a-form-item label="预报模型" required>
                <a-select v-model="basic.model" :disabled="fixedLocked" :options="modelOptions" placeholder="请选择模型" />
              </a-form-item>
              <a-form-item label="控运时期">
                <a-input :model-value="basic.condition || '按起报时间自动匹配'" disabled />
              </a-form-item>
            </a-form>

            <h3 class="fc-section-title fc-section-gap">所处阶段与参数</h3>
            <a-form :model="stage" layout="vertical" class="fc-form-grid">
              <a-form-item label="所处阶段" required style="grid-column: 1 / -1">
                <a-radio-group v-model="stage.phase" :disabled="fixedLocked" @change="stageEdited">
                  <a-radio v-for="opt in stageOptions" :key="opt.value" :value="opt.value">{{ opt.label }}</a-radio>
                </a-radio-group>
              </a-form-item>
              <a-form-item label="预报开始时间" required>
                <a-date-picker v-model="stage.startTime" :disabled="fixedLocked" :disabled-date="disableFutureDay" @change="validateStartTime" show-time format="YYYY-MM-DD HH:mm" value-format="YYYY-MM-DD HH:mm" style="width: 100%" />
              </a-form-item>
              <a-form-item v-if="stage.phase === 'pre'" label="预泄期（h）" required>
                <a-input-number v-model="stage.preHours" :disabled="fixedLocked" @change="stageEdited" :min="1" :max="240" :precision="0" style="width: 100%" />
              </a-form-item>
              <a-form-item v-if="stage.phase === 'pre'" label="台风期预报时长（天）" required>
                <a-input-number v-model="stage.typhoonDays" :disabled="fixedLocked" @change="stageEdited" :min="1" :max="30" :precision="0" style="width: 100%" />
              </a-form-item>
              <a-form-item v-if="stage.phase === 'flood'" label="洪水期预报时长（h）" required>
                <a-input-number v-model="stage.floodHours" :disabled="fixedLocked" @change="stageEdited" :min="1" :max="720" :precision="0" style="width: 100%" />
              </a-form-item>
              <a-form-item v-if="stage.phase === 'post'" label="洪水后期预报时长（h）" required>
                <a-input-number v-model="stage.recessionHours" :disabled="fixedLocked" @change="stageEdited" :min="1" :max="720" :precision="0" style="width: 100%" />
              </a-form-item>
              <a-form-item label="预报结束时间"><span>{{stageEndTime || '待填写有效预报时长'}}</span></a-form-item><a-form-item label="径流系数" required>
                <a-input-number v-model="stage.runoffCoefficient" :disabled="fixedLocked" @change="stageEdited" :min="0" :max="1" :step="0.01" :precision="2" style="width: 100%" />
              </a-form-item>
            </a-form>
          </div>

          <div v-else-if="step === 2" :inert="fixedLocked" class="fc-step-body">
            <h3 class="fc-section-title">统一驱动方式（任务级单选）</h3>
            <a-radio-group v-model="inputMode" :disabled="fixedLocked" type="button" class="fc-mode-switch" @change="onModeChange">
              <a-radio value="RAINFALL">降雨驱动</a-radio>
              <a-radio value="DIRECT_INFLOW">水库直接入流</a-radio>
            </a-radio-group>
            <p class="fc-note">任务级单选：同任务相关水库统一降雨驱动或直接入流，成员/调度不提供覆盖开关；切换方式须新建任务。</p>

            <div v-if="inputMode === 'RAINFALL'" class="fc-form-block fc-rain-section">
              <a-form :model="rainfall" layout="vertical" class="fc-form">
                <a-form-item label="降雨来源" required>
                  <a-radio-group v-model="rainfall.source" :disabled="fixedLocked" @change="onRainSourceChange">
                    <a-radio v-for="opt in rainSourceOptions" :key="opt.value" :value="opt.value">{{ opt.label }}</a-radio>
                  </a-radio-group>
                </a-form-item>
                <div v-if="rainfall.source==='forecast'" class="fc-weather-settings"><a-form-item label="气象接口" required><a-select v-model="rainfall.weatherProvider" :options="weatherProviderOptions" :disabled="fixedLocked" @change="receiveWeather" /></a-form-item><a-form-item label="面雨量系数"><a-input-number v-model="unified.areaCoef" :disabled="fixedLocked" :min="0" :precision="2" :step="0.01" @change="weatherParametersChanged" style="width:100%" /></a-form-item><a-form-item label="雨强系数"><a-input-number v-model="unified.intensityCoef" :disabled="fixedLocked" :min="0" :precision="2" :step="0.01" @change="weatherParametersChanged" style="width:100%" /></a-form-item></div>
                <a-form-item v-if="rainfall.source!=='forecast'" label="降雨时间段" required>
                  <a-range-picker v-model="rainfall.range" :disabled="fixedLocked" @change="rainConditionsChanged" show-time format="YYYY-MM-DD HH:mm" style="width: 100%" />
                </a-form-item>
                <a-form-item v-if="rainfall.source==='forecast'" label="空间范围" required class="fc-rain-region">
                  <a-select v-model="rainfall.region" :disabled="fixedLocked" @change="rainConditionsChanged" :options="rainfall.source==='forecast'?weatherRegionOptions:regionOptions" placeholder="请选择空间范围" allow-clear /><span class="fc-rain-total">{{rainfall.source==='forecast'?'72小时累计面雨量':'累计面雨量'}} <strong>{{rainfallTotal===null?'—':rainfallTotal}}</strong> mm</span>
                </a-form-item>
                <a-form-item v-if="rainfall.source!=='forecast'" label="余姚市累计面雨量（mm）" required><a-input-number v-model="rainfall.manualTotal" :disabled="fixedLocked || datasetAdopted" :min="0" :precision="3" placeholder="填写余姚市面雨量" style="width:100%" /></a-form-item>
              </a-form>
              <a-space v-if="!['forecast','manual'].includes(rainfall.source)" wrap class="fc-source-actions"><a-button :disabled="fixedLocked || !rainfall.source" @click="openInputSource('rain')">选择降雨资料</a-button><a-button :disabled="fixedLocked" @click="useCalculationRange">采用计算时段</a-button><a-button v-if="rainfall.adoption" @click="viewInputCopy(rainfall.adoption)">查看采用副本</a-button></a-space>
              <div v-if="rainfall.source==='forecast' && rainfallChartRows.length" class="fc-rain-layout">
                <div class="fc-rain-plot"><forecast-rain-chart :rows="rainfallChartRows" /><a-alert v-if="rainfall.source==='forecast'" :closable="false">起报起72小时假设降雨，实际气象接口待接入。</a-alert></div>
                <div class="fc-rain-table"><a-table :columns="[{title:'采用时间',slotName:'time',width:200},{title:'时段雨量（mm）',slotName:'rain',width:140}]" :data="rainfallChartRows" size="small" :pagination="{pageSize:6}" :scroll="{x:340,y:288}" :row-key="record=>rainfallChartRows.indexOf(record)"><template #time="{record}"><span v-if="rainfall.source==='design'||rainfall.source==='forecast'||datasetAdopted">{{record.time}}</span><a-input v-else v-model="record.time" :disabled="fixedLocked" @change="invalidateConfirmations" /></template><template #rain="{record}"><span v-if="rainfall.source==='forecast'||datasetAdopted">{{record.rainfall}}</span><a-input-number v-else :model-value="record.rainfall" :disabled="fixedLocked" :min="0" style="width:100%" @update:model-value="value=>editRainValue(record,rainfallChartRows.indexOf(record),value)" /></template></a-table></div>
              </div>
              <a-empty v-if="rainfall.source==='forecast' && !rainfallChartRows.length" description="当前区域尚未提供预报降雨资料" /><a-alert v-if="rainfall.source==='historical-flood' && !rainfall.adoption" type="warning" :closable="false">该场次未保存可复用的降雨资料：可改用其他降雨来源，工程参数仍可在逐库调度中按对应工程复用。</a-alert><a-alert v-if="datasetAdopted" type="success" :closable="false">已复制「{{ rainfall.adoption.sourceCode }} {{ rainfall.adoption.name }}」的最终区域过程；过程只读，雨型与系数仅作来源依据。</a-alert>
            </div>

            <div v-else class="fc-form-block fc-form-block-wide">
              <a-table :columns="[{title:'水库',dataIndex:'name',width:140},{title:'本次采用资料',slotName:'adoption',width:320},{title:'操作',slotName:'operations',width:180}]" :data="directRows" :pagination="false" :bordered="false" :scroll="{x:640}" row-key="key">
                <template #adoption="{record}">{{record.adoption ? record.adoption.sourceCode+' · '+record.adoption.name : '待补充'}}</template>
                <template #operations="{record}"><a-space class="pro-table-ops"><a-button type="text" size="small" :disabled="fixedLocked" @click="openInputSource('inflow',record)">选择资料</a-button><a-button v-if="record.adoption" type="text" size="small" @click="viewInputCopy(record.adoption)">查看采用</a-button></a-space></template>
              </a-table>
              <a-alert type="info" :closable="false" class="fc-alert">直接入流按本库复用当前资料和过程；不设业务多版本，缺失不回退降雨。</a-alert>
            </div>

            <template v-if="inputMode==='RAINFALL' && rainfall.source!=='forecast'">
            <h3 class="fc-section-title">统一雨型与雨量系数</h3>
            <div class="fc-unified">
              <a-form :model="unified" layout="vertical" class="fc-unified-form">
                <a-form-item label="雨型" required>
                  <a-select v-model="unified.pattern" :disabled="fixedLocked || datasetAdopted" :options="rainfall.source==='manual'?manualPatternOptions:patternOptions" />
                </a-form-item>
                <a-form-item label="面雨量系数">
                  <a-input-number v-model="unified.areaCoef" :disabled="fixedLocked || datasetAdopted" :min="0" :step="0.01" :precision="2" style="width: 100%" />
                </a-form-item>
                <a-form-item label="雨强系数">
                  <a-input-number v-model="unified.intensityCoef" :disabled="fixedLocked || datasetAdopted" :min="0" :step="0.01" :precision="2" style="width: 100%" />
                </a-form-item>
              </a-form>
              <a-button v-if="!datasetAdopted" type="primary" :disabled="fixedLocked" @click="openUnifiedApply">统一应用</a-button>
            </div>
            <p class="fc-note">{{rainfall.source==='manual'?'各区面雨量独立填报，按雨型权重在采用时段内分配。':datasetAdopted?'各区域过程直接取自所采用资料的最终区域降雨数据集，时间按采用开始时间对齐；雨型与系数仅作来源依据，不重复执行。':'各区换算面雨量＝本区域面雨量×本区域面雨量系数；雨强系数不叠乘累计雨量。'}}</p>

            <h3 class="fc-section-title fc-section-gap">各库区雨量</h3>
            <a-table
              :columns="[
                { title: '分区', dataIndex: 'name', minWidth: 150 },
                { title: '状态', dataIndex: 'state', width: 100, slotName: 'state' },
                { title: '来源版本', dataIndex: 'source', minWidth: 140 },
                { title: '累计面雨量（mm）', dataIndex: 'total', width: 180, slotName:'rainTotal' },
                { title: '换算后面雨量（mm）', dataIndex: 'convertedTotal', width: 170, slotName:'convertedTotal' },
                { title: '雨型', dataIndex: 'pattern', minWidth: 180, slotName: 'pattern' },
                { title: '面雨量系数', dataIndex: 'areaCoef', width: 120, slotName: 'areaCoef' },
                { title: '雨强系数', dataIndex: 'intensityCoef', width: 110, slotName: 'intensityCoef' },
                { title: '覆盖状态', dataIndex: 'cover', width: 120, slotName: 'cover' },
                { title: '操作', dataIndex: 'operations', width: 90, fixed: 'right', slotName: 'operations' },
              ].filter(c=>(rainfall.source!=='manual'||!['areaCoef','intensityCoef','operations'].includes(c.dataIndex))&&(!datasetAdopted||c.dataIndex!=='operations'))"
              :data="zones"
              :pagination="false"
              :bordered="false"
              :scroll="{ x: 1320 }"
              row-key="key"
            >
              <template #rainTotal="{record}"><a-input-number v-if="rainfall.source!=='forecast' && !datasetAdopted" v-model="record.manualTotal" :disabled="fixedLocked" :min="0" :precision="3" placeholder="手填本库区面雨量" @change="invalidateConfirmations" style="width:100%" /><span v-else>{{record.total??'—'}}</span></template>
              <template #convertedTotal="{record}">{{record.total??'—'}}</template>
              <template #state="{ record }">
                <a-tag :color="record.state === 'adjusted' ? 'orange' : 'gray'" size="small">
                  {{ record.state === 'adjusted' ? '已调整' : '继承' }}
                </a-tag>
              </template>
              <template #pattern="{ record }">{{ formatPattern(record.pattern) }}</template>
              <template #areaCoef="{ record }"><a-input-number v-if="rainfall.regionalMode && !datasetAdopted" v-model="record.areaCoef" :disabled="fixedLocked" :min="0" :precision="2" @change="invalidateConfirmations" style="width:100%" /><span v-else>{{record.areaCoef}}</span></template>
              <template #intensityCoef="{ record }"><a-input-number v-if="rainfall.regionalMode && !datasetAdopted" v-model="record.intensityCoef" :disabled="fixedLocked" :min="0" :precision="2" @change="invalidateConfirmations" style="width:100%" /><span v-else>{{record.intensityCoef}}</span></template>
              <template #cover="{ record }">
                <a-tag :color="record.state === 'adjusted' ? 'orange' : 'arcoblue'" size="small">
                  {{ record.state === 'adjusted' ? '人工覆盖' : '继承统一值' }}
                </a-tag>
              </template>
              <template #operations="{ record }">
                <a-link :disabled="fixedLocked" @click="openZoneDrawer(record)">调整</a-link>
              </template>
            </a-table>
            <div v-if="rainfall.source!=='manual' && !datasetAdopted" class="fc-hint"><icon-info-circle /> 累计降雨量或面雨量系数变化后，自动更新各库区累计面雨量。</div>
            <a-tabs v-if="rainfall.source!=='forecast'"><a-tab-pane v-for="region in payload().inputProcesses.rain" :key="region.key" :title="region.name"><forecast-input-series v-if="region.rows.length" :rows="region.rows" /><a-empty v-else :description="datasetAdopted ? '本库区在所采用资料中没有最终区域过程' : '填写本区面雨量并选择可用雨型后生成过程'" /></a-tab-pane></a-tabs>
            </template>
          </div>

          <div v-else-if="step === 3" :inert="fixedLocked" class="fc-step-body">
            <template v-if="inputMode==='RAINFALL'">
            <h3 class="fc-section-title fc-section-gap">下垫面初值</h3>
            <div class="fc-initial-toolbar">
              <span class="fc-initial-label">数据来源</span>
              <a-radio-group v-model="initialEntryMode" :disabled="fixedLocked" @change="changeInitialMode">
                <a-radio value="manual">人工填报</a-radio>
                <a-radio value="soil">按土壤状态带入</a-radio>
              </a-radio-group>
              <span v-if="initialEntryMode==='soil'" class="fc-initial-label">土壤状态</span>
              <a-select
                v-if="initialEntryMode==='soil'"
                v-model="initialSoilState" :disabled="fixedLocked"
                :options="initialSoilStateOptions"
                class="fc-initial-soil-select"
                aria-label="下垫面土壤状态"
                @change="loadSoilDefaults"
              />
              <a-button v-if="initialEntryMode==='soil'" :disabled="fixedLocked || !initialSoilState" @click="loadSoilDefaults">重新带入状态值</a-button>
            </div>
            <a-table
              :columns="[
                { title: '水库名称', dataIndex: 'engineering', width: 150 },
                { title: '上层土壤含水量（WU0，mm）', dataIndex: 'wu0', minWidth: 230, slotName: 'wu0' },
                { title: '下层土壤含水量（WL0，mm）', dataIndex: 'wl0', minWidth: 230, slotName: 'wl0' },
                { title: '深层土壤含水量（WD0，mm）', dataIndex: 'wd0', minWidth: 230, slotName: 'wd0' },
                { title: '自由水蓄水库蓄水深（S0，mm）', dataIndex: 's0', minWidth: 270, slotName: 's0' },
                { title: '产流面积（FR0）', dataIndex: 'fr0', minWidth: 180, slotName: 'fr0' },
              ]"
              :data="initialRows"
              :pagination="false"
              :bordered="false"
              :scroll="{ x: 1300 }"
              row-key="key"
            >
              <template #wu0="{ record }"><a-input-number v-model="record.wu0" @change="invalidateConfirmations" :disabled="fixedLocked" :precision="2" :min="0" size="small" placeholder="必填" style="width: 100%" /></template>
              <template #wl0="{ record }"><a-input-number v-model="record.wl0" @change="invalidateConfirmations" :disabled="fixedLocked" :precision="2" :min="0" size="small" placeholder="必填" style="width: 100%" /></template>
              <template #wd0="{ record }"><a-input-number v-model="record.wd0" @change="invalidateConfirmations" :disabled="fixedLocked" :precision="2" :min="0" size="small" placeholder="必填" style="width: 100%" /></template>
              <template #s0="{ record }"><a-input-number v-model="record.s0" @change="invalidateConfirmations" :disabled="fixedLocked" :precision="2" :min="0" size="small" placeholder="必填" style="width: 100%" /></template>
              <template #fr0="{ record }"><a-input-number v-model="record.fr0" @change="invalidateConfirmations" :disabled="fixedLocked" :precision="2" :min="0" size="small" placeholder="必填" style="width: 100%" /></template>
            </a-table>
            <div class="fc-hint">
              <icon-info-circle /> {{initialEntryMode==='manual'?'逐库人工填写，缺失不套用土壤状态默认值。':'状态值取自数据准备；调整仅用于本次预报，不回写默认配置。'}} FR0 单位待模型接口确认。
            </div>

            <h3 class="fc-section-title fc-section-gap">统一蒸发量</h3>
            <a-form layout="vertical" class="fc-unified-form"><a-form-item label="蒸发（mm/d）" required><a-input-number v-model="unified.evap" :disabled="fixedLocked" :min="0" :step="0.1" :precision="1" style="width:240px;max-width:100%" @change="syncUnifiedEvap" /></a-form-item></a-form>
            </template>
            <template v-else><h3 class="fc-section-title">给定入流检查</h3><a-alert :closable="false">本任务直接采用各水库入流过程，跳过产汇流，无需设置下垫面与蒸发。</a-alert><a-descriptions :column="1" class="fc-source-summary"><a-descriptions-item v-for="row in directRows" :key="row.key" :label="row.name">{{row.adoption ? row.adoption.sourceCode : '待补充'}}</a-descriptions-item></a-descriptions></template>
          </div>

          <div v-else-if="step === 4" class="fc-step-body">
            <div class="fc-period-toolbar"><a-radio-group :model-value="activePeriod" type="button" @change="changePeriod"><a-radio v-for="part in periods" :key="part.key" :value="part.key">{{part.label}}</a-radio></a-radio-group></div>
            <a-alert v-if="continuedState" :closable="false" class="fc-alert">来洪期接续预泄期末状态，不重新填写起调水位或下垫面初值。</a-alert>
            <h3 class="fc-section-title">逐库起调 / 调度模式 / 约束</h3>
            <div class="fc-scheme-row" style="margin: 0 0 16px">
              <span style="font-size: 13px; color: var(--color-text-2); white-space: nowrap">联合调度场景</span>
              <a-select v-model="scenarioRef" :options="scenarioOptions" placeholder="可选，选择场景后带入本阶段各库调度参数" allow-clear style="flex: 1; max-width: 360px" />
              <a-button type="outline" :disabled="!scenarioRef" @click="applyScenario">带入场景参数</a-button>
            </div>
            <a-table
              :columns="[
                { title: '水库', dataIndex: 'name', minWidth: 140 },
                { title: '调度模式', dataIndex: 'mode', width: 130, slotName: 'mode' },
                { title: '起调水位（m）', dataIndex: 'startLevel', width: 150, slotName:'startLevel' },
                { title: '关键参数', dataIndex: 'params', minWidth: 320, slotName: 'params' },
                { title: '参数来源', dataIndex: 'paramSource', width: 130, slotName: 'paramSource' },
                { title: '操作', dataIndex: 'operations', width: 90, fixed: 'right', slotName: 'operations' },
              ]"
              :data="plans"
              :pagination="false"
              :bordered="false"
              :scroll="{ x: 1180 }"
              row-key="key"
            >
              <template #mode="{ record }">
                <a-tag :color="methodTagColor(record.mode)" size="small">{{ methodLabel(record.mode) }}</a-tag>
              </template>
              <template #startLevel="{record}">{{continuedState ? '接续预泄期末' : record.startLevel}}</template>
              <template #params="{ record }">
                <span class="fc-cell-main">{{ planParamSummary(record) }}</span>
              </template>
              <template #paramSource="{ record }"><a-tag :color="record.floodParamAdoption ? 'purple' : record.schemeAdoption ? 'arcoblue' : 'gray'" size="small">{{ record.floodParamAdoption ? '洪水场次参数' : record.schemeAdoption ? '复用预设' : '人工配置' }}</a-tag></template>
              <template #confirmed="{record}"><a-tag :color="record.confirmed ? 'green' : 'orange'" size="small">{{record.confirmed ? '已确认' : '待确认'}}</a-tag></template>
              <template #operations="{ record }">
                <a-link @click="openPlanDrawer(record)">设置</a-link>
              </template>
            </a-table>
          </div>

          <div v-else class="fc-step-body">
            <h3 class="fc-section-title">参数确认提交</h3>
            <a-descriptions :column="2" size="medium" class="fc-summary" :label-style="{ width: '130px' }">
              <a-descriptions-item label="预报任务名称">{{ basic.name || '—' }}</a-descriptions-item>
              <a-descriptions-item label="复用数据来源">{{ (historyOptions.find(o => o.value === basic.reuseFloodId) || {}).label || '未复用场次数据' }}</a-descriptions-item>
              <a-descriptions-item label="预报模型">{{ (modelOptions.find(o => o.value === basic.model) || {}).label || '—' }}</a-descriptions-item>
              <a-descriptions-item label="所处阶段">{{ stageLabel }}</a-descriptions-item>
              <a-descriptions-item label="阶段时间" :span="2">{{ stageTimeSummary }}</a-descriptions-item>
              <a-descriptions-item v-if="stage.phase === 'pre'" label="预泄期">{{ stage.preHours }} h</a-descriptions-item>
              <a-descriptions-item v-if="stage.phase === 'pre'" label="台风期预报时长">{{ stage.typhoonDays }} 天</a-descriptions-item>
              <a-descriptions-item v-if="stage.phase === 'flood'" label="洪水期预报时长">{{ stage.floodHours }} h</a-descriptions-item>
              <a-descriptions-item v-if="stage.phase === 'post'" label="洪水后期预报时长">{{ stage.recessionHours }} h</a-descriptions-item>
              <a-descriptions-item label="径流系数">{{ stage.runoffCoefficient }}</a-descriptions-item>
              <a-descriptions-item label="入流驱动方式">{{ inputModeLabel }}</a-descriptions-item>
              <a-descriptions-item v-if="inputMode === 'RAINFALL'" label="降雨来源">{{ rainfallSourceText }}</a-descriptions-item>
              <a-descriptions-item v-if="inputMode === 'RAINFALL'" label="降雨时段">{{ (rainfall.range || []).join(' ~ ') || '—' }}</a-descriptions-item>
              <a-descriptions-item v-if="datasetAdopted" label="降雨采用依据" :span="2">{{ adoptionBasisText }}</a-descriptions-item>
              <a-descriptions-item v-if="inputMode === 'DIRECT_INFLOW'" label="直接入流资料" :span="2">{{ directSummary }}</a-descriptions-item>
              <a-descriptions-item label="下垫面初值">{{initialEntryMode==='soil'?'按土壤状态带入 / '+initialSoilStateLabel:'人工填报'}}；{{ initialRows.length }} 座水库逐库确认</a-descriptions-item>
              <a-descriptions-item label="工 况">{{ basic.condition }}</a-descriptions-item>
              <a-descriptions-item v-if="inputMode==='RAINFALL'" label="雨型与系数">{{formatPattern(unified.pattern)}}；已调整分区 {{ adjustedZoneCount }} 个</a-descriptions-item>
              <a-descriptions-item label="逐库调度模式">{{ planSummary }}</a-descriptions-item>
              <a-descriptions-item label="调度参数来源" :span="2">{{ planSourceSummary }}</a-descriptions-item>
            </a-descriptions>

            <a-alert v-if="!canSubmit" type="warning" show-icon :closable="false" class="fc-submit-alert">
              缺少必选项：{{ missingItems.join('、') }}，补齐后方可提交。
            </a-alert>
            <a-alert type="info" :closable="false" class="fc-submit-alert">提交后调度进入「已提交」，等待模型计算。</a-alert>
          </div>

          <div class="fc-actions">
            <a-button v-if="step > 1" @click="prev">上一步</a-button>
            <a-button v-if="step < 5" type="primary" @click="next">下一步</a-button>
            <a-button v-else type="primary" :disabled="!canSubmit || !!lastSubmittedId" :loading="submitting" @click="onSubmit">{{fixedLocked ? '提交新调度' : '创建并提交'}}</a-button>
            <a-button :disabled="!!storageError" @click="saveTask(false)">保存草稿</a-button>
            <a-button @click="goList">返回任务列表</a-button>
          </div>
        </a-card>

        <a-drawer
          v-model:visible="zoneDrawerVisible"
          :title="zoneDrawerTitle"
          width="min(500px,100vw)"
          unmount-on-close
          @cancel="zoneDrawerVisible = false"
        >
          <div v-if="zoneForm" class="fc-drawer-form">
            <div class="fc-drawer-row">
              <span class="fc-drawer-label">当前状态</span>
              <a-tag :color="zoneForm.state === 'adjusted' ? 'orange' : 'gray'" size="small">
                {{ zoneForm.state === 'adjusted' ? '已调整' : '继承' }}
              </a-tag>
            </div>
            <div class="fc-drawer-row">
              <span class="fc-drawer-label">来源版本</span>
              <span>{{ zoneForm.source }}</span>
            </div>
            <a-form layout="vertical">
              <a-form-item label="雨型">
                <a-select v-model="zoneForm.pattern" disabled :options="patternOptions" />
              </a-form-item>
              <a-form-item label="面雨量系数">
                <a-input-number v-model="zoneForm.areaCoef" :min="0" :step="0.01" :precision="2" style="width: 100%" />
              </a-form-item>
              <a-form-item label="雨强系数">
                <a-input-number v-model="zoneForm.intensityCoef" :min="0" :step="0.01" :precision="2" style="width: 100%" />
              </a-form-item>
              <a-form-item label="最终累计量（mm）">
                <a-input-number :model-value="rainfallTotal===null||zoneForm.areaCoef===null?null:Math.round(rainfallTotal*zoneForm.areaCoef*1000)/1000" disabled :precision="3" style="width: 100%" />
                <div class="fc-drawer-tip">累计降雨量 × 本库区面雨量系数。</div>
              </a-form-item>
              <a-form-item label="调整原因（必填）">
                <a-textarea v-model="zoneForm.reason" placeholder="请说明逐区调整依据" :auto-size="{ minRows: 2, maxRows: 4 }" />
              </a-form-item>
            </a-form>
          </div>
          <template #footer>
            <a-button @click="zoneDrawerVisible = false">取消</a-button>
            <a-button type="primary" @click="saveZone">保存调整</a-button>
          </template>
        </a-drawer>

        <a-modal v-model:visible="unifiedModalVisible" title="统一应用确认" width="min(480px,100vw)" @cancel="unifiedModalVisible = false">
          <p class="fc-modal-desc">
            当前有 {{ adjustedZoneCount }} 个分区已人工调整。重新统一应用不会静默覆盖，请选择处理方式：
          </p>
          <a-radio-group v-model="overwriteChoice" direction="vertical">
            <a-radio value="keep">保留已改值（仅应用到继承分区）</a-radio>
            <a-radio value="overwrite">覆盖已改值（全部分区按统一值重算）</a-radio>
          </a-radio-group>
          <template #footer>
            <a-button @click="unifiedModalVisible = false">取消</a-button>
            <a-button type="primary" @click="confirmUnifiedApply">确认应用</a-button>
          </template>
        </a-modal>

        <a-drawer
          v-model:visible="planDrawerVisible"
          :title="planDrawerTitle"
          width="min(560px, 100vw)"
          unmount-on-close
          @cancel="planDrawerVisible = false"
        >
          <div v-if="planForm" class="fc-drawer-form">
            <a-form layout="vertical">
              <a-form-item label="调度模式" required>
                <a-radio-group v-model="planForm.mode" type="button" class="fc-mode-radios" @change="onPlanModeChange">
                  <a-radio v-for="opt in methodOptions" :key="opt.value" :value="opt.value">{{ opt.label }}</a-radio>
                </a-radio-group>
              </a-form-item>
              <a-form-item label="复用单工程方案">
                <div class="fc-scheme-row" style="margin-top: 0">
                  <a-select
                    v-model="planSchemeRef"
                    :options="schemeOptionsFor(planForm)"
                    placeholder="选择与本库一致的单工程方案"
                    allow-clear
                    style="flex: 1"
                  />
                  <a-button type="outline" @click="applyScheme">带入参数</a-button>
                </div>
              </a-form-item>
              <a-form-item v-if="planForm && floodRecord && (floodRecord.parameters || []).length" label="复用洪水场次参数">
                <div class="fc-scheme-row" style="margin-top: 0">
                  <a-select v-model="planFloodRef" :options="planParamOptions" placeholder="选择所选洪水场次中本库的调度参数" allow-clear style="flex: 1" />
                  <a-button type="outline" :disabled="!planFloodRef" @click="openFloodDiff">预览差异</a-button>
                </div>
              </a-form-item>
              <a-form-item label="调度参数方案名称" :required="!!planForm.schemeAdoption">
                <a-input v-model="planForm.schemeName" allow-clear />
              </a-form-item>
              <a-form-item label="配置 / 调整依据" :required="needsAdjustmentReason"><a-textarea v-model="planForm.adjustmentReason" placeholder="记录调度调整的业务依据" :auto-size="{minRows:2,maxRows:4}" /></a-form-item>
              <a-form-item label="起调水位（m）" :required="!continuedState">
                <span v-if="continuedState">接续预泄期末状态</span><a-input-number v-else v-model="planForm.startLevel" :disabled="fixedLocked" :precision="2" style="width: 100%" />
              </a-form-item>

              <template v-if="planForm.mode === 'level'">
                <a-form-item label="控制水位（m）" required>
                  <a-input-number v-model="planForm.controlLevel" :precision="2" :min="0" style="width: 100%" />
                </a-form-item>
                <a-form-item label="洪后水位（m）" required>
                  <a-input-number v-model="planForm.afterFloodLevel" :precision="2" :min="0" style="width: 100%" />
                </a-form-item>
                <a-form-item label="允许最大流量（m³/s）">
                  <a-input-number v-model="planForm.allowedMaxFlow" :precision="3" :min="0" placeholder="请输入本次采用值" style="width:100%" />
                  <div class="fc-capacity-source">
                    <span>档案最大泄流能力：{{ planForm.archiveMaxDischarge === null ? '未提供' : planForm.archiveMaxDischarge + ' m³/s' }}</span>
                    <a-button v-if="planForm.archiveMaxDischarge !== null" type="text" size="mini" @click="restoreArchiveMaxFlow">恢复档案值</a-button>
                    <a-tag v-if="planForm.allowedMaxFlow !== planForm.archiveMaxDischarge && planForm.allowedMaxFlow !== null" size="small" color="orange">人工采用</a-tag>
                  </div>
                </a-form-item>
                <div class="fc-control-principle">以水位目标为基准计算下泄流量，再对比下泄约束，结果可超出约束。</div>
                <a-form-item label="预警流量（m³/s）" required>
                  <a-input-number v-model="planForm.warningFlow" :precision="0" :min="0" style="width: 100%" />
                  <div class="fc-drawer-tip">最大下泄流量超过预警流量时提示。</div>
                </a-form-item>
              </template>

              <template v-else-if="planForm.mode === 'flow'">
                <a-form-item label="控制流量（m³/s）" required>
                  <a-input-number v-model="planForm.controlFlow" :precision="0" :min="0" style="width: 100%" />
                  <div class="fc-drawer-tip">在流量约束下尽量降低库水位，后期达到目标后停止泄洪。</div>
                </a-form-item>
                <a-form-item label="后期控制水位（m）" required>
                  <a-input-number v-model="planForm.afterFloodLevel" :precision="2" :min="0" style="width: 100%" />
                  <div class="fc-drawer-tip">后期目标高于本次最高水位时的分支口径待模型核定。</div>
                </a-form-item>
              </template>

              <template v-else-if="planForm.mode === 'opening'">
                <a-form-item label="本库泄洪设施" required>
                  <a-select :model-value="planForm.openingTarget && planForm.openingTarget.facilityId" :options="openingFacilityOptions" placeholder="选择本库设施" @change="setOpeningFacility" />
                </a-form-item>
                <a-alert v-if="!openingFacilityOptions.length" type="warning" :closable="false" class="fc-process-notice">本库尚无泄洪设施档案，需补齐控制对象后配置开度过程。</a-alert>
                <div v-else class="fc-drawer-tip">按所选设施保存开度过程；逐闸孔标识及模型映射仍需对接。</div>
                <a-form-item label="预警水位（m）" required>
                  <a-input-number v-model="planForm.warningLevel" :precision="2" :min="0" style="width: 100%" />
                </a-form-item>
                <div class="fc-process-block">
                  <div class="fc-process-head">
                    <span class="fc-process-title">泄洪闸门开度过程（m）</span>
                    <a-space :size="6">
                      <a-button size="small" @click="downloadProcessTemplate">模板下载</a-button>
                      <a-button size="small" :loading="processImportBusy" @click="pickProcessFile">Excel / CSV 导入</a-button>
                      <a-button size="small" @click="openProcessTool('bulk')">批量赋值</a-button>
                      <a-button size="small" @click="openProcessTool('step')">调整步长</a-button>
                      <a-button size="small" @click="openProcessTool('preview')">输入过程预览</a-button>
                      <a-button size="small" :disabled="!processBasis" @click="openProcessTool('restore')">恢复原始过程</a-button>
                      <a-tooltip content="待模型平台提供试算接口"><a-button size="small" disabled>模型试算</a-button></a-tooltip>
                    </a-space>
                  </div>
                  <a-table
                    size="small"
                    :columns="[
                      { title: '时间', dataIndex: 'time', slotName: 'time' },
                      { title: '开度（m）', dataIndex: 'value', width: 120, slotName: 'value' },
                      { title: '操作', dataIndex: 'ops', width: 70, slotName: 'ops' },
                    ]"
                    :data="planForm.openingRows"
                    :pagination="{pageSize:20}"
                    :bordered="false"
                    :row-key="record => planForm.openingRows.indexOf(record)"
                    :scroll="{x:420}"
                  >
                    <template #time="{ record }">
                      <a-date-picker v-model="record.time" show-time format="YYYY-MM-DD HH:mm" size="small" style="width: 100%" />
                    </template>
                    <template #value="{ record }">
                      <a-input-number v-model="record.value" :precision="2" :min="0" size="small" style="width: 100%" />
                    </template>
                    <template #ops="{ record, rowIndex }">
                      <a-link status="danger" @click="removeProcessRow('opening', planForm.openingRows.indexOf(record))">移除</a-link>
                    </template>
                  </a-table>
                  <a-button size="small" type="dashed" long class="fc-process-add" @click="addProcessRow('opening')">添加时段</a-button>
                  <div class="fc-drawer-tip">单位固定为米，输入过程预览不包含模型水位或出库成果。</div>
                </div>
              </template>

              <template v-else-if="planForm.mode === 'directive'">
                <a-form-item label="预警水位（m）" required>
                  <a-input-number v-model="planForm.warningLevel" :precision="2" :min="0" style="width: 100%" />
                </a-form-item>
                <div class="fc-process-block">
                  <div class="fc-process-head">
                    <span class="fc-process-title">指令流量过程（m³/s）</span>
                    <a-space :size="6">
                      <a-button size="small" @click="downloadProcessTemplate">模板下载</a-button>
                      <a-button size="small" :loading="processImportBusy" @click="pickProcessFile">Excel / CSV 导入</a-button>
                      <a-button size="small" @click="openProcessTool('bulk')">批量赋值</a-button>
                      <a-button size="small" @click="openProcessTool('scale')">缩放</a-button>
                      <a-button size="small" @click="openProcessTool('step')">调整步长</a-button>
                      <a-button size="small" @click="openProcessTool('preview')">输入过程预览</a-button>
                      <a-button size="small" :disabled="!processBasis" @click="openProcessTool('restore')">恢复原始过程</a-button>
                      <a-tooltip content="待模型平台提供试算接口"><a-button size="small" disabled>模型试算</a-button></a-tooltip>
                    </a-space>
                  </div>
                  <a-table
                    size="small"
                    :columns="[
                      { title: '时间', dataIndex: 'time', slotName: 'time' },
                      { title: '指令流量（m³/s）', dataIndex: 'value', width: 140, slotName: 'value' },
                      { title: '操作', dataIndex: 'ops', width: 70, slotName: 'ops' },
                    ]"
                    :data="planForm.directiveRows"
                    :pagination="{pageSize:20}"
                    :bordered="false"
                    :row-key="record => planForm.directiveRows.indexOf(record)"
                    :scroll="{x:420}"
                  >
                    <template #time="{ record }">
                      <a-date-picker v-model="record.time" show-time format="YYYY-MM-DD HH:mm" size="small" style="width: 100%" />
                    </template>
                    <template #value="{ record }">
                      <a-input-number v-model="record.value" :precision="3" :min="0" size="small" style="width: 100%" />
                    </template>
                    <template #ops="{ record, rowIndex }">
                      <a-link status="danger" @click="removeProcessRow('directive', planForm.directiveRows.indexOf(record))">移除</a-link>
                    </template>
                  </a-table>
                  <a-button size="small" type="dashed" long class="fc-process-add" @click="addProcessRow('directive')">添加时段</a-button>
                  <div class="fc-drawer-tip">能力不足时按能力下泄，并对比指令与实际流量、标注受限时段。</div>
                </div>
              </template>

              <input v-if="['opening','directive'].includes(planForm.mode)" ref="processFile" type="file" accept=".xlsx,.csv,.txt" hidden aria-label="上传调度过程文件" @change="onProcessFile" />
              <div v-if="['opening','directive'].includes(planForm.mode) && processBasis" class="fc-process-basis">原始过程：{{processBasis.fileName || '人工录入'}} · {{processBasis.originalRows.length}} 点 · {{processBasis.unit}}</div>

              <template v-if="planForm.mode === 'rule'">
                <a-form-item label="预警流量（m³/s）" required>
                  <a-input-number v-model="planForm.warningFlow" :precision="0" :min="0" style="width: 100%" />
                </a-form-item>
                <div class="fc-process-block">
                  <div class="fc-process-head">
                    <span class="fc-process-title">水位区间规则（左闭右开）</span>
                    <a-button size="mini" type="outline" @click="addRuleRow">添加规则</a-button>
                  </div>
                  <a-table
                    size="small"
                    :columns="[
                      { title: '下限（m）', dataIndex: 'min', width: 105, slotName: 'min' },
                      { title: '上限（m）', dataIndex: 'max', width: 105, slotName: 'max' },
                      { title: '出库（m³/s）', dataIndex: 'flow', width: 120, slotName: 'flow' },
                      { title: '不大于入库', dataIndex: 'limitInflow', width: 105, slotName: 'limitInflow' },
                      { title: '预警（m³/s）', dataIndex: 'warning', width: 120, slotName: 'warning' },
                      { title: '操作', dataIndex: 'ops', width: 64, slotName: 'ops' },
                    ]"
                    :data="planForm.ruleRows"
                    :pagination="false"
                    :bordered="false"
                    :scroll="{ x: 640 }"
                    row-key="min"
                  >
                    <template #min="{ record }">
                      <a-input-number v-model="record.min" :precision="2" :min="0" size="small" hide-button style="width: 100%" />
                    </template>
                    <template #max="{ record }">
                      <a-input-number v-model="record.max" :precision="2" :min="0" size="small" hide-button style="width: 100%" />
                    </template>
                    <template #flow="{ record }">
                      <a-input-number v-model="record.flow" :precision="0" :min="0" size="small" hide-button style="width: 100%" />
                    </template>
                    <template #limitInflow="{ record }">
                      <a-switch v-model="record.limitInflow" size="small" />
                    </template>
                    <template #warning="{ record }">
                      <a-input-number v-model="record.warning" :precision="0" :min="0" size="small" hide-button style="width: 100%" />
                    </template>
                    <template #ops="{ rowIndex }">
                      <a-link status="danger" @click="removeRuleRow(rowIndex)">移除</a-link>
                    </template>
                  </a-table>
                  <div class="fc-drawer-tip">未命中区间显示“规则未覆盖”，不取相邻值；勾选“不大于入库”时用同期入流作为附加流量上限。</div>
                </div>
              </template>
            </a-form>
          </div>
          <template #footer>
            <a-button @click="planDrawerVisible = false">取消</a-button>
            <a-button type="primary" @click="savePlan">保存设置</a-button>
          </template>
        </a-drawer>

        <a-modal v-model:visible="sourceModalVisible" :title="sourcePreviewOnly ? '本次采用副本' : '选择资料并复制采用'" width="min(900px,calc(100vw - 32px))" class="fc-source-modal" @cancel="sourceModalVisible=false">
          <a-form v-if="!sourcePreviewOnly" layout="vertical"><a-form-item label="当前资料" required><a-select v-model="sourceSelectedId" :options="sourceRecordOptions" allow-search placeholder="请选择当前资料" /></a-form-item></a-form>
          <a-descriptions v-if="sourceSelected" :column="1" size="small"><a-descriptions-item label="资料">{{sourceSelected.code}} · {{sourceSelected.name}}</a-descriptions-item><a-descriptions-item label="来源">{{sourceSelected.provider || sourceSelected.source || '数据准备'}}</a-descriptions-item><a-descriptions-item v-if="sourceType==='inflow'" label="资料缩放系数">{{sourceSelected.scaleFactor}}</a-descriptions-item><a-descriptions-item label="源时间范围">{{sourceSelected.timeStart || sourceSelected.start || sourceSelected.duration || '未提供'}} — {{sourceSelected.timeEnd || sourceSelected.end || ''}}</a-descriptions-item></a-descriptions>
          <!-- 采用前预览：所选资料对本次计算的余姚市与各库区覆盖、历时是否够用，以及保存的最终区域过程 -->
          <template v-if="sourceCoverage">
            <div class="ds-sub-head"><span class="ds-sub-title">区域与时段覆盖</span><span class="ds-result-meta">计算时段 {{ sourceCoverage.need }} h<template v-if="sourceCoverage.span"> · 资料时段 {{ sourceCoverage.period }}（{{ sourceCoverage.span }} h）</template></span></div>
            <div v-if="sourceCoverage.regions.length" class="fc-coverage">
              <span v-for="region in sourceCoverage.regions" :key="region.key" class="fc-coverage-item"><a-tag :color="region.covered ? 'green' : 'red'" size="small">{{ region.covered ? '已覆盖' : '缺失' }}</a-tag>{{ region.name }}<template v-if="region.region && region.region !== region.name"> → {{ region.region }}</template><template v-if="region.covered && region.total !== null && region.total !== undefined"> · {{ Number(region.total).toFixed(2) }} mm</template></span>
            </div>
            <a-alert v-if="sourceCoverage.issues.length" type="warning" :closable="false" class="fc-alert"><div v-for="issue in sourceCoverage.issues" :key="issue">{{ issue }}</div></a-alert>
            <dataset-view v-if="sourceDataset && sourceCoverage.regions.length" :dataset="sourceDataset" />
          </template>
          <a-table v-if="!sourceCoverage && sourcePreviewRows.length" :columns="[{title:'原资料时间/时段',dataIndex:'time',width:220},{title:sourceType==='inflow'?'原资料流量（m³/s）':'时段雨量（mm）',dataIndex:'value',width:180}]" :data="sourcePreviewRows" :pagination="false" :bordered="false" :scroll="{x:400}" />
          <a-empty v-if="!sourceCoverage && !sourcePreviewRows.length" :description="sourceSelected ? '完整过程待资料提供方接入' : '请先选择资料；无本库资料时需在数据准备中补齐'" />
          <template #footer><a-link v-if="sourceType==='inflow' && !sourcePreviewOnly" href="./data-preparation-rules.html?tab=inflow" target="_blank" rel="noopener">前往入库流量资料</a-link><a-button @click="sourceModalVisible=false">关闭</a-button><a-button v-if="!sourcePreviewOnly" type="primary" :disabled="!sourceSelected || fixedLocked || (sourceCoverage && !sourceCoverage.ready)" @click="adoptInputSource">采用本次副本</a-button></template>
        </a-modal>
        <a-modal v-model:visible="floodDiffVisible" title="带入前差异核对" width="min(780px,calc(100vw - 32px))" ok-text="确认带入" @ok="applyFloodParams" @cancel="floodDiffVisible=false">
          <template v-if="floodDiffParam && floodRecord">
            <a-descriptions :column="1" size="small">
              <a-descriptions-item label="洪水场次">{{ floodRecord.code }} · {{ floodRecord.name }}</a-descriptions-item>
              <a-descriptions-item label="调度模式">{{ methodLabel(floodDiffParam.mode) }}</a-descriptions-item>
              <a-descriptions-item label="适用时间">{{ floodDiffParam.from }} ~ {{ floodDiffParam.to }}</a-descriptions-item>
            </a-descriptions>
            <div class="fc-flood-checks"><div v-for="item in floodDiffParam.checks" :key="item.key" class="fc-flood-check"><icon-check-circle v-if="item.ok" class="is-ok" /><icon-exclamation-circle v-else class="is-bad" /><span class="fc-flood-check-label">{{ item.label }}</span><span>{{ item.ok ? item.passText : item.reason }}</span></div></div>
            <a-table :columns="[{title:'参数项',dataIndex:'label',width:170},{title:'当前设置',dataIndex:'current'},{title:'洪水场次参数',dataIndex:'next'}]" :data="floodDiffRows" :pagination="false" :bordered="false" size="small" :scroll="{x:560}" :row-key="label" />
            <p class="fc-note">带入后为待确认值：起调水位属任务初始条件，不从场次参数带入；确认后仍需保存设置并在本阶段逐库确认。</p>
          </template>
        </a-modal>
        <a-modal v-model:visible="processImportVisible" title="导入过程预览" width="min(760px,calc(100vw - 24px))" class="fc-process-modal">
          <div v-if="processContext" class="fc-process-context">{{processContext.name}} · {{activeStagePeriod.label}} · {{processContext.start}} — {{processContext.end}} · {{processUnit}}</div>
          <a-form layout="vertical"><a-form-item label="工作表"><a-select v-model="processSheet" :options="processSheets.map((sheet,index)=>({label:sheet.name,value:index}))" /></a-form-item></a-form>
          <div class="fc-process-basis">{{processFileName}} · {{processImportPreview.rows.length}} 个过程点</div>
          <a-alert v-if="processImportPreview.errors.length" type="error" :closable="false"><ul class="fc-process-errors"><li v-for="error in processImportPreview.errors.slice(0,8)" :key="error">{{error}}</li></ul><span v-if="processImportPreview.errors.length>8">共 {{processImportPreview.errors.length}} 项，请修正原文件后重新导入。</span></a-alert>
          <a-table :columns="[{title:'时间',dataIndex:'time',width:220},{title:'采用值（'+processUnit+'）',dataIndex:'value',slotName:'value',width:160}]" :data="processImportPreview.rows" :pagination="{pageSize:10}" :scroll="{x:400}" :bordered="false" :row-key="row=>processImportPreview.rows.indexOf(row)"><template #value="{record}">{{processDisplay(record.value)}}</template></a-table>
          <template #footer><a-button @click="processImportVisible=false">取消</a-button><a-button type="primary" :disabled="!!processImportPreview.errors.length" @click="applyProcessImport">替换当前过程</a-button></template>
        </a-modal>
        <a-modal v-model:visible="processToolVisible" :title="processToolTitle" width="min(800px,calc(100vw - 24px))" class="fc-process-modal">
          <div v-if="processContext" class="fc-process-context">{{processContext.name}} · {{activeStagePeriod.label}} · {{processContext.start}} — {{processContext.end}} · {{processUnit}}</div>
          <a-form layout="vertical">
            <a-form-item v-if="processToolAction==='bulk'" label="修改范围"><a-range-picker v-model="processToolRange" show-time format="YYYY-MM-DD HH:mm" style="width:100%" /></a-form-item>
            <a-form-item v-if="['bulk','scale'].includes(processToolAction)" :label="processToolAction==='scale' ? '缩放系数' : '批量值（'+processUnit+'）'" required><a-input-number v-model="processToolValue" model-event="input" :min="0" :precision="3" style="width:100%" /></a-form-item>
            <a-form-item v-if="processToolAction==='step'" label="步长（分钟）" required><a-input-number v-model="processStepMinutes" model-event="input" :min="1" :precision="0" style="width:100%" /><div class="fc-drawer-tip">已有时刻保留原值，新增时刻留空待填写；不在新时刻表的点将移除。不自动插值。</div></a-form-item>
            <div v-if="processToolAction==='step'" class="fc-process-basis">{{processStepStats.original}} 点 → {{processStepStats.next}} 点 · 新增 {{processStepStats.added}} · 移除 {{processStepStats.removed}}</div>
            <a-radio-group v-if="processToolAction==='preview' && processBasis" v-model="processShowOriginal" type="button"><a-radio :value="false">当前采用过程</a-radio><a-radio :value="true">原始过程</a-radio></a-radio-group>
          </a-form>
          <a-alert v-if="processCandidate.errors.length" :type="processCandidate.blocked ? 'error' : 'warning'" :closable="false"><ul class="fc-process-errors"><li v-for="error in processCandidate.errors.slice(0,8)" :key="error">{{error}}</li></ul><span v-if="processCandidate.errors.length>8">共 {{processCandidate.errors.length}} 项</span></a-alert>
          <div v-if="processPlot" class="fc-process-chart" role="img" :aria-label="processToolTitle+'，共'+processCandidate.rows.length+'个输入点，单位'+processUnit">
            <svg :viewBox="'0 0 '+processPlot.width+' 280'"><line x1="56" y1="40" x2="56" y2="220" class="fc-process-axis"/><line x1="56" y1="220" :x2="processPlot.right" y2="220" class="fc-process-axis"/><line x1="56" y1="40" :x2="processPlot.right" y2="40" class="fc-process-grid"/><text x="52" y="34" text-anchor="end">{{processPlot.max}}</text><text x="48" y="224" text-anchor="end">0</text><text x="56" y="18">{{processUnit}}</text><polyline :points="processPlot.points" class="fc-process-line"/><circle v-for="(point,index) in processPlot.dots" :key="index" :cx="point.x" :cy="point.y" r="3" class="fc-process-dot"><title>{{point.label}}</title></circle><text x="56" y="250">{{processPlot.start.slice(0,10)}}<tspan x="56" dy="16">{{processPlot.start.slice(11)}}</tspan></text><text :x="processPlot.right" y="250" text-anchor="end">{{processPlot.end.slice(0,10)}}<tspan :x="processPlot.right" dy="16">{{processPlot.end.slice(11)}}</tspan></text></svg>
          </div>
          <a-table :columns="processToolColumns" :data="processComparisonRows" :pagination="{pageSize:10}" :scroll="{x:processToolAction==='preview'?310:520}" :bordered="false" row-key="index"><template #before="{record}">{{processDisplay(record.before)}}</template><template #value="{record}">{{processDisplay(record.value)}}</template></a-table>
          <template #footer><a-button @click="processToolVisible=false">{{processToolAction==='preview'?'关闭':'取消'}}</a-button><a-button v-if="processToolAction!=='preview'" type="primary" :disabled="processCandidate.blocked" @click="applyProcessTool">{{processToolAction==='step'?'应用时刻表':'应用修改'}}</a-button></template>
        </a-modal>
        <a-modal v-model:visible="successVisible" title="计算入参已保存" width="min(480px,100vw)" :footer="false">
          <a-result status="success" title="调度已提交">
            <template #subtitle>
              任务 {{ created.taskNo }} · 调度 {{ created.batchNo }}
            </template>
            <template #extra>
              <a-space>
                <a-button type="primary" @click="viewCreated">查看本次调度</a-button>
                <a-button @click="startAnotherDispatch">调整并新建调度</a-button>
              </a-space>
            </template>
          </a-result>
        </a-modal>
      </div>
    `,
  }

  mountProPage({ pageKey: 'forecast/create', title: '发起水库预报', pageComponent: ForecastCreatePage, breadcrumb: true })
})()
