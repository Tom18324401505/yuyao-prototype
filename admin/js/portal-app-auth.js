;(function () {
  const ArcoVue = window.ArcoVue
  const Store = window.PortalSystemStore

  // 分组标签配色与可选项
  const GROUP_COLORS = {
    业务应用: 'arcoblue',
    公共支撑: 'cyan',
    其他入口: 'purple',
  }

  const GROUP_OPTIONS = [
    { label: '业务应用', value: '业务应用' },
    { label: '公共支撑', value: '公共支撑' },
    { label: '其他入口', value: '其他入口' },
  ]

  // 直接授权记录的来源：portal=门户授权，sub_app=子应用新增
  const GRANT_SOURCES = {
    portal: { label: '用户授权', color: 'green' },
    sub_app: { label: '本应用新增', color: 'purple' },
  }

  function emptyAuth() {
    return { orgGrants: [], userGrants: [], admins: [] }
  }

  function emptyAppEditor() {
    return {
      key: '',
      name: '',
      code: '',
      group: '业务应用',
      href: '',
      client: '',
      sort: 1,
      enabled: true,
      remark: '',
    }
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

  const PortalAppAuthPage = {
    name: 'PortalAppAuthPage',
    data() {
      return {
        keyword: '',
        apps: [],
        users: [],
        orgTree: [],
        groupOptions: GROUP_OPTIONS,
        selectedKey: '',
        auth: emptyAuth(),
        activeTab: 'org',
        isMobile: typeof window !== 'undefined' ? window.innerWidth <= 768 : false,
        // 列宽按单元格内容实测：固定列留余量，组织列自适应（超长省略）；操作列固定在右侧，窄屏表内滚动时仍可见
        orgColumns: [
          { title: '组织机构', dataIndex: 'orgPath', ellipsis: true, tooltip: true },
          { title: '含下级', dataIndex: 'includeDescendants', width: 80, slotName: 'includeDescendants' },
          { title: '授权时间', dataIndex: 'grantedAt', width: 158 },
          { title: '操作人', dataIndex: 'operator', width: 78 },
          { title: '操作', slotName: 'op', width: 74, fixed: 'right' },
        ],
        userColumns: [
          { title: '账号', dataIndex: 'account', width: 104 },
          { title: '姓名', dataIndex: 'name', width: 78 },
          { title: '所属组织', dataIndex: 'orgName', ellipsis: true, tooltip: true },
          { title: '授权来源', slotName: 'source', width: 114 },
          { title: '授权时间', dataIndex: 'grantedAt', width: 158 },
          { title: '操作人', dataIndex: 'operator', width: 78 },
          { title: '操作', slotName: 'op', width: 74, fixed: 'right' },
        ],
        adminColumns: [
          { title: '账号', dataIndex: 'account', width: 104 },
          { title: '姓名', dataIndex: 'name', width: 78 },
          { title: '所属组织', dataIndex: 'orgName', ellipsis: true, tooltip: true },
          { title: '指定时间', dataIndex: 'grantedAt', width: 158 },
          { title: '操作', slotName: 'op', width: 112, fixed: 'right' },
        ],
        appDrawerVisible: false,
        appSaving: false,
        appEditor: emptyAppEditor(),
        appRules: {
          name: [{ required: true, message: '请输入平台名称' }],
          code: [{ required: true, message: '请输入平台编码' }],
          group: [{ required: true, message: '请选择所属分组' }],
        },
        orgModalVisible: false,
        orgSaving: false,
        orgEditor: { orgKey: undefined, includeDescendants: true },
        orgRules: {
          orgKey: [{ required: true, message: '请选择组织机构' }],
        },
        userModalVisible: false,
        userSaving: false,
        userEditor: { userIds: [] },
        userRules: {
          userIds: [{ required: true, message: '请选择用户' }],
        },
        adminModalVisible: false,
        adminSaving: false,
        adminEditor: { userId: undefined },
        adminRules: {
          userId: [{ required: true, message: '请选择用户' }],
        },
      }
    },
    computed: {
      filteredApps() {
        const kw = String(this.keyword || '')
          .trim()
          .toLowerCase()
        if (!kw) return this.apps
        return this.apps.filter(
          (app) =>
            String(app.name || '').toLowerCase().includes(kw) ||
            String(app.code || '').toLowerCase().includes(kw)
        )
      },
      selectedApp() {
        return this.apps.find((app) => app.key === this.selectedKey) || null
      },
      userMap() {
        const map = {}
        this.users.forEach((user) => {
          map[user.id] = user
        })
        return map
      },
      // 仅列未撤销的组织授权
      orgRows() {
        return (this.auth.orgGrants || [])
          .filter((grant) => !grant.revokedAt)
          .map((grant) => ({
            ...grant,
            orgPath: Store.orgPathText(grant.orgKey) || '—',
            operator: this.operatorName(grant.grantedBy),
          }))
      },
      // 仅列有效的直接授权
      userRows() {
        return (this.auth.userGrants || [])
          .filter((grant) => !grant.revokedAt)
          .map((grant) => ({
            ...this.toUserRow(grant),
            source: GRANT_SOURCES[grant.source] || Store.sourceMeta(grant.source),
          }))
      },
      adminRows() {
        return (this.auth.admins || [])
          .filter((item) => !item.revokedAt)
          .map((item) => this.toUserRow(item))
      },
      // 可授权的用户：排除已有有效直接授权的
      userOptions() {
        const granted = {}
        ;(this.auth.userGrants || []).forEach((grant) => {
          if (!grant.revokedAt) granted[grant.userId] = true
        })
        return this.users
          .filter((user) => !granted[user.id])
          .map((user) => ({ label: this.userOptionLabel(user), value: user.id }))
      },
      // 指定管理员仅限已授权用户，排除已是管理员的
      adminOptions() {
        const admin = {}
        ;(this.auth.admins || []).forEach((item) => {
          if (!item.revokedAt) admin[item.userId] = true
        })
        return Store.authorizedUserIds(this.selectedKey)
          .filter((id) => !admin[id] && this.userMap[id])
          .map((id) => ({ label: this.userOptionLabel(this.userMap[id]), value: id }))
      },
      editorWidth() {
        return this.isMobile ? 'calc(100vw - 32px)' : 480
      },
      drawerWidth() {
        return this.isMobile ? '100%' : 480
      },
    },
    mounted() {
      this._onResize = () => {
        this.isMobile = window.innerWidth <= 768
      }
      window.addEventListener('resize', this._onResize)
      this.orgTree = Store.loadOrgs()
      this.users = Store.loadUsers()
      this.fetchList()
    },
    beforeUnmount() {
      if (this._onResize) window.removeEventListener('resize', this._onResize)
    },
    methods: {
      // 读取平台与应用及授权计数；保持当前选中，无选中时取第一项
      fetchList() {
        this.apps = Store.listApps().map((app) => ({
          ...app,
          summary: Store.appSummary(app.key),
        }))
        if (!this.apps.some((app) => app.key === this.selectedKey)) {
          this.selectedKey = this.apps.length ? this.apps[0].key : ''
        }
        this.fetchAuth()
      },
      fetchAuth() {
        this.auth = this.selectedKey ? Store.loadAuth(this.selectedKey) : emptyAuth()
      },
      groupColor(group) {
        return GROUP_COLORS[group] || 'gray'
      },
      onSelectApp(app) {
        if (this.selectedKey === app.key) return
        this.selectedKey = app.key
        this.fetchAuth()
      },
      // 操作人取统一用户姓名，取不到显示“—”
      operatorName(userId) {
        const user = userId ? Store.getUser(userId) : null
        return user ? user.name : '—'
      },
      // 授权记录补齐账号、姓名、所属组织
      toUserRow(record) {
        const user = this.userMap[record.userId] || {}
        return {
          ...record,
          account: user.account || '—',
          name: user.name || '—',
          orgName: user.orgKey ? Store.orgLabel(user.orgKey) : '—',
          operator: this.operatorName(record.grantedBy),
        }
      },
      userOptionLabel(user) {
        return (
          user.account +
          '（' +
          user.name +
          '）· ' +
          (user.orgKey ? Store.orgLabel(user.orgKey) : '—')
        )
      },
      // 表单校验通过后执行
      validateThen(refName, run) {
        const formRef = this.$refs[refName]
        if (!formRef || typeof formRef.validate !== 'function') {
          run()
          return
        }
        formRef.validate((errors) => {
          if (!errors) run()
        })
      },
      // 平台新增 / 编辑 / 启停
      openAppCreate() {
        const maxSort = this.apps.reduce((max, item) => Math.max(max, Number(item.sort) || 0), 0)
        this.appEditor = {
          ...emptyAppEditor(),
          sort: maxSort + 1,
        }
        this.appDrawerVisible = true
        this.$nextTick(() => {
          const formRef = this.$refs.appFormRef
          if (formRef && typeof formRef.clearValidate === 'function') formRef.clearValidate()
        })
      },
      openAppEdit() {
        const app = this.selectedApp
        if (!app) return
        this.appEditor = {
          key: app.key,
          name: app.name || '',
          code: app.code || '',
          group: app.group || '业务应用',
          href: app.href || '',
          client: app.client || '',
          sort: Number(app.sort) || 1,
          enabled: app.enabled !== false,
          remark: app.remark || '',
        }
        this.appDrawerVisible = true
        this.$nextTick(() => {
          const formRef = this.$refs.appFormRef
          if (formRef && typeof formRef.clearValidate === 'function') formRef.clearValidate()
        })
      },
      closeAppEditor() {
        this.appDrawerVisible = false
        this.appSaving = false
      },
      submitApp() {
        this.validateThen('appFormRef', () => {
          this.appSaving = true
          setTimeout(() => {
            const ed = this.appEditor
            const res = ed.key
              ? Store.updateApp(ed.key, {
                  name: ed.name,
                  group: ed.group,
                  href: ed.href,
                  client: ed.client,
                  sort: ed.sort,
                  enabled: ed.enabled,
                  remark: ed.remark,
                })
              : Store.createApp({
                  name: ed.name,
                  code: ed.code,
                  group: ed.group,
                  href: ed.href,
                  client: ed.client,
                  sort: ed.sort,
                  enabled: ed.enabled,
                  remark: ed.remark,
                })
            this.appSaving = false
            if (!res.ok) {
              ArcoVue.Message.error(res.message)
              return
            }
            this.appDrawerVisible = false
            if (!ed.key && res.app) {
              this.selectedKey = res.app.key
              this.activeTab = 'org'
            }
            this.fetchList()
            ArcoVue.Message.success(ed.key ? '保存成功' : '新增成功')
          }, 180)
        })
      },
      toggleAppEnabled() {
        const app = this.selectedApp
        if (!app) return
        const next = app.enabled === false
        openConfirm({
          title: next ? '启用平台' : '停用平台',
          content: next
            ? '确认启用「' + app.name + '」？启用后已授权用户可从门户进入。'
            : '停用后「' + app.name + '」入口及在线访问将不可用，历史编码保留。确认停用？',
          okText: next ? '启用' : '停用',
          cancelText: '取消',
          okButtonProps: next ? undefined : { status: 'danger' },
          onOk: () => {
            const res = Store.toggleAppEnabled(app.key, next)
            if (!res.ok) {
              ArcoVue.Message.error(res.message)
              return
            }
            this.fetchList()
            ArcoVue.Message.success(next ? '已启用' : '已停用')
          },
        })
      },
      // 授权组织
      openOrgGrant() {
        this.orgEditor = { orgKey: undefined, includeDescendants: true }
        this.orgModalVisible = true
        this.$nextTick(() => {
          const formRef = this.$refs.orgFormRef
          if (formRef && typeof formRef.clearValidate === 'function') formRef.clearValidate()
        })
      },
      closeOrgGrant() {
        this.orgModalVisible = false
        this.orgSaving = false
      },
      submitOrgGrant() {
        this.validateThen('orgFormRef', () => {
          this.orgSaving = true
          setTimeout(() => {
            const appKey = this.selectedKey
            const res = Store.grantOrg(appKey, {
              orgKey: this.orgEditor.orgKey,
              includeDescendants: this.orgEditor.includeDescendants,
            })
            this.orgSaving = false
            if (!res.ok) {
              ArcoVue.Message.error(res.message)
              return
            }
            this.orgModalVisible = false
            this.fetchList()
            ArcoVue.Message.success('授权成功')
          }, 200)
        })
      },
      revokeOrg(record) {
        const appKey = this.selectedKey
        openConfirm({
          title: '撤销授权',
          content: '确认撤销「' + record.orgPath + '」对本应用的授权？',
          okText: '撤销',
          cancelText: '取消',
          okButtonProps: { status: 'danger' },
          onOk: () => {
            const res = Store.revokeOrgGrant(appKey, record.id)
            if (!res.ok) {
              ArcoVue.Message.error(res.message)
              return
            }
            this.fetchList()
            ArcoVue.Message.success('已撤销授权')
          },
        })
      },
      // 授权用户
      openUserGrant() {
        this.userEditor = { userIds: [] }
        this.userModalVisible = true
        this.$nextTick(() => {
          const formRef = this.$refs.userFormRef
          if (formRef && typeof formRef.clearValidate === 'function') formRef.clearValidate()
        })
      },
      closeUserGrant() {
        this.userModalVisible = false
        this.userSaving = false
      },
      submitUserGrant() {
        this.validateThen('userFormRef', () => {
          this.userSaving = true
          setTimeout(() => {
            const appKey = this.selectedKey
            const res = Store.grantUsers(appKey, this.userEditor.userIds.slice())
            this.userSaving = false
            this.userModalVisible = false
            this.fetchList()
            if (res.added) ArcoVue.Message.success('已授权 ' + res.added + ' 个用户')
            else ArcoVue.Message.info('所选用户已授权')
          }, 200)
        })
      },
      revokeUser(record) {
        const appKey = this.selectedKey
        openConfirm({
          title: '撤销授权',
          content: '确认撤销「' + record.name + '」对本应用的直接授权？',
          okText: '撤销',
          cancelText: '取消',
          okButtonProps: { status: 'danger' },
          onOk: () => {
            Store.revokeUserGrant(appKey, record.userId)
            this.fetchList()
            ArcoVue.Message.success('已撤销授权')
          },
        })
      },
      // 应用管理员
      openAdminAssign() {
        this.adminEditor = { userId: undefined }
        this.adminModalVisible = true
        this.$nextTick(() => {
          const formRef = this.$refs.adminFormRef
          if (formRef && typeof formRef.clearValidate === 'function') formRef.clearValidate()
        })
      },
      closeAdminAssign() {
        this.adminModalVisible = false
        this.adminSaving = false
      },
      submitAdminAssign() {
        if (!this.adminOptions.length) return
        this.validateThen('adminFormRef', () => {
          this.adminSaving = true
          setTimeout(() => {
            const appKey = this.selectedKey
            const res = Store.setAdmin(appKey, this.adminEditor.userId, true)
            this.adminSaving = false
            if (!res.ok) {
              ArcoVue.Message.error(res.message)
              return
            }
            this.adminModalVisible = false
            this.fetchList()
            ArcoVue.Message.success('已指定应用管理员')
          }, 200)
        })
      },
      revokeAdmin(record) {
        const appKey = this.selectedKey
        openConfirm({
          title: '撤销管理员',
          content: '确认撤销「' + record.name + '」的应用管理员身份？',
          okText: '撤销',
          cancelText: '取消',
          okButtonProps: { status: 'danger' },
          onOk: () => {
            const res = Store.setAdmin(appKey, record.userId, false)
            if (!res.ok) {
              ArcoVue.Message.error(res.message)
              return
            }
            this.fetchList()
            ArcoVue.Message.success('已撤销管理员')
          },
        })
      },
    },
    // 弹窗内的下拉统一向上弹出：多选选中后保持展开，向下会遮挡底部「取消 / 确定」
    template: `
      <div class="list-master-detail-page pa-page">
        <div class="list-md-layout">
          <div class="list-md-master">
            <a-card class="general-card pro-page-card" :bordered="false">
              <div class="list-md-master-header">
                <div class="list-md-master-title-row">
                  <span class="list-md-master-title">平台与应用</span>
                  <span class="list-md-master-count">{{ filteredApps.length }} 个</span>
                </div>
                <a-input-search v-model="keyword" allow-clear placeholder="搜索平台名称 / 编码" />
                <a-button type="primary" long @click="openAppCreate">
                  <template #icon><icon-plus /></template>新增平台
                </a-button>
              </div>
              <div class="list-md-list">
                <div
                  v-for="item in filteredApps"
                  :key="item.key"
                  class="list-md-item"
                  :class="{ 'is-active': item.key === selectedKey }"
                  @click="onSelectApp(item)"
                >
                  <div class="list-md-item-top">
                    <div class="list-md-item-title">{{ item.name }}</div>
                    <a-tag size="small" :color="groupColor(item.group)">{{ item.group }}</a-tag>
                  </div>
                  <div class="list-md-item-meta">
                    <span class="pa-item-code">{{ item.code }}</span>
                    <a-tag v-if="item.enabled === false" size="small" color="red">已停用</a-tag>
                    <a-tag v-else-if="!item.configured" size="small" color="gray">暂未配置</a-tag>
                  </div>
                  <div class="list-md-item-meta">
                    <span class="pa-item-count">授权组织 {{ item.summary.orgCount }} · 授权用户 {{ item.summary.userCount }} · 管理员 {{ item.summary.adminCount }}</span>
                  </div>
                </div>
                <a-empty v-if="!filteredApps.length" description="暂无匹配的平台" />
              </div>
            </a-card>
          </div>

          <div class="list-md-detail">
            <a-card class="general-card" :bordered="false">
              <div v-if="!selectedApp" class="list-md-detail-empty">
                <a-empty description="请选择左侧平台查看授权详情" />
              </div>
              <div v-else class="list-md-detail-body">
                <div class="list-md-detail-header">
                  <div class="list-md-detail-header-main">
                    <div class="list-md-detail-heading">
                      <h3 class="list-md-detail-title">{{ selectedApp.name }}</h3>
                      <div class="list-md-detail-tags">
                        <span class="pa-detail-code">{{ selectedApp.code }}</span>
                        <a-tag size="small" :color="groupColor(selectedApp.group)">{{ selectedApp.group }}</a-tag>
                        <a-badge
                          v-if="selectedApp.enabled !== false"
                          status="success"
                          text="启用"
                        />
                        <a-badge v-else color="gray" text="停用" />
                        <a-tag v-if="!selectedApp.configured" size="small" color="gray">暂未配置</a-tag>
                      </div>
                      <div class="pa-detail-meta">
                        <span>入口地址：<code class="pa-mono">{{ selectedApp.href || '未配置' }}</code></span>
                        <span v-if="selectedApp.client">认证客户端：<code class="pa-mono">{{ selectedApp.client }}</code></span>
                        <span>排序：{{ selectedApp.sort }}</span>
                      </div>
                      <div v-if="selectedApp.remark" class="pa-detail-remark">{{ selectedApp.remark }}</div>
                    </div>
                    <a-space wrap class="list-md-detail-actions">
                      <a-button @click="openAppEdit">编辑</a-button>
                      <a-button
                        :status="selectedApp.enabled !== false ? 'warning' : 'success'"
                        @click="toggleAppEnabled"
                      >{{ selectedApp.enabled !== false ? '停用' : '启用' }}</a-button>
                    </a-space>
                  </div>
                  <div class="list-md-metric-grid list-md-metric-grid--header">
                    <div class="list-md-metric">
                      <div class="list-md-metric-label">已授权用户</div>
                      <div class="list-md-metric-value">{{ selectedApp.summary.authorizedCount }}</div>
                    </div>
                    <div class="list-md-metric">
                      <div class="list-md-metric-label">授权组织</div>
                      <div class="list-md-metric-value">{{ selectedApp.summary.orgCount }}</div>
                    </div>
                    <div class="list-md-metric">
                      <div class="list-md-metric-label">直接授权用户</div>
                      <div class="list-md-metric-value">{{ selectedApp.summary.userCount }}</div>
                    </div>
                    <div class="list-md-metric">
                      <div class="list-md-metric-label">应用管理员</div>
                      <div class="list-md-metric-value">{{ selectedApp.summary.adminCount }}</div>
                    </div>
                  </div>
                </div>

                <div class="list-md-detail-stack">
                  <a-tabs v-model:active-key="activeTab" class="pa-tabs">
                    <a-tab-pane key="org" title="授权组织">
                      <div class="pa-pane-toolbar">
                        <a-button type="primary" @click="openOrgGrant">
                          <template #icon><icon-plus /></template>授权组织
                        </a-button>
                      </div>
                      <div class="list-md-table-wrap">
                        <a-table
                          v-if="orgRows.length"
                          row-key="id"
                          :columns="orgColumns"
                          :data="orgRows"
                          :pagination="false"
                          :bordered="false"
                          :scroll="{ x: 710 }"
                        >
                          <template #includeDescendants="{ record }">
                            {{ record.includeDescendants ? '是' : '否' }}
                          </template>
                          <template #op="{ record }">
                            <a-space class="pro-table-ops">
                              <a-button type="text" size="mini" status="danger" @click="revokeOrg(record)">撤销</a-button>
                            </a-space>
                          </template>
                        </a-table>
                        <div v-else class="pa-empty-tip">
                          <a-empty description="暂无授权组织" />
                        </div>
                      </div>
                    </a-tab-pane>

                    <a-tab-pane key="user" title="授权用户">
                      <div class="pa-pane-toolbar">
                        <a-button type="primary" @click="openUserGrant">
                          <template #icon><icon-plus /></template>授权用户
                        </a-button>
                      </div>
                      <div class="list-md-table-wrap">
                        <a-table
                          v-if="userRows.length"
                          row-key="id"
                          :columns="userColumns"
                          :data="userRows"
                          :pagination="false"
                          :bordered="false"
                          :scroll="{ x: 730 }"
                        >
                          <template #source="{ record }">
                            <a-tag size="small" :color="record.source.color">{{ record.source.label }}</a-tag>
                          </template>
                          <template #op="{ record }">
                            <a-space class="pro-table-ops">
                              <a-button type="text" size="mini" status="danger" @click="revokeUser(record)">撤销</a-button>
                            </a-space>
                          </template>
                        </a-table>
                        <div v-else class="pa-empty-tip">
                          <a-empty description="暂无授权用户" />
                        </div>
                      </div>
                    </a-tab-pane>

                    <a-tab-pane key="admin" title="应用管理员">
                      <div class="pa-pane-toolbar">
                        <a-button type="primary" @click="openAdminAssign">
                          <template #icon><icon-plus /></template>指定管理员
                        </a-button>
                      </div>
                      <div class="list-md-table-wrap">
                        <a-table
                          v-if="adminRows.length"
                          row-key="userId"
                          :columns="adminColumns"
                          :data="adminRows"
                          :pagination="false"
                          :bordered="false"
                          :scroll="{ x: 600 }"
                        >
                          <template #op="{ record }">
                            <a-space class="pro-table-ops">
                              <a-button type="text" size="mini" status="danger" @click="revokeAdmin(record)">撤销管理员</a-button>
                            </a-space>
                          </template>
                        </a-table>
                        <div v-else class="pa-empty-tip">
                          <a-empty description="暂无应用管理员" />
                        </div>
                      </div>
                    </a-tab-pane>
                  </a-tabs>
                </div>
              </div>
            </a-card>
          </div>
        </div>

        <a-drawer
          v-if="appDrawerVisible"
          :visible="true"
          :width="drawerWidth"
          :title="appEditor.key ? '编辑平台' : '新增平台'"
          unmount-on-close
          @cancel="closeAppEditor"
        >
          <a-form ref="appFormRef" :model="appEditor" :rules="appRules" layout="vertical">
            <a-form-item label="平台名称" field="name" required asterisk-position="end">
              <a-input v-model="appEditor.name" placeholder="如 智慧水文平台" allow-clear />
            </a-form-item>
            <a-form-item label="平台编码" field="code" required asterisk-position="end">
              <a-input
                v-model="appEditor.code"
                :disabled="Boolean(appEditor.key)"
                placeholder="如 APP-HYDRO"
                allow-clear
              />
            </a-form-item>
            <a-form-item label="所属分组" field="group" required asterisk-position="end">
              <a-select v-model="appEditor.group" :options="groupOptions" placeholder="请选择所属分组" />
            </a-form-item>
            <a-form-item label="入口地址" field="href">
              <a-input v-model="appEditor.href" placeholder="如 ./hydro.html 或 /hydro/workbench，留空为暂未配置" allow-clear />
            </a-form-item>
            <a-form-item label="认证客户端标识" field="client">
              <a-input v-model="appEditor.client" placeholder="如 client-hydro-work（非密钥标识）" allow-clear />
            </a-form-item>
            <a-row :gutter="16">
              <a-col :span="12">
                <a-form-item label="排序" field="sort">
                  <a-input-number v-model="appEditor.sort" :min="1" style="width: 100%" />
                </a-form-item>
              </a-col>
              <a-col :span="12">
                <a-form-item label="状态" field="enabled">
                  <a-select
                    v-model="appEditor.enabled"
                    :options="[{ label: '启用', value: true }, { label: '停用', value: false }]"
                  />
                </a-form-item>
              </a-col>
            </a-row>
            <a-form-item label="平台说明" field="remark">
              <a-textarea
                v-model="appEditor.remark"
                placeholder="简要说明平台职责与入口用途"
                :auto-size="{ minRows: 3, maxRows: 5 }"
              />
            </a-form-item>
          </a-form>
          <template #footer>
            <a-button @click="closeAppEditor">取消</a-button>
            <a-button type="primary" :loading="appSaving" @click="submitApp">保存</a-button>
          </template>
        </a-drawer>

        <a-modal
          v-if="orgModalVisible"
          :visible="true"
          title="授权组织"
          title-align="start"
          :width="editorWidth"
          :footer="false"
          unmount-on-close
          @cancel="closeOrgGrant"
        >
          <a-form ref="orgFormRef" :model="orgEditor" :rules="orgRules" layout="vertical">
            <a-form-item label="组织机构" field="orgKey" required asterisk-position="end">
              <a-tree-select
                v-model="orgEditor.orgKey"
                :data="orgTree"
                :tree-props="{ defaultExpandAll: true, blockNode: true }"
                :trigger-props="{ position: 'tl' }"
                placeholder="请选择组织机构"
                allow-clear
                allow-search
              />
            </a-form-item>
            <a-form-item label="包含下级组织" field="includeDescendants">
              <a-switch v-model="orgEditor.includeDescendants" />
            </a-form-item>
          </a-form>
          <div class="pro-modal-footer-actions">
            <a-space>
              <a-button @click="closeOrgGrant">取消</a-button>
              <a-button type="primary" :loading="orgSaving" @click="submitOrgGrant">确定</a-button>
            </a-space>
          </div>
        </a-modal>

        <a-modal
          v-if="userModalVisible"
          :visible="true"
          title="授权用户"
          title-align="start"
          :width="editorWidth"
          :footer="false"
          unmount-on-close
          @cancel="closeUserGrant"
        >
          <a-form v-if="userOptions.length" ref="userFormRef" :model="userEditor" :rules="userRules" layout="vertical">
            <a-form-item label="授权用户" field="userIds" required asterisk-position="end">
              <a-select
                v-model="userEditor.userIds"
                :options="userOptions"
                :trigger-props="{ position: 'tl' }"
                placeholder="请选择用户，可多选"
                multiple
                allow-clear
                allow-search
                :max-tag-count="3"
              />
            </a-form-item>
          </a-form>
          <div v-else class="pa-modal-empty">
            <a-empty description="暂无可授权的用户" />
          </div>
          <div class="pro-modal-footer-actions">
            <a-space>
              <a-button @click="closeUserGrant">取消</a-button>
              <a-button type="primary" :loading="userSaving" :disabled="!userOptions.length" @click="submitUserGrant">确定</a-button>
            </a-space>
          </div>
        </a-modal>

        <a-modal
          v-if="adminModalVisible"
          :visible="true"
          title="指定管理员"
          title-align="start"
          :width="editorWidth"
          :footer="false"
          unmount-on-close
          @cancel="closeAdminAssign"
        >
          <a-form v-if="adminOptions.length" ref="adminFormRef" :model="adminEditor" :rules="adminRules" layout="vertical">
            <a-form-item label="应用管理员" field="userId" required asterisk-position="end">
              <a-select
                v-model="adminEditor.userId"
                :options="adminOptions"
                :trigger-props="{ position: 'tl' }"
                placeholder="请选择已授权用户"
                allow-clear
                allow-search
              />
            </a-form-item>
          </a-form>
          <div v-else class="pa-modal-empty">
            <a-empty description="暂无可选的已授权用户" />
          </div>
          <div class="pro-modal-footer-actions">
            <a-space>
              <a-button @click="closeAdminAssign">取消</a-button>
              <a-button type="primary" :loading="adminSaving" :disabled="!adminOptions.length" @click="submitAdminAssign">确定</a-button>
            </a-space>
          </div>
        </a-modal>
      </div>
    `,
  }

  mountProPage({
    pageKey: 'portal/app-auth',
    title: '应用授权',
    pageComponent: PortalAppAuthPage,
    breadcrumb: true,
  })
})()
