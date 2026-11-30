;(function () {
  const ArcoVue = window.ArcoVue
  const Store = window.PortalSystemStore
  // 菜单授权 / 成员管理弹窗（门户与子应用角色页共用）
  const Tools = window.RoleAuthTools
  const PAGE_KEY = 'system/roles'
  // 角色组与角色只属于本应用，数据整包存取于 PortalSystemStore
  const APP_KEY = 'business'

  // 应用名与面包屑首级、顶栏系统切换同源
  const systemKey = window.ArcoProRoutes.getSystemOfPageKey(PAGE_KEY)
  const APP_NAME = ((window.ArcoProSystems || []).find((item) => item.key === systemKey) || {}).name || '防洪调度业务平台'

  const t = {
    title: '角色分组与角色',
    listTitle: '角色组',
    countUnit: '个',
    searchPh: '搜索角色组名称 / 编码',
    filterAll: '全部状态',
    statusEnabled: '启用',
    statusDisabled: '停用',
    validityPermanent: '永久',
    validityRange: '指定有效期',
    roleCountSuffix: '个角色',
    emptyList: '暂无匹配的角色组',
    emptyDetail: '请选择左侧角色组查看详情',
    refresh: '刷新',
    edit: '编辑',
    enable: '启用',
    disable: '停用',
    save: '保存',
    cancel: '取消',
    add: '新增',
    // 指标
    metricValidity: '有效期类型',
    metricValidityRange: '有效期范围',
    metricRoleCount: '组内角色',
    metricMenuCount: '有效菜单',
    metricUnitRole: '个',
    metricUnitMenu: '个',
    // 组信息
    sectionGroup: '组信息',
    fieldName: '角色组名称',
    fieldCode: '角色组编码',
    fieldValidity: '有效期类型',
    fieldStart: '有效期开始',
    fieldEnd: '有效期结束',
    fieldStatus: '状态',
    fieldRoleCount: '组内角色数',
    fieldCreated: '创建时间',
    fieldRemark: '组说明',
    validityTip: '组有效期不是会话时长：到期只影响本组菜单权限的生效，不改变用户登录后的会话时长。',
    // 角色表
    sectionRoles: '组内角色',
    colRoleName: '角色名称',
    colRoleCode: '角色编码',
    colStatus: '状态',
    colUserCount: '用户数',
    colMenuCount: '菜单授权数',
    colOps: '操作',
    opEdit: '编辑',
    opAuth: '菜单授权',
    opMembers: '成员管理',
    emptyRoles: '该角色组暂无角色',
    // 菜单授权弹窗
    authTip: '仅授权本应用菜单。勾选页面只授予页面访问，勾选功能会自动带上所属页面；取消目录或页面会联动取消其下功能。',
    authSaved: '已保存菜单授权',
    // 成员管理弹窗
    memberAddOk: '已添加成员',
    memberRemoveOk: '已移除成员',
    // 业务数据范围
    fieldDataScope: '业务数据范围',
    scopeAll: '全部',
    scopeBasin: '按流域',
    scopeEngineering: '按工程',
    scopePickBasin: '选择流域',
    scopePickEngineering: '选择工程',
    scopeRequired: '请选择业务数据范围',
    // 有效权限
    sectionPreview: '有效权限预览',
    ruleOne: '仅合并有效组内启用角色的菜单权限。',
    ruleTwo: '全部角色组无效时用户在本应用无菜单功能权限，能否登录由门户应用授权决定。',
    ruleThree: '一个组到期仅失效本组权限。',
    colMenuName: '菜单名称',
    colMenuCode: '菜单编码',
    colModule: '统计模块',
    colSource: '来源角色（合并）',
    previewEmpty: '当前无生效菜单权限，用户在本应用无菜单功能权限',
    // 变更记录
    sectionRecords: '变更记录',
    colTime: '时间',
    colOperator: '操作人',
    colAction: '动作',
    colResult: '结果',
    emptyRecords: '暂无变更记录',
    resultOk: '成功',
    // 抽屉
    groupEditTitle: '编辑角色组',
    groupCreateTitle: '新增角色组',
    groupCreateOk: '角色组已新增',
    roleEditTitle: '编辑角色',
    roleCreateTitle: '新增角色',
    roleCreateOk: '角色已新增',
    addRole: '新增角色',
    phRoleCode: '如 ROLE-FC-04',
    roleCodeDuplicated: '角色编码已存在',
    phName: '请输入角色组名称',
    phCode: '如 GRP-FX-01',
    phRemark: '补充该角色组的适用范围说明',
    phRoleName: '请输入角色名称',
    phRoleRemark: '补充角色职责说明',
    nameRequired: '请输入名称',
    codeRequired: '请输入编码',
    validityRequired: '请选择有效期类型',
    dateRequired: '请选择有效期起止时间',
    dateInvalid: '有效期开始时间必须早于结束时间',
    saveOk: '保存成功',
    refreshOk: '已刷新',
    enableOk: '已启用',
    disableOk: '已停用',
    disableGroupConfirm: '停用后该组内角色的菜单权限立即失效，且不影响其他有效组。确认停用？',
    enableGroupConfirm: '启用后组内启用角色的菜单权限将并入有效权限并集。确认启用？',
    disableRoleConfirm: '停用后该角色不再参与有效权限合并。确认停用？',
    enableRoleConfirm: '启用后该角色的菜单权限将并入有效权限并集。确认启用？',
  }

  const VALIDITY_MAP = {
    permanent: { label: t.validityPermanent, color: 'arcoblue' },
    range: { label: t.validityRange, color: 'orange' },
  }

  function emptyMgmt() {
    return { modules: [], menus: [], roleGroups: [], userMembers: {}, scopeTree: [] }
  }

  function emptyGroupEditor() {
    return { id: '', name: '', code: '', validity: 'permanent', start: '', end: '', remark: '' }
  }

  function emptyRoleEditor() {
    return { id: '', name: '', code: '', enabled: true, remark: '', scopeType: 'all', scopeKeys: [] }
  }

  /** 收集树的全部叶子 key */
  function leafKeysOf(nodes) {
    const out = []
    const walk = (list) => {
      ;(list || []).forEach((node) => {
        if (node.children && node.children.length) walk(node.children)
        else out.push(node.key)
      })
    }
    walk(nodes)
    return out
  }

  /** 子节点全选时补上父节点 key，保证目录勾选态正确回显 */
  function withParents(keys, nodes) {
    const out = keys.slice()
    const walk = (list) => {
      ;(list || []).forEach((node) => {
        if (!node.children || !node.children.length) return
        if (node.children.every((child) => keys.indexOf(child.key) > -1) && out.indexOf(node.key) === -1) {
          out.push(node.key)
        }
        walk(node.children)
      })
    }
    walk(nodes)
    return out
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

  const SystemRolesPage = {
    name: 'SystemRolesPage',
    components: {
      RoleAuthModal: Tools.RoleAuthModal,
      RoleMemberModal: Tools.RoleMemberModal,
    },
    data() {
      return {
        t,
        appName: APP_NAME,
        validityMap: VALIDITY_MAP,
        keyword: '',
        statusFilter: '',
        loading: false,
        // 本地响应式副本，改动后整包保存
        mgmt: emptyMgmt(),
        users: [],
        // 变更记录按角色组在页内维护：groupId → records
        recordsMap: {},
        selectedId: '',
        // 菜单授权弹窗：目录默认展开，已勾选功能的页面一并展开
        expandedKeys: [],
        authVisible: false,
        authRoleId: '',
        checkedKeys: [],
        memberVisible: false,
        memberRoleId: '',
        groupModalVisible: false,
        groupDrawerMode: 'edit',
        groupSaving: false,
        groupEditor: emptyGroupEditor(),
        roleModalVisible: false,
        roleSaving: false,
        // create：在当前角色组内新增角色；edit：编辑已有角色
        roleMode: 'edit',
        roleEditor: emptyRoleEditor(),
        scopeExpandedKeys: [],
        isMobile: typeof window !== 'undefined' ? window.innerWidth <= 768 : false,
      }
    },
    computed: {
      groups() {
        return this.mgmt.roleGroups || []
      },
      filteredGroups() {
        let rows = this.groups.slice()
        const kw = String(this.keyword || '').trim().toLowerCase()
        if (kw) {
          rows = rows.filter(
            (r) =>
              String(r.name || '').toLowerCase().includes(kw) ||
              String(r.code || '').toLowerCase().includes(kw)
          )
        }
        if (this.statusFilter !== '' && this.statusFilter != null) {
          const enabled = this.statusFilter === 'enabled'
          rows = rows.filter((r) => r.enabled === enabled)
        }
        return rows
      },
      statusOptions() {
        return [
          { label: t.filterAll, value: '' },
          { label: t.statusEnabled, value: 'enabled' },
          { label: t.statusDisabled, value: 'disabled' },
        ]
      },
      selectedGroup() {
        return this.groups.find((g) => g.id === this.selectedId) || null
      },
      roles() {
        return this.selectedGroup ? this.selectedGroup.roles : []
      },
      records() {
        return this.recordsMap[this.selectedId] || []
      },
      // 菜单授权弹窗的当前角色
      authRole() {
        return this.roles.find((r) => r.id === this.authRoleId) || null
      },
      menuById() {
        const map = {}
        ;(this.mgmt.menus || []).forEach((menu) => {
          map[menu.id] = menu
        })
        return map
      },
      // 菜单授权树：目录 → 页面 → 功能
      authTreeData() {
        return Store.authTree(this.mgmt.menus, APP_KEY)
      },
      moduleNames() {
        const map = {}
        ;(this.mgmt.modules || []).forEach((module) => {
          map[module.code] = module.name
        })
        return map
      },
      // 成员管理弹窗的当前角色
      memberRole() {
        return this.roles.find((r) => r.id === this.memberRoleId) || null
      },
      memberDescription() {
        const role = this.memberRole
        return role ? t.fieldDataScope + '：' + this.scopeTextOf(role.dataScope) : ''
      },
      deptById() {
        const map = {}
        ;(this.mgmt.depts || []).forEach((dept) => {
          map[dept.id] = dept
        })
        return map
      },
      // 角色成员：本应用成员记录的角色含本角色
      members() {
        const role = this.memberRole
        if (!role) return []
        const userMembers = this.mgmt.userMembers || {}
        return Object.keys(userMembers)
          .filter((userId) => ((userMembers[userId] || {}).roleIds || []).indexOf(role.id) > -1)
          .map((userId) => this.memberRow(userId, true))
      },
      // 可添加成员：本应用已授权用户中尚未持有本角色者
      memberCandidates() {
        const memberIds = this.members.map((item) => item.id)
        return Store.authorizedUserIds(APP_KEY)
          .filter((userId) => memberIds.indexOf(userId) === -1)
          .map((userId) => this.memberRow(userId, false))
      },
      // 有效权限：合并全部有效组内启用角色的菜单
      previewMenus() {
        const map = {}
        this.groups.forEach((g) => {
          if (!this.isGroupEffective(g)) return
          g.roles
            .filter((r) => r.enabled)
            .forEach((r) => {
              r.menuKeys.forEach((key) => {
                const menu = this.menuById[key]
                if (!menu) return
                if (!map[key]) {
                  map[key] = {
                    key,
                    code: menu.code,
                    name: menu.name,
                    moduleCode: menu.moduleCode || '',
                    sources: [],
                  }
                }
                map[key].sources.push(g.name + ' / ' + r.name)
              })
            })
        })
        return Object.keys(map).map((key) => map[key])
      },
      previewRows() {
        return this.previewMenus.map((item) => ({
          ...item,
          moduleText: this.moduleName(item.moduleCode) || '—',
          sourceText: item.sources.join('、'),
        }))
      },
      validityRangeText() {
        const g = this.selectedGroup
        if (!g) return '-'
        if (g.validity === 'permanent') return '永久有效'
        return (g.start || '未设置') + ' 至 ' + (g.end || '未设置')
      },
      roleColumns() {
        return [
          { title: t.colRoleName, dataIndex: 'name', width: 130 },
          { title: t.colRoleCode, dataIndex: 'code', width: 140 },
          { title: t.colStatus, slotName: 'status', width: 90 },
          { title: t.colUserCount, slotName: 'userCount', width: 80 },
          { title: t.colMenuCount, slotName: 'menuCount', width: 110 },
          { title: t.colOps, slotName: 'op', width: 240 },
        ]
      },
      previewColumns() {
        return [
          { title: t.colMenuName, dataIndex: 'name', width: 130 },
          { title: t.colMenuCode, dataIndex: 'code', width: 170, ellipsis: true, tooltip: true },
          { title: t.colModule, dataIndex: 'moduleText', width: 150 },
          { title: t.colSource, dataIndex: 'sourceText' },
        ]
      },
      recordColumns() {
        return [
          { title: t.colTime, dataIndex: 'time', width: 170 },
          { title: t.colOperator, dataIndex: 'operator', width: 110 },
          { title: t.colAction, dataIndex: 'action' },
          { title: t.colResult, slotName: 'result', width: 90 },
        ]
      },
      drawerWidth() {
        return this.isMobile ? '100%' : 460
      },
      groupDrawerTitle() {
        return this.groupDrawerMode === 'create' ? t.groupCreateTitle : t.groupEditTitle
      },
      groupRules() {
        return {
          name: [{ required: true, message: t.nameRequired }],
          code: [{ required: true, message: t.codeRequired }],
          validity: [{ required: true, message: t.validityRequired }],
        }
      },
      roleRules() {
        return {
          name: [{ required: true, message: t.nameRequired }],
        }
      },
      // 按流域只列流域节点，按工程列完整范围树；两者都只勾叶子
      scopeTreeData() {
        const tree = this.mgmt.scopeTree || []
        if (this.roleEditor.scopeType === 'basin') {
          return tree.map((node) => ({ key: node.key, title: node.title }))
        }
        return tree
      },
      scopeLeafKeys() {
        return leafKeysOf(this.scopeTreeData)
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
          const mgmt = Store.loadMgmt(APP_KEY)
          this.mgmt = mgmt
          this.users = Store.loadUsers()
          this.expandedKeys = (mgmt.menus || []).filter((menu) => menu.type === 'dir').map((menu) => menu.id)
          this.scopeExpandedKeys = (mgmt.scopeTree || []).map((node) => node.key)
          const current = this.groups.find((g) => g.id === this.selectedId) || this.groups[0] || null
          this.selectedId = current ? current.id : ''
          this.loading = false
        }, 180)
      },
      // 任何改动后整包保存
      persist() {
        Store.saveMgmt(APP_KEY, this.mgmt)
      },
      operatorName() {
        const user = Store.getUser(Store.currentUserId())
        const info = (window.AdminAuth && AdminAuth.getUserInfo && AdminAuth.getUserInfo()) || {}
        return (user && user.name) || info.name || '—'
      },
      validityOf(group) {
        return this.validityMap[group && group.validity] || this.validityMap.permanent
      },
      userCountOf(roleId) {
        const userMembers = this.mgmt.userMembers || {}
        return Object.keys(userMembers).filter((userId) => ((userMembers[userId] || {}).roleIds || []).indexOf(roleId) > -1)
          .length
      },
      moduleName(code) {
        const module = Store.findModule(this.mgmt.modules, code)
        return module ? module.name : ''
      },
      scopeTextOf(scope) {
        const data = scope || { type: 'all', keys: [] }
        if (data.type !== 'basin' && data.type !== 'engineering') return t.scopeAll
        const titles = {}
        ;(this.mgmt.scopeTree || []).forEach((node) => {
          titles[node.key] = node.title
          ;(node.children || []).forEach((child) => {
            titles[child.key] = child.title
          })
        })
        const names = (data.keys || []).map((key) => titles[key]).filter(Boolean)
        const typeText = data.type === 'basin' ? t.scopeBasin : t.scopeEngineering
        return names.length ? typeText + ' · ' + names.join('、') : typeText
      },
      onSelectGroup(group) {
        if (this.selectedId === group.id) return
        this.selectedId = group.id
      },
      isGroupEffective(group) {
        if (!group.enabled) return false
        if (group.validity === 'permanent') return true
        if (!group.end) return false
        return new Date(group.end + 'T23:59:59').getTime() >= Date.now()
      },
      pushRecord(groupId, action, result) {
        const list = this.recordsMap[groupId] || []
        this.recordsMap[groupId] = [
          {
            id: 'rec-' + Date.now() + '-' + list.length,
            time: Store.nowText(),
            operator: this.operatorName(),
            action,
            result: result || t.resultOk,
          },
        ].concat(list)
      },
      onRefresh() {
        this.fetchList()
        ArcoVue.Message.success(t.refreshOk)
      },
      openCreateGroup() {
        this.groupDrawerMode = 'create'
        this.groupEditor = emptyGroupEditor()
        this.groupModalVisible = true
        this.$nextTick(() => {
          const formRef = this.$refs.groupFormRef
          if (formRef && typeof formRef.clearValidate === 'function') formRef.clearValidate()
        })
      },
      openGroupEditor() {
        const g = this.selectedGroup
        if (!g) return
        this.groupDrawerMode = 'edit'
        this.groupEditor = {
          id: g.id,
          name: g.name,
          code: g.code,
          validity: g.validity,
          start: g.start,
          end: g.end,
          remark: g.remark || '',
        }
        this.groupModalVisible = true
        this.$nextTick(() => {
          const formRef = this.$refs.groupFormRef
          if (formRef && typeof formRef.clearValidate === 'function') formRef.clearValidate()
        })
      },
      closeGroupEditor() {
        this.groupModalVisible = false
        this.groupSaving = false
      },
      submitGroupEditor() {
        const formRef = this.$refs.groupFormRef
        const run = () => {
          const ed = this.groupEditor
          if (ed.validity === 'range') {
            if (!ed.start || !ed.end) {
              ArcoVue.Message.error(t.dateRequired)
              return
            }
            if (new Date(ed.start).getTime() >= new Date(ed.end).getTime()) {
              ArcoVue.Message.error(t.dateInvalid)
              return
            }
          }
          this.groupSaving = true
          setTimeout(() => {
            if (this.groupDrawerMode === 'create') {
              const id = 'rg-' + Date.now()
              this.groups.unshift({
                id,
                name: String(ed.name || '').trim(),
                code: String(ed.code || '').trim(),
                validity: ed.validity,
                start: ed.validity === 'range' ? ed.start : '',
                end: ed.validity === 'range' ? ed.end : '',
                enabled: true,
                createdAt: Store.nowText(),
                remark: ed.remark,
                roles: [],
              })
              this.selectedId = id
              this.pushRecord(id, t.groupCreateTitle, t.resultOk)
              this.groupSaving = false
              this.groupModalVisible = false
              this.persist()
              ArcoVue.Message.success(t.groupCreateOk)
              return
            }
            const group = this.selectedGroup
            if (!group) return
            group.name = String(ed.name || '').trim()
            group.code = String(ed.code || '').trim()
            group.validity = ed.validity
            group.start = ed.validity === 'range' ? ed.start : ''
            group.end = ed.validity === 'range' ? ed.end : ''
            group.remark = ed.remark
            this.pushRecord(
              group.id,
              '编辑角色组（有效期：' + (ed.validity === 'permanent' ? '永久' : ed.start + ' 至 ' + ed.end) + '）',
              t.resultOk
            )
            this.groupSaving = false
            this.groupModalVisible = false
            this.persist()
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
      toggleGroup() {
        const group = this.selectedGroup
        if (!group) return
        const next = !group.enabled
        openConfirm({
          title: next ? t.enable : t.disable,
          content: next ? t.enableGroupConfirm : t.disableGroupConfirm,
          okText: next ? t.enable : t.disable,
          cancelText: t.cancel,
          onOk: () => {
            group.enabled = next
            this.pushRecord(group.id, next ? '启用角色组' : '停用角色组', t.resultOk)
            this.persist()
            ArcoVue.Message.success(next ? t.enableOk : t.disableOk)
          },
        })
      },
      openRoleEditor(record) {
        this.roleMode = 'edit'
        const scope = record.dataScope || {}
        this.roleEditor = emptyRoleEditor()
        this.roleEditor.id = record.id
        this.roleEditor.code = record.code
        this.roleEditor.name = record.name
        this.roleEditor.enabled = record.enabled
        this.roleEditor.remark = record.remark || ''
        this.roleEditor.scopeType = scope.type || 'all'
        // 只保留当前类型的叶子 key，再补全父节点用于回显
        const leaves = leafKeysOf(this.scopeTreeData)
        this.roleEditor.scopeKeys = withParents((scope.keys || []).filter((key) => leaves.indexOf(key) > -1), this.scopeTreeData)
        this.roleModalVisible = true
        this.$nextTick(() => {
          const formRef = this.$refs.roleFormRef
          if (formRef && typeof formRef.clearValidate === 'function') formRef.clearValidate()
        })
      },
      openCreateRole() {
        if (!this.selectedGroup) return
        this.roleMode = 'create'
        this.roleEditor = emptyRoleEditor()
        this.roleModalVisible = true
        this.$nextTick(() => {
          const formRef = this.$refs.roleFormRef
          if (formRef && typeof formRef.clearValidate === 'function') formRef.clearValidate()
        })
      },
      closeRoleEditor() {
        this.roleModalVisible = false
        this.roleSaving = false
      },
      onScopeTypeChange() {
        // 流域与工程的 key 不同口径，切换类型后重新选择
        this.roleEditor.scopeKeys = []
      },
      submitRoleEditor() {
        const formRef = this.$refs.roleFormRef
        const run = () => {
          const ed = this.roleEditor
          const leaves = this.scopeLeafKeys
          const keys = ed.scopeKeys.filter((key) => leaves.indexOf(key) > -1)
          if (ed.scopeType !== 'all' && !keys.length) {
            ArcoVue.Message.error(t.scopeRequired)
            return
          }
          // 新增角色的编码在本次操作中填写，须在本应用内唯一；编辑时编码不可改
          const code = String(ed.code || '').trim()
          if (this.roleMode === 'create') {
            if (!code) {
              ArcoVue.Message.error(t.codeRequired)
              return
            }
            const lower = code.toLowerCase()
            const duplicated = this.groups.some((group) =>
              (group.roles || []).some((role) => String(role.code || '').trim().toLowerCase() === lower)
            )
            if (duplicated) {
              ArcoVue.Message.error(t.roleCodeDuplicated)
              return
            }
          }
          this.roleSaving = true
          setTimeout(() => {
            if (this.roleMode === 'create') {
              const group = this.selectedGroup
              if (!group) {
                this.roleSaving = false
                return
              }
              group.roles = (group.roles || []).concat({
                id: 'r-' + Date.now(),
                name: String(ed.name || '').trim(),
                code,
                enabled: ed.enabled,
                remark: ed.remark,
                menuKeys: [],
                funcKeys: [],
                dataScope: { type: ed.scopeType, keys: ed.scopeType === 'all' ? [] : keys },
              })
              this.pushRecord(this.selectedId, '新增角色（' + code + '）', t.resultOk)
              this.roleSaving = false
              this.roleModalVisible = false
              this.persist()
              ArcoVue.Message.success(t.roleCreateOk)
              return
            }
            const role = this.roles.find((r) => r.id === ed.id)
            if (!role) {
              this.roleSaving = false
              return
            }
            role.name = String(ed.name || '').trim()
            role.enabled = ed.enabled
            role.remark = ed.remark
            role.dataScope = { type: ed.scopeType, keys: ed.scopeType === 'all' ? [] : keys }
            this.pushRecord(this.selectedId, '编辑角色（' + role.code + '）', t.resultOk)
            this.roleSaving = false
            this.roleModalVisible = false
            this.persist()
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
      toggleRole(record) {
        const next = !record.enabled
        openConfirm({
          title: next ? t.enable : t.disable,
          content: next ? t.enableRoleConfirm : t.disableRoleConfirm,
          okText: next ? t.enable : t.disable,
          cancelText: t.cancel,
          onOk: () => {
            record.enabled = next
            this.pushRecord(this.selectedId, (next ? '启用角色' : '停用角色') + '（' + record.name + '）', t.resultOk)
            this.persist()
            ArcoVue.Message.success(next ? t.enableOk : t.disableOk)
          },
        })
      },
      // 成员行：账号、姓名取门户全量用户，机构单位取组织档案；科室为本应用自维护
      memberRow(userId, withDept) {
        const user = this.users.find((item) => item.id === userId) || {}
        const member = ((this.mgmt.userMembers || {})[userId]) || {}
        const dept = withDept ? this.deptById[member.deptId] : null
        return {
          id: userId,
          account: user.account || userId,
          name: user.name || '—',
          org: Store.orgLabel(user.orgKey),
          dept: dept ? dept.name : '',
        }
      },
      openAuthModal(record) {
        this.authRoleId = record.id
        // 目录默认展开；已勾选功能的页面一并展开，便于核对当前授权
        const expanded = (this.mgmt.menus || []).filter((menu) => menu.type === 'dir').map((menu) => menu.id)
        ;(record.funcKeys || []).forEach((key) => {
          const page = key.slice(0, key.lastIndexOf(':'))
          if (expanded.indexOf(page) === -1) expanded.push(page)
        })
        this.expandedKeys = expanded
        // 角色分别保存页面菜单与功能权限；目录勾选态由页面推导回显
        this.checkedKeys = Tools.completeDirKeys((record.menuKeys || []).concat(record.funcKeys || []), this.authTreeData)
        this.authVisible = true
      },
      saveAuthModal() {
        const role = this.authRole
        if (!role) return
        const split = Tools.splitCheckedKeys(this.checkedKeys, this.authTreeData)
        role.menuKeys = split.menuKeys
        role.funcKeys = split.funcKeys
        this.pushRecord(this.selectedId, '保存菜单授权（' + role.name + '）', t.resultOk)
        this.persist()
        this.authVisible = false
        ArcoVue.Message.success(t.authSaved)
      },
      openMemberModal(record) {
        this.memberRoleId = record.id
        this.memberVisible = true
      },
      // 添加 / 移除成员即时保存；可添加范围为本应用已授权用户
      addMembers(userIds) {
        const role = this.memberRole
        if (!role) return
        userIds.forEach((userId) => {
          // 仅有登录授权、尚无本应用成员记录的用户补建记录（科室留空）
          if (!this.mgmt.userMembers[userId]) {
            this.mgmt.userMembers[userId] = { deptId: '', roleIds: [], joinedAt: Store.nowText() }
          }
          const roleIds = this.mgmt.userMembers[userId].roleIds || []
          if (roleIds.indexOf(role.id) === -1) roleIds.push(role.id)
        })
        this.pushRecord(this.selectedId, '添加成员（' + role.name + '：' + this.memberNames(userIds) + '）', t.resultOk)
        this.persist()
        ArcoVue.Message.success(t.memberAddOk)
      },
      removeMember(member) {
        const role = this.memberRole
        if (!role) return
        const record = this.mgmt.userMembers[member.id]
        if (record && record.roleIds) record.roleIds = record.roleIds.filter((id) => id !== role.id)
        this.pushRecord(this.selectedId, '移除成员（' + role.name + '：' + member.name + '）', t.resultOk)
        this.persist()
        ArcoVue.Message.success(t.memberRemoveOk)
      },
      memberNames(userIds) {
        return userIds
          .map((id) => ((this.users.find((item) => item.id === id) || {}).name) || id)
          .join('、')
      },
    },
    template: `
      <div class="list-master-detail-page sr-page">
        <div class="list-md-layout">
          <div class="list-md-master">
            <a-card class="general-card pro-page-card" :bordered="false">
              <div class="list-md-master-header">
                <div class="list-md-master-title-row">
                  <div class="sr-master-heading">
                    <span class="list-md-master-title">{{ t.listTitle }}</span>
                    <a-tag class="sr-app-tag" size="small" color="arcoblue">{{ appName }}</a-tag>
                  </div>
                  <div class="rg-master-actions">
                    <span class="list-md-master-count">{{ filteredGroups.length }} {{ t.countUnit }}</span>
                    <a-button type="primary" size="small" @click="openCreateGroup">
                      <template #icon><icon-plus /></template>{{ t.add }}
                    </a-button>
                  </div>
                </div>
                <a-input-search v-model="keyword" allow-clear :placeholder="t.searchPh" />
                <a-select v-model="statusFilter" :options="statusOptions" allow-clear />
              </div>
              <div class="list-md-list" :class="{ 'is-loading': loading }">
                <div v-if="loading" class="list-md-list-loading">
                  <a-spin />
                </div>
                <template v-else>
                  <div
                    v-for="item in filteredGroups"
                    :key="item.id"
                    class="list-md-item"
                    :class="{ 'is-active': item.id === selectedId }"
                    @click="onSelectGroup(item)"
                  >
                    <div class="list-md-item-top">
                      <div class="list-md-item-title">{{ item.name }}</div>
                      <a-tag size="small" :color="validityOf(item).color">
                        {{ validityOf(item).label }}
                      </a-tag>
                    </div>
                    <div class="list-md-item-meta">
                      <span class="list-md-item-id">{{ item.code }}</span>
                      <span>{{ item.roles.length }} {{ t.roleCountSuffix }}</span>
                      <a-badge
                        v-if="item.enabled"
                        status="success"
                        :text="t.statusEnabled"
                      />
                      <a-badge v-else color="gray" :text="t.statusDisabled" />
                    </div>
                    <div class="rg-item-range">
                      {{ item.validity === 'permanent' ? '永久有效' : item.start + ' 至 ' + item.end }}
                    </div>
                  </div>
                  <a-empty v-if="!filteredGroups.length" :description="t.emptyList" />
                </template>
              </div>
            </a-card>
          </div>

          <div class="list-md-detail">
            <a-card class="general-card" :bordered="false">
              <div v-if="!selectedGroup" class="list-md-detail-empty">
                <a-empty :description="t.emptyDetail" />
              </div>
              <div v-else class="list-md-detail-body">
                <div class="list-md-detail-header">
                  <div class="list-md-detail-header-main">
                    <div class="list-md-detail-heading">
                      <h3 class="list-md-detail-title">{{ selectedGroup.name }}</h3>
                      <div class="list-md-detail-tags">
                        <span class="list-md-detail-id">{{ selectedGroup.code }}</span>
                        <a-badge
                          v-if="selectedGroup.enabled"
                          status="success"
                          :text="t.statusEnabled"
                        />
                        <a-badge v-else color="gray" :text="t.statusDisabled" />
                        <a-tag size="small" :color="validityOf(selectedGroup).color">
                          {{ validityOf(selectedGroup).label }}
                        </a-tag>
                      </div>
                    </div>
                    <a-space wrap class="list-md-detail-actions">
                      <a-button @click="onRefresh">
                        <template #icon><icon-refresh /></template>{{ t.refresh }}
                      </a-button>
                      <a-button type="primary" @click="openGroupEditor">{{ t.edit }}</a-button>
                      <a-button
                        :status="selectedGroup.enabled ? 'warning' : 'success'"
                        @click="toggleGroup"
                      >{{ selectedGroup.enabled ? t.disable : t.enable }}</a-button>
                    </a-space>
                  </div>
                  <div class="list-md-metric-grid list-md-metric-grid--header">
                    <div class="list-md-metric">
                      <div class="list-md-metric-label">{{ t.metricValidity }}</div>
                      <div class="list-md-metric-value">{{ validityOf(selectedGroup).label }}</div>
                    </div>
                    <div class="list-md-metric">
                      <div class="list-md-metric-label">{{ t.metricValidityRange }}</div>
                      <div class="list-md-metric-value">{{ validityRangeText }}</div>
                    </div>
                    <div class="list-md-metric">
                      <div class="list-md-metric-label">{{ t.metricRoleCount }}</div>
                      <div class="list-md-metric-value">{{ selectedGroup.roles.length }} {{ t.metricUnitRole }}</div>
                    </div>
                    <div class="list-md-metric">
                      <div class="list-md-metric-label">{{ t.metricMenuCount }}</div>
                      <div class="list-md-metric-value">{{ previewMenus.length }} {{ t.metricUnitMenu }}</div>
                    </div>
                  </div>
                </div>

                <div class="list-md-detail-stack">
                  <section class="list-md-detail-section">
                    <h4 class="list-md-detail-section-title">{{ t.sectionGroup }}</h4>
                    <div class="list-md-field-grid">
                      <div class="list-md-field">
                        <div class="list-md-field-label">{{ t.fieldName }}</div>
                        <div class="list-md-field-value">{{ selectedGroup.name }}</div>
                      </div>
                      <div class="list-md-field">
                        <div class="list-md-field-label">{{ t.fieldCode }}</div>
                        <div class="list-md-field-value">{{ selectedGroup.code }}</div>
                      </div>
                      <div class="list-md-field">
                        <div class="list-md-field-label">{{ t.fieldValidity }}</div>
                        <div class="list-md-field-value">{{ validityOf(selectedGroup).label }}</div>
                      </div>
                      <div class="list-md-field">
                        <div class="list-md-field-label">{{ t.fieldStart }}</div>
                        <div class="list-md-field-value">{{ selectedGroup.validity === 'permanent' ? '不限' : (selectedGroup.start || '-') }}</div>
                      </div>
                      <div class="list-md-field">
                        <div class="list-md-field-label">{{ t.fieldEnd }}</div>
                        <div class="list-md-field-value">{{ selectedGroup.validity === 'permanent' ? '不限' : (selectedGroup.end || '-') }}</div>
                      </div>
                      <div class="list-md-field">
                        <div class="list-md-field-label">{{ t.fieldStatus }}</div>
                        <div class="list-md-field-value">{{ selectedGroup.enabled ? t.statusEnabled : t.statusDisabled }}</div>
                      </div>
                      <div class="list-md-field">
                        <div class="list-md-field-label">{{ t.fieldRoleCount }}</div>
                        <div class="list-md-field-value">{{ selectedGroup.roles.length }} {{ t.metricUnitRole }}</div>
                      </div>
                      <div class="list-md-field">
                        <div class="list-md-field-label">{{ t.fieldCreated }}</div>
                        <div class="list-md-field-value">{{ selectedGroup.createdAt }}</div>
                      </div>
                      <div class="list-md-field list-md-field--full">
                        <div class="list-md-field-label">{{ t.fieldRemark }}</div>
                        <div class="list-md-field-value">{{ selectedGroup.remark || '-' }}</div>
                      </div>
                    </div>
                    <div class="rg-tip">
                      <icon-info-circle />
                      <span>{{ t.validityTip }}</span>
                    </div>
                  </section>

                  <section class="list-md-detail-section">
                    <div class="pro-toolbar sr-roles-toolbar">
                      <h4 class="list-md-detail-section-title">{{ t.sectionRoles }}</h4>
                      <div class="pro-toolbar-right">
                        <a-button type="primary" size="small" @click="openCreateRole">
                          <template #icon><icon-plus /></template>{{ t.addRole }}
                        </a-button>
                      </div>
                    </div>
                    <div class="list-md-table-wrap">
                      <a-table
                        v-if="roles.length"
                        row-key="id"
                        :columns="roleColumns"
                        :data="roles"
                        :pagination="false"
                        :bordered="false"
                      >
                        <template #status="{ record }">
                          <a-tag size="small" :color="record.enabled ? 'green' : 'gray'">
                            {{ record.enabled ? t.statusEnabled : t.statusDisabled }}
                          </a-tag>
                        </template>
                        <template #userCount="{ record }">
                          <span>{{ userCountOf(record.id) }}</span>
                        </template>
                        <template #menuCount="{ record }">
                          <span>{{ record.menuKeys.length }} 项</span>
                        </template>
                        <template #op="{ record }">
                          <a-space class="pro-table-ops">
                            <a-button type="text" size="mini" @click="openRoleEditor(record)">{{ t.opEdit }}</a-button>
                            <a-button
                              type="text"
                              size="mini"
                              :status="record.enabled ? 'warning' : 'success'"
                              @click="toggleRole(record)"
                            >{{ record.enabled ? t.disable : t.enable }}</a-button>
                            <a-button type="text" size="mini" @click="openAuthModal(record)">{{ t.opAuth }}</a-button>
                            <a-button type="text" size="mini" @click="openMemberModal(record)">{{ t.opMembers }}</a-button>
                          </a-space>
                        </template>
                      </a-table>
                      <div v-else class="rg-empty-tip">
                        <a-empty :description="t.emptyRoles" />
                      </div>
                    </div>
                  </section>

                  <section class="list-md-detail-section">
                    <h4 class="list-md-detail-section-title">{{ t.sectionPreview }}</h4>
                    <ul class="rg-rule-list">
                      <li class="rg-rule-item">
                        <span class="rg-rule-index">1</span>
                        <span>{{ t.ruleOne }}</span>
                      </li>
                      <li class="rg-rule-item">
                        <span class="rg-rule-index">2</span>
                        <span>{{ t.ruleTwo }}</span>
                      </li>
                      <li class="rg-rule-item">
                        <span class="rg-rule-index">3</span>
                        <span>{{ t.ruleThree }}</span>
                      </li>
                    </ul>
                    <div class="list-md-table-wrap">
                      <a-table
                        v-if="previewRows.length"
                        row-key="key"
                        :columns="previewColumns"
                        :data="previewRows"
                        :pagination="false"
                        :bordered="false"
                      />
                      <div v-else class="rg-empty-tip">
                        <a-empty :description="t.previewEmpty" />
                      </div>
                    </div>
                  </section>

                  <section class="list-md-detail-section">
                    <h4 class="list-md-detail-section-title">{{ t.sectionRecords }}</h4>
                    <div class="list-md-table-wrap">
                      <a-table
                        v-if="records.length"
                        row-key="id"
                        :columns="recordColumns"
                        :data="records"
                        :pagination="false"
                        :bordered="false"
                      >
                        <template #result="{ record }">
                          <a-tag size="small" color="green">{{ record.result }}</a-tag>
                        </template>
                      </a-table>
                      <div v-else class="rg-empty-tip">
                        <a-empty :description="t.emptyRecords" />
                      </div>
                    </div>
                  </section>
                </div>
              </div>
            </a-card>
          </div>
        </div>

        <a-drawer
          v-if="groupModalVisible"
          :visible="true"
          :width="drawerWidth"
          :title="groupDrawerTitle"
          unmount-on-close
          @cancel="closeGroupEditor"
        >
          <a-form ref="groupFormRef" :model="groupEditor" :rules="groupRules" layout="vertical">
            <a-form-item :label="t.fieldName" field="name" required asterisk-position="end">
              <a-input v-model="groupEditor.name" :placeholder="t.phName" allow-clear />
            </a-form-item>
            <a-form-item :label="t.fieldCode" field="code" required asterisk-position="end">
              <a-input v-model="groupEditor.code" :placeholder="t.phCode" allow-clear />
            </a-form-item>
            <a-form-item :label="t.fieldValidity" field="validity" required asterisk-position="end">
              <a-radio-group v-model="groupEditor.validity">
                <a-radio value="permanent">{{ t.validityPermanent }}</a-radio>
                <a-radio value="range">{{ t.validityRange }}</a-radio>
              </a-radio-group>
            </a-form-item>
            <a-row v-if="groupEditor.validity === 'range'" :gutter="16">
              <a-col :span="12">
                <a-form-item :label="t.fieldStart" field="start">
                  <a-date-picker
                    v-model="groupEditor.start"
                    value-format="YYYY-MM-DD"
                    style="width: 100%"
                  />
                </a-form-item>
              </a-col>
              <a-col :span="12">
                <a-form-item :label="t.fieldEnd" field="end">
                  <a-date-picker
                    v-model="groupEditor.end"
                    value-format="YYYY-MM-DD"
                    style="width: 100%"
                  />
                </a-form-item>
              </a-col>
            </a-row>
            <a-form-item :label="t.fieldRemark" field="remark">
              <a-textarea
                v-model="groupEditor.remark"
                :placeholder="t.phRemark"
                :auto-size="{ minRows: 3, maxRows: 6 }"
              />
            </a-form-item>
          </a-form>
          <template #footer>
            <a-button @click="closeGroupEditor">{{ t.cancel }}</a-button>
            <a-button type="primary" :loading="groupSaving" @click="submitGroupEditor">{{ t.save }}</a-button>
          </template>
        </a-drawer>

        <a-drawer
          v-if="roleModalVisible"
          :visible="true"
          :width="drawerWidth"
          :title="roleMode === 'create' ? t.roleCreateTitle : t.roleEditTitle"
          unmount-on-close
          @cancel="closeRoleEditor"
        >
          <a-form ref="roleFormRef" :model="roleEditor" :rules="roleRules" layout="vertical">
            <a-form-item :label="t.colRoleName" field="name" required asterisk-position="end">
              <a-input v-model="roleEditor.name" :placeholder="t.phRoleName" allow-clear />
            </a-form-item>
            <a-form-item :label="t.colRoleCode" field="code" :required="roleMode === 'create'" asterisk-position="end">
              <a-input v-model="roleEditor.code" :disabled="roleMode !== 'create'" :placeholder="t.phRoleCode" />
            </a-form-item>
            <a-form-item :label="t.colStatus" field="enabled">
              <a-select
                v-model="roleEditor.enabled"
                :options="[{ label: t.statusEnabled, value: true }, { label: t.statusDisabled, value: false }]"
              />
            </a-form-item>
            <a-form-item :label="t.fieldDataScope" field="scopeType">
              <a-radio-group v-model="roleEditor.scopeType" @change="onScopeTypeChange">
                <a-radio value="all">{{ t.scopeAll }}</a-radio>
                <a-radio value="basin">{{ t.scopeBasin }}</a-radio>
                <a-radio value="engineering">{{ t.scopeEngineering }}</a-radio>
              </a-radio-group>
            </a-form-item>
            <a-form-item
              v-if="roleEditor.scopeType !== 'all'"
              :label="roleEditor.scopeType === 'basin' ? t.scopePickBasin : t.scopePickEngineering"
              field="scopeKeys"
            >
              <div class="sr-scope-tree">
                <a-tree
                  :data="scopeTreeData"
                  block-node
                  checkable
                  v-model:checked-keys="roleEditor.scopeKeys"
                  v-model:expanded-keys="scopeExpandedKeys"
                />
              </div>
            </a-form-item>
            <a-form-item :label="t.fieldRemark" field="remark">
              <a-textarea
                v-model="roleEditor.remark"
                :placeholder="t.phRoleRemark"
                :auto-size="{ minRows: 3, maxRows: 6 }"
              />
            </a-form-item>
          </a-form>
          <template #footer>
            <a-button @click="closeRoleEditor">{{ t.cancel }}</a-button>
            <a-button type="primary" :loading="roleSaving" @click="submitRoleEditor">{{ t.save }}</a-button>
          </template>
        </a-drawer>

        <role-auth-modal
          v-if="authVisible"
          :visible="true"
          :role="authRole"
          :tree-data="authTreeData"
          :checked-keys="checkedKeys"
          :expanded-keys="expandedKeys"
          :module-names="moduleNames"
          :tip="t.authTip"
          :is-mobile="isMobile"
          @update:checked-keys="(keys) => (checkedKeys = keys)"
          @update:expanded-keys="(keys) => (expandedKeys = keys)"
          @update:visible="authVisible = false"
          @save="saveAuthModal"
        />

        <role-member-modal
          v-if="memberVisible"
          :visible="true"
          :role="memberRole"
          :description="memberDescription"
          :members="members"
          :candidates="memberCandidates"
          show-dept
          :is-mobile="isMobile"
          @update:visible="memberVisible = false"
          @add="addMembers"
          @remove="removeMember"
        />
      </div>
    `,
  }

  mountProPage({
    pageKey: PAGE_KEY,
    title: t.title,
    breadcrumb: true,
    pageComponent: SystemRolesPage,
  })
})()
