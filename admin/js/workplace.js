;(function () {
  /**
   * 业务工作台 v3（任务型工作台）
   * 原型数据口径：
   * - 待办工作项、模型计算任务跟进：预报调度读取 ForecastContext，与水库/平原预报任务页同源，
   *   数量与列表一致，点击进入对应详情；待审核执行方案、现场反馈为示意条目，待完善评估暂无入口页。
   * - 工程统计：按类型汇总工程档案（EngineeringArchive），与工程档案列表同源。
   * - 重要数据、调度监测、消息通知、知识文档、最近访问、值班信息、台风事件：示意数据，
   *   未接入实时监测、气象、消息接口；台风事件增删改仅保存于本机浏览器。
   */
  const LAYOUT_KEY = 'arco-pro-workplace-layout-v3.1'
  const TYPHOON_KEY = 'yy-workplace-typhoons-v1'
  const REALTIME = 'realtime-monitoring.html'
  const RESERVOIR_LIST = 'engineering-list.html?type=reservoir'
  const EXECUTION_PLANS = 'execution-plans.html'
  const FORECAST_TASKS = 'forecast-tasks.html'
  const TYPHOON_PAGE = 'field-typhoon.html'
  // 发起页提交的调度参数即已确认，不再有待确认参数环节；工作台只跟进已提交、计算中与失败
  const TODO_STATES = ['prepared', 'running', 'failed']
  const SPANS = [4, 6, 8, 12]
  // 重要数据为固定单行，最多 6 张卡片，卡片顺序可调整
  const METRIC_KEY = 'arco-pro-workplace-metrics-v3.2'
  const MAX_METRICS = 6
  const SPAN_OPTIONS = [
    { label: '1/3', value: 4 },
    { label: '1/2', value: 6 },
    { label: '2/3', value: 8 },
    { label: '整屏', value: 12 },
  ]

  // 面板元数据：顺序即默认顺序，按同一行高度相近的面板配对；span 为 12 栅格下的宽度，可在「自定义工作台」中调整
  const PANEL_META = [
    { key: 'todos', title: '待办工作项', span: 8 },
    { key: 'duty', title: '值班信息', span: 4 },
    { key: 'compute', title: '模型计算任务跟进', span: 12, link: '水库预报任务', href: FORECAST_TASKS },
    { key: 'monitor', title: '调度监测', span: 6, link: '实时数据', href: REALTIME },
    { key: 'messages', title: '消息通知', span: 6 },
    { key: 'typhoon', title: '台风管理', span: 8, link: '全部事件', href: TYPHOON_PAGE },
    { key: 'projects', title: '工程统计', span: 4 },
    { key: 'recent', title: '最近访问', span: 12 },
    { key: 'knowledge', title: '知识文档', span: 6, link: '知识文档库', href: 'kb-documents.html' },
    { key: 'quick', title: '快捷入口', span: 6 },
  ]

  // 待办分组按 PRD 5.0.2 的工作项类型排列（参数确认已在发起页完成，不设待确认参数分组）
  const TODO_GROUPS = [
    { key: 'running', name: '计算中调度', tone: 'blue', listLabel: '水库预报任务', href: FORECAST_TASKS },
    { key: 'failed', name: '计算失败调度', tone: 'danger', listLabel: '水库预报任务', href: FORECAST_TASKS },
    { key: 'plan', name: '待审核执行方案', tone: 'blue', listLabel: '调度执行方案', href: EXECUTION_PLANS },
    { key: 'feedback', name: '处理中现场反馈', tone: 'warning', listLabel: '调度执行方案', href: EXECUTION_PLANS },
    { key: 'evaluation', name: '待完善评估', tone: 'gray', listLabel: '', href: '' },
  ]

  // 执行方案审核、现场反馈暂无独立存储，此处为示意条目，名称取自调度执行方案页的示意数据
  const STATIC_TODOS = [
    { id: 'plan-1', group: 'plan', title: '姚江闸群联合调度执行方案（对比版）', sub: '待审核', time: '', href: EXECUTION_PLANS },
    { id: 'feedback-1', group: 'feedback', title: '三江洪水演进执行方案', sub: '现场反馈处理中', time: '', href: EXECUTION_PLANS },
  ]

  const PROJECT_TYPES = [
    { type: 'reservoir', name: '水库', href: 'engineering-list.html?type=reservoir' },
    { type: 'sluice', name: '水闸', href: 'engineering-list.html?type=sluice' },
    { type: 'pump', name: '泵站', href: 'engineering-list.html?type=pump' },
    { type: 'levee', name: '堤防', href: 'engineering-list.html?type=levee' },
  ]

  // 台风事件与「台风管理」页使用同一组示意事件；dataDone / reports 为示意值
  const TYPHOON_SEED = [
    { id: 'ty-1', name: '30号蔷薇', code: '202630', start: '2026-10-23 08:00', end: '', dataDone: '--', reports: 0 },
    { id: 'ty-2', name: '18号沙德尔', code: '202618', start: '2026-08-26 00:00', end: '', dataDone: '--', reports: 0 },
    { id: 'ty-3', name: '13号白海豚', code: '202613', start: '2026-08-06 20:00', end: '2026-08-16 14:00', dataDone: 12, reports: 4 },
    { id: 'ty-4', name: '9号巴威', code: '202609', start: '2026-07-08 19:00', end: '2026-07-13 08:00', dataDone: 12, reports: 3 },
  ]

  const DUTY = { leader: '李国平', operator: '王立群', phone: '0574-****2216', handover: '已完成 · 今日 08:30' }

  const STATIONS = [
    { name: '四明湖水库', type: '水库', level: '15.40', state: '超汛限 +0.12 m', tone: 'danger', points: '0,9 12,8 24,8 36,7 48,7 60,6 72,5 84,4' },
    { name: '丈亭水文站', type: '河道', level: '3.86', state: '低于警戒 0.64 m', tone: 'normal', points: '0,16 12,15 24,17 36,14 48,15 60,13 72,14 84,12' },
    { name: '姚江闸站', type: '河道', level: '2.94', state: '低于警戒 1.06 m', tone: 'normal', points: '0,18 12,18 24,17 36,18 48,16 60,17 72,16 84,16' },
    { name: '北排闸站', type: '河道', level: '2.41', state: '低于警戒 1.59 m', tone: 'normal', points: '0,19 12,18 24,19 36,18 48,19 60,18 72,18 84,17' },
  ]

  const MESSAGE_SEED = [
    { id: 'm1', type: '预警', title: '四明湖水库水位超汛限 0.12 m', time: '10:24', target: 'siminghu' },
    { id: 'm2', type: '通知', title: '关于开展汛中调度规程复核的通知', time: '09:10', href: 'regulation-library.html' },
    { id: 'm3', type: '待办', title: '台风防御方案待值班领导确认', time: '昨天 17:40', href: EXECUTION_PLANS },
  ]

  const KNOWLEDGE = [
    { id: 'k1', type: '控运计划', name: '2026 年水库控制运用计划', date: '2026-03-12' },
    { id: 'k2', type: '模型报告', name: '姚江流域模型率定报告', date: '2026-04-02' },
    { id: 'k3', type: '调度方案', name: '四明湖水库汛期调度方案', date: '2026-06-18' },
    { id: 'k4', type: '应急预案', name: '余姚市防洪应急预案', date: '2026-05-09' },
  ]

  // 最近访问按 PRD 5.0.2 的五类对象筛选；执行记录、评估对应页面尚未建设，筛选为空时展示空态
  const RECENT_TYPES = [
    { key: 'all', label: '全部' },
    { key: 'forecast', label: '预报任务' },
    { key: 'simulation', label: '模拟任务' },
    { key: 'plan', label: '执行方案' },
    { key: 'record', label: '执行记录' },
    { key: 'evaluation', label: '评估' },
  ]

  // 名称与状态取自各页面已有的示意数据，链接指向对应任务或列表
  const RECENT = [
    { key: 'r1', type: 'forecast', name: '牟山湖入流复核预报', status: '计算中', color: 'arcoblue', time: '今天 09:42', href: 'reservoir-forecast-task-detail.html?task=RT3&dispatch=RB20261108003-01' },
    { key: 'r2', type: 'simulation', name: '三江洪水演进模拟', status: '计算中', color: 'arcoblue', time: '今天 09:30', href: 'simulation-tasks.html' },
    { key: 'r3', type: 'plan', name: '姚江闸群联合调度执行方案（对比版）', status: '待审核', color: 'orange', time: '昨天 18:12', href: EXECUTION_PLANS },
    { key: 'r4', type: 'forecast', name: '四明湖前期预泄预报', status: '已完成', color: 'green', time: '昨天 16:20', href: 'reservoir-forecast-task-detail.html?task=RT2' },
    { key: 'r5', type: 'plan', name: '城区内河排涝执行方案', status: '草稿', color: 'gray', time: '11-24 14:05', href: EXECUTION_PLANS },
  ]

  const QUICK_LINKS = [
    { name: '发起水库预报', href: 'forecast-create.html', icon: 'icon-clipboard' },
    { name: '调度执行方案', href: EXECUTION_PLANS, icon: 'icon-file' },
    { name: '单工程调度预案', href: 'dispatch-parameter-schemes.html?tab=single', icon: 'icon-settings' },
    { name: '工程档案', href: RESERVOIR_LIST, icon: 'icon-bridge' },
    { name: '参数预设', href: 'data-preparation-rules.html', icon: 'icon-list' },
    { name: '实时数据', href: REALTIME, icon: 'icon-activity' },
    { name: '防洪调度大屏', href: '../大屏/态势总览/index.html', icon: 'icon-desktop' },
  ]

  function pad(n) {
    return String(n).padStart(2, '0')
  }

  function formatDate(date) {
    return date.getFullYear() + '-' + pad(date.getMonth() + 1) + '-' + pad(date.getDate())
  }

  function weekdayText(date) {
    return '周' + '日一二三四五六'.charAt(date.getDay())
  }

  function greetingText(date) {
    const hour = date.getHours()
    if (hour < 6) return '凌晨好'
    if (hour < 12) return '上午好'
    if (hour < 14) return '中午好'
    if (hour < 18) return '下午好'
    return '晚上好'
  }

  // 超汛限、调洪库容、超汛限预警下钻到四明湖水库档案；档案不可用时回退到水库列表
  function siminghuHref() {
    try {
      const record = EngineeringArchive.load().find(item => item.type === 'reservoir' && item.name === '四明湖水库')
      if (record) return EngineeringArchive.detailUrl('reservoir', record.id)
    } catch (error) {
      // 档案模块不可用时回退到水库列表
    }
    return RESERVOIR_LIST
  }

  // 计算进度为示意值，按调度编号生成，保证同一调度每次展示一致
  function demoProgress(id) {
    let hash = 0
    for (let i = 0; i < id.length; i += 1) hash = (hash * 31 + id.charCodeAt(i)) % 997
    return 25 + (hash % 65)
  }

  // 与水库/平原预报任务页共用同一份任务与调度数据，保证待办数量和列表一致
  function readDispatches() {
    const list = []
    if (!window.ForecastContext || typeof ForecastContext.allTasks !== 'function') return list
    ForecastContext.allTasks().forEach(task => {
      task.dispatches.forEach(dispatch => {
        if (TODO_STATES.indexOf(dispatch.status) < 0) return
        const file = task.kind === 'plain' ? './plain-forecast-tasks.html' : './reservoir-forecast-task-detail.html'
        list.push({
          id: task.key + '/' + dispatch.id,
          group: dispatch.status === 'failed' ? 'failed' : 'running',
          state: dispatch.status,
          title: task.name,
          sub: [dispatch.id, dispatch.schemeVersion].filter(Boolean).join(' · '),
          time: dispatch.submitTime || '',
          href: ForecastContext.url(file, task.key, dispatch.id),
          progress: demoProgress(dispatch.id),
        })
      })
    })
    return list
  }

  function loadLayout() {
    const base = PANEL_META.map(panel => ({ key: panel.key, visible: true, span: panel.span }))
    try {
      const saved = JSON.parse(localStorage.getItem(LAYOUT_KEY) || 'null')
      if (!Array.isArray(saved) || !saved.length) return base
      const defaultSpan = key => (PANEL_META.find(panel => panel.key === key) || {}).span
      const list = saved
        .filter(item => item && defaultSpan(item.key))
        .map(item => ({
          key: item.key,
          visible: item.visible !== false,
          span: SPANS.indexOf(item.span) >= 0 ? item.span : defaultSpan(item.key),
        }))
      // 新增面板自动追加到末尾并保持可见
      base.forEach(item => {
        if (!list.some(savedItem => savedItem.key === item.key)) list.push(item)
      })
      return list
    } catch (error) {
      return base
    }
  }

  // 重要数据卡片：默认取前 6 项，保存后按已选顺序展示，最多 6 项
  function loadMetricKeys(available) {
    let saved = []
    try {
      saved = JSON.parse(localStorage.getItem(METRIC_KEY) || '[]')
    } catch (error) {
      saved = []
    }
    if (Array.isArray(saved)) {
      const list = saved.filter((key, index) => available.indexOf(key) >= 0 && saved.indexOf(key) === index)
      if (list.length) return list.slice(0, MAX_METRICS)
    }
    return available.slice(0, MAX_METRICS)
  }

  // 面板排布一次性写入本地存储（页面加载即持久化当前状态，无需手动保存）
  function persistLayout(layout, metricKeys) {
    try {
      localStorage.setItem(LAYOUT_KEY, JSON.stringify(layout))
      localStorage.setItem(METRIC_KEY, JSON.stringify(metricKeys))
    } catch (error) {
      // 存储不可用时仅保留页面内状态
    }
  }

  function loadTyphoons() {
    try {
      const saved = JSON.parse(localStorage.getItem(TYPHOON_KEY) || 'null')
      if (Array.isArray(saved)) return saved
    } catch (error) {
      // 存储不可用时使用示意事件
    }
    return TYPHOON_SEED.map(item => Object.assign({}, item))
  }

  function saveTyphoons(list) {
    try {
      localStorage.setItem(TYPHOON_KEY, JSON.stringify(list))
    } catch (error) {
      // 存储不可用时仅保留页面内状态
    }
  }

  // 取折线最后一个点，用于标注当前水位
  function lastPoint(points) {
    const pairs = points.split(' ')
    const last = pairs[pairs.length - 1].split(',')
    return { x: Number(last[0]), y: Number(last[1]) }
  }

  function buildMetrics() {
    const reservoirHref = siminghuHref()
    return [
      { key: 'rain24', label: '24小时面雨量', value: '18.6', unit: 'mm', delta: '较前日 +6.2 mm', tone: 'normal', icon: 'icon-rain', href: REALTIME },
      { key: 'rainFc', label: '未来24小时预报雨量', value: '32', unit: 'mm', delta: '大雨', tone: 'warning', icon: 'icon-cloud', href: REALTIME },
      { key: 'overLimit', label: '超汛限水库', value: '1', unit: '座', delta: '四明湖 +0.12 m', tone: 'danger', icon: 'icon-water', href: reservoirHref },
      { key: 'floodCapacity', label: '可用调洪库容', value: '1,260', unit: '万 m³', delta: '四明湖 · 占调洪库容 51%', tone: 'normal', icon: 'icon-gauge', href: reservoirHref },
      { key: 'overWarn', label: '超警河道站', value: '0', unit: '站', delta: '最高水位低于警戒 0.64 m', tone: 'normal', icon: 'icon-flow', href: REALTIME },
      { key: 'section', label: '重要断面流量 / 水位', value: '168/3.86', unit: 'm³/s / m', delta: '丈亭站 · 水位低于警戒 0.64 m', tone: 'normal', icon: 'icon-polygon', href: REALTIME },
      { key: 'gates', label: '运行闸泵', value: '6 / 3', unit: '孔 / 台', delta: '闸门 6 孔 · 泵组 3 台', tone: 'normal', icon: 'icon-sliders', href: REALTIME },
      { key: 'plans', label: '在执行调度方案', value: '1', unit: '个', delta: '步骤 3/6 · 四明湖预泄', tone: 'blue', icon: 'icon-clipboard', href: EXECUTION_PLANS },
      { key: 'alerts', label: '待处理预警', value: '2', unit: '条', delta: '橙色 1 · 黄色 1', tone: 'warning', icon: 'icon-notification', panel: 'messages' },
      { key: 'reportRate', label: '测站数据到报率', value: '97.2', unit: '%', delta: '3 站迟到 · 最近 1 小时', tone: 'warning', icon: 'icon-progress' },
    ]
  }

  function buildMessages() {
    const reservoirHref = siminghuHref()
    return MESSAGE_SEED.map(item => Object.assign({}, item, { href: item.href || reservoirHref }))
  }

  const WorkplacePage = {
    name: 'WorkplacePage',
    data() {
      const now = new Date()
      const user = (window.AdminAuth && window.AdminAuth.getUserInfo && AdminAuth.getUserInfo()) || {}
      const metrics = buildMetrics()
      return {
        user,
        greeting: greetingText(now),
        today: formatDate(now),
        weekday: weekdayText(now),
        duty: DUTY,
        metrics,
        metricKeys: loadMetricKeys(metrics.map(item => item.key)),
        stations: STATIONS,
        messages: buildMessages(),
        messageRead: {},
        messageType: 'all',
        knowledge: KNOWLEDGE,
        recent: RECENT,
        recentType: 'all',
        recentStatus: '',
        quickLinks: QUICK_LINKS,
        typhoons: loadTyphoons(),
        typhoonTab: 'all',
        typhoonVisible: false,
        typhoonEditor: { id: '', name: '', code: '', start: '', end: '', dataDone: '--', reports: 0 },
        dispatchItems: [],
        activeTodo: '',
        flashKey: '',
        layout: loadLayout(),
        configVisible: false,
        draftLayout: [],
        draftMetricKeys: [],
        dragIndex: -1,
        dragOverIndex: -1,
        spanOptions: SPAN_OPTIONS,
      }
    },
    computed: {
      heroStats() {
        return [
          { key: 'todos', label: '待办事项', value: this.todoTotal, unit: '项', tone: 'normal', target: 'todos' },
          { key: 'failed', label: '计算失败', value: this.failedCount, unit: '项', tone: this.failedCount ? 'danger' : 'normal', target: 'todos', group: 'failed' },
          { key: 'messages', label: '未读消息', value: this.unreadCount, unit: '条', tone: 'normal', target: 'messages' },
        ]
      },
      visiblePanels() {
        return this.layout
          .filter(item => item.visible)
          .map(item => Object.assign({}, PANEL_META.find(panel => panel.key === item.key), { span: item.span }))
      },
      importantMetrics() {
        return this.metricKeys
          .map(key => this.metrics.find(item => item.key === key))
          .filter(Boolean)
      },
      // 已选卡片按行内顺序排在前面，未选卡片附在其后
      metricConfigRows() {
        const selected = this.draftMetricKeys
          .map(key => this.metrics.find(item => item.key === key))
          .filter(Boolean)
        const rest = this.metrics.filter(item => this.draftMetricKeys.indexOf(item.key) < 0)
        return selected.concat(rest).map(item => ({
          key: item.key,
          label: item.label,
          selected: this.draftMetricKeys.indexOf(item.key) >= 0,
        }))
      },
      todoGroups() {
        const items = this.dispatchItems.concat(STATIC_TODOS)
        return TODO_GROUPS.map(group => Object.assign({}, group, {
          items: items.filter(item => item.group === group.key),
        }))
      },
      activeGroup() {
        return this.todoGroups.find(group => group.key === this.activeTodo) || this.todoGroups[0]
      },
      todoTotal() {
        return this.dispatchItems.length + STATIC_TODOS.length
      },
      failedCount() {
        return this.dispatchItems.filter(item => item.group === 'failed').length
      },
      // 计算跟进与待办的「计算中 / 计算失败」分组共用同一批调度
      computeColumns() {
        const running = this.dispatchItems
          .filter(item => item.group === 'running')
          .map(item => Object.assign({}, item, { tag: item.state === 'prepared' ? '已提交' : '' }))
        return [
          { key: 'running', title: '计算中', tone: 'blue', items: running },
          { key: 'failed', title: '计算失败', tone: 'danger', items: this.dispatchItems.filter(item => item.group === 'failed') },
        ]
      },
      unreadCount() {
        return this.messages.filter(msg => !this.messageRead[msg.id]).length
      },
      messageTabs() {
        const count = key => this.messages.filter(msg => !this.messageRead[msg.id] && (key === 'all' || msg.type === key)).length
        const types = ['all'].concat(this.messages.map(msg => msg.type).filter((type, index, list) => list.indexOf(type) === index))
        return types.map(type => ({ key: type, label: type === 'all' ? '全部' : type, unread: count(type) }))
      },
      filteredMessages() {
        return this.messages.filter(msg => this.messageType === 'all' || msg.type === this.messageType)
      },
      recentTabs() {
        return RECENT_TYPES.map(type => Object.assign({}, type, {
          count: type.key === 'all' ? this.recent.length : this.recent.filter(item => item.type === type.key).length,
        }))
      },
      recentStatusOptions() {
        const scoped = this.recentType === 'all' ? this.recent : this.recent.filter(item => item.type === this.recentType)
        return scoped
          .map(item => item.status)
          .filter((status, index, list) => list.indexOf(status) === index)
          .map(status => ({ label: status, value: status }))
      },
      filteredRecent() {
        return this.recent.filter(item => (this.recentType === 'all' || item.type === this.recentType) && (!this.recentStatus || item.status === this.recentStatus))
      },
      projectStats() {
        let records = []
        try {
          records = EngineeringArchive.load() || []
        } catch (error) {
          records = []
        }
        return PROJECT_TYPES.map(item => Object.assign({}, item, {
          count: records.filter(record => record.type === item.type).length,
        }))
      },
      typhoonTabs() {
        return [
          { key: 'all', label: '全部' },
          { key: 'active', label: '进行中' },
          { key: 'ended', label: '已结束' },
        ].map(tab => Object.assign({}, tab, {
          count: this.typhoons.filter(item => tab.key === 'all' || Boolean(item.end) === (tab.key === 'ended')).length,
        }))
      },
      filteredTyphoons() {
        return this.typhoons.filter(item => this.typhoonTab === 'all' || Boolean(item.end) === (this.typhoonTab === 'ended'))
      },
      dutyRows() {
        return [
          { label: '值班日期', value: this.today + ' ' + this.weekday },
          { label: '带班领导', value: this.duty.leader },
          { label: '值班员', value: this.duty.operator },
          { label: '值班电话', value: this.duty.phone },
          { label: '交接情况', value: this.duty.handover },
        ]
      },
      configRows() {
        return this.draftLayout.map((item, index) => Object.assign({}, item, {
          index,
          title: (PANEL_META.find(panel => panel.key === item.key) || {}).title || item.key,
        }))
      },
    },
    created() {
      // 面板 DOM 引用不需要响应式
      this.panelEls = {}
    },
    mounted() {
      this.refreshDispatches()
      // 首次加载即把当前排布（含默认顺序）落盘，保证刷新与跨会话一致
      persistLayout(this.layout, this.metricKeys)
    },
    methods: {
      lastPoint,
      typeName(type) {
        return (RECENT_TYPES.find(item => item.key === type) || {}).label || type
      },
      /* 形如「流量 / 水位」的复合指标名：折行只发生在分隔处，后半段不断开 */
      labelParts(label) {
        const text = String(label || '')
        const at = text.indexOf(' / ')
        return at < 0 ? { head: text, tail: '' } : { head: text.slice(0, at + 3), tail: text.slice(at + 3) }
      },
      /* 说明文字里数值与单位之间用不换行空格，折行时单位不会单独掉到下一行 */
      tight(text) {
        return String(text || '').replace(/(\d)\s+([A-Za-z%\u4e00-\u9fa5³]+)/g, '$1\u00a0$2')
      },
      setPanelRef(el, key) {
        this.panelEls[key] = el || null
      },
      refreshDispatches() {
        try {
          this.dispatchItems = readDispatches()
        } catch (error) {
          this.dispatchItems = []
        }
        if (!this.activeTodo) {
          const group = this.todoGroups.find(item => item.items.length)
          this.activeTodo = (group || TODO_GROUPS[0]).key
        }
      },
      go(href) {
        if (href) window.location.href = href
      },
      onMetricClick(item) {
        if (item.panel) this.focusPanel(item.panel)
      },
      // 概览统计与指标卡片联动：定位到目标面板并短暂高亮
      focusPanel(key, group) {
        const meta = PANEL_META.find(panel => panel.key === key)
        const item = this.layout.find(panel => panel.key === key)
        if (!item || !item.visible) {
          window.ArcoVue.Message.info('「' + meta.title + '」面板已隐藏，可在自定义工作台中开启')
          return
        }
        if (group) this.activeTodo = group
        if (key === 'messages') this.messageType = 'all'
        this.$nextTick(() => {
          const el = this.panelEls[key]
          if (!el) return
          const reduce = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches
          el.scrollIntoView({ behavior: reduce ? 'auto' : 'smooth', block: 'start' })
          this.flashKey = key
          window.setTimeout(() => {
            if (this.flashKey === key) this.flashKey = ''
          }, 1400)
        })
      },
      markAllRead() {
        this.messages.forEach(msg => {
          this.messageRead[msg.id] = true
        })
      },
      openConfig() {
        this.draftLayout = this.layout.map(item => Object.assign({}, item))
        this.draftMetricKeys = this.metricKeys.slice()
        this.resetDrag()
        this.configVisible = true
      },
      setDraft(index, field, value) {
        const target = this.draftLayout[index]
        if (target) target[field] = value
      },
      moveDraft(index, step) {
        const target = index + step
        if (target < 0 || target >= this.draftLayout.length) return
        const list = this.draftLayout.slice()
        const moved = list.splice(index, 1)[0]
        list.splice(target, 0, moved)
        this.draftLayout = list
      },
      onDragStart(index, event) {
        this.dragIndex = index
        if (event.dataTransfer) {
          event.dataTransfer.effectAllowed = 'move'
          // Firefox 需要 setData 才会启动拖拽
          event.dataTransfer.setData('text/plain', String(index))
        }
      },
      onDragEnter(index) {
        if (this.dragIndex >= 0) this.dragOverIndex = index
      },
      onDrop(index) {
        if (this.dragIndex >= 0 && this.dragIndex !== index) this.moveDraft(this.dragIndex, index - this.dragIndex)
        this.resetDrag()
      },
      onDragEnd() {
        this.resetDrag()
      },
      resetDrag() {
        this.dragIndex = -1
        this.dragOverIndex = -1
      },
      saveConfig() {
        this.layout = this.draftLayout.map(item => ({
          key: item.key,
          visible: item.visible !== false,
          span: item.span,
        }))
        this.metricKeys = this.draftMetricKeys.slice(0, MAX_METRICS)
        persistLayout(this.layout, this.metricKeys)
        this.configVisible = false
        window.ArcoVue.Message.success('工作台布局已保存')
      },
      resetConfig() {
        this.draftLayout = PANEL_META.map(panel => ({ key: panel.key, visible: true, span: panel.span }))
        this.draftMetricKeys = this.metrics.slice(0, MAX_METRICS).map(item => item.key)
      },
      toggleMetric(key, checked) {
        const list = this.draftMetricKeys.slice()
        const at = list.indexOf(key)
        if (checked && at < 0 && list.length < MAX_METRICS) list.push(key)
        // 至少保留 1 张卡片
        else if (!checked && at >= 0 && list.length > 1) list.splice(at, 1)
        this.draftMetricKeys = list
      },
      moveMetric(key, step) {
        const list = this.draftMetricKeys.slice()
        const at = list.indexOf(key)
        const target = at + step
        if (at < 0 || target < 0 || target >= list.length) return
        list.splice(at, 1)
        list.splice(target, 0, key)
        this.draftMetricKeys = list
      },
      openTyphoonCreate() {
        this.typhoonEditor = { id: '', name: '', code: '', start: '', end: '', dataDone: '--', reports: 0 }
        this.typhoonVisible = true
      },
      openTyphoonEdit(item) {
        this.typhoonEditor = Object.assign({}, item)
        this.typhoonVisible = true
      },
      // 表单必填校验由 a-form 规则完成后才触发
      saveTyphoon() {
        const editor = this.typhoonEditor
        const record = Object.assign({}, editor, {
          id: editor.id || 'ty-' + Date.now(),
          end: editor.end || '',
        })
        const index = this.typhoons.findIndex(item => item.id === record.id)
        if (index >= 0) this.typhoons.splice(index, 1, record)
        else this.typhoons.unshift(record)
        saveTyphoons(this.typhoons)
        this.typhoonVisible = false
      },
      removeTyphoon(item) {
        this.typhoons = this.typhoons.filter(row => row.id !== item.id)
        saveTyphoons(this.typhoons)
      },
    },
    template: `
<div class="workplace">
  <section class="wp-hero" aria-label="工作台概览">
    <div class="wp-hero-main">
      <h2 class="wp-hero-title">{{ greeting }}，{{ user.name || '值班员' }}</h2>
      <p class="wp-hero-sub">
        <span><icon-calendar class="wp-hero-icon" />{{ today }} {{ weekday }}</span>
        <span class="wp-hero-sep" aria-hidden="true"></span>
        <span><icon-user class="wp-hero-icon" />值班员 {{ duty.operator }}</span>
        <span class="wp-hero-sep" aria-hidden="true"></span>
        <span><icon-user-group class="wp-hero-icon" />带班领导 {{ duty.leader }}</span>
      </p>
    </div>
    <div class="wp-hero-stats">
      <button v-for="stat in heroStats" :key="stat.key" type="button" class="wp-stat" :class="'is-' + stat.tone" @click="focusPanel(stat.target, stat.group)">
        <span class="wp-stat-value">{{ stat.value }}<em>{{ stat.unit }}</em></span>
        <span class="wp-stat-label">{{ stat.label }}</span>
      </button>
    </div>
    <a-button class="wp-hero-action" @click="openConfig">
      <template #icon><icon-settings /></template>
      自定义工作台
    </a-button>
  </section>

  <section class="wp-panel wp-metrics-panel" aria-label="重要数据">
    <header class="wp-panel-head">
      <h3>重要数据</h3>
      <span class="wp-panel-note">数据时间 10:00</span>
    </header>
    <div class="wp-panel-body wp-metrics">
      <component
        :is="item.href ? 'a' : item.panel ? 'button' : 'div'"
        v-for="item in importantMetrics"
        :key="item.key"
        :href="item.href"
        :type="item.panel ? 'button' : undefined"
        class="wp-metric"
        :class="'is-' + item.tone"
        @click="onMetricClick(item)"
      >
        <span class="wp-metric-head">
          <span class="wp-metric-icon"><component :is="item.icon" /></span>
          <span class="wp-metric-label">{{ labelParts(item.label).head }}<span v-if="labelParts(item.label).tail" class="wp-nowrap">{{ labelParts(item.label).tail }}</span></span>
        </span>
        <span class="wp-metric-value"><span class="wp-metric-num">{{ item.value }}</span><em>{{ item.unit }}</em></span>
        <span class="wp-metric-delta" :title="item.delta">{{ tight(item.delta) }}</span>
      </component>
    </div>
  </section>

  <div class="wp-grid">
    <section
      v-for="panel in visiblePanels"
      :key="panel.key"
      :ref="el => setPanelRef(el, panel.key)"
      class="wp-panel"
      :class="['wp-span-' + panel.span, { 'is-flash': flashKey === panel.key }]"
      :aria-label="panel.title"
    >
      <header class="wp-panel-head">
        <h3>{{ panel.title }}</h3>
        <a-link v-if="panel.key === 'todos' && activeGroup.href" class="wp-panel-link" @click="go(activeGroup.href)">{{ activeGroup.listLabel }}</a-link>
        <a-link v-if="panel.href" class="wp-panel-link" @click="go(panel.href)">{{ panel.link }}</a-link>
      </header>

      <div v-if="panel.key === 'todos'" class="wp-panel-body">
        <div class="wp-tabs" role="tablist" aria-label="待办类型">
          <button
            v-for="group in todoGroups"
            :key="group.key"
            type="button"
            role="tab"
            class="wp-tab"
            :class="['is-' + group.tone, { 'is-active': group.key === activeTodo }]"
            :aria-selected="group.key === activeTodo"
            @click="activeTodo = group.key"
          >
            {{ group.name }}<span class="wp-tab-count" :class="'is-' + group.tone">{{ group.items.length }}</span>
          </button>
        </div>
        <div class="wp-list">
          <a v-for="item in activeGroup.items" :key="item.id" :href="item.href" class="wp-row is-link">
            <span class="wp-dot" :class="'is-' + activeGroup.tone" aria-hidden="true"></span>
            <span class="wp-row-main">
              <span class="wp-row-title">{{ item.title }}</span>
              <span class="wp-row-sub">{{ item.sub }}</span>
            </span>
            <span v-if="item.time" class="wp-row-time">{{ item.time }}</span>
            <icon-right class="wp-row-arrow" />
          </a>
          <a-empty v-if="!activeGroup.items.length" :description="'暂无' + activeGroup.name" />
        </div>
      </div>

      <dl v-else-if="panel.key === 'duty'" class="wp-panel-body wp-duty">
        <div v-for="row in dutyRows" :key="row.label" class="wp-duty-row">
          <dt>{{ row.label }}</dt>
          <dd>{{ row.value }}</dd>
        </div>
      </dl>

      <div v-else-if="panel.key === 'monitor'" class="wp-panel-body wp-station-list">
        <div v-for="station in stations" :key="station.name" class="wp-station" :class="'is-' + station.tone">
          <span class="wp-station-name"><span class="wp-station-type">{{ station.type }}</span>{{ station.name }}</span>
          <svg class="wp-spark" viewBox="0 0 84 24" preserveAspectRatio="none" aria-hidden="true">
            <polygon class="wp-spark-area" :points="station.points + ' 84,24 0,24'"></polygon>
            <polyline class="wp-spark-line" :points="station.points"></polyline>
            <circle class="wp-spark-dot" :cx="lastPoint(station.points).x" :cy="lastPoint(station.points).y" r="2"></circle>
          </svg>
          <span class="wp-station-level">{{ station.level }}<em>m</em></span>
          <span class="wp-station-state">{{ station.state }}</span>
        </div>
      </div>

      <div v-else-if="panel.key === 'compute'" class="wp-panel-body wp-compute-cols">
        <div v-for="col in computeColumns" :key="col.key" class="wp-compute-col">
          <div class="wp-compute-col-head">
            <span class="wp-dot" :class="'is-' + col.tone" aria-hidden="true"></span>
            <span class="wp-compute-col-title">{{ col.title }}</span>
            <span class="wp-tab-count" :class="'is-' + col.tone">{{ col.items.length }}</span>
          </div>
          <a v-for="item in col.items" :key="item.id" :href="item.href" class="wp-compute">
            <span class="wp-compute-head">
              <span class="wp-compute-name" :title="item.title">{{ item.title }}</span>
              <a-tag v-if="item.tag" size="small" color="gray">{{ item.tag }}</a-tag>
            </span>
            <span class="wp-compute-meta">{{ item.sub }}</span>
            <span class="wp-progress" aria-hidden="true">
              <span class="wp-progress-bar" :class="'is-' + item.state" :style="{ width: item.progress + '%' }"></span>
            </span>
          </a>
          <span v-if="!col.items.length" class="wp-compute-empty">暂无{{ col.title }}任务</span>
        </div>
      </div>

      <div v-else-if="panel.key === 'typhoon'" class="wp-panel-body wp-typhoon">
        <div class="wp-toolbar">
          <div class="wp-tabs" role="tablist" aria-label="台风事件状态">
            <button
              v-for="tab in typhoonTabs"
              :key="tab.key"
              type="button"
              role="tab"
              class="wp-tab"
              :class="{ 'is-active': typhoonTab === tab.key }"
              :aria-selected="typhoonTab === tab.key"
              @click="typhoonTab = tab.key"
            >
              {{ tab.label }}<span class="wp-tab-count">{{ tab.count }}</span>
            </button>
          </div>
          <a-button size="small" class="wp-panel-action" @click="openTyphoonCreate">
            <template #icon><icon-plus /></template>
            新增
          </a-button>
        </div>
        <div class="wp-typhoon-grid">
          <article v-for="item in filteredTyphoons" :key="item.id" class="wp-typhoon-card">
            <div class="wp-typhoon-card-head">
              <h4>{{ item.name }}</h4>
              <a-tag size="small" :color="item.end ? 'gray' : 'green'">{{ item.end ? '已结束' : '进行中' }}</a-tag>
            </div>
            <div class="wp-typhoon-meta">
              <span>编号 {{ item.code }}</span>
              <span>开始 {{ item.start }}</span>
              <span>结束 {{ item.end || '进行中' }}</span>
            </div>
            <div class="wp-typhoon-foot">
              <span>数据完成度 <b>{{ item.dataDone }}</b>/12</span>
              <span><b>{{ item.reports }}</b> 份简报</span>
              <span class="wp-typhoon-actions">
                <a-button type="text" size="mini" @click="openTyphoonEdit(item)">修改</a-button>
                <a-popconfirm content="确定删除该台风事件？" @ok="removeTyphoon(item)">
                  <a-button type="text" size="mini" status="danger">删除</a-button>
                </a-popconfirm>
              </span>
            </div>
          </article>
          <a-empty v-if="!filteredTyphoons.length" :description="'暂无' + (typhoonTab === 'ended' ? '已结束' : '进行中') + '的台风事件'" />
        </div>
      </div>

      <div v-else-if="panel.key === 'messages'" class="wp-panel-body">
        <div class="wp-toolbar">
          <div class="wp-tabs" role="tablist" aria-label="消息类型">
            <button
              v-for="tab in messageTabs"
              :key="tab.key"
              type="button"
              role="tab"
              class="wp-tab"
              :class="{ 'is-active': messageType === tab.key }"
              :aria-selected="messageType === tab.key"
              @click="messageType = tab.key"
            >
              {{ tab.label }}<span v-if="tab.unread" class="wp-tab-count">{{ tab.unread }}</span>
            </button>
          </div>
          <a-link v-if="unreadCount" class="wp-panel-link" @click="markAllRead">全部已读</a-link>
        </div>
        <div class="wp-list">
          <a v-for="msg in filteredMessages" :key="msg.id" :href="msg.href" class="wp-message" @click="messageRead[msg.id] = true">
            <span class="wp-unread" :class="{ 'is-read': messageRead[msg.id] }" aria-hidden="true"></span>
            <span class="wp-message-title" :title="msg.title">{{ msg.title }}</span>
            <span class="wp-row-time">{{ msg.time }}</span>
          </a>
          <a-empty v-if="!filteredMessages.length" description="暂无消息" />
        </div>
      </div>

      <div v-else-if="panel.key === 'recent'" class="wp-panel-body">
        <div class="wp-toolbar">
          <div class="wp-tabs" role="tablist" aria-label="访问对象类型">
            <button
              v-for="tab in recentTabs"
              :key="tab.key"
              type="button"
              role="tab"
              class="wp-tab"
              :class="{ 'is-active': recentType === tab.key }"
              :aria-selected="recentType === tab.key"
              @click="recentType = tab.key"
            >
              {{ tab.label }}<span class="wp-tab-count">{{ tab.count }}</span>
            </button>
          </div>
          <a-select v-model="recentStatus" size="small" :options="recentStatusOptions" :style="{ width: '132px' }" allow-clear placeholder="全部状态" aria-label="按状态筛选" />
        </div>
        <div class="wp-list wp-list--grid">
          <a v-for="item in filteredRecent" :key="item.key" :href="item.href" class="wp-row is-link">
            <span class="wp-type">{{ typeName(item.type) }}</span>
            <span class="wp-row-title wp-ellipsis">{{ item.name }}</span>
            <a-tag size="small" :color="item.color">{{ item.status }}</a-tag>
            <span class="wp-row-time">{{ item.time }}</span>
            <icon-right class="wp-row-arrow" />
          </a>
          <a-empty v-if="!filteredRecent.length" description="暂无访问记录" />
        </div>
      </div>

      <div v-else-if="panel.key === 'projects'" class="wp-panel-body wp-projects">
        <a v-for="item in projectStats" :key="item.type" :href="item.href" class="wp-project">
          <span class="wp-project-name">{{ item.name }}</span>
          <span class="wp-project-count">{{ item.count }}</span>
        </a>
      </div>

      <div v-else-if="panel.key === 'knowledge'" class="wp-panel-body wp-list">
        <a v-for="doc in knowledge" :key="doc.id" href="kb-documents.html" class="wp-row is-link">
          <span class="wp-type">{{ doc.type }}</span>
          <span class="wp-row-title wp-ellipsis">{{ doc.name }}</span>
          <span class="wp-row-time">{{ doc.date }}</span>
          <icon-right class="wp-row-arrow" />
        </a>
      </div>

      <div v-else-if="panel.key === 'quick'" class="wp-panel-body wp-quick">
        <a v-for="link in quickLinks" :key="link.name" :href="link.href" class="wp-quick-item">
          <span class="wp-quick-icon"><component :is="link.icon" /></span>
          <span class="wp-quick-name">{{ link.name }}</span>
        </a>
      </div>
    </section>
  </div>

  <a-drawer v-model:visible="configVisible" title="自定义工作台" :width="460" :footer="false" unmount-on-close>
    <div class="wp-config">
      <div class="wp-config-group">
        <div class="wp-config-group-head">
          <span>重要数据</span>
          <span class="wp-config-count">{{ draftMetricKeys.length }} / 6</span>
        </div>
        <ul class="wp-config-list">
          <li v-for="row in metricConfigRows" :key="row.key" class="wp-config-row">
            <a-checkbox
              :model-value="row.selected"
              :disabled="(row.selected && draftMetricKeys.length === 1) || (!row.selected && draftMetricKeys.length >= 6)"
              @change="toggleMetric(row.key, $event)"
            >{{ row.label }}</a-checkbox>
            <span class="wp-config-move">
              <a-button type="text" size="mini" :disabled="!row.selected || draftMetricKeys[0] === row.key" :aria-label="'左移「' + row.label + '」'" @click="moveMetric(row.key, -1)"><template #icon><icon-left /></template></a-button>
              <a-button type="text" size="mini" :disabled="!row.selected || draftMetricKeys[draftMetricKeys.length - 1] === row.key" :aria-label="'右移「' + row.label + '」'" @click="moveMetric(row.key, 1)"><template #icon><icon-right /></template></a-button>
            </span>
          </li>
        </ul>
      </div>
      <div class="wp-config-group">
        <div class="wp-config-group-head"><span>面板</span></div>
        <ul class="wp-config-list">
          <li
            v-for="row in configRows"
            :key="row.key"
            class="wp-config-row"
            :class="{ 'is-dragging': dragIndex === row.index, 'is-over': dragOverIndex === row.index && dragIndex !== row.index }"
            @dragover.prevent
            @dragenter.prevent="onDragEnter(row.index)"
            @drop.prevent="onDrop(row.index)"
            @dragend="onDragEnd"
          >
            <span class="wp-config-grip" draggable="true" :aria-label="'拖动调整「' + row.title + '」的顺序'" @dragstart="onDragStart(row.index, $event)"><icon-drag-dot /></span>
            <a-checkbox :model-value="row.visible" @change="setDraft(row.index, 'visible', $event)">{{ row.title }}</a-checkbox>
            <span class="wp-config-width" role="group" :aria-label="'「' + row.title + '」的宽度'">
              <button
                v-for="option in spanOptions"
                :key="option.value"
                type="button"
                class="wp-config-span"
                :class="{ 'is-active': row.span === option.value }"
                :aria-pressed="row.span === option.value"
                @click="setDraft(row.index, 'span', option.value)"
              >{{ option.label }}</button>
            </span>
            <span class="wp-config-move">
              <a-button type="text" size="mini" :disabled="row.index === 0" :aria-label="'上移「' + row.title + '」'" @click="moveDraft(row.index, -1)"><template #icon><icon-up /></template></a-button>
              <a-button type="text" size="mini" :disabled="row.index === configRows.length - 1" :aria-label="'下移「' + row.title + '」'" @click="moveDraft(row.index, 1)"><template #icon><icon-down /></template></a-button>
            </span>
          </li>
        </ul>
      </div>
      <div class="wp-config-foot">
        <a-button @click="resetConfig">恢复默认</a-button>
        <a-button @click="configVisible = false">取消</a-button>
        <a-button type="primary" @click="saveConfig">保存</a-button>
      </div>
    </div>
  </a-drawer>

  <a-modal v-model:visible="typhoonVisible" :title="typhoonEditor.id ? '修改台风事件' : '新增台风事件'" :footer="false" unmount-on-close>
    <a-form :model="typhoonEditor" layout="vertical" @submit-success="saveTyphoon">
      <a-form-item field="name" label="台风名称" :rules="[{ required: true, message: '请填写台风名称' }]">
        <a-input v-model="typhoonEditor.name" placeholder="如 30号蔷薇" />
      </a-form-item>
      <a-form-item field="code" label="台风编号" :rules="[{ required: true, message: '请填写台风编号' }]">
        <a-input v-model="typhoonEditor.code" placeholder="如 202630" />
      </a-form-item>
      <a-form-item field="start" label="开始时间">
        <a-input v-model="typhoonEditor.start" placeholder="如 2026-10-23 08:00" />
      </a-form-item>
      <a-form-item field="end" label="结束时间">
        <a-input v-model="typhoonEditor.end" placeholder="留空表示进行中" />
      </a-form-item>
      <div class="wp-modal-foot">
        <a-button @click="typhoonVisible = false">取消</a-button>
        <a-button type="primary" html-type="submit">保存</a-button>
      </div>
    </a-form>
  </a-modal>
</div>
`,
  }

  mountProPage({
    pageKey: 'dashboard/workplace',
    title: '业务工作台',
    pageComponent: WorkplacePage,
    breadcrumb: true,
  })
})()
