;(function () {
  const ArcoVue = window.ArcoVue
  const Store = window.PortalSystemStore

  const t = {
    title: '菜单管理',
    listTitle: '平台列表',
    countUnit: '个',
    searchPh: '搜索平台名称 / 编码',
    emptyList: '暂无匹配的平台',
    emptyDetail: '请选择左侧平台查看应用与菜单目录',
    refresh: '刷新',
    refreshOk: '已刷新',
    edit: '编辑',
    enable: '启用',
    disable: '停用',
    save: '保存',
    cancel: '取消',
    add: '新增',
    statusEnabled: '启用',
    statusDisabled: '停用',
    sortPrefix: '排序',
    appCountSuffix: '个应用',
    // 平台详情
    metricApps: '应用数',
    metricModules: '模块数',
    metricMenus: '菜单数',
    metricSort: '排序',
    fieldName: '平台名称',
    fieldCode: '平台编码',
    fieldStatus: '状态',
    fieldSort: '排序',
    fieldRemark: '平台说明',
    platformCreateTitle: '新增平台',
    platformEditTitle: '编辑平台',
    // 应用
    sectionApps: '应用',
    addApp: '新增应用',
    colAppName: '应用名称',
    colEntry: '入口地址',
    colClient: '认证客户端（非密钥标识）',
    colSort: '排序',
    colStatus: '状态',
    colOps: '操作',
    emptyApps: '该平台暂无应用，请先新增应用',
    appCodeTip: '应用编码停用后保留历史编码，不可复用给其他应用。',
    appEditTitle: '编辑应用',
    appCreateTitle: '新增应用',
    fieldAppPlatform: '所属平台',
    fieldAppName: '应用名称',
    fieldAppCode: '应用编码',
    fieldAppEntry: '入口地址',
    fieldAppClient: '认证客户端标识',
    phAppName: '如 业务工作台',
    phAppCode: '如 APP-BIZ-WORK',
    phAppEntry: '如 /portal/workbench',
    phAppClient: '如 client-biz-work',
    // 模块
    sectionModules: '统计模块目录',
    colModuleName: '模块名称',
    colModuleCode: '模块编码',
    colModuleApp: '所属应用',
    emptyModules: '该平台暂无模块',
    moduleTip: '模块是访问归属目录，不等于菜单；同一模块下多个菜单入口统计时按模块归并。',
    // 菜单
    sectionMenus: '应用内菜单树',
    addMenu: '新增菜单',
    menuEditTitle: '新增菜单',
    emptyMenus: '该平台暂无应用，暂无菜单可展示',
    fieldMenuApp: '所属应用',
    fieldMenuName: '菜单名称',
    fieldMenuType: '菜单类型',
    fieldMenuRoute: '路由',
    fieldMenuModule: '绑定模块（可选）',
    fieldMenuSort: '排序',
    menuTypeCatalog: '目录',
    menuTypeEntry: '业务入口',
    phMenuName: '如 调度值班台',
    phMenuRoute: '如 /biz/duty',
    phMenuModule: '业务入口必须绑定同平台模块',
    menuRouteRequired: '业务入口必须填写路由',
    menuModuleRequired: '业务入口必须绑定同平台模块',
    menuModuleMismatch: '模块必须属于同一平台',
    menuAppRequired: '请选择所属应用',
    menuNameRequired: '请输入菜单名称',
    nameRequired: '请输入名称',
    codeRequired: '请输入编码',
    saveOk: '保存成功',
    createOk: '新增成功',
    enableOk: '已启用',
    disableOk: '已停用',
    togglePlatformConfirm: '平台启停将影响该平台下全部应用与菜单入口的可访问性，确认继续？',
    toggleAppConfirm: '应用启停将影响其下全部菜单入口；应用编码停用后仍保留历史编码。确认继续？',
    toggleMenuConfirm: '确认调整该菜单入口的启停状态？',
    menuMaintainedBySubApp: '子应用维护',
    // 脚注
    footnote: '注：数据为原型示意；认证客户端仅展示非密钥标识，不保存密钥、令牌',
  }

  const TYPE_MAP = {
    catalog: { label: t.menuTypeCatalog, color: 'orange' },
    entry: { label: t.menuTypeEntry, color: 'arcoblue' },
  }

  function createMenu(id, name, route, moduleCode, sort, type, enabled) {
    return {
      id,
      name,
      route,
      moduleCode,
      sort,
      type: type || 'entry',
      enabled: enabled !== false,
    }
  }

  // 原型示意数据：p-data / p-iot / p-model 为页面内示意；其余应用的模块与菜单取自 PortalSystemStore
  const MOCK_PLATFORMS = [
    {
      id: 'p-biz',
      name: '业务平台',
      code: 'PLAT-BIZ',
      sort: 1,
      enabled: true,
      remark: '防汛调度、工程档案等业务应用的统一入口平台。',
      apps: [
        {
          // 模块与菜单取自 PortalSystemStore（business），只读展示
          id: 'a-biz',
          name: '防洪调度业务平台',
          code: 'APP-BIZ',
          entry: './dashboard.html',
          client: 'client-biz-work',
          sort: 1,
          enabled: true,
          modules: [],
          menus: [],
        },
      ],
    },
    {
      id: 'p-data',
      name: '数据整编平台',
      code: 'PLAT-DATA',
      sort: 2,
      enabled: true,
      remark: '整编基础数据接入、质量校核与任务编排平台。',
      apps: [
        {
          id: 'a-data',
          name: '数据整编工作台',
          code: 'APP-DATA-WORK',
          entry: '/data/workbench',
          client: 'client-data-work',
          sort: 1,
          enabled: true,
          modules: [
            { code: 'MOD-DATA-IN', name: '数据接入模块', enabled: true },
            { code: 'MOD-DATA-QC', name: '质量校核模块', enabled: true },
          ],
          menus: [
            createMenu('m-data-1', '数据接入', '/data/ingest', 'MOD-DATA-IN', 1),
            createMenu('m-data-2', '质量校核', '/data/qc', 'MOD-DATA-QC', 2),
            createMenu('m-data-3', '整编任务', '', '', 3, 'catalog', true),
          ],
        },
      ],
    },
    {
      id: 'p-iot',
      name: '物联感知平台',
      code: 'PLAT-IOT',
      sort: 3,
      enabled: true,
      remark: '水情、工情感知设备接入与告警监测平台。',
      apps: [
        {
          id: 'a-iot',
          name: '感知运维台',
          code: 'APP-IOT-OPS',
          entry: '/iot/ops',
          client: 'client-iot-ops',
          sort: 1,
          enabled: true,
          modules: [
            { code: 'MOD-IOT-DEV', name: '设备管理模块', enabled: true },
            { code: 'MOD-IOT-ALARM', name: '告警监测模块', enabled: true },
          ],
          menus: [
            createMenu('m-iot-1', '设备台账', '/iot/devices', 'MOD-IOT-DEV', 1),
            createMenu('m-iot-2', '告警监测', '/iot/alarms', 'MOD-IOT-ALARM', 2),
          ],
        },
      ],
    },
    {
      id: 'p-model',
      name: '模型平台',
      code: 'PLAT-MODEL',
      sort: 4,
      enabled: false,
      remark: '水文水动力模型库与模型评估服务，当前处于停用状态。',
      apps: [
        {
          id: 'a-model',
          name: '模型管理台',
          code: 'APP-MODEL-ADMIN',
          entry: '/model/admin',
          client: 'client-model-admin',
          sort: 1,
          enabled: false,
          modules: [{ code: 'MOD-MODEL-LIB', name: '模型库模块', enabled: false }],
          menus: [
            createMenu('m-model-1', '模型库', '/model/library', 'MOD-MODEL-LIB', 1, 'entry', false),
            createMenu('m-model-2', '模型评估', '/model/eval', 'MOD-MODEL-LIB', 2, 'entry', false),
          ],
        },
      ],
    },
    {
      id: 'p-kb',
      name: '水利知识平台',
      code: 'PLAT-KB',
      sort: 4.5,
      enabled: true,
      remark: '知识检索问答、六大知识库、图谱与知识加工沉淀的公共支撑平台。',
      apps: [
        {
          // 模块与菜单取自 PortalSystemStore（knowledge），只读展示
          id: 'a-kb',
          name: '知识工作台',
          code: 'APP-KB-WORK',
          entry: '/kb/dashboard',
          client: 'client-kb-work',
          sort: 1,
          enabled: true,
          modules: [],
          menus: [],
        },
      ],
    },
    {
      id: 'p-portal',
      name: '统一门户',
      code: 'PLAT-PORTAL',
      sort: 5,
      enabled: true,
      remark: '统一认证、门户配置与组织角色管理的门户平台。',
      apps: [
        {
          // 模块与菜单取自 PortalSystemStore（门户自身），在此维护并写回
          id: 'a-portal-admin',
          name: '统一门户管理',
          code: 'APP-PORTAL-ADMIN',
          entry: './portal-home.html',
          client: 'client-portal-admin',
          sort: 1,
          enabled: true,
          modules: [],
          menus: [],
        },
      ],
    },
  ]

  const PORTAL_PLATFORM_ID = 'p-portal'
  const PORTAL_APP_ID = 'a-portal-admin'
  // 模块与菜单取自 PortalSystemStore 的应用：portal 读门户自身，mgmt 读子应用系统管理
  const STORE_SOURCES = {
    [PORTAL_APP_ID]: { kind: 'portal' },
    'a-biz': { kind: 'mgmt', appKey: 'business' },
    'a-kb': { kind: 'mgmt', appKey: 'knowledge' },
  }

  /** store 菜单 → 页面菜单；目录 dir 对应页面既有的 catalog */
  function menuFromStore(menu) {
    return {
      id: menu.id,
      parentId: menu.parentId || '',
      name: menu.name,
      type: menu.type === 'dir' ? 'catalog' : 'entry',
      route: menu.route || '',
      moduleCode: menu.moduleCode || '',
      sort: menu.sort || 0,
      enabled: menu.enabled !== false,
    }
  }

  /** 读取应用在 store 中的模块与菜单 */
  function loadStoreApp(source) {
    const data = source.kind === 'portal' ? Store.loadPortal() : Store.loadMgmt(source.appKey)
    return {
      modules: (data.modules || []).map((mod) => ({ code: mod.code, name: mod.name, enabled: mod.enabled !== false })),
      menus: (data.menus || []).map(menuFromStore),
    }
  }

  /** 页面内示意平台，叠加 store 中的模块与菜单 */
  function buildPlatforms() {
    return JSON.parse(JSON.stringify(MOCK_PLATFORMS)).map((platform) => ({
      ...platform,
      apps: platform.apps.map((app) => (STORE_SOURCES[app.id] ? { ...app, ...loadStoreApp(STORE_SOURCES[app.id]) } : app)),
    }))
  }

  function openConfirm(options) {
    return ArcoVue.Modal.confirm({
      simple: true,
      titleAlign: 'start',
      modalClass: 'pro-confirm-modal',
      width: 380,
      ...options,
    })
  }

  const PortalCatalogPage = {
    name: 'PortalCatalogPage',
    data() {
      return {
        t,
        typeMap: TYPE_MAP,
        keyword: '',
        loading: false,
        platforms: [],
        selectedId: '',
        expandedKeys: [],
        platformModalVisible: false,
        platformSaving: false,
        platformEditor: {
          id: '',
          name: '',
          code: '',
          sort: 1,
          enabled: true,
          remark: '',
        },
        appModalVisible: false,
        appSaving: false,
        appEditor: {
          id: '',
          name: '',
          code: '',
          entry: '',
          client: '',
          sort: 1,
          enabled: true,
        },
        menuModalVisible: false,
        menuSaving: false,
        menuEditor: {
          id: '',
          appId: '',
          name: '',
          type: 'entry',
          route: '',
          moduleKey: '',
          sort: 1,
          enabled: true,
        },
        isMobile: typeof window !== 'undefined' ? window.innerWidth <= 768 : false,
      }
    },
    computed: {
      filteredPlatforms() {
        let rows = this.platforms.slice()
        const kw = String(this.keyword || '').trim().toLowerCase()
        if (kw) {
          rows = rows.filter(
            (r) =>
              String(r.name || '').toLowerCase().includes(kw) ||
              String(r.code || '').toLowerCase().includes(kw)
          )
        }
        return rows
      },
      selectedPlatform() {
        return this.platforms.find((p) => p.id === this.selectedId) || null
      },
      apps() {
        return this.selectedPlatform ? this.selectedPlatform.apps : []
      },
      moduleRows() {
        const rows = []
        this.apps.forEach((app) => {
          (app.modules || []).forEach((mod) => {
            rows.push({
              key: app.code + '|' + mod.code,
              name: mod.name,
              code: mod.code,
              app: app.name,
              enabled: mod.enabled,
            })
          })
        })
        return rows
      },
      appColumns() {
        return [
          { title: t.colAppName, dataIndex: 'name', width: 170 },
          { title: t.colEntry, slotName: 'entry', width: 200 },
          { title: t.colClient, dataIndex: 'client', width: 200 },
          { title: t.colSort, dataIndex: 'sort', width: 80 },
          { title: t.colStatus, slotName: 'status', width: 90 },
          { title: t.colOps, slotName: 'op', width: 150 },
        ]
      },
      moduleColumns() {
        return [
          { title: t.colModuleName, dataIndex: 'name', width: 180 },
          { title: t.colModuleCode, dataIndex: 'code', width: 180 },
          { title: t.colModuleApp, dataIndex: 'app', width: 180 },
          { title: t.colStatus, slotName: 'status', width: 100 },
        ]
      },
      platformMenuCount() {
        return this.apps.reduce((sum, app) => sum + (app.menus ? app.menus.length : 0), 0)
      },
      // 应用 → 目录 → 页面；目录与页面的层级取自菜单的 parentId
      menuTreeData() {
        const toNodes = (nodes, app) =>
          nodes.map((node) => {
            const item = { key: 'menu:' + app.id + ':' + node.id, title: node.name, menu: node, app }
            const children = toNodes(node.children || [], app)
            if (children.length) item.children = children
            return item
          })
        return this.apps.map((app) => ({
          key: 'app:' + app.id,
          title: app.name,
          app,
          children: toNodes(Store.menuTree(app.menus || []), app),
        }))
      },
      // 仅门户自身平台的菜单可在此维护，其余平台的菜单只读展示
      menuReadonly() {
        return !this.selectedPlatform || this.selectedPlatform.id !== PORTAL_PLATFORM_ID
      },
      // 门户菜单统一存于 store，新增时只归属「统一门户管理」
      appOptions() {
        return this.apps
          .filter((app) => app.id === PORTAL_APP_ID)
          .map((app) => ({ label: app.name, value: app.id }))
      },
      moduleOptions() {
        const options = []
        this.platforms.forEach((platform) => {
          (platform.apps || []).forEach((app) => {
            (app.modules || []).forEach((mod) => {
              options.push({
                label: mod.name + '（' + platform.name + ' / ' + app.name + '）',
                value: platform.id + '|' + app.id + '|' + mod.code,
              })
            })
          })
        })
        return options
      },
      drawerWidth() {
        return this.isMobile ? '100%' : 480
      },
      platformRules() {
        return {
          name: [{ required: true, message: t.nameRequired }],
          code: [{ required: true, message: t.codeRequired }],
        }
      },
      appRules() {
        return {
          name: [{ required: true, message: t.nameRequired }],
          code: [{ required: true, message: t.codeRequired }],
        }
      },
      menuRules() {
        return {
          name: [{ required: true, message: t.menuNameRequired }],
        }
      },
    },
    mounted() {
      this._onResize = () => {
        this.isMobile = window.innerWidth <= 768
      }
      window.addEventListener('resize', this._onResize)
      this.fetchList()
    },
    beforeUnmount() {
      if (this._onResize) window.removeEventListener('resize', this._onResize)
    },
    methods: {
      fetchList() {
        this.loading = true
        setTimeout(() => {
          this.platforms = buildPlatforms()
          const exists = this.platforms.find((p) => p.id === this.selectedId)
          const current = exists || this.platforms[0]
          this.selectedId = current ? current.id : ''
          this.syncExpandedKeys()
          this.loading = false
        }, 180)
      },
      onSelectPlatform(platform) {
        if (this.selectedId === platform.id) return
        this.selectedId = platform.id
        this.syncExpandedKeys()
      },
      syncExpandedKeys() {
        // 应用与目录默认展开，便于查看目录与页面的层级
        const keys = this.apps.map((app) => 'app:' + app.id)
        this.apps.forEach((app) => {
          ;(app.menus || []).forEach((menu) => {
            if (menu.type === 'catalog') keys.push('menu:' + app.id + ':' + menu.id)
          })
        })
        this.expandedKeys = keys
      },
      onRefresh() {
        this.fetchList()
        ArcoVue.Message.success(t.refreshOk)
      },
      menuTypeLabel(type) {
        return TYPE_MAP[type] ? TYPE_MAP[type].label : t.menuTypeEntry
      },
      menuTypeColor(type) {
        return TYPE_MAP[type] ? TYPE_MAP[type].color : 'arcoblue'
      },
      moduleNameOf(moduleCode, appId) {
        const app = this.apps.find((a) => a.id === appId)
        if (!app) return moduleCode
        const mod = (app.modules || []).find((m) => m.code === moduleCode)
        return mod ? mod.name : moduleCode
      },
      findModuleByKey(key) {
        const parts = String(key || '').split('|')
        if (parts.length !== 3) return null
        const platform = this.platforms.find((p) => p.id === parts[0])
        if (!platform) return null
        const app = (platform.apps || []).find((a) => a.id === parts[1])
        if (!app) return null
        const mod = (app.modules || []).find((m) => m.code === parts[2])
        if (!mod) return null
        return { platformId: platform.id, appId: app.id, module: mod }
      },
      // 平台
      openPlatformCreate() {
        this.platformEditor = {
          id: '',
          name: '',
          code: '',
          sort: this.platforms.length + 1,
          enabled: true,
          remark: '',
        }
        this.platformModalVisible = true
        this.$nextTick(() => {
          const formRef = this.$refs.platformFormRef
          if (formRef && typeof formRef.clearValidate === 'function') formRef.clearValidate()
        })
      },
      openPlatformEdit() {
        const p = this.selectedPlatform
        if (!p) return
        this.platformEditor = {
          id: p.id,
          name: p.name,
          code: p.code,
          sort: p.sort,
          enabled: p.enabled,
          remark: p.remark || '',
        }
        this.platformModalVisible = true
        this.$nextTick(() => {
          const formRef = this.$refs.platformFormRef
          if (formRef && typeof formRef.clearValidate === 'function') formRef.clearValidate()
        })
      },
      closePlatformEditor() {
        this.platformModalVisible = false
        this.platformSaving = false
      },
      submitPlatform() {
        const formRef = this.$refs.platformFormRef
        const run = () => {
          this.platformSaving = true
          setTimeout(() => {
            const ed = this.platformEditor
            if (ed.id) {
              const p = this.selectedPlatform
              if (p) {
                p.name = String(ed.name || '').trim()
                p.code = String(ed.code || '').trim()
                p.sort = Number(ed.sort) || 1
                p.enabled = ed.enabled
                p.remark = ed.remark
              }
            } else {
              const id = 'p-' + Date.now()
              this.platforms.push({
                id,
                name: String(ed.name || '').trim(),
                code: String(ed.code || '').trim(),
                sort: Number(ed.sort) || 1,
                enabled: ed.enabled,
                remark: ed.remark,
                apps: [],
              })
              this.selectedId = id
              this.syncExpandedKeys()
            }
            this.platformSaving = false
            this.platformModalVisible = false
            ArcoVue.Message.success(t.saveOk)
          }, 200)
        }
        if (formRef && typeof formRef.validate === 'function') {
          formRef.validate((errors) => {
            if (errors) return
            run()
          })
        } else {
          run()
        }
      },
      togglePlatform() {
        const p = this.selectedPlatform
        if (!p) return
        const next = !p.enabled
        openConfirm({
          title: next ? t.enable : t.disable,
          content: t.togglePlatformConfirm,
          okText: next ? t.enable : t.disable,
          cancelText: t.cancel,
          onOk: () => {
            p.enabled = next
            ArcoVue.Message.success(next ? t.enableOk : t.disableOk)
          },
        })
      },
      // 应用
      openAppCreate() {
        const p = this.selectedPlatform
        if (!p) return
        this.appEditor = {
          id: '',
          name: '',
          code: '',
          entry: '',
          client: '',
          sort: p.apps.length + 1,
          enabled: true,
        }
        this.appModalVisible = true
        this.$nextTick(() => {
          const formRef = this.$refs.appFormRef
          if (formRef && typeof formRef.clearValidate === 'function') formRef.clearValidate()
        })
      },
      openAppEdit(app) {
        this.appEditor = {
          id: app.id,
          name: app.name,
          code: app.code,
          entry: app.entry,
          client: app.client,
          sort: app.sort,
          enabled: app.enabled,
        }
        this.appModalVisible = true
        this.$nextTick(() => {
          const formRef = this.$refs.appFormRef
          if (formRef && typeof formRef.clearValidate === 'function') formRef.clearValidate()
        })
      },
      closeAppEditor() {
        this.appModalVisible = false
        this.appSaving = false
      },
      submitApp() {
        const formRef = this.$refs.appFormRef
        const run = () => {
          this.appSaving = true
          setTimeout(() => {
            const p = this.selectedPlatform
            const ed = this.appEditor
            if (!p) return
            if (ed.id) {
              const app = p.apps.find((a) => a.id === ed.id)
              if (app) {
                app.name = String(ed.name || '').trim()
                app.code = String(ed.code || '').trim()
                app.entry = String(ed.entry || '').trim()
                app.client = String(ed.client || '').trim()
                app.sort = Number(ed.sort) || 1
                app.enabled = ed.enabled
              }
            } else {
              p.apps.push({
                id: 'a-' + Date.now(),
                name: String(ed.name || '').trim(),
                code: String(ed.code || '').trim(),
                entry: String(ed.entry || '').trim(),
                client: String(ed.client || '').trim(),
                sort: Number(ed.sort) || 1,
                enabled: ed.enabled,
                modules: [],
                menus: [],
              })
              this.syncExpandedKeys()
            }
            this.appSaving = false
            this.appModalVisible = false
            ArcoVue.Message.success(t.saveOk)
          }, 200)
        }
        if (formRef && typeof formRef.validate === 'function') {
          formRef.validate((errors) => {
            if (errors) return
            run()
          })
        } else {
          run()
        }
      },
      toggleApp(app) {
        const next = !app.enabled
        openConfirm({
          title: next ? t.enable : t.disable,
          content: t.toggleAppConfirm,
          okText: next ? t.enable : t.disable,
          cancelText: t.cancel,
          onOk: () => {
            app.enabled = next
            ArcoVue.Message.success(next ? t.enableOk : t.disableOk)
          },
        })
      },
      // 菜单
      openMenuCreate(appId) {
        const p = this.selectedPlatform
        // 子应用菜单只读，不打开编辑抽屉
        if (!p || this.menuReadonly) return
        const app = p.apps.find((a) => a.id === appId) || p.apps[0]
        this.menuEditor = {
          id: '',
          appId: app ? app.id : '',
          name: '',
          type: 'entry',
          route: '',
          moduleKey: '',
          sort: app && app.menus ? app.menus.length + 1 : 1,
          enabled: true,
        }
        this.menuModalVisible = true
        this.$nextTick(() => {
          const formRef = this.$refs.menuFormRef
          if (formRef && typeof formRef.clearValidate === 'function') formRef.clearValidate()
        })
      },
      closeMenuEditor() {
        this.menuModalVisible = false
        this.menuSaving = false
      },
      submitMenu() {
        const formRef = this.$refs.menuFormRef
        const run = () => {
          const ed = this.menuEditor
          const route = String(ed.route || '').trim()
          if (!ed.appId) {
            ArcoVue.Message.error(t.menuAppRequired)
            return
          }
          if (!String(ed.name || '').trim()) {
            ArcoVue.Message.error(t.menuNameRequired)
            return
          }
          if (ed.type === 'entry' && !route) {
            ArcoVue.Message.error(t.menuRouteRequired)
            return
          }
          if (ed.type === 'entry' && !ed.moduleKey) {
            ArcoVue.Message.error(t.menuModuleRequired)
            return
          }
          if (ed.moduleKey) {
            const found = this.findModuleByKey(ed.moduleKey)
            if (!found || found.platformId !== this.selectedId || found.appId !== ed.appId) {
              ArcoVue.Message.error(t.menuModuleMismatch)
              return
            }
          }
          this.menuSaving = true
          setTimeout(() => {
            const id = 'm-' + Date.now()
            // 新增菜单挂在一级，写回门户 store
            this.persistPortalMenus((menus) =>
              menus.push({
                id,
                parentId: '',
                name: String(ed.name || '').trim(),
                type: ed.type === 'catalog' ? 'dir' : 'entry',
                route: ed.type === 'catalog' ? '' : route,
                moduleCode: ed.moduleKey ? String(ed.moduleKey).split('|')[2] : '',
                code: ('PT-' + id).toUpperCase(),
                sort: Number(ed.sort) || 1,
                enabled: ed.enabled,
              })
            )
            this.menuSaving = false
            this.menuModalVisible = false
            ArcoVue.Message.success(t.createOk)
          }, 200)
        }
        if (formRef && typeof formRef.validate === 'function') {
          formRef.validate((errors) => {
            if (errors) return
            run()
          })
        } else {
          run()
        }
      },
      toggleMenu(app, menu) {
        if (this.menuReadonly) return
        const next = !menu.enabled
        openConfirm({
          title: next ? t.enable : t.disable,
          content: t.toggleMenuConfirm,
          okText: next ? t.enable : t.disable,
          cancelText: t.cancel,
          onOk: () => {
            // 启停写回门户 store
            this.persistPortalMenus((menus) => {
              const target = menus.find((item) => item.id === menu.id)
              if (target) target.enabled = next
            })
            ArcoVue.Message.success(next ? t.enableOk : t.disableOk)
          },
        })
      },
      /** 在 store 最新数据上变更门户菜单并保存，再同步到页面 */
      persistPortalMenus(mutate) {
        const data = Store.loadPortal()
        mutate(data.menus)
        Store.savePortal(data)
        const app = this.apps.find((a) => a.id === PORTAL_APP_ID)
        if (app) app.menus = data.menus.map(menuFromStore)
      },
    },
    template: `
      <div class="list-master-detail-page cat-page">
        <div class="list-md-layout">
          <div class="list-md-master">
            <a-card class="general-card pro-page-card" :bordered="false">
              <div class="list-md-master-header">
                <div class="list-md-master-title-row">
                  <span class="list-md-master-title">{{ t.listTitle }}</span>
                  <span class="list-md-master-count">{{ filteredPlatforms.length }} {{ t.countUnit }}</span>
                </div>
                <a-input-search v-model="keyword" allow-clear :placeholder="t.searchPh" />
                <a-button type="primary" long @click="openPlatformCreate">
                  <template #icon><icon-plus /></template>{{ t.add }}平台
                </a-button>
              </div>
              <div class="list-md-list" :class="{ 'is-loading': loading }">
                <div v-if="loading" class="list-md-list-loading">
                  <a-spin />
                </div>
                <template v-else>
                  <div
                    v-for="item in filteredPlatforms"
                    :key="item.id"
                    class="list-md-item"
                    :class="{ 'is-active': item.id === selectedId }"
                    @click="onSelectPlatform(item)"
                  >
                    <div class="list-md-item-top">
                      <div class="list-md-item-title">{{ item.name }}</div>
                      <a-badge
                        v-if="item.enabled"
                        status="success"
                        :text="t.statusEnabled"
                      />
                      <a-badge v-else color="gray" :text="t.statusDisabled" />
                    </div>
                    <div class="list-md-item-meta">
                      <span class="list-md-item-id">{{ item.code }}</span>
                      <span>{{ t.sortPrefix }} {{ item.sort }}</span>
                      <span>{{ (item.apps || []).length }} {{ t.appCountSuffix }}</span>
                    </div>
                  </div>
                  <a-empty v-if="!filteredPlatforms.length" :description="t.emptyList" />
                </template>
              </div>
            </a-card>
          </div>

          <div class="list-md-detail">
            <a-card class="general-card" :bordered="false">
              <div v-if="!selectedPlatform" class="list-md-detail-empty">
                <a-empty :description="t.emptyDetail" />
              </div>
              <div v-else class="list-md-detail-body">
                <div class="list-md-detail-header">
                  <div class="list-md-detail-header-main">
                    <div class="list-md-detail-heading">
                      <h3 class="list-md-detail-title">{{ selectedPlatform.name }}</h3>
                      <div class="list-md-detail-tags">
                        <span class="list-md-detail-id">{{ selectedPlatform.code }}</span>
                        <a-badge
                          v-if="selectedPlatform.enabled"
                          status="success"
                          :text="t.statusEnabled"
                        />
                        <a-badge v-else color="gray" :text="t.statusDisabled" />
                        <a-tag size="small" color="arcoblue">{{ t.sortPrefix }} {{ selectedPlatform.sort }}</a-tag>
                      </div>
                    </div>
                    <a-space wrap class="list-md-detail-actions">
                      <a-button @click="onRefresh">
                        <template #icon><icon-refresh /></template>{{ t.refresh }}
                      </a-button>
                      <a-button type="primary" @click="openPlatformEdit">{{ t.edit }}</a-button>
                      <a-button
                        :status="selectedPlatform.enabled ? 'warning' : 'success'"
                        @click="togglePlatform"
                      >{{ selectedPlatform.enabled ? t.disable : t.enable }}</a-button>
                    </a-space>
                  </div>
                  <div class="list-md-metric-grid list-md-metric-grid--header">
                    <div class="list-md-metric">
                      <div class="list-md-metric-label">{{ t.metricApps }}</div>
                      <div class="list-md-metric-value">{{ apps.length }}</div>
                    </div>
                    <div class="list-md-metric">
                      <div class="list-md-metric-label">{{ t.metricModules }}</div>
                      <div class="list-md-metric-value">{{ moduleRows.length }}</div>
                    </div>
                    <div class="list-md-metric">
                      <div class="list-md-metric-label">{{ t.metricMenus }}</div>
                      <div class="list-md-metric-value">{{ platformMenuCount }}</div>
                    </div>
                    <div class="list-md-metric">
                      <div class="list-md-metric-label">{{ t.metricSort }}</div>
                      <div class="list-md-metric-value">{{ selectedPlatform.sort }}</div>
                    </div>
                  </div>
                </div>

                <div class="list-md-detail-stack">
                  <section class="list-md-detail-section">
                    <div class="cat-section-head">
                      <h4 class="list-md-detail-section-title">{{ t.sectionApps }}</h4>
                      <a-button type="outline" size="small" @click="openAppCreate">
                        <template #icon><icon-plus /></template>{{ t.addApp }}
                      </a-button>
                    </div>
                    <div class="list-md-table-wrap">
                      <a-table
                        v-if="apps.length"
                        row-key="id"
                        :columns="appColumns"
                        :data="apps"
                        :pagination="false"
                        :bordered="false"
                      >
                        <template #entry="{ record }">
                          <span class="cat-entry-addr">{{ record.entry || '-' }}</span>
                        </template>
                        <template #status="{ record }">
                          <a-tag size="small" :color="record.enabled ? 'green' : 'gray'">
                            {{ record.enabled ? t.statusEnabled : t.statusDisabled }}
                          </a-tag>
                        </template>
                        <template #op="{ record }">
                          <a-space class="pro-table-ops">
                            <a-button type="text" size="mini" @click="openAppEdit(record)">{{ t.edit }}</a-button>
                            <a-button
                              type="text"
                              size="mini"
                              :status="record.enabled ? 'warning' : 'success'"
                              @click="toggleApp(record)"
                            >{{ record.enabled ? t.disable : t.enable }}</a-button>
                          </a-space>
                        </template>
                      </a-table>
                      <div v-else class="cat-empty-tip">
                        <a-empty :description="t.emptyApps" />
                      </div>
                    </div>
                    <div class="cat-tip">
                      <icon-info-circle />
                      <span>{{ t.appCodeTip }}</span>
                    </div>
                  </section>

                  <section class="list-md-detail-section">
                    <h4 class="list-md-detail-section-title">{{ t.sectionModules }}</h4>
                    <div class="list-md-table-wrap">
                      <a-table
                        v-if="moduleRows.length"
                        row-key="key"
                        :columns="moduleColumns"
                        :data="moduleRows"
                        :pagination="false"
                        :bordered="false"
                      >
                        <template #status="{ record }">
                          <a-tag size="small" :color="record.enabled ? 'green' : 'gray'">
                            {{ record.enabled ? t.statusEnabled : t.statusDisabled }}
                          </a-tag>
                        </template>
                      </a-table>
                      <div v-else class="cat-empty-tip">
                        <a-empty :description="t.emptyModules" />
                      </div>
                    </div>
                    <div class="cat-tip">
                      <icon-info-circle />
                      <span>{{ t.moduleTip }}</span>
                    </div>
                  </section>

                  <section class="list-md-detail-section">
                    <div class="cat-section-head">
                      <h4 class="list-md-detail-section-title">{{ t.sectionMenus }}</h4>
                      <a-button
                        v-if="!menuReadonly"
                        type="outline"
                        size="small"
                        :disabled="!apps.length"
                        @click="openMenuCreate('')"
                      >
                        <template #icon><icon-plus /></template>{{ t.addMenu }}
                      </a-button>
                    </div>
                    <div class="cat-tree-panel">
                      <a-tree
                        v-if="menuTreeData.length"
                        class="cat-tree"
                        block-node
                        :data="menuTreeData"
                        v-model:expanded-keys="expandedKeys"
                      >
                        <template #title="node">
                          <div class="cat-tree-node" :class="{ 'is-dir': node.menu && node.menu.type === 'catalog' }">
                            <template v-if="node.menu">
                              <span class="cat-tree-node-name">{{ node.title }}</span>
                              <a-tag size="small" :color="menuTypeColor(node.menu.type)">
                                {{ menuTypeLabel(node.menu.type) }}
                              </a-tag>
                              <span v-if="node.menu.route" class="cat-tree-node-route">{{ node.menu.route }}</span>
                              <span v-if="node.menu.moduleCode" class="cat-tree-node-module">
                                {{ moduleNameOf(node.menu.moduleCode, node.app.id) }}
                              </span>
                              <a-tag size="small" :color="node.menu.enabled ? 'green' : 'gray'">
                                {{ node.menu.enabled ? t.statusEnabled : t.statusDisabled }}
                              </a-tag>
                              <span v-if="menuReadonly" class="cat-tree-node-owner">
                                <a-tag size="small" color="purple">{{ t.menuMaintainedBySubApp }}</a-tag>
                              </span>
                              <span v-else class="cat-tree-node-ops" @click.stop>
                                <a-button
                                  type="text"
                                  size="mini"
                                  :status="node.menu.enabled ? 'warning' : 'success'"
                                  @click="toggleMenu(node.app, node.menu)"
                                >{{ node.menu.enabled ? t.disable : t.enable }}</a-button>
                              </span>
                            </template>
                            <template v-else>
                              <span class="cat-tree-node-name">{{ node.title }}</span>
                              <span class="cat-tree-node-route">{{ node.app.code }}</span>
                            </template>
                          </div>
                        </template>
                      </a-tree>
                      <div v-else class="cat-empty-tip">
                        <a-empty :description="t.emptyMenus" />
                      </div>
                    </div>
                  </section>

                  <div class="list-md-footnote">{{ t.footnote }}</div>
                </div>
              </div>
            </a-card>
          </div>
        </div>

        <a-drawer
          v-if="platformModalVisible"
          :visible="true"
          :width="drawerWidth"
          :title="platformEditor.id ? t.platformEditTitle : t.platformCreateTitle"
          unmount-on-close
          @cancel="closePlatformEditor"
        >
          <a-form ref="platformFormRef" :model="platformEditor" :rules="platformRules" layout="vertical">
            <a-form-item :label="t.fieldName" field="name" required asterisk-position="end">
              <a-input v-model="platformEditor.name" :placeholder="t.phAppName" allow-clear />
            </a-form-item>
            <a-form-item :label="t.fieldCode" field="code" required asterisk-position="end">
              <a-input v-model="platformEditor.code" :placeholder="t.phAppCode" allow-clear />
            </a-form-item>
            <a-row :gutter="16">
              <a-col :span="12">
                <a-form-item :label="t.fieldSort" field="sort">
                  <a-input-number v-model="platformEditor.sort" :min="1" style="width: 100%" />
                </a-form-item>
              </a-col>
              <a-col :span="12">
                <a-form-item :label="t.fieldStatus" field="enabled">
                  <a-select
                    v-model="platformEditor.enabled"
                    :options="[{ label: t.statusEnabled, value: true }, { label: t.statusDisabled, value: false }]"
                  />
                </a-form-item>
              </a-col>
            </a-row>
            <a-form-item :label="t.fieldRemark" field="remark">
              <a-textarea
                v-model="platformEditor.remark"
                :auto-size="{ minRows: 3, maxRows: 6 }"
              />
            </a-form-item>
          </a-form>
          <template #footer>
            <a-button @click="closePlatformEditor">{{ t.cancel }}</a-button>
            <a-button type="primary" :loading="platformSaving" @click="submitPlatform">{{ t.save }}</a-button>
          </template>
        </a-drawer>

        <a-drawer
          v-if="appModalVisible"
          :visible="true"
          :width="drawerWidth"
          :title="appEditor.id ? t.appEditTitle : t.appCreateTitle"
          unmount-on-close
          @cancel="closeAppEditor"
        >
          <a-form ref="appFormRef" :model="appEditor" :rules="appRules" layout="vertical">
            <a-form-item :label="t.fieldAppPlatform">
              <a-select
                :model-value="selectedId"
                :options="selectedPlatform ? [{ label: selectedPlatform.name + '（' + selectedPlatform.code + '）', value: selectedPlatform.id }] : []"
                disabled
              />
            </a-form-item>
            <a-form-item :label="t.fieldAppName" field="name" required asterisk-position="end">
              <a-input v-model="appEditor.name" :placeholder="t.phAppName" allow-clear />
            </a-form-item>
            <a-form-item :label="t.fieldAppCode" field="code" required asterisk-position="end">
              <a-input v-model="appEditor.code" :placeholder="t.phAppCode" allow-clear />
            </a-form-item>
            <a-form-item :label="t.fieldAppEntry" field="entry">
              <a-input v-model="appEditor.entry" :placeholder="t.phAppEntry" allow-clear />
            </a-form-item>
            <a-form-item :label="t.fieldAppClient" field="client">
              <a-input v-model="appEditor.client" :placeholder="t.phAppClient" allow-clear />
            </a-form-item>
            <a-row :gutter="16">
              <a-col :span="12">
                <a-form-item :label="t.fieldSort" field="sort">
                  <a-input-number v-model="appEditor.sort" :min="1" style="width: 100%" />
                </a-form-item>
              </a-col>
              <a-col :span="12">
                <a-form-item :label="t.fieldStatus" field="enabled">
                  <a-select
                    v-model="appEditor.enabled"
                    :options="[{ label: t.statusEnabled, value: true }, { label: t.statusDisabled, value: false }]"
                  />
                </a-form-item>
              </a-col>
            </a-row>
          </a-form>
          <div class="cat-tip cat-tip--drawer">
            <icon-info-circle />
            <span>{{ t.appCodeTip }}</span>
          </div>
          <template #footer>
            <a-button @click="closeAppEditor">{{ t.cancel }}</a-button>
            <a-button type="primary" :loading="appSaving" @click="submitApp">{{ t.save }}</a-button>
          </template>
        </a-drawer>

        <a-drawer
          v-if="menuModalVisible"
          :visible="true"
          :width="drawerWidth"
          :title="t.menuEditTitle"
          unmount-on-close
          @cancel="closeMenuEditor"
        >
          <a-form ref="menuFormRef" :model="menuEditor" :rules="menuRules" layout="vertical">
            <a-form-item :label="t.fieldMenuApp" field="appId" required asterisk-position="end">
              <a-select v-model="menuEditor.appId" :options="appOptions" />
            </a-form-item>
            <a-form-item :label="t.fieldMenuName" field="name" required asterisk-position="end">
              <a-input v-model="menuEditor.name" :placeholder="t.phMenuName" allow-clear />
            </a-form-item>
            <a-form-item :label="t.fieldMenuType" field="type">
              <a-radio-group v-model="menuEditor.type">
                <a-radio value="entry">{{ t.menuTypeEntry }}</a-radio>
                <a-radio value="catalog">{{ t.menuTypeCatalog }}</a-radio>
              </a-radio-group>
            </a-form-item>
            <a-form-item :label="t.fieldMenuRoute" field="route">
              <a-input v-model="menuEditor.route" :placeholder="t.phMenuRoute" allow-clear />
            </a-form-item>
            <a-form-item :label="t.fieldMenuModule" field="moduleKey">
              <a-select
                v-model="menuEditor.moduleKey"
                :options="moduleOptions"
                allow-search
                allow-clear
                :placeholder="t.phMenuModule"
              />
            </a-form-item>
            <a-row :gutter="16">
              <a-col :span="12">
                <a-form-item :label="t.fieldMenuSort" field="sort">
                  <a-input-number v-model="menuEditor.sort" :min="1" style="width: 100%" />
                </a-form-item>
              </a-col>
              <a-col :span="12">
                <a-form-item :label="t.fieldStatus" field="enabled">
                  <a-select
                    v-model="menuEditor.enabled"
                    :options="[{ label: t.statusEnabled, value: true }, { label: t.statusDisabled, value: false }]"
                  />
                </a-form-item>
              </a-col>
            </a-row>
          </a-form>
          <template #footer>
            <a-button @click="closeMenuEditor">{{ t.cancel }}</a-button>
            <a-button type="primary" :loading="menuSaving" @click="submitMenu">{{ t.save }}</a-button>
          </template>
        </a-drawer>
      </div>
    `,
  }

  mountProPage({
    pageKey: 'portal/catalog',
    title: t.title,
    breadcrumb: true,
    pageComponent: PortalCatalogPage,
  })
})()
