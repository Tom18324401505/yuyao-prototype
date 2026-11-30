;(function () {
  const statusMap = {
    queued: { label: '排队中', color: 'gray' },
    running: { label: '计算中', color: 'arcoblue' },
    done: { label: '已完成', color: 'green' },
    failed: { label: '失败', color: 'red' },
  }

  const ROLE_OPTIONS = [
    { label: '基准', value: 'baseline' },
    { label: '对比', value: 'compare' },
    { label: '推荐候选', value: 'candidate' },
  ]

  // 来源预报任务：水库 / 平原两类，类型与阶段随来源固定
  const SOURCE_TASKS = [
    {
      value: 'FB20261108001',
      name: '姚江水库 72h 入库洪水预报',
      type: '水库',
      stage: '洪水中期',
      scope: '姚江水库库区 · 未来 72h',
      related: '关联平原任务 FB20261108002（姚江平原 72h 水位预报）仍是另一个任务',
    },
    {
      value: 'FB20261108002',
      name: '姚江平原 72h 水位预报',
      type: '平原',
      stage: '洪水中期',
      scope: '姚江干流及城区片 · 未来 72h',
      related: '关联水库任务 FB20261108001（姚江水库 72h 入库洪水预报）仍是另一个任务',
    },
    {
      value: 'FB20261107003',
      name: '城区内河滚动预报',
      type: '平原',
      stage: '洪水后期',
      scope: '城区内河片 · 滚动 24h',
      related: '本任务无上下游关联预报任务',
    },
    {
      value: 'FB20261105004',
      name: '牟山湖片直接入流预报',
      type: '平原',
      stage: '洪水后期',
      scope: '牟山湖蓄滞洪片 · 未来 48h',
      related: '本任务无上下游关联预报任务',
    },
  ]

  // 原型示意数据：仅计算成功且成果可用的调度可纳入；同一调度可被多个模拟任务复用
  const BATCH_POOL = [
    { key: 'B-R1', sourceKey: 'FB20261108001', batchNo: 'FB20261108001-01', schemeVersion: '联合调度方案 v2.3', finishTime: '2026-11-08 09:12', periodHours: 72, available: true },
    { key: 'B-R2', sourceKey: 'FB20261108001', batchNo: 'FB20261108001-02', schemeVersion: '联合调度方案 v2.2', finishTime: '2026-11-08 10:40', periodHours: 72, available: true },
    { key: 'B-R3', sourceKey: 'FB20261108001', batchNo: 'FB20261108001-03', schemeVersion: '联合调度方案 v2.1', finishTime: '2026-11-07 21:05', periodHours: 48, available: true },
    { key: 'B-R4', sourceKey: 'FB20261108001', batchNo: 'FB20261108001-04', schemeVersion: '联合调度方案 v2.3', finishTime: '2026-11-08 11:26', periodHours: 72, available: false, unavailableReason: '成果访问异常（模型平台鉴权失败）' },
    { key: 'B-P1', sourceKey: 'FB20261108002', batchNo: 'FB20261108002-01', schemeVersion: '平原调度方案 v1.4', finishTime: '2026-11-08 08:55', periodHours: 72, available: true },
    { key: 'B-P2', sourceKey: 'FB20261108002', batchNo: 'FB20261108002-02', schemeVersion: '平原调度方案 v1.3', finishTime: '2026-11-08 12:08', periodHours: 72, available: true },
    { key: 'B-C1', sourceKey: 'FB20261107003', batchNo: 'FB20261107003-02', schemeVersion: '内河排涝方案 v1.1', finishTime: '2026-11-07 16:40', periodHours: 24, available: true },
    { key: 'B-C2', sourceKey: 'FB20261107003', batchNo: 'FB20261107003-03', schemeVersion: '内河排涝方案 v1.2', finishTime: '2026-11-07 19:30', periodHours: 24, available: true },
    { key: 'B-M1', sourceKey: 'FB20261105004', batchNo: 'FB20261105004-01', schemeVersion: '分洪运用方案 v1.0', finishTime: '2026-11-05 09:20', periodHours: 48, available: true },
    { key: 'B-M2', sourceKey: 'FB20261105004', batchNo: 'FB20261105004-02', schemeVersion: '分洪运用方案 v1.1', finishTime: '2026-11-05 14:10', periodHours: 48, available: true },
  ]

  // 已纳入调度的比较配置：比较名称 / 角色 / 排序
  const SEED_TASKS = [
    {
      key: 'S1',
      name: '姚江闸群联合调度模拟',
      sourceKey: 'FB20261108001',
      status: 'done',
      createdAt: '2026-11-08 10:05',
      batches: [
        { batchKey: 'B-R1', alias: '方案 v2.3', role: 'baseline', sort: 1 },
        { batchKey: 'B-R2', alias: '方案 v2.2', role: 'candidate', sort: 2 },
      ],
    },
    {
      key: 'S2',
      name: '三江洪水演进模拟',
      sourceKey: 'FB20261108002',
      status: 'running',
      createdAt: '2026-11-08 11:20',
      batches: [{ batchKey: 'B-P1', alias: '方案 v1.4', role: 'baseline', sort: 1 }],
    },
    {
      key: 'S3',
      name: '城区内河排涝模拟',
      sourceKey: 'FB20261107003',
      status: 'done',
      createdAt: '2026-11-08 07:10',
      batches: [
        { batchKey: 'B-C1', alias: '排涝 v1.1', role: 'baseline', sort: 1 },
        { batchKey: 'B-C2', alias: '排涝 v1.2', role: 'compare', sort: 2 },
      ],
    },
    {
      key: 'S4',
      name: '牟山湖分洪模拟',
      sourceKey: 'FB20261105004',
      status: 'failed',
      createdAt: '2026-11-06 15:30',
      batches: [
        { batchKey: 'B-M1', alias: '分洪 v1.0', role: 'baseline', sort: 1 },
        { batchKey: 'B-M2', alias: '分洪 v1.1', role: 'candidate', sort: 2 },
      ],
    },
  ]

  function nowString() {
    const d = new Date()
    const p = (n) => String(n).padStart(2, '0')
    return (
      d.getFullYear() + '-' + p(d.getMonth() + 1) + '-' + p(d.getDate()) + ' ' +
      p(d.getHours()) + ':' + p(d.getMinutes())
    )
  }

  function sourceOf(key) {
    return SOURCE_TASKS.find((s) => s.value === key) || null
  }

  const SimulationTasksPage = {
    name: 'SimulationTasksPage',
    data() {
      return {
        statusMap,
        roleOptions: ROLE_OPTIONS,
        sourceTasks: SOURCE_TASKS,
        sourceOptions: SOURCE_TASKS.map((s) => ({ label: s.name + '（' + s.value + '）', value: s.value })),
        sourceTypeOptions: [
          { label: '水库', value: '水库' },
          { label: '平原', value: '平原' },
        ],
        statusOptions: [
          { label: '排队中', value: 'queued' },
          { label: '计算中', value: 'running' },
          { label: '已完成', value: 'done' },
          { label: '失败', value: 'failed' },
        ],
        form: { sourceKey: '', type: '', status: '' },
        taskList: SEED_TASKS.map((r) => ({ ...r, batches: r.batches.map((b) => ({ ...b })) })),
        selectedKey: 'S1',
        batchPool: BATCH_POOL,
        columns: [
          { title: '任务名', dataIndex: 'name', minWidth: 210, ellipsis: true, tooltip: true },
          { title: '来源任务与类型', dataIndex: 'sourceLabel', minWidth: 280, slotName: 'sourceLabel' },
          { title: '纳入调度数', dataIndex: 'batchCount', width: 110, slotName: 'batchCount' },
          { title: '状态', dataIndex: 'status', width: 100, slotName: 'status' },
          { title: '创建时间', dataIndex: 'createdAt', width: 170 },
          { title: '操作', dataIndex: 'operations', width: 150, fixed: 'right', slotName: 'operations' },
        ],
        batchColumns: [
          { title: '调度号', dataIndex: 'batchNo', width: 190 },
          { title: '方案版本', dataIndex: 'schemeVersion', width: 160 },
          { title: '计算完成', dataIndex: 'finishTime', width: 170 },
          { title: '比较名称', dataIndex: 'alias', width: 150 },
          { title: '角色', dataIndex: 'role', width: 100, slotName: 'role' },
          { title: '排序', dataIndex: 'sort', width: 80 },
        ],
        createVisible: false,
        saving: false,
        createForm: { sourceKey: '', name: '', configs: [] },
        pickedKeys: [],
        pickColumns: [
          { title: '纳入', dataIndex: 'picked', width: 70, slotName: 'picked' },
          { title: '调度号', dataIndex: 'batchNo', width: 190 },
          { title: '方案版本', dataIndex: 'schemeVersion', width: 165 },
          { title: '计算完成', dataIndex: 'finishTime', width: 165 },
          { title: '成果状态', dataIndex: 'available', width: 190, slotName: 'available' },
        ],
        configColumns: [
          { title: '调度号', dataIndex: 'batchNo', width: 180 },
          { title: '比较名称', dataIndex: 'alias', width: 190, slotName: 'alias' },
          { title: '角色', dataIndex: 'role', width: 150, slotName: 'role' },
          { title: '排序', dataIndex: 'sort', width: 110, slotName: 'sort' },
          { title: '操作', dataIndex: 'ops', width: 80, slotName: 'ops' },
        ],
      }
    },
    computed: {
      filteredTasks() {
        const f = this.form
        return this.taskList.filter((r) => {
          if (f.sourceKey && r.sourceKey !== f.sourceKey) return false
          if (f.type && (sourceOf(r.sourceKey) || {}).type !== f.type) return false
          if (f.status && r.status !== f.status) return false
          return true
        })
      },
      selectedTask() {
        return this.taskList.find((r) => r.key === this.selectedKey) || null
      },
      selectedBatches() {
        if (!this.selectedTask) return []
        return this.selectedTask.batches
          .slice()
          .sort((a, b) => a.sort - b.sort)
          .map((cfg) => {
            const hit = this.batchPool.find((b) => b.key === cfg.batchKey)
            return hit ? { ...hit, alias: cfg.alias, role: cfg.role, sort: cfg.sort } : null
          })
          .filter(Boolean)
      },
      createSource() {
        return sourceOf(this.createForm.sourceKey)
      },
      sourceBatches() {
        if (!this.createForm.sourceKey) return []
        return this.batchPool.filter((b) => b.sourceKey === this.createForm.sourceKey)
      },
      canFormalCompare() {
        return this.selectedTask ? this.selectedTask.status === 'done' && this.selectedTask.batches.length >= 2 : false
      },
    },
    methods: {
      sourceOf,
      roleLabel(role) {
        const hit = ROLE_OPTIONS.find((r) => r.value === role)
        return hit ? hit.label : '—'
      },
      typeColor(type) {
        return type === '水库' ? 'purple' : 'arcoblue'
      },
      sourceLabel(record) {
        const s = sourceOf(record.sourceKey)
        return s ? s.name : '—'
      },
      onSearch() {
        if (this.filteredTasks.length && !this.filteredTasks.some((r) => r.key === this.selectedKey)) {
          this.selectedKey = this.filteredTasks[0].key
        }
      },
      onReset() {
        this.form = { sourceKey: '', type: '', status: '' }
      },
      selectTask(record) {
        this.selectedKey = record.key
      },
      onRowClick(record) {
        this.selectedKey = record.key
      },
      compareDisabledReason(record) {
        if (record.status !== 'done') return '模拟任务未完成，暂不能进入对比分析'
        if (record.batches.length < 2) return '需至少两个成功调度才能形成正式对比'
        return ''
      },
      goComparison(record) {
        if (this.compareDisabledReason(record)) {
          ArcoVue.Message.warning(this.compareDisabledReason(record))
          return
        }
        window.location.href = './simulation-comparison.html?task=' + encodeURIComponent(record.key)
      },
      goExecutionPlans() {
        window.location.href = './execution-plans.html'
      },
      openCreate() {
        this.createForm = { sourceKey: '', name: '', configs: [] }
        this.pickedKeys = []
        this.createVisible = true
      },
      closeCreate() {
        this.createVisible = false
      },
      onSourceChange() {
        this.pickedKeys = []
        this.createForm.configs = []
        const s = this.createSource
        this.createForm.name = s ? s.name.replace(/预报$/, '') + '调度模拟' : ''
      },
      isPicked(key) {
        return this.pickedKeys.indexOf(key) >= 0
      },
      togglePick(record, checked) {
        if (!record.available || this.createForm.sourceKey !== record.sourceKey) return
        const index = this.pickedKeys.indexOf(record.key)
        if (checked && index < 0) {
          this.pickedKeys.push(record.key)
          this.createForm.configs.push({
            batchKey: record.key,
            batchNo: record.batchNo,
            schemeVersion: record.schemeVersion,
            alias: record.schemeVersion,
            role: this.createForm.configs.length === 0 ? 'baseline' : 'compare',
            sort: this.createForm.configs.length + 1,
          })
        } else if (!checked && index >= 0) {
          this.pickedKeys.splice(index, 1)
          this.createForm.configs = this.createForm.configs.filter((c) => c.batchKey !== record.key)
          this.createForm.configs.forEach((c, i) => { c.sort = i + 1 })
        }
      },
      removeConfig(row) {
        this.pickedKeys = this.pickedKeys.filter((k) => k !== row.batchKey)
        this.createForm.configs = this.createForm.configs.filter((c) => c.batchKey !== row.batchKey)
        this.createForm.configs.forEach((c, i) => { c.sort = i + 1 })
      },
      onCreateSimulation() {
        const d = this.createForm
        const s = this.createSource
        if (!d.sourceKey) {
          ArcoVue.Message.warning('请选择来源预报任务')
          return
        }
        if (!String(d.name || '').trim()) {
          ArcoVue.Message.warning('请填写模拟任务名称')
          return
        }
        if (!d.configs.length) {
          ArcoVue.Message.warning('请至少纳入一个成功且成果可用的调度')
          return
        }
        if (d.configs.some((c) => !String(c.alias || '').trim())) {
          ArcoVue.Message.warning('请为每个纳入调度填写比较名称')
          return
        }
        this.saving = true
        setTimeout(() => {
          const created = {
            key: 'S' + Date.now(),
            name: String(d.name).trim(),
            sourceKey: d.sourceKey,
            status: 'running',
            createdAt: nowString(),
            batches: d.configs.map((c, i) => ({
              batchKey: c.batchKey,
              alias: String(c.alias).trim(),
              role: c.role,
              sort: i + 1,
            })),
          }
          this.taskList.unshift(created)
          this.selectedKey = created.key
          this.form = { sourceKey: '', type: '', status: '' }
          this.saving = false
          this.createVisible = false
          ArcoVue.Message.success('模拟任务已创建（示意）；计算完成前不能进入正式对比')
          return s
        }, 300)
      },
    },
    template: `
      <div class="sm-page">
        <a-card class="general-card pro-page-card sm-search-card">
          <a-form
            class="pro-search-form"
            :model="form"
            layout="horizontal"
            :label-col-props="{ flex: '7em' }"
            :wrapper-col-props="{ flex: 1 }"
            label-align="left"
          >
            <a-row :gutter="16">
              <a-col :xs="24" :sm="12" :md="8">
                <a-form-item field="sourceKey" label="来源预报任务">
                  <a-select v-model="form.sourceKey" :options="sourceOptions" placeholder="全部" allow-clear />
                </a-form-item>
              </a-col>
              <a-col :xs="24" :sm="12" :md="8">
                <a-form-item field="type" label="来源类型">
                  <a-select v-model="form.type" :options="sourceTypeOptions" placeholder="全部" allow-clear />
                </a-form-item>
              </a-col>
              <a-col :xs="24" :sm="12" :md="8">
                <a-form-item field="status" label="任务状态">
                  <a-select v-model="form.status" :options="statusOptions" placeholder="全部" allow-clear />
                </a-form-item>
              </a-col>
            </a-row>
          </a-form>
          <div class="sm-search-actions">
            <a-button type="primary" @click="onSearch">
              <template #icon><icon-search /></template>查询
            </a-button>
            <a-button @click="onReset">
              <template #icon><icon-refresh /></template>重置
            </a-button>
          </div>
        </a-card>

        <a-card class="general-card sm-table-card">
          <div class="pro-toolbar">
            <div class="pro-toolbar-main">
              <h2 class="pro-menu-title">调度模拟任务</h2>
              <span class="sm-toolbar-hint">仅成功且成果可用的调度可纳入；同一调度可参与不同模拟任务</span>
            </div>
            <div class="pro-toolbar-right">
              <a-button type="primary" @click="openCreate">
                <template #icon><icon-plus /></template>新建模拟
              </a-button>
              <a-button @click="goExecutionPlans">
                <template #icon><icon-file /></template>执行方案
              </a-button>
            </div>
          </div>
          <a-table
            :columns="columns"
            :data="filteredTasks"
            :bordered="false"
            :pagination="false"
            :scroll="{ x: 1180 }"
            row-key="key"
            @row-click="onRowClick"
          >
            <template #sourceLabel="{ record }">
              <div class="sm-source-cell">
                <span class="sm-source-name">{{ sourceLabel(record) }}</span>
                <span class="sm-source-tags">
                  <a-tag :color="typeColor((sourceOf(record.sourceKey) || {}).type)" size="small">{{ (sourceOf(record.sourceKey) || {}).type || '—' }}</a-tag>
                  <span class="sm-source-stage">{{ (sourceOf(record.sourceKey) || {}).stage || '—' }}</span>
                </span>
              </div>
            </template>
            <template #batchCount="{ record }">
              <span>{{ record.batches.length }} 个</span>
              <a-tag v-if="record.batches.length < 2" color="orange" size="small" class="sm-count-tag">不足 2</a-tag>
            </template>
            <template #status="{ record }">
              <a-tag :color="statusMap[record.status].color" size="small">{{ statusMap[record.status].label }}</a-tag>
            </template>
            <template #operations="{ record }">
              <div class="sm-ops">
                <a-button type="text" size="small" @click.stop="selectTask(record)"><template #icon><icon-eye /></template>查看</a-button>
                <a-button
                  type="text"
                  size="small"
                  :disabled="!!compareDisabledReason(record)"
                  :title="compareDisabledReason(record)"
                  @click.stop="goComparison(record)"
                >对比分析</a-button>
              </div>
            </template>
          </a-table>
          <div class="pro-table-footer">
            <div class="pro-table-note">注：数据为原型示意；一个预报任务可有多个模拟任务。</div>
          </div>
        </a-card>

        <a-card v-if="selectedTask" class="general-card sm-detail-card">
          <div class="sm-card-head">
            <span class="sm-card-title">模拟目标与纳入调度</span>
            <a-tag :color="statusMap[selectedTask.status].color" size="small">{{ statusMap[selectedTask.status].label }}</a-tag>
          </div>
          <a-descriptions :column="4" size="medium">
            <a-descriptions-item label="任务名">{{ selectedTask.name }}</a-descriptions-item>
            <a-descriptions-item label="来源预报任务">{{ sourceLabel(selectedTask) }}</a-descriptions-item>
            <a-descriptions-item label="来源类型 / 阶段">{{ (sourceOf(selectedTask.sourceKey) || {}).type || '—' }} / {{ (sourceOf(selectedTask.sourceKey) || {}).stage || '—' }}</a-descriptions-item>
            <a-descriptions-item label="创建时间">{{ selectedTask.createdAt }}</a-descriptions-item>
            <a-descriptions-item label="纳入调度数">{{ selectedTask.batches.length }} 个</a-descriptions-item>
            <a-descriptions-item label="对比就绪">{{ canFormalCompare ? '可形成正式对比' : '未满足正式对比条件' }}</a-descriptions-item>
          </a-descriptions>

          <a-alert
            v-if="selectedTask.batches.length < 2"
            type="warning"
            show-icon
            :closable="false"
            class="sm-alert"
          >
            当前仅纳入 {{ selectedTask.batches.length }} 个成功调度；至少两个成功调度才能形成正式对比，对比分析入口已禁用。
          </a-alert>
          <a-alert
            v-else-if="selectedTask.status !== 'done'"
            type="info"
            show-icon
            :closable="false"
            class="sm-alert"
          >
            模拟任务尚未计算完成，暂不能进入正式对比；完成后可按已配置角色进行多调度比较。
          </a-alert>
          <a-alert type="info" show-icon :closable="false" class="sm-alert">
            上下游关联任务仍是不同任务，不能混作正式对比候选；关联来源仅作上下文。同一调度可参与不同模拟任务。
          </a-alert>

          <div class="sm-sub-head">已纳入成功调度</div>
          <a-table
            :columns="batchColumns"
            :data="selectedBatches"
            :bordered="false"
            :pagination="false"
            row-key="key"
          >
            <template #role="{ record }">
              <a-tag :color="record.role === 'baseline' ? 'arcoblue' : (record.role === 'candidate' ? 'green' : 'gray')" size="small">{{ roleLabel(record.role) }}</a-tag>
            </template>
          </a-table>
          <p class="sm-note">注：比较名称、角色与排序在创建模拟时设定。</p>
        </a-card>

        <a-modal
          v-if="createVisible"
          :visible="true"
          title="新建模拟"
          title-align="start"
          :width="980"
          :footer="false"
          unmount-on-close
          @cancel="closeCreate"
        >
          <a-form :model="createForm" layout="vertical">
            <a-form-item label="来源预报任务" required asterisk-position="end">
              <a-select
                v-model="createForm.sourceKey"
                :options="sourceOptions"
                placeholder="请选择 07 水库或平原预报任务"
                allow-clear
                @change="onSourceChange"
              />
            </a-form-item>

            <div v-if="createSource" class="sm-source-summary">
              <div class="sm-source-summary-item">
                <span class="sm-source-summary-label">来源类型</span>
                <a-tag :color="typeColor(createSource.type)" size="small">{{ createSource.type }}</a-tag>
              </div>
              <div class="sm-source-summary-item">
                <span class="sm-source-summary-label">阶段 / 范围</span>
                <span class="sm-source-summary-value">{{ createSource.stage }} · {{ createSource.scope }}</span>
              </div>
              <div class="sm-source-summary-item is-full">
                <span class="sm-source-summary-label">固定说明</span>
                <span class="sm-source-summary-value">来源任务选定后类型与阶段固定，不可更改；{{ createSource.related }}。</span>
              </div>
            </div>

            <a-form-item label="模拟任务名称" required asterisk-position="end">
              <a-input v-model="createForm.name" placeholder="例如：姚江闸群联合调度模拟" allow-clear />
            </a-form-item>

            <a-form-item label="纳入的成功调度" required asterisk-position="end">
              <a-table
                :columns="pickColumns"
                :data="sourceBatches"
                :bordered="false"
                :pagination="false"
                row-key="key"
              >
                <template #picked="{ record }">
                  <a-checkbox
                    :model-value="isPicked(record.key)"
                    :disabled="!record.available"
                    @change="(checked) => togglePick(record, checked)"
                  />
                </template>
                <template #available="{ record }">
                  <a-tag v-if="record.available" color="green" size="small">成功 · 成果可用</a-tag>
                  <a-tooltip v-else :content="record.unavailableReason">
                    <a-tag color="red" size="small">成功 · 成果不可用</a-tag>
                  </a-tooltip>
                </template>
              </a-table>
              <div class="sm-drawer-hint">仅列出所选任务下计算成功的调度；同一模拟任务内调度不可重复。</div>
            </a-form-item>

            <a-form-item v-if="createForm.configs.length" label="比较设置（按调度）" required asterisk-position="end">
              <a-table
                :columns="configColumns"
                :data="createForm.configs"
                :bordered="false"
                :pagination="false"
                row-key="batchKey"
              >
                <template #alias="{ record }">
                  <a-input v-model="record.alias" placeholder="比较名称" />
                </template>
                <template #role="{ record }">
                  <a-select v-model="record.role" :options="roleOptions" />
                </template>
                <template #sort="{ record }">
                  <a-input-number v-model="record.sort" :min="1" :precision="0" style="width: 100%" />
                </template>
                <template #ops="{ record }">
                  <a-button type="text" size="small" status="danger" @click="removeConfig(record)">移除</a-button>
                </template>
              </a-table>
            </a-form-item>

            <a-alert
              v-if="createForm.configs.length >= 2"
              type="success"
              show-icon
              :closable="false"
            >已勾选 {{ createForm.configs.length }} 个成功调度，可形成正式对比。</a-alert>
            <a-alert
              v-else-if="createForm.configs.length === 1"
              type="warning"
              show-icon
              :closable="false"
            >当前仅勾选 1 个成功调度，创建后不能形成正式对比（至少两个）。</a-alert>
            <a-alert
              v-else
              type="info"
              show-icon
              :closable="false"
            >请勾选纳入调度，并为每次调度设置比较名称、角色（基准 / 对比 / 推荐候选）与排序。</a-alert>
          </a-form>

          <div class="sm-modal-footer">
            <a-button @click="closeCreate">取消</a-button>
            <a-button type="primary" :loading="saving" @click="onCreateSimulation">创建模拟</a-button>
          </div>
        </a-modal>
      </div>
    `,
  }

  mountProPage({ pageKey: 'simulation/tasks', title: '调度模拟任务', pageComponent: SimulationTasksPage, breadcrumb: true })
})()
