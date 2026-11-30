;(function () {
  const QUALITY_MAP = {
    ok: { label: '正常', color: 'green' },
    missing: { label: '缺测', color: 'orange' },
    error: { label: '服务异常', color: 'red' },
    empty: { label: '无数据', color: 'gray' },
  }

  const ITEM_MAP = {
    level: { label: '水位', unit: 'm', short: '水位' },
    flow: { label: '流量', unit: 'm³/s', short: '流量' },
    rain: { label: '雨量（5分钟）', unit: 'mm', short: '雨量' },
  }

  const TIMES = ['00:00', '01:00', '02:00', '03:00', '04:00', '05:00', '06:00', '07:00', '08:00']
  const DAY = '2026-11-09'

  function series(values) {
    return values.map((v, i) => ({ time: DAY + ' ' + TIMES[i], value: v }))
  }

  function okItem(values, unit) {
    return { state: 'ok', unit: unit, series: series(values) }
  }

  // 点位 → 测项配置。state：ok 正常 / missing 缺测 / error 服务异常 / empty 未配置（无数据）
  const POINTS = [
    {
      code: 'SMH-BQ',
      name: '四明湖坝前站',
      project: '四明湖水库',
      items: {
        level: okItem([3.28, 3.30, 3.33, 3.31, 3.36, 3.38, 3.35, 3.40, 3.42], 'm'),
        flow: { state: 'missing', unit: 'm³/s', series: series([12.4, 12.8, null, null, 13.5, 13.9, null, null, null]) },
        rain: { state: 'error', unit: 'mm', errCode: 'RS-503', series: [] },
      },
    },
    {
      code: 'LH-RK',
      name: '梁辉入库站',
      project: '梁辉水库',
      items: {
        level: okItem([2.92, 2.94, 2.97, 3.01, 3.04, 3.06, 3.08, 3.07, 3.09], 'm'),
        flow: okItem([8.2, 8.6, 9.1, 9.8, 10.4, 10.9, 11.2, 11.0, 11.4], 'm³/s'),
        rain: okItem([0.0, 0.2, 0.6, 1.1, 0.8, 0.4, 0.2, 0.0, 0.0], 'mm'),
      },
    },
    {
      code: 'DP-ZS',
      name: '东排闸上站',
      project: '东排闸',
      items: {
        level: okItem([2.46, 2.47, 2.49, 2.50, 2.52, 2.51, 2.53, 2.55, 2.56], 'm'),
        flow: okItem([34.0, 35.2, 36.8, 38.4, 40.1, 41.0, 40.2, 39.6, 38.9], 'm³/s'),
        rain: { state: 'empty', unit: 'mm', series: [] },
      },
    },
    {
      code: 'MS-YL',
      name: '牟山湖雨量站',
      project: '牟山湖泵站',
      items: {
        level: { state: 'empty', unit: 'm', series: [] },
        flow: { state: 'empty', unit: 'm³/s', series: [] },
        rain: okItem([0.0, 0.0, 0.3, 0.9, 1.6, 2.2, 1.4, 0.6, 0.1], 'mm'),
      },
    },
  ]

  function emptyForm() {
    return { project: '', point: '', item: 'level', range: [] }
  }

  const DEFAULT_FORM = { project: '', point: 'SMH-BQ', item: 'level', range: [] }

  // 导入测站只有档案，没有观测值；测项按设备类型生成空态，不补造曲线。
  function importedItems(station) {
    const items = {}
    ;(station.devices || []).forEach((device) => {
      if (!ITEM_MAP[device.type] || items[device.type]) return
      items[device.type] = { state: 'empty', unit: ITEM_MAP[device.type].unit, series: [] }
    })
    return items
  }

  function loadPoints() {
    const demo = POINTS.map((point) => ({ ...point, demo: true, project: point.project }))
    const ledger = window.MonitoringPrepStore
      ? window.MonitoringPrepStore.loadStations([])
      : ((window.WaterAssetImport && window.WaterAssetImport.stations) || [])
    const imported = ledger
      .filter((station) => !demo.some((point) => point.code === station.code))
      .map((station) => ({
        code: station.code,
        name: station.name,
        project: '',
        category: station.category || 'unknown',
        imported: true,
        items: importedItems(station),
      }))
    return demo.concat(imported)
  }

  const RealtimeMonitoringPage = {
    name: 'RealtimeMonitoringPage',
    data() {
      return {
        qualityMap: QUALITY_MAP,
        itemMap: ITEM_MAP,
        points: loadPoints(),
        form: { ...DEFAULT_FORM },
        searchExpanded: false,
        isMobile: typeof window !== 'undefined' ? window.innerWidth <= 768 : false,
        loading: false,
        loaded: false,
        current: null,
        tablePagination: { current: 1, pageSize: 8, total: 0 },
        tableRows: [],
        baseColumns: [
          { title: '时间', dataIndex: 'time', width: 180 },
          { title: '数值', dataIndex: 'valueText', width: 140, align: 'right' },
          { title: '质量标记', dataIndex: 'quality', width: 120, slotName: 'quality' },
        ],
      }
    },
    computed: {
      projectOptions() {
        const names = []
        this.points.forEach((p) => {
          if (names.indexOf(p.project) === -1) names.push(p.project)
        })
        return names.map((n) => ({ label: n, value: n }))
      },
      pointOptions() {
        return this.points
          .filter((p) => !this.form.project || p.project === this.form.project)
          .map((p) => ({ label: p.name + '（' + p.code + '）', value: p.code }))
      },
      itemOptions() {
        return Object.keys(ITEM_MAP).map((key) => ({ label: ITEM_MAP[key].label, value: key }))
      },
      currentPoint() {
        return this.points.find((p) => p.code === this.form.point) || null
      },
      currentItem() {
        if (!this.loaded || !this.currentPoint) return null
        return this.currentPoint.items[this.form.item] || null
      },
      filteredSeries() {
        const item = this.currentItem
        if (!item || !item.series) return []
        return this.filterByRange(item.series)
      },
      periodText() {
        const range = this.form.range || []
        if (range.length === 2) return this.timeText(range[0]) + ' ~ ' + this.timeText(range[1])
        return this.currentItem && this.currentItem.state === 'empty' ? '暂无观测时段' : '最近 9 个整点'
      },
      emptyDesc() {
        if (this.currentPoint && this.currentPoint.imported) {
          return '该测站由档案导入，尚未接入观测数据；接入物联平台后将在此显示。'
        }
        return '所选点位未配置该测项，或当前条件下无监测数据；请调整点位 / 测项后重试。'
      },
      itemMeta() {
        return ITEM_MAP[this.form.item] || ITEM_MAP.level
      },
      latestCards() {
        if (!this.loaded || !this.currentPoint) return []
        return ['level', 'flow', 'rain'].map((key) => {
          const meta = ITEM_MAP[key]
          const item = this.currentPoint.items[key] || { state: 'empty', unit: meta.unit, series: [] }
          const rows = this.filterByRange(item.series || []).filter((r) => r.value !== null && r.value !== undefined)
          const last = rows.length ? rows[rows.length - 1] : null
          let desc = ''
          if (item.state === 'ok') desc = last ? '数据时间 ' + last.time : '所选时段暂无有效数据'
          else if (item.state === 'missing') desc = '该时段无观测记录，按缺测处理'
          else if (item.state === 'error') desc = '实时服务调用失败，暂无法获取'
          else desc = '该站点未配置该测项'
          return {
            key: key,
            label: meta.label,
            unit: meta.unit,
            state: item.state,
            valueText: item.state === 'ok' && last && last.value !== null ? String(last.value) : '-',
            desc: desc,
          }
        })
      },
      chart() {
        const item = this.currentItem
        const width = 760
        const height = 264
        const pad = { l: 54, r: 20, t: 16, b: 36 }
        const emptyResult = { width, height, pad, yTicks: [], xTicks: [], segments: [], dots: [], hasData: false }
        if (!item || !item.series || !item.series.length) return emptyResult

        const rows = this.filteredSeries
        if (!rows.length) return emptyResult

        const numeric = rows.map((r) => ({ value: r.value })).filter((r) => r.value !== null && r.value !== undefined)
        if (!numeric.length) return emptyResult
        let min = Math.min.apply(null, numeric.map((r) => r.value))
        let max = Math.max.apply(null, numeric.map((r) => r.value))
        if (max === min) {
          max = max + 1
          min = min - 1
        }
        const span = max - min
        max = max + span * 0.12
        min = min - span * 0.12
        const plotW = width - pad.l - pad.r
        const plotH = height - pad.t - pad.b
        const xAt = (i) => (rows.length <= 1 ? pad.l : pad.l + (i / (rows.length - 1)) * plotW)
        const yAt = (v) => pad.t + ((max - v) / (max - min)) * plotH

        const yTicks = []
        for (let i = 0; i <= 4; i++) {
          const v = max - ((max - min) / 4) * i
          yTicks.push({ y: pad.t + (plotH / 4) * i, label: v.toFixed(2) })
        }

        const tickStep = Math.max(1, Math.ceil((rows.length - 1) / 5))
        const xTicks = []
        for (let i = 0; i < rows.length; i += tickStep) {
          xTicks.push({ x: xAt(i), label: rows[i].time.slice(11) })
        }
        if (xTicks.length && xTicks[xTicks.length - 1].label !== rows[rows.length - 1].time.slice(11)) {
          xTicks.push({ x: xAt(rows.length - 1), label: rows[rows.length - 1].time.slice(11) })
        }

        // 缺测断点：按 null 切分线段，不补 0
        const segments = []
        const dots = []
        let currentPath = ''
        rows.forEach((r, i) => {
          if (r.value === null || r.value === undefined) {
            if (currentPath) {
              segments.push({ path: currentPath })
              currentPath = ''
            }
            return
          }
          const x = xAt(i)
          const y = yAt(r.value)
          currentPath += (currentPath ? ' L ' : 'M ') + x.toFixed(1) + ' ' + y.toFixed(1)
          dots.push({ x: x, y: y, label: r.time + '　' + r.value + ' ' + item.unit })
        })
        if (currentPath) segments.push({ path: currentPath })

        return {
          width,
          height,
          pad,
          yTicks,
          xTicks,
          segments,
          dots,
          hasData: true,
        }
      },
      tableTitle() {
        return '数值（' + this.itemMeta.unit + '）'
      },
      tableColumns() {
        return this.baseColumns.map((c) => (c.dataIndex === 'valueText' ? { ...c, title: this.tableTitle } : c))
      },
      headerMeta() {
        const point = this.currentPoint
        return (point ? point.name + ' · ' : '') + this.itemMeta.label
      },
      tableNote() {
        return '示例站为原型示意数据；导入测站暂无观测值，缺测以 “-” 表示，不按 0 参与统计。'
      },
      showChart() {
        return this.loaded && this.currentItem && (this.currentItem.state === 'ok' || this.currentItem.state === 'missing') && this.filteredSeries.length > 0
      },
      errorItem() {
        return this.loaded && this.currentItem && this.currentItem.state === 'error' ? this.currentItem : null
      },
      emptyItem() {
        if (!this.loaded || !this.currentPoint) return null
        if (this.currentItem) return this.currentItem.state === 'empty' ? this.currentItem : null
        return { state: 'empty' }
      },
    },
    watch: {
      'form.item'() {
        if (this.loaded) this.buildTable(1)
      },
    },
    mounted() {
      this._onResize = () => {
        this.isMobile = window.innerWidth <= 768
      }
      window.addEventListener('resize', this._onResize)
      this.applyFilter()
    },
    beforeUnmount() {
      if (this._onResize) window.removeEventListener('resize', this._onResize)
    },
    methods: {
      timeText(value) {
        if (!value) return ''
        if (typeof value === 'string') return value.slice(0, 16)
        if (typeof value.format === 'function') return value.format('YYYY-MM-DD HH:mm')
        if (value instanceof Date) {
          const pad = (item) => String(item).padStart(2, '0')
          return value.getFullYear() + '-' + pad(value.getMonth() + 1) + '-' + pad(value.getDate()) + ' ' + pad(value.getHours()) + ':' + pad(value.getMinutes())
        }
        return String(value).slice(0, 16)
      },
      timeValue(value) {
        if (!value) return NaN
        if (value instanceof Date) return value.getTime()
        if (typeof value.format === 'function') return new Date(value.format('YYYY-MM-DD HH:mm')).getTime()
        return new Date(String(value).replace(' ', 'T')).getTime()
      },
      filterByRange(series) {
        const rows = series || []
        const range = this.form.range || []
        if (range.length !== 2) return rows
        const start = this.timeValue(range[0])
        const end = this.timeValue(range[1])
        if (isNaN(start) || isNaN(end)) return rows
        return rows.filter((row) => {
          const time = this.timeValue(row.time)
          return !isNaN(time) && time >= start && time <= end
        })
      },
      toggleSearchExpand() {
        this.searchExpanded = !this.searchExpanded
      },
      onProjectChange() {
        if (this.form.point && this.pointOptions.every((o) => o.value !== this.form.point)) {
          this.form.point = this.pointOptions.length ? this.pointOptions[0].value : ''
        }
      },
      applyFilter() {
        if (!this.form.point) {
          this.form.point = this.pointOptions.length ? this.pointOptions[0].value : ''
        }
        this.loading = true
        setTimeout(() => {
          this.loaded = true
          this.current = this.currentPoint ? this.currentPoint.code : ''
          this.buildTable(1)
          this.loading = false
        }, 220)
      },
      onSearch() {
        this.applyFilter()
      },
      onReset() {
        this.form = emptyForm()
        this.tablePagination = { current: 1, pageSize: this.tablePagination.pageSize, total: 0 }
        this.applyFilter()
      },
      onRefresh() {
        this.applyFilter()
        ArcoVue.Message.success('已刷新（示意）')
      },
      buildTable(page) {
        const item = this.currentPoint ? this.currentPoint.items[this.form.item] : null
        if (!item || item.state === 'error' || item.state === 'empty' || !item.series.length) {
          this.tableRows = []
          this.tablePagination = { current: 1, pageSize: this.tablePagination.pageSize, total: 0 }
          return
        }
        const rows = this.filteredSeries.map((r) => ({
          time: r.time,
          valueText: r.value === null || r.value === undefined ? '-' : String(r.value),
          quality: r.value === null || r.value === undefined ? 'missing' : 'ok',
        }))
        const size = this.tablePagination.pageSize
        const start = (page - 1) * size
        this.tableRows = rows.slice(start, start + size)
        this.tablePagination = { current: page, pageSize: size, total: rows.length }
      },
      onTablePageChange(page) {
        this.buildTable(page)
      },
      onTablePageSizeChange(pageSize) {
        this.tablePagination.pageSize = pageSize
        this.buildTable(1)
      },
      qualityOf(row) {
        return QUALITY_MAP[row.quality] || QUALITY_MAP.empty
      },
    },
    template: `
      <div class="list-search-table-page rtm-page">
        <a-card class="general-card pro-page-card">
          <a-row class="pro-search-panel">
            <a-col :flex="isMobile ? '100%' : 1">
              <a-form
                class="pro-search-form"
                :class="{ 'is-collapsed': !searchExpanded }"
                :model="form"
                :layout="isMobile ? 'vertical' : 'horizontal'"
                :label-col-props="isMobile ? undefined : { flex: '6em' }"
                :wrapper-col-props="isMobile ? undefined : { flex: 1 }"
                label-align="left"
              >
                <a-row :gutter="16">
                  <a-col :xs="24" :sm="isMobile ? 24 : 12" :md="6">
                    <a-form-item field="project" label="工程">
                      <a-select v-model="form.project" :options="projectOptions" placeholder="全部" allow-clear @change="onProjectChange" />
                    </a-form-item>
                  </a-col>
                  <a-col :xs="24" :sm="isMobile ? 24 : 12" :md="6">
                    <a-form-item field="point" label="点位">
                      <a-select v-model="form.point" :options="pointOptions" placeholder="请选择点位" allow-search allow-clear />
                    </a-form-item>
                  </a-col>
                  <a-col :xs="24" :sm="isMobile ? 24 : 12" :md="6">
                    <a-form-item field="item" label="测项">
                      <a-select v-model="form.item" :options="itemOptions" />
                    </a-form-item>
                  </a-col>
                  <a-col :xs="24" :sm="isMobile ? 24 : 12" :md="6">
                    <a-form-item field="range" label="时间范围">
                      <a-range-picker v-model="form.range" show-time format="YYYY-MM-DD HH:mm" class="pro-field-block" />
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

        <a-card class="general-card rtm-main-card" :loading="loading && !loaded">
          <div class="rtm-main-head">
            <div>
              <h3 class="rtm-main-title">{{ headerMeta }}</h3>
              <div class="rtm-main-sub">{{ periodText }}</div>
            </div>
            <a-tooltip content="刷新">
              <a-button class="pro-toolbar-icon-btn" @click="onRefresh">
                <template #icon><icon-refresh /></template>
              </a-button>
            </a-tooltip>
          </div>

          <section class="rtm-section">
            <h4 class="rtm-section-title">最新值</h4>
            <div class="rtm-metric-grid">
              <div
                v-for="card in latestCards"
                :key="card.key"
                class="rtm-metric"
                :class="'is-' + card.state"
              >
                <div class="rtm-metric-top">
                  <span class="rtm-metric-label">{{ card.label }}</span>
                  <a-tag :color="qualityMap[card.state].color" size="small">{{ qualityMap[card.state].label }}</a-tag>
                </div>
                <div class="rtm-metric-value">
                  <span class="rtm-metric-number">{{ card.valueText }}</span>
                  <span v-if="card.state === 'ok'" class="rtm-metric-unit">{{ card.unit }}</span>
                </div>
                <div class="rtm-metric-desc">{{ card.desc }}</div>
              </div>
            </div>
          </section>

          <section class="rtm-section">
            <h4 class="rtm-section-title">时序曲线</h4>
            <div v-if="showChart" class="rtm-chart-wrap">
              <svg class="rtm-chart" :viewBox="'0 0 ' + chart.width + ' ' + chart.height" preserveAspectRatio="xMidYMid meet" role="img" aria-label="时序监测曲线">
                <g class="rtm-chart-grid">
                  <line
                    v-for="(tick, i) in chart.yTicks"
                    :key="'gy' + i"
                    :x1="chart.pad.l"
                    :x2="chart.width - chart.pad.r"
                    :y1="tick.y"
                    :y2="tick.y"
                  />
                </g>
                <g class="rtm-chart-axis">
                  <text
                    v-for="(tick, i) in chart.yTicks"
                    :key="'ty' + i"
                    :x="chart.pad.l - 10"
                    :y="tick.y + 4"
                    text-anchor="end"
                  >{{ tick.label }}</text>
                  <text
                    v-for="(tick, i) in chart.xTicks"
                    :key="'tx' + i"
                    :x="tick.x"
                    :y="chart.height - chart.pad.b + 20"
                    text-anchor="middle"
                  >{{ tick.label }}</text>
                </g>
                <path
                  v-for="(seg, i) in chart.segments"
                  :key="'seg' + i"
                  class="rtm-chart-line"
                  :d="seg.path"
                />
                <circle
                  v-for="(dot, i) in chart.dots"
                  :key="'dot' + i"
                  class="rtm-chart-dot"
                  :cx="dot.x"
                  :cy="dot.y"
                  r="2.6"
                >
                  <title>{{ dot.label }}</title>
                </circle>
              </svg>
              <div class="rtm-chart-foot">
                <span class="rtm-chart-legend">
                  <span class="rtm-chart-legend-dot"></span>{{ itemMeta.label }}（{{ itemMeta.unit }}）
                </span>
                <span v-if="currentItem && currentItem.state === 'missing'" class="rtm-chart-hint">
                  曲线断点为缺测时段，按 “-” 处理，不补 0
                </span>
              </div>
            </div>

            <div v-else-if="errorItem" class="rtm-state-panel is-error">
              <div class="rtm-state-title">实时服务异常</div>
              <div class="rtm-state-desc">
                实时服务调用失败（{{ errorItem.errCode || 'RS-503' }}），当前无法获取该点位数据；请联系数据服务值班确认后重试。
              </div>
              <a-button size="small" @click="onRefresh">重新请求</a-button>
            </div>

            <div v-else-if="emptyItem" class="rtm-state-panel is-empty">
              <div class="rtm-state-title">暂无数据</div>
              <div class="rtm-state-desc">{{ emptyDesc }}</div>
            </div>

            <div v-else class="rtm-state-panel is-empty">
              <div class="rtm-state-title">暂无数据</div>
              <div class="rtm-state-desc">当前条件下无监测数据；请调整时间范围或点位 / 测项后重试。</div>
            </div>
          </section>

          <section class="rtm-section">
            <h4 class="rtm-section-title">数据明细</h4>
            <a-table
              :columns="tableColumns"
              :data="tableRows"
              :bordered="false"
              :pagination="false"
              row-key="time"
              size="small"
            >
              <template #quality="{ record }">
                <a-tag :color="qualityOf(record).color" size="small">{{ qualityOf(record).label }}</a-tag>
              </template>
            </a-table>
            <div v-if="tablePagination.total" class="pro-table-footer">
              <div class="pro-table-note">{{ tableNote }}</div>
              <a-pagination
                v-model:current="tablePagination.current"
                :total="tablePagination.total"
                :page-size="tablePagination.pageSize"
                show-total
                show-page-size
                @change="onTablePageChange"
                @page-size-change="onTablePageSizeChange"
              />
            </div>
            <p v-else class="pro-table-note rtm-table-note">{{ tableNote }}</p>
          </section>

          <section class="rtm-section rtm-section--last">
            <h4 class="rtm-section-title">状态说明</h4>
            <ul class="rtm-tip-list">
              <li><strong>无数据</strong>：所选点位未配置该测项或条件内无监测数据，数值显示 “-”，不展示曲线。</li>
              <li><strong>缺测</strong>：时段内无观测记录，数值显示 “-”（不显示 0），曲线在该时段断开。</li>
              <li><strong>服务异常</strong>：实时服务调用失败，展示明确错误态与错误码，不以下游缓存值替代。</li>
            </ul>
            <p class="rtm-foot-note">原型示意数据，字段以 V-01 / V-02 回填为准；质量状态口径待确认。</p>
          </section>
        </a-card>
      </div>
    `,
  }

  mountProPage({
    pageKey: 'monitoring/realtime',
    title: '水雨情监测',
    breadcrumb: true,
    pageComponent: RealtimeMonitoringPage,
  })
})()
