/**
 * 预报调度 2.0 共享数据层（桥接现有洪水场次 / 工程底座 / 空间断面 / 调度预案 / 平原参数数据源）
 * - 统一采用 1985 国家高程基准、实测水情同步口径、工程-站点带角色多对多关系与堤段四级风险判定标准
 */
;(function (global) {
  const STORAGE_KEY = 'yy.forecast2.state.v3'
  const LEGACY_STORAGE_KEY = 'yy.forecast2.state.v2'
  const BIGSCREEN_BRIDGE_KEY = 'yy.forecast2.bigscreen.v1'
  const clone = (v) => JSON.parse(JSON.stringify(v))
  const round = (v, d = 2) => (v === null || v === undefined || !Number.isFinite(Number(v)) ? null : Number(Number(v).toFixed(d)))

  // 余姚流域防洪能力配置（全 1985 国家高程基准）
  const BASIN_CAPABILITY = {
    level: 'L2',
    label: '水库群 + 一维河网水动力 + 堤防风险 + 感潮口门',
    elevationDatum: '1985国家高程基准',
    has2DInundation: false,
    hasTide: true,
    hasDetentionZone: false,
  }

  // 二级调度方案的调度范围枚举（挂接于具体调度方案 run.scope，同一一级降雨预报任务下可并行多范围方案）
  const SCOPE_META = {
    coupled: { key: 'coupled', label: '联合预报调度', fullLabel: '联合预报调度', color: 'arcoblue' },
    reservoir: { key: 'reservoir', label: '水库群调度', fullLabel: '水库群调度', color: 'cyan' },
    'single-reservoir': { key: 'single-reservoir', label: '单水库调度', fullLabel: '单水库调度', color: 'purple' },
    plain: { key: 'plain', label: '平原河网调度', fullLabel: '平原河网调度', color: 'green' },
    watershed: { key: 'watershed', label: '小流域预报', fullLabel: '小流域预报', color: 'gray' },
  }

  function runScope(task, run) {
    return (run && run.scope) || (task && task.scope) || 'coupled'
  }

  function isReservoirOnlyScope(scope) {
    return scope === 'reservoir' || scope === 'single-reservoir'
  }

  function scopeHasReservoir(scope) {
    return scope !== 'plain'
  }

  function scopeHasPlain(scope) {
    return scope !== 'reservoir' && scope !== 'single-reservoir'
  }

  function runTargetReservoirKey(task, run) {
    const sc = runScope(task, run)
    if (sc !== 'single-reservoir') return ''
    return (run && run.targetReservoirKey)
      || (run && Array.isArray(run.reservoirPlans) && run.reservoirPlans[0] && run.reservoirPlans[0].key)
      || 'smh'
  }

  function runScopeMeta(task, run) {
    const sc = runScope(task, run)
    return SCOPE_META[sc] || SCOPE_META.coupled
  }

  function runScopeLabel(task, run) {
    const sc = runScope(task, run)
    const meta = SCOPE_META[sc] || SCOPE_META.coupled
    if (sc === 'single-reservoir') {
      const targetKey = runTargetReservoirKey(task, run)
      const sp = DEFAULT_RESERVOIRS.find((r) => r.key === targetKey)
      const shortName = sp ? sp.name.replace(/水库$/, '') : '四明湖'
      return `水库群 · ${shortName}`
    }
    const selKeys = (run && Array.isArray(run.selectedReservoirKeys) && run.selectedReservoirKeys.length)
      ? run.selectedReservoirKeys
      : (task && Array.isArray(task.selectedReservoirKeys) ? task.selectedReservoirKeys : [])
    if (sc === 'reservoir' && selKeys.length && selKeys.length < DEFAULT_RESERVOIRS.length) {
      const names = selKeys.map((k) => {
        const sp = DEFAULT_RESERVOIRS.find((r) => r.key === k)
        return sp ? sp.name.replace(/水库$/, '') : k
      })
      return `水库群(${names.join('、')})`
    }
    return meta.label
  }

  function runTriggerMeta(run) {
    if (run && run.track === 'auto') {
      return { key: 'auto', label: '滚动触发', color: 'cyan' }
    }
    return { key: 'manual', label: '人工发起', color: 'arcoblue' }
  }

  function dateDigitsOf(str) {
    const m = String(str || '').match(/(\d{4})[-/]?(\d{2})[-/]?(\d{2})/)
    if (m) return `${m[1]}${m[2]}${m[3]}`
    const now = new Date()
    const pad = (n) => String(n).padStart(2, '0')
    return `${now.getFullYear()}${pad(now.getMonth() + 1)}${pad(now.getDate())}`
  }

  function runScopeNamePrefix(scope, targetReservoirKey) {
    if (scope === 'single-reservoir') {
      const sp = DEFAULT_RESERVOIRS.find((r) => r.key === targetReservoirKey)
      const shortName = sp ? sp.name.replace(/水库$/, '') : '四明湖'
      return `单水库(${shortName})`
    }
    return (SCOPE_META[scope] || SCOPE_META.coupled).label
  }

  function formatRunName(scope, targetReservoirKey, dateStr, seqNo) {
    const prefix = runScopeNamePrefix(scope || 'coupled', targetReservoirKey || '')
    const ymd = dateDigitsOf(dateStr)
    const seq = String(Math.max(1, Number(seqNo || 1))).padStart(3, '0')
    return `${prefix}-${ymd}-${seq}`
  }

  function nextRunName(task, scope, targetReservoirKey, dateFallback) {
    const dateStr = (task && task.t0) || dateFallback || ''
    const ymd = dateDigitsOf(dateStr)
    const runs = (task && Array.isArray(task.runs)) ? task.runs : []
    let maxSeq = runs.length
    runs.forEach((r) => {
      const m = String((r && r.name) || '').match(new RegExp(`${ymd}-?(\\d{3})$`))
      if (m) maxSeq = Math.max(maxSeq, Number(m[1]))
    })
    return formatRunName(scope, targetReservoirKey, ymd, maxSeq + 1)
  }

  function cleanTaskName(task) {
    if (!task) return ''
    if (task.simulated) return task.name || ''
    const raw = String(task.name || '').trim()
    if (task.eventName && task.t0) {
      const mm = Number.isFinite(Number(task.rainTotalMm))
        ? `${Number(task.rainTotalMm).toFixed(1)}mm`
        : ((raw.match(/([\d.]+mm)/i) || [])[1] || '128.4mm')
      const dt = String(task.t0).slice(5, 16)
      return `${task.eventName}/${task.leadHours || 72}h/${mm}/${dt}`
    }
    return raw
      .replace(/\/(一键|手动|自动|专家|情景)(?=[（(\/]|$)/g, '')
      .replace(/[（(](\d{2})\/(\d{2})\s+(\d{2}:\d{2})[）)]/g, '/$1-$2 $3')
  }

  function taskScopes(task) {
    if (!task) return ['coupled']
    const set = []
    ;(task.runs || []).forEach((r) => {
      const sc = runScope(task, r)
      if (set.indexOf(sc) < 0) set.push(sc)
    })
    if (!set.length) set.push(task.scope || 'coupled')
    return set
  }

  function upsertTaskForForecast(state, taskPayload, newRun) {
    if (!state) return { task: taskPayload, run: newRun, reused: false }
    if (!Array.isArray(state.tasks)) state.tasks = []
    const runObj = {
      ...newRun,
      scope: (newRun && newRun.scope) || (taskPayload && taskPayload.scope) || 'coupled',
    }
    const rainMm = Number(taskPayload && taskPayload.rainTotalMm)
    const rainScale = Number((taskPayload && taskPayload.rainScale) ?? 1)
    const rainShift = Number((taskPayload && taskPayload.rainShift) ?? 0)
    const rainBoundary = String((taskPayload && taskPayload.rainBoundary) || '余姚市')
    const matched = state.tasks.find((t) => {
      if (!t || t.simulated) return false
      if (String(t.t0 || '') !== String(taskPayload.t0 || '')) return false
      if (Number(t.leadHours || 72) !== Number(taskPayload.leadHours || 72)) return false
      if (String(t.eventName || '') !== String(taskPayload.eventName || '')) return false
      if (String(t.rainBoundary || '余姚市') !== rainBoundary) return false
      const tMm = Number(t.rainTotalMm)
      if (Number.isFinite(rainMm) && Number.isFinite(tMm) && Math.abs(tMm - rainMm) > 0.5) return false
      if (Math.abs(Number(t.rainScale ?? 1) - rainScale) > 0.02) return false
      if (Number(t.rainShift ?? 0) !== rainShift) return false
      if (Boolean(t.stageSplitEnabled !== false) !== Boolean(taskPayload.stageSplitEnabled !== false)) return false
      return true
    })
    if (matched) {
      if (!Array.isArray(matched.runs)) matched.runs = []
      if (!runObj.name || matched.runs.some((x) => x && x.name === runObj.name)) {
        runObj.name = nextRunName(matched, runObj.scope, runObj.targetReservoirKey, taskPayload.t0)
      }
      matched.runs.push(runObj)
      if (Array.isArray(taskPayload.reservoirOutflows) && taskPayload.reservoirOutflows.length && !matched.reservoirOutflows) {
        matched.reservoirOutflows = clone(taskPayload.reservoirOutflows)
      }
      return { task: matched, run: runObj, reused: true }
    }
    const nextTask = {
      ...taskPayload,
      runs: [runObj],
    }
    state.tasks.unshift(nextTask)
    return { task: nextTask, run: runObj, reused: false }
  }

  // 堤段四级风险判定标准（统一全系统：重大/较大/一般/低风险，不展示分级前缀与公式）
  function classifyLeveeRisk(level, warn, ensure, effectiveCrest) {
    const h = Number(level)
    const hy = Number(warn)
    const hg = Number(ensure)
    const zc = Number(effectiveCrest)
    if (!Number.isFinite(h)) {
      return { levelCode: 4, risk: '低风险', label: '低风险', ruleText: '低于警戒水位', tagColor: 'arcoblue', color: '#165DFF', desc: '处于正常监测范围' }
    }
    if (Number.isFinite(zc) && h >= zc) {
      return { levelCode: 1, risk: '重大风险', label: '重大风险', ruleText: '达或超堤顶', tagColor: 'red', color: '#F53F3F', desc: '水位达到或超过有效堤顶高程，存在漫顶风险' }
    }
    if (Number.isFinite(hg) && h >= hg) {
      return { levelCode: 2, risk: '较大风险', label: '较大风险', ruleText: '超保证未达堤顶', tagColor: 'orange', color: '#FF7D00', desc: '水位达到或超过保证水位，尚未达到堤顶高程' }
    }
    if (Number.isFinite(hy) && h >= hy) {
      return { levelCode: 3, risk: '一般风险', label: '一般风险', ruleText: '超警戒未达保证', tagColor: 'gold', color: '#F7BA1E', desc: '水位达到或超过预警水位，尚未达到保证水位' }
    }
    return { levelCode: 4, risk: '低风险', label: '低风险', ruleText: '低于警戒水位', tagColor: 'arcoblue', color: '#165DFF', desc: '水位低于预警水位，处于正常监测范围' }
  }

  // 四大骨干水库基准口径（优先从 EngineeringArchive 读取坝型、建筑物、Z-V曲线与控运计划）
  const DEFAULT_RESERVOIRS = [
    { key: 'smh', archiveId: '1',  name: '四明湖水库', grade: 'Ⅱ等', scale: '大(2)型', damType: '粘土斜墙坝',         startLevel: 14.99, floodLimit: 15.28, normalPool: 16.28, meiLimit: 15.28, taiLimit: 15.05, floodHigh: 17.28, designLevel: 17.88, checkLevel: 18.42, deadLevel: 11.50, deadCap: 1200, totalCap: 11500, safeDischarge: 80,  maxDischarge: 520, minEcoDischarge: 2.5, rateLimit: 0.30, areaKm2: 103.1, runoff: 0.56, dailySupply: 15.0, baseCap: 7210, dCapPerM: 1280 },
    { key: 'lh',  archiveId: '2',  name: '梁辉水库',   grade: 'Ⅲ等', scale: '中型',    damType: '混凝土面板堆石坝',   startLevel: 41.20, floodLimit: 41.50, normalPool: 45.20, meiLimit: 41.50, taiLimit: 41.00, floodHigh: 46.68, designLevel: 47.08, checkLevel: 48.05, deadLevel: 36.20, deadCap: 400,  totalCap: 4200,  safeDischarge: 100, maxDischarge: 210, minEcoDischarge: 1.5, rateLimit: 1.00, areaKm2: 35.6,  runoff: 0.60, dailySupply: 12.0, baseCap: 1931, dCapPerM: 360  },
    { key: 'lb',  archiveId: '4',  name: '陆埠水库',   grade: 'Ⅲ等', scale: '中型',    damType: '粘土心墙砂壳坝',     startLevel: 45.90, floodLimit: 46.19, normalPool: 47.20, meiLimit: 46.19, taiLimit: 45.60, floodHigh: 48.19, designLevel: 48.59, checkLevel: 49.10, deadLevel: 42.30, deadCap: 60,   totalCap: 800,   safeDischarge: 100, maxDischarge: 120, minEcoDischarge: 0.8, rateLimit: 0.08, areaKm2: 21.4,  runoff: 0.60, dailySupply: 4.0,  baseCap: 457,  dCapPerM: 115  },
    { key: 'sxk', archiveId: '13', name: '双溪口水库', grade: 'Ⅲ等', scale: '中型',    damType: '混凝土重力坝',       startLevel: 59.60, floodLimit: 60.10, normalPool: 63.00, meiLimit: 60.10, taiLimit: 59.50, floodHigh: 67.20, designLevel: 67.60, checkLevel: 68.35, deadLevel: 54.60, deadCap: 320,  totalCap: 3200,  safeDischarge: 167, maxDischarge: 240, minEcoDischarge: 1.2, rateLimit: 1.00, areaKm2: 40.2,  runoff: 0.62, dailySupply: 9.0,  baseCap: 1564, dCapPerM: 210  },
  ]

  function interpCurveY(points, x) {
    if (!Array.isArray(points) || !points.length) return null
    const val = Number(x)
    if (!Number.isFinite(val)) return null
    if (val <= points[0][0]) return Number(points[0][1])
    for (let i = 1; i < points.length; i += 1) {
      const [x0, y0] = points[i - 1]
      const [x1, y1] = points[i]
      if (val <= x1) {
        const span = x1 - x0
        const t = span > 0 ? (val - x0) / span : 0
        return Number(y0) + (Number(y1) - Number(y0)) * t
      }
    }
    const last = points[points.length - 1]
    const prev = points[points.length - 2] || last
    const slope = last[0] > prev[0] ? (last[1] - prev[1]) / (last[0] - prev[0]) : 0
    return Number(last[1]) + (val - Number(last[0])) * slope
  }

  function levelByCapacity(points, cap, fallbackLevel) {
    if (!Array.isArray(points) || points.length < 2) return fallbackLevel
    const c = Number(cap)
    if (!Number.isFinite(c)) return fallbackLevel
    if (c <= points[0][1]) return Number(points[0][0])
    for (let i = 1; i < points.length; i += 1) {
      const [z0, c0] = points[i - 1]
      const [z1, c1] = points[i]
      if (c <= c1) {
        const span = c1 - c0
        const t = span > 0 ? (c - c0) / span : 0
        return Number(z0) + (Number(z1) - Number(z0)) * t
      }
    }
    const last = points[points.length - 1]
    const prev = points[points.length - 2]
    const slope = last[1] > prev[1] ? (last[0] - prev[0]) / (last[1] - prev[1]) : 0
    return Number(last[0]) + (c - Number(last[1])) * slope
  }

  function getReservoirSpecs() {
    const arcApi = global.EngineeringArchive
    const archives = arcApi && typeof arcApi.load === 'function'
      ? arcApi.load().filter((x) => x.type === 'reservoir')
      : []
    return DEFAULT_RESERVOIRS.map((def) => {
      const hit = archives.find((a) => a.name === def.name || (a.name && a.name.indexOf(def.name.slice(0, 2)) === 0))
      const dam = hit && Array.isArray(hit.damStructures) && hit.damStructures[0] ? hit.damStructures[0] : null
      const zvCurve = arcApi && typeof arcApi.capacityCurve === 'function' ? arcApi.capacityCurve(def.name) : null
      if (!hit) return { ...clone(def), zvCurve }
      return {
        ...clone(def),
        archiveId: String(hit.id || def.archiveId),
        grade: hit.grade || def.grade,
        scale: hit.scale || def.scale,
        damType: hit.damType || def.damType,
        damCrestElevation: dam && dam.crestElevation != null ? Number(dam.crestElevation) : round(def.checkLevel + 1.2, 2),
        damHeight: dam && dam.maxHeight != null ? Number(dam.maxHeight) : null,
        floodLimit: Number(hit.floodLimitLevel) || def.floodLimit,
        normalPool: Number(hit.normalPoolLevel) || def.normalPool,
        floodHigh: Number(hit.floodControlHighLevel) || def.floodHigh,
        designLevel: Number(hit.designFloodLevel) || def.designLevel,
        checkLevel: Number(hit.checkFloodLevel) || def.checkLevel,
        deadLevel: Number(hit.deadWaterLevel) || def.deadLevel,
        deadCap: Number(hit.deadCapacity) || def.deadCap,
        totalCap: Number(hit.totalCapacity) || def.totalCap,
        maxDischarge: Number(hit.maxDischarge) || def.maxDischarge,
        safeDischarge: Number(hit.downstreamSafeDischarge) || def.safeDischarge,
        minEcoDischarge: (hit.minEcoDischarge != null && hit.minEcoDischarge !== '' && Number.isFinite(Number(hit.minEcoDischarge))) ? Number(hit.minEcoDischarge) : def.minEcoDischarge,
        rateLimit: Number(hit.levelChangeRateLimit) || def.rateLimit,
        areaKm2: Number(hit.controlledCatchmentArea || hit.catchmentArea) || def.areaKm2,
        runoff: Number(hit.runoffCoefficient) || def.runoff,
        dailySupply: Number(hit.dailySupplyCapacity) || def.dailySupply,
        zvCurve,
      }
    })
  }

  function getFloodEvents() {
    const raw = global.FieldTyphoonStore && typeof global.FieldTyphoonStore.read === 'function'
      ? global.FieldTyphoonStore.read()
      : []
    if (raw.length) return raw
    return [
      { id: 'ty-5', name: '烟花', code: '202631', startTime: '2026-08-10 08:00', autoForecast: true, intervalHours: 6 },
      { id: 'ty-4', name: '9号巴威', code: '202609', startTime: '2026-07-08 19:00', autoForecast: false },
    ]
  }

  function getDispatchPresets() {
    const defaults = [
      { id: 'preset-typhoon-2', name: '台风Ⅱ级 · 预泄控泄 + 候潮抢排联合预案', kind: '流域情景预案', desc: '前期四明湖预泄至14.80m，洪水期控泄≤220m³/s，姚江大闸候潮自排、泵站2.40m提前开机' },
      { id: 'preset-std', name: '常规汛限控泄 + 标准候潮自排预案', kind: '流域情景预案', desc: '按梅汛/台汛汛限常规规则控泄，外江高潮自动挡潮闭闸，泵站2.60m常规启机' },
      { id: 'preset-extreme', name: '特大暴雨 · 全库极限预泄 + 全泵强排预案', kind: '流域情景预案', desc: '前期全库最大安全预泄腾库，平原强排泵站2.20m全负荷提前预降底水' },
    ]
    if (global.DispatchPreset && typeof global.DispatchPreset.load === 'function') {
      try {
        const store = global.DispatchPreset.load() || {}
        ;(store.scenarios || []).forEach((item) => {
          if (item && item.name && !defaults.some((d) => d.name === item.name)) {
            defaults.unshift({ id: item.id || ('preset-' + item.name), name: item.name, kind: '联合调度预案', desc: item.remark || '取自调度预案库' })
          }
        })
      } catch (_) { /* ignore */ }
    }
    return defaults
  }

  // 12 个平原片区（对齐附件截图与 PlainParameterData）
  const DEFAULT_DISTRICTS = [
    { key: 'd-1',  name: '马渚镇',   designRef: 30.50, observedFlow: null,  baseFlow: 0.0,  factor: 1.0 },
    { key: 'd-2',  name: '阳明街道', designRef: 84.00, observedFlow: null,  baseFlow: 0.0,  factor: 1.0 },
    { key: 'd-3',  name: '兰江街道', designRef: 29.00, observedFlow: null,  baseFlow: 0.0,  factor: 1.0 },
    { key: 'd-4',  name: '梨洲街道', designRef: 46.10, observedFlow: null,  baseFlow: 0.0,  factor: 1.0 },
    { key: 'd-5',  name: '凤山街道', designRef: 45.60, observedFlow: 12.20, baseFlow: 12.2, factor: 1.0 },
    { key: 'd-6',  name: '丈亭镇',   designRef: 61.90, observedFlow: null,  baseFlow: 0.0,  factor: 1.0 },
    { key: 'd-7',  name: '陆埠镇',   designRef: 33.00, observedFlow: null,  baseFlow: 0.0,  factor: 1.0 },
    { key: 'd-8',  name: '三七市镇', designRef: 61.60, observedFlow: 3.00,  baseFlow: 3.0,  factor: 1.0 },
    { key: 'd-9',  name: '河姆渡镇', designRef: 38.40, observedFlow: 0.00,  baseFlow: 0.0,  factor: 1.0 },
    { key: 'd-10', name: '朗霞街道', designRef: 26.80, observedFlow: null,  baseFlow: 0.0,  factor: 1.0 },
    { key: 'd-11', name: '低塘街道', designRef: 31.20, observedFlow: null,  baseFlow: 0.0,  factor: 1.0 },
    { key: 'd-12', name: '开发区',   designRef: 24.50, observedFlow: null,  baseFlow: 0.0,  factor: 1.0 },
  ]

  // 平原河网水雨情起算水位控制断面（全链路单源对齐附件 44 处唯一站点，一键模式与成果诊断入参快照共用）
  const DEFAULT_WATER_LEVELS = [
    { key: 'wl-zt',    name: '丈亭',           level: 1.33, warn: 2.00, ensure: 2.50, mapPin: true },
    { key: 'wl-xhhy',  name: '西横河堰上',     level: 1.69, warn: 2.65, ensure: 3.15, mapPin: true },
    { key: 'wl-zb',    name: '渚北',           level: 2.25, mapPin: false },
    { key: 'wl-dtx',   name: '低塘下',         level: 1.35, mapPin: false },
    { key: 'wl-flq',   name: '方良桥',         level: 2.26, mapPin: false },
    { key: 'wl-yjz',   name: '姚江大闸上',     level: 1.32, warn: 2.00, ensure: 2.60, mapPin: true },
    { key: 'wl-dts',   name: '低塘上',         level: 2.26, mapPin: false },
    { key: 'wl-tmz',   name: '通明闸（上）',   level: 3.99, mapPin: false },
    { key: 'wl-hzz',   name: '化子闸',         level: 1.29, mapPin: false },
    { key: 'wl-qtj',   name: '七塘江',         level: 2.45, mapPin: false },
    { key: 'wl-hhss',  name: '后海舍上',       level: 2.50, mapPin: false },
    { key: 'wl-tjllz', name: '陶家路老闸',     level: 2.49, mapPin: false },
    { key: 'wl-lhsn',  name: '梁湖枢纽（上）', level: null, defaultLevel: 2.25, mapPin: false },
    { key: 'wl-ysq',   name: '永思桥',         level: 1.38, warn: 2.70, ensure: 3.20, mapPin: false },
    { key: 'wl-hqy',   name: '黄清堰',         level: 2.22, mapPin: false },
    { key: 'wl-qtzx',  name: '七塘闸下',       level: 2.30, mapPin: false },
    { key: 'wl-nb',    name: '宁波站',         level: 0.83, warn: 2.50, ensure: 3.00, mapPin: false },
    { key: 'wl-stzs',  name: '四塘闸上',       level: 2.50, mapPin: false },
    { key: 'wl-xjlzs', name: '谢家路闸上',     level: 2.47, mapPin: false },
    { key: 'wl-xjlzx', name: '谢家路闸下',     level: 2.27, mapPin: false },
    { key: 'wl-zjq',   name: '忠节桥',         level: null, defaultLevel: 1.35, mapPin: false },
    { key: 'wl-qtzs',  name: '七塘闸上',       level: 2.49, mapPin: false },
    { key: 'wl-dp',    name: '东蒲',           level: 2.25, mapPin: false },
    { key: 'wl-xhty',  name: '小胡头堰',       level: 2.28, mapPin: false },
    { key: 'wl-cj',    name: '慈江',           level: 1.28, mapPin: false },
    { key: 'wl-mszx',  name: '牟山闸下备用',   level: 2.27, mapPin: false },
    { key: 'wl-lhpx',  name: '临海浦闸下',     level: 2.77, mapPin: false },
    { key: 'wl-gqj',   name: '高桥江',         level: 2.48, mapPin: false },
    { key: 'wl-bd',    name: '北渡',           level: 1.35, warn: 2.40, ensure: 3.40, mapPin: true },
    { key: 'wl-lss',   name: '临山上',         level: 2.46, mapPin: false },
    { key: 'wl-ssx',   name: '蜀山大闸下',     level: 1.37, warn: 2.00, ensure: 2.50, mapPin: false },
    { key: 'wl-yjn',   name: '瑶街弄枢纽上',   level: 1.38, mapPin: false },
    { key: 'wl-lsx',   name: '临山下',         level: 2.49, mapPin: false },
    { key: 'wl-ldz',   name: '六洞闸',         level: 2.48, mapPin: false },
    { key: 'wl-ss',    name: '蜀山大闸上',     level: 1.39, warn: 2.10, ensure: 2.60, mapPin: true },
    { key: 'wl-fh',    name: '丰惠',           level: null, defaultLevel: 1.50, mapPin: false },
    { key: 'wl-stzx',  name: '四塘闸下',       level: 2.32, mapPin: false },
    { key: 'wl-lfq',   name: '老方桥',         level: 2.26, mapPin: false },
    { key: 'wl-htj',   name: '湖塘江',         level: 2.26, mapPin: false },
    { key: 'wl-qsg',   name: '青山港',         level: 2.16, mapPin: false },
    { key: 'wl-yy',    name: '余姚',           level: 1.34, warn: 2.10, ensure: 2.60, mapPin: true },
    { key: 'wl-tjlx',  name: '陶家路闸下',     level: 2.44, mapPin: false },
    { key: 'wl-kfq',   name: '开丰桥',         level: 1.35, warn: 2.10, ensure: 2.60, mapPin: false },
    { key: 'wl-jjd',   name: '菁江渡',         level: 1.37, warn: 2.10, ensure: 2.60, mapPin: false },
  ]

  // field-forecast-store 已有三站示意值。只补缺项，任务原始快照保持可追溯。
  const sampleLimits = {
    'wl-zb': [1.90, 2.40], 'wl-dts': [1.80, 2.30], 'wl-lss': [2.00, 2.50],
  }
  function waterLevelInputs(saved) {
    const source = saved?.length >= 25 ? saved : DEFAULT_WATER_LEVELS
    return source.map((item) => {
      const key = sampleLimits[item.key] ? item.key : DEFAULT_WATER_LEVELS.find((x) => x.name === item.name?.replace(/站$/, ''))?.key
      const sample = sampleLimits[key]
      if (!sample) return item
      const row = source === saved ? item : (saved || []).find((x) => x.key === key || x.name?.replace(/站$/, '') === item.name) || item
      const valid = (x) => x != null && String(x).trim() !== '' && Number.isFinite(Number(x))
      const warn = valid(row.warn) ? Number(row.warn) : sample[0]
      const ensure = valid(row.ensure) ? Number(row.ensure) : sample[1]
      const simulated = row.simulatedThreshold || !valid(row.warn) || !valid(row.ensure)
      if (simulated && warn >= ensure) return { ...item, ...row, warn: valid(row.warn) ? warn : null, ensure: valid(row.ensure) ? ensure : null }
      return { ...item, ...row, warn, ensure, simulatedThreshold: simulated }
    })
  }

  // 多口门潮汐站（方案 A：默认增水修正 0.00 m；显式绑定内河对照站与关联口门水闸）
  const DEFAULT_TIDES = [
    { key: 'td-tjl', quickKey: 'tjl', code: '7010BG04', name: '陶家路',         seaArea: '杭州湾南岸 · 陶家路江口门', innerKey: 'inland-tjl', innerName: '陶家路内河',   gateKey: 'g-tjl', gateName: '陶家路闸',         isOutletGate: true,  dataSource: '预报数据', source: '预报数据', astroPeak: 3.12, surgePeak: 0.00, surge: 0.00, surgeMode: 'peak', totalPeak: 3.12 },
    { key: 'td-lhp', quickKey: 'lhp', code: '7010BG02', name: '临海浦',         seaArea: '杭州湾南岸 · 临海浦口门',   innerKey: 'st-lhp',     innerName: '临海浦闸上',   gateKey: 'g-lhp', gateName: '临海浦闸',         isOutletGate: true,  dataSource: '预报数据', source: '预报数据', astroPeak: 3.18, surgePeak: 0.00, surge: 0.00, surgeMode: 'peak', totalPeak: 3.18 },
    { key: 'td-sjk', quickKey: 'sjk', code: '70301200', name: '三江口(南潮位)', seaArea: '甬江三江口 · 姚江东泄口门', innerKey: 'st-yjz',     innerName: '姚江大闸上',   gateKey: 'g-yj',  gateName: '姚江大闸',         isOutletGate: true,  dataSource: '预报数据', source: '预报数据', astroPeak: 2.96, surgePeak: 0.00, surge: 0.00, surgeMode: 'peak', totalPeak: 2.96 },
    { key: 'td-zh',  quickKey: 'zh',  code: '70300100', name: '镇海',           seaArea: '甬江入海口 · 外海基准站',   innerKey: 'st-yjz',     innerName: '姚江大闸上',   gateKey: '',      gateName: '甬江入海口控制站', isOutletGate: false, dataSource: '预报数据', source: '预报数据', astroPeak: 2.95, surgePeak: 0.00, surge: 0.00, surgeMode: 'peak', totalPeak: 2.95 },
    { key: 'td-fhj', quickKey: 'fhj', code: '70301000', name: '奉化江',         seaArea: '奉化江感潮段 · 南支边界',   innerKey: 'st-bd',      innerName: '北渡/澄浪堰',  gateKey: '',      gateName: '奉化江南支边界站', isOutletGate: false, dataSource: 'AI生成',   source: 'AI生成',   astroPeak: 3.04, surgePeak: 0.00, surge: 0.00, surgeMode: 'peak', totalPeak: 3.04 },
  ]

  // 重点水闸（全链路对齐 9 座重点水闸：核对孔洞数 + 全部完好示意 + 显式内外河/潮位关联）
  const DEFAULT_GATES = [
    { key: 'g-dm',  name: '斗门闸',       sluiceType: '内河节制闸', hasTide: false, innerKey: 'st-yy',   innerName: '余姚站',     outerKey: 'inland-dm',  outerName: '姚北排渠',     tideKey: '',       totalHoles: 3,  availHoles: 3,  singleWidth: 6.0,  sill: -0.6, designFlow: 150, maintenanceNote: '全部完好', mode: 'level-ctrl', controlModeLabel: '定水位控泄', openDiff: 0.05, opening: 1.4, holes: null, showHoles: false, enabled: true,  curLevel: 2.10, ctrlLevel: 2.65 },
    { key: 'g-hhs', name: '后海舍节制闸', sluiceType: '内河节制闸', hasTide: false, innerKey: 'st-zt',   innerName: '丈亭站',     outerKey: 'inland-hhs', outerName: '北排二通道',   tideKey: '',       totalHoles: 7,  availHoles: 7,  singleWidth: 8.0,  sill: -0.9, designFlow: 260, maintenanceNote: '全部完好', mode: 'level-ctrl', controlModeLabel: '定水位控泄', openDiff: 0.06, opening: 1.0, holes: null, showHoles: false, enabled: true,  curLevel: 2.05, ctrlLevel: 2.60 },
    { key: 'g-hqj', name: '侯青江节制闸', sluiceType: '内河节制闸', hasTide: false, innerKey: 'st-yy',   innerName: '余姚站',     outerKey: 'inland-hqj', outerName: '侯青江下游',   tideKey: '',       totalHoles: 6,  availHoles: 6,  singleWidth: 10.0, sill: -0.8, designFlow: 80,  maintenanceNote: '全部完好', mode: 'level-ctrl', controlModeLabel: '定水位控泄', openDiff: 0.05, opening: 1.4, holes: null, showHoles: false, enabled: true,  curLevel: 1.27, ctrlLevel: 2.55 },
    { key: 'g-cj',  name: '慈江大闸',     sluiceType: '内河节制闸', hasTide: false, innerKey: 'st-zt',   innerName: '丈亭站',     outerKey: 'inland-cj',  outerName: '慈江下游',     tideKey: '',       totalHoles: 4,  availHoles: 4,  singleWidth: 8.25, sill: -1.1, designFlow: 134, maintenanceNote: '全部完好', mode: 'level-ctrl', controlModeLabel: '定水位控泄', openDiff: 0.05, opening: 1.5, holes: null, showHoles: false, enabled: true,  curLevel: 1.21, ctrlLevel: 2.55 },
    { key: 'g-sy',  name: '上虞枢纽闸',   sluiceType: '内河节制闸', hasTide: false, innerKey: 'st-xhhy', innerName: '西横河堰上', outerKey: 'inland-sy',  outerName: '梁湖西排通道', tideKey: '',       totalHoles: 6,  availHoles: 6,  singleWidth: 8.0,  sill: -0.8, designFlow: 220, maintenanceNote: '全部完好', mode: 'level-ctrl', controlModeLabel: '定水位控泄', openDiff: 0.05, opening: 3.6, holes: null, showHoles: false, enabled: true,  curLevel: 2.80, ctrlLevel: 2.75 },
    { key: 'g-tm',  name: '通明闸',       sluiceType: '内河节制闸', hasTide: false, innerKey: 'st-xhhy', innerName: '西横河堰上', outerKey: 'inland-tm',  outerName: '通明下游段',   tideKey: '',       totalHoles: 4,  availHoles: 4,  singleWidth: 5.0,  sill: -0.5, designFlow: 95,  maintenanceNote: '全部完好', mode: 'level-ctrl', controlModeLabel: '定水位控泄', openDiff: 0.05, opening: 1.2, holes: null, showHoles: false, enabled: true,  curLevel: 3.94, ctrlLevel: 3.20 },
    { key: 'g-tjl', name: '陶家路闸',     sluiceType: '外江挡潮闸', hasTide: true,  innerKey: 'inland-tjl', innerName: '陶家路内河', outerKey: 'td-tjl',   outerName: '陶家路外潮',   tideKey: 'td-tjl', totalHoles: 7,  availHoles: 7,  singleWidth: 8.0,  sill: -1.2, designFlow: 320, maintenanceNote: '全部完好', mode: 'tide-auto',  controlModeLabel: '候潮自排',   openDiff: 0.08, opening: 1.5, holes: null, showHoles: false, enabled: true,  curLevel: 2.38, ctrlLevel: 2.55 },
    { key: 'g-lhp', name: '临海浦闸',     sluiceType: '外江挡潮闸', hasTide: true,  innerKey: 'st-lhp',  innerName: '临海浦闸上', outerKey: 'td-lhp',     outerName: '临海浦外潮',   tideKey: 'td-lhp', totalHoles: 6,  availHoles: 6,  singleWidth: 6.0,  sill: -1.0, designFlow: 240, maintenanceNote: '全部完好', mode: 'tide-auto',  controlModeLabel: '候潮自排',   openDiff: 0.06, opening: 1.5, holes: null, showHoles: false, enabled: true,  curLevel: 1.83, ctrlLevel: 2.55 },
    { key: 'g-yj',  name: '姚江大闸',     sluiceType: '外江挡潮闸', hasTide: true,  innerKey: 'st-yjz',  innerName: '姚江大闸上', outerKey: 'td-sjk',     outerName: '三江口(南潮位)', tideKey: 'td-sjk', totalHoles: 36, availHoles: 36, singleWidth: 3.3,  sill: -1.6, designFlow: 820, maintenanceNote: '全部完好', mode: 'tide-auto',  controlModeLabel: '候潮自排',   openDiff: 0.05, opening: 2.0, holes: 36,   showHoles: true,  enabled: true,  curLevel: 1.26, ctrlLevel: 2.60 },
  ]

  // 重点泵站（全链路对齐 6 座重点泵站真实机组台数与设计流量，全部完好示意，统一「侯青江」）
  const DEFAULT_PUMPS = [
    { key: 'p-lah', name: '乐安湖泵站', purpose: '排涝', controlMode: '水位启停控制', pumpType: '竖井贯流泵', totalUnits: 6, availUnits: 6, maintenanceNote: '全部完好', inKey: 'st-xhhy', inName: '西分/乐安湖内河', outName: '北排二通道',   startLevel: 2.80, stopLevel: 2.20, unitFlow: 20,   designFlow: 120, designHead: 4.5, curLevel: 2.20, minForebay: 1.15 },
    { key: 'p-sm',  name: '泗门泵站',   purpose: '排涝', controlMode: '水位启停控制', pumpType: '竖井贯流泵', totalUnits: 4, availUnits: 4, maintenanceNote: '全部完好', inKey: 'st-lhp',  inName: '姚西北内河',     outName: '陶家路江通道', startLevel: 1.50, stopLevel: 1.20, unitFlow: 25,   designFlow: 100, designHead: 4.0, curLevel: 2.28, minForebay: 1.10 },
    { key: 'p-hqj', name: '侯青江泵站', purpose: '排涝', controlMode: '水位启停控制', pumpType: '轴流泵',     totalUnits: 4, availUnits: 4, maintenanceNote: '全部完好', inKey: 'st-yy',   inName: '侯青江内河',     outName: '余姚站姚江干流', startLevel: 1.20, stopLevel: 1.00, unitFlow: 20,   designFlow: 80,  designHead: 4.4, curLevel: 1.27, minForebay: 1.20 },
    { key: 'p-cj',  name: '慈江泵站',   purpose: '排涝', controlMode: '水位启停控制', pumpType: '竖井贯流泵', totalUnits: 4, availUnits: 4, maintenanceNote: '全部完好', inKey: 'st-zt',   inName: '慈江内河',       outName: '河姆渡下游通道', startLevel: 1.50, stopLevel: 1.20, unitFlow: 25,   designFlow: 100, designHead: 4.1, curLevel: 1.21, minForebay: 1.15 },
    { key: 'p-sy',  name: '上虞枢纽泵', purpose: '排涝', controlMode: '水位启停控制', pumpType: '轴流泵',     totalUnits: 6, availUnits: 6, maintenanceNote: '全部完好', inKey: 'st-xhhy', inName: '上虞西排河',     outName: '姚江上游',     startLevel: 3.00, stopLevel: 2.40, unitFlow: 27.5, designFlow: 165, designHead: 4.8, curLevel: 2.80, minForebay: 1.25 },
    { key: 'p-tjl', name: '陶家路泵站', purpose: '排涝', controlMode: '水位启停控制', pumpType: '竖井贯流泵', totalUnits: 5, availUnits: 5, maintenanceNote: '全部完好', inKey: 'inland-tjl', inName: '陶家路内河',  outName: '杭州湾出海口', startLevel: 1.50, stopLevel: 1.20, unitFlow: 40,   designFlow: 200, designHead: 4.2, curLevel: 2.38, minForebay: 1.20 },
  ]

  // 土壤墒情预设档位（对齐「预报计算参数」三态：偏湿润 / 不干不湿中间态 / 偏干旱）
  const SOIL_PRESETS = [
    { value: 'humid',  name: '偏湿润',         label: '偏湿润（WU0=15.03, WL0=176.23, WD0=29.05）',   wu0: 15.03, wl0: 176.23, wd0: 29.05, s0: 38.03, fr0: 0.25, evapDaily: 2.4 },
    { value: 'normal', name: '不干不湿中间态', label: '不干不湿中间态（WU0=12.0, WL0=55.0, WD0=58.0）', wu0: 12.0,  wl0: 55.0,   wd0: 58.0,  s0: 12.0,  fr0: 0.36, evapDaily: 3.6 },
    { value: 'dry',    name: '偏干旱',         label: '偏干旱（WU0=8.0, WL0=38.0, WD0=42.0）',        wu0: 8.0,   wl0: 38.0,   wd0: 42.0,  s0: 6.0,   fr0: 0.22, evapDaily: 4.8 },
  ]

  function resolveSoilPreset(val) {
    const key = (val === 'wet' || val === 'sat') ? 'humid' : (val || 'humid')
    return SOIL_PRESETS.find((s) => s.value === key) || SOIL_PRESETS[0]
  }

  const RESERVOIR_MODES = [
    { value: 'level',     label: '水位控制' },
    { value: 'flow',      label: '流量控制' },
    { value: 'directive', label: '流量指令调度' },
    { value: 'rule',      label: '规则调度' },
  ]

  // 依据水库 4 种调度模式逐时段估算目标出库流量（受档案最大泄流与水位—库容约束）
  function calcReservoirModeOutflow(sp, planHit, curLevel, inflow, relHour, stageT1, stageT2, preReleaseBonus, effFactor, scaleK, isOpt, run, stageSplitEnabled = true) {
    const mode = (planHit && planHit.mode) || ''
    const params = (planHit && planHit.params) || {}
    const maxCap = Number(sp.maxDischarge || 520)
    const isUnified = stageSplitEnabled === false
    // 若无逐库自定义参数或专家模式显式覆盖预泄流量，保留专家预泄对策响应
    const hasExpertPre = !!(run && run.sourceRunId && !run.reservoirPlans?.length && relHour <= stageT1)
    if (hasExpertPre || !mode) {
      if (isUnified) {
        const reduceRatio = Math.max(0.42, 0.58 - effFactor * 0.05)
        const rawOut = inflow * reduceRatio + (isOpt ? 8 * Math.sin(relHour * 1.4) : 0)
        return round(Math.min(sp.safeDischarge * 0.9, Math.max(16 * scaleK, rawOut)), 1)
      }
      if (relHour <= stageT1) {
        const targetOut = (preReleaseBonus * scaleK) * (isOpt ? (1.05 + 0.08 * Math.sin(relHour * 1.4)) : 1.0)
        return round(Math.min(sp.safeDischarge * 0.95, Math.max(24 * scaleK, targetOut)), 1)
      }
      if (relHour <= stageT2) {
        const reduceRatio = Math.max(0.38, 0.56 - effFactor * 0.05)
        const rawOut = inflow * reduceRatio + (isOpt ? 10 * Math.sin(relHour * 1.6) : 0)
        return round(Math.min(sp.safeDischarge * 0.92, Math.max(20 * scaleK, rawOut)), 1)
      }
      return round(Math.min(sp.safeDischarge * 0.65, Math.max(12 * scaleK, inflow * 0.78 - (isOpt ? 5 : 0))), 1)
    }

    const minEco = Number(sp.minEcoDischarge ?? 2.5)
    if (mode === 'flow') {
      const qCtrl = Number(params.controlFlow || sp.safeDischarge || 60)
      const afterLv = Number(params.afterFloodLevel || sp.floodLimit)
      const protectLv = Number(params.maxProtectLevel || sp.floodHigh)
      if (curLevel >= protectLv) return round(Math.min(maxCap, Math.max(qCtrl, inflow * 1.05)), 1)
      if (isUnified) {
        if (curLevel <= sp.deadLevel + 0.4) return round(Math.max(minEco, Math.min(inflow, qCtrl)), 1)
        return round(Math.min(maxCap, qCtrl), 1)
      }
      if (curLevel <= afterLv && relHour > stageT1) return round(Math.min(inflow * 0.6, Math.max(minEco, 12 * scaleK)), 1)
      return round(Math.min(maxCap, qCtrl), 1)
    }
    if (mode === 'level') {
      const target = (!isUnified && relHour > stageT2)
        ? Number(params.afterFloodLevel || sp.floodLimit)
        : Number(params.controlLevel || sp.floodHigh)
      const maxAllow = Number(params.allowedMaxFlow || sp.safeDischarge || maxCap)
      if (curLevel >= sp.floodHigh) return round(Math.min(maxCap, Math.max(maxAllow, inflow)), 1)
      if (curLevel <= target) return round(Math.min(maxAllow * 0.45, Math.max(minEco, inflow * (isUnified ? 0.56 : 0.65))), 1)
      const excessOut = ((curLevel - target) * sp.dCapPerM * 10000) / 3600 * (params.reachStrategy === 'uniform' ? 0.28 : 0.55)
      if (isUnified) {
        const capByInflow = Math.max(minEco, Math.min(maxAllow, inflow * 0.88 + excessOut * 0.35))
        return round(Math.min(maxAllow, capByInflow), 1)
      }
      return round(Math.min(maxAllow, Math.max(inflow * 0.5, inflow * 0.8 + excessOut)), 1)
    }
    if (mode === 'directive') {
      const minProt = Number(params.minProtectLevel || sp.deadLevel)
      if (curLevel <= minProt) return round(Math.max(minEco, Math.min(inflow, 8 * scaleK)), 1)
      const rows = Array.isArray(params.rows) ? params.rows.slice().sort((a, b) => Number(a.offset) - Number(b.offset)) : []
      let cmdQ = sp.safeDischarge * 0.6
      if (rows.length) {
        cmdQ = Number(rows[0].value || 0)
        for (let i = 1; i < rows.length; i += 1) {
          if (params.interpMode === 'linear' && relHour >= Number(rows[i - 1].offset) && relHour <= Number(rows[i].offset)) {
            const span = Math.max(1e-6, Number(rows[i].offset) - Number(rows[i - 1].offset))
            const frac = (relHour - Number(rows[i - 1].offset)) / span
            cmdQ = Number(rows[i - 1].value || 0) + (Number(rows[i].value || 0) - Number(rows[i - 1].value || 0)) * frac
            break
          }
          if (relHour >= Number(rows[i].offset)) cmdQ = Number(rows[i].value || 0)
        }
      }
      return round(Math.min(maxCap, Math.max(0, cmdQ)), 1)
    }
    if (mode === 'rule') {
      const rules = Array.isArray(params.rows) ? params.rows : []
      const hit = rules.find((r) => curLevel >= Number(r.min) && curLevel < Number(r.max))
      if (hit) {
        const q = Number(hit.flow || 0)
        return round(Math.min(maxCap, hit.limitInflow ? Math.min(q, inflow) : q), 1)
      }
      const minBound = rules.length ? Math.min(...rules.map((r) => Number(r.min))) : sp.floodLimit
      const maxBound = rules.length ? Math.max(...rules.map((r) => Number(r.max))) : sp.floodHigh
      if (curLevel < minBound) {
        return params.belowAction === 'inflow' ? round(Math.min(maxCap, inflow), 1) : round(Math.max(minEco, 6 * scaleK), 1)
      }
      if (curLevel >= maxBound) {
        return params.aboveAction === 'maxSafe' ? round(Math.min(maxCap, sp.safeDischarge), 1) : round(Math.min(maxCap, Math.max(sp.safeDischarge, inflow * 1.1)), 1)
      }
    }
    return round(Math.min(sp.safeDischarge * 0.8, Math.max(15 * scaleK, inflow * 0.65)), 1)
  }

  /**
   * 按真实系统时钟计算当前预报任务的实测截止时长 obsHorizon（小时）
   * - 洪后复盘或显式 fullObserved：取满 leadHours（full）
   * - 历史预报方案（t0 + leadHours <= nowMs）：预见期已走完，自动取满 leadHours（full）
   * - 进行中实时方案（t0 <= nowMs < t0 + leadHours）：按真实时钟截断至已到报整点小时（partial）
   * - 未来起报预演方案（nowMs < t0）：obsHorizon = 0，尚无预报期实测（future）
   */
  function resolveObservedHorizon(task, leadHours, opts) {
    const lh = Math.max(1, Number(leadHours || (task && task.leadHours) || 72))
    const fullObserved = Boolean((opts && opts.fullObserved) || (task && task.replayFullObserved))
    const t0Str = (task && task.t0) || '2026-08-10 18:00'
    const t0Ms = Date.parse(String(t0Str).replace(' ', 'T') + '+08:00')
    const fmtClock = (ms) => {
      const d = new Date(ms + 8 * 3600000)
      return d.toISOString().slice(0, 16).replace('T', ' ')
    }
    let nowMs = Date.now()
    if (opts && Number.isFinite(Number(opts.nowMs))) {
      nowMs = Number(opts.nowMs)
    } else if (task && task.obsCutoffTime) {
      const parsed = Date.parse(String(task.obsCutoffTime).replace(' ', 'T') + '+08:00')
      if (Number.isFinite(parsed)) nowMs = parsed
    }
    if (fullObserved || !Number.isFinite(t0Ms)) {
      const endMs = Number.isFinite(t0Ms) ? t0Ms + lh * 3600000 : nowMs
      return { obsHorizon: lh, obsMode: 'full', obsCutoffTime: fmtClock(endMs), obsClockNow: fmtClock(nowMs) }
    }
    const endMs = t0Ms + lh * 3600000
    if (nowMs >= endMs) {
      return { obsHorizon: lh, obsMode: 'full', obsCutoffTime: fmtClock(endMs), obsClockNow: fmtClock(nowMs) }
    }
    if (nowMs < t0Ms) {
      return { obsHorizon: 0, obsMode: 'future', obsCutoffTime: fmtClock(t0Ms), obsClockNow: fmtClock(nowMs) }
    }
    const elapsedHrs = Math.max(0, Math.min(lh, Math.floor((nowMs - t0Ms) / 3600000)))
    return {
      obsHorizon: elapsedHrs,
      obsMode: elapsedHrs >= lh ? 'full' : 'partial',
      obsCutoffTime: fmtClock(t0Ms + elapsedHrs * 3600000),
      obsClockNow: fmtClock(nowMs),
    }
  }

  // 确定性生成水文/水动力逐小时过程（含 24h 实测预热 + 72h 预报，共 97 点，步长 1h；按真实系统时钟截断已到报实测时段）
  function buildSimulationBundle(task, run, opts) {
    const t0Ms = Date.parse((task.t0 || '2026-08-10 18:00').replace(' ', 'T') + '+08:00')
    const leadHours = Number(task.leadHours || 72)
    const preHours = 24
    const obsMeta = resolveObservedHorizon(task, leadHours, opts)
    const obsHorizon = obsMeta.obsHorizon
    const obsMode = obsMeta.obsMode
    const obsCutoffTime = obsMeta.obsCutoffTime
    const basinRainList = Array.isArray(task.basinRainfalls) ? task.basinRainfalls : []
    const soilInfo = resolveSoilPreset(task.soilPreset)
    const soilGain = soilInfo.value === 'humid' ? 1.06 : soilInfo.value === 'dry' ? 0.88 : 1.0
    const evapFactor = Math.max(0.92, 1 - Number(task.evapDaily || soilInfo.evapDaily || 2.4) * 0.012)
    const taskRainScale = Number(task.rainScale || 1.0)
    const rainScale = taskRainScale * Number(run.rainScaleDelta || 1.0)
    const rainShift = Number(task.rainShift || 0) + Number(run.rainShiftDelta || 0)
    // 仅当方案自身设置了增水偏移 (run.surgeDelta) 时才附加，不再叠加全局 task.surgeAdd，避免双重叠加
    const runSurgeDelta = Number(run.surgeDelta || 0)
    const preReleaseBonus = Number(run.preReleaseFlow ?? 30)
    const pumpEarly = Number(run.pumpEarlyOffset || 0)
    const isOpt = run.calcKind === 'reverse-opt'
    const isLanding = run.calcKind === 'forward-landing'
    const effFactor = isOpt ? 1.16 : isLanding ? 1.0 : (preReleaseBonus - 30) / 50 * 0.85 + pumpEarly * 1.4

    const fmt = (ms) => {
      const d = new Date(ms + 8 * 3600000)
      return d.toISOString().slice(0, 16).replace('T', ' ')
    }
    const times = []
    for (let i = -preHours; i <= leadHours; i += 1) {
      times.push({ idx: i + preHours, relHour: i, time: fmt(t0Ms + i * 3600000), short: fmt(t0Ms + i * 3600000).slice(5, 16) })
    }

    const effScope = runScope(task, run)
    const targetResKey = effScope === 'single-reservoir' ? runTargetReservoirKey(task, run) : ''
    const selectedKeys = (run && Array.isArray(run.selectedReservoirKeys) && run.selectedReservoirKeys.length)
      ? run.selectedReservoirKeys
      : (Array.isArray(task.selectedReservoirKeys) && task.selectedReservoirKeys.length
        ? task.selectedReservoirKeys
        : (targetResKey ? [targetResKey] : []))
    const specsAll = getReservoirSpecs()
    const specs = selectedKeys.length
      ? (specsAll.filter((sp) => selectedKeys.includes(sp.key)).length ? specsAll.filter((sp) => selectedKeys.includes(sp.key)) : specsAll)
      : specsAll
    const stageSplitEnabled = task.stageSplitEnabled !== false
    const stageT1 = Number(task.stageT1 || 14)
    const stageT2 = Number(task.stageT2 || 42)
    const arcApi = global.EngineeringArchive

    // 1. 逐库过程 + 6 维统计分析（承接一键/专家起调水位、五模式、库区面雨量、土壤墒情、Z-V 曲线与控运计划）
    const activeOutflows = (run && Array.isArray(run.reservoirOutflows) && run.reservoirOutflows.length)
      ? run.reservoirOutflows
      : (Array.isArray(task.reservoirOutflows) ? task.reservoirOutflows : [])
    const reservoirs = specs.map((baseSpec, rIdx) => {
      const origIdx = Math.max(0, specsAll.findIndex((s) => s.key === baseSpec.key))
      const matches = (p) => p && (p.key === baseSpec.key || p.projectName === baseSpec.name)
      const planHit = run.reservoirPlans?.find(matches) || task.reservoirPlans?.find(matches)
      const outflowHit = effScope === 'plain' && activeOutflows.length
        ? activeOutflows.find((o) => o && (o.key === baseSpec.key || o.projectName === baseSpec.name))
        : null
      const basinRainHit = basinRainList.find((b) => b && (b.key === baseSpec.key || b.name === baseSpec.name))
      const basinRainScale = basinRainHit && Number(basinRainHit.basinRainMm) > 0
        ? (Number(basinRainHit.basinRainMm) / (128.4 * Number(basinRainHit.rainCoef || 1))) * Number(run.rainScaleDelta || 1)
        : rainScale
      const activePlanPeriod = arcApi && typeof arcApi.resolveWaterPlan === 'function'
        ? arcApi.resolveWaterPlan(baseSpec.name, task.t0 || '2026-08-10 18:00')
        : null
      const sp = (planHit && Number.isFinite(Number(planHit.curLevel)))
        ? { ...baseSpec, startLevel: Number(planHit.curLevel), activePlanPeriod }
        : { ...baseSpec, activePlanPeriod }
      const scaleK = [1.0, 0.45, 0.34, 0.24][origIdx] || 0.3
      const peakHr = 18 + origIdx * 1.5 + rainShift
      const series = []
      let curLevel = sp.startLevel - 0.18
      let maxRain1h = 0, maxRainTime = '', sumRain = 0
      let maxLevel = -Infinity, maxLevelTime = '', minLevel = Infinity, minLevelTime = ''
      let maxIn = -Infinity, maxInTime = '', maxOut = -Infinity, maxOutTime = ''
      let overLimitHrs = 0, maxOverLimit = 0, overSafeHrs = 0, maxOverSafe = 0
      let maxRise1h = 0, maxRise3h = 0, maxRiseRate = 0, maxFallRate = 0

      // 预处理平原模式出库流量的 72h 插值延展数组
      let plainOutflowArray = null
      // 承接上游水库方案时带入的起报前实测出库（按时刻取值）；没有带入时仍按下方预热估算
      const plainObsOutflowByTime = {}
      if (outflowHit && Array.isArray(outflowHit.observedPoints)) {
        outflowHit.observedPoints.forEach((pt) => {
          const v = Number(pt && pt.flow)
          if (pt && pt.time && Number.isFinite(v) && v >= 0) plainObsOutflowByTime[pt.time] = v
        })
      }
      if (outflowHit && Array.isArray(outflowHit.points) && outflowHit.points.length) {
        const ofScale = Number(outflowHit.scaleFactor != null ? outflowHit.scaleFactor : 1)
        const pts = outflowHit.points.map((pt) => Number(pt && pt.flow) * ofScale).filter((v) => Number.isFinite(v))
        if (pts.length) {
          plainOutflowArray = []
          const totalH = Math.max(1, leadHours)
          for (let h = 0; h <= totalH; h += 1) {
            const pos = (h / totalH) * (pts.length - 1)
            const lo = Math.floor(pos)
            const hi = Math.min(pts.length - 1, lo + 1)
            const frac = pos - lo
            plainOutflowArray.push(round(pts[lo] * (1 - frac) + pts[hi] * frac, 1))
          }
        }
      }

      const rainCoef = basinRainHit && Number(basinRainHit.rainCoef) > 0 ? Number(basinRainHit.rainCoef) : ([1.12, 1.05, 1.08, 1.15][rIdx] || 1.08)
      const baseCityMm = Number(task.rainTotalMm) > 0 ? Number(task.rainTotalMm) : round(128.4 * taskRainScale, 1)
      const targetBasinRainMm = basinRainHit && Number(basinRainHit.basinRainMm) > 0
        ? round(Number(basinRainHit.basinRainMm) * Number(run.rainScaleDelta || 1), 1)
        : round(baseCityMm * rainCoef * Number(run.rainScaleDelta || 1), 1)
      const rawFcRain = times.map((t) => {
        if (t.relHour < 0) return 0
        const h = t.relHour
        return Math.max(0, 26 * Math.exp(-Math.pow((h - peakHr) / 7.2, 2)) + 8 * Math.exp(-Math.pow((h - (peakHr + 18)) / 9, 2)))
      })
      const rawFcRainSum = rawFcRain.reduce((a, b) => a + b, 0)
      const fcRainNorm = rawFcRainSum > 0 ? (targetBasinRainMm / rawFcRainSum) : 0

      times.forEach((t, i) => {
        const h = t.relHour
        let rain = 0
        if (h < 0) {
          rain = round(Math.max(0, 2.2 * Math.exp(-Math.pow((h + 6) / 5, 2)) * (1 + 0.06 * rIdx)), 1)
        } else {
          rain = round(Math.max(0, rawFcRain[i] * fcRainNorm), 1)
        }

        // 入库流量受库区面雨量、土壤墒情与蒸发边界共同驱动
        const inflowBase = 24 * scaleK
        const inflowPeakVal = (390 * scaleK) * basinRainScale * soilGain * evapFactor
        const inflow = round(inflowBase + inflowPeakVal * Math.exp(-Math.pow((h - (peakHr + 3)) / 8.5, 2)) + 28 * scaleK * Math.exp(-Math.pow((h + 4) / 6, 2)), 1)

        // 出库流量：平原模式采用外部出库过程边界；否则按五模式 / 专家预泄逻辑计算
        let outflow = round(inflowBase * 0.9, 1)
        if (plainOutflowArray) {
          if (h < 0) {
            outflow = plainObsOutflowByTime[t.time] != null
              ? round(plainObsOutflowByTime[t.time], 1)
              : round(Math.min(inflow * 0.72, plainOutflowArray[0] || sp.safeDischarge * 0.4), 1)
          } else {
            outflow = plainOutflowArray[Math.min(h, plainOutflowArray.length - 1)] || 0
          }
        } else if (h < 0) {
          outflow = round(Math.min(inflow * 0.72, sp.safeDischarge * 0.4), 1)
        } else {
          outflow = calcReservoirModeOutflow(sp, planHit, curLevel, inflow, h, stageT1, stageT2, preReleaseBonus, effFactor, scaleK, isOpt, run, stageSplitEnabled)
        }

        // 水量平衡推演库水位（优先采用真实 Z-V 库容曲线反查）
        if (i === preHours) {
          curLevel = sp.startLevel
        } else {
          const dvWan = (inflow - outflow) * 3600 / 10000
          if (sp.zvCurve && sp.zvCurve.length >= 2) {
            const curCap = interpCurveY(sp.zvCurve, curLevel)
            const nextCap = Math.max(sp.deadCap * 0.8, (curCap != null ? curCap : sp.baseCap) + dvWan)
            curLevel = levelByCapacity(sp.zvCurve, nextCap, curLevel + dvWan / sp.dCapPerM)
          } else {
            curLevel = curLevel + dvWan / sp.dCapPerM
          }
        }
        const level = round(curLevel, 2)
        const capacityRaw = sp.zvCurve && sp.zvCurve.length >= 2
          ? interpCurveY(sp.zvCurve, level)
          : (sp.baseCap + (level - sp.floodLimit) * sp.dCapPerM)
        const capacity = round(capacityRaw, 1)
        const observedLevel = h <= obsHorizon
          ? round(level + (h <= 0 ? Math.sin(h) * 0.01 : ((level - sp.startLevel) * (rIdx % 2 === 0 ? 0.03 : -0.025) + (rIdx % 2 === 0 ? 0.012 : -0.012) * Math.sin((h / 12) * Math.PI))), 2)
          : null
        const obsRain = h <= obsHorizon
          ? round(Math.max(0, (rain / Math.max(0.5, Number(run.rainScaleDelta || 1))) * (1 + 0.07 * Math.cos(h * 0.45 + rIdx))), 1)
          : null
        const obsInflow = h <= obsHorizon
          ? round(Math.max(4, inflowBase + (382 * scaleK) * taskRainScale * soilGain * evapFactor * Math.exp(-Math.pow((h - (peakHr + 2.4 - Number(run.rainShiftDelta || 0))) / 8.3, 2)) + 26 * scaleK * Math.exp(-Math.pow((h + 4) / 6, 2))), 1)
          : null
        const obsOutflow = h <= obsHorizon
          ? round(Math.max(0, h <= 0 ? outflow : outflow * (0.94 + 0.08 * Math.sin(h * 0.35 + rIdx))), 1)
          : null

        series.push({ time: t.time, short: t.short, relHour: h, rain, inflow, outflow, level, capacity, observedLevel, obsRain, obsInflow, obsOutflow })

        if (h >= 0) {
          if (rain !== null) {
            sumRain += rain
            if (rain > maxRain1h) { maxRain1h = rain; maxRainTime = t.short }
          }
          if (level > maxLevel) { maxLevel = level; maxLevelTime = t.short }
          if (level < minLevel) { minLevel = level; minLevelTime = t.short }
          if (inflow > maxIn) { maxIn = inflow; maxInTime = t.short }
          if (outflow > maxOut) { maxOut = outflow; maxOutTime = t.short }
          if (level > sp.floodLimit) {
            overLimitHrs += 1
            maxOverLimit = Math.max(maxOverLimit, level - sp.floodLimit)
          }
          if (outflow > sp.safeDischarge) {
            overSafeHrs += 1
            maxOverSafe = Math.max(maxOverSafe, outflow - sp.safeDischarge)
          }
        }
      })

      // 统计预报段（h >= 0）衍生指标
      const fc = series.filter((p) => p.relHour >= 0)
      for (let k = 1; k < fc.length; k += 1) {
        const diff = fc[k].level - fc[k - 1].level
        if (diff > maxRise1h) maxRise1h = diff
        if (diff > maxRiseRate) maxRiseRate = diff
        if (-diff > maxFallRate) maxFallRate = -diff
        if (k >= 3) {
          const d3 = fc[k].level - fc[k - 3].level
          if (d3 > maxRise3h) maxRise3h = d3
        }
      }
      const inflowVol = round(fc.reduce((s, p, idx) => idx === 0 ? s : s + (p.inflow + fc[idx - 1].inflow) / 2 * 0.36, 0), 1)
      const outflowVol = round(fc.reduce((s, p, idx) => idx === 0 ? s : s + (p.outflow + fc[idx - 1].outflow) / 2 * 0.36, 0), 1)
      const netVol = round(inflowVol - outflowVol, 1)
      const startPt = fc[0]
      const endPt = fc[fc.length - 1]
      const peakReductionFlow = round(maxIn - maxOut, 1)
      const peakReduction = maxIn > 0 ? round((maxIn - maxOut) / maxIn * 100, 1) : null
      const inIdx = fc.findIndex((p) => p.inflow === maxIn)
      const outPeakIndices = []
      fc.forEach((p, idx) => { if (p.outflow === maxOut) outPeakIndices.push(idx) })
      const outIdx = outPeakIndices.length
        ? Math.round((outPeakIndices[0] + outPeakIndices[outPeakIndices.length - 1]) / 2)
        : 0
      const peakLagHours = round(outIdx - inIdx, 1)
      const marginToFloodHigh = round(sp.floodHigh - maxLevel, 2)
      const riskStatus = maxLevel >= sp.designLevel ? '超设计' : maxLevel > sp.floodLimit ? '超汛限' : '正常'
      const capAtPeak = sp.zvCurve ? interpCurveY(sp.zvCurve, maxLevel) : (sp.baseCap + (maxLevel - sp.floodLimit) * sp.dCapPerM)
      const capAtFlood = sp.zvCurve ? interpCurveY(sp.zvCurve, sp.floodLimit) : sp.baseCap
      const capAtDesign = sp.zvCurve ? interpCurveY(sp.zvCurve, sp.designLevel) : (sp.baseCap + (sp.designLevel - sp.floodLimit) * sp.dCapPerM)
      const rainToFloodLimit = maxLevel >= sp.floodLimit ? '已越限' : round(((capAtFlood - capAtPeak) / sp.areaKm2 * 10) / sp.runoff, 1)
      const rainToDesign = maxLevel >= sp.designLevel ? '已越限' : round(((capAtDesign - capAtPeak) / sp.areaKm2 * 10) / sp.runoff, 1)
      const endAvailCap = Math.max(0, endPt.capacity - sp.deadCap)
      const supplyDays = endPt.level < sp.deadLevel ? '低于死水位' : Math.round(endAvailCap / sp.dailySupply)

      const activeCond = sp.activePlanPeriod
      const ctrlLimit = activeCond && Number.isFinite(Number(activeCond.controlLevel)) ? Number(activeCond.controlLevel) : sp.floodLimit
      const ctrlLimitSource = activeCond
        ? `工程档案 · 控运计划（${activeCond.year ? activeCond.year + '年 ' : ''}${activeCond.condition}）`
        : '工程档案 · 汛限水位'
      const ctrlOverMax = round(Math.max(0, maxLevel - ctrlLimit), 2)
      const ctrlOverHrs = fc.filter((p) => p.level > ctrlLimit).length
      const minEco = Number(sp.minEcoDischarge ?? 2.5)
      const minOutVal = fc.length ? Math.min(...fc.map((p) => p.outflow)) : minEco
      const planPostRaw = planHit && planHit.params && (planHit.params.afterFloodLevel ?? planHit.params.recessionTarget)
      const hasPlanPostTarget = planPostRaw !== null && planPostRaw !== undefined && planPostRaw !== '' && Number.isFinite(Number(planPostRaw))
      const postTargetLevel = hasPlanPostTarget ? Number(planPostRaw) : round(sp.floodLimit - 0.6, 2)
      const postTargetSource = hasPlanPostTarget ? '本方案调度入参 · 洪后回蓄水位' : '默认兜底（汛限 - 0.6m）'
      const checks = [
        { name: '防洪高水位校核', expected: `≤ ${sp.floodHigh.toFixed(2)} m`, actual: `${maxLevel.toFixed(2)} m`, status: maxLevel <= sp.floodHigh ? '通过' : '超限', note: maxLevel <= sp.floodHigh ? `余量 +${marginToFloodHigh.toFixed(2)} m` : `超限 +${Math.abs(marginToFloodHigh).toFixed(2)} m（${maxLevelTime}）`, source: '工程档案 · 防洪高水位' },
        { name: '分期控运 / 汛限水位', expected: `≤ ${ctrlLimit.toFixed(2)} m`, actual: `${maxLevel.toFixed(2)} m`, status: maxLevel <= ctrlLimit ? '通过' : '超限', note: maxLevel <= ctrlLimit ? '未超控运水位' : `超 +${ctrlOverMax.toFixed(2)} m / 历时 ${ctrlOverHrs} h`, source: ctrlLimitSource },
        { name: '下游河道安全泄量', expected: `≤ ${sp.safeDischarge} m³/s`, actual: `${maxOut.toFixed(1)} m³/s`, status: maxOut <= sp.safeDischarge ? '通过' : '超限', note: maxOut <= sp.safeDischarge ? '满足下游安全行洪' : `超限 +${maxOverSafe.toFixed(1)} m³/s`, source: '工程档案 · 下游河道安全泄量' },
        { name: '库水位最大降率', expected: `≤ ${sp.rateLimit.toFixed(2)} m/h`, actual: `${maxFallRate.toFixed(3)} m/h`, status: maxFallRate <= sp.rateLimit ? '通过' : '超限', note: maxFallRate <= sp.rateLimit ? '大坝边坡安全合规' : '退水降速超大坝安全上限', source: '工程档案 · 库水位升降速率上限' },
        { name: '最小生态下泄流量', expected: `≥ ${minEco.toFixed(1)} m³/s`, actual: `${minOutVal.toFixed(1)} m³/s`, status: minOutVal >= minEco ? '通过' : '超限', note: minOutVal >= minEco ? '全时段满足生态下泄' : `最小出库低于生态基流 ${minEco.toFixed(1)} m³/s`, source: '工程档案 · 最小生态下泄流量' },
        { name: '洪后保供目标水位', expected: `≥ ${postTargetLevel.toFixed(2)} m`, actual: `${endPt.level.toFixed(2)} m`, status: endPt.level >= postTargetLevel ? '通过' : '待核对', note: `期末可用保供约 ${supplyDays} 天`, source: postTargetSource },
      ]

      // 各阶段累计面雨量，用于降雨-水位-出入库表
      let cumRain = 0
      series.forEach((p) => {
        if (p.relHour >= 0 && p.rain !== null) cumRain = round(cumRain + p.rain, 1)
        p.cumRain = p.relHour >= 0 ? cumRain : null
      })

      // 分阶段调度建议、控运计划参数及分期防洪安全约束统计（参照 reservoir-result-panel.js）
      const t0Str = times[preHours] ? times[preHours].time : ''
      const t1Str = times[preHours + stageT1] ? times[preHours + stageT1].time : ''
      const t2Str = times[preHours + stageT2] ? times[preHours + stageT2].time : ''
      const endStr = times[times.length - 1] ? times[times.length - 1].time : ''

      function buildStageSafetyAndCheck(sKey, sFrom, sTo) {
        const sub = fc.filter((p) => p.relHour >= sFrom && p.relHour <= sTo)
        const subMaxLv = sub.length ? Math.max(...sub.map((p) => p.level)) : sp.startLevel
        const subMaxOut = sub.length ? Math.max(...sub.map((p) => p.outflow)) : 0
        const subMaxIn = sub.length ? Math.max(...sub.map((p) => p.inflow)) : 0
        const subEndLv = sub.length ? sub[sub.length - 1].level : sp.startLevel
        let subMaxFall = 0
        for (let i = 1; i < sub.length; i += 1) subMaxFall = Math.max(subMaxFall, sub[i - 1].level - sub[i].level)
        const margin = round(sp.floodHigh - subMaxLv, 2)
        const stChecks = [
          { name: '防洪高水位校核', expected: `≤ ${sp.floodHigh.toFixed(2)} m`, actual: `${subMaxLv.toFixed(2)} m`, status: subMaxLv <= sp.floodHigh ? '通过' : '超限', note: margin >= 0 ? `安全余量 +${margin.toFixed(2)} m` : `超防洪高 +${Math.abs(margin).toFixed(2)} m`, source: '工程档案 · 防洪高水位' },
          { name: '分期控运 / 汛限水位', expected: `≤ ${ctrlLimit.toFixed(2)} m`, actual: `${subMaxLv.toFixed(2)} m`, status: subMaxLv <= ctrlLimit ? '通过' : '超限', note: subMaxLv <= ctrlLimit ? '本阶段未超控运水位' : `超控运 +${round(subMaxLv - ctrlLimit, 2).toFixed(2)} m`, source: ctrlLimitSource },
          { name: '下游河道安全泄量', expected: `≤ ${sp.safeDischarge} m³/s`, actual: `${subMaxOut.toFixed(1)} m³/s`, status: subMaxOut <= sp.safeDischarge ? '通过' : '超限', note: subMaxOut <= sp.safeDischarge ? '满足下游安全行洪' : `超安全泄量 +${round(subMaxOut - sp.safeDischarge, 1)} m³/s`, source: '工程档案 · 下游河道安全泄量' },
          { name: '库水位最大降率', expected: `≤ ${sp.rateLimit.toFixed(2)} m/h`, actual: `${round(subMaxFall, 3).toFixed(3)} m/h`, status: subMaxFall <= sp.rateLimit ? '通过' : '超限', note: subMaxFall <= sp.rateLimit ? '大坝边坡安全合规' : '退水降速超安全上限', source: '工程档案 · 库水位升降速率上限' },
        ]
        if (sKey === 'post') {
          stChecks.push({ name: '洪后保供目标水位', expected: `≥ ${postTargetLevel.toFixed(2)} m`, actual: `${subEndLv.toFixed(2)} m`, status: subEndLv >= postTargetLevel ? '通过' : '待核对', note: `期末可用保供约 ${supplyDays} 天`, source: postTargetSource })
        }
        const subMinOut = sub.length ? Math.min(...sub.map((p) => p.outflow)) : minEco
        const safetyRows = [
          { name: '阶段最高库水位', limit: `设计 ${sp.designLevel.toFixed(2)} m / 汛限 ${ctrlLimit.toFixed(2)} m`, actual: `${subMaxLv.toFixed(2)} m`, status: subMaxLv >= sp.designLevel ? '超设计' : subMaxLv > ctrlLimit ? '超汛限' : '正常', tone: subMaxLv >= sp.designLevel ? 'danger' : subMaxLv > ctrlLimit ? 'warning' : 'ok', note: margin >= 0 ? `距防洪高余量 +${margin.toFixed(2)} m` : `超防洪高 +${Math.abs(margin).toFixed(2)} m` },
          { name: '阶段最大入/出库', limit: `安全泄量 ≤ ${sp.safeDischarge} m³/s`, actual: `${subMaxIn.toFixed(1)} / ${subMaxOut.toFixed(1)} m³/s`, status: subMaxOut <= sp.safeDischarge ? '正常' : '超限', tone: subMaxOut <= sp.safeDischarge ? 'ok' : 'danger', note: subMaxOut <= sp.safeDischarge ? '控泄满足下游安全' : '需联合平原闸泵强排错峰' },
          { name: '阶段最大降幅速率', limit: `≤ ${sp.rateLimit.toFixed(2)} m/h`, actual: `${round(subMaxFall, 3).toFixed(3)} m/h`, status: subMaxFall <= sp.rateLimit ? '正常' : '超限', tone: subMaxFall <= sp.rateLimit ? 'ok' : 'danger', note: '大坝上游护坡稳定性校核' },
          { name: '最小生态基流保证', limit: `≥ ${minEco.toFixed(1)} m³/s`, actual: `${subMinOut.toFixed(1)} m³/s`, status: subMinOut >= minEco ? '正常' : '超限', tone: subMinOut >= minEco ? 'ok' : 'danger', note: subMinOut >= minEco ? '全程满足下游生态流量' : `低于生态流量 ${minEco.toFixed(1)} m³/s` },
        ]
        const riskText = subMaxLv >= sp.designLevel ? '超设计' : subMaxLv > sp.floodLimit ? '超汛限' : '正常'
        const riskTone = subMaxLv >= sp.designLevel ? 'danger' : subMaxLv > sp.floodLimit ? 'warning' : 'ok'
        return {
          checkSummary: {
            exceeded: stChecks.filter((c) => c.status === '超限').length,
            pending: stChecks.filter((c) => c.status === '待核对').length,
            passed: stChecks.filter((c) => c.status === '通过').length,
          },
          checkRows: stChecks,
          safetySummary: {
            riskText,
            riskTone,
            exceeded: safetyRows.filter((s) => s.status === '超限' || s.status === '超防洪高').length,
            normal: safetyRows.filter((s) => s.status === '正常').length,
          },
          safetyRows,
        }
      }

      const modeLabel = (planHit && planHit.modeLabel) || (rIdx === 0 ? '流量控制' : '规则调度')
      const modeSummary = (planHit && planHit.summary)
        ? planHit.summary
        : (rIdx === 0 ? `${preReleaseBonus} m³/s` : `汛限 ${sp.floodLimit} m`)
      const planTextVal = modeSummary.indexOf(modeLabel) === 0 ? modeSummary : `${modeLabel} · ${modeSummary}`
      let advices = []
      if (!stageSplitEnabled) {
        const allInfo = buildStageSafetyAndCheck('all', 0, leadHours)
        const earlyPts = series.filter((p) => p.relHour >= 0 && p.relHour <= Math.min(8, leadHours))
        const hasEarlyPreRelease = Boolean(
          planHit && planHit.mode === 'flow'
          && earlyPts.length >= 2
          && Number(earlyPts[earlyPts.length - 1].level) < Number(earlyPts[0].level) - 0.05
        )
        const unifiedAction = hasEarlyPreRelease
          ? '预泄腾库'
          : (maxOut < maxIn && maxLevel > sp.floodLimit)
            ? '拦洪蓄水'
            : (planHit && planHit.mode === 'flow' ? '限泄' : '维持现状')
        const unifiedTarget = planHit && planHit.mode === 'flow'
          ? `全时段按 ${Number(planHit.params?.controlFlow || maxOut)} m³/s 控泄，控制最高水位不超过防洪高 ${sp.floodHigh.toFixed(2)} m，最大下泄不超过 ${sp.safeDischarge} m³/s`
          : `全时段按控制水位 ${Number(planHit && planHit.params?.controlLevel || sp.floodHigh).toFixed(2)} m 拦蓄削峰，最大下泄不超过 ${Number(planHit && planHit.params?.allowedMaxFlow || sp.safeDischarge)} m³/s`
        advices = [
          {
            stageKey: 'unified',
            stageLabel: `全时段统一调度（${leadHours}h）`,
            range: `${t0Str} 至 ${endStr}`,
            shortRange: `${t0Str.slice(5)} ~ ${endStr.slice(5)}`,
            action: unifiedAction,
            target: unifiedTarget,
            condition: `全预见期（0 ~ ${leadHours}h）统一执行单一调度规则，不区分洪水前期/洪水期/洪水后期`,
            stop: `预见期结束或库水位安全回落至汛限 ${sp.floodLimit.toFixed(2)} m 附近`,
            basis: `预测入库洪峰 ${maxIn} m³/s，最大出库 ${maxOut} m³/s，削峰率 ${peakReduction}%、错峰滞后 ${Math.max(0, peakLagHours)} 小时；期末水位 ${endPt.level.toFixed(2)} m。`,
            planText: planTextVal,
            planDetail: [
              { label: '调度时段模式', value: `全时段统一执行（共 ${leadHours}h，不分阶段）` },
              { label: '配置调度模式', value: modeLabel },
              { label: '入参控制摘要', value: modeSummary },
              { label: '防洪安全约束', value: `汛限 ${sp.floodLimit.toFixed(2)} m / 防洪高 ${sp.floodHigh.toFixed(2)} m / 安全泄量 ${sp.safeDischarge} m³/s` },
            ],
            ...allInfo,
          },
        ]
      } else {
        const preInfo = buildStageSafetyAndCheck('pre', 0, stageT1)
        const duringInfo = buildStageSafetyAndCheck('during', stageT1, stageT2)
        const postInfo = buildStageSafetyAndCheck('post', stageT2, leadHours)
        advices = [
          {
            stageKey: 'pre',
            stageLabel: '洪水前期（预泄）',
            range: `${t0Str} 至 ${t1Str}`,
            shortRange: `${t0Str.slice(5)} ~ ${t1Str.slice(5)}`,
            action: preReleaseBonus >= 60 ? '预泄腾库' : '维持现状',
            target: `前期预泄流量 ${Math.round(preReleaseBonus * scaleK)} m³/s，预泄控制水位 ${round(sp.floodLimit - 0.35, 2)} m`,
            condition: '台风降雨即将到来、下游河道水位具备承泄条件时启动预泄',
            stop: '达到目标预泄水位或进入洪水集中降雨期转入拦洪调度',
            basis: `预见期前期累计降雨平缓，可提前腾出库容约 ${Math.round(preReleaseBonus * scaleK * stageT1 * 0.36)} 万m³。`,
            planText: planTextVal,
            planDetail: [
              { label: '配置调度模式', value: modeLabel },
              { label: '入参控制摘要', value: modeSummary },
              { label: '前期目标水位', value: `${round(sp.floodLimit - 0.35, 2)} m（汛限 ${sp.floodLimit.toFixed(2)} m）` },
              { label: '依据文件', value: `${sp.name}《防洪控制运用计划》（${task.seasonMode || '台汛期'}）` },
            ],
            ...preInfo,
          },
          {
            stageKey: 'during',
            stageLabel: '洪水期（拦洪错峰）',
            range: `${t1Str} 至 ${t2Str}`,
            shortRange: `${t1Str.slice(5)} ~ ${t2Str.slice(5)}`,
            action: '拦洪蓄水',
            target: `控制最高水位不超过防洪高水位 ${sp.floodHigh.toFixed(2)} m，最大下泄不超过 ${sp.safeDischarge} m³/s`,
            condition: '入库流量快速涨峰期间，充分发挥库容滞蓄削峰作用',
            stop: '库区入库洪峰回落且下游河道水位退出警戒线后转入退水期',
            basis: `预测入库洪峰 ${maxIn} m³/s，经拦蓄最大出库 ${maxOut} m³/s，削峰率 ${peakReduction}%、错峰滞后 ${Math.max(0, peakLagHours)} 小时。`,
            planText: `控泄上限 ≤ ${Math.round(sp.safeDischarge * 0.9)} m³/s`,
            planDetail: [
              { label: '控制方式', value: '限泄错峰调度' },
              { label: '最大下泄限制', value: `${Math.round(sp.safeDischarge * 0.9)} m³/s（下游安全泄量 ${sp.safeDischarge} m³/s）` },
              { label: '防洪高控制水位', value: `${sp.floodHigh.toFixed(2)} m（校核水位 ${sp.checkLevel.toFixed(2)} m）` },
              { label: '依据文件', value: `${sp.name}《防洪控制运用计划》 · 错峰联合调度条文` },
            ],
            ...duringInfo,
          },
          {
            stageKey: 'post',
            stageLabel: '洪水后期（退水回蓄）',
            range: `${t2Str} 至 ${endStr}`,
            shortRange: `${t2Str.slice(5)} ~ ${endStr.slice(5)}`,
            action: endPt.level < sp.floodLimit - 0.3 ? '回蓄' : '退水',
            target: `期末水位回落/保持在汛限 ${sp.floodLimit.toFixed(2)} m 附近，满足日供水 ${sp.dailySupply} 万m³`,
            condition: '流域降雨停止、下游河道水位安全回落后启动有序退水回蓄',
            stop: '回蓄至汛限控制目标水位并兼顾下游生态基流 ≥ 2.5 m³/s',
            basis: `期末水位 ${endPt.level.toFixed(2)} m，可用供水保证约 ${supplyDays} 天。`,
            planText: `后期目标水位 ${round(sp.floodLimit - 0.15, 2)} m`,
            planDetail: [
              { label: '控制方式', value: '水位回蓄控制' },
              { label: '期末目标水位', value: `${round(sp.floodLimit - 0.15, 2)} m（汛限 ${sp.floodLimit.toFixed(2)} m）` },
              { label: '供水保障口径', value: `日供水 ${sp.dailySupply} 万m³（生态下泄 ≥ 2.5 m³/s）` },
              { label: '依据文件', value: `${sp.name}《兴利与退水调度规则》` },
            ],
            ...postInfo,
          },
        ]
      }

      return {
        spec: sp,
        plan: planHit,
        series,
        advices,
        stats: {
          riskStatus,
          overFloodLimit: overLimitHrs > 0 ? `+${maxOverLimit.toFixed(2)}m / ${overLimitHrs}h` : '未超限',
          marginToFloodHigh,
          overSafeDischarge: overSafeHrs > 0 ? `+${maxOverSafe.toFixed(1)} / ${overSafeHrs}h` : '未超限',
          startLevel: startPt.level,
          endLevel: endPt.level,
          levelChange: round(endPt.level - startPt.level, 2),
          startCapacity: startPt.capacity,
          endCapacity: endPt.capacity,
          peakCapacity: round(capAtPeak, 1),
          storageChange: round(endPt.capacity - startPt.capacity, 1),
          maxLevel, maxLevelTime, minLevel, minLevelTime,
          inflowPeak: maxIn, inflowPeakTime: maxInTime,
          outflowPeak: maxOut, outflowPeakTime: maxOutTime,
          inflowVolume: inflowVol, outflowVolume: outflowVol, netVolume: netVol,
          peakReductionFlow, peakReduction, peakLagHours,
          areaRain: round(sumRain, 1), maxHourlyRain: round(maxRain1h, 1), maxRainTime,
          rise1h: round(maxRise1h, 2), rise3h: round(maxRise3h, 2),
          maxRiseRate: round(maxRiseRate, 3), maxFallRate: round(maxFallRate, 3),
          rainToFloodLimit, rainToDesign, supplyDays,
        },
        checks,
        checkSummary: {
          exceeded: checks.filter((c) => c.status === '超限').length,
          pending: checks.filter((c) => c.status === '待核对').length,
          passed: checks.filter((c) => c.status === '通过').length,
        },
      }
    })

    // 2. 平原 7 处核心河道站 / 潮汐 / 闸泵 / 堤防四级风险 / 3 条干支流纵剖面（全 1985 国家高程基准 & 单源引用）
    const savedWaterLevels = Array.isArray(task.waterLevels) ? task.waterLevels : []
    const districtFactorSum = Array.isArray(task.districts) && task.districts.length
      ? task.districts.reduce((s, d) => s + Number(d.baseFlow || 0) * Number(d.factor || 1), 0)
      : 15.2
    const districtBoost = Math.min(0.28, Math.max(-0.08, (districtFactorSum - 15.2) * 0.0025))
    const spatialSections = (global.SpatialArchive && global.SpatialArchive.data && Array.isArray(global.SpatialArchive.data.sections))
      ? global.SpatialArchive.data.sections
      : []

    const yuyaoPeakDrop = Math.min(0.42, effFactor * 0.28)
    const yuyaoPeakTarget = round(2.26 + 0.58 * rainScale + districtBoost + runSurgeDelta * 0.18 - yuyaoPeakDrop, 2)
    const riverStationDefs = [
      { key: 'st-yy',   wlKey: 'wl-yy',   stationCode: '70304400', sectionKey: 'sec-yj-04', sectionCode: 'DM-YJ-04', name: '余姚站',     warn: 2.10, ensure: 2.60, crestLeft: 4.13, crestRight: 4.13, bed: 0.96, peakShift: 0,  baseDelta: 0.00  },
      { key: 'st-zt',   wlKey: 'wl-zt',   stationCode: '70311600', sectionKey: 'sec-yj-07', sectionCode: 'DM-YJ-07', name: '丈亭站',     warn: 2.00, ensure: 2.50, crestLeft: 3.73, crestRight: 3.73, bed: 0.86, peakShift: 2,  baseDelta: -0.10 },
      { key: 'st-ss',   wlKey: 'wl-ss',   stationCode: '70304700', sectionKey: 'sec-yj-05', sectionCode: 'DM-YJ-05', name: '蜀山大闸上', warn: 2.10, ensure: 2.60, crestLeft: 4.13, crestRight: 4.13, bed: 0.96, peakShift: -1, baseDelta: -0.06 },
      { key: 'st-yjz',  wlKey: 'wl-yjz',  stationCode: '70305000', sectionKey: 'sec-yj-10', sectionCode: 'DM-YJ-10', name: '姚江大闸上', warn: 2.00, ensure: 2.60, crestLeft: 3.73, crestRight: 3.87, bed: 0.86, peakShift: 3,  baseDelta: -0.18 },
      { key: 'st-xhhy', wlKey: 'wl-xhhy', stationCode: '70307000', sectionKey: '',          sectionCode: '',         name: '西横河堰上', warn: 2.65, ensure: 3.15, crestLeft: 3.95, crestRight: 3.90, bed: 0.95, peakShift: -2, baseDelta: -0.14 },
      { key: 'st-lhp',  wlKey: 'wl-lhps', stationCode: '7010BG01', sectionKey: '',          sectionCode: '',         name: '临海浦闸上', warn: 2.60, ensure: 3.10, crestLeft: 3.85, crestRight: 3.80, bed: 0.90, peakShift: 1,  baseDelta: -0.22 },
      { key: 'st-bd',   wlKey: 'wl-bd',   stationCode: '70300800', sectionKey: 'sec-yj-12', sectionCode: 'DM-YJ-12', name: '北渡站',     warn: 2.40, ensure: 3.40, crestLeft: 4.13, crestRight: 4.13, bed: 1.26, peakShift: 2,  baseDelta: -0.16 },
    ]

    const riverStations = riverStationDefs.map((defSt) => {
      const sec = defSt.sectionKey ? spatialSections.find((s) => s.key === defSt.sectionKey) : null
      const warn = sec && sec.water && sec.water.warn != null ? Number(sec.water.warn) : defSt.warn
      const ensure = sec && sec.water && sec.water.ensure != null ? Number(sec.water.ensure) : defSt.ensure
      const crestLeft = sec && sec.leftCrest != null ? Number(sec.leftCrest) : defSt.crestLeft
      const crestRight = sec && sec.rightCrest != null ? Number(sec.rightCrest) : defSt.crestRight
      const bed = sec && sec.bed != null ? Number(sec.bed) : defSt.bed
      const wlHit = savedWaterLevels.find((w) => w && (w.key === defSt.wlKey || w.name === defSt.name || w.name === defSt.name.replace(/站$/, '')))
      const initBase = (wlHit && wlHit.level != null && Number.isFinite(Number(wlHit.level)))
        ? Number(wlHit.level)
        : (1.58 + defSt.baseDelta * 0.35)
      const peakVal = round(Math.max(initBase + 0.18, yuyaoPeakTarget + defSt.baseDelta), 2)
      let maxV = -Infinity, maxT = '', minV = Infinity, overWarnHrs = 0, overEnsureHrs = 0, maxFlow = 0
      const series = times.map((t) => {
        const h = t.relHour
        const wave = Math.exp(-Math.pow((h - (22 + defSt.peakShift + rainShift)) / 12.5, 2))
        const preTail = h < 0 ? (initBase - 0.16 * (1 - Math.exp(-Math.pow((h + 2) / 9, 2)))) : initBase
        const level = h < 0
          ? round(preTail, 2)
          : round(initBase + (peakVal - initBase) * wave, 2)
        const flow = round(65 + 310 * wave * rainScale, 1)
        const obsWave = Math.exp(-Math.pow((h - (21.4 + defSt.peakShift + Number(task.rainShift || 0))) / 12.1, 2))
        const obsPeak = round(Math.max(initBase + 0.16, (2.22 + 0.56 * taskRainScale + districtBoost - 0.14) + defSt.baseDelta), 2)
        const observed = h <= obsHorizon
          ? (h < 0 ? round(preTail + 0.01 * Math.sin(h), 2) : round(initBase + (obsPeak - initBase) * obsWave + 0.03 * Math.sin(h * 0.4), 2))
          : null
        const obsFlow = h <= obsHorizon ? round(Math.max(10, 62 + 300 * obsWave * taskRainScale), 1) : null
        if (h >= 0) {
          if (level > maxV) { maxV = level; maxT = t.short }
          if (level < minV) minV = level
          if (level >= warn) overWarnHrs += 1
          if (level >= ensure) overEnsureHrs += 1
          if (flow > maxFlow) maxFlow = flow
        }
        return { time: t.time, short: t.short, relHour: h, level, flow, observed, obsFlow }
      })
      const minCrest = Math.min(crestLeft, crestRight)
      const freeboard = round(minCrest - maxV, 2)
      const status = maxV >= ensure ? '超保证' : maxV >= warn ? '超警戒' : '正常'
      return {
        ...defSt,
        sectionName: sec ? sec.name : defSt.name.replace(/站$/, ''),
        sectionStations: sec && Array.isArray(sec.stations) ? sec.stations : [{ code: defSt.stationCode, name: defSt.name }],
        datum: '1985国家高程基准',
        warn, ensure, crestLeft, crestRight, bed, minCrest,
        initLevel: round(initBase, 2),
        series, maxLevel: maxV, maxTime: maxT, minLevel: minV, overWarnHrs, overEnsureHrs, maxFlow, freeboard, status,
      }
    })

    // 6 处项目着重关注干流水位站（按姚江上游→下游顺序：菁江渡、开丰桥、余姚、蜀山闸下、丈亭、河姆渡）
    const focusStationDefs = [
      { key: 'fs-jjd',  name: '菁江渡',   baseKey: 'st-yy', sectionKey: 'sec-yj-02', warn: 2.10, ensure: 2.60, offset: 0.04 },
      { key: 'fs-kfq',  name: '开丰桥',   baseKey: 'st-yy', sectionKey: 'sec-yj-03', warn: 2.10, ensure: 2.60, offset: 0.02 },
      { key: 'fs-yy',   name: '余姚',     baseKey: 'st-yy', sectionKey: 'sec-yj-04', warn: 2.10, ensure: 2.60, offset: 0.00 },
      { key: 'fs-ssx',  name: '蜀山闸下', baseKey: 'st-ss', sectionKey: 'sec-yj-06', warn: 2.00, ensure: 2.50, offset: -0.06 },
      { key: 'fs-zt',   name: '丈亭',     baseKey: 'st-zt', sectionKey: 'sec-yj-07', warn: 2.00, ensure: 2.50, offset: 0.00 },
      { key: 'fs-hmd',  name: '河姆渡',   baseKey: 'st-zt', sectionKey: 'sec-yj-08', warn: 2.00, ensure: 2.55, offset: -0.04 },
    ]
    const focusStations = focusStationDefs.map((def) => {
      const baseSt = riverStations.find((r) => r.key === def.baseKey) || riverStations[0]
      const sec = def.sectionKey ? spatialSections.find((s) => s.key === def.sectionKey) : null
      const warn = sec && sec.water && sec.water.warn != null ? Number(sec.water.warn) : def.warn
      const ensure = sec && sec.water && sec.water.ensure != null ? Number(sec.water.ensure) : def.ensure
      let maxV = -Infinity
      let maxT = ''
      let overWarnHrs = 0
      let overEnsureHrs = 0
      const series = (baseSt.series || []).map((p) => {
        const lv = round(Number(p.level) + def.offset, 2)
        const obs = p.observed != null ? round(Number(p.observed) + def.offset, 2) : null
        if (p.relHour >= 0) {
          if (lv > maxV) { maxV = lv; maxT = p.short }
          if (lv >= warn) overWarnHrs += 1
          if (lv >= ensure) overEnsureHrs += 1
        }
        return { ...p, level: lv, observed: obs }
      })
      const status = maxV >= ensure ? '超保证' : maxV >= warn ? '超警戒' : '正常'
      return {
        key: def.key,
        stationKey: baseSt.key,
        name: def.name,
        warn,
        ensure,
        initLevel: round(Number(baseSt.initLevel || 1.35) + def.offset, 2),
        maxLevel: Number.isFinite(maxV) ? maxV : baseSt.maxLevel,
        maxTime: maxT || baseSt.maxTime,
        overWarnHrs,
        overEnsureHrs,
        status,
        series,
      }
    })

    // 补充全量水雨情控制断面（44 处：7 处干流代表站直引 + 34 处实测同步扩展断面 + 3 处无实测后台默认断面）
    const wlSrcList = waterLevelInputs(savedWaterLevels)
    const allWaterLevelStations = wlSrcList.map((w, idx) => {
      const rep = riverStations.find((r) => r.wlKey === w.key || r.name === w.name || r.name === (w.name + '站'))
      if (rep) {
        return {
          key: w.key,
          wlKey: w.key,
          stationKey: rep.key,
          name: w.name,
          hasObserved: true,
          warn: rep.warn,
          ensure: rep.ensure,
          initLevel: rep.initLevel,
          series: rep.series,
          isRep: true,
        }
      }
      const hasObs = w.level !== null && w.level !== '' && w.level !== undefined && Number.isFinite(Number(w.level))
      const initLv = hasObs ? Number(w.level) : (w.defaultLevel != null ? Number(w.defaultLevel) : 2.20)
      const peakGain = (0.35 + ((idx % 7) * 0.08)) * rainScale * (1 - Math.min(0.28, effFactor * 0.16))
      const peakShiftLocal = ((idx % 5) - 2) * 1.1
      const obsBias = (((idx * 7) % 11) - 5) * 0.018 // -0.09 ~ +0.09m 确定性小幅偏差
      const obsTimeShift = (idx % 4 === 0 ? 1 : idx % 5 === 0 ? -1 : 0)
      const series = times.map((t) => {
        const h = t.relHour
        const wave = Math.exp(-Math.pow((h - (22 + peakShiftLocal + rainShift)) / 12.2, 2))
        const level = h < 0
          ? round(initLv - 0.10 * (1 - Math.exp(-Math.pow((h + 2) / 8, 2))), 2)
          : round(initLv + peakGain * wave, 2)
        let observed = null
        if (hasObs && h <= obsHorizon) {
          if (h < 0) {
            observed = round(level + 0.01 * Math.sin(h + idx), 2)
          } else {
            const obsWave = Math.exp(-Math.pow((h - (22 + peakShiftLocal + obsTimeShift + Number(task.rainShift || 0))) / 12.0, 2))
            observed = round(initLv + Math.max(0.15, peakGain - obsBias) * obsWave + 0.02 * Math.sin(h * 0.45 + idx), 2)
          }
        }
        return { time: t.time, short: t.short, relHour: h, level, observed }
      })
      return {
        key: w.key,
        wlKey: w.key,
        stationKey: '',
        name: w.name,
        hasObserved: hasObs,
        simulatedThreshold: w.simulatedThreshold,
        warn: w.warn != null ? Number(w.warn) : null,
        ensure: w.ensure != null ? Number(w.ensure) : null,
        initLevel: round(initLv, 2),
        series,
        isRep: false,
      }
    })

    // 补充非干流代表站的内河局部水位过程（供陶家路、斗门闸等内河控制断面单源引用）
    function makeInlandRefSeries(key, name, baseOffset, warnLv) {
      const yy = riverStations[0]
      const wlHit = savedWaterLevels.find((w) => w && w.name.indexOf(name.replace('内河', '')) === 0)
      const startLv = wlHit && wlHit.level != null ? Number(wlHit.level) : null
      return yy.series.map((p) => ({
        ...p,
        level: round(Math.max(1.0, (startLv != null ? startLv + (p.level - yy.initLevel) * 0.72 : p.level + baseOffset)), 2),
        warn: warnLv || 2.55,
      }))
    }
    const inlandRefMap = {
      'inland-tjl': makeInlandRefSeries('inland-tjl', '陶家路内河', 0.14, 2.55),
      'inland-dm':  makeInlandRefSeries('inland-dm', '姚北排渠', -0.08, 2.55),
      'inland-hhs': makeInlandRefSeries('inland-hhs', '北排二通道', -0.06, 2.55),
      'inland-hqj': makeInlandRefSeries('inland-hqj', '侯青江下游', -0.10, 2.50),
      'inland-cj':  makeInlandRefSeries('inland-cj', '慈江下游', -0.12, 2.50),
      'inland-sy':  makeInlandRefSeries('inland-sy', '梁湖西排通道', -0.15, 2.65),
      'inland-tm':  makeInlandRefSeries('inland-tm', '通明下游段', -0.10, 2.80),
    }
    function resolveHydraulicSeries(refKey) {
      const hitSt = riverStations.find((s) => s.key === refKey)
      if (hitSt) return { name: hitSt.name, series: hitSt.series, peak: hitSt.maxLevel, peakTime: hitSt.maxTime }
      if (inlandRefMap[refKey]) {
        const s = inlandRefMap[refKey]
        let peak = -Infinity, peakTime = ''
        s.filter((p) => p.relHour >= 0).forEach((p) => {
          if (p.level > peak) { peak = p.level; peakTime = p.short }
        })
        return { name: refKey, series: s, peak: round(peak, 2), peakTime }
      }
      return { name: riverStations[0].name, series: riverStations[0].series, peak: riverStations[0].maxLevel, peakTime: riverStations[0].maxTime }
    }

    // 潮汐站过程（方案 A 默认修正 0.00m + 完整 72h 序列优先消费 + 显式内河对照 + 自排/顶托窗口拆分）
    const taskTides = Array.isArray(task.tides) ? task.tides : []
    const mergedTides = DEFAULT_TIDES.map((defTd) => {
      const hit = taskTides.find((t) => t && (t.key === defTd.key || t.quickKey === defTd.quickKey || t.name === defTd.name || t.name === defTd.name.replace('(', '（').replace(')', '）')))
      if (!hit) return clone(defTd)
      const astroPeak = hit.astroPeak != null ? Number(hit.astroPeak) : defTd.astroPeak
      const surgeRaw = hit.surgePeak != null ? Number(hit.surgePeak) : (hit.surge != null ? Number(hit.surge) : defTd.surgePeak)
      return {
        ...defTd,
        dataSource: hit.dataSource || hit.source || defTd.dataSource,
        source: hit.dataSource || hit.source || defTd.source,
        astroPeak,
        surgePeak: round(surgeRaw, 2),
        surge: round(surgeRaw, 2),
        totalPeak: round(astroPeak + surgeRaw, 2),
        observedSeries: Array.isArray(hit.observedSeries) ? hit.observedSeries : null,
        forecastSeries: Array.isArray(hit.forecastSeries) ? hit.forecastSeries : null,
      }
    })
    const tideStations = mergedTides.map((td, idx) => {
      const innerObj = resolveHydraulicSeries(td.innerKey)
      let maxTide = -Infinity, maxTideTime = '', minTide = Infinity, minTideTime = '', backwaterHrs = 0, drainHrs = 0
      const obsPts = Array.isArray(td.observedSeries) ? td.observedSeries : []
      const fcPts = Array.isArray(td.forecastSeries) ? td.forecastSeries : []
      const baseSurge = Number(td.surgePeak || 0)
      const series = times.map((t) => {
        const h = t.relHour
        const astro = round(1.65 + (td.astroPeak - 0.8) * 0.55 * Math.sin(((h + 24) / 12.4 + idx * 0.12) * Math.PI * 2) + 0.35 * Math.cos(((h + 24) / 6.2) * Math.PI), 2)
        let total = null
        let surge = round(baseSurge + runSurgeDelta * Math.exp(-Math.pow((h - (20 + rainShift)) / 10, 2)), 2)
        if (h <= 0 && obsPts.length) {
          const oi = Math.max(0, Math.min(obsPts.length - 1, obsPts.length - 1 + h))
          const val = Number(obsPts[oi] && obsPts[oi].value)
          if (Number.isFinite(val)) {
            total = round(val, 2)
            surge = 0
          }
        } else if (h > 0 && fcPts.length) {
          const fi = Math.min(fcPts.length - 1, h - 1)
          const val = Number(fcPts[fi] && fcPts[fi].value)
          if (Number.isFinite(val)) {
            total = round(val + runSurgeDelta, 2)
            surge = round(baseSurge + runSurgeDelta, 2)
          }
        }
        if (total === null) {
          total = round(astro + surge, 2)
        }
        const innerRef = innerObj.series[t.idx].level
        const obsInner = innerObj.series[t.idx].observed != null ? innerObj.series[t.idx].observed : (h <= obsHorizon ? innerRef : null)
        const obsTide = h <= obsHorizon ? round(astro + baseSurge * 0.85 + 0.04 * Math.sin(h * 0.5 + idx), 2) : null
        const headDiff = round(innerRef - total, 2)
        if (h >= 0) {
          if (total > maxTide) { maxTide = total; maxTideTime = t.short }
          if (total < minTide) { minTide = total; minTideTime = t.short }
          if (total > innerRef) backwaterHrs += 1
          else drainHrs += 1
        }
        return { time: t.time, short: t.short, relHour: h, astro, surge, total, obsTide, innerLevel: innerRef, innerRef, obsInner, headDiff, canDrain: innerRef > total }
      })
      // 提取连续自排窗口与高潮顶托时段（用于潮位弹窗「口门窗口与边界档案」明细表）
      const windows = []
      const pushWin = (w) => {
        if (!w) return
        windows.push({
          ...w,
          note: w.type === 'drain'
            ? `最大水头差 ${w.maxHeadDiff >= 0 ? '+' : ''}${Number(w.maxHeadDiff).toFixed(2)} m`
            : `顶托潮峰 ${Number(w.peakTide).toFixed(2)} m`,
        })
      }
      let curWin = null
      series.filter((p) => p.relHour >= 0).forEach((p) => {
        const wCode = p.canDrain ? 'drain' : 'backwater'
        const wLabel = p.canDrain ? '可自排窗口' : '外潮顶托'
        if (!curWin || curWin.type !== wCode) {
          pushWin(curWin)
          curWin = { type: wCode, label: wLabel, start: p.short, end: p.short, startHour: p.relHour, hours: 1, maxHeadDiff: p.headDiff, peakTide: p.total }
        } else {
          curWin.end = p.short
          curWin.hours += 1
          if (p.canDrain) curWin.maxHeadDiff = Math.max(curWin.maxHeadDiff, p.headDiff)
          else curWin.peakTide = Math.max(curWin.peakTide, p.total)
        }
      })
      pushWin(curWin)
      return {
        ...td,
        datum: '1985国家高程基准',
        series,
        windows,
        maxTide,
        maxTideTime,
        minTide,
        minTideTime,
        backwaterHrs,
        drainHrs,
      }
    })

    // 重点水闸成果过程（9 座完好，显式内外河/潮位关联，开度=0或关闭严格输出 0 流量）
    const taskGates = Array.isArray(task.gateConfigs) ? task.gateConfigs : []
    const gateResults = DEFAULT_GATES.map((defG) => {
      const matches = (x) => x && (x.key === defG.key || x.name === defG.name)
      const cfg = run.gateConfigs?.find(matches) || taskGates.find(matches)
      const g = cfg ? {
        ...defG,
        enabled: cfg.enabled !== undefined ? !!cfg.enabled : defG.enabled,
        opening: cfg.opening != null ? Number(cfg.opening) : defG.opening,
        availHoles: cfg.holes != null ? Math.min(defG.totalHoles, Math.max(0, Number(cfg.holes))) : defG.availHoles,
        curLevel: cfg.curLevel != null ? Number(cfg.curLevel) : defG.curLevel,
      } : clone(defG)
      const innerObj = resolveHydraulicSeries(g.innerKey)
      const tideObj = g.hasTide && g.tideKey ? tideStations.find((td) => td.key === g.tideKey) : null
      const inlandOuterObj = !g.hasTide ? resolveHydraulicSeries(g.outerKey) : null
      let drainHrs = 0, blockCount = 0, totalVol = 0, prevBlocked = false, prevOpen = null, prevObsOpen = null, maxQ = 0
      const switchEvents = []
      const obsSwitchEvents = []
      const series = times.map((t) => {
        const inner = innerObj.series[t.idx].level
        const outer = tideObj ? tideObj.series[t.idx].total : inlandOuterObj.series[t.idx].level
        const userClosed = g.enabled === false || Number(g.opening || 0) <= 0 || Number(g.availHoles || 0) <= 0 || g.mode === 'block'
        const isOpen = userClosed ? false : (g.hasTide ? (inner - outer > g.openDiff) : (inner >= outer + g.openDiff || inner >= g.ctrlLevel - 0.15))
        const blocked = g.hasTide ? (outer >= inner) : false
        const effOpening = Number(g.opening || 0)
        // 按开启孔数、单孔净宽与水头差计算过闸流量（开度<=0 或停用严格为 0）
        const flowPerMeter = 1.65 * effOpening * Math.sqrt(Math.max(0.06, Math.abs(inner - outer)))
        const q = (isOpen && effOpening > 0) ? round(Math.min(g.designFlow * 1.15, g.availHoles * g.singleWidth * flowPerMeter * 0.25), 1) : 0
        const stateText = userClosed ? '关闸' : (isOpen ? (g.hasTide ? '自排开启' : '开闸控泄') : (g.hasTide ? '挡潮闭闸' : '关闸蓄控'))
        const fcOpenHoles = isOpen ? g.availHoles : 0
        const fcOpening = isOpen ? round(effOpening, 2) : 0
        if (t.relHour >= 0) {
          if (isOpen && q > 0) { drainHrs += 1; totalVol += q * 0.36; maxQ = Math.max(maxQ, q) }
          if (blocked && !prevBlocked) blockCount += 1
          prevBlocked = blocked
          if (prevOpen !== null && isOpen !== prevOpen) {
            switchEvents.push({
              source: 'forecast',
              relHour: t.relHour,
              short: t.short,
              type: isOpen ? 'open' : 'close',
              label: isOpen ? `方案开闸(${t.short.slice(6)})` : `方案闭闸(${t.short.slice(6)})`,
              inner,
              outer,
              flow: q,
              openHoles: fcOpenHoles,
              opening: fcOpening,
              state: stateText,
            })
          }
          prevOpen = isOpen
        }
        const hasObs = t.relHour <= obsHorizon
        const obsInner = innerObj.series[t.idx].observed != null ? innerObj.series[t.idx].observed : (hasObs ? inner : null)
        const obsOuter = tideObj
          ? (tideObj.series[t.idx].obsTide != null ? tideObj.series[t.idx].obsTide : (hasObs ? outer : null))
          : (inlandOuterObj.series[t.idx].observed != null ? inlandOuterObj.series[t.idx].observed : (hasObs ? outer : null))
        let obsIsOpen = null
        let obsOpenHoles = null
        let obsOpening = null
        let obsState = ''
        let obsFlow = null
        if (hasObs && obsInner != null && obsOuter != null) {
          const obsHeadOpen = g.hasTide
            ? (obsInner - obsOuter > g.openDiff + 0.03)
            : (obsInner >= obsOuter + g.openDiff + 0.02 || obsInner >= g.ctrlLevel - 0.12)
          obsIsOpen = userClosed ? false : obsHeadOpen
          obsOpenHoles = obsIsOpen ? g.availHoles : 0
          obsOpening = obsIsOpen ? round(Math.max(0.2, effOpening * 0.96), 2) : 0
          obsState = obsIsOpen ? '实测开闸' : '实测闭闸'
          const obsFlowPerM = 1.65 * obsOpening * Math.sqrt(Math.max(0.06, Math.abs(obsInner - obsOuter)))
          obsFlow = obsIsOpen ? round(Math.min(g.designFlow * 1.15, obsOpenHoles * g.singleWidth * obsFlowPerM * 0.25), 1) : 0
          if (prevObsOpen !== null && obsIsOpen !== prevObsOpen) {
            obsSwitchEvents.push({
              source: 'observed',
              relHour: t.relHour,
              short: t.short,
              type: obsIsOpen ? 'open' : 'close',
              label: obsIsOpen ? `实测开闸(${t.short.slice(6)})` : `实测闭闸(${t.short.slice(6)})`,
              inner: obsInner,
              outer: obsOuter,
              flow: obsFlow,
              openHoles: obsOpenHoles,
              opening: obsOpening,
              state: obsState,
            })
          }
          prevObsOpen = obsIsOpen
        }
        return {
          time: t.time,
          short: t.short,
          relHour: t.relHour,
          inner,
          outer,
          obsInner,
          obsOuter,
          isOpen,
          state: stateText,
          openHoles: fcOpenHoles,
          opening: fcOpening,
          flow: q,
          obsIsOpen,
          obsState,
          obsOpenHoles,
          obsOpening,
          obsFlow,
        }
      })
      return {
        ...g,
        datum: '1985国家高程基准',
        series,
        switchEvents,
        obsSwitchEvents,
        drainHrs,
        blockCount: g.hasTide ? blockCount : 0,
        maxFlow: round(maxQ, 1),
        totalVol: round(totalVol, 0),
        innerPeak: innerObj.peak,
        innerPeakTime: innerObj.peakTime || '',
        outerPeak: tideObj ? tideObj.maxTide : inlandOuterObj.peak,
      }
    })

    // 重点泵站成果过程（6 座完好，显式进水/出水侧水位 + 动态重算单机流量 + enabled=false 严格 0 台 0 流量）
    const taskPumps = Array.isArray(task.pumpConfigs) ? task.pumpConfigs : []
    const pumpResults = DEFAULT_PUMPS.map((defP) => {
      const matches = (x) => x && (x.key === defP.key || x.name === defP.name)
      const input = run.pumpConfigs?.find(matches)
      const cfg = input || taskPumps.find(matches)
      const designFlow = cfg && cfg.designFlow != null ? Number(cfg.designFlow) : defP.designFlow
      const availUnits = input?.useUnits == null ? defP.availUnits : Math.max(0, Math.min(defP.availUnits, Number(input.useUnits)))
      const unitFlow = round(designFlow / Math.max(1, availUnits), 2)
      const p = cfg ? {
        ...defP,
        availUnits,
        enabled: cfg.enabled !== undefined ? !!cfg.enabled : defP.enabled,
        startLevel: cfg.startLevel != null ? Number(cfg.startLevel) : defP.startLevel,
        designFlow,
        unitFlow,
        curLevel: cfg.curLevel != null ? Number(cfg.curLevel) : defP.curLevel,
      } : { ...clone(defP), unitFlow }
      const innerObj = resolveHydraulicSeries(p.inKey)
      const effStart = input ? p.startLevel : round(p.startLevel - pumpEarly, 2)
      let runHrs = 0, totalVol = 0, peakUnits = 0, maxQ = 0, inPeak = -Infinity, inPeakTime = '', prevRunning = false, prevObsRunning = null
      const switchEvents = []
      const obsSwitchEvents = []
      const series = times.map((t) => {
        const lv = innerObj.series[t.idx].level
        const outerLv = round(lv + 0.65 + 0.12 * Math.sin(t.relHour / 5), 2)
        let units = 0
        if (p.enabled !== false && availUnits > 0 && designFlow > 0) {
          if (lv >= effStart + 0.20) units = availUnits
          else if (lv >= effStart) units = Math.max(1, Math.ceil(availUnits * 0.65))
          else if (lv >= p.stopLevel && t.relHour > 0 && prevRunning) units = Math.max(1, Math.floor(availUnits * 0.40))
        }
        const running = units > 0
        const flow = running ? round(Math.min(designFlow, units * unitFlow), 1) : 0
        if (t.relHour >= 0) {
          if (lv > inPeak) { inPeak = lv; inPeakTime = t.short }
          if (running !== prevRunning) {
            switchEvents.push({
              source: 'forecast',
              relHour: t.relHour,
              short: t.short,
              type: running ? 'start' : 'stop',
              label: running ? `方案开机(${t.short.slice(6)})` : `方案停机(${t.short.slice(6)})`,
              level: lv,
              units,
              flow,
            })
          }
          if (running) {
            runHrs += 1; totalVol += flow * 0.36; peakUnits = Math.max(peakUnits, units); maxQ = Math.max(maxQ, flow)
          }
        }
        prevRunning = running
        const hasObs = t.relHour <= obsHorizon
        const obsLevel = innerObj.series[t.idx].observed != null ? innerObj.series[t.idx].observed : (hasObs ? lv : null)
        let obsUnits = null
        let obsRunning = null
        let obsFlow = null
        let obsState = ''
        if (hasObs && obsLevel != null) {
          obsUnits = 0
          if (p.enabled !== false && availUnits > 0 && designFlow > 0) {
            if (obsLevel >= effStart + 0.22) obsUnits = availUnits
            else if (obsLevel >= effStart + 0.02) obsUnits = Math.max(1, Math.ceil(availUnits * 0.65))
            else if (obsLevel >= p.stopLevel && prevObsRunning) obsUnits = Math.max(1, Math.floor(availUnits * 0.40))
          }
          obsRunning = obsUnits > 0
          obsFlow = obsRunning ? round(Math.min(designFlow, obsUnits * unitFlow * 0.96), 1) : 0
          obsState = obsRunning ? `实测运行 ${obsUnits}/${availUnits}台` : '实测停机'
          if (prevObsRunning !== null && obsRunning !== prevObsRunning) {
            obsSwitchEvents.push({
              source: 'observed',
              relHour: t.relHour,
              short: t.short,
              type: obsRunning ? 'start' : 'stop',
              label: obsRunning ? `实测开机(${t.short.slice(6)})` : `实测停机(${t.short.slice(6)})`,
              level: obsLevel,
              units: obsUnits,
              flow: obsFlow,
            })
          }
          prevObsRunning = obsRunning
        }
        return { time: t.time, short: t.short, relHour: t.relHour, level: lv, obsLevel, outerLevel: outerLv, units, flow, obsUnits, obsRunning, obsState, obsFlow }
      })
      return {
        ...p,
        datum: '1985国家高程基准',
        effStart,
        inPeak: Number.isFinite(inPeak) ? inPeak : innerObj.peak,
        inPeakTime: inPeakTime || innerObj.peakTime || '',
        series,
        switchEvents,
        obsSwitchEvents,
        runHrs,
        peakUnits,
        maxFlow: round(maxQ, 1),
        totalVol: round(totalVol, 0),
        forebayOk: true,
      }
    })

    // 堤防风险分段：统一读取 EngineeringArchive 堤段真源（与一图总览 1:1 对齐，仅在未加载档案时回退默认 5 段）
    const fallbackLeveeDefs = [
      {
        key: 'lv-1',
        name: '姚江上游—余姚城区堤段（K0+000—K12+600）',
        stationKey: 'st-yy',
        stationCode: '70304400',
        sectionKeys: ['sec-yj-01', 'sec-yj-02', 'sec-yj-03', 'sec-yj-04'],
        dangerTag: '右岸菁江渡偏低',
        levelGrade: '50年一遇防御标准',
        lengthKm: 12.6,
      },
      {
        key: 'lv-2',
        name: '蜀山枢纽上下游堤段（K12+600—K19+400）',
        stationKey: 'st-ss',
        stationCode: '70304700',
        sectionKeys: ['sec-yj-05', 'sec-yj-06'],
        dangerTag: '干流枢纽段',
        levelGrade: '50年一遇防御标准',
        lengthKm: 6.8,
      },
      {
        key: 'lv-3',
        name: '丈亭镇沿江低洼堤段（K19+400—K27+600）',
        stationKey: 'st-zt',
        stationCode: '70311600',
        sectionKeys: ['sec-yj-07', 'sec-yj-08'],
        dangerTag: '重点低洼堤段',
        levelGrade: '50年一遇防御标准',
        lengthKm: 8.2,
      },
      {
        key: 'lv-4',
        name: '河姆渡—姚江大闸上游堤段（K27+600—K38+200）',
        stationKey: 'st-yjz',
        stationCode: '70305000',
        sectionKeys: ['sec-yj-08', 'sec-yj-09', 'sec-yj-10'],
        dangerTag: '左岸河姆渡偏低',
        levelGrade: '50年一遇防御标准',
        lengthKm: 10.6,
      },
      {
        key: 'lv-5',
        name: '姚江下游—北渡/慈江堤段（CJ-K2+000—CJ-K14+300）',
        stationKey: 'st-bd',
        stationCode: '70300800',
        sectionKeys: ['sec-yj-11', 'sec-yj-12', 'sec-yj-13'],
        dangerTag: '下游感潮汇口堤防',
        levelGrade: '20年一遇防御标准',
        lengthKm: 12.3,
      },
    ]
    const leveeDefs = (() => {
      const arcApi = global.EngineeringArchive
      if (!arcApi || typeof arcApi.loadActive !== 'function' || typeof arcApi.segmentsOf !== 'function') {
        return fallbackLeveeDefs
      }
      const orderRank = { 'lv-1': 1, 'lv-2': 2, 'lv-3': 3, 'lv-4': 4, 'lv-5': 5 }
      const arcLevees = arcApi.loadActive().filter((x) => x && x.type === 'levee')
      const out = []
      arcLevees.forEach((arc) => {
        const segs = arcApi.segmentsOf(arc) || []
        segs.forEach((s, si) => {
          const segKey = s.key || `lv-${arc.id}-${si + 1}`
          const repCode = String(s.repStationCode || '')
          const matchedSt = (repCode && riverStations.find((r) => String(r.stationCode || r.code || '') === repCode))
            || (Array.isArray(s.sectionKeys) && riverStations.find((r) => s.sectionKeys.includes(r.sectionKey)))
            || riverStations[0]
          const stakeText = (s.startStake || s.endStake) ? `${s.startStake || '—'}—${s.endStake || '—'}` : ''
          const baseName = s.segment || arc.name
          out.push({
            key: segKey,
            archiveId: String(arc.id || ''),
            parentName: arc.name || '',
            name: stakeText ? `${baseName}（${stakeText}）` : baseName,
            stationKey: matchedSt ? matchedSt.key : 'st-yy',
            stationCode: repCode || (matchedSt ? String(matchedSt.stationCode || '') : ''),
            sectionKeys: Array.isArray(s.sectionKeys) ? s.sectionKeys.slice() : [],
            dangerTag: s.dangerTag || arc.leveeType || '河堤',
            levelGrade: `${arc.planningStandard || '50年一遇'}防御标准`,
            lengthKm: s.lengthKm != null && Number.isFinite(Number(s.lengthKm)) ? Number(s.lengthKm) : Number(arc.length || 0),
            _rank: orderRank[segKey] || (10 + si),
          })
        })
      })
      if (!out.length) return fallbackLeveeDefs
      out.sort((a, b) => a._rank - b._rank)
      return out
    })()
    const leveeSegments = leveeDefs.map((lv) => {
      const st = riverStations.find((s) => s.key === lv.stationKey || (lv.stationCode && String(s.stationCode || '') === String(lv.stationCode))) || riverStations[0]
      const secs = lv.sectionKeys.map((sk) => spatialSections.find((s) => s.key === sk)).filter(Boolean)
      const crestLeft = secs.length ? Math.min(...secs.map((s) => Number(s.leftCrest || 99))) : st.crestLeft
      const crestRight = secs.length ? Math.min(...secs.map((s) => Number(s.rightCrest || 99))) : st.crestRight
      const minCrest = Math.min(crestLeft, crestRight)
      const bank = crestLeft < crestRight ? '左岸偏低' : crestRight < crestLeft ? '右岸偏低' : '双岸齐平'
      const warn = st.warn
      const ensure = st.ensure
      const freeboard = round(minCrest - st.maxLevel, 2)
      const peakRisk = classifyLeveeRisk(st.maxLevel, warn, ensure, minCrest)
      const secChecks = secs.map((s) => {
        const sLeft = Number(s.leftCrest || crestLeft)
        const sRight = Number(s.rightCrest || crestRight)
        const sMin = Math.min(sLeft, sRight)
        const sWarn = s.water && s.water.warn != null ? Number(s.water.warn) : warn
        const sEnsure = s.water && s.water.ensure != null ? Number(s.water.ensure) : ensure
        const relSt = riverStations.find((r) => r.sectionKey === s.key || r.name === s.station || r.name === s.station + '站') || st
        const curMax = relSt ? relSt.maxLevel : st.maxLevel
        return {
          key: s.key,
          code: s.code,
          name: s.name,
          stationKey: relSt ? relSt.key : lv.stationKey,
          curMax,
          leftCrest: sLeft,
          rightCrest: sRight,
          minCrest: sMin,
          warn: sWarn,
          ensure: sEnsure,
          freeboard: round(sMin - curMax, 2),
          riskMeta: classifyLeveeRisk(curMax, sWarn, sEnsure, sMin),
        }
      })
      return {
        ...lv,
        datum: '1985国家高程基准',
        bank,
        crestLeft,
        crestRight,
        minCrest,
        warn,
        ensure,
        designLevel: ensure,
        maxLevel: st.maxLevel,
        maxTime: st.maxTime,
        freeboard,
        risk: peakRisk.label,
        riskRule: peakRisk.ruleText,
        riskColor: peakRisk.color,
        riskTagColor: peakRisk.tagColor,
        riskMeta: peakRisk,
        stationName: st.name,
        overWarnHrs: st.overWarnHrs,
        overEnsureHrs: st.overEnsureHrs,
        secChecks,
      }
    })

    // 3 条主要干支流纵剖面（对齐大屏态势总览，1985 国家高程基准 & 与实时断面过程单源联动）
    const secMap = {}
    spatialSections.forEach((s) => { secMap[s.key] = s })
    function sectionBed(sKey, fallbackBed) {
      const s = secMap[sKey]
      if (s && s.bed != null) return Number(s.bed)
      return fallbackBed
    }
    function branchSection(chainage, km, sKey, stKey, fallback) {
      const s = sKey ? secMap[sKey] : null
      const st = stKey ? riverStations.find((r) => r.key === stKey) : null
      const wlKey = fallback.wlKey || (st ? st.wlKey : '')
      return {
        chainage,
        km,
        sectionKey: sKey || '',
        sectionCode: s ? s.code : '',
        stationKey: st ? st.key : '',
        wlKey,
        queryKey: fallback.queryKey || wlKey || (st ? st.key : ''),
        stationCode: fallback.stationCode || (st ? st.stationCode : ''),
        // 以水位站名称展示，避免空间断面台账局部改名（如通用断面）覆盖站点名
        name: fallback.name || (st ? st.name.replace(/站$/, '') : '') || (s ? s.name : ''),
        bed: sectionBed(sKey, fallback.bed),
        crestL: s && s.leftCrest != null ? Number(s.leftCrest) : fallback.crestL,
        crestR: s && s.rightCrest != null ? Number(s.rightCrest) : fallback.crestR,
        warn: s && s.water && s.water.warn != null ? Number(s.water.warn) : (st ? st.warn : fallback.warn),
        ensure: s && s.water && s.water.ensure != null ? Number(s.water.ensure) : (st ? st.ensure : fallback.ensure),
        offset: fallback.offset || 0,
      }
    }
    const profileBranches = {
      yaojiang: {
        key: 'yaojiang',
        name: '姚江干流（永思桥 — 宁波三江口）',
        sections: [
          branchSection('K00+000', 0.0,  'sec-yj-01', 'st-yy',  { name: '永思桥', wlKey: 'wl-ysq', queryKey: 'wl-ysq', stationCode: '7030BG08', bed: 1.56, crestL: 4.11, crestR: 4.11, warn: 2.70, ensure: 3.20, offset: 0.12 }),
          branchSection('K06+800', 6.8,  'sec-yj-02', 'st-yy',  { name: '菁江渡', wlKey: 'wl-jjd', queryKey: 'wl-jjd', stationCode: '7031BG76', bed: 0.96, crestL: 4.13, crestR: 3.96, warn: 2.10, ensure: 2.60, offset: 0.04 }),
          branchSection('K14+500', 14.5, 'sec-yj-03', 'st-yy',  { name: '开丰桥', wlKey: 'wl-kfq', queryKey: 'wl-kfq', stationCode: '70304100', bed: 0.96, crestL: 4.13, crestR: 4.13, warn: 2.10, ensure: 2.60, offset: 0.02 }),
          branchSection('K21+200', 21.2, 'sec-yj-04', 'st-yy',  { name: '余姚',   wlKey: 'wl-yy',  queryKey: 'st-yy',  stationCode: '70304400', bed: 0.96, crestL: 4.13, crestR: 4.13, warn: 2.10, ensure: 2.60, offset: 0.00 }),
          branchSection('K25+600', 25.6, 'sec-yj-05', 'st-ss',  { name: '蜀山闸上', wlKey: 'wl-ss', queryKey: 'st-ss', stationCode: '70304700', bed: 0.96, crestL: 4.13, crestR: 4.13, warn: 2.10, ensure: 2.60, offset: 0.00 }),
          branchSection('K26+100', 26.1, 'sec-yj-06', 'st-ss',  { name: '蜀山闸下', wlKey: 'wl-ssx', queryKey: 'wl-ssx', stationCode: '70304701', bed: 0.86, crestL: 4.13, crestR: 4.13, warn: 2.00, ensure: 2.50, offset: -0.06 }),
          branchSection('K31+400', 31.4, 'sec-yj-07', 'st-zt',  { name: '丈亭',   wlKey: 'wl-zt',  queryKey: 'st-zt',  stationCode: '70311600', bed: 0.86, crestL: 3.73, crestR: 3.73, warn: 2.00, ensure: 2.50, offset: 0.00 }),
          branchSection('K34+800', 34.8, 'sec-yj-08', 'st-zt',  { name: '河姆渡', wlKey: 'wl-hmd', queryKey: 'st-zt',  stationCode: '7031BG92', bed: 0.82, crestL: 3.69, crestR: 3.78, warn: 2.00, ensure: 2.55, offset: -0.04 }),
          branchSection('K38+200', 38.2, 'sec-yj-10', 'st-yjz', { name: '姚江大闸', wlKey: 'wl-yjz', queryKey: 'st-yjz', stationCode: '70305000', bed: 0.86, crestL: 3.73, crestR: 3.87, warn: 2.00, ensure: 2.60, offset: 0.00 }),
          branchSection('K42+600', 42.6, 'sec-yj-11', 'st-bd',  { name: '宁波三江口', wlKey: 'wl-nb', queryKey: 'wl-nb', stationCode: '70301200', bed: 1.36, crestL: 4.13, crestR: 4.13, warn: 2.50, ensure: 3.00, offset: 0.05 }),
        ],
      },
      houqing: {
        key: 'houqing',
        name: '北排水路（侯青江泵闸 — 姚江汇入口）',
        sections: [
          branchSection('HQ+0.0', 0.0, '', 'st-yy', { name: '侯青江泵闸', bed: 1.10, crestL: 3.95, crestR: 3.90, warn: 2.10, ensure: 2.60, offset: -0.10 }),
          branchSection('HQ+1.6', 1.6, 'sec-yj-04', 'st-yy', { name: '城区控制段', bed: 0.96, crestL: 4.13, crestR: 4.13, warn: 2.10, ensure: 2.60, offset: -0.04 }),
          branchSection('HQ+3.2', 3.2, '', 'st-xhhy', { name: '西横河交汇口', bed: 0.92, crestL: 3.95, crestR: 3.88, warn: 2.20, ensure: 2.75, offset: -0.06 }),
          branchSection('HQ+4.8', 4.8, 'sec-yj-04', 'st-yy', { name: '姚江汇入口', bed: 0.86, crestL: 4.13, crestR: 4.13, warn: 2.10, ensure: 2.60, offset: 0.00 }),
        ],
      },
      xihenghe: {
        key: 'xihenghe',
        name: '西横河支流（西横河堰上 — 侯青江汇入口）',
        sections: [
          branchSection('XH+0.0', 0.0, '', 'st-xhhy', { name: '西横河堰上', bed: 0.95, crestL: 3.95, crestR: 3.90, warn: 2.65, ensure: 3.15, offset: 0.00 }),
          branchSection('XH+1.2', 1.2, '', 'st-xhhy', { name: '西横河中段', bed: 0.88, crestL: 3.86, crestR: 3.82, warn: 2.65, ensure: 3.15, offset: -0.04 }),
          branchSection('XH+2.4', 2.4, '', 'st-yy',   { name: '城西低洼片', bed: 0.82, crestL: 3.78, crestR: 3.74, warn: 2.10, ensure: 2.60, offset: 0.05 }),
          branchSection('XH+3.6', 3.6, '', 'st-yy',   { name: '侯青江汇入口', bed: 0.78, crestL: 3.95, crestR: 3.90, warn: 2.10, ensure: 2.60, offset: -0.02 }),
        ],
      },
    }
    const profileSections = profileBranches.yaojiang.sections

    // 水库下泄演进至余姚站（含 4h 河道演进时滞）vs 下游区间来水错峰序列
    const staggerSeries = times.filter((t) => t.relHour >= 0 && t.relHour <= 48).map((t) => {
      const h = t.relHour
      const localInflow = round(42 + 295 * rainScale * Math.exp(-Math.pow((h - (17 + rainShift)) / 7.5, 2)), 1)
      const routedIdx = Math.max(0, t.idx - 4) // 4h 河道演进传播时滞
      const resSumOut = round(reservoirs.reduce((s, r) => s + r.series[routedIdx].outflow, 0) * 0.78, 1)
      return { time: t.time, short: t.short, relHour: h, localInflow, routedReservoir: resSumOut, total: round(localInflow + resSumOut, 1) }
    })

    // 方案制作保存的有效面雨量已含雨强修正，优先使用方案快照，避免合并任务后借用别的方案。
    const snapshot = run.cityRainSnapshot
    const baseRainMm = task.cityRainMm ?? task.rainTotalMm ?? round(128.4 * taskRainScale, 1)
    const legacyExpert = task.rainDataSource && task.cityRainMm != null && run.track === 'expert' &&
      Number(task.rainScale) === Number(run.rainScaleDelta)
    // 滚动任务已保存本期累计值，自动方案的倍率是相对基准场次的系数。
    const rollingBase = run.track === 'auto' && run.calcKind === 'forward-base' && task.rainTotalMm != null
    const scale = legacyExpert || rollingBase ? 1 : Number(run.rainScaleDelta ?? 1)
    const cityRainTarget = round(snapshot?.totalMm ?? Number(baseRainMm) * scale, 1)
    const hourly = snapshot?.hourly
    const useHourly = Array.isArray(hourly) && hourly.length === leadHours &&
      hourly.every(v => Number.isFinite(v) && v >= 0) && hourly.some(v => v > 0)
    const cityShift = snapshot?.shiftHours ?? (legacyExpert ? Number(task.rainShift || 0) : rainShift)
    const rawCityWeights = times.map(t => {
      const h = t.relHour
      if (h < 0) return round(Math.max(0, 3.6 * Math.exp(-Math.pow((h + 6) / 5.2, 2))), 2)
      if (h === 0) return 0
      if (useHourly) return hourly[h - 1]
      return 24 * Math.exp(-Math.pow((h - (18.5 + cityShift)) / 7.6, 2)) + 7.5 * Math.exp(-Math.pow((h - (36.5 + cityShift)) / 9.2, 2))
    })
    const fcWeightSum = rawCityWeights.slice(preHours + 1).reduce((sum, value) => sum + value, 0)
    // 累计值取整后差分，逐时柱值与方案总量严格一致。起报点仅标示分界。
    let accumulated = 0, cityCum = 0
    const cityRainSeries = times.map((t, i) => {
      let rain = round(rawCityWeights[i], 1)
      if (t.relHour > 0 && fcWeightSum > 0) {
        accumulated += rawCityWeights[i]
        const next = round(cityRainTarget * accumulated / fcWeightSum, 2)
        rain = round(next - cityCum, 2)
        cityCum = next
      }
      return { time: t.time, short: t.short, relHour: t.relHour, rain, cumRain: cityCum }
    })

    const yy = riverStations.find(st => st.key === 'st-yy') || riverStations[0]
    const smh = reservoirs.find(r => r.spec.key === 'smh') || reservoirs[0]
    const minLevee = leveeSegments.reduce((a, b) => (a.freeboard < b.freeboard ? a : b))
    return {
      scope: effScope,
      targetReservoirKey: targetResKey,
      times,
      obsHorizon,
      obsMode,
      obsCutoffTime,
      cityRainTotal: cityRainTarget,
      cityRainSeries,
      reservoirs,
      riverStations,
      focusStations,
      allWaterLevelStations,
      tideStations,
      gateResults,
      pumpResults,
      leveeSegments,
      profileBranches,
      profileSections,
      staggerSeries,
      summary: {
        yuyaoPeak: yy.maxLevel,
        yuyaoPeakTime: yy.maxTime,
        yuyaoOverWarn: round(Math.max(0, yy.maxLevel - yy.warn), 2),
        yuyaoOverWarnHrs: yy.overWarnHrs,
        smhPeak: smh.stats.maxLevel,
        smhPeakReduction: smh.stats.peakReduction,
        minFreeboard: minLevee.freeboard,
        minFreeboardLevee: minLevee.name,
        overLimitResCount: reservoirs.filter((r) => r.stats.riskStatus !== '正常').length,
        gateOpsCount: isOpt ? 18 : 4,
        totalDrainVol: round(gateResults.reduce((s, g) => s + g.totalVol, 0) + pumpResults.reduce((s, p) => s + p.totalVol, 0), 0),
        nse: isOpt ? 0.92 : 0.91,
        massBalanceErr: 0.62,
        engineVersion: isReservoirOnlyScope(effScope) ? 'HydroRes-v3.2' : 'Coupled-1D-v3.2',
        engineDigest: 'sha256:9d4f2c8e...b812',
      },
    }
  }

  function formatTaskName(eventName, leadHours, rainMm, t0OrMode, maybeT0) {
    const mm = Number.isFinite(Number(rainMm)) ? `${Number(rainMm).toFixed(1)}mm` : '直接入流'
    const rawT0 = maybeT0 !== undefined ? maybeT0 : t0OrMode
    const dt = String(rawT0 || '').slice(5, 16).replace('/', '-')
    return `${eventName || '洪水'}/${leadHours || 72}h/${mm}/${dt || '08-10 18:00'}`
  }

  // 比选演练只使用模拟边界，不进入自动滚动预报。
  const simulationId = 'SIM-JOINT-20260811-0600'
  function jointExercise(template) {
    const specs = getReservoirSpecs()
    const t0 = '2026-08-11 06:00'
    const volumes = [148, 132, 121, 117]
    const task = {
      ...clone(template), id: simulationId, simulated: true, focusPinned: false,
      name: '【模拟】四库联合调度 · 72 h（08/11 06:00）', t0, createdAt: '2026-08-11 06:01',
      hotStartMode: 'manual', hotStartLabel: '模拟起算水情（06:00）',
      rainBoundary: '余姚市',
      rainSource: '模拟台风降雨', cityRainMm: 128.4, waterLevels: waterLevelInputs(template.waterLevels),
      basinRainfalls: specs.map((r, i) => ({
        key: r.key, name: r.name, basinRainMm: volumes[i], rainCoef: 1,
      })),
      tides: DEFAULT_TIDES.map((x) => ({ ...x, source: '模拟', dataSource: '模拟' })),
      presetName: '模拟联合调度预案', presetId: '', runs: [],
    }
    function scheme(index, name, calcKind, flows, opening, holes, early) {
      const reservoirPlans = specs.map((r, i) => ({
        key: r.key, projectName: r.name, projectId: r.archiveId, curLevel: r.startLevel,
        mode: 'flow', modeLabel: '流量控制', sourceSchemeName: name,
        params: { controlFlow: flows[i], afterFloodLevel: r.floodLimit, maxProtectLevel: r.floodHigh },
        summary: '控泄 ' + flows[i] + ' m³/s，洪后目标 ' + r.floodLimit + ' m，保坝水位 ' + r.floodHigh + ' m',
      }))
      const gateConfigs = DEFAULT_GATES.map((g) => ({
        key: g.key, name: g.name, enabled: g.enabled !== false, curLevel: g.curLevel,
        opening: g.key === 'g-tjl' ? opening : g.opening,
        holes: g.key === 'g-tjl' ? holes : g.availHoles,
      }))
      const pumpConfigs = DEFAULT_PUMPS.map((p) => ({
        key: p.key, name: p.name, enabled: p.enabled !== false, designFlow: p.designFlow,
        curLevel: p.curLevel, baselineStart: p.startLevel,
        startLevel: round(p.startLevel - (p.key === 'p-lah' ? early : 0), 2),
      }))
      return {
        ...clone(template.runs[0]), id: simulationId + '-' + index, name, calcKind, scope: 'coupled',
        track: index === 0 ? 'manual' : 'expert', reviewed: false, recommended: false,
        completedAt: ['2026-08-11 06:03', '2026-08-11 06:06', '2026-08-11 06:09'][index],
        sourceRunId: index ? simulationId + '-' + (index - 1) : '',
        preReleaseFlow: flows[0], pumpEarlyOffset: early, reservoirPlans, gateConfigs, pumpConfigs,
        ruleChanges: [
          { target: '四库控泄流量', edited: flows.join(' / ') + ' m³/s' },
          { target: '陶家路闸', edited: opening + ' m，' + holes + ' 孔' },
          { target: '乐安湖泵站', edited: '开机水位下调 ' + early + ' m' },
        ],
      }
    }
    const base = scheme(0, formatRunName('coupled', '', t0, 1), 'forward-base', [30, 18, 12, 10], 1.2, 5, 0)
    const reverse = scheme(1, formatRunName('coupled', '', t0, 2), 'reverse-opt', [88, 42, 32, 24], 1.9, 7, 0.25)
    reverse.reverseTargets = [{ key: 'st-yy', name: '余姚站', targetMax: 2.60 }]
    const landing = scheme(2, formatRunName('coupled', '', t0, 3), 'forward-landing', [70, 35, 25, 20], 1.6, 6, 0.15)
    task.runs = [base, reverse, landing]
    task.reservoirPlans = clone(base.reservoirPlans)
    task.gateConfigs = clone(base.gateConfigs)
    task.pumpConfigs = clone(base.pumpConfigs)
    return task
  }

  // 调度时段统一、预见期 72 小时库河联合调度示范方案
  const unified72CoupledId = 'T-20260811-0800-UNIFIED'
  function buildUnified72CoupledTask(template) {
    const specs = getReservoirSpecs()
    const t0 = '2026-08-11 08:00'
    const rainTotalMm = 136.0
    const rainCoefs = [1.12, 1.05, 1.08, 1.15]
    const unifiedControls = [
      { mode: 'flow', modeLabel: '流量控制', controlFlow: 55, allowedMaxFlow: 80 },
      { mode: 'level', modeLabel: '水位控制', controlLevel: 43.20, allowedMaxFlow: 80 },
      { mode: 'level', modeLabel: '水位控制', controlLevel: 46.40, allowedMaxFlow: 95 },
      { mode: 'level', modeLabel: '水位控制', controlLevel: 61.50, allowedMaxFlow: 80 },
    ]
    const reservoirPlans = specs.map((r, i) => {
      const cfg = unifiedControls[i] || { mode: 'level', modeLabel: '水位控制', controlLevel: r.floodHigh, allowedMaxFlow: r.safeDischarge }
      return {
        key: r.key,
        projectName: r.name,
        projectId: r.archiveId,
        curLevel: r.startLevel,
        mode: cfg.mode,
        modeLabel: cfg.modeLabel,
        sourceSchemeName: '全时段统一 · 72h库河联合调度',
        params: cfg.mode === 'flow'
          ? { controlFlow: cfg.controlFlow, afterFloodLevel: r.floodLimit, maxProtectLevel: r.floodHigh }
          : { controlLevel: cfg.controlLevel, allowedMaxFlow: cfg.allowedMaxFlow, afterFloodLevel: r.floodLimit, maxProtectLevel: r.floodHigh },
        summary: cfg.mode === 'flow'
          ? `全时段控泄 ${cfg.controlFlow} m³/s，保坝水位 ${r.floodHigh} m`
          : `全时段控制水位 ${cfg.controlLevel.toFixed(2)} m，限泄 ≤ ${cfg.allowedMaxFlow} m³/s`,
      }
    })
    const basinRainfalls = specs.map((r, i) => ({
      key: r.key,
      name: r.name,
      rainCoef: rainCoefs[i] || 1.08,
      basinRainMm: round(rainTotalMm * (rainCoefs[i] || 1.08), 1),
    }))
    const gateConfigs = DEFAULT_GATES.map((g) => ({
      key: g.key,
      name: g.name,
      enabled: g.enabled !== false,
      curLevel: g.curLevel,
      opening: g.opening,
      holes: g.availHoles,
    }))
    const pumpConfigs = DEFAULT_PUMPS.map((p) => ({
      key: p.key,
      name: p.name,
      enabled: p.enabled !== false,
      designFlow: p.designFlow,
      curLevel: p.curLevel,
      baselineStart: p.startLevel,
      startLevel: round(Math.max(1.2, p.startLevel - 0.15), 2),
    }))
    const run = {
      id: 'UNI-0800-01',
      name: formatRunName('coupled', '', t0, 1),
      scope: 'coupled',
      track: 'manual',
      calcKind: 'forward-manual',
      status: 'success',
      queue: 'P1',
      elapsedSec: 39,
      isStale: false,
      pinned: true,
      inPool: true,
      reviewed: true,
      recommended: false,
      sourceRunId: '',
      completedAt: '2026-08-11 08:03',
      preReleaseFlow: 55,
      pumpEarlyOffset: 0.15,
      rainScaleDelta: 1.0,
      rainShiftDelta: 0,
      surgeDelta: 0,
      linkedOrderId: '',
      degraded: false,
      failReason: '',
      reservoirPlans,
      gateConfigs,
      pumpConfigs,
      ruleChanges: [
        {
          target: '调度时段（全时段统一）',
          broughtIn: '72h 全时段统一执行',
          edited: '不区分前期/洪水期/后期，四库按各自安全泄量与控运水位统一执行',
          confirmed: '四库均不超防洪高、不超下游安全泄量且正向削峰',
        },
      ],
    }
    return {
      ...clone(template),
      id: unified72CoupledId,
      simulated: false,
      name: formatTaskName('烟花', 72, rainTotalMm, '手动', t0),
      eventId: 'ty-5',
      eventName: '烟花',
      scope: 'coupled',
      capabilityLevel: 'L2',
      t0,
      leadHours: 72,
      stepHours: 1,
      seasonMode: '主汛期（台汛）',
      driverMode: 'RAINFALL',
      modelType: 'improved-xinanjiang',
      hotStartMode: 'sync',
      hotStartLabel: '实测水情同步（08:00 实况）',
      stageSplitEnabled: false,
      customStageSplit: false,
      stageT1: 14,
      stageT2: 42,
      rainBoundary: '余姚市',
      rainDataSource: '气象预报',
      rainSource: '气象预报 · 宁波气象（累计 136.0mm）',
      rainTotalMm,
      cityRainMm: rainTotalMm,
      basinRainfalls,
      rainScale: 1.06,
      rainShift: 0,
      surgeAdd: 0,
      soilPreset: 'humid',
      evapDaily: 2.4,
      districtMode: 'rainfall',
      districtUniformFactor: 1.0,
      districts: clone(DEFAULT_DISTRICTS),
      waterLevels: waterLevelInputs(template.waterLevels),
      tides: clone(DEFAULT_TIDES),
      reservoirPlans: clone(reservoirPlans),
      gateConfigs: clone(gateConfigs),
      pumpConfigs: clone(pumpConfigs),
      presetId: 'preset-typhoon-2',
      presetName: '全时段统一 · 72h 库河联合调度预案',
      focusPinned: true,
      createdAt: '2026-08-11 08:02',
      runs: [run],
    }
  }

  // 全量河道水位站（干流代表站 + 全部控制断面扩展站，统一去重与极值/历时口径）
  function getAllRiverStations(bundle) {
    if (!bundle) return []
    const repList = Array.isArray(bundle.riverStations) ? bundle.riverStations : []
    const allWl = Array.isArray(bundle.allWaterLevelStations) ? bundle.allWaterLevelStations : []
    const focusOrder = ['st-yy', 'st-zt', 'wl-zb', 'wl-dts', 'wl-lss']
    const byKey = new Map()
    const seenWl = new Set()

    repList.forEach((st) => {
      if (!st || !st.key) return
      byKey.set(st.key, st)
      if (st.wlKey) seenWl.add(st.wlKey)
    })

    allWl.forEach((w) => {
      if (!w || !w.key) return
      if (w.stationKey && byKey.has(w.stationKey)) return
      if (seenWl.has(w.key) || (w.wlKey && seenWl.has(w.wlKey))) return
      const series = Array.isArray(w.series) ? w.series : []
      const fcPts = series.filter((p) => Number(p.relHour) >= 0)
      const evalPts = fcPts.length ? fcPts : series
      let maxLevel = -Infinity
      let maxTime = ''
      let overWarnHrs = 0
      let overEnsureHrs = 0
      const warn = w.warn != null && Number.isFinite(Number(w.warn)) ? Number(w.warn) : null
      const ensure = w.ensure != null && Number.isFinite(Number(w.ensure)) ? Number(w.ensure) : null
      evalPts.forEach((p) => {
        const lv = Number(p.level)
        if (Number.isFinite(lv)) {
          if (lv > maxLevel) { maxLevel = lv; maxTime = p.short || p.time || '' }
          if (warn != null && lv >= warn) overWarnHrs += 1
          if (ensure != null && lv >= ensure) overEnsureHrs += 1
        }
      })
      if (!Number.isFinite(maxLevel)) maxLevel = Number(w.initLevel || 0)
      const status = (ensure != null && maxLevel >= ensure)
        ? '超保证'
        : (warn != null && maxLevel >= warn) ? '超警戒' : '正常'
      const rawName = String(w.name || w.key)
      const needStationSuffix = ['wl-zb', 'wl-dts', 'wl-lss'].includes(w.key) && !rawName.endsWith('站')
      byKey.set(w.key, {
        key: w.key,
        wlKey: w.wlKey || w.key,
        name: needStationSuffix ? `${rawName}站` : rawName,
        stationCode: w.code || String(w.key || '').toUpperCase(),
        sectionCode: w.sectionCode || '—',
        warn,
        ensure,
        crestLeft: null,
        crestRight: null,
        bed: -1.5,
        freeboard: null,
        initLevel: w.initLevel != null ? Number(w.initLevel) : (series[0] ? Number(series[0].level) : null),
        maxLevel: round(maxLevel, 2),
        maxTime,
        overWarnHrs,
        overEnsureHrs,
        status,
        series,
        isExtended: true,
      })
    })

    const rankOf = (st) => {
      const fi = focusOrder.indexOf(st.key)
      if (fi >= 0) return fi
      if (!st.isExtended) return 10
      if (st.warn != null || st.ensure != null) return 20
      return 30
    }
    return Array.from(byKey.values()).sort((a, b) => rankOf(a) - rankOf(b))
  }

  // 根据预设调度预案与降雨/潮位情景调用真实演算引擎，产出 4 维跨情景对比指标
  function presetHydraulicParams(presetId, presetName) {
    const id = String(presetId || '')
    const nm = String(presetName || '')
    if (id === 'preset-std' || /常规/.test(nm)) return { preReleaseFlow: 30, pumpEarlyOffset: 0 }
    if (id === 'preset-extreme' || /极限|特大/.test(nm)) return { preReleaseFlow: 95, pumpEarlyOffset: 0.30 }
    if (id === 'preset-typhoon-2' || /台风|预泄/.test(nm)) return { preReleaseFlow: 80, pumpEarlyOffset: 0.20 }
    return { preReleaseFlow: 65, pumpEarlyOffset: 0.15 }
  }

  function evaluateScenarioCell(baseTask, opts) {
    const o = opts || {}
    const scope = o.scope || (baseTask && baseTask.scope) || 'coupled'
    const presetCfg = presetHydraulicParams(o.presetId, o.presetName)
    const rainScale = Number(o.rainScale != null ? o.rainScale : 1.0)
    const rainShift = Number(o.rainShift || 0)
    const surgeDelta = Number(o.surgeDelta || 0)
    const baseRainMm = Number(o.baseRainMm != null ? o.baseRainMm : ((baseTask && baseTask.rainTotalMm) || 128.4))
    const simTask = {
      ...clone(baseTask || {}),
      scope,
      leadHours: Number(o.leadHours || (baseTask && baseTask.leadHours) || 72),
      rainTotalMm: round(baseRainMm * rainScale, 1),
      rainScale,
      rainShift,
      surgeAdd: surgeDelta,
      reservoirPlans: [],
      gateConfigs: [],
      pumpConfigs: [],
    }
    const simRun = {
      id: o.runId || 'SIM-CELL',
      name: o.presetName || '预演方案',
      scope,
      track: 'matrix',
      calcKind: 'forward-manual',
      status: 'success',
      preReleaseFlow: presetCfg.preReleaseFlow,
      pumpEarlyOffset: presetCfg.pumpEarlyOffset,
      rainScaleDelta: 1.0,
      rainShiftDelta: 0,
      surgeDelta: 0,
    }
    const b = buildSimulationBundle(simTask, simRun)
    const ov = safetyOverview(b)
    const yy = (b.riverStations || []).find((s) => s.key === 'st-yy') || (b.riverStations || [])[0]
    const zt = (b.riverStations || []).find((s) => s.key === 'st-zt')
    const smh = (b.reservoirs || []).find((r) => r.spec && r.spec.key === 'smh') || (b.reservoirs || [])[0]
    const resList = b.reservoirs || []
    const totalInPeak = resList.reduce((s, r) => s + Number(r.stats?.inflowPeak || 0), 0)
    const totalOutPeak = resList.reduce((s, r) => s + Number(r.stats?.outflowPeak || 0), 0)
    const jointPeakRed = totalInPeak > 0 ? round((totalInPeak - totalOutPeak) / totalInPeak * 100, 1) : 0
    const minFloodHighMargin = resList.length
      ? round(Math.min(...resList.map((r) => Number(r.stats?.marginToFloodHigh ?? 0))), 2)
      : 0
    const gates = b.gateResults || []
    const pumps = b.pumpResults || []
    const gatesOpen = gates.filter((g) => Number(g.drainHrs || 0) > 0 && g.enabled !== false).length
    const pumpsRun = pumps.filter((p) => Number(p.runHrs || 0) > 0 && p.enabled !== false).length
    const gateTotalVol = round(gates.reduce((s, g) => s + Number(g.totalVol || 0), 0), 1)
    const pumpTotalVol = round(pumps.reduce((s, p) => s + Number(p.totalVol || 0), 0), 1)
    const yuyaoPeak = yy ? Number(yy.maxLevel) : Number(b.summary?.yuyaoPeak || 0)
    const yuyaoStatus = yy ? (yy.maxLevel >= yy.ensure ? '超保证' : yy.maxLevel >= yy.warn ? '超警戒' : '正常') : '正常'
    const minFreeboard = Number(b.summary?.minFreeboard ?? 1.0)
    const highRiskLeveeKm = round(Number(ov.overTop?.km || 0) + Number(ov.guarToTop?.km || 0), 1)
    const risk = (yuyaoStatus === '超保证' || minFreeboard < 0.6 || ov.design > 0)
      ? 'danger'
      : (yuyaoStatus === '超警戒' || ov.flood > 0) ? 'warn' : 'safe'
    return {
      status: 'success',
      cached: Boolean(o.cached),
      risk,
      taskId: o.taskId || (baseTask && baseTask.id) || 'T-20260810-1800',
      runId: o.runId || 'AUTO-1800',
      yuyaoPeak: round(yuyaoPeak, 2),
      yuyaoStatus,
      zhangtingPeak: zt ? round(Number(zt.maxLevel), 2) : null,
      warnCount: ov.warn,
      guarCount: ov.guar,
      minFreeboard: round(minFreeboard, 2),
      highRiskLeveeKm,
      smhPeak: smh ? round(Number(smh.stats?.maxLevel || 0), 2) : null,
      resFloodCount: ov.flood,
      resDesignCount: ov.design,
      jointPeakRed,
      minFloodHighMargin,
      gatesOpen,
      gatesTotal: gates.length,
      gateTotalVol,
      pumpsRun,
      pumpsTotal: pumps.length,
      pumpTotalVol,
    }
  }

  // 与成果诊断概览共用统计范围（全量河道水位站），超保证站计入超警戒站，不累加两类站数。
  function safetyOverview(bundle) {
    const rivers = getAllRiverStations(bundle)
    const res = bundle.reservoirs || []
    const levees = bundle.leveeSegments || []
    function lengthByRisk(risk) {
      const list = levees.filter((x) => x.risk === risk)
      return { count: list.length, km: round(list.reduce((sum, x) => sum + Number(x.lengthKm || 0), 0), 1) }
    }
    return {
      flood: res.filter((x) => x.stats && x.stats.riskStatus !== '正常').length,
      design: res.filter((x) => x.stats?.riskStatus === '超设计').length,
      warn: rivers.filter((x) => (x.warn != null && x.maxLevel >= x.warn) || x.overWarnHrs > 0).length,
      guar: rivers.filter((x) => (x.ensure != null && x.maxLevel >= x.ensure) || x.overEnsureHrs > 0).length,
      riverTotal: rivers.length,
      overTop: lengthByRisk('重大风险'),
      guarToTop: lengthByRisk('较大风险'),
    }
  }

  function createSeedState() {
    const t1 = {
      id: 'T-20260810-1800',
      name: formatTaskName('烟花', 72, 128.4, '自动', '2026-08-10 18:00'),
      eventId: 'ty-5',
      eventName: '烟花',
      scope: 'coupled',
      capabilityLevel: 'L2',
      t0: '2026-08-10 18:00',
      leadHours: 72,
      stepHours: 1,
      seasonMode: '主汛期（台汛）',
      driverMode: 'RAINFALL',
      modelType: 'improved-xinanjiang',
      hotStartMode: 'sync',
      hotStartLabel: '实测水情同步（18:00 实况）',
      stageSplitEnabled: false,
      stageT1: 14,
      stageT2: 42,
      rainBoundary: '余姚市',
      rainDataSource: '气象预报',
      rainSource: '气象预报 · 宁波气象（累计 128.4mm）',
      rainTotalMm: 128.4,
      rainScale: 1.0,
      rainShift: 0,
      surgeAdd: 0.0,
      soilPreset: 'humid',
      evapDaily: 2.4,
      districtMode: 'rainfall',
      districtUniformFactor: 1.0,
      districts: clone(DEFAULT_DISTRICTS),
      waterLevels: clone(DEFAULT_WATER_LEVELS),
      tides: clone(DEFAULT_TIDES),
      presetId: 'preset-typhoon-2',
      presetName: '台风Ⅱ级 · 预泄控泄 + 候潮抢排联合预案',
      focusPinned: true,
      createdAt: '2026-08-10 18:02',
      runs: [
        {
          id: 'AUTO-1800', name: formatRunName('coupled', '', '2026-08-10 18:00', 1), scope: 'coupled', track: 'auto', calcKind: 'forward-base',
          status: 'success', queue: 'P1', elapsedSec: 42, isStale: false, pinned: true, inPool: true,
          reviewed: true, recommended: false, sourceRunId: '', preReleaseFlow: 30, pumpEarlyOffset: 0,
          rainScaleDelta: 1.0, rainShiftDelta: 0, surgeDelta: 0,
          linkedOrderId: '', degraded: false, failReason: '',
          ruleChanges: [{ target: '全流域', broughtIn: '常规汛限控泄+候潮自排', edited: '未修改', confirmed: '按自动默认预案执行' }],
        },
        {
          id: 'OPT-1800', name: formatRunName('coupled', '', '2026-08-10 18:00', 2), scope: 'coupled', track: 'expert', calcKind: 'reverse-opt',
          status: 'success', queue: 'P0', elapsedSec: 54, isStale: false, pinned: true, inPool: true,
          reviewed: true, recommended: false, sourceRunId: 'AUTO-1800', preReleaseFlow: 92, pumpEarlyOffset: 0.25,
          rainScaleDelta: 1.0, rainShiftDelta: 0, surgeDelta: 0,
          linkedOrderId: '', degraded: false, failReason: '',
          optTargets: { yuyaoMax: 2.90, weightPeak: 50, weightLevee: 30, weightSupply: 20 },
          ruleChanges: [{ target: '全流域优化器', broughtIn: '常规基线', edited: '反算寻优(余姚≤2.90m)', confirmed: '理论最优逐时曲线(闸门启闭18次)' }],
        },
        {
          id: 'V1-PRE80', name: formatRunName('coupled', '', '2026-08-10 18:00', 3), scope: 'coupled', track: 'expert', calcKind: 'forward-landing',
          status: 'success', queue: 'P0', elapsedSec: 46, isStale: false, pinned: true, inPool: true,
          reviewed: true, recommended: true, sourceRunId: 'OPT-1800', preReleaseFlow: 80, pumpEarlyOffset: 0.20,
          rainScaleDelta: 1.0, rainShiftDelta: 0, surgeDelta: 0,
          linkedOrderId: 'CMD-2026-01', degraded: false, failReason: '',
          ruleChanges: [
            { target: '四明湖水库（洪水前期）', broughtIn: '控泄 30 m³/s', edited: '预泄 80 m³/s（目标水位 14.80m）', confirmed: 'Z-Q 与变幅校验通过' },
            { target: '乐安湖泵站（5/6台可用）', broughtIn: '2.60m 开机', edited: '2.40m 提前开机（扣减4#检修）', confirmed: '前池保护水位合规' },
          ],
        },
        {
          id: 'V2-PUMP', name: formatRunName('coupled', '', '2026-08-10 18:00', 4), scope: 'coupled', track: 'expert', calcKind: 'forward-manual',
          status: 'success', queue: 'P2', elapsedSec: 44, isStale: false, pinned: true, inPool: true,
          reviewed: true, recommended: false, sourceRunId: 'AUTO-1800', preReleaseFlow: 45, pumpEarlyOffset: 0.20,
          rainScaleDelta: 1.0, rainShiftDelta: 0, surgeDelta: 0,
          linkedOrderId: '', degraded: false, failReason: '',
          ruleChanges: [{ target: '乐安湖/泗门泵站', broughtIn: '2.60m 开机', edited: '2.40m 提前开机', confirmed: '合规通过' }],
        },
        {
          id: 'RES-1800', name: formatRunName('reservoir', '', '2026-08-10 18:00', 5), scope: 'reservoir', track: 'manual', calcKind: 'forward-manual',
          status: 'success', queue: 'P1', elapsedSec: 28, isStale: false, pinned: true, inPool: true,
          reviewed: true, recommended: false, sourceRunId: 'AUTO-1800', preReleaseFlow: 60, pumpEarlyOffset: 0,
          rainScaleDelta: 1.0, rainShiftDelta: 0, surgeDelta: 0,
          linkedOrderId: '', degraded: false, failReason: '',
          ruleChanges: [{ target: '四大骨干水库', broughtIn: '常规控泄', edited: '四库联合错峰预泄 60 m³/s', confirmed: '合规通过' }],
        },
        {
          id: 'SMH-1800', name: formatRunName('reservoir', '', '2026-08-10 18:00', 6), scope: 'reservoir', selectedReservoirKeys: ['smh'], track: 'manual', calcKind: 'forward-manual',
          status: 'success', queue: 'P1', elapsedSec: 16, isStale: false, pinned: true, inPool: true,
          reviewed: true, recommended: false, sourceRunId: 'AUTO-1800', preReleaseFlow: 75, pumpEarlyOffset: 0,
          rainScaleDelta: 1.0, rainShiftDelta: 0, surgeDelta: 0,
          linkedOrderId: '', degraded: false, failReason: '',
          ruleChanges: [{ target: '四明湖水库', broughtIn: '控泄 30 m³/s', edited: '单库预泄 75 m³/s', confirmed: '单库调洪校核通过' }],
        },
        {
          id: 'DRAFT-03', name: formatRunName('coupled', '', '2026-08-10 18:00', 7), scope: 'coupled', track: 'expert', calcKind: 'forward-manual',
          status: 'draft', queue: 'P0', elapsedSec: 0, isStale: true, pinned: false, inPool: false,
          reviewed: false, recommended: false, sourceRunId: 'V1-PRE80', preReleaseFlow: 95, pumpEarlyOffset: 0.25,
          rainScaleDelta: 1.0, rainShiftDelta: 0, surgeDelta: 0,
          linkedOrderId: '', degraded: false, failReason: '',
          ruleChanges: [{ target: '四明湖水库（洪水前期）', broughtIn: '预泄 80 m³/s', edited: '预泄 95 m³/s（待重算）', confirmed: '待试算' }],
        },
      ],
    }

    const t2 = {
      id: 'T-20260810-1800-EXT',
      name: formatTaskName('烟花', 72, 154.1, '情景', '2026-08-10 18:00'),
      eventId: 'ty-5',
      eventName: '烟花',
      scope: 'coupled',
      capabilityLevel: 'L2',
      t0: '2026-08-10 18:00',
      leadHours: 72,
      stepHours: 1,
      seasonMode: '主汛期（台汛）',
      driverMode: 'RAINFALL',
      modelType: 'improved-xinanjiang',
      hotStartMode: 'sync',
      hotStartLabel: '实测水情同步（18:00 实况）',
      stageSplitEnabled: false,
      stageT1: 14,
      stageT2: 44,
      rainBoundary: '余姚市',
      rainDataSource: '气象预报',
      rainSource: '气象预报 · 宁波气象（累计 154.1mm）',
      rainTotalMm: 154.1,
      rainScale: 1.2,
      rainShift: 0,
      surgeAdd: 0.0,
      soilPreset: 'humid',
      evapDaily: 2.4,
      districtMode: 'rainfall',
      districtUniformFactor: 1.0,
      districts: clone(DEFAULT_DISTRICTS),
      waterLevels: clone(DEFAULT_WATER_LEVELS),
      tides: clone(DEFAULT_TIDES),
      presetId: 'preset-extreme',
      presetName: '特大暴雨 · 全库极限预泄 + 全泵强排预案',
      focusPinned: false,
      createdAt: '2026-08-10 18:18',
      runs: [
        {
          id: 'EXT-M1', name: formatRunName('coupled', '', '2026-08-10 18:00', 1), scope: 'coupled', track: 'matrix', calcKind: 'forward-base',
          status: 'success', queue: 'P2', elapsedSec: 49, isStale: false, pinned: true, inPool: true,
          reviewed: false, recommended: false, sourceRunId: 'AUTO-1800', preReleaseFlow: 30, pumpEarlyOffset: 0,
          rainScaleDelta: 1.0, rainShiftDelta: 0, surgeDelta: 0, linkedOrderId: '', degraded: false, failReason: '',
          ruleChanges: [],
        },
        {
          id: 'EXT-M2', name: formatRunName('coupled', '', '2026-08-10 18:00', 2), scope: 'coupled', track: 'matrix', calcKind: 'forward-manual',
          status: 'running', progress: 68, queue: 'P0', elapsedSec: 28, isStale: false, pinned: false, inPool: false,
          reviewed: false, recommended: false, sourceRunId: 'AUTO-1800', preReleaseFlow: 95, pumpEarlyOffset: 0.30,
          rainScaleDelta: 1.0, rainShiftDelta: 0, surgeDelta: 0, linkedOrderId: '', degraded: false, failReason: '',
          ruleChanges: [],
        },
      ],
    }

    const defaultPlainOutflows = [
      {
        key: 'smh', projectName: '四明湖水库', schemeId: 'of-1', schemeCode: 'OF-YY-001',
        schemeName: '四明湖水库 主汛期控泄出库过程', condition: '主汛期（汛限水位）',
        timeStart: '2026-08-10 12:00', timeEnd: '2026-08-13 12:00', stepHours: 1, scaleFactor: 1.0,
        peakFlow: 80.0, totalVolumeWan: 1512.0,
        points: [22, 30, 42, 55, 68, 80, 80, 74, 65, 55, 45, 36].map((f, idx) => ({ time: `2026-08-10 ${String(12 + idx).padStart(2, '0')}:00`, flow: f })),
      },
      {
        key: 'lh', projectName: '梁辉水库', schemeId: 'of-2', schemeCode: 'OF-YY-002',
        schemeName: '梁辉水库设计防洪下泄过程（P=1%）', condition: '主汛期（汛限水位）',
        timeStart: '2026-08-10 12:00', timeEnd: '2026-08-13 12:00', stepHours: 1, scaleFactor: 1.0,
        peakFlow: 62.0, totalVolumeWan: 1080.0,
        points: [10, 15, 22, 32, 42, 52, 60, 62, 56, 48, 38, 28].map((f, idx) => ({ time: `2026-08-10 ${String(12 + idx).padStart(2, '0')}:00`, flow: f })),
      },
      {
        key: 'lb', projectName: '陆埠水库', schemeId: 'of-3', schemeCode: 'OF-YY-003',
        schemeName: '陆埠水库主汛期下泄流量过程', condition: '主汛期（汛限水位）',
        timeStart: '2026-08-10 12:00', timeEnd: '2026-08-13 12:00', stepHours: 1, scaleFactor: 1.0,
        peakFlow: 45.0, totalVolumeWan: 785.0,
        points: [18, 22, 28, 35, 40, 45, 42, 35, 30, 26, 22, 18].map((f, idx) => ({ time: `2026-08-10 ${String(12 + idx).padStart(2, '0')}:00`, flow: f })),
      },
      {
        key: 'sxk', projectName: '双溪口水库', schemeId: 'of-5', schemeCode: 'OF-YY-005',
        schemeName: '双溪口水库主汛期计划下泄过程', condition: '主汛期（汛限水位）',
        timeStart: '2026-08-10 12:00', timeEnd: '2026-08-13 12:00', stepHours: 1, scaleFactor: 1.0,
        peakFlow: 24.0, totalVolumeWan: 392.0,
        points: [5, 8, 12, 16, 20, 24, 22, 18, 14, 10, 8, 6].map((f, idx) => ({ time: `2026-08-10 ${String(12 + idx).padStart(2, '0')}:00`, flow: f })),
      },
    ]

    const t3 = {
      id: 'T-20260810-1200',
      name: formatTaskName('烟花', 72, 118.0, '手动', '2026-08-10 12:00'),
      eventId: 'ty-5',
      eventName: '烟花',
      scope: 'coupled',
      capabilityLevel: 'L2',
      t0: '2026-08-10 12:00',
      leadHours: 72,
      stepHours: 1,
      seasonMode: '主汛期（台汛）',
      driverMode: 'RAINFALL',
      modelType: 'improved-xinanjiang',
      hotStartMode: 'sync',
      hotStartLabel: '实测水情同步（12:00 实况）',
      stageSplitEnabled: false,
      stageT1: 12,
      stageT2: 40,
      rainBoundary: '余姚市',
      rainDataSource: '气象预报',
      rainSource: '气象预报 · 宁波气象（累计 118.0mm）',
      rainTotalMm: 118.0,
      rainScale: 1.0,
      rainShift: 0,
      surgeAdd: 0,
      soilPreset: 'humid',
      evapDaily: 2.4,
      districtMode: 'rainfall',
      districtUniformFactor: 1.0,
      districts: clone(DEFAULT_DISTRICTS),
      waterLevels: clone(DEFAULT_WATER_LEVELS),
      tides: clone(DEFAULT_TIDES),
      reservoirOutflows: clone(defaultPlainOutflows),
      presetId: 'preset-std',
      presetName: '常规汛限控泄 + 标准候潮自排预案',
      focusPinned: false,
      createdAt: '2026-08-10 12:05',
      runs: [
        {
          id: 'RES-R1', name: formatRunName('reservoir', '', '2026-08-10 12:00', 1), scope: 'reservoir', track: 'manual', calcKind: 'forward-manual',
          status: 'success', queue: 'P2', elapsedSec: 31, isStale: false, pinned: true, inPool: true,
          reviewed: true, recommended: false, sourceRunId: '', preReleaseFlow: 55, pumpEarlyOffset: 0,
          rainScaleDelta: 1.0, rainShiftDelta: 0, surgeDelta: 0, linkedOrderId: '', degraded: false, failReason: '',
          ruleChanges: [],
        },
        {
          id: 'RES-R2', name: formatRunName('reservoir', '', '2026-08-10 12:00', 2), scope: 'reservoir', track: 'expert', calcKind: 'forward-manual',
          status: 'success', queue: 'P0', elapsedSec: 29, isStale: false, pinned: true, inPool: true,
          reviewed: true, recommended: false, sourceRunId: 'RES-R1', preReleaseFlow: 85, pumpEarlyOffset: 0,
          rainScaleDelta: 1.0, rainShiftDelta: 0, surgeDelta: 0, linkedOrderId: '', degraded: false, failReason: '',
          ruleChanges: [],
        },
        {
          id: 'PLN-P1', name: formatRunName('plain', '', '2026-08-10 12:00', 3), scope: 'plain', track: 'manual', calcKind: 'forward-manual',
          status: 'success', queue: 'P2', elapsedSec: 36, isStale: false, pinned: true, inPool: true,
          reviewed: true, recommended: false, sourceRunId: 'RES-R1', preReleaseFlow: 55, pumpEarlyOffset: 0.15,
          rainScaleDelta: 1.0, rainShiftDelta: 0, surgeDelta: 0, linkedOrderId: '', degraded: false, failReason: '',
          reservoirOutflows: clone(defaultPlainOutflows),
          ruleChanges: [],
        },
        {
          id: 'RES-R3-FAIL', name: formatRunName('reservoir', '', '2026-08-10 12:00', 4), scope: 'reservoir', track: 'expert', calcKind: 'forward-manual',
          status: 'failed', queue: 'P2', elapsedSec: 19, isStale: false, pinned: false, inPool: false,
          reviewed: false, recommended: false, sourceRunId: '', preReleaseFlow: 40, pumpEarlyOffset: 0,
          rainScaleDelta: 1.0, rainShiftDelta: 0, surgeDelta: 0, linkedOrderId: '', degraded: false,
          failReason: '河网水量平衡误差 2.8%（超过 2% 物理守恒熔断阈值），请排查入流或点击原调度技术重试',
          ruleChanges: [],
        },
      ],
    }

    const matrices = [
      {
        id: 'MTX-0810-01',
        name: '烟花台风多雨强预演对比',
        eventId: 'ty-5',
        eventName: '烟花',
        scope: 'coupled',
        rainDataSource: '气象预报',
        rainSource: '宁波气象',
        baseRainMm: 128.4,
        t0: '2026-08-10 18:00',
        leadHours: 72,
        tideSlices: ['常规天文潮', '大潮+风暴增水 (+0.5m)'],
        tideDeltas: [0, 0.5],
        rainScenarios: [
          { key: 'r1', label: '宁波气象 ×1.00 (128.4mm)', scale: 1.0, shift: 0 },
          { key: 'r2', label: '宁波气象 ×1.20 (154.1mm)', scale: 1.2, shift: 0 },
          { key: 'r3', label: '宁波气象 ×1.05 · 峰前移3h', scale: 1.05, shift: -3 },
        ],
        strategies: [
          { key: 's1', presetId: 'preset-std', label: '常规汛限控泄 + 标准候潮自排预案' },
          { key: 's2', presetId: 'preset-typhoon-2', label: '台风Ⅱ级 · 预泄控泄 + 候潮抢排联合预案' },
          { key: 's3', presetId: 'preset-extreme', label: '特大暴雨 · 全库极限预泄 + 全泵强排预案' },
        ],
        cells: {
          '0:s1:r1': evaluateScenarioCell(t1, { presetId: 'preset-std', rainScale: 1.0, surgeDelta: 0 }),
          '0:s1:r2': evaluateScenarioCell(t1, { presetId: 'preset-std', rainScale: 1.2, surgeDelta: 0 }),
          '0:s1:r3': { status: 'running', progress: 70, risk: 'running' },
          '0:s2:r1': evaluateScenarioCell(t1, { presetId: 'preset-typhoon-2', rainScale: 1.0, surgeDelta: 0 }),
          '0:s2:r2': evaluateScenarioCell(t1, { presetId: 'preset-typhoon-2', rainScale: 1.2, surgeDelta: 0 }),
          '0:s2:r3': { status: 'failed', reason: '算例计算超时，可原情景重试', risk: 'fail' },
          '0:s3:r1': evaluateScenarioCell(t1, { presetId: 'preset-extreme', rainScale: 1.0, surgeDelta: 0 }),
          '0:s3:r2': evaluateScenarioCell(t1, { presetId: 'preset-extreme', rainScale: 1.2, surgeDelta: 0 }),
          '0:s3:r3': evaluateScenarioCell(t1, { presetId: 'preset-extreme', rainScale: 1.05, rainShift: -3, surgeDelta: 0 }),
          '1:s1:r1': evaluateScenarioCell(t1, { presetId: 'preset-std', rainScale: 1.0, surgeDelta: 0.5 }),
          '1:s1:r2': evaluateScenarioCell(t1, { presetId: 'preset-std', rainScale: 1.2, surgeDelta: 0.5 }),
          '1:s1:r3': evaluateScenarioCell(t1, { presetId: 'preset-std', rainScale: 1.05, rainShift: -3, surgeDelta: 0.5 }),
          '1:s2:r1': evaluateScenarioCell(t1, { presetId: 'preset-typhoon-2', rainScale: 1.0, surgeDelta: 0.5 }),
          '1:s2:r2': evaluateScenarioCell(t1, { presetId: 'preset-typhoon-2', rainScale: 1.2, surgeDelta: 0.5 }),
          '1:s2:r3': evaluateScenarioCell(t1, { presetId: 'preset-typhoon-2', rainScale: 1.05, rainShift: -3, surgeDelta: 0.5 }),
          '1:s3:r1': evaluateScenarioCell(t1, { presetId: 'preset-extreme', rainScale: 1.0, surgeDelta: 0.5 }),
          '1:s3:r2': evaluateScenarioCell(t1, { presetId: 'preset-extreme', rainScale: 1.2, surgeDelta: 0.5 }),
          '1:s3:r3': evaluateScenarioCell(t1, { presetId: 'preset-extreme', rainScale: 1.05, rainShift: -3, surgeDelta: 0.5 }),
        },
      },
      {
        id: 'MTX-0805-02',
        name: '汛前设计暴雨预案预演（20年/50年一遇）',
        eventId: 'ty-4',
        eventName: '9号巴威',
        scope: 'coupled',
        rainDataSource: '人工填报',
        rainSource: '设计暴雨',
        baseRainMm: 120.0,
        t0: '2026-08-05 08:00',
        leadHours: 72,
        tideSlices: ['常规天文潮'],
        tideDeltas: [0],
        rainScenarios: [
          { key: 'r1', label: '20年一遇设计暴雨 ×1.00 (120.0mm)', scale: 1.0, shift: 0 },
          { key: 'r2', label: '50年一遇设计暴雨 ×1.20 (144.0mm)', scale: 1.2, shift: 0 },
        ],
        strategies: [
          { key: 's1', presetId: 'preset-std', label: '常规汛限控泄 + 标准候潮自排预案' },
          { key: 's2', presetId: 'preset-typhoon-2', label: '台风Ⅱ级 · 预泄控泄 + 候潮抢排联合预案' },
        ],
        cells: {
          '0:s1:r1': evaluateScenarioCell(t1, { presetId: 'preset-std', baseRainMm: 120.0, rainScale: 1.0, surgeDelta: 0 }),
          '0:s1:r2': evaluateScenarioCell(t1, { presetId: 'preset-std', baseRainMm: 120.0, rainScale: 1.2, surgeDelta: 0 }),
          '0:s2:r1': evaluateScenarioCell(t1, { presetId: 'preset-typhoon-2', baseRainMm: 120.0, rainScale: 1.0, surgeDelta: 0 }),
          '0:s2:r2': evaluateScenarioCell(t1, { presetId: 'preset-typhoon-2', baseRainMm: 120.0, rainScale: 1.2, surgeDelta: 0 }),
        },
      },
    ]

    const seedPushedPlans = [
      {
        taskId: 'T-20260810-1800',
        runId: 'V1-PRE80',
        taskName: t1.name,
        runName: (t1.runs.find((r) => r.id === 'V1-PRE80') || {}).name || '联合预报调度-20260810-003',
        eventId: t1.eventId || 'ty-5',
        eventName: t1.eventName || '烟花',
        scope: 'coupled',
        t0: t1.t0 || '2026-08-10 18:00',
        leadHours: t1.leadHours || 72,
        rainTotalMm: t1.rainTotalMm,
        pushType: 'consultation',
        pushedBy: '王立群',
        pushedAt: '2026-08-10 18:45',
        consultationId: 'mtg-preset-yanhua-1',
        consultationTitle: '烟花台风临前库河联合调度专题会商',
        consultationTime: '2026-08-10 18:20',
        consultationPlace: '市防指会商室',
        expertNames: ['周明远', '陈志强', '郑晓梅'],
        consensus: '同意采用预泄 80 m³/s 联合调度方案，四明湖、梁辉水库提前预泄腾库，平原骨干泵站提前预排，姚江大闸候潮抢排，力保余姚站洪峰不超警戒。',
      },
      {
        taskId: 'T-20260810-1200',
        runId: 'RES-R2',
        taskName: t3.name,
        runName: (t3.runs.find((r) => r.id === 'RES-R2') || {}).name || '水库群调度-20260810-002',
        eventId: t3.eventId || 'ty-5',
        eventName: t3.eventName || '烟花',
        scope: 'reservoir',
        t0: t3.t0 || '2026-08-10 12:00',
        leadHours: t3.leadHours || 72,
        rainTotalMm: t3.rainTotalMm,
        pushType: 'direct',
        pushedBy: '王立群',
        pushedAt: '2026-08-10 15:20',
        consultationId: '',
        consultationTitle: '',
        consultationTime: '',
        consultationPlace: '',
        expertNames: [],
        consensus: '',
      },
    ]

    return {
      schemaVersion: 5,
      jointExerciseVersion: 1,
      unified72CoupledVersion: 2,
      matrixV2Version: 2,
      pushedPlansVersion: 1,
      pushedPlans: seedPushedPlans,
      pushedPlan: clone(seedPushedPlans[0]),
      tasks: [buildUnified72CoupledTask(t1), t1, t2, t3, jointExercise(t1)],
      matrices,
    }
  }

  function buildBigScreenSchemePayload(task, run, meta) {
    if (!task || !run || run.status !== 'success') return null
    const opts = meta || {}
    const kind = opts.kind === 'pushed' ? 'pushed' : 'rolling'
    const b = buildSimulationBundle(task, run)
    const year = String(task.t0 || '2026-08-10').slice(0, 4) || '2026'
    const toFullAt = (shortStr) => {
      const s = String(shortStr || '').trim()
      if (!s) return `${year}/08/11 12:00:00`
      if (/^\d{4}[-/]/.test(s)) return s.replace(/-/g, '/') + (s.length === 16 ? ':00' : '')
      return `${year}/${s.replace(/-/g, '/')}${s.length <= 11 ? ':00' : ''}`
    }
    const startAt = String(task.t0 || '2026-08-10 18:00').replace(/-/g, '/') + (String(task.t0 || '').length === 16 ? ':00' : '')
    const issuedRaw = opts.pushedAt || task.t0 || '2026-08-10 18:00'
    const issued = String(issuedRaw).length >= 16 ? String(issuedRaw).slice(5, 16).replace('-', '/') : String(issuedRaw)
    const rivers = b.riverStations || []
    const warnCount = rivers.filter((st) => Number(st.maxLevel) >= Number(st.warn) || Number(st.overWarnHrs || 0) > 0).length
    const guarCount = rivers.filter((st) => Number(st.maxLevel) >= Number(st.ensure) || Number(st.overEnsureHrs || 0) > 0).length
    const yy = rivers.find((st) => st.key === 'st-yy') || rivers[0] || null
    const resList = b.reservoirs || []
    const resOrder = [
      { key: 'smh', short: '四明湖', mapId: 'siminghu' },
      { key: 'sxk', short: '双溪口', mapId: 'shuangxikou' },
      { key: 'lh',  short: '梁辉',   mapId: 'lianghui' },
      { key: 'lb',  short: '陆埠',   mapId: 'lubu' },
    ]
    const reservoirPeaks = {}
    const reservoirStarts = {}
    const reservoirLimits = {}
    const reservoirStates = {}
    const peaks = resOrder.map((item) => {
      const found = resList.find((r) => r.spec && r.spec.key === item.key)
      const lv = found ? Number(found.stats.maxLevel) : 0
      reservoirPeaks[item.mapId] = round(lv, 2)
      reservoirStarts[item.mapId] = found ? round(Number(found.stats.startLevel), 2) : round(lv, 2)
      reservoirLimits[item.mapId] = found
        ? { flood: Number(found.spec.floodLimit), design: Number(found.spec.designLevel) }
        : { flood: 999, design: 999 }
      reservoirStates[item.mapId] = found
        ? (found.stats.riskStatus === '超设计' ? 'danger' : found.stats.riskStatus === '超汛限' ? 'warn' : 'normal')
        : 'normal'
      return {
        name: item.short,
        level: round(lv, 2),
        at: found ? toFullAt(found.stats.maxLevelTime) : startAt,
      }
    })
    const floodCnt = resList.filter((r) => r.stats && r.stats.riskStatus !== '正常').length
    const designCnt = resList.filter((r) => r.stats && r.stats.riskStatus === '超设计').length
    const levees = b.leveeSegments || []
    const overTopKm = round(levees.filter((lv) => lv.risk === '重大风险').reduce((s, lv) => s + Number(lv.lengthKm || 0), 0), 1)
    const guarToTopKm = round(levees.filter((lv) => lv.risk === '较大风险').reduce((s, lv) => s + Number(lv.lengthKm || 0), 0), 1)

    const secMapSpec = [
      { mapId: 'zhangting', key: 'st-zt', fallback: 3.15 },
      { mapId: 'shushan', key: 'st-ss', fallback: 2.95 },
      { mapId: 'chengqu', key: 'st-yy', fallback: 3.05 },
      { mapId: 'xihenghe', key: 'st-mz', fallback: 2.75 },
      { mapId: 'yaojiangzha', key: 'st-yjz', fallback: 2.85 },
      { mapId: 'linhaipu', key: 'st-bd', fallback: 2.68 },
    ]
    const sectionPeaks = {}
    const sectionStarts = {}
    const sectionLimits = {}
    const sectionStates = {}
    secMapSpec.forEach((item) => {
      const st = rivers.find((x) => x.key === item.key)
      const peak = st ? round(st.maxLevel, 2) : item.fallback
      const startLv = st && st.series && st.series.length ? round(st.series[0].level, 2) : round(peak - 0.35, 2)
      const warn = st ? Number(st.warn) : 2.8
      const guar = st ? Number(st.ensure) : 3.4
      sectionPeaks[item.mapId] = peak
      sectionStarts[item.mapId] = startLv
      sectionLimits[item.mapId] = { warn, guar }
      sectionStates[item.mapId] = peak >= guar ? 'danger' : peak >= warn ? 'warn' : 'normal'
    })

    const areaRain = round(Number(b.cityRainTotal != null ? b.cityRainTotal : (task.rainTotalMm || 128.4)), 2)
    const pushedBy = opts.pushedBy || ''
    const pushedAt = opts.pushedAt || ''
    const pushTypeLabel = opts.pushType === 'consultation' ? '会商推送' : '方案直推'
    const subtitle = kind === 'pushed'
      ? `${pushTypeLabel}：${run.name}${pushedBy ? ' ｜ 推送人：' + pushedBy : ''}`
      : `自动滚动基线 ｜ ${run.name}`

    return {
      id: kind === 'pushed' ? 'pushed-plan' : 'rolling-latest',
      kind,
      pushType: kind === 'pushed' ? (opts.pushType === 'consultation' ? 'consultation' : 'direct') : '',
      badge: kind === 'pushed' ? pushTypeLabel : '滚动预报',
      name: kind === 'pushed' ? run.name : `${task.eventName || '余姚'}滚动预报`,
      taskId: task.id,
      runId: run.id,
      taskName: task.name,
      runName: run.name,
      eventName: task.eventName || '',
      rain: areaRain,
      start: String(task.t0 || '').slice(5, 16),
      status: kind === 'pushed' ? pushTypeLabel : '滚动预报',
      pushedBy,
      pushedAt,
      rise: kind === 'pushed' ? 0.14 : 0.22,
      outAdd: kind === 'pushed' ? 18 : 12,
      peakAdj: kind === 'pushed' ? -0.18 : 0,
      reservoirPeaks,
      reservoirStarts,
      reservoirLimits,
      reservoirStates,
      sectionPeaks,
      sectionStarts,
      sectionLimits,
      sectionStates,
      report: {
        title: task.name,
        subtitle,
        issued,
        startAt,
        horizon: `${task.leadHours || 72}小时`,
        areaRain,
        river: {
          warn: warnCount,
          guar: guarCount,
          peakStation: '余姚站',
          peakLevel: yy ? round(yy.maxLevel, 2) : 2.95,
          peakAt: yy ? toFullAt(yy.maxTime) : startAt,
        },
        reservoir: {
          flood: floodCnt,
          design: designCnt,
          peaks,
        },
        levee: {
          overTop: overTopKm,
          guarToTop: guarToTopKm,
        },
      },
      forecast: {
        overview: {
          summary: `${task.name}（${run.name}）：余姚站预报最高 ${yy ? yy.maxLevel.toFixed(2) : '—'} m，四座骨干水库超汛限 ${floodCnt} 座，堤防较大以上风险 ${round(overTopKm + guarToTopKm, 1)} km。`,
          advice: [
            `四明湖水库预报最高水位 ${peaks[0].level.toFixed(2)} m，建议按「${run.name}」执行控泄错峰`,
            `余姚站预报最高水位 ${yy ? yy.maxLevel.toFixed(2) : '—'} m（${yy ? yy.maxTime : '—'}），同步盯防下游感潮闸泵抢排窗口`,
          ],
          metrics: [
            { k: '余姚站峰值', v: yy ? yy.maxLevel.toFixed(2) : '—', u: 'm' },
            { k: '四明湖削峰率', v: String(b.summary.smhPeakReduction != null ? b.summary.smhPeakReduction : '—'), u: '%' },
            { k: '总外排量', v: String(b.summary.totalDrainVol != null ? b.summary.totalDrainVol : '—'), u: '万m³' },
          ],
        },
      },
    }
  }

  function resolveLatestRollingPair(state) {
    const tasks = (state && state.tasks) || []
    for (let i = 0; i < tasks.length; i += 1) {
      const t = tasks[i]
      const autoRun = (t.runs || []).find((r) => r.track === 'auto' && r.status === 'success')
      if (autoRun) return { task: t, run: autoRun }
    }
    return latestDispatchScheme(state)
  }

  function syncBigScreenBridge(state, rollingOverride) {
    if (!state) return null
    try {
      let rollingPair = rollingOverride && rollingOverride.task && rollingOverride.run
        ? rollingOverride
        : resolveLatestRollingPair(state)
      let pushedPayload = null
      if (state.pushedPlan && state.pushedPlan.taskId && state.pushedPlan.runId) {
        const found = findTaskAndRun(state, state.pushedPlan.taskId, state.pushedPlan.runId)
        if (found && found.task && found.run && found.run.status === 'success') {
          pushedPayload = buildBigScreenSchemePayload(found.task, found.run, {
            kind: 'pushed',
            pushType: state.pushedPlan.pushType || 'direct',
            pushedBy: state.pushedPlan.pushedBy || '王立群',
            pushedAt: state.pushedPlan.pushedAt || '',
          })
        }
      }
      const rollingPayload = (rollingPair && rollingPair.task && rollingPair.run)
        ? buildBigScreenSchemePayload(rollingPair.task, rollingPair.run, { kind: 'rolling' })
        : null
      const bridge = {
        version: 1,
        updatedAt: Date.now(),
        pushed: pushedPayload,
        rolling: rollingPayload,
      }
      global.localStorage.setItem(BIGSCREEN_BRIDGE_KEY, JSON.stringify(bridge))
      return bridge
    } catch (_) {
      return null
    }
  }

  function normalizeRunScopes(state) {
    if (!state || !Array.isArray(state.tasks)) return false
    let changed = false
    state.tasks.forEach((t) => {
      if (!t || !Array.isArray(t.runs)) return
      if (t.replayOnly || String(t.id || '').indexOf('RPLTASK-') === 0) {
        if (t.replayTitle && t.name !== t.replayTitle) t.name = t.replayTitle
        t.runs.forEach((r) => {
          if (r && r.replayName && r.name !== r.replayName) r.name = r.replayName
        })
        return
      }
      const cleanedTask = cleanTaskName(t)
      if (cleanedTask && cleanedTask !== t.name) {
        t.name = cleanedTask
        changed = true
      }
      if (!t.rainBoundary) {
        t.rainBoundary = '余姚市'
        changed = true
      }
      if (t.stageSplitEnabled !== false) {
        t.stageSplitEnabled = false
        changed = true
      }
      if (t.rainDataSource === '气象预报数据接入') {
        t.rainDataSource = '气象预报'
        changed = true
      }
      const rawSrc = String(t.rainSource || '')
      if (/\s*[×x]\s*\d+(?:\.\d+)?/i.test(rawSrc)) {
        t.rainSource = rawSrc.replace(/\s*[×x]\s*\d+(?:\.\d+)?/gi, '')
        changed = true
      }
      if (rawSrc.indexOf('网格预报') >= 0) {
        t.rainDataSource = t.rainDataSource || '气象预报'
        t.rainSource = '气象预报 · ' + String(t.rainSource || '').replace(/网格预报/g, '')
        changed = true
      } else if (rawSrc.indexOf('气象预报数据接入') >= 0) {
        t.rainSource = String(t.rainSource || '').replace(/气象预报数据接入/g, '气象预报')
        changed = true
      } else if ((rawSrc === '宁波气象' || rawSrc === '浙江气象') && t.rainDataSource !== '人工填报') {
        t.rainDataSource = '气象预报'
        t.rainSource = '气象预报 · ' + rawSrc
        changed = true
      }
      t.runs.forEach((r, idx) => {
        if (!r) return
        if (!r.scope) {
          r.scope = t.scope || 'coupled'
          changed = true
        }
        if (r.scope === 'single-reservoir') {
          const tKey = r.targetReservoirKey || 'smh'
          r.scope = 'reservoir'
          r.selectedReservoirKeys = [tKey]
          r.name = formatRunName('reservoir', '', t.t0, idx + 1)
          changed = true
        }
        const rn = String(r.name || '')
        if (rn.indexOf('库河联合-') === 0) {
          r.name = '联合预报调度-' + rn.slice('库河联合-'.length)
          changed = true
        } else if (rn.indexOf('联合调度-') === 0) {
          r.name = rn.replace(/^联合调度-/, '联合预报调度-')
          changed = true
        } else if (rn.indexOf('库河联合调度-') === 0) {
          r.name = rn.replace(/^库河联合调度-/, '联合预报调度-')
          changed = true
        } else if (!/-\d{8}-\d{3}$/.test(rn)) {
          r.name = formatRunName(r.scope, r.targetReservoirKey, t.t0, idx + 1)
          changed = true
        }
      })
    })
    return changed
  }

  function loadState() {
    try {
      const raw = global.localStorage.getItem(STORAGE_KEY) || global.localStorage.getItem(LEGACY_STORAGE_KEY)
      if (raw) {
        const parsed = JSON.parse(raw)
        if (parsed && Array.isArray(parsed.tasks) && parsed.tasks.length) {
          // 保留用户自建任务；将旧版示范种子与任务/方案命名平稳升级至「场次/预见期/面雨量/起报」与「调度范围-日期-3位自然号」
          const legacyIds = new Set([
            'T-20261210-1800', 'T-20261210-1800-EXT', 'T-20261210-1200-RES', 'T-20261210-1200-PLN',
            'T-20260810-1800', 'T-20260810-1800-EXT', 'T-20260810-1200-RES', 'T-20260810-1200-PLN',
            'T-20260810-1200',
          ])
          if (Number(parsed.schemaVersion || 1) < 5) {
            const fresh = createSeedState()
            const customTasks = parsed.tasks.filter((t) => t && !legacyIds.has(t.id) && t.id !== simulationId)
            const next = {
              schemaVersion: 5,
              jointExerciseVersion: 1,
              unified72CoupledVersion: 2,
              pushedPlan: parsed.pushedPlan || null,
              tasks: customTasks.concat(fresh.tasks.filter((t) => !customTasks.some((x) => x.id === t.id))),
              matrices: fresh.matrices,
            }
            normalizeRunScopes(next)
            saveState(next)
            return next
          }
          let dirty = normalizeRunScopes(parsed)
          if (!parsed.jointExerciseVersion) {
            if (!parsed.tasks.some((t) => t.id === simulationId)) {
              parsed.tasks.push(createSeedState().tasks.find((t) => t.id === simulationId))
            }
            parsed.jointExerciseVersion = 1
            dirty = true
          }
          if (Number(parsed.unified72CoupledVersion || 0) < 2) {
            const uniTask = createSeedState().tasks.find((t) => t.id === unified72CoupledId)
            if (uniTask) {
              const existIdx = parsed.tasks.findIndex((t) => t && t.id === unified72CoupledId)
              if (existIdx >= 0) {
                const extraRuns = (parsed.tasks[existIdx].runs || []).filter((r) => r && r.id !== 'UNI-0800-01')
                uniTask.runs = uniTask.runs.concat(extraRuns)
                parsed.tasks.splice(existIdx, 1, uniTask)
              } else {
                parsed.tasks.unshift(uniTask)
              }
            }
            parsed.unified72CoupledVersion = 2
            dirty = true
          }
          if (Number(parsed.matrixV2Version || 0) < 2) {
            const freshMatrices = createSeedState().matrices || []
            const seedIds = new Set(freshMatrices.map((m) => m.id))
            const customMatrices = (parsed.matrices || []).filter((m) => m && !seedIds.has(m.id))
            parsed.matrices = customMatrices.concat(freshMatrices)
            parsed.matrixV2Version = 2
            dirty = true
          }
          if (!parsed.pushedPlansVersion) {
            const seedRef = createSeedState()
            const seedConsult = (seedRef.pushedPlans || []).find((p) => p.taskId === 'T-20260810-1800' && p.runId === 'V1-PRE80')
            const seedDirect = (seedRef.pushedPlans || []).find((p) => p.taskId === 'T-20260810-1200' && p.runId === 'RES-R2')
            const migrated = Array.isArray(parsed.pushedPlans) ? parsed.pushedPlans.slice() : []
            if (parsed.pushedPlan && parsed.pushedPlan.taskId && parsed.pushedPlan.runId) {
              const oldP = parsed.pushedPlan
              const exists = migrated.some((x) => x && x.taskId === oldP.taskId && x.runId === oldP.runId)
              if (!exists) {
                if (oldP.taskId === 'T-20260810-1800' && oldP.runId === 'V1-PRE80' && !oldP.pushType && seedConsult) {
                  migrated.push({ ...clone(seedConsult), pushedBy: oldP.pushedBy || seedConsult.pushedBy, pushedAt: oldP.pushedAt || seedConsult.pushedAt })
                } else {
                  migrated.push({
                    ...oldP,
                    pushType: oldP.pushType === 'consultation' ? 'consultation' : 'direct',
                    expertNames: Array.isArray(oldP.expertNames) ? oldP.expertNames : [],
                  })
                }
              }
            } else if (seedConsult && findExactTaskAndRun(parsed, seedConsult.taskId, seedConsult.runId)) {
              migrated.push(clone(seedConsult))
            }
            if (seedDirect && !migrated.some((x) => x && x.taskId === seedDirect.taskId && x.runId === seedDirect.runId) && findExactTaskAndRun(parsed, seedDirect.taskId, seedDirect.runId)) {
              migrated.push(clone(seedDirect))
            }
            parsed.pushedPlans = migrated
            parsed.pushedPlansVersion = 1
            normalizePushedPlans(parsed)
            dirty = true
          } else {
            if (normalizePushedPlans(parsed)) dirty = true
          }
          if (dirty) saveState(parsed)
          if (!global.localStorage.getItem(BIGSCREEN_BRIDGE_KEY)) syncBigScreenBridge(parsed)
          return parsed
        }
      }
    } catch (_) { /* ignore */ }
    const seed = createSeedState()
    saveState(seed)
    return seed
  }

  function saveState(state) {
    try {
      global.localStorage.setItem(STORAGE_KEY, JSON.stringify(state))
      syncBigScreenBridge(state)
    } catch (_) { /* ignore */ }
  }

  function resetState() {
    const seed = createSeedState()
    saveState(seed)
    return seed
  }

  function findExactTaskAndRun(state, taskId, runId) {
    if (!state || !Array.isArray(state.tasks) || !taskId || !runId) return null
    const task = state.tasks.find((t) => t && t.id === taskId)
    if (!task || !Array.isArray(task.runs)) return null
    const run = task.runs.find((r) => r && r.id === runId)
    if (!run) return null
    return { task, run }
  }

  function formatStampNow() {
    const d = new Date()
    const pad = (v) => String(v).padStart(2, '0')
    return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}`
  }

  function sortPushedPlansDesc(list) {
    return list.slice().sort((a, b) => {
      const ta = String((a && a.pushedAt) || '')
      const tb = String((b && b.pushedAt) || '')
      if (tb !== ta) return tb.localeCompare(ta)
      return Number((b && b._seq) || 0) - Number((a && a._seq) || 0)
    })
  }

  function enrichPushRecord(rec, task, run) {
    const pushType = rec && rec.pushType === 'consultation' ? 'consultation' : 'direct'
    return {
      taskId: task.id,
      runId: run.id,
      taskName: task.name || rec.taskName || task.id,
      runName: run.name || rec.runName || run.id,
      eventId: task.eventId || rec.eventId || '',
      eventName: task.eventName || rec.eventName || '',
      scope: runScope(task, run),
      t0: task.t0 || rec.t0 || '',
      leadHours: task.leadHours || rec.leadHours || 72,
      rainTotalMm: task.rainTotalMm != null ? task.rainTotalMm : rec.rainTotalMm,
      pushType,
      pushedBy: (rec && rec.pushedBy) || '王立群',
      pushedAt: (rec && rec.pushedAt) || '',
      consultationId: pushType === 'consultation' ? ((rec && rec.consultationId) || '') : '',
      consultationTitle: pushType === 'consultation' ? ((rec && rec.consultationTitle) || '') : '',
      consultationTime: pushType === 'consultation' ? ((rec && rec.consultationTime) || '') : '',
      consultationPlace: pushType === 'consultation' ? ((rec && rec.consultationPlace) || '') : '',
      expertNames: pushType === 'consultation' && Array.isArray(rec && rec.expertNames) ? rec.expertNames.filter(Boolean) : [],
      consensus: pushType === 'consultation' ? ((rec && rec.consensus) || '') : '',
    }
  }

  function normalizePushedPlans(state) {
    if (!state || typeof state !== 'object') return false
    const rawList = Array.isArray(state.pushedPlans) ? state.pushedPlans : []
    const beforeStr = JSON.stringify(rawList)
    const beforeCur = state.pushedPlan ? `${state.pushedPlan.taskId}::${state.pushedPlan.runId}::${state.pushedPlan.pushedAt || ''}::${state.pushedPlan.pushType || ''}` : ''
    const seen = new Set()
    const valid = []
    sortPushedPlansDesc(rawList).forEach((rec) => {
      if (!rec || !rec.taskId || !rec.runId) return
      const key = `${rec.taskId}::${rec.runId}`
      if (seen.has(key)) return
      const hit = findExactTaskAndRun(state, rec.taskId, rec.runId)
      if (!hit || hit.run.status !== 'success') return
      seen.add(key)
      valid.push(enrichPushRecord(rec, hit.task, hit.run))
    })
    state.pushedPlans = valid
    state.pushedPlan = valid.length ? clone(valid[0]) : null
    const afterStr = JSON.stringify(state.pushedPlans)
    const afterCur = state.pushedPlan ? `${state.pushedPlan.taskId}::${state.pushedPlan.runId}::${state.pushedPlan.pushedAt || ''}::${state.pushedPlan.pushType || ''}` : ''
    return beforeStr !== afterStr || beforeCur !== afterCur
  }

  function getPushedPlans(state) {
    if (!state || !Array.isArray(state.tasks)) return []
    const rawList = Array.isArray(state.pushedPlans)
      ? state.pushedPlans
      : (state.pushedPlan ? [state.pushedPlan] : [])
    const seen = new Set()
    const valid = []
    sortPushedPlansDesc(rawList).forEach((rec) => {
      if (!rec || !rec.taskId || !rec.runId) return
      const key = `${rec.taskId}::${rec.runId}`
      if (seen.has(key)) return
      const hit = findExactTaskAndRun(state, rec.taskId, rec.runId)
      if (!hit || hit.run.status !== 'success') return
      seen.add(key)
      valid.push(enrichPushRecord(rec, hit.task, hit.run))
    })
    return valid
  }

  function getPushRecord(state, taskId, runId) {
    if (!state || !taskId || !runId) return null
    const list = getPushedPlans(state)
    return list.find((item) => item.taskId === taskId && item.runId === runId) || null
  }

  function pushPlan(state, payload) {
    if (!state || !payload || !payload.taskId || !payload.runId) return null
    const hit = findExactTaskAndRun(state, payload.taskId, payload.runId)
    if (!hit || hit.run.status !== 'success') return null
    const existing = Array.isArray(state.pushedPlans) ? state.pushedPlans.slice() : []
    const seq = Date.now()
    const rec = enrichPushRecord({
      ...payload,
      pushedAt: payload.pushedAt || formatStampNow(),
      pushedBy: payload.pushedBy || '王立群',
    }, hit.task, hit.run)
    const nextList = existing.filter((x) => !(x && x.taskId === rec.taskId && x.runId === rec.runId))
    nextList.unshift({ ...rec, _seq: seq })
    state.pushedPlans = sortPushedPlansDesc(nextList).map((x) => {
      const cleaned = clone(x)
      delete cleaned._seq
      return cleaned
    })
    state.pushedPlan = state.pushedPlans.length ? clone(state.pushedPlans[0]) : null
    state.pushedPlansVersion = 1
    saveState(state)
    return rec
  }

  function revokePushedPlan(state, taskId, runId) {
    if (!state || !taskId || !runId) return false
    const existing = Array.isArray(state.pushedPlans) ? state.pushedPlans : []
    const nextList = existing.filter((x) => !(x && x.taskId === taskId && x.runId === runId))
    const changed = nextList.length !== existing.length
      || Boolean(state.pushedPlan && state.pushedPlan.taskId === taskId && state.pushedPlan.runId === runId)
    state.pushedPlans = nextList
    normalizePushedPlans(state)
    state.pushedPlansVersion = 1
    saveState(state)
    return changed
  }

  function findTaskAndRun(state, taskId, runId) {
    const task = (state.tasks || []).find((t) => t.id === taskId) || state.tasks[0] || null
    if (!task) return { task: null, run: null }
    const run = (task.runs || []).find((r) => r.id === runId) || task.runs[0] || null
    return { task, run }
  }

  /** 未指定任务时，取创建时间最新、且有成功计算的预报调度方案。 */
  function latestDispatchScheme(state) {
    const tasks = (state && state.tasks || []).filter((item) => item && item.id && !item.simulated && !item.matrixOnly && !item.replayOnly).slice()
    if (!tasks.length) return { task: null, run: null }
    tasks.sort((a, b) => String(b.createdAt || b.t0 || '').localeCompare(String(a.createdAt || a.t0 || '')))
    const task = tasks.find((item) => (item.runs || []).some((run) => run.status === 'success')) || tasks[0]
    const runs = task.runs || []
    const run = runs.find((item) => item.recommended && item.status === 'success')
      || runs.slice().reverse().find((item) => item.status === 'success')
      || runs[runs.length - 1]
      || null
    return { task, run }
  }

  // 按分期（全过程 / 洪水前期 / 洪水期 / 洪水后期）重算水库六维统计矩阵 + 四库「联合合计」列
  function computeReservoirStageMatrix(bundle, task, stageKey) {
    if (!bundle || !bundle.reservoirs || !bundle.reservoirs.length) return null
    const t1 = Number((task && task.stageT1) || 14)
    const t2 = Number((task && task.stageT2) || 42)
    const lh = Number((task && task.leadHours) || 72)
    const stageMeta = {
      all:    { label: `全过程（0 ~ ${lh}h）`, filter: (p) => p.relHour >= 0 },
      pre:    { label: `洪水前期（0 ~ ${t1}h）`, filter: (p) => p.relHour >= 0 && p.relHour <= t1 },
      during: { label: `洪水期（${t1} ~ ${t2}h）`, filter: (p) => p.relHour >= t1 && p.relHour <= t2 },
      post:   { label: `洪水后期（${t2} ~ ${lh}h）`, filter: (p) => p.relHour >= t2 },
    }
    const meta = stageMeta[stageKey] || stageMeta.all
    const riskRank = { '正常': 0, '超汛限': 1, '超设计': 2 }

    const cols = bundle.reservoirs.map((res) => {
      const sp = res.spec
      const fc = res.series.filter(meta.filter)
      if (!fc.length) return res
      let maxRain1h = 0, maxRainTime = '', sumRain = 0
      let maxLevel = -Infinity, maxLevelTime = '', minLevel = Infinity, minLevelTime = ''
      let maxIn = -Infinity, maxInTime = '', maxOut = -Infinity, maxOutTime = ''
      let overLimitHrs = 0, maxOverLimit = 0, overSafeHrs = 0, maxOverSafe = 0
      let maxRise1h = 0, maxRise3h = 0, maxRiseRate = 0, maxFallRate = 0

      fc.forEach((p, k) => {
        if (p.rain !== null) {
          sumRain += p.rain
          if (p.rain > maxRain1h) { maxRain1h = p.rain; maxRainTime = p.short }
        }
        if (p.level > maxLevel) { maxLevel = p.level; maxLevelTime = p.short }
        if (p.level < minLevel) { minLevel = p.level; minLevelTime = p.short }
        if (p.inflow > maxIn) { maxIn = p.inflow; maxInTime = p.short }
        if (p.outflow > maxOut) { maxOut = p.outflow; maxOutTime = p.short }
        if (p.level > sp.floodLimit) { overLimitHrs += 1; maxOverLimit = Math.max(maxOverLimit, p.level - sp.floodLimit) }
        if (p.outflow > sp.safeDischarge) { overSafeHrs += 1; maxOverSafe = Math.max(maxOverSafe, p.outflow - sp.safeDischarge) }
        if (k > 0) {
          const diff = p.level - fc[k - 1].level
          if (diff > maxRise1h) maxRise1h = diff
          if (diff > maxRiseRate) maxRiseRate = diff
          if (-diff > maxFallRate) maxFallRate = -diff
        }
        if (k >= 3) {
          const d3 = p.level - fc[k - 3].level
          if (d3 > maxRise3h) maxRise3h = d3
        }
      })

      const inflowVol = round(fc.reduce((s, p, idx) => (idx === 0 ? s : s + (p.inflow + fc[idx - 1].inflow) / 2 * 0.36), 0), 1)
      const outflowVol = round(fc.reduce((s, p, idx) => (idx === 0 ? s : s + (p.outflow + fc[idx - 1].outflow) / 2 * 0.36), 0), 1)
      const netVol = round(inflowVol - outflowVol, 1)
      const startPt = fc[0]
      const endPt = fc[fc.length - 1]
      const peakReductionFlow = round(maxIn - maxOut, 1)
      const peakReduction = maxIn > 0 ? round((maxIn - maxOut) / maxIn * 100, 1) : null
      const inIdx = fc.findIndex((p) => p.inflow === maxIn)
      const outPeakIndices = []
      fc.forEach((p, idx) => { if (p.outflow === maxOut) outPeakIndices.push(idx) })
      const outIdx = outPeakIndices.length
        ? Math.round((outPeakIndices[0] + outPeakIndices[outPeakIndices.length - 1]) / 2)
        : 0
      const peakLagHours = round(outIdx - inIdx, 1)
      const marginToFloodHigh = round(sp.floodHigh - maxLevel, 2)
      const riskStatus = maxLevel >= sp.designLevel ? '超设计' : maxLevel > sp.floodLimit ? '超汛限' : '正常'
      const capAtPeak = sp.zvCurve ? interpCurveY(sp.zvCurve, maxLevel) : (sp.baseCap + (maxLevel - sp.floodLimit) * sp.dCapPerM)
      const capAtFlood = sp.zvCurve ? interpCurveY(sp.zvCurve, sp.floodLimit) : sp.baseCap
      const capAtDesign = sp.zvCurve ? interpCurveY(sp.zvCurve, sp.designLevel) : (sp.baseCap + (sp.designLevel - sp.floodLimit) * sp.dCapPerM)
      const rainToFloodLimit = maxLevel >= sp.floodLimit ? '已越限' : round(((capAtFlood - capAtPeak) / sp.areaKm2 * 10) / sp.runoff, 1)
      const rainToDesign = maxLevel >= sp.designLevel ? '已越限' : round(((capAtDesign - capAtPeak) / sp.areaKm2 * 10) / sp.runoff, 1)
      const endAvailCap = Math.max(0, endPt.capacity - sp.deadCap)
      const supplyDays = endPt.level < sp.deadLevel ? '低于死水位' : Math.round(endAvailCap / sp.dailySupply)

      const stageAdv = stageKey !== 'all' && Array.isArray(res.advices)
        ? res.advices.find((a) => a.stageKey === stageKey)
        : null
      return {
        spec: sp,
        checks: (stageAdv && stageAdv.checkRows) || res.checks,
        checkSummary: (stageAdv && stageAdv.checkSummary) || res.checkSummary,
        stats: {
          riskStatus,
          overFloodLimit: overLimitHrs > 0 ? `+${maxOverLimit.toFixed(2)}m / ${overLimitHrs}h` : '未超限',
          marginToFloodHigh,
          overSafeDischarge: overSafeHrs > 0 ? `+${maxOverSafe.toFixed(1)} / ${overSafeHrs}h` : '未超限',
          startLevel: startPt.level,
          endLevel: endPt.level,
          levelChange: round(endPt.level - startPt.level, 2),
          storageChange: round(endPt.capacity - startPt.capacity, 1),
          maxLevel,
          maxLevelTime,
          inflowPeak: maxIn,
          outflowPeak: maxOut,
          inflowVolume: inflowVol,
          outflowVolume: outflowVol,
          netVolume: netVol,
          peakReductionFlow,
          peakReduction,
          peakLagHours,
          areaRain: round(sumRain, 1),
          maxHourlyRain: round(maxRain1h, 1),
          rise1h: round(maxRise1h, 2),
          rise3h: round(maxRise3h, 2),
          maxRiseRate: round(maxRiseRate, 3),
          maxFallRate: round(maxFallRate, 3),
          rainToFloodLimit,
          rainToDesign,
          supplyDays,
        },
      }
    })

    // 同步合成四库「联合合计」列（面积加权面雨量 + 同步叠加洪峰 + 总水量汇总）
    const totalArea = cols.reduce((s, c) => s + Number(c.spec.areaKm2 || 0), 0)
    const weightedRain = totalArea > 0
      ? round(cols.reduce((s, c) => s + Number(c.stats.areaRain || 0) * Number(c.spec.areaKm2 || 0), 0) / totalArea, 1)
      : 0
    const sliceLen = bundle.reservoirs[0].series.filter(meta.filter).length
    const slices = bundle.reservoirs.map((r) => r.series.filter(meta.filter))
    let syncInPeak = 0, syncOutPeak = 0, syncInIdx = 0, syncOutIdx = 0
    for (let i = 0; i < sliceLen; i += 1) {
      const sumIn = slices.reduce((s, arr) => s + (arr[i] ? arr[i].inflow : 0), 0)
      const sumOut = slices.reduce((s, arr) => s + (arr[i] ? arr[i].outflow : 0), 0)
      if (sumIn > syncInPeak) { syncInPeak = sumIn; syncInIdx = i }
      if (sumOut > syncOutPeak) { syncOutPeak = sumOut; syncOutIdx = i }
    }
    syncInPeak = round(syncInPeak, 1)
    syncOutPeak = round(syncOutPeak, 1)
    const worstRisk = cols.reduce((w, c) => (riskRank[c.stats.riskStatus] > riskRank[w] ? c.stats.riskStatus : w), '正常')
    const overLimitCnt = cols.filter((c) => c.stats.overFloodLimit !== '未超限').length
    const overSafeCnt = cols.filter((c) => c.stats.overSafeDischarge !== '未超限').length
    const minMargin = Math.min(...cols.map((c) => Number(c.stats.marginToFloodHigh)))
    const numSupply = cols.map((c) => Number(c.stats.supplyDays)).filter((v) => Number.isFinite(v))
    const joint = {
      riskStatus: worstRisk,
      overFloodLimit: overLimitCnt > 0 ? `${overLimitCnt} 库超汛限` : '均未超限',
      marginToFloodHigh: `最小 ${minMargin >= 0 ? '+' : ''}${minMargin.toFixed(2)}`,
      overSafeDischarge: overSafeCnt > 0 ? `${overSafeCnt} 库超限` : '均未超限',
      checkSummary: {
        exceeded: cols.reduce((s, c) => s + c.checkSummary.exceeded, 0),
        pending: cols.reduce((s, c) => s + c.checkSummary.pending, 0),
        passed: cols.reduce((s, c) => s + c.checkSummary.passed, 0),
      },
      storageChange: round(cols.reduce((s, c) => s + Number(c.stats.storageChange || 0), 0), 1),
      inflowPeak: syncInPeak,
      outflowPeak: syncOutPeak,
      inflowVolume: round(cols.reduce((s, c) => s + Number(c.stats.inflowVolume || 0), 0), 1),
      outflowVolume: round(cols.reduce((s, c) => s + Number(c.stats.outflowVolume || 0), 0), 1),
      netVolume: round(cols.reduce((s, c) => s + Number(c.stats.netVolume || 0), 0), 1),
      peakReductionFlow: round(syncInPeak - syncOutPeak, 1),
      peakReduction: syncInPeak > 0 ? round((syncInPeak - syncOutPeak) / syncInPeak * 100, 1) : 0,
      peakLagHours: round(syncOutIdx - syncInIdx, 1),
      areaRain: weightedRain,
      maxHourlyRain: round(Math.max(...cols.map((c) => Number(c.stats.maxHourlyRain || 0))), 1),
      supplyDays: numSupply.length ? `最小 ${Math.min(...numSupply)}` : '—',
    }
    return { stageLabel: meta.label, cols, joint }
  }

  function taskBoundarySummary(task, run) {
    if (!task) return ''
    const sample = run || ((task.runs || []).find((r) => r && r.calcKind === 'forward-base')) || (task.runs || [])[0] || {}
    const taskScale = Number(task.rainScale ?? 1)
    const runScale = Number(sample.rainScaleDelta ?? 1)
    const scaleVal = Number.isFinite(taskScale * runScale) ? round(taskScale * runScale, 2) : 1
    const shiftVal = round(Number(task.rainShift || 0) + Number(sample.rainShiftDelta || 0), 1)
    const surgeRaw = sample.surgeDelta != null && Number(sample.surgeDelta) !== 0
      ? Number(sample.surgeDelta)
      : Number(task.surgeAdd ?? task.surgeDelta ?? 0)
    const surgeVal = Number.isFinite(surgeRaw) ? round(surgeRaw, 2) : 0
    return `降雨缩放 ×${scaleVal} · 雨峰偏移 ${shiftVal}h · 增水修正 ${surgeVal}m`
  }

  function navUrl(page, taskId, runId, extra) {
    const params = new URLSearchParams()
    if (taskId) params.set('task', taskId)
    if (runId) params.set('run', runId)
    if (extra && typeof extra === 'object') {
      Object.entries(extra).forEach(([k, v]) => { if (v !== undefined && v !== null && v !== '') params.set(k, String(v)) })
    }
    const qs = params.toString()
    return './' + page + (qs ? '?' + qs : '')
  }

  const ACCURACY_RULES = {
    standardCode: 'GB/T 22482-2008《水文情报预报规范》',
    waterGrades: [
      { grade: '甲级', color: 'green',   nseMin: 0.90, peakErrMax: 0.15, timeErrMax: 2, desc: '过程拟合优，可直接作为调度决策依据' },
      { grade: '乙级', color: 'arcoblue', nseMin: 0.70, peakErrMax: 0.25, timeErrMax: 3, desc: '过程合格，满足防洪作业预报与调度参考' },
      { grade: '丙级', color: 'orange',  nseMin: 0.50, peakErrMax: 0.35, timeErrMax: 5, desc: '误差偏大，仅作趋势参考，建议洪后率定' },
      { grade: '不合格', color: 'red',   nseMin: 0,    peakErrMax: Infinity, timeErrMax: Infinity, desc: '不达标，须排查边界输入或工程工况' },
    ],
    flowGrades: [
      { grade: '甲级', color: 'green',   nseMin: 0.90, relErrPctMax: 15, volErrPctMax: 15, timeErrMax: 2 },
      { grade: '乙级', color: 'arcoblue', nseMin: 0.70, relErrPctMax: 20, volErrPctMax: 20, timeErrMax: 3 },
      { grade: '丙级', color: 'orange',  nseMin: 0.50, relErrPctMax: 30, volErrPctMax: 30, timeErrMax: 5 },
      { grade: '不合格', color: 'red',   nseMin: 0,    relErrPctMax: Infinity, volErrPctMax: Infinity, timeErrMax: Infinity },
    ],
    schemeGrades: [
      { grade: '甲级', qrMin: 85, nseMin: 0.90 },
      { grade: '乙级', qrMin: 70, nseMin: 0.70 },
      { grade: '丙级', qrMin: 60, nseMin: 0.50 },
    ],
  }

  global.Forecast2Store = {
    STORAGE_KEY,
    BIGSCREEN_BRIDGE_KEY,
    BASIN_CAPABILITY,
    SCOPE_META,
    runScope,
    isReservoirOnlyScope,
    scopeHasReservoir,
    scopeHasPlain,
    runTargetReservoirKey,
    runScopeMeta,
    runScopeLabel,
    runTriggerMeta,
    formatRunName,
    nextRunName,
    cleanTaskName,
    taskScopes,
    upsertTaskForForecast,
    ACCURACY_RULES,
    DEFAULT_DISTRICTS,
    DEFAULT_WATER_LEVELS,
    waterLevelInputs,
    DEFAULT_TIDES,
    DEFAULT_GATES,
    DEFAULT_PUMPS,
    SOIL_PRESETS,
    resolveSoilPreset,
    RESERVOIR_MODES,
    getReservoirSpecs,
    getFloodEvents,
    getDispatchPresets,
    loadState,
    saveState,
    resetState,
    buildBigScreenSchemePayload,
    syncBigScreenBridge,
    findExactTaskAndRun,
    findTaskAndRun,
    normalizePushedPlans,
    getPushedPlans,
    getPushRecord,
    pushPlan,
    revokePushedPlan,
    latestDispatchScheme,
    resolveObservedHorizon,
    buildSimulationBundle,
    evaluateScenarioCell,
    presetHydraulicParams,
    getAllRiverStations,
    safetyOverview,
    computeReservoirStageMatrix,
    formatTaskName,
    taskBoundarySummary,
    classifyLeveeRisk,
    navUrl,
    round,
    clone,
  }
})(window)
