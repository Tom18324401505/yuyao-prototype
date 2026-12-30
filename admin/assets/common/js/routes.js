/**
 * Arco Design Pro 路由树 + 静态页映射
 */
window.ArcoProPageHref = {
  'dashboard/workplace': 'dashboard.html',
  'spatial/township': 'township-archives.html',
  'spatial/basin': 'basin-archives.html',
  'spatial/river': 'river-archives.html',
  'spatial/section': 'control-section-archives.html',
  'spatial/river-zone': 'basin-archives.html',
  'spatial/zones': 'spatial-zones.html',
  'engineering/reservoir': 'engineering-list.html?type=reservoir',
  'engineering/sluice': 'engineering-list.html?type=sluice',
  'engineering/pump': 'engineering-list.html?type=pump',
  'engineering/levee': 'engineering-list.html?type=levee',
  'engineering/curves': 'engineering-curves.html',
  'engineering/regulations': 'dispatch-parameter-schemes.html?tab=regulations',
  'monitoring/bindings': 'monitoring-bindings.html',
  'monitoring/videos': 'video-management.html',
  'monitoring/realtime': 'realtime-monitoring.html',
  'monitoring/rainfall': 'rainfall-list.html',
  'preparation/rules': 'data-preparation-rules.html',
  'preparation/inflow': 'data-preparation-rules.html?tab=inflow',
  'preparation/design-storms': 'design-storms.html',
  'preparation/typical-floods': 'typical-floods.html',
  'preparation/storm-events': 'typical-floods.html',
  'preparation/flood-events': 'typical-floods.html',
  'emergency/objects': 'emergency-objects.html',
  'schemes/single': 'dispatch-parameter-schemes.html?tab=single',
  'schemes/joint': 'dispatch-parameter-schemes.html',
  'forecast/tasks': 'forecast-tasks.html',
  'forecast/plain-tasks': 'plain-forecast-tasks.html',
  'forecast/plain-task-detail': 'plain-forecast-task-detail.html',
  'forecast/create': 'forecast-create.html',
  'forecast/plain-create': 'plain-forecast-create.html',
  'forecast/results': 'forecast-results.html',
  'field/warning-release': 'field-warning-release.html',
  'field/typhoon': 'field-typhoon.html',
  'field/briefing': 'field-rainfall-briefing.html',
  'field/forecast': 'field-forecast-data.html',
  'field/response': 'field-emergency-response.html',
  'field/dispatch': 'field-project-dispatch.html',
  'field/urban-flood': 'field-urban-flood.html',
  'field/flash-flood': 'field-flash-flood.html',
  'field/construction': 'field-construction.html',
  'field/rescue': 'field-rescue.html',
  'system/orgs': 'system-orgs.html',
  'system/positions': 'system-positions.html',
  'system/users': 'system-users.html',
  'system/roles': 'system-roles.html',
  'system/menus': 'system-menus.html',
  'business/administration': 'business-administration.html',
  'portal/home': 'portal-home.html',
  'portal/organizations': 'portal-organizations.html',
  'portal/users': 'portal-users.html',
  'portal/app-auth': 'portal-app-auth.html',
  'portal/role-groups': 'portal-role-groups.html',
  'portal/catalog': 'portal-catalog.html',
  'portal/sessions': 'portal-sessions.html',
  'portal/operation-logs': 'portal-operation-logs.html',
  'portal/statistics': 'portal-statistics.html',
  'user/setting': 'user-setting.html',
  'user/message': 'message-list.html',
  'kb/dashboard': 'kb-dashboard.html',
  'kb/search': 'kb-search.html',
  'kb/qa': 'kb-qa.html',
  'kb/recall-eval': 'kb-recall-eval.html',
  'kb/documents': 'kb-documents.html',
  'kb/rules': 'kb-rules.html',
  'kb/cases': 'kb-cases.html',
  'kb/ingest': 'kb-ingest.html',
  'kb/clause-review': 'kb-clause-review.html',
  'kb/experience-intake': 'kb-experience-intake.html',
  'kb/version-governance': 'kb-version-governance.html',
  'kb/graph-explore': 'kb-graph-explore.html',
  'kb/ontology': 'kb-ontology.html',
  'kb/topology': 'kb-topology.html',
  'kb/service-settings': 'kb-service-settings.html',
  'dispatchDecision/consultation': 'expert-consultation.html',
  'forecast2/watch': 'forecast2-watch.html',
  'forecast2/quick': 'forecast2-quick.html',
  'forecast2/quick/coupled': 'forecast2-quick.html?scope=coupled',
  'forecast2/quick/reservoir': 'forecast2-quick.html?scope=reservoir',
  'forecast2/quick/plain': 'forecast2-quick.html?scope=plain',
  'forecast2/quick/watershed': 'forecast2-quick.html?scope=watershed',
  'forecast2/tasks': 'forecast2-tasks.html',
  'forecast2/expert': 'forecast2-quick.html?mode=expert',
  'forecast2/situation': 'forecast2-situation.html',
  'forecast2/diagnosis': 'forecast2-diagnosis.html',
  'forecast2/integrated': 'forecast2-integrated.html',
  'forecast2/decision': 'forecast2-decision.html',
  'forecast2/matrix': 'forecast2-matrix.html',
  'forecast2/orders': 'forecast2-orders.html',
  'forecast2/records': 'forecast2-records.html',
  'forecast2/replay': 'forecast2-replay.html',
}

