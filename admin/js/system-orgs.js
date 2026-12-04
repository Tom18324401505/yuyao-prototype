;(function () {
  const Store = window.PortalSystemStore
  const APP_KEY = 'business'

  const statusMap = {
    enabled: { label: '启用', color: 'green' },
    disabled: { label: '停用', color: 'gray' },
  }

  function emptyEditor() {
    return { id: '', orgKey: '', name: '', code: '', sort: 1, status: 'enabled' }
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

  function countNodes(nodes) {
    return nodes.reduce((sum, node) => sum + 1 + (node.children ? countNodes(node.children) : 0), 0)
  }

  // 按名称 / 编码匹配关键字，保留命中的上级节点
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

  // 含子节点的节点 key；withLeaves 为真时叶子也返回，用于过滤态全部展开
  function branchKeys(nodes, withLeaves) {
    const keys = []
    const walk = (list) => {
      list.forEach((node) => {
        if (node.children && node.children.length) {
          keys.push(node.key)
          walk(node.children)
        } else if (withLeaves) {
          keys.push(node.key)
        }
      })
    }
    walk(nodes)
    return keys
  }

  function bySort(a, b) {
    return (a.sort || 0) - (b.sort || 0)
  }

  // 默认选中首个挂有科室的机构单位，没有则选根节点
  function defaultSelectedKey(orgs, depts) {
    let hit = ''
    const walk = (list) => {
      list.forEach((node) => {
        if (hit) return
        if (depts.some((dept) => dept.orgKey === node.key)) hit = node.key
        else if (node.children) walk(node.children)
      })
    }
    walk(orgs)
    return hit || (orgs[0] ? orgs[0].key : '')
  }

  const SystemOrgsPage = {
    name: 'SystemOrgsPage',
    data() {
      // 机构单位由门户下发，本页只读；科室存放在子应用管理数据中
      const orgTree = Store.loadOrgs()
      const mgmt = Store.loadMgmt(APP_KEY)
      const selectedKey = defaultSelectedKey(orgTree, mgmt.depts)
      return {
        statusMap,
        orgTree,
        mgmt,
        keyword: '',
        selectedKeys: selectedKey ? [selectedKey] : [],
        expandedKeys: branchKeys(orgTree, false),
        drawerVisible: false,
        drawerMode: 'create',
        editor: emptyEditor(),
        saving: false,
        isMobile: typeof window !== 'undefined' ? window.innerWidth <= 768 : false,
        editorRules: {
          name: [{ required: true, message: '请输入科室名称' }],
          code: [{ required: true, message: '请输入科室编码' }],
          sort: [{ required: true, message: '请输入排序' }],
        },
        deptColumns: [
          { title: '科室名称', dataIndex: 'name', minWidth: 160 },
          { title: '编码', dataIndex: 'code', width: 170 },
          { title: '排序', dataIndex: 'sort', width: 100 },
          { title: '状态', dataIndex: 'status', width: 100, slotName: 'status' },
          { title: '操作', dataIndex: 'operations', width: 220, slotName: 'operations' },
        ],
      }
    },
    computed: {
      filteredTree() {
        return filterTree(this.orgTree, this.keyword)
      },
      treeExpandedKeys() {
        // 有关键字时展开全部命中项，否则沿用手动展开状态
        return String(this.keyword || '').trim() ? branchKeys(this.filteredTree, true) : this.expandedKeys
      },
      orgCount() {
        return countNodes(this.orgTree)
      },
      selectedKey() {
        return this.selectedKeys[0] || ''
      },
      selectedOrg() {
        return Store.findOrg(this.orgTree, this.selectedKey)
      },
      parentPath() {
        if (!this.selectedOrg) return ''
        // 全路径去掉末级，即上级机构单位
        return (
          Store.orgPathText(this.selectedOrg.key)
            .split(' / ')
            .slice(0, -1)
            .join(' / ') || '—'
        )
      },
      currentDepts() {
        if (!this.selectedOrg) return []
        // 仅列出直挂在当前机构单位下的科室
        return this.mgmt.depts.filter((dept) => dept.orgKey === this.selectedOrg.key).slice().sort(bySort)
      },
      drawerTitle() {
        return this.drawerMode === 'create' ? '新增科室' : '编辑科室'
      },
      drawerWidth() {
        return this.isMobile ? '100%' : 520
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
      onTreeExpand(keys) {
        this.expandedKeys = keys
      },
      statusTag(status) {
        return statusMap[status] || statusMap.enabled
      },
      openCreateDept() {
        if (!this.selectedOrg) return
        this.drawerMode = 'create'
        this.editor = emptyEditor()
        this.editor.orgKey = this.selectedOrg.key
        this.drawerVisible = true
        this.$nextTick(() => {
          const formRef = this.$refs.editorFormRef
          if (formRef && typeof formRef.clearValidate === 'function') formRef.clearValidate()
        })
      },
      openEditDept(dept) {
        if (!dept) return
        this.drawerMode = 'edit'
        this.editor = {
          id: dept.id,
          orgKey: dept.orgKey,
          name: dept.name,
          code: dept.code,
          sort: dept.sort,
          status: dept.status,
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
      validateExtra() {
        const editor = this.editor
        const code = String(editor.code || '')
          .trim()
          .toLowerCase()
        // 科室编码在本应用内不重复
        const duplicated = this.mgmt.depts.some(
          (dept) => dept.id !== editor.id && String(dept.code || '').trim().toLowerCase() === code
        )
        if (duplicated) {
          ArcoVue.Message.error('科室编码已存在')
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
            const name = String(editor.name || '').trim()
            const code = String(editor.code || '').trim()
            const sort = Number(editor.sort) || 1
            if (this.drawerMode === 'create') {
              this.mgmt.depts.push({
                id: 'dept-' + Date.now(),
                orgKey: editor.orgKey,
                name,
                code,
                sort,
                status: editor.status,
              })
              ArcoVue.Message.success('新增科室成功')
            } else {
              const dept = this.mgmt.depts.find((item) => item.id === editor.id)
              if (dept) {
                dept.name = name
                dept.code = code
                dept.sort = sort
                dept.status = editor.status
              }
              ArcoVue.Message.success('保存成功')
            }
            Store.saveMgmt(APP_KEY, this.mgmt)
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
      onToggleDeptStatus(dept) {
        if (!dept) return
        const disabling = dept.status === 'enabled'
        openConfirm({
          title: disabling ? '停用科室' : '启用科室',
          content: '确认' + (disabling ? '停用' : '启用') + '科室「' + dept.name + '」？',
          okText: disabling ? '停用' : '启用',
          cancelText: '取消',
          okButtonProps: disabling ? { status: 'danger' } : undefined,
          onOk: () => {
            dept.status = disabling ? 'disabled' : 'enabled'
            Store.saveMgmt(APP_KEY, this.mgmt)
            ArcoVue.Message.success(disabling ? '已停用' : '已启用')
          },
        })
      },
      onDeleteDept(dept) {
        if (!dept) return
        const members = this.mgmt.userMembers || {}
        const memberCount = Object.keys(members).filter((userId) => members[userId] && members[userId].deptId === dept.id).length
        const positionCount = (this.mgmt.positions || []).filter((item) => item.deptId === dept.id).length
        const extra = memberCount || positionCount
          ? '已归属该科室的用户和岗位将改为未分配科室。'
          : ''
        openConfirm({
          title: '删除科室',
          content: '确认删除科室「' + dept.name + '」？' + extra,
          okText: '删除',
          cancelText: '取消',
          okButtonProps: { status: 'danger' },
          onOk: () => {
            Object.keys(members).forEach((userId) => {
              if (members[userId] && members[userId].deptId === dept.id) members[userId].deptId = ''
            })
            ;(this.mgmt.positions || []).forEach((item) => {
              if (item.deptId === dept.id) item.deptId = ''
            })
            this.mgmt.depts = this.mgmt.depts.filter((item) => item.id !== dept.id)
            Store.saveMgmt(APP_KEY, this.mgmt)
            ArcoVue.Message.success('科室已删除')
          },
        })
      },
    },
    template: `
      <div class="list-tree-table-page system-orgs-page">
        <div class="list-split-layout">
          <div class="list-split-side">
            <a-card class="general-card pro-page-card" :bordered="false">
              <div class="list-tree-panel">
                <div class="list-tree-panel-header">
                  <span class="list-tree-panel-title">机构单位</span>
                  <span class="system-org-tree-count">共 {{ orgCount }} 个</span>
                </div>
                <a-input v-model="keyword" class="list-tree-search" allow-clear placeholder="名称 / 编码">
                  <template #prefix><icon-search /></template>
                </a-input>
                <div class="list-tree-body">
                  <a-tree
                    class="list-tree"
                    block-node
                    :data="filteredTree"
                    v-model:selected-keys="selectedKeys"
                    :expanded-keys="treeExpandedKeys"
                    @select="onTreeSelect"
                    @expand="onTreeExpand"
                  >
                    <template #title="nodeData">
                      <div class="system-org-node">
                        <span class="system-org-node-name">{{ nodeData.title }}</span>
                        <a-tag v-if="nodeData.status === 'disabled'" color="gray" size="small">停用</a-tag>
                      </div>
                    </template>
                  </a-tree>
                  <a-empty v-if="!filteredTree.length" :description="keyword ? '无匹配机构单位' : '暂无机构单位'" />
                </div>
              </div>
            </a-card>
          </div>

          <div class="list-split-main">
            <a-card class="general-card system-org-detail-card" :bordered="false">
              <div v-if="!selectedOrg" class="system-org-empty">
                <a-empty :description="orgTree.length ? '请选择左侧机构单位' : '暂无机构单位'" />
              </div>
              <template v-else>
                <section class="pro-detail-section">
                  <h3 class="pro-detail-section-title">机构单位信息</h3>
                  <div class="pro-detail-grid">
                    <div class="pro-detail-field">
                      <div class="pro-detail-label">机构单位名称</div>
                      <div class="pro-detail-value">{{ selectedOrg.title }}</div>
                    </div>
                    <div class="pro-detail-field">
                      <div class="pro-detail-label">编码</div>
                      <div class="pro-detail-value">{{ selectedOrg.code }}</div>
                    </div>
                    <div class="pro-detail-field">
                      <div class="pro-detail-label">上级机构单位</div>
                      <div class="pro-detail-value">{{ parentPath }}</div>
                    </div>
                    <div class="pro-detail-field">
                      <div class="pro-detail-label">状态</div>
                      <div class="pro-detail-value">
                        <a-tag :color="statusTag(selectedOrg.status).color" size="small">
                          {{ statusTag(selectedOrg.status).label }}
                        </a-tag>
                      </div>
                    </div>
                    <div class="pro-detail-field">
                      <div class="pro-detail-label">来源</div>
                      <div class="pro-detail-value">统一门户下发</div>
                    </div>
                  </div>
                </section>

                <section class="pro-detail-section">
                  <div class="pro-toolbar system-org-dept-toolbar">
                    <h3 class="pro-detail-section-title">下属科室</h3>
                    <div class="pro-toolbar-right">
                      <a-button type="primary" @click="openCreateDept">
                        <template #icon><icon-plus /></template>新增科室
                      </a-button>
                    </div>
                  </div>
                  <a-table
                    row-key="id"
                    size="small"
                    :columns="deptColumns"
                    :data="currentDepts"
                    :pagination="false"
                    :bordered="false"
                  >
                    <template #status="{ record }">
                      <a-tag :color="statusTag(record.status).color" size="small">
                        {{ statusTag(record.status).label }}
                      </a-tag>
                    </template>
                    <template #operations="{ record }">
                      <a-space class="pro-table-ops" :size="4">
                        <a-button type="text" size="small" @click="openEditDept(record)">
                          <template #icon><icon-edit /></template>编辑
                        </a-button>
                        <a-button type="text" size="small" @click="onToggleDeptStatus(record)">
                          {{ record.status === 'enabled' ? '停用' : '启用' }}
                        </a-button>
                        <a-button type="text" size="small" status="danger" @click="onDeleteDept(record)">
                          删除
                        </a-button>
                      </a-space>
                    </template>
                  </a-table>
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
            <a-form-item label="科室名称" field="name" required asterisk-position="end">
              <a-input v-model="editor.name" placeholder="如 调度值班室" allow-clear />
            </a-form-item>
            <a-form-item label="科室编码" field="code" required asterisk-position="end">
              <a-input v-model="editor.code" placeholder="如 DEPT-FX-03" allow-clear />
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
    pageKey: 'system/orgs',
    title: '机构与科室',
    pageComponent: SystemOrgsPage,
    breadcrumb: true,
  })
})()
