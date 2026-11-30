/**
 * 调度预案共享脚本：单工程调度方案、联合调度场景及其参数表单。
 * - 预设在「调度预案」两个页面维护，发起预报调度时复用；预设不设版本。
 * - 带入发起页后为待确认值，最终以发起页确认值为准。
 * - 原型数据为示意值，持久化到本地存储；闸孔、机组清单与平原预报发起页保持一致。
 */
;(function () {
  const STORAGE_KEY = 'yy-dispatch-preset-v1'
  const clone = value => JSON.parse(JSON.stringify(value))
  const isNum = value => value !== null && value !== undefined && value !== '' && Number.isFinite(Number(value))

  const TYPES = [
    { value: 'reservoir', label: '水库' },
    { value: 'sluice', label: '水闸' },
    { value: 'pump', label: '泵站' },
  ]
  const TYPE_LABEL = { reservoir: '水库', sluice: '水闸', pump: '泵站' }
  const TYPE_COLOR = { reservoir: 'arcoblue', sluice: 'green', pump: 'orange' }

  // 水库调度模式与水库预报发起页一致；水闸、泵站为各自的固定模式
  const RESERVOIR_MODES = [
    { value: 'level', label: '水位控制' },
    { value: 'flow', label: '流量控制' },
    { value: 'opening', label: '定开度控制' },
    { value: 'directive', label: '流量指令调度' },
    { value: 'rule', label: '规则调度' },
  ]
  const MODE_LABEL = Object.fromEntries(
    RESERVOIR_MODES.map(mode => [mode.value, mode.label]).concat([['gate-opening', '逐孔开度'], ['pump-flow', '机组排水流量']])
  )
  function modesFor(type) {
    return type === 'reservoir' ? RESERVOIR_MODES.map(mode => mode.value) : type === 'sluice' ? ['gate-opening'] : type === 'pump' ? ['pump-flow'] : []
  }

  // 可配置多套方案的工程：水库预报、平原预报发起页的参与工程；其余工程只读查看
  const CONFIGURABLE = [
    { type: 'reservoir', name: '四明湖水库' },
    { type: 'reservoir', name: '梁辉水库' },
    { type: 'reservoir', name: '陆埠水库' },
    { type: 'reservoir', name: '双溪口水库' },
    { type: 'sluice', name: '蜀山大闸' },
    { type: 'sluice', name: '丈亭闸' },
    { type: 'pump', name: '梁辉泵站' },
    { type: 'pump', name: '城区泵站' },
  ]
  // 未建立工程档案的参与工程，在工程目录中单独补充
  const EXTRA_PROJECTS = [
    { id: 'x-sxk-reservoir', type: 'reservoir', name: '双溪口水库' },
    { id: 'x-city-pump', type: 'pump', name: '城区泵站' },
  ]
  const SLUICE_HOLES = {
    蜀山大闸: [
      { id: 'GK-SS-01', no: 1, max: 2 },
      { id: 'GK-SS-02', no: 2, max: 2 },
      { id: 'GK-SS-03', no: 3, max: 2 },
    ],
    丈亭闸: [
      { id: 'GK-ZT-01', no: 1, max: 1.6 },
      { id: 'GK-ZT-02', no: 2, max: 1.6 },
    ],
  }
  const PUMP_UNITS = { 梁辉泵站: ['1# 机组', '2# 机组'], 城区泵站: ['1# 机组'] }

  let seq = 0
  function nextId(prefix) {
    seq += 1
    return prefix + '-' + Date.now().toString(36) + '-' + seq + '-' + Math.random().toString(36).slice(2, 6)
  }

  function archives() {
    return window.EngineeringArchive ? window.EngineeringArchive.load() : []
  }

  function selectableArchives() {
    const list = archives()
    return window.EngineeringArchive && EngineeringArchive.isEnabled
      ? list.filter(EngineeringArchive.isEnabled)
      : list.filter(item => item.enabled !== false)
  }

  // 工程目录：工程档案中的水库、水闸、泵站，加上未建档的参与工程。停用工程不进入下拉。
  function projects() {
    const list = selectableArchives()
      .filter(item => TYPE_LABEL[item.type])
      .map(item => ({ id: 'arc-' + item.id, type: item.type, name: item.name, archive: item }))
    EXTRA_PROJECTS.forEach(extra => {
      if (!list.some(item => item.type === extra.type && item.name === extra.name)) list.push({ ...extra, archive: null })
    })
    const order = TYPES.map(type => type.value)
    list.sort((a, b) => order.indexOf(a.type) - order.indexOf(b.type))
    list.forEach(item => { item.configurable = CONFIGURABLE.some(c => c.type === item.type && c.name === item.name) })
    return list
  }

  // 定开度控制的本库泄洪设施，取自工程档案的泄水建筑物
  function facilityOptions(projectName) {
    const archive = selectableArchives().find(item => item.type === 'reservoir' && item.name === projectName)
    return ((archive && archive.dischargeStructures) || [])
      .filter(item => item.structureId)
      .map(item => ({ value: item.structureId, label: item.name + ' · ' + item.structureId }))
  }

  function emptyRule() {
    return { min: null, max: null, flow: null, limitInflow: true, warning: null }
  }

  function emptyParams(type, mode, projectName) {
    if (mode === 'level') return { controlLevel: null, afterFloodLevel: null, allowedMaxFlow: null, warningFlow: null }
    if (mode === 'flow') return { controlFlow: null, afterFloodLevel: null }
    if (mode === 'opening') return { warningLevel: null, facilityId: '', rows: [{ offset: 0, value: null }, { offset: 6, value: null }] }
    if (mode === 'directive') return { warningLevel: null, rows: [{ offset: 0, value: null }, { offset: 6, value: null }] }
    if (mode === 'rule') return { warningFlow: null, rows: [emptyRule()] }
    if (mode === 'gate-opening') return { openings: (SLUICE_HOLES[projectName] || []).map(hole => ({ ...hole, opening: null })) }
    if (mode === 'pump-flow') return { units: (PUMP_UNITS[projectName] || []).map(name => ({ name, flow: null })) }
    return {}
  }

  // 预设不含起调水位：起调水位属于任务初始条件，由发起页按任务填写
  function emptyScheme(project, mode) {
    const nextMode = mode || modesFor(project.type)[0]
    return {
      id: nextId('ps'),
      projectId: project.id,
      projectType: project.type,
      projectName: project.name,
      name: '',
      mode: nextMode,
      params: emptyParams(project.type, nextMode, project.name),
      remark: '',
      updatedAt: '',
    }
  }

  function issues(target) {
    const p = target.params || {}
    const errors = []
    const req = (key, label) => { if (!isNum(p[key])) errors.push('请填写' + label) }
    const nonNeg = (key, label) => { if (isNum(p[key]) && Number(p[key]) < 0) errors.push(label + '不能为负数') }
    if (target.mode === 'level') {
      req('controlLevel', '控制水位'); req('afterFloodLevel', '洪后水位'); req('warningFlow', '预警流量')
      nonNeg('allowedMaxFlow', '允许最大流量')
    } else if (target.mode === 'flow') {
      req('controlFlow', '控制流量'); req('afterFloodLevel', '后期控制水位')
    } else if (target.mode === 'opening' || target.mode === 'directive') {
      req('warningLevel', '预警水位')
      if (target.mode === 'opening' && !p.facilityId) errors.push('请选择本库泄洪设施')
      const rows = p.rows || []
      if (rows.length < 2) errors.push('过程至少需要两个采样点')
      rows.forEach((row, index) => {
        if (!isNum(row.offset) || Number(row.offset) < 0) errors.push('第' + (index + 1) + '行相对时刻无效')
        if (index && Number(row.offset) <= Number(rows[index - 1].offset)) errors.push('相对时刻须递增且不能重复')
        if (!isNum(row.value) || Number(row.value) < 0) errors.push('第' + (index + 1) + '行缺值或为负数')
      })
    } else if (target.mode === 'rule') {
      req('warningFlow', '预警流量')
      const rows = p.rows || []
      if (!rows.length) errors.push('规则区间为空')
      rows.forEach((row, index) => {
        if (!isNum(row.min) || !isNum(row.max) || !isNum(row.flow) || Number(row.flow) < 0 || Number(row.min) >= Number(row.max)) errors.push('第' + (index + 1) + '条规则缺项或下限不小于上限')
      })
      if (!errors.length) {
        // 左闭右开：相邻端点相等不算重叠
        const sorted = rows.slice().sort((a, b) => Number(a.min) - Number(b.min))
        if (sorted.some((row, index) => index && Number(row.min) < Number(sorted[index - 1].max))) errors.push('规则区间重叠')
      }
    } else if (target.mode === 'gate-opening') {
      (p.openings || []).forEach(hole => {
        if (!isNum(hole.opening)) errors.push('请填写 ' + hole.no + '# 孔开度')
        else if (Number(hole.opening) > Number(hole.max)) errors.push(hole.no + '# 孔开度不得超过最大开度 ' + hole.max + ' m')
      })
    } else if (target.mode === 'pump-flow') {
      (p.units || []).forEach(unit => { if (!isNum(unit.flow) || Number(unit.flow) < 0) errors.push('请填写 ' + unit.name + ' 排水流量') })
    }
    return [...new Set(errors)]
  }

  const text = value => (isNum(value) ? String(value) : '—')
  function summary(target) {
    const p = target.params || {}
    const filled = rows => (rows || []).filter(row => isNum(row.value)).length
    const total = (list, key) => (list || []).reduce((sum, item) => sum + (Number(item[key]) || 0), 0)
    if (target.mode === 'level') return '控制水位 ' + text(p.controlLevel) + ' m / 洪后 ' + text(p.afterFloodLevel) + ' m / 允许最大流量 ' + (isNum(p.allowedMaxFlow) ? p.allowedMaxFlow + ' m³/s' : '未设置')
    if (target.mode === 'flow') return '控制流量 ' + text(p.controlFlow) + ' m³/s / 后期水位 ' + text(p.afterFloodLevel) + ' m'
    if (target.mode === 'opening') return '预警水位 ' + text(p.warningLevel) + ' m / 开度过程 ' + filled(p.rows) + ' 个时段'
    if (target.mode === 'directive') return '预警水位 ' + text(p.warningLevel) + ' m / 指令过程 ' + filled(p.rows) + ' 个时段'
    if (target.mode === 'rule') return '规则 ' + (p.rows || []).length + ' 条 / 预警 ' + text(p.warningFlow) + ' m³/s'
    if (target.mode === 'gate-opening') return (p.openings || []).length + ' 孔 / 开度合计 ' + total(p.openings, 'opening').toFixed(2) + ' m'
    if (target.mode === 'pump-flow') return (p.units || []).length + ' 台机组 / 排水合计 ' + total(p.units, 'flow').toFixed(1) + ' m³/s'
    return '—'
  }

  // 可复用工程参数涉及的单位：水位 m、流量 m³/s、开度 m，与各模式的参数项一致。
  const PARAM_UNITS = { level: ['m', 'm³/s'], flow: ['m³/s', 'm'], opening: ['m'], directive: ['m³/s'], rule: ['m', 'm³/s'], 'gate-opening': ['m'], 'pump-flow': ['m³/s'] }

  // 设施映射：泄洪设施、闸孔、机组按稳定标识与当前工程档案比对。
  function facilityCheck(record, project) {
    const params = record.params || {}
    if (!project) return { ok: true, reason: '' }
    if (record.mode === 'opening') {
      const ok = facilityOptions(project.name).some(item => item.value === params.facilityId)
      return { ok, reason: ok ? '' : '泄洪设施与本库当前档案不一致' }
    }
    if (record.mode === 'gate-opening') {
      const current = emptyParams('sluice', 'gate-opening', project.name).openings
      const bad = (params.openings || []).find(hole => {
        const hit = current.find(item => item.id === hole.id)
        return !hit || Number(hole.opening) > Number(hit.max)
      })
      return { ok: !bad, reason: bad ? (bad.no || bad.id) + '# 孔与当前工程不一致或超过最大开度' : '' }
    }
    if (record.mode === 'pump-flow') {
      const current = emptyParams('pump', 'pump-flow', project.name).units.map(unit => unit.name)
      const bad = (params.units || []).find(unit => current.indexOf(unit.name) === -1)
      return { ok: !bad, reason: bad ? '机组「' + bad.name + '」与当前工程不一致' : '' }
    }
    return { ok: true, reason: '' }
  }

  // 历史洪水等资料保存的可复用工程参数（{ projectId, mode, params, units, from, to }）逐项核对：
  // 工程标识、调度模式、设施映射、单位、适用时间、参数完整性。传入 start / end 时另核对与该时段有重叠。
  // 结果只说明当前能否复用，不修改记录本身，也不把历史操作当作未来执行指令。
  function parameterChecks(record, start, end) {
    const project = projects().find(item => item.id === record.projectId)
    const checks = []
    const add = (key, label, ok, passText, reason) => checks.push({ key, label, ok: !!ok, passText, reason: ok ? '' : reason })
    const parse = value => {
      const match = /^(\d{4})-(\d{2})-(\d{2})[ T](\d{2}):(\d{2})/.exec(String(value || ''))
      return match ? new Date(Number(match[1]), Number(match[2]) - 1, Number(match[3]), Number(match[4]), Number(match[5])).getTime() : NaN
    }
    add('project', '工程标识', project, '存在', '当前工程目录中未找到「' + record.projectName + '」')
    const modes = project ? modesFor(project.type) : []
    add('mode', '调度模式', modes.indexOf(record.mode) > -1, '适用', '调度模式与工程类型不匹配')
    const facility = facilityCheck(record, project)
    add('facility', '设施映射', facility.ok, '一致', facility.reason)
    add('unit', '单位', JSON.stringify(record.units || []) === JSON.stringify(PARAM_UNITS[record.mode] || []), '一致', '单位与当前口径不一致')
    const from = parse(record.from), to = parse(record.to), fs = parse(start), fe = parse(end)
    const overlapped = Number.isFinite(fs) && Number.isFinite(fe)
    let timeOk = Number.isFinite(from) && Number.isFinite(to) && to > from
    let timeReason = timeOk ? '' : '适用时间不完整或结束不晚于开始'
    if (timeOk && overlapped && (from > fe || to < fs)) {
      timeOk = false
      timeReason = '适用时间与洪水发生时段无重叠'
    }
    add('time', '适用时间', timeOk, overlapped ? '与洪水时段有重叠' : '完整', timeReason)
    const problems = project ? issues({ mode: record.mode, params: record.params }) : ['工程不存在']
    add('params', '参数完整性', project && !problems.length, '完整', problems[0])
    return checks
  }

  // 以下为原型示意数据
  function seedScheme(projectId, projectType, projectName, id, name, mode, params, remark, updatedAt) {
    return { id, projectId, projectType, projectName, name, mode, params, remark, updatedAt }
  }
  const SEED = {
    defaults: {
      'arc-1': 'ps-smh-rule', 'arc-2': 'ps-lh-level', 'arc-4': 'ps-lb-flow', 'x-sxk-reservoir': 'ps-sxk-rule',
      'arc-5': 'ps-ss-default', 'arc-6': 'ps-zt-default', 'arc-9': 'ps-lhb-default', 'x-city-pump': 'ps-cp-default',
    },
    schemes: [
      seedScheme('arc-1', 'reservoir', '四明湖水库', 'ps-smh-rule', '主汛期规则调度', 'rule',
        { warningFlow: 120, rows: [{ min: 15.5, max: 16, flow: 100, limitInflow: true, warning: 120 }, { min: 16, max: 16.3, flow: 120, limitInflow: true, warning: 120 }] },
        '超汛限后加大下泄，并限制不大于同期入库', '2026-11-18 10:20'),
      seedScheme('arc-1', 'reservoir', '四明湖水库', 'ps-smh-opening', '预泄定开度控制', 'opening',
        { warningLevel: 16.3, facilityId: 'DIS-SMH-01', rows: [{ offset: 0, value: 0.5 }, { offset: 6, value: 0.8 }, { offset: 12, value: 1.2 }, { offset: 18, value: 0.8 }, { offset: 24, value: 0.5 }] },
        '台风登陆前按溢洪道闸门开度预泄', '2026-11-18 10:26'),
      seedScheme('arc-2', 'reservoir', '梁辉水库', 'ps-lh-level', '汛期水位控制', 'level',
        { controlLevel: 41.9, afterFloodLevel: 41.1, allowedMaxFlow: null, warningFlow: 80 }, '', '2026-11-18 10:32'),
      seedScheme('arc-2', 'reservoir', '梁辉水库', 'ps-lh-rule', '高水位规则调度', 'rule',
        { warningFlow: 80, rows: [{ min: 41.4, max: 41.7, flow: 50, limitInflow: true, warning: 80 }, { min: 41.7, max: 42, flow: 80, limitInflow: true, warning: 80 }] },
        '', '2026-11-18 10:35'),
      seedScheme('arc-4', 'reservoir', '陆埠水库', 'ps-lb-flow', '汛期流量控制', 'flow',
        { controlFlow: 60, afterFloodLevel: 46 }, '', '2026-11-18 10:40'),
      seedScheme('arc-4', 'reservoir', '陆埠水库', 'ps-lb-rule', '高水位规则调度', 'rule',
        { warningFlow: 60, rows: [{ min: 46.3, max: 46.6, flow: 30, limitInflow: true, warning: 60 }, { min: 46.6, max: 46.9, flow: 60, limitInflow: true, warning: 60 }] },
        '', '2026-11-18 10:42'),
      seedScheme('x-sxk-reservoir', 'reservoir', '双溪口水库', 'ps-sxk-rule', '汛期规则调度', 'rule',
        { warningFlow: 140, rows: [{ min: 60.2, max: 61, flow: 140, limitInflow: true, warning: 140 }] }, '', '2026-11-18 10:46'),
      seedScheme('arc-5', 'sluice', '蜀山大闸', 'ps-ss-default', '常规控制运用', 'gate-opening',
        { openings: [{ id: 'GK-SS-01', no: 1, max: 2, opening: 1.2 }, { id: 'GK-SS-02', no: 2, max: 2, opening: 1.2 }, { id: 'GK-SS-03', no: 3, max: 2, opening: 1 }] },
        '', '2026-11-18 10:50'),
      seedScheme('arc-5', 'sluice', '蜀山大闸', 'ps-ss-open', '泄洪全开', 'gate-opening',
        { openings: [{ id: 'GK-SS-01', no: 1, max: 2, opening: 2 }, { id: 'GK-SS-02', no: 2, max: 2, opening: 2 }, { id: 'GK-SS-03', no: 3, max: 2, opening: 2 }] },
        '上游来洪加大时全开泄洪', '2026-11-18 10:53'),
      seedScheme('arc-6', 'sluice', '丈亭闸', 'ps-zt-default', '常规挡潮运用', 'gate-opening',
        { openings: [{ id: 'GK-ZT-01', no: 1, max: 1.6, opening: 0.8 }, { id: 'GK-ZT-02', no: 2, max: 1.6, opening: 0.8 }] }, '', '2026-11-18 10:56'),
      seedScheme('arc-9', 'pump', '梁辉泵站', 'ps-lhb-default', '排涝运行', 'pump-flow',
        { units: [{ name: '1# 机组', flow: 15 }, { name: '2# 机组', flow: 15 }] }, '', '2026-11-18 11:02'),
      seedScheme('arc-9', 'pump', '梁辉泵站', 'ps-lhb-single', '单机组运行', 'pump-flow',
        { units: [{ name: '1# 机组', flow: 15 }, { name: '2# 机组', flow: 0 }] }, '', '2026-11-18 11:05'),
      seedScheme('x-city-pump', 'pump', '城区泵站', 'ps-cp-default', '排涝运行', 'pump-flow',
        { units: [{ name: '1# 机组', flow: 8.5 }] }, '', '2026-11-18 11:08'),
    ],
    scenarios: [],
  }
  SEED.scenarios = [
    {
      id: 'sc-main', name: '主汛期联合调度', remark: '主汛期常规调度，各工程沿用单工程默认方案参数。', updatedAt: '2026-11-19 09:20',
      members: SEED.schemes.filter(scheme => SEED.defaults[scheme.projectId] === scheme.id).map(memberFromScheme),
    },
    {
      id: 'sc-typhoon', name: '台风暴雨联合调度', remark: '台风强降雨场景，水库提前预泄、闸站加大排涝。', updatedAt: '2026-11-19 09:40',
      members: [
        memberFromScheme(SEED.schemes.find(scheme => scheme.id === 'ps-smh-opening')),
        { projectId: 'arc-2', projectType: 'reservoir', projectName: '梁辉水库', mode: 'rule', sourceSchemeId: 'ps-lh-rule', sourceSchemeName: '高水位规则调度',
          params: { warningFlow: 120, rows: [{ min: 41.4, max: 41.7, flow: 80, limitInflow: true, warning: 120 }, { min: 41.7, max: 42, flow: 120, limitInflow: true, warning: 120 }] } },
        { projectId: 'arc-4', projectType: 'reservoir', projectName: '陆埠水库', mode: 'flow', sourceSchemeId: 'ps-lb-flow', sourceSchemeName: '汛期流量控制',
          params: { controlFlow: 90, afterFloodLevel: 45.8 } },
        memberFromScheme(SEED.schemes.find(scheme => scheme.id === 'ps-sxk-rule')),
        memberFromScheme(SEED.schemes.find(scheme => scheme.id === 'ps-ss-open')),
        { projectId: 'arc-6', projectType: 'sluice', projectName: '丈亭闸', mode: 'gate-opening', sourceSchemeId: 'ps-zt-default', sourceSchemeName: '常规挡潮运用',
          params: { openings: [{ id: 'GK-ZT-01', no: 1, max: 1.6, opening: 1.6 }, { id: 'GK-ZT-02', no: 2, max: 1.6, opening: 1.6 }] } },
        memberFromScheme(SEED.schemes.find(scheme => scheme.id === 'ps-lhb-default')),
        memberFromScheme(SEED.schemes.find(scheme => scheme.id === 'ps-cp-default')),
      ],
    },
  ]

  function load() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY)
      if (raw) {
        const data = JSON.parse(raw)
        if (data && Array.isArray(data.schemes) && Array.isArray(data.scenarios) && data.defaults) return data
      }
    } catch (error) {
      // 存储不可用或内容异常时退回示意数据，不覆盖原记录
    }
    return clone(SEED)
  }
  function save(data) {
    try { localStorage.setItem(STORAGE_KEY, JSON.stringify(data)) } catch (error) { /* 禁用本地存储时仅保留当前页面内的修改 */ }
  }

  // 指定工程的单工程方案，默认方案排在首位
  function schemesFor(type, name, data) {
    const store = data || load()
    return store.schemes
      .filter(scheme => scheme.projectType === type && scheme.projectName === name)
      .map(scheme => ({ ...clone(scheme), isDefault: store.defaults[scheme.projectId] === scheme.id }))
      .sort((a, b) => Number(b.isDefault) - Number(a.isDefault))
  }

  // 复用某个单工程方案，作为场景成员的初始参数；保存后与原方案互不影响
  function memberFromScheme(scheme) {
    return { projectId: scheme.projectId, projectType: scheme.projectType, projectName: scheme.projectName, mode: scheme.mode, params: clone(scheme.params), sourceSchemeId: scheme.id, sourceSchemeName: scheme.name }
  }

  // 新建场景时的全量参与工程，各自复用单工程默认方案参数
  function buildMembers(data) {
    const store = data || load()
    return projects().filter(project => project.configurable).map(project => {
      const scheme = store.schemes.find(item => item.id === store.defaults[project.id])
      return scheme ? memberFromScheme(scheme) : { projectId: project.id, projectType: project.type, projectName: project.name, mode: modesFor(project.type)[0], params: emptyParams(project.type, undefined, project.name), sourceSchemeId: '', sourceSchemeName: '' }
    })
  }

  window.DispatchPreset = {
    STORAGE_KEY, TYPES, TYPE_LABEL, TYPE_COLOR, RESERVOIR_MODES, MODE_LABEL, PARAM_UNITS,
    modesFor, projects, facilityOptions, emptyParams, emptyScheme, issues, summary, parameterChecks,
    load, save, schemesFor, buildMembers, memberFromScheme, clone, nextId,
  }

  /**
   * 调度参数表单：按工程类型与调度模式录入或展示参数。
   * scheme 为 { projectType, mode, params }，即单工程方案或场景成员；readonly 时只读展示。
   */
  window.DispatchParamForm = {
    name: 'DispatchParamForm',
    props: {
      scheme: { type: Object, required: true },
      facilityOptions: { type: Array, default: () => [] },
      readonly: { type: Boolean, default: false },
    },
    data() {
      return { isNarrow: typeof window !== 'undefined' ? window.innerWidth <= 768 : false }
    },
    computed: {
      scalarFields() {
        const defs = {
          level: [['controlLevel', '控制水位（m）', 2, true], ['afterFloodLevel', '洪后水位（m）', 2, true], ['allowedMaxFlow', '允许最大流量（m³/s）', 3, false], ['warningFlow', '预警流量（m³/s）', 0, true]],
          flow: [['controlFlow', '控制流量（m³/s）', 0, true], ['afterFloodLevel', '后期控制水位（m）', 2, true]],
          opening: [['warningLevel', '预警水位（m）', 2, true]],
          directive: [['warningLevel', '预警水位（m）', 2, true]],
          rule: [['warningFlow', '预警流量（m³/s）', 0, true]],
        }
        return (defs[this.scheme.mode] || []).map(([key, label, precision, required]) => ({ key, label, precision, required }))
      },
      readonlyFields() {
        const facility = this.scheme.mode === 'opening'
          ? [{ label: '本库泄洪设施', value: (this.facilityOptions.find(item => item.value === this.scheme.params.facilityId) || {}).label || '—' }]
          : []
        return this.scalarFields.map(field => ({ label: field.label, value: this.text(this.scheme.params[field.key]) })).concat(facility)
      },
      fieldSpan() {
        return this.isNarrow ? 24 : 12
      },
      isOpening() {
        return this.scheme.mode === 'opening'
      },
      opsColumn() {
        return this.readonly ? [] : [{ title: '操作', dataIndex: 'ops', width: 80, slotName: 'ops' }]
      },
      processColumns() {
        return [
          { title: '相对时刻（h）', dataIndex: 'offset', slotName: 'offset' },
          { title: this.isOpening ? '开度（m）' : '指令流量（m³/s）', dataIndex: 'value', slotName: 'value' },
          ...this.opsColumn,
        ]
      },
      ruleColumns() {
        return [
          { title: '下限（m）', dataIndex: 'min', slotName: 'min' },
          { title: '上限（m）', dataIndex: 'max', slotName: 'max' },
          { title: '出库（m³/s）', dataIndex: 'flow', slotName: 'flow' },
          { title: '不大于入库', dataIndex: 'limitInflow', width: 110, align: 'center', slotName: 'limitInflow' },
          { title: '预警（m³/s）', dataIndex: 'warning', slotName: 'warning' },
          ...this.opsColumn,
        ]
      },
      gateColumns() {
        return [
          { title: '稳定孔标识', dataIndex: 'id', width: 140 },
          { title: '孔号', dataIndex: 'no', width: 90, slotName: 'no' },
          { title: '最大开度（m）', dataIndex: 'max', width: 130 },
          { title: '开度（m）', dataIndex: 'opening', slotName: 'opening' },
        ]
      },
      pumpColumns() {
        return [
          { title: '机组', dataIndex: 'name', width: 180 },
          { title: '排水流量（m³/s）', dataIndex: 'flow', slotName: 'flow' },
        ]
      },
    },
    mounted() {
      this._onResize = () => { this.isNarrow = window.innerWidth <= 768 }
      window.addEventListener('resize', this._onResize)
    },
    beforeUnmount() {
      if (this._onResize) window.removeEventListener('resize', this._onResize)
    },
    methods: {
      text(value) {
        return value === null || value === undefined || value === '' ? '—' : String(value)
      },
      indexOf(listName, row) {
        return (this.scheme.params[listName] || []).indexOf(row)
      },
      addRow() {
        const rows = this.scheme.params.rows
        const last = rows[rows.length - 1]
        rows.push({ offset: last && this.text(last.offset) !== '—' ? Number(last.offset) + 6 : 0, value: null })
      },
      addRule() {
        this.scheme.params.rows.push({ min: null, max: null, flow: null, limitInflow: true, warning: null })
      },
    },
    template: `
      <div class="dpf">
        <template v-if="scheme.mode === 'opening' && !readonly">
          <a-form-item label="本库泄洪设施" required asterisk-position="end">
            <a-select v-model="scheme.params.facilityId" :options="facilityOptions" placeholder="选择本库设施" allow-clear />
          </a-form-item>
          <a-alert v-if="!facilityOptions.length" type="warning" :closable="false">本库尚无泄洪设施档案，需补齐控制对象后配置开度过程。</a-alert>
        </template>

        <div v-if="readonly" class="pro-detail">
          <div class="pro-detail-grid">
            <div v-for="field in readonlyFields" :key="field.label" class="pro-detail-field">
              <div class="pro-detail-label">{{ field.label }}</div>
              <div class="pro-detail-value">{{ field.value }}</div>
            </div>
          </div>
        </div>
        <a-row v-else-if="scalarFields.length" :gutter="16">
          <a-col v-for="field in scalarFields" :key="field.key" :span="fieldSpan">
            <a-form-item :label="field.label" :required="field.required" asterisk-position="end">
              <a-input-number v-model="scheme.params[field.key]" :precision="field.precision" :min="0" style="width: 100%" />
              <div v-if="field.key === 'allowedMaxFlow'" class="dpf-tip">不填写时，发起预报按档案最大泄流能力带入。</div>
            </a-form-item>
          </a-col>
        </a-row>

        <div v-if="scheme.mode === 'opening' || scheme.mode === 'directive'" class="dpf-block">
          <div class="dpf-block-head">
            <span class="dpf-block-title">{{ isOpening ? '泄洪闸门开度过程（m）' : '指令流量过程（m³/s）' }}</span>
            <a-button v-if="!readonly" size="mini" @click="addRow">添加时段</a-button>
          </div>
          <a-table size="small" :columns="processColumns" :data="scheme.params.rows" :pagination="false" :bordered="false" :row-key="row => indexOf('rows', row)">
            <template #offset="{ record }">
              <a-input-number v-if="!readonly" v-model="record.offset" :precision="1" :min="0" size="small" hide-button style="width: 100%" />
              <span v-else>{{ record.offset }}</span>
            </template>
            <template #value="{ record }">
              <a-input-number v-if="!readonly" v-model="record.value" :precision="3" :min="0" size="small" hide-button style="width: 100%" />
              <span v-else>{{ record.value }}</span>
            </template>
            <template #ops="{ record }">
              <a-link v-if="!readonly" status="danger" @click="scheme.params.rows.splice(indexOf('rows', record), 1)">移除</a-link>
            </template>
          </a-table>
          <div v-if="!readonly" class="dpf-tip">相对时刻为本阶段开始后的小时数，带入发起页时按阶段开始时间换算。</div>
        </div>

        <div v-if="scheme.mode === 'rule'" class="dpf-block">
          <div class="dpf-block-head">
            <span class="dpf-block-title">水位区间规则（左闭右开）</span>
            <a-button v-if="!readonly" size="mini" @click="addRule">添加规则</a-button>
          </div>
          <a-table size="small" :columns="ruleColumns" :data="scheme.params.rows" :pagination="false" :bordered="false" :scroll="{ x: 660 }" :row-key="row => indexOf('rows', row)">
            <template #min="{ record }">
              <a-input-number v-if="!readonly" v-model="record.min" :precision="2" :min="0" size="small" hide-button style="width: 100%" />
              <span v-else>{{ record.min }}</span>
            </template>
            <template #max="{ record }">
              <a-input-number v-if="!readonly" v-model="record.max" :precision="2" :min="0" size="small" hide-button style="width: 100%" />
              <span v-else>{{ record.max }}</span>
            </template>
            <template #flow="{ record }">
              <a-input-number v-if="!readonly" v-model="record.flow" :precision="0" :min="0" size="small" hide-button style="width: 100%" />
              <span v-else>{{ record.flow }}</span>
            </template>
            <template #limitInflow="{ record }">
              <a-switch v-if="!readonly" v-model="record.limitInflow" size="small" />
              <span v-else>{{ record.limitInflow ? '是' : '否' }}</span>
            </template>
            <template #warning="{ record }">
              <a-input-number v-if="!readonly" v-model="record.warning" :precision="0" :min="0" size="small" hide-button style="width: 100%" />
              <span v-else>{{ record.warning }}</span>
            </template>
            <template #ops="{ record }">
              <a-link v-if="!readonly" status="danger" @click="scheme.params.rows.splice(indexOf('rows', record), 1)">移除</a-link>
            </template>
          </a-table>
        </div>

        <div v-if="scheme.mode === 'gate-opening'" class="dpf-block">
          <div class="dpf-block-head"><span class="dpf-block-title">闸孔开度（m）</span></div>
          <a-table size="small" :columns="gateColumns" :data="scheme.params.openings" :pagination="false" :bordered="false" row-key="id">
            <template #no="{ record }">{{ record.no }}# 孔</template>
            <template #opening="{ record }">
              <a-input-number v-if="!readonly" v-model="record.opening" :precision="2" :min="0" :max="record.max" size="small" style="width: 100%" />
              <span v-else>{{ record.opening }}</span>
            </template>
          </a-table>
        </div>

        <div v-if="scheme.mode === 'pump-flow'" class="dpf-block">
          <div class="dpf-block-head"><span class="dpf-block-title">机组排水流量（m³/s）</span></div>
          <a-table size="small" :columns="pumpColumns" :data="scheme.params.units" :pagination="false" :bordered="false" row-key="name">
            <template #flow="{ record }">
              <a-input-number v-if="!readonly" v-model="record.flow" :precision="1" :min="0" size="small" style="width: 100%" />
              <span v-else>{{ record.flow }}</span>
            </template>
          </a-table>
        </div>
      </div>
    `,
  }
})()