/** 不在左侧菜单、但有独立面包屑的页面 */
window.ArcoProStandalonePages = {
  'forecast2/situation': ['menu.situation'],
  'forecast2/integrated': ['menu.integrated'],
  'field/warning-release': ['menu.integrated', 'menu.field.warningRelease'],
  'forecast/plain-task-detail': ['menu.forecast', 'menu.forecast.plainTasks', 'menu.forecast.plainTaskDetail'],
  'forecast2/task-detail': ['menu.preparation', 'menu.forecast2.tasks', 'menu.forecast2.taskDetail'],
  'user/setting': ['menu.dashboard', 'menu.userSetting'],
  'user/message': ['menu.user.message'],
  'engineering/regulations': ['menu.preparation', 'menu.schemes', 'menu.engineering.regulations'],
}

/**
 * 系统应用登记：统一门户与业务平台为两套系统，菜单分组互不混排
 */
window.ArcoProSystems = [
  {
    key: 'business',
    name: '防洪调度业务平台',
    short: '业务平台',
    home: 'dashboard/workplace',
    href: 'dashboard.html',
    icon: 'icon-dashboard',
  },
  {
    key: 'portal',
    name: '统一门户',
    short: '统一门户',
    home: 'portal/home',
    href: 'portal-home.html',
    icon: 'icon-apps',
  },
  {
    key: 'twin-screen',
    name: '防洪调度大屏',
    short: '态势总览',
    home: 'dashboard/workplace',
    href: '../大屏/态势总览/index.html',
    icon: 'icon-desktop',
  },
  {
    key: 'knowledge',
    name: '水利知识平台',
    short: '知识平台',
    home: 'kb/dashboard',
    href: 'kb-dashboard.html',
    icon: 'icon-book',
  },
]

