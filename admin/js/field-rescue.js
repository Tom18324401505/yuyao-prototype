;(function () {
  const D = window.FieldWorkData
  const TyphoonStore = window.FieldTyphoonStore
  const cfg = window.FieldWorkPage || { pageKey: 'field/rescue', title: '应急抢险' }

  function formatEventLabel(item) {
    if (!item) return ''
    if (TyphoonStore && typeof TyphoonStore.eventDisplayLabel === 'function') {
      return TyphoonStore.eventDisplayLabel(item)
    }
    return item.name || ''
  }

  const STATUS = {
    pending: { label: '待处置', color: 'gray' },
    fighting: { label: '抢险中', color: 'red' },
    controlled: { label: '已控制', color: 'arcoblue' },
    resolved: { label: '已解除', color: 'green' },
  }

  const LEVEL = {
    normal: { label: '一般', color: 'arcoblue' },
    larger: { label: '较大', color: 'orange' },
    major: { label: '重大', color: 'red' },
    special: { label: '特别重大', color: 'purple' },
  }

  // 原型示意数据：险情、处置方案与力量投入用于演示，不代表真实险情记录
  const SEED = [
    {
      id: 'xq-1',
      typhoonId: 'ty-5',
      typhoon: '烟花',
      no: 'XQ2026081201',
      time: '2026-08-12 09:15',
      town: '凤山街道',
      place: '姚江干流右岸 K3+200',
      type: '管涌',
      level: 'larger',
      status: 'fighting',
      project: '姚江干流堤防',
      reporter: '王磊（市水利局建管科）',
      team: '市专业抢险队',
      forces: '30 人 · 编织袋 2000 只 · 砂石 50 m³',
      description: '堤脚出现管涌，涌水浑浊，直径约 15 cm，距堤脚 6 m。',
      plan: '采用反滤围井处理，四周用编织袋装土围护，内填砂石反滤料，安排专人监测涌水变化。',
      records: [
        { time: '2026-08-12 09:15', text: '巡查发现堤脚管涌，立即上报', note: '现场设置警戒，禁止人员靠近', tone: 'danger' },
        { time: '2026-08-12 09:50', text: '市专业抢险队进场，开始反滤围井施工', note: '投入 30 人、编织袋 2000 只', tone: 'warning' },
        { time: '2026-08-12 11:20', text: '围井完成，涌水变清，险情基本稳定', note: '继续观测，安排 2 人值守', tone: 'primary' },
      ],
    },
    {
      id: 'xq-2',
      typhoonId: 'ty-5',
      typhoon: '烟花',
      no: 'XQ2026081202',
      time: '2026-08-12 08:40',
      town: '阳明街道',
      place: '侯青江左岸桩号 K1+450',
      type: '渗漏',
      level: 'normal',
      status: 'controlled',
      project: '侯青江护岸',
      reporter: '吴敏（阳明街道城建办）',
      team: '阳明街道抢险队',
      forces: '15 人 · 砂石 20 m³ · 土工膜 200 m²',
      description: '护岸背水侧出现渗水，渗水清澈，未见带沙。',
      plan: '铺设土工膜并压重反滤，设置排水沟导渗，加密观测。',
      records: [
        { time: '2026-08-12 08:40', text: '巡查发现护岸渗水', note: '渗水清澈，无明显带沙', tone: 'warning' },
        { time: '2026-08-12 10:10', text: '完成土工膜铺设与压重', note: '渗水量明显减小，险情已控制', tone: 'success' },
      ],
    },
    {
      id: 'xq-3',
      typhoonId: 'ty-5',
      typhoon: '烟花',
      no: 'XQ2026081103',
      time: '2026-08-11 21:30',
      town: '梁弄镇',
      place: '梁辉溪右岸 K2+800',
      type: '滑坡',
      level: 'major',
      status: 'fighting',
      project: '梁辉溪治理工程',
      reporter: '张建国（梁弄镇农业农村办）',
      team: '市专业抢险队、梁弄镇抢险队',
      forces: '55 人 · 挖机 2 台 · 木桩 300 根 · 彩条布 500 m²',
      description: '岸坡发生局部滑坡，滑塌长度约 25 m，未造成人员伤亡，威胁下方村道。',
      plan: '封闭下方村道，坡脚打木桩并堆砌沙袋反压，坡面覆盖彩条布防雨，设置观测点。',
      records: [
        { time: '2026-08-11 21:30', text: '发现岸坡滑坡，封闭下方村道', note: '设置警戒线，安排人员值守', tone: 'danger' },
        { time: '2026-08-11 23:10', text: '抢险队伍进场，坡脚反压', note: '投入挖机 2 台、木桩 300 根', tone: 'warning' },
        { time: '2026-08-12 10:00', text: '坡面覆盖完成，持续观测', note: '滑坡体暂未继续发展', tone: 'primary' },
      ],
    },
    {
      id: 'xq-4',
      typhoonId: 'ty-5',
      typhoon: '烟花',
      no: 'XQ2026081104',
      time: '2026-08-11 19:10',
      town: '马渚镇',
      place: '牟山湖圩堤东段',
      type: '漫溢',
      level: 'larger',
      status: 'controlled',
      project: '牟山湖圩堤',
      reporter: '马渚镇值班室',
      team: '马渚镇抢险队',
      forces: '40 人 · 沙袋 3000 只 · 水泵 2 台',
      description: '圩堤东段水位接近堤顶，局部出现漫溢。',
      plan: '抢筑子堤挡水，开启排涝泵站降低圩内水位，安排巡查值守。',
      records: [
        { time: '2026-08-11 19:10', text: '发现圩堤漫溢，组织抢筑子堤', note: '投入 40 人、沙袋 3000 只', tone: 'danger' },
        { time: '2026-08-11 23:40', text: '子堤抢筑完成，漫溢停止', note: '开启 2 台水泵排涝', tone: 'success' },
      ],
    },
    {
      id: 'xq-5',
      typhoonId: 'ty-1',
      typhoon: '30号蔷薇',
      no: 'XQ2026112405',
      time: '2026-11-24 16:20',
      town: '梨洲街道',
      place: '姚江干流护岸 K5+100',
      type: '其他',
      level: 'normal',
      status: 'resolved',
      project: '姚江干流堤防',
      reporter: '周明（市水利局建管科）',
      team: '城区抢险队',
      forces: '12 人 · 沙袋 500 只',
      description: '护岸局部受水流冲刷，坡脚出现小范围淘空。',
      plan: '坡脚抛石回填，坡面铺设沙袋防护，汛后修复。',
      records: [
        { time: '2026-11-24 16:20', text: '发现护岸坡脚淘空', note: '范围约 8 m²，已设置警示', tone: 'warning' },
        { time: '2026-11-24 19:00', text: '完成抛石回填与沙袋防护', note: '险情解除，转入观测', tone: 'success' },
      ],
    },
    {
      id: 'xq-6',
      typhoonId: 'ty-1',
      typhoon: '30号蔷薇',
      no: 'XQ2026112406',
      time: '2026-11-24 11:05',
      town: '丈亭镇',
      place: '丈亭闸下游右岸',
      type: '其他',
      level: 'larger',
      status: 'resolved',
      project: '丈亭闸',
      reporter: '赵工（丈亭闸管理所）',
      team: '丈亭镇抢险队',
      forces: '20 人 · 挖机 1 台 · 沙袋 800 只',
      description: '闸下游右岸堤防出现局部缺口，宽约 3 m。',
      plan: '封堵缺口并加高培厚，恢复堤防断面。',
      records: [
        { time: '2026-11-24 11:05', text: '发现堤防局部缺口', note: '立即封闭附近道路', tone: 'danger' },
        { time: '2026-11-24 15:30', text: '完成缺口封堵', note: '堤防断面恢复，险情解除', tone: 'success' },
      ],
    },
  ]

  const clone = (value) => JSON.parse(JSON.stringify(value))

  const RescuePage = {
    name: 'RescuePage',
    mixins: [D.narrowMixin],
    data() {
      const typhoons = TyphoonStore && typeof TyphoonStore.read === 'function' ? TyphoonStore.read() : []
      const initTyphoonId = TyphoonStore && typeof TyphoonStore.resolvePageEventId === 'function'
        ? TyphoonStore.resolvePageEventId({ allowAll: true })
        : ''
      const defaultCreateTyphoonId = TyphoonStore && typeof TyphoonStore.getActiveEventId === 'function'
        ? TyphoonStore.getActiveEventId({ allowAll: false })
        : ''
      return {
        statusMap: STATUS,
        levelMap: LEVEL,
        list: clone(SEED),
        typhoons,
        townOptions: D.townshipOptions,
        typeOptions: ['管涌', '渗漏', '滑坡', '漫溢', '决口', '其他'].map((value) => ({ label: value, value })),
        levelOptions: [
          { label: '一般', value: 'normal' },
          { label: '较大', value: 'larger' },
          { label: '重大', value: 'major' },
          { label: '特别重大', value: 'special' },
        ],
        statusOptions: [
          { label: '待处置', value: 'pending' },
          { label: '抢险中', value: 'fighting' },
          { label: '已控制', value: 'controlled' },
          { label: '已解除', value: 'resolved' },
        ],
        form: { typhoonId: initTyphoonId, type: '', level: '', status: '', keyword: '' },
        query: { typhoonId: initTyphoonId, type: '', level: '', status: '', keyword: '' },
        selectedId: '',
        drawerVisible: false,
        createVisible: false,
        createForm: { typhoonId: defaultCreateTyphoonId, town: '凤山街道', place: '', type: '管涌', level: 'normal', description: '', reporter: '' },
        progressVisible: false,
        progressForm: { status: 'fighting', text: '', forces: '', note: '' },
      }
    },
    computed: {
      typhoonOptions() {
        return (this.typhoons || []).map((item) => ({
          label: formatEventLabel(item),
          value: item.id,
        }))
      },
      filtered() {
        const q = String(this.query.keyword || '').trim()
        return this.list.filter((item) => {
          if (this.query.typhoonId && item.typhoonId !== this.query.typhoonId) return false
          if (this.query.type && item.type !== this.query.type) return false
          if (this.query.level && item.level !== this.query.level) return false
          if (this.query.status && item.status !== this.query.status) return false
          if (q && !(item.no.includes(q) || item.place.includes(q) || item.project.includes(q))) return false
          return true
        })
      },
      selected() {
        return this.list.find((item) => item.id === this.selectedId) || null
      },
      stats() {
        const scope = this.filtered
        return [
          { label: '当前险情', value: scope.length, unit: '处', extra: '含已控制与已解除', tone: 'primary' },
          { label: '重大及以上', value: scope.filter((item) => ['major', 'special'].includes(item.level)).length, unit: '处', extra: '需重点跟踪处置', tone: 'danger' },
          { label: '抢险中', value: scope.filter((item) => item.status === 'fighting').length, unit: '处', extra: '现场正在抢险', tone: 'warning' },
          { label: '今日新增', value: scope.filter((item) => item.time.slice(0, 10) === '2026-11-26').length, unit: '处', extra: '2026-11-26 上报', tone: 'danger' },
        ]
      },
      columns() {
        return [
          { title: '险情编号', dataIndex: 'no', width: 155 },
          { title: '洪水场次', dataIndex: 'typhoon', width: 130, slotName: 'typhoon' },
          { title: '发生时间', dataIndex: 'time', width: 150 },
          { title: '地点', dataIndex: 'place', minWidth: 200, slotName: 'place' },
          { title: '险情类型', dataIndex: 'type', width: 95, slotName: 'type' },
          { title: '等级', dataIndex: 'level', width: 90, slotName: 'level' },
          { title: '涉及工程', dataIndex: 'project', width: 150 },
          { title: '上报人', dataIndex: 'reporter', width: 170 },
          { title: '抢险队伍', dataIndex: 'team', width: 180 },
          { title: '状态', dataIndex: 'status', width: 95, slotName: 'status' },
          { title: '操作', dataIndex: 'operations', width: 120, fixed: 'right', slotName: 'operations' },
        ]
      },
      tableScrollX() {
        return 1440
      },
      drawerWidth() {
        return this.isNarrow ? '100%' : 760
      },
    },
    methods: {
      eventLabelOf(row) {
        if (!row || !row.typhoonId) return '—'
        const hit = (this.typhoons || []).find((item) => item.id === row.typhoonId)
        return hit ? formatEventLabel(hit) : (row.typhoon || '—')
      },
      onFilterTyphoonChange(val) {
        const nextId = val || ''
        this.form.typhoonId = nextId
        this.query = { ...this.query, typhoonId: nextId }
        if (TyphoonStore && typeof TyphoonStore.setActiveEventId === 'function') {
          TyphoonStore.setActiveEventId(nextId)
        }
      },
      search() {
        const nextId = this.form.typhoonId || ''
        this.query = { ...this.form, typhoonId: nextId }
        if (TyphoonStore && typeof TyphoonStore.setActiveEventId === 'function') {
          TyphoonStore.setActiveEventId(nextId)
        }
      },
      reset() {
        this.form = { typhoonId: '', type: '', level: '', status: '', keyword: '' }
        this.query = { typhoonId: '', type: '', level: '', status: '', keyword: '' }
        if (TyphoonStore && typeof TyphoonStore.setActiveEventId === 'function') {
          TyphoonStore.setActiveEventId('')
        }
      },
      refresh() {
        this.list = clone(SEED)
        if (TyphoonStore && typeof TyphoonStore.read === 'function') {
          this.typhoons = TyphoonStore.read()
        }
        ArcoVue.Message.success('已刷新')
      },
      openDetail(record) {
        this.selectedId = record.id
        this.drawerVisible = true
      },
      openCreate() {
        const defaultTyphoonId = TyphoonStore && typeof TyphoonStore.getActiveEventId === 'function'
          ? TyphoonStore.getActiveEventId({ allowAll: false })
          : ''
        this.createForm = { typhoonId: defaultTyphoonId, town: '凤山街道', place: '', type: '管涌', level: 'normal', description: '', reporter: '' }
        this.createVisible = true
      },
      saveCreate() {
        const form = this.createForm
        if (!form.typhoonId) {
          ArcoVue.Message.warning('请选择洪水场次')
          return
        }
        if (!String(form.place || '').trim()) {
          ArcoVue.Message.warning('请填写险情地点')
          return
        }
        if (!String(form.description || '').trim()) {
          ArcoVue.Message.warning('请填写险情描述')
          return
        }
        if (!String(form.reporter || '').trim()) {
          ArcoVue.Message.warning('请填写上报人')
          return
        }
        const hitEv = (this.typhoons || []).find((item) => item.id === form.typhoonId)
        const stamp = D.nowStamp()
        this.list.unshift({
          id: 'xq-' + Date.now(),
          typhoonId: form.typhoonId,
          typhoon: hitEv ? hitEv.name : '',
          no: 'XQ' + stamp.slice(0, 10).replace(/-/g, '') + String(this.list.length + 1).padStart(2, '0'),
          time: stamp,
          town: form.town,
          place: String(form.place).trim(),
          type: form.type,
          level: form.level,
          status: 'pending',
          project: '待核实',
          reporter: String(form.reporter).trim(),
          team: '待指派',
          forces: '待投入',
          description: String(form.description).trim(),
          plan: '待现场核实后制定处置方案',
          records: [
            { time: stamp, text: '登记险情，等待处置', note: String(form.description).trim(), tone: 'danger' },
          ],
        })
        this.createVisible = false
        ArcoVue.Message.success('险情已登记')
      },
      openProgress(record) {
        this.selectedId = record.id
        this.progressForm = {
          status: record.status === 'pending' ? 'fighting' : record.status,
          text: '',
          forces: record.forces,
          note: '',
        }
        this.progressVisible = true
      },
      saveProgress() {
        const target = this.selected
        if (!target) return
        if (!String(this.progressForm.text || '').trim()) {
          ArcoVue.Message.warning('请填写进展说明')
          return
        }
        target.status = this.progressForm.status
        if (String(this.progressForm.forces || '').trim()) target.forces = String(this.progressForm.forces).trim()
        if (target.team === '待指派') target.team = '市专业抢险队'
        target.records.push({
          time: D.nowStamp(),
          text: String(this.progressForm.text).trim(),
          note: String(this.progressForm.note || '').trim() || '状态更新为' + this.statusMap[target.status].label,
          tone: target.status === 'resolved' || target.status === 'controlled' ? 'success' : (target.status === 'fighting' ? 'warning' : 'primary'),
        })
        this.progressVisible = false
        ArcoVue.Message.success('处置进展已更新')
      },
    },
    template: `
      <div class="fw-page fw-rescue">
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
          <a-row class="pro-search-panel">
            <a-col :flex="isNarrow ? '100%' : 1">
              <a-form class="pro-search-form" :model="form" :layout="isNarrow ? 'vertical' : 'horizontal'" :label-col-props="isNarrow ? undefined : { flex: '6em' }" :wrapper-col-props="isNarrow ? undefined : { flex: 1 }" label-align="left">
                <a-row :gutter="16">
                  <a-col :xs="24" :sm="12" :md="8">
                    <a-form-item field="typhoonId" label="洪水场次">
                      <a-select v-model="form.typhoonId" :options="typhoonOptions" placeholder="全部场次" allow-clear allow-search @change="onFilterTyphoonChange" />
                    </a-form-item>
                  </a-col>
                  <a-col :xs="24" :sm="12" :md="8">
                    <a-form-item field="type" label="险情类型">
                      <a-select v-model="form.type" :options="typeOptions" placeholder="全部" allow-clear />
                    </a-form-item>
                  </a-col>
                  <a-col :xs="24" :sm="12" :md="8">
                    <a-form-item field="level" label="等级">
                      <a-select v-model="form.level" :options="levelOptions" placeholder="全部" allow-clear />
                    </a-form-item>
                  </a-col>
                  <a-col :xs="24" :sm="12" :md="8">
                    <a-form-item field="status" label="状态">
                      <a-select v-model="form.status" :options="statusOptions" placeholder="全部" allow-clear />
                    </a-form-item>
                  </a-col>
                  <a-col :xs="24" :sm="12" :md="8">
                    <a-form-item field="keyword" label="关键字">
                      <a-input v-model="form.keyword" placeholder="险情编号 / 地点 / 工程" allow-clear @press-enter="search" />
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
            <h2 class="pro-menu-title">险情台账<span class="fw-count">{{ filtered.length }} 处</span></h2>
            <div class="pro-toolbar-right">
              <a-button type="primary" @click="openCreate"><template #icon><icon-plus /></template>登记险情</a-button>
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
            <template #typhoon="{ record }">
              <a-tag v-if="record.typhoonId" size="small" color="arcoblue">{{ eventLabelOf(record) }}</a-tag>
              <span v-else>—</span>
            </template>
            <template #place="{ record }">
              <div class="fw-cell-main">{{ record.town }}</div>
              <div class="fw-cell-sub">{{ record.place }}</div>
            </template>
            <template #type="{ record }">
              <a-tag color="orange" size="small">{{ record.type }}</a-tag>
            </template>
            <template #level="{ record }">
              <a-tag :color="levelMap[record.level].color" size="small">{{ levelMap[record.level].label }}</a-tag>
            </template>
            <template #status="{ record }">
              <a-tag :color="statusMap[record.status].color" size="small">{{ statusMap[record.status].label }}</a-tag>
            </template>
            <template #operations="{ record }">
              <span class="fw-ops">
                <a-button type="text" size="small" @click="openDetail(record)">详情</a-button>
                <a-button type="text" size="small" :disabled="record.status === 'resolved'" @click="openProgress(record)">进展</a-button>
              </span>
            </template>
          </a-table>
        </a-card>

        <a-drawer v-model:visible="drawerVisible" :width="drawerWidth" title="险情详情" :footer="false" unmount-on-close>
          <div v-if="selected" class="fw-detail">
            <section class="fw-detail-section">
              <h4 class="fw-detail-title">险情信息</h4>
              <div class="fw-kv-grid">
                <div class="fw-kv"><span class="fw-kv-label">险情编号</span><span class="fw-kv-value">{{ selected.no }}</span></div>
                <div class="fw-kv"><span class="fw-kv-label">洪水场次</span><span class="fw-kv-value">{{ eventLabelOf(selected) }}</span></div>
                <div class="fw-kv"><span class="fw-kv-label">发生时间</span><span class="fw-kv-value">{{ selected.time }}</span></div>
                <div class="fw-kv"><span class="fw-kv-label">险情类型</span><span class="fw-kv-value">{{ selected.type }}</span></div>
                <div class="fw-kv"><span class="fw-kv-label">险情等级</span><span class="fw-kv-value">{{ levelMap[selected.level].label }}</span></div>
                <div class="fw-kv"><span class="fw-kv-label">处置状态</span><span class="fw-kv-value">{{ statusMap[selected.status].label }}</span></div>
                <div class="fw-kv"><span class="fw-kv-label">涉及工程</span><span class="fw-kv-value">{{ selected.project }}</span></div>
                <div class="fw-kv"><span class="fw-kv-label">上报人</span><span class="fw-kv-value">{{ selected.reporter }}</span></div>
                <div class="fw-kv"><span class="fw-kv-label">抢险队伍</span><span class="fw-kv-value">{{ selected.team }}</span></div>
                <div class="fw-kv is-wide"><span class="fw-kv-label">险情地点</span><span class="fw-kv-value">{{ selected.town }} · {{ selected.place }}</span></div>
                <div class="fw-kv is-wide"><span class="fw-kv-label">险情描述</span><span class="fw-kv-value">{{ selected.description }}</span></div>
              </div>
            </section>

            <section class="fw-detail-section">
              <h4 class="fw-detail-title">处置方案</h4>
              <p class="fw-brief-text">{{ selected.plan }}</p>
            </section>

            <section class="fw-detail-section">
              <h4 class="fw-detail-title">力量投入</h4>
              <p class="fw-brief-text">{{ selected.forces }}</p>
            </section>

            <section class="fw-detail-section">
              <h4 class="fw-detail-title">处置进展</h4>
              <div v-if="selected.records.length" class="fw-timeline">
                <div v-for="(item, index) in selected.records" :key="index" class="fw-timeline-item" :class="'is-' + item.tone">
                  <div class="fw-timeline-time">{{ item.time }}</div>
                  <div class="fw-timeline-text">{{ item.text }}</div>
                  <div class="fw-timeline-note">{{ item.note }}</div>
                </div>
              </div>
              <a-empty v-else description="暂无处置进展" />
            </section>
          </div>
        </a-drawer>

        <a-modal v-model:visible="createVisible" title="登记险情" :width="isNarrow ? '96%' : 560" unmount-on-close :mask-closable="false">
          <a-form :model="createForm" layout="vertical">
            <a-row :gutter="16">
              <a-col :span="24">
                <a-form-item label="洪水场次" required>
                  <a-select v-model="createForm.typhoonId" :options="typhoonOptions" placeholder="请选择洪水场次" allow-search />
                </a-form-item>
              </a-col>
              <a-col :xs="24" :sm="12">
                <a-form-item label="所在乡镇" required>
                  <a-select v-model="createForm.town" :options="townOptions" allow-search />
                </a-form-item>
              </a-col>
              <a-col :xs="24" :sm="12">
                <a-form-item label="险情类型" required>
                  <a-select v-model="createForm.type" :options="typeOptions" />
                </a-form-item>
              </a-col>
              <a-col :xs="24" :sm="12">
                <a-form-item label="险情等级" required>
                  <a-select v-model="createForm.level" :options="levelOptions" />
                </a-form-item>
              </a-col>
              <a-col :xs="24" :sm="12">
                <a-form-item label="上报人" required>
                  <a-input v-model="createForm.reporter" placeholder="如：王磊（市水利局建管科）" allow-clear />
                </a-form-item>
              </a-col>
              <a-col :span="24">
                <a-form-item label="险情地点" required>
                  <a-input v-model="createForm.place" placeholder="如：姚江干流右岸 K3+200" allow-clear />
                </a-form-item>
              </a-col>
              <a-col :span="24">
                <a-form-item label="险情描述" required>
                  <a-textarea v-model="createForm.description" :auto-size="{ minRows: 2, maxRows: 4 }" placeholder="填写险情现象、范围与影响" />
                </a-form-item>
              </a-col>
            </a-row>
          </a-form>
          <template #footer>
            <a-button @click="createVisible = false">取消</a-button>
            <a-button type="primary" @click="saveCreate">登记</a-button>
          </template>
        </a-modal>

        <a-modal v-model:visible="progressVisible" title="更新处置进展" :width="isNarrow ? '96%' : 520" unmount-on-close :mask-closable="false">
          <a-form :model="progressForm" layout="vertical">
            <a-form-item label="处置状态" required>
              <a-select v-model="progressForm.status">
                <a-option value="pending">待处置</a-option>
                <a-option value="fighting">抢险中</a-option>
                <a-option value="controlled">已控制</a-option>
                <a-option value="resolved">已解除</a-option>
              </a-select>
            </a-form-item>
            <a-form-item label="进展说明" required>
              <a-textarea v-model="progressForm.text" :auto-size="{ minRows: 2, maxRows: 4 }" placeholder="填写现场处置进展" />
            </a-form-item>
            <a-form-item label="投入力量">
              <a-input v-model="progressForm.forces" placeholder="如：30 人 · 编织袋 2000 只" allow-clear />
            </a-form-item>
            <a-form-item label="备注">
              <a-input v-model="progressForm.note" placeholder="可填写下一步安排" allow-clear />
            </a-form-item>
          </a-form>
          <template #footer>
            <a-button @click="progressVisible = false">取消</a-button>
            <a-button type="primary" @click="saveProgress">提交</a-button>
          </template>
        </a-modal>
      </div>
    `,
  }

  mountProPage({
    pageKey: cfg.pageKey,
    title: cfg.title,
    pageComponent: RescuePage,
    breadcrumb: true,
  })
})()
