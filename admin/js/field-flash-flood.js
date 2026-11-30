;(function () {
  const D = window.FieldWorkData
  const cfg = window.FieldWorkPage || { pageKey: 'field/flash-flood', title: '小流域山洪' }

  const WARN = {
    none: { label: '无预警', color: 'gray' },
    prepare: { label: '准备转移', color: 'orange' },
    immediate: { label: '立即转移', color: 'red' },
  }

  // 原型示意数据：危险区、雨量与转移指标用于演示，不代表真实预警成果
  const SEED = [
    {
      id: 'ff-1',
      name: '横岙溪小流域',
      town: '梁弄镇',
      villages: '横岙村、让贤村',
      station: '梁弄雨量站',
      rain1h: 38.5,
      rain3h: 82.0,
      rain24h: 126.5,
      prepare: { h1: 30, h3: 60, h24: 100 },
      immediate: { h1: 50, h3: 90, h24: 150 },
      status: 'prepare',
      transferred: 86,
      population: 380,
      households: 110,
      area: 8.6,
      owner: '张建国（梁弄镇农业农村办）',
      shelter: '梁弄镇中心小学',
      route: '横岙村文化礼堂 → 镇中路 → 梁弄镇中心小学',
      series: [0.5, 1.2, 2.8, 6.4, 12.5, 18.2, 24.6, 31.0, 38.5, 42.0, 45.6, 48.2],
      records: [
        { time: '2026-11-26 08:30', text: '1 小时雨量达到 30 mm，发布准备转移预警', note: '通知横岙村、让贤村做好转移准备', tone: 'warning' },
        { time: '2026-11-26 09:30', text: '启动人员转移', note: '已转移 86 人至梁弄镇中心小学', tone: 'danger' },
      ],
    },
    {
      id: 'ff-2',
      name: '中村溪小流域',
      town: '鹿亭乡',
      villages: '中村村',
      station: '鹿亭雨量站',
      rain1h: 22.0,
      rain3h: 46.5,
      rain24h: 78.0,
      prepare: { h1: 30, h3: 60, h24: 100 },
      immediate: { h1: 50, h3: 90, h24: 150 },
      status: 'none',
      transferred: 0,
      population: 260,
      households: 78,
      area: 6.2,
      owner: '李伟（鹿亭乡农业农村办）',
      shelter: '鹿亭乡中心学校',
      route: '中村村委 → 乡道 → 鹿亭乡中心学校',
      series: [0, 0.3, 1.1, 2.6, 4.8, 8.2, 12.6, 16.4, 19.8, 22.0, 23.6, 24.2],
      records: [],
    },
    {
      id: 'ff-3',
      name: '大岚溪小流域',
      town: '大岚镇',
      villages: '大岚村、柿林村',
      station: '大岚雨量站',
      rain1h: 52.0,
      rain3h: 96.0,
      rain24h: 158.0,
      prepare: { h1: 30, h3: 60, h24: 100 },
      immediate: { h1: 50, h3: 90, h24: 150 },
      status: 'immediate',
      transferred: 100,
      population: 420,
      households: 126,
      area: 9.8,
      owner: '陈志强（大岚镇农业农村办）',
      shelter: '大岚镇初级中学',
      route: '大岚村避灾点 → 镇前路 → 大岚镇初级中学',
      series: [1.2, 3.6, 8.4, 16.2, 26.5, 38.0, 46.5, 52.0, 56.8, 60.2, 63.5, 66.0],
      records: [
        { time: '2026-11-26 07:50', text: '1 小时雨量达到 46 mm，发布准备转移预警', note: '组织危险区人员做好转移准备', tone: 'warning' },
        { time: '2026-11-26 08:40', text: '升级为立即转移预警', note: '已转移 100 人至大岚镇初级中学', tone: 'danger' },
      ],
    },
    {
      id: 'ff-4',
      name: '棠溪小流域',
      town: '四明山镇',
      villages: '棠溪村',
      station: '四明山雨量站',
      rain1h: 28.0,
      rain3h: 58.0,
      rain24h: 102.0,
      prepare: { h1: 30, h3: 60, h24: 100 },
      immediate: { h1: 50, h3: 90, h24: 150 },
      status: 'prepare',
      transferred: 0,
      population: 320,
      households: 96,
      area: 7.4,
      owner: '王海明（四明山镇农业农村办）',
      shelter: '四明山镇中心小学',
      route: '棠溪村文化礼堂 → 镇道 → 四明山镇中心小学',
      series: [0.2, 0.8, 2.2, 5.6, 10.2, 15.8, 21.4, 25.6, 28.0, 30.5, 32.8, 34.2],
      records: [
        { time: '2026-11-26 09:10', text: '24 小时雨量达到 100 mm，发布准备转移预警', note: '通知棠溪村做好转移准备', tone: 'warning' },
      ],
    },
    {
      id: 'ff-5',
      name: '石门溪小流域',
      town: '陆埠镇',
      villages: '石门村',
      station: '陆埠雨量站',
      rain1h: 15.5,
      rain3h: 34.0,
      rain24h: 62.0,
      prepare: { h1: 30, h3: 60, h24: 100 },
      immediate: { h1: 50, h3: 90, h24: 150 },
      status: 'none',
      transferred: 0,
      population: 510,
      households: 152,
      area: 11.2,
      owner: '赵国庆（陆埠镇农业农村办）',
      shelter: '陆埠镇中心小学',
      route: '石门村委 → 镇道 → 陆埠镇中心小学',
      series: [0, 0.4, 1.2, 2.8, 5.4, 8.6, 11.5, 13.8, 15.0, 15.5, 16.2, 16.8],
      records: [],
    },
    {
      id: 'ff-6',
      name: '半岙溪小流域',
      town: '丈亭镇',
      villages: '半岙村',
      station: '丈亭雨量站',
      rain1h: 9.0,
      rain3h: 21.0,
      rain24h: 45.0,
      prepare: { h1: 30, h3: 60, h24: 100 },
      immediate: { h1: 50, h3: 90, h24: 150 },
      status: 'none',
      transferred: 0,
      population: 450,
      households: 134,
      area: 9.6,
      owner: '孙立平（丈亭镇农业农村办）',
      shelter: '丈亭镇中心小学',
      route: '半岙村委 → 镇道 → 丈亭镇中心小学',
      series: [0, 0.2, 0.6, 1.4, 2.8, 4.6, 6.2, 7.5, 8.4, 9.0, 9.4, 9.8],
      records: [],
    },
  ]

  const clone = (value) => JSON.parse(JSON.stringify(value))

  const FlashFloodPage = {
    name: 'FlashFloodPage',
    mixins: [D.narrowMixin],
    data() {
      return {
        warnMap: WARN,
        list: clone(SEED),
        townOptions: D.townshipOptions,
        statusOptions: [
          { label: '无预警', value: 'none' },
          { label: '准备转移', value: 'prepare' },
          { label: '立即转移', value: 'immediate' },
        ],
        form: { town: '', status: '', keyword: '' },
        query: { town: '', status: '', keyword: '' },
        selectedId: '',
        drawerVisible: false,
        warnVisible: false,
        warnForm: { status: 'prepare', transferred: '', shelter: '', note: '' },
      }
    },
    computed: {
      filtered() {
        const q = String(this.query.keyword || '').trim()
        return this.list.filter((item) => {
          if (this.query.town && item.town !== this.query.town) return false
          if (this.query.status && item.status !== this.query.status) return false
          if (q && !(item.name.includes(q) || item.villages.includes(q))) return false
          return true
        })
      },
      selected() {
        return this.list.find((item) => item.id === this.selectedId) || null
      },
      stats() {
        const warning = this.list.filter((item) => item.status !== 'none')
        const transferred = this.list.reduce((sum, item) => sum + Number(item.transferred || 0), 0)
        const population = this.list.reduce((sum, item) => sum + Number(item.population || 0), 0)
        return [
          { label: '山洪危险区', value: this.list.length, unit: '个', extra: '已纳入现场工作监测', tone: 'primary' },
          { label: '涉及人口', value: population.toLocaleString('zh-CN'), unit: '人', extra: '危险区常住人口合计', tone: 'warning' },
          { label: '当前预警', value: warning.length, unit: '个', extra: '准备转移 ' + this.list.filter((item) => item.status === 'prepare').length + ' 个 · 立即转移 ' + this.list.filter((item) => item.status === 'immediate').length + ' 个', tone: 'danger' },
          { label: '已转移', value: transferred, unit: '人', extra: '按预警响应累计转移', tone: 'success' },
        ]
      },
      columns() {
        return [
          { title: '小流域 / 危险区', dataIndex: 'name', minWidth: 180, slotName: 'name' },
          { title: '所属乡镇', dataIndex: 'town', width: 105 },
          { title: '涉及村庄', dataIndex: 'villages', minWidth: 150 },
          { title: '雨量站', dataIndex: 'station', width: 130 },
          { title: '1h 雨量', dataIndex: 'rain1h', width: 95, slotName: 'rain1h' },
          { title: '3h 雨量', dataIndex: 'rain3h', width: 95, slotName: 'rain3h' },
          { title: '24h 雨量', dataIndex: 'rain24h', width: 100, slotName: 'rain24h' },
          { title: '准备转移指标', dataIndex: 'prepare', width: 150, slotName: 'prepare' },
          { title: '立即转移指标', dataIndex: 'immediate', width: 150, slotName: 'immediate' },
          { title: '预警状态', dataIndex: 'status', width: 105, slotName: 'status' },
          { title: '转移情况', dataIndex: 'transferred', width: 105, slotName: 'transferred' },
          { title: '操作', dataIndex: 'operations', width: 80, fixed: 'right', slotName: 'operations' },
        ]
      },
      tableScrollX() {
        return 1450
      },
      drawerWidth() {
        return this.isNarrow ? '100%' : 740
      },
      rainBars() {
        if (!this.selected) return []
        const series = this.selected.series || []
        const max = Math.max.apply(null, series.concat([1]))
        return series.map((value, index) => {
          const height = value / max * 120
          return { x: 20 + index * 50, y: 148 - height, height, value }
        })
      },
      indicators() {
        if (!this.selected) return []
        const record = this.selected
        return [
          { label: '1 小时', value: record.rain1h, prepare: record.prepare.h1, immediate: record.immediate.h1 },
          { label: '3 小时', value: record.rain3h, prepare: record.prepare.h3, immediate: record.immediate.h3 },
          { label: '24 小时', value: record.rain24h, prepare: record.prepare.h24, immediate: record.immediate.h24 },
        ].map((row) => ({
          ...row,
          percent: Math.min(100, Math.round(row.value / row.immediate * 100)),
          tone: row.value >= row.immediate ? 'is-danger' : (row.value >= row.prepare ? 'is-warning' : ''),
        }))
      },
    },
    methods: {
      search() {
        this.query = { ...this.form }
      },
      reset() {
        this.form = { town: '', status: '', keyword: '' }
        this.query = { town: '', status: '', keyword: '' }
      },
      refresh() {
        this.list = clone(SEED)
        ArcoVue.Message.success('已刷新')
      },
      openDetail(record) {
        this.selectedId = record.id
        this.drawerVisible = true
      },
      openWarn(record) {
        this.selectedId = record.id
        this.warnForm = {
          status: record.status === 'none' ? 'prepare' : record.status,
          transferred: record.transferred,
          shelter: record.shelter,
          note: '',
        }
        this.warnVisible = true
      },
      saveWarn() {
        const target = this.selected
        if (!target) return
        const transferred = Number(this.warnForm.transferred)
        if (!Number.isFinite(transferred) || transferred < 0) {
          ArcoVue.Message.warning('请填写有效的转移人数')
          return
        }
        target.status = this.warnForm.status
        target.transferred = transferred
        target.shelter = String(this.warnForm.shelter || '').trim() || target.shelter
        target.records.push({
          time: D.nowStamp(),
          text: '预警等级更新为' + this.warnMap[target.status].label + '，累计转移 ' + transferred + ' 人',
          note: String(this.warnForm.note || '').trim() || '按现场工作流程反馈',
          tone: target.status === 'immediate' ? 'danger' : (target.status === 'prepare' ? 'warning' : 'success'),
        })
        this.warnVisible = false
        ArcoVue.Message.success('预警响应已更新')
      },
    },
    template: `
      <div class="fw-page fw-flash">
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
                <a-form-item field="town" label="所属乡镇">
                  <a-select v-model="form.town" :options="townOptions" placeholder="全部" allow-clear allow-search />
                </a-form-item>
              </a-col>
              <a-col :xs="24" :sm="12" :md="6">
                <a-form-item field="status" label="预警等级">
                  <a-select v-model="form.status" :options="statusOptions" placeholder="全部" allow-clear />
                </a-form-item>
              </a-col>
              <a-col :xs="24" :sm="12" :md="8">
                <a-form-item field="keyword" label="关键字">
                  <a-input v-model="form.keyword" placeholder="小流域 / 涉及村庄" allow-clear />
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
            <h3 class="fw-card-title">危险区预警<span class="fw-count">{{ filtered.length }} 个</span></h3>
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
              <div class="fw-cell-sub">{{ record.villages }}</div>
            </template>
            <template #rain1h="{ record }"><span class="fw-depth" :class="record.rain1h >= record.prepare.h1 ? 'is-warning' : ''">{{ record.rain1h.toFixed(1) }} mm</span></template>
            <template #rain3h="{ record }"><span class="fw-depth" :class="record.rain3h >= record.prepare.h3 ? 'is-warning' : ''">{{ record.rain3h.toFixed(1) }} mm</span></template>
            <template #rain24h="{ record }"><span class="fw-depth" :class="record.rain24h >= record.prepare.h24 ? 'is-warning' : ''">{{ record.rain24h.toFixed(1) }} mm</span></template>
            <template #prepare="{ record }">{{ record.prepare.h1 }} / {{ record.prepare.h3 }} / {{ record.prepare.h24 }} mm</template>
            <template #immediate="{ record }">{{ record.immediate.h1 }} / {{ record.immediate.h3 }} / {{ record.immediate.h24 }} mm</template>
            <template #status="{ record }">
              <a-tag :color="warnMap[record.status].color" size="small">{{ warnMap[record.status].label }}</a-tag>
            </template>
            <template #transferred="{ record }">{{ record.transferred }} 人</template>
            <template #operations="{ record }">
              <span class="fw-ops">
                <a-button type="text" size="small" @click="openDetail(record)">详情</a-button>
                <a-button type="text" size="small" @click="openWarn(record)">响应</a-button>
              </span>
            </template>
          </a-table>
        </a-card>

        <a-drawer v-model:visible="drawerVisible" :width="drawerWidth" title="危险区详情" :footer="false" unmount-on-close>
          <div v-if="selected" class="fw-detail">
            <section class="fw-detail-section">
              <h4 class="fw-detail-title">危险区信息</h4>
              <div class="fw-kv-grid">
                <div class="fw-kv"><span class="fw-kv-label">小流域</span><span class="fw-kv-value">{{ selected.name }}</span></div>
                <div class="fw-kv"><span class="fw-kv-label">所属乡镇</span><span class="fw-kv-value">{{ selected.town }}</span></div>
                <div class="fw-kv"><span class="fw-kv-label">涉及村庄</span><span class="fw-kv-value">{{ selected.villages }}</span></div>
                <div class="fw-kv"><span class="fw-kv-label">集雨面积</span><span class="fw-kv-value">{{ selected.area }} km²</span></div>
                <div class="fw-kv"><span class="fw-kv-label">涉及户数 / 人口</span><span class="fw-kv-value">{{ selected.households }} 户 / {{ selected.population }} 人</span></div>
                <div class="fw-kv"><span class="fw-kv-label">雨量站</span><span class="fw-kv-value">{{ selected.station }}</span></div>
                <div class="fw-kv"><span class="fw-kv-label">责任人</span><span class="fw-kv-value">{{ selected.owner }}</span></div>
                <div class="fw-kv"><span class="fw-kv-label">预警状态</span><span class="fw-kv-value">{{ warnMap[selected.status].label }}</span></div>
                <div class="fw-kv"><span class="fw-kv-label">安置点</span><span class="fw-kv-value">{{ selected.shelter }}</span></div>
                <div class="fw-kv"><span class="fw-kv-label">已转移</span><span class="fw-kv-value">{{ selected.transferred }} 人</span></div>
                <div class="fw-kv is-wide"><span class="fw-kv-label">转移路线</span><span class="fw-kv-value">{{ selected.route }}</span></div>
              </div>
            </section>

            <section class="fw-detail-section">
              <h4 class="fw-detail-title">近 12 小时雨量过程</h4>
              <div class="fw-chart-box">
                <svg viewBox="0 0 640 180" role="img" aria-label="近 12 小时雨量过程">
                  <line v-for="n in 4" :key="n" x1="12" :x2="628" :y1="28 + (n - 1) * 40" :y2="28 + (n - 1) * 40" stroke="var(--color-border-2)" stroke-dasharray="3 4" stroke-width="1" />
                  <rect v-for="(bar, index) in rainBars" :key="index" :x="bar.x" :y="bar.y" width="30" :height="bar.height" rx="2" fill="rgba(37, 99, 235, 0.65)" />
                </svg>
              </div>
              <div class="fw-chart-legend"><span><i class="is-bar"></i>小时雨量（mm）</span><span>纵轴按当前最大值自适应</span></div>
            </section>

            <section class="fw-detail-section">
              <h4 class="fw-detail-title">预警指标对照</h4>
              <div class="fw-bar-list">
                <div v-for="row in indicators" :key="row.label" class="fw-bar-row">
                  <span>{{ row.label }}</span>
                  <span class="fw-bar-track"><span class="fw-bar-fill" :class="row.tone" :style="{ width: row.percent + '%' }"></span></span>
                  <span class="fw-bar-value">{{ row.value.toFixed(1) }} mm</span>
                </div>
              </div>
              <div class="fw-kv-grid" style="margin-top: 12px">
                <div class="fw-kv"><span class="fw-kv-label">准备转移指标（1h / 3h / 24h）</span><span class="fw-kv-value">{{ selected.prepare.h1 }} / {{ selected.prepare.h3 }} / {{ selected.prepare.h24 }} mm</span></div>
                <div class="fw-kv"><span class="fw-kv-label">立即转移指标（1h / 3h / 24h）</span><span class="fw-kv-value">{{ selected.immediate.h1 }} / {{ selected.immediate.h3 }} / {{ selected.immediate.h24 }} mm</span></div>
              </div>
            </section>

            <section class="fw-detail-section">
              <h4 class="fw-detail-title">预警与转移记录</h4>
              <div v-if="selected.records.length" class="fw-timeline">
                <div v-for="(item, index) in selected.records" :key="index" class="fw-timeline-item" :class="'is-' + item.tone">
                  <div class="fw-timeline-time">{{ item.time }}</div>
                  <div class="fw-timeline-text">{{ item.text }}</div>
                  <div class="fw-timeline-note">{{ item.note }}</div>
                </div>
              </div>
              <a-empty v-else description="暂无预警与转移记录" />
            </section>
          </div>
        </a-drawer>

        <a-modal v-model:visible="warnVisible" title="预警响应反馈" :width="isNarrow ? '96%' : 520" unmount-on-close :mask-closable="false">
          <a-form :model="warnForm" layout="vertical">
            <a-form-item label="预警等级" required>
              <a-select v-model="warnForm.status">
                <a-option value="none">无预警</a-option>
                <a-option value="prepare">准备转移</a-option>
                <a-option value="immediate">立即转移</a-option>
              </a-select>
            </a-form-item>
            <a-row :gutter="16">
              <a-col :xs="24" :sm="12">
                <a-form-item label="累计转移人数" required>
                  <a-input-number v-model="warnForm.transferred" :min="0" :max="10000" style="width: 100%" />
                </a-form-item>
              </a-col>
              <a-col :xs="24" :sm="12">
                <a-form-item label="安置点">
                  <a-input v-model="warnForm.shelter" allow-clear />
                </a-form-item>
              </a-col>
            </a-row>
            <a-form-item label="响应说明">
              <a-textarea v-model="warnForm.note" :auto-size="{ minRows: 2, maxRows: 4 }" placeholder="填写预警发布、人员转移与安置情况" />
            </a-form-item>
          </a-form>
          <template #footer>
            <a-button @click="warnVisible = false">取消</a-button>
            <a-button type="primary" @click="saveWarn">提交反馈</a-button>
          </template>
        </a-modal>
      </div>
    `,
  }

  mountProPage({
    pageKey: cfg.pageKey,
    title: cfg.title,
    pageComponent: FlashFloodPage,
    breadcrumb: true,
  })
})()
