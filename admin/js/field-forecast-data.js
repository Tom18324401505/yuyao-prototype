;(function () {
  const D = window.FieldWorkData
  const Store = window.FieldForecastStore
  const TyphoonStore = window.FieldTyphoonStore
  const cfg = window.FieldWorkPage || { pageKey: 'field/forecast', title: '预报数据' }
  const urlQuery = new URLSearchParams(window.location.search)
  const initEventId = TyphoonStore && typeof TyphoonStore.resolvePageEventId === 'function'
    ? TyphoonStore.resolvePageEventId({ allowAll: true })
    : (urlQuery.get('eventId') || urlQuery.get('typhoon') || '')

  function formatEventLabel(item) {
    if (!item) return ''
    if (TyphoonStore && typeof TyphoonStore.eventDisplayLabel === 'function') {
      return TyphoonStore.eventDisplayLabel(item)
    }
    return item.name || ''
  }

  // 预报数据：只关联显示平原预报；自动预报按小时推送，人工平原亦可关联；可解除关联并重新关联；无审批
  const ForecastDataPage = {
    name: 'ForecastDataPage',
    components: { FieldForecastChart: window.FieldForecastChart },
    mixins: [D.narrowMixin],
    data() {
      return {
        stateText: Store.STATE_TEXT,
        driverMap: Store.DRIVER,
        stations: Store.STATIONS,
        pastHours: Store.PAST_HOURS,
        futureHours: Store.FUTURE_HOURS,
        typhoons: TyphoonStore && typeof TyphoonStore.read === 'function' ? TyphoonStore.read() : [],
        tasks: [],
        unlinkedTasks: [],
        form: { eventId: initEventId, driver: '', keyword: '', range: [] },
        query: { eventId: initEventId, driver: '', keyword: '', range: [] },
        expandedRowKeys: [],
        page: 1,
        pageSize: 10,
        selected: null,
        drawerVisible: false,
        relinkVisible: false,
        relinkEventId: '',
        relinkSelectedKeys: [],
        relinkRowSelection: {
          type: 'checkbox',
          showCheckedAll: true,
        },
        driverOptions: [
          { label: '自动预报', value: 'auto' },
          { label: '人工预报', value: 'manual' },
        ],
        stationColumns: [
          { title: '站点', dataIndex: 'name', width: 120, slotName: 'name' },
          { title: '最低预报水位（m）', dataIndex: 'min', width: 140, slotName: 'min' },
          { title: '最高预报水位（m）', dataIndex: 'max', width: 140, slotName: 'max' },
          { title: '最高出现时间', dataIndex: 'maxTime', width: 160 },
          { title: '警戒（m）', dataIndex: 'warn', width: 95 },
          { title: '保证（m）', dataIndex: 'ensure', width: 95 },
          { title: '状态', dataIndex: 'state', width: 90, slotName: 'state' },
        ],
        columns: [
          { title: '预报任务', dataIndex: 'name', minWidth: 260, slotName: 'name' },
          { title: '洪水场次', dataIndex: 'eventName', width: 130, slotName: 'eventName' },
          { title: '预报起止时间', dataIndex: 'range', minWidth: 280, slotName: 'range' },
          { title: '预报方式', dataIndex: 'driver', width: 110, slotName: 'driver' },
          { title: '推送人', dataIndex: 'pusher', width: 100, slotName: 'pusher' },
          { title: '关联时间', dataIndex: 'linkedAt', width: 150 },
          { title: '操作', dataIndex: 'operations', width: 180, fixed: 'right', slotName: 'operations' },
        ],
        relinkColumns: [
          { title: '预报任务', dataIndex: 'name', minWidth: 220, slotName: 'name' },
          { title: '洪水场次', dataIndex: 'eventName', width: 120, slotName: 'eventName' },
          { title: '起报时间', dataIndex: 'issueTime', width: 150 },
          { title: '预报方式', dataIndex: 'driver', width: 100, slotName: 'driver' },
          { title: '解除时间', dataIndex: 'unlinkedAt', width: 150, slotName: 'unlinkedAt' },
          { title: '操作', dataIndex: 'operations', width: 100, slotName: 'operations' },
        ],
      }
    },
    computed: {
      eventOptions() {
        const list = (this.typhoons || []).map((item) => ({
          label: formatEventLabel(item),
          value: item.id,
        }))
        const seen = new Set(list.map((opt) => opt.value))
        ;[].concat(this.tasks, this.unlinkedTasks).forEach((item) => {
          if (item && item.eventId && !seen.has(item.eventId)) {
            seen.add(item.eventId)
            list.push({ label: item.eventName || item.eventId, value: item.eventId })
          }
        })
        return list
      },
      scopedUnlinkedTasks() {
        const ev = String(this.query.eventId || '').trim()
        return (this.unlinkedTasks || []).filter((item) => !ev || item.eventId === ev)
      },
      modalUnlinkedTasks() {
        const ev = String(this.relinkEventId || '').trim()
        return (this.unlinkedTasks || []).filter((item) => !ev || item.eventId === ev)
      },
      filtered() {
        const keyword = String(this.query.keyword || '').trim().toLowerCase()
        const range = Array.isArray(this.query.range) ? this.query.range : []
        const ev = String(this.query.eventId || '').trim()
        return this.tasks.filter((item) => {
          if (ev && item.eventId !== ev) return false
          if (this.query.driver && item.driver !== this.query.driver) return false
          if (keyword && !(item.name + ' ' + item.no).toLowerCase().includes(keyword)) return false
          if (range.length === 2 && range[0] && range[1]) {
            const day = item.issueTime.slice(0, 10)
            if (day < range[0] || day > range[1]) return false
          }
          return true
        })
      },
      pagedRows() {
        const start = (this.page - 1) * this.pageSize
        return this.filtered.slice(start, start + this.pageSize)
      },
      rangeText() {
        if (!this.filtered.length) return '当前显示 0 条 / 共 0 条'
        const start = (this.page - 1) * this.pageSize + 1
        const end = Math.min(start + this.pageSize - 1, this.filtered.length)
        return '当前显示 ' + start + ' - ' + end + ' 条 / 共 ' + this.filtered.length + ' 条'
      },
      drawerWidth() {
        return this.isNarrow ? '100%' : 820
      },
      selectedTask() {
        return this.selected ? this.tasks.find((item) => item.key === this.selected.taskKey) || null : null
      },
      selectedStation() {
        return this.selected ? Store.stationOf(this.selected.stationKey) : null
      },
      selectedExtreme() {
        return this.selectedTask && this.selectedStation ? Store.extremes(this.selectedTask, this.selectedStation) : null
      },
      processRows() {
        if (!this.selectedTask || !this.selectedStation) return []
        return Store.series(this.selectedTask, this.selectedStation)
      },
      processColumns() {
        return [
          { title: '时间', dataIndex: 'time', width: 160 },
          { title: '水位（m）', dataIndex: 'level', width: 110 },
          { title: '数据段', dataIndex: 'segment', width: 90, slotName: 'segment' },
        ]
      },
    },
    watch: {
      filtered() {
        if (this.page > 1 && !this.pagedRows.length) this.page = 1
        this.ensureFirstExpanded()
      },
      pagedRows() {
        this.ensureFirstExpanded()
      },
    },
    mounted() {
      this.loadTasks()
      this.ensureFirstExpanded()
    },
    methods: {
      loadTasks() {
        this.typhoons = TyphoonStore && typeof TyphoonStore.read === 'function' ? TyphoonStore.read() : []
        this.tasks = Store.dispatchTasks()
        this.unlinkedTasks = typeof Store.unlinkedDispatchTasks === 'function' ? Store.unlinkedDispatchTasks() : []
      },
      eventLabelOf(row) {
        if (!row || !row.eventId) return '—'
        const hit = (this.typhoons || []).find((item) => item.id === row.eventId)
        return hit ? formatEventLabel(hit) : (row.eventName || '—')
      },
      pusherOf(row) {
        return row.pusher || (row.driver === 'auto' ? '系统' : '—')
      },
      ensureFirstExpanded() {
        if (!this.pagedRows.length) {
          this.expandedRowKeys = []
          return
        }
        const firstKey = this.pagedRows[0].key
        if (!this.expandedRowKeys.length || !this.pagedRows.some((row) => this.expandedRowKeys.includes(row.key))) {
          this.expandedRowKeys = [firstKey]
        }
      },
      stationRows(row) {
        return this.stations.map((station) => ({ key: station.key, name: station.name, warn: station.warn, ensure: station.ensure, ...Store.extremes(row, station) }))
      },
      search() {
        const nextEv = this.form.eventId || ''
        this.query = {
          eventId: nextEv,
          driver: this.form.driver,
          keyword: this.form.keyword,
          range: Array.isArray(this.form.range) ? this.form.range.slice() : [],
        }
        if (TyphoonStore && typeof TyphoonStore.setActiveEventId === 'function') {
          TyphoonStore.setActiveEventId(nextEv)
        }
        this.page = 1
        this.expandedRowKeys = []
        this.$nextTick(() => this.ensureFirstExpanded())
      },
      reset() {
        this.form = { eventId: '', driver: '', keyword: '', range: [] }
        this.query = { eventId: '', driver: '', keyword: '', range: [] }
        if (TyphoonStore && typeof TyphoonStore.setActiveEventId === 'function') {
          TyphoonStore.setActiveEventId('')
        }
        this.page = 1
        this.expandedRowKeys = []
        this.$nextTick(() => this.ensureFirstExpanded())
      },
      refresh() {
        this.loadTasks()
        this.ensureFirstExpanded()
        ArcoVue.Message.success('已刷新')
      },
      onPageSizeChange(size) {
        this.pageSize = size
        this.page = 1
        this.expandedRowKeys = []
        this.$nextTick(() => this.ensureFirstExpanded())
      },
      // 与预报任务列表一致：点击整行切换展开，展开图标由表格自身处理
      onRowClick(record, ev) {
        if (ev && ev.target && ev.target.closest && ev.target.closest('.arco-table-expand-btn, a, button')) return
        this.expandedRowKeys = this.expandedRowKeys.includes(record.key)
          ? this.expandedRowKeys.filter((key) => key !== record.key)
          : this.expandedRowKeys.concat(record.key)
      },
      openStation(row, station) {
        this.selected = { taskKey: row.key, stationKey: station.key }
        this.drawerVisible = true
      },
      unlink(row) {
        ArcoVue.Modal.confirm({
          title: '解除关联',
          content: '解除后该任务不再显示于预报数据，预报调度任务本身仍保留，可随时通过「重新关联任务」恢复。',
          okText: '解除关联',
          cancelText: '取消',
          onOk: () => {
            Store.hideDispatch(row.key)
            this.loadTasks()
            this.ensureFirstExpanded()
            ArcoVue.Message.success('已解除关联')
          },
        })
      },
      openRelinkModal() {
        this.loadTasks()
        this.relinkEventId = this.query.eventId || ''
        this.relinkSelectedKeys = []
        this.relinkVisible = true
      },
      onRelinkEventChange() {
        this.relinkSelectedKeys = []
      },
      relinkOne(row) {
        const count = Store.relinkDispatch([row.key])
        if (count) {
          this.loadTasks()
          this.relinkSelectedKeys = this.relinkSelectedKeys.filter((key) => key !== row.key)
          this.ensureFirstExpanded()
          ArcoVue.Message.success('已重新关联「' + row.name + '」')
        }
      },
      relinkBatch() {
        if (!this.relinkSelectedKeys.length) return
        const validIds = this.modalUnlinkedTasks
          .map((item) => item.key)
          .filter((key) => this.relinkSelectedKeys.includes(key))
        const count = Store.relinkDispatch(validIds)
        if (count) {
          this.loadTasks()
          this.relinkSelectedKeys = []
          this.ensureFirstExpanded()
          ArcoVue.Message.success('已重新关联 ' + count + ' 条预报任务')
        }
      },
      exportSummary() {
        if (!this.filtered.length) {
          ArcoVue.Message.warning('当前筛选结果为空，无可导出数据')
          return
        }
        Store.downloadCsv('预报数据汇总.csv', [Store.SUMMARY_HEADER, ...this.filtered.map((item) => Store.summaryRow(item))])
        ArcoVue.Message.success('汇总数据已开始下载')
      },
      exportProcess(row) {
        Store.downloadCsv(row.no + '-水位过程.csv', [
          ['任务编号', row.no], ['任务名称', row.name], ['预报方式', Store.driverLabel(row.driver)],
          ['起报时间', row.issueTime], ['预报起止', row.startTime + ' 至 ' + row.endTime], [],
          ['时间'].concat(this.stations.map((station) => station.name + '（m）')).concat(['数据段']),
          ...Store.processRows(row),
        ])
        ArcoVue.Message.success('过程数据已开始下载')
      },
      goResult(row) {
        window.location.href = './field-forecast-result.html?task=' + encodeURIComponent(row.key)
      },
      goDispatchTasks() {
        window.location.href = './forecast2-tasks.html'
      },
    },
    template: `
      <div class="fw-page fw-forecast">
        <a-card class="general-card pro-page-card">
          <a-row class="pro-search-panel">
            <a-col :flex="isNarrow ? '100%' : 1">
              <a-form class="pro-search-form" :model="form" :layout="isNarrow ? 'vertical' : 'horizontal'" :label-col-props="isNarrow ? undefined : { flex: '6em' }" :wrapper-col-props="isNarrow ? undefined : { flex: 1 }" label-align="left">
                <a-row :gutter="16">
                  <a-col :xs="24" :sm="12" :md="8">
                    <a-form-item field="eventId" label="洪水场次">
                      <a-select v-model="form.eventId" :options="eventOptions" placeholder="全部场次" allow-clear allow-search @change="search" />
                    </a-form-item>
                  </a-col>
                  <a-col :xs="24" :sm="12" :md="8">
                    <a-form-item field="driver" label="预报方式">
                      <a-select v-model="form.driver" :options="driverOptions" placeholder="全部" allow-clear />
                    </a-form-item>
                  </a-col>
                  <a-col :xs="24" :sm="12" :md="8">
                    <a-form-item field="keyword" label="预报任务">
                      <a-input v-model="form.keyword" placeholder="任务名称或编号" allow-clear @press-enter="search" />
                    </a-form-item>
                  </a-col>
                  <a-col :xs="24" :sm="12" :md="8">
                    <a-form-item field="range" label="起报日期">
                      <a-range-picker v-model="form.range" style="width: 100%" />
                    </a-form-item>
                  </a-col>
                </a-row>
              </a-form>
            </a-col>
            <a-col :flex="isNarrow ? '100%' : 'none'" class="pro-search-actions" :class="{ 'is-mobile': isNarrow }">
              <a-button type="primary" @click="search"><template #icon><icon-search /></template>查询</a-button>
              <a-button @click="reset">重置</a-button>
            </a-col>
          </a-row>
        </a-card>

        <a-card class="general-card pro-page-card">
          <div class="pro-toolbar">
            <h2 class="pro-menu-title">预报数据</h2>
            <div class="pro-toolbar-right">
              <a-button :type="scopedUnlinkedTasks.length ? 'outline' : 'secondary'" @click="openRelinkModal">
                重新关联任务<template v-if="scopedUnlinkedTasks.length">（{{ scopedUnlinkedTasks.length }}）</template>
              </a-button>
              <a-button @click="goDispatchTasks">预报调度任务</a-button>
              <a-button :disabled="!filtered.length" @click="exportSummary"><template #icon><icon-download /></template>导出汇总</a-button>
              <a-tooltip content="刷新">
                <a-button class="pro-toolbar-icon-btn" @click="refresh"><template #icon><icon-refresh /></template></a-button>
              </a-tooltip>
            </div>
          </div>
          <a-table
            v-model:expanded-keys="expandedRowKeys"
            :columns="columns"
            :data="pagedRows"
            :pagination="false"
            :bordered="false"
            :scroll="{ x: 1320 }"
            :expandable="{ width: 40 }"
            row-key="key"
            @row-click="onRowClick"
          >
            <template #name="{ record }">
              <a class="fwf-station-name" @click="goResult(record)">{{ record.name }}</a>
            </template>
            <template #eventName="{ record }">
              <a-tag v-if="record.eventId" size="small" color="arcoblue">{{ eventLabelOf(record) }}</a-tag>
              <span v-else>—</span>
            </template>
            <template #range="{ record }">
              <div class="fw-cell-main">{{ record.startTime }} 至 {{ record.endTime }}</div>
              <div class="fw-cell-sub">预见期 {{ futureHours }} h · 起报前 {{ pastHours }} h 实测</div>
            </template>
            <template #driver="{ record }">
              <a-tag :color="driverMap[record.driver].color" size="small">{{ driverMap[record.driver].label }}</a-tag>
            </template>
            <template #pusher="{ record }">{{ pusherOf(record) }}</template>
            <template #operations="{ record }">
              <a-space :size="0">
                <a-button type="text" size="small" @click="exportProcess(record)">导出过程</a-button>
                <a-button type="text" size="small" status="danger" @click="unlink(record)">解除关联</a-button>
              </a-space>
            </template>
            <template #expand-row="{ record }">
              <div class="fwf-expand" @click.stop>
                <div class="fw-batch-head"><span class="fw-batch-title">重要水位站预报极值</span><span class="fw-batch-sub">点击站点查看水位过程</span></div>
                <a-table row-key="key" size="small" :columns="stationColumns" :data="stationRows(record)" :pagination="false" :bordered="false" :scroll="{ x: 840 }">
                  <template #name="{ record: row }"><a class="fwf-station-name" @click="openStation(record, row)">{{ row.name }}站</a></template>
                  <template #min="{ record: row }">{{ row.min.toFixed(2) }}</template>
                  <template #max="{ record: row }"><span class="fw-kv-value is-primary">{{ row.max.toFixed(2) }}</span></template>
                  <template #state="{ record: row }"><a-tag :color="stateText[row.state].color" size="small">{{ stateText[row.state].label }}</a-tag></template>
                </a-table>
              </div>
            </template>
          </a-table>

          <div class="fw-list-footer">
            <span class="fw-list-total">{{ rangeText }}</span>
            <a-pagination
              v-model:current="page"
              :total="filtered.length"
              :page-size="pageSize"
              show-page-size
              :page-size-options="[10, 20, 50]"
              @page-size-change="onPageSizeChange"
            />
          </div>
        </a-card>

        <a-drawer v-model:visible="drawerVisible" :width="drawerWidth" :footer="false" unmount-on-close>
          <template #title>{{ selectedStation ? selectedStation.name + '站 水位过程' : '水位过程' }}</template>
          <div v-if="selectedTask && selectedStation" class="fw-detail">
            <section class="fw-detail-section">
              <div class="fw-kv-grid">
                <div class="fw-kv"><span class="fw-kv-label">预报任务</span><span class="fw-kv-value">{{ selectedTask.name }} · {{ selectedTask.no }}</span></div>
                <div class="fw-kv"><span class="fw-kv-label">预报方式</span><span class="fw-kv-value">{{ driverMap[selectedTask.driver].label }}</span></div>
                <div class="fw-kv"><span class="fw-kv-label">起报时间</span><span class="fw-kv-value">{{ selectedTask.issueTime }}</span></div>
                <div class="fw-kv"><span class="fw-kv-label">预报时段</span><span class="fw-kv-value">{{ selectedTask.startTime }} 至 {{ selectedTask.endTime }}</span></div>
                <div class="fw-kv"><span class="fw-kv-label">最低预报水位</span><span class="fw-kv-value">{{ selectedExtreme.min.toFixed(2) }} m · {{ selectedExtreme.minTime }}</span></div>
                <div class="fw-kv"><span class="fw-kv-label">最高预报水位</span><span class="fw-kv-value is-primary">{{ selectedExtreme.max.toFixed(2) }} m · {{ selectedExtreme.maxTime }}</span></div>
                <div class="fw-kv"><span class="fw-kv-label">警戒 / 保证</span><span class="fw-kv-value">{{ selectedStation.warn.toFixed(2) }} m / {{ selectedStation.ensure.toFixed(2) }} m</span></div>
                <div class="fw-kv"><span class="fw-kv-label">状态</span><span class="fw-kv-value"><a-tag :color="stateText[selectedExtreme.state].color" size="small">{{ stateText[selectedExtreme.state].label }}</a-tag></span></div>
              </div>
            </section>

            <section class="fw-detail-section">
              <h4 class="fw-detail-title">水位过程</h4>
              <field-forecast-chart :record="selectedTask" :station-key="selectedStation.key" />
              <div class="fw-chart-legend">
                <span><i class="is-solid"></i>预报水位</span>
                <span><i class="is-dashed"></i>实测水位</span>
                <span><i class="is-warn"></i>警戒</span>
                <span><i class="is-ensure"></i>保证</span>
                <span>阈值来源：{{ selectedStation.thresholdSource }}</span>
              </div>
            </section>

            <section class="fw-detail-section">
              <h4 class="fw-detail-title">过程数据</h4>
              <a-table :columns="processColumns" :data="processRows" :pagination="{ pageSize: 12 }" :bordered="false" size="small" row-key="time">
                <template #segment="{ record }"><a-tag :color="record.forecast ? 'arcoblue' : 'orange'" size="small">{{ record.forecast ? '预报' : '实测' }}</a-tag></template>
              </a-table>
            </section>
          </div>
        </a-drawer>

        <a-modal
          v-model:visible="relinkVisible"
          title="重新关联预报任务"
          :width="isNarrow ? '100%' : 860"
          :footer="false"
          unmount-on-close
        >
          <div style="display:flex;align-items:center;justify-content:space-between;flex-wrap:wrap;gap:12px;margin-bottom:12px;">
            <div style="display:flex;align-items:center;gap:8px;">
              <span style="white-space:nowrap;color:var(--color-text-2);">洪水场次：</span>
              <a-select
                v-model="relinkEventId"
                :options="eventOptions"
                placeholder="全部场次"
                allow-clear
                allow-search
                style="width:220px;"
                @change="onRelinkEventChange"
              />
            </div>
            <a-button type="primary" :disabled="!relinkSelectedKeys.length" @click="relinkBatch">
              批量重新关联<template v-if="relinkSelectedKeys.length">（{{ relinkSelectedKeys.length }}）</template>
            </a-button>
          </div>

          <a-table
            v-if="modalUnlinkedTasks.length"
            v-model:selected-keys="relinkSelectedKeys"
            :row-selection="relinkRowSelection"
            :columns="relinkColumns"
            :data="modalUnlinkedTasks"
            :pagination="{ pageSize: 8 }"
            :bordered="false"
            :scroll="{ x: 760 }"
            size="small"
            row-key="key"
          >
            <template #name="{ record }">
              <div class="fw-cell-main">{{ record.name }}</div>
              <div class="fw-cell-sub">{{ record.no }}</div>
            </template>
            <template #eventName="{ record }">
              <a-tag v-if="record.eventId" size="small" color="arcoblue">{{ eventLabelOf(record) }}</a-tag>
              <span v-else>—</span>
            </template>
            <template #driver="{ record }">
              <a-tag :color="driverMap[record.driver].color" size="small">{{ driverMap[record.driver].label }}</a-tag>
            </template>
            <template #unlinkedAt="{ record }">{{ record.unlinkedAt || '—' }}</template>
            <template #operations="{ record }">
              <a-button type="text" size="small" @click="relinkOne(record)">重新关联</a-button>
            </template>
          </a-table>
          <a-empty v-else :description="relinkEventId ? '本场次暂无已解除关联的预报调度任务' : '暂无已解除关联的预报调度任务'" />
        </a-modal>
      </div>
    `,
  }

  mountProPage({
    pageKey: cfg.pageKey,
    title: cfg.title,
    pageComponent: ForecastDataPage,
    breadcrumb: true,
  })
})()
