;(function () {
  const D = window.FieldWorkData
  const cfg = window.FieldWorkPage || { pageKey: 'field/dispatch', title: '工程调度' }

  const STATUS = {
    pending: { label: '待执行', color: 'gray' },
    running: { label: '执行中', color: 'arcoblue' },
    done: { label: '已完成', color: 'green' },
    stopped: { label: '已终止', color: 'red' },
  }

  const TYPE_COLOR = { 水库: 'cyan', 水闸: 'purple', 泵站: 'green' }

  function round2(value) {
    return Math.round(value * 100) / 100
  }

  function addHours(text, hours) {
    const date = new Date(String(text).replace(/-/g, '/'))
    date.setHours(date.getHours() + hours)
    return D.stamp(date)
  }

  function levelsAround(start, peak, end, startTime, step) {
    const fractions = [0, 0.18, 0.4, 0.62, 0.84, 1]
    const rows = fractions.map((fraction, index) => ({
      time: addHours(startTime, step * index),
      value: round2(start + (peak - start) * fraction),
    }))
    for (let index = 1; index <= 7; index += 1) {
      rows.push({
        time: addHours(startTime, step * (5 + index)),
        value: round2(peak + (end - peak) * (index / 7)),
      })
    }
    return rows
  }

  // 原型示意数据：调度指令、执行过程与调度统计用于演示，不代表真实调度指令
  const SEED = [
    {
      id: 'dd-1',
      no: 'DD2026112601',
      project: '四明湖水库',
      type: '水库',
      mode: '预泄',
      orderTime: '2026-11-26 08:30',
      target: '库水位 16.50 m',
      status: 'running',
      execTime: '2026-11-26 08:45',
      feedbackPerson: '陈工',
      issuer: '市水利局水旱灾害防御科',
      reviewer: '市防指办',
      basis: '四明湖水库库水位超汛限 0.12 m，按调度规程预泄',
      levelLabel: '库水位',
      levels: levelsAround(16.82, 17.35, 16.9, '2026-11-26 08:00', 3),
      process: [
        { time: '2026-11-26 08:45', action: '开启泄洪设施', value: '1# 闸门 0.5 m', note: '下泄流量 40 m³/s' },
        { time: '2026-11-26 10:00', action: '调整开度', value: '1# 闸门 0.8 m', note: '下泄流量 65 m³/s' },
        { time: '2026-11-26 12:00', action: '稳定下泄', value: '80 m³/s', note: '库水位开始回落' },
      ],
      stats: [
        { label: '拦洪量', value: '356.99', unit: '万m³' },
        { label: '拦洪率', value: '100', unit: '%' },
        { label: '削峰率', value: '42', unit: '%' },
        { label: '洪峰流量', value: '320', unit: 'm³/s' },
        { label: '峰现时间', value: '2026-11-27 14:00', unit: '' },
        { label: '预泄水量', value: '126.00', unit: '万m³' },
        { label: '预泄流量', value: '80', unit: 'm³/s' },
        { label: '最高库水位', value: '17.35', unit: 'm' },
        { label: '最大出库流量', value: '180', unit: 'm³/s' },
      ],
    },
    {
      id: 'dd-2',
      no: 'DD2026112602',
      project: '蜀山大闸',
      type: '水闸',
      mode: '泄洪',
      orderTime: '2026-11-26 07:00',
      target: '下泄流量 180 m³/s',
      status: 'done',
      execTime: '2026-11-26 07:20',
      feedbackPerson: '李工',
      issuer: '市水利局水旱灾害防御科',
      reviewer: '市防指办',
      basis: '姚江干流上游来水增大，按控泄方案开闸泄洪',
      levelLabel: '闸上水位',
      levels: levelsAround(4.12, 4.35, 4.05, '2026-11-26 06:00', 2),
      process: [
        { time: '2026-11-26 07:20', action: '开启闸门', value: '3 孔 0.8 m', note: '初始下泄 90 m³/s' },
        { time: '2026-11-26 08:10', action: '调整至目标', value: '3 孔 1.2 m', note: '下泄流量 180 m³/s' },
        { time: '2026-11-26 12:00', action: '执行完成', value: '180 m³/s', note: '闸上水位回落至 4.10 m' },
      ],
      stats: [
        { label: '最大过闸流量', value: '180', unit: 'm³/s' },
        { label: '闸上最高水位', value: '4.35', unit: 'm' },
        { label: '闸下最高水位', value: '3.88', unit: 'm' },
        { label: '调度历时', value: '4.7', unit: 'h' },
        { label: '过闸水量', value: '268.00', unit: '万m³' },
      ],
    },
    {
      id: 'dd-3',
      no: 'DD2026112603',
      project: '梁辉泵站',
      type: '泵站',
      mode: '排涝',
      orderTime: '2026-11-26 06:30',
      target: '开启 2 台机组',
      status: 'running',
      execTime: '2026-11-26 06:40',
      feedbackPerson: '王工',
      issuer: '市水利局水旱灾害防御科',
      reviewer: '市防指办',
      basis: '城区片内河水位持续上涨，启动泵站强排',
      levelLabel: '站前水位',
      levels: levelsAround(3.18, 3.42, 3.2, '2026-11-26 06:00', 2),
      process: [
        { time: '2026-11-26 06:40', action: '启动 1# 机组', value: '1 台', note: '排涝流量 12 m³/s' },
        { time: '2026-11-26 07:00', action: '启动 2# 机组', value: '2 台', note: '排涝流量 24 m³/s' },
      ],
      stats: [
        { label: '运行机组', value: '2', unit: '台' },
        { label: '排涝流量', value: '24', unit: 'm³/s' },
        { label: '排涝历时', value: '8.0', unit: 'h' },
        { label: '排涝水量', value: '69.10', unit: '万m³' },
        { label: '站前最高水位', value: '3.42', unit: 'm' },
      ],
    },
    {
      id: 'dd-4',
      no: 'DD2026112604',
      project: '陆埠水库',
      type: '水库',
      mode: '控泄',
      orderTime: '2026-11-26 09:00',
      target: '出库流量 60 m³/s',
      status: 'pending',
      execTime: '',
      feedbackPerson: '—',
      issuer: '市水利局水旱灾害防御科',
      reviewer: '市防指办',
      basis: '陆埠水库水位接近汛限，按控泄方案控制出库',
      levelLabel: '库水位',
      levels: [],
      process: [],
      stats: [
        { label: '目标出库流量', value: '60', unit: 'm³/s' },
        { label: '当前库水位', value: '45.20', unit: 'm' },
        { label: '汛限水位', value: '46.00', unit: 'm' },
      ],
    },
    {
      id: 'dd-5',
      no: 'DD2026112605',
      project: '双溪口水库',
      type: '水库',
      mode: '停机',
      orderTime: '2026-11-25 20:00',
      target: '出库流量 0 m³/s',
      status: 'done',
      execTime: '2026-11-25 20:15',
      feedbackPerson: '张工',
      issuer: '市水利局水旱灾害防御科',
      reviewer: '市防指办',
      basis: '入库流量回落，停止发电下泄，减少下游压力',
      levelLabel: '库水位',
      levels: levelsAround(102.62, 102.68, 102.4, '2026-11-25 18:00', 2),
      process: [
        { time: '2026-11-25 20:15', action: '关闭发电机组', value: '0 m³/s', note: '出库流量归零' },
      ],
      stats: [
        { label: '出库流量', value: '0', unit: 'm³/s' },
        { label: '最高库水位', value: '102.68', unit: 'm' },
        { label: '调度历时', value: '0.3', unit: 'h' },
      ],
    },
    {
      id: 'dd-6',
      no: 'DD2026112506',
      project: '城区泵站',
      type: '泵站',
      mode: '排涝',
      orderTime: '2026-11-25 18:00',
      target: '开启 1 台机组',
      status: 'done',
      execTime: '2026-11-25 18:20',
      feedbackPerson: '王工',
      issuer: '市水利局水旱灾害防御科',
      reviewer: '市防指办',
      basis: '城区内河水位上涨，启动单机排涝',
      levelLabel: '站前水位',
      levels: levelsAround(3.05, 3.22, 3.08, '2026-11-25 18:00', 2),
      process: [
        { time: '2026-11-25 18:20', action: '启动 1# 机组', value: '1 台', note: '排涝流量 8 m³/s' },
        { time: '2026-11-26 02:00', action: '停机', value: '0 m³/s', note: '水位回落至 3.08 m' },
      ],
      stats: [
        { label: '运行机组', value: '1', unit: '台' },
        { label: '排涝流量', value: '8', unit: 'm³/s' },
        { label: '排涝历时', value: '7.7', unit: 'h' },
        { label: '排涝水量', value: '22.10', unit: '万m³' },
        { label: '站前最高水位', value: '3.22', unit: 'm' },
      ],
    },
    {
      id: 'dd-7',
      no: 'DD2026112507',
      project: '牟山湖闸',
      type: '水闸',
      mode: '分洪',
      orderTime: '2026-11-25 22:00',
      target: '分洪流量 120 m³/s',
      status: 'done',
      execTime: '2026-11-25 22:30',
      feedbackPerson: '李工',
      issuer: '市水利局水旱灾害防御科',
      reviewer: '市防指办',
      basis: '姚江干流水位上涨，启用牟山湖蓄滞洪区分洪',
      levelLabel: '闸上水位',
      levels: levelsAround(2.86, 3.05, 2.9, '2026-11-25 22:00', 2),
      process: [
        { time: '2026-11-25 22:30', action: '开启分洪闸', value: '2 孔 1.0 m', note: '分洪流量 120 m³/s' },
      ],
      stats: [
        { label: '最大分洪流量', value: '120', unit: 'm³/s' },
        { label: '闸上最高水位', value: '3.05', unit: 'm' },
        { label: '调度历时', value: '6.0', unit: 'h' },
        { label: '分洪水量', value: '259.20', unit: '万m³' },
      ],
    },
    {
      id: 'dd-8',
      no: 'DD2026112508',
      project: '丈亭闸',
      type: '水闸',
      mode: '控泄',
      orderTime: '2026-11-25 16:00',
      target: '下泄流量 80 m³/s',
      status: 'stopped',
      execTime: '2026-11-25 16:40',
      feedbackPerson: '赵工',
      issuer: '市水利局水旱灾害防御科',
      reviewer: '市防指办',
      basis: '下游区间水位偏高，暂缓控泄',
      levelLabel: '闸上水位',
      levels: levelsAround(3.72, 3.78, 3.7, '2026-11-25 16:00', 2),
      process: [
        { time: '2026-11-25 16:40', action: '终止指令', value: '维持现状', note: '接市防指通知，下游水位偏高暂缓下泄' },
      ],
      stats: [
        { label: '闸上水位', value: '3.78', unit: 'm' },
        { label: '闸下水位', value: '3.65', unit: 'm' },
        { label: '执行结果', value: '终止', unit: '' },
      ],
    },
  ]

  const clone = (value) => JSON.parse(JSON.stringify(value))

  const DispatchPage = {
    name: 'DispatchPage',
    mixins: [D.narrowMixin],
    data() {
      return {
        statusMap: STATUS,
        typeColor: TYPE_COLOR,
        list: clone(SEED),
        typeOptions: [
          { label: '水库', value: '水库' },
          { label: '水闸', value: '水闸' },
          { label: '泵站', value: '泵站' },
        ],
        statusOptions: [
          { label: '待执行', value: 'pending' },
          { label: '执行中', value: 'running' },
          { label: '已完成', value: 'done' },
          { label: '已终止', value: 'stopped' },
        ],
        form: { type: '', status: '', keyword: '' },
        query: { type: '', status: '', keyword: '' },
        selectedId: '',
        drawerVisible: false,
        orderVisible: false,
        orderForm: { project: '', mode: '预泄', target: '', planTime: '', note: '' },
        feedbackVisible: false,
        feedbackTargetId: '',
        feedbackForm: { status: 'running', actual: '', note: '' },
      }
    },
    computed: {
      filtered() {
        const q = String(this.query.keyword || '').trim()
        return this.list.filter((item) => {
          if (this.query.type && item.type !== this.query.type) return false
          if (this.query.status && item.status !== this.query.status) return false
          if (q && !(item.project.includes(q) || item.no.includes(q))) return false
          return true
        })
      },
      selected() {
        return this.list.find((item) => item.id === this.selectedId) || null
      },
      stats() {
        return [
          { label: '本轮调度指令', value: this.list.length, unit: '条', extra: '含水库、水闸与泵站', tone: 'primary' },
          { label: '执行中', value: this.list.filter((item) => item.status === 'running').length, unit: '条', extra: '现场正在执行', tone: 'warning' },
          { label: '已完成', value: this.list.filter((item) => item.status === 'done').length, unit: '条', extra: '已反馈执行结果', tone: 'success' },
          { label: '超汛限水库', value: 1, unit: '座', extra: '四明湖水库超汛限 0.12 m', tone: 'danger' },
        ]
      },
      projectOptions() {
        return D.reservoirOptions.concat(D.gateOptions, D.pumpOptions)
      },
      modeOptions() {
        return ['预泄', '拦洪', '控泄', '泄洪', '排涝', '分洪', '停机'].map((value) => ({ label: value, value }))
      },
      columns() {
        return [
          { title: '指令编号', dataIndex: 'no', width: 160 },
          { title: '工程', dataIndex: 'project', width: 130, slotName: 'project' },
          { title: '类型', dataIndex: 'type', width: 85, slotName: 'type' },
          { title: '调度方式', dataIndex: 'mode', width: 100, slotName: 'mode' },
          { title: '指令时间', dataIndex: 'orderTime', width: 155 },
          { title: '调度目标', dataIndex: 'target', minWidth: 160 },
          { title: '执行状态', dataIndex: 'status', width: 100, slotName: 'status' },
          { title: '执行时间', dataIndex: 'execTime', width: 155, slotName: 'execTime' },
          { title: '反馈人', dataIndex: 'feedbackPerson', width: 90 },
          { title: '操作', dataIndex: 'operations', width: 120, fixed: 'right', slotName: 'operations' },
        ]
      },
      tableScrollX() {
        return 1240
      },
      drawerWidth() {
        return this.isNarrow ? '100%' : 780
      },
      chartPoints() {
        const levels = (this.selected && this.selected.levels) || []
        if (levels.length < 2) return { points: '', range: '' }
        const values = levels.map((item) => item.value)
        const min = Math.min.apply(null, values)
        const max = Math.max.apply(null, values)
        const pad = Math.max((max - min) * 0.15, 0.05)
        const low = min - pad
        const high = max + pad
        const points = levels.map((item, index) => {
          const x = 8 + (index / (levels.length - 1)) * 624
          const y = 168 - ((item.value - low) / (high - low)) * 150
          return round2(x) + ',' + round2(y)
        }).join(' ')
        return { points, range: low.toFixed(2) + ' ~ ' + high.toFixed(2) + ' m' }
      },
    },
    methods: {
      search() {
        this.query = { ...this.form }
      },
      reset() {
        this.form = { type: '', status: '', keyword: '' }
        this.query = { type: '', status: '', keyword: '' }
      },
      refresh() {
        this.list = clone(SEED)
        ArcoVue.Message.success('已刷新')
      },
      openDetail(record) {
        this.selectedId = record.id
        this.drawerVisible = true
      },
      openOrder() {
        this.orderForm = { project: '', mode: '预泄', target: '', planTime: D.nowStamp(), note: '' }
        this.orderVisible = true
      },
      saveOrder() {
        const form = this.orderForm
        if (!form.project) {
          ArcoVue.Message.warning('请选择调度工程')
          return
        }
        if (!String(form.target || '').trim()) {
          ArcoVue.Message.warning('请填写调度目标')
          return
        }
        const type = D.reservoirs.includes(form.project) ? '水库' : (D.gates.includes(form.project) ? '水闸' : '泵站')
        const seq = String(this.list.length + 1).padStart(2, '0')
        this.list.unshift({
          id: 'dd-' + Date.now(),
          no: 'DD' + D.nowStamp().slice(0, 10).replace(/-/g, '') + seq,
          project: form.project,
          type,
          mode: form.mode,
          orderTime: D.nowStamp(),
          target: String(form.target).trim(),
          status: 'pending',
          execTime: '',
          feedbackPerson: '—',
          issuer: '市水利局水旱灾害防御科',
          reviewer: '市防指办',
          basis: String(form.note || '').trim() || '现场工作调度指令',
          levelLabel: type === '水库' ? '库水位' : (type === '水闸' ? '闸上水位' : '站前水位'),
          levels: [],
          process: [],
          stats: [
            { label: '调度目标', value: String(form.target).trim(), unit: '' },
            { label: '计划执行', value: form.planTime || '待定', unit: '' },
          ],
        })
        this.orderVisible = false
        ArcoVue.Message.success('调度指令已下达')
      },
      openFeedback(record) {
        this.feedbackTargetId = record.id
        this.feedbackForm = { status: record.status === 'pending' ? 'running' : record.status, actual: '', note: '' }
        this.feedbackVisible = true
      },
      saveFeedback() {
        const target = this.list.find((item) => item.id === this.feedbackTargetId)
        if (!target) return
        if (!String(this.feedbackForm.actual || '').trim()) {
          ArcoVue.Message.warning('请填写实际执行值')
          return
        }
        target.status = this.feedbackForm.status
        target.execTime = D.nowStamp()
        target.feedbackPerson = '值班员'
        target.process.push({
          time: D.nowStamp(),
          action: this.statusMap[this.feedbackForm.status].label,
          value: String(this.feedbackForm.actual).trim(),
          note: String(this.feedbackForm.note || '').trim() || '现场执行反馈',
        })
        this.feedbackVisible = false
        ArcoVue.Message.success('执行反馈已提交')
      },
    },
    template: `
      <div class="fw-page fw-dispatch">
        <a-card class="general-card pro-page-card">
          <div class="fw-stats">
            <div v-for="(s, index) in stats" :key="index" class="fw-stat" :class="s.tone ? 'is-' + s.tone : ''">
              <span class="fw-stat-label"><i class="fw-stat-dot"></i>{{ s.label }}</span>
              <span class="fw-stat-value">{{ s.value }}<em>{{ s.unit }}</em></span>
              <span class="fw-stat-extra">{{ s.extra }}</span>
            </div>
          </div>
        </a-card>

        <a-card class="general-card pro-page-card">
          <a-row class="pro-search-panel pro-search-panel--single">
            <a-col :flex="isNarrow ? '100%' : 1">
              <a-form class="pro-search-form is-collapsed" :model="form" :layout="isNarrow ? 'vertical' : 'horizontal'" :label-col-props="isNarrow ? undefined : { flex: '6em' }" :wrapper-col-props="isNarrow ? undefined : { flex: 1 }" label-align="left">
                <a-row :gutter="16">
                  <a-col :xs="24" :sm="12" :md="8">
                    <a-form-item field="type" label="工程类型">
                      <a-select v-model="form.type" :options="typeOptions" placeholder="全部" allow-clear />
                    </a-form-item>
                  </a-col>
                  <a-col :xs="24" :sm="12" :md="8">
                    <a-form-item field="status" label="执行状态">
                      <a-select v-model="form.status" :options="statusOptions" placeholder="全部" allow-clear />
                    </a-form-item>
                  </a-col>
                  <a-col :xs="24" :sm="12" :md="8">
                    <a-form-item field="keyword" label="关键字">
                      <a-input v-model="form.keyword" placeholder="工程名称 / 指令编号" allow-clear @press-enter="search" />
                    </a-form-item>
                  </a-col>
                </a-row>
              </a-form>
            </a-col>
            <a-col :flex="isNarrow ? '100%' : 'none'" class="pro-search-actions is-collapsed" :class="{ 'is-mobile': isNarrow }">
              <a-button type="primary" @click="search"><template #icon><icon-search /></template>查询</a-button>
              <a-button @click="reset">重置</a-button>
            </a-col>
          </a-row>
        </a-card>

        <a-card class="general-card pro-page-card">
          <div class="pro-toolbar">
            <h2 class="pro-menu-title">调度指令<span class="fw-count">{{ filtered.length }} 条</span></h2>
            <div class="pro-toolbar-right">
              <a-button type="primary" @click="openOrder"><template #icon><icon-plus /></template>下达调度指令</a-button>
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
            <template #project="{ record }">
              <div class="fw-cell-main">{{ record.project }}</div>
            </template>
            <template #type="{ record }">
              <a-tag :color="typeColor[record.type]" size="small">{{ record.type }}</a-tag>
            </template>
            <template #mode="{ record }">
              <a-tag color="arcoblue" size="small">{{ record.mode }}</a-tag>
            </template>
            <template #status="{ record }">
              <a-tag :color="statusMap[record.status].color" size="small">{{ statusMap[record.status].label }}</a-tag>
            </template>
            <template #execTime="{ record }">{{ record.execTime || '—' }}</template>
            <template #operations="{ record }">
              <span class="fw-ops">
                <a-button type="text" size="small" @click="openDetail(record)">详情</a-button>
                <a-button type="text" size="small" :disabled="record.status === 'done' || record.status === 'stopped'" @click="openFeedback(record)">反馈</a-button>
              </span>
            </template>
          </a-table>
        </a-card>

        <a-drawer v-model:visible="drawerVisible" :width="drawerWidth" title="调度指令详情" :footer="false" unmount-on-close>
          <div v-if="selected" class="fw-detail">
            <section class="fw-detail-section">
              <h4 class="fw-detail-title">指令信息</h4>
              <div class="fw-kv-grid">
                <div class="fw-kv"><span class="fw-kv-label">指令编号</span><span class="fw-kv-value">{{ selected.no }}</span></div>
                <div class="fw-kv"><span class="fw-kv-label">工程</span><span class="fw-kv-value">{{ selected.project }}（{{ selected.type }}）</span></div>
                <div class="fw-kv"><span class="fw-kv-label">调度方式</span><span class="fw-kv-value">{{ selected.mode }}</span></div>
                <div class="fw-kv"><span class="fw-kv-label">调度目标</span><span class="fw-kv-value">{{ selected.target }}</span></div>
                <div class="fw-kv"><span class="fw-kv-label">指令时间</span><span class="fw-kv-value">{{ selected.orderTime }}</span></div>
                <div class="fw-kv"><span class="fw-kv-label">执行状态</span><span class="fw-kv-value">{{ statusMap[selected.status].label }}</span></div>
                <div class="fw-kv"><span class="fw-kv-label">下达人</span><span class="fw-kv-value">{{ selected.issuer }}</span></div>
                <div class="fw-kv"><span class="fw-kv-label">审核人</span><span class="fw-kv-value">{{ selected.reviewer }}</span></div>
                <div class="fw-kv is-wide"><span class="fw-kv-label">指令依据</span><span class="fw-kv-value">{{ selected.basis }}</span></div>
              </div>
            </section>

            <section class="fw-detail-section">
              <h4 class="fw-detail-title">执行过程</h4>
              <a-table
                v-if="selected.process.length"
                :columns="[{ title: '时间', dataIndex: 'time', width: 150 }, { title: '动作', dataIndex: 'action', width: 130 }, { title: '执行值', dataIndex: 'value', width: 130 }, { title: '说明', dataIndex: 'note', minWidth: 200 }]"
                :data="selected.process"
                :pagination="false"
                :bordered="false"
                :scroll="{ x: 620 }"
                row-key="time"
              />
              <a-empty v-else description="指令尚未执行，暂无过程记录" />
            </section>

            <section class="fw-detail-section">
              <h4 class="fw-detail-title">{{ selected.levelLabel }}过程</h4>
              <div v-if="selected.levels.length > 1" class="fw-chart-box">
                <svg viewBox="0 0 640 180" role="img" aria-label="水位过程">
                  <line v-for="n in 4" :key="n" x1="8" :x2="632" :y1="18 + (n - 1) * 50" :y2="18 + (n - 1) * 50" stroke="var(--color-border-2)" stroke-dasharray="3 4" stroke-width="1" />
                  <polyline :points="chartPoints.points" fill="none" stroke="rgb(37, 99, 235)" stroke-width="2" stroke-linejoin="round" />
                </svg>
              </div>
              <a-empty v-else description="暂无过程数据" />
              <div v-if="chartPoints.range" class="fw-chart-legend"><span><i class="is-solid"></i>{{ selected.levelLabel }}</span><span>纵轴范围：{{ chartPoints.range }}</span></div>
            </section>

            <section class="fw-detail-section">
              <h4 class="fw-detail-title">调度统计</h4>
              <div class="fw-kv-grid">
                <div v-for="(item, index) in selected.stats" :key="index" class="fw-kv">
                  <span class="fw-kv-label">{{ item.label }}</span>
                  <span class="fw-kv-value">{{ item.value }} {{ item.unit }}</span>
                </div>
              </div>
            </section>
          </div>
        </a-drawer>

        <a-modal v-model:visible="orderVisible" title="下达调度指令" :width="isNarrow ? '96%' : 600" unmount-on-close :mask-closable="false">
          <a-form :model="orderForm" layout="vertical">
            <a-row :gutter="16">
              <a-col :xs="24" :sm="12">
                <a-form-item label="调度工程" required>
                  <a-select v-model="orderForm.project" :options="projectOptions" placeholder="请选择工程" allow-search />
                </a-form-item>
              </a-col>
              <a-col :xs="24" :sm="12">
                <a-form-item label="调度方式" required>
                  <a-select v-model="orderForm.mode" :options="modeOptions" />
                </a-form-item>
              </a-col>
              <a-col :xs="24" :sm="12">
                <a-form-item label="调度目标" required>
                  <a-input v-model="orderForm.target" placeholder="如：库水位 16.50 m" allow-clear />
                </a-form-item>
              </a-col>
              <a-col :xs="24" :sm="12">
                <a-form-item label="计划执行时间">
                  <a-date-picker v-model="orderForm.planTime" show-time value-format="YYYY-MM-DD HH:mm" style="width: 100%" />
                </a-form-item>
              </a-col>
              <a-col :span="24">
                <a-form-item label="指令说明">
                  <a-textarea v-model="orderForm.note" :auto-size="{ minRows: 2, maxRows: 4 }" placeholder="填写调度依据与注意事项" />
                </a-form-item>
              </a-col>
            </a-row>
          </a-form>
          <template #footer>
            <a-button @click="orderVisible = false">取消</a-button>
            <a-button type="primary" @click="saveOrder">下达</a-button>
          </template>
        </a-modal>

        <a-modal v-model:visible="feedbackVisible" title="执行情况反馈" :width="isNarrow ? '96%' : 520" unmount-on-close :mask-closable="false">
          <a-form :model="feedbackForm" layout="vertical">
            <a-form-item label="执行状态" required>
              <a-select v-model="feedbackForm.status">
                <a-option value="running">执行中</a-option>
                <a-option value="done">已完成</a-option>
                <a-option value="stopped">已终止</a-option>
              </a-select>
            </a-form-item>
            <a-form-item label="实际执行值" required>
              <a-input v-model="feedbackForm.actual" placeholder="如：下泄流量 80 m³/s" allow-clear />
            </a-form-item>
            <a-form-item label="反馈说明">
              <a-textarea v-model="feedbackForm.note" :auto-size="{ minRows: 2, maxRows: 4 }" placeholder="填写现场执行情况" />
            </a-form-item>
          </a-form>
          <template #footer>
            <a-button @click="feedbackVisible = false">取消</a-button>
            <a-button type="primary" @click="saveFeedback">提交反馈</a-button>
          </template>
        </a-modal>
      </div>
    `,
  }

  mountProPage({
    pageKey: cfg.pageKey,
    title: cfg.title,
    pageComponent: DispatchPage,
    breadcrumb: true,
  })
})()
