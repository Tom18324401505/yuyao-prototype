;(function () {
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

  const SEED_TASKS = PlainForecastData.seedTasks

  function emptyForm() {
    return { keyword: '', event: '', sourceType: '', status: '', range: [] }
  }

  const PlainForecastTasksPage = {
    name: 'PlainForecastTasksPage',
    data() {
      return {
        batchStatusMap,
        eventOptions: [...new Set(SEED_TASKS.map((r) => r.event))].map((v) => ({ label: v, value: v })),
        sourceTypeOptions: [
          { label: '水库调度转入', value: 'linked' },
          { label: '独立发起', value: 'independent' },
        ],
        statusOptions: taskStatusOptions,
        form: emptyForm(),
        taskList: SEED_TASKS.map((r) => ({ ...r })),
        expandedRowKeys: [],
        loading: false,
        data: [],
        pagination: { current: 1, pageSize: 10, total: 0 },
        columns: [
          { title: '预报任务', dataIndex: 'name', width: 240, fixed: 'left', slotName: 'taskName' },
          { title: '场次', dataIndex: 'event', width: 125 },
          { title: '开始时间', dataIndex: 'startTime', width: 160 },
          { title: '状态', dataIndex: 'status', width: 180, slotName: 'status' },
          { title: '调度记录', dataIndex: 'batchCount', width: 100, slotName: 'batchCount' },
          { title: '当前采用来源', dataIndex: 'source', width: 220, slotName: 'source' },
          { title: '操作', width: 110, fixed: 'right', slotName: 'taskOps' },
        ],
        storageError: '',
        batchColumns: [
          { title: '调度号', dataIndex: 'id', width: 200 },
          { title: '方案版本', dataIndex: 'schemeVersion', width: 150 },
          { title: '采用水库调度', width: 210, slotName: 'batchSource' },
          { title: '状态', dataIndex: 'calcStatus', width: 140, slotName: 'calcStatus' },
          { title: '操作', dataIndex: 'operations', width: 300, fixed: 'right', slotName: 'batchOps' },
        ],
      }
    },
    mounted() {
      this.loadSavedTasks()
      this.fetchData(1, this.pagination.pageSize)
    },
    methods: {
      loadSavedTasks() {
        try {
          const saved = PlainForecastData.read()
          this.taskList = saved.concat(SEED_TASKS.filter(seed=>!saved.some(task=>task.key===seed.key)).map(item => ({ ...item, batches: item.batches.map(batch => ({ ...batch, taskKey: item.key })) })))
          this.eventOptions = [...new Set(this.taskList.map(item => item.event))].map(value => ({ label: value, value }))
          const selected = new URLSearchParams(location.search).get('task')
          if (selected && this.taskList.some(item => item.key === selected)) this.expandedRowKeys = [selected]
          this.storageError = ''
        } catch (error) { this.storageError = error.message }
      },
      editTask(task) { window.location.href = './plain-forecast-create.html?plainTask=' + encodeURIComponent(task.key) },
      detailHref(task, batch) { return ForecastContext.url('./plain-forecast-task-detail.html', task.key, batch?.id) },
      goDetail(task, batch) { location.href = this.detailHref(task, batch) },
      taskProgress(task) { return ForecastContext.taskProgress(task) },
      filterRows() {
        const f = this.form
        return this.taskList.filter((r) => {
          if (f.keyword && !(r.name + ' ' + (r.no || r.key)).toLowerCase().includes(f.keyword.trim().toLowerCase())) return false
          if (f.event && r.event !== f.event) return false
          if (f.sourceType === 'linked' && !r.source) return false
          if (f.sourceType === 'independent' && r.source) return false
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
        this.loadSavedTasks()
        this.fetchData(this.pagination.current, this.pagination.pageSize)
        ArcoVue.Message.success('已刷新')
      },
      onRowClick(record, ev) {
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
      sourceText(record) {
        return record.source ? (record.source.taskName || record.source.task) + ' / ' + record.source.batch : '独立发起'
      },
      goCreate() {
        window.location.href = './plain-forecast-create.html'
      },
      goResults(task, batch) {
        window.location.href = ForecastContext.url('./forecast-results.html', task.key, batch.id)
      },
      linkStatus(batch) {
        const store = window.FieldForecastStore
        if (!store) return null
        const hit = store.findBySource(batch.taskKey, batch.id)
        return hit && hit.linked !== false ? hit : null
      },
      linkToForecast(task, batch) {
        const store = window.FieldForecastStore
        if (!store) {
          ArcoVue.Message.warning('预报数据模块未就绪')
          return
        }
        const record = store.linkPlain({ ...task, kind: 'plain' }, batch)
        ArcoVue.Message.success(record ? '已关联到预报数据' : '关联失败')
      },
      goForecastData(batch) {
        const hit = this.linkStatus(batch)
        if (!hit) return
        window.location.href = './field-forecast-result.html?task=' + encodeURIComponent(hit.key)
      },
    },
    template: `
      <div class="pft-page">
        <a-card class="general-card pro-page-card pft-top-card">
          <div class="pft-toolbar">
            <a-button type="primary" @click="goCreate">
              <template #icon><icon-plus /></template>发起平原预报
            </a-button>
          </div>
          <a-alert v-if="storageError" type="error" :closable="false" class="pft-alert">{{ storageError }}</a-alert>
        </a-card>

        <a-card class="general-card pro-page-card pft-search-card">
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
                <a-form-item field="event" label="场次">
                  <a-select v-model="form.event" :options="eventOptions" placeholder="全部" allow-clear />
                </a-form-item>
              </a-col>
              <a-col :xs="24" :sm="12" :md="6">
                <a-form-item field="sourceType" label="来源方式">
                  <a-select v-model="form.sourceType" :options="sourceTypeOptions" placeholder="全部" allow-clear />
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
            </a-row>
          </a-form>
          <div class="pft-search-actions">
            <a-button type="primary" @click="onSearch">
              <template #icon><icon-search /></template>查询
            </a-button>
            <a-button @click="onReset">
              <template #icon><icon-refresh /></template>重置
            </a-button>
          </div>
        </a-card>

        <a-card class="general-card pro-page-card pft-table-card">
          <div class="pro-toolbar">
            <h2 class="pro-menu-title">平原预报任务</h2>
            <div class="pro-toolbar-right">
              <a-input v-model="form.keyword" placeholder="搜索任务名称或编号" aria-label="搜索任务名称或编号" allow-clear class="pft-keyword" @press-enter="onSearch" @clear="onSearch"><template #prefix><icon-search /></template></a-input>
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
            :scroll="{ x: 1200 }"
            :table-layout-fixed="true"
            :expandable="{ width: 48 }"
            :expanded-keys="expandedRowKeys"
            row-key="key"
            @row-click="onRowClick"
            @expanded-change="onExpandedChange"
          >
            <template #taskName="{ record }"><a-link class="pft-task-name" :href="detailHref(record)" @click.stop>{{ record.name }}</a-link><div class="pft-task-code">{{ record.no || record.key }}</div></template>
            <template #taskOps="{ record }"><a-button type="text" size="small" @click.stop="editTask(record)">{{record.batches.length ? '配置新调度' : '继续编辑'}}</a-button></template>
            <template #taskType>
              <a-tag color="lime" size="small">平原</a-tag>
            </template>
            <template #status="{ record }">
              <a-tag :color="taskProgress(record).color" size="small">{{ taskProgress(record).label }}</a-tag>
            </template>
            <template #batchCount="{ record }">{{ record.batches.length }} 个</template>
            <template #source="{ record }">
              <div v-if="record.source" class="pft-source">
                <span class="pft-source-task">{{ record.source.taskName || record.source.task }}</span>
                <span class="pft-source-batch">调度 {{ record.source.batch }}</span>
              </div>
              <a-tag v-else color="gray" size="small">独立发起</a-tag>
            </template>
            <template #expand-row="{ record: task }">
              <div class="pft-batch-panel" @click.stop>
                <div class="pft-batch-head">
                  <span class="pft-batch-title">本任务调度（{{ task.batches.length }} 个）</span>
                </div>
                <a-table
                  v-if="task.batches.length"
                  size="small"
                  :columns="batchColumns"
                  :data="task.batches"
                  :pagination="false"
                  :bordered="false"
                  :scroll="{ x: 720 }"
                  row-key="id"
                >
                  <template #calcStatus="{ record }">
                    <a-tag :color="batchStatusMap[record.calcStatus].color" size="small">
                      {{ batchStatusMap[record.calcStatus].label }}
                    </a-tag>
                  </template>
                  <template #batchSource="{ record }">{{ record.snapshot?.source?.independent === true ? '未关联' : record.snapshot?.source?.batch || '—' }}</template>
                  <template #batchOps="{ record: batch }">
                    <a-space class="pro-table-ops" :size="4">
                      <a-button type="text" size="small" @click.stop="goDetail(task, batch)">{{ batch.snapshot ? '查看采用入参' : '查看调度详情' }}</a-button>
                      <a-button
                        v-if="['success','running','failed','prepared'].includes(batch.calcStatus)"
                        type="text"
                        size="small"
                        @click.stop="goResults(task, batch)"
                      >{{ batch.calcStatus === 'success' ? '计算与成果' : batch.calcStatus === 'failed' ? '查看失败原因' : '查看进度' }}</a-button>
                      <a-button
                        v-if="batch.calcStatus === 'success' && !linkStatus(batch)"
                        type="text"
                        size="small"
                        @click.stop="linkToForecast(task, batch)"
                      >关联预报数据</a-button>
                      <a-button
                        v-if="batch.calcStatus === 'success' && linkStatus(batch)"
                        type="text"
                        size="small"
                        @click.stop="goForecastData(batch)"
                      >查看预报数据</a-button>
                    </a-space>
                  </template>
                </a-table>
                <p v-else class="pft-note">该任务暂无调度</p>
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
      </div>
    `,
  }

  mountProPage({
    pageKey: 'forecast/plain-tasks',
    title: '平原预报任务',
    pageComponent: PlainForecastTasksPage,
    breadcrumb: true,
  })
})()
