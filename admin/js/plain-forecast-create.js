;(function () {
  const PLAIN_RAIN_SOURCES = [
    { label: '设计暴雨', value: 'design' },
    { label: '历史暴雨', value: 'history' },
    { label: '所关联历史洪水事项的降雨序列', value: 'historical-flood' },
  ]

  const STATION_STATUS = {
    none: { label: '未发起', color: 'gray', desc: '本平原任务尚未提交，无预测成果' },
    pending: { label: '未计算', color: 'orange', desc: '任务已提交，计算未完成' },
    failed: { label: '失败', color: 'red', desc: '计算失败，可原调度重试' },
    zero: { label: '正常 0', color: 'green', desc: '计算成功，该站水位变化为 0（非缺失）' },
  }

  const params = new URLSearchParams(window.location.search)
  // 截图中的候选成员；真实工程ID和模型入口仍由目录提供，不把本地key当工程ID。
  function independentRows() {
    return ['向家弄水库','双溪口水库','陆埠水库','四明湖水库','梁辉水库'].map((name,index)=>({key:'plain-reservoir-'+index,name,engineeringId:null,modelBoundaryRef:null,mode:'constant',hydrograph:'',override:null,points:[],unit:'m³/s',evidence:''}))
  }

  const PlainForecastCreatePage = {
    name: 'PlainForecastCreatePage',
    mixins: [PlainOutflowEditor],
    data() {
      return {
        step: 1,
        identity: { name: '', event: '2026-11 第 3 场', startTime: '2026-11-08 08:00', durationHours: null },
        legacyDuration: false,
        editingTaskKey: params.get('plainTask') || '',
        hasSubmittedTask: false,
        sourceError: '',
        storageError: '',
        sourcePreview: null,
        sourceAdoption: null,
        linkedProcess: null,
        directoryRevision: 0,
        taskOptions: [...new Map(PlainForecastData.catalog.map(item => [item.task, { label: item.taskNo + ' · ' + item.name, value: item.task }])).values()],
        rainSourceOptions: PLAIN_RAIN_SOURCES,
        stationStatusMap: STATION_STATUS,
        prefillNote: '',
        source: {
          independent: true,
          task: '',
          batch: '',
          resultVersion: 'v1',
          scenario: 'actual',
        },
        sourceForm: { independent: false, task: '', batch: '', resultVersion: '', scenario: '' },
        sourceModalVisible: false,
        outflowRows: independentRows(),
        outflowModalVisible: false,
        outflowForm: null,
        plain: {
          rainSource: 'design',
          rainStart: '2026-11-08 08:00',
          rainEnd: '2026-11-10 08:00',
          rainRegion: '平原河网区（全域）',
          rainTotal: 74.6,
          otherName: '上虞方向区间来水',
          otherValue: 45,
          tideStation: '澥浦潮位站',
          tideMode: '实测 + 天文潮预报',
          tideHigh: 3.42,
          riverLevel: 1.86,
          riverNote: '',
        },
        gates: [
          {
            key: 'G1',
            name: '蜀山大闸',
            holes: [
              { id: 'GK-SS-01', no: 1, max: 2.0, opening: 1.2 },
              { id: 'GK-SS-02', no: 2, max: 2.0, opening: 1.2 },
              { id: 'GK-SS-03', no: 3, max: 2.0, opening: 1.0 },
            ],
          },
          {
            key: 'G2',
            name: '丈亭闸',
            holes: [
              { id: 'GK-ZT-01', no: 1, max: 1.6, opening: 0.8 },
              { id: 'GK-ZT-02', no: 2, max: 1.6, opening: null },
            ],
          },
        ],
        gateModalVisible: false,
        gateForm: null,
        scenarioRef: '',
        presetSource: { gate: {}, pump: {} },
        pumps: [
          { key: 'P1', station: '梁辉泵站', unitName: '1# 机组', flow: 15 },
          { key: 'P2', station: '梁辉泵站', unitName: '2# 机组', flow: 15 },
          { key: 'P3', station: '城区泵站', unitName: '1# 机组', flow: 8.5 },
        ],
        stations: [
          { key: 'S1', name: '姚江闸下站', river: '姚江干流', status: 'none' },
          { key: 'S2', name: '丈亭站', river: '姚江支流', status: 'none' },
          { key: 'S3', name: '澥浦站', river: '沿海河段', status: 'none' },
        ],
        checkModalVisible: false,
        submitting: false,
        submitRound:crypto.randomUUID(),lastSubmittedSignature:'',
        successVisible: false,
        created: { taskNo: 'PL20261108001', batchNo: 'PL20261108001-01' },
      }
    },
    created() {
      try {
        const copyKey=params.get('copyTask')
        if (this.editingTaskKey || copyKey) {
          const task = PlainForecastData.read().find(item => item.key === (this.editingTaskKey||copyKey)) || PlainForecastData.seedTasks.find(item=>item.key===(this.editingTaskKey||copyKey))
          if (!task) { this.storageError = '未找到该平原任务'; return }
          if (!task.draft) {
            this.identity.name=task.name;this.identity.event=task.event;this.identity.startTime=task.startTime
            this.outflowRows=this.outflowRows.map(row=>({...row,hydrograph:'',override:null,evidence:''}))
            this.prefillNote='历史任务未保存完整入参，请补充并确认后提交新调度'
            return
          }
          const draft = PlainForecastData.clone(task.draft)
          this.hasSubmittedTask = !!this.editingTaskKey && task.batches.length > 0
          ;['identity', 'source', 'outflowRows', 'plain', 'gates', 'pumps'].forEach(key => { this[key] = draft[key] })
          this.presetSource = draft.presetSource || { gate: {}, pump: {} }
          if (!Object.prototype.hasOwnProperty.call(this.identity,'durationHours')) {const period=PlainForecastData.range(draft);this.identity.durationHours=period?period.hours:null;this.legacyDuration=true}
          this.sourceAdoption = draft.sourceAdoption || null
          this.sourceError = PlainForecastData.linkedIssue(draft)
          if(copyKey){this.identity.name+='（复制）';this.prefillNote='已复制原任务输入，保存后生成新的平原任务'}
          return
        }
        this.outflowRows = this.outflowRows.map(row => ({ ...row, hydrograph: '', override: null, evidence: '' }))
        if (params.get('batch')) {
          const item = PlainForecastData.findSource({ task: params.get('task'), batch: params.get('batch'), resultVersion: params.get('version') || 'v1', scenario: 'actual' })
          if (!item) { this.sourceError = '所选水库调度没有可用成果，请重新选择来源'; return }
          this.applySource(item)
          this.prefillNote = '已带入所选水库调度 ' + item.batch
        }
      } catch (error) { this.storageError = error.message }
    },
    computed: {
      calculationRange() { return PlainForecastData.range(this.payload()) },
      linkedSource() { return !this.source.independent && PlainForecastData.sameSource(this.source, this.sourceAdoption) ? this.sourceAdoption : null },
      currentSource() {
        this.directoryRevision
        const item = this.source.independent ? null : PlainForecastData.findSource(this.source)
        // 每次主动读取生成当前资料快照，确保提供器原地更新也能触发差异反馈。
        return item ? PlainForecastData.clone(item) : null
      },
      sourceUpdateAvailable() { return !!this.linkedSource && (!this.currentSource || PlainForecastData.signature(this.currentSource) !== PlainForecastData.signature(this.linkedSource)) },
      resultOptions() { this.directoryRevision; return [...new Set(PlainForecastData.catalog.filter(item => item.task === this.sourceForm.task && item.batch === this.sourceForm.batch).map(item => item.resultVersion))].map(value => ({ label: '成果 ' + value, value })) },
      scenarioOptions() { this.directoryRevision; return PlainForecastData.catalog.filter(item => item.task === this.sourceForm.task && item.batch === this.sourceForm.batch && item.resultVersion === this.sourceForm.resultVersion).map(item => ({ label: item.scenarioLabel, value: item.scenario })) },
      batchOptions() {
        this.directoryRevision
        const batches = new Map()
        PlainForecastData.catalog.filter(item => item.task === this.sourceForm.task).forEach(item => {
          if (!batches.has(item.batch) || !item.unavailableReason) batches.set(item.batch, item)
        })
        return [...batches.values()].map(item => ({ label: item.batch + (item.unavailableReason ? ' · ' + item.unavailableReason : ''), value: item.batch, disabled: !!item.unavailableReason }))
      },
      sourcePreviewRows() {
        const item = this.sourcePreview
        if (!item) return []
        return [
          { field: '起报时间', before: this.identity.startTime, after: item.start },
          { field: '计算结束时间', before: this.calculationRange && this.calculationRange.end, after: item.end },
          { field: '降雨资料', before: this.plain.rainName || this.plain.rainSource, after: item.rainName },
          { field: '降雨时段', before: this.plain.rainStart + ' — ' + this.plain.rainEnd, after: item.start + ' — ' + item.end },
          { field: '降雨空间范围', before: this.plain.rainRegion, after: item.rainRegion },
          { field: '累计面雨量（mm）', before: this.plain.rainTotal, after: item.rainTotal },
          { field: '水库出库来源', before: this.source.independent ? '人工配置' : this.source.batch, after: item.batch },
          { field: '成果版本', before: this.source.resultVersion, after: item.resultVersion },
          { field: '关联水库', before: this.outflowRows.map(row => row.name).join('、'), after: item.members.join('、') },
          { field: '采用依据', before: this.source.adoptionRef, after: item.adoptionRef },
        ]
      },
      plainRange: {
        get() {
          return [this.plain.rainStart, this.plain.rainEnd]
        },
        set(value) {
          if (!this.source.independent) return
          const range = value || []
          this.plain.rainStart = range[0] || ''
          this.plain.rainEnd = range[1] || ''
        },
      },
      gateRows() {
        return this.gates.map((g) => {
          const total = g.holes.reduce((sum, h) => sum + (Number(h.opening) || 0), 0)
          return {
            key: g.key,
            name: g.name,
            holeCount: g.holes.length,
            total: Math.round(total * 100) / 100,
            complete: g.holes.every((h) => h.opening !== null && h.opening !== ''),
            holes: g.holes,
          }
        })
      },
      pumpTotal() {
        const total = this.pumps.reduce((sum, p) => sum + (Number(p.flow) || 0), 0)
        return Math.round(total * 10) / 10
      },
      stationRows() {
        return this.stations.map((s) => ({
          ...s,
          level: '—',
          desc: STATION_STATUS[s.status].desc,
        }))
      },
      selectedTaskLabel() {
        return this.linkedSource ? this.linkedSource.taskNo + ' · ' + this.linkedSource.name : this.source.task ? (this.source.taskName || this.source.task) + '（原记录）' : '未选择'
      },
      selectedBatchLabel() {
        return this.linkedSource ? this.linkedSource.batch : this.source.batch || '未选择'
      },
      selectedResultLabel() {
        return this.linkedSource ? this.linkedSource.resultVersion : this.source.resultVersion || '—'
      },
      selectedScenarioLabel() {
        return this.linkedSource ? this.linkedSource.scenarioLabel : this.source.scenario === 'actual' ? '现状工况（原记录）' : this.source.scenario || '—'
      },
      outflowMissingRows() {
        return this.source.independent ? this.outflowRows.filter(row=>PlainForecastData.outflowIssues(row,this.calculationRange).length) : this.outflowRows.filter(row=>!row.hydrograph)
      },
      gateOpeningTotal() {
        return this.gates.reduce((sum, g) => {
          return sum + g.holes.reduce((s, h) => s + (Number(h.opening) || 0), 0)
        }, 0)
      },
      gateIncomplete() {
        return this.gates.some((g) => g.holes.some((h) => h.opening === null || h.opening === ''))
      },
      gateOverLimit() {
        return this.gates.some((g) => g.holes.some((h) => Number(h.opening) > Number(h.max)))
      },
      pumpIncomplete() {
        return this.pumps.some((p) => p.flow === null || p.flow === '')
      },
      checks() {
        const list = []
        list.push({ label: '任务信息', status: !this.storageError && !this.sourceError && this.identity.name.trim() && this.identity.startTime ? 'pass' : 'fail', detail: this.storageError || this.sourceError || '任务名称与起报时间' })
        list.push({label:'计算时段',status:this.calculationRange?'pass':'fail',detail:this.calculationRange?this.calculationRange.start+' — '+this.calculationRange.end+' / '+this.calculationRange.hours+' h':'请填写有效的预报开始时间和时长'})
        if (!this.source.independent) {
          const issue = PlainForecastData.linkedIssue(this.payload())
          list.push({ label: '引用输入一致性', status: issue ? 'fail' : 'pass', detail: issue || '引用输入与本次采用副本一致' })
          if (this.linkedSource) list.push({ label: '来源过程质量', status: 'warn', detail: '引用已配置，完整出库过程与覆盖情况待模型核验' })
        }
        const srcMissing = !this.linkedSource
        list.push({
          label: '来源关联',
          status: this.source.independent ? 'warn' : srcMissing ? 'fail' : 'pass',
          detail: this.source.independent
            ? '独立发起：未关联水库任务，必需来水须由逐库出库过程补齐'
            : srcMissing ? '来源任务 / 调度 / 成果版本不完整' : '已关联 ' + this.source.batch + ' 成果 ' + this.source.resultVersion,
        })
        list.push({
          label: '逐库出库',
          status: this.outflowMissingRows.length ? 'fail' : 'pass',
          detail: this.outflowMissingRows.length
            ? '待补充：' + this.outflowMissingRows.map((r) => r.name).join('、')
            : this.outflowRows.length + ' 座水库出库输入已配置',
        })
        list.push({
          label: '本地降雨',
          status: this.linkedSource && this.plain.rainRef ? (this.plain.rainTotal === null ? 'warn' : 'pass') : this.plain.rainSource && this.plain.rainStart && this.plain.rainEnd && this.plain.rainStart < this.plain.rainEnd && this.plain.rainTotal !== null && this.plain.rainTotal !== '' && Number.isFinite(Number(this.plain.rainTotal)) && Number(this.plain.rainTotal) >= 0 ? 'pass' : 'fail',
          detail: this.plain.rainTotal !== null ? '累计面雨量 ' + this.plain.rainTotal + ' mm' : this.linkedSource && this.plain.rainRef ? '已引用降雨副本，累计量待模型提供' : '缺少本地降雨过程',
        })
        if(this.source.independent&&list[list.length-1].status==='pass'){list[list.length-1].status='warn';list[list.length-1].detail+='；完整降雨过程与空间分布待资料接入'}
        list.push({
          label: '其他来水',
          status: this.plain.otherValue === null || this.plain.otherValue === '' ? 'fail' : 'pass',
          detail: this.plain.otherValue === null || this.plain.otherValue === '' ? '缺少其他来水' : this.plain.otherName + ' ' + this.plain.otherValue + ' m³/s',
        })
        list.push({
          label: '潮位',
          status: this.plain.tideHigh === null || this.plain.tideHigh === '' ? 'fail' : 'warn',
          detail: this.plain.tideHigh === null || this.plain.tideHigh === '' ? '缺少潮位边界' : this.plain.tideStation + ' 高潮位 ' + this.plain.tideHigh + ' m；逐时边界、站点映射与修正算法待接入',
        })
        list.push({
          label: '河网初态',
          status: this.plain.riverLevel === null || this.plain.riverLevel === '' ? 'fail' : 'pass',
          detail: this.plain.riverLevel === null || this.plain.riverLevel === '' ? '缺少河网初始水位' : '初始水位 ' + this.plain.riverLevel + ' m',
        })
        list.push({
          label: '闸孔开度',
          status: this.gateIncomplete || this.gateOverLimit ? 'fail' : 'pass',
          detail: this.gateIncomplete ? '存在未填写的闸孔开度' : this.gateOverLimit ? '存在开度超过最大开度的闸孔，请复核' : '闸孔开度已按孔填写（单位 m）',
        })
        list.push({
          label: '泵站排水',
          status: this.pumpIncomplete ? 'fail' : 'pass',
          detail: this.pumpIncomplete ? '存在未填写的泵站排水流量' : '泵站排水流量已填写（单位 m³/s）',
        })
        const issues=PlainForecastData.inputIssues(this.payload())
        list.push({label:'已配置字段校验',status:issues.length?'fail':'pass',detail:issues.length?issues.join('；'):'本地格式、单位与时段检查通过；不代表模型全部输入已齐备'})
        if(this.source.independent)list.push({label:'模型入口映射',status:'warn',detail:'人工分配已按水库区分，真实工程ID与模型入口映射待平台提供'})
        return list
      },
      failedChecks() {
        return this.checks.filter((c) => c.status === 'fail')
      },
      warningChecks() { return this.checks.filter(check => check.status === 'warn') },
      canSubmit() {
        return this.failedChecks.length === 0
      },
      outflowDrawerTitle() {
        return this.outflowForm ? '逐库出库分配 · ' + this.outflowForm.name : '逐库出库分配'
      },
      gateModalTitle() {
        return this.gateForm ? '闸孔开度编辑 · ' + this.gateForm.name : '闸孔开度编辑'
      },
      scenarioOptions() {
        if (!window.DispatchPreset) return []
        return DispatchPreset.load().scenarios.map((scenario) => ({ label: scenario.name, value: scenario.id, scenario }))
      },
    },
    methods: {
      copyPlainTask() {if(this.editingTaskKey)location.href='./plain-forecast-create.html?copyTask='+encodeURIComponent(this.editingTaskKey)},
      goList() {
        window.location.href = './plain-forecast-tasks.html' + (this.editingTaskKey ? '?task=' + encodeURIComponent(this.editingTaskKey) : '')
      },
      hydrographLabel(value) {
        if (value && !this.source.independent) return '上游出库引用 ' + this.source.resultVersion
        return ''
      },
      statusMeta(status) {
        return STATION_STATUS[status] || STATION_STATUS.none
      },
      onIndependentChange(value) {
        this.sourceAdoption = null
        this.source = { independent: value, task: '', batch: '', resultVersion: '', scenario: '' }
        this.sourceError = ''
        this.outflowRows = independentRows()
        this.plain.rainName = ''
        this.plain.rainRef = ''
        this.plain.rainSource = 'design'
      },
      openSourceModal() {
        this.sourceForm = { ...this.source, independent: false }
        this.sourcePreview = null
        this.sourceModalVisible = true
      },
      resetSourceBatch() { this.sourceForm.batch = ''; this.sourceForm.resultVersion = ''; this.sourceForm.scenario = ''; this.sourcePreview = null },
      onSourceBatchChange() { this.sourceForm.resultVersion = this.resultOptions.length === 1 ? this.resultOptions[0].value : ''; this.onSourceVersionChange() },
      onSourceVersionChange() { this.sourceForm.scenario = this.scenarioOptions.length === 1 ? this.scenarioOptions[0].value : ''; this.sourcePreview = null },
      display(value) { return value === null || value === undefined || value === '' ? '—' : value },
      diffChanged(row) { return this.display(row.before) !== this.display(row.after) },
      refreshSourceDirectory() {
        this.directoryRevision += 1
        this.sourcePreview = null
        this.taskOptions = [...new Map(PlainForecastData.catalog.map(item => [item.task, { label: item.taskNo + ' · ' + item.name, value: item.task }])).values()]
        ArcoVue.Message.info('已重新读取来源目录，本次采用副本保持不变')
      },
      payload() { return PlainForecastData.clone({ identity: this.identity, source: this.source, sourceAdoption: this.sourceAdoption, outflowRows: this.outflowRows, plain: this.plain, gates: this.gates, pumps: this.pumps, presetSource: this.presetSource }) },
      applySource(item) {
        this.sourceAdoption = PlainForecastData.clone(item)
        this.source = { independent: false, task: item.task, taskName: item.name, batch: item.batch, resultVersion: item.resultVersion, scenario: item.scenario, adoptionRef: item.adoptionRef, adoptionSignature: PlainForecastData.signature(item) }
        this.identity.startTime = item.start
        this.identity.durationHours = (Date.parse(item.end.replace(' ','T'))-Date.parse(item.start.replace(' ','T')))/3600000
        this.legacyDuration = false
        this.plain = { ...this.plain, rainSource: item.rainSource, rainName: item.rainName, rainStart: item.start, rainEnd: item.end, rainTotal: item.rainTotal, rainRef: item.rainRef, rainRegion: item.rainRegion }
        this.outflowRows = PlainForecastData.sourceRows(item)
        this.sourceError = ''
      },
      confirmSource() {
        const item = PlainForecastData.findSource(this.sourceForm)
        if (!item || item.unavailableReason) { ArcoVue.Message.warning(item ? item.unavailableReason : '请选择对应任务下的成功调度及可用成果'); return }
        if (!this.sourcePreview || PlainForecastData.signature(this.sourcePreview) !== PlainForecastData.signature(item)) { this.sourcePreview = PlainForecastData.clone(item); return }
        this.applySource(item)
        this.sourcePreview = null
        this.sourceModalVisible = false
        ArcoVue.Message.success('来源及计算入参已更新')
      },
      clearSource() {
        this.sourceAdoption = null
        this.source = { independent: false, task: '', batch: '', resultVersion: '', scenario: '' }
      },
      validateStep(step) {
        if (step === 1) {
          if (this.sourceError) { ArcoVue.Message.warning('请重新选择来源，或确认采用无水库关联方式'); return false }
          if (this.storageError || !this.identity.name.trim() || !this.identity.startTime) { ArcoVue.Message.warning(this.storageError || '请填写任务名称与起报时间'); return false }
          if (!this.calculationRange) {ArcoVue.Message.warning('请填写有效的预报开始时间和预报时长');return false}
          if (!this.source.independent) {
            if (!this.linkedSource) {
              ArcoVue.Message.warning('请完成来源关联，或切换为独立发起')
              return false
            }
          }
          return true
        }
        if (step === 2) {
          if (this.outflowMissingRows.length) {
            ArcoVue.Message.warning('逐库出库资料缺失：' + this.outflowMissingRows.map((r) => r.name).join('、') + '，必需来水不能缺失')
            return false
          }
          return true
        }
        if (step === 3) {
          const issues=PlainForecastData.inputIssues(this.payload()).filter(issue=>!this.outflowRows.some(row=>issue.startsWith(row.name+'：'))&&!this.gates.some(row=>issue.startsWith(row.name))&&!this.pumps.some(row=>issue.startsWith(row.station)))
          if(issues.length){ArcoVue.Message.warning(issues[0]);return false}
          if (!this.plain.rainSource || !this.plain.rainStart || !this.plain.rainEnd || this.plain.rainStart >= this.plain.rainEnd || (!this.linkedSource && this.plain.rainTotal === null)) {
            ArcoVue.Message.warning('请补齐本地降雨来源、时段与累计量')
            return false
          }
          if (this.plain.otherValue === null || this.plain.tideHigh === null || this.plain.riverLevel === null) {
            ArcoVue.Message.warning('请补齐其他来水、潮位与河网初态')
            return false
          }
          return true
        }
        if (step === 4) {
          if (this.gateIncomplete) {
            ArcoVue.Message.warning('请补齐闸孔开度（单位 m）')
            return false
          }
          if (this.gateOverLimit) {
            ArcoVue.Message.warning('存在开度超过最大开度的闸孔，请复核')
            return false
          }
          if (this.pumpIncomplete) {
            ArcoVue.Message.warning('请补齐泵站排水流量（单位 m³/s）')
            return false
          }
          return true
        }
        return true
      },
      next() {
        if (!this.validateStep(this.step)) return
        if (this.step < 5) this.step += 1
      },
      prev() {
        if (this.step > 1) this.step -= 1
      },
      showLinkedProcess(record) {
        if (!this.linkedSource) return
        const member = this.linkedSource.memberRecords.find(item => item.outflowRef === record.hydrograph)
        if (member) this.linkedProcess = PlainForecastData.clone({ ...member, batch: this.linkedSource.batch, version: this.linkedSource.resultVersion, start: this.linkedSource.start, end: this.linkedSource.end })
      },
      openOutflowModal(record) {
        if (!this.source.independent) return
        this.outflowForm = PlainForecastData.clone(record)
        this.outflowOriginal = PlainForecastData.clone(record)
        this.outflowForm.mode = record.mode || 'constant'
        this.outflowForm.points = this.outflowForm.points || []
        if(this.outflowForm.mode==='series'&&!this.outflowForm.points.length&&this.calculationRange)this.outflowForm.points=[{time:this.calculationRange.start,value:null},{time:this.calculationRange.end,value:null}]
        this.outflowModalVisible = true
      },
      saveOutflow() {
        if (!this.source.independent) return
        const form = this.outflowForm
        if (!form) return
        const issues=PlainForecastData.outflowIssues(form,this.calculationRange)
        if(issues.length){ArcoVue.Message.warning(issues[0]);return}
        form.hydrograph = ''
        if (form.override !== null && form.override !== '' && !String(form.evidence || '').trim()) {
          ArcoVue.Message.warning('人工覆盖须填写单位与证据说明')
          return
        }
        const index = this.outflowRows.findIndex((r) => r.key === form.key)
        if(form.mode==='series')form.override=null
        if(form.mode==='constant')form.points=[]
        this.recordOutflowManual()
        if (index >= 0) this.outflowRows.splice(index, 1, PlainForecastData.clone(form))
        this.outflowModalVisible = false
        ArcoVue.Message.success('已保存逐库出库设置')
      },
      openGateModal(record) {
        this.gateForm = { name: record.name, key: record.key, holes: record.holes.map((h) => ({ ...h })) }
        this.gateModalVisible = true
      },
      saveGate() {
        const form = this.gateForm
        if (!form) return
        const missing = form.holes.some((h) => h.opening === null || h.opening === '')
        if (missing) {
          ArcoVue.Message.warning('请补齐该闸所有闸孔的开度')
          return
        }
        const over = form.holes.some((h) => Number(h.opening) > Number(h.max))
        if (over) {
          ArcoVue.Message.warning('开度不得超过闸孔最大开度')
          return
        }
        const index = this.gates.findIndex((g) => g.key === form.key)
        if (index >= 0) this.gates.splice(index, 1, { key: form.key, name: form.name, holes: form.holes.map((h) => ({ ...h })) })
        this.gateModalVisible = false
        ArcoVue.Message.success('已保存闸孔开度（单位 m）')
      },
      presetSchemeOptions(type, name) {
        if (!window.DispatchPreset) return []
        return DispatchPreset.schemesFor(type, name).map((scheme) => ({ label: scheme.name + (scheme.isDefault ? '（默认）' : ''), value: scheme.id, scheme }))
      },
      // 复用单工程调度方案的闸孔开度，带入后仍需核对确认
      applyGateScheme(record) {
        const option = this.presetSchemeOptions('sluice', record.name).find((item) => item.value === this.presetSource.gate[record.key])
        if (!option) return
        const gate = this.gates.find((item) => item.key === record.key)
        gate.holes.forEach((hole) => {
          const hit = (option.scheme.params.openings || []).find((item) => item.id === hole.id)
          if (hit) hole.opening = hit.opening
        })
        ArcoVue.Message.success('已带入 ' + record.name + '「' + option.scheme.name + '」闸孔开度')
      },
      isPumpFirst(record) {
        return this.pumps.findIndex((pump) => pump.station === record.station) === this.pumps.indexOf(record)
      },
      // 复用单工程调度方案的机组排水流量，带入后仍需核对确认
      applyPumpScheme(record) {
        const option = this.presetSchemeOptions('pump', record.station).find((item) => item.value === this.presetSource.pump[record.station])
        if (!option) return
        this.pumps.forEach((pump) => {
          const hit = pump.station === record.station && (option.scheme.params.units || []).find((item) => item.name === pump.unitName)
          if (hit) pump.flow = hit.flow
        })
        ArcoVue.Message.success('已带入 ' + record.station + '「' + option.scheme.name + '」排水流量')
      },
      // 联合调度场景：带入场景内全部水闸、泵站的默认调度参数
      applyScenario() {
        const option = this.scenarioOptions.find((item) => item.value === this.scenarioRef)
        if (!option) return
        const members = option.scenario.members || []
        let count = 0
        this.gates.forEach((gate) => {
          const member = members.find((item) => item.projectType === 'sluice' && item.projectName === gate.name)
          if (!member) return
          gate.holes.forEach((hole) => {
            const hit = (member.params.openings || []).find((item) => item.id === hole.id)
            if (hit) hole.opening = hit.opening
          })
          this.presetSource.gate[gate.key] = ''
          count++
        })
        ;[...new Set(this.pumps.map((pump) => pump.station))].forEach((station) => {
          const member = members.find((item) => item.projectType === 'pump' && item.projectName === station)
          if (!member) return
          this.pumps.forEach((pump) => {
            const hit = pump.station === station && (member.params.units || []).find((item) => item.name === pump.unitName)
            if (hit) pump.flow = hit.flow
          })
          this.presetSource.pump[station] = ''
          count++
        })
        ArcoVue.Message.success('已带入「' + option.scenario.name + '」的 ' + count + ' 个闸站调度参数，仍需核对确认')
      },
      openCheckModal() {
        this.checkModalVisible = true
      },
      checkTagColor(status) {
        if (status === 'pass') return 'green'
        if (status === 'fail') return 'red'
        return 'orange'
      },
      checkTagText(status) {
        if (status === 'pass') return '通过'
        if (status === 'fail') return '未通过'
        return '提示'
      },
      onSubmit() {
        if (!this.canSubmit) {
          ArcoVue.Message.warning('提交前检查未通过：' + this.failedChecks.map((c) => c.label).join('、'))
          this.checkModalVisible = true
          return
        }
        this.saveInputs(true)
      },
      saveInputs(submit) {
        if (this.sourceError) { ArcoVue.Message.warning(this.sourceError); return }
        if (this.storageError || !this.identity.name.trim() || !this.identity.startTime) { ArcoVue.Message.warning(this.storageError || '请填写任务名称与起报时间'); return }
        if (submit && !this.canSubmit) { this.checkModalVisible = true; return }
        this.submitting = true
        try {
          const payload = this.payload()
          const signature=PlainForecastData.fingerprint(payload)
          if(submit&&this.lastSubmittedSignature&&signature!==this.lastSubmittedSignature)this.submitRound=crypto.randomUUID()
          const task = PlainForecastData.persist(payload, this.editingTaskKey, submit,this.submitRound)
          this.editingTaskKey = task.key
          this.hasSubmittedTask = task.batches.length > 0
          const submitted=submit?(task.batches.find(batch=>batch.triggerRound===this.submitRound)||task.batches[task.batches.length-1]):null
          this.created = { taskNo: task.no, batchNo: submitted?submitted.id:'' }
          if(submit)this.lastSubmittedSignature=signature
          history.replaceState(null, '', './plain-forecast-create.html?plainTask=' + encodeURIComponent(task.key))
          this.checkModalVisible = false
          if (submit) this.successVisible = true
          else ArcoVue.Message.success('草稿已保存')
        } catch (error) { ArcoVue.Message.error('未保存：' + error.message) }
        finally { this.submitting = false }
      },
    },
    template: `
      <div class="pf-page">
        <div class="pf-topbar">
          <a-button @click="goList">
            <template #icon><icon-left /></template>返回任务列表
          </a-button>
          <span class="pf-topbar-title">{{ editingTaskKey ? '平原预报计算入参' : '发起平原预报' }}</span>
          <a-tag color="purple">平原任务</a-tag>
          <a-button v-if="hasSubmittedTask" @click="copyPlainTask">复制为新平原任务</a-button>
        </div>

        <a-card class="general-card pro-page-card pf-steps-card">
          <a-steps :current="step" small label-placement="vertical" class="pf-steps">
            <a-step title="来源关联" />
            <a-step title="逐库出库" />
            <a-step title="平原输入" />
            <a-step title="闸泵参数" />
            <a-step title="检查提交" />
          </a-steps>
        </a-card>

        <a-card class="general-card pf-body-card">
            <a-alert v-if="sourceUpdateAvailable" type="warning" :closable="false" class="pf-alert">来源当前资料已变化，本次采用副本保持不变。<a-link @click="openSourceModal">核对更新</a-link></a-alert>

          <div v-if="step === 1" class="pf-step-body">
            <h3 class="pf-section-title">任务信息</h3>
            <a-alert v-if="storageError" type="error" :closable="false" class="pf-alert">{{ storageError }}</a-alert>
            <a-form :model="identity" layout="vertical" class="pf-form-grid">
              <a-form-item label="平原预报任务名称" required><a-input v-model="identity.name" placeholder="请输入任务名称" /></a-form-item>
              <a-form-item label="洪水场次"><a-input v-model="identity.event" :disabled="hasSubmittedTask" /></a-form-item>
              <a-form-item label="预报开始时间" required><a-date-picker v-model="identity.startTime" show-time format="YYYY-MM-DD HH:mm" :disabled="!source.independent || hasSubmittedTask" style="width:100%" /></a-form-item>
              <a-form-item label="预报时长（h）" required><a-input-number v-model="identity.durationHours" model-event="input" :min="0.001" :precision="3" :disabled="!source.independent || hasSubmittedTask" style="width:100%" /><div class="pf-note">支持整分钟时长；计算时段与降雨资料时段分开校验。</div></a-form-item>
              <a-form-item label="计算结束时间"><span>{{calculationRange?calculationRange.end:'—'}}</span></a-form-item>
            </a-form>
            <a-alert v-if="legacyDuration" type="warning" :closable="false">旧稿未保存独立时长，当前按原起报至降雨结束解释；原调度快照保持不变。</a-alert>
            <h3 class="pf-section-title pf-sub-gap">水库成果来源</h3>
            <div class="pf-switch-row">
              <a-switch v-model="source.independent" :disabled="!!editingTaskKey && !source.independent" aria-label="不关联水库成果" @change="onIndependentChange" />
              <span class="pf-switch-label">独立发起（无水库来源）</span>
            </div>
            <a-alert v-if="sourceError" type="warning" :closable="false" class="pf-alert">{{ sourceError }}</a-alert>

            <a-alert v-if="prefillNote" type="info" show-icon :closable="false" class="pf-alert">{{ prefillNote }}</a-alert>

            <a-descriptions v-if="!source.independent" :column="1" size="medium" class="pf-summary" :label-style="{ width: '120px' }">
              <a-descriptions-item label="水库任务">{{ selectedTaskLabel }}</a-descriptions-item>
              <a-descriptions-item label="执行调度">{{ selectedBatchLabel }}</a-descriptions-item>
              <a-descriptions-item label="成果版本">{{ selectedResultLabel }}</a-descriptions-item>
              <a-descriptions-item label="情 景">{{ selectedScenarioLabel }}</a-descriptions-item>
              <a-descriptions-item label="关联方式">人工确认，不默认取最新</a-descriptions-item><a-descriptions-item v-if="linkedSource" label="采用依据">{{source.adoptionRef}} <a-tag color="orange" size="small">未审核</a-tag></a-descriptions-item>
            </a-descriptions>
            <a-alert v-else type="warning" show-icon :closable="false" class="pf-alert">
              未关联水库成果，请在下一步配置逐库出库分配。
            </a-alert>

            <div class="pf-inline-actions">
              <a-button type="primary" :disabled="source.independent" @click="openSourceModal">选择来源</a-button>
              <a-button v-if="!source.independent" @click="refreshSourceDirectory">刷新来源目录</a-button>
            </div>

          </div>

          <div v-else-if="step === 2" class="pf-step-body">
            <h3 class="pf-section-title">逐库出库{{ source.independent ? '分配' : '过程' }}<a-tag v-if="!source.independent" color="arcoblue" size="small">来源锁定</a-tag></h3>
            <a-table
              :columns="[
                { title: '水库', dataIndex: 'name', minWidth: 130 },
                { title: '采用过程线', dataIndex: 'hydrograph', minWidth: 190, slotName: 'hydrograph' },
                { title: '人工分配（m³/s）', dataIndex: 'override', width: 150, slotName: 'override' },
                { title: '单位', dataIndex: 'unit', width: 90 },
                { title: '证据', dataIndex: 'evidence', minWidth: 240 },
                { title: '状态', dataIndex: 'state', width: 100, slotName: 'state' },
                { title: '操作', dataIndex: 'operations', width: 90, fixed: 'right', slotName: 'operations' },
              ]"
              :data="outflowRows"
              :pagination="false"
              :bordered="false"
              :scroll="{ x: 960 }"
              row-key="key"
            >
              <template #hydrograph="{ record }"><a-link v-if="!source.independent && record.hydrograph" @click="showLinkedProcess(record)">{{hydrographLabel(record.hydrograph)}}</a-link><span v-else>{{record.mode==='series'?'人工过程 · '+record.points.length+' 点':'恒定分配'}}</span></template>
              <template #override="{ record }">{{ record.override === null ? '—' : record.override }}</template>
              <template #state="{ record }">
                <a-tag :color="outflowMissingRows.some(row=>row.key===record.key) ? 'orange' : 'green'" size="small">
                  {{ outflowMissingRows.some(row=>row.key===record.key) ? '待补充' : record.hydrograph ? '已引用' : '已采用' }}
                </a-tag>
              </template>
              <template #operations="{ record }">
                <a-link v-if="source.independent" @click="openOutflowModal(record)">编辑</a-link>
                <span v-else class="pf-readonly-value">只读</span>
              </template>
            </a-table>
            <div class="pf-hint">
              <icon-info-circle /> {{ source.independent ? '人工分配值按本次预报时段采用，保留来源说明。' : '出库过程固定引用所选成果；如需改变，请返回来源步骤选择新成果。' }}
            </div>
          </div>

          <div v-else-if="step === 3" class="pf-step-body">
            <h3 class="pf-section-title">平原输入</h3>
            <h4 class="pf-sub-title">降雨输入<a-tag v-if="linkedSource && linkedSource.rainfallPolicy !== 'separate'" color="arcoblue" size="small">来源锁定</a-tag></h4>
            <a-descriptions v-if="linkedSource && linkedSource.rainfallPolicy !== 'separate'" :column="1" class="pf-summary" size="medium">
              <a-descriptions-item label="采用资料">{{ plain.rainName }}</a-descriptions-item>
              <a-descriptions-item label="采用依据">{{ source.adoptionRef }} <a-tag size="small" color="orange">未审核</a-tag></a-descriptions-item>
              <a-descriptions-item label="降雨开始">{{ plain.rainStart }}</a-descriptions-item>
              <a-descriptions-item label="降雨结束">{{ plain.rainEnd }}</a-descriptions-item>
              <a-descriptions-item label="空间范围">{{ plain.rainRegion }}</a-descriptions-item>
              <a-descriptions-item label="累计面雨量">{{ display(plain.rainTotal) }} mm</a-descriptions-item>
            </a-descriptions>
            <a-form v-else :model="plain" layout="vertical" class="pf-form-grid">
              <a-form-item label="降雨来源" required>
                <a-select v-model="plain.rainSource" :options="rainSourceOptions" :disabled="hasSubmittedTask" />
              </a-form-item>
              <a-form-item label="空间范围">
                <a-input v-model="plain.rainRegion" :readonly="hasSubmittedTask" />
              </a-form-item>
              <a-form-item label="降雨时段" required>
                <a-range-picker v-model="plainRange" show-time format="YYYY-MM-DD HH:mm" :disabled="hasSubmittedTask" style="width: 100%" />
              </a-form-item>
              <a-form-item label="累计面雨量（mm）" required>
                <a-input-number v-model="plain.rainTotal" :precision="1" :min="0" :disabled="hasSubmittedTask" style="width: 100%" />
              </a-form-item>
            </a-form>

            <h4 class="pf-sub-title pf-sub-gap">其他来水</h4>
            <a-form :model="plain" layout="vertical" class="pf-form-grid">
              <a-form-item label="来水名称">
                <a-input v-model="plain.otherName" />
              </a-form-item>
              <a-form-item label="流量（m³/s）" required>
                <a-input-number v-model="plain.otherValue" :precision="1" :min="0" style="width: 100%" />
              </a-form-item>
            </a-form>

            <h4 class="pf-sub-title pf-sub-gap">潮位与河网初态</h4>
            <a-form :model="plain" layout="vertical" class="pf-form-grid">
              <a-form-item label="潮位站">
                <a-input v-model="plain.tideStation" />
              </a-form-item>
              <a-form-item label="潮位边界方式">
                <a-input v-model="plain.tideMode" />
              </a-form-item>
              <a-form-item label="高潮位（m）" required>
                <a-input-number v-model="plain.tideHigh" :precision="2" style="width: 100%" />
              </a-form-item>
              <a-form-item label="河网初始水位（m）" required>
                <a-input-number v-model="plain.riverLevel" :precision="2" :disabled="hasSubmittedTask" style="width: 100%" />
              </a-form-item>
              <a-form-item label="初态说明">
                <a-input v-model="plain.riverNote" />
              </a-form-item>
            </a-form>
            <p class="pf-note">平原本地来水与未控区来水在此单独准备，不与水库入库重复计水。</p>
          </div>

          <div v-else-if="step === 4" class="pf-step-body">
            <h3 class="pf-section-title">闸泵参数</h3>
            <div class="pf-switch-row">
              <span class="pf-switch-label">联合调度场景</span>
              <a-select v-model="scenarioRef" :options="scenarioOptions" placeholder="可选，选择场景后带入全部闸泵调度参数" allow-clear style="width: 320px; max-width: 100%" />
              <a-button type="outline" :disabled="!scenarioRef" @click="applyScenario">带入场景参数</a-button>
            </div>
            <h4 class="pf-sub-title">水闸逐孔开度（m）</h4>
            <a-table
              :columns="[
                { title: '水闸', dataIndex: 'name', minWidth: 160 },
                { title: '闸孔数', dataIndex: 'holeCount', width: 100 },
                { title: '开度合计（m）', dataIndex: 'total', width: 130, align: 'right' },
                { title: '状态', dataIndex: 'state', width: 110, slotName: 'state' },
                { title: '操作', dataIndex: 'operations', width: 300, fixed: 'right', slotName: 'operations' },
              ]"
              :data="gateRows"
              :pagination="false"
              :bordered="false"
              :scroll="{ x: 920 }"
              row-key="key"
            >
              <template #state="{ record }">
                <a-tag :color="record.complete ? 'green' : 'orange'" size="small">{{ record.complete ? '已填写' : '待补充' }}</a-tag>
              </template>
              <template #operations="{ record }">
                <a-space :size="8">
                  <a-select
                    v-model="presetSource.gate[record.key]"
                    :options="presetSchemeOptions('sluice', record.name)"
                    placeholder="复用预设"
                    allow-clear
                    size="small"
                    style="width: 190px"
                    @change="applyGateScheme(record)"
                  />
                  <a-link @click="openGateModal(record)">编辑闸孔</a-link>
                </a-space>
              </template>
            </a-table>
            <div class="pf-hint">
              <icon-info-circle /> 逐闸孔配置，按稳定孔标识展示与编辑；开度单位 m，随版本与确认快照保存。
            </div>

            <h4 class="pf-sub-title pf-sub-gap">泵站排水流量（m³/s）</h4>
            <a-table
              :columns="[
                { title: '泵站', dataIndex: 'station', minWidth: 180 },
                { title: '机组', dataIndex: 'unitName', minWidth: 160 },
                { title: '排水流量（m³/s）', dataIndex: 'flow', width: 180, slotName: 'flow' },
                { title: '复用预设', dataIndex: 'preset', width: 220, slotName: 'preset' },
              ]"
              :data="pumps"
              :pagination="false"
              :bordered="false"
              :scroll="{ x: 840 }"
              row-key="key"
            >
              <template #flow="{ record }">
                <a-input-number v-model="record.flow" :precision="1" :min="0" size="small" />
              </template>
              <template #preset="{ record }">
                <a-select
                  v-if="isPumpFirst(record)"
                  v-model="presetSource.pump[record.station]"
                  :options="presetSchemeOptions('pump', record.station)"
                  placeholder="复用预设"
                  allow-clear
                  size="small"
                  style="width: 190px"
                  @change="applyPumpScheme(record)"
                />
              </template>
            </a-table>
            <p class="pf-note">泵站按排水流量设置，不自动由流量换算机组台数。</p>
          </div>

          <div v-else class="pf-step-body">
            <h3 class="pf-section-title">检查提交</h3>
            <a-descriptions :column="1" size="medium" class="pf-summary" :label-style="{ width: '120px' }">
              <a-descriptions-item label="来源方式">{{ source.independent ? '独立发起（无关联）' : '关联水库成果' }}</a-descriptions-item>
              <a-descriptions-item label="来源调度">{{ source.independent ? '—' : (source.batch || '—') }}</a-descriptions-item>
              <a-descriptions-item label="成果版本">{{ source.independent ? '—' : (source.resultVersion || '—') }}</a-descriptions-item>
              <a-descriptions-item label="情 景">{{ source.independent ? '—' : selectedScenarioLabel }}</a-descriptions-item>
              <a-descriptions-item label="逐库出库">{{ outflowRows.length }} 座；待补充 {{ outflowMissingRows.length }} 座</a-descriptions-item>
              <a-descriptions-item label="本地降雨">{{ plain.rainTotal === null ? '—' : plain.rainTotal + ' mm' }}</a-descriptions-item>
              <a-descriptions-item label="闸孔开度合计">{{ gateOpeningTotal }} m</a-descriptions-item>
              <a-descriptions-item label="泵站排水合计">{{ pumpTotal }} m³/s</a-descriptions-item>
            </a-descriptions>

            <a-alert :type="!canSubmit || warningChecks.length ? 'warning' : 'success'" show-icon :closable="false" class="pf-alert">
              <template v-if="canSubmit">{{warningChecks.length ? '入参可保存，仍需核对：' + warningChecks.map(check => check.detail).join('；') : '本地入参检查通过，可保存计算入参。'}}</template>
              <template v-else>未通过项：{{ failedChecks.map(c => c.label).join('、') }}，补齐后方可提交。</template>
            </a-alert>
            <div class="pf-inline-actions">
              <a-button @click="openCheckModal">查看检查结果</a-button>
            </div>

            <h4 class="pf-sub-title pf-sub-gap">下游预测站水位</h4>
            <a-table
              :columns="[
                { title: '预测站', dataIndex: 'name', minWidth: 160 },
                { title: '河段', dataIndex: 'river', minWidth: 160 },
                { title: '水位（m）', dataIndex: 'level', width: 120 },
                { title: '状态', dataIndex: 'status', width: 120, slotName: 'status' },
                { title: '说明', dataIndex: 'desc', minWidth: 260, slotName: 'desc' },
              ]"
              :data="stationRows"
              :pagination="false"
              :bordered="false"
              :scroll="{ x: 760 }"
              row-key="key"
            >
              <template #status="{ record }">
                <a-tag :color="statusMeta(record.status).color" size="small">{{ statusMeta(record.status).label }}</a-tag>
              </template>
              <template #desc="{ record }">{{ statusMeta(record.status).desc }}</template>
            </a-table>
            <div class="pf-hint">
              <icon-info-circle /> 未发起、未计算、失败与正常 0 分别标识，缺结果不以 0 代替。
            </div>
            <p class="pf-note">提交后进入平原任务调度；不复用水库任务 ID。只调平原闸泵时，在同一平原任务下新建调度并复用水库成果。</p>
          </div>

          <div class="pf-actions">
            <a-button v-if="step > 1" @click="prev">上一步</a-button>
            <a-button v-if="step < 5" type="primary" @click="next">下一步</a-button>
            <a-button v-else type="primary" :disabled="!canSubmit" :loading="submitting" @click="onSubmit">提交计算</a-button>
            <a-button :disabled="!!storageError" @click="saveInputs(false)">保存草稿</a-button>
            <a-button @click="goList">返回任务列表</a-button>
          </div>
        </a-card>

        <a-modal v-model:visible="sourceModalVisible" class="pf-source-modal" :title="sourcePreview ? '核对来源变更' : '选择水库成功成果'" width="min(760px, calc(100vw - 32px))" @cancel="sourceModalVisible = false">
          <a-form layout="vertical">
            <a-form-item label="来源水库任务" required>
              <a-select v-model="sourceForm.task" :options="taskOptions" placeholder="请选择水库任务" allow-clear @change="resetSourceBatch" />
            </a-form-item>
            <a-form-item label="执行调度" required>
              <a-select v-model="sourceForm.batch" :options="batchOptions" placeholder="请选择计算成功调度" allow-clear @change="onSourceBatchChange" />
            </a-form-item>
            <a-form-item label="成果版本" required>
              <a-select v-model="sourceForm.resultVersion" :options="resultOptions" placeholder="请选择成果版本" allow-clear @change="onSourceVersionChange" />
            </a-form-item>
            <a-form-item label="情景">
              <a-select v-model="sourceForm.scenario" :options="scenarioOptions" placeholder="请选择情景" allow-clear @change="sourcePreview = null" />
            </a-form-item>
          </a-form>
          <a-tag v-if="sourcePreview" color="orange" class="pf-adoption-tag">未审核 · 用于分析试算</a-tag>
          <a-table v-if="sourcePreview" class="pf-source-table" :columns="[{ title:'入参项', dataIndex:'field', width:170, slotName:'field' },{ title:'当前采用', dataIndex:'before', slotName:'before' },{ title:'变更后采用', dataIndex:'after', slotName:'after' }]" :data="sourcePreviewRows" :pagination="false" :bordered="false" :scroll="{ x:660 }" row-key="field"><template #field="{record}">{{record.field}} <a-tag v-if="diffChanged(record)" size="small" color="arcoblue">变更</a-tag></template><template #before="{record}">{{display(record.before)}}</template><template #after="{record}">{{display(record.after)}}</template></a-table>
          <div v-if="sourcePreview" class="pf-source-diff">
            <section v-for="row in sourcePreviewRows" :key="row.field" class="pf-source-diff-item">
              <div class="pf-source-diff-title">{{row.field}} <a-tag v-if="diffChanged(row)" size="small" color="arcoblue">变更</a-tag></div>
              <div class="pf-source-diff-value"><span>当前采用</span><b>{{display(row.before)}}</b></div>
              <div class="pf-source-diff-value" :class="{'is-changed':diffChanged(row)}"><span>变更后采用</span><b>{{display(row.after)}}</b></div>
            </section>
          </div>
          <template #footer>
            <a-button @click="sourceModalVisible = false">取消</a-button>
            <a-button type="primary" @click="confirmSource">{{ sourcePreview ? '确认更新入参' : '预览带入内容' }}</a-button>
          </template>
        </a-modal>

        <a-drawer v-if="linkedProcess" :visible="true" title="采用副本中的出库过程" width="min(660px,100vw)" :footer="false" @cancel="linkedProcess=null">
          <a-descriptions :column="1" class="pf-process-summary"><a-descriptions-item label="水库">{{linkedProcess.name}}</a-descriptions-item><a-descriptions-item label="来源调度">{{linkedProcess.batch}} / {{linkedProcess.version}}</a-descriptions-item><a-descriptions-item label="时段">{{linkedProcess.start}} — {{linkedProcess.end}}</a-descriptions-item></a-descriptions>
          <a-table v-if="linkedProcess.outflowPoints.length" :columns="[{title:'时间',dataIndex:'time',width:190},{title:'出库流量（m³/s）',dataIndex:'outflow',width:190}]" :data="linkedProcess.outflowPoints" :pagination="false" :bordered="false" row-key="time" :scroll="{x:380}" />
          <a-empty v-else description="当前采用副本仅提供引用，完整过程待模型平台提供" />
        </a-drawer>
        <a-drawer
          v-model:visible="outflowModalVisible"
          :title="outflowDrawerTitle"
          width="min(560px, 100vw)"
          unmount-on-close
          @cancel="outflowModalVisible = false"
        >
          <div v-if="outflowForm" class="pf-drawer-form">
            <a-form layout="vertical">
              <a-form-item label="分配方式" required><a-radio-group v-model="outflowForm.mode" @change="ensureOutflowSeries"><a-radio value="constant">恒定分配</a-radio><a-radio value="series">时序过程</a-radio></a-radio-group></a-form-item>
              <div v-if="calculationRange" class="pf-process-range">计算时段：{{calculationRange.start}} — {{calculationRange.end}}</div>
              <a-form-item v-if="outflowForm.mode==='constant'" label="恒定出库分配（m³/s）" required>
                <a-input-number v-model="outflowForm.override" :precision="1" :min="0" style="width: 100%" placeholder="人工覆盖的出库流量" />
              </a-form-item>
              <template v-if="outflowForm.mode==='series'">
                <a-space wrap class="pf-process-tools"><a-button size="small" @click="downloadOutflowTemplate">模板下载</a-button><a-button size="small" :loading="flowImportBusy" @click="pickOutflowFile">Excel / CSV 导入</a-button><a-button size="small" v-if="outflowForm.processAdoption" @click="showOutflowOriginal">查看原始过程</a-button></a-space>
                <input ref="outflowFile" type="file" accept=".xlsx,.csv,.txt" hidden @change="onOutflowFile" aria-label="上传平原出库分配过程" />
                <a-alert v-if="outflowPointIssues.length" type="warning" :closable="false"><ul class="pf-process-errors"><li v-for="issue in outflowPointIssues.slice(0,5)" :key="issue">{{issue}}</li></ul></a-alert>
                <a-table :columns="[{title:'时间',slotName:'time',width:220},{title:'出库（m³/s）',slotName:'value',width:140},{title:'操作',slotName:'ops',width:70}]" :data="outflowForm.points" :row-key="row=>outflowForm.points.indexOf(row)" :pagination="{pageSize:10}" :scroll="{x:430}" size="small" :bordered="false">
                  <template #time="{record}"><a-date-picker v-model="record.time" show-time format="YYYY-MM-DD HH:mm" style="width:100%" /></template><template #value="{record}"><a-input-number v-model="record.value" :min="0" :precision="3" style="width:100%" /></template><template #ops="{record}"><a-link status="danger" @click="outflowForm.points.splice(outflowForm.points.indexOf(record),1)">移除</a-link></template>
                </a-table>
                <a-button long type="dashed" @click="addOutflowPoint">添加时刻</a-button>
              </template>
              <a-form-item label="单位">
                <a-input v-model="outflowForm.unit" disabled />
              </a-form-item>
              <a-form-item label="单位证据 / 来源说明">
                <a-textarea v-model="outflowForm.evidence" placeholder="如：成果 v1 出库过程；或调度指令编号与时间" :auto-size="{ minRows: 2, maxRows: 4 }" />
              </a-form-item>
            </a-form>
            <p class="pf-note">按所选分配方式校验，过程缺失不回退为恒定流量。保存本库设置后再保存任务入参。</p>
          </div>
          <template #footer>
            <a-button @click="outflowModalVisible = false">取消</a-button>
            <a-button type="primary" @click="saveOutflow">保存</a-button>
          </template>
        </a-drawer>

        <a-modal v-model:visible="flowImportVisible" :title="flowOriginalOnly?'原始出库分配过程':'出库分配导入预览'" width="min(700px,calc(100vw - 24px))" class="pf-process-modal">
          <div v-if="outflowContext" class="pf-process-range">{{outflowContext.name}} · {{outflowContext.start}} — {{outflowContext.end}} · m³/s</div>
          <a-form v-if="!flowOriginalOnly" layout="vertical"><a-form-item label="工作表"><a-select v-model="flowSheet" :options="flowSheets.map((sheet,index)=>({label:sheet.name,value:index}))" /></a-form-item></a-form>
          <a-alert v-if="flowPreview.errors.length" type="error" :closable="false"><ul class="pf-process-errors"><li v-for="issue in flowPreview.errors.slice(0,8)" :key="issue">{{issue}}</li></ul></a-alert>
          <a-table :columns="[{title:'时间',dataIndex:'time',width:190},{title:'出库（m³/s）',slotName:'value',width:120}]" :data="flowPreview.rows" :row-key="row=>flowPreview.rows.indexOf(row)" :pagination="{pageSize:10}" :bordered="false" :scroll="{x:310}"><template #value="{record}">{{display(record.value)}}</template></a-table>
          <template #footer><a-button @click="flowImportVisible=false">{{flowOriginalOnly?'关闭':'取消'}}</a-button><a-button v-if="!flowOriginalOnly" type="primary" :disabled="!!flowPreview.errors.length" @click="applyOutflowImport">替换编辑过程</a-button></template>
        </a-modal>
        <a-modal v-model:visible="gateModalVisible" :title="gateModalTitle" width="min(620px, calc(100vw - 32px))" @cancel="gateModalVisible = false">
          <a-table
            v-if="gateForm"
            :columns="[
              { title: '稳定孔标识', dataIndex: 'id', minWidth: 150 },
              { title: '孔号', dataIndex: 'no', width: 80 },
              { title: '最大开度（m）', dataIndex: 'max', width: 120 },
              { title: '开度（m）', dataIndex: 'opening', width: 150, slotName: 'opening' },
            ]"
            :data="gateForm.holes"
            :pagination="false"
            :bordered="false"
            row-key="id"
          >
            <template #opening="{ record }">
              <a-input-number v-model="record.opening" :precision="2" :min="0" :max="record.max" size="small" />
            </template>
          </a-table>
          <p class="pf-note">闸孔开度单位 m，按孔保存。</p>
          <template #footer>
            <a-button @click="gateModalVisible = false">取消</a-button>
            <a-button type="primary" @click="saveGate">保存开度</a-button>
          </template>
        </a-modal>

        <a-modal v-model:visible="checkModalVisible" title="提交前检查结果" width="min(600px, calc(100vw - 32px))" :footer="false">
          <div class="pf-check-list">
            <div v-for="item in checks" :key="item.label" class="pf-check-item">
              <div class="pf-check-head">
                <span class="pf-check-label">{{ item.label }}</span>
                <a-tag :color="checkTagColor(item.status)" size="small">{{ checkTagText(item.status) }}</a-tag>
              </div>
              <div class="pf-check-detail">{{ item.detail }}</div>
            </div>
          </div>
          <div class="pf-inline-actions">
            <a-button type="primary" :disabled="!canSubmit" :loading="submitting" @click="onSubmit">提交计算</a-button>
            <a-button @click="checkModalVisible = false">返回修改</a-button>
          </div>
        </a-modal>

        <a-modal v-model:visible="successVisible" title="入参已保存" width="min(560px, calc(100vw - 32px))" :footer="false">
          <a-result status="success" title="调度已提交">
            <template #subtitle>
              任务 {{ created.taskNo }} · 调度 {{ created.batchNo }}
            </template>
            <template #extra>
              <a-space>
                <a-button type="primary" @click="goList">查看任务调度</a-button>
                <a-button @click="successVisible = false">留在本页</a-button>
                <a-button @click="submitRound=crypto.randomUUID();lastSubmittedSignature='';successVisible=false">开始新的调度</a-button>
              </a-space>
            </template>
          </a-result>
        </a-modal>
      </div>
    `,
  }

  mountProPage({ pageKey: 'forecast/plain-create', title: '发起平原预报', pageComponent: PlainForecastCreatePage, breadcrumb: true })
})()
