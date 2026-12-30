/**
 * 空间关系 — 共享示意数据与 URL 约定
 * 口径：六模块八类实体；空间档案不含工程关联入口；河段主档在河流管理维护。
 */
;(function (global) {
  function clone(value) {
    return JSON.parse(JSON.stringify(value))
  }

  const STATUS = {
    enabled: { label: '启用', color: 'green' },
    disabled: { label: '停用', color: 'gray' },
  }

  const FILES = {
    township: { list: 'township-archives.html', detail: 'township-archives-detail.html' },
    basin: {
      list: 'basin-archives.html',
      detail: 'basin-archives-detail.html',
      create: 'basin-archives-create.html',
      edit: 'basin-archives-edit.html',
    },
    subBasin: {
      list: 'sub-basin-archives.html',
      detail: 'sub-basin-archives-detail.html',
      create: 'sub-basin-archives-create.html',
      edit: 'sub-basin-archives-edit.html',
    },
    river: {
      list: 'river-archives.html',
      detail: 'river-archives-detail.html',
      create: 'river-archives-create.html',
      edit: 'river-archives-edit.html',
    },
    reach: {
      list: 'river-reach-archives.html',
      detail: 'river-reach-archives-detail.html',
      create: 'river-reach-archives-create.html',
      edit: 'river-reach-archives-edit.html',
    },
    section: {
      list: 'control-section-archives.html',
      detail: 'control-section-archives-detail.html',
      create: 'control-section-archives-create.html',
      edit: 'control-section-archives-edit.html',
    },
    riverZone: {
      list: 'basin-archives.html',
      detail: 'river-zone-archives-detail.html',
      create: 'river-zone-archives-create.html',
      edit: 'river-zone-archives-edit.html',
    },
    spatialZone: {
      list: 'spatial-zones.html',
      detail: 'spatial-zones-detail.html',
      create: 'spatial-zones-create.html',
      edit: 'spatial-zones-edit.html',
    },
    engineeringSpatial: {
      detail: 'engineering-detail.html',
      edit: 'engineering-spatial-edit.html',
    },
  }

  const PAGE_KEYS = {
    township: 'spatial/township',
    basin: 'spatial/basin',
    subBasin: 'spatial/basin',
    river: 'spatial/river',
    reach: 'spatial/river',
    section: 'spatial/section',
    riverZone: 'spatial/basin',
    spatialZone: 'spatial/zones',
  }

  const TYPE_LABEL = {
    township: '乡镇',
    street: '街道',
    basin: '流域',
    subBasin: '子流域',
    river: '河流',
    reach: '河段',
    section: '断面',
    riverZone: '河区',
    spatialZone: '分区',
  }

  // 项目行政区划：余姚市乡镇街道目录（19 条，编码取自用户提供的行政区划目录）。
  // 河区覆盖关系未提供，coverZones 留空，待业务确认后再维护。
  const townships = [
    { key: 'tw-lz', code: '330281001', name: '梨洲街道', catalogType: 'street', parentAdmin: '余姚市', source: '内置目录', status: 'enabled', coverZones: [], stations: [] },
    { key: 'tw-fs', code: '330281002', name: '凤山街道', catalogType: 'street', parentAdmin: '余姚市', source: '内置目录', status: 'enabled', coverZones: [], stations: [] },
    { key: 'tw-lj', code: '330281003', name: '兰江街道', catalogType: 'street', parentAdmin: '余姚市', source: '内置目录', status: 'enabled', coverZones: [], stations: [] },
    { key: 'tw-ym', code: '330281004', name: '阳明街道', catalogType: 'street', parentAdmin: '余姚市', source: '内置目录', status: 'enabled', coverZones: [], stations: [] },
    { key: 'tw-dt', code: '330281005', name: '低塘街道', catalogType: 'street', parentAdmin: '余姚市', source: '内置目录', status: 'enabled', coverZones: [], stations: [] },
    { key: 'tw-lx', code: '330281006', name: '朗霞街道', catalogType: 'street', parentAdmin: '余姚市', source: '内置目录', status: 'enabled', coverZones: [], stations: [] },
    { key: 'tw-hjb', code: '330281101', name: '黄家埠镇', catalogType: 'township', parentAdmin: '余姚市', source: '内置目录', status: 'enabled', coverZones: [], stations: [] },
    { key: 'tw-xce', code: '330281102', name: '小曹娥镇', catalogType: 'township', parentAdmin: '余姚市', source: '内置目录', status: 'enabled', coverZones: [], stations: [] },
    { key: 'tw-sm', code: '330281103', name: '泗门镇', catalogType: 'township', parentAdmin: '余姚市', source: '内置目录', status: 'enabled', coverZones: [], stations: [] },
    { key: 'tw-mz', code: '330281106', name: '马渚镇', catalogType: 'township', parentAdmin: '余姚市', source: '内置目录', status: 'enabled', coverZones: [], stations: [] },
    { key: 'tw-zt', code: '330281109', name: '丈亭镇', catalogType: 'township', parentAdmin: '余姚市', source: '内置目录', status: 'enabled', coverZones: [], stations: [] },
    { key: 'tw-sqs', code: '330281110', name: '三七市镇', catalogType: 'township', parentAdmin: '余姚市', source: '内置目录', status: 'enabled', coverZones: [], stations: [] },
    { key: 'tw-hmd', code: '330281111', name: '河姆渡镇', catalogType: 'township', parentAdmin: '余姚市', source: '内置目录', status: 'enabled', coverZones: [], stations: [] },
    { key: 'tw-dy', code: '330281112', name: '大隐镇', catalogType: 'township', parentAdmin: '余姚市', source: '内置目录', status: 'enabled', coverZones: [], stations: [] },
    { key: 'tw-lb', code: '330281113', name: '陆埠镇', catalogType: 'township', parentAdmin: '余姚市', source: '内置目录', status: 'enabled', coverZones: [], stations: [] },
    { key: 'tw-ln', code: '330281114', name: '梁弄镇', catalogType: 'township', parentAdmin: '余姚市', source: '内置目录', status: 'enabled', coverZones: [], stations: [] },
    { key: 'tw-dl', code: '330281115', name: '大岚镇', catalogType: 'township', parentAdmin: '余姚市', source: '内置目录', status: 'enabled', coverZones: [], stations: [] },
    { key: 'tw-sms', code: '330281116', name: '四明山镇', catalogType: 'township', parentAdmin: '余姚市', source: '内置目录', status: 'enabled', coverZones: [], stations: [] },
    { key: 'tw-lt', code: '330281201', name: '鹿亭乡', catalogType: 'township', parentAdmin: '余姚市', source: '内置目录', status: 'enabled', coverZones: [], stations: [] },
  ]

  // 行政区划主档统一包含市级根与乡镇目录；各页面只适配展示键，不另建根节点或父子关系。
  const administrativeRoot = { key: 'city', code: '330281', name: '余姚市', catalogType: 'city', parentAdmin: '', source: '项目行政区划', status: 'enabled', coverZones: [], stations: [] }
  function administrativeRegions() { return [administrativeRoot, ...townships] }
  function administrativeParent(record) {
    return administrativeRegions().find(r => r.key !== record.key && r.name === record.parentAdmin) || null
  }
  function administrativeTree(options = {}) {
    const rows = administrativeRegions()
    const keyword = String(options.keyword || '').trim()
    const keyOf = options.keyOf || (r => r.key)
    const titleOf = options.titleOf || (r => r.name)
    const build = (record, ancestorMatched = false, visited = []) => {
      if (visited.includes(record.key)) return null
      const ownMatch = !keyword || record.name.includes(keyword) || record.code.includes(keyword)
      const matched = (ancestorMatched || ownMatch) && (!options.predicate || options.predicate(record))
      const children = rows.filter(r => administrativeParent(r)?.key === record.key)
        .map(r => build(r, ancestorMatched || ownMatch, visited.concat(record.key))).filter(Boolean)
      if (!matched && !children.length) return null
      const key = keyOf(record)
      return { ...record, key, value: key, title: titleOf(record), ...(children.length ? { children } : {}) }
    }
    return rows.filter(r => !administrativeParent(r)).map(r => build(r)).filter(Boolean)
  }

  // 同一树选择器适配既有名称、档案键与雨量区域键；不改写尚未匹配的历史值。
  const AdministrativeSelect = {
    name: 'AdministrativeSelect',
    inheritAttrs: false,
    props: {
      modelValue: { type: [String, Array], default: '' },
      valueMode: { type: String, default: 'key' },
      townshipOnly: Boolean,
      multiple: Boolean,
      disabled: Boolean,
      allowClear: { type: Boolean, default: true },
      placeholder: { type: String, default: '请选择行政区划' },
    },
    emits: ['update:modelValue', 'change'],
    computed: {
      treeData() {
        const keyOf = r => this.valueMode === 'name' ? r.name : this.valueMode === 'code' ? r.code : this.valueMode === 'rainfall' ? 'admin:' + (r.key === 'city' ? r.code : r.key) : r.key
        const adapt = nodes => nodes.map(node => ({ ...node, disabled: this.townshipOnly && node.catalogType === 'city', ...(node.children ? {children: adapt(node.children)} : {}) }))
        return adapt(administrativeTree({keyOf}))
      },
    },
    methods: {
      filterNode(search, node) {
        const text = String(search || '').trim()
        return String(node.name || node.title || '').includes(text) || String(node.code || '').includes(text)
      },
      onChange(value) {
        const next = this.multiple ? (Array.isArray(value) ? value : []) : (value || '')
        this.$emit('update:modelValue', next)
        this.$emit('change', next)
      },
    },
    template: `<a-tree-select v-bind="$attrs" class="admin-region-select" :model-value="modelValue" :data="treeData" :placeholder="placeholder" :disabled="disabled" :allow-clear="allowClear" allow-search :multiple="multiple" :tree-checkable="multiple" tree-check-strictly :tree-props="{defaultExpandAll:true,blockNode:true}" :selectable="townshipOnly?'leaf':true" :filter-tree-node="filterNode" :max-tag-count="3" :dropdown-style="{minWidth:'260px'}" dropdown-class-name="admin-region-select-popup" style="width:100%" @change="onChange" />`,
  }

  // 顶层流域按浙江省八大流域录入；编码为原型示意，待业务确认正式编码。
  const PROVINCIAL_BASINS = [
    { key: 'basin-qt', code: 'ZJ-01', name: '钱塘江流域', status: 'enabled', source: '浙江省八大流域', remark: '编码为原型示意，待业务确认' },
    { key: 'basin-oj', code: 'ZJ-02', name: '瓯江流域', status: 'enabled', source: '浙江省八大流域', remark: '编码为原型示意，待业务确认' },
    { key: 'basin-jj', code: 'ZJ-03', name: '椒江流域', status: 'enabled', source: '浙江省八大流域', remark: '编码为原型示意，待业务确认' },
    { key: 'basin-yj', code: 'ZJ-04', name: '甬江流域', status: 'enabled', source: '浙江省八大流域', remark: '编码为原型示意，待业务确认' },
    { key: 'basin-tx', code: 'ZJ-05', name: '苕溪流域', status: 'enabled', source: '浙江省八大流域', remark: '编码为原型示意，待业务确认' },
    { key: 'basin-yh', code: 'ZJ-06', name: '运河流域', status: 'enabled', source: '浙江省八大流域', remark: '编码为原型示意，待业务确认' },
    { key: 'basin-fy', code: 'ZJ-07', name: '飞云江流域', status: 'enabled', source: '浙江省八大流域', remark: '编码为原型示意，待业务确认' },
    { key: 'basin-aj', code: 'ZJ-08', name: '鳌江流域', status: 'enabled', source: '浙江省八大流域', remark: '编码为原型示意，待业务确认' },
  ]
  const basins = clone(PROVINCIAL_BASINS)

  // 姚江流域按最新业务口径作为甬江流域下的唯一子流域；原三个子流域已删除并整理到姚江流域。
  const subBasins = [
    { key: 'sub-yao', code: 'YJ-SB-00', name: '姚江流域', basinKey: 'basin-yj', status: 'enabled', source: '浙江省八大流域' },
  ]

  // 工程档案引用但空间主档缺失的河流补录；编码为原型示意，待业务确认。
  const SUPPLEMENTAL_RIVERS = [
    { key: 'river-ln', code: 'LN-00', name: '梁弄溪', basinKeys: [], subBasinKeys: ['sub-yao'], riverZoneKeys: [], status: 'enabled', source: '工程档案河流补录' },
    { key: 'river-cjx', code: 'CJX-00', name: '车厩溪', basinKeys: [], subBasinKeys: ['sub-yao'], riverZoneKeys: [], status: 'enabled', source: '工程档案河流补录' },
    { key: 'river-lb', code: 'LB-00', name: '陆埠溪', basinKeys: [], subBasinKeys: ['sub-yao'], riverZoneKeys: [], status: 'enabled', source: '工程档案河流补录' },
    { key: 'river-yx', code: 'YX-00', name: '隐溪河', basinKeys: [], subBasinKeys: ['sub-yao'], riverZoneKeys: [], status: 'enabled', source: '工程档案河流补录' },
    { key: 'river-sx', code: 'SX-00', name: '双溪河', basinKeys: [], subBasinKeys: ['sub-yao'], riverZoneKeys: [], status: 'enabled', source: '工程档案河流补录' },
    { key: 'river-hhj', code: 'HHJ-00', name: '后横江', basinKeys: [], subBasinKeys: ['sub-yao'], riverZoneKeys: [], status: 'enabled', source: '工程档案河流补录' },
    { key: 'river-msb', code: 'MSB-00', name: '牟山北干河', basinKeys: [], subBasinKeys: ['sub-yao'], riverZoneKeys: [], status: 'enabled', source: '工程档案河流补录' },
  ]

  // 河流可跨层级直接关联流域、子流域或河区；原三个子流域删除后，相关河流统一挂到姚江流域。
  const rivers = [
    { key: 'river-yj', code: 'YJ-00', name: '姚江干流', basinKeys: [], subBasinKeys: ['sub-yao'], riverZoneKeys: [], status: 'enabled', source: '水系目录' },
    { key: 'river-ly', code: 'LY-00', name: '梁辉溪', basinKeys: [], subBasinKeys: ['sub-yao'], riverZoneKeys: [], status: 'disabled', source: '水系目录' },
    { key: 'river-cj', code: 'CJ-R-00', name: '慈江', basinKeys: [], subBasinKeys: ['sub-yao'], riverZoneKeys: [], status: 'enabled', source: '水系目录' },
    ...SUPPLEMENTAL_RIVERS,
  ]

  // 工程档案引用但空间主档缺失的河段补录，每河段先建一条主档，后续按实际桩号细分。
  const SUPPLEMENTAL_REACHES = [
    { key: 'reach-ln-01', code: 'LN-01', name: '梁弄溪河段', riverKey: 'river-ln', zoneKey: '', status: 'enabled', source: '工程档案河流补录' },
    { key: 'reach-cjx-01', code: 'CJX-01', name: '车厩溪河段', riverKey: 'river-cjx', zoneKey: '', status: 'enabled', source: '工程档案河流补录' },
    { key: 'reach-lb-01', code: 'LB-01', name: '陆埠溪河段', riverKey: 'river-lb', zoneKey: '', status: 'enabled', source: '工程档案河流补录' },
    { key: 'reach-yx-01', code: 'YX-01', name: '隐溪河河段', riverKey: 'river-yx', zoneKey: '', status: 'enabled', source: '工程档案河流补录' },
    { key: 'reach-sx-01', code: 'SX-01', name: '双溪河河段', riverKey: 'river-sx', zoneKey: '', status: 'enabled', source: '工程档案河流补录' },
    { key: 'reach-hhj-01', code: 'HHJ-01', name: '后横江河段', riverKey: 'river-hhj', zoneKey: '', status: 'enabled', source: '工程档案河流补录' },
    { key: 'reach-msb-01', code: 'MSB-01', name: '牟山北干河河段', riverKey: 'river-msb', zoneKey: '', status: 'enabled', source: '工程档案河流补录' },
  ]

  // 河区归属按原型示意：姚江干流三段暂划上/下姚江，其余河段仍待业务确认。
  const reaches = [
    { key: 'reach-yj-up', code: 'YJ-UP', name: '姚江干流上游河段', riverKey: 'river-yj', zoneKey: '', status: 'enabled', source: '水系目录' },
    { key: 'reach-yj-mid', code: 'YJ-MID', name: '姚江干流中游河段', riverKey: 'river-yj', zoneKey: '', status: 'enabled', source: '水系目录' },
    { key: 'reach-yj-dn', code: 'YJ-DN', name: '姚江干流下游河段', riverKey: 'river-yj', zoneKey: '', status: 'disabled', source: '水系目录' },
    { key: 'reach-ly-up', code: 'LY-UP', name: '梁辉溪上游河段', riverKey: 'river-ly', zoneKey: '', status: 'enabled', source: '水系目录' },
    { key: 'reach-cj-01', code: 'CJ-01', name: '慈江河段', riverKey: 'river-cj', zoneKey: '', status: 'enabled', source: '水系目录' },
    ...SUPPLEMENTAL_REACHES,
  ]

  // 河流/河段业务档案：来源于余姚市志、宁波市水利局公开资料及河道名录，
  // 未公开的长度字段保留空值，不臆造数值；河长姓名未公开，统一记为「属地河长」。
  const RIVER_PROFILE_DATA = {
    'river-yj': {
      lengthKm: 104.5,
      sourcePlace: '四明山夏家岭龙角山',
      mouth: '宁波三江口（汇入甬江）',
      originType: 'natural',
      hydrologyType: 'perennial',
      waterSystemLevel: 'main',
      functionTags: ['flood', 'waterSupply', 'irrigation', 'shipping', 'ecology', 'landscape'],
      adminRegionKeys: ['city'],
      manageUnit: '余姚市水利局',
      managementLevel: 'county',
    },
    'river-ly': {
      lengthKm: 11.11,
      sourcePlace: '梨洲街道南部山区',
      mouth: '姚江',
      originType: 'natural',
      hydrologyType: 'perennial',
      waterSystemLevel: 'primary',
      functionTags: ['flood', 'waterSupply', 'ecology'],
      adminRegionKeys: ['tw-lz'],
      manageUnit: '梁辉水库管理所',
      managementLevel: 'county',
    },
    'river-cj': {
      lengthKm: 28,
      sourcePlace: '镇海区小桃花岭',
      mouth: '丈亭三江口（汇入姚江）',
      originType: 'natural',
      hydrologyType: 'perennial',
      waterSystemLevel: 'primary',
      functionTags: ['flood', 'irrigation', 'shipping', 'ecology'],
      adminRegionKeys: ['city', 'tw-zt'],
      manageUnit: '余姚市河道管理中心',
      managementLevel: 'county',
    },
    'river-ln': {
      lengthKm: 4.69,
      sourcePlace: '梁弄镇百丈岗水库',
      mouth: '四明湖水库（下游经梁弄大溪汇入姚江）',
      originType: 'natural',
      hydrologyType: 'perennial',
      waterSystemLevel: 'primary',
      functionTags: ['flood', 'waterSupply', 'ecology', 'landscape'],
      adminRegionKeys: ['tw-ln'],
      manageUnit: '梁弄镇水利站',
      managementLevel: 'township',
    },
    'river-cjx': {
      lengthKm: 8.79,
      sourcePlace: '车厩水库上游山区',
      mouth: '姚江',
      originType: 'natural',
      hydrologyType: 'perennial',
      waterSystemLevel: 'primary',
      functionTags: ['flood', 'irrigation', 'ecology'],
      adminRegionKeys: ['tw-hmd'],
      manageUnit: '河姆渡镇水利站',
      managementLevel: 'township',
    },
    'river-lb': {
      lengthKm: 21.5,
      sourcePlace: '梨洲街道南黄',
      mouth: '浦口（汇入姚江）',
      originType: 'natural',
      hydrologyType: 'perennial',
      waterSystemLevel: 'primary',
      functionTags: ['flood', 'waterSupply', 'irrigation', 'ecology'],
      adminRegionKeys: ['tw-lb'],
      manageUnit: '陆埠镇水利站',
      managementLevel: 'township',
    },
    'river-yx': {
      lengthKm: 5.76,
      sourcePlace: '四明山',
      mouth: '姚江',
      originType: 'natural',
      hydrologyType: 'perennial',
      waterSystemLevel: 'primary',
      functionTags: ['flood', 'waterSupply', 'ecology', 'landscape'],
      adminRegionKeys: ['tw-dy'],
      manageUnit: '大隐镇水利站',
      managementLevel: 'township',
    },
    'river-sx': {
      sourcePlace: '四明山',
      mouth: '姚江',
      originType: 'natural',
      hydrologyType: 'perennial',
      waterSystemLevel: 'primary',
      functionTags: ['flood', 'irrigation', 'ecology'],
      adminRegionKeys: ['tw-dy'],
      manageUnit: '大隐镇水利站',
      managementLevel: 'township',
    },
    'river-hhj': {
      sourcePlace: '余姚城区河网',
      mouth: '姚江',
      originType: 'natural',
      hydrologyType: 'perennial',
      waterSystemLevel: 'primary',
      functionTags: ['flood', 'ecology', 'landscape'],
      adminRegionKeys: ['city'],
      manageUnit: '余姚市河道管理中心',
      managementLevel: 'county',
    },
    'river-msb': {
      sourcePlace: '牟山湖',
      mouth: '姚江',
      originType: 'artificial',
      hydrologyType: 'perennial',
      waterSystemLevel: 'primary',
      functionTags: ['flood', 'irrigation'],
      adminRegionKeys: ['city'],
      manageUnit: '牟山镇水利站',
      managementLevel: 'township',
    },
  }

  const REACH_PROFILE_DATA = {
    'reach-yj-up': { startPoint: '四明山夏家岭', endPoint: '余姚城区', adminRegionKey: 'city', leader: '属地河长', manageUnit: '余姚市河道管理中心' },
    'reach-yj-mid': { startPoint: '余姚城区', endPoint: '丈亭三江口', adminRegionKey: 'city', leader: '属地河长', manageUnit: '余姚市河道管理中心' },
    'reach-yj-dn': { startPoint: '丈亭三江口', endPoint: '大隐镇城山渡', adminRegionKey: 'city', leader: '属地河长', manageUnit: '余姚市河道管理中心' },
    'reach-ly-up': { startPoint: '梨洲街道南部山区', endPoint: '姚江汇入口', adminRegionKey: 'tw-lz', leader: '属地河长', manageUnit: '梁辉水库管理所' },
    'reach-cj-01': { startPoint: '余姚与慈溪交界', endPoint: '丈亭三江口', adminRegionKey: 'tw-zt', leader: '属地河长', manageUnit: '余姚市河道管理中心' },
    'reach-ln-01': { startPoint: '百丈岗水库', endPoint: '四明湖水库', adminRegionKey: 'tw-ln', leader: '属地河长', manageUnit: '梁弄镇水利站' },
    'reach-cjx-01': { startPoint: '车厩水库', endPoint: '姚江汇入口', adminRegionKey: 'tw-hmd', leader: '属地河长', manageUnit: '河姆渡镇水利站' },
    'reach-lb-01': { startPoint: '梨洲街道南黄', endPoint: '浦口（姚江汇入口）', adminRegionKey: 'tw-lb', leader: '属地河长', manageUnit: '陆埠镇水利站' },
    'reach-yx-01': { startPoint: '四明山', endPoint: '姚江汇入口', adminRegionKey: 'tw-dy', leader: '属地河长', manageUnit: '大隐镇水利站' },
    'reach-sx-01': { startPoint: '四明山', endPoint: '姚江汇入口', adminRegionKey: 'tw-dy', leader: '属地河长', manageUnit: '大隐镇水利站' },
    'reach-hhj-01': { startPoint: '余姚城区河网', endPoint: '姚江汇入口', adminRegionKey: 'city', leader: '属地河长', manageUnit: '余姚市河道管理中心' },
    'reach-msb-01': { startPoint: '牟山湖', endPoint: '姚江汇入口', adminRegionKey: 'city', leader: '属地河长', manageUnit: '牟山镇水利站' },
  }

  rivers.forEach((river) => {
    const profile = RIVER_PROFILE_DATA[river.key]
    if (profile) Object.assign(river, clone(profile))
  })
  reaches.forEach((reach) => {
    const profile = REACH_PROFILE_DATA[reach.key]
    if (profile) Object.assign(reach, clone(profile))
  })

  // 断面高程与警戒/保证水位取自业务提供的 13 处控制断面特征参数表（1985 国家高程基准）。
  // 该表未提供河底高程：按「警戒水位 − 1.14m」推算为原型示意值，正式数据须以实测断面为准；缺警戒的停用断面河底留空。
  // 原「北渡」「澄浪堰」堤顶为「/」：暂按同河段断面代表堤顶 4.13m 补齐以便绘制横剖面，正式须以实测替换。
  const SECTION_DISPLAY_NAMES = {
    'sec-yj-01': '典型断面01',
    'sec-yj-02': '典型断面02',
    'sec-yj-03': '典型断面03',
    'sec-yj-04': '典型断面04',
    'sec-yj-05': '典型断面05',
    'sec-yj-06': '典型断面06',
    'sec-yj-07': '典型断面07',
    'sec-yj-08': '典型断面08',
    'sec-yj-09': '典型断面09',
    'sec-yj-10': '典型断面10',
    'sec-yj-11': '典型断面11',
    'sec-yj-12': '典型断面12',
    'sec-yj-13': '典型断面13',
  }
  const SECTION_STATION_BINDINGS = {
    'sec-yj-01': [{ code: '7030BG08', name: '永思桥', purpose: '断面水位站', point: '雨量、水位、流量' }],
    'sec-yj-02': [{ code: '7031BG76', name: '菁江渡', purpose: '断面水位站', point: '水位' }],
    'sec-yj-03': [{ code: '70304100', name: '开丰桥', purpose: '断面水位站', point: '雨量、水位' }],
    'sec-yj-04': [{ code: '70304400', name: '余姚', purpose: '断面水位站', point: '水位、流量' }],
    'sec-yj-05': [{ code: '70304700', name: '蜀山大闸上', purpose: '断面水位站', point: '水位、流量' }],
    'sec-yj-06': [
      { code: '70304701', name: '蜀山大闸下', purpose: '断面水位站', point: '水位' },
      { code: '7030BG30', name: '蜀山大闸下', purpose: '断面水位站', point: '水位、流量' },
    ],
    'sec-yj-07': [{ code: '70311600', name: '丈亭', purpose: '断面水位站', point: '雨量、水位' }],
    'sec-yj-08': [{ code: '7031BG92', name: '河姆渡（姚江）', purpose: '断面水位站', point: '水位、流量' }],
    'sec-yj-09': [{ code: '73300115', name: '东山河闸下', purpose: '断面水位站', point: '水位' }],
    'sec-yj-10': [{ code: '70305000', name: '姚江大闸上', purpose: '断面水位站', point: '雨量、水位、流量' }],
    'sec-yj-11': [{ code: '70301200', name: '宁波', purpose: '断面水位站', point: '水位' }],
    'sec-yj-12': [{ code: '70300800', name: '北渡', purpose: '断面水位站', point: '水位、流量' }],
    'sec-yj-13': [{ code: '70301000', name: '澄浪堰', purpose: '断面水位站', point: '水位、流量' }],
  }
  const sections = [
    { key: 'sec-yj-01', code: 'DM-YJ-01', name: SECTION_DISPLAY_NAMES['sec-yj-01'], status: 'enabled', datum: '1985国家高程基准', source: '断面特征参数表', leftCrest: 4.11, rightCrest: 4.11, bed: 1.56, water: { warn: 2.7, ensure: 3.2 }, reachLinks: [], stations: clone(SECTION_STATION_BINDINGS['sec-yj-01']) },
    { key: 'sec-yj-02', code: 'DM-YJ-02', name: SECTION_DISPLAY_NAMES['sec-yj-02'], status: 'enabled', datum: '1985国家高程基准', source: '断面特征参数表', leftCrest: 4.13, rightCrest: 3.96, bed: 0.96, water: { warn: 2.1, ensure: 2.6 }, reachLinks: [], stations: clone(SECTION_STATION_BINDINGS['sec-yj-02']) },
    { key: 'sec-yj-03', code: 'DM-YJ-03', name: SECTION_DISPLAY_NAMES['sec-yj-03'], status: 'enabled', datum: '1985国家高程基准', source: '断面特征参数表', leftCrest: 4.13, rightCrest: 4.13, bed: 0.96, water: { warn: 2.1, ensure: 2.6 }, reachLinks: [], stations: clone(SECTION_STATION_BINDINGS['sec-yj-03']) },
    { key: 'sec-yj-04', code: 'DM-YJ-04', name: SECTION_DISPLAY_NAMES['sec-yj-04'], status: 'enabled', datum: '1985国家高程基准', source: '断面特征参数表', leftCrest: 4.13, rightCrest: 4.13, bed: 0.96, water: { warn: 2.1, ensure: 2.6 }, reachLinks: [], stations: clone(SECTION_STATION_BINDINGS['sec-yj-04']) },
    { key: 'sec-yj-05', code: 'DM-YJ-05', name: SECTION_DISPLAY_NAMES['sec-yj-05'], status: 'enabled', datum: '1985国家高程基准', source: '断面特征参数表', leftCrest: 4.13, rightCrest: 4.13, bed: 0.96, water: { warn: 2.1, ensure: 2.6 }, reachLinks: [], stations: clone(SECTION_STATION_BINDINGS['sec-yj-05']) },
    { key: 'sec-yj-06', code: 'DM-YJ-06', name: SECTION_DISPLAY_NAMES['sec-yj-06'], status: 'enabled', datum: '1985国家高程基准', source: '断面特征参数表', leftCrest: 4.13, rightCrest: 4.13, bed: 0.86, water: { warn: 2.0, ensure: 2.5 }, reachLinks: [], stations: clone(SECTION_STATION_BINDINGS['sec-yj-06']) },
    { key: 'sec-yj-07', code: 'DM-YJ-07', name: SECTION_DISPLAY_NAMES['sec-yj-07'], status: 'enabled', datum: '1985国家高程基准', source: '断面特征参数表', leftCrest: 3.73, rightCrest: 3.73, bed: 0.86, water: { warn: 2.0, ensure: 2.5 }, reachLinks: [], stations: clone(SECTION_STATION_BINDINGS['sec-yj-07']) },
    { key: 'sec-yj-08', code: 'DM-YJ-08', name: SECTION_DISPLAY_NAMES['sec-yj-08'], status: 'disabled', datum: '1985国家高程基准', source: '断面特征参数表', leftCrest: 3.69, rightCrest: 3.78, bed: null, water: { warn: null, ensure: null }, reachLinks: [], stations: clone(SECTION_STATION_BINDINGS['sec-yj-08']) },
    { key: 'sec-yj-09', code: 'DM-YJ-09', name: SECTION_DISPLAY_NAMES['sec-yj-09'], status: 'disabled', datum: '1985国家高程基准', source: '断面特征参数表', leftCrest: 3.69, rightCrest: 3.78, bed: null, water: { warn: null, ensure: null }, reachLinks: [], stations: clone(SECTION_STATION_BINDINGS['sec-yj-09']) },
    { key: 'sec-yj-10', code: 'DM-YJ-10', name: SECTION_DISPLAY_NAMES['sec-yj-10'], status: 'enabled', datum: '1985国家高程基准', source: '断面特征参数表', leftCrest: 3.73, rightCrest: 3.87, bed: 0.86, water: { warn: 2.0, ensure: 2.6 }, reachLinks: [], stations: clone(SECTION_STATION_BINDINGS['sec-yj-10']) },
    { key: 'sec-yj-11', code: 'DM-YJ-11', name: SECTION_DISPLAY_NAMES['sec-yj-11'], status: 'enabled', datum: '1985国家高程基准', source: '断面特征参数表', leftCrest: 4.13, rightCrest: 4.13, bed: 1.36, water: { warn: 2.5, ensure: 3.0 }, reachLinks: [], stations: clone(SECTION_STATION_BINDINGS['sec-yj-11']) },
    { key: 'sec-yj-12', code: 'DM-YJ-12', name: SECTION_DISPLAY_NAMES['sec-yj-12'], status: 'enabled', datum: '1985国家高程基准', source: '断面特征参数表', leftCrest: 4.13, rightCrest: 4.13, bed: 1.26, water: { warn: 2.4, ensure: 3.4 }, reachLinks: [], stations: clone(SECTION_STATION_BINDINGS['sec-yj-12']) },
    { key: 'sec-yj-13', code: 'DM-YJ-13', name: SECTION_DISPLAY_NAMES['sec-yj-13'], status: 'enabled', datum: '1985国家高程基准', source: '断面特征参数表', leftCrest: 4.13, rightCrest: 4.13, bed: 1.36, water: { warn: 2.5, ensure: 3.0 }, reachLinks: [], stations: clone(SECTION_STATION_BINDINGS['sec-yj-13']) },
  ]

  // 断面—河段与河区归属为原型示意：按姚江干流沿程顺序挂接上下游河段，精确桩号与区划待业务确认。
  const SECTION_REACH_DEMO = {
    'sec-yj-01': 'reach-yj-up',
    'sec-yj-02': 'reach-yj-up',
    'sec-yj-03': 'reach-yj-up',
    'sec-yj-04': 'reach-yj-up',
    'sec-yj-05': 'reach-yj-mid',
    'sec-yj-06': 'reach-yj-mid',
    'sec-yj-07': 'reach-yj-mid',
    'sec-yj-08': 'reach-yj-dn',
    'sec-yj-09': 'reach-yj-mid',
    'sec-yj-10': 'reach-yj-dn',
    'sec-yj-11': 'reach-yj-dn',
  }
  sections.forEach((section) => {
    const reachKey = SECTION_REACH_DEMO[section.key]
    if (reachKey && !(section.reachLinks || []).length) section.reachLinks = [{ reachKey: reachKey, stake: '', role: '沿程断面' }]
  })
  const REACH_ZONE_DEMO = { 'reach-yj-up': 'zone-syj', 'reach-yj-mid': 'zone-xyj', 'reach-yj-dn': 'zone-xyj' }
  reaches.forEach((reach) => {
    if (REACH_ZONE_DEMO[reach.key] && !reach.zoneKey) reach.zoneKey = REACH_ZONE_DEMO[reach.key]
  })

  // 河区目录：余姚市 6 个河区（编码取自用户提供的河区目录，hq-5 未在目录中出现）。
  // 按最新业务要求，6 个河区统一划归姚江流域（甬江流域下子流域）；乡镇、河段归属仍待业务确认。
  const riverZones = [
    { key: 'zone-yxb', code: '330281_hq-0', name: '姚西北区', subBasinKey: 'sub-yao', status: 'enabled', source: '河区档案', townshipKeys: [], reachKeys: [] },
    { key: 'zone-xyj', code: '330281_hq-1', name: '下姚江', subBasinKey: 'sub-yao', status: 'enabled', source: '河区档案', townshipKeys: [], reachKeys: [] },
    { key: 'zone-sms', code: '330281_hq-2', name: '四明山区', subBasinKey: 'sub-yao', status: 'enabled', source: '河区档案', townshipKeys: [], reachKeys: [] },
    { key: 'zone-nbs', code: '330281_hq-3', name: '南部山区', subBasinKey: 'sub-yao', status: 'enabled', source: '河区档案', townshipKeys: [], reachKeys: [] },
    { key: 'zone-xsh', code: '330281_hq-4', name: '西上河区', subBasinKey: 'sub-yao', status: 'enabled', source: '河区档案', townshipKeys: [], reachKeys: [] },
    { key: 'zone-syj', code: '330281_hq-6', name: '上姚江', subBasinKey: 'sub-yao', status: 'enabled', source: '河区档案', townshipKeys: [], reachKeys: [] },
  ]

  const spatialZones = [
    {
      key: 'pz-ms',
      code: 'PZ-MS',
      name: '牟山湖片区',
      zoneType: '分区',
      parentKey: '',
      status: 'enabled',
      stations: [{ name: '牟山湖水位站', purpose: '内河水位', point: '湖心测点' }],
    },
    {
      key: 'pz-yy',
      code: 'WY-01',
      name: '姚江城区分区',
      zoneType: '分区',
      parentKey: 'pz-ms',
      status: 'enabled',
      stations: [{ name: '城区排涝站', purpose: '内涝水位', point: '排涝测点' }],
    },
  ]

  const engineeringSpatial = {
    '1': {
      id: '1',
      name: '四明湖水库',
      type: 'reservoir',
      townshipKey: 'tw-ln',
      riverZoneKey: '',
      reachLinks: [
        { reachKey: 'reach-yj-up', role: '库区回水影响段', source: '工程档案' },
        { reachKey: 'reach-yj-mid', role: '下游衔接段', source: '工程档案' },
      ],
    },
  }

  function byKey(list, key) {
    return (list || []).find((item) => item.key === key) || null
  }

  function uniqueKeys(list) {
    return (list || []).filter((key, index, arr) => key && arr.indexOf(key) === index)
  }

  // 河流关联河区或子流域时，上级归属只在读取时推导，不重复写入直接关联字段。
  function riverEffectiveBasinKeys(river) {
    if (!river) return []
    const keys = []
    ;(river.basinKeys || []).forEach((key) => keys.push(key))
    ;(river.subBasinKeys || []).forEach((key) => {
      const sub = byKey(subBasins, key)
      if (sub && sub.basinKey) keys.push(sub.basinKey)
    })
    ;(river.riverZoneKeys || []).forEach((key) => {
      const zone = byKey(riverZones, key)
      const sub = zone && byKey(subBasins, zone.subBasinKey)
      if (sub && sub.basinKey) keys.push(sub.basinKey)
    })
    return uniqueKeys(keys)
  }

  function riverEffectiveSubBasinKeys(river) {
    if (!river) return []
    const keys = []
    ;(river.subBasinKeys || []).forEach((key) => keys.push(key))
    ;(river.riverZoneKeys || []).forEach((key) => {
      const zone = byKey(riverZones, key)
      if (zone && zone.subBasinKey) keys.push(zone.subBasinKey)
    })
    return uniqueKeys(keys)
  }

  function riverEffectiveZoneKeys(river) {
    return uniqueKeys((river && river.riverZoneKeys) || [])
  }

  function riversLinkedTo(level, key) {
    if (!key) return []
    return rivers.filter((river) => {
      if (level === 'basin') return riverEffectiveBasinKeys(river).indexOf(key) >= 0
      if (level === 'subBasin') return riverEffectiveSubBasinKeys(river).indexOf(key) >= 0
      if (level === 'riverZone') return (river.riverZoneKeys || []).indexOf(key) >= 0
      return false
    })
  }

  // 自动上级：子流域→流域、河区→子流域→流域；河区未归属子流域时返回待完善提示。
  function riverAutoParents(river) {
    const tags = []
    const orphanZones = []
    const add = (level, key) => {
      const list = level === 'basin' ? basins : subBasins
      const item = byKey(list, key)
      if (!item) return
      if (tags.some((tag) => tag.level === level && tag.key === key)) return
      tags.push({ level, key, label: (level === 'basin' ? '流域：' : '子流域：') + item.name })
    }
    ;((river && river.subBasinKeys) || []).forEach((key) => {
      const sub = byKey(subBasins, key)
      if (sub && sub.basinKey) add('basin', sub.basinKey)
    })
    ;((river && river.riverZoneKeys) || []).forEach((key) => {
      const zone = byKey(riverZones, key)
      if (!zone) return
      const sub = zone.subBasinKey ? byKey(subBasins, zone.subBasinKey) : null
      if (!sub) {
        orphanZones.push(zone.name)
        return
      }
      add('subBasin', sub.key)
      if (sub.basinKey) add('basin', sub.basinKey)
    })
    return { tags, orphanZones }
  }

  function riverLineageText(river) {
    if (!river) return '—'
    const names = []
    const push = (list, key) => {
      const item = byKey(list, key)
      if (item && item.name && names.indexOf(item.name) === -1) names.push(item.name)
    }
    riverEffectiveBasinKeys(river).forEach((key) => push(basins, key))
    riverEffectiveSubBasinKeys(river).forEach((key) => push(subBasins, key))
    riverEffectiveZoneKeys(river).forEach((key) => push(riverZones, key))
    return names.length ? names.join(' · ') : '—'
  }

  function statusText(status) {
    return (STATUS[status] || STATUS.enabled).label
  }

  /**
   * 详情／编辑共用字段 schema。
   * editable=true 出现在表单；detailOnly 仅详情只读；formReadonly 表单只读展示。
   */
  const FIELD_SCHEMAS = {
    township: [
      { key: 'name', label: '名称', type: 'text', editable: false, detailOnly: true },
      { key: 'code', label: '编码', type: 'text', editable: false, detailOnly: true },
      { key: 'catalogType', label: '目录类型', type: 'catalogType', editable: false, detailOnly: true },
      { key: 'parentAdmin', label: '上级行政区', type: 'text', editable: false, detailOnly: true },
      { key: 'source', label: '来源', type: 'text', editable: false, detailOnly: true },
      { key: 'status', label: '状态', type: 'status', editable: false, detailOnly: true },
    ],
    basin: [
      { key: 'name', label: '名称', type: 'text', required: true, editable: false, formReadonly: true },
      { key: 'code', label: '编码', type: 'text', required: true, editable: false, formReadonly: true },
      { key: 'status', label: '状态', type: 'status', editable: true },
      { key: 'source', label: '来源', type: 'text', editable: true },
      { key: 'linkedRivers', label: '关联河流', type: 'linkedRivers', detailOnly: true, span: 24 },
    ],
    subBasin: [
      { key: 'name', label: '名称', type: 'text', required: true, editable: true },
      { key: 'code', label: '编码', type: 'text', required: true, editable: true },
      { key: 'basinKey', label: '所属流域', type: 'select', options: 'basin', required: true, editable: true },
      { key: 'status', label: '状态', type: 'status', editable: true },
      { key: 'source', label: '来源', type: 'text', editable: true },
      { key: 'linkedRivers', label: '关联河流', type: 'linkedRivers', detailOnly: true, span: 24 },
    ],
    river: [
      { key: 'name', label: '名称', type: 'text', required: true, editable: true },
      { key: 'code', label: '编码', type: 'text', required: true, editable: true },
      { key: 'basinKeys', label: '直接关联流域', type: 'multi', options: 'basin', editable: true, span: 24 },
      { key: 'subBasinKeys', label: '直接关联子流域', type: 'multi', options: 'subBasin', editable: true, span: 24 },
      { key: 'riverZoneKeys', label: '直接关联河区', type: 'multi', options: 'riverZone', editable: true, span: 24 },
      { key: 'riverParents', label: '自动关联上级', type: 'riverParents', formReadonly: true, detailOnly: true, span: 24 },
      { key: 'status', label: '状态', type: 'status', editable: true },
      { key: 'source', label: '来源', type: 'text', editable: true },
    ],
    reach: [
      { key: 'name', label: '名称', type: 'text', required: true, editable: true },
      { key: 'code', label: '编码', type: 'text', required: true, editable: true },
      { key: 'riverKey', label: '所属河流', type: 'select', options: 'river', required: true, editable: true },
      { key: 'zoneKey', label: '所属河区', type: 'zoneRef', editable: false, formReadonly: true },
      { key: 'status', label: '状态', type: 'status', editable: true },
      { key: 'source', label: '来源', type: 'text', editable: true },
    ],
    section: [
      { key: 'name', label: '断面名称', type: 'text', required: true, editable: true },
      { key: 'code', label: '编码', type: 'text', required: true, editable: true },
      { key: 'datum', label: '高程基准', type: 'text', editable: true },
      { key: 'status', label: '状态', type: 'status', editable: true },
      { key: 'bed', label: '河底高程（m）', type: 'number', editable: true },
      { key: 'source', label: '来源', type: 'text', editable: true },
      { key: 'reachLinks', label: '关联河段', type: 'reachLinks', editable: true, span: 24 },
      { key: 'water', label: '水位界线', type: 'water', editable: true, span: 24 },
      { key: 'stations', label: '站点引用', type: 'stations', editable: true, span: 24 },
    ],
    riverZone: [
      { key: 'name', label: '名称', type: 'text', required: true, editable: true },
      { key: 'code', label: '编码', type: 'text', required: true, editable: true },
      { key: 'subBasinKey', label: '所属子流域', type: 'select', options: 'subBasin', editable: true },
      { key: 'townshipKeys', label: '覆盖乡镇', type: 'multi', options: 'township', editable: true, span: 24 },
      { key: 'status', label: '状态', type: 'status', editable: true },
      { key: 'source', label: '来源', type: 'text', editable: true },
      { key: 'linkedRivers', label: '关联河流', type: 'linkedRivers', detailOnly: true, span: 24 },
    ],
    spatialZone: [
      { key: 'name', label: '名称', type: 'text', required: true, editable: true },
      { key: 'code', label: '编码', type: 'text', required: true, editable: true },
      { key: 'parentKey', label: '上级分区', type: 'select', options: 'spatialZone', editable: true },
      { key: 'status', label: '状态', type: 'status', editable: true },
      { key: 'stations', label: '站点引用', type: 'stations', editable: true, span: 24 },
    ],
  }

  function fieldsOf(entity, mode) {
    const list = FIELD_SCHEMAS[entity] || []
    if (mode === 'form') return list.filter((f) => f.editable || f.formReadonly)
    return list.slice()
  }

  function href(entity, view, query) {
    const files = FILES[entity]
    if (!files) return '#'
    if (entity === 'river' && (view === 'detail' || view === 'create' || view === 'edit')) {
      const file = files[view] || files.list
      const params = new URLSearchParams(query || {})
      const qs = params.toString()
      return './' + file + (qs ? '?' + qs : '')
    }
    if (entity === 'section') {
      const params = new URLSearchParams(query || {})
      return './' + (files[view] || files.list) + (params.size ? '?' + params.toString() : '')
    }
    // 无复杂流程时，详情／表单回落到列表宿主 + panel 参数
    if (view === 'detail' || view === 'create' || view === 'edit') {
      const listEntity = entity === 'subBasin' ? 'basin' : entity === 'reach' ? 'river' : entity
      const listFile = (FILES[listEntity] && FILES[listEntity].list) || files.list
      const params = new URLSearchParams(query || {})
      params.set('panel', view === 'create' ? 'create' : view)
      if (view !== 'create' && !params.get('id') && query && query.id) params.set('id', query.id)
      if (entity === 'subBasin' || entity === 'reach' || entity === 'riverZone') params.set('child', entity)
      const qs = params.toString()
      return './' + listFile + (qs ? '?' + qs : '')
    }
    const file = files[view] || files.list
    if (!file) return '#'
    const params = new URLSearchParams(query || {})
    const qs = params.toString()
    return './' + file + (qs ? '?' + qs : '')
  }

  function query() {
    return new URLSearchParams(global.location.search)
  }

  function listStateKey(entity) {
    return 'spatial-list-state:' + entity
  }

  function saveListState(entity, state) {
    try {
      sessionStorage.setItem(listStateKey(entity), JSON.stringify(state || {}))
    } catch (e) { /* ignore */ }
  }

  function loadListState(entity) {
    try {
      return JSON.parse(sessionStorage.getItem(listStateKey(entity)) || '{}')
    } catch (e) {
      return {}
    }
  }

  function publicCode(code) {
    if (!code || code === '待来源核定') return ''
    return code
  }

  function matchKeyword(item, keyword) {
    if (!keyword) return true
    const text = String(keyword).trim().toLowerCase()
    if (!text) return true
    const stationFields = Array.isArray(item.stations)
      ? item.stations.flatMap((s) => [s && s.name, s && s.code])
      : []
    return [item.name, publicCode(item.code), ...stationFields].some((v) => String(v || '').toLowerCase().includes(text))
  }

  function matchStatus(item, status) {
    if (!status) return true
    return item.status === status
  }

  const store = {
    STATUS,
    FILES,
    PAGE_KEYS,
    TYPE_LABEL,
    FIELD_SCHEMAS,
    data: {
      administrativeRoot,
      townships,
      basins,
      subBasins,
      rivers,
      reaches,
      sections,
      riverZones,
      spatialZones,
      engineeringSpatial,
    },
    clone,
    administrativeRegions,
    administrativeParent,
    administrativeTree,
    AdministrativeSelect,
    publicCode,
    byKey,
    riverEffectiveBasinKeys,
    riverEffectiveSubBasinKeys,
    riverEffectiveZoneKeys,
    riversLinkedTo,
    riverAutoParents,
    riverLineageText,
    statusText,
    fieldsOf,
    href,
    query,
    saveListState,
    loadListState,
    matchKeyword,
    matchStatus,
    nameOf(entity, key) {
      const map = {
        township: administrativeRegions(),
        basin: basins,
        subBasin: subBasins,
        river: rivers,
        reach: reaches,
        section: sections,
        riverZone: riverZones,
        spatialZone: spatialZones,
      }
      const item = byKey(map[entity] || [], key)
      return item ? item.name : '—'
    },
    options(entity, filterFn) {
      const map = {
        township: townships,
        basin: basins,
        subBasin: subBasins,
        river: rivers,
        reach: reaches,
        section: sections,
        riverZone: riverZones,
        spatialZone: spatialZones,
      }
      let list = (map[entity] || []).slice()
      if (typeof filterFn === 'function') list = list.filter(filterFn)
      return list.map((item) => ({
        label: item.name + (publicCode(item.code) ? '（' + publicCode(item.code) + '）' : ''),
        value: item.key,
        disabled: !!item._disabled,
        tag: item._tag || '',
      }))
    },
    formatWater(value) {
      if (value === null || value === undefined || value === '') return '—'
      return Number(value).toFixed(2) + ' m'
    },
    syncStationSectionBinding(station, nextSectionKey) {
      if (!station || !station.code) return
      const code = String(station.code)
      const name = String(station.name || code)
      const point = String(station.pointText || '水位')
      sections.forEach((section) => {
        if (!Array.isArray(section.stations)) section.stations = []
        const filtered = section.stations.filter((s) => !(s && ((s.code && s.code === code) || (!s.code && s.name === name))))
        if (section.key === nextSectionKey) {
          filtered.push({ code, name, purpose: '断面水位站', point })
        }
        section.stations = filtered
      })
      persistRecords()
    },
    persistRecords,
  }

  const RECORD_KEY = 'yy.spatial.v1.records'
  const RECORD_LISTS = ['townships', 'basins', 'subBasins', 'rivers', 'reaches', 'sections', 'riverZones', 'spatialZones']
  // 结构版本：5 = 八大流域 + 姚江挂甬江 + 删除三个原子流域 + 补齐河流/河段 + 河流业务档案与单归属。
  // 结构版本：6 = 控制断面说明字段脱敏为「通用断面-编号」。
  // 结构版本：7 = 录入 13 处控制断面真实测站名称并建立与水雨情测站台账的双向关联。
  // 结构版本：8 = 13 处控制断面统一按「典型断面01~13」命名规范更新。
  const STRUCTURE_VERSION = 8

  function readStored(key) {
    try {
      const raw = localStorage.getItem(key)
      return raw ? JSON.parse(raw) : null
    } catch (error) {
      return null
    }
  }

  function replaceList(target, next) {
    if (!Array.isArray(next)) return
    target.splice(0, target.length, ...next)
  }

  function persistRecords() {
    const snapshot = {
      structureVersion: STRUCTURE_VERSION,
      administrativeRoot: clone(administrativeRoot),
      engineeringSpatial: clone(engineeringSpatial),
    }
    RECORD_LISTS.forEach((name) => {
      snapshot[name] = clone(store.data[name])
    })
    try {
      localStorage.setItem(RECORD_KEY, JSON.stringify(snapshot))
    } catch (error) {
      /* 存储不可用时保留当前页内存数据 */
    }
    return snapshot
  }

  // 兼容旧版本地存档：补齐河流跨层级关联字段与河区所属子流域。
  function normalizeRecords() {
    store.data.rivers.forEach((river) => {
      if (!Array.isArray(river.basinKeys)) river.basinKeys = []
      if (!Array.isArray(river.subBasinKeys)) river.subBasinKeys = []
      if (!Array.isArray(river.riverZoneKeys)) river.riverZoneKeys = []
    })
    store.data.riverZones.forEach((zone) => {
      if (typeof zone.subBasinKey !== 'string') zone.subBasinKey = ''
    })
  }

  // 旧存档一次性迁移：八大流域，姚江挂甬江，删除三个原子流域，补齐工程档案缺失河流/河段。
  function migrateBasinStructure() {
    const deletedSubBasins = ['sub-sm', 'sub-sy', 'sub-cj']
    replaceList(basins, clone(PROVINCIAL_BASINS))

    const yaoSub = byKey(subBasins, 'sub-yao')
    if (yaoSub) Object.assign(yaoSub, { basinKey: 'basin-yj' })
    else subBasins.unshift({ key: 'sub-yao', code: 'YJ-SB-00', name: '姚江流域', basinKey: 'basin-yj', status: 'enabled', source: '浙江省八大流域' })
    replaceList(subBasins, subBasins.filter((sub) => deletedSubBasins.indexOf(sub.key) < 0))
    subBasins.forEach((sub) => {
      if (sub.basinKey === 'basin-yao' || sub.basinKey === 'basin-cj') sub.basinKey = 'basin-yj'
    })

    SUPPLEMENTAL_RIVERS.forEach((river) => {
      if (!byKey(rivers, river.key)) rivers.push(clone(river))
    })
    SUPPLEMENTAL_REACHES.forEach((reach) => {
      if (!byKey(reaches, reach.key)) reaches.push(clone(reach))
    })

    // 河流改为单一归属：优先保留河区，其次子流域，最后流域。
    rivers.forEach((river) => {
      const zoneKey = (river.riverZoneKeys || [])[0]
      const subKey = (river.subBasinKeys || [])[0]
      const basinKey = (river.basinKeys || [])[0]
      if (zoneKey) {
        river.basinKeys = []
        river.subBasinKeys = []
        river.riverZoneKeys = [zoneKey]
      } else if (subKey) {
        river.basinKeys = []
        river.subBasinKeys = [subKey]
        river.riverZoneKeys = []
      } else if (basinKey) {
        river.basinKeys = [basinKey]
        river.subBasinKeys = []
        river.riverZoneKeys = []
      }
    })

    // 仅补空字段，保留用户已维护的业务档案。
    rivers.forEach((river) => {
      const profile = RIVER_PROFILE_DATA[river.key]
      if (!profile) return
      Object.keys(profile).forEach((key) => {
        const value = river[key]
        const blank = value === undefined || value === null || value === '' || (Array.isArray(value) && !value.length)
        if (blank) river[key] = clone(profile[key])
      })
    })
    reaches.forEach((reach) => {
      const profile = REACH_PROFILE_DATA[reach.key]
      if (!profile) return
      Object.keys(profile).forEach((key) => {
        const value = reach[key]
        const blank = value === undefined || value === null || value === ''
        if (blank) reach[key] = clone(profile[key])
      })
    })

    const originalZoneKeys = ['zone-yxb', 'zone-xyj', 'zone-sms', 'zone-nbs', 'zone-xsh', 'zone-syj']
    riverZones.forEach((zone) => {
      if (originalZoneKeys.indexOf(zone.key) >= 0 || deletedSubBasins.indexOf(zone.subBasinKey) >= 0) zone.subBasinKey = 'sub-yao'
    })

    rivers.forEach((river) => {
      river.basinKeys = uniqueKeys((river.basinKeys || []).map((key) => (
        key === 'basin-yao' || key === 'basin-cj' ? 'basin-yj' : key
      )))
      river.subBasinKeys = uniqueKeys((river.subBasinKeys || []).map((key) => (
        deletedSubBasins.indexOf(key) >= 0 ? 'sub-yao' : key
      )))
    })

    Object.keys(engineeringSpatial).forEach((id) => {
      const item = engineeringSpatial[id]
      if (!item) return
      if (item.basinKey === 'basin-yao' || item.basinKey === 'basin-cj') item.basinKey = 'basin-yj'
      if (deletedSubBasins.indexOf(item.subBasinKey) >= 0) item.subBasinKey = 'sub-yao'
    })
    // 清理旧层级下保存的展开键与筛选项，避免首屏引用已删除的流域键。
    try {
      Object.keys(sessionStorage).forEach((key) => {
        if (key.indexOf('spatial-list-state:') === 0) sessionStorage.removeItem(key)
      })
    } catch (error) {
      /* 存储不可用时忽略 */
    }
    migrateSectionDisplayNames()
    persistRecords()
  }

  function migrateSectionDisplayNames() {
    sections.forEach((section) => {
      const nextName = SECTION_DISPLAY_NAMES[section.key]
      if (nextName) section.name = nextName
      if (section.source === '用户提供断面表（2026-11-28）') section.source = '断面特征参数表'
      const presetStations = SECTION_STATION_BINDINGS[section.key]
      if (presetStations && (!Array.isArray(section.stations) || !section.stations.length)) {
        section.stations = clone(presetStations)
      }
    })
  }

  function hydrateRecords() {
    const saved = readStored(RECORD_KEY)
    if (saved && typeof saved === 'object') {
      if (saved.administrativeRoot) Object.assign(administrativeRoot, saved.administrativeRoot)
      if (saved.engineeringSpatial && typeof saved.engineeringSpatial === 'object') {
        Object.keys(engineeringSpatial).forEach((key) => { delete engineeringSpatial[key] })
        Object.assign(engineeringSpatial, saved.engineeringSpatial)
      }
      RECORD_LISTS.forEach((name) => replaceList(store.data[name], saved[name]))
      normalizeRecords()
      const savedVersion = Number(saved.structureVersion || 1)
      if (savedVersion < 5) migrateBasinStructure()
      else if (savedVersion < STRUCTURE_VERSION) {
        migrateSectionDisplayNames()
        persistRecords()
      }
      return
    }
    const legacy = readStored('spatial-control-sections-page-v3')
    if (Array.isArray(legacy)) {
      const valid = legacy.filter((row) => row && typeof row.key === 'string' && row.water && typeof row.water === 'object')
      if (valid.length || legacy.length === 0) {
        replaceList(sections, valid)
        migrateSectionDisplayNames()
        persistRecords()
      }
    }
    normalizeRecords()
  }

  hydrateRecords()
  store.reload = hydrateRecords

  global.SpatialArchive = store
})(window)
