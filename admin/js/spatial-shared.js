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
      list: 'river-zone-archives.html',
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
    waterMap: { list: 'water-map.html' },
  }

  const PAGE_KEYS = {
    township: 'spatial/township',
    basin: 'spatial/basin',
    subBasin: 'spatial/basin',
    river: 'spatial/river',
    reach: 'spatial/river',
    section: 'spatial/section',
    riverZone: 'spatial/river-zone',
    spatialZone: 'spatial/zones',
    waterMap: 'water/map',
  }

  const TYPE_LABEL = {
    township: '乡镇',
    street: '街道',
    basin: '流域',
    subBasin: '子流域',
    river: '河流',
    reach: '河段',
    section: '控制断面',
    riverZone: '河区',
    spatialZone: '分区／圩区',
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

  const basins = [
    { key: 'basin-yao', code: 'YA-00', name: '姚江流域', status: 'enabled', source: '水系目录', remark: '' },
    { key: 'basin-cj', code: 'CJ-00', name: '慈江流域', status: 'enabled', source: '水系目录', remark: '' },
  ]

  const subBasins = [
    { key: 'sub-sm', code: 'SM-01', name: '四明山北部子流域', basinKey: 'basin-yao', status: 'enabled', source: '水系目录' },
    { key: 'sub-sy', code: 'SY-01', name: '上虞余姚过渡子流域', basinKey: 'basin-yao', status: 'disabled', source: '水系目录' },
    { key: 'sub-cj', code: 'CJ-SB-01', name: '慈江干流子流域', basinKey: 'basin-cj', status: 'enabled', source: '水系目录' },
  ]

  const rivers = [
    { key: 'river-yj', code: 'YJ-00', name: '姚江干流', subBasinKeys: ['sub-sm'], status: 'enabled', source: '水系目录' },
    { key: 'river-ly', code: 'LY-00', name: '梁辉溪', subBasinKeys: ['sub-sm'], status: 'disabled', source: '水系目录' },
    { key: 'river-cj', code: 'CJ-R-00', name: '慈江', subBasinKeys: ['sub-cj', 'sub-sy'], status: 'enabled', source: '水系目录' },
  ]

  // 河区归属按原型示意：姚江干流三段暂划上/下姚江，其余河段仍待业务确认。
  const reaches = [
    { key: 'reach-yj-up', code: 'YJ-UP', name: '姚江干流上游河段', riverKey: 'river-yj', zoneKey: '', status: 'enabled', source: '水系目录' },
    { key: 'reach-yj-mid', code: 'YJ-MID', name: '姚江干流中游河段', riverKey: 'river-yj', zoneKey: '', status: 'enabled', source: '水系目录' },
    { key: 'reach-yj-dn', code: 'YJ-DN', name: '姚江干流下游河段', riverKey: 'river-yj', zoneKey: '', status: 'disabled', source: '水系目录' },
    { key: 'reach-ly-up', code: 'LY-UP', name: '梁辉溪上游河段', riverKey: 'river-ly', zoneKey: '', status: 'enabled', source: '水系目录' },
    { key: 'reach-cj-01', code: 'CJ-01', name: '慈江河段', riverKey: 'river-cj', zoneKey: '', status: 'enabled', source: '水系目录' },
  ]

  // 断面数据取自用户 2026-11-28 提供的断面表（左/右堤顶高程、警戒、保证、启用状态）。
  // 该表未提供河底高程：按「警戒水位 − 1.14m」推算为原型示意值，正式数据须以实测断面为准；缺警戒的停用断面河底留空。
  // 北渡、澄浪堰原表堤顶为「/」：暂按同河段断面代表堤顶 4.13m 补齐，同样为示意值，正式须以实测替换。
  const sections = [
    { key: 'sec-yj-01', code: 'DM-YJ-01', name: '永思桥', status: 'enabled', datum: '1985国家高程基准', source: '用户提供断面表（2026-11-28）', leftCrest: 4.11, rightCrest: 4.11, bed: 1.56, water: { warn: 2.7, ensure: 3.2 }, reachLinks: [], stations: [] },
    { key: 'sec-yj-02', code: 'DM-YJ-02', name: '青江渡', status: 'enabled', datum: '1985国家高程基准', source: '用户提供断面表（2026-11-28）', leftCrest: 4.13, rightCrest: 3.96, bed: 0.96, water: { warn: 2.1, ensure: 2.6 }, reachLinks: [], stations: [] },
    { key: 'sec-yj-03', code: 'DM-YJ-03', name: '开丰桥', status: 'enabled', datum: '1985国家高程基准', source: '用户提供断面表（2026-11-28）', leftCrest: 4.13, rightCrest: 4.13, bed: 0.96, water: { warn: 2.1, ensure: 2.6 }, reachLinks: [], stations: [] },
    { key: 'sec-yj-04', code: 'DM-YJ-04', name: '余姚', status: 'enabled', datum: '1985国家高程基准', source: '用户提供断面表（2026-11-28）', leftCrest: 4.13, rightCrest: 4.13, bed: 0.96, water: { warn: 2.1, ensure: 2.6 }, reachLinks: [], stations: [] },
    { key: 'sec-yj-05', code: 'DM-YJ-05', name: '蜀山闸上', status: 'enabled', datum: '1985国家高程基准', source: '用户提供断面表（2026-11-28）', leftCrest: 4.13, rightCrest: 4.13, bed: 0.96, water: { warn: 2.1, ensure: 2.6 }, reachLinks: [], stations: [] },
    { key: 'sec-yj-06', code: 'DM-YJ-06', name: '蜀山闸下', status: 'enabled', datum: '1985国家高程基准', source: '用户提供断面表（2026-11-28）', leftCrest: 4.13, rightCrest: 4.13, bed: 0.86, water: { warn: 2.0, ensure: 2.5 }, reachLinks: [], stations: [] },
    { key: 'sec-yj-07', code: 'DM-YJ-07', name: '丈亭', status: 'enabled', datum: '1985国家高程基准', source: '用户提供断面表（2026-11-28）', leftCrest: 3.73, rightCrest: 3.73, bed: 0.86, water: { warn: 2.0, ensure: 2.5 }, reachLinks: [], stations: [] },
    { key: 'sec-yj-08', code: 'DM-YJ-08', name: '河姆渡', status: 'disabled', datum: '1985国家高程基准', source: '用户提供断面表（2026-11-28）', leftCrest: 3.69, rightCrest: 3.78, bed: null, water: { warn: null, ensure: null }, reachLinks: [], stations: [] },
    { key: 'sec-yj-09', code: 'DM-YJ-09', name: '东山河闸下', status: 'disabled', datum: '1985国家高程基准', source: '用户提供断面表（2026-11-28）', leftCrest: 3.69, rightCrest: 3.78, bed: null, water: { warn: null, ensure: null }, reachLinks: [], stations: [] },
    { key: 'sec-yj-10', code: 'DM-YJ-10', name: '姚江大闸', status: 'enabled', datum: '1985国家高程基准', source: '用户提供断面表（2026-11-28）', leftCrest: 3.73, rightCrest: 3.87, bed: 0.86, water: { warn: 2.0, ensure: 2.6 }, reachLinks: [], stations: [] },
    { key: 'sec-yj-11', code: 'DM-YJ-11', name: '宁波三江口', status: 'enabled', datum: '1985国家高程基准', source: '用户提供断面表（2026-11-28）', leftCrest: 4.13, rightCrest: 4.13, bed: 1.36, water: { warn: 2.5, ensure: 3.0 }, reachLinks: [], stations: [] },
    { key: 'sec-yj-12', code: 'DM-YJ-12', name: '北渡', status: 'enabled', datum: '1985国家高程基准', source: '用户提供断面表（2026-11-28）', leftCrest: 4.13, rightCrest: 4.13, bed: 1.26, water: { warn: 2.4, ensure: 3.4 }, reachLinks: [], stations: [] },
    { key: 'sec-yj-13', code: 'DM-YJ-13', name: '澄浪堰', status: 'enabled', datum: '1985国家高程基准', source: '用户提供断面表（2026-11-28）', leftCrest: 4.13, rightCrest: 4.13, bed: 1.36, water: { warn: 2.5, ensure: 3.0 }, reachLinks: [], stations: [] },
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
  // 河区与乡镇、河段的归属关系未提供，townshipKeys／reachKeys 留空待业务确认。
  const riverZones = [
    { key: 'zone-yxb', code: '330281_hq-0', name: '姚西北区', status: 'enabled', source: '河区档案', townshipKeys: [], reachKeys: [] },
    { key: 'zone-xyj', code: '330281_hq-1', name: '下姚江', status: 'enabled', source: '河区档案', townshipKeys: [], reachKeys: [] },
    { key: 'zone-sms', code: '330281_hq-2', name: '四明山区', status: 'enabled', source: '河区档案', townshipKeys: [], reachKeys: [] },
    { key: 'zone-nbs', code: '330281_hq-3', name: '南部山区', status: 'enabled', source: '河区档案', townshipKeys: [], reachKeys: [] },
    { key: 'zone-xsh', code: '330281_hq-4', name: '西上河区', status: 'enabled', source: '河区档案', townshipKeys: [], reachKeys: [] },
    { key: 'zone-syj', code: '330281_hq-6', name: '上姚江', status: 'enabled', source: '河区档案', townshipKeys: [], reachKeys: [] },
  ]

  const spatialZones = [
    {
      key: 'pz-ms',
      code: 'PZ-MS',
      name: '牟山湖片区',
      zoneType: '分区',
      parentKey: '',
      status: 'enabled',
      source: '分区档案',
      stations: [{ name: '牟山湖水位站', purpose: '内河水位', point: '湖心测点' }],
      modelMaps: [{ template: '平原分区模板', version: 'v2.1', objectId: 'PZ-MS-OBJ' }],
    },
    {
      key: 'pz-yy',
      code: 'WY-01',
      name: '姚江城区圩区',
      zoneType: '圩区',
      parentKey: 'pz-ms',
      status: 'enabled',
      source: '分区档案',
      stations: [{ name: '城区排涝站', purpose: '内涝水位', point: '排涝测点' }],
      modelMaps: [],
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
      { key: 'name', label: '名称', type: 'text', required: true, editable: true },
      { key: 'code', label: '编码', type: 'text', required: true, editable: true },
      { key: 'status', label: '状态', type: 'status', editable: true },
      { key: 'source', label: '来源', type: 'text', editable: true },
    ],
    subBasin: [
      { key: 'name', label: '名称', type: 'text', required: true, editable: true },
      { key: 'code', label: '编码', type: 'text', required: true, editable: true },
      { key: 'basinKey', label: '所属流域', type: 'select', options: 'basin', required: true, editable: true },
      { key: 'status', label: '状态', type: 'status', editable: true },
      { key: 'source', label: '来源', type: 'text', editable: true },
    ],
    river: [
      { key: 'name', label: '名称', type: 'text', required: true, editable: true },
      { key: 'code', label: '编码', type: 'text', required: true, editable: true },
      { key: 'subBasinKeys', label: '关联子流域', type: 'multi', options: 'subBasin', editable: true, span: 24 },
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
      { key: 'name', label: '名称', type: 'text', required: true, editable: true },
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
      { key: 'townshipKeys', label: '覆盖乡镇', type: 'multi', options: 'township', editable: true, span: 24 },
      { key: 'reachKeys', label: '关联河段', type: 'reachZone', editable: true, span: 24 },
      { key: 'status', label: '状态', type: 'status', editable: true },
      { key: 'source', label: '来源', type: 'text', editable: true },
    ],
    spatialZone: [
      { key: 'name', label: '名称', type: 'text', required: true, editable: true },
      { key: 'code', label: '编码', type: 'text', required: true, editable: true },
      { key: 'zoneType', label: '类型', type: 'zoneType', editable: true },
      { key: 'parentKey', label: '上级分区', type: 'select', options: 'spatialZone', editable: true },
      { key: 'status', label: '状态', type: 'status', editable: true },
      { key: 'source', label: '来源', type: 'text', editable: true },
      { key: 'stations', label: '站点引用', type: 'stations', editable: true, span: 24 },
      { key: 'modelMaps', label: '模型映射', type: 'modelMaps', editable: true, span: 24 },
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
      if (entity === 'subBasin' || entity === 'reach') params.set('child', entity)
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
    return [item.name, publicCode(item.code)].some((v) => String(v || '').toLowerCase().includes(text))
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
    reachZoneOwner(reachKey) {
      const reach = byKey(reaches, reachKey)
      if (!reach || !reach.zoneKey) return null
      return byKey(riverZones, reach.zoneKey)
    },
    formatWater(value) {
      if (value === null || value === undefined || value === '') return '—'
      return Number(value).toFixed(2) + ' m'
    },
    persistRecords,
  }

  const RECORD_KEY = 'yy.spatial.v1.records'
  const RECORD_LISTS = ['townships', 'basins', 'subBasins', 'rivers', 'reaches', 'sections', 'riverZones', 'spatialZones']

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

  function hydrateRecords() {
    const saved = readStored(RECORD_KEY)
    if (saved && typeof saved === 'object') {
      if (saved.administrativeRoot) Object.assign(administrativeRoot, saved.administrativeRoot)
      if (saved.engineeringSpatial && typeof saved.engineeringSpatial === 'object') {
        Object.keys(engineeringSpatial).forEach((key) => { delete engineeringSpatial[key] })
        Object.assign(engineeringSpatial, saved.engineeringSpatial)
      }
      RECORD_LISTS.forEach((name) => replaceList(store.data[name], saved[name]))
      return
    }
    const legacy = readStored('spatial-control-sections-page-v3')
    if (!Array.isArray(legacy)) return
    const valid = legacy.filter((row) => row && typeof row.key === 'string' && row.water && typeof row.water === 'object')
    if (valid.length || legacy.length === 0) {
      replaceList(sections, valid)
      persistRecords()
    }
  }

  hydrateRecords()

  global.SpatialArchive = store
})(window)
