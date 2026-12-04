;(function () {
  const statusMap = {
    enabled: { label: '启用', color: 'green' },
    disabled: { label: '停用', color: 'gray' },
    locked: { label: '锁定', color: 'orange' },
  }

  const recordTypeMap = {
    密码重置: { color: 'purple' },
    锁定: { color: 'orange' },
    解锁: { color: 'green' },
    停用: { color: 'gray' },
    启用: { color: 'green' },
    编辑: { color: 'blue' },
    新增: { color: 'arcoblue' },
  }

  // 门户角色：只决定门户自身的管理权限，子应用角色由各子应用管理；与「角色分组与授权」页门户管理组、统计查看组内的启用角色一致
  const ROLE_OPTIONS = ['门户管理员', '授权管理员', '组织管理员', '统计查看者']

  // 组织机构与统一用户取自共享数据层（portal-system-store.js）；账号变更记录为页面内示意数据
  const RECORD_SEED = [
    {
      id: 'r1',
      userId: 'u6',
      time: '2026-11-01 10:05',
      action: '锁定',
      operator: '孙倩',
      note: '连续 5 次登录失败，账号自动锁定',
    },
    {
      id: 'r2',
      userId: 'u1',
      time: '2026-10-28 16:42',
      action: '密码重置',
      operator: '孙倩',
      note: '提交密码重置指令，凭证不在页面展示',
    },
    {
      id: 'r3',
      userId: 'u4',
      time: '2026-10-21 09:15',
      action: '停用',
      operator: '吴晓峰',
      note: '岗位调整，暂停账号使用',
    },
  ]

  function pad(n) {
    return String(n).padStart(2, '0')
  }

  function nowText() {
    const d = new Date()
    return (
      d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate()) + ' ' + pad(d.getHours()) + ':' + pad(d.getMinutes())
    )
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
    ;(node.children || []).forEach((child) => {
      keys.push(...collectKeys(child))
    })
    return keys
  }

  function emptyForm() {
    return { orgKey: undefined, keyword: '', status: undefined }
  }

  function emptyEditor() {
    return {
      id: '',
      account: '',
      name: '',
      phone: '',
      orgKey: undefined,
      roles: [],
      status: 'enabled',
    }
  }

  function openConfirm(options) {
    return ArcoVue.Modal.confirm({
      simple: true,
      titleAlign: 'start',
      modalClass: 'pro-confirm-modal',
      width: 360,
      ...options,
    })
  }

  const PortalUsersPage = {
    name: 'PortalUsersPage',
    data() {
      return {
        statusMap,
        recordTypeMap,
        orgTree: PortalSystemStore.loadOrgs(),
        roleOptions: ROLE_OPTIONS.map((label) => ({ label, value: label })),
        statusOptions: [
          { label: '启用', value: 'enabled' },
          { label: '停用', value: 'disabled' },
          { label: '锁定', value: 'locked' },
        ],
        users: PortalSystemStore.loadUsers(),
        records: RECORD_SEED.map((record) => ({ ...record })),
        form: emptyForm(),
        query: emptyForm(),
        pagination: { current: 1, pageSize: 10 },
        isMobile: typeof window !== 'undefined' ? window.innerWidth <= 768 : false,
        drawerVisible: false,
        detail: null,
        editorVisible: false,
        editorMode: 'create',
        editor: emptyEditor(),
        saving: false,
        editorRules: {
          account: [{ required: true, message: '请输入账号' }],
          name: [{ required: true, message: '请输入姓名' }],
          phone: [{ required: true, message: '请输入电话' }],
          orgKey: [{ required: true, message: '请选择所属组织' }],
        },
        columns: [
          { title: '账号', dataIndex: 'account', width: 120 },
          { title: '姓名', dataIndex: 'name', width: 100 },
          { title: '电话', dataIndex: 'phone', width: 130 },
          { title: '所属组织', dataIndex: 'orgKey', minWidth: 170, slotName: 'orgKey' },
          { title: '门户角色', dataIndex: 'roles', minWidth: 180, slotName: 'roles' },
          { title: '授权应用', dataIndex: 'apps', width: 240, slotName: 'apps' },
          { title: '状态', dataIndex: 'status', width: 90, slotName: 'status' },
          { title: '最后登录时间', dataIndex: 'lastLoginAt', width: 170 },
          { title: '操作', dataIndex: 'operations', width: 320, fixed: 'right', slotName: 'operations' },
        ],
        recordColumns: [
          { title: '时间', dataIndex: 'time', width: 150 },
          { title: '操作', dataIndex: 'action', width: 100, slotName: 'action' },
          { title: '操作人', dataIndex: 'operator', width: 90 },
          { title: '说明', dataIndex: 'note', minWidth: 200, ellipsis: true, tooltip: true },
        ],
      }
    },
    computed: {
      filteredUsers() {
        const query = this.query
        let list = this.users
        if (query.orgKey) {
          const node = findOrg(this.orgTree, query.orgKey)
          if (node) {
            const keys = collectKeys(node)
            list = list.filter((user) => keys.indexOf(user.orgKey) > -1)
          }
        }
        const keyword = String(query.keyword || '')
          .trim()
          .toLowerCase()
        if (keyword) {
          list = list.filter(
            (user) =>
              String(user.account || '')
                .toLowerCase()
                .includes(keyword) ||
              String(user.name || '')
                .toLowerCase()
                .includes(keyword)
          )
        }
        if (query.status) {
          list = list.filter((user) => user.status === query.status)
        }
        return list
      },
      pagedUsers() {
        const start = (this.pagination.current - 1) * this.pagination.pageSize
        return this.filteredUsers.slice(start, start + this.pagination.pageSize)
      },
      // 每个用户已授权的子应用（组织授权 / 用户授权 / 本应用新增 / 应用管理员任一命中）
      userApps() {
        const map = {}
        this.users.forEach((user) => {
          map[user.id] = PortalSystemStore.authorizedAppsOfUser(user.id)
        })
        return map
      },
      drawerWidth() {
        return this.isMobile ? '100%' : 560
      },
      editorWidth() {
        return this.isMobile ? 'calc(100vw - 32px)' : 520
      },
      editorTitle() {
        return this.editorMode === 'create' ? '新增用户' : '编辑用户'
      },
      detailRecords() {
        if (!this.detail) return []
        return this.records.filter((record) => record.userId === this.detail.id).slice(0, 5)
      },
      detailTitle() {
        return '用户详情' + (this.detail ? '（' + this.detail.account + '）' : '')
      },
      // 详情抽屉：授权子应用及来源标签
      detailApps() {
        if (!this.detail) return []
        const userId = this.detail.id
        return this.appsOf(userId).map((app) => {
          const tags = PortalSystemStore.sourcesOf(app.key, userId)
            .filter((item) => item !== 'admin')
            .map((item) => PortalSystemStore.sourceMeta(item))
          if (PortalSystemStore.isAdmin(app.key, userId)) tags.push(PortalSystemStore.sourceMeta('admin'))
          return { key: app.key, name: app.name, tags }
        })
      },
    },
    watch: {
      // 新增 / 编辑 / 锁定 / 停用等改动回写共享数据层
      users: {
        deep: true,
        handler(list) {
          PortalSystemStore.saveUsers(list)
        },
      },
    },
    mounted() {
      this._onResize = () => {
        this.isMobile = window.innerWidth <= 768
      }
      window.addEventListener('resize', this._onResize)
    },
    beforeUnmount() {
      if (this._onResize) window.removeEventListener('resize', this._onResize)
    },
    methods: {
      orgLabel(key) {
        const node = findOrg(this.orgTree, key)
        return node ? node.title : '—'
      },
      appName(key) {
        const app = PortalSystemStore.getApp(key)
        return app ? app.name : key
      },
      // 表格「授权应用」列：最多展示 2 个，其余折为 +n
      appsOf(userId) {
        return this.userApps[userId] || []
      },
      recordColor(action) {
        return (recordTypeMap[action] && recordTypeMap[action].color) || 'gray'
      },
      onSearch() {
        this.query = { ...this.form }
        this.pagination.current = 1
      },
      onReset() {
        this.form = emptyForm()
        this.query = emptyForm()
        this.pagination.current = 1
      },
      onPageChange(page) {
        this.pagination.current = page
      },
      onPageSizeChange(pageSize) {
        this.pagination.pageSize = pageSize
        this.pagination.current = 1
      },
      openDetail(user) {
        this.detail = { ...user, roles: user.roles.slice() }
        this.drawerVisible = true
      },
      closeDrawer() {
        this.drawerVisible = false
      },
      openCreate() {
        this.editorMode = 'create'
        this.editor = emptyEditor()
        this.editorVisible = true
        this.$nextTick(() => {
          const formRef = this.$refs.editorFormRef
          if (formRef && typeof formRef.clearValidate === 'function') formRef.clearValidate()
        })
      },
      openEdit(user) {
        if (!user) return
        this.editorMode = 'edit'
        this.editor = {
          id: user.id,
          account: user.account,
          name: user.name,
          phone: user.phone || '',
          orgKey: user.orgKey,
          roles: (user.roles || []).slice(),
          status: user.status,
        }
        this.editorVisible = true
        this.$nextTick(() => {
          const formRef = this.$refs.editorFormRef
          if (formRef && typeof formRef.clearValidate === 'function') formRef.clearValidate()
        })
      },
      closeEditor() {
        this.editorVisible = false
      },
      patchUser(id, patch) {
        this.users = this.users.map((user) => (user.id === id ? { ...user, ...patch } : user))
        if (this.detail && this.detail.id === id) {
          this.detail = { ...this.detail, ...patch }
        }
      },
      pushRecord(user, action, note) {
        this.records = [
          {
            id: 'r-' + Date.now() + '-' + this.records.length,
            userId: user.id,
            time: nowText(),
            action,
            operator: '王建国',
            note,
          },
        ].concat(this.records)
      },
      onResetPassword(user) {
        if (!user) return
        openConfirm({
          title: '密码重置',
          content:
            '将为账号「' +
            user.account +
            '」提交密码重置指令。系统生成的凭证不在页面展示，需由用户通过安全渠道获取。确认提交？',
          okText: '确认提交',
          cancelText: '取消',
          onOk: () => {
            this.pushRecord(user, '密码重置', '提交密码重置指令，凭证不在页面展示')
            ArcoVue.Message.success('密码重置指令已提交，凭证不在此展示')
          },
        })
      },
      onToggleLock(user) {
        if (!user) return
        const locking = user.status !== 'locked'
        openConfirm({
          title: locking ? '锁定账号' : '解除锁定',
          content: locking
            ? '确认锁定账号「' + user.account + '」？锁定后该账号将无法登录。'
            : '确认解除账号「' + user.account + '」的锁定？解除后账号恢复为启用状态。',
          okText: locking ? '锁定' : '解除锁定',
          cancelText: '取消',
          okButtonProps: locking ? { status: 'danger' } : undefined,
          onOk: () => {
            const status = locking ? 'locked' : 'enabled'
            this.patchUser(user.id, { status })
            this.pushRecord(user, locking ? '锁定' : '解锁', locking ? '锁定账号' : '解除账号锁定')
            ArcoVue.Message.success(locking ? '账号已锁定' : '账号已解除锁定')
          },
        })
      },
      onToggleEnable(user) {
        if (!user) return
        const disabling = user.status !== 'disabled'
        openConfirm({
          title: disabling ? '停用账号' : '启用账号',
          content: disabling
            ? '确认停用账号「' + user.account + '」？停用后该账号将无法登录。'
            : '确认启用账号「' + user.account + '」？',
          okText: disabling ? '停用' : '启用',
          cancelText: '取消',
          okButtonProps: disabling ? { status: 'danger' } : undefined,
          onOk: () => {
            const status = disabling ? 'disabled' : 'enabled'
            this.patchUser(user.id, { status })
            this.pushRecord(user, disabling ? '停用' : '启用', disabling ? '停用账号' : '启用账号')
            ArcoVue.Message.success(disabling ? '账号已停用' : '账号已启用')
          },
        })
      },
      validateExtra() {
        const editor = this.editor
        const account = String(editor.account || '').trim()
        const name = String(editor.name || '').trim()
        const phone = String(editor.phone || '').trim()
        if (!account) {
          ArcoVue.Message.error('请输入账号')
          return false
        }
        if (!name) {
          ArcoVue.Message.error('请输入姓名')
          return false
        }
        if (!phone) {
          ArcoVue.Message.error('请输入电话')
          return false
        }
        if (!editor.orgKey) {
          ArcoVue.Message.error('请选择所属组织')
          return false
        }
        const duplicated = this.users.some(
          (user) => user.id !== editor.id && String(user.account || '').toLowerCase() === account.toLowerCase()
        )
        if (duplicated) {
          ArcoVue.Message.error('账号已存在')
          return false
        }
        return true
      },
      onSave() {
        const formRef = this.$refs.editorFormRef
        const runSave = () => {
          if (!this.validateExtra()) return
          this.saving = true
          setTimeout(() => {
            const editor = this.editor
            const account = String(editor.account || '').trim()
            const name = String(editor.name || '').trim()
            const phone = String(editor.phone || '').trim()
            if (this.editorMode === 'create') {
              this.users = [
                {
                  id: 'u-' + Date.now(),
                  account,
                  name,
                  phone,
                  orgKey: editor.orgKey,
                  roles: (editor.roles || []).slice(),
                  status: editor.status,
                  lastLoginAt: '—',
                  createdAt: nowText(),
                },
              ].concat(this.users)
              this.pushRecord({ id: this.users[0].id }, '新增', '新增账号 ' + account)
              ArcoVue.Message.success('新增用户成功')
            } else {
              this.patchUser(editor.id, {
                account,
                name,
                phone,
                orgKey: editor.orgKey,
                roles: (editor.roles || []).slice(),
                status: editor.status,
              })
              this.pushRecord({ id: editor.id }, '编辑', '更新账号信息')
              ArcoVue.Message.success('保存成功')
            }
            this.saving = false
            this.editorVisible = false
          }, 220)
        }
        if (!formRef || typeof formRef.validate !== 'function') {
          runSave()
          return
        }
        formRef.validate((errors) => {
          if (errors) return
          runSave()
        })
      },
    },
    template: `
      <div class="list-search-table-page portal-users-page">
        <a-card class="general-card pro-page-card">
          <a-row class="pro-search-panel">
            <a-col :flex="isMobile ? '100%' : 1">
              <a-form
                class="pro-search-form"
                :model="form"
                :layout="isMobile ? 'vertical' : 'horizontal'"
                :label-col-props="isMobile ? undefined : { flex: '6em' }"
                :wrapper-col-props="isMobile ? undefined : { flex: 1 }"
                label-align="left"
              >
                <a-row :gutter="16">
                  <a-col :xs="24" :sm="isMobile ? 24 : 12" :md="8">
                    <a-form-item field="orgKey" label="所属组织">
                      <a-tree-select
                        v-model="form.orgKey"
                        :data="orgTree"
                        :tree-props="{ defaultExpandAll: true, blockNode: true }"
                        placeholder="全部组织"
                        allow-clear
                        allow-search
                      />
                    </a-form-item>
                  </a-col>
                  <a-col :xs="24" :sm="isMobile ? 24 : 12" :md="8">
                    <a-form-item field="keyword" label="账号 / 姓名">
                      <a-input
                        v-model="form.keyword"
                        placeholder="请输入账号或姓名"
                        allow-clear
                        @press-enter="onSearch"
                      />
                    </a-form-item>
                  </a-col>
                  <a-col :xs="24" :sm="isMobile ? 24 : 12" :md="8">
                    <a-form-item field="status" label="状态">
                      <a-select
                        v-model="form.status"
                        :options="statusOptions"
                        placeholder="全部状态"
                        allow-clear
                      />
                    </a-form-item>
                  </a-col>
                </a-row>
              </a-form>
            </a-col>
            <a-divider v-if="!isMobile" class="pro-search-divider" direction="vertical" />
            <a-col
              :flex="isMobile ? '100%' : 'none'"
              class="pro-search-actions is-collapsed"
              :class="{ 'is-mobile': isMobile }"
            >
              <a-button type="primary" @click="onSearch">
                <template #icon><icon-search /></template>查询
              </a-button>
              <a-button @click="onReset">
                <template #icon><icon-refresh /></template>重置
              </a-button>
            </a-col>
          </a-row>
        </a-card>

        <a-card class="general-card">
          <div class="pro-toolbar">
            <h2 class="pro-menu-title">统一用户管理</h2>
            <div class="pro-toolbar-right">
              <span class="portal-user-toolbar-hint">共 {{ filteredUsers.length }} 个账号</span>
              <a-button type="primary" @click="openCreate">
                <template #icon><icon-plus /></template>新增用户
              </a-button>
            </div>
          </div>
          <a-table
            row-key="id"
            :columns="columns"
            :data="pagedUsers"
            :pagination="false"
            :bordered="false"
            :scroll="{ x: 1390 }"
          >
            <template #orgKey="{ record }">
              <span class="portal-user-org">{{ orgLabel(record.orgKey) }}</span>
            </template>
            <template #roles="{ record }">
              <span v-if="!record.roles.length">—</span>
              <span v-else class="portal-user-roles">
                <a-tag v-for="role in record.roles.slice(0, 2)" :key="role" size="small">{{ role }}</a-tag>
                <span v-if="record.roles.length > 2" class="portal-user-role-more">
                  +{{ record.roles.length - 2 }}
                </span>
              </span>
            </template>
            <template #apps="{ record }">
              <span v-if="!appsOf(record.id).length">—</span>
              <span v-else class="portal-user-roles">
                <a-tag v-for="app in appsOf(record.id).slice(0, 2)" :key="app.key" size="small">{{ app.name }}</a-tag>
                <span v-if="appsOf(record.id).length > 2" class="portal-user-role-more">
                  +{{ appsOf(record.id).length - 2 }}
                </span>
              </span>
            </template>
            <template #status="{ record }">
              <a-tag :color="statusMap[record.status].color" size="small">
                {{ statusMap[record.status].label }}
              </a-tag>
            </template>
            <template #operations="{ record }">
              <a-space class="pro-table-ops" :size="4">
                <a-button type="text" size="small" @click="openDetail(record)"><template #icon><icon-eye /></template>查看</a-button>
                <a-button type="text" size="small" @click="openEdit(record)"><template #icon><icon-edit /></template>编辑</a-button>
                <a-button type="text" size="small" @click="onToggleLock(record)">
                  {{ record.status === 'locked' ? '解锁' : '锁定' }}
                </a-button>
                <a-button type="text" size="small" @click="onToggleEnable(record)">
                  {{ record.status === 'disabled' ? '启用' : '停用' }}
                </a-button>
                <a-button type="text" size="small" @click="onResetPassword(record)">密码重置</a-button>
              </a-space>
            </template>
          </a-table>
          <div class="pro-table-footer">
            <div class="pro-table-note">
              注：数据为原型示意；账号凭据、密码哈希与重置凭证均不在页面展示。
            </div>
            <a-pagination
              v-model:current="pagination.current"
              :total="filteredUsers.length"
              :page-size="pagination.pageSize"
              show-total
              show-page-size
              @change="onPageChange"
              @page-size-change="onPageSizeChange"
            />
          </div>
        </a-card>

        <a-drawer
          v-if="drawerVisible"
          :visible="true"
          :title="detailTitle"
          :width="drawerWidth"
          unmount-on-close
          @cancel="closeDrawer"
        >
          <div v-if="detail" class="pro-detail">
            <section class="pro-detail-section">
              <h3 class="pro-detail-section-title">基本信息</h3>
              <div class="pro-detail-grid">
                <div class="pro-detail-field">
                  <div class="pro-detail-label">账号</div>
                  <div class="pro-detail-value">{{ detail.account }}</div>
                </div>
                <div class="pro-detail-field">
                  <div class="pro-detail-label">姓名</div>
                  <div class="pro-detail-value">{{ detail.name }}</div>
                </div>
                <div class="pro-detail-field">
                  <div class="pro-detail-label">电话</div>
                  <div class="pro-detail-value">{{ detail.phone || '—' }}</div>
                </div>
                <div class="pro-detail-field pro-detail-field--full">
                  <div class="pro-detail-label">所属组织</div>
                  <div class="pro-detail-value">{{ orgLabel(detail.orgKey) }}（唯一组织）</div>
                </div>
                <div class="pro-detail-field">
                  <div class="pro-detail-label">状态</div>
                  <div class="pro-detail-value">
                    <a-tag :color="statusMap[detail.status].color" size="small">
                      {{ statusMap[detail.status].label }}
                    </a-tag>
                  </div>
                </div>
                <div class="pro-detail-field">
                  <div class="pro-detail-label">创建时间</div>
                  <div class="pro-detail-value">{{ detail.createdAt }}</div>
                </div>
                <div v-if="detail.sourceAppId" class="pro-detail-field">
                  <div class="pro-detail-label">来源</div>
                  <div class="pro-detail-value">{{ appName(detail.sourceAppId) }}</div>
                </div>
              </div>
            </section>

            <section class="pro-detail-section">
              <h3 class="pro-detail-section-title">门户角色</h3>
              <div v-if="detail.roles.length" class="portal-user-detail-roles">
                <a-tag v-for="role in detail.roles" :key="role" size="small">{{ role }}</a-tag>
              </div>
              <div v-else class="portal-user-detail-empty">—</div>
            </section>

            <section class="pro-detail-section">
              <h3 class="pro-detail-section-title">授权子应用</h3>
              <ul v-if="detailApps.length" class="portal-user-app-list">
                <li v-for="app in detailApps" :key="app.key" class="portal-user-app-item">
                  <span class="portal-user-app-name">{{ app.name }}</span>
                  <span class="portal-user-app-tags">
                    <a-tag v-for="tag in app.tags" :key="tag.value" :color="tag.color" size="small">{{ tag.label }}</a-tag>
                  </span>
                </li>
              </ul>
              <div v-else class="portal-user-detail-empty">暂无授权子应用</div>
            </section>
          </div>
          <template #footer>
            <div v-if="detail" class="portal-user-detail-actions">
              <a-button @click="onResetPassword(detail)">密码重置</a-button>
              <a-button @click="onToggleLock(detail)">
                {{ detail.status === 'locked' ? '解除锁定' : '锁定' }}
              </a-button>
              <a-button @click="onToggleEnable(detail)">
                {{ detail.status === 'disabled' ? '启用' : '停用' }}
              </a-button>
              <a-button type="primary" @click="openEdit(detail)">编辑</a-button>
            </div>
          </template>
        </a-drawer>

        <a-modal
          v-if="editorVisible"
          :visible="true"
          :title="editorTitle"
          title-align="start"
          :width="editorWidth"
          :footer="false"
          unmount-on-close
          @cancel="closeEditor"
        >
          <a-form ref="editorFormRef" :model="editor" :rules="editorRules" layout="vertical">
            <a-row :gutter="16">
              <a-col :span="isMobile ? 24 : 12">
                <a-form-item label="账号" field="account" required asterisk-position="end">
                  <a-input v-model="editor.account" placeholder="如 zhangsw" allow-clear />
                </a-form-item>
              </a-col>
              <a-col :span="isMobile ? 24 : 12">
                <a-form-item label="姓名" field="name" required asterisk-position="end">
                  <a-input v-model="editor.name" placeholder="请输入姓名" allow-clear />
                </a-form-item>
              </a-col>
            </a-row>
            <a-row :gutter="16">
              <a-col :span="isMobile ? 24 : 12">
                <a-form-item label="电话" field="phone" required asterisk-position="end">
                  <a-input v-model="editor.phone" placeholder="请输入电话" allow-clear />
                </a-form-item>
              </a-col>
            </a-row>
            <a-form-item label="所属组织" field="orgKey" required asterisk-position="end">
              <a-tree-select
                v-model="editor.orgKey"
                :data="orgTree"
                :tree-props="{ defaultExpandAll: true, blockNode: true }"
                placeholder="请选择所属组织（唯一）"
                allow-search
              />
            </a-form-item>
            <a-form-item label="门户角色" field="roles">
              <a-select
                v-model="editor.roles"
                :options="roleOptions"
                placeholder="请选择门户角色，可多选"
                multiple
                allow-clear
              />
            </a-form-item>
            <a-form-item label="状态" field="status">
              <a-select v-model="editor.status" :options="statusOptions" />
            </a-form-item>
          </a-form>
          <div class="pro-modal-footer-actions">
            <a-space>
              <a-button @click="closeEditor">取消</a-button>
              <a-button type="primary" :loading="saving" @click="onSave">保存</a-button>
            </a-space>
          </div>
        </a-modal>
      </div>
    `,
  }

  mountProPage({
    pageKey: 'portal/users',
    title: '统一用户管理',
    pageComponent: PortalUsersPage,
    breadcrumb: true,
  })
})()
