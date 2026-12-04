;(function () {
  const STATUS_META = {
    available: { label: '可访问', color: 'green' },
    unconfigured: { label: '暂未配置', color: 'gray' },
    notConnected: { label: '未接入', color: 'gray' },
    unauthorized: { label: '未授权', color: 'gray' },
    disabled: { label: '已停用', color: 'red' },
  }

  // 与顶栏用户信息保持一致，避免同页出现两个不同用户；门户角色在运行时取自统一用户
  const CURRENT_USER = (function () {
    const info = (window.AdminAuth && AdminAuth.getUserInfo && AdminAuth.getUserInfo()) || {}
    return {
      name: info.name || '王立群',
      org: '余姚市水利局 · 防洪调度中心 · ' + (info.department || '调度运行科'),
    }
  })()

  // 门户入口仅下发到应用级，不再展开各系统的功能菜单；可访问状态按应用授权在运行时计算
  const PLATFORM_GROUPS = [
    {
      key: 'business',
      name: '业务应用',
      apps: [
        {
          key: 'business-admin',
          name: '业务后台',
          desc: '洪水预报、调度方案、执行评估与业务配置的统一工作台。',
          platform: '防洪调度业务平台',
          icon: 'icon-dashboard',
          href: './dashboard.html',
        },
        {
          key: 'flood-dispatch-screen',
          name: '防洪调度大屏',
          desc: '余姚市联合防洪调度决策大屏 · 态势总览。',
          platform: '防洪调度业务平台',
          icon: 'icon-desktop',
          href: '../大屏/态势总览/index.html',
        },
        {
          key: 'north-drainage-screen',
          name: '北排水路专题大屏',
          desc: '北排二期水路通道与沿程工程的专题可视化大屏。',
          platform: '北排水路专题',
          icon: 'icon-layer-group',
          href: '',
        },
      ],
    },
    {
      key: 'support',
      name: '公共支撑',
      apps: [
        {
          key: 'iot-platform',
          name: '物联感知平台',
          desc: '监测站点、感知设备与实时数据接入服务。',
          platform: '公共支撑',
          icon: 'icon-mobile',
          href: '',
        },
        {
          key: 'data-platform',
          name: '数据整编平台',
          desc: '长周期采集数据的清洗、整编与资源目录管理。',
          platform: '公共支撑',
          icon: 'icon-storage',
          href: '',
        },
        {
          key: 'knowledge-platform',
          name: '水利知识平台',
          desc: '知识检索问答、六大知识库管理、图谱与知识加工沉淀。',
          platform: '公共支撑',
          icon: 'icon-book',
          href: './kb-dashboard.html',
        },
        {
          key: 'model-platform',
          name: '模型平台',
          desc: '水文、调度模型服务与版本管理。',
          platform: '公共支撑',
          icon: 'icon-tool',
          href: '',
        },
      ],
    },
    {
      key: 'other',
      name: '其他入口',
      apps: [
        {
          key: 'engineering-roaming',
          name: '工程漫游',
          desc: '重点工程三维场景漫游与空间信息查看。',
          platform: '其他系统',
          icon: 'icon-location',
          href: '',
        },
        {
          key: 'gate-control',
          name: '闸站管控系统',
          desc: '闸站、泵站运行监视与管控。',
          platform: '其他系统',
          icon: 'icon-settings',
          href: '',
        },
      ],
    },
  ]

  // 入口状态：已停用 → 已停用；登记未配置 → 暂未配置；已登记按当前用户的应用授权判断；未登记 → 未接入
  function resolveAppStatus(record, store, userId) {
    if (!record) return 'notConnected'
    if (record.enabled === false) return 'disabled'
    if (!record.configured) return 'unconfigured'
    return store.isUserAuthorized(record.key, userId) ? 'available' : 'unauthorized'
  }

  function resolvePlatformGroups() {
    const store = window.PortalSystemStore
    const registered = store.listApps()
    const userId = store.currentUserId()
    const usedKeys = {}
    const groups = PLATFORM_GROUPS.map((group) => {
      const apps = group.apps.map((entry) => {
        const record = registered.find((app) => app.entryKey === entry.key)
        if (record) usedKeys[record.key] = true
        return {
          ...entry,
          name: (record && record.name) || entry.name,
          desc: (record && record.remark) || entry.desc,
          href: record ? record.href || '' : entry.href,
          status: resolveAppStatus(record, store, userId),
        }
      })
      return { ...group, apps }
    })
    // 应用授权中新增的平台按分组并入对应分区展示
    const groupByName = {}
    groups.forEach((group) => {
      groupByName[group.name] = group
    })
    registered.forEach((record) => {
      if (usedKeys[record.key]) return
      const target = groupByName[record.group] || groups[groups.length - 1]
      target.apps.push({
        key: record.entryKey || record.key,
        name: record.name,
        desc: record.remark || '通过统一门户应用授权登记的接入平台。',
        platform: record.group || target.name,
        icon: 'icon-apps',
        href: record.href || '',
        status: resolveAppStatus(record, store, userId),
      })
    })
    return groups
  }

  const RECENT_VISITS = [
    { name: '业务后台', href: './dashboard.html', time: '2026-11-08 09:42' },
    { name: '监测统计', href: './portal-statistics.html', time: '2026-11-08 09:30' },
    { name: '门户管理', href: './portal-organizations.html', time: '2026-11-08 09:12' },
    { name: '空间关系', href: './township-archives.html', time: '2026-11-24 18:20' },
    { name: '水库档案', href: './engineering-list.html?type=reservoir', time: '2026-11-07 17:45' },
  ]

  const PortalHomePage = {
    name: 'PortalHomePage',
    data() {
      return {
        user: CURRENT_USER,
        platformGroups: resolvePlatformGroups(),
        recentVisits: RECENT_VISITS,
      }
    },
    computed: {
      allApps() {
        return this.platformGroups.reduce((list, group) => list.concat(group.apps), [])
      },
      reachableCount() {
        return this.allApps.filter((app) => app.status === 'available').length
      },
      // 当前用户的门户角色，取自统一用户
      portalRoles() {
        const store = window.PortalSystemStore
        const user = store.getUser(store.currentUserId())
        const roles = (user && user.roles) || []
        return roles.length ? roles.join(' / ') : '无'
      },
      scopeItems() {
        return [
          { key: 'user', label: '当前用户', value: this.user.name, icon: 'icon-user' },
          { key: 'org', label: '所属组织', value: this.user.org, icon: 'icon-location' },
          { key: 'role', label: '门户角色', value: this.portalRoles, icon: 'icon-user-group' },
          {
            key: 'group',
            label: '应用分组',
            value: this.platformGroups.length + ' 个',
            icon: 'icon-apps',
          },
          {
            key: 'app',
            label: '授权应用',
            value: '已授权 ' + this.reachableCount + ' 个',
            icon: 'icon-dashboard',
          },
        ]
      },
    },
    methods: {
      statusMeta(status) {
        return STATUS_META[status] || STATUS_META.notConnected
      },
      openGuide() {
        // 重新启用登录引导：清除关闭标记并打开引导页
        AdminAuth.setGuideDismissed(false)
        window.location.href = './portal-guide.html'
      },
      groupCount(group) {
        return group.apps.length
      },
      onOpen(app) {
        if (app.status === 'available' && app.href) {
          window.location.href = app.href
          return
        }
        if (app.status === 'unauthorized') {
          ArcoVue.Message.info('目标应用未授权，仅可进入门户')
          return
        }
        if (app.status === 'disabled') {
          ArcoVue.Message.info('该应用已停用，暂不可访问')
          return
        }
        ArcoVue.Message.info('该应用暂未配置，暂不可访问')
      },
    },
    template: `
      <div class="list-card-page portal-home-page">
        <a-card class="general-card portal-hero" :bordered="false">
          <div class="portal-hero-body">
            <div class="portal-hero-text">
              <h2 class="portal-hero-title">你好，{{ user.name }}</h2>
              <a-typography-text type="secondary" class="portal-guide-link" @click="openGuide">查看应用引导页</a-typography-text>
            </div>
            <div class="portal-hero-badges">
              <span v-for="item in scopeItems" :key="item.key" class="portal-badge">
                <component :is="item.icon" />
                <span class="portal-badge-label">{{ item.label }}</span>
                <span class="portal-badge-value">{{ item.value }}</span>
              </span>
            </div>
          </div>
        </a-card>

        <section v-for="group in platformGroups" :key="group.key" class="portal-group">
          <div class="portal-group-head">
            <div class="portal-group-title-wrap">
              <span class="portal-group-bar"></span>
              <h3 class="portal-group-title">{{ group.name }}</h3>
            </div>
            <a-tag size="small" class="portal-group-count">{{ groupCount(group) }} 个应用</a-tag>
          </div>
          <a-row :gutter="[16, 16]">
            <a-col
              v-for="app in group.apps"
              :key="app.key"
              :xs="24"
              :sm="12"
              :md="8"
              :lg="6"
            >
              <a-card
                class="list-card-item portal-app-card"
                :class="{ 'is-muted': app.status !== 'available' }"
                hoverable
                @click="onOpen(app)"
              >
                <div class="portal-app-head">
                  <span class="portal-app-icon" aria-hidden="true">
                    <component :is="app.icon" />
                  </span>
                  <a-tag size="small" :color="statusMeta(app.status).color">{{ statusMeta(app.status).label }}</a-tag>
                </div>
                <div class="list-card-title-row">
                  <a-typography-paragraph :ellipsis="{ rows: 1 }" class="list-card-title">{{ app.name }}</a-typography-paragraph>
                </div>
                <a-typography-paragraph type="secondary" :ellipsis="{ rows: 2 }" class="list-card-desc">{{ app.desc }}</a-typography-paragraph>
                <div class="portal-app-footer">
                  <a-button
                    size="small"
                    type="primary"
                    :disabled="app.status === 'disabled'"
                    @click.stop="onOpen(app)"
                  >
                    {{ app.status === 'available' ? '进入' : app.status === 'unauthorized' ? '申请授权' : app.status === 'disabled' ? '已停用' : '查看说明' }}
                  </a-button>
                </div>
              </a-card>
            </a-col>
          </a-row>
        </section>

        <a-card class="general-card portal-recent" :bordered="false">
          <div class="portal-group-head">
            <div class="portal-group-title-wrap">
              <span class="portal-group-bar"></span>
              <h3 class="portal-group-title">最近访问</h3>
            </div>
          </div>
          <ul class="portal-recent-list">
            <li v-for="item in recentVisits" :key="item.name" class="portal-recent-item">
              <span class="portal-recent-name">
                <a :href="item.href">{{ item.name }}</a>
              </span>
              <span class="portal-recent-time">{{ item.time }}</span>
            </li>
          </ul>
        </a-card>

        <p class="portal-foot-note">注：数据为原型示意；未授权、停用与暂未配置状态仅演示，不构成真实授权结果。</p>
      </div>
    `,
  }

  mountProPage({
    pageKey: 'portal/home',
    title: '统一门户应用入口',
    pageComponent: PortalHomePage,
    breadcrumb: true,
  })
})()


