;(function () {
  const Store = window.FieldForecastStore
  const query = new URLSearchParams(location.search)
  const cfg = window.FieldWorkPage || { pageKey: 'field/forecast-result', title: '预报成果' }

  // 平原预报关联成果查看：无审批流程
  const ResultPage = {
    name: 'FieldForecastResultPage',
    components: { FieldForecastChart: window.FieldForecastChart },
    mixins: [window.FieldWorkData.narrowMixin],
    data() {
      return {
        driverMap: Store.DRIVER,
        stateText: Store.STATE_TEXT,
        stations: Store.STATIONS,
        taskKey: query.get('task') || '',
        tasks: Store.dispatchTasks(),
        extremeColumns: [
          { title: '站点', dataIndex: 'name', width: 110 },
          { title: '最低预报水位（m）', dataIndex: 'min', width: 150, slotName: 'min' },
          { title: '最高预报水位（m）', dataIndex: 'max', width: 150, slotName: 'max' },
          { title: '最高出现时间', dataIndex: 'maxTime', width: 160 },
          { title: '警戒（m）', dataIndex: 'warn', width: 100 },
          { title: '保证（m）', dataIndex: 'ensure', width: 100 },
          { title: '状态', dataIndex: 'state', width: 95, slotName: 'state' },
        ],
      }
    },
    computed: {
      sorted() {
        return this.tasks.slice().sort((a, b) => b.issueTime.localeCompare(a.issueTime))
      },
      taskOptions() {
        return this.sorted.map((item) => ({
          label: item.no + ' · 起报 ' + item.issueTime + ' · ' + Store.driverLabel(item.driver),
          value: item.key,
        }))
      },
      record() {
        return this.sorted.find((item) => item.key === this.taskKey) || null
      },
      rows() {
        if (!this.record) return []
        return this.stations.map((station) => ({ key: station.key, name: station.name, warn: station.warn, ensure: station.ensure, ...Store.extremes(this.record, station) }))
      },
    },
    created() {
      if (!this.sorted.some((item) => item.key === this.taskKey)) {
        this.taskKey = this.sorted[0] ? this.sorted[0].key : ''
      }
    },
    methods: {
      refresh() {
        this.tasks = Store.dispatchTasks()
        if (!this.sorted.some((item) => item.key === this.taskKey)) {
          this.taskKey = this.sorted[0] ? this.sorted[0].key : ''
        }
      },
      unlink() {
        if (!this.record) return
        ArcoVue.Modal.confirm({
          title: '解除关联',
          content: '解除后该任务不再显示于预报数据，预报调度任务本身仍保留。',
          okText: '解除关联',
          cancelText: '取消',
          onOk: () => {
            Store.hideDispatch(this.record.key)
            this.refresh()
            ArcoVue.Message.success('已解除关联')
            if (!this.record) window.location.href = './field-forecast-data.html'
          },
        })
      },
      exportResult() {
        if (!this.record) return
        const record = this.record
        const header = ['时间'].concat(this.stations.map((station) => station.name + '（m）')).concat(['数据段'])
        Store.downloadCsv(record.no + '-预报成果.csv', [
          ['任务编号', record.no],
          ['任务名称', record.name],
          ['预报方式', Store.driverLabel(record.driver)],
          ['起报时间', record.issueTime],
          ['预报起止', record.startTime + ' 至 ' + record.endTime],
          ['关联时间', record.linkedAt || '—'],
          [],
          ['站点', '最低预报水位(m)', '最低出现时间', '最高预报水位(m)', '最高出现时间', '警戒(m)', '保证(m)', '状态'],
          ...this.rows.map((row) => [row.name, row.min.toFixed(2), row.minTime, row.max.toFixed(2), row.maxTime, row.warn.toFixed(2), row.ensure.toFixed(2), this.stateText[row.state].label]),
          [],
          header,
          ...Store.processRows(record),
        ])
        ArcoVue.Message.success('预报成果已开始下载')
      },
      goBack() {
        window.location.href = './field-forecast-data.html'
      },
      goData() {
        window.location.href = './field-forecast-data.html'
      },
    },
    template: `
      <div class="fw-page fwf-result">
        <div class="fwf-toolbar">
          <a-button @click="goBack"><template #icon><icon-left /></template>返回预报数据</a-button>
          <a-space wrap>
            <a-button :disabled="!record" status="danger" @click="unlink">解除关联</a-button>
            <a-button :disabled="!record" @click="exportResult"><template #icon><icon-download /></template>导出成果</a-button>
            <a-button @click="goData">预报数据</a-button>
            <a-button @click="refresh"><template #icon><icon-refresh /></template>刷新</a-button>
          </a-space>
        </div>

        <a-card class="general-card pro-page-card">
          <div class="pro-toolbar">
            <h2 class="pro-menu-title">{{ record ? record.name : '预报成果' }}<span v-if="record" class="fw-count">{{ record.no }}</span></h2>
            <div class="pro-toolbar-right">
              <a-tag v-if="record" :color="driverMap[record.driver].color">{{ driverMap[record.driver].label }}</a-tag>
            </div>
          </div>
          <a-form layout="vertical">
            <a-form-item label="预报任务">
              <a-select v-model="taskKey" :options="taskOptions" allow-search placeholder="选择预报任务" />
            </a-form-item>
          </a-form>
          <div v-if="record" class="fw-kv-grid">
            <div class="fw-kv"><span class="fw-kv-label">预报方式</span><span class="fw-kv-value">{{ driverMap[record.driver].label }}</span></div>
            <div class="fw-kv"><span class="fw-kv-label">关联时间</span><span class="fw-kv-value">{{ record.linkedAt || '—' }}</span></div>
            <div class="fw-kv"><span class="fw-kv-label">起报时间</span><span class="fw-kv-value">{{ record.issueTime }}</span></div>
            <div class="fw-kv"><span class="fw-kv-label">预报起止时间</span><span class="fw-kv-value">{{ record.startTime }} 至 {{ record.endTime }}</span></div>
            <div v-if="record.source" class="fw-kv is-wide"><span class="fw-kv-label">成果来源</span><span class="fw-kv-value">预报调度任务 {{ record.source.taskNo }}<template v-if="record.source.batchId"> / {{ record.source.batchId }}</template></span></div>
          </div>
          <a-empty v-else description="暂无已关联的平原预报" />
        </a-card>

        <template v-if="record">
          <a-card class="general-card pro-page-card">
            <div class="pro-toolbar">
              <h2 class="pro-menu-title">重要水位站预报极值<span class="fw-count">起报后预报段统计</span></h2>
            </div>
            <a-table row-key="key" :columns="extremeColumns" :data="rows" :pagination="false" :bordered="false" :scroll="{ x: 860 }">
              <template #name="{ record: row }"><span>{{ row.name }}站</span></template>
              <template #min="{ record: row }">{{ row.min.toFixed(2) }}</template>
              <template #max="{ record: row }"><span class="fw-kv-value is-primary">{{ row.max.toFixed(2) }}</span></template>
              <template #state="{ record: row }"><a-tag :color="stateText[row.state].color" size="small">{{ stateText[row.state].label }}</a-tag></template>
            </a-table>
          </a-card>

          <a-card class="general-card pro-page-card">
            <div class="pro-toolbar">
              <h2 class="pro-menu-title">水位过程</h2>
              <div class="pro-toolbar-right fw-chart-legend">
                <span><i class="is-solid"></i>预报水位</span>
                <span><i class="is-dashed"></i>实测水位</span>
                <span><i class="is-warn"></i>警戒</span>
                <span><i class="is-ensure"></i>保证</span>
              </div>
            </div>
            <div class="fwf-chart-grid">
              <div v-for="station in stations" :key="station.key" class="fwf-chart-card">
                <div class="fwf-chart-head">
                  <span class="fwf-chart-title">{{ station.name }}站</span>
                  <span class="fwf-chart-source">{{ station.thresholdSource }}</span>
                </div>
                <field-forecast-chart :record="record" :station-key="station.key" />
              </div>
            </div>
          </a-card>
        </template>
      </div>
    `,
  }

  mountProPage({
    pageKey: cfg.pageKey,
    title: cfg.title,
    pageComponent: ResultPage,
    breadcrumb: true,
  })
})()
