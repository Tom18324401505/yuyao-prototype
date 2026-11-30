;(function () {
  const ArcoVue = window.ArcoVue
  // 菜单授权 / 成员管理弹窗（门户与子应用角色页共用）
  const Tools = window.RoleAuthTools

  const t = {
    title: '角色分组与角色授权',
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
    authTip: '仅授权门户自身菜单，子应用菜单由各子应用管理。勾选页面只授予页面访问，勾选功能会自动带上所属页面；取消目录或页面会联动取消其下功能。',
    authDup: '不得重复授权',
    authSaved: '已保存菜单授权',
    // 成员管理弹窗
    memberAddOk: '已添加成员',
    memberRemoveOk: '已移除成员',
    // 有效权限
    sectionPreview: '有效权限预览',
    ruleOne: '仅合并有效组内启用角色的菜单权限，停用角色不参与合并。',
    ruleTwo: '全部角色组无效（停用或已到期）时仅失去门户管理功能，不影响已授权子应用的访问。',
    ruleThree: '一个组到期仅失效本组权限，不撤销其他有效组的权限。',
    colMenuName: '菜单名称',
    colMenuCode: '菜单编码',
    colModule: '统计模块',
    colSource: '来源角色（合并）',
    previewEmpty: '当前无生效的门户菜单权限',
    // 变更记录
    sectionRecords: '变更记录',
    colTime: '时间',
    colOperator: '操作人',
    colAction: '动作',
    colResult: '结果',
    resultOk: '成功',
    resultFail: '失败',
    // 抽屉
    groupEditTitle: '编辑角色组',
    groupCreateTitle: '新增角色组',
    groupCreateOk: '角色组已新增',
    roleEditTitle: '编辑角色',
    roleCreateTitle: '新增角色',
    roleCreateOk: '角色已新增',
    addRole: '新增角色',
    phRoleCode: '如 ROLE-PT-06',
    roleCodeDuplicated: '角色编码已存在',
    phName: '请输入角色组名称',
    phCode: '如 GRP-PT-01',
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
    // 脚注
    footnote: '注：数据为原型示意；不展示密钥、令牌等敏感凭据',
  }

  const VALIDITY_MAP = {
    permanent: { label: t.validityPermanent, color: 'arcoblue' },
    range: { label: t.validityRange, color: 'orange' },
  }

  // 门户自身菜单：目录「统一门户」+ 9 个页面，名称 / 编码 / 统计模块均取共享数据层字段
  const PORTAL_MENUS = PortalSystemStore.loadPortal().menus
  const MENU_META = {}
  PORTAL_MENUS.forEach((menu) => {
    MENU_META[menu.id] = menu
  })
  // 菜单授权树：目录 → 页面 → 功能（功能节点来自共享数据层的功能权限目录）
  const AUTH_TREE = PortalSystemStore.authTree(PORTAL_MENUS, 'portal')
  const ALL_PAGES = PORTAL_MENUS.filter((menu) => menu.type === 'entry').map((menu) => menu.id)
  // 按页面取其下功能权限 key，用于示例角色的功能授权
  const funcKeysOf = (pageIds) =>
    AUTH_TREE.reduce((out, dir) => out.concat(dir.children || []), [])
      .filter((page) => pageIds.indexOf(page.key) > -1)
      .reduce((out, page) => out.concat((page.children || []).map((func) => func.key)), [])

  // 门户自身角色组（页面内示意数据，不写入共享数据层；角色成员写入统一用户的门户角色）
  const MOCK_GROUPS = [
    {
      id: 'g-pt-01',
      name: '门户管理组',
      code: 'GRP-PT-01',
      validity: 'permanent',
      start: '',
      end: '',
      enabled: true,
      createdAt: '2026-03-12 09:20',
      remark: '门户管理员、授权管理员与组织管理员的默认角色组，覆盖门户自身的组织、用户、应用授权与角色授权管理。',
      roles: [
        {
          key: 'r-pt-01',
          name: '门户管理员',
          code: 'ROLE-PT-01',
          enabled: true,
          remark: '拥有门户全部页面权限，可维护门户配置与授权。',
          menuKeys: [
            'portal/home',
            'portal/organizations',
            'portal/users',
            'portal/app-auth',
            'portal/role-groups',
            'portal/catalog',
            'portal/sessions',
            'portal/operation-logs',
            'portal/statistics',
          ],
          funcKeys: funcKeysOf(ALL_PAGES),
        },
        {
          key: 'r-pt-02',
          name: '授权管理员',
          code: 'ROLE-PT-02',
          enabled: true,
          remark: '维护机构单位、统一用户、应用授权与角色分组。',
          menuKeys: ['portal/organizations', 'portal/users', 'portal/app-auth', 'portal/role-groups'],
          funcKeys: funcKeysOf(['portal/organizations', 'portal/users', 'portal/app-auth', 'portal/role-groups']),
        },
        {
          key: 'r-pt-03',
          name: '组织管理员',
          code: 'ROLE-PT-03',
          enabled: true,
          remark: '维护机构单位与统一用户。',
          menuKeys: ['portal/organizations', 'portal/users'],
          funcKeys: funcKeysOf(['portal/organizations', 'portal/users']),
        },
        {
          key: 'r-pt-05',
          name: '审计员',
          code: 'ROLE-PT-05',
          enabled: false,
          remark: '审计登录会话与操作记录。',
          menuKeys: ['portal/sessions', 'portal/operation-logs'],
        },
      ],
      records: [
        { key: 'rec-pt-1', time: '2026-11-05 14:20', operator: '系统管理员-示意', action: '保存菜单授权（授权管理员）', result: '成功' },
        { key: 'rec-pt-2', time: '2026-10-28 10:05', operator: '系统管理员-示意', action: '停用审计员角色', result: '成功' },
        { key: 'rec-pt-3', time: '2026-10-20 16:42', operator: '安全管理员-示意', action: '编辑角色组有效期', result: '成功' },
      ],
    },
    {
      id: 'g-pt-02',
      name: '统计查看组',
      code: 'GRP-PT-02',
      validity: 'range',
      start: '2026-01-01',
      end: '2026-12-31',
      enabled: true,
      createdAt: '2026-01-05 11:08',
      remark: '只读查看门户操作记录与监测统计，按年度授权，到期前需重新评估。',
      roles: [
        {
          key: 'r-pt-04',
          name: '统计查看者',
          code: 'ROLE-PT-04',
          enabled: true,
          remark: '查看门户操作记录与监测统计概览。',
          menuKeys: ['portal/operation-logs', 'portal/statistics'],
        },
      ],
      records: [
        { key: 'rec-pt-4', time: '2026-11-02 09:36', operator: '系统管理员-示意', action: '编辑角色组有效期（2026-01-01 至 2026-12-31）', result: '成功' },
      ],
    },
  ]

  function nowString() {
    const d = new Date()
    const p = (n) => String(n).padStart(2, '0')
    return (
      d.getFullYear() +
      '-' +
      p(d.getMonth() + 1) +
      '-' +
      p(d.getDate()) +
      ' ' +
      p(d.getHours()) +
      ':' +
      p(d.getMinutes())
    )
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

  const PortalRoleGroupsPage = {
    name: 'PortalRoleGroupsPage',
    components: {
      RoleAuthModal: Tools.RoleAuthModal,
      RoleMemberModal: Tools.RoleMemberModal,
    },
    data() {
      return {
        t,
        validityMap: VALIDITY_MAP,
        keyword: '',
        statusFilter: '',
        loading: false,
        groups: [],
        // 门户全量用户：角色成员与用户数按其门户角色统计
        users: [],
        selectedId: '',
        // 菜单授权弹窗：目录默认展开，已勾选功能的页面一并展开
        expandedKeys: ['portal'],
        authVisible: false,
        authRoleKey: '',
        checkedKeys: [],
        memberVisible: false,
        memberRoleKey: '',
        groupModalVisible: false,
        groupDrawerMode: 'edit',
        groupSaving: false,
        groupEditor: { id: '', name: '', code: '', validity: 'permanent', start: '', end: '', remark: '' },
        roleModalVisible: false,
        roleSaving: false,
        // create：在当前角色组内新增角色；edit：编辑已有角色
        roleMode: 'edit',
        roleEditor: { key: '', name: '', code: '', enabled: true, remark: '' },
        isMobile: typeof window !== 'undefined' ? window.innerWidth <= 768 : false,
      }
    },
    computed: {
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
      // 菜单授权弹窗的当前角色
      authRole() {
        return this.roles.find((r) => r.key === this.authRoleKey) || null
      },
      authTreeData() {
        return AUTH_TREE
      },
      // 统计模块编码 → 名称，用于授权树页面节点的模块标签
      moduleNames() {
        const map = {}
        PortalSystemStore.loadPortal().modules.forEach((module) => {
          map[module.code] = module.name
        })
        return map
      },
      // 成员管理弹窗的当前角色
      memberRole() {
        return this.roles.find((r) => r.key === this.memberRoleKey) || null
      },
      // 角色成员：门户角色含本角色的统一用户（门户角色按名称关联）
      members() {
        return this.usersWithRole(this.memberRole).map((user) => this.memberRow(user))
      },
      // 可添加成员：尚未持有本角色的统一用户
      memberCandidates() {
        return this.users.filter((user) => !this.hasRole(user, this.memberRole)).map((user) => this.memberRow(user))
      },
      previewMenus() {
        const map = {}
        this.groups.forEach((g) => {
          if (!this.isGroupEffective(g)) return
          g.roles
            .filter((r) => r.enabled)
            .forEach((r) => {
              r.menuKeys.forEach((key) => {
                const meta = MENU_META[key]
                if (!meta) return
                if (!map[key]) {
                  map[key] = {
                    key,
                    code: meta.code,
                    name: meta.name,
                    moduleCode: meta.moduleCode,
                    sources: [],
                  }
                }
                map[key].sources.push(g.name + ' / ' + r.name)
              })
            })
        })
        return Object.keys(map).map((key) => map[key])
      },
      validityRangeText() {
        const g = this.selectedGroup
        if (!g) return '-'
        if (g.validity === 'permanent') return '永久有效'
        return (g.start || '未设置') + ' 至 ' + (g.end || '未设置')
      },
      roleColumns() {
        return [
          { title: t.colRoleName, dataIndex: 'name', width: 110 },
          { title: t.colRoleCode, dataIndex: 'code', width: 120 },
          { title: t.colStatus, slotName: 'status', width: 80 },
          { title: t.colUserCount, slotName: 'userCount', width: 80 },
          { title: t.colMenuCount, slotName: 'menuCount', width: 110 },
          { title: t.colOps, slotName: 'op', width: 240 },
        ]
      },
      previewColumns() {
        return [
          { title: t.colMenuName, dataIndex: 'name', width: 130 },
          { title: t.colMenuCode, dataIndex: 'code', width: 250 },
          { title: t.colModule, dataIndex: 'moduleText', width: 140 },
          { title: t.colSource, dataIndex: 'sourceText' },
        ]
      },
      previewRows() {
        const modules = PortalSystemStore.loadPortal().modules
        return this.previewMenus.map((item) => {
          const module = item.moduleCode ? PortalSystemStore.findModule(modules, item.moduleCode) : null
          return {
            ...item,
            moduleText: module ? module.name : '—',
            sourceText: item.sources.join('、'),
          }
        })
      },
      recordColumns() {
        return [
          { title: t.colTime, dataIndex: 'time', width: 170 },
          { title: t.colOperator, dataIndex: 'operator', width: 160 },
          { title: t.colAction, dataIndex: 'action' },
          { title: t.colResult, slotName: 'result', width: 100 },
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
          this.groups = JSON.parse(JSON.stringify(MOCK_GROUPS))
          this.users = PortalSystemStore.loadUsers()
          const exists = this.groups.find((g) => g.id === this.selectedId)
          const current = exists || this.groups[0]
          this.selectedId = current ? current.id : ''
          this.loading = false
        }, 180)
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
      pushRecord(action, result) {
        const group = this.selectedGroup
        if (!group) return
        group.records.unshift({
          key: 'rec-' + Date.now(),
          time: nowString(),
          operator: '系统管理员-示意',
          action,
          result: result || t.resultOk,
        })
      },
      onRefresh() {
        this.fetchList()
        ArcoVue.Message.success(t.refreshOk)
      },
      openCreateGroup() {
        this.groupDrawerMode = 'create'
        this.groupEditor = {
          id: '',
          name: '',
          code: '',
          validity: 'permanent',
          start: '',
          end: '',
          remark: '',
        }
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
              const id = 'g-' + Date.now()
              this.groups.unshift({
                id,
                name: String(ed.name || '').trim(),
                code: String(ed.code || '').trim(),
                validity: ed.validity,
                start: ed.validity === 'range' ? ed.start : '',
                end: ed.validity === 'range' ? ed.end : '',
                enabled: true,
                createdAt: nowString(),
                remark: ed.remark,
                roles: [],
                records: [],
              })
              this.selectedId = id
              this.groupSaving = false
              this.groupModalVisible = false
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
              '编辑角色组有效期（' +
                (ed.validity === 'permanent' ? '永久' : ed.start + ' 至 ' + ed.end) +
                '）',
              t.resultOk
            )
            this.groupSaving = false
            this.groupModalVisible = false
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
            this.pushRecord(next ? '启用角色组' : '停用角色组', t.resultOk)
            ArcoVue.Message.success(next ? t.enableOk : t.disableOk)
          },
        })
      },
      openRoleEditor(record) {
        this.roleMode = 'edit'
        this.roleEditor = {
          key: record.key,
          name: record.name,
          code: record.code,
          enabled: record.enabled,
          remark: record.remark || '',
        }
        this.roleModalVisible = true
        this.$nextTick(() => {
          const formRef = this.$refs.roleFormRef
          if (formRef && typeof formRef.clearValidate === 'function') formRef.clearValidate()
        })
      },
      openCreateRole() {
        if (!this.selectedGroup) return
        this.roleMode = 'create'
        this.roleEditor = { key: '', name: '', code: '', enabled: true, remark: '' }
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
      submitRoleEditor() {
        const formRef = this.$refs.roleFormRef
        const run = () => {
          const editor = this.roleEditor
          // 新增角色的编码在本次操作中填写，须在门户角色内唯一；编辑时编码不可改
          const code = String(editor.code || '').trim()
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
              group.roles.push({
                key: 'r-' + Date.now(),
                name: String(editor.name || '').trim(),
                code,
                enabled: editor.enabled,
                remark: editor.remark,
                menuKeys: [],
                funcKeys: [],
              })
              this.pushRecord('新增角色（' + code + '）', t.resultOk)
              this.roleSaving = false
              this.roleModalVisible = false
              ArcoVue.Message.success(t.roleCreateOk)
              return
            }
            const role = this.roles.find((r) => r.key === editor.key)
            if (!role) return
            role.name = String(editor.name || '').trim()
            role.enabled = editor.enabled
            role.remark = editor.remark
            this.pushRecord('编辑角色（' + role.code + '）', t.resultOk)
            this.roleSaving = false
            this.roleModalVisible = false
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
            this.pushRecord(
              (next ? '启用角色' : '停用角色') + '（' + record.name + '）',
              t.resultOk
            )
            ArcoVue.Message.success(next ? t.enableOk : t.disableOk)
          },
        })
      },
      // 成员相关：门户角色按名称记在统一用户的 roles 中，与「统一用户」页同源
      hasRole(user, role) {
        return !!role && (user.roles || []).indexOf(role.name) > -1
      },
      usersWithRole(role) {
        if (!role) return []
        return this.users.filter((user) => this.hasRole(user, role))
      },
      userCountOf(role) {
        return this.usersWithRole(role).length
      },
      memberRow(user) {
        return { id: user.id, account: user.account, name: user.name, org: PortalSystemStore.orgLabel(user.orgKey) }
      },
      openAuthModal(record) {
        this.authRoleKey = record.key
        // 目录默认展开；已勾选功能的页面一并展开，便于核对当前授权
        const expanded = PORTAL_MENUS.filter((menu) => menu.type === 'dir').map((menu) => menu.id)
        ;(record.funcKeys || []).forEach((key) => {
          const page = key.slice(0, key.lastIndexOf(':'))
          if (expanded.indexOf(page) === -1) expanded.push(page)
        })
        this.expandedKeys = expanded
        // 角色分别保存页面菜单与功能权限；目录勾选态由页面推导回显
        this.checkedKeys = Tools.completeDirKeys((record.menuKeys || []).concat(record.funcKeys || []), AUTH_TREE)
        this.authVisible = true
      },
      saveAuthModal() {
        const role = this.authRole
        if (!role) return
        const split = Tools.splitCheckedKeys(this.checkedKeys, AUTH_TREE)
        // 仅保存页面菜单与功能；菜单编码不得重复授权
        const codes = split.menuKeys.map((key) => (MENU_META[key] ? MENU_META[key].code : key))
        if (codes.some((code, idx) => codes.indexOf(code) !== idx)) {
          ArcoVue.Message.error(t.authDup)
          return
        }
        role.menuKeys = split.menuKeys
        role.funcKeys = split.funcKeys
        this.pushRecord('保存菜单授权（' + role.name + '）', t.resultOk)
        this.authVisible = false
        ArcoVue.Message.success(t.authSaved)
      },
      openMemberModal(record) {
        this.memberRoleKey = record.key
        this.memberVisible = true
      },
      // 添加 / 移除成员即时写入统一用户的门户角色
      saveUserRoles(update) {
        const users = PortalSystemStore.loadUsers()
        update(users)
        PortalSystemStore.saveUsers(users)
        this.users = PortalSystemStore.loadUsers()
      },
      addMembers(userIds) {
        const role = this.memberRole
        if (!role) return
        this.saveUserRoles((users) => {
          users.forEach((user) => {
            if (userIds.indexOf(user.id) === -1 || this.hasRole(user, role)) return
            user.roles = (user.roles || []).concat([role.name])
          })
        })
        const names = userIds.map((id) => ((this.users.find((user) => user.id === id) || {}).name) || id).join('、')
        this.pushRecord('添加成员（' + role.name + '：' + names + '）', t.resultOk)
        ArcoVue.Message.success(t.memberAddOk)
      },
      removeMember(member) {
        const role = this.memberRole
        if (!role) return
        this.saveUserRoles((users) => {
          const user = users.find((item) => item.id === member.id)
          if (user) user.roles = (user.roles || []).filter((name) => name !== role.name)
        })
        this.pushRecord('移除成员（' + role.name + '：' + member.name + '）', t.resultOk)
        ArcoVue.Message.success(t.memberRemoveOk)
      },
    },
    template: `
      <div class="list-master-detail-page rg-page">
        <div class="list-md-layout">
          <div class="list-md-master">
            <a-card class="general-card pro-page-card" :bordered="false">
              <div class="list-md-master-header">
                <div class="list-md-master-title-row">
                  <span class="list-md-master-title">{{ t.listTitle }}</span>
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
                      <a-tag size="small" :color="validityMap[item.validity].color">
                        {{ validityMap[item.validity].label }}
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
                        <a-tag size="small" :color="validityMap[selectedGroup.validity].color">
                          {{ validityMap[selectedGroup.validity].label }}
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
                      <div class="list-md-metric-value">{{ validityMap[selectedGroup.validity].label }}</div>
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
                        <div class="list-md-field-value">{{ validityMap[selectedGroup.validity].label }}</div>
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
                    <div class="pro-toolbar rg-roles-toolbar">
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
                        row-key="key"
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
                          <span>{{ userCountOf(record) }}</span>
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

                  <div class="list-md-footnote">{{ t.footnote }}</div>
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
          :members="members"
          :candidates="memberCandidates"
          :is-mobile="isMobile"
          @update:visible="memberVisible = false"
          @add="addMembers"
          @remove="removeMember"
        />
      </div>
    `,
  }

  mountProPage({
    pageKey: 'portal/role-groups',
    title: t.title,
    breadcrumb: true,
    pageComponent: PortalRoleGroupsPage,
  })
})()
