;(function () {
  const PLAIN_RAIN_SOURCES = [
    { label: '设计暴雨', value: 'design' },
    { label: '历史暴雨', value: 'history' },
    { label: '历史洪水降雨', value: 'historical-flood' },
  ]
  const MODE_LABELS = { independent: '独立发起', linked: '关联水库预报调度' }
  const DURATION_OPTIONS = [6, 12, 24, 48, 72].map(hours => ({ label: hours + '小时', value: hours }))
  const EVENT_RAIN_SEED = [
    { id: 'er-chapaka', label: '202632查帕卡', name: '202632查帕卡' },
    { id: 'er-nov3', label: '2026-11 第 3 场', name: '2026-11 第 3 场' },
  ]
  const emptySource = mode => ({ mode, independent: mode === 'independent', task: '', batch: '', resultVersion: '', scenario: '' })
  const taskOptions = () => [...new Map(PlainForecastData.catalog.map(item => [item.task, { label: item.taskNo + ' · ' + item.name, value: item.task }])).values()]
  const pad = n => String(n).padStart(2, '0')
  const shortClock = value => {
    const match = /^(\d{4})-(\d{2})-(\d{2})[ T](\d{2}):(\d{2})/.exec(String(value || ''))
    if (!match) return ''
    return Number(match[2]) + '/' + Number(match[3]) + ' ' + match[4] + ':' + match[5]
  }
  const buildPlanName = (meta) => {
    const title = String(meta?.eventName || '气象预报').trim() || '气象预报'
    const hours = Number(meta?.durationHours) > 0 ? Math.round(Number(meta.durationHours)) : 6
    const rain = Number.isFinite(Number(meta?.rainMm)) ? Number(meta.rainMm).toFixed(1) : '0.0'
    const mode = meta?.driver === 'auto' ? '自动' : '手动'
    return title + '/' + hours + 'h/' + rain + 'mm/' + mode + '（' + (shortClock(meta?.at) || shortClock(new Date())) + '）'
  }
  const nowStamp = () => {
    const date = new Date()
    return date.getFullYear() + '-' + pad(date.getMonth() + 1) + '-' + pad(date.getDate()) + ' ' + pad(date.getHours()) + ':' + pad(date.getMinutes())
  }

  const sections = ['基本设置', '水库出库', '水位', '边界设置', '重点闸泵', '片区']
  const parameterData = window.PlainParameterData

  const params = new URLSearchParams(window.location.search)
  const independentRows = PlainForecastData.independentRows

  const ReplacementDiff = {
    props: { rows: { type: Array, required: true } },
    data: () => ({ columns: [{ title: '入参项', dataIndex: 'field', width: 170, slotName: 'field' }, { title: '当前采用', slotName: 'before' }, { title: '变更后采用', slotName: 'after' }] }),
    methods: {
      display(value) { return value === null || value === undefined || value === '' ? '—' : value },
      changed(row) { return row.changed || this.display(row.before) !== this.display(row.after) },
    },
    template: `
      <a-table class="pf-source-table" :columns="columns" :data="rows" :pagination="false" :bordered="false" :scroll="{x: 620}" row-key="field">
        <template #field="{record}">{{record.field}} <a-tag v-if="changed(record)" size="small" color="arcoblue">变更</a-tag></template>
        <template #before="{record}">{{display(record.before)}}</template><template #after="{record}">{{display(record.after)}}</template>
      </a-table>
      <div class="pf-source-diff">
        <section v-for="row in rows" :key="row.field" class="pf-source-diff-item">
          <div class="pf-source-diff-title">{{row.field}} <a-tag v-if="changed(row)" size="small" color="arcoblue">变更</a-tag></div>
          <div class="pf-source-diff-value"><span>当前采用</span><b>{{display(row.before)}}</b></div>
          <div class="pf-source-diff-value" :class="{'is-changed':changed(row)}"><span>变更后采用</span><b>{{display(row.after)}}</b></div>
        </section>
      </div>`,
  }
  const RainPointTable = {
    props: { rows: { type: Array, required: true }, editable: Boolean },
    emits: ['edit'],
    data: () => ({ columns: [{ title: '时段开始', dataIndex: 'time', width: 155 }, { title: '时段结束', dataIndex: 'endTime', width: 155 }, { title: '雨量（mm）', slotName: 'rainfall', width: 128 }] }),
    template: `
      <a-table :columns="columns" :data="rows" :pagination="rows.length>10?{pageSize:10,simple:true}:false" :bordered="false" :scroll="{x:438}" row-key="time" size="small">
        <template #rainfall="{record}">
          <a-input-number v-if="editable" :model-value="record.rainfall" model-event="input" :min="0" :precision="3" size="small" :aria-label="record.time+' 雨量（mm）'" @update:model-value="$emit('edit',record,$event)" />
          <span v-else>{{record.rainfall ?? '—'}}</span>
        </template>
      </a-table>`,
  }

  const PlainForecastCreatePage = {
    name: 'PlainForecastCreatePage',
    components: { ReplacementDiff, RainPointTable, PlainParameterEditor: window.PlainParameterEditor, PlainForecastMap: window.PlainForecastMap },
    mixins: [PlainOutflowEditor],
    data() {
      return {
        step: 1,
        sections,
        parameters: parameterData.defaults(),
        ...parameterData.controls(),
        identity: { name: '', event: '烟花', eventKind: 'typhoon', startTime: '2026-11-08 08:00', durationHours: 6 },
        legacyDuration: false,
        nameManual: false,
        typhoonId: 'ty-5',
        eventRainId: 'er-chapaka',
        eventRainOptions: EVENT_RAIN_SEED.map(item => ({ ...item })),
        eventModalVisible: false,
        eventFormName: '',
        durationOptions: DURATION_OPTIONS,
        editingTaskKey: params.get('plainTask') || '',
        hasSubmittedTask: false,
        lastBatchSnapshot: null,
        sourceError: '',
        storageError: '',
        sourcePreview: null,
        switchPreview: null,
        sourceAdoption: null,
        linkedProcess: null,
        directoryRevision: 0,
        taskOptions: taskOptions(),
        rainSourceOptions: PLAIN_RAIN_SOURCES,
        rainfall: null,
        rainType: 'design',
        rainRecords: [],
        rainSelectedId: '',
        rainModalVisible: false,
        prefillNote: '',
        source: emptySource('independent'),
        sourceForm: emptySource('linked'),
        sourceModalVisible: false,
        outflowRows: independentRows(),
        outflowModalVisible: false,
        outflowForm: null,
        plain: {
          ...PlainForecastData.rainSummary(null),
        },
        gateModalVisible: false,
        gateForm: null,
        scenarioRef: '',
        presetSource: { gate: {}, pump: {} },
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
          const latest = task.batches.filter(batch => batch.snapshot).at(-1)?.snapshot
          this.hasSubmittedTask = !!this.editingTaskKey && task.batches.length > 0
          this.lastBatchSnapshot = this.editingTaskKey ? latest || null : null
          if (!task.draft && !latest) {
            this.identity.name=task.name;this.identity.event=task.event;this.identity.startTime=task.startTime
            if (task.source) {
              this.source = { ...emptySource('linked'), ...task.source }
              this.sourceError = '历史任务未保存完整的来源采用副本，请重新选择来源'
              this.outflowRows = []
            }
            this.prefillNote='历史任务未保存完整入参，请补充并确认后提交新调度'
            if (copyKey) this.identity.name += '（复制）'
            return
          }
          const draft = PlainForecastData.clone(task.draft || latest)
          ;['identity', 'source', 'outflowRows', 'plain'].forEach(key => { this[key] = draft[key] })
          const controls = parameterData.controls(draft.gates, draft.pumps)
          this.gates = controls.gates
          this.pumps = controls.pumps
          if (draft.parameters) this.parameters = { ...this.parameters, ...draft.parameters }
          this.presetSource = draft.presetSource || { gate: {}, pump: {} }
          if (!Object.prototype.hasOwnProperty.call(this.identity,'durationHours')) {const period=PlainForecastData.range(draft);this.identity.durationHours=period?period.hours:null;this.legacyDuration=true}
          this.source.mode = this.source.independent ? 'independent' : 'linked'
          if (this.source.independent) {
            const missing = PlainForecastData.missingIndependentMembers(this.outflowRows)
            this.outflowRows.push(...independentRows().filter(row => missing.includes(row.name)))
          }
          this.sourceAdoption = draft.sourceAdoption || null
          this.rainfall = draft.rainfall || null
          this.identity.eventKind = this.identity.eventKind || (this.typhoonOptions.some(item => item.name === this.identity.event) ? 'typhoon' : 'event')
          this.syncEventSelectors()
          this.nameManual = true
          this.sourceError = PlainForecastData.linkedIssue(draft)
          if (!this.rainfall) this.prefillNote = '历史入参未保存完整降雨过程，请核对后重新采用。本次不按原累计量补造过程。'
          if(copyKey){this.identity.name+='（复制）';this.prefillNote='已复制原任务输入，保存后生成新的平原任务'}
          return
        }
        if (params.get('batch')) {
          const requested = { task: params.get('task'), batch: params.get('batch'), resultVersion: params.get('version') || params.get('resultVersion'), scenario: params.get('scenario') }
          const item = PlainForecastData.prefillSource(requested)
          this.source = { ...emptySource('linked'), ...requested }
          this.outflowRows = []
          if (!item) { this.sourceError = '所选水库调度没有可用成果，请重新选择来源'; return }
          this.applySource(item)
          if (!this.sourceError) this.prefillNote = '已带入所选水库调度 ' + item.batch
        } else {
          this.syncPlanName()
        }
      } catch (error) { this.storageError = error.message }
    },
    computed: {
      calculationRange() { return PlainForecastData.range({ identity: this.identity, plain: this.plain }) },
      modeLabel() { return MODE_LABELS[this.source.mode] },
      typhoonOptions() {
        const list = window.FieldTyphoonStore ? FieldTyphoonStore.read() : []
        return list.map(item => ({ label: item.code + ' ' + item.name, value: item.id, name: item.name, code: item.code }))
      },
      eventRainSelectOptions() {
        return this.eventRainOptions.map(item => ({ label: item.label, value: item.id }))
      },
      selectedEventTitle() {
        if (this.identity.eventKind === 'typhoon') {
          return this.typhoonOptions.find(item => item.value === this.typhoonId)?.name || this.identity.event || '气象预报'
        }
        return this.eventRainOptions.find(item => item.id === this.eventRainId)?.name || this.identity.event || '气象预报'
      },
      cumulativeRainText() {
        return this.rainfall?.total == null ? '—' : Number(this.rainfall.total).toFixed(1) + 'mm'
      },
      periodLocked() { return !this.source.independent || !!this.lastBatchSnapshot },
      rainInputMode() { return this.rainfall?.kind === 'manual' ? 'manual' : 'weather' },
      linkedSource() { return !this.source.independent && PlainForecastData.sameSource(this.source, this.sourceAdoption) ? this.sourceAdoption : null },
      rainLocked() { return !this.source.independent && this.linkedSource?.rainfallPolicy !== 'separate' },
      localRainFixed() {
        const previous = this.lastBatchSnapshot
        if (!previous?.rainfall) return false
        const fields = ['independent', 'task', 'batch', 'resultVersion', 'scenario', 'adoptionRef', 'adoptionSignature']
        return fields.every(key => previous.source[key] === this.source[key])
      },
      rainIssues() { return PlainForecastData.rainIssues(this.rainfall, this.calculationRange) },
      rainLibraryOptions() { return this.rainRecords.map(record => ({ value: record.id, label: [record.code, record.name].filter(Boolean).join(' · ') })) },
      rainCandidate() {
        const record = this.rainRecords.find(row => row.id === this.rainSelectedId)
        return record ? PlainForecastData.libraryRain(this.rainType, record, this.calculationRange) : null
      },
      currentSource() {
        this.directoryRevision
        const item = this.source.independent ? null : PlainForecastData.findSource(this.source)
        return item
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
        return [...batches.values()].map(item => ({ label: item.batch + (item.unavailableReason ? ' · ' + item.unavailableReason : ''), value: item.batch }))
      },
      sourcePreviewIssue() { return this.sourcePreview ? PlainForecastData.sourceCoverageIssue(this.sourcePreview) : '' },
      sourcePreviewRows() {
        const item = this.sourcePreview
        if (!item) return []
        return this.sourceDiff('linked', item, item.rainfall, PlainForecastData.sourceRows(item))
      },
      switchPreviewRows() {
        if (!this.switchPreview) return []
        if (this.switchPreview.kind === 'independent') return this.sourceDiff('independent', null, null, independentRows())
        return this.rainDiff(this.switchPreview.rainfall)
      },
      parameterIssues() { return parameterData.issues(this.parameters, this.calculationRange, this.gates, this.pumps) },
      waterIsFixed() { return !!this.lastBatchSnapshot?.parameters?.waterLevels },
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
        return this.outflowRows.filter(row => (this.source.independent ? PlainForecastData.outflowIssues(row, this.calculationRange) : PlainForecastData.linkedOutflowIssues(row, this.calculationRange)).length)
      },
      checks() {
        const list = []
        list.push({ label: '任务信息', status: !this.storageError && !this.sourceError && this.identity.name.trim() && this.identity.startTime ? 'pass' : 'fail', detail: this.storageError || this.sourceError || '任务名称与起报时间' })
        list.push({label:'计算时段',status:this.calculationRange?'pass':'fail',detail:this.calculationRange?this.calculationRange.start+' — '+this.calculationRange.end+' / '+this.calculationRange.hours+' h':'请填写有效的预报开始时间和时长'})
        if (!this.source.independent) {
          const issue = PlainForecastData.linkedIssue(this.payload())
          list.push({ label: '引用输入一致性', status: issue ? 'fail' : 'pass', detail: issue || '引用输入与本次采用副本一致' })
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
          status: !this.outflowRows.length || this.outflowMissingRows.length ? 'fail' : 'pass',
          detail: this.outflowMissingRows.length
            ? '待补充：' + this.outflowMissingRows.map((r) => r.name).join('、')
            : this.outflowRows.length + ' 座水库出库输入已配置',
        })
        list.push({
          label: '本地降雨',
          status: this.rainIssues.length ? 'fail' : 'pass',
          detail: this.rainIssues.join('；') || '累计面雨量 ' + this.rainfall?.total + ' mm',
        })
        const groups = [['waterLevels', '河网水位', 3], ['tideBoundaries', '潮位边界', 4], ['gates', '闸孔开度', 5], ['pumps', '泵站排水', 5], ['districts', '片区来水', 6]]
        groups.forEach(([key, label, step]) => {
          const errors = this.parameterIssues[key]
          list.push({ label, step, status: errors.length ? 'fail' : 'pass', detail: errors.length ? errors.slice(0, 3).join('；') + (errors.length > 3 ? '；另有 ' + (errors.length - 3) + ' 项' : '') : '本地校验通过' })
        })
        const mapping = parameterData.mappingPending(this.parameters)
        if (mapping.length) list.push({ label: '模型入口映射', status: 'warn', detail: mapping.join('；') })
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
      presetScenarioOptions() {
        if (!window.DispatchPreset) return []
        return DispatchPreset.load().scenarios.map((scenario) => ({ label: scenario.name, value: scenario.id, scenario }))
      },
    },
    watch: {
      calculationRange(next, previous) {
        if (!this.rainLocked && this.rainfall && (next?.start !== previous?.start || next?.end !== previous?.end)) {
          if (this.rainfall.kind === 'manual') this.rainfall = PlainForecastData.manualRain(next, this.rainfall.rows)
          else if (this.rainfall.kind === 'weather') this.rainfall = PlainForecastData.weatherRain(next, this.rainfall.rows)
          this.syncPlanName()
        }
      },
      'identity.startTime'() { this.syncPlanName() },
      'identity.durationHours'() { this.syncPlanName() },
      'rainfall.total'() { this.syncPlanName() },
    },
    methods: {
      copyPlainTask() {if(this.editingTaskKey)location.href='./plain-forecast-create.html?copyTask='+encodeURIComponent(this.editingTaskKey)},
      goList() {
        window.location.href = './plain-forecast-tasks.html' + (this.editingTaskKey ? '?task=' + encodeURIComponent(this.editingTaskKey) : '')
      },
      syncEventSelectors() {
        const event = this.identity.event || ''
        const typhoon = this.typhoonOptions.find(item => item.name === event || item.label === event)
        if (typhoon) { this.typhoonId = typhoon.value; this.identity.eventKind = this.identity.eventKind || 'typhoon' }
        const rainEvent = this.eventRainOptions.find(item => item.name === event || item.label === event)
        if (rainEvent) this.eventRainId = rainEvent.id
        else if (event && this.identity.eventKind === 'event' && !this.eventRainOptions.some(item => item.name === event)) {
          const id = 'er-custom-' + Date.now()
          this.eventRainOptions.push({ id, label: event, name: event })
          this.eventRainId = id
        }
      },
      syncPlanName() {
        if (this.nameManual || this.hasSubmittedTask) return
        this.identity.name = buildPlanName({
          eventName: this.selectedEventTitle,
          durationHours: this.identity.durationHours,
          rainMm: this.rainfall?.total,
          driver: this.source.independent ? 'manual' : 'auto',
          at: this.identity.startTime,
        })
      },
      onPlanNameInput() { this.nameManual = true },
      setEventKind(kind) {
        this.identity.eventKind = kind
        if (kind === 'typhoon') this.onTyphoonChange(this.typhoonId || this.typhoonOptions[0]?.value)
        else this.onEventRainChange(this.eventRainId || this.eventRainOptions[0]?.id)
      },
      onTyphoonChange(id) {
        this.typhoonId = id
        const hit = this.typhoonOptions.find(item => item.value === id)
        if (!hit) return
        this.identity.event = hit.name
        this.nameManual = false
        this.syncPlanName()
      },
      onEventRainChange(id) {
        this.eventRainId = id
        const hit = this.eventRainOptions.find(item => item.id === id)
        if (!hit) return
        this.identity.event = hit.name
        this.nameManual = false
        this.syncPlanName()
      },
      openNewEventRain() {
        this.eventFormName = ''
        this.eventModalVisible = true
      },
      saveNewEventRain() {
        const name = String(this.eventFormName || '').trim()
        if (!name) { ArcoVue.Message.warning('请填写场次降雨名称'); return }
        const id = 'er-custom-' + Date.now()
        this.eventRainOptions.push({ id, label: name, name })
        this.identity.eventKind = 'event'
        this.eventRainId = id
        this.identity.event = name
        this.eventModalVisible = false
        this.nameManual = false
        this.syncPlanName()
      },
      hydrographLabel(value) {
        if (value && !this.source.independent) return '上游出库引用 ' + this.source.resultVersion
        return ''
      },
      requestMode(mode) {
        if (mode === this.source.mode) return
        if (mode === 'linked') this.openSourceModal()
        else if (!this.lastBatchSnapshot || this.lastBatchSnapshot.source.independent) this.switchPreview = { kind: 'independent' }
      },
      applySwitch() {
        const preview = this.switchPreview
        if (!preview) return
        if (preview.kind === 'independent') {
          this.source = emptySource('independent')
          this.sourceAdoption = null
          this.outflowRows = independentRows()
          this.sourceError = ''
          this.prefillNote = ''
          this.rainfall = null
          this.plain = { ...this.plain, ...PlainForecastData.rainSummary(null) }
          this.nameManual = false
          this.syncPlanName()
        } else if (!this.rainLocked && !this.localRainFixed) {
          this.rainfall = PlainForecastData.clone(preview.rainfall)
          this.rainModalVisible = false
          this.syncPlanName()
        }
        this.switchPreview = null
      },
      rainDiff(next) {
        const old = this.rainfall
        const period = rain => rain?.start && rain?.end ? rain.start + ' — ' + rain.end : ''
        return [
          { field: '降雨资料', before: old?.name, after: next?.name },
          { field: '降雨时段', before: period(old), after: period(next) },
          { field: '降雨空间范围', before: old?.region, after: next?.region },
          { field: '累计面雨量（mm）', before: old?.total, after: next?.total },
          { field: '降雨过程', before: old?.rows.length ? old.rows.length + ' 个时段' : '', after: next?.rows.length ? next.rows.length + ' 个时段' : '', changed: PlainForecastData.signature(old?.rows) !== PlainForecastData.signature(next?.rows) },
        ]
      },
      sourceDiff(mode, item, rain, rows) {
        const outflow = row => row?.hydrograph || row?.mode === 'series' ? (row.points?.length || 0) + ' 个时刻' : row?.override != null ? row.override + ' m³/s' : ''
        const members = [...new Set([...this.outflowRows, ...rows].map(row => row.name))]
        const byName = (list, name) => list.find(row => row.name === name)
        const identity = item ? item.batch + ' / ' + item.resultVersion + ' / ' + item.scenarioLabel : ''
        const current = this.source.batch ? this.source.batch + ' / ' + this.selectedResultLabel + ' / ' + this.selectedScenarioLabel : ''
        return [
          { field: '计算工况', before: this.modeLabel, after: MODE_LABELS[mode] },
          { field: '起报时间', before: this.identity.startTime, after: item?.start || this.identity.startTime },
          { field: '计算结束时间', before: this.calculationRange?.end, after: item?.end || this.calculationRange?.end },
          { field: '来源调度 / 版本 / 情景', before: current, after: identity },
          ...this.rainDiff(rain),
          ...members.map(name => {
            const before = byName(this.outflowRows, name), after = byName(rows, name)
            return { field: name + '出库', before: outflow(before), after: outflow(after),
              changed: PlainForecastData.signature(before) !== PlainForecastData.signature(after) }
          }),
        ]
      },
      openSourceModal() {
        this.sourceForm = { ...emptySource('linked'), ...(this.source.independent ? {} : this.source) }
        this.sourcePreview = null
        this.sourceModalVisible = true
      },
      resetSourceBatch() { this.sourceForm.batch = ''; this.sourceForm.resultVersion = ''; this.sourceForm.scenario = ''; this.sourcePreview = null },
      onSourceBatchChange() { this.sourceForm.resultVersion = this.resultOptions.length === 1 ? this.resultOptions[0].value : ''; this.onSourceVersionChange() },
      onSourceVersionChange() { this.sourceForm.scenario = this.scenarioOptions.length === 1 ? this.scenarioOptions[0].value : ''; this.sourcePreview = null },
      display(value) { return value === null || value === undefined || value === '' ? '—' : value },
      refreshSourceDirectory() {
        this.directoryRevision += 1
        this.sourcePreview = null
        this.taskOptions = taskOptions()
        ArcoVue.Message.info('已重新读取来源目录，本次采用副本保持不变')
      },
      payload() {
        const plain = { ...this.plain, ...PlainForecastData.rainSummary(this.rainfall) }
        return PlainForecastData.clone({ identity: this.identity, source: this.source, sourceAdoption: this.sourceAdoption, outflowRows: this.outflowRows, rainfall: this.rainfall, plain, parameters: parameterData.snapshot(this.parameters), gates: this.gates, pumps: this.pumps, presetSource: this.presetSource })
      },
      applySource(item) {
        this.sourceAdoption = PlainForecastData.clone(item)
        this.source = { mode: 'linked', independent: false, task: item.task, taskName: item.name, batch: item.batch, resultVersion: item.resultVersion, scenario: item.scenario, adoptionRef: item.adoptionRef, adoptionSignature: PlainForecastData.signature(item) }
        this.identity.startTime = item.start
        this.identity.durationHours = PlainForecastData.sourcePeriod(item)?.hours ?? null
        this.legacyDuration = false
        this.rainfall = item.rainfall ? PlainForecastData.clone(item.rainfall) : null
        this.plain = { ...this.plain, ...PlainForecastData.rainSummary(this.rainfall) }
        this.outflowRows = PlainForecastData.sourceRows(item)
        this.sourceError = PlainForecastData.sourceCoverageIssue(item)
        this.prefillNote = ''
        this.nameManual = false
        this.syncPlanName()
      },
      confirmSource() {
        const item = PlainForecastData.findSource(this.sourceForm)
        if (!item) { ArcoVue.Message.warning('请选择对应任务下的成功调度、成果版本及情景'); return }
        if (!this.sourcePreview || PlainForecastData.signature(this.sourcePreview) !== PlainForecastData.signature(item)) { this.sourcePreview = PlainForecastData.clone(item); return }
        if (this.sourcePreviewIssue) return
        if (this.linkedSource && PlainForecastData.signature(item) === PlainForecastData.signature(this.linkedSource)) {
          this.sourcePreview = null
          this.sourceModalVisible = false
          return
        }
        this.applySource(item)
        this.sourcePreview = null
        this.sourceModalVisible = false
        ArcoVue.Message.success('来源及计算入参已更新')
      },
      openRainLibrary() {
        if (this.rainLocked || this.localRainFixed) return
        this.loadRainLibrary(this.rainSourceOptions.some(option => option.value === this.rainfall?.kind) ? this.rainfall.kind : 'design')
        this.rainModalVisible = true
      },
      loadRainLibrary(type) {
        this.rainType = type
        this.rainRecords = []
        this.rainSelectedId = ''
        try { this.rainRecords = PlainForecastData.libraryRecords(type) }
        catch (error) { ArcoVue.Message.error(error.message) }
      },
      previewLibraryRain() {
        const candidate = this.rainCandidate
        if (!candidate?.rainfall || candidate.issues.length) return
        this.switchPreview = { kind: 'rain', rainfall: PlainForecastData.clone(candidate.rainfall) }
        this.rainModalVisible = false
      },
      requestWeatherRain() {
        if (this.rainLocked || this.localRainFixed) return
        if (!this.calculationRange) { ArcoVue.Message.warning('请先设置预报开始时间和预报时长'); return }
        const rainfall = PlainForecastData.weatherRain(this.calculationRange, this.rainfall?.kind === 'weather' ? this.rainfall.rows : [])
        if (!rainfall.rows.length) { ArcoVue.Message.warning('无法建立气象预报时轴，请核对计算时段'); return }
        if (this.rainfall && this.rainfall.kind !== 'weather') this.switchPreview = { kind: 'rain', rainfall }
        else { this.rainfall = rainfall; this.syncPlanName() }
      },
      requestManualRain() {
        if (this.rainLocked || this.localRainFixed || this.rainfall?.kind === 'manual') return
        if (!this.calculationRange) { ArcoVue.Message.warning('请先设置预报开始时间和预报时长'); return }
        const rainfall = PlainForecastData.manualRain(this.calculationRange)
        if (!rainfall.rows.length) { ArcoVue.Message.warning('无法建立逐时雨量时轴，请核对计算时段'); return }
        if (this.rainfall) this.switchPreview = { kind: 'rain', rainfall }
        else { this.rainfall = rainfall; this.syncPlanName() }
      },
      setRainInputMode(mode) {
        if (this.rainLocked || this.localRainFixed) return
        if (mode === this.rainInputMode && this.rainfall) return
        if (mode === 'weather') this.requestWeatherRain()
        else this.requestManualRain()
      },
      updateManualRain(record, value) {
        if (this.rainLocked || this.localRainFixed || this.rainfall?.kind !== 'manual') return
        record.rainfall = value ?? null
        this.rainfall.total = PlainForecastData.rainTotal(this.rainfall.rows)
        this.syncPlanName()
      },
      validateStep(step) {
        if (step === 1) {
          if (this.sourceError) { ArcoVue.Message.warning(this.sourceError); return false }
          if (this.storageError || !this.identity.name.trim() || !this.identity.startTime) { ArcoVue.Message.warning(this.storageError || '请填写方案名称与起报时间'); return false }
          if (!this.calculationRange) {ArcoVue.Message.warning('请填写有效的预报开始时间和预报时长');return false}
          if (!this.source.independent) {
            if (!this.linkedSource) {
              ArcoVue.Message.warning('请完成来源关联，或切换为独立发起')
              return false
            }
          }
          if (this.rainIssues.length) { ArcoVue.Message.warning(this.rainIssues[0]); return false }
          return true
        }
        if (step === 2) {
          if (!this.outflowRows.length || this.outflowMissingRows.length) {
            ArcoVue.Message.warning('逐库出库资料缺失：' + this.outflowMissingRows.map((r) => r.name).join('、') + '，必需来水不能缺失')
            return false
          }
          return true
        }
        const issues = { 3: this.parameterIssues.waterLevels, 4: this.parameterIssues.tideBoundaries,
          5: [...this.parameterIssues.gates, ...this.parameterIssues.pumps], 6: this.parameterIssues.districts }[step] || []
        if (issues.length) ArcoVue.Message.warning(issues[0])
        return !issues.length
      },
      selectStep(step) {
        this.step = step
        this.$refs.settingsBody?.scrollTo(0, 0)
      },
      next() {
        if (!this.validateStep(this.step)) return
        if (this.step < this.sections.length) this.selectStep(this.step + 1)
      },
      prev() {
        if (this.step > 1) this.selectStep(this.step - 1)
      },
      showLinkedProcess(record) {
        if (!this.linkedSource) return
        this.linkedProcess = PlainForecastData.clone({ ...record, batch: this.linkedSource.batch, version: this.linkedSource.resultVersion })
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
        this.gateForm = PlainForecastData.clone(record)
        if (record.holes.length && record.totalCount == null) this.gateForm.totalCount = record.holes.length
        this.gateModalVisible = true
      },
      setHoleCount(value) {
        if (!Number.isInteger(value) || value < 1 || value > 100) return
        const gate = this.gateForm
        gate.totalCount = value
        gate.holes = Array.from({ length: value }, (_, i) => gate.holes[i] ||
          { id: gate.key + '-hole-' + (i + 1), no: i + 1, max: null, opening: null })
      },
      openHoleCount(gate) { return gate.holes.filter(hole => Number(hole.opening) > 0).length },
      saveGate() {
        const form = this.gateForm
        if (!form) return
        const errors = parameterData.gateIssues([form])
        if (errors.length) { ArcoVue.Message.warning(errors[0]); return }
        const index = this.gates.findIndex((g) => g.key === form.key)
        if (index >= 0) this.gates.splice(index, 1, PlainForecastData.clone(form))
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
        const option = this.presetScenarioOptions.find((item) => item.value === this.scenarioRef)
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
        this.checkModalVisible = true
        if (!this.canSubmit) ArcoVue.Message.warning('提交前检查未通过：' + this.failedChecks.map((c) => c.label).join('、'))
      },
      confirmSubmit() {
        if (!this.canSubmit) return
        this.saveInputs(true)
      },
      saveInputs(submit) {
        if (this.sourceError) { ArcoVue.Message.warning(this.sourceError); return }
        if (this.storageError || !this.identity.name.trim() || !this.identity.startTime) { ArcoVue.Message.warning(this.storageError || '请填写方案名称与起报时间'); return }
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
          if(submit){this.lastSubmittedSignature=signature;this.lastBatchSnapshot=submitted?.snapshot||null}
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

        <div class="pf-workspace">
          <plain-forecast-map :start-time="identity.startTime" />
          <section class="pf-settings" aria-label="平原预报设置">
            <header class="pf-settings-header"><strong>预报参数</strong><a-tag size="small">{{ modeLabel }}</a-tag></header>
            <nav class="pf-step-nav" aria-label="参数设置分区">
              <button v-for="(label,index) in sections" :key="label" type="button" :aria-current="step===index+1?'step':null" @click="selectStep(index+1)">{{label}}</button>
            </nav>
            <div class="pf-settings-body" ref="settingsBody">
            <a-alert v-if="sourceUpdateAvailable" type="warning" :closable="false" class="pf-alert">来源当前资料已变化，本次采用副本保持不变。<a-link @click="openSourceModal">核对更新</a-link></a-alert>

          <div v-if="step === 1" class="pf-step-body">
            <h3 class="pf-section-title">计算工况</h3>
            <a-alert v-if="storageError" type="error" :closable="false" class="pf-alert">{{ storageError }}</a-alert>
            <div class="pf-switch-row">
              <a-radio-group :model-value="source.mode" aria-label="计算工况" @change="requestMode">
                <a-radio value="linked">关联水库预报调度</a-radio>
                <a-radio value="independent" :disabled="!!lastBatchSnapshot && !lastBatchSnapshot.source.independent">独立发起</a-radio>
              </a-radio-group>
            </div>
            <a-alert v-if="sourceError" type="warning" :closable="false" class="pf-alert">{{ sourceError }}</a-alert>
            <a-alert v-if="prefillNote" type="info" show-icon :closable="false" class="pf-alert">{{ prefillNote }}</a-alert>
            <a-descriptions v-if="!source.independent" :column="1" size="medium" class="pf-summary" :label-style="{ width: '120px' }">
              <a-descriptions-item label="水库任务">{{ selectedTaskLabel }}</a-descriptions-item>
              <a-descriptions-item label="执行调度">{{ selectedBatchLabel }}</a-descriptions-item>
              <a-descriptions-item label="成果版本">{{ selectedResultLabel }}</a-descriptions-item>
              <a-descriptions-item label="情景">{{ selectedScenarioLabel }}</a-descriptions-item>
              <a-descriptions-item v-if="linkedSource" label="采用依据">{{source.adoptionRef}} <a-tag color="orange" size="small">未审核</a-tag></a-descriptions-item>
            </a-descriptions>
            <a-alert v-else type="warning" show-icon :closable="false" class="pf-alert">未关联水库成果，请在下一步配置逐库出库分配。</a-alert>
            <div class="pf-inline-actions">
              <a-button v-if="!source.independent" type="primary" @click="openSourceModal">选择来源</a-button>
              <a-button v-if="!source.independent" @click="refreshSourceDirectory">刷新来源目录</a-button>
            </div>

            <h3 class="pf-section-title pf-sub-gap">基本设置</h3>
            <div class="pf-event-kind" role="tablist" aria-label="降雨场次类型">
              <button type="button" role="tab" :aria-selected="identity.eventKind==='typhoon'" :class="{ 'is-on': identity.eventKind==='typhoon' }" @click="setEventKind('typhoon')">台风</button>
              <button type="button" role="tab" :aria-selected="identity.eventKind==='event'" :class="{ 'is-on': identity.eventKind==='event' }" @click="setEventKind('event')">场次降雨</button>
            </div>
            <a-form :model="identity" layout="vertical" class="pf-basic-form">
              <a-form-item v-if="identity.eventKind==='typhoon'" label="台风名称" required>
                <div class="pf-inline-field">
                  <a-select :model-value="typhoonId" :options="typhoonOptions" allow-search placeholder="选择台风" @change="onTyphoonChange" />
                  <span class="pf-rain-metric">累计雨量：{{ cumulativeRainText }}</span>
                </div>
              </a-form-item>
              <a-form-item v-else label="场次降雨名称" required>
                <div class="pf-inline-field">
                  <a-select :model-value="eventRainId" :options="eventRainSelectOptions" allow-search placeholder="选择场次降雨" @change="onEventRainChange" />
                  <a-button @click="openNewEventRain">新降雨</a-button>
                </div>
              </a-form-item>
              <a-form-item label="方案名称" required><a-input :model-value="identity.name" placeholder="自动生成，可改" @update:model-value="value => { identity.name = value; onPlanNameInput() }" /></a-form-item>
              <a-form-item label="开始时间" required><a-date-picker v-model="identity.startTime" show-time format="YYYY-MM-DD HH:mm" :disabled="periodLocked" style="width:100%" /></a-form-item>
              <a-form-item label="预报时长" required>
                <a-select v-if="!periodLocked || durationOptions.some(item => item.value === identity.durationHours)" v-model="identity.durationHours" :options="durationOptions" :disabled="periodLocked" placeholder="选择预报时长" />
                <span v-else>{{ identity.durationHours == null ? '—' : identity.durationHours + ' 小时' }}</span>
              </a-form-item>
              <a-form-item label="计算结束时间"><span>{{calculationRange?calculationRange.end:'—'}}</span></a-form-item>
            </a-form>
            <a-alert v-if="legacyDuration" type="warning" :closable="false">旧稿未保存独立时长，当前按原起报至降雨结束解释；原调度快照保持不变。</a-alert>

            <h3 class="pf-section-title pf-sub-gap">降雨<a-tag v-if="rainLocked" color="arcoblue" size="small">来源锁定</a-tag></h3>
            <a-alert v-if="linkedSource && !rainLocked" type="info" :closable="false" class="pf-alert">上游为直接入流，平原降雨单独配置，逐库出库仍由所选调度锁定。</a-alert>
            <a-alert v-else-if="rainLocked" type="info" :closable="false" class="pf-alert">已随关联水库调度带入预报时长与降雨资料。</a-alert>
            <div v-if="!rainLocked && !localRainFixed" class="pf-switch-row">
              <a-radio-group :model-value="rainInputMode" aria-label="降雨来源" @change="setRainInputMode">
                <a-radio value="weather">气象预报</a-radio>
                <a-radio value="manual">人工填报</a-radio>
              </a-radio-group>
              <a-button size="small" @click="openRainLibrary">选择降雨资料</a-button>
            </div>
            <a-descriptions v-if="rainfall" :column="1" class="pf-summary" size="medium">
              <a-descriptions-item label="采用资料">{{ rainfall.name }}</a-descriptions-item>
              <a-descriptions-item v-if="rainLocked" label="采用依据">{{ source.adoptionRef }}</a-descriptions-item>
              <a-descriptions-item v-else-if="rainfall.source?.code || rainfall.source?.ref" label="资料编号">{{ rainfall.source.code || rainfall.source.ref }}</a-descriptions-item>
              <a-descriptions-item label="降雨时段">{{ display(rainfall.start) }} — {{ display(rainfall.end) }}</a-descriptions-item>
              <a-descriptions-item label="空间范围">{{ rainfall.region }}</a-descriptions-item>
              <a-descriptions-item label="累计面雨量（mm）">{{ display(rainfall.total) }}</a-descriptions-item>
            </a-descriptions>
            <a-alert v-if="rainIssues.length" type="warning" :closable="false" class="pf-alert">{{ rainIssues.join('；') }}</a-alert>
            <rain-point-table v-if="rainfall?.rows.length" :rows="rainfall.rows" :editable="rainfall.kind==='manual' && !rainLocked && !localRainFixed" @edit="updateManualRain" />
          </div>

          <div v-else-if="step === 2" class="pf-step-body">
            <h3 class="pf-section-title">逐库出库{{ source.independent ? '分配' : '过程' }}<a-tag v-if="!source.independent" color="arcoblue" size="small">来源锁定</a-tag></h3>
            <a-empty v-if="!outflowRows.length" description="请先选择水库预报调度" />
            <article v-for="record in outflowRows" :key="record.key" class="pf-parameter-row">
              <div><strong>{{record.name}}</strong><a-tag v-if="outflowMissingRows.includes(record)" size="small" color="orange">待补充</a-tag></div>
              <p v-if="source.independent">{{record.mode==='series'?'人工过程 · '+record.points.length+' 点':display(record.override)+' m³/s · 恒定'}}<small v-if="record.evidence">{{record.evidence}}</small></p>
              <p v-else>{{record.hydrograph?hydrographLabel(record.hydrograph):'未提供出库过程'}}</p>
              <a-button v-if="source.independent" size="small" @click="openOutflowModal(record)">编辑</a-button>
              <a-button v-else-if="record.hydrograph" size="small" @click="showLinkedProcess(record)">查看过程</a-button>
            </article>
            <div class="pf-hint">
              <icon-info-circle /> {{ source.independent ? '人工分配值按本次预报时段采用，保留来源说明。' : '出库过程固定引用所选成果；如需改变，请返回来源步骤选择新成果。' }}
            </div>
          </div>

          <plain-parameter-editor v-else-if="step === 3" key="water" v-model="parameters" section="water" :range="calculationRange" :read-only="waterIsFixed" />
          <plain-parameter-editor v-else-if="step === 4" key="tide" v-model="parameters" section="tide" :range="calculationRange" />
          <div v-else-if="step === 5" class="pf-step-body">
            <h3 class="pf-section-title">重点闸泵</h3>
            <div class="pf-switch-row">
              <span class="pf-switch-label">联合调度场景</span>
              <a-select v-model="scenarioRef" :options="presetScenarioOptions" placeholder="可选，选择场景后带入全部闸泵调度参数" allow-clear style="width: 320px; max-width: 100%" />
              <a-button type="outline" :disabled="!scenarioRef" @click="applyScenario">带入场景参数</a-button>
            </div>
            <h4 class="pf-sub-title">水闸</h4>
            <article v-for="gate in gates" :key="gate.key" class="pf-parameter-row">
              <div><strong>{{gate.name}}</strong><a-tag size="small">{{ gate.state==='open'?'开':gate.state==='closed'?'关':'未确认' }}</a-tag></div>
              <p>{{gate.holes.length ? '开启 ' + openHoleCount(gate) + ' / ' + gate.holes.length + ' 孔' : '未设置孔数及开度'}}</p>
              <a-select v-if="presetSchemeOptions('sluice',gate.name).length" v-model="presetSource.gate[gate.key]" :options="presetSchemeOptions('sluice',gate.name)" placeholder="复用预设" allow-clear size="small" @change="applyGateScheme(gate)" />
              <a-button size="small" :aria-label="gate.name+' 编辑闸孔'" @click="openGateModal(gate)">编辑闸孔</a-button>
            </article>
            <h4 class="pf-sub-title pf-sub-gap">泵站</h4>
            <article v-for="pump in pumps" :key="pump.key" class="pf-parameter-row">
              <div><strong>{{pump.station}}</strong><small v-if="pump.unitName">{{pump.unitName}}</small></div>
              <a-radio-group v-if="'state' in pump" v-model="pump.state" :aria-label="pump.station+' 启闭'" size="small">
                <a-radio value="open">开</a-radio><a-radio value="closed">关</a-radio>
              </a-radio-group>
              <a-input-number v-model="pump.flow" :aria-label="pump.station+' 排水流量'" :min="0" :precision="3" size="small" placeholder="排水流量"><template #suffix>m³/s</template></a-input-number>
              <a-select v-if="isPumpFirst(pump) && presetSchemeOptions('pump',pump.station).length" v-model="presetSource.pump[pump.station]" :options="presetSchemeOptions('pump',pump.station)" placeholder="复用预设" allow-clear size="small" @change="applyPumpScheme(pump)" />
            </article>
          </div>
          <plain-parameter-editor v-else key="districts" v-model="parameters" section="districts" :range="calculationRange" />
          </div>
          <div class="pf-actions">
            <a-button v-if="step > 1" @click="prev">上一步</a-button>
            <a-button v-if="step < sections.length" type="primary" @click="next">下一步</a-button>
            <a-button v-else type="primary" :loading="submitting" @click="onSubmit">提交计算</a-button>
            <a-button :disabled="!!storageError" @click="saveInputs(false)">保存草稿</a-button>
          </div>
          </section>
        </div>

        <a-modal v-model:visible="sourceModalVisible" class="pf-source-modal" :title="sourcePreview ? '核对来源变更' : '选择水库成功成果'" width="min(760px, calc(100vw - 32px))" @cancel="sourceModalVisible = false">
          <a-form layout="vertical">
            <a-form-item label="来源水库任务" required>
              <a-select v-model="sourceForm.task" :options="taskOptions" placeholder="请选择水库任务" allow-clear allow-search @change="resetSourceBatch" />
            </a-form-item>
            <a-form-item label="执行调度" required>
              <a-select v-model="sourceForm.batch" :options="batchOptions" placeholder="请选择计算成功调度" allow-clear allow-search @change="onSourceBatchChange" />
            </a-form-item>
            <a-form-item label="成果版本" required>
              <a-select v-model="sourceForm.resultVersion" :options="resultOptions" placeholder="请选择成果版本" allow-clear @change="onSourceVersionChange" />
            </a-form-item>
            <a-form-item label="情景" required>
              <a-select v-model="sourceForm.scenario" :options="scenarioOptions" placeholder="请选择情景" allow-clear @change="sourcePreview = null" />
            </a-form-item>
          </a-form>
          <a-alert v-if="sourcePreviewIssue" type="warning" :closable="false" class="pf-alert">{{ sourcePreviewIssue }}</a-alert>
          <a-alert v-else-if="sourcePreview?.rainfallPolicy==='separate'" type="info" :closable="false" class="pf-alert">上游未采用降雨，采用后须单独配置平原降雨。</a-alert>
          <replacement-diff v-if="sourcePreview" :rows="sourcePreviewRows" />
          <template #footer>
            <a-button @click="sourceModalVisible = false">取消</a-button>
            <a-button type="primary" :disabled="!sourceForm.scenario || !!sourcePreviewIssue" @click="confirmSource">{{ sourcePreview ? '确认更新入参' : '预览带入内容' }}</a-button>
          </template>
        </a-modal>

        <a-modal v-model:visible="rainModalVisible" class="pf-source-modal" title="选择降雨资料" width="min(760px, calc(100vw - 32px))">
          <a-form layout="vertical">
            <a-form-item label="资料类型"><a-select :model-value="rainType" :options="rainSourceOptions" @change="loadRainLibrary" /></a-form-item>
            <a-form-item label="降雨资料"><a-select v-model="rainSelectedId" :options="rainLibraryOptions" placeholder="请选择资料" allow-clear allow-search /></a-form-item>
          </a-form>
          <a-alert v-if="rainCandidate?.issues.length" type="warning" :closable="false" class="pf-alert">{{rainCandidate.issues.join('；')}}</a-alert>
          <template v-if="rainCandidate?.rainfall">
            <div class="pf-process-range">{{rainCandidate.rainfall.region}} · {{rainCandidate.rainfall.start}} — {{rainCandidate.rainfall.end}} · 累计 {{display(rainCandidate.rainfall.total)}} mm</div>
            <div v-if="rainCandidate.rainfall.timeMapping.type==='shift'" class="pf-process-range">原资料从 {{rainCandidate.rainfall.timeMapping.originalStart}} 起，过程值不变，时轴对齐本次起报。</div>
            <rain-point-table :rows="rainCandidate.rainfall.rows" />
          </template>
          <template #footer>
            <a-button @click="rainModalVisible=false">取消</a-button>
            <a-button type="primary" :disabled="!rainCandidate?.rainfall || !!rainCandidate.issues.length" @click="previewLibraryRain">预览采用</a-button>
          </template>
        </a-modal>

        <a-modal :visible="!!switchPreview" class="pf-source-modal" :title="switchPreview?.kind==='independent'?'核对工况变更':'核对降雨变更'" width="min(760px, calc(100vw - 32px))" @cancel="switchPreview=null">
          <replacement-diff v-if="switchPreview" :rows="switchPreviewRows" />
          <template #footer>
            <a-button @click="switchPreview=null">取消</a-button>
            <a-button type="primary" @click="applySwitch">确认替换</a-button>
          </template>
        </a-modal>

        <a-drawer v-if="linkedProcess" :visible="true" title="采用副本中的出库过程" width="min(660px,100vw)" :footer="false" @cancel="linkedProcess=null">
          <a-descriptions :column="1" class="pf-process-summary"><a-descriptions-item label="水库">{{linkedProcess.name}}</a-descriptions-item><a-descriptions-item label="来源调度">{{linkedProcess.batch}} / {{linkedProcess.version}}</a-descriptions-item><a-descriptions-item label="时段">{{linkedProcess.start}} — {{linkedProcess.end}}</a-descriptions-item></a-descriptions>
          <a-table v-if="linkedProcess.points?.length" :columns="[{title:'时间',dataIndex:'time',width:190},{title:'出库流量（m³/s）',dataIndex:'value',width:190}]" :data="linkedProcess.points" :pagination="{pageSize:10}" :bordered="false" row-key="time" :scroll="{x:380}" />
          <a-empty v-else description="当前采用副本未保存出库过程" />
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
          <a-form v-if="gateForm" layout="vertical" class="pf-form-grid">
            <a-form-item v-if="'state' in gateForm" label="采用启闭状态" required>
              <a-radio-group v-model="gateForm.state" aria-label="采用启闭状态"><a-radio value="open">开</a-radio><a-radio value="closed">关</a-radio></a-radio-group>
            </a-form-item>
            <a-form-item label="闸孔总数" required><a-input-number :model-value="gateForm.totalCount" :min="1" :max="100" :precision="0" aria-label="闸孔总数" @change="setHoleCount" /></a-form-item>
          </a-form>
          <a-table
            v-if="gateForm?.holes.length"
            :columns="[
              { title: '稳定孔标识', dataIndex: 'id', minWidth: 150 },
              { title: '孔号', dataIndex: 'no', width: 80 },
              { title: '最大开度（m）', dataIndex: 'max', width: 120 },
              { title: '开度（m）', dataIndex: 'opening', width: 150, slotName: 'opening' },
            ]"
            :data="gateForm.holes"
            :pagination="gateForm.holes.length>8?{pageSize:8}:false"
            :bordered="false"
            :scroll="{x:500}"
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

        <a-modal v-model:visible="eventModalVisible" title="新降雨" width="min(480px, calc(100vw - 32px))" @cancel="eventModalVisible=false">
          <a-form layout="vertical"><a-form-item label="场次降雨名称" required><a-input v-model="eventFormName" placeholder="如 202632查帕卡" allow-clear /></a-form-item></a-form>
          <template #footer>
            <a-button @click="eventModalVisible=false">取消</a-button>
            <a-button type="primary" @click="saveNewEventRain">确定</a-button>
          </template>
        </a-modal>

        <a-modal v-model:visible="checkModalVisible" title="提交确认" width="min(640px, calc(100vw - 32px))" :footer="false">
          <a-descriptions :column="1" size="medium" class="pf-summary" :label-style="{ width: '120px' }">
            <a-descriptions-item label="方案名称">{{ identity.name || '—' }}</a-descriptions-item>
            <a-descriptions-item label="计算工况">{{ modeLabel }}</a-descriptions-item>
            <a-descriptions-item label="开始时间">{{ identity.startTime || '—' }}</a-descriptions-item>
            <a-descriptions-item label="预报时长">{{ identity.durationHours == null ? '—' : identity.durationHours + ' 小时' }}</a-descriptions-item>
            <a-descriptions-item label="来源调度">{{ source.independent ? '—' : (source.batch || '—') }}</a-descriptions-item>
            <a-descriptions-item label="成果版本">{{ source.independent ? '—' : (source.resultVersion || '—') }}</a-descriptions-item>
            <a-descriptions-item label="情景">{{ source.independent ? '—' : selectedScenarioLabel }}</a-descriptions-item>
            <a-descriptions-item label="逐库出库">{{ outflowRows.length }} 座；待补充 {{ outflowMissingRows.length }} 座</a-descriptions-item>
            <a-descriptions-item label="降雨">{{ rainfall?.total == null ? '—' : rainfall.name + ' · ' + rainfall.total + ' mm' }}</a-descriptions-item>
          </a-descriptions>
          <a-alert :type="!canSubmit || warningChecks.length ? 'warning' : 'success'" show-icon :closable="false" class="pf-alert">
            <template v-if="canSubmit">{{warningChecks.length ? '入参可提交，仍需核对：' + warningChecks.map(check => check.detail).join('；') : '本地入参检查通过，确认后提交计算。'}}</template>
            <template v-else>未通过项：{{ failedChecks.map(c => c.label).join('、') }}，补齐后方可提交。</template>
          </a-alert>
          <div class="pf-check-list">
            <div v-for="item in checks" :key="item.label" class="pf-check-item">
              <div class="pf-check-head">
                <span class="pf-check-label">{{ item.label }}</span>
                <a-tag :color="checkTagColor(item.status)" size="small">{{ checkTagText(item.status) }}</a-tag>
              </div>
              <div class="pf-check-detail">{{ item.detail }}</div>
              <a-link v-if="item.step && item.status==='fail'" @click="checkModalVisible=false; selectStep(item.step)">返回设置</a-link>
            </div>
          </div>
          <div class="pf-inline-actions">
            <a-button type="primary" :disabled="!canSubmit" :loading="submitting" @click="confirmSubmit">确认提交</a-button>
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
