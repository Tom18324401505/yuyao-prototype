;(function () {
  const D = window.FieldWorkData
  const cfg = window.FieldWorkPage || { pageKey: 'field/urban-flood', title: '城市内涝' }

  const STATUS = {
    normal: { label: '正常', color: 'green' },
    watch: { label: '关注', color: 'arcoblue' },
    warn: { label: '警戒', color: 'orange' },
    danger: { label: '危险', color: 'red' },
    handled: { label: '已处置', color: 'cyan' },
  }

  function points(name, street, kind, monitor, depth, status, updatedAt, address, owner, drain, series, records) {
    return {
      id: 'uf-' + name,
      name, street, kind, monitor, depth, status, updatedAt, address, owner, drain,
      historyMax: Math.max.apply(null, series),
      series,
      records,
    }
  }

  // 原型示意数据：易涝点、积水深度与处置记录用于演示，不代表真实监测数据
  const SEED = [
    points('舜水北路下穿立交', '阳明街道', '下穿立交', '液位计', 32, 'danger', '2026-11-26 10:20', '舜水北路与阳明西路交叉口北侧', '阳明街道城建办', '市政雨水管网 → 候青江', [0, 6, 14, 22, 28, 32], [
      { time: '2026-11-26 08:30', text: '积水深度达到 20 cm，进入警戒状态', note: '现场设置警示牌，安排人员值守', tone: 'warning' },
      { time: '2026-11-26 10:20', text: '积水深度 32 cm，进入危险状态', note: '封闭下穿车道，启动移动泵车强排', tone: 'danger' },
    ]),
    points('谭家岭西路下穿', '兰江街道', '下穿立交', '液位计', 45, 'danger', '2026-11-26 10:25', '谭家岭西路与梁周线交叉口', '兰江街道城建办', '市政雨水管网 → 最良江', [0, 8, 18, 30, 38, 45], [
      { time: '2026-11-26 09:10', text: '积水深度达到 18 cm，进入关注状态', note: '安排巡查人员现场观察', tone: 'primary' },
      { time: '2026-11-26 10:25', text: '积水深度 45 cm，进入危险状态', note: '封闭双向车道，2 台移动泵车强排', tone: 'danger' },
    ]),
    points('中山路与阳明东路交叉口', '凤山街道', '道路', '视频', 12, 'watch', '2026-11-26 10:10', '中山路与阳明东路交叉口东南角', '凤山街道城建办', '市政雨水管网 → 候青江', [0, 2, 5, 8, 10, 12], [
      { time: '2026-11-26 09:50', text: '视频识别路面积水，现场复核 12 cm', note: '安排保洁人员清理雨水口', tone: 'primary' },
    ]),
    points('南雷南路小区', '梨洲街道', '小区', '人工', 12, 'watch', '2026-11-26 10:00', '南雷南路 168 号小区出入口', '梨洲街道社区办', '小区排水管网 → 最良江', [0, 3, 6, 9, 11, 12], [
      { time: '2026-11-26 09:40', text: '小区出入口积水 12 cm', note: '物业已设置沙袋挡水', tone: 'warning' },
    ]),
    points('低塘农贸市场', '低塘街道', '市场', '人工', 8, 'watch', '2026-11-26 09:40', '低塘街道农贸市场北门', '低塘街道城建办', '市场排水沟 → 低塘河', [0, 1, 3, 5, 7, 8], [
      { time: '2026-11-26 09:20', text: '市场北门积水 8 cm', note: '已安排人员清扫并疏通排水沟', tone: 'primary' },
    ]),
    points('朗霞工业园', '朗霞街道', '道路', '视频', 0, 'normal', '2026-11-26 09:30', '朗霞工业园纬三路', '朗霞街道城建办', '园区雨水管网 → 朗霞河', [0, 0, 0, 0, 0, 0], [
      { time: '2026-11-26 09:30', text: '视频巡查未见积水', note: '园区排水正常', tone: 'success' },
    ]),
    points('泗门镇中路', '泗门镇', '道路', '液位计', 0, 'handled', '2026-11-26 10:40', '泗门镇中路与振兴路交叉口', '泗门镇城建办', '镇区雨水管网 → 四塘横江', [0, 4, 12, 20, 25, 0], [
      { time: '2026-11-26 09:50', text: '积水深度 25 cm，进入警戒状态', note: '安排强排设备并设置警示', tone: 'warning' },
      { time: '2026-11-26 10:40', text: '积水已排除，恢复通行', note: '强排完成，雨水口清理完毕', tone: 'success' },
    ]),
    points('马渚老街', '马渚镇', '小区', '人工', 0, 'normal', '2026-11-26 09:20', '马渚镇老街中段', '马渚镇城建办', '老街排水沟 → 马渚河', [0, 0, 0, 0, 0, 0], [
      { time: '2026-11-26 09:20', text: '现场巡查未见积水', note: '老街排水沟畅通', tone: 'success' },
    ]),
    points('黄家埠镇中心路', '黄家埠镇', '道路', '人工', 0, 'handled', '2026-11-26 09:10', '黄家埠镇中心路镇政府段', '黄家埠镇城建办', '镇区排水管网 → 黄家埠河', [0, 3, 9, 15, 6, 0], [
      { time: '2026-11-26 08:20', text: '路面出现积水，深度约 15 cm', note: '安排人员打开雨水篦子助排', tone: 'warning' },
      { time: '2026-11-26 09:10', text: '积水排除，道路恢复通行', note: '清理雨水口垃圾，排水恢复正常', tone: 'success' },
    ]),
    points('小曹娥镇沿海北路', '小曹娥镇', '道路', '视频', 0, 'normal', '2026-11-26 09:00', '小曹娥镇沿海北路北段', '小曹娥镇城建办', '镇区雨水管网 → 四塘横江', [0, 0, 0, 0, 0, 0], [
      { time: '2026-11-26 09:00', text: '视频巡查未见积水', note: '道路通行正常', tone: 'success' },
    ]),
    points('丈亭镇渡口路', '丈亭镇', '道路', '人工', 0, 'handled', '2026-11-26 08:50', '丈亭镇渡口路老街段', '丈亭镇城建办', '镇区排水沟 → 姚江', [0, 2, 6, 10, 4, 0], [
      { time: '2026-11-26 08:10', text: '老街段积水约 10 cm', note: '安排人员疏通排水沟', tone: 'warning' },
      { time: '2026-11-26 08:50', text: '积水排除，通行恢复', note: '排水沟清理完成', tone: 'success' },
    ]),
  ]

  const clone = (value) => JSON.parse(JSON.stringify(value))

  const UrbanFloodPage = {
    name: 'UrbanFloodPage',
    mixins: [D.narrowMixin],
    data() {
      return {
        statusMap: STATUS,
        list: clone(SEED),
        streetOptions: D.townshipOptions,
        statusOptions: [
          { label: '正常', value: 'normal' },
          { label: '关注', value: 'watch' },
          { label: '警戒', value: 'warn' },
          { label: '危险', value: 'danger' },
          { label: '已处置', value: 'handled' },
        ],
        form: { street: '', status: '', keyword: '' },
        query: { street: '', status: '', keyword: '' },
        selectedId: '',
        drawerVisible: false,
        reportVisible: false,
        reportForm: { id: '', depth: '', time: '', note: '' },
        handleVisible: false,
        handleForm: { measure: '强排', note: '', time: '' },
      }
    },
    computed: {
      filtered() {
        const q = String(this.query.keyword || '').trim()
        return this.list.filter((item) => {
          if (this.query.street && item.street !== this.query.street) return false
          if (this.query.status && item.status !== this.query.status) return false
          if (q && !(item.name.includes(q) || item.address.includes(q))) return false
          return true
        })
      },
      selected() {
        return this.list.find((item) => item.id === this.selectedId) || null
      },
      stats() {
        const water = this.list.filter((item) => ['watch', 'warn', 'danger'].includes(item.status))
        const severe = this.list.filter((item) => ['warn', 'danger'].includes(item.status))
        const handled = this.list.filter((item) => item.status === 'handled')
        return [
          { label: '易涝点', value: this.list.length, unit: '处', extra: '纳入现场工作监测', tone: 'primary' },
          { label: '当前积水', value: water.length, unit: '处', extra: '关注及以上状态', tone: 'warning' },
          { label: '警戒及以上', value: severe.length, unit: '处', extra: '需现场布控处置', tone: 'danger' },
          { label: '今日已处置', value: handled.length, unit: '处', extra: '积水已排除', tone: 'success' },
        ]
      },
      columns() {
        return [
          { title: '点位名称', dataIndex: 'name', minWidth: 190, slotName: 'name' },
          { title: '所属街道', dataIndex: 'street', width: 110 },
          { title: '类型', dataIndex: 'kind', width: 100 },
          { title: '监测方式', dataIndex: 'monitor', width: 100 },
          { title: '当前积水', dataIndex: 'depth', width: 105, slotName: 'depth' },
          { title: '预警阈值', dataIndex: 'threshold', width: 165 },
          { title: '状态', dataIndex: 'status', width: 95, slotName: 'status' },
          { title: '更新时间', dataIndex: 'updatedAt', width: 150 },
          { title: '操作', dataIndex: 'operations', width: 130, fixed: 'right', slotName: 'operations' },
        ]
      },
      tableScrollX() {
        return 1150
      },
      drawerWidth() {
        return this.isNarrow ? '100%' : 720
      },
      depthBars() {
        if (!this.selected) return []
        const series = this.selected.series || []
        const max = Math.max.apply(null, series.concat([30]))
        return series.map((value, index) => {
          const height = value / max * 120
          return { x: 24 + index * 98, y: 148 - height, height, value }
        })
      },
      reportPointOptions() {
        return this.list.map((item) => ({ label: item.name + '（' + item.street + '）', value: item.id }))
      },
    },
    methods: {
      search() {
        this.query = { ...this.form }
      },
      reset() {
        this.form = { street: '', status: '', keyword: '' }
        this.query = { street: '', status: '', keyword: '' }
      },
      refresh() {
        this.list = clone(SEED)
        ArcoVue.Message.success('已刷新')
      },
      openDetail(record) {
        this.selectedId = record.id
        this.drawerVisible = true
      },
      openReport(record) {
        this.reportForm = {
          id: record ? record.id : (this.list[0] ? this.list[0].id : ''),
          depth: record ? record.depth : '',
          time: D.nowStamp(),
          note: '',
        }
        this.reportVisible = true
      },
      statusByDepth(depth) {
        if (depth <= 0) return 'normal'
        if (depth < 15) return 'watch'
        if (depth < 30) return 'warn'
        return 'danger'
      },
      saveReport() {
        const form = this.reportForm
        const target = this.list.find((item) => item.id === form.id)
        if (!target) {
          ArcoVue.Message.warning('请选择点位')
          return
        }
        const depth = Number(form.depth)
        if (!Number.isFinite(depth) || depth < 0) {
          ArcoVue.Message.warning('请填写有效的积水深度')
          return
        }
        target.depth = depth
        target.status = this.statusByDepth(depth)
        target.updatedAt = form.time || D.nowStamp()
        target.series = target.series.slice(1).concat([depth])
        target.records.push({
          time: target.updatedAt,
          text: '现场上报积水 ' + depth + ' cm，状态更新为' + this.statusMap[target.status].label,
          note: String(form.note || '').trim() || '现场巡查上报',
          tone: target.status === 'danger' ? 'danger' : (target.status === 'warn' ? 'warning' : 'primary'),
        })
        this.reportVisible = false
        ArcoVue.Message.success('积水情况已上报')
      },
      openHandle(record) {
        this.selectedId = record.id
        this.handleForm = { measure: '强排', note: '', time: D.nowStamp() }
        this.handleVisible = true
      },
      saveHandle() {
        const target = this.selected
        if (!target) return
        if (!String(this.handleForm.note || '').trim()) {
          ArcoVue.Message.warning('请填写处置说明')
          return
        }
        target.depth = 0
        target.status = 'handled'
        target.updatedAt = this.handleForm.time || D.nowStamp()
        target.series = target.series.slice(1).concat([0])
        target.records.push({
          time: target.updatedAt,
          text: '完成' + this.handleForm.measure + '处置，积水已排除',
          note: String(this.handleForm.note).trim(),
          tone: 'success',
        })
        this.handleVisible = false
        ArcoVue.Message.success('处置结果已登记')
      },
    },
    template: `
      <div class="fw-page fw-urban">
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
                <a-form-item field="street" label="所属街道">
                  <a-select v-model="form.street" :options="streetOptions" placeholder="全部" allow-clear allow-search />
                </a-form-item>
              </a-col>
              <a-col :xs="24" :sm="12" :md="6">
                <a-form-item field="status" label="状态">
                  <a-select v-model="form.status" :options="statusOptions" placeholder="全部" allow-clear />
                </a-form-item>
              </a-col>
              <a-col :xs="24" :sm="12" :md="8">
                <a-form-item field="keyword" label="关键字">
                  <a-input v-model="form.keyword" placeholder="点位名称 / 地址" allow-clear />
                </a-form-item>
              </a-col>
            </a-row>
          </a-form>
          <div class="fw-search-actions">
            <div class="fw-search-buttons">
              <a-button type="primary" @click="search"><template #icon><icon-search /></template>查询</a-button>
              <a-button @click="reset">重置</a-button>
            </div>
            <a-button type="primary" @click="openReport(null)"><template #icon><icon-plus /></template>上报积水</a-button>
          </div>
        </a-card>

        <a-card class="general-card pro-page-card">
          <div class="fw-card-head">
            <h3 class="fw-card-title">易涝点监测<span class="fw-count">{{ filtered.length }} 处</span></h3>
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
              <div class="fw-cell-sub">{{ record.address }}</div>
            </template>
            <template #depth="{ record }">
              <span class="fw-depth" :class="record.status === 'danger' ? 'is-danger' : (record.status === 'warn' ? 'is-warning' : (record.depth > 0 ? '' : 'is-muted'))">{{ record.depth }} cm</span>
            </template>
            <template #status="{ record }">
              <a-tag :color="statusMap[record.status].color" size="small">{{ statusMap[record.status].label }}</a-tag>
            </template>
            <template #operations="{ record }">
              <span class="fw-ops">
                <a-button type="text" size="small" @click="openDetail(record)">详情</a-button>
                <a-button type="text" size="small" @click="openReport(record)">上报</a-button>
              </span>
            </template>
          </a-table>
        </a-card>

        <a-drawer v-model:visible="drawerVisible" :width="drawerWidth" title="易涝点详情" :footer="false" unmount-on-close>
          <div v-if="selected" class="fw-detail">
            <section class="fw-detail-section">
              <h4 class="fw-detail-title">点位信息</h4>
              <div class="fw-kv-grid">
                <div class="fw-kv"><span class="fw-kv-label">点位名称</span><span class="fw-kv-value">{{ selected.name }}</span></div>
                <div class="fw-kv"><span class="fw-kv-label">所属街道</span><span class="fw-kv-value">{{ selected.street }}</span></div>
                <div class="fw-kv"><span class="fw-kv-label">类型 / 监测方式</span><span class="fw-kv-value">{{ selected.kind }} · {{ selected.monitor }}</span></div>
                <div class="fw-kv"><span class="fw-kv-label">责任单位</span><span class="fw-kv-value">{{ selected.owner }}</span></div>
                <div class="fw-kv"><span class="fw-kv-label">当前积水</span><span class="fw-kv-value" :class="selected.status === 'danger' ? 'is-danger' : ''">{{ selected.depth }} cm</span></div>
                <div class="fw-kv"><span class="fw-kv-label">历史最大积水</span><span class="fw-kv-value">{{ selected.historyMax }} cm</span></div>
                <div class="fw-kv is-wide"><span class="fw-kv-label">点位地址</span><span class="fw-kv-value">{{ selected.address }}</span></div>
                <div class="fw-kv is-wide"><span class="fw-kv-label">排水去向</span><span class="fw-kv-value">{{ selected.drain }}</span></div>
                <div class="fw-kv is-wide"><span class="fw-kv-label">预警阈值</span><span class="fw-kv-value">关注 5 cm · 警戒 15 cm · 危险 30 cm</span></div>
              </div>
            </section>

            <section class="fw-detail-section">
              <h4 class="fw-detail-title">近 6 小时积水过程</h4>
              <div class="fw-chart-box">
                <svg viewBox="0 0 640 180" role="img" aria-label="近 6 小时积水过程">
                  <line v-for="n in 4" :key="n" x1="16" :x2="624" :y1="28 + (n - 1) * 40" :y2="28 + (n - 1) * 40" stroke="var(--color-border-2)" stroke-dasharray="3 4" stroke-width="1" />
                  <rect v-for="(bar, index) in depthBars" :key="index" :x="bar.x" :y="bar.y" width="46" :height="bar.height" rx="3" fill="rgba(37, 99, 235, 0.65)" />
                </svg>
              </div>
              <div class="fw-chart-legend"><span><i class="is-bar"></i>积水深度（cm）</span><span>纵轴按当前最大值自适应</span></div>
            </section>

            <section class="fw-detail-section">
              <div class="fw-card-head">
                <h4 class="fw-detail-title" style="margin-bottom: 0">处置记录</h4>
                <a-button size="small" :disabled="selected.status === 'handled' || selected.status === 'normal'" @click="openHandle(selected)">登记处置</a-button>
              </div>
              <div v-if="selected.records.length" class="fw-timeline">
                <div v-for="(item, index) in selected.records" :key="index" class="fw-timeline-item" :class="'is-' + item.tone">
                  <div class="fw-timeline-time">{{ item.time }}</div>
                  <div class="fw-timeline-text">{{ item.text }}</div>
                  <div class="fw-timeline-note">{{ item.note }}</div>
                </div>
              </div>
              <a-empty v-else description="暂无处置记录" />
            </section>
          </div>
        </a-drawer>

        <a-modal v-model:visible="reportVisible" title="上报积水情况" :width="isNarrow ? '96%' : 520" unmount-on-close :mask-closable="false">
          <a-form :model="reportForm" layout="vertical">
            <a-form-item label="点位" required>
              <a-select v-model="reportForm.id" :options="reportPointOptions" allow-search />
            </a-form-item>
            <a-row :gutter="16">
              <a-col :xs="24" :sm="12">
                <a-form-item label="积水深度（cm）" required>
                  <a-input-number v-model="reportForm.depth" :min="0" :max="200" style="width: 100%" />
                </a-form-item>
              </a-col>
              <a-col :xs="24" :sm="12">
                <a-form-item label="发现时间" required>
                  <a-date-picker v-model="reportForm.time" show-time value-format="YYYY-MM-DD HH:mm" style="width: 100%" />
                </a-form-item>
              </a-col>
            </a-row>
            <a-form-item label="现场情况">
              <a-textarea v-model="reportForm.note" :auto-size="{ minRows: 2, maxRows: 4 }" placeholder="填写积水范围、交通影响与已采取措施" />
            </a-form-item>
          </a-form>
          <template #footer>
            <a-button @click="reportVisible = false">取消</a-button>
            <a-button type="primary" @click="saveReport">上报</a-button>
          </template>
        </a-modal>

        <a-modal v-model:visible="handleVisible" title="登记处置结果" :width="isNarrow ? '96%' : 520" unmount-on-close :mask-closable="false">
          <a-form :model="handleForm" layout="vertical">
            <a-form-item label="处置措施" required>
              <a-select v-model="handleForm.measure">
                <a-option value="强排">强排</a-option>
                <a-option value="布控">现场布控</a-option>
                <a-option value="封控">交通封控</a-option>
                <a-option value="疏通">管网疏通</a-option>
              </a-select>
            </a-form-item>
            <a-form-item label="处置说明" required>
              <a-textarea v-model="handleForm.note" :auto-size="{ minRows: 2, maxRows: 4 }" placeholder="填写处置过程与结果" />
            </a-form-item>
            <a-form-item label="完成时间" required>
              <a-date-picker v-model="handleForm.time" show-time value-format="YYYY-MM-DD HH:mm" style="width: 100%" />
            </a-form-item>
          </a-form>
          <template #footer>
            <a-button @click="handleVisible = false">取消</a-button>
            <a-button type="primary" @click="saveHandle">提交</a-button>
          </template>
        </a-modal>
      </div>
    `,
  }

  mountProPage({
    pageKey: cfg.pageKey,
    title: cfg.title,
    pageComponent: UrbanFloodPage,
    breadcrumb: true,
  })
})()
