;(function () {
  const driverMap = {
    manual: { label: '人工', color: 'arcoblue' },
    auto: { label: '自动', color: 'purple' },
  }
  // 任务状态不单独存储，按下属调度汇总（ForecastContext.taskProgress）；筛选沿用汇总后的状态
  const taskStatusOptions = [
    { label: '草稿', value: 'draft' },
    { label: '计算中', value: 'running' },
    { label: '已完成', value: 'done' },
    { label: '失败', value: 'failed' },
  ]
  const batchStatusMap = {
    prepared: { label: '已提交', color: 'orange' },
    running: { label: '计算中', color: 'arcoblue' },
    success: { label: '计算成功', color: 'green' },
    failed: { label: '失败', color: 'red' },
  }
  // 参数确认在发起页提交时完成，调度不再单列参数填充与确认状态

  // 原型示意数据：任务固定条件与调度归属，调度随任务展开、不作为独立任务
  const SEED_TASKS = [
    {
      key: 'RT1',
      no: 'FB20261108001',
      name: '四库联合 72h 洪水预报（来洪段）',
      driver: 'auto',
      event: '2026-11 第 3 场',
      stage: '来洪',
      startTime: '2026-11-08 08:00',
      status: 'done',
      batches: [
        {
          taskKey: 'RT1',
          id: 'RB20261108001-01',
          schemeVersion: '联合方案 v2.3',
          submitter: '王立群',
          submitTime: '2026-11-08 09:12',
          calcStatus: 'success',
        },
        {
          taskKey: 'RT1',
          id: 'RB20261108001-02',
          schemeVersion: '联合方案 v2.3',
          submitter: '王立群',
          submitTime: '2026-11-08 09:40',
          calcStatus: 'running',
        },
        {
          taskKey: 'RT1',
          id: 'RB20261108001-03',
          schemeVersion: '联合方案 v2.3',
          submitter: '李晓东',
          submitTime: '2026-11-08 10:05',
          calcStatus: 'failed',
        },
      ],
    },
    {
      key: 'RT2',
      no: 'FB20261107002',
      name: '四明湖前期预泄预报',
      driver: 'manual',
      event: '2026-11 第 3 场',
      stage: '前期预泄',
      startTime: '2026-11-07 20:00',
      status: 'done',
      batches: [
        {
          taskKey: 'RT2',
          id: 'RB20261107002-01',
          schemeVersion: '联合方案 v2.2',
          submitter: '王立群',
          submitTime: '2026-11-07 20:18',
          calcStatus: 'success',
        },
      ],
    },
    {
      key: 'RT3',
      no: 'FB20261108003',
      name: '牟山湖入流复核预报',
      driver: 'auto',
      event: '2026-11 第 3 场',
      stage: '来洪',
      startTime: '2026-11-08 14:00',
      status: 'running',
      batches: [
        {
          taskKey: 'RT3',
          id: 'RB20261108003-01',
          schemeVersion: '联合方案 v2.3',
          submitter: '系统自动',
          submitTime: '2026-11-08 14:06',
          calcStatus: 'running',
        },
      ],
    },
    {
      key: 'RT4',
      no: 'FB20261106004',
      name: '双溪口退水段预报',
      driver: 'manual',
      event: '2026-11 第 2 场',
      stage: '退水',
      startTime: '2026-11-06 09:30',
      status: 'failed',
      batches: [
        {
          taskKey: 'RT4',
          id: 'RB20261106004-01',
          schemeVersion: '联合方案 v2.2',
          submitter: '李晓东',
          submitTime: '2026-11-06 09:36',
          calcStatus: 'failed',
        },
      ],
    },
    {
      key: 'RT5',
      no: 'FB20261105005',
      name: '四库联合设计暴雨情景（50 年一遇）',
      driver: 'manual',
      event: '2026-10 第 6 场',
      stage: '来洪',
      startTime: '2026-11-05 16:00',
      status: 'done',
      batches: [
        {
          taskKey: 'RT5',
          id: 'RB20261105005-01',
          schemeVersion: '联合方案 v2.1',
          submitter: '王立群',
          submitTime: '2026-11-05 16:22',
          calcStatus: 'success',
        },
        {
          taskKey: 'RT5',
          id: 'RB20261105005-02',
          schemeVersion: '联合方案 v2.2',
          submitter: '王立群',
          submitTime: '2026-11-05 17:10',
          calcStatus: 'success',
        },
      ],
    },
    {
      key: 'RT6',
      no: 'FB20261108006',
      name: '四库联合预报草稿（待补参数）',
      driver: 'manual',
      event: '2026-11 第 3 场',
      stage: '来洪',
      startTime: '2026-11-08 16:00',
      status: 'draft',
      batches: [],
    },
  ]

  function emptyForm() {
    return { keyword: '', stage: '', status: '', range: [] }
  }

  // 本地原型仅保存配置，不代表已接入气象推送或模型自动运行。
  const AUTO_SETTINGS_KEY = 'yy-flood-auto-settings-v1'
  function savedAutoSettings() {
    try {
      const saved = JSON.parse(localStorage.getItem(AUTO_SETTINGS_KEY))
      if (saved && typeof saved.enabled === 'boolean') {
        return { enabled: saved.enabled, intervalHours: Number(saved.intervalHours) > 0 ? Number(saved.intervalHours) : 1 }
      }
    } catch (_) { /* 首次访问或存储不可用时关闭自动预报。 */ }
    return { enabled: false, intervalHours: 1 }
  }

  const ForecastTasksPage = {
    name: 'ForecastTasksPage',
    data() {
      return {
        driverMap,
        sourceTasks: {},
        batchStatusMap,
        eventOptions: [],
        stageOptions: [
          { label: '前期预泄', value: '前期预泄' },
          { label: '来洪', value: '来洪' },
          { label: '退水', value: '退水' },
        ],
        statusOptions: taskStatusOptions,
        form: emptyForm(),
        taskList: SEED_TASKS.map((r) => ({ ...r })),
        autoForecast: savedAutoSettings().enabled,
        autoIntervalHours: savedAutoSettings().intervalHours,
        autoDraft: { enabled: false, intervalHours: 1 },
        autoModalVisible: false,
        deleteModalVisible: false,
        deleteTarget: null,
        batchDeleteVisible: false,
        batchDeleteTarget: null,
        plainModalVisible: false,
        plainForm: { taskKey: '', resultVersion: '', scenario: '', batchId: '' },
        previewColumns: [
          { title: '水库', dataIndex: 'name', width: 150 },
          { title: '出库方式', dataIndex: 'mode', width: 110 },
          { title: '起调水位', dataIndex: 'level', width: 110 },
          { title: '峰值出库（m³/s）', dataIndex: 'peak', width: 150 },
          { title: '已提供采样点', dataIndex: 'pointsCount', width: 110 },
          { title: '数据状态', dataIndex: 'state', width: 100 },
        ],
        expandedRowKeys: [],
        loading: false,
        data: [],
        pagination: { current: 1, pageSize: 10, total: 0 },
        columns: [
          { title: '预报任务', dataIndex: 'name', minWidth: 260, slotName: 'taskName' },
          { title: '发起方式', dataIndex: 'driver', width: 100, slotName: 'driver' },
          { title: '计算时段', dataIndex: 'startTime', width: 190, slotName: 'calculationRange' },
          { title: '状态', dataIndex: 'status', width: 140, slotName: 'status' },
          { title: '计算阶段', dataIndex: 'stage', width: 160, slotName: 'calcStage' },
          { title: '操作', dataIndex: 'operations', width: 240, fixed: 'right', slotName: 'taskOps' },
        ],
        batchColumns: [
          { title: '调度号', dataIndex: 'id', width: 180 },
          { title: '提交人', dataIndex: 'submitter', width: 100 },
          { title: '提交时间', dataIndex: 'submitTime', width: 170 },
          { title: '计算状态', dataIndex: 'calcStatus', width: 110, slotName: 'calcStatus' },
          { title: '操作', dataIndex: 'operations', width: 240, fixed: 'right', slotName: 'batchOps' },
        ],
      }
    },
    computed: {
      autoWidth() {
        return 'min(560px, calc(100vw - 32px))'
      },
      plainWidth() {
        return 'min(780px, calc(100vw - 32px))'
      },
      plainTask() {
        return this.taskList.find((r) => r.key === this.plainForm.taskKey) || null
      },
      plainBatchOptions() {
        if (!this.plainTask) return []
        return this.plainTask.batches
          .filter((b) => b.calcStatus === 'success')
          .map((b) => ({ label: b.id + ' · ' + b.schemeVersion, value: b.id }))
      },
      transferSource() { return PlainForecastData.findSource({ task: this.plainForm.taskKey, batch: this.plainForm.batchId, resultVersion: this.plainForm.resultVersion, scenario: this.plainForm.scenario }) },
      resultVersionOptions() { return [...new Set(PlainForecastData.catalog.filter(item => item.task === this.plainForm.taskKey && item.batch === this.plainForm.batchId).map(item => item.resultVersion))].map(value => ({ label: '成果 ' + value, value })) },
      scenarioOptions() { return PlainForecastData.catalog.filter(item => item.task === this.plainForm.taskKey && item.batch === this.plainForm.batchId && item.resultVersion === this.plainForm.resultVersion).map(item => ({ label: item.scenarioLabel, value: item.scenario })) },
      previewRows() {
        return this.transferSource ? this.transferSource.memberRecords.map(member => ({ name: member.name, mode: member.mode, level: member.initial, peak: member.peak === null ? '—' : member.peak, pointsCount: member.pointsCount === null ? '—' : member.pointsCount, state: member.pointsCount ? '已提供过程' : '过程待加载' })) : []
      },
    },
    mounted() {
      this.loadCreatedTasks()
      this.syncParameters()
      this.fetchData(1, this.pagination.pageSize)
    },
    methods: {
      calculationEnd(task) {
        const source = this.sourceTasks[task.key]
        const bounds = String(source && source.timeRange || task.timeRange || '').match(/\d{4}-\d{2}-\d{2} \d{2}:\d{2}/g) || []
        return bounds[1] || ''
      },
      inputSource(task) {
        const source = this.sourceTasks[task.key]
        if (!source) return '未提供'
        if (source.demoCheck) return source.driver
        const latest = source.dispatches.slice(-1)[0]
        const snapshot = latest && latest.fullSnapshot || source.draft
        if (!snapshot) return '历史资料'
        if (snapshot.inputMode === 'DIRECT_INFLOW') return '直接入流'
        return ({forecast:'天气预报',manual:'人工填报',design:'设计暴雨',historical:'历史暴雨'})[snapshot.rainfall && snapshot.rainfall.source] || '降雨驱动'
      },
      defaultSubmitter() {
        return (window.Auth && Auth.getUserInfo && Auth.getUserInfo().name) || '王立群'
      },
      // 计算阶段：有分段调度时把各阶段名称一并展示，否则显示任务级阶段。
      calcStages(task) {
        const pickSegments = (list) => (list || []).find((item) => Array.isArray(item.segments) && item.segments.length)
        const segmented = pickSegments(task.batches) || pickSegments(task.dispatches) || pickSegments(this.sourceTasks[task.key] && this.sourceTasks[task.key].dispatches)
        if (segmented) {
          return segmented.segments.map((item) => item.label).filter(Boolean).join('、') || '—'
        }
        const source = this.sourceTasks[task.key]
        const latest = source && source.dispatches && source.dispatches.slice(-1)[0]
        const snapshot = latest && latest.fullSnapshot || source && source.draft
        if (snapshot && snapshot.stage && window.ReservoirTaskStore) {
          const parts = ReservoirTaskStore.periods(snapshot.stage)
          if (parts.length > 1) return parts.map((item) => item.label).join('、')
        }
        return task.stage || '—'
      },
      loadCreatedTasks() {
        try {
          this.sourceTasks = ForecastContext.waterTasks()
          const submitter = this.defaultSubmitter()
          const saved = ReservoirTaskStore.read().map(task => ({
            ...task,
            driver: 'manual',
            stage: ({ '洪水前期': '前期预泄', '洪水期': '来洪', '洪水后期': '退水' })[task.stage] || task.stage,
            batches: task.dispatches.map((dispatch) => ({
              taskKey: task.key,
              id: dispatch.id,
              schemeVersion: dispatch.schemeVersion,
              submitter: dispatch.submitter || submitter,
              submitTime: dispatch.submitTime,
              calcStatus: dispatch.status,
            })),
          }))
          const stages = { '洪水前期': '前期预泄', '洪水期': '来洪', '洪水后期': '退水' }
          const demo = ReservoirDispatchCheck.tasks.map(task => ({
            ...task, stage: stages[task.stage], event: '预报校核', driver: 'manual',
            batches: task.dispatches.map(dispatch => ({
              ...dispatch,
              taskKey: task.key,
              calcStatus: dispatch.status,
              submitter: dispatch.submitter || submitter,
            })),
          }))
          this.taskList = saved.concat(demo, SEED_TASKS.filter(seed=>!saved.some(task=>task.key===seed.key)).map(task=>({...task,batches:task.batches.map(batch=>({...batch}))})))
          this.eventOptions = []
          const selected = new URLSearchParams(location.search).get('task')
          if (selected && saved.some(task=>task.key===selected)) this.expandedRowKeys=[selected]
        } catch(error) { ArcoVue.Message.error(error.message) }
      },
      editCreatedTask(task) { location.href='./forecast-create.html?waterTask='+encodeURIComponent(task.key) },
      syncParameters() {
        try {
          const tasks = ForecastContext.waterTasks()
          this.taskList.forEach(task => task.batches.forEach(batch => {
            const d = tasks[task.key] && tasks[task.key].dispatches.find(d => d.id === batch.id)
            if (d && d.status === 'prepared') batch.calcStatus = d.status
          }))
        } catch (error) { ArcoVue.Message.error(error.message) }
      },
      taskProgress(task) { return ForecastContext.taskProgress(task) },
      // 状态按下属调度汇总：已完成数/总数；已成功调度的成果保留，不因未完成项被覆盖。
      statusLabel(task) {
        return this.taskProgress(task).label
      },
      filterRows() {
        const f = this.form
        return this.taskList.filter((r) => {
          if (f.keyword && !(r.name + ' ' + r.no).toLowerCase().includes(f.keyword.trim().toLowerCase())) return false
          if (f.stage && r.stage !== f.stage) return false
          if (f.status && this.taskProgress(r).key !== f.status) return false
          if (Array.isArray(f.range) && f.range.length === 2 && f.range[0] && f.range[1]) {
            const day = r.startTime.slice(0, 10)
            if (day < f.range[0] || day > f.range[1]) return false
          }
          return true
        })
      },
      fetchData(page, pageSize) {
        this.loading = true
        setTimeout(() => {
          const list = this.filterRows()
          const size = pageSize || this.pagination.pageSize
          const start = (page - 1) * size
          this.data = list.slice(start, start + size)
          this.pagination = { current: page, pageSize: size, total: list.length }
          this.loading = false
        }, 180)
      },
      onSearch() {
        this.expandedRowKeys = []
        this.fetchData(1, this.pagination.pageSize)
      },
      onReset() {
        this.form = emptyForm()
        this.expandedRowKeys = []
        this.fetchData(1, this.pagination.pageSize)
      },
      onPageChange(page) {
        this.fetchData(page, this.pagination.pageSize)
      },
      onPageSizeChange(pageSize) {
        this.fetchData(1, pageSize)
      },
      onRefreshTable() {
        this.loadCreatedTasks()
        this.syncParameters()
        this.fetchData(this.pagination.current, this.pagination.pageSize)
        ArcoVue.Message.success('已刷新')
      },
      onRowClick(record, ev) {
        // 展开图标由表格自身处理，避免与整行点击重复切换
        if (ev && ev.target && ev.target.closest && ev.target.closest('.arco-table-expand-btn')) return
        const key = record.key
        if (this.expandedRowKeys.includes(key)) {
          this.expandedRowKeys = this.expandedRowKeys.filter((k) => k !== key)
        } else {
          this.expandedRowKeys = this.expandedRowKeys.concat(key)
        }
      },
      onExpandedChange(keys) {
        this.expandedRowKeys = keys || []
      },
      openAutoModal() {
        this.autoDraft = { enabled: this.autoForecast, intervalHours: this.autoIntervalHours }
        this.autoModalVisible = true
      },
      saveAutoSetting() {
        const intervalHours = Number(this.autoDraft.intervalHours)
        if (!Number.isFinite(intervalHours) || intervalHours <= 0) {
          ArcoVue.Message.warning('请填写大于 0 的重算间隔')
          return
        }
        try {
          localStorage.setItem(AUTO_SETTINGS_KEY, JSON.stringify({ enabled: this.autoDraft.enabled, intervalHours }))
        } catch (_) {
          ArcoVue.Message.error('设置未保存，请检查浏览器存储后重试')
          return
        }
        this.autoForecast = this.autoDraft.enabled
        this.autoIntervalHours = intervalHours
        this.autoModalVisible = false
        ArcoVue.Message.success('设置已保存')
      },
      goCreate() {
        window.location.href = './forecast-create.html'
      },
      goDetail(task) {
        window.location.href = './reservoir-forecast-task-detail.html?task=' + encodeURIComponent(task.key)
      },
      plainSourceRecords() {
        if (!window.PlainForecastData) return []
        const read = typeof window.PlainForecastData.read === 'function' ? window.PlainForecastData.read() : []
        const seeds = window.PlainForecastData.seedTasks || []
        return read.concat(seeds)
      },
      // 平原来源可能记录任务键、任务编号或名称，三者都视为同一水库任务。
      sourceMatchesTask(source, task) {
        return !!source && [task.key, task.no, task.name].indexOf(source.task) !== -1
      },
      plainReferencesTask(task) {
        if (!task) return false
        return this.plainSourceRecords().some((item) => this.sourceMatchesTask(item && item.source, task))
      },
      plainReferencesBatch(task, batch) {
        if (!task || !batch) return false
        return this.plainSourceRecords().some((item) => item && item.source && item.source.batch === batch.id && this.sourceMatchesTask(item.source, task))
      },
      openBatchDelete(task, batch) {
        if (this.plainReferencesBatch(task, batch)) {
          ArcoVue.Message.warning('该调度批次已被平原预报引用，不可删除。')
          return
        }
        this.batchDeleteTarget = { task, batch }
        this.batchDeleteVisible = true
      },
      confirmBatchDelete() {
        if (!this.batchDeleteTarget) return
        const target = this.batchDeleteTarget
        if (this.plainReferencesBatch(target.task, target.batch)) {
          this.batchDeleteVisible = false
          ArcoVue.Message.warning('复核发现该调度批次已被平原预报引用，不可删除。')
          return
        }
        try {
          const saved = window.ReservoirTaskStore ? ReservoirTaskStore.read() : []
          if (saved.some((item) => item.key === target.task.key)) ReservoirTaskStore.removeDispatch(target.task.key, target.batch.id)
        } catch (error) {
          ArcoVue.Message.error(error.message)
          return
        }
        target.task.batches = target.task.batches.filter((item) => item.id !== target.batch.id)
        this.batchDeleteVisible = false
        this.batchDeleteTarget = null
        this.fetchData(this.pagination.current, this.pagination.pageSize)
        ArcoVue.Message.success('调度 ' + target.batch.id + ' 已删除（原型示意）')
      },
      openDelete(task) {
        if (this.plainReferencesTask(task)) {
          ArcoVue.Message.warning('该任务的调度批次已被平原预报引用，不可删除。')
          return
        }
        if (task.status !== 'draft' || (task.batches && task.batches.length)) {
          ArcoVue.Message.warning('该任务已提交调度或存在关联记录，暂不允许删除；已提交任务的删除范围待业务确认。')
          return
        }
        this.deleteTarget = task
        this.deleteModalVisible = true
      },
      confirmDelete() {
        if (!this.deleteTarget) return
        const target = this.deleteTarget
        if (this.plainReferencesTask(target)) {
          this.deleteModalVisible = false
          ArcoVue.Message.warning('复核发现该任务调度批次已被平原预报引用，不可删除。')
          return
        }
        if (target.status !== 'draft' || (target.batches && target.batches.length)) {
          this.deleteModalVisible = false
          ArcoVue.Message.warning('删除前复核未通过：任务状态或引用关系已变化。')
          return
        }
        if (target.draft) {
          try { ReservoirTaskStore.removeDraft(target.key) } catch(error) { ArcoVue.Message.error(error.message); return }
        }
        this.taskList = this.taskList.filter((r) => r.key !== target.key)
        this.deleteModalVisible = false
        this.deleteTarget = null
        this.expandedRowKeys = []
        this.fetchData(1, this.pagination.pageSize)
        ArcoVue.Message.success('任务 ' + target.no + ' 已删除（原型示意）')
      },
      goResults(batch) {
        window.location.href = './reservoir-forecast-task-detail.html?task=' + encodeURIComponent(batch.taskKey) + '&dispatch=' + encodeURIComponent(batch.id)
      },
      openPlainModal(batch) {
        this.plainForm = {
          taskKey: batch.taskKey,
          batchId: batch.id,
          resultVersion: '',
          scenario: '',
        }
        this.onTransferBatchChange()
        this.plainModalVisible = true
      },
      onTransferBatchChange() {
        this.plainForm.resultVersion = this.resultVersionOptions.length === 1 ? this.resultVersionOptions[0].value : ''
        this.onTransferVersionChange()
      },
      onTransferVersionChange() {
        this.plainForm.scenario = this.scenarioOptions.length === 1 ? this.scenarioOptions[0].value : ''
      },
      confirmPlain() {
        const issue = this.transferSource && PlainForecastData.sourceCoverageIssue(this.transferSource)
        if (!this.transferSource || issue) {
          ArcoVue.Message.warning(issue || '请选择对应调度的成果版本和情景')
          return
        }
        this.plainModalVisible = false
        const { taskKey, batchId, resultVersion, scenario } = this.plainForm
        window.location.href = './plain-forecast-create.html?' + new URLSearchParams({ task: taskKey, batch: batchId, version: resultVersion, scenario })
      },
    },
    template: `
      <div class="ft-page">
        <a-card class="general-card pro-page-card ft-search-card">
          <a-form
            class="pro-search-form"
            :model="form"
            layout="horizontal"
            :label-col-props="{ flex: '6em' }"
            :wrapper-col-props="{ flex: 1 }"
            label-align="left"
          >
            <a-row :gutter="16">
              <a-col :xs="24" :sm="12" :md="6">
                <a-form-item field="stage" label="阶段">
                  <a-select v-model="form.stage" :options="stageOptions" placeholder="全部" allow-clear />
                </a-form-item>
              </a-col>
              <a-col :xs="24" :sm="12" :md="6">
                <a-form-item field="status" label="任务状态">
                  <a-select v-model="form.status" :options="statusOptions" placeholder="全部" allow-clear />
                </a-form-item>
              </a-col>
              <a-col :xs="24" :sm="12" :md="6">
                <a-form-item field="range" label="开始时间">
                  <a-range-picker v-model="form.range" style="width: 100%" />
                </a-form-item>
              </a-col>
              <a-col :xs="24" :sm="12" :md="6">
                <a-form-item field="keyword" label="任务名称">
                  <a-input v-model="form.keyword" placeholder="搜索任务名称或编号" aria-label="搜索任务名称或编号" allow-clear @press-enter="onSearch" @clear="onSearch">
                    <template #prefix><icon-search /></template>
                  </a-input>
                </a-form-item>
              </a-col>
            </a-row>
          </a-form>
          <div class="ft-search-actions">
            <a-button type="primary" @click="onSearch">
              <template #icon><icon-search /></template>查询
            </a-button>
            <a-button @click="onReset">
              <template #icon><icon-refresh /></template>重置
            </a-button>
          </div>
        </a-card>

        <a-card class="general-card pro-page-card ft-table-card">
          <div class="pro-toolbar">
            <div class="pro-toolbar-main">
              <h2 class="pro-menu-title">水库预报任务</h2>
              <div class="ft-auto">
                <span class="ft-auto-label">平原自动预报</span>
                <a-tag :color="autoForecast ? 'green' : 'gray'" size="small">{{ autoForecast ? '已开启' : '已关闭' }}</a-tag>
                <span class="ft-auto-hint">宁波气象 · {{ autoIntervalHours }} 小时重算</span>
              </div>
            </div>
            <div class="pro-toolbar-right">
              <a-button type="primary" @click="goCreate">
                <template #icon><icon-plus /></template>发起水库预报
              </a-button>
              <a-button @click="openAutoModal">
                <template #icon><icon-settings /></template>平原自动预报设置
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
            :scroll="{ x: 1100 }"
            :expandable="{ width: 48 }"
            :expanded-keys="expandedRowKeys"
            row-key="key"
            @row-click="onRowClick"
            @expanded-change="onExpandedChange"
          >
            <template #taskName="{ record }">
              <button class="ft-task-name" @click.stop="goDetail(record)">{{ record.name }}</button>
              <div class="ft-task-context"><span>{{ inputSource(record) }}</span></div>
            </template>
            <template #taskType>
              <a-tag color="cyan" size="small">水库</a-tag>
            </template>
            <template #driver="{ record }">
              <a-tag :color="driverMap[record.driver].color" size="small">{{ driverMap[record.driver].label }}</a-tag>
            </template>
            <template #calculationRange="{ record }">
              <div>{{ record.startTime }}</div>
              <div v-if="calculationEnd(record)" class="ft-task-code">至 {{ calculationEnd(record) }}</div>
            </template>
            <template #status="{ record }">
              <a-tag :color="taskProgress(record).color" size="small">{{ statusLabel(record) }}</a-tag>
            </template>
            <template #calcStage="{ record }">{{ calcStages(record) }}</template>
            <template #taskOps="{ record: task }">
              <a-space class="pro-table-ops" :size="4">
                <a-button type="text" size="small" @click.stop="editCreatedTask(task)">{{task.batches.length ? '配置新调度' : '继续编辑'}}</a-button>
                <a-button type="text" size="small" @click.stop="goDetail(task)"><template #icon><icon-eye /></template>详情</a-button>
                <a-button type="text" size="small" status="danger" @click.stop="openDelete(task)"><template #icon><icon-delete /></template>删除</a-button>
              </a-space>
            </template>
            <template #expand-row="{ record: task }">
              <div class="ft-batch-panel" @click.stop>
                <div class="ft-batch-head">
                  <span class="ft-batch-title">所属调度（{{ task.batches.length }} 个）</span>
                </div>
                <a-table
                  v-if="task.batches.length"
                  size="small"
                  :columns="batchColumns"
                  :data="task.batches"
                  :pagination="false"
                  :bordered="false"
                  :scroll="{ x: 800 }"
                  row-key="id"
                >
                  <template #calcStatus="{ record }">
                    <a-tag :color="batchStatusMap[record.calcStatus].color" size="small">
                      {{ batchStatusMap[record.calcStatus].label }}
                    </a-tag>
                  </template>
                  <template #batchOps="{ record: batch }">
                    <a-space class="pro-table-ops" :size="4">
                      <a-button v-if="batch.calcStatus === 'running' || batch.calcStatus === 'failed' || batch.calcStatus === 'prepared'" type="text" size="small" @click.stop="goResults(batch)">{{ batch.calcStatus === 'failed' ? '查看失败原因' : '查看进度' }}</a-button>
                      <a-button
                        v-if="batch.calcStatus === 'success'"
                        type="text"
                        size="small"
                        @click.stop="goResults(batch)"
                      >计算成果</a-button>
                      <a-button
                        v-if="batch.calcStatus === 'success'"
                        type="text"
                        size="small"
                        @click.stop="openPlainModal(batch)"
                      >发起平原</a-button>
                      <a-button
                        type="text"
                        size="small"
                        status="danger"
                        @click.stop="openBatchDelete(task, batch)"
                      >删除</a-button>
                    </a-space>
                  </template>
                </a-table>
                <p v-else class="ft-note">该任务暂无调度</p>
              </div>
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

        <a-modal
          v-model:visible="deleteModalVisible"
          title="删除水库预报任务"
          title-align="start"
          :width="autoWidth"
          :footer="false"
          unmount-on-close
        >
          <div class="ft-auto-modal">
            <a-alert type="warning" :closable="false" show-icon>
              仅允许删除有操作权限、未提交且无引用的任务草稿；服务端执行前将再次复核状态与引用。
            </a-alert>
            <a-descriptions v-if="deleteTarget" :column="1" size="medium" class="ft-delete-summary" :label-style="{ width: '96px' }">
              <a-descriptions-item label="任务名称">{{ deleteTarget.name }}</a-descriptions-item>
              <a-descriptions-item label="任务编号">{{ deleteTarget.no }}</a-descriptions-item>
              <a-descriptions-item label="任务状态">{{ taskProgress(deleteTarget).label }}</a-descriptions-item>
            </a-descriptions>
            <div class="ft-modal-actions">
              <a-button @click="deleteModalVisible = false">取消</a-button>
              <a-button type="primary" status="danger" @click="confirmDelete">确认删除</a-button>
            </div>
          </div>
        </a-modal>

        <a-modal
          v-model:visible="batchDeleteVisible"
          title="删除调度批次"
          title-align="start"
          :width="autoWidth"
          :footer="false"
          unmount-on-close
        >
          <div class="ft-auto-modal">
            <a-alert type="warning" :closable="false" show-icon>
              被平原预报引用的调度不可删除；执行前将再次复核引用关系。
            </a-alert>
            <a-descriptions v-if="batchDeleteTarget" :column="1" size="medium" class="ft-delete-summary" :label-style="{ width: '96px' }">
              <a-descriptions-item label="任务名称">{{ batchDeleteTarget.task.name }}</a-descriptions-item>
              <a-descriptions-item label="调度号">{{ batchDeleteTarget.batch.id }}</a-descriptions-item>
              <a-descriptions-item label="参数来源">{{ batchDeleteTarget.batch.schemeVersion }}</a-descriptions-item>
              <a-descriptions-item label="提交时间">{{ batchDeleteTarget.batch.submitTime }}</a-descriptions-item>
            </a-descriptions>
            <div class="ft-modal-actions">
              <a-button @click="batchDeleteVisible = false">取消</a-button>
              <a-button type="primary" status="danger" @click="confirmBatchDelete">确认删除</a-button>
            </div>
          </div>
        </a-modal>

        <a-modal
          v-model:visible="autoModalVisible"
          title="自动预报设置"
          title-align="start"
          :width="autoWidth"
          :footer="false"
          unmount-on-close
        >
          <div class="ft-auto-modal">
            <div class="ft-auto-row">
              <span class="ft-auto-label">自动预报开关</span>
              <a-switch v-model="autoDraft.enabled" aria-label="自动预报开关" />
              <span class="ft-auto-state">{{ autoDraft.enabled ? '已开启' : '已关闭' }}</span>
            </div>
            <a-form layout="vertical" :model="autoDraft" class="ft-settings-form">
              <a-form-item label="洪水过程重算间隔（小时）" required>
                <a-input-number v-model="autoDraft.intervalHours" :min="0.01" :precision="2" style="width:100%" />
              </a-form-item>
            </a-form>
            <a-descriptions :column="1" size="medium" :label-style="{ width: '100px' }">
              <a-descriptions-item label="适用任务">平原洪水预报</a-descriptions-item>
              <a-descriptions-item label="主用来源">宁波气象</a-descriptions-item>
              <a-descriptions-item label="数据窗口">过去 3 天数据 + 未来 7 天天气预报</a-descriptions-item>
              <a-descriptions-item label="失败重试">每 1 分钟重试，最多 5 次</a-descriptions-item>
              <a-descriptions-item label="重复触发">同一轮、相同输入只计算一次</a-descriptions-item>
              <a-descriptions-item label="成果采用">未审核可分析试算，正式采用需人工审核</a-descriptions-item>
            </a-descriptions>
            <div class="ft-modal-actions">
              <a-button @click="autoModalVisible = false">取消</a-button>
              <a-button type="primary" @click="saveAutoSetting">保存设置</a-button>
            </div>
          </div>
        </a-modal>

        <a-modal
          v-model:visible="plainModalVisible"
          title="发起平原预报确认"
          title-align="start"
          :width="plainWidth"
          :footer="false"
          unmount-on-close
        >
          <div class="ft-plain-modal">
            <a-alert type="warning" :closable="false" show-icon class="ft-modal-alert">
              由水库成功调度转入平原任务：不复用水库任务 ID，不自动提交计算；确认后进入平原预报参数配置。
            </a-alert>
            <a-form :model="plainForm" layout="vertical">
              <a-row :gutter="16">
                <a-col :xs="24" :sm="12">
                  <a-form-item label="来源水库任务">
                    <a-input :model-value="plainTask ? plainTask.name : ''" disabled />
                  </a-form-item>
                </a-col>
                <a-col :xs="24" :sm="12">
                  <a-form-item label="来源水库调度">
                    <a-select v-model="plainForm.batchId" :options="plainBatchOptions" placeholder="请选择成功调度" @change="onTransferBatchChange" />
                  </a-form-item>
                </a-col>
              </a-row>
              <a-row :gutter="16">
                <a-col :xs="24" :sm="12">
                  <a-form-item label="成果版本">
                    <a-select v-model="plainForm.resultVersion" :options="resultVersionOptions" @change="onTransferVersionChange" />
                  </a-form-item>
                </a-col>
                <a-col :xs="24" :sm="12">
                  <a-form-item label="情景">
                    <a-select v-model="plainForm.scenario" :options="scenarioOptions" />
                  </a-form-item>
                </a-col>
              </a-row>
            </a-form>
            <a-alert v-if="transferSource && transferSource.unavailableReason" type="warning" :closable="false" class="ft-modal-alert">{{ transferSource.unavailableReason }}</a-alert>
            <a-descriptions v-if="transferSource" :column="1" size="small"><a-descriptions-item label="采用时段">{{transferSource.start}} — {{transferSource.end}}</a-descriptions-item><a-descriptions-item label="降雨资料">{{transferSource.rainName}}</a-descriptions-item><a-descriptions-item label="审核状态"><a-tag color="orange" size="small">未审核 · 用于分析试算</a-tag></a-descriptions-item></a-descriptions>
            <div class="ft-preview-head">逐库出库引用</div>
            <a-table
              size="small"
              :columns="previewColumns"
              :data="previewRows"
              :bordered="false"
              :pagination="false"
              :scroll="{ x: 720 }"
              row-key="name"
            />
            <div class="ft-evidence">
              <p>完整出库过程与覆盖情况待模型核验；未提供的峰值和采样点数保持缺失。</p>
              <p>证据：来源调度 {{ plainForm.batchId || '—' }} → 成果版本 {{ plainForm.resultVersion || '—' }}</p>
            </div>
            <div class="ft-modal-actions">
              <a-button @click="plainModalVisible = false">取消</a-button>
              <a-button type="primary" :disabled="!transferSource || !!transferSource.unavailableReason" @click="confirmPlain">确认并进入平原预报</a-button>
            </div>
          </div>
        </a-modal>
      </div>
    `,
  }

  mountProPage({ pageKey: 'forecast/tasks', title: '水库预报任务', pageComponent: ForecastTasksPage, breadcrumb: true })
})()