window.ArcoProRoutes = [
  {
    name: 'menu.situation',
    key: 'situation',
    system: 'business',
    layer: 'primary',
    children: [{ name: 'menu.forecast2.situation', key: 'forecast2/situation' }],
  },
  {
    name: 'menu.integrated',
    key: 'integrated',
    system: 'business',
    layer: 'primary',
    children: [{ name: 'menu.forecast2.integrated', key: 'forecast2/integrated' }],
  },
  {
    name: 'menu.dashboard',
    key: 'dashboard',
    system: 'business',
    layer: 'primary',
    children: [{ name: 'menu.dashboard.workplace', key: 'dashboard/workplace' }],
  },
  {
    name: 'menu.preparation',
    key: 'resultsTyphoon',
    system: 'business',
    layer: 'primary',
    children: [
      { name: 'menu.field.typhoon', key: 'field/typhoon' },
      { name: 'menu.forecast2.tasks', key: 'forecast2/tasks' },
    ],
  },
  {
    name: 'menu.field',
    key: 'field',
    system: 'business',
    layer: 'primary',
    children: [
      { name: 'menu.field.briefing', key: 'field/briefing' },
      { name: 'menu.field.forecast', key: 'field/forecast' },
      { name: 'menu.field.response', key: 'field/response' },
      { name: 'menu.field.dispatch', key: 'field/dispatch' },
      { name: 'menu.field.urbanFlood', key: 'field/urban-flood' },
      { name: 'menu.field.flashFlood', key: 'field/flash-flood' },
      { name: 'menu.field.construction', key: 'field/construction' },
      { name: 'menu.field.rescue', key: 'field/rescue' },
    ],
  },
  {
    name: 'menu.monitoring',
    key: 'monitoring',
    system: 'business',
    layer: 'config',
    children: [
      { name: 'menu.monitoring.bindings', key: 'monitoring/bindings' },
      { name: 'menu.monitoring.videos', key: 'monitoring/videos' },
      { name: 'menu.preparation.rules', key: 'preparation/rules' },
      { name: 'menu.emergency', key: 'emergency/objects' },
      { name: 'menu.preparation.designStorms', key: 'preparation/design-storms' },
    ],
  },
  {
    name: 'menu.forecast',
    key: 'forecast',
    system: 'business',
    layer: 'config',
    children: [
      { name: 'menu.forecast2.matrix', key: 'forecast2/matrix' },
      { name: 'menu.forecast.tasks', key: 'forecast/tasks' },
      { name: 'menu.forecast.create', key: 'forecast/create' },
      { name: 'menu.forecast.plainCreate', key: 'forecast/plain-create' },
      { name: 'menu.preparation.typicalFloods', key: 'preparation/typical-floods' },
    ],
  },
  {
    name: 'menu.spatial',
    key: 'spatial',
    system: 'business',
    layer: 'config',
    children: [
      { name: 'menu.spatial.township', key: 'spatial/township' },
      { name: 'menu.spatial.basin', key: 'spatial/basin' },
      { name: 'menu.spatial.river', key: 'spatial/river' },
      { name: 'menu.spatial.section', key: 'spatial/section' },
      { name: 'menu.spatial.zones', key: 'spatial/zones' },
    ],
  },
  {
    name: 'menu.engineering',
    key: 'engineering',
    system: 'business',
    layer: 'config',
    children: [
      { name: 'menu.engineering.reservoir', key: 'engineering/reservoir' },
      { name: 'menu.engineering.sluice', key: 'engineering/sluice' },
      { name: 'menu.engineering.pump', key: 'engineering/pump' },
      { name: 'menu.engineering.levee', key: 'engineering/levee' },
      { name: 'menu.engineering.curves', key: 'engineering/curves' },
    ],
  },
  {
    name: 'menu.preparation',
    key: 'preparation',
    system: 'business',
    layer: 'primary',
    children: [
      { name: 'menu.forecast2.replay', key: 'forecast2/replay' },
      { name: 'menu.schemes', key: 'schemes/joint' },
      { name: 'menu.monitoring.rainfall', key: 'monitoring/rainfall' },
    ],
  },
  {
    name: 'menu.dispatchDecision',
    key: 'dispatchDecision',
    alwaysShowGroup: true,
    system: 'business',
    layer: 'primary',
    children: [
      { name: 'menu.forecast2.decision', key: 'forecast2/decision' },
      { name: 'menu.expertConsultation', key: 'dispatchDecision/consultation' },
      { name: 'menu.forecast2.orders', key: 'forecast2/orders' },
    ],
  },
  {
    name: 'menu.forecast2',
    key: 'forecast2',
    system: 'business',
    layer: 'primary',
    children: [
      {
        name: 'menu.forecast2.quick',
        key: 'forecast2/quick',
        alwaysShowGroup: true,
        children: [
          { name: 'menu.forecast2.quick.coupled', key: 'forecast2/quick/coupled' },
          { name: 'menu.forecast2.quick.reservoir', key: 'forecast2/quick/reservoir' },
          { name: 'menu.forecast2.quick.plain', key: 'forecast2/quick/plain' },
          { name: 'menu.forecast2.quick.watershed', key: 'forecast2/quick/watershed' },
        ],
      },
      { name: 'menu.forecast2.diagnosis', key: 'forecast2/diagnosis' },
    ],
  },
  {
    name: 'menu.portal',
    key: 'portal',
    system: 'portal',
    children: [
      { name: 'menu.portal.home', key: 'portal/home' },
      { name: 'menu.portal.organizations', key: 'portal/organizations' },
      { name: 'menu.portal.users', key: 'portal/users' },
      { name: 'menu.portal.appAuth', key: 'portal/app-auth' },
      { name: 'menu.portal.roleGroups', key: 'portal/role-groups' },
      { name: 'menu.portal.catalog', key: 'portal/catalog' },
      { name: 'menu.portal.sessions', key: 'portal/sessions' },
      { name: 'menu.portal.operationLogs', key: 'portal/operation-logs' },
      { name: 'menu.portal.statistics', key: 'portal/statistics' },
    ],
  },
  {
    name: 'menu.system',
    key: 'system',
    system: 'business',
    layer: 'config',
    children: [
      { name: 'menu.system.orgs', key: 'system/orgs' },
      { name: 'menu.system.positions', key: 'system/positions' },
      { name: 'menu.system.users', key: 'system/users' },
      { name: 'menu.system.roles', key: 'system/roles' },
      { name: 'menu.system.menus', key: 'system/menus' },
      { name: 'menu.business.administration', key: 'business/administration' },
    ],
  },
  {
    name: 'menu.kb.dashboard',
    key: 'kb-dashboard',
    system: 'knowledge',
    children: [{ name: 'menu.kb.dashboard.home', key: 'kb/dashboard' }],
  },
  {
    name: 'menu.kb.search',
    key: 'kb-search',
    system: 'knowledge',
    children: [
      { name: 'menu.kb.search.global', key: 'kb/search' },
      { name: 'menu.kb.search.qa', key: 'kb/qa' },
      { name: 'menu.kb.search.eval', key: 'kb/recall-eval' },
    ],
  },
  {
    name: 'menu.kb.library',
    key: 'kb-library',
    system: 'knowledge',
    children: [
      { name: 'menu.kb.library.documents', key: 'kb/documents' },
      { name: 'menu.kb.library.rules', key: 'kb/rules' },
      { name: 'menu.kb.library.cases', key: 'kb/cases' },
    ],
  },
  {
    name: 'menu.kb.process',
    key: 'kb-process',
    system: 'knowledge',
    children: [
      { name: 'menu.kb.process.ingest', key: 'kb/ingest' },
      { name: 'menu.kb.process.clause', key: 'kb/clause-review' },
      { name: 'menu.kb.process.experience', key: 'kb/experience-intake' },
      { name: 'menu.kb.process.version', key: 'kb/version-governance' },
    ],
  },
  {
    name: 'menu.kb.graph',
    key: 'kb-graph',
    system: 'knowledge',
    children: [
      { name: 'menu.kb.graph.explore', key: 'kb/graph-explore' },
      { name: 'menu.kb.graph.ontology', key: 'kb/ontology' },
      { name: 'menu.kb.graph.topology', key: 'kb/topology' },
    ],
  },
  {
    name: 'menu.kb.service',
    key: 'kb/service-settings',
    system: 'knowledge',
  },
]

