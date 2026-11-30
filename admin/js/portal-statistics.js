;(function () {
  const ArcoVue = window.ArcoVue

  const RANGE_OPTIONS = [
    { label: '近 7 天', value: '7d' },
    { label: '近 30 天', value: '30d' },
    { label: '近 90 天', value: '90d' },
  ]

  const ORG_OPTIONS = [
    { label: '全部组织', value: 'all' },
    { label: '防洪调度中心', value: 'dispatch' },
    { label: '水文站', value: 'hydro' },
    { label: '工程管理科', value: 'engineering' },
    { label: '信息中心', value: 'info' },
  ]

  const USER_OPTIONS = [
    { label: '全部用户', value: 'all' },
    { label: '张工', value: 'u-zhang' },
    { label: '李工', value: 'u-li' },
    { label: '王工', value: 'u-wang' },
  ]

  const PLATFORM_OPTIONS = [
    { label: '全部平台', value: 'all' },
    { label: '业务平台', value: 'business' },
    { label: '统一门户管理', value: 'portal' },
    { label: '数据整编平台', value: 'data' },
    { label: '物联感知平台', value: 'iot' },
    { label: '模型平台', value: 'model' },
  ]

  const MODULES = [
    { platform: 'business', name: '洪水预报方案编制', hours: 182 },
    { platform: 'business', name: '调度方案生成', hours: 156 },
    { platform: 'business', name: '水情监视', hours: 143 },
    { platform: 'business', name: '工程档案查询', hours: 121 },
    { platform: 'business', name: '特征曲线维护', hours: 98 },
    { platform: 'business', name: '制度标准检索', hours: 76 },
    { platform: 'portal', name: '门户管理', hours: 96 },
    { platform: 'portal', name: '监测统计', hours: 82 },
    { platform: 'portal', name: '组织与授权', hours: 54 },
    { platform: 'data', name: '数据整编', hours: 88 },
    { platform: 'data', name: '数据质检', hours: 63 },
    { platform: 'data', name: '资源目录', hours: 41 },
    { platform: 'iot', name: '设备接入', hours: 74 },
    { platform: 'iot', name: '感知数据查询', hours: 58 },
    { platform: 'iot', name: '告警处置', hours: 36 },
    { platform: 'model', name: '水文模型服务', hours: 46 },
    { platform: 'model', name: '调度模型服务', hours: 28 },
    { platform: 'model', name: '模型版本管理', hours: 17 },
  ]

  const LOGIN_BASE = [186, 204, 198, 232, 241, 226, 258]
  const LOGIN_LABELS = ['11-02', '11-03', '11-04', '11-05', '11-06', '11-07', '11-08']

  const PLATFORM_ROWS = [
    { key: 'business', name: '业务平台', users: 128, visits: 1024, status: 'connected' },
    { key: 'portal', name: '统一门户管理', users: 96, visits: 412, status: 'connected' },
    { key: 'data', name: '数据整编平台', users: 64, visits: 208, status: 'incomplete' },
    { key: 'iot', name: '物联感知平台', users: 41, visits: 132, status: 'connected' },
    { key: 'model', name: '模型平台', users: 12, visits: 28, status: 'offline' },
  ]

  const ORG_ROWS = [
    { key: 'dispatch', name: '防洪调度中心', active: 38, platforms: 4, last: '2026-11-08 09:42' },
    { key: 'hydro', name: '水文站', active: 26, platforms: 3, last: '2026-11-08 09:38' },
    { key: 'engineering', name: '工程管理科', active: 18, platforms: 3, last: '2026-11-08 09:20' },
    { key: 'info', name: '信息中心', active: 42, platforms: 5, last: '2026-11-08 09:45' },
    { key: 'duty', name: '值班室', active: 22, platforms: 2, last: '2026-11-08 08:10' },
  ]

  const STATUS_META = {
    connected: { label: '已接入', color: 'green' },
    offline: { label: '未接入', color: 'gray' },
    incomplete: { label: '数据不完整', color: 'orange' },
  }

  const RANGE_FACTOR = { '7d': 1, '30d': 3.6, '90d': 9.2 }
  const ORG_FACTOR = { all: 1, dispatch: 1, hydro: 0.72, engineering: 0.54, info: 0.46, duty: 0.5 }
  const USER_FACTOR = { all: 1, 'u-zhang': 0.88, 'u-li': 0.74, 'u-wang': 0.66 }
  const PLATFORM_FACTOR = { all: 1, business: 0.66, portal: 0.44, data: 0.32, iot: 0.26, model: 0.14 }

  function formatInt(n) {
    return Math.round(n).toLocaleString('en-US')
  }

  const PortalStatisticsPage = {
    name: 'PortalStatisticsPage',
    data() {
      return {
        rangeOptions: RANGE_OPTIONS,
        orgOptions: ORG_OPTIONS,
        userOptions: USER_OPTIONS,
        platformOptions: PLATFORM_OPTIONS,
        filters: {
          range: '7d',
          org: 'all',
          user: 'all',
          platform: 'all',
          module: 'all',
        },
        isMobile: typeof window !== 'undefined' ? window.innerWidth <= 768 : false,
        loginLegend: [{ label: '登录人数', color: 'var(--chart-1)' }],
        platformColumns: [
          { title: '平台', dataIndex: 'name', minWidth: 140 },
          { title: '访问人数', dataIndex: 'users', width: 100, align: 'right' },
          { title: '访问次数', dataIndex: 'visits', width: 100, align: 'right' },
          { title: '接入状态', dataIndex: 'status', width: 120, slotName: 'status' },
        ],
        orgColumns: [
          { title: '组织', dataIndex: 'name', minWidth: 150 },
          { title: '活跃人数', dataIndex: 'active', width: 100, align: 'right' },
          { title: '平台使用数', dataIndex: 'platforms', width: 110, align: 'right' },
          { title: '最后活跃时间', dataIndex: 'last', width: 170 },
        ],
        completenessColumns: [
          { title: '平台', dataIndex: 'name', minWidth: 140 },
          { title: '事件发生截至', dataIndex: 'eventCutoff', width: 150 },
          { title: '接收截至', dataIndex: 'receiveCutoff', width: 150 },
          { title: '数据完整性', dataIndex: 'status', width: 130, slotName: 'status' },
        ],
      }
    },
    computed: {
      rangeFactor() {
        return RANGE_FACTOR[this.filters.range] || 1
      },
      orgFactor() {
        return ORG_FACTOR[this.filters.org] || 1
      },
      userFactor() {
        return USER_FACTOR[this.filters.user] || 1
      },
      platformFactor() {
        return PLATFORM_FACTOR[this.filters.platform] || 1
      },
      // 时间区间只作用于累计类指标；登录趋势固定近 7 天窗口
      visitScale() {
        return this.rangeFactor * this.orgFactor * this.userFactor * this.platformFactor
      },
      baseScale() {
        return this.orgFactor * this.userFactor * this.platformFactor
      },
      moduleOptions() {
        const platform = this.filters.platform
        const list =
          platform === 'all'
            ? MODULES
            : MODULES.filter((item) => item.platform === platform)
        return [{ label: '全部模块', value: 'all' }].concat(
          list.map((item) => ({ label: item.name, value: item.name }))
        )
      },
      kpis() {
        const scale = this.visitScale
        const loginUsers = Math.round(186 * scale)
        const loginCount = Math.round(1284 * scale)
        const successRate = Math.min(
          99.8,
          Math.max(97.5, 99.2 - (this.filters.org === 'hydro' ? 0.3 : 0) + (this.filters.platform === 'data' ? 0.2 : 0))
        )
        const dau = Math.round(126 * this.baseScale)
        const mau = Math.round(1486 * this.baseScale)
        return [
          {
            key: 'users',
            title: '登录人数',
            value: formatInt(loginUsers),
            note: '区间内去重登录用户',
            icon: 'icon-user-group-solid',
          },
          {
            key: 'count',
            title: '登录次数',
            value: formatInt(loginCount),
            note: '区间内登录会话总数',
            icon: 'icon-activity-solid',
          },
          {
            key: 'rate',
            title: '登录成功率',
            value: successRate.toFixed(1) + '%',
            note: '成功登录 / 登录请求',
            icon: 'icon-percent-solid',
          },
          {
            key: 'dau',
            title: 'DAU / MAU',
            value: formatInt(dau),
            value2: formatInt(mau),
            note: 'MAU 不累加日 DAU',
            icon: 'icon-user-solid',
            dual: true,
          },
        ]
      },
      loginSeries() {
        const scale = this.baseScale
        return LOGIN_BASE.map((value, index) => ({
          x: index,
          label: LOGIN_LABELS[index],
          value: Math.round(value * scale),
        }))
      },
      moduleUsage() {
        const platform = this.filters.platform
        let list =
          platform === 'all' ? MODULES.slice() : MODULES.filter((item) => item.platform === platform)
        if (this.filters.module !== 'all') {
          list = list.filter((item) => item.name === this.filters.module)
        } else {
          list.sort((a, b) => b.hours - a.hours)
          list = list.slice(0, 6)
        }
        return list.map((item) => ({
          label: item.name,
          value: Math.max(1, Math.round(item.hours * this.visitScale)),
        }))
      },
      platformTableRows() {
        const rows = PLATFORM_ROWS.filter(
          (row) => this.filters.platform === 'all' || row.key === this.filters.platform
        )
        return rows.map((row) => ({
          ...row,
          users: Math.round(row.users * this.visitScale),
          visits: Math.round(row.visits * this.visitScale),
        }))
      },
      orgTableRows() {
        const rows = ORG_ROWS.filter(
          (row) => this.filters.org === 'all' || row.key === this.filters.org
        )
        return rows.map((row) => ({
          ...row,
          active: Math.round(row.active * this.baseScale),
        }))
      },
      completenessRows() {
        const rows = PLATFORM_ROWS.filter(
          (row) => this.filters.platform === 'all' || row.key === this.filters.platform
        )
        return rows.map((row) => ({
          key: row.key,
          name: row.name,
          status: row.status,
          eventCutoff: row.status === 'offline' ? '—' : '2026-11-08 09:30',
          receiveCutoff: row.status === 'offline' ? '—' : '2026-11-08 09:42',
        }))
      },
    },
    watch: {
      filters: {
        deep: true,
        handler() {
          // 平台变化后若当前模块不属于该平台，先归位为「全部模块」，由下一轮 watch 刷新图表
          const valid = this.moduleOptions.some((item) => item.value === this.filters.module)
          if (!valid) {
            this.filters.module = 'all'
            return
          }
          this.$nextTick(() => {
            this.destroyCharts()
            this.initCharts()
          })
        },
      },
    },
    mounted() {
      this._onResize = () => {
        this.isMobile = window.innerWidth <= 768
      }
      window.addEventListener('resize', this._onResize)
      this._onChartPalette = () => this.$forceUpdate()
      window.addEventListener('arco-pro-chart-palette-change', this._onChartPalette)
      window.addEventListener('arco-pro-theme-change', this._onChartPalette)
      this.$nextTick(() => this.initCharts())
    },
    beforeUnmount() {
      this.destroyCharts()
      if (this._onResize) window.removeEventListener('resize', this._onResize)
      if (this._onChartPalette) {
        window.removeEventListener('arco-pro-chart-palette-change', this._onChartPalette)
        window.removeEventListener('arco-pro-theme-change', this._onChartPalette)
      }
    },
    methods: {
      kpiAccent(index) {
        const api = window.ArcoProChartPalette
        if (api && api.getScheme(api.getCurrentId()).mode === 'theme') {
          return 'var(--chart-1)'
        }
        return 'var(--chart-' + ((index % 10) + 1) + ')'
      },
      statusMeta(status) {
        return STATUS_META[status] || STATUS_META.offline
      },
      onQuery() {
        ArcoVue.Message.success('已按当前筛选条件刷新（原型演示）')
        this.$nextTick(() => {
          this.destroyCharts()
          this.initCharts()
        })
      },
      onReset() {
        this.filters = {
          range: '7d',
          org: 'all',
          user: 'all',
          platform: 'all',
          module: 'all',
        }
        ArcoVue.Message.success('筛选条件已重置')
      },
      onExport() {
        ArcoVue.Message.info('已创建异步导出任务（原型演示）')
      },
      initCharts() {
        if (!window.ProShadcnCharts) return
        this._loginChart = ProShadcnCharts.mountLineChart(this.$refs.loginChart, {
          data: this.loginSeries,
          height: 280,
          x: (d) => d.x,
          xLabel: (d) => d.label,
          tooltipLabel: (d) => d.label,
          xTickValues: this.loginSeries.map((d) => d.x),
          curveType: 'linear',
          lineWidth: 2,
          series: [{ key: 'value', label: '登录人数', color: 'var(--chart-1)' }],
          yMinZero: true,
          autoMargin: false,
          margin: { top: 6, bottom: 22, right: 8 },
        })
        this._moduleChart = ProShadcnCharts.mountHorizontalBarChart(this.$refs.moduleChart, {
          data: this.moduleUsage,
          height: 300,
          x: (d) => d.label,
          xLabel: (d) => d.label,
          series: [{ key: 'value', label: '使用时长（小时）', color: 'var(--chart-1)' }],
          xTickFormat: (v) => v + 'h',
          autoMargin: false,
          margin: { top: 6, bottom: 22, right: 8 },
        })
      },
      destroyCharts() {
        if (!window.ProShadcnCharts) return
        ProShadcnCharts.destroy(this._loginChart)
        ProShadcnCharts.destroy(this._moduleChart)
        this._loginChart = null
        this._moduleChart = null
      },
    },
    template: `
      <div class="workplace-page portal-statistics-page">
        <a-card class="workplace-card general-card pro-page-card portal-filter-card" :bordered="false">
          <div class="portal-filter-head">
            <div class="portal-filter-title-wrap">
              <h2 class="workplace-title">监测统计概览</h2>
            </div>
            <a-button size="small" @click="onExport">
              <template #icon><icon-download /></template>导出
            </a-button>
          </div>
          <a-row class="pro-search-panel">
            <a-col :flex="isMobile ? '100%' : 1">
              <a-form
                class="pro-search-form"
                :model="filters"
                :layout="isMobile ? 'vertical' : 'horizontal'"
                :label-col-props="isMobile ? undefined : { flex: '6em' }"
                :wrapper-col-props="isMobile ? undefined : { flex: 1 }"
                label-align="left"
              >
                <a-row :gutter="16">
                  <a-col :xs="24" :sm="12" :md="8" :lg="8">
                    <a-form-item field="range" label="时间范围">
                      <a-select v-model="filters.range" :options="rangeOptions" />
                    </a-form-item>
                  </a-col>
                  <a-col :xs="24" :sm="12" :md="8" :lg="8">
                    <a-form-item field="org" label="组织">
                      <a-select v-model="filters.org" :options="orgOptions" />
                    </a-form-item>
                  </a-col>
                  <a-col :xs="24" :sm="12" :md="8" :lg="8">
                    <a-form-item field="user" label="用户">
                      <a-select v-model="filters.user" :options="userOptions" />
                    </a-form-item>
                  </a-col>
                  <a-col :xs="24" :sm="12" :md="8" :lg="8">
                    <a-form-item field="platform" label="平台">
                      <a-select v-model="filters.platform" :options="platformOptions" />
                    </a-form-item>
                  </a-col>
                  <a-col :xs="24" :sm="12" :md="8" :lg="8">
                    <a-form-item field="module" label="模块">
                      <a-select v-model="filters.module" :options="moduleOptions" />
                    </a-form-item>
                  </a-col>
                </a-row>
              </a-form>
            </a-col>
            <a-divider v-if="!isMobile" class="pro-search-divider" direction="vertical" />
            <a-col :flex="isMobile ? '100%' : 'none'" class="pro-search-actions is-collapsed" :class="{ 'is-mobile': isMobile }">
              <a-button type="primary" @click="onQuery">
                <template #icon><icon-search /></template>查询
              </a-button>
              <a-button @click="onReset">
                <template #icon><icon-refresh /></template>重置
              </a-button>
            </a-col>
          </a-row>
        </a-card>

        <a-row :gutter="[16, 16]" class="workplace-kpi-row">
          <a-col v-for="(item, index) in kpis" :key="item.key" :xs="24" :sm="12" :lg="6">
            <a-card
              class="workplace-card general-card workplace-kpi-card"
              :bordered="true"
              :style="{ '--kpi-accent': kpiAccent(index) }"
            >
              <div class="workplace-kpi-body">
                <div class="workplace-kpi-main">
                  <span class="workplace-kpi-title">{{ item.title }}</span>
                  <div v-if="item.dual" class="portal-kpi-dual">
                    <div class="portal-kpi-dual-item">
                      <span class="portal-kpi-dual-label">DAU</span>
                      <span class="workplace-kpi-value">{{ item.value }}</span>
                    </div>
                    <span class="portal-kpi-dual-divider"></span>
                    <div class="portal-kpi-dual-item">
                      <span class="portal-kpi-dual-label">MAU</span>
                      <span class="workplace-kpi-value">{{ item.value2 }}</span>
                    </div>
                  </div>
                  <div v-else class="workplace-kpi-value">{{ item.value }}</div>
                  <div class="portal-kpi-note">{{ item.note }}</div>
                </div>
                <span class="workplace-kpi-icon-wrap" aria-hidden="true">
                  <span class="workplace-kpi-icon-box">
                    <component :is="item.icon" class="workplace-kpi-icon" />
                  </span>
                </span>
              </div>
            </a-card>
          </a-col>
        </a-row>

        <a-card class="workplace-card general-card workplace-section-card" :bordered="false">
          <div class="workplace-section-head workplace-section-head--stack">
            <a-typography-title :heading="6" class="workplace-section-title">登录趋势</a-typography-title>
            <a-typography-text type="secondary" class="workplace-section-desc">近 7 天登录人数（固定窗口）</a-typography-text>
          </div>
          <div ref="loginChart" class="shadcn-chart-host workplace-chart-host portal-login-chart-host"></div>
          <div class="shadcn-chart-legend">
            <span v-for="item in loginLegend" :key="item.label" class="shadcn-chart-legend-item">
              <span class="shadcn-chart-legend-dot" :style="{ '--legend-color': item.color }"></span>{{ item.label }}
            </span>
          </div>
        </a-card>

        <a-row :gutter="[16, 16]" class="workplace-split-row">
          <a-col :xs="24" :lg="12">
            <a-card class="workplace-card general-card workplace-section-card workplace-section-card--fill" :bordered="false">
              <div class="workplace-section-head workplace-section-head--stack">
                <a-typography-title :heading="6" class="workplace-section-title">平台访问</a-typography-title>
              </div>
              <a-table
                row-key="key"
                :columns="platformColumns"
                :data="platformTableRows"
                :pagination="false"
                :bordered="false"
                :scroll="{ x: 440 }"
                size="small"
                class="portal-mini-table"
              >
                <template #status="{ record }">
                  <a-tag :color="statusMeta(record.status).color">{{ statusMeta(record.status).label }}</a-tag>
                </template>
              </a-table>
            </a-card>
          </a-col>
          <a-col :xs="24" :lg="12">
            <a-card class="workplace-card general-card workplace-section-card workplace-section-card--fill" :bordered="false">
              <div class="workplace-section-head workplace-section-head--stack">
                <a-typography-title :heading="6" class="workplace-section-title">模块使用时长</a-typography-title>
                <a-typography-text type="secondary" class="workplace-section-desc">Top 6 模块，按使用时长排序</a-typography-text>
              </div>
              <div ref="moduleChart" class="shadcn-chart-host portal-module-chart-host"></div>
              <div class="portal-chart-note">注：模块时长不做全局求和。</div>
            </a-card>
          </a-col>
        </a-row>

        <a-card class="workplace-card general-card workplace-section-card" :bordered="false">
          <div class="workplace-section-head workplace-section-head--stack">
            <a-typography-title :heading="6" class="workplace-section-title">组织活跃分析</a-typography-title>
          </div>
          <a-table
            row-key="key"
            :columns="orgColumns"
            :data="orgTableRows"
            :pagination="false"
            :bordered="false"
            :scroll="{ x: 500 }"
            size="small"
            class="portal-mini-table"
          />
        </a-card>

        <a-card class="workplace-card general-card workplace-section-card" :bordered="false">
          <div class="workplace-section-head workplace-section-head--stack">
            <a-typography-title :heading="6" class="workplace-section-title">数据完整性与截至时间</a-typography-title>
            <a-typography-text type="secondary" class="workplace-section-desc">缺报平台显示「数据不完整」，不以 0 参与统计</a-typography-text>
          </div>
          <div class="portal-cutoff-row">
            <div class="portal-cutoff-item">
              <span class="portal-cutoff-label">事件发生截至时间</span>
              <span class="portal-cutoff-value">2026-11-08 09:30:00</span>
            </div>
            <div class="portal-cutoff-item">
              <span class="portal-cutoff-label">接收截至时间</span>
              <span class="portal-cutoff-value">2026-11-08 09:42:00</span>
            </div>
          </div>
          <a-table
            row-key="key"
            :columns="completenessColumns"
            :data="completenessRows"
            :pagination="false"
            :bordered="false"
            :scroll="{ x: 540 }"
            size="small"
            class="portal-mini-table"
          >
            <template #status="{ record }">
              <a-tag :color="statusMeta(record.status).color">{{ statusMeta(record.status).label }}</a-tag>
            </template>
          </a-table>
          <div class="portal-chart-note">注：指标算法与心跳参数待 UP-05 对账，未完成运行验收。</div>
        </a-card>

        <p class="portal-foot-note">注：数据为原型示意。</p>
      </div>
    `,
  }

  mountProPage({
    pageKey: 'portal/statistics',
    title: '监测统计概览',
    pageComponent: PortalStatisticsPage,
    breadcrumb: true,
  })
})()
