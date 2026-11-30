;(function () {
  const Store = window.PortalSystemStore
  const PAGE_KEY = 'system/positions'
  // 岗位只属于本应用，数据整包存取于 PortalSystemStore
  const APP_KEY = 'business'

  // 左侧组织科室树的节点 key：org:机构单位key、dept:科室id、unassigned:机构单位key（该单位未分配科室的岗位）

  // 「保存并创建角色」同步生成的角色统一归入此角色组，不存在时自动建立
  const POSITION_GROUP = {
    id: 'rg-position',
    name: '岗位角色',
    code: 'GRP-POS-01',
    remark: '由岗位管理「保存并创建角色」同步生成，角色名称与说明随岗位更新。',
  }

  const DETAIL_FIELDS = {
    entryRequirements: '入职条件',
    duties: '岗位职责',
  }

  function emptyEditor() {
    return {
      id: '',
      name: '',
      type: '',
      orgKey: undefined,
      deptId: undefined,
      isProperty: false,
      isConcurrent: false,
      entryRequirements: '',
      duties: '',
      userIds: [],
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

  function bySort(a, b) {
    return (a.sort || 0) - (b.sort || 0)
  }

  function hasText(value, keyword) {
    return String(value || '')
      .toLowerCase()
      .indexOf(keyword) > -1
  }

  // 本页的本地响应式副本：机构单位与「机构与科室」同源，由门户下发；岗位、科室与角色组属子应用管理数据
  function loadSnapshot() {
    return {
      orgTree: Store.loadOrgs(),
      mgmt: Store.loadMgmt(APP_KEY),
      users: Store.authorizedUserIds(APP_KEY)
        .map((id) => Store.getUser(id))
        .filter(Boolean),
    }
  }

  /** 默认展开的机构单位：有下级单位或挂有科室的节点，以及作为范围根的节点（根下挂「待分配」） */
  function orgExpandKeys(nodes, depts) {
    const keys = []
    const walk = (list, isRoot) =>
      (list || []).forEach((node) => {
        const hasDept = (depts || []).some((dept) => dept.orgKey === node.key)
        if (isRoot || hasDept || (node.children && node.children.length)) {
          keys.push('org:' + node.key)
        }
        walk(node.children, false)
      })
    walk(nodes, true)
    return keys
  }

  const SystemPositionsPage = {
    name: 'SystemPositionsPage',
    data() {
      const snapshot = loadSnapshot()
      return {
        ...snapshot,
        form: { keyword: '' },
        // 单位筛选为空时，左侧树列出全部门户下发的机构单位
        orgFilter: undefined,
        treeKeyword: '',
        selectedKeys: [],
        expandedKeys: orgExpandKeys(snapshot.orgTree, snapshot.mgmt.depts),
        pagination: { current: 1, pageSize: 10 },
        isMobile: typeof window !== 'undefined' ? window.innerWidth <= 768 : false,
        editorVisible: false,
        editorMode: 'create',
        editor: emptyEditor(),
        saving: false,
        editorRules: {
          name: [{ required: true, message: '请输入岗位名称' }],
          orgKey: [{ required: true, message: '请选择所属单位' }],
        },
        detailVisible: false,
        detailId: '',
        detailField: 'entryRequirements',
        // 岗位名称 / 所属科室 / 在岗人员未定宽，均分剩余宽度；操作列固定在右侧
        columns: [
          { title: '序号', slotName: 'index', width: 64, align: 'center' },
          { title: '岗位名称', dataIndex: 'name', ellipsis: true, tooltip: true },
          { title: '所属科室', slotName: 'dept', ellipsis: true, tooltip: true },
          { title: '是否兼岗', slotName: 'concurrent', width: 88 },
          { title: '入职条件', slotName: 'entryRequirements', width: 88 },
          { title: '岗位职责', slotName: 'duties', width: 88 },
          { title: '在岗人员', slotName: 'users', ellipsis: true, tooltip: true },
          { title: '操作', slotName: 'operations', width: 104, fixed: 'right' },
        ],
      }
    },
    computed: {
      positions() {
        return this.mgmt.positions || []
      },
      // 科室为子应用自维护，与「机构与科室」同源
      depts() {
        return this.mgmt.depts || []
      },
      deptById() {
        const map = {}
        this.depts.forEach((dept) => {
          map[dept.id] = dept
        })
        return map
      },
      roleById() {
        const map = {}
        ;(this.mgmt.roleGroups || []).forEach((group) => {
          ;(group.roles || []).forEach((role) => {
            map[role.id] = role
          })
        })
        return map
      },
      userById() {
        const map = {}
        this.users.forEach((user) => {
          map[user.id] = user
        })
        return map
      },
      orgById() {
        const map = {}
        const walk = (list) =>
          (list || []).forEach((node) => {
            map[node.key] = node
            walk(node.children)
          })
        walk(this.orgTree)
        return map
      },
      // 选中单位时只统计该单位本身的岗位（下级单位在机构与科室中独立维护）；未选时为 null
      unitScopeKeys() {
        return this.orgFilter ? [this.orgFilter] : null
      },
      unitPositions() {
        const keys = this.unitScopeKeys
        return this.positions.filter((item) => !keys || keys.indexOf(item.orgKey) > -1)
      },
      // 左侧树：选中单位 → 只列出该单位直属科室；未选单位时列出全部门户下发的机构单位
      treeData() {
        const kw = String(this.treeKeyword || '')
          .trim()
          .toLowerCase()
        const scoped = !!this.orgFilter
        const roots = scoped ? [this.orgById[this.orgFilter]].filter(Boolean) : this.orgTree
        return roots.map((org) => this.buildUnitNode(org, kw, true, !scoped)).filter(Boolean)
      },
      treeExpandedKeys() {
        if (!String(this.treeKeyword || '')
          .trim()) {
          return this.expandedKeys
        }
        return this.branchKeys
      },
      branchKeys() {
        const keys = []
        const walk = (list) =>
          (list || []).forEach((node) => {
            if (node.children && node.children.length) {
              keys.push(node.key)
              walk(node.children)
            }
          })
        walk(this.treeData)
        return keys
      },
      selectedKey() {
        return this.selectedKeys[0] || ''
      },
      nodePositions() {
        const key = this.selectedKey
        if (!key) return this.unitPositions
        // 选中单位视图下只含该单位；全量视图下按树中显示的机构子树统计
        const orgKeysOf = (orgKey) => (this.orgFilter ? [orgKey] : this.keysOfOrg(orgKey))
        if (key.indexOf('unassigned:') === 0) {
          const keys = orgKeysOf(key.slice(11))
          return this.positions.filter((item) => keys.indexOf(item.orgKey) > -1 && !item.deptId)
        }
        if (key.indexOf('dept:') === 0) {
          const deptId = key.slice(5)
          return this.unitPositions.filter((item) => item.deptId === deptId)
        }
        if (key.indexOf('org:') === 0) {
          const keys = orgKeysOf(key.slice(4))
          return this.positions.filter((item) => keys.indexOf(item.orgKey) > -1)
        }
        return this.unitPositions
      },
      filteredPositions() {
        const kw = String(this.form.keyword || '')
          .trim()
          .toLowerCase()
        if (!kw) return this.nodePositions
        return this.nodePositions.filter((item) => hasText(item.name, kw))
      },
      pagedPositions() {
        const start = (this.pagination.current - 1) * this.pagination.pageSize
        return this.filteredPositions.slice(start, start + this.pagination.pageSize)
      },
      userOptions() {
        return this.users.map((user) => ({
          label: user.name + '（' + user.account + ' · ' + Store.orgLabel(user.orgKey) + '）',
          value: user.id,
        }))
      },
      // 表单中的科室随所属单位联动；未选单位时跨单位列出，标签带单位名称
      deptOptions() {
        const orgKey = this.editor.orgKey
        const scoped = orgKey ? this.depts.filter((dept) => dept.orgKey === orgKey) : this.depts
        return scoped
          .slice()
          .sort(bySort)
          .map((dept) => {
            const base = orgKey ? dept.name : dept.name + '（' + ((this.orgById[dept.orgKey] || {}).title || '') + '）'
            return { label: dept.status === 'disabled' ? base + '（已停用）' : base, value: dept.id }
          })
      },
      editorTitle() {
        return this.editorMode === 'create' ? '新增岗位' : '编辑岗位'
      },
      editorWidth() {
        return this.isMobile ? 'calc(100vw - 32px)' : 680
      },
      // 表单「所属单位」只允许末级单位建岗：存在下级机构单位的节点置灰不可选
      editorUnitTree() {
        const map = (nodes) =>
          (nodes || []).map((node) => ({
            key: node.key,
            title: node.title,
            disabled: !!(node.children && node.children.length),
            children: map(node.children),
          }))
        return map(this.orgTree)
      },
      // 尚未关联同步角色的岗位（含新增）才提供「保存并创建角色」
      canCreateRole() {
        if (this.editorMode === 'create') return true
        const current = this.positions.find((item) => item.id === this.editor.id)
        return !!current && !current.roleId
      },
      detailPosition() {
        return this.positions.find((item) => item.id === this.detailId) || null
      },
      detailTitle() {
        const name = this.detailPosition ? this.detailPosition.name : ''
        return DETAIL_FIELDS[this.detailField] + ' · ' + name
      },
      detailText() {
        return this.detailPosition ? this.detailPosition[this.detailField] || '' : ''
      },
    },
    watch: {
      // 单位或树内搜索变化后，已选节点不在树中时清除选择（不强制替用户选中节点）
      treeData() {
        if (!this.selectedKey || this.hasTreeNode(this.selectedKey)) return
        this.selectedKeys = []
        this.pagination.current = 1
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
        // 门户调整机构单位后，原筛选单位不存在时清空筛选
        if (this.orgFilter && !Store.findOrg(this.orgTree, this.orgFilter)) {
          this.orgFilter = undefined
          this.expandedKeys = orgExpandKeys(this.orgTree, this.depts)
        }
        if (!this.hasTreeNode(this.selectedKey)) this.selectedKeys = []
        // 列表变短后当前页超出范围时回到末页
        const last = Math.max(1, Math.ceil(this.filteredPositions.length / this.pagination.pageSize))
        if (this.pagination.current > last) this.pagination.current = last
      },
      // 单位节点：本级直属科室，全量视图下再挂下级机构单位；「待分配」只挂在范围根下
      buildUnitNode(org, keyword, withUnassigned, withChildOrgs) {
        const kw = keyword || ''
        const selfHit = !!kw && hasText(org.title, kw)
        const depts = this.depts
          .filter((dept) => dept.orgKey === org.key)
          .filter((dept) => !kw || selfHit || hasText(dept.name, kw) || hasText(dept.code, kw))
          .slice()
          .sort(bySort)
          .map((dept) => ({ key: 'dept:' + dept.id, title: dept.name, dept }))
        const children = withChildOrgs
          ? (org.children || []).map((child) => this.buildUnitNode(child, kw, false, true)).filter(Boolean)
          : []
        const nodes = depts.concat(children)
        // 筛选单位始终保留根节点，避免搜索时左树整体消失；其余单位无命中则隐藏
        const isSelectedUnit = !!this.orgFilter && org.key === this.orgFilter
        if (kw && !selfHit && !nodes.length && !isSelectedUnit) return null
        if (withUnassigned && (!kw || selfHit || nodes.length)) {
          nodes.push({ key: 'unassigned:' + org.key, title: '待分配', unassigned: true })
        }
        return { key: 'org:' + org.key, title: org.title, org, children: nodes }
      },
      // 机构单位及其下级的 key 集合
      keysOfOrg(orgKey) {
        const node = Store.findOrg(this.orgTree, orgKey)
        return node ? Store.collectKeys(node) : []
      },
      hasTreeNode(key) {
        const walk = (list) => list.some((node) => node.key === key || walk(node.children || []))
        return walk(this.treeData)
      },
      onTreeSelect(keys) {
        if (!keys || !keys.length) return
        this.selectedKeys = [keys[0]]
        this.pagination.current = 1
      },
      onUnitChange(value) {
        this.selectedKeys = value ? ['org:' + value] : []
        const scope = value ? [this.orgById[value]].filter(Boolean) : this.orgTree
        this.expandedKeys = orgExpandKeys(scope, this.depts)
        this.pagination.current = 1
      },
      onTreeExpand(keys) {
        this.expandedKeys = keys
      },
      onPageChange(page) {
        this.pagination.current = page
      },
      onPageSizeChange(pageSize) {
        this.pagination.pageSize = pageSize
        this.pagination.current = 1
      },
      onReset() {
        this.form.keyword = ''
        this.pagination.current = 1
      },
      deptName(position) {
        const dept = this.deptById[position.deptId]
        return dept ? dept.name : ''
      },
      // 已不在本应用授权范围内的用户不再显示
      memberNames(position) {
        return (position.userIds || [])
          .map((id) => (this.userById[id] || {}).name)
          .filter(Boolean)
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
      openEdit(position) {
        if (!position) return
        this.editorMode = 'edit'
        this.editor = {
          id: position.id,
          name: position.name,
          type: position.type || '',
          orgKey: position.orgKey,
          deptId: position.deptId || undefined,
          isProperty: !!position.isProperty,
          isConcurrent: !!position.isConcurrent,
          entryRequirements: position.entryRequirements || '',
          duties: position.duties || '',
          userIds: (position.userIds || []).filter((id) => this.userById[id]),
        }
        this.editorVisible = true
        this.$nextTick(() => {
          const formRef = this.$refs.editorFormRef
          if (formRef && typeof formRef.clearValidate === 'function') formRef.clearValidate()
        })
      },
      closeEditor() {
        this.editorVisible = false
        this.saving = false
      },
      onEditorOrgChange() {
        // 所属单位变更后，原科室不属于该单位时清空
        const dept = this.deptById[this.editor.deptId]
        if (!dept || dept.orgKey !== this.editor.orgKey) this.editor.deptId = undefined
      },
      onEditorDeptChange(deptId) {
        // 先选科室时，所属单位由科室自动带入
        const dept = this.deptById[deptId]
        if (!dept || this.editor.orgKey) return
        this.editor.orgKey = dept.orgKey
        // 单位由程序赋值不触发表单项校验，清除此前空提交留下的必填提示
        this.$nextTick(() => {
          const formRef = this.$refs.editorFormRef
          if (formRef && typeof formRef.clearValidate === 'function') formRef.clearValidate('orgKey')
        })
      },
      // 末级单位：没有下级机构单位，岗位只挂在末级单位下
      isLeafUnit(orgKey) {
        const node = orgKey ? Store.findOrg(this.orgTree, orgKey) : null
        return !!node && !(node.children && node.children.length)
      },
      onSave(withRole) {
        if (this.editor.orgKey && !this.isLeafUnit(this.editor.orgKey)) {
          ArcoVue.Message.error('所属单位存在下级机构单位，请选择末级单位')
          return
        }
        const formRef = this.$refs.editorFormRef
        const runSave = () => {
          this.saving = true
          setTimeout(() => {
            const ok = this.editorMode === 'create' ? this.persistCreate(withRole) : this.persistEdit(withRole)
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
      persistCreate(withRole) {
        const editor = this.editor
        const position = {
          id: 'pos-' + Date.now(),
          name: String(editor.name || '').trim(),
          type: String(editor.type || '').trim(),
          orgKey: editor.orgKey,
          deptId: editor.deptId || '',
          isProperty: editor.isProperty,
          isConcurrent: editor.isConcurrent,
          entryRequirements: String(editor.entryRequirements || '').trim(),
          duties: String(editor.duties || '').trim(),
          userIds: editor.userIds.slice(),
          roleId: '',
          createdAt: Store.nowText(),
        }
        this.mgmt.positions.unshift(position)
        const role = withRole ? this.createRoleFor(position) : null
        Store.saveMgmt(APP_KEY, this.mgmt)
        this.focusPosition(position)
        ArcoVue.Message.success(role ? '已新增岗位，并同步创建角色「' + role.name + '」' : '新增岗位成功')
        return true
      },
      persistEdit(withRole) {
        const editor = this.editor
        const position = this.mgmt.positions.find((item) => item.id === editor.id)
        if (!position) return false
        const prevName = position.name
        const prevDuties = position.duties
        Object.assign(position, {
          name: String(editor.name || '').trim(),
          type: String(editor.type || '').trim(),
          orgKey: editor.orgKey,
          deptId: editor.deptId || '',
          isProperty: editor.isProperty,
          isConcurrent: editor.isConcurrent,
          entryRequirements: String(editor.entryRequirements || '').trim(),
          duties: String(editor.duties || '').trim(),
          userIds: editor.userIds.slice(),
        })
        // 尚无同步角色的岗位，可在编辑时补建
        const created = withRole && !position.roleId ? this.createRoleFor(position) : null
        // 同步角色：岗位名称、岗位职责变更后角色随之更新，其余角色设置仍由角色页维护
        const role = created || this.roleById[position.roleId]
        if (role && !created) {
          if (position.name !== prevName) role.name = position.name
          if (position.duties !== prevDuties) role.remark = position.duties
        }
        Store.saveMgmt(APP_KEY, this.mgmt)
        this.focusPosition(position)
        ArcoVue.Message.success(created ? '已保存岗位，并同步创建角色「' + created.name + '」' : '保存成功')
        return true
      },
      // 列表按单位与树节点收敛：保存的岗位不在当前视图时，切到其单位与科室，保证结果可见
      focusPosition(position) {
        if (this.filteredPositions.some((item) => item.id === position.id)) return
        const inUnit = !this.unitScopeKeys || this.unitScopeKeys.indexOf(position.orgKey) > -1
        if (!inUnit) {
          this.orgFilter = position.orgKey
          this.expandedKeys = orgExpandKeys([this.orgById[position.orgKey]].filter(Boolean), this.depts)
        }
        this.selectedKeys = [position.deptId ? 'dept:' + position.deptId : 'org:' + position.orgKey]
        this.pagination.current = 1
      },
      // 在「岗位角色」组内创建与岗位同名的角色，返回新建角色
      createRoleFor(position) {
        const groups = this.mgmt.roleGroups
        let group = groups.find((item) => item.id === POSITION_GROUP.id)
        if (!group) {
          group = {
            id: POSITION_GROUP.id,
            name: POSITION_GROUP.name,
            code: POSITION_GROUP.code,
            validity: 'permanent',
            start: '',
            end: '',
            enabled: true,
            createdAt: Store.nowText(),
            remark: POSITION_GROUP.remark,
            roles: [],
          }
          groups.push(group)
        }
        // 角色编码在本应用内唯一：按已有 ROLE-POS-NNN 顺延
        let seq = 1
        groups.forEach((item) => {
          ;(item.roles || []).forEach((role) => {
            const matched = /^ROLE-POS-(\d+)$/.exec(role.code || '')
            if (matched) seq = Math.max(seq, Number(matched[1]) + 1)
          })
        })
        const role = {
          id: 'r-' + Date.now(),
          name: position.name,
          code: 'ROLE-POS-' + String(seq).padStart(3, '0'),
          enabled: true,
          remark: position.duties || '',
          menuKeys: [],
          funcKeys: [],
          dataScope: { type: 'all', keys: [] },
          positionId: position.id,
        }
        group.roles.push(role)
        position.roleId = role.id
        return role
      },
      openDetail(position, field) {
        if (!position) return
        this.detailId = position.id
        this.detailField = field
        this.detailVisible = true
      },
      onDelete(position) {
        if (!position) return
        const role = this.roleById[position.roleId]
        openConfirm({
          title: '删除岗位',
          content:
            '确认删除岗位「' +
            position.name +
            '」？' +
            (role ? '其同步角色「' + role.name + '」将一并删除，成员的角色关联同时移除。' : ''),
          okText: '删除',
          cancelText: '取消',
          okButtonProps: { status: 'danger' },
          onOk: () => {
            const mgmt = this.mgmt
            mgmt.positions = mgmt.positions.filter((item) => item.id !== position.id)
            // 同步角色随岗位删除，并清除各成员对该角色的引用
            if (role) {
              mgmt.roleGroups.forEach((group) => {
                if (group.roles) group.roles = group.roles.filter((item) => item.id !== role.id)
              })
              Object.keys(mgmt.userMembers || {}).forEach((userId) => {
                const member = mgmt.userMembers[userId]
                if (member && member.roleIds) member.roleIds = member.roleIds.filter((id) => id !== role.id)
              })
            }
            Store.saveMgmt(APP_KEY, mgmt)
            this.refresh()
            ArcoVue.Message.success('已删除')
          },
        })
      },
    },
    template: `
      <div class="list-tree-table-page system-positions-page">
        <div class="list-split-layout">
          <div class="list-split-side">
            <a-card class="general-card pro-page-card" :bordered="false">
              <div class="list-tree-panel">
                <div class="list-tree-panel-header">
                  <span class="list-tree-panel-title">所属组织科室</span>
                </div>
                <a-input v-model="treeKeyword" class="list-tree-search" allow-clear placeholder="请输入关键词">
                  <template #prefix><icon-search /></template>
                </a-input>
                <a-tree-select
                  v-model="orgFilter"
                  class="system-positions-org-filter"
                  :data="orgTree"
                  :tree-props="{ defaultExpandAll: true, blockNode: true }"
                  placeholder="单位机构名称"
                  allow-clear
                  allow-search
                  @change="onUnitChange"
                />
                <div class="list-tree-body">
                  <a-tree
                    class="list-tree"
                    block-node
                    :data="treeData"
                    v-model:selected-keys="selectedKeys"
                    :expanded-keys="treeExpandedKeys"
                    @select="onTreeSelect"
                    @expand="onTreeExpand"
                  >
                    <template #title="nodeData">
                      <div class="system-positions-node">
                        <span class="system-positions-node-name">{{ nodeData.title }}</span>
                        <a-tag v-if="nodeData.dept && nodeData.dept.status === 'disabled'" color="gray" size="small">停用</a-tag>
                      </div>
                    </template>
                  </a-tree>
                  <a-empty v-if="!treeData.length" description="暂无机构单位" />
                </div>
              </div>
            </a-card>
          </div>

          <div class="list-split-main">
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
                        <a-form-item field="keyword" label="岗位名称">
                          <a-input v-model="form.keyword" placeholder="请输入岗位名称" allow-clear />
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
                  <a-button @click="onReset">
                    <template #icon><icon-refresh /></template>重置
                  </a-button>
                </a-col>
              </a-row>
            </a-card>

            <a-card class="general-card">
              <div class="pro-toolbar">
                <h2 class="pro-menu-title">岗位列表</h2>
                <div class="pro-toolbar-right">
                  <a-button type="primary" @click="openCreate">
                    <template #icon><icon-plus /></template>新增
                  </a-button>
                </div>
              </div>
              <a-table
                row-key="id"
                :columns="columns"
                :data="pagedPositions"
                :pagination="false"
                :bordered="false"
                :scroll="{ x: 900 }"
              >
                <template #index="{ rowIndex }">
                  {{ (pagination.current - 1) * pagination.pageSize + rowIndex + 1 }}
                </template>
                <template #dept="{ record }">
                  <span v-if="deptName(record)">{{ deptName(record) }}</span>
                  <span v-else class="system-positions-unassigned">待分配</span>
                </template>
                <template #concurrent="{ record }">{{ record.isConcurrent ? '是' : '否' }}</template>
                <template #entryRequirements="{ record }">
                  <a-button
                    v-if="record.entryRequirements"
                    type="text"
                    size="small"
                    @click="openDetail(record, 'entryRequirements')"
                  >查看</a-button>
                  <span v-else>—</span>
                </template>
                <template #duties="{ record }">
                  <a-button
                    v-if="record.duties"
                    type="text"
                    size="small"
                    @click="openDetail(record, 'duties')"
                  >查看</a-button>
                  <span v-else>—</span>
                </template>
                <template #users="{ record }">{{ memberNames(record).join('、') || '—' }}</template>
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
                  :total="filteredPositions.length"
                  :page-size="pagination.pageSize"
                  show-total
                  show-page-size
                  @change="onPageChange"
                  @page-size-change="onPageSizeChange"
                />
              </div>
            </a-card>
          </div>
        </div>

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
                <a-form-item label="岗位名称" field="name" required asterisk-position="end">
                  <a-input v-model="editor.name" placeholder="请输入岗位名称" allow-clear />
                </a-form-item>
              </a-col>
              <a-col :span="isMobile ? 24 : 12">
                <a-form-item label="岗位类型" field="type">
                  <a-input v-model="editor.type" placeholder="请输入" allow-clear />
                </a-form-item>
              </a-col>
              <a-col :span="isMobile ? 24 : 12">
                <a-form-item label="所属单位" field="orgKey" required asterisk-position="end">
                  <a-tree-select
                    v-model="editor.orgKey"
                    :data="editorUnitTree"
                    :tree-props="{ defaultExpandAll: true, blockNode: true }"
                    placeholder="单位名称（科室选择后自动带入）"
                    allow-search
                    allow-clear
                    @change="onEditorOrgChange"
                  />
                </a-form-item>
              </a-col>
              <a-col :span="isMobile ? 24 : 12">
                <a-form-item label="所属科室" field="deptId">
                  <a-select
                    v-model="editor.deptId"
                    :options="deptOptions"
                    placeholder="请选择科室"
                    allow-clear
                    allow-search
                    @change="onEditorDeptChange"
                  />
                </a-form-item>
              </a-col>
              <a-col :span="isMobile ? 24 : 12">
                <a-form-item label="是否物业化" field="isProperty">
                  <a-radio-group v-model="editor.isProperty">
                    <a-radio :value="true">是</a-radio>
                    <a-radio :value="false">否</a-radio>
                  </a-radio-group>
                </a-form-item>
              </a-col>
              <a-col :span="isMobile ? 24 : 12">
                <a-form-item label="人员是否兼岗" field="isConcurrent">
                  <a-radio-group v-model="editor.isConcurrent">
                    <a-radio :value="true">是</a-radio>
                    <a-radio :value="false">否</a-radio>
                  </a-radio-group>
                </a-form-item>
              </a-col>
            </a-row>
            <a-form-item label="入职条件" field="entryRequirements">
              <a-textarea
                v-model="editor.entryRequirements"
                placeholder="请输入内容"
                :max-length="500"
                show-word-limit
                :auto-size="{ minRows: 4, maxRows: 8 }"
              />
            </a-form-item>
            <a-form-item label="岗位职责" field="duties">
              <a-textarea
                v-model="editor.duties"
                placeholder="请输入内容"
                :max-length="500"
                show-word-limit
                :auto-size="{ minRows: 4, maxRows: 8 }"
              />
            </a-form-item>
            <a-form-item label="关联人员" field="userIds">
              <a-select
                v-model="editor.userIds"
                :options="userOptions"
                placeholder="请选择人员，可多选"
                multiple
                allow-clear
                allow-search
                :max-tag-count="3"
              />
            </a-form-item>
          </a-form>
          <div class="pro-modal-footer-actions">
            <a-space>
              <a-button @click="closeEditor">取消</a-button>
              <a-button v-if="canCreateRole" :loading="saving" @click="onSave(true)">保存并创建角色</a-button>
              <a-button type="primary" :loading="saving" @click="onSave(false)">保存</a-button>
            </a-space>
          </div>
        </a-modal>

        <a-modal
          v-if="detailVisible"
          :visible="true"
          :title="detailTitle"
          title-align="start"
          :width="isMobile ? 'calc(100vw - 32px)' : 560"
          :footer="false"
          unmount-on-close
          @cancel="detailVisible = false"
        >
          <div class="system-positions-text">{{ detailText }}</div>
          <div class="pro-modal-footer-actions">
            <a-button type="primary" @click="detailVisible = false">关闭</a-button>
          </div>
        </a-modal>
      </div>
    `,
  }

  mountProPage({
    pageKey: PAGE_KEY,
    title: '岗位管理',
    pageComponent: SystemPositionsPage,
    breadcrumb: true,
  })
})()