;(function attachHref(routes) {
  routes.forEach((route) => {
    if (route.children) {
      attachHref(route.children)
      return
    }
    const href = window.ArcoProPageHref[route.key]
    if (href) route.href = href
  })
})(window.ArcoProRoutes)

/** 根据页面 key 找到所属系统（默认业务平台） */
window.ArcoProRoutes.getSystemOfPageKey = function getSystemOfPageKey(pageKey) {
  function walk(nodes, system) {
    for (const route of nodes || []) {
      const next = route.system || system
      if (route.key === pageKey) return next
      if (Array.isArray(route.children) && route.children.length) {
        const found = walk(route.children, next)
        if (found) return found
      }
    }
    return ''
  }
  return walk(window.ArcoProRoutes, 'business') || 'business'
}

/** 按系统过滤菜单树（系统切换后只展示对应系统应用下的菜单；可选按 layer 过滤） */
window.ArcoProRoutes.getSystemRoutes = function getSystemRoutes(systemKey, layer) {
  return (window.ArcoProRoutes || []).filter((route) => {
    if ((route.system || 'business') !== systemKey) return false
    if (!layer) return true
    return (route.layer || 'primary') === layer
  })
}

/**
 * 侧栏用菜单：统一门户仅一棵分组时，平铺其子项，避免再套一层「统一门户」标题。
 */
window.ArcoProRoutes.getSystemSiderRoutes = function getSystemSiderRoutes(systemKey, layer) {
  const routes = window.ArcoProRoutes.getSystemRoutes(systemKey, layer)
  if (systemKey === 'portal' && routes.length === 1 && Array.isArray(routes[0].children)) {
    return routes[0].children.slice()
  }
  return routes
}

/**
 * 业务平台顶栏一级菜单：点击后左侧展示其下级；hideSider 表示仅一页、不显示左侧。
 * routeKeys 对应 ArcoProRoutes 顶层分组 key。
 */
