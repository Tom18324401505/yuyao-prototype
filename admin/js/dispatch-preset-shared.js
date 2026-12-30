/**
 * 调度预案共享脚本：单工程调度方案、联合调度场景及其参数表单。
 * - 与「预报调度 2.0 · 一键模式」共用同一套水库四模式参数口径、物理约束校核与共享表单组件（DispatchParamForm）。
 * - 预设在「调度预案」维护，一键模式与发起页均可实时读取、带入及反向沉淀。
 * - 严格剥离手填预警水位/预警流量：统一挂钩工程档案特征水位与下游安全泄量只读基准。
 */
;(function () {
  const STORAGE_KEY = 'yy-dispatch-preset-v3'
  const LEGACY_STORAGE_KEY = 'yy-dispatch-preset-v2'
  const clone = value => JSON.parse(JSON.stringify(value))
  const isNum = value => value !== null && value !== undefined && value !== '' && Number.isFinite(Number(value))

  const TYPES = [
    { value: 'reservoir', label: '水库' },
    { value: 'sluice', label: '水闸' },
    { value: 'pump', label: '泵站' },
  ]
  const TYPE_LABEL = { reservoir: '水库', sluice: '水闸', pump: '泵站' }
  const TYPE_COLOR = { reservoir: 'arcoblue', sluice: 'green', pump: 'orange' }

  // 水库四种标准调度模式；水闸、泵站为各自的固定模式
  const RESERVOIR_MODES = [
    { value: 'level', label: '水位控制' },
    { value: 'flow', label: '流量控制' },
    { value: 'directive', label: '流量指令调度' },
    { value: 'rule', label: '规则调度' },
  ]
  const MODE_LABEL = Object.fromEntries(
    RESERVOIR_MODES.map(mode => [mode.value, mode.label]).concat([
      ['gate-opening', '启闭控泄'],
      ['pump-flow', '启停抽排'],
    ])
  )
  const MODE_SHORT_BADGE = {
    level: '位',
    flow: '流',
    directive: '令',
    rule: '规',
  }
  const REACH_STRATEGY_OPTIONS = [
    { value: 'fast', label: '尽快达标（按控泄上限）' },
    { value: 'uniform', label: '时段内均匀控泄达标' },
  ]
  const BELOW_RULE_OPTIONS = [
    { value: 'eco', label: '不泄洪（仅维持生态基流）' },
    { value: 'inflow', label: '来多少泄多少（维持水位）' },
  ]
  const ABOVE_RULE_OPTIONS = [
    { value: 'open', label: '按当前水位最大泄流能力敞泄保坝' },
    { value: 'maxSafe', label: '按设计最大泄量控泄' },
  ]
  const INTERP_MODE_OPTIONS = [
    { value: 'step', label: '阶梯保持（按闸门/指令实际时段执行）' },
    { value: 'linear', label: '线性插值（渐变过渡）' },
  ]

  const SEASON_OPTIONS = ['主汛期（台汛）', '梅汛期', '非汛期', '全年通用']
  const CONDITION_TAGS = ['日常控蓄', '台风预泄', '错峰拦洪', '高水保坝', '强排抢排']
  const STATUS_META = {
    active: { label: '在用', color: 'green' },
    draft: { label: '待审定', color: 'orange' },
    archived: { label: '历史归档', color: 'gray' },
  }
  const TRIGGER_METRICS = [
    { value: 'forecast_rain_24h', label: '24h预报面雨量', unit: 'mm', defaultOp: '>=', defaultVal: 100 },
    { value: 'river_yuyao', label: '余姚站预报洪峰水位', unit: 'm', defaultOp: '>=', defaultVal: 2.10 },
    { value: 'river_zhangting', label: '丈亭站预报洪峰水位', unit: 'm', defaultOp: '>=', defaultVal: 2.00 },
    { value: 'res_smh', label: '四明湖预报最高库水位', unit: 'm', defaultOp: '>=', defaultVal: 15.28 },
    { value: 'tide_high', label: '外江最高潮位', unit: 'm', defaultOp: '>=', defaultVal: 2.80 },
  ]
  const TRIGGER_METRIC_MAP = Object.fromEntries(TRIGGER_METRICS.map(m => [m.value, m]))
  const DEFAULT_REGULATION_DOCS = [
    { id: 'REG-2026-001', name: '姚江平原排涝调度规程（2026 版）', version: 'v3.0' },
    { id: 'REG-2026-002', name: '余姚东排工程汛期运行规程', version: 'v2.0' },
    { id: 'REG-2026-003', name: '泵站联合调度控制细则', version: 'v1.0' },
  ]

  function loadRegulationDocs() {
    try {
      const saved = JSON.parse(localStorage.getItem('yy.regulation-docs.v1') || 'null')
      if (Array.isArray(saved) && saved.length) return saved
    } catch (_) { /* ignore */ }
    return clone(DEFAULT_REGULATION_DOCS)
  }

  function formatStampNow() {
    const d = new Date()
    const pad = v => String(v).padStart(2, '0')
    return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate()) + ' ' + pad(d.getHours()) + ':' + pad(d.getMinutes())
  }

  function bumpVersionText(ver, kind) {
    const m = /^v?(\d+)\.(\d+)$/i.exec(String(ver || 'v1.0').trim())
    if (!m) return 'v1.1'
    const major = Number(m[1])
    const minor = Number(m[2])
    return kind === 'major' ? `v${major + 1}.0` : `v${major}.${minor + 1}`
  }

  function formatTriggerRule(rule) {
    if (!rule || !rule.metric) return ''
    const meta = TRIGGER_METRIC_MAP[rule.metric] || { label: rule.metric, unit: rule.unit || '' }
    const op = rule.op || '>='
    const opLabel = op === '>=' ? '≥' : (op === '<=' ? '≤' : op)
    return `${meta.label} ${opLabel} ${rule.value}${meta.unit ? ' ' + meta.unit : ''}`
  }

  function modesFor(type) {
    return type === 'reservoir'
      ? RESERVOIR_MODES.map(mode => mode.value)
      : type === 'sluice'
        ? ['gate-opening']
        : type === 'pump'
          ? ['pump-flow']
          : []
  }

  // 四大骨干水库基准特征值（与 engineering-shared.js v4 保持一致，档案缺失时兜底）
  const FALLBACK_RESERVOIR_META = {
    四明湖水库: {
      deadLevel: 11.5, floodLimit: 15.28, normalPool: 16.28, floodHigh: 17.28, designLevel: 17.88, checkLevel: 18.42,
      maxDischarge: 520, safeDischarge: 80, rateLimit: 0.3,
      facilities: [
        { value: 'DIS-SMH-01', label: '四明湖溢洪道（3孔 · 最大开度4.0m）', name: '四明湖溢洪道', maxHoles: 3, maxOpening: 4.0, maxDischarge: 520 },
      ],
    },
    梁辉水库: {
      deadLevel: 36.2, floodLimit: 41.5, normalPool: 45.2, floodHigh: 46.68, designLevel: 47.08, checkLevel: 48.05,
      maxDischarge: 210, safeDischarge: 100, rateLimit: 1.0,
      facilities: [
        { value: 'DIS-LH-01', label: '梁辉溢洪道（2孔 · 最大开度3.2m）', name: '梁辉溢洪道', maxHoles: 2, maxOpening: 3.2, maxDischarge: 210 },
      ],
    },
    陆埠水库: {
      deadLevel: 42.3, floodLimit: 46.19, normalPool: 47.2, floodHigh: 48.19, designLevel: 48.59, checkLevel: 49.1,
      maxDischarge: 120, safeDischarge: 100, rateLimit: 0.08,
      facilities: [
        { value: 'DIS-LB-01', label: '陆埠溢洪道（2孔 · 最大开度2.5m）', name: '陆埠溢洪道', maxHoles: 2, maxOpening: 2.5, maxDischarge: 120 },
      ],
    },
    双溪口水库: {
      deadLevel: 54.6, floodLimit: 60.1, normalPool: 63.0, floodHigh: 67.2, designLevel: 67.6, checkLevel: 68.35,
      maxDischarge: 240, safeDischarge: 167, rateLimit: 1.0,
      facilities: [
        { value: 'DIS-SXK-01', label: '双溪口溢洪道（3孔 · 最大开度3.5m）', name: '双溪口溢洪道', maxHoles: 3, maxOpening: 3.5, maxDischarge: 240 },
      ],
    },
  }

  // 9 座重点水闸 & 6 座重点泵站基准档案（与一键模式、专家模式、工程档案全链路 1:1 对齐）
  const ALIGNED_SLUICE_META = {
    斗门闸:       { fallbackId: 'x-gate-dm',  totalHoles: 3,  designFlow: 150, defaultEnabled: false, defaultOpenLevel: 0.0, defaultHoles: 3,  typhoonEnabled: true,  typhoonOpenLevel: 1.2, typhoonHoles: 3,  specText: '3×6.0m · 内河节制闸' },
    后海舍节制闸: { fallbackId: 'x-gate-hhs', totalHoles: 7,  designFlow: 260, defaultEnabled: true,  defaultOpenLevel: 1.0, defaultHoles: 7,  typhoonEnabled: true,  typhoonOpenLevel: 0.8, typhoonHoles: 7,  specText: '7×8.0m · 节制闸' },
    侯青江节制闸: { fallbackId: 'x-gate-hqj', totalHoles: 6,  designFlow: 180, defaultEnabled: true,  defaultOpenLevel: 0.0, defaultHoles: 6,  typhoonEnabled: true,  typhoonOpenLevel: 0.0, typhoonHoles: 6,  specText: '总孔数 6 · 节制闸' },
    慈江大闸:     { fallbackId: 'x-gate-cj',  totalHoles: 4,  designFlow: 210, defaultEnabled: false, defaultOpenLevel: 0.0, defaultHoles: 4,  typhoonEnabled: true,  typhoonOpenLevel: 1.0, typhoonHoles: 4,  specText: '4×8.25m · 排涝节制闸' },
    上虞枢纽闸:   { fallbackId: 'x-gate-sy',  totalHoles: 6,  designFlow: 240, defaultEnabled: true,  defaultOpenLevel: 3.6, defaultHoles: 6,  typhoonEnabled: true,  typhoonOpenLevel: 3.2, typhoonHoles: 6,  specText: '总孔数 6 · 枢纽节制闸' },
    通明闸:       { fallbackId: 'x-gate-tm',  totalHoles: 4,  designFlow: 160, defaultEnabled: false, defaultOpenLevel: 0.0, defaultHoles: 4,  typhoonEnabled: true,  typhoonOpenLevel: 1.2, typhoonHoles: 4,  specText: '总孔数 4 · 通明江口门' },
    陶家路闸:     { fallbackId: 'x-gate-tjl', totalHoles: 7,  designFlow: 320, defaultEnabled: true,  defaultOpenLevel: 1.5, defaultHoles: 7,  typhoonEnabled: true,  typhoonOpenLevel: 1.2, typhoonHoles: 7,  specText: '总孔数 7 · 杭州湾感潮口门' },
    临海浦闸:     { fallbackId: 'x-gate-lhp', totalHoles: 6,  designFlow: 280, defaultEnabled: true,  defaultOpenLevel: 1.5, defaultHoles: 6,  typhoonEnabled: true,  typhoonOpenLevel: 1.2, typhoonHoles: 6,  specText: '总孔数 6 · 杭州湾感潮口门' },
    姚江大闸:     { fallbackId: 'x-gate-yj',  totalHoles: 36, designFlow: 960, defaultEnabled: true,  defaultOpenLevel: 0.0, defaultHoles: 36, typhoonEnabled: true,  typhoonOpenLevel: 0.0, typhoonHoles: 36, specText: '总孔数 36 · 姚江东泄总口门' },
  }
  const ALIGNED_PUMP_META = {
    乐安湖泵站: { fallbackId: 'x-pump-lah', totalUnits: 6, designFlow: 120, defaultEnabled: true,  defaultStartLevel: 2.8, defaultFlow: 120, typhoonEnabled: true, typhoonStartLevel: 2.4, typhoonFlow: 120, specText: '6×20m³/s · 排涝泵站' },
    泗门泵站:   { fallbackId: 'x-pump-sm',  totalUnits: 5, designFlow: 100, defaultEnabled: true,  defaultStartLevel: 1.5, defaultFlow: 100, typhoonEnabled: true, typhoonStartLevel: 1.2, typhoonFlow: 100, specText: '5×20m³/s · 排涝泵站' },
    侯青江泵站: { fallbackId: 'x-pump-hqj', totalUnits: 4, designFlow: 80,  defaultEnabled: true,  defaultStartLevel: 1.2, defaultFlow: 80,  typhoonEnabled: true, typhoonStartLevel: 1.0, typhoonFlow: 80,  specText: '4×20m³/s · 排涝泵站' },
    慈江泵站:   { fallbackId: 'x-pump-cj',  totalUnits: 4, designFlow: 100, defaultEnabled: false, defaultStartLevel: 1.5, defaultFlow: 100, typhoonEnabled: true, typhoonStartLevel: 1.2, typhoonFlow: 100, specText: '4×25m³/s · 排涝泵站' },
    上虞枢纽泵: { fallbackId: 'x-pump-sy',  totalUnits: 6, designFlow: 165, defaultEnabled: true,  defaultStartLevel: 3.0, defaultFlow: 165, typhoonEnabled: true, typhoonStartLevel: 2.6, typhoonFlow: 165, specText: '6×27.5m³/s · 排涝泵站' },
    陶家路泵站: { fallbackId: 'x-pump-tjl', totalUnits: 5, designFlow: 200, defaultEnabled: true,  defaultStartLevel: 1.5, defaultFlow: 200, typhoonEnabled: true, typhoonStartLevel: 1.2, typhoonFlow: 200, specText: '5×40m³/s · 排涝泵站' },
  }

  // 可配置多套方案的工程：4 座水库 + 9 座重点水闸 + 6 座重点泵站（全链路统一）
  const CONFIGURABLE = [
    { type: 'reservoir', name: '四明湖水库' },
    { type: 'reservoir', name: '梁辉水库' },
    { type: 'reservoir', name: '陆埠水库' },
    { type: 'reservoir', name: '双溪口水库' },
    ...Object.keys(ALIGNED_SLUICE_META).map(name => ({ type: 'sluice', name })),
    ...Object.keys(ALIGNED_PUMP_META).map(name => ({ type: 'pump', name })),
  ]
  const EXTRA_PROJECTS = [
    { id: 'x-sxk-reservoir', type: 'reservoir', name: '双溪口水库' },
    ...Object.entries(ALIGNED_SLUICE_META).map(([name, m]) => ({ id: m.fallbackId, type: 'sluice', name })),
    ...Object.entries(ALIGNED_PUMP_META).map(([name, m]) => ({ id: m.fallbackId, type: 'pump', name })),
  ]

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

  function reservoirMeta(projectName) {
    const fallback = FALLBACK_RESERVOIR_META[projectName] || {
      deadLevel: 10, floodLimit: 15, normalPool: 16, floodHigh: 17, designLevel: 17.5, checkLevel: 18,
      maxDischarge: 200, safeDischarge: 80, rateLimit: 0.3,
      facilities: [{ value: 'DIS-DEFAULT-01', label: '溢洪道（2孔 · 最大开度3.0m）', name: '溢洪道', maxHoles: 2, maxOpening: 3.0, maxDischarge: 200 }],
    }
    const arc = selectableArchives().find(item => item.type === 'reservoir' && item.name === projectName)
    if (!arc) return clone(fallback)
    const arcFacs = (arc.dischargeStructures || [])
      .filter(item => item && item.structureId)
      .map(item => {
        const holes = Number(item.openingCount) || 2
        const maxOpen = Number(item.maxOpening) || (fallback.facilities[0] ? fallback.facilities[0].maxOpening : 4.0)
        return {
          value: item.structureId,
          label: `${item.name}（${holes}孔 · 最大开度${maxOpen}m）`,
          name: item.name,
          maxHoles: holes,
          maxOpening: maxOpen,
          maxDischarge: Number(item.maxDischarge) || Number(arc.maxDischarge) || fallback.maxDischarge,
        }
      })
    return {
      deadLevel: isNum(arc.deadWaterLevel) ? Number(arc.deadWaterLevel) : fallback.deadLevel,
      floodLimit: isNum(arc.floodLimitLevel) ? Number(arc.floodLimitLevel) : fallback.floodLimit,
      normalPool: isNum(arc.normalPoolLevel) ? Number(arc.normalPoolLevel) : fallback.normalPool,
      floodHigh: isNum(arc.floodControlHighLevel) ? Number(arc.floodControlHighLevel) : fallback.floodHigh,
      designLevel: isNum(arc.designFloodLevel) ? Number(arc.designFloodLevel) : fallback.designLevel,
      checkLevel: isNum(arc.checkFloodLevel) ? Number(arc.checkFloodLevel) : fallback.checkLevel,
      maxDischarge: isNum(arc.maxDischarge) ? Number(arc.maxDischarge) : fallback.maxDischarge,
      safeDischarge: isNum(arc.downstreamSafeDischarge) ? Number(arc.downstreamSafeDischarge) : fallback.safeDischarge,
      rateLimit: isNum(arc.levelChangeRateLimit) ? Number(arc.levelChangeRateLimit) : fallback.rateLimit,
      facilities: arcFacs.length ? arcFacs : clone(fallback.facilities),
    }
  }

  function sluiceMeta(projectName) {
    const fb = ALIGNED_SLUICE_META[projectName] || {
      totalHoles: 4, designFlow: 150, defaultEnabled: true, defaultOpenLevel: 1.2, defaultHoles: 4, typhoonEnabled: true, typhoonOpenLevel: 1.0, typhoonHoles: 4, specText: '水闸工程',
    }
    const arc = selectableArchives().find(item => item.type === 'sluice' && item.name === projectName)
    if (!arc) return clone(fb)
    const arcHoles = isNum(arc.gateHoleCount || arc.holeCount) ? Number(arc.gateHoleCount || arc.holeCount) : fb.totalHoles
    const arcFlow = isNum(arc.designFlow || arc.maxDischarge) ? Number(arc.designFlow || arc.maxDischarge) : fb.designFlow
    return {
      ...clone(fb),
      totalHoles: arcHoles,
      designFlow: arcFlow,
    }
  }

  function pumpMeta(projectName) {
    const fb = ALIGNED_PUMP_META[projectName] || {
      totalUnits: 4, designFlow: 100, defaultEnabled: true, defaultStartLevel: 1.5, defaultFlow: 100, typhoonEnabled: true, typhoonStartLevel: 1.2, typhoonFlow: 100, specText: '排涝泵站',
    }
    const arc = selectableArchives().find(item => item.type === 'pump' && item.name === projectName)
    if (!arc) return clone(fb)
    const arcUnits = isNum(arc.unitCount) ? Number(arc.unitCount) : fb.totalUnits
    const arcFlow = isNum(arc.designFlow || arc.totalFlow) ? Number(arc.designFlow || arc.totalFlow) : fb.designFlow
    return {
      ...clone(fb),
      totalUnits: arcUnits,
      designFlow: arcFlow,
    }
  }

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

  function facilityOptions(projectName) {
    return reservoirMeta(projectName).facilities
  }

  function emptyRule(min, max, flow, limitInflow) {
    return {
      id: nextId('rl'),
      min: min !== undefined ? min : null,
      max: max !== undefined ? max : null,
      flow: flow !== undefined ? flow : null,
      limitInflow: limitInflow !== undefined ? !!limitInflow : true,
    }
  }

  function emptyProcessRow(offset, value) {
    return {
      id: nextId('pt'),
      offset: offset !== undefined ? offset : 0,
      value: value !== undefined ? value : null,
    }
  }

  function emptyParams(type, mode, projectName) {
    const meta = type === 'reservoir' ? reservoirMeta(projectName) : null
    if (mode === 'level') {
      return {
        controlLevel: meta ? Number(meta.floodHigh.toFixed(2)) : null,
        afterFloodLevel: meta ? Number(meta.floodLimit.toFixed(2)) : null,
        allowedMaxFlow: meta ? meta.safeDischarge : null,
        reachStrategy: 'fast',
      }
    }
    if (mode === 'flow') {
      return {
        controlFlow: meta ? Math.min(meta.safeDischarge, meta.maxDischarge) : null,
        afterFloodLevel: meta ? Number(meta.floodLimit.toFixed(2)) : null,
        maxProtectLevel: meta ? Number(meta.floodHigh.toFixed(2)) : null,
      }
    }
    if (mode === 'directive') {
      return {
        interpMode: 'step',
        minProtectLevel: meta ? Number(meta.deadLevel.toFixed(2)) : null,
        rows: [emptyProcessRow(0, meta ? Math.round(meta.safeDischarge * 0.6) : 50), emptyProcessRow(6, meta ? meta.safeDischarge : 80)],
      }
    }
    if (mode === 'rule') {
      const fl = meta ? meta.floodLimit : 15.28
      const fh = meta ? meta.floodHigh : 17.28
      const mid = Number(((fl + fh) / 2).toFixed(2))
      const q1 = meta ? Math.round(meta.safeDischarge * 0.8) : 60
      const q2 = meta ? meta.safeDischarge : 80
      return {
        belowAction: 'eco',
        aboveAction: 'open',
        recessionTarget: Number(fl.toFixed(2)),
        rows: [emptyRule(Number(fl.toFixed(2)), mid, q1, true), emptyRule(mid, Number(fh.toFixed(2)), q2, true)],
      }
    }
    if (mode === 'gate-opening') {
      const sm = sluiceMeta(projectName)
      return { enabled: sm.defaultEnabled, openLevel: sm.defaultOpenLevel, holes: sm.defaultHoles }
    }
    if (mode === 'pump-flow') {
      const pm = pumpMeta(projectName)
      return { enabled: pm.defaultEnabled, startLevel: pm.defaultStartLevel, designFlow: pm.defaultFlow }
    }
    return {}
  }

  function normalizeGateParams(raw, projectName) {
    const sm = sluiceMeta(projectName)
    const p = raw && typeof raw === 'object' ? raw : {}
    const enabled = p.enabled !== undefined ? Boolean(p.enabled) : sm.defaultEnabled
    const openLevel = isNum(p.openLevel) ? Number(p.openLevel) : (isNum(p.opening) ? Number(p.opening) : sm.defaultOpenLevel)
    const holes = isNum(p.holes) ? Math.min(sm.totalHoles, Math.max(0, Math.round(Number(p.holes)))) : sm.defaultHoles
    return { enabled, openLevel, holes }
  }

  function normalizePumpParams(raw, projectName) {
    const pm = pumpMeta(projectName)
    const p = raw && typeof raw === 'object' ? raw : {}
    const enabled = p.enabled !== undefined ? Boolean(p.enabled) : pm.defaultEnabled
    const startLevel = isNum(p.startLevel) ? Number(p.startLevel) : pm.defaultStartLevel
    const designFlow = isNum(p.designFlow) ? Math.min(pm.designFlow, Math.max(0, Number(p.designFlow))) : pm.defaultFlow
    return { enabled, startLevel, designFlow }
  }

  // 将任意旧版/精简水库调度参数规范化到 v2 物理闭环口径
  function normalizeReservoirParams(mode, raw, projectName) {
    const base = emptyParams('reservoir', mode, projectName)
    const p = raw && typeof raw === 'object' ? clone(raw) : {}
    if (mode === 'level') {
      return {
        controlLevel: isNum(p.controlLevel) ? Number(p.controlLevel) : base.controlLevel,
        afterFloodLevel: isNum(p.afterFloodLevel) ? Number(p.afterFloodLevel) : base.afterFloodLevel,
        allowedMaxFlow: isNum(p.allowedMaxFlow) ? Number(p.allowedMaxFlow) : (p.allowedMaxFlow === null ? null : base.allowedMaxFlow),
        reachStrategy: p.reachStrategy === 'uniform' ? 'uniform' : 'fast',
      }
    }
    if (mode === 'flow') {
      return {
        controlFlow: isNum(p.controlFlow) ? Number(p.controlFlow) : base.controlFlow,
        afterFloodLevel: isNum(p.afterFloodLevel) ? Number(p.afterFloodLevel) : base.afterFloodLevel,
        maxProtectLevel: isNum(p.maxProtectLevel) ? Number(p.maxProtectLevel) : base.maxProtectLevel,
      }
    }
    if (mode === 'directive') {
      const rows = Array.isArray(p.rows) && p.rows.length
        ? p.rows.map(r => ({ id: r.id || nextId('pt'), offset: isNum(r.offset) ? Number(r.offset) : 0, value: isNum(r.value) ? Number(r.value) : null }))
        : base.rows
      return {
        interpMode: p.interpMode === 'linear' ? 'linear' : 'step',
        minProtectLevel: isNum(p.minProtectLevel) ? Number(p.minProtectLevel) : base.minProtectLevel,
        rows,
      }
    }
    if (mode === 'rule') {
      const rows = Array.isArray(p.rows) && p.rows.length
        ? p.rows.map(r => ({
          id: r.id || nextId('rl'),
          min: isNum(r.min) ? Number(r.min) : null,
          max: isNum(r.max) ? Number(r.max) : null,
          flow: isNum(r.flow) ? Number(r.flow) : null,
          limitInflow: r.limitInflow !== false,
        }))
        : base.rows
      return {
        belowAction: p.belowAction === 'inflow' ? 'inflow' : 'eco',
        aboveAction: p.aboveAction === 'maxSafe' ? 'maxSafe' : 'open',
        recessionTarget: isNum(p.recessionTarget) ? Number(p.recessionTarget) : base.recessionTarget,
        rows,
      }
    }
    return p
  }

  function emptyScheme(project, mode) {
    const nextMode = mode || modesFor(project.type)[0]
    return {
      id: nextId('ps'),
      projectId: project.id,
      projectType: project.type,
      projectName: project.name,
      name: '',
      mode: nextMode,
      conditionTag: '日常控蓄',
      version: 'v1.0',
      regulationId: 'REG-2026-001',
      regulationClause: '',
      params: emptyParams(project.type, nextMode, project.name),
      remark: '',
      updatedAt: '',
      versions: [],
    }
  }

  // 严格物理边界与闭环校验（兼顾水库、水闸、泵站）
  function issues(target) {
    const p = target.params || {}
    const errors = []
    const isRes = target.projectType === 'reservoir' || RESERVOIR_MODES.some(m => m.value === target.mode)
    const meta = isRes && target.projectName ? reservoirMeta(target.projectName) : null
    const req = (key, label) => { if (!isNum(p[key])) errors.push('请填写' + label) }
    const nonNeg = (key, label) => { if (isNum(p[key]) && Number(p[key]) < 0) errors.push(label + '不能为负数') }
    const checkWaterLevel = (key, label) => {
      if (!meta || !isNum(p[key])) return
      const v = Number(p[key])
      if (v < meta.deadLevel || v > meta.checkLevel) {
        errors.push(`${label}须在死水位 ${meta.deadLevel} m 至校核水位 ${meta.checkLevel} m 之间`)
      }
    }
    const checkFlowCap = (val, label) => {
      if (!meta || !isNum(val)) return
      if (Number(val) > meta.maxDischarge) {
        errors.push(`${label}（${val} m³/s）不得超过本库最大泄流能力 ${meta.maxDischarge} m³/s`)
      }
    }

    if (target.mode === 'level') {
      req('controlLevel', '控制目标水位')
      req('afterFloodLevel', '洪后回落水位')
      nonNeg('allowedMaxFlow', '下游控泄上限')
      checkWaterLevel('controlLevel', '控制目标水位')
      checkWaterLevel('afterFloodLevel', '洪后回落水位')
      if (isNum(p.controlLevel) && isNum(p.afterFloodLevel) && Number(p.afterFloodLevel) > Number(p.controlLevel)) {
        errors.push('洪后回落水位不宜高于控制目标水位')
      }
      checkFlowCap(p.allowedMaxFlow, '下游控泄上限')
    } else if (target.mode === 'flow') {
      req('controlFlow', '控制下泄流量')
      req('afterFloodLevel', '停止泄洪水位')
      req('maxProtectLevel', '保坝转敞泄水位')
      nonNeg('controlFlow', '控制下泄流量')
      checkFlowCap(p.controlFlow, '控制下泄流量')
      checkWaterLevel('afterFloodLevel', '停止泄洪水位')
      checkWaterLevel('maxProtectLevel', '保坝转敞泄水位')
      if (isNum(p.afterFloodLevel) && isNum(p.maxProtectLevel) && Number(p.maxProtectLevel) <= Number(p.afterFloodLevel)) {
        errors.push('保坝转敞泄水位必须高于停止泄洪水位')
      }
    } else if (target.mode === 'directive') {
      if (isNum(p.minProtectLevel)) {
        checkWaterLevel('minProtectLevel', '低水位保护线')
      }
      const rows = p.rows || []
      if (rows.length < 2) errors.push('过程至少需要两个采样点')
      rows.forEach((row, index) => {
        if (!isNum(row.offset) || Number(row.offset) < 0) errors.push('第' + (index + 1) + '行相对时刻无效')
        if (index && Number(row.offset) <= Number(rows[index - 1].offset)) errors.push('相对时刻须递增且不能重复')
        if (!isNum(row.value) || Number(row.value) < 0) errors.push('第' + (index + 1) + '行缺值或为负数')
      })
    } else if (target.mode === 'rule') {
      if (!p.belowAction) errors.push('请选择低于最低下限时的默认策略')
      if (!p.aboveAction) errors.push('请选择达到或高于最高上限时的保坝策略')
      if (isNum(p.recessionTarget)) checkWaterLevel('recessionTarget', '退水回落目标水位')
      const rows = p.rows || []
      if (!rows.length) errors.push('规则区间不能为空')
      rows.forEach((row, index) => {
        if (!isNum(row.min) || !isNum(row.max) || !isNum(row.flow) || Number(row.flow) < 0 || Number(row.min) >= Number(row.max)) {
          errors.push('第' + (index + 1) + '条规则缺项或下限不小于上限')
        } else {
          if (meta && (Number(row.min) < meta.deadLevel || Number(row.max) > meta.checkLevel)) {
            errors.push(`第${index + 1}条规则水位须在死水位 ${meta.deadLevel} m 至校核水位 ${meta.checkLevel} m 之间`)
          }
          checkFlowCap(row.flow, `第${index + 1}条规则出库流量`)
        }
      })
      if (!errors.length) {
        const sorted = rows.slice().sort((a, b) => Number(a.min) - Number(b.min))
        if (sorted.some((row, index) => index && Number(row.min) < Number(sorted[index - 1].max))) {
          errors.push('规则区间重叠（相邻区间请保持左闭右开衔接）')
        }
      }
    } else if (target.mode === 'gate-opening') {
      const sm = sluiceMeta(target.projectName)
      if (p.enabled !== false) {
        if (!isNum(p.openLevel) || Number(p.openLevel) < 0 || Number(p.openLevel) > 10) errors.push('请填写合理的控制起开水位（0 ~ 10 m）')
        if (!isNum(p.holes) || Number(p.holes) < 0) errors.push('请填写开启孔数')
        else if (Number(p.holes) > sm.totalHoles) errors.push(`开启孔数不得超过工程总孔数 ${sm.totalHoles} 孔`)
      }
    } else if (target.mode === 'pump-flow') {
      const pm = pumpMeta(target.projectName)
      if (p.enabled !== false) {
        if (!isNum(p.startLevel) || Number(p.startLevel) < 0 || Number(p.startLevel) > 10) errors.push('请填写合理的开机水位（0 ~ 10 m）')
        if (!isNum(p.designFlow) || Number(p.designFlow) <= 0) errors.push('请填写大于 0 的抽排流量')
        else if (Number(p.designFlow) > pm.designFlow) errors.push(`抽排流量不得超过设计流量 ${pm.designFlow} m³/s`)
      }
    }
    return [...new Set(errors)]
  }

  const text = value => (isNum(value) ? String(value) : '—')
  function summary(target) {
    const p = target.params || {}
    const filled = rows => (rows || []).filter(row => isNum(row.value)).length
    const total = (list, key) => (list || []).reduce((sum, item) => sum + (Number(item[key]) || 0), 0)
    if (target.mode === 'level') {
      return `目标 ${text(p.controlLevel)} m / 洪后 ${text(p.afterFloodLevel)} m / 上限 ${isNum(p.allowedMaxFlow) ? p.allowedMaxFlow + ' m³/s' : '按泄流能力'}`
    }
    if (target.mode === 'flow') {
      return `定流 ${text(p.controlFlow)} m³/s / 停泄 ${text(p.afterFloodLevel)} m / 保坝 ${text(p.maxProtectLevel)} m`
    }
    if (target.mode === 'directive') {
      const vals = (p.rows || []).map(r => Number(r.value)).filter(Number.isFinite)
      const range = vals.length ? `${Math.min(...vals)}~${Math.max(...vals)}m³/s` : `${filled(p.rows)}段`
      return `指令 ${range} / ${filled(p.rows)} 时段（${p.interpMode === 'linear' ? '插值' : '阶梯'}）`
    }
    if (target.mode === 'rule') {
      const rows = p.rows || []
      const maxQ = rows.length ? Math.max(...rows.map(r => Number(r.flow) || 0)) : 0
      const aboveTxt = p.aboveAction === 'maxSafe' ? '超限控泄' : '超限敞泄'
      return `规则 ${rows.length} 档（最高 ${maxQ} m³/s）· ${aboveTxt}`
    }
    if (target.mode === 'gate-opening') {
      const sm = sluiceMeta(target.projectName)
      if (p.enabled === false) return '关（全程关闭）'
      return `开 · ${Number(isNum(p.openLevel) ? p.openLevel : 0).toFixed(1)}m开 · ${isNum(p.holes) ? p.holes : sm.totalHoles}/${sm.totalHoles}孔`
    }
    if (target.mode === 'pump-flow') {
      if (p.enabled === false) return '关（停机不启泵）'
      return `开 · ${Number(isNum(p.startLevel) ? p.startLevel : 0).toFixed(1)}m开 · ${text(p.designFlow)} m³/s`
    }
    return '—'
  }

  // 估算该水库当前配置下的代表性出库流量（供地图气泡摘要与模拟引擎使用）
  function estimateOutflow(mode, params, projectName) {
    const p = params || {}
    const meta = reservoirMeta(projectName)
    if (mode === 'flow') return isNum(p.controlFlow) ? Number(p.controlFlow) : meta.safeDischarge
    if (mode === 'level') return isNum(p.allowedMaxFlow) ? Number(p.allowedMaxFlow) : meta.safeDischarge
    if (mode === 'rule') {
      const rows = (p.rows || []).map(r => Number(r.flow)).filter(Number.isFinite)
      return rows.length ? Math.max(...rows) : meta.safeDischarge
    }
    if (mode === 'directive') {
      const rows = (p.rows || []).map(r => Number(r.value)).filter(Number.isFinite)
      return rows.length ? Math.max(...rows) : meta.safeDischarge
    }
    return meta.safeDischarge
  }

  const PARAM_UNITS = { level: ['m', 'm³/s'], flow: ['m³/s', 'm'], directive: ['m³/s'], rule: ['m', 'm³/s'], 'gate-opening': ['m', '孔'], 'pump-flow': ['m', 'm³/s'] }

  function facilityCheck(record, project) {
    const params = record.params || {}
    if (!project) return { ok: true, reason: '' }
    if (record.mode === 'gate-opening') {
      const sm = sluiceMeta(project.name)
      const ok = params.enabled === false || !isNum(params.holes) || Number(params.holes) <= sm.totalHoles
      return { ok, reason: ok ? '' : `开启孔数超过当前工程档案总孔数 ${sm.totalHoles} 孔` }
    }
    if (record.mode === 'pump-flow') {
      const pm = pumpMeta(project.name)
      const ok = params.enabled === false || !isNum(params.designFlow) || Number(params.designFlow) <= pm.designFlow
      return { ok, reason: ok ? '' : `抽排流量超过当前工程档案设计流量 ${pm.designFlow} m³/s` }
    }
    return { ok: true, reason: '' }
  }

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
    const normParams = project && project.type === 'reservoir'
      ? normalizeReservoirParams(record.mode, record.params, project.name)
      : record.params
    const problems = project ? issues({ projectType: project.type, projectName: project.name, mode: record.mode, params: normParams }) : ['工程不存在']
    add('params', '参数完整性', project && !problems.length, '完整', problems[0])
    return checks
  }

  function seedScheme(projectId, projectType, projectName, id, name, mode, params, remark, updatedAt) {
    const conditionTag = /台风|预泄|强排/.test(name) ? (projectType === 'reservoir' ? '台风预泄' : '强排抢排') : (/错峰/.test(name) ? '错峰拦洪' : (/高水/.test(name) ? '高水保坝' : '日常控蓄'))
    return {
      id,
      projectId,
      projectType,
      projectName,
      name,
      mode,
      conditionTag,
      version: 'v1.0',
      regulationId: 'REG-2026-001',
      regulationClause: projectType === 'reservoir' ? '依据年度控制运用计划与分级控泄规程' : '依据《姚江平原排涝调度规程（2026版）》',
      params,
      remark,
      updatedAt,
      versions: [
        {
          version: 'v1.0',
          updatedAt: updatedAt || '2026-12-10 10:00',
          author: '市防指调度组',
          changeLog: '初始化 2026 汛期标准单工程调度预案',
          mode,
          conditionTag,
          params: clone(params),
          remark,
        },
      ],
    }
  }

  // 与余姚 4 大骨干水库 + 9 座重点水闸 + 6 座重点泵站全链路 1:1 对齐的标准预案库
  const GATE_SEED_SCHEMES = []
  const GATE_TYPHOON_IDS = {}
  const GATE_DEFAULT_MAP = {}
  Object.entries(ALIGNED_SLUICE_META).forEach(([name, m], idx) => {
    const defId = `ps-gate-${idx + 1}-def`
    const tyId = `ps-gate-${idx + 1}-ty`
    GATE_DEFAULT_MAP[m.fallbackId] = defId
    GATE_TYPHOON_IDS[name] = tyId
    GATE_SEED_SCHEMES.push(
      seedScheme(m.fallbackId, 'sluice', name, defId, '主汛期常规控泄', 'gate-opening',
        { enabled: m.defaultEnabled, openLevel: m.defaultOpenLevel, holes: m.defaultHoles },
        `${m.specText}，按常规水位启闭控泄`, '2026-12-10 10:50'),
      seedScheme(m.fallbackId, 'sluice', name, tyId, '台风强排全开', 'gate-opening',
        { enabled: m.typhoonEnabled, openLevel: m.typhoonOpenLevel, holes: m.typhoonHoles },
        '台风暴雨期间提前低水位开闸抢排', '2026-12-10 10:55')
    )
  })

  const PUMP_SEED_SCHEMES = []
  const PUMP_TYPHOON_IDS = {}
  const PUMP_DEFAULT_MAP = {}
  Object.entries(ALIGNED_PUMP_META).forEach(([name, m], idx) => {
    const defId = `ps-pump-${idx + 1}-def`
    const tyId = `ps-pump-${idx + 1}-ty`
    PUMP_DEFAULT_MAP[m.fallbackId] = defId
    PUMP_TYPHOON_IDS[name] = tyId
    PUMP_SEED_SCHEMES.push(
      seedScheme(m.fallbackId, 'pump', name, defId, '主汛期常规排涝', 'pump-flow',
        { enabled: m.defaultEnabled, startLevel: m.defaultStartLevel, designFlow: m.defaultFlow },
        `${m.specText}，按常规开机水位抽排`, '2026-12-10 11:02'),
      seedScheme(m.fallbackId, 'pump', name, tyId, '台风提前强排', 'pump-flow',
        { enabled: m.typhoonEnabled, startLevel: m.typhoonStartLevel, designFlow: m.typhoonFlow },
        '台风暴雨前降低开机水位提前预降河网底水', '2026-12-10 11:06')
    )
  })

  const SEED = {
    defaults: {
      'arc-1': 'ps-smh-rule',
      'arc-2': 'ps-lh-level',
      'arc-4': 'ps-lb-flow',
      'arc-13': 'ps-sxk-rule',
      ...GATE_DEFAULT_MAP,
      ...PUMP_DEFAULT_MAP,
    },
    schemes: [
      seedScheme('arc-1', 'reservoir', '四明湖水库', 'ps-smh-rule', '主汛期规则调度', 'rule',
        {
          belowAction: 'eco',
          aboveAction: 'open',
          recessionTarget: 15.28,
          rows: [
            { id: 'rl-smh-1', min: 15.28, max: 16.28, flow: 65, limitInflow: true },
            { id: 'rl-smh-2', min: 16.28, max: 17.28, flow: 80, limitInflow: true },
          ],
        },
        '汛限至防洪高分级控泄，低于汛限仅生态基流，超防洪高敞泄保坝', '2026-12-10 10:20'),
      seedScheme('arc-1', 'reservoir', '四明湖水库', 'ps-smh-flow', '台风前预泄控泄', 'flow',
        { controlFlow: 80, afterFloodLevel: 14.9, maxProtectLevel: 17.28 },
        '台风登陆前按安全泄量 80 m³/s 预泄腾库至 14.90 m，超防洪高自动转敞泄', '2026-12-10 10:24'),
      seedScheme('arc-2', 'reservoir', '梁辉水库', 'ps-lh-level', '汛期水位控制', 'level',
        { controlLevel: 45.2, afterFloodLevel: 41.5, allowedMaxFlow: 80, reachStrategy: 'fast' },
        '汛期以正常蓄水位 45.20 m 控蓄，洪后回落至汛限 41.50 m', '2026-12-10 10:32'),
      seedScheme('arc-2', 'reservoir', '梁辉水库', 'ps-lh-rule', '高水位规则调度', 'rule',
        {
          belowAction: 'eco',
          aboveAction: 'open',
          recessionTarget: 41.5,
          rows: [
            { id: 'rl-lh-1', min: 41.5, max: 45.2, flow: 60, limitInflow: true },
            { id: 'rl-lh-2', min: 45.2, max: 46.68, flow: 100, limitInflow: true },
          ],
        },
        '超汛限分级下泄，超防洪高 46.68 m 敞泄保坝', '2026-12-10 10:35'),
      seedScheme('arc-4', 'reservoir', '陆埠水库', 'ps-lb-flow', '汛期流量控制', 'flow',
        { controlFlow: 60, afterFloodLevel: 46.19, maxProtectLevel: 48.19 },
        '按 60 m³/s 控泄，降至汛限 46.19 m 停止主动泄洪，超 48.19 m 转敞泄', '2026-12-10 10:40'),
      seedScheme('arc-4', 'reservoir', '陆埠水库', 'ps-lb-rule', '高水位规则调度', 'rule',
        {
          belowAction: 'eco',
          aboveAction: 'open',
          recessionTarget: 46.19,
          rows: [
            { id: 'rl-lb-1', min: 46.19, max: 47.2, flow: 50, limitInflow: true },
            { id: 'rl-lb-2', min: 47.2, max: 48.19, flow: 90, limitInflow: true },
          ],
        },
        '按汛限至防洪高分段控泄', '2026-12-10 10:42'),
      seedScheme('arc-13', 'reservoir', '双溪口水库', 'ps-sxk-rule', '汛期规则调度', 'rule',
        {
          belowAction: 'eco',
          aboveAction: 'open',
          recessionTarget: 60.1,
          rows: [
            { id: 'rl-sxk-1', min: 60.1, max: 63.0, flow: 80, limitInflow: true },
            { id: 'rl-sxk-2', min: 63.0, max: 67.2, flow: 140, limitInflow: true },
          ],
        },
        '超汛限分级拦蓄错峰，超防洪高 67.20 m 敞泄保坝', '2026-12-10 10:46'),
      seedScheme('arc-13', 'reservoir', '双溪口水库', 'ps-sxk-dir', '指令流量错峰', 'directive',
        {
          interpMode: 'step',
          minProtectLevel: 54.6,
          rows: [
            { id: 'pt-sxk-1', offset: 0, value: 40 },
            { id: 'pt-sxk-2', offset: 12, value: 90 },
            { id: 'pt-sxk-3', offset: 24, value: 50 },
          ],
        },
        '按市防指分时段错峰指令下泄', '2026-12-10 10:48'),
      ...GATE_SEED_SCHEMES,
      ...PUMP_SEED_SCHEMES,
    ],
    scenarios: [],
  }
  SEED.scenarios = [
    {
      id: 'sc-main',
      name: '主汛期联合调度',
      season: '主汛期（台汛）',
      status: 'active',
      version: 'v1.2',
      sourceTag: '标准编制',
      author: '市防指调度组',
      targetDesc: '维持骨干水库汛限水位控蓄，确保余姚站水位控制在警戒水位（2.10m）以下，感潮口门候潮常规自排。',
      triggerLogic: 'or',
      triggers: [
        { metric: 'river_yuyao', op: '>=', value: 1.90 },
        { metric: 'res_smh', op: '>=', value: 15.00 },
      ],
      applicableCond: '24h面雨量 30~80 mm、无台风正面影响的主汛期常规降雨过程',
      prohibitedCond: '预报余姚站超保证水位 2.60 m 或四明湖超防洪高水位时，须切换至台风暴雨强排预案',
      regulationId: 'REG-2026-001',
      regulationClause: '《姚江平原排涝调度规程（2026 版）》第 2 章常规控运条款',
      remark: '主汛期常规调度，4 座骨干水库、9 座重点水闸及 6 座重点泵站均采用单工程默认方案。',
      updatedAt: '2026-12-10 09:20',
      members: SEED.schemes.filter(scheme => SEED.defaults[scheme.projectId] === scheme.id).map(memberFromScheme),
    },
    {
      id: 'sc-typhoon',
      name: '台风暴雨联合调度',
      season: '主汛期（台汛）',
      status: 'active',
      version: 'v2.1',
      sourceTag: '复盘迭代',
      author: '王立群',
      targetDesc: '台风登陆前四明湖按 80m³/s 预泄腾库、三中水库分级错峰；北排 6 泵提前降底水强排，力保余姚站洪峰不超保证水位 2.60m。',
      triggerLogic: 'or',
      triggers: [
        { metric: 'forecast_rain_24h', op: '>=', value: 100 },
        { metric: 'river_yuyao', op: '>=', value: 2.10 },
      ],
      applicableCond: '台风影响或 24h 预报面雨量 ≥ 100 mm、平原河网预报全面超警过程',
      prohibitedCond: '骨干排涝泵站检修停运或外海天文大潮超 3.50 m 顶托时，需经专家会商动态重算',
      regulationId: 'REG-2026-001',
      regulationClause: '《姚江平原排涝调度规程（2026 版）》第 3 章台风暴雨联调条款',
      remark: '台风强降雨场景，四明湖提前预泄腾库、其余水库分级错峰、9 闸全孔抢排、6 泵降低开机水位提前强排。',
      updatedAt: '2026-12-18 16:40',
      members: [
        memberFromScheme(SEED.schemes.find(scheme => scheme.id === 'ps-smh-flow')),
        memberFromScheme(SEED.schemes.find(scheme => scheme.id === 'ps-lh-rule')),
        {
          projectId: 'arc-4', projectType: 'reservoir', projectName: '陆埠水库', mode: 'flow',
          sourceSchemeId: 'ps-lb-flow', sourceSchemeName: '汛期流量控制',
          params: { controlFlow: 90, afterFloodLevel: 45.8, maxProtectLevel: 48.19 },
        },
        memberFromScheme(SEED.schemes.find(scheme => scheme.id === 'ps-sxk-rule')),
        ...Object.values(GATE_TYPHOON_IDS).map(id => memberFromScheme(SEED.schemes.find(scheme => scheme.id === id))),
        ...Object.values(PUMP_TYPHOON_IDS).map(id => memberFromScheme(SEED.schemes.find(scheme => scheme.id === id))),
      ],
      versions: [
        {
          version: 'v1.0',
          updatedAt: '2026-05-15 10:00',
          author: '市防指调度组',
          sourceTag: '标准编制',
          changeLog: '2026 汛前编制台风暴雨联合调度初版预案（四明湖控泄 65m³/s）',
          season: '主汛期（台汛）',
          targetDesc: '台风暴雨期四库分级控泄，平原闸泵常规强排。',
          triggers: [{ metric: 'forecast_rain_24h', op: '>=', value: 120 }],
          members: SEED.schemes.filter(scheme => SEED.defaults[scheme.projectId] === scheme.id).map(memberFromScheme),
        },
        {
          version: 'v2.0',
          updatedAt: '2026-08-16 14:30',
          author: '周明远',
          sourceTag: '复盘沉淀',
          changeLog: '结合「烟花(202631)」洪后复盘结论，四明湖预泄流量提至 80m³/s，北排 6 泵开机水位提前 0.2~0.4m',
          season: '主汛期（台汛）',
          targetDesc: '台风登陆前四明湖按 80m³/s 预泄腾库，北排泵群提前预排降底水。',
          triggers: [{ metric: 'forecast_rain_24h', op: '>=', value: 100 }, { metric: 'river_yuyao', op: '>=', value: 2.20 }],
          members: SEED.schemes.filter(scheme => SEED.defaults[scheme.projectId] === scheme.id).map(memberFromScheme),
        },
      ],
    },
    {
      id: 'sc-meiyu',
      name: '梅汛期高底水错峰联调',
      season: '梅汛期',
      status: 'active',
      version: 'v1.0',
      sourceTag: '标准编制',
      author: '市防指调度组',
      targetDesc: '针对梅汛期河网高底水与连续降雨，上游四库严控下泄为平原排涝让路，姚西北感潮闸泵抢潮外排。',
      triggerLogic: 'and',
      triggers: [
        { metric: 'forecast_rain_24h', op: '>=', value: 70 },
        { metric: 'river_zhangting', op: '>=', value: 2.00 },
      ],
      applicableCond: '梅汛期（6—7月）连续阴雨、平原河网底水 ≥ 1.95 m 过程',
      prohibitedCond: '水库水位逼近防洪高水位时须解除压泄限制，转入保坝优先调度',
      regulationId: 'REG-2026-002',
      regulationClause: '《余姚东排工程汛期运行规程》第 2 章高底水错峰条款',
      remark: '梅汛期长历时降雨场景，水库群以拦蓄错峰为主，减轻丈亭—姚江大闸干流行洪压力。',
      updatedAt: '2026-12-08 11:15',
      members: SEED.schemes.filter(scheme => SEED.defaults[scheme.projectId] === scheme.id).map(memberFromScheme),
    },
  ]
  SEED.scenarios.forEach(sc => {
    const curSnap = {
      version: sc.version || 'v1.0',
      updatedAt: sc.updatedAt,
      author: sc.author || '市防指调度组',
      sourceTag: sc.sourceTag || '标准编制',
      changeLog: sc.id === 'sc-typhoon' ? '微调陆埠水库控泄至 90m³/s 并细化余姚站 2.10m 触发阈值' : '现行批复启用版本',
      season: sc.season,
      targetDesc: sc.targetDesc,
      triggerLogic: sc.triggerLogic || 'or',
      triggers: clone(sc.triggers || []),
      members: clone(sc.members || []),
    }
    sc.versions = (sc.versions || []).concat([curSnap])
  })

  function normalizeStore(data) {
    if (!data || !Array.isArray(data.schemes) || !Array.isArray(data.scenarios) || !data.defaults) return clone(SEED)
    const liveProjects = projects()
    const resolvePid = (type, name, fallback) => {
      const hit = liveProjects.find(item => item.type === type && item.name === name)
      return hit ? hit.id : fallback
    }
    const nextDefaults = { ...data.defaults }
    const removedSchemeIds = new Set()
    data.schemes = data.schemes.filter(sc => {
      if (!sc) return false
      if (sc.projectType === 'reservoir' && sc.mode === 'opening') {
        removedSchemeIds.add(sc.id)
        return false
      }
      return true
    })
    data.schemes.forEach(sc => {
      const livePid = resolvePid(sc.projectType, sc.projectName, sc.projectId)
      if (livePid && livePid !== sc.projectId) {
        if (nextDefaults[sc.projectId] === sc.id) {
          nextDefaults[livePid] = sc.id
          delete nextDefaults[sc.projectId]
        }
        sc.projectId = livePid
      }
      if (sc.projectType === 'reservoir') sc.params = normalizeReservoirParams(sc.mode, sc.params, sc.projectName)
      else if (sc.projectType === 'sluice') sc.params = normalizeGateParams(sc.params, sc.projectName)
      else if (sc.projectType === 'pump') sc.params = normalizePumpParams(sc.params, sc.projectName)
      const seedSc = SEED.schemes.find(s => s.id === sc.id)
      if (!sc.version) sc.version = (seedSc && seedSc.version) || 'v1.0'
      if (!sc.conditionTag) sc.conditionTag = (seedSc && seedSc.conditionTag) || '日常控蓄'
      if (!sc.regulationId) sc.regulationId = (seedSc && seedSc.regulationId) || 'REG-2026-001'
      if (sc.regulationClause === undefined) sc.regulationClause = (seedSc && seedSc.regulationClause) || ''
      if (!Array.isArray(sc.versions) || !sc.versions.length) {
        sc.versions = [
          {
            version: sc.version,
            updatedAt: sc.updatedAt || '2026-12-10 10:00',
            author: '调度员',
            changeLog: '初始版本归档',
            mode: sc.mode,
            conditionTag: sc.conditionTag,
            params: clone(sc.params),
            remark: sc.remark || '',
          },
        ]
      }
    })
    Object.keys(nextDefaults).forEach(pid => {
      if (removedSchemeIds.has(nextDefaults[pid])) {
        const fallbackSc = data.schemes.find(sc => sc.projectId === pid)
        if (fallbackSc) nextDefaults[pid] = fallbackSc.id
        else delete nextDefaults[pid]
      }
    })
    data.defaults = nextDefaults
    // 增量补齐新增内置联合预案（如梅汛期预案）
    SEED.scenarios.forEach(seedScn => {
      if (!data.scenarios.some(s => s && s.id === seedScn.id)) {
        data.scenarios.push(clone(seedScn))
      }
    })
    data.scenarios.forEach(sc => {
      const seedScn = SEED.scenarios.find(s => s.id === sc.id)
      if (!sc.remark && sc.desc) sc.remark = sc.desc
      if (!sc.season) sc.season = (seedScn && seedScn.season) || (/梅汛/.test(sc.name || '') ? '梅汛期' : '主汛期（台汛）')
      if (!sc.status) sc.status = sc.reviewStatus === 'draft' ? 'draft' : ((seedScn && seedScn.status) || 'active')
      if (!sc.version) sc.version = (seedScn && seedScn.version) || 'v1.0'
      if (!sc.sourceTag) sc.sourceTag = sc.sceneTag ? String(sc.sceneTag).replace(/（.*）/, '') : ((seedScn && seedScn.sourceTag) || '标准编制')
      if (!sc.author) sc.author = (seedScn && seedScn.author) || '市防指调度组'
      if (!sc.targetDesc) sc.targetDesc = (seedScn && seedScn.targetDesc) || sc.remark || '库河闸泵协同削峰排涝，保障控制断面防洪安全。'
      if (sc.triggerLogic !== 'and' && sc.triggerLogic !== 'or') sc.triggerLogic = (seedScn && seedScn.triggerLogic) || 'or'
      if (!Array.isArray(sc.triggers)) sc.triggers = seedScn ? clone(seedScn.triggers) : []
      if (sc.applicableCond === undefined) sc.applicableCond = (seedScn && seedScn.applicableCond) || ''
      if (sc.prohibitedCond === undefined) sc.prohibitedCond = (seedScn && seedScn.prohibitedCond) || ''
      if (!sc.regulationId) sc.regulationId = (seedScn && seedScn.regulationId) || 'REG-2026-001'
      if (sc.regulationClause === undefined) sc.regulationClause = (seedScn && seedScn.regulationClause) || ''
      ;(sc.members || []).forEach(m => {
        if (!m) return
        const livePid = resolvePid(m.projectType, m.projectName, m.projectId)
        if (livePid) m.projectId = livePid
        if (m.projectType === 'reservoir' && m.mode === 'opening') {
          m.mode = 'flow'
          if (removedSchemeIds.has(m.sourceSchemeId)) {
            m.sourceSchemeId = ''
            m.sourceSchemeName = ''
          }
          m.params = normalizeReservoirParams('flow', {}, m.projectName)
        } else if (m.projectType === 'reservoir') m.params = normalizeReservoirParams(m.mode, m.params, m.projectName)
        else if (m.projectType === 'sluice') m.params = normalizeGateParams(m.params, m.projectName)
        else if (m.projectType === 'pump') m.params = normalizePumpParams(m.params, m.projectName)
      })
      if (!Array.isArray(sc.versions) || !sc.versions.length) {
        sc.versions = seedScn && Array.isArray(seedScn.versions)
          ? clone(seedScn.versions)
          : [
            {
              version: sc.version,
              updatedAt: sc.updatedAt || formatStampNow(),
              author: sc.author,
              sourceTag: sc.sourceTag,
              changeLog: '初始化预案基线版本',
              season: sc.season,
              targetDesc: sc.targetDesc,
              triggers: clone(sc.triggers),
              members: clone(sc.members || []),
            },
          ]
      }
    })
    return data
  }

  function load() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY)
      if (raw) {
        const parsed = JSON.parse(raw)
        if (parsed && Array.isArray(parsed.schemes) && Array.isArray(parsed.scenarios) && parsed.defaults) {
          return normalizeStore(parsed)
        }
      }
    } catch (_) { /* ignore */ }
    return normalizeStore(clone(SEED))
  }

  function save(data) {
    try { localStorage.setItem(STORAGE_KEY, JSON.stringify(data)) } catch (_) { /* ignore */ }
  }

  function schemesFor(type, name, data) {
    const store = data || load()
    return store.schemes
      .filter(scheme => scheme.projectType === type && scheme.projectName === name)
      .map(scheme => ({ ...clone(scheme), isDefault: store.defaults[scheme.projectId] === scheme.id }))
      .sort((a, b) => Number(b.isDefault) - Number(a.isDefault))
  }

  function memberFromScheme(scheme) {
    return {
      projectId: scheme.projectId,
      projectType: scheme.projectType,
      projectName: scheme.projectName,
      mode: scheme.mode,
      params: clone(scheme.params),
      sourceSchemeId: scheme.id,
      sourceSchemeName: scheme.name,
    }
  }

  function buildMembers(data) {
    const store = data || load()
    return projects().filter(project => project.configurable).map(project => {
      const scheme = store.schemes.find(item => item.id === store.defaults[project.id])
      return scheme
        ? memberFromScheme(scheme)
        : {
          projectId: project.id,
          projectType: project.type,
          projectName: project.name,
          mode: modesFor(project.type)[0],
          params: emptyParams(project.type, undefined, project.name),
          sourceSchemeId: '',
          sourceSchemeName: '',
        }
    })
  }

  function iterateScenarioVersion(store, scenarioId, payload) {
    const target = (store.scenarios || []).find(s => s && s.id === scenarioId)
    if (!target) return null
    const now = payload.updatedAt || formatStampNow()
    const nextVer = String(payload.version || bumpVersionText(target.version, payload.bumpKind || 'minor')).trim()
    if (!Array.isArray(target.versions)) target.versions = []
    if (!target.versions.some(v => v.version === target.version)) {
      target.versions.push({
        version: target.version || 'v1.0',
        updatedAt: target.updatedAt || now,
        author: target.author || '市防指调度组',
        sourceTag: target.sourceTag || '标准编制',
        changeLog: '历史版本归档',
        season: target.season,
        targetDesc: target.targetDesc,
        triggerLogic: target.triggerLogic || 'or',
        triggers: clone(target.triggers || []),
        members: clone(target.members || []),
      })
    }
    if (payload.members) target.members = clone(payload.members)
    if (payload.season) target.season = payload.season
    if (payload.targetDesc !== undefined) target.targetDesc = payload.targetDesc
    if (payload.triggerLogic === 'and' || payload.triggerLogic === 'or') target.triggerLogic = payload.triggerLogic
    if (payload.triggers) target.triggers = clone(payload.triggers)
    if (payload.applicableCond !== undefined) target.applicableCond = payload.applicableCond
    if (payload.prohibitedCond !== undefined) target.prohibitedCond = payload.prohibitedCond
    if (payload.remark !== undefined) target.remark = payload.remark
    if (payload.status) target.status = payload.status
    target.version = nextVer
    target.updatedAt = now
    target.author = payload.author || '调度员'
    target.sourceTag = payload.sourceTag || '版本迭代'
    const snap = {
      version: nextVer,
      updatedAt: now,
      author: target.author,
      sourceTag: target.sourceTag,
      changeLog: payload.changeLog || `发布 ${nextVer} 修订版`,
      season: target.season,
      targetDesc: target.targetDesc,
      triggerLogic: target.triggerLogic || 'or',
      triggers: clone(target.triggers || []),
      members: clone(target.members || []),
    }
    const existIdx = target.versions.findIndex(v => v.version === nextVer)
    if (existIdx >= 0) target.versions.splice(existIdx, 1, snap)
    else target.versions.push(snap)
    return target
  }

  function rollbackScenarioVersion(store, scenarioId, verItem) {
    const target = (store.scenarios || []).find(s => s && s.id === scenarioId)
    if (!target || !verItem) return null
    const nextVer = bumpVersionText(target.version, 'minor')
    return iterateScenarioVersion(store, scenarioId, {
      version: nextVer,
      author: '调度员',
      sourceTag: '版本回滚',
      changeLog: `由 ${verItem.version} 快照回滚恢复`,
      season: verItem.season || target.season,
      targetDesc: verItem.targetDesc || target.targetDesc,
      triggerLogic: verItem.triggerLogic || target.triggerLogic || 'or',
      triggers: verItem.triggers || target.triggers,
      members: verItem.members || target.members,
    })
  }

  function iterateSchemeVersion(store, schemeId, payload) {
    const target = (store.schemes || []).find(s => s && s.id === schemeId)
    if (!target) return null
    const now = payload.updatedAt || formatStampNow()
    const nextVer = String(payload.version || bumpVersionText(target.version, payload.bumpKind || 'minor')).trim()
    if (!Array.isArray(target.versions)) target.versions = []
    if (!target.versions.some(v => v.version === target.version)) {
      target.versions.push({
        version: target.version || 'v1.0',
        updatedAt: target.updatedAt || now,
        author: '调度员',
        changeLog: '历史基线归档',
        mode: target.mode,
        conditionTag: target.conditionTag,
        params: clone(target.params),
        remark: target.remark || '',
      })
    }
    if (payload.mode) target.mode = payload.mode
    if (payload.params) target.params = clone(payload.params)
    if (payload.conditionTag) target.conditionTag = payload.conditionTag
    if (payload.remark !== undefined) target.remark = payload.remark
    target.version = nextVer
    target.updatedAt = now
    const snap = {
      version: nextVer,
      updatedAt: now,
      author: payload.author || '调度员',
      changeLog: payload.changeLog || `发布 ${nextVer} 修订版`,
      mode: target.mode,
      conditionTag: target.conditionTag,
      params: clone(target.params),
      remark: target.remark || '',
    }
    const existIdx = target.versions.findIndex(v => v.version === nextVer)
    if (existIdx >= 0) target.versions.splice(existIdx, 1, snap)
    else target.versions.push(snap)
    return target
  }

  function rollbackSchemeVersion(store, schemeId, verItem) {
    const target = (store.schemes || []).find(s => s && s.id === schemeId)
    if (!target || !verItem) return null
    return iterateSchemeVersion(store, schemeId, {
      version: bumpVersionText(target.version, 'minor'),
      changeLog: `回滚恢复至 ${verItem.version} 参数快照`,
      mode: verItem.mode || target.mode,
      conditionTag: verItem.conditionTag || target.conditionTag,
      params: verItem.params || target.params,
      remark: verItem.remark != null ? verItem.remark : target.remark,
    })
  }

  function matchRecommendedScenario(metrics, customStore) {
    const store = customStore || load()
    const m = metrics || {}
    const valMap = {
      forecast_rain_24h: Number(m.rain24h),
      river_yuyao: Number(m.yuyaoPeak),
      river_zhangting: Number(m.zhangtingPeak),
      res_smh: Number(m.smhPeak),
      tide_high: Number(m.tidePeak),
    }
    const candidates = (store.scenarios || []).filter(s => s && s.status !== 'archived' && Array.isArray(s.triggers) && s.triggers.length)
    let best = null
    candidates.forEach(sc => {
      const hitReasons = []
      sc.triggers.forEach(tr => {
        const actual = valMap[tr.metric]
        if (!Number.isFinite(actual) || !Number.isFinite(Number(tr.value))) return
        const th = Number(tr.value)
        const op = tr.op || '>='
        const pass = op === '<=' ? actual <= th : (op === '>' ? actual > th : actual >= th)
        if (pass) {
          const meta = TRIGGER_METRIC_MAP[tr.metric] || { label: tr.metric, unit: '' }
          const opText = op === '<=' ? '≤' : '≥'
          hitReasons.push(`${meta.label} ${Number(actual.toFixed(2))}${meta.unit} ${opText} ${th}${meta.unit}`)
        }
      })
      const logic = sc.triggerLogic === 'and' ? 'and' : 'or'
      const matched = logic === 'and'
        ? (hitReasons.length === sc.triggers.length)
        : (hitReasons.length > 0)
      if (!matched) return
      const ratio = hitReasons.length / sc.triggers.length
      const score = hitReasons.length * 10 + ratio * 5 + (logic === 'and' ? 2 : 0) + (sc.id === 'sc-typhoon' ? 1 : 0)
      if (!best || score > best.score) {
        best = { scenario: sc, triggerLogic: logic, hitReasons, matchedCount: hitReasons.length, totalTriggers: sc.triggers.length, score }
      }
    })
    return best
  }

  function buildMembersFromRun(run, store) {
    const base = buildMembers(store)
    if (!run) return base
    const resPlans = Array.isArray(run.reservoirPlans) ? run.reservoirPlans : []
    const gatePlans = Array.isArray(run.gatePlans) ? run.gatePlans : []
    const pumpPlans = Array.isArray(run.pumpPlans) ? run.pumpPlans : []
    base.forEach(mb => {
      if (mb.projectType === 'reservoir') {
        const hit = resPlans.find(p => p && (p.projectName === mb.projectName || (p.name && mb.projectName.indexOf(p.name) === 0)))
        if (hit && hit.mode && RESERVOIR_MODES.some(x => x.value === hit.mode)) {
          mb.mode = hit.mode
          mb.params = normalizeReservoirParams(hit.mode, hit.params || {}, mb.projectName)
          if (hit.sourceSchemeName) mb.sourceSchemeName = hit.sourceSchemeName
        } else if (mb.projectName === '四明湖水库' && isNum(run.preReleaseFlow)) {
          mb.mode = 'flow'
          mb.params = normalizeReservoirParams('flow', { controlFlow: Number(run.preReleaseFlow), afterFloodLevel: 15.28, maxProtectLevel: 17.28 }, mb.projectName)
        }
      } else if (mb.projectType === 'sluice') {
        const hit = gatePlans.find(p => p && p.projectName === mb.projectName)
        if (hit && hit.params) mb.params = normalizeGateParams(hit.params, mb.projectName)
      } else if (mb.projectType === 'pump') {
        const hit = pumpPlans.find(p => p && p.projectName === mb.projectName)
        if (hit && hit.params) mb.params = normalizePumpParams(hit.params, mb.projectName)
        else if (isNum(run.pumpEarlyOffset) && mb.params && isNum(mb.params.startLevel)) {
          mb.params.startLevel = Number(Math.max(0.8, Number(mb.params.startLevel) - Number(run.pumpEarlyOffset)).toFixed(2))
        }
      }
    })
    return base
  }

  function depositScenarioFromRun(options) {
    const opts = options || {}
    const store = load()
    const members = buildMembersFromRun(opts.run, store)
    const now = formatStampNow()
    const triggers = Array.isArray(opts.triggers) && opts.triggers.length
      ? clone(opts.triggers)
      : (isNum(opts.rainMm) ? [{ metric: 'forecast_rain_24h', op: '>=', value: Math.max(50, Math.round(Number(opts.rainMm) * 0.85)) }] : [])
    if (opts.depositMode === 'iterate' && opts.targetScenarioId) {
      const updated = iterateScenarioVersion(store, opts.targetScenarioId, {
        bumpKind: opts.bumpKind || 'major',
        version: opts.version,
        author: opts.author || '调度决策组',
        sourceTag: opts.sourceTag || '方案沉淀',
        changeLog: opts.changeLog || `由方案「${(opts.run && opts.run.name) || ''}」沉淀迭代更新参数`,
        season: opts.season,
        targetDesc: opts.targetDesc,
        applicableCond: opts.applicableCond,
        prohibitedCond: opts.prohibitedCond,
        triggers: triggers.length ? triggers : undefined,
        members,
        updatedAt: now,
      })
      save(store)
      return updated
    }
    const id = nextId('scn')
    const created = {
      id,
      name: String(opts.name || '新建沉淀联合预案').trim(),
      season: opts.season || '主汛期（台汛）',
      status: opts.status || 'active',
      version: 'v1.0',
      sourceTag: opts.sourceTag || '方案沉淀',
      author: opts.author || '调度决策组',
      targetDesc: opts.targetDesc || opts.desc || '',
      triggerLogic: opts.triggerLogic === 'and' ? 'and' : 'or',
      triggers,
      applicableCond: opts.applicableCond || '',
      prohibitedCond: opts.prohibitedCond || '',
      regulationId: opts.regulationId || 'REG-2026-001',
      regulationClause: opts.regulationClause || '依据《姚江平原排涝调度规程（2026 版）》及实战优选成果',
      remark: opts.desc || opts.remark || '',
      updatedAt: now,
      members,
      versions: [
        {
          version: 'v1.0',
          updatedAt: now,
          author: opts.author || '调度决策组',
          sourceTag: opts.sourceTag || '方案沉淀',
          changeLog: opts.changeLog || '由优选调度方案首次沉淀建档',
          season: opts.season || '主汛期（台汛）',
          targetDesc: opts.targetDesc || opts.desc || '',
          triggers: clone(triggers),
          members: clone(members),
        },
      ],
    }
    store.scenarios.unshift(created)
    save(store)
    return created
  }

  window.DispatchPreset = {
    STORAGE_KEY,
    LEGACY_STORAGE_KEY,
    TYPES,
    TYPE_LABEL,
    TYPE_COLOR,
    RESERVOIR_MODES,
    MODE_LABEL,
    MODE_SHORT_BADGE,
    REACH_STRATEGY_OPTIONS,
    BELOW_RULE_OPTIONS,
    ABOVE_RULE_OPTIONS,
    INTERP_MODE_OPTIONS,
    SEASON_OPTIONS,
    CONDITION_TAGS,
    STATUS_META,
    TRIGGER_METRICS,
    TRIGGER_METRIC_MAP,
    PARAM_UNITS,
    loadRegulationDocs,
    formatStampNow,
    bumpVersionText,
    formatTriggerRule,
    iterateScenarioVersion,
    rollbackScenarioVersion,
    iterateSchemeVersion,
    rollbackSchemeVersion,
    matchRecommendedScenario,
    buildMembersFromRun,
    depositScenarioFromRun,
    modesFor,
    projects,
    reservoirMeta,
    sluiceMeta,
    pumpMeta,
    facilityOptions,
    emptyParams,
    emptyScheme,
    normalizeReservoirParams,
    normalizeGateParams,
    normalizePumpParams,
    issues,
    summary,
    estimateOutflow,
    parameterChecks,
    load,
    save,
    schemesFor,
    buildMembers,
    memberFromScheme,
    clone,
    nextId,
  }

  /**
   * 调度参数表单：按工程类型与调度模式录入或展示参数（调度预案 + 一键模式共用同一组件）。
   * scheme 为 { projectType, projectName, mode, params }；readonly 时只读展示。
   */
  window.DispatchParamForm = {
    name: 'DispatchParamForm',
    props: {
      scheme: { type: Object, required: true },
      facilityOptions: { type: Array, default: () => [] },
      readonly: { type: Boolean, default: false },
    },
    data() {
      return {
        isNarrow: typeof window !== 'undefined' ? window.innerWidth <= 768 : false,
        reachOptions: REACH_STRATEGY_OPTIONS,
        belowOptions: BELOW_RULE_OPTIONS,
        aboveOptions: ABOVE_RULE_OPTIONS,
        interpOptions: INTERP_MODE_OPTIONS,
      }
    },
    computed: {
      isReservoir() {
        return this.scheme.projectType === 'reservoir' || RESERVOIR_MODES.some(m => m.value === this.scheme.mode)
      },
      isSluice() {
        return this.scheme.projectType === 'sluice' || this.scheme.mode === 'gate-opening'
      },
      isPump() {
        return this.scheme.projectType === 'pump' || this.scheme.mode === 'pump-flow'
      },
      resMeta() {
        return this.isReservoir && this.scheme.projectName ? reservoirMeta(this.scheme.projectName) : null
      },
      gateMeta() {
        return this.isSluice && this.scheme.projectName ? sluiceMeta(this.scheme.projectName) : null
      },
      pumpMetaObj() {
        return this.isPump && this.scheme.projectName ? pumpMeta(this.scheme.projectName) : null
      },
      resolvedFacilities() {
        if (this.facilityOptions && this.facilityOptions.length) return this.facilityOptions
        return this.resMeta ? this.resMeta.facilities : []
      },
      selectedFacility() {
        const id = this.scheme.params && this.scheme.params.facilityId
        return this.resolvedFacilities.find(item => item.value === id) || null
      },
      scalarFields() {
        const defs = {
          level: [
            ['controlLevel', '控制目标水位（m）', 2, true],
            ['afterFloodLevel', '洪后回落水位（m）', 2, true],
            ['allowedMaxFlow', '下游控泄上限（m³/s）', 1, false],
          ],
          flow: [
            ['controlFlow', '控制下泄流量（m³/s）', 1, true],
            ['afterFloodLevel', '停止泄洪水位（m）', 2, true],
            ['maxProtectLevel', '保坝转敞泄水位（m）', 2, true],
          ],
          opening: [],
          directive: [
            ['minProtectLevel', '低水位保护线（m）', 2, false],
          ],
          rule: [
            ['recessionTarget', '退水回落目标水位（m）', 2, false],
          ],
        }
        return (defs[this.scheme.mode] || []).map(([key, label, precision, required]) => ({ key, label, precision, required }))
      },
      readonlyFields() {
        const extra = []
        if (this.scheme.mode === 'level') {
          const hit = REACH_STRATEGY_OPTIONS.find(o => o.value === this.scheme.params.reachStrategy)
          extra.push({ label: '达标方式', value: hit ? hit.label : '尽快达标' })
        }
        if (this.scheme.mode === 'directive') {
          extra.push({ label: '执行口径', value: this.scheme.params.interpMode === 'linear' ? '线性插值' : '阶梯保持' })
        }
        if (this.scheme.mode === 'rule') {
          const b = BELOW_RULE_OPTIONS.find(o => o.value === this.scheme.params.belowAction)
          const a = ABOVE_RULE_OPTIONS.find(o => o.value === this.scheme.params.aboveAction)
          extra.push({ label: '低于最低下限策略', value: b ? b.label : '不泄洪（生态基流）' })
          extra.push({ label: '超最高上限保坝策略', value: a ? a.label : '按最大泄流能力敞泄' })
        }
        if (this.scheme.mode === 'gate-opening') {
          const p = this.scheme.params || {}
          extra.push({ label: '启闭开关', value: p.enabled === false ? '关（全程关闭）' : '开' })
          if (p.enabled !== false) {
            extra.push({ label: '控制起开水位', value: `${this.text(p.openLevel)} m` })
            extra.push({ label: '开启孔数', value: `${this.text(p.holes)} / ${this.gateMeta ? this.gateMeta.totalHoles : '—'} 孔` })
          }
        }
        if (this.scheme.mode === 'pump-flow') {
          const p = this.scheme.params || {}
          extra.push({ label: '启停开关', value: p.enabled === false ? '关（停机）' : '开' })
          if (p.enabled !== false) {
            extra.push({ label: '开机水位', value: `${this.text(p.startLevel)} m` })
            extra.push({ label: '抽排流量', value: `${this.text(p.designFlow)} m³/s` })
          }
        }
        return this.scalarFields.map(field => ({ label: field.label, value: this.text(this.scheme.params[field.key]) })).concat(extra)
      },
      fieldSpan() {
        return this.isNarrow ? 24 : 12
      },
      opsColumn() {
        return this.readonly ? [] : [{ title: '操作', dataIndex: 'ops', width: 68, slotName: 'ops' }]
      },
      processColumns() {
        return [
          { title: '相对时刻（h）', dataIndex: 'offset', width: 120, slotName: 'offset' },
          { title: '指令流量（m³/s）', dataIndex: 'value', slotName: 'value' },
          ...this.opsColumn,
        ]
      },
      ruleColumns() {
        return [
          { title: '下限（m）', dataIndex: 'min', width: 108, slotName: 'min' },
          { title: '上限（m）', dataIndex: 'max', width: 108, slotName: 'max' },
          { title: '出库（m³/s）', dataIndex: 'flow', width: 118, slotName: 'flow' },
          { title: '不大于入库', dataIndex: 'limitInflow', width: 96, align: 'center', slotName: 'limitInflow' },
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
      onFacilityChange(val) {
        const hit = this.resolvedFacilities.find(item => item.value === val)
        if (hit) this.scheme.params.openHoles = hit.maxHoles
      },
      addRow() {
        const rows = this.scheme.params.rows
        const last = rows[rows.length - 1]
        rows.push(emptyProcessRow(last && this.text(last.offset) !== '—' ? Number(last.offset) + 6 : 0, null))
      },
      addRule() {
        const rows = this.scheme.params.rows
        const last = rows[rows.length - 1]
        const nextMin = last && isNum(last.max) ? Number(last.max) : null
        rows.push(emptyRule(nextMin, null, null, true))
      },
    },
    template: `
      <div class="dpf">
        <!-- 同步自「工程档案 / 水库」的特征水位与泄流能力只读基准 -->
        <div v-if="resMeta" class="dpf-ref-bar">
          <span class="dpf-ref-title">工程档案 / 水库</span>
          <span class="dpf-ref-item"><em>死水位</em><strong>{{ resMeta.deadLevel }} m</strong></span>
          <span class="dpf-ref-item"><em>汛限</em><strong>{{ resMeta.floodLimit }} m</strong></span>
          <span class="dpf-ref-item"><em>防洪高</em><strong>{{ resMeta.floodHigh }} m</strong></span>
          <span class="dpf-ref-item"><em>校核</em><strong>{{ resMeta.checkLevel }} m</strong></span>
          <span class="dpf-ref-item"><em>最大泄流</em><strong>{{ resMeta.maxDischarge }} m³/s</strong></span>
          <span class="dpf-ref-item"><em>下游安全泄量</em><strong>{{ resMeta.safeDischarge }} m³/s</strong></span>
        </div>

        <div v-if="readonly" class="pro-detail">
          <div class="pro-detail-grid">
            <div v-for="field in readonlyFields" :key="field.label" class="pro-detail-field">
              <div class="pro-detail-label">{{ field.label }}</div>
              <div class="pro-detail-value">{{ field.value }}</div>
            </div>
          </div>
        </div>
        <template v-else>
          <a-row v-if="scalarFields.length" :gutter="14">
            <a-col v-for="field in scalarFields" :key="field.key" :span="fieldSpan">
              <a-form-item :label="field.label" :required="field.required" asterisk-position="end">
                <a-input-number v-model="scheme.params[field.key]" :precision="field.precision" :min="0" style="width: 100%" />
                <div v-if="field.key === 'allowedMaxFlow'" class="dpf-tip">优先满足下游控泄上限；不填则按档案最大泄流能力约束。</div>
                <div v-else-if="field.key === 'maxProtectLevel'" class="dpf-tip">库水位超此值时自动突破恒定流量，转入敞泄保坝。</div>
                <div v-else-if="field.key === 'afterFloodLevel' && scheme.mode === 'flow'" class="dpf-tip">降至该水位以下停止主动泄洪，转入蓄水或生态基流。</div>
                <div v-else-if="field.key === 'minProtectLevel'" class="dpf-tip">低于此水位停止按指令强泄，防止拉空死库容。</div>
              </a-form-item>
            </a-col>
            <a-col v-if="scheme.mode === 'level'" :span="fieldSpan">
              <a-form-item label="达标控泄方式">
                <a-select v-model="scheme.params.reachStrategy" :options="reachOptions" />
              </a-form-item>
            </a-col>
            <a-col v-if="scheme.mode === 'directive'" :span="fieldSpan">
              <a-form-item label="过程执行口径">
                <a-select v-model="scheme.params.interpMode" :options="interpOptions" />
              </a-form-item>
            </a-col>
          </a-row>
          <div v-if="scheme.mode === 'level'" class="dpf-tip" style="margin:-4px 0 10px;">受工程实际泄流能力硬约束；下游控泄上限优先满足，超防洪高水位时自动转保坝泄洪并告警。</div>
        </template>

        <div v-if="scheme.mode === 'directive'" class="dpf-block">
          <div class="dpf-block-head">
            <span class="dpf-block-title">指令流量过程（m³/s）</span>
            <a-button v-if="!readonly" size="mini" @click="addRow">添加时段</a-button>
          </div>
          <a-table size="small" :columns="processColumns" :data="scheme.params.rows" :pagination="false" :bordered="false" row-key="id">
            <template #offset="{ record }">
              <a-input-number v-if="!readonly" v-model="record.offset" :precision="1" :min="0" size="small" hide-button style="width: 100%" />
              <span v-else>{{ record.offset }}</span>
            </template>
            <template #value="{ record }">
              <a-input-number
                v-if="!readonly"
                v-model="record.value"
                :precision="1"
                :min="0"
                size="small"
                hide-button
                style="width: 100%"
              />
              <span v-else>{{ record.value }}</span>
            </template>
            <template #ops="{ record }">
              <a-link v-if="!readonly" status="danger" @click="scheme.params.rows.splice(indexOf('rows', record), 1)">移除</a-link>
            </template>
          </a-table>
          <div v-if="!readonly" class="dpf-tip">
            相对时刻为起报后的小时数；默认按阶梯保持执行。
          </div>
        </div>

        <div v-if="scheme.mode === 'rule'" class="dpf-block">
          <a-row v-if="!readonly" :gutter="12" style="margin-bottom:6px;">
            <a-col :span="fieldSpan">
              <a-form-item label="低于最低下限时策略" required asterisk-position="end" style="margin-bottom:8px;">
                <a-select v-model="scheme.params.belowAction" :options="belowOptions" size="small" />
              </a-form-item>
            </a-col>
            <a-col :span="fieldSpan">
              <a-form-item label="达到或超最高上限保坝策略" required asterisk-position="end" style="margin-bottom:8px;">
                <a-select v-model="scheme.params.aboveAction" :options="aboveOptions" size="small" />
              </a-form-item>
            </a-col>
          </a-row>
          <div class="dpf-block-head">
            <span class="dpf-block-title">分级控泄区间规则（左闭右开 [下限, 上限)）</span>
            <a-button v-if="!readonly" size="mini" @click="addRule">添加规则</a-button>
          </div>
          <a-table size="small" :columns="ruleColumns" :data="scheme.params.rows" :pagination="false" :bordered="false" row-key="id">
            <template #min="{ record }">
              <a-input-number v-if="!readonly" v-model="record.min" :precision="2" :min="0" size="small" hide-button style="width: 100%" />
              <span v-else>{{ record.min }}</span>
            </template>
            <template #max="{ record }">
              <a-input-number v-if="!readonly" v-model="record.max" :precision="2" :min="0" size="small" hide-button style="width: 100%" />
              <span v-else>{{ record.max }}</span>
            </template>
            <template #flow="{ record }">
              <a-input-number v-if="!readonly" v-model="record.flow" :precision="0" :min="0" :max="resMeta ? resMeta.maxDischarge : undefined" size="small" hide-button style="width: 100%" />
              <span v-else>{{ record.flow }}</span>
            </template>
            <template #limitInflow="{ record }">
              <a-switch v-if="!readonly" v-model="record.limitInflow" size="small" />
              <span v-else>{{ record.limitInflow ? '是' : '否' }}</span>
            </template>
            <template #ops="{ record }">
              <a-link v-if="!readonly" status="danger" @click="scheme.params.rows.splice(indexOf('rows', record), 1)">移除</a-link>
            </template>
          </a-table>
          <div v-if="!readonly" class="dpf-tip">全水位域闭环求解：未落入分级区间时自动执行上方「低于下限 / 超上限保坝」策略；勾选「不大于入库」避免涨水期人为造峰（预泄期建议关闭）。</div>
        </div>

        <!-- 同步自「工程档案 / 水闸」或「工程档案 / 泵站」只读基准 -->
        <div v-if="gateMeta" class="dpf-ref-bar">
          <span class="dpf-ref-title">工程档案 / 水闸</span>
          <span class="dpf-ref-item"><em>总孔数</em><strong>{{ gateMeta.totalHoles }} 孔</strong></span>
          <span class="dpf-ref-item"><em>设计流量</em><strong>{{ gateMeta.designFlow }} m³/s</strong></span>
          <span class="dpf-ref-item"><em>工程概况</em><strong>{{ gateMeta.specText }}</strong></span>
        </div>
        <div v-if="pumpMetaObj" class="dpf-ref-bar">
          <span class="dpf-ref-title">工程档案 / 泵站</span>
          <span class="dpf-ref-item"><em>机组数</em><strong>{{ pumpMetaObj.totalUnits }} 台</strong></span>
          <span class="dpf-ref-item"><em>设计流量</em><strong>{{ pumpMetaObj.designFlow }} m³/s</strong></span>
          <span class="dpf-ref-item"><em>工程概况</em><strong>{{ pumpMetaObj.specText }}</strong></span>
        </div>

        <div v-if="scheme.mode === 'gate-opening' && !readonly" class="dpf-block">
          <a-form-item label="启闭控制状态" required asterisk-position="end" style="margin-bottom:12px;">
            <a-radio-group v-model="scheme.params.enabled" type="button">
              <a-radio :value="true">开（参与控泄）</a-radio>
              <a-radio :value="false">关（全程关闭）</a-radio>
            </a-radio-group>
          </a-form-item>
          <a-row v-if="scheme.params.enabled !== false" :gutter="14">
            <a-col :span="fieldSpan">
              <a-form-item label="控制起开水位（m）" required asterisk-position="end">
                <a-input-number v-model="scheme.params.openLevel" :precision="1" :step="0.1" :min="0" :max="10" style="width:100%" />
                <div class="dpf-tip">内河水位达到或超过该水位且具备外排条件时开闸排泄（与一键/专家模式一致）。</div>
              </a-form-item>
            </a-col>
            <a-col :span="fieldSpan">
              <a-form-item label="开启孔数（孔）" required asterisk-position="end">
                <a-input-number v-model="scheme.params.holes" :precision="0" :step="1" :min="0" :max="gateMeta ? gateMeta.totalHoles : 36" style="width:100%" />
                <div class="dpf-tip">上限对齐工程档案总孔数（{{ gateMeta ? gateMeta.totalHoles : '—' }} 孔）。</div>
              </a-form-item>
            </a-col>
          </a-row>
          <div v-else class="dpf-tip" style="margin-top:0;">当前设为「关」，预报调度期间本闸保持关闭状态（过闸流量为 0）。</div>
        </div>

        <div v-if="scheme.mode === 'pump-flow' && !readonly" class="dpf-block">
          <a-form-item label="启停控制状态" required asterisk-position="end" style="margin-bottom:12px;">
            <a-radio-group v-model="scheme.params.enabled" type="button">
              <a-radio :value="true">开（参与强排）</a-radio>
              <a-radio :value="false">关（停机不启泵）</a-radio>
            </a-radio-group>
          </a-form-item>
          <a-row v-if="scheme.params.enabled !== false" :gutter="14">
            <a-col :span="fieldSpan">
              <a-form-item label="开机水位（m）" required asterisk-position="end">
                <a-input-number v-model="scheme.params.startLevel" :precision="1" :step="0.1" :min="0" :max="10" style="width:100%" />
                <div class="dpf-tip">站前水位达到或超过该阈值时启动泵组抽排（与一键/专家模式一致）。</div>
              </a-form-item>
            </a-col>
            <a-col :span="fieldSpan">
              <a-form-item label="抽排流量（m³/s）" required asterisk-position="end">
                <a-input-number v-model="scheme.params.designFlow" :precision="0" :step="5" :min="0" :max="pumpMetaObj ? pumpMetaObj.designFlow : 300" style="width:100%" />
                <div class="dpf-tip">上限对齐工程档案设计流量（{{ pumpMetaObj ? pumpMetaObj.designFlow : '—' }} m³/s）。</div>
              </a-form-item>
            </a-col>
          </a-row>
          <div v-else class="dpf-tip" style="margin-top:0;">当前设为「关」，预报调度期间本泵站保持停机状态（抽排流量为 0）。</div>
        </div>
      </div>
    `,
  }
})()
