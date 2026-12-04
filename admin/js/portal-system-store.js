/**
 * 统一门户与子应用系统管理的本地存储（原型示意数据）。
 * 门户（组织机构、统一用户、应用授权、菜单管理）与子应用系统管理（机构与科室、岗位、用户、角色分组、菜单）共用这一套数据：
 * 门户应用授权决定哪些用户可登录子应用；子应用新增／编辑／删除用户回写门户全量用户。
 * 页面只通过本模块读写，避免各页各存一套。门户自身的角色分组仍沿用该页示意数据，不在此存储。
 * 需在 locale.js、routes.js 之后加载（内置示例按现有菜单生成）。清空后调用 reset() 可恢复示例。
 */
;(function () {
  const PREFIX = 'yy.portalSystem.v1.'
  const KEYS = {
    orgs: PREFIX + 'orgs',
    users: PREFIX + 'users',
    apps: PREFIX + 'apps',
    portal: PREFIX + 'portal',
    appAuth: PREFIX + 'appAuth',
    appMgmt: PREFIX + 'appMgmt',
  }

  // 授权来源：org=所属机构在授权组织范围内；user=门户直接授权；sub_app=由该子应用新增；admin=子应用管理员
  const SOURCES = [
    { value: 'org', label: '组织授权', color: 'arcoblue' },
    { value: 'user', label: '用户授权', color: 'green' },
    { value: 'sub_app', label: '本应用新增', color: 'purple' },
    { value: 'admin', label: '应用管理员', color: 'orange' },
  ]

  function clone(value) {
    return JSON.parse(JSON.stringify(value))
  }

  function read(key) {
    try {
      const raw = window.localStorage.getItem(key)
      return raw ? JSON.parse(raw) : null
    } catch (error) {
      // file:// 或禁用存储时退回页面内存数据
      return null
    }
  }

  function write(key, value) {
    try {
      window.localStorage.setItem(key, JSON.stringify(value))
    } catch (error) {
      // 存储不可用时保留当前页面内的编辑结果
    }
    return value
  }

  function nowText() {
    const d = new Date()
    const p = (n) => String(n).padStart(2, '0')
    return d.getFullYear() + '-' + p(d.getMonth() + 1) + '-' + p(d.getDate()) + ' ' + p(d.getHours()) + ':' + p(d.getMinutes())
  }

  // 原型示意数据：市水利局 → 流域管理处 / 水库管理中心 / 信息化处 → 科室、管理所
  const ORG_SEED = [
    {
      key: 'org-root',
      title: '余姚市水利局',
      code: 'ORG-YY-001',
      sort: 1,
      status: 'enabled',
      createdAt: '2024-01-08 09:00',
      updatedAt: '2026-10-18 15:20',
      children: [
        {
          key: 'org-basin',
          title: '流域管理处',
          code: 'ORG-YY-100',
          sort: 1,
          status: 'enabled',
          createdAt: '2024-01-12 10:30',
          updatedAt: '2026-09-26 11:05',
          children: [
            { key: 'org-yj', title: '姚江流域科', code: 'ORG-YY-101', sort: 1, status: 'enabled', createdAt: '2024-01-15 14:10', updatedAt: '2026-11-02 09:40' },
            { key: 'org-cj', title: '慈江流域科', code: 'ORG-YY-102', sort: 2, status: 'enabled', createdAt: '2024-01-15 14:20', updatedAt: '2026-08-19 16:30' },
            { key: 'org-fx', title: '防洪调度科', code: 'ORG-YY-103', sort: 3, status: 'enabled', createdAt: '2024-02-02 09:15', updatedAt: '2026-11-06 17:12' },
          ],
        },
        {
          key: 'org-res',
          title: '水库管理中心',
          code: 'ORG-YY-200',
          sort: 2,
          status: 'enabled',
          createdAt: '2024-01-12 10:45',
          updatedAt: '2026-10-09 10:18',
          children: [
            { key: 'org-smh', title: '四明湖水库管理所', code: 'ORG-YY-201', sort: 1, status: 'enabled', createdAt: '2024-03-06 08:50', updatedAt: '2026-09-30 14:26' },
            { key: 'org-lh', title: '梁辉水库管理所', code: 'ORG-YY-202', sort: 2, status: 'disabled', createdAt: '2024-03-06 09:05', updatedAt: '2026-07-11 09:32' },
          ],
        },
        {
          key: 'org-it',
          title: '信息化处',
          code: 'ORG-YY-300',
          sort: 3,
          status: 'enabled',
          createdAt: '2024-04-18 13:40',
          updatedAt: '2026-10-21 15:50',
          children: [
            { key: 'org-data', title: '数据管理科', code: 'ORG-YY-301', sort: 1, status: 'enabled', createdAt: '2024-04-20 10:10', updatedAt: '2026-10-22 09:08' },
          ],
        },
      ],
    },
  ]

  // 原型示意数据：统一用户。roles 仅为门户角色（门户管理权限），子应用角色存放在各子应用的 userMembers
  const USER_SEED = [
    { id: 'u0', account: 'wangliqun', name: '王立群', phone: '13805741001', orgKey: 'org-fx', roles: ['门户管理员'], status: 'enabled', lastLoginAt: '2026-11-27 09:12', createdAt: '2024-04-08 09:00' },
    { id: 'u1', account: 'wangjg', name: '王建国', phone: '13805741002', orgKey: 'org-fx', roles: [], status: 'enabled', lastLoginAt: '2026-11-08 08:12', createdAt: '2024-05-12 09:30' },
    { id: 'u2', account: 'chenyw', name: '陈雨薇', phone: '13805741003', orgKey: 'org-fx', roles: [], status: 'enabled', lastLoginAt: '2026-11-08 07:55', createdAt: '2024-06-03 14:20' },
    { id: 'u3', account: 'shenlx', name: '沈立新', phone: '13805741004', orgKey: 'org-yj', roles: ['授权管理员'], status: 'enabled', lastLoginAt: '2026-11-07 18:40', createdAt: '2024-05-18 10:05' },
    { id: 'u4', account: 'zhoumin', name: '周敏', phone: '13805741005', orgKey: 'org-yj', roles: [], status: 'disabled', lastLoginAt: '2026-10-21 09:12', createdAt: '2024-07-22 16:45' },
    { id: 'u5', account: 'limy', name: '李明远', phone: '13805741006', orgKey: 'org-smh', roles: [], status: 'enabled', lastLoginAt: '2026-11-06 16:22', createdAt: '2024-08-09 08:40' },
    { id: 'u6', account: 'zhaoht', name: '赵海涛', phone: '13805741007', orgKey: 'org-smh', roles: [], status: 'locked', lastLoginAt: '2026-11-01 10:03', createdAt: '2024-08-15 11:15' },
    { id: 'u7', account: 'sunqian', name: '孙倩', phone: '13805741008', orgKey: 'org-data', roles: ['门户管理员'], status: 'enabled', lastLoginAt: '2026-11-08 09:02', createdAt: '2024-04-26 09:00' },
    { id: 'u8', account: 'wuxf', name: '吴晓峰', phone: '13805741009', orgKey: 'org-cj', roles: ['授权管理员'], status: 'enabled', lastLoginAt: '2026-11-05 14:18', createdAt: '2024-09-11 13:25' },
    { id: 'u9', account: 'zhengkai', name: '郑凯', phone: '13805741010', orgKey: 'org-lh', roles: [], status: 'disabled', lastLoginAt: '2026-09-28 11:30', createdAt: '2024-10-08 15:10' },
    { id: 'u10', account: 'huangll', name: '黄丽丽', phone: '13805741011', orgKey: 'org-data', roles: [], status: 'locked', lastLoginAt: '2026-10-30 15:44', createdAt: '2024-11-19 10:35' },
    { id: 'u11', account: 'xulf', name: '徐立峰', phone: '13805741012', orgKey: 'org-yj', roles: [], status: 'enabled', lastLoginAt: '2026-11-07 22:10', createdAt: '2025-01-06 09:20' },
    { id: 'u12', account: 'qianmy', name: '钱敏燕', phone: '13805741013', orgKey: 'org-it', roles: ['统计查看者'], status: 'enabled', lastLoginAt: '2026-11-04 08:36', createdAt: '2025-02-17 14:05' },
    // 由子应用新增并同步至门户的用户
    { id: 'u13', account: 'zhanghy', name: '张海燕', phone: '13805741014', orgKey: 'org-fx', roles: [], status: 'enabled', lastLoginAt: '2026-11-26 08:40', createdAt: '2026-11-20 10:12', sourceAppId: 'business' },
  ]

  // 子应用登记：与门户首页入口一一对应；configured=false 表示入口暂未配置，enabled=false 表示已停用
  const APP_SEED = [
    {
      key: 'business',
      name: '防洪调度业务平台',
      code: 'APP-BIZ',
      group: '业务应用',
      entryKey: 'business-admin',
      href: './dashboard.html',
      client: 'client-biz-work',
      sort: 1,
      enabled: true,
      configured: true,
      systemMgmt: true,
      remark: '洪水预报、调度方案、执行评估与业务配置的统一工作台。',
    },
    {
      key: 'twin-screen',
      name: '防洪调度大屏',
      code: 'APP-TWIN-SCREEN',
      group: '业务应用',
      entryKey: 'flood-dispatch-screen',
      href: '../大屏/态势总览/index.html',
      client: 'client-twin-screen',
      sort: 2,
      enabled: true,
      configured: true,
      systemMgmt: false,
      remark: '余姚市联合防洪调度决策大屏与态势总览。',
    },
    {
      key: 'north-drainage',
      name: '北排水路专题大屏',
      code: 'APP-NORTH-DRAINAGE',
      group: '业务应用',
      entryKey: 'north-drainage-screen',
      href: '',
      client: 'client-north-drainage',
      sort: 3,
      enabled: true,
      configured: false,
      systemMgmt: false,
      remark: '北排二期水路通道与沿程工程专题可视化大屏。',
    },
    {
      key: 'iot',
      name: '物联感知平台',
      code: 'APP-IOT-OPS',
      group: '公共支撑',
      entryKey: 'iot-platform',
      href: '',
      client: 'client-iot-ops',
      sort: 4,
      enabled: true,
      configured: false,
      systemMgmt: false,
      remark: '水情、工情感知设备接入与告警监测平台。',
    },
    {
      key: 'data',
      name: '数据整编平台',
      code: 'APP-DATA-WORK',
      group: '公共支撑',
      entryKey: 'data-platform',
      href: '',
      client: 'client-data-work',
      sort: 5,
      enabled: true,
      configured: false,
      systemMgmt: false,
      remark: '采集数据清洗、质量校核与资源目录管理平台。',
    },
    {
      key: 'knowledge',
      name: '水利知识平台',
      code: 'APP-KB-WORK',
      group: '公共支撑',
      entryKey: 'knowledge-platform',
      href: './kb-dashboard.html',
      client: 'client-kb-work',
      sort: 6,
      enabled: true,
      configured: true,
      systemMgmt: true,
      remark: '知识检索问答、六大知识库、图谱与知识加工沉淀平台。',
    },
    {
      key: 'model',
      name: '模型平台',
      code: 'APP-MODEL-ADMIN',
      group: '公共支撑',
      entryKey: 'model-platform',
      href: '',
      client: 'client-model-admin',
      sort: 7,
      enabled: true,
      configured: false,
      systemMgmt: false,
      remark: '水文水动力模型库与模型评估服务平台。',
    },
    {
      key: 'roaming',
      name: '工程漫游',
      code: 'APP-ROAMING',
      group: '其他入口',
      entryKey: 'engineering-roaming',
      href: '',
      client: 'client-roaming',
      sort: 8,
      enabled: true,
      configured: false,
      systemMgmt: false,
      remark: '重点工程三维场景漫游与空间信息查看。',
    },
    {
      key: 'gate',
      name: '闸站管控系统',
      code: 'APP-GATE-CTRL',
      group: '其他入口',
      entryKey: 'gate-control',
      href: '',
      client: 'client-gate-ctrl',
      sort: 9,
      enabled: true,
      configured: false,
      systemMgmt: false,
      remark: '闸站、泵站运行监视与管控系统。',
    },
  ]

  // 原型示意数据：应用授权
  const AUTH_SEED = {
    business: {
      orgGrants: [
        { id: 'g-biz-1', orgKey: 'org-fx', includeDescendants: true, grantedBy: 'u7', grantedAt: '2026-10-12 10:20', revokedAt: null },
        { id: 'g-biz-2', orgKey: 'org-yj', includeDescendants: true, grantedBy: 'u7', grantedAt: '2026-10-12 10:22', revokedAt: null },
        { id: 'g-biz-3', orgKey: 'org-smh', includeDescendants: false, grantedBy: 'u7', grantedAt: '2026-10-20 15:05', revokedAt: null },
      ],
      userGrants: [
        { id: 'ug-biz-1', userId: 'u3', source: 'portal', grantedBy: 'u7', grantedAt: '2026-10-13 09:40', revokedAt: null },
        { id: 'ug-biz-2', userId: 'u13', source: 'sub_app', grantedBy: 'u0', grantedAt: '2026-11-20 10:12', revokedAt: null },
      ],
      admins: [
        { userId: 'u0', grantedBy: 'u7', grantedAt: '2026-10-12 10:30', revokedAt: null },
        { userId: 'u1', grantedBy: 'u7', grantedAt: '2026-10-12 10:31', revokedAt: null },
      ],
    },
    'twin-screen': {
      orgGrants: [{ id: 'g-screen-1', orgKey: 'org-fx', includeDescendants: true, grantedBy: 'u7', grantedAt: '2026-10-12 10:25', revokedAt: null }],
      userGrants: [],
      admins: [],
    },
    knowledge: {
      orgGrants: [{ id: 'g-kb-1', orgKey: 'org-it', includeDescendants: true, grantedBy: 'u7', grantedAt: '2026-10-21 11:02', revokedAt: null }],
      userGrants: [{ id: 'ug-kb-1', userId: 'u0', source: 'portal', grantedBy: 'u7', grantedAt: '2026-10-21 11:06', revokedAt: null }],
      admins: [{ userId: 'u7', grantedBy: 'u0', grantedAt: '2026-10-21 11:05', revokedAt: null }],
    },
  }

  // 门户登记的统计模块目录（按菜单一级模块归并），子应用菜单映射到这里
  const BUSINESS_MODULES = [
    { code: 'MOD-DUTY', name: '值班协同模块' },
    { code: 'MOD-WMAP', name: '水利一张图模块' },
    { code: 'MOD-MON', name: '水情监测模块' },
    { code: 'MOD-FX', name: '防汛调度模块' },
    { code: 'MOD-FIELD', name: '现场执行模块' },
    { code: 'MOD-SPATIAL', name: '空间关系模块' },
    { code: 'MOD-ENG', name: '工程档案模块' },
    { code: 'MOD-PREP', name: '数据准备模块' },
    { code: 'MOD-SCH', name: '调度参数模块' },
    { code: 'MOD-SYS', name: '系统管理模块' },
  ]
  const BUSINESS_MODULE_BY_TOP = {
    dashboard: 'MOD-DUTY',
    water: 'MOD-WMAP',
    monitoring: 'MOD-MON',
    forecast: 'MOD-FX',
    simulation: 'MOD-FX',
    field: 'MOD-FIELD',
    spatial: 'MOD-SPATIAL',
    engineering: 'MOD-ENG',
    preparation: 'MOD-PREP',
    schemes: 'MOD-SCH',
    system: 'MOD-SYS',
  }
  const KNOWLEDGE_MODULES = [
    { code: 'MOD-KB-SEARCH', name: '检索问答模块' },
    { code: 'MOD-KB-LIB', name: '知识库管理模块' },
    { code: 'MOD-KB-GRAPH', name: '知识图谱模块' },
  ]
  const KNOWLEDGE_MODULE_BY_TOP = {
    'kb-dashboard': 'MOD-KB-SEARCH',
    'kb-search': 'MOD-KB-SEARCH',
    'kb-library': 'MOD-KB-LIB',
    'kb-process': 'MOD-KB-LIB',
    'kb-graph': 'MOD-KB-GRAPH',
    'kb/service-settings': 'MOD-KB-LIB',
  }
  const PORTAL_MODULES = [
    { code: 'MOD-PORTAL-HOME', name: '门户首页模块', enabled: true },
    { code: 'MOD-ORG', name: '组织与角色模块', enabled: true },
    { code: 'MOD-PORTAL-CFG', name: '门户配置模块', enabled: true },
    { code: 'MOD-PORTAL-STAT', name: '统计与审计模块', enabled: true },
  ]
  const EXTRA_APP_MODULES = {
    data: [
      { code: 'MOD-DATA-IN', name: '数据接入模块', enabled: true },
      { code: 'MOD-DATA-QC', name: '质量校核模块', enabled: true },
    ],
    iot: [
      { code: 'MOD-IOT-DEV', name: '设备管理模块', enabled: true },
      { code: 'MOD-IOT-ALARM', name: '告警监测模块', enabled: true },
    ],
    model: [{ code: 'MOD-MODEL-LIB', name: '模型库模块', enabled: true }],
  }
  const PORTAL_MODULE_BY_KEY = {
    'portal/home': 'MOD-PORTAL-HOME',
    'portal/organizations': 'MOD-ORG',
    'portal/users': 'MOD-ORG',
    'portal/app-auth': 'MOD-ORG',
    'portal/role-groups': 'MOD-ORG',
    'portal/catalog': 'MOD-PORTAL-CFG',
    'portal/sessions': 'MOD-PORTAL-CFG',
    'portal/operation-logs': 'MOD-PORTAL-STAT',
    'portal/statistics': 'MOD-PORTAL-STAT',
  }

  /**
   * 按现有菜单路由生成菜单示例：有子项的一级作为目录，其余为页面。
   * moduleOf(一级路由 key, 页面 key) 返回该页面映射的统计模块
   */
  function seedMenus(systemKey, codePrefix, moduleOf) {
    const locale = (window.ArcoProLocale && window.ArcoProLocale.menu) || {}
    const hrefs = window.ArcoProPageHref || {}
    const menus = []
    ;(window.ArcoProRoutes || [])
      .filter((route) => (route.system || 'business') === systemKey)
      .forEach((route, index) => {
        const push = (id, parentId, name, type, key, sort) =>
          menus.push({
            id,
            parentId,
            name,
            type,
            route: type === 'entry' ? hrefs[key] || '' : '',
            moduleCode: moduleOf(route.key, key),
            code: (codePrefix + '-' + key).toUpperCase(),
            sort,
            enabled: true,
          })
        if (Array.isArray(route.children) && route.children.length) {
          push(route.key, '', locale[route.name] || route.name, 'dir', route.key, index + 1)
          route.children.forEach((child, ci) => push(child.key, route.key, locale[child.name] || child.name, 'entry', child.key, ci + 1))
        } else {
          push(route.key, '', locale[route.name] || route.name, 'entry', route.key, index + 1)
        }
      })
    return menus
  }

  /**
   * 功能权限目录（原型示意数据，最终权限点待业务方确认）：
   * 按页面路由 key 登记该页面内现有的写操作 [功能 code, 名称]，构成角色「菜单授权」树的第三级。
   * 未登记的页面（含菜单管理中新增的自定义菜单）只显示为页面节点，不带功能。
   */
  const FUNC_CATALOG = {
    // 防洪调度业务平台
    business: {
      'monitoring/bindings': [['create', '新增'], ['edit', '编辑'], ['delete', '删除']],
      'monitoring/rainfall': [['export', '导出']],
      'forecast/tasks': [['launch', '发起预报'], ['delete', '删除']],
      'forecast/plain-tasks': [['launch', '发起预报']],
      'forecast/create': [['saveDraft', '保存草稿'], ['submit', '提交计算'], ['import', '导入过程']],
      'forecast/plain-create': [['saveDraft', '保存草稿'], ['submit', '提交计算'], ['import', '导入过程']],
      'forecast/results': [['export', '导出'], ['adopt', '正式采用'], ['retry', '登记重试']],
      'simulation/tasks': [['create', '新建模拟'], ['remove', '移除']],
      'simulation/comparison': [['genPlan', '生成执行方案'], ['confirm', '确认推荐']],
      'simulation/execution-plans': [
        ['create', '新建方案'],
        ['submitReview', '提交审核'],
        ['review', '审核'],
        ['deliver', '确认交付'],
        ['newVersion', '新建版本'],
      ],
      'simulation/execution-plan-editor': [
        ['edit', '编辑方案'],
        ['submitReview', '提交审核'],
        ['review', '审核'],
        ['deliver', '确认交付'],
        ['newVersion', '新建版本'],
      ],
      'field/warning-release': [['create', '新增'], ['delete', '删除']],
      'field/typhoon': [['create', '新增'], ['edit', '编辑'], ['delete', '删除']],
      'field/briefing': [['generate', '生成简报'], ['edit', '编辑'], ['delete', '删除'], ['download', '下载']],
      'field/response': [['start', '启动响应'], ['adjust', '调整等级'], ['end', '结束响应'], ['feedback', '提交反馈']],
      'field/dispatch': [['issue', '下达指令'], ['feedback', '提交反馈']],
      'field/urban-flood': [['create', '新增'], ['edit', '修改'], ['copy', '复制'], ['delete', '删除']],
      'field/flash-flood': [['create', '新增'], ['edit', '修改'], ['copy', '复制'], ['delete', '删除']],
      'field/construction': [['create', '新增'], ['edit', '修改'], ['copy', '复制'], ['delete', '删除']],
      'field/rescue': [['register', '登记险情'], ['update', '更新进展']],
      'spatial/township': [['edit', '编辑'], ['delete', '删除']],
      'spatial/basin': [['edit', '编辑'], ['delete', '删除']],
      'spatial/river': [['edit', '编辑'], ['delete', '删除']],
      'spatial/section': [['edit', '编辑'], ['delete', '删除']],
      'spatial/river-zone': [['edit', '编辑'], ['delete', '删除']],
      'spatial/zones': [['edit', '编辑'], ['delete', '删除']],
      'engineering/reservoir': [['create', '新增'], ['edit', '编辑'], ['disable', '停用'], ['maintain', '资料维护']],
      'engineering/sluice': [['create', '新增'], ['edit', '编辑'], ['disable', '停用'], ['maintain', '资料维护']],
      'engineering/pump': [['create', '新增'], ['edit', '编辑'], ['disable', '停用'], ['maintain', '资料维护']],
      'engineering/levee': [['create', '新增'], ['edit', '编辑'], ['disable', '停用'], ['maintain', '资料维护']],
      'engineering/regulations': [['upload', '上传规程'], ['extract', '摘录规则']],
      'preparation/rules': [['edit', '编辑配置'], ['import', '导入']],
      'preparation/inflow': [['create', '新增'], ['edit', '编辑'], ['delete', '删除'], ['import', '导入']],
      'preparation/design-storms': [['create', '新增'], ['edit', '编辑'], ['delete', '删除'], ['import', '导入'], ['generate', '生成过程']],
      'preparation/storm-events': [['create', '新增'], ['edit', '编辑'], ['import', '导入'], ['calcAreaRain', '计算面雨量']],
      'preparation/flood-events': [['create', '新增'], ['edit', '编辑'], ['delete', '删除'], ['import', '导入']],
      'schemes/single': [['create', '新增'], ['edit', '编辑'], ['delete', '删除']],
      'schemes/joint': [['create', '新增'], ['edit', '编辑'], ['delete', '删除']],
      'system/orgs': [['create', '新增'], ['edit', '编辑'], ['disable', '停用']],
      'system/positions': [['create', '新增'], ['edit', '编辑'], ['delete', '删除']],
      'system/users': [['create', '新增'], ['edit', '编辑'], ['delete', '删除']],
      'system/roles': [['create', '新增'], ['edit', '编辑'], ['disable', '停用'], ['auth', '菜单授权'], ['member', '成员管理']],
      'system/menus': [['create', '新增'], ['edit', '编辑'], ['disable', '停用']],
    },
    // 统一门户（仅门户自身页面）
    portal: {
      'portal/organizations': [['create', '新增'], ['edit', '编辑'], ['delete', '删除']],
      'portal/users': [['create', '新增'], ['edit', '编辑'], ['resetPwd', '密码重置']],
      'portal/app-auth': [
        ['createApp', '新增平台'],
        ['editApp', '编辑平台'],
        ['grantOrg', '授权组织'],
        ['grantUser', '授权用户'],
        ['setAdmin', '指定管理员'],
        ['revoke', '撤销授权'],
      ],
      'portal/role-groups': [['create', '新增'], ['edit', '编辑'], ['disable', '停用'], ['auth', '菜单授权'], ['member', '成员管理']],
      'portal/catalog': [['create', '新增'], ['edit', '编辑'], ['disable', '停用'], ['delete', '删除']],
      'portal/sessions': [['revoke', '撤销会话']],
      'portal/operation-logs': [['export', '导出']],
      'portal/statistics': [['export', '导出']],
    },
  }

  // 业务数据范围示意（沿用原业务权限页的流域 / 工程范围）
  const SCOPE_TREE = [
    {
      key: 'basin:yaojiang',
      title: '姚江流域',
      children: [
        { key: 'eng:siminghu', title: '四明湖水库' },
        { key: 'eng:lianghui', title: '梁辉水库' },
        { key: 'eng:shushan', title: '蜀山大闸' },
        { key: 'eng:lianghui-pump', title: '梁辉泵站' },
      ],
    },
    {
      key: 'basin:cijiang',
      title: '慈江流域',
      children: [
        { key: 'eng:cijiang-gate', title: '慈江节制闸' },
        { key: 'eng:henghe-pump', title: '横河泵站' },
      ],
    },
  ]

  // 原型示意数据：子应用自维护的岗位。orgKey 为所属机构单位（必填），deptId 为所属科室（空表示待分配），
  // userIds 为关联人员（取门户已授权本应用的用户），roleId 为「保存并创建角色」同步生成的角色
  const POSITION_SEED = [
    {
      id: 'pos-001', name: '防汛值班员', type: '值班岗', orgKey: 'org-fx', deptId: 'dept-fx-01',
      isProperty: false, isConcurrent: true, userIds: ['u1'], roleId: '', createdAt: '2026-06-10 09:30',
      entryRequirements: '具备水利工程或水文水资源相关专业大专及以上学历；熟悉防汛值班工作规程与会商流程；能熟练使用本平台开展水雨情监视与信息报送。',
      duties: '承担汛期 24 小时值班，监视水雨情、工情与预警信息；接报并登记值班事件，按预案转办至责任科室；汇总值班日志并做好交接班记录。',
    },
    {
      id: 'pos-002', name: '调度值班长', type: '管理岗', orgKey: 'org-fx', deptId: 'dept-fx-01',
      isProperty: false, isConcurrent: false, userIds: ['u0'], roleId: '', createdAt: '2026-06-10 09:35',
      entryRequirements: '具备水利工程相关专业本科及以上学历；从事防汛调度工作 3 年以上；熟悉水库、闸泵联合调度规程。',
      duties: '负责值班期间的调度指挥，组织水雨情会商；审核值班信息报送内容；在授权范围内下达调度指令并跟踪执行反馈。',
    },
    {
      id: 'pos-003', name: '预报研判员', type: '专业技术岗', orgKey: 'org-fx', deptId: 'dept-fx-02',
      isProperty: false, isConcurrent: false, userIds: ['u2', 'u13'], roleId: '', createdAt: '2026-06-10 09:40',
      entryRequirements: '具备水文与水资源工程相关专业本科及以上学历；掌握水文预报模型与调度计算方法；能独立完成预报方案编制。',
      duties: '编报洪水预报与调度方案，开展预演推演；复核预报成果并提交审核；跟踪预报误差，参与预报方案复盘。',
    },
    {
      id: 'pos-004', name: '水情分析员', type: '专业技术岗', orgKey: 'org-fx', deptId: 'dept-fx-02',
      isProperty: false, isConcurrent: true, userIds: [], roleId: '', createdAt: '2026-06-10 09:45',
      entryRequirements: '具备水文、水利相关专业大专及以上学历；熟悉水雨情整编规范；能熟练使用统计分析工具。',
      duties: '开展场次洪水水情分析，编制水情简报；维护雨量站权重与下垫面初值等预报准备参数。',
    },
    {
      id: 'pos-005', name: '闸站运行工', type: '工勤技能岗', orgKey: 'org-yj', deptId: 'dept-yj-01',
      isProperty: true, isConcurrent: false, userIds: ['u11'], roleId: '', createdAt: '2026-06-10 09:50',
      entryRequirements: '具备机电或水利相关专业中职及以上学历；持有相关特种作业操作证；有闸门启闭设备操作经验。',
      duties: '按调度指令操作闸门启闭并记录开度过程；开展设备巡检与日常保养；发现设备异常及时上报。',
    },
    {
      id: 'pos-006', name: '闸站值守员', type: '工勤技能岗', orgKey: 'org-yj', deptId: 'dept-yj-01',
      isProperty: true, isConcurrent: true, userIds: ['u3'], roleId: '', createdAt: '2026-06-10 09:55',
      entryRequirements: '熟悉闸站值守制度与报汛要求；能正确读取水位、流量等监测数据。',
      duties: '承担闸站现场值守，按时报送水雨情；看管站区设施设备，登记出入人员。',
    },
    {
      id: 'pos-007', name: '水库巡查员', type: '工勤技能岗', orgKey: 'org-smh', deptId: 'dept-smh-01',
      isProperty: true, isConcurrent: false, userIds: ['u5'], roleId: '', createdAt: '2026-06-10 10:00',
      entryRequirements: '具备水利相关专业中职及以上学历或从事水库管理 2 年以上；熟悉大坝安全巡查要点。',
      duties: '按频次开展坝体、溢洪道、输水设施巡查并填报巡查记录；发现险情第一时间上报并做好先期处置。',
    },
    {
      id: 'pos-008', name: '库区管理员', type: '管理岗', orgKey: 'org-smh', deptId: 'dept-smh-01',
      isProperty: false, isConcurrent: false, userIds: [], roleId: '', createdAt: '2026-06-10 10:05',
      entryRequirements: '具备水利工程相关专业大专及以上学历；从事水库运行管理 3 年以上。',
      duties: '组织水库日常运行管理，审核巡查与维修养护记录；汛期参与水库调度会商。',
    },
    {
      id: 'pos-009', name: '调度科负责人', type: '管理岗', orgKey: 'org-fx', deptId: '',
      isProperty: false, isConcurrent: false, userIds: [], roleId: '', createdAt: '2026-06-10 10:10',
      entryRequirements: '具备水利工程相关专业本科及以上学历；从事防汛调度工作 5 年以上。',
      duties: '主持防洪调度科日常工作；组织编制调度方案与应急预案；负责调度指令签发前的审核。',
    },
    {
      id: 'pos-010', name: '信息化运维员', type: '专业技术岗', orgKey: 'org-data', deptId: '',
      isProperty: false, isConcurrent: true, userIds: [], roleId: '', createdAt: '2026-06-10 10:15',
      entryRequirements: '具备计算机相关专业大专及以上学历；熟悉服务器、网络与数据库运维。',
      duties: '负责平台运行环境与数据同步链路的日常运维；处理用户反馈的系统问题。',
    },
  ]

  function emptyMgmt() {
    return { modules: [], menus: [], depts: [], positions: [], roleGroups: [], userMembers: {}, scopeTree: SCOPE_TREE }
  }

  /** 子应用系统管理示例：机构单位下挂科室，角色组沿用原门户角色组的结构 */
  function seedMgmt(appKey) {
    const mgmt = emptyMgmt()
    if (appKey === 'business') {
      mgmt.modules = clone(BUSINESS_MODULES)
      mgmt.menus = seedMenus('business', 'BIZ', (topKey) => BUSINESS_MODULE_BY_TOP[topKey] || '')
      // 按一级模块取页面菜单：目录下的页面，以及本身即一级的页面（如 water/map）
      const leaves = (topKeys, except) =>
        mgmt.menus
          .filter((menu) => {
            if (menu.type !== 'entry') return false
            const top = menu.parentId || menu.id.split('/')[0]
            return topKeys.indexOf(top) > -1 && (except || []).indexOf(menu.id) === -1
          })
          .map((menu) => menu.id)
      const full = ['dashboard', 'water', 'monitoring', 'forecast', 'simulation', 'field']
      // 页面下已登记的功能权限 key；except 为排除的功能 code
      const funcsOf = (topKeys, except) =>
        mgmt.menus
          .filter((menu) => menu.type === 'entry' && topKeys.indexOf(menu.parentId || menu.id.split('/')[0]) > -1)
          .reduce((out, menu) => out.concat((FUNC_CATALOG.business[menu.id] || []).map(([code]) => menu.id + ':' + code)), [])
          .filter((key) => (except || []).indexOf(key.slice(key.lastIndexOf(':') + 1)) === -1)
      // 预报调度员可编制与提交，不含审核类功能；调度审批人只保留审批类功能
      const compileFuncs = funcsOf(full, ['review', 'deliver'])
      const approveFuncs = funcsOf(full).filter((key) =>
        [':review', ':deliver', ':adopt', ':confirm'].some((suffix) => key.endsWith(suffix))
      )
      mgmt.depts = [
        { id: 'dept-fx-01', orgKey: 'org-fx', name: '调度值班室', code: 'DEPT-FX-01', sort: 1, status: 'enabled' },
        { id: 'dept-fx-02', orgKey: 'org-fx', name: '预报研判室', code: 'DEPT-FX-02', sort: 2, status: 'enabled' },
        { id: 'dept-yj-01', orgKey: 'org-yj', name: '姚江闸站运维班', code: 'DEPT-YJ-01', sort: 1, status: 'enabled' },
        { id: 'dept-smh-01', orgKey: 'org-smh', name: '水库运行班', code: 'DEPT-SMH-01', sort: 1, status: 'enabled' },
      ]
      mgmt.positions = clone(POSITION_SEED)
      mgmt.roleGroups = [
        {
          id: 'rg-fx',
          name: '防汛调度组',
          code: 'GRP-FX-01',
          validity: 'permanent',
          start: '',
          end: '',
          enabled: true,
          createdAt: '2026-03-12 09:20',
          remark: '防汛值班、预报会商与调度指令审批人员的默认角色组。',
          roles: [
            { id: 'r-fc-01', name: '预报调度员', code: 'ROLE-FC-01', enabled: true, remark: '负责水情预报与调度方案编制。', menuKeys: leaves(full), funcKeys: compileFuncs, dataScope: { type: 'basin', keys: ['basin:yaojiang'] } },
            { id: 'r-fc-02', name: '调度审批人', code: 'ROLE-FC-02', enabled: true, remark: '负责调度指令复核与审批。', menuKeys: leaves(full, ['forecast/create', 'forecast/plain-create']), funcKeys: approveFuncs, dataScope: { type: 'basin', keys: ['basin:yaojiang', 'basin:cijiang'] } },
            { id: 'r-fc-03', name: '水情值班员', code: 'ROLE-FC-03', enabled: false, remark: '值班期间查看水情。', menuKeys: leaves(['dashboard', 'water', 'monitoring', 'field']), dataScope: { type: 'basin', keys: ['basin:yaojiang'] } },
          ],
        },
        {
          id: 'rg-eng',
          name: '工程档案组',
          code: 'GRP-ENG-02',
          validity: 'permanent',
          start: '',
          end: '',
          enabled: true,
          createdAt: '2026-04-03 10:15',
          remark: '空间与工程档案资料维护人员。',
          roles: [
            { id: 'r-eng-01', name: '资产管理员', code: 'ROLE-ENG-01', enabled: true, remark: '维护工程台账与巡查记录。', menuKeys: leaves(['spatial', 'engineering']), funcKeys: funcsOf(['spatial', 'engineering']), dataScope: { type: 'engineering', keys: ['eng:siminghu', 'eng:lianghui', 'eng:shushan'] } },
          ],
        },
        {
          id: 'rg-prep',
          name: '数据准备组',
          code: 'GRP-PREP-03',
          validity: 'range',
          start: '2026-01-01',
          end: '2026-12-31',
          enabled: true,
          createdAt: '2026-01-05 11:08',
          remark: '数据准备与调度参数维护人员，按年度授权。',
          roles: [
            { id: 'r-prep-01', name: '数据管理员', code: 'ROLE-PREP-01', enabled: true, remark: '维护参数预设、暴雨资料与调度参数。', menuKeys: leaves(['preparation', 'schemes']), funcKeys: funcsOf(['preparation', 'schemes']), dataScope: { type: 'all', keys: [] } },
          ],
        },
        {
          id: 'rg-sys',
          name: '系统管理组',
          code: 'GRP-SYS-04',
          validity: 'permanent',
          start: '',
          end: '',
          enabled: true,
          createdAt: '2026-05-20 14:30',
          remark: '本应用系统管理人员。',
          roles: [
            { id: 'r-sys-01', name: '系统管理员', code: 'ROLE-SYS-01', enabled: true, remark: '维护机构科室、用户、角色与菜单。', menuKeys: leaves(['system']), funcKeys: funcsOf(['system']), dataScope: { type: 'all', keys: [] } },
          ],
        },
      ]
      mgmt.userMembers = {
        u0: { deptId: 'dept-fx-01', roleIds: ['r-sys-01', 'r-fc-01'], joinedAt: '2026-05-20 14:32' },
        u1: { deptId: 'dept-fx-01', roleIds: ['r-fc-01'], joinedAt: '2026-03-12 09:40' },
        u2: { deptId: 'dept-fx-02', roleIds: ['r-fc-03'], joinedAt: '2026-03-12 09:42' },
        u3: { deptId: 'dept-yj-01', roleIds: ['r-fc-02'], joinedAt: '2026-03-12 09:44' },
        u5: { deptId: 'dept-smh-01', roleIds: ['r-fc-03'], joinedAt: '2026-03-20 10:05' },
        u11: { deptId: 'dept-yj-01', roleIds: ['r-fc-01'], joinedAt: '2026-04-02 15:20' },
        u13: { deptId: 'dept-fx-02', roleIds: ['r-fc-01'], joinedAt: '2026-11-20 10:12' },
      }
    } else if (appKey === 'knowledge') {
      mgmt.modules = clone(KNOWLEDGE_MODULES)
      mgmt.menus = seedMenus('knowledge', 'KB', (topKey) => KNOWLEDGE_MODULE_BY_TOP[topKey] || '')
    } else if (EXTRA_APP_MODULES[appKey]) {
      mgmt.modules = clone(EXTRA_APP_MODULES[appKey])
    }
    return mgmt
  }

  function seedPortal() {
    return {
      modules: clone(PORTAL_MODULES),
      menus: seedMenus('portal', 'PT', (topKey, pageKey) => PORTAL_MODULE_BY_KEY[pageKey] || ''),
    }
  }

  function emptyAuth() {
    return { orgGrants: [], userGrants: [], admins: [] }
  }

  /** 首次使用时写入示例；已存在则不覆盖 */
  function seed(key, fallback) {
    if (read(key) === null) write(key, typeof fallback === 'function' ? fallback() : fallback)
    return read(key)
  }

  // ---------- 组织机构（门户权威，下发各子应用） ----------

  function loadOrgs() {
    return clone(seed(KEYS.orgs, ORG_SEED))
  }

  function saveOrgs(tree) {
    return write(KEYS.orgs, clone(tree))
  }

  function findOrg(nodes, key) {
    for (let i = 0; i < nodes.length; i += 1) {
      const node = nodes[i]
      if (node.key === key) return node
      if (node.children) {
        const hit = findOrg(node.children, key)
        if (hit) return hit
      }
    }
    return null
  }

  function collectKeys(node) {
    const keys = [node.key]
    ;(node.children || []).forEach((child) => keys.push(...collectKeys(child)))
    return keys
  }

  /** 从根到该组织的 key 路径；不存在时返回空数组 */
  function orgKeyPath(nodes, key, trail) {
    const base = trail || []
    for (let i = 0; i < nodes.length; i += 1) {
      const node = nodes[i]
      if (node.key === key) return base.concat(node.key)
      if (node.children) {
        const hit = orgKeyPath(node.children, key, base.concat(node.key))
        if (hit.length) return hit
      }
    }
    return []
  }

  function orgLabel(key) {
    const node = findOrg(loadOrgs(), key)
    return node ? node.title : '—'
  }

  /** 组织全路径文字，如“余姚市水利局 / 流域管理处 / 防洪调度科” */
  function orgPathText(key) {
    const nodes = loadOrgs()
    return orgKeyPath(nodes, key)
      .map((k) => (findOrg(nodes, k) || {}).title || k)
      .join(' / ')
  }

  // ---------- 统一用户（门户全量用户主数据） ----------

  function loadUsers() {
    const seededById = {}
    USER_SEED.forEach((user) => {
      seededById[user.id] = user
    })
    // 已写入本地的旧示例没有电话，按示例账号补回，避免必填项在编辑时为空
    return clone(seed(KEYS.users, USER_SEED)).map((user) => {
      if (String(user.phone || '').trim()) return user
      const seeded = seededById[user.id]
      return { ...user, phone: (seeded && seeded.phone) || '' }
    })
  }

  function saveUsers(list) {
    return write(KEYS.users, clone(list))
  }

  function getUser(userId) {
    return loadUsers().find((user) => user.id === userId) || null
  }

  /** 账号唯一性与必填项以门户校验为准；sourceAppId 表示由该子应用新增 */
  function createUser(input) {
    const account = String(input.account || '').trim()
    const name = String(input.name || '').trim()
    const phone = String(input.phone || '').trim()
    if (!account) return { ok: false, message: '请输入账号' }
    if (!name) return { ok: false, message: '请输入姓名' }
    if (!phone) return { ok: false, message: '请输入电话' }
    if (!findOrg(loadOrgs(), input.orgKey)) return { ok: false, message: '所属组织机构无效' }
    const users = loadUsers()
    if (users.some((user) => String(user.account || '').toLowerCase() === account.toLowerCase())) {
      return { ok: false, message: '账号已存在' }
    }
    const user = {
      id: 'u-' + Date.now(),
      account,
      name,
      phone,
      orgKey: input.orgKey,
      roles: [],
      status: input.status || 'enabled',
      lastLoginAt: '—',
      createdAt: nowText(),
    }
    if (input.sourceAppId) user.sourceAppId = input.sourceAppId
    saveUsers([user].concat(users))
    return { ok: true, user }
  }

  function updateUser(userId, patch) {
    let next = null
    const users = loadUsers().map((user) => {
      if (user.id !== userId) return user
      next = { ...user, ...patch }
      return next
    })
    if (next) saveUsers(users)
    return next
  }

  // ---------- 平台 / 子应用登记（门户应用授权统一维护） ----------

  function normalizeApp(app, index, seededByKey) {
    const seeded = (seededByKey && seededByKey[app.key]) || {}
    const href = String(app.href != null ? app.href : seeded.href || '').trim()
    return {
      ...seeded,
      ...app,
      code: String(app.code || seeded.code || ('APP-' + String(app.key || '').toUpperCase())).trim(),
      group: app.group || seeded.group || '业务应用',
      entryKey: app.entryKey || seeded.entryKey || app.key,
      href,
      client: String(app.client != null ? app.client : seeded.client || '').trim(),
      sort: Number(app.sort != null ? app.sort : seeded.sort || index + 1) || index + 1,
      enabled: app.enabled !== undefined ? app.enabled !== false : seeded.enabled !== false,
      configured: app.configured !== undefined ? !!app.configured : Boolean(href),
      remark: String(app.remark != null ? app.remark : seeded.remark || '').trim(),
    }
  }

  function listApps() {
    const seededByKey = {}
    APP_SEED.forEach((app) => {
      seededByKey[app.key] = app
    })
    return clone(seed(KEYS.apps, APP_SEED))
      .map((app, index) => normalizeApp(app, index, seededByKey))
      .sort((a, b) => (a.sort || 0) - (b.sort || 0))
  }

  function saveApps(list) {
    return write(KEYS.apps, clone(list))
  }

  function getApp(appKey) {
    return listApps().find((app) => app.key === appKey) || null
  }

  /** 新增平台 / 子应用：编码全平台唯一，入口地址非空时视为已配置 */
  function createApp(input) {
    const name = String(input.name || '').trim()
    const code = String(input.code || '').trim()
    const group = String(input.group || '业务应用').trim() || '业务应用'
    const href = String(input.href || '').trim()
    const client = String(input.client || '').trim()
    const remark = String(input.remark || '').trim()
    if (!name) return { ok: false, message: '请输入平台名称' }
    if (!code) return { ok: false, message: '请输入平台编码' }
    const apps = listApps()
    if (apps.some((app) => String(app.code || '').toLowerCase() === code.toLowerCase())) {
      return { ok: false, message: '平台编码已存在' }
    }
    const key = 'app-' + Date.now()
    const app = {
      key,
      name,
      code,
      group,
      entryKey: key,
      href,
      client,
      sort: Number(input.sort) || apps.length + 1,
      enabled: input.enabled !== false,
      configured: Boolean(href),
      systemMgmt: false,
      remark,
    }
    saveApps(apps.concat(app))
    return { ok: true, app }
  }

  /** 编辑平台 / 子应用：保留历史编码不修改 */
  function updateApp(appKey, patch) {
    const apps = listApps()
    const target = apps.find((app) => app.key === appKey)
    if (!target) return { ok: false, message: '平台不存在' }
    const name = patch.name !== undefined ? String(patch.name || '').trim() : target.name
    if (!name) return { ok: false, message: '请输入平台名称' }
    const href = patch.href !== undefined ? String(patch.href || '').trim() : target.href
    const next = {
      ...target,
      name,
      group: patch.group !== undefined ? String(patch.group || target.group).trim() : target.group,
      href,
      configured: Boolean(href),
      client: patch.client !== undefined ? String(patch.client || '').trim() : target.client,
      sort: patch.sort !== undefined ? Number(patch.sort) || target.sort : target.sort,
      enabled: patch.enabled !== undefined ? patch.enabled !== false : target.enabled,
      remark: patch.remark !== undefined ? String(patch.remark || '').trim() : target.remark,
    }
    saveApps(apps.map((app) => (app.key === appKey ? next : app)))
    return { ok: true, app: next }
  }

  function toggleAppEnabled(appKey, enabled) {
    return updateApp(appKey, { enabled: enabled !== false })
  }

  /** 原型内以 admin 登录；按账号对应到统一用户，用于计算当前用户的授权应用 */
  function currentUserId() {
    const info = (window.AdminAuth && AdminAuth.getUserInfo && AdminAuth.getUserInfo()) || {}
    const user = loadUsers().find((item) => item.account === info.account)
    return user ? user.id : 'u0'
  }

  // ---------- 应用授权（门户维护） ----------

  function loadAuth(appKey) {
    const all = seed(KEYS.appAuth, AUTH_SEED) || {}
    return clone(all[appKey] || emptyAuth())
  }

  function saveAuth(appKey, data) {
    const all = seed(KEYS.appAuth, AUTH_SEED) || {}
    all[appKey] = clone(data)
    write(KEYS.appAuth, all)
    return clone(data)
  }

  /** 机构单位是否落在任一有效组织授权范围内 */
  function isOrgCovered(auth, orgKey) {
    const path = orgKeyPath(loadOrgs(), orgKey)
    if (!path.length) return false
    return (auth.orgGrants || []).some(
      (grant) => !grant.revokedAt && path.indexOf(grant.orgKey) > -1 && (grant.orgKey === orgKey || grant.includeDescendants)
    )
  }

  function sourcesOf(appKey, userId) {
    const user = getUser(userId)
    if (!user) return []
    const auth = loadAuth(appKey)
    const out = []
    if (user.orgKey && isOrgCovered(auth, user.orgKey)) out.push('org')
    ;(auth.userGrants || []).forEach((grant) => {
      if (grant.userId === userId && !grant.revokedAt && out.indexOf('user') === -1 && grant.source !== 'sub_app') out.push('user')
      if (grant.userId === userId && !grant.revokedAt && grant.source === 'sub_app' && out.indexOf('sub_app') === -1) out.push('sub_app')
    })
    if ((auth.admins || []).some((item) => item.userId === userId && !item.revokedAt)) out.push('admin')
    return out
  }

  function isUserAuthorized(appKey, userId) {
    return sourcesOf(appKey, userId).length > 0
  }

  function authorizedUserIds(appKey) {
    return loadUsers()
      .filter((user) => isUserAuthorized(appKey, user.id))
      .map((user) => user.id)
  }

  function authorizedAppsOfUser(userId) {
    return listApps().filter((app) => isUserAuthorized(app.key, userId))
  }

  function appSummary(appKey) {
    const auth = loadAuth(appKey)
    return {
      orgCount: (auth.orgGrants || []).filter((grant) => !grant.revokedAt).length,
      userCount: (auth.userGrants || []).filter((grant) => !grant.revokedAt).length,
      adminCount: (auth.admins || []).filter((item) => !item.revokedAt).length,
      authorizedCount: authorizedUserIds(appKey).length,
    }
  }

  function grantOrg(appKey, payload) {
    const auth = loadAuth(appKey)
    const orgKey = payload.orgKey
    if (!findOrg(loadOrgs(), orgKey)) return { ok: false, message: '请选择组织机构' }
    if ((auth.orgGrants || []).some((grant) => !grant.revokedAt && grant.orgKey === orgKey)) {
      return { ok: false, message: '该组织已授权' }
    }
    auth.orgGrants.push({
      id: 'g-' + Date.now(),
      orgKey,
      includeDescendants: !!payload.includeDescendants,
      grantedBy: payload.by || currentUserId(),
      grantedAt: nowText(),
      revokedAt: null,
    })
    saveAuth(appKey, auth)
    return { ok: true, auth }
  }

  function revokeOrgGrant(appKey, grantId) {
    const auth = loadAuth(appKey)
    const grant = (auth.orgGrants || []).find((item) => item.id === grantId && !item.revokedAt)
    if (!grant) return { ok: false, message: '授权记录不存在' }
    grant.revokedAt = nowText()
    saveAuth(appKey, auth)
    return { ok: true, auth }
  }

  /** 门户直接授权用户；已有直接授权的用户跳过 */
  function grantUsers(appKey, userIds) {
    const auth = loadAuth(appKey)
    let added = 0
    ;(userIds || []).forEach((userId) => {
      const exists = (auth.userGrants || []).some((grant) => grant.userId === userId && !grant.revokedAt)
      if (exists) return
      auth.userGrants.push({
        id: 'ug-' + Date.now() + '-' + userId,
        userId,
        source: 'portal',
        grantedBy: currentUserId(),
        grantedAt: nowText(),
        revokedAt: null,
      })
      added += 1
    })
    if (added) saveAuth(appKey, auth)
    return { ok: true, added, auth }
  }

  /** 解除用户对本应用的直接授权；组织授权与管理员身份不在此处理 */
  function revokeUserGrant(appKey, userId) {
    const auth = loadAuth(appKey)
    let changed = false
    ;(auth.userGrants || []).forEach((grant) => {
      if (grant.userId === userId && !grant.revokedAt) {
        grant.revokedAt = nowText()
        changed = true
      }
    })
    if (changed) saveAuth(appKey, auth)
    return { ok: true, changed, auth }
  }

  function isAdmin(appKey, userId) {
    return (loadAuth(appKey).admins || []).some((item) => item.userId === userId && !item.revokedAt)
  }

  /** 子应用管理员由门户指定；撤销时同时撤销其登录授权，由调用方按需处理 */
  function setAdmin(appKey, userId, on) {
    const auth = loadAuth(appKey)
    const record = (auth.admins || []).find((item) => item.userId === userId)
    if (on) {
      if (!isUserAuthorized(appKey, userId)) return { ok: false, message: '仅可指定已授权用户为应用管理员' }
      if (record && !record.revokedAt) return { ok: false, message: '该用户已是应用管理员' }
      if (record) record.revokedAt = null
      else auth.admins.push({ userId, grantedBy: currentUserId(), grantedAt: nowText(), revokedAt: null })
    } else {
      if (!record || record.revokedAt) return { ok: false, message: '该用户不是应用管理员' }
      record.revokedAt = nowText()
    }
    saveAuth(appKey, auth)
    return { ok: true, auth }
  }

  // ---------- 子应用系统管理（子应用私有，不回传门户） ----------

  function loadMgmt(appKey) {
    const all = seed(KEYS.appMgmt, {})
    if (!all[appKey]) {
      all[appKey] = seedMgmt(appKey)
      write(KEYS.appMgmt, all)
    }
    const mgmt = all[appKey]
    // 岗位示例为后加数据：此前已写入的样本不含 positions，缺键时补齐；已存在（含空数组）则不覆盖
    if (appKey === 'business' && !mgmt.positions) {
      mgmt.positions = clone(POSITION_SEED)
      write(KEYS.appMgmt, all)
    }
    return clone(mgmt)
  }

  function saveMgmt(appKey, data) {
    const all = seed(KEYS.appMgmt, {})
    all[appKey] = clone(data)
    write(KEYS.appMgmt, all)
    return clone(data)
  }

  // ---------- 门户自身菜单与统计模块目录 ----------

  function loadPortal() {
    return clone(seed(KEYS.portal, seedPortal))
  }

  function savePortal(data) {
    return write(KEYS.portal, clone(data))
  }

  // ---------- 工具 ----------

  function sourceMeta(value) {
    return SOURCES.find((item) => item.value === value) || { value, label: value, color: 'gray' }
  }

  function findModule(modules, code) {
    return (modules || []).find((item) => item.code === code) || null
  }

  /** 判断 candidateId 是否为 menuId 自身或其后代（防止菜单成环） */
  function isMenuDescendant(list, menuId, candidateId) {
    if (!menuId || !candidateId) return false
    if (menuId === candidateId) return true
    const byId = {}
    ;(list || []).forEach((item) => {
      byId[item.id] = item
    })
    let cur = byId[candidateId]
    const seen = {}
    while (cur && cur.parentId && !seen[cur.id]) {
      seen[cur.id] = true
      if (cur.parentId === menuId) return true
      cur = byId[cur.parentId]
    }
    return false
  }

  /** 扁平菜单列表转树（按 sort 排序），节点保留原菜单字段 */
  function menuTree(list) {
    const build = (parentId) =>
      (list || [])
        .filter((menu) => (menu.parentId || '') === (parentId || ''))
        .slice()
        .sort((a, b) => (a.sort || 0) - (b.sort || 0))
        .map((menu) => ({ key: menu.id, title: menu.name, ...menu, children: build(menu.id) }))
    return build('')
  }

  /** 菜单授权树：在菜单树基础上，给功能权限目录已登记的页面挂功能节点（type=func，key 为「页面id:功能code」） */
  function authTree(list, appKey) {
    const catalog = FUNC_CATALOG[appKey] || {}
    const attach = (nodes) =>
      nodes.map((node) => {
        const funcs = node.type === 'entry' ? catalog[node.key] || [] : []
        return {
          ...node,
          children: attach(node.children || []).concat(
            funcs.map(([code, name]) => ({ key: node.key + ':' + code, title: name, type: 'func', parentId: node.key }))
          ),
        }
      })
    return attach(menuTree(list))
  }

  /** 清空本模块全部本地数据并恢复示例 */
  function reset() {
    Object.keys(KEYS).forEach((name) => {
      try {
        window.localStorage.removeItem(KEYS[name])
      } catch (error) {
        // 忽略不可用的存储环境
      }
    })
  }

  window.PortalSystemStore = {
    KEYS,
    SOURCES,
    clone,
    nowText,
    // 组织机构
    loadOrgs,
    saveOrgs,
    findOrg,
    collectKeys,
    orgKeyPath,
    orgLabel,
    orgPathText,
    // 统一用户
    loadUsers,
    saveUsers,
    getUser,
    createUser,
    updateUser,
    // 平台 / 子应用登记
    listApps,
    saveApps,
    getApp,
    createApp,
    updateApp,
    toggleAppEnabled,
    currentUserId,
    // 应用授权
    loadAuth,
    saveAuth,
    isOrgCovered,
    sourcesOf,
    isUserAuthorized,
    authorizedUserIds,
    authorizedAppsOfUser,
    appSummary,
    grantOrg,
    revokeOrgGrant,
    grantUsers,
    revokeUserGrant,
    isAdmin,
    setAdmin,
    // 子应用系统管理
    loadMgmt,
    saveMgmt,
    // 门户自身
    loadPortal,
    savePortal,
    // 工具
    sourceMeta,
    findModule,
    isMenuDescendant,
    menuTree,
    authTree,
    reset,
  }
})()