window.ArcoProTopMenus = [
  {
    key: 'situation',
    name: '一图总览',
    icon: 'icon-layer-group',
    routeKeys: ['situation'],
    hideSider: true,
    home: 'forecast2/situation',
  },
  {
    key: 'dispatch',
    name: '预报调度',
    icon: 'icon-flow',
    routeKeys: ['forecast2', 'dispatchDecision'],
    flatten: true,
    home: 'forecast2/quick/coupled',
  },
  {
    key: 'integrated',
    name: '四预研判',
    icon: 'icon-activity',
    routeKeys: ['integrated'],
    hideSider: true,
    home: 'forecast2/integrated',
  },
  {
    key: 'results',
    name: '成果管理',
    icon: 'icon-clipboard',
    routeKeys: ['resultsTyphoon', 'field', 'preparation', 'spatial', 'engineering', 'monitoring'],
    flatten: true,
    keepGroupKeys: ['field', 'spatial', 'engineering', 'monitoring'],
    home: 'field/typhoon',
  },
  {
    key: 'sysadmin',
    name: '系统管理',
    icon: 'icon-settings',
    // 工作台改由右上角图标进入，不再出现在系统管理侧栏
    routeKeys: ['system'],
    flatten: true,
    home: 'system/orgs',
  },
]

window.ArcoProRoutes.getTopMenus = function getTopMenus(systemKey) {
  if (systemKey && systemKey !== 'business') return []
  return window.ArcoProTopMenus || []
}

window.ArcoProRoutes.getTopMenuByKey = function getTopMenuByKey(menuKey) {
  return (window.ArcoProTopMenus || []).find((item) => item.key === menuKey) || null
}

window.ArcoProRoutes.getDeprecatedRoutes = function getDeprecatedRoutes() {
  const group = (window.ArcoProRoutes || []).find((route) => (route.system || 'business') === 'business' && route.key === 'forecast')
  return group ? [group] : []
}

window.ArcoProRoutes.isDeprecatedPageKey = function isDeprecatedPageKey(pageKey) {
  return window.ArcoProRoutes.containsPageKey(window.ArcoProRoutes.getDeprecatedRoutes(), pageKey)
}

window.ArcoProRoutes.getTopMenuOfPageKey = function getTopMenuOfPageKey(pageKey) {
  // 工作台、消息中心及废弃页面：不强行高亮任何一级菜单
  if (pageKey === 'dashboard/workplace' || pageKey === 'user/message' || window.ArcoProRoutes.isDeprecatedPageKey(pageKey)) {
    return null
  }
  if (pageKey === 'field/warning-release') {
    return window.ArcoProRoutes.getTopMenuByKey('integrated')
  }
  const menus = window.ArcoProTopMenus || []
  for (const menu of menus) {
    const routes = window.ArcoProRoutes.getTopMenuRoutes(menu.key)
    if (window.ArcoProRoutes.containsPageKey(routes, pageKey)) return menu
  }
  return menus[0] || null
}

window.ArcoProRoutes.containsPageKey = function containsPageKey(routes, pageKey) {
  for (const route of routes || []) {
    if (route.key === pageKey) return true
    if (route.children && window.ArcoProRoutes.containsPageKey(route.children, pageKey)) return true
  }
  return false
}

window.ArcoProRoutes.getTopMenuRoutes = function getTopMenuRoutes(menuKey) {
  const menu = window.ArcoProRoutes.getTopMenuByKey(menuKey)
  if (!menu) return []
  const groups = (window.ArcoProRoutes || [])
    .filter((route) => (route.system || 'business') === 'business' && menu.routeKeys.indexOf(route.key) > -1)
    .sort((a, b) => menu.routeKeys.indexOf(a.key) - menu.routeKeys.indexOf(b.key))
  // 成果管理等：顶栏已表达一级名称，默认平铺叶子；keepGroupKeys 指定的分组保留折叠菜单。
  if (menu.flatten) {
    const keep = Array.isArray(menu.keepGroupKeys) ? menu.keepGroupKeys : []
    return groups.reduce(
      (list, route) => list.concat(keep.indexOf(route.key) > -1 ? [route] : route.children || [route]),
      []
    )
  }
  return groups
}

window.ArcoProRoutes.getFirstLeafKey = function getFirstLeafKey(routes) {
  for (const route of routes || []) {
    if (!route.children || !route.children.length) return route.key
    const child = window.ArcoProRoutes.getFirstLeafKey(route.children)
    if (child) return child
  }
  return ''
}

