;(function () {
  const D = window.FieldWorkData
  const cfg = window.FieldWorkPage || { pageKey: 'field/forecast', title: '预报数据' }

  const STATUS = {
    published: { label: '已发布', color: 'green' },
    running: { label: '计算中', color: 'arcoblue' },
  }

  function round2(value) {
    return Math.round(value * 100) / 100
  }

  function addHours(text, hours) {
    const date = new Date(String(text).replace(/-/g, '/'))
    date.setHours(date.getHours() + hours)
    return D.stamp(date)
  }

  // 原型示意数据：预报批次、洪峰与精度用于演示，不代表真实预报成果
  const SEED = [
    { id: 'fc-1', batch: 'FB20261126001', name: '四明湖水库', scope: '四明湖水库 72h 入库洪水预报', type: '水库', startTime: '2026-11-26 08:00', hours: 72, current: 16.82, peak: 17.35, limit: 16.70, flow: 320, accuracy: 92.6, status: 'published', publisher: '市水文站', rainIntensity: 8.6, rainfall: 96.4 },
    { id: 'fc-2', batch: 'FB20261126002', name: '姚江平原', scope: '姚江平原 48h 水位预报', type: '平原', startTime: '2026-11-26 08:00', hours: 48, current: 3.72, peak: 3.92, limit: 3.80, flow: 460, accuracy: 90.8, status: 'published', publisher: '市水文站', rainIntensity: 7.2, rainfall: 78.6 },
    { id: 'fc-3', batch: 'FB20261126003', name: '城区内河', scope: '城区内河 24h 水位预报', type: '平原', startTime: '2026-11-26 08:00', hours: 24, current: 3.18, peak: 3.35, limit: 3.50, flow: 96, accuracy: 93.4, status: 'published', publisher: '市水文站', rainIntensity: 6.4, rainfall: 62.5 },
    { id: 'fc-4', batch: 'FB20261126004', name: '梁辉水库', scope: '梁辉水库 48h 入库洪水预报', type: '水库', startTime: '2026-11-26 08:00', hours: 48, current: 68.50, peak: 68.95, limit: 68.80, flow: 96, accuracy: 91.2, status: 'published', publisher: '市水文站', rainIntensity: 7.8, rainfall: 82.3 },
    { id: 'fc-5', batch: 'FB20261126005', name: '陆埠水库', scope: '陆埠水库 48h 入库洪水预报', type: '水库', startTime: '2026-11-26 08:00', hours: 48, current: 45.20, peak: 45.55, limit: 46.00, flow: 72, accuracy: 90.5, status: 'published', publisher: '市水文站', rainIntensity: 6.9, rainfall: 70.8 },
    { id: 'fc-6', batch: 'FB20261125006', name: '双溪口水库', scope: '双溪口水库 48h 入库洪水预报', type: '水库', startTime: '2026-11-25 20:00', hours: 48, current: 102.40, peak: 102.88, limit: 103.20, flow: 58, accuracy: 89.8, status: 'published', publisher: '市水文站', rainIntensity: 6.2, rainfall: 64.1 },
    { id: 'fc-7', batch: 'FB20261126007', name: '慈江', scope: '慈江 24h 水位预报', type: '平原', startTime: '2026-11-26 08:00', hours: 24, current: 3.15, peak: 3.28, limit: 3.70, flow: 120, accuracy: 92.1, status: 'published', publisher: '市水文站', rainIntensity: 5.8, rainfall: 48.2 },
    { id: 'fc-8', batch: 'FB20261126008', name: '牟山湖', scope: '牟山湖 48h 水位预报', type: '平原', startTime: '2026-11-26 08:00', hours: 48, current: 2.86, peak: 2.95, limit: 2.90, flow: 88, accuracy: 88.9, status: 'running', publisher: '市水文站', rainIntensity: 6.6, rainfall: 66.7 },
  ]

  const clone = (value) => JSON.parse(JSON.stringify(value))

  const ForecastDataPage = {
    name: 'ForecastDataPage',
    mixins: [D.narrowMixin],
    data() {
      return {
        statusMap: STATUS,
        list: clone(SEED),
        typeOptions: [
          { label: '水库', value: '水库' },
          { label: '平原', value: '平原' },
        ],
        statusOptions: [
          { label: '已发布', value: 'published' },
          { label: '计算中', value: 'running' },
        ],
        form: { type: '', name: '', date: '', status: '' },
        query: { type: '', name: '', date: '', status: '' },
        selectedId: '',
        drawerVisible: false,
      }
    },
    computed: {
      nameOptions() {
        return this.list.map((item) => ({ label: item.name, value: item.name }))
      },
      filtered() {
        return this.list.filter((item) => {
          if (this.query.type && item.type !== this.query.type) return false
          if (this.query.name && item.name !== this.query.name) return false
          if (this.query.date && item.startTime.slice(0, 10) !== this.query.date) return false
          if (this.query.status && item.status !== this.query.status) return false
          return true
        })
      },
      selected() {
        return this.list.find((item) => item.id === this.selectedId) || null
      },
      stats() {
        const published = this.list.filter((item) => item.status === 'published')
        const over = published.filter((item) => this.exceedOf(item) > 0)
        const avg = published.length
          ? Math.round(published.reduce((sum, item) => sum + item.accuracy, 0) / published.length * 10) / 10
          : 0
        return [
          { label: '有效预报', value: published.length, unit: '条', extra: '已完成计算并发布', tone: 'primary' },
          { label: '超警 / 超汛限预报', value: over.length, unit: '条', extra: '按预报最高值与警戒、汛限对比', tone: 'danger' },
          { label: '最长预见期', value: 72, unit: 'h', extra: '四明湖水库入库洪水预报', tone: 'warning' },
          { label: '平均精度', value: avg, unit: '%', extra: '已发布预报的精度评定均值', tone: 'success' },
        ]
      },
      columns() {
        return [
          { title: '预报批次', dataIndex: 'batch', width: 155 },
          { title: '预报对象', dataIndex: 'name', width: 125, slotName: 'name' },
          { title: '类型', dataIndex: 'type', width: 80, slotName: 'type' },
          { title: '起报时间', dataIndex: 'startTime', width: 150 },
          { title: '预见期', dataIndex: 'hours', width: 85, slotName: 'hours' },
          { title: '洪峰预报', dataIndex: 'peak', width: 125, slotName: 'peak' },
          { title: '峰现时间', dataIndex: 'peakTime', width: 150, slotName: 'peakTime' },
          { title: '当前水位', dataIndex: 'current', width: 105, slotName: 'current' },
          { title: '超警 / 超汛限', dataIndex: 'exceed', width: 125, slotName: 'exceed' },
          { title: '精度', dataIndex: 'accuracy', width: 85, slotName: 'accuracy' },
          { title: '状态', dataIndex: 'status', width: 90, slotName: 'status' },
          { title: '操作', dataIndex: 'operations', width: 80, fixed: 'right', slotName: 'operations' },
        ]
      },
      tableScrollX() {
        return 1290
      },
      drawerWidth() {
        return this.isNarrow ? '100%' : 800
      },
      series() {
        if (!this.selected) return []
        const record = this.selected
        const fractions = [0, 0.18, 0.4, 0.62, 0.84, 1, 0.95, 0.87, 0.78, 0.69, 0.6, 0.52, 0.46]
        const step = Math.max(1, Math.round(record.hours / 12))
        return fractions.map((fraction, index) => ({
          time: addHours(record.startTime, step * index),
          forecast: round2(record.current + (record.peak - record.current) * fraction),
          observed: record.status === 'running' || index > 6
            ? null
            : round2(record.current + (record.peak - record.current) * fraction * 0.94 - (index % 2 ? 0.02 : 0)),
          flow: Math.round(record.flow * Math.max(fraction, 0.08)),
        }))
      },
      processRows() {
        return this.series.filter((row, index) => index % 2 === 0).map((row) => ({
          ...row,
          diff: row.observed === null ? null : round2(row.forecast - row.observed),
        }))
      },
      chartPoints() {
        if (!this.series.length) return { forecast: '', observed: '', range: '' }
        const values = []
        this.series.forEach((row) => {
          values.push(row.forecast)
          if (row.observed !== null) values.push(row.observed)
        })
        const min = Math.min.apply(null, values)
        const max = Math.max.apply(null, values)
        const pad = Math.max((max - min) * 0.15, 0.05)
        const low = min - pad
        const high = max + pad
        const toPoint = (list, key) => {
          const valid = list.map((row, index) => ({ index, value: row[key] })).filter((item) => item.value !== null)
          if (!valid.length) return ''
          return valid.map((item) => {
            const x = 8 + (item.index / (list.length - 1)) * 624
            const y = 168 - ((item.value - low) / (high - low)) * 150
            return round2(x) + ',' + round2(y)
          }).join(' ')
        }
        return {
          forecast: toPoint(this.series, 'forecast'),
          observed: toPoint(this.series, 'observed'),
          range: low.toFixed(2) + ' ~ ' + high.toFixed(2) + ' m',
        }
      },
    },
    methods: {
      peakTimeOf(record) {
        return addHours(record.startTime, record.hours / 2)
      },
      exceedOf(record) {
        return round2(record.peak - record.limit)
      },
      search() {
        this.query = { ...this.form }
      },
      reset() {
        this.form = { type: '', name: '', date: '', status: '' }
        this.query = { type: '', name: '', date: '', status: '' }
      },
      refresh() {
        this.list = clone(SEED)
        ArcoVue.Message.success('已刷新')
      },
      openDetail(record) {
        this.selectedId = record.id
        this.drawerVisible = true
      },
      detailStats(record) {
        if (!record) return []
        return [
          { label: '最大雨强', value: record.rainIntensity.toFixed(1), unit: 'mm/h' },
          { label: '累计面雨量', value: record.rainfall.toFixed(1), unit: 'mm' },
          { label: '洪峰流量', value: String(record.flow), unit: 'm³/s' },
          { label: '峰现时间', value: this.peakTimeOf(record), unit: '' },
          { label: record.type === '水库' ? '最高库水位' : '最高水位', value: record.peak.toFixed(2), unit: 'm' },
          { label: '警戒 / 汛限', value: record.limit.toFixed(2), unit: 'm' },
        ]
      },
    },
    template: `
      <div class="fw-page fw-forecast">
        <a-card class="general-card pro-page-card">
          <div class="fw-stats">
            <div v-for="(s, index) in stats" :key="index" class="fw-stat" :class="s.tone ? 'is-' + s.tone : ''">
              <span class="fw-stat-label"><i class="fw-stat-dot"></i>{{ s.label }}</span>
              <span class="fw-stat-value">{{ s.value }}<em>{{ s.unit }}</em></span>
              <span class="fw-stat-extra">{{ s.extra }}</span>
            </div>
          </div>
        </a-card>

        <a-card class="general-card pro-page-card fw-search-card">
          <a-form class="pro-search-form" :model="form" layout="horizontal" :label-col-props="{ flex: '6em' }" :wrapper-col-props="{ flex: 1 }" label-align="left">
            <a-row :gutter="16">
              <a-col :xs="24" :sm="12" :md="6">
                <a-form-item field="type" label="预报类型">
                  <a-select v-model="form.type" :options="typeOptions" placeholder="全部" allow-clear />
                </a-form-item>
              </a-col>
              <a-col :xs="24" :sm="12" :md="6">
                <a-form-item field="name" label="预报对象">
                  <a-select v-model="form.name" :options="nameOptions" placeholder="全部" allow-clear allow-search />
                </a-form-item>
              </a-col>
              <a-col :xs="24" :sm="12" :md="6">
                <a-form-item field="date" label="起报日期">
                  <a-date-picker v-model="form.date" value-format="YYYY-MM-DD" style="width: 100%" placeholder="请选择日期" />
                </a-form-item>
              </a-col>
              <a-col :xs="24" :sm="12" :md="6">
                <a-form-item field="status" label="状态">
                  <a-select v-model="form.status" :options="statusOptions" placeholder="全部" allow-clear />
                </a-form-item>
              </a-col>
            </a-row>
          </a-form>
          <div class="fw-search-actions">
            <div class="fw-search-buttons">
              <a-button type="primary" @click="search"><template #icon><icon-search /></template>查询</a-button>
              <a-button @click="reset">重置</a-button>
            </div>
          </div>
        </a-card>

        <a-card class="general-card pro-page-card">
          <div class="fw-card-head">
            <h3 class="fw-card-title">预报成果<span class="fw-count">{{ filtered.length }} 条</span></h3>
            <div class="fw-card-extra">
              <a-button @click="refresh"><template #icon><icon-refresh /></template>刷新</a-button>
            </div>
          </div>
          <a-table
            :columns="columns"
            :data="filtered"
            :pagination="{ pageSize: 8 }"
            :bordered="false"
            :scroll="{ x: tableScrollX }"
            row-key="id"
          >
            <template #name="{ record }">
              <div class="fw-cell-main">{{ record.name }}</div>
              <div class="fw-cell-sub">{{ record.scope }}</div>
            </template>
            <template #type="{ record }">
              <a-tag :color="record.type === '水库' ? 'cyan' : 'arcoblue'" size="small">{{ record.type }}</a-tag>
            </template>
            <template #hours="{ record }">{{ record.hours }} h</template>
            <template #peak="{ record }">
              <span class="fw-kv-value is-primary">{{ record.peak.toFixed(2) }}</span>
              <span class="fw-text-muted"> m</span>
            </template>
            <template #peakTime="{ record }">{{ peakTimeOf(record) }}</template>
            <template #current="{ record }">{{ record.current.toFixed(2) }} m</template>
            <template #exceed="{ record }">
              <a-tag v-if="exceedOf(record) > 0" color="red" size="small">{{ record.type === '水库' ? '超汛限' : '超警' }} {{ exceedOf(record).toFixed(2) }} m</a-tag>
              <a-tag v-else color="green" size="small">正常</a-tag>
            </template>
            <template #accuracy="{ record }">{{ record.accuracy.toFixed(1) }}%</template>
            <template #status="{ record }">
              <a-tag :color="statusMap[record.status].color" size="small">{{ statusMap[record.status].label }}</a-tag>
            </template>
            <template #operations="{ record }">
              <a-button type="text" size="small" @click="openDetail(record)">查看</a-button>
            </template>
          </a-table>
        </a-card>

        <a-drawer v-model:visible="drawerVisible" :width="drawerWidth" title="预报成果详情" :footer="false" unmount-on-close>
          <div v-if="selected" class="fw-detail">
            <section class="fw-detail-section">
              <h4 class="fw-detail-title">预报信息</h4>
              <div class="fw-kv-grid">
                <div class="fw-kv"><span class="fw-kv-label">预报批次</span><span class="fw-kv-value">{{ selected.batch }}</span></div>
                <div class="fw-kv"><span class="fw-kv-label">预报对象</span><span class="fw-kv-value">{{ selected.name }}</span></div>
                <div class="fw-kv"><span class="fw-kv-label">预报类型</span><span class="fw-kv-value">{{ selected.type }}</span></div>
                <div class="fw-kv"><span class="fw-kv-label">起报时间</span><span class="fw-kv-value">{{ selected.startTime }}</span></div>
                <div class="fw-kv"><span class="fw-kv-label">预见期</span><span class="fw-kv-value">{{ selected.hours }} 小时</span></div>
                <div class="fw-kv"><span class="fw-kv-label">预报发布</span><span class="fw-kv-value">{{ selected.publisher }}</span></div>
                <div class="fw-kv"><span class="fw-kv-label">精度评定</span><span class="fw-kv-value">{{ selected.accuracy.toFixed(1) }}%</span></div>
                <div class="fw-kv"><span class="fw-kv-label">状态</span><span class="fw-kv-value">{{ statusMap[selected.status].label }}</span></div>
                <div class="fw-kv is-wide"><span class="fw-kv-label">预报范围</span><span class="fw-kv-value">{{ selected.scope }}</span></div>
              </div>
            </section>

            <section class="fw-detail-section">
              <h4 class="fw-detail-title">预报与实测过程</h4>
              <div class="fw-chart-box">
                <svg viewBox="0 0 640 180" role="img" aria-label="预报与实测水位过程">
                  <line v-for="n in 4" :key="n" x1="8" :x2="632" :y1="18 + (n - 1) * 50" :y2="18 + (n - 1) * 50" stroke="var(--color-border-2)" stroke-dasharray="3 4" stroke-width="1" />
                  <polyline :points="chartPoints.forecast" fill="none" stroke="rgb(37, 99, 235)" stroke-width="2" stroke-linejoin="round" />
                  <polyline v-if="chartPoints.observed" :points="chartPoints.observed" fill="none" stroke="#f59e0b" stroke-width="2" stroke-dasharray="6 4" stroke-linejoin="round" />
                </svg>
              </div>
              <div class="fw-chart-legend">
                <span><i class="is-solid"></i>预报水位</span>
                <span><i class="is-dashed"></i>实测水位</span>
                <span>纵轴范围：{{ chartPoints.range }}</span>
              </div>
            </section>

            <section class="fw-detail-section">
              <h4 class="fw-detail-title">过程数据</h4>
              <a-table
                :columns="[{ title: '时间', dataIndex: 'time', width: 150 }, { title: '预报水位（m）', dataIndex: 'forecast', width: 120 }, { title: '实测水位（m）', dataIndex: 'observed', width: 120, slotName: 'observed' }, { title: '预报流量（m³/s）', dataIndex: 'flow', width: 130 }, { title: '偏差（m）', dataIndex: 'diff', width: 100, slotName: 'diff' }]"
                :data="processRows"
                :pagination="false"
                :bordered="false"
                :scroll="{ x: 620 }"
                row-key="time"
              >
                <template #observed="{ record }">{{ record.observed === null ? '—' : record.observed.toFixed(2) }}</template>
                <template #diff="{ record }">
                  <span v-if="record.diff === null">—</span>
                  <span v-else :class="Math.abs(record.diff) > 0.1 ? 'fw-kv-value is-warning' : 'fw-kv-value is-success'">{{ record.diff > 0 ? '+' : '' }}{{ record.diff.toFixed(2) }}</span>
                </template>
              </a-table>
            </section>

            <section class="fw-detail-section">
              <h4 class="fw-detail-title">统计摘要</h4>
              <div class="fw-kv-grid">
                <div v-for="(item, index) in detailStats(selected)" :key="index" class="fw-kv">
                  <span class="fw-kv-label">{{ item.label }}</span>
                  <span class="fw-kv-value">{{ item.value }} {{ item.unit }}</span>
                </div>
              </div>
            </section>
          </div>
        </a-drawer>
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
