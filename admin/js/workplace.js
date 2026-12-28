;(function () {
  /**
   * 业务工作台 v5.1（专业水利多视图可编排工作台）
   * - 严格默认视图：进入时始终打开用户设置的「默认视图」（URL ?view= / ?mode= 优先）；内置视图与当前默认视图均禁止删除。
   * - 15 个真实对接业务数据源的工作模块，标题与文案简洁直白，严格区分「实测」与「预报72h」口径。
   * - 「日常值守」默认精简为 7 个高频模块，支持新建视图（空白/模板/复制）与视图内自由编排。
   */
  const S = window.Forecast2Store
  const FT = window.FieldTyphoonStore
  const FW = window.FieldWarningStore
  const FF = window.FieldForecastStore
  const VIEWS_KEY = 'arco-pro-workplace-views-v5.1'
  const DEFAULT_VIEW_KEY = 'yy.workplace.defaultViewId'
  const ADVICE_KEY = 'yy.forecast2.decision.advice.v1'

  const MONITORING_STATIONS = 'monitoring-bindings.html'
  const SITUATION = 'forecast2-situation.html'
  const RESERVOIR_LIST = 'engineering-list.html?type=reservoir'
  const FORECAST2_TASKS = 'forecast2-tasks.html'
  const FORECAST2_QUICK = 'forecast2-quick.html'
  const FORECAST2_DIAG = 'forecast2-diagnosis.html'
  const FORECAST2_DECISION = 'forecast2-decision.html'
  const FORECAST2_ORDERS = 'forecast2-orders.html'
  const FORECAST2_REPLAY = 'forecast2-replay.html'
  const PRESETS_PAGE = 'dispatch-parameter-schemes.html'
  const TYPHOON_PAGE = 'field-typhoon.html'
  const WARNING_RELEASE = 'field-warning-release.html'
  const METRICS_META = { key: 'metrics', title: '运行指标', note: '实测与预报 72h 分口径展示' }
  const TYPHOON_TYPE_OPTIONS = (FT && FT.EVENT_TYPES) || [
    { label: '暴雨', value: 'rainstorm' },
    { label: '台风', value: 'typhoon' },
  ]
  const TYPHOON_INTERVAL_OPTIONS = (FF && FF.INTERVAL_OPTIONS) || [
    { label: '每 1 小时', value: 1 },
    { label: '每 3 小时', value: 3 },
    { label: '每 6 小时', value: 6 },
    { label: '每 12 小时', value: 12 },
  ]

  const SPANS = [4, 6, 8, 12]
  const MAX_METRICS = 6
  const SPAN_OPTIONS = [
    { label: '1/3', value: 4 },
    { label: '1/2', value: 6 },
    { label: '2/3', value: 8 },
    { label: '整屏', value: 12 },
  ]

  const VIEW_ICONS = [
    { value: 'icon-home', label: '值守' },
    { value: 'icon-activity', label: '防洪' },
    { value: 'icon-dashboard', label: '监测' },
    { value: 'icon-sliders', label: '调度' },
    { value: 'icon-apps', label: '综合' },
    { value: 'icon-book', label: '研判' },
  ]

  const MODULE_CATEGORIES = [
    { key: 'situation', label: '态势与值守' },
    { key: 'monitor', label: '水雨监测' },
    { key: 'dispatch', label: '预报调度' },
    { key: 'collab', label: '值班协同' },
  ]

  const MODULE_CATALOG = [
    {
      key: 'floodWatch',
      category: 'situation',
      title: '滚动预报值守',
      desc: '滚动基线风险盯防、成果核验与多期趋势对照。',
      icon: 'icon-activity',
      defaultSpan: 12,
      autoHeight: true,
      headless: true,
    },
    {
      key: 'monitor',
      category: 'monitor',
      title: '水雨情实况',
      desc: '5 处重点河道站、4 座骨干水库及 20 处重点雨量站实测水雨情。',
      icon: 'icon-water',
      defaultSpan: 6,
      link: '水雨情测站',
      href: MONITORING_STATIONS,
    },
    {
      key: 'reservoirOverview',
      category: 'monitor',
      title: '水库调洪',
      desc: '预报 72h 起调、最高水位、距汛限差值与蓄水率。',
      icon: 'icon-cloud',
      defaultSpan: 6,
      link: '四预研判',
      href: FORECAST2_DIAG,
      note: '预报 72h',
    },
    {
      key: 'tideWorks',
      category: 'monitor',
      title: '潮位与闸泵',
      desc: '边界口门自排/顶托窗口与重点闸泵实时外排工况。',
      icon: 'icon-flow',
      defaultSpan: 6,
      link: '一张图',
      href: SITUATION,
      note: '实测工况',
    },
    {
      key: 'deviceHealth',
      category: 'monitor',
      title: '设备在线',
      desc: '6 类感知设备在线率与全部离线告警点位核查。',
      icon: 'icon-progress',
      defaultSpan: 4,
      link: '一张图',
      href: SITUATION,
    },
    {
      key: 'todos',
      category: 'dispatch',
      title: '预报任务',
      desc: '跟进计算中/待重算及异常的预报调度任务。',
      icon: 'icon-clipboard',
      defaultSpan: 8,
      link: '全部方案',
      href: FORECAST2_TASKS,
    },
    {
      key: 'typhoon',
      category: 'dispatch',
      title: '洪水场次',
      desc: '进行中场次直入防洪值守，已结束场次直入洪后复盘。',
      icon: 'icon-rain',
      defaultSpan: 6,
      link: '场次管理',
      href: TYPHOON_PAGE,
    },
    {
      key: 'orders',
      category: 'dispatch',
      title: '建议单与调度令',
      desc: '跟踪调度建议单流转与外部正式调度令关联状态。',
      icon: 'icon-file',
      defaultSpan: 6,
      link: '调令管理',
      href: FORECAST2_ORDERS,
    },
    {
      key: 'presets',
      category: 'dispatch',
      title: '调度预案',
      desc: '常用预案速查，支持一键跳转预案库或方案制作。',
      icon: 'icon-sliders',
      defaultSpan: 6,
      link: '预案库',
      href: PRESETS_PAGE,
    },
    {
      key: 'quick',
      category: 'dispatch',
      title: '快捷入口',
      desc: '按当前用户已授权菜单自定义快捷直达入口。',
      icon: 'icon-apps',
      defaultSpan: 6,
    },
    {
      key: 'duty',
      category: 'collab',
      title: '今日值班',
      desc: '当日带班领导、值班员、值班电话与交接状态。',
      icon: 'icon-user',
      defaultSpan: 4,
    },
    {
      key: 'projects',
      category: 'collab',
      title: '工程统计',
      desc: '水库、水闸、泵站、堤防在册数量汇总。',
      icon: 'icon-home',
      defaultSpan: 4,
      link: '工程档案',
      href: RESERVOIR_LIST,
    },
    {
      key: 'messages',
      category: 'collab',
      title: '预警消息',
      desc: '预警、告警、通知与待办集中查看与已读管理。',
      icon: 'icon-message',
      defaultSpan: 6,
    },
    {
      key: 'knowledge',
      category: 'collab',
      title: '知识文档',
      desc: '控运计划、率定报告、调度规程与预案快速查阅。',
      icon: 'icon-book',
      defaultSpan: 6,
      link: '文档库',
      href: 'kb-documents.html',
    },
  ]

  const DEFAULT_METRIC_KEYS = ['rain24', 'resOutflow', 'drainCapacity', 'liveWaterRisk', 'reportRate', 'tideNextWindow']

  const DEFAULT_QUICK_KEYS = [
    'forecast2/situation',
    'forecast2/quick/coupled',
    'forecast2/tasks',
    'forecast2/diagnosis',
    'forecast2/decision',
    'schemes/joint',
    'forecast2/replay',
  ]

  // 日常值守默认视图配置（2 行 6 个 1/3 宽模块 + 6 项实测/风险运行指标）
  const BUILTIN_VIEWS = [
    {
      id: 'view-daily',
      name: '日常值守',
      icon: 'icon-home',
      scene: 'daily',
      desc: '高频常态值守视图，聚焦场次、实况、快捷入口、消息、文档与任务',
      builtin: true,
      metricKeys: DEFAULT_METRIC_KEYS.slice(),
      quickKeys: DEFAULT_QUICK_KEYS.slice(),
      modules: [
        { key: 'typhoon', span: 4 },
        { key: 'monitor', span: 4 },
        { key: 'quick', span: 4 },
        { key: 'messages', span: 4 },
        { key: 'knowledge', span: 4 },
        { key: 'todos', span: 4 },
      ],
    },
    {
      id: 'view-flood',
      name: '防洪值守',
      icon: 'icon-activity',
      scene: 'flood',
      desc: '滚动预报值守台，盯防基线风险与偏差告警',
      builtin: true,
      metricKeys: ['rainFc', 'overLimit', 'overWarn', 'gates', 'reportRate', 'plans'],
      modules: [
        { key: 'floodWatch', span: 12 },
      ],
    },
  ]

  const VIEW_TEMPLATES = [
    {
      key: 'blank',
      label: '空白视图',
      desc: '从零按需添加模块',
      icon: 'icon-apps',
      scene: 'custom',
      metricKeys: DEFAULT_METRIC_KEYS.slice(),
      modules: [],
    },
    {
      key: 'daily',
      label: '日常值守',
      desc: '指标 + 任务 + 值班 + 场次 + 实况 + 消息',
      icon: 'icon-home',
      scene: 'daily',
      metricKeys: DEFAULT_METRIC_KEYS.slice(),
      modules: cloneJson(BUILTIN_VIEWS[0].modules),
    },
    {
      key: 'flood',
      label: '防洪指挥',
      desc: '指标 + 值守台 + 水库调洪 + 潮位闸泵 + 调度令',
      icon: 'icon-activity',
      scene: 'flood',
      metricKeys: ['rainFc', 'overLimit', 'overWarn', 'gates', 'plans', 'reportRate'],
      modules: [
        { key: 'floodWatch', span: 12 },
        { key: 'reservoirOverview', span: 6 },
        { key: 'tideWorks', span: 6 },
        { key: 'orders', span: 6 },
        { key: 'messages', span: 6 },
      ],
    },
    {
      key: 'monitor',
      label: '监测预警',
      desc: '指标 + 水雨实况 + 设备在线 + 潮位闸泵 + 水库调洪',
      icon: 'icon-dashboard',
      scene: 'monitor',
      metricKeys: ['rain24', 'rainFc', 'overLimit', 'overWarn', 'reportRate', 'floodCapacity'],
      modules: [
        { key: 'monitor', span: 6 },
        { key: 'tideWorks', span: 6 },
        { key: 'reservoirOverview', span: 8 },
        { key: 'deviceHealth', span: 4 },
      ],
    },
    {
      key: 'dispatch',
      label: '工程调度',
      desc: '指标 + 调度令 + 预案 + 潮位闸泵 + 工程统计',
      icon: 'icon-sliders',
      scene: 'custom',
      metricKeys: ['overLimit', 'overWarn', 'gates', 'plans', 'floodCapacity', 'reportRate'],
      modules: [
        { key: 'orders', span: 6 },
        { key: 'presets', span: 6 },
        { key: 'tideWorks', span: 8 },
        { key: 'projects', span: 4 },
      ],
    },
    {
      key: 'clone',
      label: '复制当前视图',
      desc: '基于当前模块与指标创建副本',
      icon: 'icon-copy',
      scene: 'custom',
    },
  ]

  const TODO_GROUPS = [
    { key: 'running', name: '计算中 / 待重算', tone: 'blue', listLabel: '全部方案', href: FORECAST2_TASKS },
    { key: 'failed', name: '计算异常', tone: 'danger', listLabel: '全部方案', href: FORECAST2_TASKS },
  ]

  const PROJECT_TYPES = [
    { type: 'reservoir', name: '水库', href: 'engineering-list.html?type=reservoir' },
    { type: 'sluice', name: '水闸', href: 'engineering-list.html?type=sluice' },
    { type: 'pump', name: '泵站', href: 'engineering-list.html?type=pump' },
    { type: 'levee', name: '堤防', href: 'engineering-list.html?type=levee' },
  ]

  const DUTY = { leader: '李国平', operator: '王立群', phone: '0574-****2216', handover: '已完成 · 08:30' }

  const MESSAGE_SEED = [
    { id: 'm1', type: '预警', title: '四明湖水库预报最高水位将超汛限，请关注滚动基线', time: '10:24', mode: 'flood' },
    { id: 'm2', type: '告警', title: '临海浦闸上、上虞枢纽闸等 6 处设备离线', time: '09:42', href: SITUATION },
    { id: 'm3', type: '通知', title: '汛中调度规程与预案参数复核通知', time: '09:10', href: PRESETS_PAGE },
    { id: 'm4', type: '待办', title: '烟花场次最新滚动基线待值班确认', time: '08:15', mode: 'flood' },
  ]

  const KNOWLEDGE = [
    { id: 'k1', type: '控运计划', name: '2026 年骨干水库控制运用计划', date: '2026-03-12' },
    { id: 'k2', type: '模型报告', name: '姚江流域一维水动力模型率定报告', date: '2026-04-02' },
    { id: 'k3', type: '调度规程', name: '四明湖水库汛期预泄错峰调度规程', date: '2026-06-18' },
    { id: 'k4', type: '应急预案', name: '余姚市防洪排涝联合调度应急预案', date: '2026-05-09' },
  ]

  const QUICK_FALLBACK_ENTRIES = [
    { key: 'forecast2/situation', name: '一图总览', groupName: '一图总览', href: SITUATION, icon: 'icon-eye' },
    { key: 'forecast2/quick/coupled', name: '方案制作', groupName: '预报调度', href: FORECAST2_QUICK, icon: 'icon-gauge' },
    { key: 'forecast2/tasks', name: '预报方案', groupName: '预报调度', href: FORECAST2_TASKS, icon: 'icon-clipboard' },
    { key: 'forecast2/diagnosis', name: '四预研判', groupName: '四预研判', href: FORECAST2_DIAG, icon: 'icon-activity' },
    { key: 'forecast2/decision', name: '方案比选', groupName: '预报调度', href: FORECAST2_DECISION, icon: 'icon-sliders' },
    { key: 'schemes/joint', name: '调度预案', groupName: '成果管理', href: PRESETS_PAGE, icon: 'icon-book' },
    { key: 'forecast2/replay', name: '洪后复盘', groupName: '成果管理', href: FORECAST2_REPLAY, icon: 'icon-progress' },
  ]

  function buildAuthorizedMenuEntries() {
    const store = window.PortalSystemStore
    const routes = window.ArcoProRoutes || []
    const getIcon = (typeof routes.getIconComponent === 'function')
      ? (k) => routes.getIconComponent(k)
      : () => 'icon-file'

    const entries = []
    const seenKeys = new Set()
    const pushEntry = (item) => {
      if (!item || !item.key || !item.href || seenKeys.has(item.key)) return
      seenKeys.add(item.key)
      entries.push(item)
    }

    if (store && typeof store.loadMgmt === 'function') {
      const userId = typeof store.currentUserId === 'function' ? store.currentUserId() : 'u0'
      const mgmt = store.loadMgmt('business') || {}
      const menus = Array.isArray(mgmt.menus) ? mgmt.menus : []
      const isAppAdmin = typeof store.isAdmin === 'function' && store.isAdmin('business', userId)
      const allowedSet = new Set()
      if (!isAppAdmin) {
        const member = (mgmt.userMembers || {})[userId]
        const roleIds = (member && Array.isArray(member.roleIds)) ? member.roleIds : []
        ;(mgmt.roleGroups || []).forEach((rg) => {
          if (!rg || rg.enabled === false) return
          ;(rg.roles || []).forEach((role) => {
            if (!role || role.enabled === false || roleIds.indexOf(role.id) < 0) return
            ;(role.menuKeys || []).forEach((mk) => allowedSet.add(mk))
          })
        })
      }
      const dirMap = {}
      menus.forEach((m) => {
        if (m && m.type === 'dir') dirMap[m.id] = m.name
      })
      menus
        .filter((m) => m && m.type === 'entry' && m.enabled !== false && m.route && (isAppAdmin || allowedSet.has(m.id)))
        .sort((a, b) => (a.sort || 0) - (b.sort || 0))
        .forEach((m) => {
          const fallbackHit = QUICK_FALLBACK_ENTRIES.find((f) => f.key === m.id)
          const localeName = m.id === 'forecast2/situation'
            ? (window.ArcoProLocale && window.ArcoProLocale.menu && window.ArcoProLocale.menu['menu.forecast2.situation']) || '一图总览'
            : ''
          const groupLabel = (m.parentId && dirMap[m.parentId]) || (fallbackHit && fallbackHit.groupName) || '业务菜单'
          pushEntry({
            key: m.id,
            name: localeName || m.name,
            groupName: groupLabel === '一张图' ? '一图总览' : groupLabel,
            href: m.route,
            icon: (fallbackHit && fallbackHit.icon) || getIcon(m.id),
          })
        })

      // 补充独立或顶栏高频入口（若对应一级/关联菜单已授权）
      QUICK_FALLBACK_ENTRIES.forEach((f) => {
        if (f.key.startsWith('app:')) return
        if (seenKeys.has(f.key)) return
        const topRoot = f.key.split('/')[0]
        const hasPerm = isAppAdmin || allowedSet.has(f.key) || Array.from(allowedSet).some((k) => k.startsWith(topRoot + '/'))
        if (hasPerm) pushEntry(f)
      })
    } else {
      QUICK_FALLBACK_ENTRIES.forEach(pushEntry)
    }

    return entries
  }

  // 实测水雨情（与实时态势页 forecast2-situation-data.js 同口径）
  const MEASURED_RIVER_STATIONS = [
    { name: '余姚站', type: '河道', level: 2.28, warn: 2.10, points: '0,20 14,19 28,17 42,15 56,12 70,10 84,8' },
    { name: '丈亭站', type: '河道', level: 2.16, warn: 2.00, points: '0,20 14,19 28,18 42,16 56,13 70,11 84,9' },
    { name: '渚北站', type: '河道', level: 1.98, warn: 2.15, points: '0,19 14,19 28,18 42,17 56,16 70,15 84,14' },
    { name: '低塘上站', type: '河道', level: 2.24, warn: 2.20, points: '0,20 14,18 28,17 42,15 56,13 70,11 84,10' },
    { name: '临山上站', type: '河道', level: 1.88, warn: 2.15, points: '0,18 14,18 28,17 42,17 56,16 70,16 84,15' },
  ]

  const MEASURED_RESERVOIRS = [
    { name: '四明湖', type: '水库', level: 15.62, limit: 15.28, outflow: 68, cap: 7210, points: '0,18 14,16 28,14 42,12 56,10 70,8 84,7' },
    { name: '梁辉', type: '水库', level: 41.18, limit: 41.50, outflow: 35, cap: 1931, points: '0,19 14,18 28,16 42,15 56,14 70,13 84,12' },
    { name: '陆埠', type: '水库', level: 46.42, limit: 46.19, outflow: 32, cap: 457, points: '0,20 14,18 28,16 42,13 56,11 70,9 84,8' },
    { name: '双溪口', type: '水库', level: 59.75, limit: 60.10, outflow: 24, cap: 1564, points: '0,19 14,18 28,17 42,16 56,15 70,14 84,13' },
  ]

  // 20 处重点雨量站实测降雨（与实时态势页 forecast2-situation-data.js 同口径）
  const MEASURED_RAIN_STATIONS = [
    { key: 'rn-lh',  name: '梨洲(梁辉)',   region: '南部山区', rain1h: 31.8, rain3h: 64.2, rain24h: 124.6 },
    { key: 'rn-dlt', name: '大岚(四明山)', region: '四明山区', rain1h: 26.8, rain3h: 58.2, rain24h: 118.4 },
    { key: 'rn-ln',  name: '梁弄(四明湖)', region: '四明山区', rain1h: 22.4, rain3h: 53.6, rain24h: 112.8 },
    { key: 'rn-sbh', name: '四明山镇',     region: '四明山区', rain1h: 20.5, rain3h: 49.4, rain24h: 104.2 },
    { key: 'rn-lb',  name: '陆埠',         region: '上姚江',   rain1h: 16.2, rain3h: 41.8, rain24h: 89.4 },
    { key: 'rn-cj',  name: '车厩库区',     region: '南部山区', rain1h: 15.8, rain3h: 39.2, rain24h: 82.4 },
    { key: 'rn-dy',  name: '大隐(双溪口)', region: '南部山区', rain1h: 14.5, rain3h: 36.0, rain24h: 76.2 },
    { key: 'rn-lj',  name: '兰江街道',     region: '上姚江',   rain1h: 14.2, rain3h: 36.6, rain24h: 74.0 },
    { key: 'rn-fs',  name: '凤山街道',     region: '上姚江',   rain1h: 13.4, rain3h: 34.8, rain24h: 71.2 },
    { key: 'rn-yy',  name: '余姚城区',     region: '上姚江',   rain1h: 12.8, rain3h: 33.4, rain24h: 68.5 },
    { key: 'rn-zt',  name: '丈亭',         region: '下姚江',   rain1h: 11.0, rain3h: 28.6, rain24h: 59.2 },
    { key: 'rn-fh',  name: '牟山湖(丰惠)', region: '西上河区', rain1h: 10.4, rain3h: 27.2, rain24h: 58.0 },
    { key: 'rn-hmd', name: '河姆渡',       region: '下姚江',   rain1h: 10.2, rain3h: 26.8, rain24h: 55.6 },
    { key: 'rn-mz',  name: '马渚',         region: '西上河区', rain1h: 9.6,  rain3h: 25.4, rain24h: 54.8 },
    { key: 'rn-sqs', name: '三七市',       region: '下姚江',   rain1h: 9.8,  rain3h: 24.5, rain24h: 52.4 },
    { key: 'rn-lx',  name: '朗霞',         region: '西上河区', rain1h: 8.2,  rain3h: 22.0, rain24h: 51.4 },
    { key: 'rn-sm',  name: '泗门',         region: '姚西北区', rain1h: 6.4,  rain3h: 18.2, rain24h: 42.6 },
    { key: 'rn-hjb', name: '黄家埠',       region: '姚西北区', rain1h: 5.6,  rain3h: 15.8, rain24h: 38.4, online: false },
    { key: 'rn-xce', name: '小曹娥',       region: '姚西北区', rain1h: 5.2,  rain3h: 14.6, rain24h: 36.8 },
    { key: 'rn-ls',  name: '临山',         region: '姚西北区', rain1h: 4.8,  rain3h: 13.4, rain24h: 34.2 },
  ]

  // 实测外江潮位与闸泵工况（与实时态势页一致）
  const TIDE_WORKS_SEED = {
    openGates: 10,
    totalGates: 13,
    runPumps: 6,
    totalPumps: 8,
    totalOutflow: 1208,
    tides: [
      { key: 'td-tjl', name: '陶家路', tideLevel: 1.56, innerLevel: 2.18, status: '可自排', window: '余 3.2h', color: 'cyan', online: true },
      { key: 'td-lhp', name: '临海浦', tideLevel: 1.48, innerLevel: 1.88, status: '可自排', window: '余 2.8h', color: 'cyan', online: true },
      { key: 'td-sjk', name: '三江口', tideLevel: 2.42, innerLevel: 1.94, status: '顶托', window: '2.5h后自排', color: 'orange', online: true },
      { key: 'td-zh', name: '镇海', tideLevel: 2.68, innerLevel: 1.94, status: '顶托', window: '3.0h后自排', color: 'orange', online: true },
      { key: 'td-fhj', name: '奉化江', tideLevel: 2.51, innerLevel: 2.01, status: '离线', window: '遥测中断', color: 'gray', online: false },
    ],
  }

  const DEVICE_HEALTH_SEED = {
    summary: [
      { key: 'river', label: '水位站', online: 11, total: 12, offline: 1 },
      { key: 'rain', label: '雨量站', online: 19, total: 20, offline: 1 },
      { key: 'flow', label: '流量站', online: 8, total: 9, offline: 1 },
      { key: 'tide', label: '潮位站', online: 4, total: 5, offline: 1 },
      { key: 'gate', label: '重点水闸', online: 12, total: 13, offline: 1 },
      { key: 'pump', label: '重点泵站', online: 7, total: 8, offline: 1 },
    ],
    offlineList: [
      { name: '临海浦闸上', kind: '水位站', since: '09:42', reason: '遥测中断' },
      { name: '上虞枢纽闸', kind: '水闸', since: '08:30', reason: 'PLC 离线' },
      { name: '牟山湖泵站', kind: '泵站', since: '09:20', reason: '终端离线' },
      { name: '奉化江', kind: '潮位站', since: '08:50', reason: '遥测中断' },
      { name: '北渡下游', kind: '流量站', since: '09:15', reason: 'ADCP 中断' },
      { name: '黄家埠', kind: '雨量站', since: '10:05', reason: '通信超时' },
    ],
  }

  const ADVICE_SEED = [
    {
      id: 'ADV-SEED-1',
      docNo: '防调建〔2026〕0810-01号',
      runName: '库河联合调度-20260810-003',
      flowStatus: '外部已下发调度令',
      externalOrderNo: 'CMD-2026-01',
      createdAt: '2026-08-10 18:40',
      href: FORECAST2_ORDERS,
    },
    {
      id: 'ADV-SEED-2',
      docNo: '防调建〔2026〕0810-02号',
      runName: '库河联合调度-20260810-004',
      flowStatus: '已呈报待下令',
      externalOrderNo: '',
      createdAt: '2026-08-10 19:15',
      href: FORECAST2_DECISION,
    },
  ]

  function cloneJson(v) {
    return JSON.parse(JSON.stringify(v))
  }
  function findModuleMeta(key) {
    return MODULE_CATALOG.find(m => m.key === key) || null
  }
  function pad(n) { return String(n).padStart(2, '0') }
  function formatDate(date) { return date.getFullYear() + '-' + pad(date.getMonth() + 1) + '-' + pad(date.getDate()) }
  function weekdayText(date) { return '周' + '日一二三四五六'.charAt(date.getDay()) }
  function greetingText(date) {
    const h = date.getHours()
    if (h < 6) return '凌晨好'
    if (h < 12) return '上午好'
    if (h < 14) return '中午好'
    if (h < 18) return '下午好'
    return '晚上好'
  }
  function lastPoint(points) {
    const pairs = points.split(' ')
    const last = pairs[pairs.length - 1].split(',')
    return { x: Number(last[0]), y: Number(last[1]) }
  }
  function siminghuHref() {
    try {
      const record = EngineeringArchive.load().find(item => item.type === 'reservoir' && item.name === '四明湖水库')
      if (record) return EngineeringArchive.detailUrl('reservoir', record.id)
    } catch (_) { /* ignore */ }
    return RESERVOIR_LIST
  }

  function readAdviceOrders() {
    try {
      const raw = JSON.parse(localStorage.getItem(ADVICE_KEY) || '[]')
      if (Array.isArray(raw) && raw.length) {
        return raw.map(x => ({
          id: x.id,
          docNo: x.docNo || '建议单',
          runName: x.runName || '—',
          flowStatus: x.flowStatus || '草稿',
          externalOrderNo: x.externalOrderNo || '',
          createdAt: x.createdAt || x.savedAt || '',
          href: x.externalOrderNo ? FORECAST2_ORDERS : FORECAST2_DECISION,
        }))
      }
    } catch (_) { /* ignore */ }
    return ADVICE_SEED.slice()
  }

  function readForecast2Tasks() {
    const items = []
    if (!S || typeof S.loadState !== 'function') return items
    const state = S.loadState()
    ;(state.tasks || []).filter(t => t && !t.simulated).forEach(task => {
      ;(task.runs || []).forEach(run => {
        let group = ''
        if (run.status === 'failed') group = 'failed'
        else if (run.status === 'running' || run.status === 'draft' || run.isStale) group = 'running'
        if (!group) return
        items.push({
          id: `${task.id}/${run.id}`,
          group,
          state: run.status,
          title: task.name || run.name,
          sub: `${run.name}${run.failReason ? ' · ' + run.failReason : ''}`,
          time: task.t0 ? String(task.t0).slice(5, 16) : '',
          href: S.navUrl(FORECAST2_DIAG, task.id, run.id),
          progress: run.status === 'running' ? (run.progress || 68) : 100,
          tag: run.status === 'draft' ? '待重算' : run.status === 'running' ? '计算中' : '异常',
        })
      })
    })
    return items
  }

  function readLatestSnapshot() {
    if (!S || typeof S.loadState !== 'function') return null
    const state = S.loadState()
    const picked = typeof S.latestDispatchScheme === 'function' ? S.latestDispatchScheme(state) : null
    const task = (picked && picked.task) || (state.tasks || []).find(t => t && !t.simulated) || (state.tasks || [])[0]
    const run = (picked && picked.run) || (task && task.runs && (task.runs.find(r => r.status === 'success') || task.runs[0]))
    if (!task || !run) return null
    try {
      return { task, run, bundle: S.buildSimulationBundle(task, run) }
    } catch (_) {
      return null
    }
  }

  function buildMetrics(snap, taskItems) {
    const b = snap && snap.bundle
    const resList = (b && b.reservoirs) || []
    const overRes = resList.filter(r => r.stats.riskStatus !== '正常')
    const overDesign = resList.filter(r => r.stats.riskStatus === '超设计')
    // 全量河道站超警/超保统计（与四预研判 100% 同源）
    const allRivers = (S && typeof S.getAllRiverStations === 'function' && b)
      ? S.getAllRiverStations(b)
      : ((b && b.riverStations) || [])
    let riverWarn = 0
    let riverEnsure = 0
    allRivers.forEach(st => {
      const mx = Number(st.maxLevel)
      if (st.warn != null && Number.isFinite(mx) && mx >= Number(st.warn)) riverWarn += 1
      if (st.ensure != null && Number.isFinite(mx) && mx >= Number(st.ensure)) riverEnsure += 1
    })

    const activeRuns = taskItems.filter(x => x.group === 'running' || x.group === 'failed').length
    const cityRain = (b && b.cityRainTotal) || (snap && snap.task && snap.task.rainTotalMm) || 128.4
    const devOnline = DEVICE_HEALTH_SEED.summary.reduce((s, x) => s + x.online, 0)
    const devTotal = DEVICE_HEALTH_SEED.summary.reduce((s, x) => s + x.total, 0)
    const onlinePct = devTotal > 0 ? ((devOnline / devTotal) * 100).toFixed(1) : '100.0'

    return [
      {
        key: 'rain24',
        label: '近24h面雨量',
        value: '68.4',
        unit: 'mm',
        delta: '实测 · 四明山区最大 118.4mm',
        tone: 'normal',
        icon: 'icon-rain',
        href: MONITORING_STATIONS,
      },
      {
        key: 'rainFc',
        label: '预报72h雨量',
        value: String(cityRain),
        unit: 'mm',
        delta: snap && snap.task ? `预报 · ${snap.task.eventName} ${snap.task.leadHours}h` : '预报 · 宁波气象',
        tone: cityRain >= 100 ? 'warning' : 'normal',
        icon: 'icon-cloud',
        mode: 'flood',
      },
      {
        key: 'overLimit',
        label: '预报超汛限水库',
        value: String(overRes.length),
        unit: '座',
        delta: `预报72h · 超设计 ${overDesign.length} 座`,
        tone: overDesign.length ? 'danger' : (overRes.length ? 'warning' : 'normal'),
        icon: 'icon-water',
        mode: 'flood',
      },
      {
        key: 'overWarn',
        label: '预报超警河道站',
        value: String(riverWarn),
        unit: '站',
        delta: `预报72h · 超保证 ${riverEnsure} 站`,
        tone: riverEnsure ? 'danger' : (riverWarn ? 'warning' : 'normal'),
        icon: 'icon-flow',
        mode: 'flood',
      },
      {
        key: 'gates',
        label: '外排闸泵工况',
        value: `${TIDE_WORKS_SEED.openGates}/${TIDE_WORKS_SEED.runPumps}`,
        unit: '闸/泵',
        delta: `实测 · 外排 ${TIDE_WORKS_SEED.totalOutflow} m³/s`,
        tone: 'normal',
        icon: 'icon-sliders',
        href: SITUATION,
      },
      {
        key: 'plans',
        label: '待跟进任务',
        value: String(activeRuns),
        unit: '项',
        delta: '计算中/待重算及异常',
        tone: activeRuns ? 'blue' : 'normal',
        icon: 'icon-clipboard',
        panel: 'todos',
      },
      {
        key: 'reportRate',
        label: '设备在线率',
        value: onlinePct,
        unit: '%',
        delta: `实测 · 离线 ${devTotal - devOnline} 处`,
        tone: devTotal - devOnline > 0 ? 'warning' : 'normal',
        icon: 'icon-progress',
        href: SITUATION,
      },
      {
        key: 'floodCapacity',
        label: '四明湖蓄水',
        value: '7210',
        unit: '万m³',
        delta: '实测 15.62m（超汛限）',
        tone: 'warning',
        icon: 'icon-gauge',
        href: siminghuHref(),
      },
      (() => {
        const resFlowSum = MEASURED_RESERVOIRS.reduce((s, r) => s + Number(r.outflow || 0), 0)
        const resVolDay = Math.round((resFlowSum * 86400) / 10000)
        const resVolHr = ((resFlowSum * 3600) / 10000).toFixed(1)
        const discharging = MEASURED_RESERVOIRS.filter(r => Number(r.outflow || 0) > 0).length
        const detailTip = MEASURED_RESERVOIRS.map(r => `${r.name} ${r.outflow} m³/s`).join(' · ')
        return {
          key: 'resOutflow',
          label: '一大三中水库下泄',
          value: String(resVolDay),
          unit: '万m³/日',
          delta: `实测 · 出库 ${resFlowSum} m³/s（${resVolHr}万m³/h）`,
          tip: `一大三中水库实时下泄（${discharging}/4库）：${detailTip}；合计 ${resFlowSum} m³/s，折合 ${resVolHr} 万m³/h、${resVolDay} 万m³/日`,
          tone: 'blue',
          icon: 'icon-water',
          href: SITUATION,
        }
      })(),
      (() => {
        const curFlow = Number(TIDE_WORKS_SEED.totalOutflow || 1208)
        let designTotal = 0
        try {
          const allArch = window.EngineeringArchive && typeof window.EngineeringArchive.load === 'function'
            ? window.EngineeringArchive.load()
            : []
          const keyPumpCodes = new Set(['BZ-YY-001', 'BZ-YY-002', 'BZ-YY-003', 'BZ-YY-004', 'BZ-YY-005', 'BZ-YY-006', 'BZ-YY-007', 'BZ-YY-008'])
          const gateDesign = allArch.filter(x => x.type === 'sluice').reduce((s, x) => s + Number(x.designFlow || 0), 0)
          const pumpDesign = allArch.filter(x => x.type === 'pump' && keyPumpCodes.has(x.code)).reduce((s, x) => s + Number(x.designFlow || 0), 0)
          designTotal = Math.round(gateDesign + pumpDesign)
        } catch (_) { /* ignore */ }
        if (!designTotal || designTotal < curFlow) designTotal = 3294
        const remainFlow = Math.max(0, designTotal - curFlow)
        const utilPct = designTotal > 0 ? Math.round((curFlow / designTotal) * 100) : 0
        return {
          key: 'drainCapacity',
          label: '闸泵外排与余量',
          value: String(curFlow),
          unit: 'm³/s',
          delta: `剩余 ${remainFlow} m³/s（已用 ${utilPct}%）`,
          tip: `重点闸泵实时外排 ${curFlow} m³/s / 设计总能力 ${designTotal} m³/s，剩余外排能力 ${remainFlow} m³/s（已启用 ${TIDE_WORKS_SEED.openGates}/${TIDE_WORKS_SEED.totalGates} 闸、${TIDE_WORKS_SEED.runPumps}/${TIDE_WORKS_SEED.totalPumps} 泵）`,
          tone: utilPct >= 80 ? 'warning' : 'normal',
          icon: 'icon-flow',
          href: SITUATION,
        }
      })(),
      (() => {
        const onlineTides = TIDE_WORKS_SEED.tides.filter(t => t.online !== false)
        const canDrain = onlineTides.filter(t => t.status === '可自排')
        const blocked = onlineTides.filter(t => t.status === '顶托')
        const nextText = blocked.length
          ? `下窗：${blocked.map(t => `${t.name}${t.window.replace('自排', '')}`).join(' · ')}`
          : '在线口门均处于自排窗'
        const allTip = TIDE_WORKS_SEED.tides.map(t => `${t.name}：${t.status}（${t.window}）`).join('；')
        return {
          key: 'tideNextWindow',
          label: '潮位站自排窗口',
          value: `${canDrain.length}/${onlineTides.length}`,
          unit: '可自排',
          delta: nextText,
          tip: `各潮位站自排窗口：${allTip}`,
          tone: canDrain.length === 0 ? 'danger' : (blocked.length > 0 ? 'warning' : 'normal'),
          icon: 'icon-sliders',
          href: SITUATION,
        }
      })(),
      (() => {
        const liveRiverOver = MEASURED_RIVER_STATIONS.filter(st => Number(st.level) >= Number(st.warn))
        const liveResOver = MEASURED_RESERVOIRS.filter(r => Number(r.level) > Number(r.limit))
        const riskTotal = liveRiverOver.length + liveResOver.length
        const tipParts = []
        if (liveRiverOver.length) tipParts.push(`超警河道：${liveRiverOver.map(s => `${s.name}(${s.level.toFixed(2)}m)`).join('、')}`)
        if (liveResOver.length) tipParts.push(`超汛限水库：${liveResOver.map(r => `${r.name}(${r.level.toFixed(2)}m)`).join('、')}`)
        return {
          key: 'liveWaterRisk',
          label: '实时水情风险',
          value: String(riskTotal),
          unit: '处超限',
          delta: `实测 · 河道超警 ${liveRiverOver.length} / 水库超限 ${liveResOver.length}`,
          tip: tipParts.length ? `实时水情超限明细：${tipParts.join('；')}` : '当前重点河道与骨干水库实测水位均正常',
          tone: riskTotal > 0 ? 'danger' : 'normal',
          icon: 'icon-activity',
          panel: 'monitor',
        }
      })(),
    ]
  }

  function buildMeasuredLists() {
    const rivers = MEASURED_RIVER_STATIONS.map(st => {
      const diff = st.level - st.warn
      const over = diff >= 0
      return {
        name: st.name,
        type: st.type,
        level: st.level.toFixed(2),
        state: over ? `超警 +${diff.toFixed(2)}m` : `距警 ${Math.abs(diff).toFixed(2)}m`,
        tone: over ? 'danger' : 'normal',
        points: st.points,
      }
    })
    const reservoirs = MEASURED_RESERVOIRS.map(r => {
      const diff = r.level - r.limit
      const over = diff > 0
      return {
        name: r.name,
        type: r.type,
        level: r.level.toFixed(2),
        state: over ? `超汛限 +${diff.toFixed(2)}m` : `距限 ${Math.abs(diff).toFixed(2)}m`,
        sub: `出库 ${r.outflow} m³/s`,
        tone: over ? 'danger' : 'normal',
        points: r.points,
      }
    })
    const rains = MEASURED_RAIN_STATIONS
      .map(r => {
        const online = r.online !== false
        let state = '正常'
        let tone = 'normal'
        if (!online) {
          state = '离线'
          tone = 'gray'
        } else if (r.rain24h >= 100) {
          state = '24h≥100mm'
          tone = 'danger'
        } else if (r.rain3h >= 50) {
          state = '3h≥50mm'
          tone = 'warning'
        } else if (r.rain1h >= 30) {
          state = '1h≥30mm'
          tone = 'blue'
        }
        return {
          key: r.key,
          name: r.name,
          region: r.region,
          rain1h: Number(r.rain1h || 0),
          rain3h: Number(r.rain3h || 0),
          rain24h: Number(r.rain24h || 0),
          online,
          state,
          tone,
        }
      })
      .sort((a, b) => Number(b.online) - Number(a.online) || b.rain24h - a.rain24h)
    return { rivers, reservoirs, rains }
  }

  function buildReservoirCards(snap) {
    const b = snap && snap.bundle
    const taskId = snap && snap.task ? snap.task.id : ''
    const runId = snap && snap.run ? snap.run.id : ''
    const list = (b && b.reservoirs) || []
    return list.map(r => {
      const floodLimit = Number(r.spec.floodLimit)
      const maxLevel = Number(r.stats.maxLevel)
      const diff = maxLevel - floodLimit
      const status = r.stats.riskStatus || (diff > 0 ? '超汛限' : '正常')
      const pct = Math.max(0, Math.min(100, Math.round((Number(r.stats.startCapacity || 0) / Math.max(1, Number(r.spec.totalCapacity || 1))) * 100)))
      return {
        key: r.spec.key,
        name: r.spec.name,
        startLevel: Number(r.stats.startLevel).toFixed(2),
        maxLevel: maxLevel.toFixed(2),
        floodLimit: floodLimit.toFixed(2),
        diffText: `${diff >= 0 ? '+' : ''}${diff.toFixed(2)}m`,
        diffOver: diff > 0,
        status,
        tagColor: status === '超设计' ? 'red' : (status === '超汛限' ? 'orange' : 'green'),
        storagePct: pct,
        href: (S && taskId && runId) ? S.navUrl(FORECAST2_DIAG, taskId, runId) : FORECAST2_DIAG,
      }
    })
  }

  function readDispatchPresets() {
    if (S && typeof S.getDispatchPresets === 'function') {
      try {
        return S.getDispatchPresets() || []
      } catch (_) { /* ignore */ }
    }
    return [
      { id: 'preset-std', name: '常规汛限控泄 + 标准候潮自排预案', desc: '适用于一般降雨过程，维持常规汛限控泄与候潮自排。' },
      { id: 'preset-typhoon-2', name: '台风Ⅱ级 · 预泄控泄 + 候潮抢排联合预案', desc: '提前预泄腾库并叠加候潮抢排，兼顾下游防洪安全。' },
    ]
  }

  function sanitizeView(raw) {
    if (!raw || !raw.id) return null
    const modules = Array.isArray(raw.modules)
      ? raw.modules
        .filter(m => m && m.key !== 'metrics' && findModuleMeta(m.key))
        .map(m => ({
          key: m.key,
          span: SPANS.indexOf(m.span) >= 0 ? m.span : findModuleMeta(m.key).defaultSpan,
        }))
      : []
    const dedup = []
    modules.forEach(m => {
      if (!dedup.some(x => x.key === m.key)) dedup.push(m)
    })
    const iconValid = VIEW_ICONS.some(i => i.value === raw.icon) ? raw.icon : 'icon-apps'
    const metricKeys = Array.isArray(raw.metricKeys) && raw.metricKeys.length
      ? raw.metricKeys.filter((k, idx) => raw.metricKeys.indexOf(k) === idx).slice(0, MAX_METRICS)
      : DEFAULT_METRIC_KEYS.slice()
    const quickKeys = Array.isArray(raw.quickKeys)
      ? raw.quickKeys.filter((k, idx) => typeof k === 'string' && raw.quickKeys.indexOf(k) === idx)
      : undefined
    const out = {
      id: String(raw.id),
      name: String(raw.name || '自定义视图').trim() || '自定义视图',
      icon: iconValid,
      scene: raw.scene || 'custom',
      desc: String(raw.desc || ''),
      builtin: Boolean(raw.builtin),
      metricKeys,
      modules: dedup,
    }
    if (quickKeys) out.quickKeys = quickKeys
    return out
  }

  function loadViews() {
    const builtins = cloneJson(BUILTIN_VIEWS)
    try {
      const saved = JSON.parse(localStorage.getItem(VIEWS_KEY) || 'null')
      if (!Array.isArray(saved) || !saved.length) return builtins
      const list = saved.map(sanitizeView).filter(Boolean)
      if (!list.length) return builtins
      builtins.forEach((b, idx) => {
        if (!list.some(v => v.id === b.id)) list.splice(idx, 0, b)
      })
      return list
    } catch (_) {
      return builtins
    }
  }

  function loadDefaultViewId(views) {
    try {
      const saved = localStorage.getItem(DEFAULT_VIEW_KEY)
      if (saved && views.some(v => v.id === saved)) return saved
    } catch (_) { /* ignore */ }
    return 'view-daily'
  }

  function persistViews(views, defaultViewId) {
    try {
      localStorage.setItem(VIEWS_KEY, JSON.stringify(views))
      if (defaultViewId) localStorage.setItem(DEFAULT_VIEW_KEY, defaultViewId)
    } catch (_) { /* ignore */ }
  }

  function readWarningRecords() {
    if (FW && typeof FW.read === 'function') {
      try { return FW.read() || [] } catch (_) { /* ignore */ }
    }
    return []
  }

  function buildMessages(warnings) {
    const dynamicAlerts = (warnings || [])
      .filter(w => w && w.active && /台风预警|暴雨预警|洪水预警/.test(w.category || ''))
      .map(w => ({
        id: 'fw-' + w.id,
        type: '预警',
        title: `${w.typhoonName ? w.typhoonName + ' · ' : ''}${w.category}（${w.level}）生效中`,
        time: String(w.startTime || '').slice(5, 16) || '10:30',
        href: WARNING_RELEASE,
      }))
    return dynamicAlerts.concat(MESSAGE_SEED.slice())
  }

  function readSharedEvents() {
    if (FT && typeof FT.read === 'function') return FT.read()
    return S && S.getFloodEvents ? S.getFloodEvents() : []
  }

  // 进入策略：URL 参数 > 用户设置的默认视图（严格始终打开默认视图）
  function resolveInitialViewId(views, defaultViewId) {
    const qs = new URLSearchParams(window.location.search)
    const urlView = qs.get('view')
    if (urlView && views.some(v => v.id === urlView)) return urlView
    const urlMode = qs.get('mode')
    if (urlMode === 'daily') return 'view-daily'
    if (urlMode === 'flood') return 'view-flood'
    if (defaultViewId && views.some(v => v.id === defaultViewId)) return defaultViewId
    return 'view-daily'
  }

  const WorkplacePage = {
    name: 'WorkplacePage',
    components: {
      Forecast2FloodWatch: window.Forecast2FloodWatch,
    },
    data() {
      const now = new Date()
      const user = (window.AdminAuth && window.AdminAuth.getUserInfo && AdminAuth.getUserInfo()) || {}
      const qs = new URLSearchParams(window.location.search)
      const events = readSharedEvents()
      const dispatchItems = readForecast2Tasks()
      const snap = readLatestSnapshot()
      const metrics = buildMetrics(snap, dispatchItems)
      const views = loadViews()
      const defaultViewId = loadDefaultViewId(views)
      const activeViewId = resolveInitialViewId(views, defaultViewId)
      const measured = buildMeasuredLists()
      const warningRecords = readWarningRecords()
      const authorizedQuickEntries = buildAuthorizedMenuEntries()
      return {
        views,
        defaultViewId,
        activeViewId,
        floodEventId: qs.get('event') || (events[0] ? events[0].id : ''),
        user,
        greeting: greetingText(now),
        today: formatDate(now),
        weekday: weekdayText(now),
        duty: DUTY,
        metrics,
        metricsMeta: METRICS_META,
        warningRecords,
        monitorTab: 'river', // river | reservoir | rain
        measuredRivers: measured.rivers,
        measuredReservoirs: measured.reservoirs,
        measuredRains: measured.rains,
        reservoirCards: buildReservoirCards(snap),
        tideWorks: TIDE_WORKS_SEED,
        deviceHealth: DEVICE_HEALTH_SEED,
        dispatchPresets: readDispatchPresets(),
        adviceOrders: readAdviceOrders(),
        messages: buildMessages(warningRecords),
        messageRead: {},
        messageType: 'all',
        knowledge: KNOWLEDGE,
        authorizedQuickEntries,
        quickConfigVisible: false,
        quickConfigKeyword: '',
        draftQuickKeys: [],
        typhoons: events,
        typhoonTab: 'all',
        typhoonTypeOptions: TYPHOON_TYPE_OPTIONS,
        typhoonIntervalOptions: TYPHOON_INTERVAL_OPTIONS,
        typhoonVisible: false,
        typhoonEditor: { id: '', name: '', code: '', type: 'rainstorm', startTime: '', endTime: '', autoForecast: false, intervalHours: 6 },
        dispatchItems,
        activeTodo: (dispatchItems.find(x => x.group === 'running') ? 'running' : 'failed'),
        flashKey: '',
        viewModalVisible: false,
        viewModalMode: 'create',
        viewForm: {
          id: '',
          name: '',
          icon: 'icon-dashboard',
          desc: '',
          templateKey: 'monitor',
          setAsDefault: false,
        },
        viewTemplates: VIEW_TEMPLATES,
        viewIcons: VIEW_ICONS,
        configVisible: false,
        configTab: 'layout',
        draftModules: [],
        draftMetricKeys: [],
        dragIndex: -1,
        dragOverIndex: -1,
        spanOptions: SPAN_OPTIONS,
        moduleCategories: MODULE_CATEGORIES,
        moduleCatalog: MODULE_CATALOG,
      }
    },
    computed: {
      activeView() {
        return this.views.find(v => v.id === this.activeViewId) || this.views[0]
      },
      isActiveDefault() {
        return Boolean(this.activeView && this.activeView.id === this.defaultViewId)
      },
      isActiveLocked() {
        return Boolean(this.activeView && (this.activeView.builtin || this.activeView.id === this.defaultViewId))
      },
      isFloodScene() {
        return Boolean(this.activeView && this.activeView.scene === 'flood')
      },
      activeModules() {
        const view = this.activeView
        if (!view || !Array.isArray(view.modules)) return []
        return view.modules
          .map(m => {
            const meta = findModuleMeta(m.key)
            if (!meta) return null
            return Object.assign({}, meta, { span: m.span })
          })
          .filter(Boolean)
      },
      activeFloodEvents() {
        return (this.typhoons || []).filter(e => !e.endTime)
      },
      hasFloodAlertDot() {
        return this.activeFloodEvents.some(e => e.autoForecast)
          || this.metrics.some(m => (m.key === 'overLimit' || m.key === 'overWarn') && Number(m.value) > 0)
      },
      heroStats() {
        const formatShortDateTime = (text) => {
          const s = String(text || '').trim().replace('T', ' ')
          const m = s.match(/^\d{4}-(\d{2}-\d{2}\s+\d{2}:\d{2})/)
          if (m) return m[1]
          return s ? s.slice(5, 16) : ''
        }
        const byStartDesc = (a, b) => String((b && b.startTime) || '').localeCompare(String((a && a.startTime) || ''))
        const list = this.warningRecords || []

        // 1. 天气气象预警：不统计项数，直接展示预警类型、等级与时间
        const activeWeather = list
          .filter(item => item && item.active && /台风预警|暴雨预警|洪水预警/.test(item.category || ''))
          .sort(byStartDesc)
        const topWeather = activeWeather[0] || null
        const weatherTone = topWeather && /红|橙/.test(topWeather.level || '')
          ? 'danger'
          : (topWeather ? 'warning' : 'normal')
        const weatherTitle = topWeather
          ? `${String(topWeather.category || '').replace(/预警$/, '')}${topWeather.level || '预警'}`
          : '暂无预警'
        const weatherSub = topWeather
          ? [formatShortDateTime(topWeather.startTime), topWeather.typhoonName || topWeather.publisher].filter(Boolean).join(' · ')
          : '当前无生效气象预警'

        // 2. 预警发布信息：严格对齐「预警发布」页签字段，仅展示开启中（active=true）的最新一条
        const activeReleases = list.filter(item => item && item.active).sort(byStartDesc)
        const latestRelease = activeReleases[0] || null
        let releaseLabel = '预警发布'
        let releaseTitle = '暂无开启预警'
        let releaseTone = 'normal'
        let releaseSub = '当前无生效中的预警发布'
        if (latestRelease) {
          releaseLabel = '预警发布（生效中）'
          if (latestRelease.category === '应急响应') {
            releaseTitle = latestRelease.level || '应急响应'
            releaseTone = /I级|Ⅱ|II级|紧急/.test(latestRelease.level || '') ? 'danger' : 'warning'
          } else {
            releaseTitle = `${latestRelease.category || ''} · ${latestRelease.level || ''}`
            releaseTone = /红|橙/.test(latestRelease.level || '') ? 'danger' : 'warning'
          }
          releaseSub = [latestRelease.publisher, formatShortDateTime(latestRelease.startTime)].filter(Boolean).join(' · ')
        }

        // 3 & 4. 预警消息与告警消息数量分开展示（去除重复“共 N 条”计数）
        const warnList = (this.messages || []).filter(msg => msg.type === '预警')
        const alarmList = (this.messages || []).filter(msg => msg.type === '告警')
        const unreadWarnCount = warnList.filter(msg => !this.messageRead[msg.id]).length
        const unreadAlarmCount = alarmList.filter(msg => !this.messageRead[msg.id]).length

        return [
          {
            key: 'weatherWarn',
            label: '天气气象预警',
            isText: true,
            value: weatherTitle,
            unit: '',
            sub: weatherSub,
            tone: weatherTone,
            href: WARNING_RELEASE,
          },
          {
            key: 'warningRelease',
            label: releaseLabel,
            isText: true,
            value: releaseTitle,
            unit: '',
            sub: releaseSub,
            tone: releaseTone,
            href: WARNING_RELEASE,
          },
          {
            key: 'warnMessages',
            label: '预警消息',
            value: String(unreadWarnCount),
            unit: '条未读',
            sub: '',
            tone: unreadWarnCount ? 'warning' : 'normal',
            target: 'messages',
            msgType: '预警',
          },
          {
            key: 'alarmMessages',
            label: '告警消息',
            value: String(unreadAlarmCount),
            unit: '条未读',
            sub: '',
            tone: unreadAlarmCount ? 'danger' : 'normal',
            target: 'messages',
            msgType: '告警',
          },
        ]
      },
      importantMetrics() {
        const keys = (this.activeView && Array.isArray(this.activeView.metricKeys) && this.activeView.metricKeys.length)
          ? this.activeView.metricKeys
          : DEFAULT_METRIC_KEYS
        return keys.map(key => this.metrics.find(item => item.key === key)).filter(Boolean)
      },
      activeMeasuredList() {
        return this.monitorTab === 'reservoir' ? this.measuredReservoirs : this.measuredRivers
      },
      measuredRainStats() {
        const list = this.measuredRains || []
        const online = list.filter(r => r.online)
        const maxItem = online.reduce((best, r) => (!best || r.rain24h > best.rain24h ? r : best), null)
        const avg24h = online.length
          ? (online.reduce((s, r) => s + r.rain24h, 0) / online.length).toFixed(1)
          : '0.0'
        const overCnt = online.filter(r => r.rain24h >= 100 || r.rain3h >= 50 || r.rain1h >= 30).length
        const offlineCnt = list.length - online.length
        return {
          maxName: maxItem ? maxItem.name : '—',
          max24h: maxItem ? maxItem.rain24h.toFixed(1) : '0.0',
          avg24h,
          overCnt,
          offlineCnt,
        }
      },
      quickLinks() {
        const authList = this.authorizedQuickEntries || []
        const authMap = new Map(authList.map(item => [item.key, item]))
        const v = this.activeView
        const keys = (v && Array.isArray(v.quickKeys) && v.quickKeys.length)
          ? v.quickKeys
          : DEFAULT_QUICK_KEYS.filter(k => authMap.has(k))
        const resolved = keys.map(k => authMap.get(k)).filter(Boolean)
        return resolved.length ? resolved : authList.slice(0, 7)
      },
      quickConfigGroups() {
        const kw = String(this.quickConfigKeyword || '').trim().toLowerCase()
        const selectedSet = new Set(this.draftQuickKeys || [])
        const groups = []
        const groupMap = new Map()
        ;(this.authorizedQuickEntries || []).forEach((item) => {
          if (kw && !item.name.toLowerCase().includes(kw) && !item.groupName.toLowerCase().includes(kw)) return
          if (!groupMap.has(item.groupName)) {
            const grp = { groupName: item.groupName, items: [] }
            groupMap.set(item.groupName, grp)
            groups.push(grp)
          }
          groupMap.get(item.groupName).items.push({
            ...item,
            selected: selectedSet.has(item.key),
          })
        })
        return groups
      },
      quickSelectedRows() {
        const authMap = new Map((this.authorizedQuickEntries || []).map(item => [item.key, item]))
        return (this.draftQuickKeys || []).map(k => authMap.get(k)).filter(Boolean)
      },
      orderStats() {
        const issued = this.adviceOrders.filter(x => x.flowStatus === '外部已下发调度令').length
        const pending = this.adviceOrders.filter(x => x.flowStatus === '已呈报待下令').length
        const draft = this.adviceOrders.length - issued - pending
        return { issued, pending, draft }
      },
      hasMetricsInDraft() {
        return this.draftModules.some(m => m.key === 'metrics')
      },
      metricConfigRows() {
        const selected = this.draftMetricKeys.map(key => this.metrics.find(item => item.key === key)).filter(Boolean)
        const rest = this.metrics.filter(item => this.draftMetricKeys.indexOf(item.key) < 0)
        return selected.concat(rest).map(item => ({
          key: item.key,
          label: item.label,
          selected: this.draftMetricKeys.indexOf(item.key) >= 0,
        }))
      },
      configRows() {
        return this.draftModules.map((item, index) => {
          const meta = findModuleMeta(item.key) || {}
          return {
            key: item.key,
            span: item.span,
            index,
            title: meta.title || item.key,
            icon: meta.icon || 'icon-apps',
          }
        })
      },
      catalogGroups() {
        return this.moduleCategories.map(cat => ({
          key: cat.key,
          label: cat.label,
          items: this.moduleCatalog
            .filter(m => m.category === cat.key)
            .map(m => Object.assign({}, m, { added: this.draftModules.some(d => d.key === m.key) })),
        }))
      },
      deviceTotals() {
        const total = this.deviceHealth.summary.reduce((s, x) => s + x.total, 0)
        const online = this.deviceHealth.summary.reduce((s, x) => s + x.online, 0)
        const offline = total - online
        return { total, online, offline, pct: total > 0 ? ((online / total) * 100).toFixed(1) : '100.0' }
      },
      todoGroups() {
        return TODO_GROUPS.map(group => Object.assign({}, group, {
          items: this.dispatchItems.filter(item => item.group === group.key),
        }))
      },
      activeGroup() {
        return this.todoGroups.find(group => group.key === this.activeTodo) || this.todoGroups[0]
      },
      todoTotal() {
        return this.dispatchItems.length
      },
      failedCount() {
        return this.dispatchItems.filter(item => item.group === 'failed').length
      },
      unreadCount() {
        return this.messages.filter(msg => !this.messageRead[msg.id]).length
      },
      messageTabs() {
        const count = key => this.messages.filter(msg => !this.messageRead[msg.id] && (key === 'all' || msg.type === key)).length
        const types = ['all'].concat(this.messages.map(msg => msg.type).filter((t, i, l) => l.indexOf(t) === i))
        return types.map(type => ({ key: type, label: type === 'all' ? '全部' : type, unread: count(type) }))
      },
      filteredMessages() {
        return this.messages.filter(msg => this.messageType === 'all' || msg.type === this.messageType)
      },
      projectStats() {
        let records = []
        try { records = EngineeringArchive.load() || [] } catch (_) { records = [] }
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
          count: this.typhoons.filter(item => tab.key === 'all' || Boolean(item.endTime) === (tab.key === 'ended')).length,
        }))
      },
      filteredTyphoons() {
        return this.typhoons.filter(item => this.typhoonTab === 'all' || Boolean(item.endTime) === (this.typhoonTab === 'ended'))
      },
      dutyRows() {
        return [
          { label: '值班日期', value: this.today + ' ' + this.weekday },
          { label: '带班领导', value: this.duty.leader },
          { label: '值班员', value: this.duty.operator },
          { label: '值班电话', value: this.duty.phone },
          { label: '交接状态', value: this.duty.handover },
        ]
      },
    },
    created() {
      this.panelEls = {}
    },
    mounted() {
      if (this.$root && 'showFooter' in this.$root) this.$root.showFooter = false
      persistViews(this.views, this.defaultViewId)
      this._onSyncExternal = () => {
        this.refreshData()
      }
      this._onVisibilitySync = () => {
        if (!document.hidden) this.refreshData()
      }
      window.addEventListener('storage', this._onSyncExternal)
      window.addEventListener('focus', this._onSyncExternal)
      document.addEventListener('visibilitychange', this._onVisibilitySync)
    },
    beforeUnmount() {
      if (this._onSyncExternal) {
        window.removeEventListener('storage', this._onSyncExternal)
        window.removeEventListener('focus', this._onSyncExternal)
      }
      if (this._onVisibilitySync) {
        document.removeEventListener('visibilitychange', this._onVisibilitySync)
      }
    },
    methods: {
      lastPoint,
      refreshData() {
        const snap = readLatestSnapshot()
        this.typhoons = readSharedEvents()
        this.warningRecords = readWarningRecords()
        this.messages = buildMessages(this.warningRecords)
        this.dispatchItems = readForecast2Tasks()
        this.metrics = buildMetrics(snap, this.dispatchItems)
        this.reservoirCards = buildReservoirCards(snap)
        this.dispatchPresets = readDispatchPresets()
        this.adviceOrders = readAdviceOrders()
        this.authorizedQuickEntries = buildAuthorizedMenuEntries()
      },
      onHeroStatClick(stat) {
        if (!stat) return
        if (stat.href) {
          this.go(stat.href)
          return
        }
        if (stat.target) this.focusPanel(stat.target, stat.group, stat.msgType)
      },
      selectView(viewId, eventId) {
        if (eventId) this.floodEventId = eventId
        const hit = this.views.find(v => v.id === viewId)
        if (!hit) return
        this.activeViewId = hit.id
        this.refreshData()
      },
      setDefaultView(viewId) {
        const hit = this.views.find(v => v.id === viewId)
        if (!hit) return
        this.defaultViewId = hit.id
        persistViews(this.views, this.defaultViewId)
        window.ArcoVue.Message.success(`已将「${hit.name}」设为默认进入视图`)
      },
      switchDutyMode(mode, eventId) {
        this.selectView(mode === 'flood' ? 'view-flood' : 'view-daily', eventId)
      },
      onFloodEventsUpdated(list) {
        this.typhoons = Array.isArray(list) ? list : readSharedEvents()
      },
      spanLabel(span) {
        const hit = SPAN_OPTIONS.find(o => o.value === span)
        return hit ? hit.label : `${span}/12`
      },
      tight(text) {
        return String(text || '').replace(/(\d)\s+([A-Za-z%\u4e00-\u9fa5³]+)/g, '$1\u00a0$2')
      },
      setPanelRef(el, key) {
        this.panelEls[key] = el || null
      },
      go(href) {
        if (href) window.location.href = href
      },
      onMetricClick(item) {
        if (item.mode) {
          this.switchDutyMode(item.mode)
          return
        }
        if (item.panel) this.focusPanel(item.panel)
      },
      onMessageClick(msg) {
        this.messageRead[msg.id] = true
        if (msg.mode) this.switchDutyMode(msg.mode)
        else if (msg.href) this.go(msg.href)
      },
      focusPanel(key, group, msgType) {
        const meta = findModuleMeta(key)
        const exists = this.activeView && this.activeView.modules.some(m => m.key === key)
        if (!exists) {
          window.ArcoVue.Message.info(`当前视图未配置「${meta ? meta.title : key}」，可在「配置模块」中添加`)
          return
        }
        if (group) this.activeTodo = group
        if (key === 'messages') this.messageType = msgType || 'all'
        this.$nextTick(() => {
          const el = this.panelEls[key]
          if (!el) return
          el.scrollIntoView({ behavior: 'smooth', block: 'start' })
          this.flashKey = key
          window.setTimeout(() => { if (this.flashKey === key) this.flashKey = '' }, 1400)
        })
      },
      markAllRead() {
        this.messages.forEach(msg => { this.messageRead[msg.id] = true })
      },
      openCreateView(templateKey) {
        this.viewModalMode = 'create'
        this.viewForm = {
          id: '',
          name: '',
          icon: 'icon-dashboard',
          desc: '',
          templateKey: templateKey || 'monitor',
          setAsDefault: false,
        }
        this.viewModalVisible = true
      },
      openEditView() {
        const v = this.activeView
        if (!v) return
        this.viewModalMode = 'edit'
        this.viewForm = {
          id: v.id,
          name: v.name,
          icon: v.icon,
          desc: v.desc || '',
          templateKey: 'blank',
          setAsDefault: v.id === this.defaultViewId,
        }
        this.viewModalVisible = true
      },
      duplicateActiveView() {
        const v = this.activeView
        if (!v) return
        const copy = {
          id: 'view-' + Date.now().toString(36),
          name: `${v.name} 副本`,
          icon: v.icon,
          scene: v.scene === 'flood' ? 'flood' : 'custom',
          desc: v.desc || '',
          builtin: false,
          metricKeys: (v.metricKeys || DEFAULT_METRIC_KEYS).slice(),
          modules: cloneJson(v.modules || []),
        }
        this.views.push(copy)
        this.activeViewId = copy.id
        persistViews(this.views, this.defaultViewId)
        window.ArcoVue.Message.success(`已复制「${copy.name}」`)
      },
      saveViewModal() {
        const name = String(this.viewForm.name || '').trim()
        if (!name) {
          window.ArcoVue.Message.warning('请填写视图名称')
          return
        }
        if (this.viewModalMode === 'edit') {
          const hit = this.views.find(v => v.id === this.viewForm.id)
          if (hit) {
            hit.name = name
            hit.icon = this.viewForm.icon || 'icon-apps'
            hit.desc = String(this.viewForm.desc || '').trim()
            if (this.viewForm.setAsDefault) this.defaultViewId = hit.id
            persistViews(this.views, this.defaultViewId)
            window.ArcoVue.Message.success('视图已更新')
          }
          this.viewModalVisible = false
          return
        }
        const tpl = VIEW_TEMPLATES.find(t => t.key === this.viewForm.templateKey) || VIEW_TEMPLATES[0]
        const cur = this.activeView
        const modules = tpl.key === 'clone'
          ? cloneJson((cur && cur.modules) || [])
          : cloneJson(tpl.modules || [])
        const metricKeys = tpl.key === 'clone'
          ? ((cur && cur.metricKeys) || DEFAULT_METRIC_KEYS).slice()
          : (tpl.metricKeys || DEFAULT_METRIC_KEYS).slice()
        const newView = {
          id: 'view-' + Date.now().toString(36),
          name,
          icon: this.viewForm.icon || tpl.icon || 'icon-apps',
          scene: tpl.key === 'clone' ? ((cur && cur.scene) || 'custom') : (tpl.scene || 'custom'),
          desc: String(this.viewForm.desc || tpl.desc || '').trim(),
          builtin: false,
          metricKeys,
          modules,
        }
        this.views.push(newView)
        this.activeViewId = newView.id
        if (this.viewForm.setAsDefault) this.defaultViewId = newView.id
        persistViews(this.views, this.defaultViewId)
        this.viewModalVisible = false
        window.ArcoVue.Message.success(`已创建视图「${name}」`)
      },
      deleteActiveView() {
        const v = this.activeView
        if (!v) return
        if (v.builtin) {
          window.ArcoVue.Message.warning('系统预置视图不可删除')
          return
        }
        if (v.id === this.defaultViewId) {
          window.ArcoVue.Message.warning('当前为默认进入视图，请先将其他视图设为默认')
          return
        }
        const idx = this.views.findIndex(x => x.id === v.id)
        if (idx < 0) return
        this.views.splice(idx, 1)
        this.activeViewId = (this.views[Math.max(0, idx - 1)] || this.views[0]).id
        persistViews(this.views, this.defaultViewId)
        window.ArcoVue.Message.success(`已删除视图「${v.name}」`)
      },
      openConfig(initialTab) {
        const v = this.activeView
        if (!v) return
        this.draftModules = cloneJson(v.modules || [])
        this.draftMetricKeys = (v.metricKeys || DEFAULT_METRIC_KEYS).slice()
        this.configTab = initialTab || (this.draftModules.length ? 'layout' : 'catalog')
        this.resetDrag()
        this.configVisible = true
      },
      addModuleToDraft(key) {
        const meta = findModuleMeta(key)
        if (!meta || this.draftModules.some(m => m.key === key)) return
        this.draftModules.push({ key: meta.key, span: meta.defaultSpan })
        window.ArcoVue.Message.success(`已加入「${meta.title}」`)
      },
      removeModuleFromDraft(key) {
        this.draftModules = this.draftModules.filter(m => m.key !== key)
      },
      setDraftSpan(index, span) {
        const target = this.draftModules[index]
        if (target) target.span = span
      },
      moveDraft(index, step) {
        const target = index + step
        if (target < 0 || target >= this.draftModules.length) return
        const list = this.draftModules.slice()
        const moved = list.splice(index, 1)[0]
        list.splice(target, 0, moved)
        this.draftModules = list
      },
      onDragStart(index, event) {
        this.dragIndex = index
        if (event.dataTransfer) {
          event.dataTransfer.effectAllowed = 'move'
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
      onDragEnd() { this.resetDrag() },
      resetDrag() { this.dragIndex = -1; this.dragOverIndex = -1 },
      saveConfig() {
        const v = this.activeView
        if (!v) return
        v.modules = cloneJson(this.draftModules)
        v.metricKeys = this.draftMetricKeys.slice(0, MAX_METRICS)
        persistViews(this.views, this.defaultViewId)
        this.configVisible = false
        window.ArcoVue.Message.success(`「${v.name}」配置已保存`)
      },
      resetConfig() {
        const v = this.activeView
        if (!v) return
        const builtin = BUILTIN_VIEWS.find(b => b.id === v.id)
        if (builtin) {
          this.draftModules = cloneJson(builtin.modules)
          this.draftMetricKeys = builtin.metricKeys.slice()
        } else {
          this.draftModules = []
          this.draftMetricKeys = DEFAULT_METRIC_KEYS.slice()
        }
      },
      toggleMetric(key, checked) {
        const list = this.draftMetricKeys.slice()
        const at = list.indexOf(key)
        if (checked && at < 0 && list.length < MAX_METRICS) list.push(key)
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
      openQuickConfig() {
        this.authorizedQuickEntries = buildAuthorizedMenuEntries()
        const authSet = new Set(this.authorizedQuickEntries.map(x => x.key))
        const v = this.activeView
        const cur = (v && Array.isArray(v.quickKeys) && v.quickKeys.length)
          ? v.quickKeys.filter(k => authSet.has(k))
          : DEFAULT_QUICK_KEYS.filter(k => authSet.has(k))
        this.draftQuickKeys = cur.length ? cur : this.authorizedQuickEntries.slice(0, 7).map(x => x.key)
        this.quickConfigKeyword = ''
        this.quickConfigVisible = true
      },
      toggleQuickKey(key, checked) {
        const list = this.draftQuickKeys.slice()
        const at = list.indexOf(key)
        if (checked && at < 0) list.push(key)
        else if (!checked && at >= 0 && list.length > 1) list.splice(at, 1)
        this.draftQuickKeys = list
      },
      moveQuickKey(key, step) {
        const list = this.draftQuickKeys.slice()
        const at = list.indexOf(key)
        const target = at + step
        if (at < 0 || target < 0 || target >= list.length) return
        list.splice(at, 1)
        list.splice(target, 0, key)
        this.draftQuickKeys = list
      },
      resetQuickConfig() {
        const authSet = new Set((this.authorizedQuickEntries || []).map(x => x.key))
        const defaults = DEFAULT_QUICK_KEYS.filter(k => authSet.has(k))
        this.draftQuickKeys = defaults.length ? defaults : (this.authorizedQuickEntries || []).slice(0, 7).map(x => x.key)
      },
      saveQuickConfig() {
        const v = this.activeView
        if (!v) return
        v.quickKeys = this.draftQuickKeys.slice()
        persistViews(this.views, this.defaultViewId)
        this.quickConfigVisible = false
        window.ArcoVue.Message.success(`「${v.name}」快捷入口已保存`)
      },
      typhoonTypeLabel(type) {
        return (FT && FT.eventTypeLabel) ? FT.eventTypeLabel(type) : (type === 'typhoon' ? '台风' : '暴雨')
      },
      typhoonTaskCount(item) {
        if (!item) return 0
        if (S && typeof S.loadState === 'function') {
          try {
            const st = S.loadState()
            const cnt = (st && st.tasks || []).filter(t => t && !t.simulated && (t.eventId === item.id || t.eventName === item.name)).length
            if (cnt > 0) return cnt
          } catch (_) { /* ignore */ }
        }
        if (FF && typeof FF.countForTyphoon === 'function') return (FF.countForTyphoon(item.id) || {}).total || 0
        return 0
      },
      openTyphoonCreate() {
        this.typhoonEditor = { id: '', name: '', code: '', type: 'rainstorm', startTime: '', endTime: '', autoForecast: false, intervalHours: 6 }
        this.typhoonVisible = true
      },
      openTyphoonEdit(item) {
        this.typhoonEditor = {
          id: item.id,
          name: item.name,
          code: item.code,
          type: item.type === 'typhoon' ? 'typhoon' : 'rainstorm',
          startTime: item.startTime || '',
          endTime: item.endTime || '',
          autoForecast: Boolean(item.autoForecast),
          intervalHours: item.intervalHours || 6,
        }
        this.typhoonVisible = true
      },
      saveTyphoon() {
        const e = this.typhoonEditor
        const name = String(e.name || '').trim()
        const code = String(e.code || '').trim()
        if (!name) {
          window.ArcoVue.Message.warning('请填写场次名称')
          return
        }
        if (!code) {
          window.ArcoVue.Message.warning('请填写场次编号')
          return
        }
        if (!e.startTime) {
          window.ArcoVue.Message.warning('请选择开始时间')
          return
        }
        if (e.endTime && e.endTime < e.startTime) {
          window.ArcoVue.Message.warning('结束时间不能早于开始时间')
          return
        }
        const existing = e.id ? this.typhoons.find(x => x.id === e.id) : null
        const rec = {
          id: e.id || ('ty-' + Date.now()),
          name,
          code,
          type: e.type === 'typhoon' ? 'typhoon' : 'rainstorm',
          startTime: e.startTime,
          endTime: e.endTime || '',
          completion: existing ? (existing.completion || '--') : '--',
          autoForecast: Boolean(e.autoForecast),
          intervalHours: e.autoForecast ? (Number(e.intervalHours) || 6) : null,
        }
        const isCreate = !e.id
        const idx = this.typhoons.findIndex(x => x.id === rec.id)
        if (idx >= 0) this.typhoons.splice(idx, 1, rec)
        else {
          this.typhoons.unshift(rec)
          this.typhoonTab = 'all'
        }
        if (FT && FT.write) FT.write(this.typhoons)
        const generated = (rec.autoForecast && FF && typeof FF.generateForTyphoon === 'function')
          ? FF.generateForTyphoon(rec)
          : 0
        this.typhoonVisible = false
        window.ArcoVue.Message.success(
          (isCreate ? '场次已新增' : '场次已保存') +
          (generated ? '，已自动生成 ' + generated + ' 个预报任务，待审批' : '')
        )
      },
      removeTyphoon(item) {
        this.typhoons = this.typhoons.filter(row => row.id !== item.id)
        if (FT && FT.write) FT.write(this.typhoons)
        window.ArcoVue.Message.success('场次已删除')
      },
    },
    template: `
<div class="workplace">
  <!-- 顶部值守概览条 -->
  <section class="wp-hero" :class="{ 'is-flood': isFloodScene }" aria-label="值守概览">
    <div class="wp-hero-main">
      <div class="wp-hero-title-row">
        <h2 class="wp-hero-title">{{ greeting }}，{{ user.name || '值班员' }}</h2>
        <a-tag v-if="isFloodScene" color="red" size="small">防洪值守</a-tag>
        <a-tag v-else color="arcoblue" size="small">{{ activeView?.name }}</a-tag>
      </div>
      <p class="wp-hero-sub">
        <span><icon-calendar class="wp-hero-icon" />{{ today }} {{ weekday }}</span>
        <span class="wp-hero-sep" aria-hidden="true"></span>
        <span><icon-user class="wp-hero-icon" />值班 {{ duty.operator }}</span>
        <span class="wp-hero-sep" aria-hidden="true"></span>
        <span><icon-user-group class="wp-hero-icon" />带班 {{ duty.leader }}</span>
        <template v-if="activeFloodEvents.length">
          <span class="wp-hero-sep" aria-hidden="true"></span>
          <span>当前场次：<strong>{{ activeFloodEvents.map(x => x.name).slice(0, 2).join('、') }}</strong></span>
        </template>
      </p>
    </div>

    <div class="wp-hero-stats">
      <button v-for="stat in heroStats" :key="stat.key" type="button" class="wp-stat" :class="'is-' + stat.tone" @click="onHeroStatClick(stat)">
        <span class="wp-stat-value" :class="{ 'is-text': stat.isText }">{{ stat.value }}<em v-if="stat.unit">{{ stat.unit }}</em></span>
        <span class="wp-stat-label">{{ stat.label }}</span>
        <span v-if="stat.sub" class="wp-stat-sub" :title="stat.sub">{{ stat.sub }}</span>
      </button>
    </div>
  </section>

  <!-- 多视图导航条（支持默认视图设置与防删除保护） -->
  <nav class="wp-viewbar" aria-label="工作台视图">
    <div class="wp-view-tabs" role="tablist">
      <button
        v-for="v in views"
        :key="v.id"
        type="button"
        role="tab"
        class="wp-view-tab"
        :class="{ 'is-active': v.id === activeViewId, 'is-flood': v.scene === 'flood' }"
        :aria-selected="v.id === activeViewId"
        :title="v.desc || v.name"
        @click="selectView(v.id)"
      >
        <span v-if="v.id === 'view-flood' && hasFloodAlertDot" class="wp-mode-dot" aria-hidden="true"></span>
        <component :is="v.icon" class="wp-view-tab-icon" />
        <span>{{ v.name }}</span>
        <span v-if="v.id === defaultViewId" class="wp-default-badge">默认</span>
        <span class="wp-view-tab-count">{{ v.modules.length }}</span>
      </button>
      <a-button size="small" type="dashed" class="wp-view-add-btn" @click="openCreateView('monitor')">
        <template #icon><icon-plus /></template>
        新建视图
      </a-button>
    </div>
    <div class="wp-view-actions" v-if="activeView">
      <a-button
        v-if="!isActiveDefault"
        size="small"
        type="outline"
        @click="setDefaultView(activeView.id)"
      >
        <template #icon><icon-check-circle /></template>
        设为默认
      </a-button>
      <a-tag v-else color="green" size="small">默认进入</a-tag>
      <a-button size="small" type="primary" @click="openConfig('layout')">
        <template #icon><icon-settings /></template>
        配置模块
      </a-button>
      <a-button size="small" @click="openEditView">
        <template #icon><icon-edit /></template>
        编辑
      </a-button>
      <a-button size="small" @click="duplicateActiveView">
        <template #icon><icon-copy /></template>
        复制
      </a-button>
      <a-popconfirm
        v-if="!activeView.builtin && !isActiveDefault"
        content="确定删除当前自定义视图？"
        @ok="deleteActiveView"
      >
        <a-button size="small" status="danger">
          <template #icon><icon-delete /></template>
          删除
        </a-button>
      </a-popconfirm>
      <a-button
        v-else-if="!activeView.builtin && isActiveDefault"
        size="small"
        status="danger"
        disabled
        title="默认视图不可删除，请先将其他视图设为默认"
      >
        <template #icon><icon-delete /></template>
        删除
      </a-button>
    </div>
  </nav>

  <!-- 固定运行指标区（所有视图固定在此位置展示） -->
  <section
    :ref="el => setPanelRef(el, 'metrics')"
    class="wp-panel wp-panel--auto wp-metrics-panel"
    :class="{ 'is-flash': flashKey === 'metrics' }"
    aria-label="运行指标"
  >
    <header class="wp-panel-head">
      <h3>{{ metricsMeta.title }}</h3>
      <span class="wp-panel-note">{{ metricsMeta.note }}</span>
      <a-link class="wp-panel-link" @click="openConfig('layout')">配置指标</a-link>
    </header>
    <div class="wp-panel-body wp-metrics">
      <component
        :is="item.href ? 'a' : (item.panel || item.mode) ? 'button' : 'div'"
        v-for="item in importantMetrics"
        :key="item.key"
        :href="item.href"
        :type="(item.panel || item.mode) ? 'button' : undefined"
        class="wp-metric"
        :class="'is-' + item.tone"
        @click="onMetricClick(item)"
      >
        <span class="wp-metric-head">
          <span class="wp-metric-icon"><component :is="item.icon" /></span>
          <span class="wp-metric-label">{{ item.label }}</span>
        </span>
        <span class="wp-metric-value"><span class="wp-metric-num">{{ item.value }}</span><em>{{ item.unit }}</em></span>
        <span class="wp-metric-delta" :title="item.tip || item.delta">{{ tight(item.delta) }}</span>
      </component>
    </div>
  </section>

  <!-- 空视图引导 -->
  <section v-if="!activeModules.length" class="wp-empty-view">
    <a-empty description="当前视图暂无模块">
      <template #extra>
        <a-space>
          <a-button type="primary" @click="openConfig('catalog')">
            <template #icon><icon-plus /></template>
            添加模块
          </a-button>
          <a-button @click="duplicateActiveView">复制当前视图</a-button>
        </a-space>
      </template>
    </a-empty>
  </section>

  <!-- 动态模块栅格 -->
  <div v-else class="wp-grid">
    <template v-for="panel in activeModules" :key="activeViewId + '-' + panel.key">
      <!-- 滚动预报值守 -->
      <div
        v-if="panel.key === 'floodWatch'"
        :ref="el => setPanelRef(el, panel.key)"
        class="wp-flood-wrap"
        :class="['wp-span-' + panel.span, { 'is-flash': flashKey === panel.key }]"
      >
        <forecast2-flood-watch :initial-event-id="floodEventId" @events-updated="onFloodEventsUpdated" />
      </div>

      <!-- 标准业务面板 -->
      <section
        v-else
        :ref="el => setPanelRef(el, panel.key)"
        class="wp-panel"
        :class="['wp-span-' + panel.span, { 'is-flash': flashKey === panel.key }]"
        :aria-label="panel.title"
      >
        <header class="wp-panel-head">
          <h3>{{ panel.title }}</h3>
          <span v-if="panel.note" class="wp-panel-note">{{ panel.note }}</span>
          <a-link v-if="panel.key === 'quick'" class="wp-panel-link" @click="openQuickConfig">配置</a-link>
          <a-link v-else-if="panel.href" class="wp-panel-link" @click="go(panel.href)">{{ panel.link }}</a-link>
        </header>

        <!-- 预报任务 -->
        <div v-if="panel.key === 'todos'" class="wp-panel-body">
          <div class="wp-tabs" role="tablist" aria-label="任务状态">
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
              <a-tag size="small" :color="item.group === 'failed' ? 'red' : 'arcoblue'">{{ item.tag }}</a-tag>
              <span v-if="item.time" class="wp-row-time">{{ item.time }}</span>
              <icon-right class="wp-row-arrow" />
            </a>
            <a-empty v-if="!activeGroup.items.length" :description="'暂无' + activeGroup.name" />
          </div>
        </div>

        <!-- 今日值班 -->
        <dl v-else-if="panel.key === 'duty'" class="wp-panel-body wp-duty">
          <div v-for="row in dutyRows" :key="row.label" class="wp-duty-row">
            <dt>{{ row.label }}</dt>
            <dd>{{ row.value }}</dd>
          </div>
        </dl>

        <!-- 洪水场次 -->
        <div v-else-if="panel.key === 'typhoon'" class="wp-panel-body wp-typhoon">
          <div class="wp-toolbar">
            <div class="wp-tabs" role="tablist" aria-label="场次状态">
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
                <a-space size="mini">
                  <a-tag size="small" :color="item.type === 'typhoon' ? 'purple' : 'arcoblue'">{{ typhoonTypeLabel(item.type) }}</a-tag>
                  <a-tag v-if="item.autoForecast && !item.endTime" size="small" color="arcoblue">每{{ item.intervalHours || 6 }}h</a-tag>
                  <a-tag size="small" :color="item.endTime ? 'gray' : 'green'">{{ item.endTime ? '已结束' : '进行中' }}</a-tag>
                </a-space>
              </div>
              <div class="wp-typhoon-meta">
                <span>编号 {{ item.code }}</span>
                <span>{{ item.startTime }}{{ item.endTime ? ' ~ ' + item.endTime : '' }}</span>
              </div>
              <div class="wp-typhoon-foot">
                <a-space size="mini">
                  <a-button v-if="!item.endTime" type="primary" size="mini" @click="switchDutyMode('flood', item.id)">防洪值守</a-button>
                  <a-button v-else type="outline" size="mini" @click="go('forecast2-replay.html')">洪后复盘</a-button>
                  <a-button type="text" size="mini" @click="go('forecast2-tasks.html?eventId=' + encodeURIComponent(item.id))">预报调度方案({{ typhoonTaskCount(item) }})</a-button>
                </a-space>
                <span class="wp-typhoon-actions">
                  <a-button type="text" size="mini" @click="openTyphoonEdit(item)">修改</a-button>
                  <a-popconfirm content="确定删除该场次？删除后不可恢复。" @ok="removeTyphoon(item)">
                    <a-button type="text" size="mini" status="danger">删除</a-button>
                  </a-popconfirm>
                </span>
              </div>
            </article>
            <a-empty v-if="!filteredTyphoons.length" description="暂无场次" />
          </div>
        </div>

        <!-- 水雨情实况（纯实测口径，5 重点河道站 / 4 骨干水库 / 20 重点雨量站） -->
        <div v-else-if="panel.key === 'monitor'" class="wp-panel-body">
          <div class="wp-toolbar">
            <div class="wp-tabs" role="tablist" aria-label="实况分类">
              <button type="button" role="tab" class="wp-tab" :class="{ 'is-active': monitorTab === 'river' }" @click="monitorTab = 'river'">
                重点河道<span class="wp-tab-count">{{ measuredRivers.length }}</span>
              </button>
              <button type="button" role="tab" class="wp-tab" :class="{ 'is-active': monitorTab === 'reservoir' }" @click="monitorTab = 'reservoir'">
                骨干水库<span class="wp-tab-count">{{ measuredReservoirs.length }}</span>
              </button>
              <button type="button" role="tab" class="wp-tab" :class="{ 'is-active': monitorTab === 'rain' }" @click="monitorTab = 'rain'">
                重点雨量<span class="wp-tab-count">{{ measuredRains.length }}</span>
              </button>
            </div>
            <span class="wp-mini-note">仅实测值</span>
          </div>
          <template v-if="monitorTab === 'rain'">
            <div class="wp-device-summary wp-rain-summary">
              <div class="wp-device-kpi is-blue" :title="'24h最大降雨站点：' + measuredRainStats.maxName + '（' + measuredRainStats.max24h + ' mm）'">
                <span>24h最大</span>
                <strong>{{ measuredRainStats.max24h }} mm</strong>
              </div>
              <div class="wp-device-kpi">
                <span>24h平均</span>
                <strong>{{ measuredRainStats.avg24h }} mm</strong>
              </div>
              <div class="wp-device-kpi" :class="measuredRainStats.overCnt ? 'is-warn' : ''">
                <span>超阈 / 离线</span>
                <strong>{{ measuredRainStats.overCnt }} 站 / {{ measuredRainStats.offlineCnt }} 离线</strong>
              </div>
            </div>
            <div class="wp-station-list">
              <div v-for="rain in measuredRains" :key="rain.key" class="wp-station wp-rain-row" :class="'is-' + rain.tone">
                <span class="wp-station-name"><span class="wp-station-type">{{ rain.region }}</span>{{ rain.name }}</span>
                <span class="wp-rain-sub">1h {{ rain.rain1h.toFixed(1) }} · 3h {{ rain.rain3h.toFixed(1) }}</span>
                <span class="wp-station-level">{{ rain.rain24h.toFixed(1) }}<em>mm</em></span>
                <span class="wp-station-state">{{ rain.state }}</span>
              </div>
            </div>
          </template>
          <div v-else class="wp-station-list">
            <div v-for="station in activeMeasuredList" :key="station.name" class="wp-station" :class="'is-' + station.tone">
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
        </div>

        <!-- 水库调洪（预报 72h） -->
        <div v-else-if="panel.key === 'reservoirOverview'" class="wp-panel-body wp-res-list">
          <a v-for="r in reservoirCards" :key="r.key" :href="r.href" class="wp-res-card">
            <div class="wp-res-head">
              <strong>{{ r.name }}</strong>
              <a-tag size="small" :color="r.tagColor">{{ r.status }}</a-tag>
            </div>
            <div class="wp-res-nums">
              <span>起调 <b>{{ r.startLevel }}m</b></span>
              <span>最高 <b :class="{ 'is-over': r.diffOver }">{{ r.maxLevel }}m</b></span>
              <span>汛限 {{ r.floodLimit }}m (<em :class="{ 'is-over': r.diffOver }">{{ r.diffText }}</em>)</span>
            </div>
            <div class="wp-res-bar-row">
              <span class="wp-res-bar-label">蓄水率</span>
              <a-progress :percent="r.storagePct / 100" size="small" :status="r.status === '超设计' ? 'danger' : (r.status === '超汛限' ? 'warning' : 'normal')" />
            </div>
          </a>
          <a-empty v-if="!reservoirCards.length" description="暂无调洪成果" />
        </div>

        <!-- 潮位与闸泵（新增模块 A） -->
        <div v-else-if="panel.key === 'tideWorks'" class="wp-panel-body wp-tide-wrap">
          <div class="wp-device-summary">
            <div class="wp-device-kpi">
              <span>水闸开启</span>
              <strong>{{ tideWorks.openGates }} / {{ tideWorks.totalGates }} 座</strong>
            </div>
            <div class="wp-device-kpi">
              <span>泵站运行</span>
              <strong>{{ tideWorks.runPumps }} / {{ tideWorks.totalPumps }} 座</strong>
            </div>
            <div class="wp-device-kpi is-blue">
              <span>外排总流量</span>
              <strong>{{ tideWorks.totalOutflow }} m³/s</strong>
            </div>
          </div>
          <div class="wp-tide-list">
            <a v-for="td in tideWorks.tides" :key="td.key" href="forecast2-situation.html" class="wp-tide-row">
              <span class="wp-tide-name">{{ td.name }}</span>
              <span class="wp-tide-lv">潮 {{ td.tideLevel.toFixed(2) }} / 内 {{ td.innerLevel.toFixed(2) }} m</span>
              <a-tag size="mini" :color="td.color">{{ td.status }}</a-tag>
              <span class="wp-row-time">{{ td.window }}</span>
            </a>
          </div>
        </div>

        <!-- 设备在线 -->
        <div v-else-if="panel.key === 'deviceHealth'" class="wp-panel-body wp-device-wrap">
          <div class="wp-device-summary">
            <div class="wp-device-kpi">
              <span>在线率</span>
              <strong>{{ deviceTotals.pct }}%</strong>
            </div>
            <div class="wp-device-kpi">
              <span>在线/总计</span>
              <strong>{{ deviceTotals.online }}/{{ deviceTotals.total }}</strong>
            </div>
            <div class="wp-device-kpi is-warn">
              <span>离线</span>
              <strong>{{ deviceTotals.offline }} 处</strong>
            </div>
          </div>
          <div class="wp-device-grid">
            <div v-for="d in deviceHealth.summary" :key="d.key" class="wp-device-chip">
              <span class="wp-device-label">{{ d.label }}</span>
              <span class="wp-device-val">
                <b>{{ d.online }}/{{ d.total }}</b>
                <a-tag v-if="d.offline" size="mini" color="gray">离线{{ d.offline }}</a-tag>
              </span>
            </div>
          </div>
          <div class="wp-device-offline-list">
            <a v-for="off in deviceHealth.offlineList" :key="off.name" href="forecast2-situation.html" class="wp-device-off-row">
              <span class="wp-dot is-gray" aria-hidden="true"></span>
              <span class="wp-row-title wp-ellipsis">{{ off.name }}（{{ off.kind }} · {{ off.reason }}）</span>
              <span class="wp-row-time">{{ off.since }}</span>
            </a>
          </div>
        </div>

        <!-- 建议单与调度令（新增模块 B） -->
        <div v-else-if="panel.key === 'orders'" class="wp-panel-body wp-order-wrap">
          <div class="wp-device-summary">
            <div class="wp-device-kpi is-green">
              <span>已下发调度令</span>
              <strong>{{ orderStats.issued }} 份</strong>
            </div>
            <div class="wp-device-kpi is-blue">
              <span>待下令</span>
              <strong>{{ orderStats.pending }} 份</strong>
            </div>
            <div class="wp-device-kpi">
              <span>草稿</span>
              <strong>{{ orderStats.draft }} 份</strong>
            </div>
          </div>
          <div class="wp-order-list">
            <a v-for="ord in adviceOrders" :key="ord.id" :href="ord.href" class="wp-order-row">
              <div class="wp-order-main">
                <span class="wp-order-title">{{ ord.docNo }}</span>
                <span class="wp-order-sub">{{ ord.runName }}{{ ord.externalOrderNo ? ' · 令号 ' + ord.externalOrderNo : '' }}</span>
              </div>
              <a-tag size="small" :color="ord.flowStatus === '外部已下发调度令' ? 'green' : (ord.flowStatus === '已呈报待下令' ? 'arcoblue' : 'gray')">
                {{ ord.flowStatus === '外部已下发调度令' ? '已下令' : (ord.flowStatus === '已呈报待下令' ? '待下令' : '草稿') }}
              </a-tag>
            </a>
            <a-empty v-if="!adviceOrders.length" description="暂无建议单" />
          </div>
        </div>

        <!-- 调度预案 -->
        <div v-else-if="panel.key === 'presets'" class="wp-panel-body wp-preset-list">
          <div v-for="p in dispatchPresets" :key="p.id" class="wp-preset-item">
            <div class="wp-preset-main">
              <strong>{{ p.name }}</strong>
              <p>{{ p.desc || '已配置联合调度预案，可用于快速起算。' }}</p>
            </div>
            <a-space size="mini">
              <a-button size="mini" type="outline" @click="go('forecast2-quick.html')">起算</a-button>
              <a-button size="mini" type="text" @click="go('dispatch-parameter-schemes.html')">详情</a-button>
            </a-space>
          </div>
          <a-empty v-if="!dispatchPresets.length" description="暂无调度预案" />
        </div>

        <!-- 预警消息 -->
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
            <a v-for="msg in filteredMessages" :key="msg.id" href="javascript:void(0)" class="wp-message" @click="onMessageClick(msg)">
              <span class="wp-unread" :class="{ 'is-read': messageRead[msg.id] }" aria-hidden="true"></span>
              <span class="wp-message-title" :title="msg.title">{{ msg.title }}</span>
              <span class="wp-row-time">{{ msg.time }}</span>
            </a>
            <a-empty v-if="!filteredMessages.length" description="暂无消息" />
          </div>
        </div>

        <!-- 工程统计 -->
        <div v-else-if="panel.key === 'projects'" class="wp-panel-body wp-projects">
          <a v-for="item in projectStats" :key="item.type" :href="item.href" class="wp-project">
            <span class="wp-project-name">{{ item.name }}</span>
            <span class="wp-project-count">{{ item.count }}</span>
          </a>
        </div>

        <!-- 知识文档 -->
        <div v-else-if="panel.key === 'knowledge'" class="wp-panel-body wp-list">
          <a v-for="doc in knowledge" :key="doc.id" href="kb-documents.html" class="wp-row is-link">
            <span class="wp-type">{{ doc.type }}</span>
            <span class="wp-row-title wp-ellipsis">{{ doc.name }}</span>
            <span class="wp-row-time">{{ doc.date }}</span>
            <icon-right class="wp-row-arrow" />
          </a>
        </div>

        <!-- 快捷入口 -->
        <div v-else-if="panel.key === 'quick'" class="wp-panel-body wp-quick">
          <a v-for="link in quickLinks" :key="link.name" :href="link.href" class="wp-quick-item">
            <span class="wp-quick-icon"><component :is="link.icon" /></span>
            <span class="wp-quick-name">{{ link.name }}</span>
          </a>
        </div>
      </section>
    </template>
  </div>

  <!-- 抽屉：配置当前视图模块 -->
  <a-drawer
    v-model:visible="configVisible"
    :title="'配置模块 · ' + (activeView?.name || '')"
    :width="540"
    :footer="false"
    unmount-on-close
  >
    <div class="wp-config">
      <a-tabs v-model:active-key="configTab" size="small">
        <a-tab-pane key="layout" :title="'已选模块 (' + draftModules.length + ')'">
          <a-empty v-if="!configRows.length" description="暂未添加模块">
            <template #extra>
              <a-button size="small" type="primary" @click="configTab = 'catalog'">添加模块</a-button>
            </template>
          </a-empty>
          <ul v-else class="wp-config-list">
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
              <span class="wp-config-grip" draggable="true" title="拖拽排序" @dragstart="onDragStart(row.index, $event)"><icon-drag-dot /></span>
              <span class="wp-config-mod-title"><component :is="row.icon" class="wp-config-mod-icon" />{{ row.title }}</span>
              <span class="wp-config-width" role="group">
                <button
                  v-for="option in spanOptions"
                  :key="option.value"
                  type="button"
                  class="wp-config-span"
                  :class="{ 'is-active': row.span === option.value }"
                  @click="setDraftSpan(row.index, option.value)"
                >{{ option.label }}</button>
              </span>
              <span class="wp-config-move">
                <a-button type="text" size="mini" :disabled="row.index === 0" @click="moveDraft(row.index, -1)"><template #icon><icon-up /></template></a-button>
                <a-button type="text" size="mini" :disabled="row.index === configRows.length - 1" @click="moveDraft(row.index, 1)"><template #icon><icon-down /></template></a-button>
                <a-button type="text" size="mini" status="danger" title="移出" @click="removeModuleFromDraft(row.key)"><template #icon><icon-delete /></template></a-button>
              </span>
            </li>
          </ul>

          <div class="wp-config-group" style="margin-top:16px;">
            <div class="wp-config-group-head">
              <span>运行指标选配（固定展示于视图顶部）</span>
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
                  <a-button type="text" size="mini" :disabled="!row.selected || draftMetricKeys[0] === row.key" @click="moveMetric(row.key, -1)"><template #icon><icon-left /></template></a-button>
                  <a-button type="text" size="mini" :disabled="!row.selected || draftMetricKeys[draftMetricKeys.length - 1] === row.key" @click="moveMetric(row.key, 1)"><template #icon><icon-right /></template></a-button>
                </span>
              </li>
            </ul>
          </div>
        </a-tab-pane>

        <a-tab-pane key="catalog" :title="'模块库 (' + moduleCatalog.length + ')'">
          <div class="wp-catalog">
            <div v-for="grp in catalogGroups" :key="grp.key" class="wp-catalog-group">
              <div class="wp-catalog-title">{{ grp.label }}</div>
              <div class="wp-catalog-grid">
                <div v-for="m in grp.items" :key="m.key" class="wp-catalog-card" :class="{ 'is-added': m.added }">
                  <div class="wp-catalog-head">
                    <span class="wp-catalog-icon"><component :is="m.icon" /></span>
                    <div class="wp-catalog-name-wrap">
                      <strong>{{ m.title }}</strong>
                      <span class="wp-catalog-span">默认 {{ spanLabel(m.defaultSpan) }}</span>
                    </div>
                  </div>
                  <p class="wp-catalog-desc">{{ m.desc }}</p>
                  <div class="wp-catalog-foot">
                    <a-button v-if="!m.added" size="mini" type="primary" @click="addModuleToDraft(m.key)">
                      <template #icon><icon-plus /></template>
                      添加
                    </a-button>
                    <a-button v-else size="mini" status="danger" type="outline" @click="removeModuleFromDraft(m.key)">
                      移出
                    </a-button>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </a-tab-pane>
      </a-tabs>

      <div class="wp-config-foot">
        <a-button @click="resetConfig">{{ activeView?.builtin ? '恢复默认' : '清空' }}</a-button>
        <a-button @click="configVisible = false">取消</a-button>
        <a-button type="primary" @click="saveConfig">保存</a-button>
      </div>
    </div>
  </a-drawer>

  <!-- 弹窗：配置授权菜单快捷入口 -->
  <a-modal
    v-model:visible="quickConfigVisible"
    :title="'配置快捷入口 · ' + (activeView?.name || '')"
    width="640px"
    :footer="false"
    unmount-on-close
  >
    <div class="wp-quick-cfg">
      <div class="wp-quick-cfg-bar">
        <a-input-search v-model="quickConfigKeyword" size="small" placeholder="搜索已授权菜单名称或分组" allow-clear style="width: 260px;" />
        <span class="wp-config-count">已选 {{ draftQuickKeys.length }} / {{ authorizedQuickEntries.length }} 项（仅展示当前账号已授权菜单）</span>
      </div>
      <div class="wp-quick-cfg-cols">
        <div class="wp-quick-cfg-pool">
          <div v-for="grp in quickConfigGroups" :key="grp.groupName" class="wp-quick-cfg-group">
            <div class="wp-quick-cfg-group-title">{{ grp.groupName }}</div>
            <div class="wp-quick-cfg-items">
              <a-checkbox
                v-for="item in grp.items"
                :key="item.key"
                :model-value="item.selected"
                :disabled="item.selected && draftQuickKeys.length <= 1"
                @change="toggleQuickKey(item.key, $event)"
              >
                <span class="wp-quick-cfg-opt">
                  <component :is="item.icon" />
                  <span>{{ item.name }}</span>
                </span>
              </a-checkbox>
            </div>
          </div>
          <a-empty v-if="!quickConfigGroups.length" description="未匹配到已授权菜单" />
        </div>
        <div class="wp-quick-cfg-order">
          <div class="wp-quick-cfg-group-title">展示顺序（{{ quickSelectedRows.length }}）</div>
          <ul class="wp-config-list">
            <li v-for="(row, idx) in quickSelectedRows" :key="row.key" class="wp-config-row">
              <span class="wp-config-mod-title"><component :is="row.icon" class="wp-config-mod-icon" />{{ row.name }}</span>
              <span class="wp-config-move">
                <a-button type="text" size="mini" :disabled="idx === 0" @click="moveQuickKey(row.key, -1)"><template #icon><icon-up /></template></a-button>
                <a-button type="text" size="mini" :disabled="idx === quickSelectedRows.length - 1" @click="moveQuickKey(row.key, 1)"><template #icon><icon-down /></template></a-button>
              </span>
            </li>
          </ul>
        </div>
      </div>
      <div class="wp-config-foot">
        <a-button @click="resetQuickConfig">恢复默认</a-button>
        <a-button @click="quickConfigVisible = false">取消</a-button>
        <a-button type="primary" @click="saveQuickConfig">保存</a-button>
      </div>
    </div>
  </a-modal>

  <!-- 弹窗：新建 / 编辑视图 -->
  <a-modal
    v-model:visible="viewModalVisible"
    :title="viewModalMode === 'edit' ? '编辑视图' : '新建视图'"
    width="560px"
    :footer="false"
    unmount-on-close
  >
    <a-form :model="viewForm" layout="vertical" size="small" @submit-success="saveViewModal">
      <a-form-item field="name" label="视图名称" :rules="[{ required: true, message: '请填写视图名称' }]">
        <a-input v-model="viewForm.name" placeholder="如：防洪会商、监测专班" :max-length="16" show-word-limit />
      </a-form-item>
      <a-form-item label="图标">
        <div class="wp-icon-picker">
          <button
            v-for="ic in viewIcons"
            :key="ic.value"
            type="button"
            class="wp-icon-choice"
            :class="{ 'is-active': viewForm.icon === ic.value }"
            @click="viewForm.icon = ic.value"
          >
            <component :is="ic.value" />
            <span>{{ ic.label }}</span>
          </button>
        </div>
      </a-form-item>
      <a-form-item v-if="viewModalMode === 'create'" label="起步模板">
        <div class="wp-tpl-grid">
          <button
            v-for="tpl in viewTemplates"
            :key="tpl.key"
            type="button"
            class="wp-tpl-card"
            :class="{ 'is-active': viewForm.templateKey === tpl.key }"
            @click="viewForm.templateKey = tpl.key; viewForm.icon = tpl.icon === 'icon-copy' ? viewForm.icon : tpl.icon"
          >
            <span class="wp-tpl-head"><component :is="tpl.icon" /><strong>{{ tpl.label }}</strong></span>
            <span class="wp-tpl-desc">{{ tpl.desc }}</span>
          </button>
        </div>
      </a-form-item>
      <a-form-item label="说明（可选）">
        <a-input v-model="viewForm.desc" placeholder="简述适用场景" />
      </a-form-item>
      <a-form-item label="默认进入">
        <a-checkbox v-model="viewForm.setAsDefault" :disabled="viewModalMode === 'edit' && viewForm.id === defaultViewId">
          设为进入工作台时的默认视图（默认视图不可删除）
        </a-checkbox>
      </a-form-item>
      <div class="wp-modal-foot">
        <a-button @click="viewModalVisible = false">取消</a-button>
        <a-button type="primary" html-type="submit">{{ viewModalMode === 'edit' ? '保存' : '创建' }}</a-button>
      </div>
    </a-form>
  </a-modal>

  <!-- 弹窗：新增/修改台风/洪水场次（1:1 对齐 field-typhoon.js） -->
  <a-modal v-model:visible="typhoonVisible" :title="typhoonEditor.id ? '修改台风/洪水场次' : '新增台风/洪水场次'" width="560px" :footer="false" unmount-on-close :mask-closable="false">
    <a-form :model="typhoonEditor" layout="vertical" @submit-success="saveTyphoon">
      <a-form-item label="场次类型" required>
        <a-radio-group v-model="typhoonEditor.type" type="button">
          <a-radio v-for="opt in typhoonTypeOptions" :key="opt.value" :value="opt.value">{{ opt.label }}</a-radio>
        </a-radio-group>
      </a-form-item>
      <a-row :gutter="12">
        <a-col :span="12">
          <a-form-item field="name" label="场次名称" required>
            <a-input v-model="typhoonEditor.name" :placeholder="typhoonEditor.type === 'typhoon' ? '如：10号梅花' : '如：2026年梅汛期强暴雨'" allow-clear />
          </a-form-item>
        </a-col>
        <a-col :span="12">
          <a-form-item field="code" label="场次编号" required>
            <a-input v-model="typhoonEditor.code" placeholder="如：202610" allow-clear />
          </a-form-item>
        </a-col>
      </a-row>
      <a-row :gutter="12">
        <a-col :span="12">
          <a-form-item field="startTime" label="开始时间" required>
            <a-date-picker
              v-model="typhoonEditor.startTime"
              show-time
              value-format="YYYY-MM-DD HH:mm"
              style="width: 100%"
              placeholder="请选择开始时间"
            />
          </a-form-item>
        </a-col>
        <a-col :span="12">
          <a-form-item field="endTime" label="结束时间（可选）">
            <a-date-picker
              v-model="typhoonEditor.endTime"
              show-time
              value-format="YYYY-MM-DD HH:mm"
              style="width: 100%"
              placeholder="留空表示进行中"
            />
          </a-form-item>
        </a-col>
      </a-row>
      <a-row :gutter="12">
        <a-col :span="12">
          <a-form-item label="自动触发预报">
            <a-space>
              <a-switch v-model="typhoonEditor.autoForecast" aria-label="自动触发预报" />
              <span>{{ typhoonEditor.autoForecast ? '已开启' : '未开启' }}</span>
            </a-space>
          </a-form-item>
        </a-col>
        <a-col :span="12" v-if="typhoonEditor.autoForecast">
          <a-form-item label="触发间隔">
            <a-select v-model="typhoonEditor.intervalHours" :options="typhoonIntervalOptions" allow-search />
          </a-form-item>
        </a-col>
      </a-row>
      <div class="wp-modal-foot">
        <a-button @click="typhoonVisible = false">取消</a-button>
        <a-button type="primary" html-type="submit">确定</a-button>
      </div>
    </a-form>
  </a-modal>
</div>
`,
  }

  mountProPage({
    pageKey: 'dashboard/workplace',
    title: '工作台',
    pageComponent: WorkplacePage,
    breadcrumb: false,
  })
})()