/** 菜单图标组件名（Font Awesome，见 assets/common/js/fa-icons.js） */
window.ArcoProRoutes.getIconComponent = function getIconComponent(key) {
  const root = key.split('/')[0]
  const map = {
    integrated: 'icon-activity',
    'forecast2/diagnosis': 'icon-activity',
    'forecast2/integrated': 'icon-activity',
    dashboard: 'icon-gauge',
    list: 'icon-list',
    spatial: 'icon-polygon',
    water: 'icon-map',
    monitoring: 'icon-rain',
    'monitoring/videos': 'icon-video-camera',
    forecast: 'icon-water',
    forecast2: 'icon-water',
    'forecast2/quick': 'icon-forecast2-quick',
    field: 'icon-location',
    'field/warning-release': 'icon-field-warning',
    'field/typhoon': 'icon-field-typhoon',
    'field/briefing': 'icon-field-briefing',
    'field/forecast': 'icon-field-forecast',
    'field/response': 'icon-field-response',
    'field/dispatch': 'icon-field-dispatch',
    'field/urban-flood': 'icon-field-urban-flood',
    'field/flash-flood': 'icon-field-flash-flood',
    'field/construction': 'icon-field-construction',
    'field/rescue': 'icon-field-rescue',
    preparation: 'icon-clipboard',
    schemes: 'icon-sliders',
    engineering: 'icon-bridge',
    'engineering/curves': 'icon-chart-area',
    curves: 'icon-chart-area',
    portal: 'icon-apps',
    'portal/home': 'icon-portal-home',
    'portal/organizations': 'icon-portal-orgs',
    'portal/users': 'icon-portal-users',
    'portal/app-auth': 'icon-portal-app-auth',
    'portal/role-groups': 'icon-portal-roles',
    'portal/catalog': 'icon-portal-catalog',
    'portal/sessions': 'icon-portal-sessions',
    'portal/operation-logs': 'icon-portal-logs',
    'portal/statistics': 'icon-portal-stats',
    'user/message': 'icon-notification',
    system: 'icon-settings',
    'system/orgs': 'icon-portal-orgs',
    'system/positions': 'icon-briefcase',
    'system/users': 'icon-portal-users',
    'system/roles': 'icon-portal-roles',
    'system/menus': 'icon-portal-catalog',
    business: 'icon-settings',
    'business/administration': 'icon-map',
    form: 'icon-settings',
    profile: 'icon-file',
    result: 'icon-check-circle',
    exception: 'icon-exclamation-circle',
    component: 'icon-tool',
    chart: 'icon-chart-area',
    user: 'icon-avatar-user',
    kb: 'icon-book',
    'kb-dashboard': 'icon-book-open',
    'kb-search': 'icon-search',
    'kb-library': 'icon-books',
    'kb-process': 'icon-progress',
    'kb-graph': 'icon-nodes',
    'kb/service-settings': 'icon-gears',
  }
  return map[key] || map[root] || 'icon-file'
}

window.ArcoProRoutes.getBreadcrumb = function getBreadcrumb(pageKey) {
  const locale = window.ArcoProLocale.menu
  const standalone = (window.ArcoProStandalonePages || {})[pageKey]
  if (standalone) return standalone.map((n) => locale[n] || n)
  function walk(nodes, trail) {
    for (const node of nodes) {
      const next = trail.concat(node.name)
      if (node.key === pageKey) return next
      if (node.children) {
        const found = walk(node.children, next)
        if (found) return found
      }
    }
    return null
  }
  const names = walk(window.ArcoProRoutes, [])
  return (names || ['menu.dashboard']).map((n) => locale[n] || n)
}

window.ArcoProRoutes.getDefaultOpenKeys = function getDefaultOpenKeys(pageKey) {
  function walk(nodes, trail) {
    for (const node of nodes) {
      if (node.key === pageKey) return trail
      if (Array.isArray(node.children) && node.children.length) {
        const found = walk(node.children, trail.concat(node.key))
        if (found) return found
      }
    }
    return null
  }
  const keys = walk(window.ArcoProRoutes, []) || []
  // 预报调度侧栏：方案制作分组默认展开
  const topMenu = window.ArcoProRoutes.getTopMenuOfPageKey(pageKey)
  if (topMenu && topMenu.key === 'dispatch' && keys.indexOf('forecast2/quick') < 0) {
    keys.push('forecast2/quick')
  }
  return keys
}

/** VibePM Pro 统一契约导出（跨 Theme / Vibe Pack 扫描；Arco 运行时仍用 ArcoPro*） */
window.VibePMProPageHref = window.VibePMProPageHref || window.ArcoProPageHref
window.VibePMProRoutes = window.VibePMProRoutes || window.ArcoProRoutes


