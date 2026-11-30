;(function () {
  const ArcoVue = window.ArcoVue

  const t = {
    title: '空间关系',
    treeTitle: '空间结构树',
    treeSearchPh: '搜索对象名称',
    treeAll: '全部对象',
    search: '查询',
    reset: '重置',
    selectDefault: '请选择',
    all: '全部',
    // 筛选区
    colType: '对象类型',
    colStatus: '状态',
    colKeyword: '关键词',
    phKeyword: '请输入编码 / 名称',
    // 表格列
    colCode: '对象编码',
    colName: '对象名称',
    colParent: '上级对象',
    colVersion: '版本',
    colUpdated: '更新时间',
    colOperations: '操作',
    // 类型
    typeBasin: '流域',
    typeSubBasin: '子流域',
    typeRiver: '河流',
    typeReach: '河段',
    typeSection: '控制断面',
    // 状态
    statusEnabled: '启用',
    statusDisabled: '停用',
    // 通用
    view: '查看',
    edit: '编辑',
    remove: '删除',
    save: '保存',
    cancel: '取消',
    confirm: '确认',
    refresh: '刷新',
    refreshOk: '已刷新',
    density: '密度',
    densityDefault: '默认',
    densityMedium: '紧凑',
    densitySmall: '迷你',
    // 编辑
    createTitle: '新增对象',
    editTitle: '编辑对象',
    fieldCode: '对象编码',
    fieldName: '对象名称',
    fieldType: '对象类型',
    fieldParent: '上级对象',
    fieldStatus: '状态',
    phCode: '请输入对象编码',
    phName: '请输入对象名称',
    phParent: '不选则为顶级对象',
    emptyCode: '请输入对象编码',
    emptyName: '请输入对象名称',
    emptyType: '请选择对象类型',
    createOk: '新增成功',
    updateOk: '保存成功',
    validateFail: '请完善必填项后再提交',
    // 详情
    detailTitle: '对象详情',
    detailOverview: '基本信息',
    detailRelation: '空间关系',
    detailWater: '控制断面水位界线',
    childCode: '编码',
    childName: '名称',
    childType: '类型',
    childStatus: '状态',
    childEmpty: '暂无子级对象',
    waterWarning: '警戒水位',
    waterEnsure: '保证水位',
    waterDesign: '设计水位',
    waterCheck: '校核水位',
    waterUnit: 'm',
    waterNote: '字段归属 / 时段 / 来源待 V-01 核对',
    // 启停 / 删除
    enable: '启用',
    disable: '停用',
    deleteOk: '删除成功',
    enableOk: '已启用',
    disableOk: '已停用',
    deleteConfirm: '确认删除该对象？删除后不可恢复。',
    disableConfirm: '确认停用该对象？',
    impactTitle: '引用影响',
    impactPrefix: '该对象被 ',
    impactSuffix: ' 个工程档案引用，操作后相关档案将无法再引用该对象。',
    // 脚注
    tableNote: '注：数据为原型示意；01—04 原始字段待 V-01 回填',
  }

  const TYPE_META = {
    basin: { label: t.typeBasin, color: 'arcoblue', icon: 'icon-layer-group' },
    subBasin: { label: t.typeSubBasin, color: 'purple', icon: 'icon-folder' },
    river: { label: t.typeRiver, color: 'cyan', icon: 'icon-location' },
    reach: { label: t.typeReach, color: 'blue', icon: 'icon-tag' },
    section: { label: t.typeSection, color: 'gold', icon: 'icon-check-circle' },
  }

  /** 层级约束：流域 → 子流域 → 河流 → 河段 → 控制断面；流域为顶级，断面为末端 */
  const PARENT_TYPE = {
    basin: null,
    subBasin: 'basin',
    river: 'subBasin',
    reach: 'river',
    section: 'reach',
  }

  const SPATIAL_OBJECTS = [
    { key: 'basin-yao', code: 'YA-00', name: '姚江流域', type: 'basin', parentKey: '', enabled: true, version: 'v1.2', updatedAt: '2026-10-18 09:20:00', referencedCount: 3 },
    { key: 'sub-sm', code: 'SM-01', name: '四明山北部子流域', type: 'subBasin', parentKey: 'basin-yao', enabled: true, version: 'v1.1', updatedAt: '2026-10-20 14:10:00', referencedCount: 2 },
    { key: 'sub-sy', code: 'SY-01', name: '上虞余姚过渡子流域', type: 'subBasin', parentKey: 'basin-yao', enabled: false, version: 'v1.0', updatedAt: '2026-09-30 11:00:00', referencedCount: 0 },
    { key: 'river-yj', code: 'YJ-00', name: '姚江干流', type: 'river', parentKey: 'sub-sm', enabled: true, version: 'v1.3', updatedAt: '2026-11-02 08:45:00', referencedCount: 5 },
    { key: 'river-ly', code: 'LY-00', name: '梁辉溪', type: 'river', parentKey: 'sub-sm', enabled: false, version: 'v0.9', updatedAt: '2026-09-12 16:30:00', referencedCount: 0 },
    { key: 'river-cj', code: 'CJ-00', name: '慈江', type: 'river', parentKey: 'sub-sy', enabled: true, version: 'v0.8', updatedAt: '2026-09-28 10:20:00', referencedCount: 1 },
    { key: 'reach-yj-up', code: 'YJ-UP', name: '姚江干流上游河段', type: 'reach', parentKey: 'river-yj', enabled: true, version: 'v1.0', updatedAt: '2026-10-22 13:40:00', referencedCount: 2 },
    { key: 'reach-yj-mid', code: 'YJ-MID', name: '姚江干流中游河段', type: 'reach', parentKey: 'river-yj', enabled: true, version: 'v1.0', updatedAt: '2026-10-22 13:45:00', referencedCount: 1 },
    { key: 'reach-yj-dn', code: 'YJ-DN', name: '姚江干流下游河段', type: 'reach', parentKey: 'river-yj', enabled: false, version: 'v0.7', updatedAt: '2026-09-18 15:00:00', referencedCount: 0 },
    { key: 'reach-ly-up', code: 'LY-UP', name: '梁辉溪上游河段', type: 'reach', parentKey: 'river-ly', enabled: true, version: 'v0.9', updatedAt: '2026-09-15 09:10:00', referencedCount: 0 },
    { key: 'reach-cj-01', code: 'CJ-01', name: '慈江河段', type: 'reach', parentKey: 'river-cj', enabled: true, version: 'v0.8', updatedAt: '2026-09-26 17:25:00', referencedCount: 1 },
    {
      key: 'sec-yj-up', code: 'DM-YJ-UP', name: '姚江上游控制断面', type: 'section', parentKey: 'reach-yj-up', enabled: true, version: 'v2.1', updatedAt: '2026-11-05 11:35:00', referencedCount: 3,
      water: { warn: 4.2, ensure: 5.0, design: 5.6, check: 6.2 },
    },
    {
      key: 'sec-yj-mid', code: 'DM-YJ-MID', name: '姚江中游控制断面', type: 'section', parentKey: 'reach-yj-mid', enabled: true, version: 'v2.0', updatedAt: '2026-11-05 11:50:00', referencedCount: 1,
      water: { warn: 3.8, ensure: 4.6, design: 5.2, check: 5.8 },
    },
    {
      key: 'sec-cj', code: 'DM-CJ-01', name: '慈江控制断面', type: 'section', parentKey: 'reach-cj-01', enabled: false, version: 'v1.6', updatedAt: '2026-10-08 08:30:00', referencedCount: 0,
      water: { warn: 3.5, ensure: 4.2, design: 4.8, check: 5.4 },
    },
  ]

  function clone(obj) {
    return JSON.parse(JSON.stringify(obj))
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

  function nowText() {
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
      p(d.getMinutes()) +
      ':' +
      p(d.getSeconds())
    )
  }

  function emptyEditor() {
    return {
      key: '',
      code: '',
      name: '',
      type: undefined,
      parentKey: '',
      enabled: true,
      water: { warn: null, ensure: null, design: null, check: null },
    }
  }

  function createDefaultColumns() {
    return [
      { title: t.colCode, dataIndex: 'code', minWidth: 120 },
      { title: t.colName, dataIndex: 'name', minWidth: 160, slotName: 'name' },
      { title: t.colType, dataIndex: 'type', width: 110, slotName: 'type' },
      { title: t.colParent, dataIndex: 'parentName', width: 150 },
      { title: t.colStatus, dataIndex: 'enabled', width: 90, slotName: 'status' },
      { title: t.colVersion, dataIndex: 'version', width: 90 },
      { title: t.colUpdated, dataIndex: 'updatedAt', width: 170, slotName: 'updatedAt' },
      { title: t.colOperations, dataIndex: 'operations', width: 200, fixed: 'right', slotName: 'operations' },
    ]
  }

  const SpatialArchivesPage = {
    name: 'SpatialArchivesPage',
    data() {
      const allObjects = SPATIAL_OBJECTS.map(clone)
      return {
        t,
        objects: allObjects,
        treeKeyword: '',
        selectedKeys: ['__all__'],
        expandedKeys: ['__all__', ...allObjects.filter((o) => allObjects.some((c) => c.parentKey === o.key)).map((o) => o.key)],
        activeObjectKey: '__all__',
        form: { type: '', status: '', keyword: '' },
        isMobile: typeof window !== 'undefined' ? window.innerWidth <= 768 : false,
        data: [],
        loading: false,
        pagination: { current: 1, pageSize: 10, total: 0 },
        allColumns: createDefaultColumns().map((col) => ({ ...col })),
        childColumns: [
          { title: t.childCode, dataIndex: 'code', width: 120 },
          { title: t.childName, dataIndex: 'name', minWidth: 140 },
          { title: t.childType, dataIndex: 'type', width: 90, slotName: 'childType' },
          { title: t.childStatus, dataIndex: 'enabled', width: 80, slotName: 'childStatus' },
        ],
        tableHostWidth: 0,
        tableSize: window.ArcoProTablePrefs ? ArcoProTablePrefs.getDensity('medium') : 'medium',
        drawerVisible: false,
        detail: null,
        editorVisible: false,
        editorMode: 'create',
        editor: emptyEditor(),
        saving: false,
        editorRules: {
          code: [{ required: true, message: t.emptyCode }],
          name: [{ required: true, message: t.emptyName }],
          type: [{ required: true, message: t.emptyType }],
        },
      }
    },
    computed: {
      typeOptions() {
        return [
          { label: t.all, value: '' },
          { label: t.typeBasin, value: 'basin' },
          { label: t.typeSubBasin, value: 'subBasin' },
          { label: t.typeRiver, value: 'river' },
          { label: t.typeReach, value: 'reach' },
          { label: t.typeSection, value: 'section' },
        ]
      },
      statusOptions() {
        return [
          { label: t.all, value: '' },
          { label: t.statusEnabled, value: 'enabled' },
          { label: t.statusDisabled, value: 'disabled' },
        ]
      },
      parentOptions() {
        const parentType = PARENT_TYPE[this.editor.type]
        if (!parentType) return []
        const exclude = new Set()
        if (this.editorMode === 'edit' && this.editor.key) {
          exclude.add(this.editor.key)
          this.collectDescendantKeys(this.editor.key, exclude)
        }
        return this.objects
          .filter((o) => o.type === parentType && !exclude.has(o.key))
          .map((o) => ({ value: o.key, label: o.code + ' ' + o.name }))
      },
      hasParentType() {
        return !!PARENT_TYPE[this.editor.type]
      },
      parentPlaceholder() {
        if (!this.editor.type) return t.phParent
        const parentType = PARENT_TYPE[this.editor.type]
        if (!parentType) return t.parentTopTip
        return t.parentPlaceholderPrefix + TYPE_META[parentType].label
      },
      waterFields() {
        return [
          { key: 'warn', label: t.waterWarning },
          { key: 'ensure', label: t.waterEnsure },
          { key: 'design', label: t.waterDesign },
          { key: 'check', label: t.waterCheck },
        ]
      },
      editorAncestry() {
        return this.buildAncestry(this.editor.parentKey)
      },
      detailAncestry() {
        return this.buildAncestry(this.detail && this.detail.parentKey)
      },
      treeData() {
        const tree = this.buildTree(this.objects)
        const kw = String(this.treeKeyword || '').trim().toLowerCase()
        if (kw) return this.filterKeyword(tree, kw)
        return [
          {
            key: '__all__',
            title: t.treeAll,
            type: 'all',
            iconName: 'icon-list',
            count: this.objects.length,
            children: tree,
          },
        ]
      },
      tableLayout() {
        const prefs = window.ArcoProTablePrefs
        if (prefs && prefs.layoutTableColumns) {
          const preferred = {}
          createDefaultColumns().forEach((col) => {
            const w = Number(col.width != null ? col.width : col.minWidth)
            preferred[col.dataIndex] = Number.isFinite(w) && w > 0 ? w : 120
          })
          return prefs.layoutTableColumns(this.allColumns, {
            selectionWidth: 0,
            containerWidth: this.tableHostWidth,
            preferredWidths: preferred,
          })
        }
        return { columns: this.allColumns, scroll: { x: 1060 } }
      },
      columns() {
        return this.tableLayout.columns
      },
      tableScroll() {
        return this.tableLayout.scroll
      },
      opsBtnSize() {
        const prefs = window.ArcoProTablePrefs
        return prefs && prefs.opsButtonSize ? prefs.opsButtonSize(this.tableSize) : 'small'
      },
      densityOptions() {
        return [
          { label: t.densityDefault, value: 'medium' },
          { label: t.densityMedium, value: 'small' },
          { label: t.densitySmall, value: 'mini' },
        ]
      },
      detailChildren() {
        if (!this.detail) return []
        return this.objects
          .filter((o) => o.parentKey === this.detail.key)
          .map((o) => ({
            key: o.key,
            code: o.code,
            name: o.name,
            typeLabel: TYPE_META[o.type].label,
            typeColor: TYPE_META[o.type].color,
            enabled: o.enabled,
          }))
      },
      detailWater() {
        if (!this.detail || this.detail.type !== 'section') return null
        const w = this.detail.water || {}
        return [
          { label: t.waterWarning, value: w.warn },
          { label: t.waterEnsure, value: w.ensure },
          { label: t.waterDesign, value: w.design },
          { label: t.waterCheck, value: w.check },
        ]
      },
      editorWidth() {
        return this.isMobile ? 'calc(100vw - 32px)' : 520
      },
      drawerWidth() {
        return this.isMobile ? '100%' : 640
      },
    },
    mounted() {
      this._measureTableHost =
        window.ArcoProTablePrefs && ArcoProTablePrefs.createTableHostMeasurer
          ? ArcoProTablePrefs.createTableHostMeasurer(this)
          : () => {}
      this._onResize = () => {
        this.isMobile = window.innerWidth <= 768
        this._measureTableHost()
      }
      window.addEventListener('resize', this._onResize)
      this.$nextTick(() => this._measureTableHost())
      this.fetchData(1, this.pagination.pageSize)
    },
    beforeUnmount() {
      if (this._onResize) window.removeEventListener('resize', this._onResize)
      if (this._measureTableHost && this._measureTableHost.disconnect) {
        this._measureTableHost.disconnect()
      }
    },
    methods: {
      emptyEditor,
      typeMeta(type) {
        return TYPE_META[type] || { label: type, color: 'gray', icon: 'icon-file' }
      },
      findObject(key) {
        return this.objects.find((o) => o.key === key) || null
      },
      parentLabel(record) {
        const p = this.findObject(record.parentKey)
        return p ? p.code + ' ' + p.name : '—'
      },
      buildTree(list) {
        const roots = list.filter((o) => !o.parentKey || !list.some((p) => p.key === o.parentKey))
        const walk = (node) => {
          const kids = list.filter((o) => o.parentKey === node.key)
          return {
            key: node.key,
            title: node.name,
            type: node.type,
            iconName: TYPE_META[node.type].icon,
            count: kids.length,
            children: kids.map(walk),
          }
        }
        return roots.map(walk)
      },
      filterKeyword(nodes, kw) {
        const walk = (list) =>
          list.reduce((out, node) => {
            const children = node.children ? walk(node.children) : []
            const hit = String(node.title || '').toLowerCase().includes(kw)
            if (hit || children.length) {
              out.push({ ...node, children: children.length ? children : node.children || [] })
            }
            return out
          }, [])
        return walk(nodes)
      },
      isDescendant(key, ancestorKey) {
        let cur = this.findObject(key)
        while (cur) {
          if (cur.key === ancestorKey) return true
          cur = cur.parentKey ? this.findObject(cur.parentKey) : null
        }
        return false
      },
      collectDescendantKeys(key, set) {
        this.objects.forEach((o) => {
          if (o.parentKey === key) {
            set.add(o.key)
            this.collectDescendantKeys(o.key, set)
          }
        })
      },
      onTreeSelect(keys) {
        if (!keys || !keys.length) return
        const key = keys[0]
        this.selectedKeys = [key]
        this.activeObjectKey = key
        this.fetchData(1, this.pagination.pageSize)
      },
      filteredObjects() {
        let list = this.objects.slice()
        if (this.activeObjectKey && this.activeObjectKey !== '__all__') {
          list = list.filter((o) => o.key === this.activeObjectKey || this.isDescendant(o.key, this.activeObjectKey))
        }
        if (this.form.type) list = list.filter((o) => o.type === this.form.type)
        if (this.form.status === 'enabled') list = list.filter((o) => o.enabled)
        else if (this.form.status === 'disabled') list = list.filter((o) => !o.enabled)
        const kw = String(this.form.keyword || '').trim().toLowerCase()
        if (kw) {
          list = list.filter(
            (o) => o.code.toLowerCase().includes(kw) || o.name.toLowerCase().includes(kw)
          )
        }
        return list
      },
      fetchData(page, pageSize) {
        this.loading = true
        setTimeout(() => {
          const filtered = this.filteredObjects()
          const total = filtered.length
          const start = (page - 1) * pageSize
          const list = filtered.slice(start, start + pageSize).map((r) => ({ ...r, parentName: this.parentLabel(r) }))
          this.data = list
          this.pagination = { current: page, pageSize, total }
          this.loading = false
        }, 200)
      },
      onSearch() {
        this.fetchData(1, this.pagination.pageSize)
      },
      onReset() {
        this.form = { type: '', status: '', keyword: '' }
        this.fetchData(1, this.pagination.pageSize)
      },
      onPageChange(page) {
        this.fetchData(page, this.pagination.pageSize)
      },
      onPageSizeChange(pageSize) {
        this.fetchData(1, pageSize)
      },
      onRefreshTable() {
        this.fetchData(this.pagination.current, this.pagination.pageSize)
        ArcoVue.Message.success(t.refreshOk)
      },
      onDensityChange(size) {
        this.tableSize = size
        if (window.ArcoProTablePrefs) ArcoProTablePrefs.setDensity(size)
      },
      onRowClick(record) {
        const now = Date.now()
        if (this._lastRowKey === record.key && now - this._lastRowTime < 350) {
          this._lastRowKey = null
          this.openDetail(record)
        } else {
          this._lastRowKey = record.key
          this._lastRowTime = now
        }
      },
      openCreate() {
        this.editorMode = 'create'
        this.editor = emptyEditor()
        this.editorVisible = true
        this.$nextTick(() => {
          const ref = this.$refs.editorFormRef
          if (ref && typeof ref.clearValidate === 'function') ref.clearValidate()
        })
      },
      buildAncestry(parentKey) {
        const chain = []
        let cur = parentKey ? this.findObject(parentKey) : null
        let guard = 0
        while (cur && guard < 10) {
          chain.unshift(TYPE_META[cur.type].label + '：' + cur.name)
          cur = cur.parentKey ? this.findObject(cur.parentKey) : null
          guard++
        }
        return chain
      },
      // 切换类型时清理不符合层级要求的上级，避免残留非法父子关系
      onEditorTypeChange() {
        const expected = PARENT_TYPE[this.editor.type]
        if (!expected) {
          this.editor.parentKey = ''
          return
        }
        const parent = this.editor.parentKey ? this.findObject(this.editor.parentKey) : null
        if (parent && parent.type !== expected) this.editor.parentKey = ''
      },
      numOrNull(value) {
        if (value === null || value === undefined || value === '') return null
        const num = Number(value)
        return isNaN(num) ? null : num
      },
      openEdit(record) {
        const full = this.findObject(record.key) || record
        this.editorMode = 'edit'
        this.editor = {
          key: full.key,
          code: full.code,
          name: full.name,
          type: full.type,
          parentKey: full.parentKey || '',
          enabled: full.enabled,
          water: {
            warn: null,
            ensure: null,
            design: null,
            check: null,
            ...(full.water || {}),
          },
        }
        this.editorVisible = true
        this.$nextTick(() => {
          const ref = this.$refs.editorFormRef
          if (ref && typeof ref.clearValidate === 'function') ref.clearValidate()
        })
      },
      closeEditor() {
        this.editorVisible = false
      },
      openDetail(record) {
        const full = this.findObject(record.key) || record
        this.detail = { ...full, parentName: this.parentLabel(full) }
        this.drawerVisible = true
      },
      closeDrawer() {
        this.drawerVisible = false
      },
      onSave() {
        const ref = this.$refs.editorFormRef
        const runSave = () => {
          this.saving = true
          setTimeout(() => {
            const parentKey = PARENT_TYPE[this.editor.type] ? this.editor.parentKey || '' : ''
            const water =
              this.editor.type === 'section'
                ? {
                    warn: this.numOrNull(this.editor.water.warn),
                    ensure: this.numOrNull(this.editor.water.ensure),
                    design: this.numOrNull(this.editor.water.design),
                    check: this.numOrNull(this.editor.water.check),
                  }
                : undefined
            if (this.editorMode === 'create') {
              this.objects.push({
                key: 'obj-' + Date.now(),
                code: this.editor.code,
                name: this.editor.name,
                type: this.editor.type,
                parentKey,
                enabled: !!this.editor.enabled,
                version: 'v0.1',
                updatedAt: nowText(),
                referencedCount: 0,
                ...(water ? { water } : {}),
              })
              ArcoVue.Message.success(t.createOk)
            } else {
              const obj = this.findObject(this.editor.key)
              if (obj) {
                obj.code = this.editor.code
                obj.name = this.editor.name
                obj.type = this.editor.type
                obj.parentKey = parentKey
                obj.enabled = !!this.editor.enabled
                obj.updatedAt = nowText()
                if (water) obj.water = water
                else delete obj.water
                if (this.detail && this.detail.key === obj.key) {
                  this.detail = { ...obj, parentName: this.parentLabel(obj) }
                }
              }
              ArcoVue.Message.success(t.updateOk)
            }
            this.saving = false
            this.editorVisible = false
            this.fetchData(1, this.pagination.pageSize)
          }, 180)
        }
        // 层级约束：上级类型必须匹配，河道链路不可跨级或反向
        const validateLayer = () => {
          const type = this.editor.type
          if (!type) return true
          const expectedParent = PARENT_TYPE[type]
          if (expectedParent) {
            const parentKey = this.editor.parentKey || ''
            if (!parentKey) {
              ArcoVue.Message.warning(t.parentRequired)
              return false
            }
            const parent = this.findObject(parentKey)
            if (!parent || parent.type !== expectedParent) {
              ArcoVue.Message.error(t.parentTypeInvalid)
              return false
            }
          }
          // 控制断面水位：允许留空，填写时须为非负数字
          if (type === 'section' && this.editor.water) {
            const invalid = ['warn', 'ensure', 'design', 'check'].some((k) => {
              const v = this.editor.water[k]
              if (v === null || v === undefined || v === '') return false
              return isNaN(Number(v)) || Number(v) < 0
            })
            if (invalid) {
              ArcoVue.Message.error(t.waterInvalid)
              return false
            }
          }
          return true
        }
        if (!ref || typeof ref.validate !== 'function') {
          const e = this.editor
          if (!String(e.code || '').trim()) {
            ArcoVue.Message.warning(t.emptyCode)
            return
          }
          if (!String(e.name || '').trim()) {
            ArcoVue.Message.warning(t.emptyName)
            return
          }
          if (!e.type) {
            ArcoVue.Message.warning(t.emptyType)
            return
          }
          if (!validateLayer()) return
          runSave()
          return
        }
        ref.validate((errors) => {
          if (errors) {
            ArcoVue.Message.error(t.validateFail)
            return
          }
          if (!validateLayer()) return
          runSave()
        })
      },
      // 停用被引用对象前，提示引用影响
      onStatusToggle(record) {
        if (record.enabled && record.referencedCount > 0) {
          openConfirm({
            title: t.disable + '确认',
            content: t.impactPrefix + record.referencedCount + t.impactSuffix,
            okText: t.disable,
            cancelText: t.cancel,
            okButtonProps: { status: 'warning' },
            onOk: () => this.applyToggle(record),
          })
        } else {
          this.applyToggle(record)
        }
      },
      applyToggle(record) {
        const obj = this.findObject(record.key)
        if (!obj) return
        obj.enabled = !obj.enabled
        this.data = this.data.map((r) => (r.key === obj.key ? { ...r, enabled: obj.enabled } : r))
        if (this.detail && this.detail.key === obj.key) this.detail = { ...this.detail, enabled: obj.enabled }
        ArcoVue.Message.success(obj.enabled ? t.enableOk : t.disableOk)
      },
      onDelete(record) {
        const isReferenced = record.referencedCount > 0
        openConfirm({
          title: t.remove + '确认',
          content: isReferenced ? t.impactPrefix + record.referencedCount + t.impactSuffix : t.deleteConfirm,
          okText: t.remove,
          cancelText: t.cancel,
          okButtonProps: { status: 'danger' },
          onOk: () => {
            this.objects = this.objects.filter((o) => o.key !== record.key)
            if (this.detail && this.detail.key === record.key) this.drawerVisible = false
            ArcoVue.Message.success(t.deleteOk)
            const page =
              this.data.length <= 1 && this.pagination.current > 1
                ? this.pagination.current - 1
                : this.pagination.current
            this.fetchData(page, this.pagination.pageSize)
          },
        })
      },
      waterValue(value) {
        return value != null ? value + ' ' + t.waterUnit : '—'
      },
    },
    template: `
      <div class="list-tree-table-page">
        <div class="list-split-layout">
          <div class="list-split-side">
            <a-card class="general-card pro-page-card" :bordered="false">
              <div class="list-tree-panel">
                <div class="list-tree-panel-header">
                  <span class="list-tree-panel-title">{{ t.treeTitle }}</span>
                </div>
                <a-input v-model="treeKeyword" class="list-tree-search" allow-clear :placeholder="t.treeSearchPh">
                  <template #prefix><icon-search /></template>
                </a-input>
                <div class="list-tree-body">
                  <a-tree
                    class="list-tree"
                    block-node
                    :data="treeData"
                    v-model:selected-keys="selectedKeys"
                    v-model:expanded-keys="expandedKeys"
                    @select="onTreeSelect"
                  >
                    <template #title="node">
                      <span class="spat-tree-node">
                        <component :is="node.iconName" :size="14" class="spat-tree-node-icon" :class="'spat-ico--' + node.type" />
                        <span class="spat-tree-node-label">{{ node.title }}</span>
                        <span v-if="node.count" class="spat-tree-node-count">{{ node.count }}</span>
                      </span>
                    </template>
                  </a-tree>
                </div>
              </div>
            </a-card>
          </div>

          <div class="list-split-main">
            <a-card class="general-card pro-page-card" :bordered="false">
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
                        <a-form-item field="type" :label="t.colType">
                          <a-select v-model="form.type" :options="typeOptions" :placeholder="t.selectDefault" />
                        </a-form-item>
                      </a-col>
                      <a-col :xs="24" :sm="isMobile ? 24 : 12" :md="8">
                        <a-form-item field="status" :label="t.colStatus">
                          <a-select v-model="form.status" :options="statusOptions" :placeholder="t.selectDefault" />
                        </a-form-item>
                      </a-col>
                      <a-col :xs="24" :sm="isMobile ? 24 : 12" :md="8">
                        <a-form-item field="keyword" :label="t.colKeyword">
                          <a-input v-model="form.keyword" :placeholder="t.phKeyword" allow-clear @press-enter="onSearch" />
                        </a-form-item>
                      </a-col>
                    </a-row>
                  </a-form>
                </a-col>
                <a-divider v-if="!isMobile" class="pro-search-divider" direction="vertical" />
                <a-col :flex="isMobile ? '100%' : 'none'" class="pro-search-actions is-collapsed" :class="{ 'is-mobile': isMobile }">
                  <a-button type="primary" @click="onSearch">
                    <template #icon><icon-search /></template>{{ t.search }}
                  </a-button>
                  <a-button @click="onReset">
                    <template #icon><icon-refresh /></template>{{ t.reset }}
                  </a-button>
                </a-col>
              </a-row>
            </a-card>

            <a-card class="general-card" :bordered="false">
              <div class="pro-toolbar">
                <a-space>
                  <a-button type="primary" @click="openCreate">
                    <template #icon><icon-plus /></template>{{ t.createTitle }}
                  </a-button>
                </a-space>
                <div class="pro-toolbar-right">
                  <div class="pro-toolbar-icons">
                    <a-tooltip :content="t.refresh">
                      <a-button class="pro-toolbar-icon-btn" @click="onRefreshTable">
                        <template #icon><icon-refresh /></template>
                      </a-button>
                    </a-tooltip>
                    <a-dropdown trigger="click" @select="onDensityChange">
                      <a-tooltip :content="t.density">
                        <a-button class="pro-toolbar-icon-btn">
                          <template #icon><icon-line-height /></template>
                        </a-button>
                      </a-tooltip>
                      <template #content>
                        <a-doption
                          v-for="opt in densityOptions"
                          :key="opt.value"
                          :value="opt.value"
                          :class="{ 'arco-dropdown-option-active': tableSize === opt.value }"
                        >{{ opt.label }}</a-doption>
                      </template>
                    </a-dropdown>
                  </div>
                </div>
              </div>
              <a-table
                row-key="key"
                :loading="loading"
                :columns="columns"
                :data="data"
                :size="tableSize"
                :pagination="false"
                :bordered="false"
                :scroll="tableScroll"
                @row-click="onRowClick"
              >
                <template #name="{ record }">
                  <span class="pro-table-name-link">{{ record.name }}</span>
                </template>
                <template #type="{ record }">
                  <a-tag :color="typeMeta(record.type).color">{{ typeMeta(record.type).label }}</a-tag>
                </template>
                <template #status="{ record }">
                  <a-tag :color="record.enabled ? 'green' : 'gray'">{{ record.enabled ? t.statusEnabled : t.statusDisabled }}</a-tag>
                </template>
                <template #updatedAt="{ record }">{{ record.updatedAt }}</template>
                <template #operations="{ record }">
                  <a-space class="pro-table-ops" :size="0">
                    <a-button type="text" :size="opsBtnSize" @click="openDetail(record)">{{ t.view }}</a-button>
                    <a-button type="text" :size="opsBtnSize" @click="openEdit(record)">{{ t.edit }}</a-button>
                    <a-button type="text" :size="opsBtnSize" @click="onStatusToggle(record)">
                      {{ record.enabled ? t.disable : t.enable }}
                    </a-button>
                    <a-button type="text" status="danger" :size="opsBtnSize" @click="onDelete(record)">{{ t.remove }}</a-button>
                  </a-space>
                </template>
              </a-table>
              <div class="pro-table-footer">
                <div class="pro-table-note">{{ t.tableNote }}</div>
                <a-pagination
                  v-model:current="pagination.current"
                  :total="pagination.total"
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
              :title="t.detailTitle"
              :width="drawerWidth"
              unmount-on-close
              @cancel="closeDrawer"
            >
              <div v-if="detail" class="pro-detail">
                <section class="pro-detail-section">
                  <h3 class="pro-detail-section-title">{{ t.detailOverview }}</h3>
                  <div class="pro-detail-grid">
                    <div class="pro-detail-field">
                      <div class="pro-detail-label">{{ t.colCode }}</div>
                      <div class="pro-detail-value">{{ detail.code }}</div>
                    </div>
                    <div class="pro-detail-field">
                      <div class="pro-detail-label">{{ t.colName }}</div>
                      <div class="pro-detail-value">{{ detail.name }}</div>
                    </div>
                    <div class="pro-detail-field">
                      <div class="pro-detail-label">{{ t.colType }}</div>
                      <div class="pro-detail-value">
                        <a-tag :color="typeMeta(detail.type).color">{{ typeMeta(detail.type).label }}</a-tag>
                      </div>
                    </div>
                    <div class="pro-detail-field">
                      <div class="pro-detail-label">{{ t.colParent }}</div>
                      <div class="pro-detail-value">{{ detail.parentName }}</div>
                    </div>
                    <div class="pro-detail-field">
                      <div class="pro-detail-label">{{ t.colStatus }}</div>
                      <div class="pro-detail-value">
                        <a-tag :color="detail.enabled ? 'green' : 'gray'">{{ detail.enabled ? t.statusEnabled : t.statusDisabled }}</a-tag>
                      </div>
                    </div>
                    <div class="pro-detail-field">
                      <div class="pro-detail-label">{{ t.colVersion }}</div>
                      <div class="pro-detail-value">{{ detail.version }}</div>
                    </div>
                    <div class="pro-detail-field pro-detail-field--full">
                      <div class="pro-detail-label">{{ t.colUpdated }}</div>
                      <div class="pro-detail-value">{{ detail.updatedAt }}</div>
                    </div>
                  </div>
                </section>

                <section v-if="detailAncestry.length" class="pro-detail-section">
                  <h3 class="pro-detail-section-title">{{ t.fieldAncestry }}</h3>
                  <div class="spat-ancestry">{{ detailAncestry.join(' / ') }}</div>
                </section>

                <section class="pro-detail-section">
                  <h3 class="pro-detail-section-title">{{ t.detailRelation }}</h3>
                  <a-table
                    v-if="detailChildren.length"
                    row-key="key"
                    :columns="childColumns"
                    :data="detailChildren"
                    :pagination="false"
                    :bordered="false"
                    size="mini"
                  >
                    <template #childType="{ record }">
                      <a-tag :color="record.typeColor">{{ record.typeLabel }}</a-tag>
                    </template>
                    <template #childStatus="{ record }">
                      <a-tag :color="record.enabled ? 'green' : 'gray'">{{ record.enabled ? t.statusEnabled : t.statusDisabled }}</a-tag>
                    </template>
                  </a-table>
                  <div v-else class="pro-detail-empty">{{ t.childEmpty }}</div>
                </section>

                <section v-if="detailWater" class="pro-detail-section">
                  <h3 class="pro-detail-section-title">{{ t.detailWater }}</h3>
                  <div class="pro-detail-grid">
                    <div v-for="item in detailWater" :key="item.label" class="pro-detail-field">
                      <div class="pro-detail-label">{{ item.label }}</div>
                      <div class="pro-detail-value pro-detail-value--strong">{{ waterValue(item.value) }}</div>
                    </div>
                  </div>
                  <div class="pro-detail-note">{{ t.waterNote }}</div>
                </section>
              </div>
              <template #footer>
                <a-button @click="closeDrawer">{{ t.cancel }}</a-button>
                <a-button type="primary" :disabled="!detail" @click="openEdit(detail)">{{ t.edit }}</a-button>
              </template>
            </a-drawer>

            <a-drawer
              v-if="editorVisible"
              :visible="true"
              :title="editorMode === 'create' ? t.createTitle : t.editTitle"
              :width="editorWidth"
              unmount-on-close
              @cancel="closeEditor"
            >
              <a-form ref="editorFormRef" :model="editor" :rules="editorRules" layout="vertical">
                <a-form-item :label="t.fieldCode" field="code" required asterisk-position="end">
                  <a-input v-model="editor.code" :placeholder="t.phCode" allow-clear />
                </a-form-item>
                <a-form-item :label="t.fieldName" field="name" required asterisk-position="end">
                  <a-input v-model="editor.name" :placeholder="t.phName" allow-clear />
                </a-form-item>
                <a-row :gutter="16">
                  <a-col :span="isMobile ? 24 : 12">
                    <a-form-item :label="t.fieldType" field="type" required asterisk-position="end">
                      <a-select v-model="editor.type" :options="typeOptions.filter((o) => o.value !== '')" :placeholder="t.selectDefault" @change="onEditorTypeChange" />
                    </a-form-item>
                  </a-col>
                  <a-col :span="isMobile ? 24 : 12">
                    <a-form-item :label="t.fieldStatus" field="enabled">
                      <a-switch v-model="editor.enabled" />
                    </a-form-item>
                  </a-col>
                </a-row>
                <a-form-item :label="t.fieldParent" field="parentKey">
                  <a-select
                    v-model="editor.parentKey"
                    :options="parentOptions"
                    :placeholder="parentPlaceholder"
                    :disabled="!hasParentType"
                    allow-clear
                    allow-search
                  />
                </a-form-item>
                <a-form-item v-if="editorAncestry.length" :label="t.fieldAncestry">
                  <span class="spat-ancestry">{{ editorAncestry.join(' / ') }}</span>
                </a-form-item>
                <template v-if="editor.type === 'section'">
                  <a-divider orientation="left">{{ t.waterSectionTitle }}</a-divider>
                  <a-row :gutter="16">
                    <a-col v-for="field in waterFields" :key="field.key" :span="isMobile ? 24 : 12">
                      <a-form-item :label="field.label">
                        <div class="spat-water-field">
                          <a-input-number
                            v-model="editor.water[field.key]"
                            :placeholder="t.waterPh"
                            :min="0"
                            :precision="2"
                            :step="0.1"
                            style="flex: 1"
                          />
                          <span class="spat-water-unit">{{ t.waterUnit }}</span>
                        </div>
                      </a-form-item>
                    </a-col>
                  </a-row>
                  <div class="pro-detail-note">{{ t.waterNote }}</div>
                </template>
              </a-form>
              <template #footer>
                <a-button @click="closeEditor">{{ t.cancel }}</a-button>
                <a-button type="primary" :loading="saving" @click="onSave">{{ t.save }}</a-button>
              </template>
            </a-drawer>
          </div>
        </div>
      </div>
    `,
  }

  mountProPage({
    pageKey: 'spatial/archives',
    title: t.title,
    pageComponent: SpatialArchivesPage,
    breadcrumb: true,
  })
})()