;(function () {
  const Store = window.PortalSystemStore
  const APP_KEY = 'business'

  const statusMap = {
    enabled: { label: '启用', color: 'green' },
    disabled: { label: '停用', color: 'gray' },
    locked: { label: '锁定', color: 'orange' },
  }

  const STATUS_OPTIONS = [
    { label: '启用', value: 'enabled' },
    { label: '停用', value: 'disabled' },
    { label: '锁定', value: 'locked' },
  ]

  function emptyForm() {
    return { orgKey: undefined, deptId: undefined, keyword: '', status: undefined }
  }

  function emptyEditor() {
    return { id: '', account: '', name: '', phone: '', orgKey: undefined, deptId: undefined, roleIds: [], status: 'enabled' }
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

  // 本页的本地响应式副本：门户全量用户、本应用的授权范围与来源、子应用管理数据
  function loadSnapshot() {
    const allUsers = Store.loadUsers()
    const sourceMap = {}
    allUsers.forEach((user) => {
      sourceMap[user.id] = Store.sourcesOf(APP_KEY, user.id)
    })
    return {
      allUsers,
      authorizedIds: Store.authorizedUserIds(APP_KEY),
      sourceMap,
      mgmt: Store.loadMgmt(APP_KEY),
    }
  }

  const SystemUsersPage = {
    name: 'SystemUsersPage',
    data() {
      return {
        statusMap,
        statusOptions: STATUS_OPTIONS,
        orgTree: Store.loadOrgs(),
        ...loadSnapshot(),
        form: emptyForm(),
        query: emptyForm(),
        pagination: { current: 1, pageSize: 10 },
        isMobile: typeof window !== 'undefined' ? window.innerWidth <= 768 : false,
        editorVisible: false,
        editorMode: 'create',
        editor: emptyEditor(),
        saving: false,
        editorRules: {
          account: [{ required: true, message: '请输入账号' }],
          name: [{ required: true, message: '请输入姓名' }],
          phone: [{ required: true, message: '请输入电话' }],
          orgKey: [{ required: true, message: '请选择所属机构单位' }],
        },
        // 设了 scroll.x 后未指定 width 的列会均分宽度，角色与授权来源两列需容纳两个标签，故全部显式定宽
        columns: [
          { title: '账号', dataIndex: 'account', width: 110 },
          { title: '姓名', dataIndex: 'name', width: 90 },
          { title: '电话', dataIndex: 'phone', width: 130 },
          { title: '机构单位', dataIndex: 'orgKey', width: 150, slotName: 'orgKey' },
          { title: '科室', dataIndex: 'deptId', width: 130, slotName: 'dept' },
          { title: '角色', dataIndex: 'roleIds', width: 196, slotName: 'roles' },
          { title: '授权来源', dataIndex: 'sources', width: 196, slotName: 'sources' },
          { title: '状态', dataIndex: 'status', width: 76, slotName: 'status' },
          { title: '操作', dataIndex: 'operations', width: 142, fixed: 'right', slotName: 'operations' },
        ],
      }
    },
    computed: {
      scopedUsers() {
        // 列表范围：门户已授权本应用的用户
        return this.allUsers.filter((user) => this.authorizedIds.indexOf(user.id) > -1)
      },
      filteredUsers() {
        const query = this.query
        let list = this.scopedUsers
        if (query.orgKey) {
          // 选中机构单位时包含其下级
          const node = Store.findOrg(this.orgTree, query.orgKey)
          if (node) {
            const keys = Store.collectKeys(node)
            list = list.filter((user) => keys.indexOf(user.orgKey) > -1)
          }
        }
        if (query.deptId) {
          list = list.filter((user) => this.deptIdOf(user) === query.deptId)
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
      deptById() {
        const map = {}
        this.mgmt.depts.forEach((dept) => {
          map[dept.id] = dept
        })
        return map
      },
      roleById() {
        const map = {}
        this.mgmt.roleGroups.forEach((group) => {
          ;(group.roles || []).forEach((role) => {
            map[role.id] = role
          })
        })
        return map
      },
      deptOptions() {
        return this.mgmt.depts.map((dept) => ({ label: dept.name, value: dept.id }))
      },
      // 表单中的科室随所选机构单位联动
      editorDeptOptions() {
        if (!this.editor.orgKey) return []
        return this.mgmt.depts
          .filter((dept) => dept.orgKey === this.editor.orgKey)
          .map((dept) => ({ label: dept.name, value: dept.id }))
      },
      roleOptions() {
        const options = []
        this.mgmt.roleGroups.forEach((group) => {
          ;(group.roles || []).forEach((role) => {
            options.push({ label: role.name + '（' + group.name + '）', value: role.id })
          })
        })
        return options
      },
      editorStatusOptions() {
        // 本应用只维护启用 / 停用；锁定由门户维护，编辑锁定用户时保留该项以便回显
        const options = STATUS_OPTIONS.filter((item) => item.value !== 'locked')
        if (this.editor.status === 'locked') options.push(STATUS_OPTIONS[2])
        return options
      },
      editorWidth() {
        return this.isMobile ? 'calc(100vw - 32px)' : 520
      },
      editorTitle() {
        return this.editorMode === 'create' ? '新增用户' : '编辑用户'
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
      refresh() {
        Object.assign(this, loadSnapshot())
        // 列表变短后当前页超出范围时回到末页
        const last = Math.max(1, Math.ceil(this.filteredUsers.length / this.pagination.pageSize))
        if (this.pagination.current > last) this.pagination.current = last
      },
      memberOf(user) {
        return (this.mgmt.userMembers || {})[user.id] || null
      },
      deptIdOf(user) {
        const member = this.memberOf(user)
        return (member && member.deptId) || ''
      },
      deptName(user) {
        const dept = this.deptById[this.deptIdOf(user)]
        return dept ? dept.name : ''
      },
      roleNames(user) {
        const member = this.memberOf(user)
        return ((member && member.roleIds) || [])
          .map((id) => (this.roleById[id] ? this.roleById[id].name : ''))
          .filter(Boolean)
      },
      sourcesOf(user) {
        return this.sourceMap[user.id] || []
      },
      sourceMeta(value) {
        return Store.sourceMeta(value)
      },
      orgName(key) {
        const node = Store.findOrg(this.orgTree, key)
        return node ? node.title : '—'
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
        const member = this.memberOf(user)
        this.editorMode = 'edit'
        this.editor = {
          id: user.id,
          account: user.account,
          name: user.name,
          phone: user.phone || '',
          orgKey: user.orgKey,
          deptId: (member && member.deptId) || undefined,
          roleIds: ((member && member.roleIds) || []).slice(),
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
      onEditorOrgChange() {
        // 机构单位变更后，原科室不属于该机构单位时清空
        const kept = this.editorDeptOptions.some((option) => option.value === this.editor.deptId)
        if (!kept) this.editor.deptId = undefined
      },
      onSave() {
        const formRef = this.$refs.editorFormRef
        const runSave = () => {
          this.saving = true
          setTimeout(() => {
            const ok = this.editorMode === 'create' ? this.persistCreate() : this.persistEdit()
            this.saving = false
            if (ok) this.editorVisible = false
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
      persistCreate() {
        const editor = this.editor
        // 先写门户全量用户，账号唯一性与组织有效性由门户校验
        const res = Store.createUser({
          account: String(editor.account || '').trim(),
          name: String(editor.name || '').trim(),
          phone: String(editor.phone || '').trim(),
          orgKey: editor.orgKey,
          status: editor.status,
          sourceAppId: APP_KEY,
        })
        if (!res.ok) {
          ArcoVue.Message.error(res.message)
          return false
        }
        // 再追加一条本应用的直接授权，新用户才可登录本应用
        const auth = Store.loadAuth(APP_KEY)
        auth.userGrants.push({
          id: 'ug-' + Date.now(),
          userId: res.user.id,
          source: 'sub_app',
          grantedBy: Store.currentUserId(),
          grantedAt: Store.nowText(),
          revokedAt: null,
        })
        Store.saveAuth(APP_KEY, auth)
        this.mgmt.userMembers[res.user.id] = {
          deptId: editor.deptId || '',
          roleIds: editor.roleIds.slice(),
          joinedAt: Store.nowText(),
        }
        Store.saveMgmt(APP_KEY, this.mgmt)
        this.refresh()
        ArcoVue.Message.success('已新增用户并同步至统一门户')
        return true
      },
      persistEdit() {
        const editor = this.editor
        Store.updateUser(editor.id, {
          name: String(editor.name || '').trim(),
          phone: String(editor.phone || '').trim(),
          orgKey: editor.orgKey,
          status: editor.status,
        })
        const prev = this.mgmt.userMembers[editor.id]
        this.mgmt.userMembers[editor.id] = {
          deptId: editor.deptId || '',
          roleIds: editor.roleIds.slice(),
          joinedAt: (prev && prev.joinedAt) || Store.nowText(),
        }
        Store.saveMgmt(APP_KEY, this.mgmt)
        this.refresh()
        ArcoVue.Message.success('已保存并同步至统一门户')
        return true
      },
      onDelete(user) {
        if (!user) return
        if (Store.isAdmin(APP_KEY, user.id)) {
          ArcoVue.Message.warning('应用管理员由门户指定，请先在门户撤销管理员身份')
          return
        }
        // 仍落在组织授权范围内的用户，删除后仍可凭组织授权登录，文案需区分
        const covered = Store.isOrgCovered(Store.loadAuth(APP_KEY), user.orgKey)
        const effect = covered
          ? '该用户仍持有门户组织授权，删除后仅清除其在本应用的角色与科室，仍可登录本应用'
          : '删除后仅解除本应用登录授权，门户账号保留，其他子应用授权不受影响'
        openConfirm({
          title: '删除用户',
          content: '确认删除用户「' + user.name + '」？' + effect,
          okText: '删除',
          cancelText: '取消',
          okButtonProps: { status: 'danger' },
          onOk: () => {
            // 门户账号保留，只解除本应用的直接授权并清除角色与科室
            Store.revokeUserGrant(APP_KEY, user.id)
            delete this.mgmt.userMembers[user.id]
            Store.saveMgmt(APP_KEY, this.mgmt)
            this.refresh()
            ArcoVue.Message.success('已删除')
          },
        })
      },
    },
    template: `
      <div class="list-search-table-page system-users-page">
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
                  <a-col :xs="24" :sm="isMobile ? 24 : 12" :md="12" :xxl="6">
                    <a-form-item field="orgKey" label="机构单位">
                      <a-tree-select
                        v-model="form.orgKey"
                        :data="orgTree"
                        :tree-props="{ defaultExpandAll: true, blockNode: true }"
                        placeholder="全部机构单位"
                        allow-clear
                        allow-search
                      />
                    </a-form-item>
                  </a-col>
                  <a-col :xs="24" :sm="isMobile ? 24 : 12" :md="12" :xxl="6">
                    <a-form-item field="deptId" label="科室">
                      <a-select v-model="form.deptId" :options="deptOptions" placeholder="全部科室" allow-clear />
                    </a-form-item>
                  </a-col>
                  <a-col :xs="24" :sm="isMobile ? 24 : 12" :md="12" :xxl="6">
                    <a-form-item field="keyword" label="账号 / 姓名">
                      <a-input
                        v-model="form.keyword"
                        placeholder="请输入账号或姓名"
                        allow-clear
                        @press-enter="onSearch"
                      />
                    </a-form-item>
                  </a-col>
                  <a-col :xs="24" :sm="isMobile ? 24 : 12" :md="12" :xxl="6">
                    <a-form-item field="status" label="状态">
                      <a-select v-model="form.status" :options="statusOptions" placeholder="全部状态" allow-clear />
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
            <h2 class="pro-menu-title">用户管理</h2>
            <div class="pro-toolbar-right">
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
            :scroll="{ x: 1090 }"
          >
            <template #orgKey="{ record }">
              <span>{{ orgName(record.orgKey) }}</span>
            </template>
            <template #dept="{ record }">
              <span>{{ deptName(record) || '—' }}</span>
            </template>
            <template #roles="{ record }">
              <span v-if="!roleNames(record).length">—</span>
              <span v-else class="system-user-roles">
                <a-tag v-for="name in roleNames(record).slice(0, 2)" :key="name" size="small">{{ name }}</a-tag>
                <span v-if="roleNames(record).length > 2" class="system-user-role-more">
                  +{{ roleNames(record).length - 2 }}
                </span>
              </span>
            </template>
            <template #sources="{ record }">
              <span class="system-user-sources">
                <a-tag
                  v-for="item in sourcesOf(record)"
                  :key="item"
                  :color="sourceMeta(item).color"
                  size="small"
                >{{ sourceMeta(item).label }}</a-tag>
              </span>
            </template>
            <template #status="{ record }">
              <a-tag :color="statusMap[record.status].color" size="small">
                {{ statusMap[record.status].label }}
              </a-tag>
            </template>
            <template #operations="{ record }">
              <a-space class="pro-table-ops" :size="4">
                <a-button type="text" size="small" @click="openEdit(record)">
                  <template #icon><icon-edit /></template>编辑
                </a-button>
                <a-button type="text" size="small" @click="onDelete(record)">删除</a-button>
              </a-space>
            </template>
          </a-table>
          <div class="pro-table-footer">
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
                  <a-input
                    v-model="editor.account"
                    :disabled="editorMode === 'edit'"
                    placeholder="如 zhangsw"
                    allow-clear
                  />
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
            <a-form-item label="所属机构单位" field="orgKey" required asterisk-position="end">
              <a-tree-select
                v-model="editor.orgKey"
                :data="orgTree"
                :tree-props="{ defaultExpandAll: true, blockNode: true }"
                placeholder="请选择所属机构单位"
                allow-search
                @change="onEditorOrgChange"
              />
            </a-form-item>
            <a-row :gutter="16">
              <a-col :span="isMobile ? 24 : 12">
                <a-form-item label="科室" field="deptId">
                  <a-select
                    v-model="editor.deptId"
                    :options="editorDeptOptions"
                    :disabled="!editor.orgKey"
                    placeholder="请选择科室"
                    allow-clear
                  />
                </a-form-item>
              </a-col>
              <a-col :span="isMobile ? 24 : 12">
                <a-form-item label="状态" field="status">
                  <a-select v-model="editor.status" :options="editorStatusOptions" />
                </a-form-item>
              </a-col>
            </a-row>
            <a-form-item label="角色" field="roleIds">
              <a-select
                v-model="editor.roleIds"
                :options="roleOptions"
                placeholder="请选择角色，可多选"
                multiple
                allow-clear
                allow-search
              />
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
    pageKey: 'system/users',
    title: '用户管理',
    pageComponent: SystemUsersPage,
    breadcrumb: true,
  })
})()
