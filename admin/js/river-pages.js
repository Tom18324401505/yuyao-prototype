/* 河流详情／编辑页：河段在编辑页内维护，详情页只读展示。数据为浏览器内原型静态数据。 */
;(function (global) {
  const store = global.SpatialArchive
  if (!store) {
    console.error('[RiverPages] SpatialArchive missing')
    return
  }
  const ArcoVue = global.ArcoVue

  const ORIGIN_TYPE_OPTIONS = [
    { label: '天然河流', value: 'natural' },
    { label: '人工河道', value: 'artificial' },
  ]
  const HYDROLOGY_TYPE_OPTIONS = [
    { label: '常年性', value: 'perennial' },
    { label: '季节性', value: 'seasonal' },
  ]
  const WATER_SYSTEM_LEVEL_OPTIONS = [
    { label: '干流', value: 'main' },
    { label: '一级支流', value: 'primary' },
    { label: '二级支流', value: 'secondary' },
  ]
  const FUNCTION_TAG_OPTIONS = [
    { label: '防洪', value: 'flood' },
    { label: '供水', value: 'waterSupply' },
    { label: '灌溉', value: 'irrigation' },
    { label: '航运', value: 'shipping' },
    { label: '生态', value: 'ecology' },
    { label: '景观', value: 'landscape' },
  ]
  const MANAGEMENT_LEVEL_OPTIONS = [
    { label: '省级', value: 'province' },
    { label: '市级', value: 'city' },
    { label: '县级', value: 'county' },
    { label: '乡级', value: 'township' },
  ]
  const STATUS_OPTIONS = [
    { label: '启用', value: 'enabled' },
    { label: '停用', value: 'disabled' },
  ]
  const MANAGE_UNIT_OPTIONS = [
    { label: '余姚市水利局', value: '余姚市水利局' },
    { label: '余姚市河道管理中心', value: '余姚市河道管理中心' },
    { label: '余姚市水库管理中心', value: '余姚市水库管理中心' },
    { label: '梁辉水库管理所', value: '梁辉水库管理所' },
    { label: '四明湖水库管理所', value: '四明湖水库管理所' },
    { label: '牟山湖泵站管理所', value: '牟山湖泵站管理所' },
    { label: '梁弄镇水利站', value: '梁弄镇水利站' },
    { label: '河姆渡镇水利站', value: '河姆渡镇水利站' },
    { label: '陆埠镇水利站', value: '陆埠镇水利站' },
    { label: '大隐镇水利站', value: '大隐镇水利站' },
    { label: '牟山镇水利站', value: '牟山镇水利站' },
    { label: '属地乡镇水利站', value: '属地乡镇水利站' },
  ]

  function labelOf(options, value) {
    const item = (options || []).find((option) => option.value === value)
    return item ? item.label : '—'
  }

  function riverDefaults(source) {
    const record = Object.assign({
      key: '',
      name: '',
      code: '',
      status: 'enabled',
      source: '人工维护',
      lengthKm: null,
      sourcePlace: '',
      mouth: '',
      originType: '',
      hydrologyType: '',
      waterSystemLevel: '',
      functionTags: [],
      adminRegionKeys: [],
      manageUnit: '',
      managementLevel: '',
      basinKeys: [],
      subBasinKeys: [],
      riverZoneKeys: [],
    }, store.clone(source || {}))
    record.functionTags = Array.isArray(record.functionTags) ? record.functionTags : []
    record.adminRegionKeys = Array.isArray(record.adminRegionKeys) ? record.adminRegionKeys : []
    record.basinKeys = Array.isArray(record.basinKeys) ? record.basinKeys : []
    record.subBasinKeys = Array.isArray(record.subBasinKeys) ? record.subBasinKeys : []
    record.riverZoneKeys = Array.isArray(record.riverZoneKeys) ? record.riverZoneKeys : []
    return record
  }

  function reachDefaults(source) {
    const record = Object.assign({
      key: '',
      code: '',
      name: '',
      riverKey: '',
      zoneKey: '',
      status: 'enabled',
      source: '河流管理',
      startPoint: '',
      endPoint: '',
      adminRegionKey: '',
      leader: '',
      manageUnit: '',
    }, store.clone(source || {}))
    record.startPoint = record.startPoint || ''
    record.endPoint = record.endPoint || ''
    record.adminRegionKey = record.adminRegionKey || ''
    record.leader = record.leader || ''
    record.manageUnit = record.manageUnit || ''
    delete record.spanText
    delete record.adminText
    return record
  }

  function spatialKeysOf(record) {
    const keys = []
    ;(record.basinKeys || []).forEach((key) => keys.push('basin:' + key))
    ;(record.subBasinKeys || []).forEach((key) => keys.push('subBasin:' + key))
    ;(record.riverZoneKeys || []).forEach((key) => keys.push('riverZone:' + key))
    return keys
  }

  function parseSpatialKeys(keys) {
    const result = { basinKeys: [], subBasinKeys: [], riverZoneKeys: [] }
    ;(keys || []).forEach((key) => {
      const index = String(key).indexOf(':')
      if (index < 0) return
      const level = key.slice(0, index)
      const value = key.slice(index + 1)
      if (!value) return
      const list = level === 'basin' ? result.basinKeys : level === 'subBasin' ? result.subBasinKeys : level === 'riverZone' ? result.riverZoneKeys : null
      if (list && list.indexOf(value) < 0) list.push(value)
    })
    return result
  }

  function reachReferences(reachKey) {
    const sections = (store.data.sections || []).filter((section) => (
      (section.reachLinks || []).some((link) => link.reachKey === reachKey)
    ))
    const engineering = Object.keys(store.data.engineeringSpatial || {})
      .map((id) => store.data.engineeringSpatial[id])
      .filter((item) => item && (item.reachLinks || []).some((link) => link.reachKey === reachKey))
    const zones = (store.data.riverZones || []).filter((zone) => (zone.reachKeys || []).indexOf(reachKey) >= 0)
    return { sections, engineering, zones }
  }

  function referenceText(refs) {
    const parts = []
    if (refs.sections.length) parts.push(refs.sections.length + ' 个控制断面')
    if (refs.engineering.length) parts.push(refs.engineering.length + ' 个工程档案')
    if (refs.zones.length) parts.push(refs.zones.length + ' 个河区')
    return parts.join('、')
  }

  function mount(cfg) {
    const detail = cfg.view === 'detail'
    const creating = cfg.mode === 'create'
    const id = store.query().get('id')
    const source = detail || !creating ? store.byKey(store.data.rivers, id) : null
    const initial = riverDefaults(source)
    const initialReaches = creating
      ? []
      : (store.data.reaches || []).filter((reach) => reach.riverKey === initial.key).map(reachDefaults)

    const Page = {
      components: { AdministrativeSelect: store.AdministrativeSelect },
      data() {
        return {
          detail,
          creating,
          missing: !creating && !source,
          form: initial,
          spatialKeys: spatialKeysOf(initial),
          reaches: initialReaches,
          removedReachKeys: [],
          dirty: false,
          saving: false,
          reachModalVisible: false,
          reachModalMode: 'create',
          reachEditingKey: '',
          reachForm: reachDefaults(),
          originTypeOptions: ORIGIN_TYPE_OPTIONS,
          hydrologyTypeOptions: HYDROLOGY_TYPE_OPTIONS,
          waterSystemLevelOptions: WATER_SYSTEM_LEVEL_OPTIONS,
          functionTagOptions: FUNCTION_TAG_OPTIONS,
          managementLevelOptions: MANAGEMENT_LEVEL_OPTIONS,
          statusOptions: STATUS_OPTIONS,
        }
      },
      computed: {
        title() {
          return this.detail ? '河流详情' : this.creating ? '新增河流' : '编辑河流'
        },
        spatialTree() {
          return (store.data.basins || []).map((basin) => {
            const subNodes = (store.data.subBasins || [])
              .filter((sub) => sub.basinKey === basin.key)
              .map((sub) => {
                const zoneNodes = (store.data.riverZones || [])
                  .filter((zone) => zone.subBasinKey === sub.key)
                  .map((zone) => ({ key: 'riverZone:' + zone.key, value: 'riverZone:' + zone.key, title: zone.name }))
                return {
                  key: 'subBasin:' + sub.key,
                  value: 'subBasin:' + sub.key,
                  title: sub.name,
                  ...(zoneNodes.length ? { children: zoneNodes } : {}),
                }
              })
            return {
              key: 'basin:' + basin.key,
              value: 'basin:' + basin.key,
              title: basin.name,
              ...(subNodes.length ? { children: subNodes } : {}),
            }
          })
        },
        parsedSpatial() {
          return parseSpatialKeys(this.spatialKeys)
        },
        autoParentInfo() {
          return store.riverAutoParents(this.parsedSpatial)
        },
        autoParentText() {
          const info = this.autoParentInfo
          const parts = []
          if (info.tags.length) parts.push(info.tags.map((tag) => tag.label).join('、'))
          if (info.orphanZones.length) parts.push('所选河区未归属子流域：' + info.orphanZones.join('、'))
          return parts.join('；')
        },
        spatialText() {
          return store.riverLineageText(this.form)
        },
        lengthText() {
          return this.form.lengthKm === null || this.form.lengthKm === undefined || this.form.lengthKm === ''
            ? '—'
            : Number(this.form.lengthKm).toFixed(2) + ' km'
        },
        originTypeText() {
          return labelOf(ORIGIN_TYPE_OPTIONS, this.form.originType)
        },
        hydrologyTypeText() {
          return labelOf(HYDROLOGY_TYPE_OPTIONS, this.form.hydrologyType)
        },
        waterSystemLevelText() {
          return labelOf(WATER_SYSTEM_LEVEL_OPTIONS, this.form.waterSystemLevel)
        },
        managementLevelText() {
          return labelOf(MANAGEMENT_LEVEL_OPTIONS, this.form.managementLevel)
        },
        functionText() {
          const labels = (this.form.functionTags || []).map((value) => labelOf(FUNCTION_TAG_OPTIONS, value)).filter((label) => label !== '—')
          return labels.length ? labels.join('、') : '—'
        },
        adminRegionsText() {
          const names = (this.form.adminRegionKeys || []).map((key) => store.nameOf('township', key)).filter((name) => name && name !== '—')
          return names.length ? names.join('、') : '—'
        },
        manageUnitOptions() {
          const options = MANAGE_UNIT_OPTIONS.slice()
          ;[this.form.manageUnit, this.reachForm.manageUnit].forEach((value) => {
            if (value && !options.some((option) => option.value === value)) options.push({ label: value, value: value })
          })
          return options
        },
        detailReachRows() {
          if (!this.form.key) return []
          return (store.data.reaches || [])
            .filter((reach) => reach.riverKey === this.form.key)
            .map((reach) => ({
              key: reach.key,
              code: reach.code || '—',
              name: reach.name || '—',
              spanText: this.startEndText(reach),
              adminText: reach.adminRegionKey ? store.nameOf('township', reach.adminRegionKey) : '—',
              leader: reach.leader || '—',
              manageUnit: reach.manageUnit || '—',
            }))
        },
        reachEditColumns() {
          return [
            { title: '河段编码', dataIndex: 'code', width: 130 },
            { title: '河段名称', dataIndex: 'name', width: 180 },
            { title: '起止点', dataIndex: 'spanText', width: 200 },
            { title: '行政区划', dataIndex: 'adminText', width: 130 },
            { title: '河长 / 责任人', dataIndex: 'leader', width: 130 },
            { title: '管护单位', dataIndex: 'manageUnit', width: 180 },
            { title: '操作', dataIndex: 'operations', width: 120, slotName: 'operations' },
          ]
        },
        detailReachColumns() {
          return this.reachEditColumns.filter((column) => column.dataIndex !== 'operations')
        },
        reachRows() {
          return this.reaches.map((reach) => ({
            ...reach,
            spanText: this.startEndText(reach),
            adminText: reach.adminRegionKey ? store.nameOf('township', reach.adminRegionKey) : '—',
          }))
        },
      },
      watch: {
        form: {
          deep: true,
          handler() { if (!this.detail) this.dirty = true },
        },
        reaches: {
          deep: true,
          handler() { if (!this.detail) this.dirty = true },
        },
        spatialKeys() {
          if (!this.detail) this.dirty = true
        },
      },
      methods: {
        startEndText(reach) {
          const start = reach && reach.startPoint ? reach.startPoint : ''
          const end = reach && reach.endPoint ? reach.endPoint : ''
          if (!start && !end) return '—'
          return (start || '—') + '—' + (end || '—')
        },
        filterSpatialNode(search, node) {
          const text = String(search || '').trim()
          return !text || String(node.title || node.name || '').includes(text)
        },
        go(view, key) {
          global.location.href = store.href('river', view, key ? { id: key } : {})
        },
        goEdit() {
          if (this.form.key) this.go('edit', this.form.key)
        },
        goBack() {
          if (this.creating) this.go('list')
          else if (this.form.key) this.go('detail', this.form.key)
          else this.go('list')
        },
        cancel() {
          if (!this.dirty) return this.goBack()
          ArcoVue.Modal.confirm({
            title: '放弃未保存内容？',
            content: '当前河流或河段修改尚未保存。',
            okText: '放弃',
            cancelText: '继续编辑',
            onOk: () => this.goBack(),
          })
        },
        addReach() {
          this.reachModalMode = 'create'
          this.reachEditingKey = ''
          this.reachForm = reachDefaults()
          this.reachModalVisible = true
        },
        editReach(record) {
          this.reachModalMode = 'edit'
          this.reachEditingKey = record.key
          this.reachForm = reachDefaults(record)
          this.reachModalVisible = true
        },
        closeReachModal() {
          this.reachModalVisible = false
        },
        saveReach() {
          const form = this.reachForm
          const code = String(form.code || '').trim()
          const name = String(form.name || '').trim()
          if (!code) { ArcoVue.Message.error('请填写河段编码'); return }
          if (!name) { ArcoVue.Message.error('请填写河段名称'); return }
          const localDuplicate = this.reaches.some((reach) => reach.key !== this.reachEditingKey && String(reach.code || '').trim() === code)
          if (localDuplicate) { ArcoVue.Message.error('河段编码在河流内已存在'); return }
          const globalDuplicate = (store.data.reaches || []).some((reach) => (
            reach.key !== this.reachEditingKey &&
            this.removedReachKeys.indexOf(reach.key) < 0 &&
            String(reach.code || '').trim() === code
          ))
          if (globalDuplicate) { ArcoVue.Message.error('河段编码已在空间主档中存在'); return }
          const reach = reachDefaults(form)
          reach.code = code
          reach.name = name
          reach.startPoint = String(reach.startPoint || '').trim()
          reach.endPoint = String(reach.endPoint || '').trim()
          reach.leader = String(reach.leader || '').trim()
          reach.manageUnit = String(reach.manageUnit || '').trim()
          if (!reach.key) reach.key = 'reach-' + Date.now() + '-' + Math.floor(Math.random() * 1000)
          const index = this.reaches.findIndex((item) => item.key === reach.key)
          if (index >= 0) this.reaches.splice(index, 1, reach)
          else this.reaches.push(reach)
          this.reachModalVisible = false
          this.dirty = true
        },
        deleteReach(record) {
          const existing = (store.data.reaches || []).find((reach) => reach.key === record.key)
          if (existing) {
            const refs = reachReferences(record.key)
            if (refs.sections.length || refs.engineering.length || refs.zones.length) {
              ArcoVue.Modal.warning({
                title: '无法删除河段',
                content: '「' + record.name + '」仍被 ' + referenceText(refs) + ' 引用，暂不能删除。请先解除关联。',
                okText: '知道了',
              })
              return
            }
          }
          ArcoVue.Modal.confirm({
            title: '删除河段',
            content: '确定删除「' + record.name + '」？删除后随河流主档保存生效。',
            okText: '删除',
            cancelText: '取消',
            okButtonProps: { status: 'danger' },
            onOk: () => {
              const index = this.reaches.findIndex((reach) => reach.key === record.key)
              if (index >= 0) this.reaches.splice(index, 1)
              if (existing && this.removedReachKeys.indexOf(record.key) < 0) this.removedReachKeys.push(record.key)
              this.dirty = true
            },
          })
        },
        validateForm() {
          const form = this.form
          if (!String(form.name || '').trim()) return '请填写河流名称'
          if (!String(form.code || '').trim()) return '请填写河流编码'
          if (!(this.spatialKeys || []).length) return '请选择所属流域河区'
          if (!form.originType) return '请选择成因类型'
          if (!form.hydrologyType) return '请选择水文类型'
          if (!form.waterSystemLevel) return '请选择水系等级'
          if (!(form.adminRegionKeys || []).length) return '请选择涉及行政区'
          if (!String(form.manageUnit || '').trim()) return '请填写主管单位'
          return ''
        },
        save() {
          const error = this.validateForm()
          if (error) { ArcoVue.Message.error(error); return }
          const name = String(this.form.name || '').trim()
          const code = String(this.form.code || '').trim()
          const duplicateRiver = (store.data.rivers || []).some((river) => river.key !== this.form.key && String(river.code || '').trim() === code)
          if (duplicateRiver) { ArcoVue.Message.error('河流编码已存在'); return }
          const codes = {}
          for (const reach of this.reaches) {
            const reachCode = String(reach.code || '').trim()
            const reachName = String(reach.name || '').trim()
            if (!reachCode) { ArcoVue.Message.error('请填写河段编码'); return }
            if (!reachName) { ArcoVue.Message.error('请填写河段名称'); return }
            if (codes[reachCode]) { ArcoVue.Message.error('河段编码在河流内重复：' + reachCode); return }
            codes[reachCode] = true
            const duplicateReach = (store.data.reaches || []).some((item) => (
              item.key !== reach.key &&
              this.removedReachKeys.indexOf(item.key) < 0 &&
              String(item.code || '').trim() === reachCode
            ))
            if (duplicateReach) { ArcoVue.Message.error('河段编码已在空间主档中存在：' + reachCode); return }
          }
          for (const key of this.removedReachKeys) {
            const refs = reachReferences(key)
            if (refs.sections.length || refs.engineering.length || refs.zones.length) {
              ArcoVue.Message.error('部分河段仍被引用，无法删除，请返回处理后再保存')
              return
            }
          }
          const spatial = parseSpatialKeys(this.spatialKeys)
          const key = this.form.key || ('river-' + Date.now())
          const record = Object.assign({}, store.clone(this.form), {
            key,
            name,
            code,
            status: this.form.status || 'enabled',
            source: this.form.source || '人工维护',
            lengthKm: this.form.lengthKm === null || this.form.lengthKm === undefined || this.form.lengthKm === '' ? null : Number(this.form.lengthKm),
            functionTags: (this.form.functionTags || []).slice(),
            adminRegionKeys: (this.form.adminRegionKeys || []).slice(),
            basinKeys: spatial.basinKeys,
            subBasinKeys: spatial.subBasinKeys,
            riverZoneKeys: spatial.riverZoneKeys,
          })
          const riverIndex = (store.data.rivers || []).findIndex((river) => river.key === record.key)
          if (riverIndex >= 0) store.data.rivers.splice(riverIndex, 1, record)
          else store.data.rivers.push(record)
          this.removedReachKeys.forEach((removedKey) => {
            const index = store.data.reaches.findIndex((reach) => reach.key === removedKey)
            if (index >= 0) store.data.reaches.splice(index, 1)
          })
          this.reaches.forEach((item) => {
            const reach = reachDefaults(item)
            reach.key = reach.key || ('reach-' + record.key + '-' + Date.now())
            reach.riverKey = record.key
            reach.code = String(reach.code || '').trim()
            reach.name = String(reach.name || '').trim()
            reach.startPoint = String(reach.startPoint || '').trim()
            reach.endPoint = String(reach.endPoint || '').trim()
            reach.adminRegionKey = reach.adminRegionKey || ''
            reach.leader = String(reach.leader || '').trim()
            reach.manageUnit = String(reach.manageUnit || '').trim()
            reach.status = reach.status || 'enabled'
            reach.source = reach.source || '河流管理'
            reach.zoneKey = reach.zoneKey || ''
            const index = (store.data.reaches || []).findIndex((item) => item.key === reach.key)
            if (index >= 0) store.data.reaches.splice(index, 1, reach)
            else store.data.reaches.push(reach)
          })
          store.persistRecords()
          this.saving = false
          this.dirty = false
          this.form.key = record.key
          this.go('detail', record.key)
        },
      },
      template: `
        <div class="spatial-page river-page">
          <div class="spatial-detail-bar">
            <div class="spatial-detail-title">
              <h2>{{ title }}</h2>
              <a-tag v-if="detail && !missing" :color="form.status === 'enabled' ? 'green' : 'gray'">{{ form.status === 'enabled' ? '启用' : '停用' }}</a-tag>
            </div>
            <a-space>
              <a-button @click="detail ? go('list') : cancel()">{{ detail ? '返回列表' : '取消' }}</a-button>
              <a-button v-if="detail && !missing" type="primary" @click="goEdit">编辑</a-button>
              <a-button v-if="!detail && !missing" type="primary" :loading="saving" @click="save">保存</a-button>
            </a-space>
          </div>

          <a-card v-if="missing" class="general-card"><a-empty description="未找到河流" /></a-card>

          <template v-else-if="detail">
            <a-card class="general-card" title="基本信息">
              <div class="pro-detail">
                <div class="pro-detail-grid">
                  <div class="pro-detail-field"><div class="pro-detail-label">河流名称</div><div class="pro-detail-value">{{ form.name || '—' }}</div></div>
                  <div class="pro-detail-field"><div class="pro-detail-label">河流编码</div><div class="pro-detail-value">{{ form.code || '—' }}</div></div>
                  <div class="pro-detail-field"><div class="pro-detail-label">所属流域河区</div><div class="pro-detail-value">{{ spatialText }}</div></div>
                  <div class="pro-detail-field"><div class="pro-detail-label">河流长度</div><div class="pro-detail-value">{{ lengthText }}</div></div>
                  <div class="pro-detail-field"><div class="pro-detail-label">发源地</div><div class="pro-detail-value">{{ form.sourcePlace || '—' }}</div></div>
                  <div class="pro-detail-field"><div class="pro-detail-label">入河口 / 汇入河流</div><div class="pro-detail-value">{{ form.mouth || '—' }}</div></div>
                </div>
              </div>
            </a-card>

            <a-card class="general-card" title="类型信息">
              <div class="pro-detail">
                <div class="pro-detail-grid">
                  <div class="pro-detail-field"><div class="pro-detail-label">成因类型</div><div class="pro-detail-value">{{ originTypeText }}</div></div>
                  <div class="pro-detail-field"><div class="pro-detail-label">水文类型</div><div class="pro-detail-value">{{ hydrologyTypeText }}</div></div>
                  <div class="pro-detail-field"><div class="pro-detail-label">水系等级</div><div class="pro-detail-value">{{ waterSystemLevelText }}</div></div>
                  <div class="pro-detail-field is-full"><div class="pro-detail-label">功能标签</div><div class="pro-detail-value">{{ functionText }}</div></div>
                </div>
              </div>
            </a-card>

            <a-card class="general-card" title="行政管理">
              <div class="pro-detail">
                <div class="pro-detail-grid">
                  <div class="pro-detail-field"><div class="pro-detail-label">涉及行政区</div><div class="pro-detail-value">{{ adminRegionsText }}</div></div>
                  <div class="pro-detail-field"><div class="pro-detail-label">主管单位</div><div class="pro-detail-value">{{ form.manageUnit || '—' }}</div></div>
                  <div class="pro-detail-field"><div class="pro-detail-label">管理级别</div><div class="pro-detail-value">{{ managementLevelText }}</div></div>
                </div>
              </div>
            </a-card>

            <a-card class="general-card" title="河段划分及责任人">
              <a-table
                v-if="detailReachRows.length"
                row-key="key"
                :data="detailReachRows"
                :columns="detailReachColumns"
                :pagination="false"
                :bordered="false"
                size="small"
                :scroll="{ x: 950 }"
              />
              <a-empty v-else description="暂无关联河段" />
            </a-card>
          </template>

          <template v-else>
            <a-form :model="form" layout="vertical">
              <a-card class="general-card" title="基本信息">
                <a-row :gutter="24">
                  <a-col :xs="24" :md="8">
                    <a-form-item label="河流名称" required asterisk-position="end">
                      <a-input v-model="form.name" placeholder="请输入河流名称" allow-clear />
                    </a-form-item>
                  </a-col>
                  <a-col :xs="24" :md="8">
                    <a-form-item label="河流编码" required asterisk-position="end">
                      <a-input v-model="form.code" :disabled="!creating" :placeholder="creating ? '请输入河流编码' : '编辑时置灰，不可修改'" allow-clear />
                    </a-form-item>
                  </a-col>
                  <a-col :xs="24" :md="8">
                    <a-form-item label="所属流域河区" required asterisk-position="end">
                      <a-tree-select
                        v-model="spatialKeys"
                        :data="spatialTree"
                        multiple
                        tree-checkable
                        tree-check-strictly
                        :tree-props="{ defaultExpandAll: true, blockNode: true }"
                        :filter-tree-node="filterSpatialNode"
                        :max-tag-count="3"
                        allow-search
                        allow-clear
                        placeholder="请选择所属流域河区"
                        style="width:100%"
                      />
                      <div v-if="autoParentText" class="spatial-form-tip">{{ autoParentText }}</div>
                    </a-form-item>
                  </a-col>
                  <a-col :xs="24" :md="8">
                    <a-form-item label="河流长度（km）">
                      <a-input-number v-model="form.lengthKm" :precision="2" :min="0" style="width:100%" placeholder="请输入数值" />
                    </a-form-item>
                  </a-col>
                  <a-col :xs="24" :md="8">
                    <a-form-item label="发源地">
                      <a-input v-model="form.sourcePlace" placeholder="请输入发源地" allow-clear />
                    </a-form-item>
                  </a-col>
                  <a-col :xs="24" :md="8">
                    <a-form-item label="入河口 / 汇入河流">
                      <a-input v-model="form.mouth" placeholder="请输入入河口或汇入河流" allow-clear />
                    </a-form-item>
                  </a-col>
                  <a-col :xs="24" :md="8">
                    <a-form-item label="状态">
                      <a-select v-model="form.status" :options="statusOptions" />
                    </a-form-item>
                  </a-col>
                </a-row>
              </a-card>

              <a-card class="general-card" title="类型信息">
                <a-row :gutter="24">
                  <a-col :xs="24" :md="8">
                    <a-form-item label="成因类型" required asterisk-position="end">
                      <a-select v-model="form.originType" :options="originTypeOptions" placeholder="天然河流 / 人工河道" />
                    </a-form-item>
                  </a-col>
                  <a-col :xs="24" :md="8">
                    <a-form-item label="水文类型" required asterisk-position="end">
                      <a-select v-model="form.hydrologyType" :options="hydrologyTypeOptions" placeholder="常年性 / 季节性" />
                    </a-form-item>
                  </a-col>
                  <a-col :xs="24" :md="8">
                    <a-form-item label="水系等级" required asterisk-position="end">
                      <a-select v-model="form.waterSystemLevel" :options="waterSystemLevelOptions" placeholder="干流 / 一级支流 / 二级支流" />
                    </a-form-item>
                  </a-col>
                  <a-col :span="24">
                    <a-form-item label="功能标签（多选）">
                      <a-checkbox-group v-model="form.functionTags">
                        <a-checkbox v-for="option in functionTagOptions" :key="option.value" :value="option.value">{{ option.label }}</a-checkbox>
                      </a-checkbox-group>
                    </a-form-item>
                  </a-col>
                </a-row>
              </a-card>

              <a-card class="general-card" title="行政管理">
                <a-row :gutter="24">
                  <a-col :xs="24" :md="8">
                    <a-form-item label="涉及行政区" required asterisk-position="end">
                      <administrative-select v-model="form.adminRegionKeys" multiple placeholder="选择一个或多个行政区" />
                    </a-form-item>
                  </a-col>
                  <a-col :xs="24" :md="8">
                    <a-form-item label="主管单位" required asterisk-position="end">
                      <a-select v-model="form.manageUnit" :options="manageUnitOptions" allow-search placeholder="请选择主管单位" />
                    </a-form-item>
                  </a-col>
                  <a-col :xs="24" :md="8">
                    <a-form-item label="管理级别">
                      <a-select v-model="form.managementLevel" :options="managementLevelOptions" placeholder="省级 / 市级 / 县级 / 乡级" allow-clear />
                    </a-form-item>
                  </a-col>
                </a-row>
              </a-card>

              <a-card class="general-card" title="河段划分及责任人">
                <template #extra>
                  <a-button type="primary" @click="addReach">+ 添加河段</a-button>
                </template>
                <p class="spatial-form-tip">新增时可批量添加；编辑时可继续维护，随河流主档一并保存。</p>
                <a-table
                  v-if="reachRows.length"
                  row-key="key"
                  :data="reachRows"
                  :columns="reachEditColumns"
                  :pagination="false"
                  :bordered="false"
                  size="small"
                  :scroll="{ x: 1100 }"
                >
                  <template #operations="{ record }">
                    <div class="pro-table-ops">
                      <a-button type="text" @click="editReach(record)">编辑</a-button>
                      <a-button type="text" status="danger" @click="deleteReach(record)">删除</a-button>
                    </div>
                  </template>
                </a-table>
                <a-empty v-else description="暂无河段，可点击右上角添加" />
                <p class="spatial-form-tip">河段与河流主档一并保存，河段编码在河流内保持唯一。</p>
              </a-card>
            </a-form>
          </template>

          <a-modal
            v-model:visible="reachModalVisible"
            :title="reachModalMode === 'create' ? '添加河段' : '编辑河段'"
            :width="720"
            unmount-on-close
            :mask-closable="false"
            @ok="saveReach"
            @cancel="closeReachModal"
          >
            <a-form :model="reachForm" layout="vertical">
              <a-row :gutter="16">
                <a-col :xs="24" :md="12">
                  <a-form-item label="河段编码" required asterisk-position="end">
                    <a-input v-model="reachForm.code" placeholder="请输入河段编码" allow-clear />
                  </a-form-item>
                </a-col>
                <a-col :xs="24" :md="12">
                  <a-form-item label="河段名称" required asterisk-position="end">
                    <a-input v-model="reachForm.name" placeholder="请输入河段名称" allow-clear />
                  </a-form-item>
                </a-col>
                <a-col :xs="24" :md="12">
                  <a-form-item label="起点">
                    <a-input v-model="reachForm.startPoint" placeholder="请输入起点" allow-clear />
                  </a-form-item>
                </a-col>
                <a-col :xs="24" :md="12">
                  <a-form-item label="终点">
                    <a-input v-model="reachForm.endPoint" placeholder="请输入终点" allow-clear />
                  </a-form-item>
                </a-col>
                <a-col :xs="24" :md="12">
                  <a-form-item label="行政区划">
                    <administrative-select v-model="reachForm.adminRegionKey" placeholder="选择行政区划" />
                  </a-form-item>
                </a-col>
                <a-col :xs="24" :md="12">
                  <a-form-item label="河长 / 责任人">
                    <a-input v-model="reachForm.leader" placeholder="请输入河长或责任人" allow-clear />
                  </a-form-item>
                </a-col>
                <a-col :span="24">
                  <a-form-item label="管护单位">
                    <a-select v-model="reachForm.manageUnit" :options="manageUnitOptions" allow-search allow-clear placeholder="请选择管护单位" />
                  </a-form-item>
                </a-col>
              </a-row>
            </a-form>
          </a-modal>
        </div>
      `,
    }

    global.mountProPage({
      pageKey: store.PAGE_KEYS.river,
      title: detail ? '河流详情' : creating ? '新增河流' : '编辑河流',
      pageComponent: Page,
      breadcrumb: true,
    })
  }

  global.RiverPages = { mount }
})(window)
