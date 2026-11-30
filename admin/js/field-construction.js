;(function () {
  const D = window.FieldWorkData
  const cfg = window.FieldWorkPage || { pageKey: 'field/construction', title: '在建工程' }

  const STATUS = {
    building: { label: '施工中', color: 'arcoblue' },
    stopped: { label: '已停工', color: 'orange' },
    finished: { label: '已完工', color: 'green' },
  }

  const PLAN = {
    approved: { label: '已批复', color: 'green' },
    drafting: { label: '编制中', color: 'orange' },
    none: { label: '无', color: 'red' },
  }

  // 原型示意数据：工程、度汛措施与检查记录用于演示，不代表真实在建工程台账
  const SEED = [
    {
      id: 'ct-1',
      name: '姚江干流堤防加固工程（二期）',
      type: '堤防',
      town: '凤山街道',
      contractor: '施工Ⅰ标项目部',
      plan: 'approved',
      status: 'building',
      owner: '周明（市水利局建管科）',
      lastCheck: '2026-11-24',
      hazards: 1,
      content: '堤防加固 3.2 km，含防浪墙与堤顶道路改造',
      period: '2026-03 至 2027-12',
      standard: '50 年一遇防洪标准',
      measures: ['汛前完成临时围堰拆除', '编制度汛方案并报市防指备案', '落实 24 小时值守与巡查'],
      records: [
        { time: '2026-11-24', checker: '王磊（市水利局建管科）', problem: '堤防桩号 K2+300 临时围堰未完全拆除', rectification: '汛前完成拆除并恢复河道断面', state: '整改中' },
      ],
    },
    {
      id: 'ct-2',
      name: '西分工程闸站配套',
      type: '闸站',
      town: '泗门镇',
      contractor: '施工Ⅱ标项目部',
      plan: 'approved',
      status: 'building',
      owner: '钱峰（市水利局建管科）',
      lastCheck: '2026-11-25',
      hazards: 0,
      content: '西分工程配套闸站土建及机电设备安装',
      period: '2026-05 至 2027-06',
      standard: '50 年一遇防洪标准',
      measures: ['闸站基坑周边设置临时围堰', '汛期停止基坑开挖', '储备应急排水设备'],
      records: [
        { time: '2026-11-25', checker: '钱峰（市水利局建管科）', problem: '未发现问题', rectification: '—', state: '已完成' },
      ],
    },
    {
      id: 'ct-3',
      name: '陶家路江整治工程',
      type: '河道整治',
      town: '泗门镇',
      contractor: '施工Ⅲ标项目部',
      plan: 'approved',
      status: 'stopped',
      owner: '赵勇（泗门镇城建办）',
      lastCheck: '2026-11-23',
      hazards: 1,
      content: '河道拓浚 2.6 km，护岸及滨河绿化',
      period: '2026-04 至 2027-03',
      standard: '20 年一遇排涝标准',
      measures: ['汛期全面停工', '拆除阻水施工便道', '恢复河道行洪断面'],
      records: [
        { time: '2026-11-23', checker: '李宏（市水利局建管科）', problem: '施工便道占用河道行洪断面', rectification: '立即停工并拆除便道', state: '已停工' },
      ],
    },
    {
      id: 'ct-4',
      name: '出海口泵站设备安装',
      type: '闸站',
      town: '小曹娥镇',
      contractor: '施工Ⅰ标项目部',
      plan: 'drafting',
      status: 'building',
      owner: '孙杰（市水利局建管科）',
      lastCheck: '2026-11-26',
      hazards: 1,
      content: '出海口泵站 4 台机组及电气设备安装',
      period: '2026-08 至 2027-04',
      standard: '50 年一遇排涝标准',
      measures: ['加快度汛方案编制报批', '临时用电规范敷设', '设备堆放区设置围挡'],
      records: [
        { time: '2026-11-26', checker: '孙杰（市水利局建管科）', problem: '临时用电线路敷设不规范', rectification: '按规范重新敷设并验收', state: '整改中' },
      ],
    },
    {
      id: 'ct-5',
      name: '候青江护岸修复',
      type: '堤防',
      town: '阳明街道',
      contractor: '施工Ⅳ标项目部',
      plan: 'approved',
      status: 'stopped',
      owner: '吴敏（阳明街道城建办）',
      lastCheck: '2026-11-22',
      hazards: 0,
      content: '候青江护岸修复 0.8 km',
      period: '2026-06 至 2026-12',
      standard: '20 年一遇防洪标准',
      measures: ['汛期停工', '设置临时警示标志', '汛后恢复施工'],
      records: [
        { time: '2026-11-22', checker: '吴敏（阳明街道城建办）', problem: '未发现问题', rectification: '—', state: '已完成' },
      ],
    },
    {
      id: 'ct-6',
      name: '梁辉溪治理工程',
      type: '河道整治',
      town: '梁弄镇',
      contractor: '施工Ⅱ标项目部',
      plan: 'approved',
      status: 'building',
      owner: '张建国（梁弄镇农业农村办）',
      lastCheck: '2026-11-25',
      hazards: 0,
      content: '梁辉溪河道整治 1.9 km，含堰坝改造',
      period: '2026-07 至 2027-05',
      standard: '20 年一遇防洪标准',
      measures: ['汛期停止河道内作业', '拆除临时围堰', '落实巡查责任人'],
      records: [
        { time: '2026-11-25', checker: '张建国（梁弄镇农业农村办）', problem: '未发现问题', rectification: '—', state: '已完成' },
      ],
    },
  ]

  const clone = (value) => JSON.parse(JSON.stringify(value))

  const ConstructionPage = {
    name: 'ConstructionPage',
    mixins: [D.narrowMixin],
    data() {
      return {
        statusMap: STATUS,
        planMap: PLAN,
        list: clone(SEED),
        townOptions: D.townshipOptions,
        typeOptions: ['河道整治', '闸站', '堤防', '桥梁', '其他'].map((value) => ({ label: value, value })),
        statusOptions: [
          { label: '施工中', value: 'building' },
          { label: '已停工', value: 'stopped' },
          { label: '已完工', value: 'finished' },
        ],
        form: { town: '', type: '', status: '', keyword: '' },
        query: { town: '', type: '', status: '', keyword: '' },
        selectedId: '',
        drawerVisible: false,
        checkVisible: false,
        checkForm: { time: '', checker: '', problem: '', rectification: '', stop: false },
      }
    },
    computed: {
      filtered() {
        const q = String(this.query.keyword || '').trim()
        return this.list.filter((item) => {
          if (this.query.town && item.town !== this.query.town) return false
          if (this.query.type && item.type !== this.query.type) return false
          if (this.query.status && item.status !== this.query.status) return false
          if (q && !item.name.includes(q)) return false
          return true
        })
      },
      selected() {
        return this.list.find((item) => item.id === this.selectedId) || null
      },
      stats() {
        return [
          { label: '在建工程', value: this.list.length, unit: '个', extra: '涉水在建工程已纳入监测', tone: 'primary' },
          { label: '施工中', value: this.list.filter((item) => item.status === 'building').length, unit: '个', extra: '正常施工项目', tone: 'warning' },
          { label: '已停工', value: this.list.filter((item) => item.status === 'stopped').length, unit: '个', extra: '汛期停工项目', tone: 'danger' },
          { label: '隐患数', value: this.list.reduce((sum, item) => sum + Number(item.hazards || 0), 0), unit: '处', extra: '检查发现问题待整改', tone: 'danger' },
        ]
      },
      columns() {
        return [
          { title: '工程名称', dataIndex: 'name', minWidth: 220, slotName: 'name' },
          { title: '类型', dataIndex: 'type', width: 100, slotName: 'type' },
          { title: '所在镇街', dataIndex: 'town', width: 105 },
          { title: '施工单位', dataIndex: 'contractor', width: 135 },
          { title: '度汛方案', dataIndex: 'plan', width: 100, slotName: 'plan' },
          { title: '状态', dataIndex: 'status', width: 95, slotName: 'status' },
          { title: '责任人', dataIndex: 'owner', width: 150 },
          { title: '最近检查', dataIndex: 'lastCheck', width: 115 },
          { title: '隐患数', dataIndex: 'hazards', width: 90, slotName: 'hazards' },
          { title: '操作', dataIndex: 'operations', width: 135, fixed: 'right', slotName: 'operations' },
        ]
      },
      tableScrollX() {
        return 1260
      },
      drawerWidth() {
        return this.isNarrow ? '100%' : 760
      },
    },
    methods: {
      search() {
        this.query = { ...this.form }
      },
      reset() {
        this.form = { town: '', type: '', status: '', keyword: '' }
        this.query = { town: '', type: '', status: '', keyword: '' }
      },
      refresh() {
        this.list = clone(SEED)
        ArcoVue.Message.success('已刷新')
      },
      openDetail(record) {
        this.selectedId = record.id
        this.drawerVisible = true
      },
      openCheck(record) {
        this.selectedId = record.id
        this.checkForm = { time: D.nowStamp(), checker: '', problem: '', rectification: '', stop: false }
        this.checkVisible = true
      },
      saveCheck() {
        const target = this.selected
        if (!target) return
        if (!String(this.checkForm.checker || '').trim()) {
          ArcoVue.Message.warning('请填写检查人')
          return
        }
        if (!String(this.checkForm.problem || '').trim()) {
          ArcoVue.Message.warning('请填写检查发现的问题')
          return
        }
        const problem = String(this.checkForm.problem).trim()
        const hasProblem = problem !== '未发现问题'
        target.records.unshift({
          time: this.checkForm.time || D.nowStamp(),
          checker: String(this.checkForm.checker).trim(),
          problem,
          rectification: String(this.checkForm.rectification || '').trim() || '—',
          state: this.checkForm.stop ? '已停工' : (hasProblem ? '整改中' : '已完成'),
        })
        target.lastCheck = this.checkForm.time || D.nowStamp()
        if (hasProblem) target.hazards += 1
        if (this.checkForm.stop) target.status = 'stopped'
        this.checkVisible = false
        ArcoVue.Message.success('检查记录已登记')
      },
    },
    template: `
      <div class="fw-page fw-construction">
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
                <a-form-item field="town" label="所在镇街">
                  <a-select v-model="form.town" :options="townOptions" placeholder="全部" allow-clear allow-search />
                </a-form-item>
              </a-col>
              <a-col :xs="24" :sm="12" :md="6">
                <a-form-item field="type" label="工程类型">
                  <a-select v-model="form.type" :options="typeOptions" placeholder="全部" allow-clear />
                </a-form-item>
              </a-col>
              <a-col :xs="24" :sm="12" :md="5">
                <a-form-item field="status" label="状态">
                  <a-select v-model="form.status" :options="statusOptions" placeholder="全部" allow-clear />
                </a-form-item>
              </a-col>
              <a-col :xs="24" :sm="12" :md="7">
                <a-form-item field="keyword" label="关键字">
                  <a-input v-model="form.keyword" placeholder="工程名称" allow-clear />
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
            <h3 class="fw-card-title">在建工程台账<span class="fw-count">{{ filtered.length }} 个</span></h3>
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
              <div class="fw-cell-sub">{{ record.content }}</div>
            </template>
            <template #type="{ record }">
              <a-tag color="purple" size="small">{{ record.type }}</a-tag>
            </template>
            <template #plan="{ record }">
              <a-tag :color="planMap[record.plan].color" size="small">{{ planMap[record.plan].label }}</a-tag>
            </template>
            <template #status="{ record }">
              <a-tag :color="statusMap[record.status].color" size="small">{{ statusMap[record.status].label }}</a-tag>
            </template>
            <template #hazards="{ record }">
              <a-tag v-if="record.hazards > 0" color="red" size="small">{{ record.hazards }} 处</a-tag>
              <span v-else class="fw-text-muted">0</span>
            </template>
            <template #operations="{ record }">
              <span class="fw-ops">
                <a-button type="text" size="small" @click="openDetail(record)">详情</a-button>
                <a-button type="text" size="small" @click="openCheck(record)">登记检查</a-button>
              </span>
            </template>
          </a-table>
        </a-card>

        <a-drawer v-model:visible="drawerVisible" :width="drawerWidth" title="在建工程详情" :footer="false" unmount-on-close>
          <div v-if="selected" class="fw-detail">
            <section class="fw-detail-section">
              <h4 class="fw-detail-title">工程信息</h4>
              <div class="fw-kv-grid">
                <div class="fw-kv"><span class="fw-kv-label">工程名称</span><span class="fw-kv-value">{{ selected.name }}</span></div>
                <div class="fw-kv"><span class="fw-kv-label">工程类型 / 镇街</span><span class="fw-kv-value">{{ selected.type }} · {{ selected.town }}</span></div>
                <div class="fw-kv"><span class="fw-kv-label">施工单位</span><span class="fw-kv-value">{{ selected.contractor }}</span></div>
                <div class="fw-kv"><span class="fw-kv-label">责任人</span><span class="fw-kv-value">{{ selected.owner }}</span></div>
                <div class="fw-kv"><span class="fw-kv-label">建设工期</span><span class="fw-kv-value">{{ selected.period }}</span></div>
                <div class="fw-kv"><span class="fw-kv-label">度汛标准</span><span class="fw-kv-value">{{ selected.standard }}</span></div>
                <div class="fw-kv"><span class="fw-kv-label">度汛方案</span><span class="fw-kv-value">{{ planMap[selected.plan].label }}</span></div>
                <div class="fw-kv"><span class="fw-kv-label">当前状态</span><span class="fw-kv-value">{{ statusMap[selected.status].label }}</span></div>
                <div class="fw-kv is-wide"><span class="fw-kv-label">建设内容</span><span class="fw-kv-value">{{ selected.content }}</span></div>
              </div>
            </section>

            <section class="fw-detail-section">
              <h4 class="fw-detail-title">度汛措施</h4>
              <div class="fw-timeline">
                <div v-for="(item, index) in selected.measures" :key="index" class="fw-timeline-item">
                  <div class="fw-timeline-text">{{ item }}</div>
                </div>
              </div>
            </section>

            <section class="fw-detail-section">
              <h4 class="fw-detail-title">检查记录</h4>
              <a-table
                v-if="selected.records.length"
                :columns="[{ title: '检查时间', dataIndex: 'time', width: 110 }, { title: '检查人', dataIndex: 'checker', width: 150 }, { title: '发现问题', dataIndex: 'problem', minWidth: 190 }, { title: '整改要求', dataIndex: 'rectification', minWidth: 170 }, { title: '整改状态', dataIndex: 'state', width: 90, slotName: 'state' }]"
                :data="selected.records"
                :pagination="false"
                :bordered="false"
                :scroll="{ x: 720 }"
                row-key="time"
              >
                <template #state="{ record }">
                  <a-tag :color="record.state === '已完成' ? 'green' : (record.state === '已停工' ? 'red' : 'orange')" size="small">{{ record.state }}</a-tag>
                </template>
              </a-table>
              <a-empty v-else description="暂无检查记录" />
            </section>
          </div>
        </a-drawer>

        <a-modal v-model:visible="checkVisible" title="登记检查记录" :width="isNarrow ? '96%' : 560" unmount-on-close :mask-closable="false">
          <a-form :model="checkForm" layout="vertical">
            <a-row :gutter="16">
              <a-col :xs="24" :sm="12">
                <a-form-item label="检查时间" required>
                  <a-date-picker v-model="checkForm.time" show-time value-format="YYYY-MM-DD HH:mm" style="width: 100%" />
                </a-form-item>
              </a-col>
              <a-col :xs="24" :sm="12">
                <a-form-item label="检查人" required>
                  <a-input v-model="checkForm.checker" placeholder="如：王磊（市水利局建管科）" allow-clear />
                </a-form-item>
              </a-col>
            </a-row>
            <a-form-item label="发现问题" required>
              <a-textarea v-model="checkForm.problem" :auto-size="{ minRows: 2, maxRows: 4 }" placeholder="无问题可填写「未发现问题」" />
            </a-form-item>
            <a-form-item label="整改要求">
              <a-textarea v-model="checkForm.rectification" :auto-size="{ minRows: 2, maxRows: 4 }" placeholder="填写整改要求与完成时限" />
            </a-form-item>
            <a-form-item>
              <a-checkbox v-model="checkForm.stop">责令停工整改</a-checkbox>
            </a-form-item>
          </a-form>
          <template #footer>
            <a-button @click="checkVisible = false">取消</a-button>
            <a-button type="primary" @click="saveCheck">保存</a-button>
          </template>
        </a-modal>
      </div>
    `,
  }

  mountProPage({
    pageKey: cfg.pageKey,
    title: cfg.title,
    pageComponent: ConstructionPage,
    breadcrumb: true,
  })
})()
