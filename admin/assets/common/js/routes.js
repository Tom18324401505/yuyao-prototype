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
  'water/map': 'water-map.html',
  'engineering/reservoir': 'engineering-list.html?type=reservoir',
  'engineering/sluice': 'engineering-list.html?type=sluice',
  'engineering/pump': 'engineering-list.html?type=pump',
  'engineering/levee': 'engineering-list.html?type=levee',
  'engineering/curves': 'engineering-curves.html',
  'engineering/regulations': 'regulation-library.html',
  'monitoring/bindings': 'monitoring-bindings.html',
  'monitoring/realtime': 'realtime-monitoring.html',
  'monitoring/rainfall': 'rainfall-list.html',
  'preparation/rules': 'data-preparation-rules.html',
  'preparation/inflow': 'inflow-schemes.html',
  'preparation/design-storms': 'design-storms.html',
  'preparation/storm-events': 'historical-storms.html',
  'preparation/flood-events': 'historical-floods.html',
  'emergency/objects': 'emergency-objects.html',
  'schemes/single': 'dispatch-parameter-schemes.html?tab=single',
  'schemes/joint': 'dispatch-parameter-schemes.html',
  'forecast/tasks': 'forecast-tasks.html',
  'forecast/plain-tasks': 'plain-forecast-tasks.html',
  'forecast/plain-task-detail': 'plain-forecast-task-detail.html',
  'forecast/create': 'forecast-create.html',
  'forecast/plain-create': 'plain-forecast-create.html',
  'forecast/results': 'forecast-results.html',
  'simulation/tasks': 'simulation-tasks.html',
  'simulation/comparison': 'simulation-comparison.html',
  'simulation/execution-plans': 'execution-plans.html',
  'simulation/execution-plan-editor': 'execution-plan-editor.html',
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
}

/** 不在左侧菜单、但有独立面包屑的页面 */
window.ArcoProStandalonePages = {
  'forecast/plain-task-detail': ['menu.forecast', 'menu.forecast.plainTasks', 'menu.forecast.plainTaskDetail'],
  'user/setting': ['menu.dashboard', 'menu.userSetting'],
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
    name: 'menu.dashboard',
    key: 'dashboard',
    system: 'business',
    layer: 'primary',
    children: [{ name: 'menu.dashboard.workplace', key: 'dashboard/workplace' }],
  },
  {
    name: 'menu.field',
    key: 'field',
    system: 'business',
    layer: 'primary',
    children: [
      { name: 'menu.field.warningRelease', key: 'field/warning-release' },
      { name: 'menu.field.typhoon', key: 'field/typhoon' },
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
      { name: 'menu.monitoring.realtime', key: 'monitoring/realtime' },
      { name: 'menu.preparation.inflow', key: 'preparation/inflow' },
      { name: 'menu.preparation.rules', key: 'preparation/rules' },
      { name: 'menu.emergency', key: 'emergency/objects' },
    ],
  },
  {
    name: 'menu.forecast',
    key: 'forecast',
    system: 'business',
    layer: 'primary',
    children: [
      { name: 'menu.forecast.tasks', key: 'forecast/tasks' },
      { name: 'menu.forecast.plainTasks', key: 'forecast/plain-tasks' },
      { name: 'menu.forecast.create', key: 'forecast/create' },
      { name: 'menu.forecast.plainCreate', key: 'forecast/plain-create' },
      { name: 'menu.forecast.results', key: 'forecast/results' },
    ],
  },
  {
    name: 'menu.simulation',
    key: 'simulation',
    system: 'business',
    layer: 'primary',
    children: [
      { name: 'menu.simulation.tasks', key: 'simulation/tasks' },
      { name: 'menu.simulation.comparison', key: 'simulation/comparison' },
      { name: 'menu.simulation.executionPlans', key: 'simulation/execution-plans' },
      { name: 'menu.simulation.executionPlanEditor', key: 'simulation/execution-plan-editor' },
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
    ],
  },
  {
    name: 'menu.preparation',
    key: 'preparation',
    system: 'business',
    layer: 'primary',
    children: [
      { name: 'menu.waterMap', key: 'water/map' },
      { name: 'menu.preparation.designStorms', key: 'preparation/design-storms' },
      { name: 'menu.preparation.stormEvents', key: 'preparation/storm-events' },
      { name: 'menu.preparation.floodEvents', key: 'preparation/flood-events' },
      { name: 'menu.engineering.curves', key: 'engineering/curves' },
      { name: 'menu.engineering.regulations', key: 'engineering/regulations' },
      { name: 'menu.schemes', key: 'schemes/joint' },
      { name: 'menu.monitoring.rainfall', key: 'monitoring/rainfall' },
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

/** 菜单图标组件名（Font Awesome，见 assets/common/js/fa-icons.js） */
window.ArcoProRoutes.getIconComponent = function getIconComponent(key) {
  const root = key.split('/')[0]
  const map = {
    dashboard: 'icon-gauge',
    list: 'icon-list',
    spatial: 'icon-polygon',
    water: 'icon-map',
    monitoring: 'icon-rain',
    forecast: 'icon-water',
    simulation: 'icon-flow',
    field: 'icon-location',
    preparation: 'icon-clipboard',
    schemes: 'icon-sliders',
    engineering: 'icon-bridge',
    'engineering/curves': 'icon-chart-area',
    curves: 'icon-chart-area',
    portal: 'icon-apps',
    system: 'icon-settings',
    business: 'icon-settings',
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
  return walk(window.ArcoProRoutes, []) || []
}

/** VibePM Pro 统一契约导出（跨 Theme / Vibe Pack 扫描；Arco 运行时仍用 ArcoPro*） */
window.VibePMProPageHref = window.VibePMProPageHref || window.ArcoProPageHref
window.VibePMProRoutes = window.VibePMProRoutes || window.ArcoProRoutes


