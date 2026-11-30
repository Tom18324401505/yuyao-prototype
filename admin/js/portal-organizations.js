;(function () {
  const statusMap = {
    enabled: { label: '启用', color: 'green' },
    disabled: { label: '停用', color: 'gray' },
  }

  const userStatusMap = {
    enabled: { label: '启用', color: 'green' },
    disabled: { label: '停用', color: 'gray' },
    locked: { label: '锁定', color: 'orange' },
  }

  const opTypeMap = {
    create: { label: '新增', color: 'arcoblue' },
    edit: { label: '编辑', color: 'blue' },
    enable: { label: '启用', color: 'green' },
    disable: { label: '停用', color: 'orange' },
    delete: { label: '删除', color: 'red' },
  }

  // 组织机构取自共享数据层（portal-system-store.js），页面内的维护会回写
  // 原型示意数据：组织变更记录仅保留在页面内
  const OP_SEED = [
    {
      id: 'op-1',
      time: '2026-11-06 17:12',
      operator: '孙倩',
      type: 'edit',
      target: '防洪调度科',
      note: '调整排序为 3，编码保持 ORG-YY-103',
    },
    {
      id: 'op-2',
      time: '2026-10-22 09:08',
      operator: '孙倩',
      type: 'edit',
      target: '数据管理科',
      note: '更新组织名称与上级组织',
    },
    {
      id: 'op-3',
      time: '2026-07-11 09:32',
      operator: '王建国',
      type: 'disable',
      target: '梁辉水库管理所',
      note: '管理所合并，暂停止用',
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

  function findNode(nodes, key) {
    for (let i = 0; i < nodes.length; i += 1) {
      const node = nodes[i]
      if (node.key === key) return node
      if (node.children) {
        const hit = findNode(node.children, key)
        if (hit) return hit
      }
    }
    return null
  }

  function findParent(nodes, key, parent) {
    for (let i = 0; i < nodes.length; i += 1) {
      const node = nodes[i]
      if (node.key === key) return parent || null
      if (node.children) {
        const hit = findParent(node.children, key, node)
        if (hit) return hit
      }
    }
    return null
  }

  function findPath(nodes, key, trail) {
    const base = trail || []
    for (let i = 0; i < nodes.length; i += 1) {
      const node = nodes[i]
      const next = base.concat(node.title)
      if (node.key === key) return next
      if (node.children) {
        const hit = findPath(node.children, key, next)
        if (hit) return hit
      }
    }
    return null
  }

  function containsKey(node, key) {
    if (!node) return false
    if (node.key === key) return true
    return (node.children || []).some((child) => containsKey(child, key))
  }

  function countNodes(nodes) {
    return nodes.reduce((sum, node) => sum + 1 + (node.children ? countNodes(node.children) : 0), 0)
  }

  function collectKeys(node) {
    const keys = [node.key]
    ;(node.children || []).forEach((child) => {
      keys.push(...collectKeys(child))
    })
    return keys
  }

  function filterTree(nodes, keyword) {
    const kw = String(keyword || '')
      .trim()
      .toLowerCase()
    if (!kw) return nodes
    const walk = (list) => {
      const out = []
      list.forEach((node) => {
        const children = node.children ? walk(node.children) : []
        const hit =
          String(node.title || '')
            .toLowerCase()
            .includes(kw) ||
          String(node.code || '')
            .toLowerCase()
            .includes(kw)
        if (hit || children.length) {
          out.push({ ...node, children: children.length ? children : node.children })
        }
      })
      return out
    }
    return walk(nodes)
  }

  function flattenForParent(nodes, excludeKey, prefix, out) {
    nodes.forEach((node) => {
      if (node.key === excludeKey) return
      const label = prefix ? prefix + ' / ' + node.title : node.title
      out.push({ label, value: node.key })
      if (node.children) flattenForParent(node.children, excludeKey, label, out)
    })
    return out
  }

  function emptyEditor() {
    return {
      id: '',
      name: '',
      code: '',
      parentKey: '',
      sort: 1,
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

  const PortalOrganizationsPage = {
    name: 'PortalOrganizationsPage',
    data() {
      return {
        statusMap,
        userStatusMap,
        opTypeMap,
        heroForm: { keyword: '' },
        orgTree: PortalSystemStore.loadOrgs(),
        // 统一用户取自共享数据层，仅用于组织下的用户引用；role 为首个门户角色
        allUsers: PortalSystemStore.loadUsers().map((user) => ({
          id: user.id,
          orgKey: user.orgKey,
          name: user.name,
          account: user.account,
          role: user.roles[0] || '',
          status: user.status,
        })),
        opRecords: OP_SEED.map((record) => ({ ...record })),
        selectedKeys: ['org-yj'],
        expandedKeys: ['org-root', 'org-basin', 'org-res', 'org-it'],
        drawerVisible: false,
        drawerMode: 'create',
        editor: emptyEditor(),
        saving: false,
        isMobile: typeof window !== 'undefined' ? window.innerWidth <= 768 : false,
        editorRules: {
          name: [{ required: true, message: '请输入组织名称' }],
          code: [{ required: true, message: '请输入组织编码' }],
          sort: [{ required: true, message: '请输入排序' }],
        },
        userColumns: [
          { title: '姓名', dataIndex: 'name', width: 90 },
          { title: '账号', dataIndex: 'account', width: 110 },
          { title: '门户角色', dataIndex: 'role', width: 120, slotName: 'role' },
          { title: '状态', dataIndex: 'status', width: 80, slotName: 'status' },
        ],
        logColumns: [
          { title: '时间', dataIndex: 'time', width: 160 },
          { title: '操作人', dataIndex: 'operator', width: 100 },
          { title: '操作类型', dataIndex: 'type', width: 100, slotName: 'type' },
          { title: '对象组织', dataIndex: 'target', minWidth: 160 },
          { title: '说明', dataIndex: 'note', minWidth: 220, ellipsis: true, tooltip: true },
        ],
      }
    },
    computed: {
      filteredTree() {
        return filterTree(this.orgTree, this.heroForm.keyword)
      },
      orgCount() {
        return countNodes(this.orgTree)
      },
      selectedKey() {
        return this.selectedKeys[0]
      },
      selectedOrg() {
        return findNode(this.orgTree, this.selectedKey)
      },
      selectedParent() {
        return this.selectedOrg ? findParent(this.orgTree, this.selectedOrg.key, null) : null
      },
      selectedPath() {
        const path = this.selectedOrg ? findPath(this.orgTree, this.selectedOrg.key) : null
        return path ? path.slice(0, -1).join(' / ') : ''
      },
      orgUsers() {
        if (!this.selectedOrg) return []
        const keys = collectKeys(this.selectedOrg)
        return this.allUsers.filter((user) => keys.indexOf(user.orgKey) > -1)
      },
      topUsers() {
        return this.orgUsers.slice(0, 5)
      },
      // 下发子应用：当前组织自身或上级被有效的组织授权覆盖（上级授权需含下级）
      deliveredApps() {
        const org = this.selectedOrg
        if (!org) return []
        const path = PortalSystemStore.orgKeyPath(this.orgTree, org.key)
        return PortalSystemStore.listApps().filter((app) =>
          PortalSystemStore.loadAuth(app.key).orgGrants.some(
            (grant) =>
              !grant.revokedAt &&
              path.indexOf(grant.orgKey) > -1 &&
              (grant.orgKey === org.key || grant.includeDescendants)
          )
        )
      },
      parentOptions() {
        const excludeKey = this.drawerMode === 'edit' ? this.editor.id : ''
        const list = [{ label: '（无，作为根组织）', value: '' }]
        return list.concat(flattenForParent(this.orgTree, excludeKey, '', []))
      },
      drawerTitle() {
        return this.drawerMode === 'create' ? '新增组织' : '编辑组织'
      },
      drawerWidth() {
        return this.isMobile ? '100%' : 520
      },
    },
    watch: {
      // 组织树维护（新增 / 编辑 / 停用）回写共享数据层
      orgTree: {
        deep: true,
        handler(tree) {
          PortalSystemStore.saveOrgs(tree)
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
      onTreeSelect(keys) {
        if (!keys || !keys.length) return
        this.selectedKeys = [keys[0]]
      },
      selectOrg(key) {
        this.selectedKeys = [key]
      },
      openCreate(parentKey) {
        this.drawerMode = 'create'
        this.editor = emptyEditor()
        this.editor.parentKey = parentKey || (this.selectedOrg ? this.selectedOrg.key : '')
        this.drawerVisible = true
        this.$nextTick(() => {
          const formRef = this.$refs.editorFormRef
          if (formRef && typeof formRef.clearValidate === 'function') formRef.clearValidate()
        })
      },
      openEdit(org) {
        if (!org) return
        this.drawerMode = 'edit'
        const parent = findParent(this.orgTree, org.key, null)
        this.editor = {
          id: org.key,
          name: org.title,
          code: org.code,
          parentKey: parent ? parent.key : '',
          sort: org.sort,
          status: org.status,
        }
        this.drawerVisible = true
        this.$nextTick(() => {
          const formRef = this.$refs.editorFormRef
          if (formRef && typeof formRef.clearValidate === 'function') formRef.clearValidate()
        })
      },
      closeDrawer() {
        this.drawerVisible = false
      },
      pushOp(type, target, note) {
        this.opRecords = [
          {
            id: 'op-' + Date.now() + '-' + this.opRecords.length,
            time: nowText(),
            operator: '王建国',
            type,
            target,
            note,
          },
        ].concat(this.opRecords)
      },
      validateExtra() {
        const editor = this.editor
        const name = String(editor.name || '').trim()
        const code = String(editor.code || '').trim()
        if (!name) {
          ArcoVue.Message.error('请输入组织名称')
          return false
        }
        if (!code) {
          ArcoVue.Message.error('请输入组织编码')
          return false
        }
        let duplicated = false
        const walk = (nodes) => {
          nodes.forEach((node) => {
            if (node.key !== editor.id && String(node.code || '').trim().toLowerCase() === code.toLowerCase()) {
              duplicated = true
            }
            if (node.children) walk(node.children)
          })
        }
        walk(this.orgTree)
        if (duplicated) {
          ArcoVue.Message.error('组织编码已存在')
          return false
        }
        if (editor.id && editor.parentKey) {
          const self = findNode(this.orgTree, editor.id)
          if (containsKey(self, editor.parentKey)) {
            ArcoVue.Message.error('禁止组织成环')
            return false
          }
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
            const name = String(editor.name || '').trim()
            const code = String(editor.code || '').trim()
            if (this.drawerMode === 'create') {
              const parent = editor.parentKey ? findNode(this.orgTree, editor.parentKey) : null
              const node = {
                key: 'org-' + Date.now(),
                title: name,
                code,
                sort: Number(editor.sort) || 1,
                status: editor.status,
                createdAt: nowText(),
                updatedAt: nowText(),
              }
              if (parent) {
                parent.children = (parent.children || []).concat(node)
                if (this.expandedKeys.indexOf(parent.key) < 0) {
                  this.expandedKeys = this.expandedKeys.concat(parent.key)
                }
              } else {
                this.orgTree = this.orgTree.concat(node)
              }
              this.selectedKeys = [node.key]
              this.pushOp('create', name, '新增组织，编码 ' + code)
              ArcoVue.Message.success('新增组织成功')
            } else {
              const node = findNode(this.orgTree, editor.id)
              const oldParent = findParent(this.orgTree, editor.id, null)
              const oldParentKey = oldParent ? oldParent.key : ''
              if (node && oldParentKey !== (editor.parentKey || '')) {
                if (oldParent) {
                  oldParent.children = (oldParent.children || []).filter((child) => child.key !== node.key)
                } else {
                  this.orgTree = this.orgTree.filter((item) => item.key !== node.key)
                }
                const newParent = editor.parentKey ? findNode(this.orgTree, editor.parentKey) : null
                if (newParent) {
                  newParent.children = (newParent.children || []).concat(node)
                  if (this.expandedKeys.indexOf(newParent.key) < 0) {
                    this.expandedKeys = this.expandedKeys.concat(newParent.key)
                  }
                } else {
                  this.orgTree = this.orgTree.concat(node)
                }
              }
              if (node) {
                node.title = name
                node.code = code
                node.sort = Number(editor.sort) || 1
                node.status = editor.status
                node.updatedAt = nowText()
              }
              this.pushOp('edit', name, '更新组织信息，编码 ' + code)
              ArcoVue.Message.success('保存成功')
            }
            this.saving = false
            this.drawerVisible = false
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
      onToggleStatus(org) {
        if (!org) return
        const disabling = org.status === 'enabled'
        const childCount = (org.children || []).length
        let content = disabling ? '确认停用组织「' + org.title + '」？' : '确认启用组织「' + org.title + '」？'
        if (disabling && childCount) {
          content =
            '该组织下存在 ' +
            childCount +
            ' 个子组织。祖先停用继承策略待 UP-02，不预设级联结果。确认停用？'
        }
        openConfirm({
          title: disabling ? '停用组织' : '启用组织',
          content,
          okText: disabling ? '停用' : '启用',
          cancelText: '取消',
          okButtonProps: disabling ? { status: 'danger' } : undefined,
          onOk: () => {
            org.status = disabling ? 'disabled' : 'enabled'
            org.updatedAt = nowText()
            this.pushOp(
              disabling ? 'disable' : 'enable',
              org.title,
              disabling ? '停用组织' : '启用组织'
            )
            if (disabling && childCount) {
              ArcoVue.Message.warning('祖先停用继承策略待 UP-02，不预设级联结果')
            } else {
              ArcoVue.Message.success(disabling ? '已停用' : '已启用')
            }
          },
        })
      },
      onDelete(org) {
        if (!org) return
        const childCount = (org.children || []).length
        const keys = collectKeys(org)
        const refCount = this.allUsers.filter((user) => keys.indexOf(user.orgKey) > -1).length
        const content =
          childCount || refCount
            ? '存在子组织或用户引用，不得物理删除。'
            : '原型演示：不执行物理删除。'
        openConfirm({
          title: '无法删除',
          content,
          okText: '我知道了',
          hideCancel: true,
          onOk: () => {
            this.pushOp('delete', org.title, '删除被拦截：' + content)
          },
        })
      },
      statusTag(record) {
        return statusMap[record.status] || statusMap.enabled
      },
    },
    template: `
      <div class="list-tree-table-page portal-organizations-page">
        <a-card class="general-card pro-page-card portal-org-hero" :bordered="false">
          <div class="pro-toolbar portal-org-hero-toolbar">
            <div class="portal-org-hero-main">
              <h2 class="portal-org-hero-title">组织机构管理</h2>
            </div>
            <div class="pro-toolbar-right portal-org-hero-actions">
              <a-form
                class="pro-search-form portal-org-hero-search-form"
                :model="heroForm"
                layout="horizontal"
              >
                <a-form-item field="keyword">
                  <a-input
                    v-model="heroForm.keyword"
                    class="portal-org-hero-search"
                    allow-clear
                    placeholder="组织名称 / 编码"
                  >
                    <template #prefix><icon-search /></template>
                  </a-input>
                </a-form-item>
              </a-form>
              <a-button type="primary" @click="openCreate()">
                <template #icon><icon-plus /></template>新增组织
              </a-button>
            </div>
          </div>
        </a-card>

        <div class="list-split-layout">
          <div class="list-split-side">
            <a-card class="general-card pro-page-card" :bordered="false">
              <div class="list-tree-panel">
                <div class="list-tree-panel-header">
                  <span class="list-tree-panel-title">组织树</span>
                  <span class="portal-org-tree-count">{{ orgCount }} 个组织</span>
                </div>
                <div class="list-tree-body">
                  <a-tree
                    class="list-tree"
                    block-node
                    :data="filteredTree"
                    v-model:selected-keys="selectedKeys"
                    v-model:expanded-keys="expandedKeys"
                    @select="onTreeSelect"
                  >
                    <template #title="nodeData">
                      <div class="portal-org-node">
                        <span class="portal-org-dot" :class="'is-' + nodeData.status"></span>
                        <span class="portal-org-node-name">{{ nodeData.title }}</span>
                        <span class="portal-org-node-code">{{ nodeData.code }}</span>
                      </div>
                    </template>
                  </a-tree>
                </div>
              </div>
            </a-card>
          </div>

          <div class="list-split-main">
            <a-card class="general-card portal-org-detail-card" :bordered="false">
              <template v-if="selectedOrg">
                <div class="portal-org-detail-head">
                  <div>
                    <div class="portal-org-detail-title">
                      {{ selectedOrg.title }}
                      <a-tag :color="statusTag(selectedOrg).color" size="small">
                        {{ statusTag(selectedOrg).label }}
                      </a-tag>
                    </div>
                    <div class="portal-org-detail-sub">
                      {{ selectedOrg.code }}<span v-if="selectedPath"> · {{ selectedPath }}</span>
                    </div>
                  </div>
                  <a-space>
                    <a-button @click="openEdit(selectedOrg)">编辑</a-button>
                    <a-button @click="onToggleStatus(selectedOrg)">
                      {{ selectedOrg.status === 'enabled' ? '停用' : '启用' }}
                    </a-button>
                    <a-button status="danger" @click="onDelete(selectedOrg)">删除</a-button>
                  </a-space>
                </div>

                <section class="pro-detail-section">
                  <h3 class="pro-detail-section-title">基本信息</h3>
                  <div class="pro-detail-grid">
                    <div class="pro-detail-field">
                      <div class="pro-detail-label">上级组织</div>
                      <div class="pro-detail-value">{{ selectedParent ? selectedParent.title : '—（根组织）' }}</div>
                    </div>
                    <div class="pro-detail-field">
                      <div class="pro-detail-label">组织编码</div>
                      <div class="pro-detail-value">{{ selectedOrg.code }}</div>
                    </div>
                    <div class="pro-detail-field">
                      <div class="pro-detail-label">组织名称</div>
                      <div class="pro-detail-value">{{ selectedOrg.title }}</div>
                    </div>
                    <div class="pro-detail-field">
                      <div class="pro-detail-label">排序</div>
                      <div class="pro-detail-value">{{ selectedOrg.sort }}</div>
                    </div>
                    <div class="pro-detail-field">
                      <div class="pro-detail-label">状态</div>
                      <div class="pro-detail-value">
                        <a-tag :color="statusTag(selectedOrg).color" size="small">
                          {{ statusTag(selectedOrg).label }}
                        </a-tag>
                      </div>
                    </div>
                    <div class="pro-detail-field">
                      <div class="pro-detail-label">创建时间</div>
                      <div class="pro-detail-value">{{ selectedOrg.createdAt }}</div>
                    </div>
                    <div class="pro-detail-field pro-detail-field--full">
                      <div class="pro-detail-label">更新时间</div>
                      <div class="pro-detail-value">{{ selectedOrg.updatedAt }}</div>
                    </div>
                    <div class="pro-detail-field pro-detail-field--full">
                      <div class="pro-detail-label">下发子应用</div>
                      <div class="pro-detail-value">
                        <span v-if="deliveredApps.length" class="portal-org-apps">
                          <a-tag v-for="app in deliveredApps" :key="app.key" size="small">{{ app.name }}</a-tag>
                        </span>
                        <template v-else>—</template>
                      </div>
                    </div>
                  </div>
                </section>

                <section class="pro-detail-section">
                  <div class="portal-org-section-head">
                    <h3 class="pro-detail-section-title">用户引用（{{ orgUsers.length }} 人，含下级组织）</h3>
                    <span class="portal-org-section-hint">仅展示前 5 名</span>
                  </div>
                  <a-table
                    row-key="id"
                    size="small"
                    :columns="userColumns"
                    :data="topUsers"
                    :pagination="false"
                    :bordered="false"
                  >
                    <template #role="{ record }">{{ record.role || '—' }}</template>
                    <template #status="{ record }">
                      <a-tag :color="userStatusMap[record.status].color" size="small">
                        {{ userStatusMap[record.status].label }}
                      </a-tag>
                    </template>
                  </a-table>
                  <div v-if="orgUsers.length > 5" class="portal-org-more">
                    仅展示前 5 名，共 {{ orgUsers.length }} 人
                  </div>
                  <div v-else-if="!orgUsers.length" class="portal-org-more">该组织及下级组织暂无用户引用</div>
                </section>
              </template>
            </a-card>
          </div>
        </div>

        <a-drawer
          v-if="drawerVisible"
          :visible="true"
          :title="drawerTitle"
          :width="drawerWidth"
          unmount-on-close
          @cancel="closeDrawer"
        >
          <a-form ref="editorFormRef" :model="editor" :rules="editorRules" layout="vertical">
            <a-form-item label="组织名称" field="name" required asterisk-position="end">
              <a-input v-model="editor.name" placeholder="如 防洪调度科" allow-clear />
            </a-form-item>
            <a-form-item label="组织编码" field="code" required asterisk-position="end">
              <a-input v-model="editor.code" placeholder="如 ORG-YY-104" allow-clear />
            </a-form-item>
            <a-form-item label="上级组织" field="parentKey">
              <a-select
                v-model="editor.parentKey"
                :options="parentOptions"
                placeholder="请选择上级组织"
                allow-search
              />
            </a-form-item>
            <a-form-item label="排序" field="sort" required asterisk-position="end">
              <a-input-number v-model="editor.sort" :min="1" :max="999" class="pro-field-block" />
            </a-form-item>
            <a-form-item label="状态" field="status">
              <a-radio-group v-model="editor.status" direction="horizontal">
                <a-radio value="enabled">启用</a-radio>
                <a-radio value="disabled">停用</a-radio>
              </a-radio-group>
            </a-form-item>
            <div class="portal-org-form-tip">
              组织编码需全局唯一；上级组织不可选择自身或其后代，避免组织成环。
            </div>
          </a-form>
          <template #footer>
            <a-button @click="closeDrawer">取消</a-button>
            <a-button type="primary" :loading="saving" @click="onSave">保存</a-button>
          </template>
        </a-drawer>
      </div>
    `,
  }

  mountProPage({
    pageKey: 'portal/organizations',
    title: '组织机构管理',
    pageComponent: PortalOrganizationsPage,
    breadcrumb: true,
  })
})()
