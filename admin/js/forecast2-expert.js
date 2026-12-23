/**
 * 预报调度 2.0 · 专家模式（左地图 + 右三步递进式分步试算）
 * - Step 1：降雨预报参数设置试算（气象/人工 + 逐时雨量点编辑 + 按河区/行政区划分降雨权重 + 土壤墒情/蒸发）
 * - Step 2：水库群调度设置试算（复用 DispatchParamForm 5 模式 + 分期控泄与逐时精编；平原河网自动切为水库出库流量方案）
 * - Step 3：平原河道设置试算（重点闸泵 15 工程 + 5 潮位站 + 44 站初态与片区修正；地图显河道/堤防/潮位及闸泵最大流量）
 * - 最终确认生成方案 → 写入预报调度任务并自动加入方案比选池，直达「成果诊断中心」
 */
;(function () {
  const S = window.Forecast2Store
  const P = window.DispatchPreset
  const M = window.Forecast2MapShared || {}
  const RD = window.RainfallDataset
  const SA = window.SpatialArchive
  const query = new URLSearchParams(location.search)

  const MAP_HOME = M.MAP_HOME || { center: [30.032, 121.185], zoom: 11 }
  const BASEMAPS = M.BASEMAPS || {}
  const GEO = M.GEO || { reservoirs: {}, gates: {}, pumps: {}, rivers: {}, tides: {}, mainRiverLine: [], tributaries: [], roads: [], levees: [], zones: [] }
  const RAINFALL_LEGEND_ITEMS = M.RAINFALL_LEGEND_ITEMS || []
  const EXPERT_LAYER_ITEMS = (M.QUICK_LAYER_ITEMS || []).filter((item) => item.key !== 'video')

  const RAIN_FORECAST_MM = { 宁波气象: 128.4, 浙江气象: 116.8 }
  const RAIN_PATTERN_OPTIONS = [
    { value: 'yanhua',   label: '烟花雨型',         evap: 2.4 },
    { value: 'feite',    label: '菲特雨型',         evap: 2.6 },
    { value: 'lekima',   label: '利奇马雨型',       evap: 2.5 },
    { value: 'shenzhen', label: '深圳暴雨',         evap: 2.1 },
    { value: 'average',  label: '平均（均匀分配）', evap: 3.2 },
  ]
  const SOIL_STATE_OPTIONS = [
    { value: 'humid',  label: '偏湿润' },
    { value: 'normal', label: '不干不湿中间态' },
    { value: 'dry',    label: '偏干旱' },
  ]
  const TIDE_SOURCE_OPTIONS = [
    { value: '预报数据', label: '预报数据' },
    { value: 'AI生成',   label: 'AI生成' },
    { value: '实测数据', label: '实测数据' },
    { value: '手工填报', label: '手工填报' },
  ]
  const QUICK_RES_SPEC = [
    { key: 'smh', name: '四明湖水库', defaultLevel: 14.99, currentFlow: 80, rainCoef: 1.12 },
    { key: 'lh',  name: '梁辉水库',   defaultLevel: 41.20, currentFlow: 35, rainCoef: 1.05 },
    { key: 'lb',  name: '陆埠水库',   defaultLevel: 45.90, currentFlow: 25, rainCoef: 1.08 },
    { key: 'sxk', name: '双溪口水库', defaultLevel: 59.60, currentFlow: 18, rainCoef: 1.15 },
  ]
  const ALIGNED_GATES = [
    { key: 'g-dm',  name: '斗门闸',       enabled: false, opening: 0,   holes: 3,  totalHoles: 3,  availHoles: 3,  showHoles: true, statusText: '总孔数3（3×6.0m）' },
    { key: 'g-hhs', name: '后海舍节制闸', enabled: true,  opening: 1.0, holes: 7,  totalHoles: 7,  availHoles: 7,  showHoles: true, statusText: '总孔数7（7×8.0m）' },
    { key: 'g-hqj', name: '侯青江节制闸', enabled: true,  opening: 0,   holes: 6,  totalHoles: 6,  availHoles: 6,  showHoles: true, statusText: '上游1.27m 下游1.28m 总孔数6' },
    { key: 'g-cj',  name: '慈江大闸',     enabled: false, opening: 0,   holes: 4,  totalHoles: 4,  availHoles: 4,  showHoles: true, statusText: '总孔数4（4×8.25m）' },
    { key: 'g-sy',  name: '上虞枢纽闸',   enabled: true,  opening: 3.6, holes: 6,  totalHoles: 6,  availHoles: 6,  showHoles: true, statusText: '总孔数6（完好示意）' },
    { key: 'g-tm',  name: '通明闸',       enabled: false, opening: 0,   holes: 4,  totalHoles: 4,  availHoles: 4,  showHoles: true, statusText: '当前水位3.94m 总孔数4' },
    { key: 'g-tjl', name: '陶家路闸',     enabled: true,  opening: 1.5, holes: 7,  totalHoles: 7,  availHoles: 7,  showHoles: true, statusText: '上游2.38m 下游4.51m 总孔数7' },
    { key: 'g-lhp', name: '临海浦闸',     enabled: true,  opening: 1.5, holes: 6,  totalHoles: 6,  availHoles: 6,  showHoles: true, statusText: '上游1.83m 下游4.59m 总孔数6' },
    { key: 'g-yj',  name: '姚江大闸',     enabled: true,  opening: 0,   holes: 36, totalHoles: 36, availHoles: 36, showHoles: true, statusText: '上游1.26m 下游2.05m 总孔数36' },
  ]
  const ALIGNED_PUMPS = [
    { key: 'p-lah', name: '乐安湖泵站', enabled: true,  startLevel: 2.8, baselineStart: 2.8, designFlow: 120, totalUnits: 6, availUnits: 6, statusText: '6×20m³/s · 设计120m³/s' },
    { key: 'p-sm',  name: '泗门泵站',   enabled: true,  startLevel: 1.5, baselineStart: 1.5, designFlow: 100, totalUnits: 5, availUnits: 5, statusText: '上游2.28m 下游2.4m 设计100m³/s' },
    { key: 'p-hqj', name: '侯青江泵站', enabled: true,  startLevel: 1.2, baselineStart: 1.2, designFlow: 80,  totalUnits: 4, availUnits: 4, statusText: '上游1.27m 下游1.28m 设计80m³/s' },
    { key: 'p-cj',  name: '慈江泵站',   enabled: false, startLevel: 1.5, baselineStart: 1.5, designFlow: 100, totalUnits: 4, availUnits: 4, statusText: '当前1.21m 设计100m³/s（4×25）' },
    { key: 'p-sy',  name: '上虞枢纽泵', enabled: true,  startLevel: 3.0, baselineStart: 3.0, designFlow: 165, totalUnits: 6, availUnits: 6, statusText: '6×27.5m³/s · 设计165m³/s' },
    { key: 'p-tjl', name: '陶家路泵站', enabled: true,  startLevel: 1.5, baselineStart: 1.5, designFlow: 200, totalUnits: 5, availUnits: 5, statusText: '当前2.38m 设计200m³/s（5×40）' },
  ]
  const GATE_PUMP_ORDER = [
    { kind: 'pump', key: 'p-lah' }, { kind: 'gate', key: 'g-dm' },
    { kind: 'pump', key: 'p-sm' },  { kind: 'gate', key: 'g-hhs' },
    { kind: 'pump', key: 'p-hqj' }, { kind: 'gate', key: 'g-hqj' },
    { kind: 'pump', key: 'p-cj' },  { kind: 'gate', key: 'g-cj' },
    { kind: 'pump', key: 'p-sy' },  { kind: 'gate', key: 'g-sy' },
    { kind: 'gate', key: 'g-tm' },  { kind: 'pump', key: 'p-tjl' },
    { kind: 'gate', key: 'g-tjl' }, { kind: 'gate', key: 'g-lhp' },
    { kind: 'gate', key: 'g-yj' },
  ]
  const ALIGNED_TIDES = [
    { key: 'tjl', name: '陶家路',         dataSource: '预报数据', astroPeak: 3.12, surge: 0.00 },
    { key: 'lhp', name: '临海浦',         dataSource: '预报数据', astroPeak: 3.18, surge: 0.00 },
    { key: 'sjk', name: '三江口(南潮位)', dataSource: '预报数据', astroPeak: 2.96, surge: 0.00 },
    { key: 'zh',  name: '镇海',           dataSource: '预报数据', astroPeak: 2.95, surge: 0.00 },
    { key: 'fhj', name: '奉化江',         dataSource: 'AI生成',   astroPeak: 3.04, surge: 0.00 },
  ]
  const FALLBACK_RIVER_ZONES = [
    { key: 'zone-yxb', code: '330281_hq-0', name: '姚西北区', defaultCoef: 0.96 },
    { key: 'zone-xyj', code: '330281_hq-1', name: '下姚江',   defaultCoef: 1.02 },
    { key: 'zone-sms', code: '330281_hq-2', name: '四明山区', defaultCoef: 1.14 },
    { key: 'zone-nbs', code: '330281_hq-3', name: '南部山区', defaultCoef: 1.10 },
    { key: 'zone-xsh', code: '330281_hq-4', name: '西上河区', defaultCoef: 0.94 },
    { key: 'zone-syj', code: '330281_hq-6', name: '上姚江',   defaultCoef: 1.00 },
  ]
  const OUTFLOW_SOURCE_LABELS = { measured: '历史实测', design: '设计过程', manual: '人工录入' }
  const OUTFLOW_STEP_OPTIONS = [1, 2, 3, 6, 12, 24].map((v) => ({ label: v + ' 小时', value: v }))
  const OUTFLOW_SEED_FALLBACK = [
    { id: 'of-1', name: '四明湖水库 主汛期控泄出库过程', applicableObjects: ['四明湖水库'], condition: '主汛期（汛限水位）', source: 'measured', stepHours: 1, scaleFactor: 1, points: [22, 30, 42, 55, 68, 80, 80, 74, 65, 55, 45, 36].map((f, i) => ({ time: `2026-08-10 ${String(8 + i).padStart(2, '0')}:00`, flow: f })) },
    { id: 'of-2', name: '梁辉水库设计防洪下泄过程（P=1%）', applicableObjects: ['梁辉水库'], condition: '主汛期（汛限水位）', source: 'design', stepHours: 1, scaleFactor: 1, points: [10, 15, 22, 32, 42, 52, 60, 62, 56, 48, 38, 28].map((f, i) => ({ time: `2026-08-10 ${String(6 + i).padStart(2, '0')}:00`, flow: f })) },
    { id: 'of-3', name: '陆埠水库后汛期下泄流量复核', applicableObjects: ['陆埠水库'], condition: '后汛期（汛限水位）', source: 'manual', stepHours: 1, scaleFactor: 1, points: [18, 22, 28, 35, 40, 45, 42, 35].map((f, i) => ({ time: `2026-08-10 ${String(8 + i).padStart(2, '0')}:00`, flow: f })) },
    { id: 'of-5', name: '双溪口水库主汛期计划下泄过程', applicableObjects: ['双溪口水库'], condition: '主汛期（汛限水位）', source: 'manual', stepHours: 1, scaleFactor: 1, points: [5, 8, 12, 16, 20, 24, 22, 18, 14, 10].map((f, i) => ({ time: `2026-08-10 ${String(9 + i).padStart(2, '0')}:00`, flow: f })) },
  ]

  function pad2(v) { return String(v).padStart(2, '0') }
  function fmtStamp(ms) {
    const d = new Date(ms)
    return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())} ${pad2(d.getHours())}:${pad2(d.getMinutes())}`
  }
  function fmtShort(ts) {
    const s = String(ts || '')
    return s.length >= 16 ? s.slice(5, 16) : s
  }
  function calcEvapByPattern(p) {
    const hit = RAIN_PATTERN_OPTIONS.find((x) => x.value === p)
    return hit ? hit.evap : 2.4
  }
  const RES_BASIN_META = {
    smh: { areaKm2: 103.0, lagH: 3 },
    lh:  { areaKm2: 36.5,  lagH: 2 },
    lb:  { areaKm2: 28.8,  lagH: 2 },
    sxk: { areaKm2: 21.4,  lagH: 2 },
  }
  const ZONE_AREA_MAP = {
    'zone-yxb': 310, 'zone-xsh': 185, 'zone-syj': 165,
    'zone-xyj': 240, 'zone-sms': 350, 'zone-nbs': 293,
  }
  function buildStep1ZoneSeries(hourlyRain, rainScale, coef, areaKm2, soilPreset) {
    const scale = Number(rainScale || 1) * Number(coef || 1)
    const runoffCoef = soilPreset === 'dry' ? 0.44 : soilPreset === 'normal' ? 0.58 : 0.72
    const area = Math.max(10, Number(areaKm2 || 80))
    // 产流体积 Q(m³/s) = (P_eff(mm) * area(km²) * 1000) / 3600, 经一阶线性水库调蓄演算形成光滑入流过程
    const kStorage = Math.max(2.2, Math.min(5.2, 1.8 + Math.sqrt(area) * 0.14))
    let qPrev = Number((area * 0.08).toFixed(1))
    const points = []
    let rainTotal = 0
    let maxRain = 0
    let maxRainTime = ''
    let peakFlow = 0
    let peakFlowTime = ''
    let flowSum = 0
    ;(hourlyRain || []).forEach((pt, idx) => {
      const p = S.round(Math.max(0, Number(pt.rain || 0) * scale), 2)
      rainTotal += p
      if (p >= maxRain) {
        maxRain = p
        maxRainTime = pt.short || pt.time
      }
      const pEff = p * runoffCoef
      const qRaw = (pEff * area * 1000) / 3600
      const qOut = S.round(qPrev + (qRaw - qPrev) / kStorage, 1)
      qPrev = qOut
      flowSum += qOut
      if (qOut >= peakFlow) {
        peakFlow = qOut
        peakFlowTime = pt.short || pt.time
      }
      points.push({
        hour: idx + 1,
        time: pt.time,
        short: pt.short || fmtShort(pt.time),
        rain: p,
        flow: qOut,
      })
    })
    const totalVolWan = S.round((flowSum * 3600) / 10000, 1)
    return {
      points,
      rainTotal: S.round(rainTotal, 1),
      maxRain: S.round(maxRain, 2),
      maxRainTime: maxRainTime || '—',
      peakFlow: S.round(peakFlow, 1),
      peakFlowTime: peakFlowTime || '—',
      totalVolWan,
      runoffCoef: S.round(runoffCoef, 2),
    }
  }
  function loadZoneWeights(mode) {
    const saData = (SA && SA.data) ? SA.data : (SA || {})
    if (mode === 'admin') {
      const list = Array.isArray(saData.townships) && saData.townships.length ? saData.townships : []
      const src = list.length ? list : [
        { key: 'tw-lz', name: '梨洲街道' }, { key: 'tw-fs', name: '凤山街道' }, { key: 'tw-lj', name: '兰江街道' },
        { key: 'tw-ym', name: '阳明街道' }, { key: 'tw-sm', name: '泗门镇' }, { key: 'tw-zt', name: '丈亭镇' },
        { key: 'tw-hmd', name: '河姆渡镇' }, { key: 'tw-lb', name: '陆埠镇' }, { key: 'tw-ln', name: '梁弄镇' },
      ]
      return src.map((tw) => {
        const rid = 'admin:' + tw.key
        const rp = RD && typeof RD.regionParam === 'function' ? RD.regionParam(rid) : { areaCoef: 1 }
        const presetCoef = Number(rp.areaCoef != null ? rp.areaCoef : 1)
        return { id: rid, key: tw.key, name: tw.name, defaultCoef: presetCoef, coef: presetCoef }
      })
    }
    const zones = Array.isArray(saData.riverZones) && saData.riverZones.length ? saData.riverZones : FALLBACK_RIVER_ZONES
    return zones.map((z) => {
      const rid = 'zone:' + z.key
      const rp = RD && typeof RD.regionParam === 'function' ? RD.regionParam(rid) : null
      const fb = FALLBACK_RIVER_ZONES.find((f) => f.key === z.key)
      const presetCoef = (rp && rp.areaCoef != null && rp.areaCoef !== 1) ? Number(rp.areaCoef) : (fb ? fb.defaultCoef : 1.0)
      return { id: rid, key: z.key, name: z.name, defaultCoef: presetCoef, coef: presetCoef }
    })
  }
  function buildHourlyRainSeries(t0Str, leadHours, totalMm, pattern, shiftH) {
    const startMs = Date.parse(String(t0Str || '2026-08-10 18:00').replace(' ', 'T'))
    const baseMs = Number.isFinite(startMs) ? startMs : Date.now()
    const lh = Math.max(6, Number(leadHours || 72))
    const peakPosMap = { yanhua: 0.30, feite: 0.42, lekima: 0.36, shenzhen: 0.25, average: 0.50 }
    const peakFrac = peakPosMap[pattern] || 0.32
    const peakIdx = Math.max(2, Math.min(lh - 2, Math.round(lh * peakFrac) + Number(shiftH || 0)))
    const raw = []
    let sum = 0
    for (let h = 1; h <= lh; h += 1) {
      let w
      if (pattern === 'average') {
        w = 1
      } else {
        const dist = (h - peakIdx) / Math.max(4, lh * 0.14)
        w = 0.08 + Math.exp(-0.5 * dist * dist)
      }
      raw.push(w)
      sum += w
    }
    const target = Math.max(0, Number(totalMm || 0))
    return raw.map((w, i) => {
      const val = sum > 0 ? S.round((w / sum) * target, 2) : 0
      return {
        hour: i + 1,
        time: fmtStamp(baseMs + (i + 1) * 3600000),
        short: fmtShort(fmtStamp(baseMs + (i + 1) * 3600000)),
        rain: val,
        edited: false,
      }
    })
  }
  function loadOutflowSchemesForRes(resName) {
    const prep = window.ForecastPreparationData
    if (prep && typeof prep.current === 'function' && typeof prep.appliesTo === 'function') {
      try {
        const list = prep.current('outflows').filter((rec) => prep.appliesTo(rec, resName))
        if (list.length) return list
      } catch (_) { /* ignore */ }
    }
    return OUTFLOW_SEED_FALLBACK.filter((rec) => (rec.applicableObjects || []).includes(resName))
  }
  function alignOutflowPoints(rawPoints, t0Str, leadHours, stepHours) {
    const startMs = Date.parse(String(t0Str || '2026-08-10 18:00').replace(' ', 'T'))
    const baseMs = Number.isFinite(startMs) ? startMs : Date.now()
    const lh = Math.max(6, Number(leadHours || 72))
    const step = Math.max(1, Number(stepHours || 1))
    const src = (rawPoints || []).map((p) => Number(p && p.flow)).filter((v) => Number.isFinite(v) && v >= 0)
    const list = src.length ? src : [20, 40, 20]
    const n = Math.max(1, Math.floor(lh / step))
    const points = []
    for (let i = 0; i <= n; i += 1) {
      const pos = (i / n) * (list.length - 1)
      const lo = Math.floor(pos)
      const hi = Math.min(list.length - 1, lo + 1)
      const f = pos - lo
      points.push({
        time: fmtStamp(baseMs + i * step * 3600000),
        flow: S.round(list[lo] * (1 - f) + list[hi] * f, 2),
        _rowKey: `ex-of-${i}-${Date.now()}`,
      })
    }
    return {
      start: fmtStamp(baseMs),
      end: fmtStamp(baseMs + lh * 3600000),
      points,
    }
  }
  function loadDispatchSchemeOptions(storeOverride) {
    const list = [{ id: 'preset-current', name: '按现状调度', kind: '默认' }]
    try {
      if (P && typeof P.load === 'function') {
        const store = storeOverride || P.load() || {}
        ;(store.scenarios || []).forEach((sc) => {
          if (sc && sc.id && sc.name) list.push({ id: sc.id, name: `${sc.name}（联合预案）`, kind: '联合调度预案' })
        })
        ;(store.schemes || []).forEach((sc) => {
          if (!sc || !sc.id || !sc.name || sc.projectType !== 'reservoir') return
          if (list.some((x) => x.id === sc.id)) return
          list.push({ id: sc.id, name: (sc.projectName ? `${sc.projectName} · ` : '') + sc.name, kind: '单工程调度预案' })
        })
      }
    } catch (_) { /* ignore */ }
    return list
  }

  const Page = {
    name: 'Forecast2ExpertPage',
    components: {
      Forecast2G2Chart: window.Forecast2G2Chart,
      DispatchParamForm: window.DispatchParamForm,
    },
    data() {
      const state = S.loadState()
      const events = S.getFloodEvents()
      const found = S.findTaskAndRun(state, query.get('task') || '', query.get('run') || '')
      const task = found.task || state.tasks[0] || null
      const run = found.run || (task && task.runs && task.runs[0]) || null
      const presetStore = P && P.load ? P.load() : { schemes: [], scenarios: [], defaults: {} }
      const t0 = (task && task.t0) || '2026-08-10 18:00'
      const leadHours = (task && task.leadHours) || 72
      const baseRain = (task && task.rainTotalMm) || 128.4
      const liveProjects = P && P.projects ? P.projects() : []
      const soil = S.SOIL_PRESETS.find((x) => x.value === (task && task.soilPreset)) || S.SOIL_PRESETS[1]

      const reservoirs = QUICK_RES_SPEC.map((spec, idx) => {
        const meta = P && P.reservoirMeta ? P.reservoirMeta(spec.name) : {
          deadLevel: 11.5, floodLimit: 15.28, floodHigh: 17.28, designLevel: 17.88, checkLevel: 18.42, maxDischarge: 520, safeDischarge: 80,
        }
        const proj = liveProjects.find((it) => it.type === 'reservoir' && it.name === spec.name)
        const baseFlow = idx === 0 ? ((run && run.preReleaseFlow) || spec.currentFlow) : Math.round(((run && run.preReleaseFlow) || 80) * [1, 0.45, 0.35, 0.25][idx])
        const params = P
          ? P.normalizeReservoirParams('flow', {
            controlFlow: baseFlow,
            afterFloodLevel: Number(meta.floodLimit.toFixed(2)),
            maxProtectLevel: Number(meta.floodHigh.toFixed(2)),
          }, spec.name)
          : { controlFlow: baseFlow, afterFloodLevel: meta.floodLimit, maxProtectLevel: meta.floodHigh }
        const outHit = loadOutflowSchemesForRes(spec.name)[0] || null
        const outAligned = outHit ? alignOutflowPoints(outHit.points, t0, leadHours, outHit.stepHours || 1) : { start: t0, end: t0, points: [] }
        return {
          key: spec.key,
          projectId: (proj && proj.id) || ('res-' + spec.key),
          projectType: 'reservoir',
          projectName: spec.name,
          name: spec.name,
          rainCoef: spec.rainCoef,
          curLevel: spec.defaultLevel,
          deadLevel: meta.deadLevel,
          floodLimit: meta.floodLimit,
          floodHigh: meta.floodHigh,
          designLevel: meta.designLevel,
          checkLevel: meta.checkLevel,
          maxDischarge: meta.maxDischarge,
          safeDischarge: meta.safeDischarge,
          mode: 'flow',
          params,
          sourceSchemeId: '',
          sourceSchemeName: '按现状调度（当前流量控制）',
          // 专家分期精调附加字段
          preFlow: baseFlow,
          duringMaxOut: Math.min(meta.safeDischarge, Math.round(meta.safeDischarge * 0.9)),
          postTargetLevel: S.round(meta.floodLimit - 0.10, 2),
          // 平原河网模式出库流量方案
          outflowSchemeId: outHit ? outHit.id : '',
          outflowSchemeName: outHit ? outHit.name : '默认出库过程',
          outflowSource: outHit ? (outHit.source || 'measured') : 'measured',
          outflowTimeStart: outAligned.start,
          outflowTimeEnd: outAligned.end,
          outflowStepHours: outHit ? Number(outHit.stepHours || 1) : 1,
          outflowScale: 1.0,
          outflowPoints: outAligned.points,
        }
      })

      return {
        state,
        events,
        presetStore,
        sourceTaskId: task ? task.id : '',
        sourceRunId: run ? run.id : '',
        presets: loadDispatchSchemeOptions(presetStore),
        reservoirModes: P ? P.RESERVOIR_MODES : [],
        modeLabel: P ? P.MODE_LABEL : {},
        rainPatternOptions: RAIN_PATTERN_OPTIONS,
        soilStateOptions: SOIL_STATE_OPTIONS,
        tideSourceOptions: TIDE_SOURCE_OPTIONS,
        outflowSourceLabels: OUTFLOW_SOURCE_LABELS,
        outflowStepOptions: OUTFLOW_STEP_OPTIONS,
        rainfallLegendItems: RAINFALL_LEGEND_ITEMS,
        expertLayerItems: EXPERT_LAYER_ITEMS,

        // 三步状态机（1=降雨预报，2=水库群/出库，3=平原河道）
        currentStep: 1,
        stepDone: { 1: false, 2: false, 3: false },
        stepStale: { 1: false, 2: false, 3: false },
        isCalculating: false,
        step3Tab: 'gatepump',
        // 左上角可展开/收起「试算成果」面板
        resultOpen: false,
        resultStep: 1,
        step1Cat: 'reservoir', // reservoir | riverZone | admin
        step1SelectedKey: 'smh',
        step1TablePage: 1,
        step2SelectedKey: 'smh',
        step3ResultTab: 'focus', // focus | gatepump | tidelv

        // 地图交互状态（与一键模式保持 1:1 一致）
        basemap: 'basic',
        mapPanel: '',
        layersOpen: false,
        legendOpen: false,
        showInfoPanels: true,
        measureMode: '',
        measureHint: '',
        layers: {
          adminZone: false,
          riverZoneArea: false,
          riverZone: true,
          roads: false,
          rainGrid: true,
          contour: false,
          reservoir: true,
          river: false,
          levee: false,
          gate: false,
          pump: false,
          tide: false,
        },
        popup: { visible: false, kind: '', key: '' },
        showSoilDetail: false,

        // 三步全量入参草稿
        cfg: {
          eventId: (task && task.eventId) || (events[0] ? events[0].id : 'ty-5'),
          scope: query.get('task') ? S.runScope(task, run) : 'coupled',
          targetReservoirKey: S.runTargetReservoirKey(task, run) || 'smh',
          t0,
          leadHours,
          stageT1: (task && task.stageT1) || 14,
          stageT2: (task && task.stageT2) || 42,
          // Step 1 降雨与产流
          rainDataSource: '气象预报数据接入',
          rainSource: '宁波气象',
          rainPattern: 'yanhua',
          rainTotalMm: baseRain,
          rainScaleDelta: (run && run.rainScaleDelta) || 1.0,
          rainShiftDelta: (run && run.rainShiftDelta) || 0,
          hourlyRain: buildHourlyRainSeries(t0, leadHours, baseRain, 'yanhua', 0),
          plainWeightMode: 'riverZone', // riverZone | admin
          riverZoneWeights: loadZoneWeights('riverZone'),
          adminWeights: loadZoneWeights('admin'),
          soilPreset: (task && task.soilPreset === 'wet') ? 'humid' : ((task && task.soilPreset) || 'humid'),
          wu0: soil.wu0,
          wl0: soil.wl0,
          wd0: soil.wd0,
          s0: soil.s0,
          evapDaily: (task && task.evapDaily) || calcEvapByPattern('yanhua'),
          // Step 2 水库
          presetId: 'preset-current',
          reservoirs,
          // Step 3 平原河道
          gates: ALIGNED_GATES.map((g) => ({ ...g })),
          pumps: ALIGNED_PUMPS.map((p) => ({
            ...p,
            startLevel: S.round(Math.max(0.5, p.baselineStart - ((run && run.pumpEarlyOffset) || 0)), 1),
          })),
          tides: ALIGNED_TIDES.map((td) => ({ ...td, surge: (run && run.surgeDelta) || 0 })),
          waterLevels: (S.DEFAULT_WATER_LEVELS || []).map((w) => {
            const missing = w.level === null || w.level === undefined || w.level === ''
            return {
              ...w,
              level: missing ? Number(w.defaultLevel != null ? w.defaultLevel : 1.50) : Number(w.level),
              isDefaultFallback: missing,
              isEdited: false,
            }
          }),
          districtFactor: (task && task.districtUniformFactor) || 1.0,
        },

        // 弹窗与二级抽屉
        hourlyRainModal: { visible: false, rows: [], scaleAll: 1.0 },
        resEditorVisible: false,
        resEditorForm: null,
        resEditorSchemeRef: '',
        hourlyResModal: { visible: false, title: '', rows: [], bulkValue: 80, targetRes: null },
        outflowEditorVisible: false,
        outflowEditorForm: null,
        outflowEditorSchemeRef: '',
        generateModal: { visible: false, name: '', addToCompare: true },

        // 试算产物快照（分步实时计算生成）
        simBundle: null,
      }
    },
    mounted() {
      if (this.$root && 'showFooter' in this.$root) this.$root.showFooter = false
      this.$nextTick(() => {
        setTimeout(() => this.initMap(), 80)
      })
    },
    beforeUnmount() {
      this.clearMeasure()
      if (this._map) {
        try { this._map.remove() } catch (_) { /* ignore */ }
        this._map = null
      }
    },
    computed: {
      isResOnlyScope() {
        return S.isReservoirOnlyScope(this.cfg.scope)
      },
      expertVisibleReservoirs() {
        const list = (this.cfg && this.cfg.reservoirs) || []
        if (this.cfg && this.cfg.scope === 'single-reservoir') {
          const hit = list.find((r) => r.key === this.cfg.targetReservoirKey)
          return hit ? [hit] : list.slice(0, 1)
        }
        return list
      },
      stepsMeta() {
        const sc = this.cfg.scope
        const list = [
          { num: 1, title: '1. 降雨预报试算', sub: this.stepDone[1] ? (this.stepStale[1] ? '参数已改·待重算' : `面雨量 ${this.effectiveCityRainMm} mm`) : '面雨量·分区权重·逐时' },
          { num: 2, title: sc === 'plain' ? '2. 水库出库边界' : '2. 水库调度试算', sub: this.stepDone[2] ? (this.stepStale[2] ? '上游已变·待重算' : (sc === 'plain' ? '4库出库已就绪' : '调洪已完成')) : (sc === 'plain' ? '出库流量方案' : '分期控泄·预案') },
        ]
        if (!S.isReservoirOnlyScope(sc)) {
          list.push({ num: 3, title: '3. 平原河道试算', sub: this.stepDone[3] ? (this.stepStale[3] ? '上游已变·待重算' : '河网闸泵已完成') : '闸泵·潮位·初态' })
        }
        return list
      },
      lastStepNum() {
        return S.isReservoirOnlyScope(this.cfg.scope) ? 2 : 3
      },
      activeZoneWeights() {
        return this.cfg.plainWeightMode === 'admin' ? this.cfg.adminWeights : this.cfg.riverZoneWeights
      },
      hourlyRainSum() {
        const sum = (this.cfg.hourlyRain || []).reduce((s, r) => s + Number(r.rain || 0), 0)
        return S.round(sum, 1)
      },
      hourlyRainEditedCount() {
        return (this.cfg.hourlyRain || []).filter((r) => r.edited).length
      },
      effectiveCityRainMm() {
        const avgCoef = this.activeZoneWeights.length
          ? this.activeZoneWeights.reduce((s, z) => s + Number(z.coef || 1), 0) / this.activeZoneWeights.length
          : 1
        return S.round(this.hourlyRainSum * Number(this.cfg.rainScaleDelta || 1) * avgCoef, 1)
      },
      gatePumpList() {
        return GATE_PUMP_ORDER.map((item) => {
          const row = item.kind === 'pump'
            ? this.cfg.pumps.find((x) => x.key === item.key)
            : this.cfg.gates.find((x) => x.key === item.key)
          return row ? { kind: item.kind, row } : null
        }).filter(Boolean)
      },
      hardViolations() {
        const errs = []
        if (this.cfg.stageT1 >= this.cfg.stageT2) errs.push('调度三期分界无效：洪水前期结束须早于洪水期结束')
        if (this.cfg.scope !== 'plain') {
          this.expertVisibleReservoirs.forEach((r) => {
            if (Number(r.duringMaxOut) > Number(r.safeDischarge)) {
              errs.push(`${r.name} 洪水期最大下泄 ${r.duringMaxOut} m³/s 超过下游安全泄量 ${r.safeDischarge} m³/s`)
            }
            const pi = this.resIssues(r)
            if (pi.length) errs.push(`${r.name}：${pi[0]}`)
          })
        }
        return errs
      },
      canConfirmGenerate() {
        if (this.hardViolations.length) return false
        if (S.isReservoirOnlyScope(this.cfg.scope)) return this.stepDone[1] && this.stepDone[2] && !this.stepStale[2]
        return this.stepDone[1] && this.stepDone[2] && this.stepDone[3] && !this.stepStale[2] && !this.stepStale[3]
      },
      resEditorFacilities() {
        return this.resEditorForm && P ? P.facilityOptions(this.resEditorForm.projectName) : []
      },
      resEditorSchemeOptions() {
        if (!this.resEditorForm) return []
        return this.schemesForReservoir(this.resEditorForm.projectName).map((sc) => ({
          label: `${sc.name}（${this.modeLabel[sc.mode] || sc.mode}${sc.isDefault ? ' · 默认' : ''}）`,
          value: sc.id,
        }))
      },
      outflowEditorSchemeOptions() {
        if (!this.outflowEditorForm) return []
        return loadOutflowSchemesForRes(this.outflowEditorForm.name).map((sc) => ({
          label: `${sc.name}（${sc.condition || ''}）`,
          value: sc.id,
        }))
      },
      outflowEditorTotals() {
        const f = this.outflowEditorForm
        if (!f) return { peak: 0, volWan: 0 }
        const sc = Number(f.scaleFactor || 1)
        const pts = f.points || []
        const vals = pts.map((p) => Number(p.flow || 0))
        const peak = vals.length ? S.round(Math.max(...vals) * sc, 1) : 0
        const vol = pts.length ? S.round((vals.reduce((a, b) => a + b, 0) * Number(f.stepHours || 1) * 3600) / 10000 * sc, 2) : 0
        return { peak, volWan: vol }
      },
      // Step 1 各库区与各区域（河区 / 行政区划）降雨与入流/产流数据汇总
      step1AllGroups() {
        const hrs = this.cfg.hourlyRain || []
        const rScale = Number(this.cfg.rainScaleDelta || 1)
        const soil = this.cfg.soilPreset || 'humid'
        const reservoirs = this.cfg.reservoirs.map((r) => {
          const meta = RES_BASIN_META[r.key] || { areaKm2: 50 }
          const sim = buildStep1ZoneSeries(hrs, rScale, r.rainCoef || 1, meta.areaKm2, soil)
          return { key: r.key, name: r.name, areaKm2: meta.areaKm2, coef: Number(r.rainCoef || 1), ...sim }
        })
        const riverZones = (this.cfg.riverZoneWeights || []).map((z) => {
          const areaKm2 = ZONE_AREA_MAP[z.key] || 220
          const sim = buildStep1ZoneSeries(hrs, rScale, z.coef || 1, areaKm2, soil)
          return { key: z.key, name: z.name, areaKm2, coef: Number(z.coef || 1), ...sim }
        })
        const admin = (this.cfg.adminWeights || []).map((a, idx) => {
          const areaKm2 = 48 + ((idx * 17) % 68)
          const sim = buildStep1ZoneSeries(hrs, rScale, a.coef || 1, areaKm2, soil)
          return { key: a.key, name: a.name, areaKm2, coef: Number(a.coef || 1), ...sim }
        })
        return { reservoir: reservoirs, riverZone: riverZones, admin }
      },
      step1ActiveRows() {
        return this.step1AllGroups[this.step1Cat] || []
      },
      step1PagedRows() {
        const rows = this.step1ActiveRows
        if (rows.length <= 6) return rows
        const start = (this.step1TablePage - 1) * 6
        return rows.slice(start, start + 6)
      },
      step1ActiveItem() {
        const list = this.step1ActiveRows
        return list.find((x) => x.key === this.step1SelectedKey) || list[0] || null
      },
      // Step 1 双轴倒置雨量柱 + 入流过程图（严格参照第二张附件）
      step1RainFlowSpec() {
        const item = this.step1ActiveItem
        if (!item || !item.points || !item.points.length) return null
        const pts = item.points
        const leadMax = pts.length
        const timeMap = {}
        pts.forEach((p) => { timeMap[p.hour] = p.short })
        const maxRain = Math.max(5, Number(item.maxRain || 10))
        const rainAxisMax = Math.max(20, Math.ceil((maxRain * 2.35) / 10) * 10)
        const maxFlow = Math.max(10, Number(item.peakFlow || 20))
        const flowAxisMax = Math.max(20, Math.ceil((maxFlow * 1.45) / 10) * 10)
        const xTicks = [1]
        for (let h = 12; h < leadMax; h += 12) xTicks.push(h)
        if (xTicks[xTicks.length - 1] !== leadMax) xTicks.push(leadMax)

        const rainData = pts.map((p) => ({
          hour: p.hour,
          time: p.short,
          rain: p.rain,
          series: '雨量',
        }))
        const flowData = pts.map((p) => ({
          hour: p.hour,
          time: p.short,
          flow: p.flow,
          series: '流量',
        }))
        const stepTick = Math.max(1, Math.floor(leadMax / 10))
        const markerPts = flowData.filter((_, idx) => idx === 0 || idx === flowData.length - 1 || idx % stepTick === 0)

        return {
          type: 'view',
          paddingLeft: 50,
          paddingRight: 50,
          paddingTop: 12,
          paddingBottom: 34,
          scale: {
            x: { domainMin: 1, domainMax: leadMax, ticks: xTicks },
            color: { domain: ['流量', '雨量'], range: ['#C9A90C', '#1AE5EC'] },
          },
          axis: {
            x: {
              title: false,
              labelAutoHide: true,
              labelAutoRotate: false,
              labelFontSize: 10,
              labelFormatter: (v) => timeMap[Math.round(Number(v))] || `+${v}h`,
            },
          },
          legend: false,
          interaction: { tooltip: { shared: true } },
          children: [
            {
              type: 'interval',
              data: rainData,
              encode: { x: 'hour', y: 'rain', color: 'series' },
              scale: {
                y: { independent: true, domainMin: 0, domainMax: rainAxisMax, range: [0, 1], nice: false },
              },
              axis: {
                y: {
                  position: 'right',
                  title: '雨量(mm)',
                  grid: false,
                  labelFormatter: (v) => String(Math.round(Number(v))),
                },
              },
              style: { fill: '#1AE5EC', fillOpacity: 0.88, radius: 1 },
              tooltip: {
                title: (d) => d.time,
                items: [{ channel: 'y', name: '雨量', valueFormatter: (v) => `${Number(v).toFixed(2)}(mm)` }],
              },
            },
            {
              type: 'line',
              data: flowData,
              encode: { x: 'hour', y: 'flow', color: 'series' },
              scale: {
                y: { independent: true, domainMin: 0, domainMax: flowAxisMax, range: [1, 0], nice: true },
              },
              axis: {
                y: {
                  position: 'left',
                  title: '流量(m³/s)',
                  grid: true,
                },
              },
              style: { stroke: '#C9A90C', lineWidth: 2.2 },
              tooltip: {
                title: (d) => d.time,
                items: [{ channel: 'y', name: '流量', valueFormatter: (v) => `${Number(v).toFixed(1)}(m³/s)` }],
              },
            },
            {
              type: 'point',
              data: markerPts,
              encode: { x: 'hour', y: 'flow', color: 'series' },
              scale: {
                y: { independent: true, domainMin: 0, domainMax: flowAxisMax, range: [1, 0], nice: true },
              },
              axis: { y: false },
              style: { fill: '#C9A90C', r: 3 },
              tooltip: false,
            },
          ],
        }
      },
      // Step 2 当前选中水库实体与特征统计
      step2ActiveRes() {
        const b = this.simBundle
        if (!b || !b.reservoirs) return null
        return b.reservoirs.find((x) => x.spec.key === this.step2SelectedKey) || b.reservoirs[0] || null
      },
      // Step 2 所选水库调洪过程图（供试算成果面板展示）
      step2ChartSpec() {
        const r = this.step2ActiveRes
        if (!r) return null
        const timeMap = {}
        r.series.forEach((pt) => { timeMap[pt.relHour] = pt.short })
        const pts = r.series.filter((pt) => pt.relHour >= 0)
        return {
          type: 'view',
          paddingLeft: 50,
          paddingRight: 18,
          paddingTop: 10,
          paddingBottom: 28,
          scale: { color: { domain: ['入库流量', '出库流量'], range: ['#FF7D00', '#165DFF'] } },
          axis: {
            x: { title: false, labelFormatter: (v) => timeMap[Number(v)] || `+${v}h` },
            y: { title: '流量(m³/s)' },
          },
          legend: { color: { position: 'top' } },
          interaction: { tooltip: { shared: true } },
          children: [
            { type: 'line', data: pts.map((p) => ({ h: p.relHour, v: p.inflow, t: p.short, s: '入库流量' })), encode: { x: 'h', y: 'v', color: 's' }, style: { lineWidth: 2, lineDash: [5, 3] } },
            { type: 'line', data: pts.map((p) => ({ h: p.relHour, v: p.outflow, t: p.short, s: '出库流量' })), encode: { x: 'h', y: 'v', color: 's' }, style: { lineWidth: 2.3, lineDash: [6, 4] } },
            { type: 'lineY', data: [{ y: r.spec.safeDischarge }], encode: { y: 'y' }, style: { stroke: '#F53F3F', lineDash: [4, 3] }, tooltip: false },
          ],
        }
      },
      step3FocusSummary() {
        const list = (this.simBundle && this.simBundle.focusStations) || []
        let normal = 0, warn = 0, ensure = 0, maxWarnHrs = 0, maxEnsureHrs = 0
        list.forEach((st) => {
          const isE = Number(st.maxLevel) >= Number(st.ensure)
          const isW = !isE && Number(st.maxLevel) >= Number(st.warn)
          if (isE) ensure += 1
          else if (isW) warn += 1
          else normal += 1
          maxWarnHrs = Math.max(maxWarnHrs, Number(st.overWarnHrs || 0))
          maxEnsureHrs = Math.max(maxEnsureHrs, Number(st.overEnsureHrs || 0))
        })
        return { total: list.length, normal, warn, ensure, maxWarnHrs, maxEnsureHrs }
      },
      step3GatePumpRows() {
        const b = this.simBundle
        if (!b) return []
        const gs = (b.gateResults || []).map((g) => ({
          key: 'g-' + g.key,
          kind: '水闸',
          name: g.name,
          status: Number(g.maxFlow || 0) > 0 ? '有排泄开启' : '全程挡潮关闭',
          maxFlow: Number(g.maxFlow || 0),
          hours: `${g.drainHrs || 0}h`,
          volWan: `${g.totalVol || 0} 万m³`,
        }))
        const ps = (b.pumpResults || []).map((p) => ({
          key: 'p-' + p.key,
          kind: '泵站',
          name: p.name,
          status: Number(p.maxFlow || 0) > 0 ? '运行强排' : '未开机',
          maxFlow: Number(p.maxFlow || 0),
          hours: `${p.runHrs || 0}h`,
          volWan: `${p.totalVol || 0} 万m³`,
        }))
        return gs.concat(ps)
      },
      resultStatusTone() {
        if (this.stepStale[this.currentStep]) return 'is-stale'
        if (this.stepDone[1] || this.stepDone[2] || this.stepDone[3]) return 'is-ready'
        return ''
      },
      // 地图点击站点/水库/闸泵浮窗数据与 G2 图表
      popupDetail() {
        const p = this.popup
        const b = this.simBundle
        if (!p.visible || !b) return null
        if (p.kind === 'reservoir') {
          const r = b.reservoirs.find((x) => x.spec.key === p.key)
          if (!r) return null
          const isStep1 = this.currentStep === 1 && !this.stepDone[2]
          const timeMap = {}
          r.series.forEach((pt) => { timeMap[pt.relHour] = pt.short })
          const data = r.series.filter((pt) => pt.relHour >= 0)
          const children = isStep1
            ? [
              { type: 'interval', data: data.map((d) => ({ h: d.relHour, v: d.rain, t: d.short })), encode: { x: 'h', y: 'v' }, style: { fill: '#165DFF', fillOpacity: 0.45 }, tooltip: { title: 't', items: [{ field: 'v', name: '时段雨量', valueFormatter: (v) => `${v} mm` }] } },
              { type: 'line', data: data.map((d) => ({ h: d.relHour, v: d.inflow, t: d.short })), encode: { x: 'h', y: 'v' }, style: { stroke: '#FF7D00', lineWidth: 2.2, lineDash: [6, 4] }, tooltip: { title: 't', items: [{ field: 'v', name: '天然入库流量', valueFormatter: (v) => `${v} m³/s` }] } },
            ]
            : [
              { type: 'line', data: data.map((d) => ({ h: d.relHour, v: d.inflow, t: d.short, s: '入库流量' })), encode: { x: 'h', y: 'v', color: 's' }, style: { lineWidth: 2, lineDash: [6, 4] } },
              { type: 'line', data: data.map((d) => ({ h: d.relHour, v: d.outflow, t: d.short, s: '出库流量' })), encode: { x: 'h', y: 'v', color: 's' }, style: { lineWidth: 2.2, lineDash: [6, 4] } },
            ]
          return {
            title: r.spec.name,
            tag: isStep1 ? '降雨与天然入库' : r.stats.riskStatus,
            tagColor: isStep1 ? 'arcoblue' : (r.stats.riskStatus === '超设计' ? 'red' : r.stats.riskStatus === '超汛限' ? 'orange' : 'green'),
            kpis: isStep1
              ? [
                { label: '库区累计面雨量', val: `${r.stats.areaRain} mm` },
                { label: '天然入库洪峰', val: `${r.stats.inflowPeak} m³/s` },
                { label: '起调水位', val: `${r.spec.startLevel} m` },
              ]
              : [
                { label: '最高水位 / 峰现', val: `${r.stats.maxLevel} m（${fmtShort(r.stats.maxLevelTime)}）` },
                { label: '最大出库流量', val: `${r.stats.outflowPeak} m³/s` },
                { label: '削峰率 / 控运校核', val: `${r.stats.peakReduction}% · 超限 ${r.checkSummary.exceeded} 项` },
              ],
            spec: {
              type: 'view',
              paddingLeft: 48, paddingRight: 16, paddingTop: 10, paddingBottom: 26,
              axis: { x: { title: false, labelFormatter: (v) => timeMap[Number(v)] ? timeMap[Number(v)].slice(0, 11) : '' }, y: { title: isStep1 ? '雨量(mm)/入库(m³/s)' : '流量(m³/s)' } },
              scale: isStep1 ? {} : { color: { domain: ['入库流量', '出库流量'], range: ['#FF7D00', '#165DFF'] } },
              legend: isStep1 ? false : { color: { position: 'top' } },
              interaction: { tooltip: { shared: true } },
              children,
            },
          }
        }
        if (p.kind === 'river') {
          const st = (b.riverStations || []).find((x) => x.key === p.key)
          if (!st) return null
          const timeMap = {}
          st.series.forEach((pt) => { timeMap[pt.relHour] = pt.short })
          const data = st.series.filter((pt) => pt.relHour >= 0).map((pt) => ({ h: pt.relHour, v: pt.level, t: pt.short }))
          return {
            title: `${st.name}（河道水位站）`,
            tag: Number(st.maxLevel) >= Number(st.ensure) ? '超保证' : Number(st.maxLevel) >= Number(st.warn) ? '超警戒' : '正常',
            tagColor: Number(st.maxLevel) >= Number(st.ensure) ? 'red' : Number(st.maxLevel) >= Number(st.warn) ? 'orange' : 'green',
            kpis: [
              { label: '最高水位', val: `${Number(st.maxLevel).toFixed(2)} m` },
              { label: '峰现时间', val: fmtShort(st.maxTime) },
              { label: '警戒 / 保证', val: `${st.warn}m / ${st.ensure}m` },
            ],
            spec: {
              type: 'view',
              paddingLeft: 46, paddingRight: 16, paddingTop: 10, paddingBottom: 26,
              axis: { x: { title: false, labelFormatter: (v) => timeMap[Number(v)] ? timeMap[Number(v)].slice(0, 11) : '' }, y: { title: '水位(m)' } },
              interaction: { tooltip: { shared: true } },
              children: [
                { type: 'line', data, encode: { x: 'h', y: 'v' }, style: { stroke: '#165DFF', lineWidth: 2.2, lineDash: [6, 4] }, tooltip: { title: 't', items: [{ field: 'v', name: '预报水位', valueFormatter: (v) => `${v} m` }] } },
                { type: 'lineY', data: [{ y: st.warn }], encode: { y: 'y' }, style: { stroke: '#FF7D00', lineDash: [5, 3] }, tooltip: false },
                { type: 'lineY', data: [{ y: st.ensure }], encode: { y: 'y' }, style: { stroke: '#F53F3F', lineDash: [4, 3] }, tooltip: false },
              ],
            },
          }
        }
        if (p.kind === 'gate' || p.kind === 'pump') {
          const arr = p.kind === 'gate' ? (b.gateResults || []) : (b.pumpResults || [])
          const obj = arr.find((x) => x.key === p.key)
          if (!obj) return null
          const timeMap = {}
          obj.series.forEach((pt) => { timeMap[pt.relHour] = pt.short })
          const data = obj.series.filter((pt) => pt.relHour >= 0).map((pt) => ({ h: pt.relHour, v: pt.flow, t: pt.short }))
          return {
            title: obj.name,
            tag: p.kind === 'gate' ? `最大过闸 ${obj.maxFlow} m³/s` : `最大抽排 ${obj.maxFlow} m³/s`,
            tagColor: 'arcoblue',
            kpis: p.kind === 'gate'
              ? [
                { label: '最大过闸流量', val: `${obj.maxFlow} m³/s` },
                { label: '有效自排时长', val: `${obj.drainHrs} 小时` },
                { label: '累计自排量', val: `${obj.totalVol} 万m³` },
              ]
              : [
                { label: '最大抽排流量', val: `${obj.maxFlow} m³/s` },
                { label: '累计开机时长', val: `${obj.runHrs} 小时` },
                { label: '累计强排量', val: `${obj.totalVol} 万m³` },
              ],
            spec: {
              type: 'view',
              paddingLeft: 48, paddingRight: 16, paddingTop: 10, paddingBottom: 26,
              axis: { x: { title: false, labelFormatter: (v) => timeMap[Number(v)] ? timeMap[Number(v)].slice(0, 11) : '' }, y: { title: '流量(m³/s)' } },
              interaction: { tooltip: { shared: true } },
              children: [
                { type: 'area', data, encode: { x: 'h', y: 'v' }, style: { fill: p.kind === 'gate' ? '#009A29' : '#722ED1', fillOpacity: 0.16 }, tooltip: false },
                { type: 'line', data, encode: { x: 'h', y: 'v' }, style: { stroke: p.kind === 'gate' ? '#009A29' : '#722ED1', lineWidth: 2.2, lineDash: [6, 4] }, tooltip: { title: 't', items: [{ field: 'v', name: p.kind === 'gate' ? '过闸流量' : '抽排流量', valueFormatter: (v) => `${v} m³/s` }] } },
              ],
            },
          }
        }
        return null
      },
      allExpertLayersSelected() {
        return (this.expertLayerItems || []).length > 0 && this.expertLayerItems.every((item) => Boolean(this.layers[item.key]))
      },
      legendCounts() {
        const b = this.simBundle
        const res = { overDesign: 0, overFlood: 0, normal: 0 }
        const river = { overEnsure: 0, overWarn: 0, normal: 0 }
        const levee = { major: 0, high: 0, medium: 0, low: 0 }
        const gate = { open: 0, close: 0 }
        const pump = { run: 0, stop: 0 }
        const tide = { hasDrain: 0, noDrain: 0 }
        if (!b) return { res, river, levee, gate, pump, tide }
        ;(b.reservoirs || []).forEach((r) => {
          if (r.stats.riskStatus === '超设计') res.overDesign += 1
          else if (r.stats.riskStatus === '超汛限') res.overFlood += 1
          else res.normal += 1
        })
        ;(b.riverStations || []).forEach((st) => {
          if (Number(st.maxLevel) >= Number(st.ensure)) river.overEnsure += 1
          else if (Number(st.maxLevel) >= Number(st.warn)) river.overWarn += 1
          else river.normal += 1
        })
        ;(b.leveeSegments || []).forEach((lv) => {
          if (lv.risk === '重大风险') levee.major += 1
          else if (lv.risk === '较大风险') levee.high += 1
          else if (lv.risk === '一般风险') levee.medium += 1
          else levee.low += 1
        })
        ;(b.gateResults || []).forEach((g) => { if (Number(g.maxFlow || 0) > 0) gate.open += 1; else gate.close += 1 })
        ;(b.pumpResults || []).forEach((p) => { if (Number(p.maxFlow || 0) > 0) pump.run += 1; else pump.stop += 1 })
        ;(b.tideStations || []).forEach((td) => { if (Number(td.drainHrs || 0) > 0) tide.hasDrain += 1; else tide.noDrain += 1 })
        return { res, river, levee, gate, pump, tide }
      },
    },
    methods: {
      floodEventLabel(e) {
        const store = window.FieldTyphoonStore
        return store && typeof store.eventDisplayLabel === 'function' ? store.eventDisplayLabel(e) : ((e && e.name) || '')
      },
      layerIconSvg(k) { return M.layerIconSvg ? M.layerIconSvg(k) : '' },
      schemesForReservoir(name) { return P && P.schemesFor ? P.schemesFor('reservoir', name, this.presetStore) : [] },
      resSummary(r) { return P && P.summary ? P.summary(r) : '—' },
      resIssues(r) { return r && P && P.issues ? [...new Set(P.issues(r))] : [] },
      outflowPeakText(r) {
        const pts = r.outflowPoints || []
        if (!pts.length) return '—'
        const maxF = Math.max(...pts.map((p) => Number(p.flow || 0)))
        return `${S.round(maxF * Number(r.outflowScale || 1), 1)} m³/s`
      },
      outflowVolumeText(r) {
        const pts = r.outflowPoints || []
        if (!pts.length) return '—'
        const sum = pts.reduce((a, p) => a + Number(p.flow || 0), 0)
        return `${S.round((sum * Number(r.outflowStepHours || 1) * 3600) / 10000 * Number(r.outflowScale || 1), 2)} 万m³`
      },
      // 步骤脏态联动保护
      markStepDirty(fromStep) {
        if (fromStep <= 1) {
          if (this.stepDone[1]) this.stepStale[1] = true
          if (this.stepDone[2]) this.stepStale[2] = true
          if (this.stepDone[3]) this.stepStale[3] = true
        } else if (fromStep === 2) {
          if (this.stepDone[2]) this.stepStale[2] = true
          if (this.stepDone[3]) this.stepStale[3] = true
        } else if (fromStep === 3) {
          if (this.stepDone[3]) this.stepStale[3] = true
        }
      },
      onScopeChange() {
        if (S.isReservoirOnlyScope(this.cfg.scope) && this.currentStep === 3) this.currentStep = 2
        this.markStepDirty(1)
      },
      onRainSourceChange() {
        if (this.cfg.rainDataSource === '气象预报数据接入') {
          this.cfg.rainTotalMm = RAIN_FORECAST_MM[this.cfg.rainSource] || 128.4
        }
        this.rebuildHourlyRain()
      },
      onRainPatternChange() {
        this.cfg.evapDaily = calcEvapByPattern(this.cfg.rainPattern)
        this.rebuildHourlyRain()
      },
      rebuildHourlyRain() {
        this.cfg.hourlyRain = buildHourlyRainSeries(
          this.cfg.t0,
          this.cfg.leadHours,
          this.cfg.rainTotalMm,
          this.cfg.rainPattern,
          this.cfg.rainShiftDelta
        )
        this.markStepDirty(1)
      },
      applySoilPreset() {
        const key = this.cfg.soilPreset === 'humid' ? 'wet' : this.cfg.soilPreset
        const s = S.SOIL_PRESETS.find((x) => x.value === key) || S.SOIL_PRESETS[1]
        this.cfg.wu0 = s.wu0
        this.cfg.wl0 = s.wl0
        this.cfg.wd0 = s.wd0
        this.cfg.s0 = s.s0
        this.markStepDirty(1)
      },
      resetZoneWeights() {
        this.activeZoneWeights.forEach((z) => { z.coef = z.defaultCoef })
        this.markStepDirty(1)
        ArcoVue.Message.success('已恢复「预报计算参数」中的分区雨量默认权重')
      },
      openHourlyRainModal() {
        this.hourlyRainModal = {
          visible: true,
          rows: this.cfg.hourlyRain.map((r) => ({ ...r })),
          scaleAll: 1.0,
        }
      },
      applyHourlyRainScale() {
        const k = Number(this.hourlyRainModal.scaleAll || 1)
        this.hourlyRainModal.rows.forEach((r) => {
          r.rain = S.round(Math.max(0, Number(r.rain || 0) * k), 2)
          r.edited = true
        })
      },
      resetHourlyRainRows() {
        this.hourlyRainModal.rows = buildHourlyRainSeries(
          this.cfg.t0,
          this.cfg.leadHours,
          this.cfg.rainTotalMm,
          this.cfg.rainPattern,
          this.cfg.rainShiftDelta
        )
      },
      saveHourlyRainModal() {
        this.cfg.hourlyRain = this.hourlyRainModal.rows.map((r) => ({ ...r }))
        this.cfg.rainTotalMm = this.hourlyRainSum
        this.hourlyRainModal.visible = false
        this.markStepDirty(1)
        ArcoVue.Message.success(`已应用逐小时雨量过程（累计 ${this.hourlyRainSum} mm），请点击「试算本步」更新产汇流结果`)
      },
      // 构造当前专家入参对应的模拟 task/run 对象
      buildVirtualTaskAndRun() {
        const ev = this.events.find((e) => e.id === this.cfg.eventId) || { id: 'ty-5', name: '烟花' }
        const smh = this.cfg.reservoirs[0]
        const smhFlow = smh
          ? Number((smh.params && (smh.params.controlFlow || smh.params.maxDischarge)) || smh.preFlow || 80)
          : 80
        const avgEarly = this.cfg.pumps.length
          ? S.round(this.cfg.pumps.reduce((s, p) => s + (p.baselineStart - Number(p.startLevel)), 0) / this.cfg.pumps.length, 2)
          : 0
        const avgSurge = this.cfg.tides.length
          ? S.round(this.cfg.tides.reduce((s, td) => s + Number(td.surge || 0), 0) / this.cfg.tides.length, 2)
          : 0
        const vTask = {
          id: 'EXP-DRAFT',
          name: S.formatTaskName(ev.name, this.cfg.leadHours, this.effectiveCityRainMm, this.cfg.t0),
          eventId: ev.id,
          eventName: ev.name,
          scope: this.cfg.scope,
          t0: this.cfg.t0,
          leadHours: this.cfg.leadHours,
          stepHours: 1,
          rainSource: this.cfg.rainDataSource === '气象预报数据接入' ? `${this.cfg.rainSource}网格预报` : `人工填报（${this.cfg.rainPattern}）`,
          rainTotalMm: this.effectiveCityRainMm,
          soilPreset: this.cfg.soilPreset,
          evapDaily: this.cfg.evapDaily,
          stageT1: this.cfg.stageT1,
          stageT2: this.cfg.stageT2,
          districtUniformFactor: this.cfg.districtFactor,
          waterLevels: this.cfg.waterLevels,
          hotStartLabel: `实测水情同步（${this.cfg.t0.slice(11, 16)} 实况）`,
        }
        const vRun = {
          id: 'EXP-RUN',
          name: '专家分步试算',
          scope: this.cfg.scope,
          targetReservoirKey: this.cfg.scope === 'single-reservoir' ? this.cfg.targetReservoirKey : '',
          track: 'expert',
          calcKind: 'forward-manual',
          status: 'success',
          preReleaseFlow: smhFlow,
          pumpEarlyOffset: Math.max(-0.2, Math.min(0.6, avgEarly)),
          rainScaleDelta: Number(this.cfg.rainScaleDelta || 1.0),
          rainShiftDelta: Number(this.cfg.rainShiftDelta || 0),
          surgeDelta: avgSurge,
        }
        return { vTask, vRun }
      },
      // 分步试算核心方法（Step 1 / 2 / 3）
      switchStep1Cat(cat) {
        this.step1Cat = cat
        this.step1TablePage = 1
        const list = this.step1AllGroups[cat] || []
        if (list.length) this.step1SelectedKey = list[0].key
      },
      selectStep1Row(row) {
        if (!row) return
        this.step1SelectedKey = row.key
      },
      runCurrentStep() {
        if (this.currentStep === 2 && this.hardViolations.length) {
          ArcoVue.Message.error(this.hardViolations[0])
          return
        }
        this.isCalculating = true
        const step = this.currentStep
        setTimeout(() => {
          const { vTask, vRun } = this.buildVirtualTaskAndRun()
          this.simBundle = S.buildSimulationBundle(vTask, vRun)
          this.stepDone[step] = true
          this.stepStale[step] = false
          this.isCalculating = false
          this.resultStep = step
          this.resultOpen = true
          this.applyMapPresetForStep(step)
          const labels = {
            1: `Step 1 降雨与产汇流试算完成（余姚面雨量 ${this.effectiveCityRainMm} mm），请在左上角「试算成果」查看图表与分区统计`,
            2: this.cfg.scope === 'plain'
              ? 'Step 2 水库出库流量边界已就绪，可进入第 3 步平原河道试算'
              : 'Step 2 水库群调洪试算完成，请在左上角「试算成果」查看 4 库调洪指标与过程线',
            3: 'Step 3 平原河网试算完成，已展示 6 大重点站水位、重点闸泵最大流量及堤防潮位风险',
          }
          ArcoVue.Message.success(labels[step])
        }, 420)
      },
      applyMapPresetForStep(step) {
        if (step === 1) {
          this.layers.rainGrid = true
          this.layers.contour = true
          this.layers.reservoir = true
          this.layers.river = false
          this.layers.levee = false
          this.layers.gate = false
          this.layers.pump = false
          this.layers.tide = false
          this.legendOpen = false
        } else if (step === 2) {
          this.layers.rainGrid = false
          this.layers.contour = false
          this.layers.reservoir = true
          this.layers.river = false
          this.layers.levee = false
          this.layers.gate = false
          this.layers.pump = false
          this.layers.tide = false
          this.legendOpen = false
        } else {
          this.layers.rainGrid = false
          this.layers.contour = false
          this.layers.reservoir = this.cfg.scope !== 'plain'
          this.layers.river = true
          this.layers.levee = true
          this.layers.gate = true
          this.layers.pump = true
          this.layers.tide = true
          this.legendOpen = false
        }
        this.popup.visible = false
        this.renderMapOverlays()
      },
      goToStep(num) {
        if (num > 1 && !this.stepDone[1]) {
          ArcoVue.Message.warning('请先完成「第 1 步：降雨预报试算」')
          return
        }
        if (num === 3 && !this.stepDone[2]) {
          ArcoVue.Message.warning('请先完成「第 2 步：水库群调度试算」')
          return
        }
        this.currentStep = num
        if (this.stepDone[num]) {
          this.resultStep = num
          this.applyMapPresetForStep(num)
        }
      },
      goNextStep() {
        if (!this.stepDone[this.currentStep] || this.stepStale[this.currentStep]) {
          ArcoVue.Message.warning('请先点击「试算本步」获取最新试算结果后再进入下一步')
          return
        }
        if (this.currentStep < this.lastStepNum) {
          this.currentStep += 1
          if (this.stepDone[this.currentStep]) {
            this.resultStep = this.currentStep
            this.applyMapPresetForStep(this.currentStep)
          }
        }
      },
      // Step 2 水库预案与详细配置
      reloadPresetStore(showTip) {
        if (!P || !P.load) return
        this.presetStore = P.load()
        this.presets = loadDispatchSchemeOptions(this.presetStore)
        if (showTip) ArcoVue.Message.success('已同步最新调度预案')
      },
      applyPreset(presetId) {
        if (!P) return
        const store = P.load()
        if (!presetId || presetId === 'preset-current') {
          this.cfg.reservoirs.forEach((r) => {
            const spec = QUICK_RES_SPEC.find((s) => s.key === r.key) || { currentFlow: 50 }
            r.mode = 'flow'
            r.params = P.normalizeReservoirParams('flow', {
              controlFlow: spec.currentFlow,
              afterFloodLevel: Number(Number(r.floodLimit).toFixed(2)),
              maxProtectLevel: Number(Number(r.floodHigh).toFixed(2)),
            }, r.name)
            r.preFlow = spec.currentFlow
            r.sourceSchemeId = ''
            r.sourceSchemeName = '按现状调度（当前流量控制）'
          })
          this.cfg.gates = ALIGNED_GATES.map((g) => ({ ...g }))
          this.cfg.pumps = ALIGNED_PUMPS.map((p) => ({ ...p }))
          this.markStepDirty(2)
          this.markStepDirty(3)
          ArcoVue.Message.success('已恢复水库、水闸、泵站现状调度规则')
          return
        }
        const scenario = (store.scenarios || []).find((sc) => sc.id === presetId)
        if (scenario) {
          let matchedRes = 0
          let matchedGate = 0
          let matchedPump = 0
          this.cfg.reservoirs.forEach((r) => {
            const m = (scenario.members || []).find((x) => x.projectType === 'reservoir' && x.projectName === r.name)
            if (!m) return
            r.mode = m.mode
            r.params = P.normalizeReservoirParams(m.mode, m.params, r.name)
            r.sourceSchemeId = m.sourceSchemeId || ''
            r.sourceSchemeName = m.sourceSchemeName || scenario.name
            matchedRes += 1
          })
          ;(this.cfg.gates || []).forEach((g) => {
            const m = (scenario.members || []).find((x) => x.projectType === 'sluice' && x.projectName === g.name)
            if (!m) return
            const norm = P.normalizeGateParams ? P.normalizeGateParams(m.params, g.name) : m.params
            g.enabled = norm.enabled !== false
            g.opening = Number(norm.openLevel != null ? norm.openLevel : g.opening)
            g.holes = Number(norm.holes != null ? norm.holes : g.holes)
            matchedGate += 1
          })
          ;(this.cfg.pumps || []).forEach((p) => {
            const m = (scenario.members || []).find((x) => x.projectType === 'pump' && x.projectName === p.name)
            if (!m) return
            const norm = P.normalizePumpParams ? P.normalizePumpParams(m.params, p.name) : m.params
            p.enabled = norm.enabled !== false
            p.startLevel = Number(norm.startLevel != null ? norm.startLevel : p.startLevel)
            p.designFlow = Number(norm.designFlow != null ? norm.designFlow : p.designFlow)
            matchedPump += 1
          })
          this.markStepDirty(2)
          if (matchedGate || matchedPump) this.markStepDirty(3)
          ArcoVue.Message.success(`已带入联合预案「${scenario.name}」（同步 ${matchedRes} 座水库、${matchedGate} 座水闸、${matchedPump} 座泵站）`)
          return
        }
        const sc = (store.schemes || []).find((x) => x.id === presetId)
        if (sc && sc.projectType === 'reservoir') {
          const target = this.cfg.reservoirs.find((r) => r.name === sc.projectName)
          if (target) {
            target.mode = sc.mode
            target.params = P.normalizeReservoirParams(sc.mode, sc.params, target.name)
            target.sourceSchemeId = sc.id
            target.sourceSchemeName = sc.name
            this.markStepDirty(2)
            ArcoVue.Message.success(`已为「${target.name}」带入「${sc.name}」`)
          }
        }
      },
      openResEditor(r) {
        if (!r || !P) return
        this.reloadPresetStore(false)
        this.resEditorForm = P.clone(r)
        this.resEditorForm.params = P.normalizeReservoirParams(this.resEditorForm.mode, this.resEditorForm.params, this.resEditorForm.projectName)
        this.resEditorSchemeRef = r.sourceSchemeId || ''
        this.resEditorVisible = true
      },
      onEditorModeChange(mode) {
        if (!this.resEditorForm || !P) return
        this.resEditorForm.params = P.emptyParams('reservoir', mode, this.resEditorForm.projectName)
        this.resEditorSchemeRef = ''
        this.resEditorForm.sourceSchemeId = ''
        this.resEditorForm.sourceSchemeName = '自定义参数'
      },
      applyEditorScheme(schemeId) {
        if (!schemeId || !this.resEditorForm || !P) return
        const sc = this.schemesForReservoir(this.resEditorForm.projectName).find((x) => x.id === schemeId)
        if (!sc) return
        this.resEditorForm.mode = sc.mode
        this.resEditorForm.params = P.normalizeReservoirParams(sc.mode, sc.params, this.resEditorForm.projectName)
        this.resEditorForm.sourceSchemeId = sc.id
        this.resEditorForm.sourceSchemeName = sc.name
      },
      saveResEditor() {
        const f = this.resEditorForm
        if (!f) return
        const errs = this.resIssues(f)
        if (errs.length) {
          ArcoVue.Message.warning(errs[0])
          return
        }
        const idx = this.cfg.reservoirs.findIndex((r) => r.key === f.key)
        if (idx >= 0) this.cfg.reservoirs.splice(idx, 1, P.clone(f))
        this.resEditorVisible = false
        this.markStepDirty(2)
        ArcoVue.Message.success(`${f.projectName}调度规则已更新`)
      },
      openHourlyResModal(r) {
        const base = Number((r.params && r.params.controlFlow) || r.preFlow || 60)
        const rows = Array.from({ length: 12 }, (_, i) => ({
          hour: `起报 + ${i + 1}h`,
          stage: i < 6 ? '洪水前期预泄' : '过渡控泄',
          flow: base,
        }))
        this.hourlyResModal = { visible: true, title: `${r.name} · 逐小时控泄过程精编`, rows, bulkValue: base, targetRes: r }
      },
      applyBulkHourlyRes() {
        this.hourlyResModal.rows.forEach((row) => { row.flow = Number(this.hourlyResModal.bulkValue || 0) })
      },
      saveHourlyResModal() {
        const m = this.hourlyResModal
        if (m.targetRes && m.rows.length) {
          const avg = Math.round(m.rows.reduce((s, x) => s + Number(x.flow || 0), 0) / m.rows.length)
          m.targetRes.preFlow = avg
          if (m.targetRes.params && m.targetRes.params.controlFlow != null) m.targetRes.params.controlFlow = avg
          this.markStepDirty(2)
        }
        m.visible = false
        ArcoVue.Message.success('已应用逐小时控泄过程')
      },
      openOutflowEditor(r) {
        const aligned = alignOutflowPoints(r.outflowPoints, this.cfg.t0, this.cfg.leadHours, r.outflowStepHours || 1)
        this.outflowEditorSchemeRef = r.outflowSchemeId || ''
        this.outflowEditorForm = {
          resKey: r.key,
          name: r.name,
          schemeName: r.outflowSchemeName,
          source: r.outflowSource,
          timeWindowText: `${aligned.start} ~ ${aligned.end}`,
          stepHours: Number(r.outflowStepHours || 1),
          scaleFactor: Number(r.outflowScale || 1),
          points: aligned.points,
        }
        this.outflowEditorVisible = true
      },
      applyOutflowEditorScheme(schemeId) {
        const f = this.outflowEditorForm
        if (!f || !schemeId) return
        const sc = loadOutflowSchemesForRes(f.name).find((x) => x.id === schemeId)
        if (!sc) return
        const aligned = alignOutflowPoints(sc.points, this.cfg.t0, this.cfg.leadHours, sc.stepHours || 1)
        f.schemeName = sc.name
        f.source = sc.source || 'measured'
        f.stepHours = Number(sc.stepHours || 1)
        f.scaleFactor = Number(sc.scaleFactor || 1)
        f.points = aligned.points
        f.timeWindowText = `${aligned.start} ~ ${aligned.end}`
      },
      saveOutflowEditor() {
        const f = this.outflowEditorForm
        if (!f) return
        const r = this.cfg.reservoirs.find((x) => x.key === f.resKey)
        if (r) {
          r.outflowSchemeId = this.outflowEditorSchemeRef || ''
          r.outflowSchemeName = f.schemeName
          r.outflowSource = f.source
          r.outflowStepHours = Number(f.stepHours || 1)
          r.outflowScale = Number(f.scaleFactor || 1)
          r.outflowPoints = f.points.map((p) => ({ time: p.time, flow: Number(p.flow || 0) }))
          if (r.outflowPoints.length) {
            r.outflowTimeStart = r.outflowPoints[0].time
            r.outflowTimeEnd = r.outflowPoints[r.outflowPoints.length - 1].time
          }
          this.markStepDirty(2)
        }
        this.outflowEditorVisible = false
        ArcoVue.Message.success(`${f.name}出库流量方案已更新`)
      },
      // 最终确认生成方案 -> 写入任务 + 方案比选池 -> 跳转成果诊断中心
      openGenerateModal() {
        if (!this.canConfirmGenerate) {
          ArcoVue.Message.warning('请依次完成所有步骤的最新试算后再生成方案')
          return
        }
        const ev = this.events.find((e) => e.id === this.cfg.eventId) || { name: '烟花' }
        this.generateModal = {
          visible: true,
          name: S.formatTaskName(ev.name, this.cfg.leadHours, this.effectiveCityRainMm, this.cfg.t0),
          addToCompare: true,
        }
      },
      confirmGeneratePlan() {
        const name = String(this.generateModal.name || '').trim()
        if (!name) {
          ArcoVue.Message.warning('请填写方案名称')
          return
        }
        const ev = this.events.find((e) => e.id === this.cfg.eventId) || { id: 'ty-5', name: '烟花' }
        const { vRun } = this.buildVirtualTaskAndRun()
        const taskId = 'T-' + Date.now().toString().slice(-6)
        const runId = 'EXP-' + Date.now().toString().slice(-4)
        const scopeTagText = S.runScopeLabel({ scope: this.cfg.scope }, { scope: this.cfg.scope, targetReservoirKey: this.cfg.targetReservoirKey })
        const activeRes = this.expertVisibleReservoirs[0] || this.cfg.reservoirs[0]
        const newRun = {
          ...vRun,
          id: runId,
          name: S.formatRunName(this.cfg.scope, this.cfg.targetReservoirKey, this.cfg.t0, 1),
          scope: this.cfg.scope,
          targetReservoirKey: this.cfg.scope === 'single-reservoir' ? this.cfg.targetReservoirKey : '',
          track: 'expert',
          calcKind: 'forward-manual',
          status: 'success',
          isStale: false,
          pinned: true,
          inPool: true,
          reviewed: false,
          recommended: true,
          elapsedSec: 46,
          linkedOrderId: '',
          degraded: false,
          failReason: '',
          ruleChanges: [
            { target: 'Step 1 降雨预报', broughtIn: this.cfg.rainSource, edited: `余姚面雨量 ${this.effectiveCityRainMm}mm（${this.cfg.plainWeightMode === 'admin' ? '按行政区划' : '按河区'}权重，人工调整 ${this.hourlyRainEditedCount} 时段）`, confirmed: '已完成产汇流试算' },
            { target: 'Step 2 水库调度', broughtIn: activeRes.sourceSchemeName, edited: `${activeRes.name} ${this.resSummary(activeRes)}`, confirmed: '已完成调洪试算' },
            !S.isReservoirOnlyScope(this.cfg.scope)
              ? { target: 'Step 3 平原河道闸泵', broughtIn: '15座重点闸泵 + 5座潮位站', edited: `开启水闸 ${this.cfg.gates.filter((g) => g.enabled).length}/9 座、泵站 ${this.cfg.pumps.filter((p) => p.enabled).length}/6 座`, confirmed: '已完成河网演进试算' }
              : null,
          ].filter(Boolean),
        }
        const newTask = {
          id: taskId,
          name,
          eventId: ev.id,
          eventName: ev.name,
          scope: this.cfg.scope,
          t0: this.cfg.t0,
          leadHours: this.cfg.leadHours,
          stepHours: 1,
          seasonMode: '主汛期',
          rainSource: this.cfg.rainDataSource === '气象预报数据接入' ? `${this.cfg.rainSource}网格预报（累计 ${this.effectiveCityRainMm}mm）` : `人工填报（累计 ${this.effectiveCityRainMm}mm）`,
          rainTotalMm: this.effectiveCityRainMm,
          soilPreset: this.cfg.soilPreset,
          evapDaily: this.cfg.evapDaily,
          stageT1: this.cfg.stageT1,
          stageT2: this.cfg.stageT2,
          districtUniformFactor: this.cfg.districtFactor,
          waterLevels: this.cfg.waterLevels,
          hotStartLabel: `实测水情同步（${this.cfg.t0.slice(11, 16)} 实况）`,
          presetId: this.cfg.presetId,
          focusPinned: true,
          runs: [newRun],
        }
        const upRes = S.upsertTaskForForecast(this.state, newTask, newRun)
        S.saveState(this.state)
        this.generateModal.visible = false
        ArcoVue.Message.success('已生成专家调度方案并同步至预报调度任务，正在进入预报调度一体化')
        setTimeout(() => {
          location.href = S.navUrl('forecast2-diagnosis.html', upRes.task.id, upRes.run.id)
        }, 300)
      },
      // Leaflet 地图渲染（1:1 对齐一键模式：完整余姚边界高优先级图层 + 精确裁剪降雨/等值面 + 行政区划/河区 + 测距测面）
      goQuickMode() {
        location.href = S.navUrl('forecast2-quick.html')
      },
      toggleAllLayers() {
        const next = !this.allExpertLayersSelected
        ;(this.expertLayerItems || []).forEach((item) => {
          this.layers[item.key] = next
        })
        this.legendOpen = next
        if (next && (this.mapPanel === 'base' || this.mapPanel === 'tools')) {
          this.mapPanel = ''
          this.clearMeasure()
        }
        this.renderMapOverlays()
      },
      onLayerToggle(key) {
        if (this.layers && this.layers[key]) {
          this.legendOpen = true
          if (this.mapPanel === 'base' || this.mapPanel === 'tools') {
            this.mapPanel = ''
            this.clearMeasure()
          }
        }
        this.renderMapOverlays()
      },
      initMap() {
        const el = this.$refs.expertMap
        if (!el || !window.L || this._map) return
        const map = Vue.markRaw(L.map(el, { zoomControl: false, attributionControl: true, minZoom: 9, maxZoom: 17 }))
        L.control.zoom({ position: 'bottomright' }).addTo(map)
        map.setView(MAP_HOME.center, MAP_HOME.zoom)
        map.attributionControl.setPrefix(false)
        this._map = map
        if (typeof map.createPane === 'function' && typeof L.svg === 'function') {
          const rainPane = map.createPane('yuyaoRainPane')
          rainPane.style.zIndex = 390
          rainPane.style.pointerEvents = 'none'
          const rainRenderer = Vue.markRaw(L.svg({ pane: 'yuyaoRainPane' }))
          this._rainRenderer = rainRenderer
          if (typeof rainRenderer.on === 'function') rainRenderer.on('update', () => this.syncRainClip())
          this._rainGroup = Vue.markRaw(L.layerGroup().addTo(map))

          const boundPane = map.createPane('yuyaoBoundaryPane')
          boundPane.style.zIndex = 408
          boundPane.style.pointerEvents = 'none'
        }
        this._overlayGroup = Vue.markRaw(L.layerGroup().addTo(map))
        this.setBasemap(this.basemap)
        this.loadYuyaoBoundary()
        this.renderMapOverlays()
        setTimeout(() => { if (this._map) this._map.invalidateSize() }, 160)
      },
      setBasemap(key) {
        this.basemap = key
        if (!this._map || !window.L) return
        if (this._tile) { try { this._map.removeLayer(this._tile) } catch (_) { /* ignore */ } }
        const cfg = BASEMAPS[key] || BASEMAPS.basic
        if (cfg && cfg.url) {
          this._tile = Vue.markRaw(L.tileLayer(cfg.url, { subdomains: cfg.subdomains || ['1', '2', '3', '4'], maxZoom: 17, attribution: cfg.attribution || cfg.attr || '' }).addTo(this._map))
        }
      },
      applyYuyaoBoundaryGeo(geo) {
        if (!geo || !this._map || !window.L) return
        const rings = M.extractYuyaoRings ? M.extractYuyaoRings(geo) : []
        if (M.setYuyaoRings) M.setYuyaoRings(rings)
        if (this._boundaryLayer) {
          try { this._map.removeLayer(this._boundaryLayer) } catch (_) { /* ignore */ }
        }
        this._boundaryLayer = Vue.markRaw(L.geoJSON(geo, {
          pane: 'yuyaoBoundaryPane',
          style: { color: '#165DFF', weight: 2.4, opacity: 0.96, fillColor: '#165DFF', fillOpacity: 0.04 },
          interactive: false,
        }).addTo(this._map))
        if (this._rainRenderer && rings.length) {
          if (this._rainClipBoundary) {
            try { this._map.removeLayer(this._rainClipBoundary) } catch (_) { /* ignore */ }
          }
          this._rainClipBoundary = Vue.markRaw(L.polygon(rings, {
            pane: 'yuyaoRainPane',
            renderer: this._rainRenderer,
            interactive: false,
            stroke: false,
            fill: true,
            fillOpacity: 0,
          }).addTo(this._map))
          this.syncRainClip()
        }
      },
      loadYuyaoBoundary() {
        if (!this._map || !window.L) return
        const raw = window.PlainMapBoundaries
        if (raw && raw.city) {
          this.applyYuyaoBoundaryGeo(raw.city)
          return
        }
        if (typeof fetch !== 'function') return
        fetch('./data/yuyao-boundary.json')
          .then((r) => (r.ok ? r.json() : null))
          .then((geo) => {
            if (!geo || !this._map) return
            this.applyYuyaoBoundaryGeo(geo)
            this.renderMapOverlays()
          })
          .catch(() => {})
      },
      syncRainClip() {
        if (M.syncYuyaoRainClip && this._rainRenderer && this._rainClipBoundary) {
          M.syncYuyaoRainClip(this._rainRenderer, this._rainClipBoundary, 'expert-yuyao-rain-clip')
        }
      },
      resetMapView() {
        this.layersOpen = false
        this.legendOpen = false
        this.mapPanel = ''
        this.clearMeasure()
        if (this._map) this._map.setView(MAP_HOME.center, MAP_HOME.zoom)
      },
      toggleMapPanel(k) {
        if (k === 'layers') {
          this.layersOpen = !this.layersOpen
          if (this.layersOpen) this.legendOpen = true
          return
        }
        if (k === 'legend') {
          this.legendOpen = !this.legendOpen
          if (this.legendOpen) {
            this.mapPanel = ''
            this.clearMeasure()
          }
          return
        }
        this.legendOpen = false
        this.mapPanel = this.mapPanel === k ? '' : k
        if (this.mapPanel !== 'tools') this.clearMeasure()
      },
      clearMeasure() {
        this.measureMode = ''
        this.measureHint = ''
        this._measurePoints = []
        if (this._measureLayer && this._map) {
          try { this._map.removeLayer(this._measureLayer) } catch (_) { /* ignore */ }
          this._measureLayer = null
        }
        if (this._map && this._measureClickHandler) {
          this._map.off('click', this._measureClickHandler)
          this._measureClickHandler = null
        }
      },
      startMeasure(mode) {
        if (!this._map || !window.L) return
        this.clearMeasure()
        this.measureMode = mode
        this.measureHint = mode === 'area' ? '点击地图取样，至少 3 点后双击结束测面' : '点击地图取样，双击结束测距'
        this._measurePoints = []
        this._measureLayer = Vue.markRaw(L.layerGroup().addTo(this._map))
        this._measureClickHandler = (e) => {
          this._measurePoints.push([e.latlng.lat, e.latlng.lng])
          this._drawMeasure()
        }
        this._map.on('click', this._measureClickHandler)
        this._map.once('dblclick', (e) => {
          L.DomEvent.stop(e)
          this._finishMeasure()
        })
      },
      _drawMeasure() {
        if (!this._measureLayer || !window.L) return
        this._measureLayer.clearLayers()
        const pts = this._measurePoints || []
        pts.forEach((p) => {
          L.circleMarker(p, { radius: 4, color: '#165DFF', weight: 2, fillColor: '#fff', fillOpacity: 1 }).addTo(this._measureLayer)
        })
        if (pts.length < 2) return
        if (this.measureMode === 'area' && pts.length >= 3) {
          L.polygon(pts, { color: '#165DFF', weight: 2, fillColor: '#165DFF', fillOpacity: 0.14 }).addTo(this._measureLayer)
        } else {
          L.polyline(pts, { color: '#165DFF', weight: 2.5 }).addTo(this._measureLayer)
        }
      },
      _finishMeasure() {
        const pts = this._measurePoints || []
        if (this._map && this._measureClickHandler) {
          this._map.off('click', this._measureClickHandler)
          this._measureClickHandler = null
        }
        if (pts.length < 2) {
          this.measureHint = '点数不足，请重新点击测距或测面'
          return
        }
        if (this.measureMode === 'line') {
          let dist = 0
          for (let i = 1; i < pts.length; i += 1) {
            dist += this._map.distance(pts[i - 1], pts[i])
          }
          this.measureHint = dist >= 1000 ? `总长度：${(dist / 1000).toFixed(2)} km` : `总长度：${Math.round(dist)} m`
        } else if (pts.length >= 3) {
          let area = 0
          for (let i = 0; i < pts.length; i += 1) {
            const a = pts[i]
            const b = pts[(i + 1) % pts.length]
            area += (a[1] * Math.cos((a[0] * Math.PI) / 180) * 111.32) * (b[0] * 110.57) - (b[1] * Math.cos((b[0] * Math.PI) / 180) * 111.32) * (a[0] * 110.57)
          }
          this.measureHint = `估算面积：${Math.abs(area / 2).toFixed(2)} km²`
        }
      },
      renderRainLayers() {
        if (!this._rainGroup || !window.L) return
        this._rainGroup.clearLayers()
        const renderer = this._rainRenderer
        const rainVecOpts = renderer ? { pane: 'yuyaoRainPane', renderer } : {}

        // 河区面层（裁剪在余姚市界内渲染）
        if (this.layers.riverZoneArea && Array.isArray(M.RIVER_ZONE_POLYGONS)) {
          M.RIVER_ZONE_POLYGONS.forEach((z) => {
            L.polygon(z.ring, {
              ...rainVecOpts,
              color: z.color,
              weight: 1.6,
              dashArray: '5,4',
              fillColor: z.color,
              fillOpacity: 0.14,
              interactive: false,
            }).addTo(this._rainGroup)
            L.marker(z.center, {
              interactive: false,
              icon: L.divIcon({ className: 'f2-leaflet-pin-wrap', html: `<span class="f2-zone-map-label" style="border-color:${z.color};color:${z.color};">${z.name}</span>`, iconSize: [0, 0], iconAnchor: [24, 10] }),
            }).addTo(this._overlayGroup)
          })
        }

        if (!this.layers.rainGrid && !this.layers.contour) {
          this.syncRainClip()
          return
        }
        const mm = this.effectiveCityRainMm || 128.4
        const ratio = Math.max(0.2, mm / 128.4)
        if (this.layers.rainGrid && M.calcFieldRainMm && M.rainfallColor) {
          const latMin = 29.65, latMax = 30.36, lngMin = 120.86, lngMax = 121.48, step = 0.024
          for (let lat = latMin; lat < latMax; lat += step) {
            for (let lng = lngMin; lng < lngMax; lng += step) {
              const cLat = lat + step / 2
              const cLng = lng + step / 2
              if (M.cellIntersectsYuyao && !M.cellIntersectsYuyao(cLat, cLng, step, step)) continue
              const val = M.calcFieldRainMm(cLat, cLng, ratio)
              const fill = M.rainfallColor(val)
              if (!fill) continue
              L.rectangle([[lat, lng], [lat + step, lng + step]], { ...rainVecOpts, stroke: false, fillColor: fill, fillOpacity: 0.36, interactive: false }).addTo(this._rainGroup)
            }
          }
        }
        if (this.layers.contour && M.buildContourBands) {
          const bands = M.buildContourBands(ratio)
          bands.forEach((b) => {
            if (!Array.isArray(b.ring) || !b.ring.length) return
            L.polygon(b.ring, { ...rainVecOpts, color: b.color, weight: 1.5, opacity: 0.82, smoothFactor: 0.5, fillColor: b.color, fillOpacity: 0.22, interactive: false }).addTo(this._rainGroup)
          })
        }
        this.syncRainClip()
      },
      renderMapOverlays() {
        if (!this._overlayGroup || !window.L) return
        this._overlayGroup.clearLayers()
        this.renderRainLayers()
        const b = this.simBundle
        const markerHtml = M.stationMarkerHtml || (() => '')
        const showPanel = this.showInfoPanels

        // 行政区划图层（21 个余姚乡镇街道真实 GeoJSON 多边形 + 名称标注）
        if (this.layers.adminZone && window.PlainMapBoundaries && window.PlainMapBoundaries.towns) {
          L.geoJSON(window.PlainMapBoundaries.towns, {
            style: { color: '#4E5969', weight: 1.3, opacity: 0.78, dashArray: '4,3', fillColor: '#722ED1', fillOpacity: 0.05 },
            interactive: false,
            onEachFeature: (feature, layer) => {
              const nm = feature && feature.properties && feature.properties.name
              if (!nm || !layer.getBounds) return
              const c = layer.getBounds().getCenter()
              L.marker([c.lat, c.lng], {
                interactive: false,
                icon: L.divIcon({ className: 'f2-leaflet-pin-wrap', html: `<span class="f2-admin-map-label">${nm}</span>`, iconSize: [0, 0], iconAnchor: [18, 8] }),
              }).addTo(this._overlayGroup)
            },
          }).addTo(this._overlayGroup)
        }

        if (this.layers.riverZone) {
          if (GEO.mainRiverLine && GEO.mainRiverLine.length) {
            L.polyline(GEO.mainRiverLine, { color: '#165DFF', weight: 4, opacity: 0.8 }).addTo(this._overlayGroup)
          }
          ;(GEO.tributaries || []).forEach((line) => {
            L.polyline(line, { color: '#4080FF', weight: 2.2, opacity: 0.65, dashArray: '5,4' }).addTo(this._overlayGroup)
          })
        }

        if (this.layers.roads) {
          ;(GEO.roads || []).forEach((line) => {
            L.polyline(line, { color: '#86909C', weight: 2, opacity: 0.85 }).addTo(this._overlayGroup)
          })
        }

        if (this.layers.levee && GEO.leveeLines) {
          const segs = (b && b.leveeSegments) ? b.leveeSegments : []
          Object.keys(GEO.leveeLines).forEach((lvKey) => {
            const pts = GEO.leveeLines[lvKey]
            if (!pts || !pts.length) return
            const seg = segs.find((s) => s.key === lvKey) || segs[0]
            const col = seg ? (seg.riskColor || '#165DFF') : '#165DFF'
            const poly = L.polyline(pts, { color: col, weight: 3.8, dashArray: '8,4', opacity: 0.92 })
            if (seg) {
              poly.bindTooltip(`<div class="f2-levee-tip"><strong>${seg.name}（${seg.risk}）</strong><div>水位 ${seg.maxLevel}m · 最小超高 ${seg.freeboard}m</div></div>`, { sticky: true, direction: 'top', opacity: 1, className: 'f2-levee-tooltip' })
            }
            poly.addTo(this._overlayGroup)
          })
        }

        // 4 座重点水库
        if (this.layers.reservoir) {
          this.cfg.reservoirs.forEach((r) => {
            const coord = GEO.reservoirs[r.key]
            if (!coord) return
            const simR = b ? b.reservoirs.find((x) => x.spec.key === r.key) : null
            let badge = '待试算'
            let color = '#165DFF'
            let lines = [`起调水位：${Number(r.curLevel).toFixed(2)}m`, `调度模式：${this.modeLabel[r.mode] || r.mode}`]
            if (this.currentStep === 1 && this.stepDone[1] && !this.stepDone[2]) {
              const s1 = (this.step1AllGroups && this.step1AllGroups.reservoir || []).find((x) => x.key === r.key)
              badge = ''
              color = '#165DFF'
              const rainMm = s1 ? s1.rainTotal : (simR ? simR.stats.areaRain : 0)
              const peakQ = s1 ? s1.peakFlow : (simR ? simR.stats.inflowPeak : 0)
              const volWan = s1 ? s1.totalVolWan : (simR ? simR.stats.inflowVolume : 0)
              lines = [`库区面雨量：${rainMm}mm`, `天然入峰：${peakQ}m³/s`, `总入库水量：${volWan}万m³`]
            } else if (simR && this.stepDone[2]) {
              badge = simR.stats.riskStatus
              color = simR.stats.riskStatus === '超设计' ? '#F53F3F' : simR.stats.riskStatus === '超汛限' ? '#F7BA1E' : '#009A29'
              lines = [`最高水位：${simR.stats.maxLevel}m`, `最大出库：${simR.stats.outflowPeak}m³/s（削峰${simR.stats.peakReduction}%）`]
            }
            const html = markerHtml('reservoir', { name: r.name, badge, color, lines, active: this.popup.visible && this.popup.kind === 'reservoir' && this.popup.key === r.key, showPanel })
            const mk = L.marker(coord, { icon: L.divIcon({ className: 'f2-leaflet-pin-wrap', html, iconSize: [0, 0], iconAnchor: [0, 0] }) })
            mk.on('click', () => { if (this.simBundle) { this.popup = { visible: true, kind: 'reservoir', key: r.key }; this.renderMapOverlays() } else this.openResEditor(r) })
            mk.addTo(this._overlayGroup)
          })
        }

        if (S.isReservoirOnlyScope(this.cfg.scope)) return

        // 河道站（Step 3 试算后展示）
        if (this.layers.river && b && b.riverStations) {
          b.riverStations.forEach((st) => {
            const coord = GEO.rivers[st.key]
            if (!coord) return
            const isEnsure = Number(st.maxLevel) >= Number(st.ensure)
            const isWarn = !isEnsure && Number(st.maxLevel) >= Number(st.warn)
            const badge = isEnsure ? '超保证' : isWarn ? '超警戒' : '正常'
            const color = isEnsure ? '#F53F3F' : isWarn ? '#F7BA1E' : '#009A29'
            const lines = [`最高水位：${Number(st.maxLevel).toFixed(2)}m`, `峰现：${fmtShort(st.maxTime)}`]
            const html = markerHtml('river', { name: st.name, badge, color, lines, active: this.popup.visible && this.popup.kind === 'river' && this.popup.key === st.key, showPanel })
            const mk = L.marker(coord, { icon: L.divIcon({ className: 'f2-leaflet-pin-wrap', html, iconSize: [0, 0], iconAnchor: [0, 0] }) })
            mk.on('click', () => { this.popup = { visible: true, kind: 'river', key: st.key }; this.renderMapOverlays() })
            mk.addTo(this._overlayGroup)
          })
        }

        // 重点水闸（明确展示最大过闸流量！）
        if (this.layers.gate && b && b.gateResults) {
          b.gateResults.forEach((g) => {
            const coord = GEO.gates[g.key]
            if (!coord) return
            const open = Number(g.maxFlow || 0) > 0
            const html = markerHtml('gate', {
              name: g.name,
              badge: open ? '开启' : '关闭',
              color: open ? '#009A29' : '#3491FA',
              lines: [`最大过闸流量：${g.maxFlow} m³/s`, `自排量：${g.totalVol} 万m³`],
              active: this.popup.visible && this.popup.kind === 'gate' && this.popup.key === g.key,
              showPanel,
            })
            const mk = L.marker(coord, { icon: L.divIcon({ className: 'f2-leaflet-pin-wrap', html, iconSize: [0, 0], iconAnchor: [0, 0] }) })
            mk.on('click', () => { this.popup = { visible: true, kind: 'gate', key: g.key }; this.renderMapOverlays() })
            mk.addTo(this._overlayGroup)
          })
        }

        // 重点泵站（明确展示最大抽排流量！）
        if (this.layers.pump && b && b.pumpResults) {
          b.pumpResults.forEach((p) => {
            const coord = GEO.pumps[p.key]
            if (!coord) return
            const run = Number(p.maxFlow || 0) > 0
            const html = markerHtml('pump', {
              name: p.name,
              badge: run ? '运行' : '停运',
              color: run ? '#009A29' : '#3491FA',
              lines: [`最大抽排流量：${p.maxFlow} m³/s`, `强排量：${p.totalVol} 万m³`],
              active: this.popup.visible && this.popup.kind === 'pump' && this.popup.key === p.key,
              showPanel,
            })
            const mk = L.marker(coord, { icon: L.divIcon({ className: 'f2-leaflet-pin-wrap', html, iconSize: [0, 0], iconAnchor: [0, 0] }) })
            mk.on('click', () => { this.popup = { visible: true, kind: 'pump', key: p.key }; this.renderMapOverlays() })
            mk.addTo(this._overlayGroup)
          })
        }

        // 潮位站（统一 可自排 / 顶托）
        if (this.layers.tide && b && b.tideStations) {
          b.tideStations.forEach((td) => {
            const coord = GEO.tides[td.key]
            if (!coord) return
            const canDrain = Number(td.drainHrs || 0) > 0
            const html = markerHtml('tide', {
              name: td.name,
              badge: canDrain ? '可自排' : '顶托',
              color: canDrain ? '#0FC6C2' : '#FF7D00',
              lines: [`最高潮位：${Number(td.maxTide).toFixed(2)}m`, `自排/顶托：${td.drainHrs}h / ${td.backwaterHrs}h`],
              active: false,
              showPanel,
            })
            L.marker(coord, { icon: L.divIcon({ className: 'f2-leaflet-pin-wrap', html, iconSize: [0, 0], iconAnchor: [0, 0] }) }).addTo(this._overlayGroup)
          })
        }
      },
    },
    template: `
      <div class="container forecast2-quick-page">
        <div class="f2-quick-layout f2-quick-layout--page">
          <!-- 左侧全高地图试算结果画布（1:1 对齐一键模式高度与控件） -->
          <div class="f2-quick-map-pane is-expert-map" :class="{ 'is-layers-open': layersOpen }">
            <div ref="expertMap" class="f2-quick-map-canvas"></div>

            <!-- 左上角可展开/收起「试算成果」控件（紧贴缩放 +/- 下方） -->
            <button
              v-if="!resultOpen"
              type="button"
              class="f2-expert-results-fab"
              title="展开试算成果"
              @click="resultOpen = true; resultStep = currentStep"
            >
              <span class="f2-expert-results-fab-dot" :class="resultStatusTone"></span>
              <span class="f2-expert-results-fab-text">试算成果</span>
              <icon-right style="font-size:11px;" />
            </button>

            <section v-else class="f2-expert-results-panel" aria-label="试算成果面板">
              <div class="f2-expert-results-head">
                <a-space size="small" wrap>
                  <strong style="font-size:13px;">试算成果</strong>
                  <a-radio-group v-model="resultStep" type="button" size="mini">
                    <a-radio :value="1">1. 降雨入流</a-radio>
                    <a-radio :value="2" :disabled="!stepDone[2]">2. 水库调洪</a-radio>
                    <a-radio v-if="!isResOnlyScope" :value="3" :disabled="!stepDone[3]">3. 平原河道</a-radio>
                  </a-radio-group>
                </a-space>
                <a-button size="mini" type="text" @click="resultOpen = false">
                  <template #icon><icon-left /></template>
                  收起
                </a-button>
              </div>

              <div class="f2-expert-results-body">
                <!-- Step 1：各库区及各区域降雨与入流/产流图表及统计 -->
                <template v-if="resultStep === 1">
                  <div v-if="!stepDone[1]" style="padding:24px 12px;text-align:center;">
                    <div class="f2-sub-meta" style="margin-bottom:10px;">尚未执行「第 1 步 · 降雨预报试算」，试算后可在此查看各水库库区、河区与行政区划的降雨入流过程图及统计数据。</div>
                    <a-button type="primary" size="small" @click="currentStep = 1; runCurrentStep()">立即试算第 1 步</a-button>
                  </div>
                  <template v-else>
                    <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;flex-wrap:wrap;margin-bottom:8px;">
                      <a-radio-group :model-value="step1Cat" type="button" size="mini" @change="switchStep1Cat">
                        <a-radio value="reservoir">水库库区 (4)</a-radio>
                        <a-radio value="riverZone">河区 (6)</a-radio>
                        <a-radio value="admin">行政区划 ({{ step1AllGroups.admin.length }})</a-radio>
                      </a-radio-group>
                      <a-select
                        v-model="step1SelectedKey"
                        size="mini"
                        style="width:170px;"
                        :options="step1ActiveRows.map(x => ({ label: x.name, value: x.key }))"
                      />
                    </div>

                    <div v-if="step1ActiveItem" class="f2-expert-stat-row">
                      <div class="f2-expert-stat-card">
                        <span class="f2-sub-meta">累计面雨量</span>
                        <strong>{{ step1ActiveItem.rainTotal }} mm</strong>
                        <span class="f2-sub-meta">权重 ×{{ step1ActiveItem.coef.toFixed(2) }}</span>
                      </div>
                      <div class="f2-expert-stat-card">
                        <span class="f2-sub-meta">最大小时雨强</span>
                        <strong>{{ step1ActiveItem.maxRain }} mm/h</strong>
                        <span class="f2-sub-meta">{{ step1ActiveItem.maxRainTime }}</span>
                      </div>
                      <div class="f2-expert-stat-card">
                        <span class="f2-sub-meta">{{ step1Cat === 'reservoir' ? '天然入库洪峰' : '产汇流洪峰' }}</span>
                        <strong style="color:#b7791f;">{{ step1ActiveItem.peakFlow }} m³/s</strong>
                        <span class="f2-sub-meta">{{ step1ActiveItem.peakFlowTime }}</span>
                      </div>
                      <div class="f2-expert-stat-card">
                        <span class="f2-sub-meta">{{ step1Cat === 'reservoir' ? '总入库水量' : '总产流量' }}</span>
                        <strong style="color:#165DFF;">{{ step1ActiveItem.totalVolWan }} 万m³</strong>
                        <span class="f2-sub-meta">面积 {{ step1ActiveItem.areaKm2 }} km²</span>
                      </div>
                    </div>

                    <div v-if="step1RainFlowSpec" class="f2-expert-chart-card">
                      <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;flex-wrap:wrap;font-size:12px;margin-bottom:4px;">
                        <a-space size="small">
                          <strong>{{ step1ActiveItem ? step1ActiveItem.name : '' }} · 降雨（倒置）与{{ step1Cat === 'reservoir' ? '天然入库' : '产汇流' }}</strong>
                          <span class="f2-expert-chart-legend">
                            <span class="f2-expert-chart-legend-item"><i style="display:inline-block;width:9px;height:9px;border-radius:50%;background:#C9A90C;"></i>流量</span>
                            <span class="f2-expert-chart-legend-item"><i style="display:inline-block;width:12px;height:8px;border-radius:2px;background:#1AE5EC;"></i>雨量</span>
                          </span>
                        </a-space>
                        <span class="f2-sub-meta">左轴:流量(m³/s) / 右轴:雨量(mm)</span>
                      </div>
                      <forecast2-g2-chart :spec="step1RainFlowSpec" :height="218" aria-label="区域降雨入流过程图" />
                    </div>

                    <a-table
                      :data="step1PagedRows"
                      :bordered="true"
                      :pagination="false"
                      size="mini"
                      row-key="key"
                      :row-class="(rec) => rec.key === (step1ActiveItem && step1ActiveItem.key) ? 'f2-table-active-row' : ''"
                      @row-click="selectStep1Row"
                    >
                      <template #columns>
                        <a-table-column title="库区 / 区域" data-index="name" :width="106">
                          <template #cell="{ record }"><a-link style="white-space:nowrap;">{{ record.name }}</a-link></template>
                        </a-table-column>
                        <a-table-column title="权重" :width="50">
                          <template #cell="{ record }"><span style="white-space:nowrap;">{{ record.coef.toFixed(2) }}</span></template>
                        </a-table-column>
                        <a-table-column title="面雨量" :width="82">
                          <template #cell="{ record }"><strong style="white-space:nowrap;">{{ record.rainTotal }}mm</strong></template>
                        </a-table-column>
                        <a-table-column title="最大雨强" :width="88">
                          <template #cell="{ record }"><span style="white-space:nowrap;">{{ record.maxRain }}mm/h</span></template>
                        </a-table-column>
                        <a-table-column title="入流洪峰" :width="88">
                          <template #cell="{ record }"><strong style="color:#b7791f;white-space:nowrap;">{{ record.peakFlow }}m³/s</strong></template>
                        </a-table-column>
                        <a-table-column title="峰现时间" :width="96">
                          <template #cell="{ record }"><span style="white-space:nowrap;">{{ record.peakFlowTime }}</span></template>
                        </a-table-column>
                        <a-table-column title="总量" :width="84">
                          <template #cell="{ record }"><span style="white-space:nowrap;">{{ record.totalVolWan }}万m³</span></template>
                        </a-table-column>
                      </template>
                    </a-table>
                    <div v-if="step1ActiveRows.length > 6" style="display:flex;justify-content:flex-end;margin-top:6px;">
                      <a-pagination v-model:current="step1TablePage" :total="step1ActiveRows.length" :page-size="6" size="mini" simple show-total />
                    </div>
                  </template>
                </template>

                <!-- Step 2：水库群调洪试算成果 -->
                <template v-else-if="resultStep === 2 && simBundle">
                  <a-table
                    :data="simBundle.reservoirs"
                    :bordered="true"
                    :pagination="false"
                    size="mini"
                    row-key="name"
                    style="margin-bottom:10px;"
                    @row-click="(rec) => step2SelectedKey = rec.spec.key"
                  >
                    <template #columns>
                      <a-table-column title="水库" :width="96"><template #cell="{ record }"><a-link>{{ record.spec.name }}</a-link></template></a-table-column>
                      <a-table-column title="最高水位" :width="84"><template #cell="{ record }"><strong>{{ record.stats.maxLevel }}m</strong></template></a-table-column>
                      <a-table-column title="最大入/出库(m³/s)" :width="126"><template #cell="{ record }">{{ record.stats.inflowPeak }} / <strong>{{ record.stats.outflowPeak }}</strong></template></a-table-column>
                      <a-table-column title="削峰率" :width="68"><template #cell="{ record }">{{ record.stats.peakReduction }}%</template></a-table-column>
                      <a-table-column title="安全状态" :width="78">
                        <template #cell="{ record }">
                          <a-tag size="small" :color="record.stats.riskStatus === '超设计' ? 'red' : record.stats.riskStatus === '超汛限' ? 'orange' : 'green'">{{ record.stats.riskStatus }}</a-tag>
                        </template>
                      </a-table-column>
                    </template>
                  </a-table>
                  <div v-if="step2ActiveRes && step2ChartSpec" class="f2-expert-chart-card">
                    <div style="display:flex;align-items:center;justify-content:space-between;font-size:12px;margin-bottom:8px;">
                      <strong>{{ step2ActiveRes.spec.name }} · 出入库调洪过程对比</strong>
                      <a-select v-model="step2SelectedKey" size="mini" style="width:128px;" :options="simBundle.reservoirs.map(r => ({ label: r.spec.name, value: r.spec.key }))" />
                    </div>
                    <div class="f2-expert-stat-row">
                      <div class="f2-expert-stat-card">
                        <span class="f2-sub-meta">起报时间</span>
                        <strong style="font-size:12px;">{{ cfg.t0.slice(5) }}</strong>
                        <span class="f2-sub-meta">预见期 {{ cfg.leadHours }}h</span>
                      </div>
                      <div class="f2-expert-stat-card">
                        <span class="f2-sub-meta">实测起调水位 / 库容</span>
                        <strong>{{ Number(step2ActiveRes.stats.startLevel).toFixed(2) }} m</strong>
                        <span class="f2-sub-meta">库容 {{ step2ActiveRes.stats.startCapacity }} 万m³</span>
                      </div>
                      <div class="f2-expert-stat-card">
                        <span class="f2-sub-meta">预测最高水位 / 库容</span>
                        <strong :style="{ color: step2ActiveRes.stats.riskStatus === '超设计' ? '#F53F3F' : step2ActiveRes.stats.riskStatus === '超汛限' ? '#FF7D00' : '#009A29' }">
                          {{ Number(step2ActiveRes.stats.maxLevel).toFixed(2) }} m
                        </strong>
                        <span class="f2-sub-meta">库容 {{ step2ActiveRes.stats.peakCapacity != null ? step2ActiveRes.stats.peakCapacity : step2ActiveRes.stats.endCapacity }} 万m³ · {{ step2ActiveRes.stats.maxLevelTime }}</span>
                      </div>
                      <div class="f2-expert-stat-card">
                        <span class="f2-sub-meta">入/出库洪峰</span>
                        <strong style="font-size:13px;">{{ step2ActiveRes.stats.inflowPeak }} / {{ step2ActiveRes.stats.outflowPeak }}</strong>
                        <span class="f2-sub-meta">削峰 {{ step2ActiveRes.stats.peakReduction }}% · {{ step2ActiveRes.stats.peakReductionFlow }}m³/s</span>
                      </div>
                    </div>
                    <forecast2-g2-chart :spec="step2ChartSpec" :height="196" aria-label="水库调洪过程图" />
                    <div class="f2-expert-res-meta-bar">
                      <span>死水位 <strong>{{ step2ActiveRes.spec.deadLevel }} m</strong></span>
                      <span>汛限水位 <strong>{{ step2ActiveRes.spec.floodLimit }} m</strong></span>
                      <span>防洪高水位 <strong>{{ step2ActiveRes.spec.floodHigh }} m</strong></span>
                      <span>设计水位 <strong>{{ step2ActiveRes.spec.designLevel }} m</strong></span>
                      <span>校核水位 <strong>{{ step2ActiveRes.spec.checkLevel }} m</strong></span>
                      <span>安全泄量 <strong>{{ step2ActiveRes.spec.safeDischarge }} m³/s</strong></span>
                      <span>超汛限校核 <strong>{{ step2ActiveRes.stats.overFloodLimit }}</strong></span>
                    </div>
                  </div>
                </template>

                <!-- Step 3：平原河道与重点闸泵试算成果 -->
                <template v-else-if="resultStep === 3 && simBundle">
                  <a-tabs v-model:active-key="step3ResultTab" size="mini">
                    <a-tab-pane key="focus" title="6大重点水位站">
                      <div class="f2-expert-status-strip">
                        <span>重点站状态统计（共 <strong>{{ step3FocusSummary.total }}</strong> 站）：</span>
                        <span><a-tag size="mini" color="green">正常 {{ step3FocusSummary.normal }} 站</a-tag></span>
                        <span><a-tag size="mini" color="orange">超警戒 {{ step3FocusSummary.warn }} 站</a-tag> 最长 {{ step3FocusSummary.maxWarnHrs }}h</span>
                        <span><a-tag size="mini" color="red">超保证 {{ step3FocusSummary.ensure }} 站</a-tag> 最长 {{ step3FocusSummary.maxEnsureHrs }}h</span>
                      </div>
                      <a-table :data="simBundle.focusStations || []" :bordered="true" :pagination="false" size="mini" row-key="key">
                        <template #columns>
                          <a-table-column title="重点站" data-index="name" :width="72" />
                          <a-table-column title="最高" :width="58"><template #cell="{ record }"><strong>{{ Number(record.maxLevel).toFixed(2) }}m</strong></template></a-table-column>
                          <a-table-column title="警戒" :width="56"><template #cell="{ record }">{{ Number(record.warn).toFixed(2) }}m</template></a-table-column>
                          <a-table-column title="保证" :width="56"><template #cell="{ record }">{{ Number(record.ensure).toFixed(2) }}m</template></a-table-column>
                          <a-table-column title="峰现时间" data-index="maxTime" :width="84" />
                          <a-table-column title="超警/保历时" :width="96">
                            <template #cell="{ record }">
                              <span v-if="record.overEnsureHrs > 0" style="color:#F53F3F;">超保 {{ record.overEnsureHrs }}h / 警 {{ record.overWarnHrs }}h</span>
                              <span v-else-if="record.overWarnHrs > 0" style="color:#FF7D00;">超警 {{ record.overWarnHrs }}h</span>
                              <span v-else class="f2-sub-meta">未超警(0h)</span>
                            </template>
                          </a-table-column>
                          <a-table-column title="状态" :width="64">
                            <template #cell="{ record }">
                              <a-tag size="mini" :color="Number(record.maxLevel) >= Number(record.ensure) ? 'red' : Number(record.maxLevel) >= Number(record.warn) ? 'orange' : 'green'">
                                {{ Number(record.maxLevel) >= Number(record.ensure) ? '超保证' : Number(record.maxLevel) >= Number(record.warn) ? '超警戒' : '正常' }}
                              </a-tag>
                            </template>
                          </a-table-column>
                        </template>
                      </a-table>
                    </a-tab-pane>
                    <a-tab-pane key="gatepump" title="重点闸泵(最大流量)">
                      <a-table :data="step3GatePumpRows" :bordered="true" :pagination="{ pageSize: 7, simple: true }" size="mini" row-key="key">
                        <template #columns>
                          <a-table-column title="工程" data-index="name" :width="115" />
                          <a-table-column title="类型" data-index="kind" :width="62" />
                          <a-table-column title="最大流量" :width="105"><template #cell="{ record }"><strong>{{ record.maxFlow }} m³/s</strong></template></a-table-column>
                          <a-table-column title="累计排量" data-index="volWan" :width="95" />
                          <a-table-column title="累计时长" data-index="hours" :width="75" />
                        </template>
                      </a-table>
                    </a-tab-pane>
                    <a-tab-pane key="tidelv" title="堤防与潮位">
                      <a-table :data="simBundle.leveeSegments || []" :bordered="true" :pagination="false" size="mini" row-key="key">
                        <template #columns>
                          <a-table-column title="堤防段" data-index="name" :width="175" />
                          <a-table-column title="最高水位" :width="85"><template #cell="{ record }">{{ record.maxLevel }}m</template></a-table-column>
                          <a-table-column title="最小超高" :width="85"><template #cell="{ record }"><strong>{{ record.freeboard }}m</strong></template></a-table-column>
                          <a-table-column title="风险等级" :width="85"><template #cell="{ record }"><a-tag size="small" :color="record.riskColor">{{ record.risk }}</a-tag></template></a-table-column>
                        </template>
                      </a-table>
                    </a-tab-pane>
                  </a-tabs>
                </template>
              </div>
            </section>

            <!-- 地图点击浮窗（展示当前步骤对应的降雨/入库/调洪/河道/闸泵过程线） -->
            <div v-if="popupDetail" class="f2-expert-popup">
              <div style="display:flex;align-items:center;justify-content:space-between;margin-bottom:8px;">
                <a-space size="small">
                  <strong style="font-size:14px;">{{ popupDetail.title }}</strong>
                  <a-tag size="small" :color="popupDetail.tagColor">{{ popupDetail.tag }}</a-tag>
                </a-space>
                <a-button size="mini" type="text" @click="popup.visible = false; renderMapOverlays()">关闭</a-button>
              </div>
              <div style="display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:8px;margin-bottom:8px;">
                <div v-for="k in popupDetail.kpis" :key="k.label" style="padding:6px 8px;border-radius:4px;background:var(--color-fill-1);">
                  <div class="f2-sub-meta">{{ k.label }}</div>
                  <strong style="font-size:12px;">{{ k.val }}</strong>
                </div>
              </div>
              <forecast2-g2-chart :spec="popupDetail.spec" :height="195" :aria-label="popupDetail.title" />
            </div>

            <!-- 图层抽屉（含行政区划、河区与全选切换） -->
            <aside v-if="layersOpen" class="f2-map-dock f2-map-layers-panel" aria-label="图层">
              <div class="f2-map-panel-head f2-map-panel-head--flex">
                <span>图层</span>
                <button type="button" class="f2-layer-all-btn" @click="toggleAllLayers">{{ allExpertLayersSelected ? '取消全选' : '全选' }}</button>
              </div>
              <div class="f2-map-panel-body">
                <div class="f2-map-layer-grid">
                  <label v-for="item in expertLayerItems" :key="item.key" class="f2-map-layer-chk">
                    <input type="checkbox" v-model="layers[item.key]" @change="onLayerToggle(item.key)" />
                    <span class="f2-layer-name">
                      <span v-if="item.icon" class="f2-layer-icon" :class="item.iconClass" v-html="layerIconSvg(item.key)"></span>
                      {{ item.label }}
                    </span>
                  </label>
                </div>
                <div class="f2-map-layer-panel-switch">
                  <span>站点信息面板</span>
                  <a-switch v-model="showInfoPanels" size="small" @change="renderMapOverlays" />
                </div>
              </div>
            </aside>

            <!-- 底图切换 -->
            <aside v-if="mapPanel === 'base'" class="f2-map-panel" aria-label="底图">
              <div class="f2-map-panel-head">底图</div>
              <div class="f2-map-panel-body">
                <div class="f2-map-base-list" role="group" aria-label="底图类型">
                  <button type="button" :class="{ 'is-on': basemap === 'basic' }" @click="setBasemap('basic')">基础地图</button>
                  <button type="button" :class="{ 'is-on': basemap === 'satellite' }" @click="setBasemap('satellite')">卫星地图</button>
                </div>
              </div>
            </aside>

            <!-- 测距 / 测面工具（对齐一键模式） -->
            <aside v-if="mapPanel === 'tools'" class="f2-map-panel" aria-label="工具">
              <div class="f2-map-panel-head">工具</div>
              <div class="f2-map-panel-body">
                <div class="f2-map-measure">
                  <button type="button" :class="{ 'is-on': measureMode === 'line' }" @click="startMeasure('line')">测距</button>
                  <button type="button" :class="{ 'is-on': measureMode === 'area' }" @click="startMeasure('area')">测面</button>
                  <button type="button" @click="clearMeasure">清除</button>
                </div>
                <p v-if="measureHint" class="f2-map-measure-result">{{ measureHint }}</p>
              </div>
            </aside>

            <!-- 右下角协同图例 -->
            <aside v-if="legendOpen" class="f2-map-panel f2-map-legend-panel" aria-label="图例">
              <div class="f2-map-panel-head">图例</div>
              <div class="f2-map-panel-body f2-map-legend-list">
                <div v-if="layers.adminZone" class="f2-legend-row"><span><i class="f2-legend-swatch" style="background:rgba(114,46,209,0.10);border-color:#4E5969;border-style:dashed;"></i>行政区划（21 乡镇街道）</span></div>
                <div v-if="layers.riverZoneArea" class="f2-legend-row"><span><i class="f2-legend-swatch" style="background:rgba(22,93,255,0.16);border-color:#165DFF;border-style:dashed;"></i>河区（余姚 6 大水文河区）</span></div>
                <div v-if="layers.riverZone" class="f2-legend-row"><span><i class="f2-legend-line" style="border-top-color:#165DFF;"></i>姚江干支流</span></div>
                <div v-if="layers.roads" class="f2-legend-row"><span><i class="f2-legend-line" style="border-top-color:#86909C;"></i>路网</span></div>
                <div v-if="layers.reservoir" class="f2-legend-group">
                  <div class="f2-legend-row"><span class="f2-layer-name"><span class="f2-layer-icon is-res" v-html="layerIconSvg('reservoir')"></span>重点水库</span></div>
                  <div class="f2-legend-row"><span class="f2-legend-dot" style="background:#F53F3F;"></span>超设计 ({{ legendCounts.res.overDesign }})</div>
                  <div class="f2-legend-row"><span class="f2-legend-dot" style="background:#F7BA1E;"></span>超汛限 ({{ legendCounts.res.overFlood }})</div>
                  <div class="f2-legend-row"><span class="f2-legend-dot" style="background:#009A29;"></span>正常 ({{ legendCounts.res.normal }})</div>
                </div>
                <div v-if="layers.river" class="f2-legend-group">
                  <div class="f2-legend-row"><span class="f2-layer-name"><span class="f2-layer-icon is-river" v-html="layerIconSvg('river')"></span>河道站</span></div>
                  <div class="f2-legend-row"><span class="f2-legend-dot" style="background:#F53F3F;"></span>超保证 ({{ legendCounts.river.overEnsure }})</div>
                  <div class="f2-legend-row"><span class="f2-legend-dot" style="background:#F7BA1E;"></span>超警戒 ({{ legendCounts.river.overWarn }})</div>
                  <div class="f2-legend-row"><span class="f2-legend-dot" style="background:#009A29;"></span>正常 ({{ legendCounts.river.normal }})</div>
                </div>
                <div v-if="layers.levee" class="f2-legend-group">
                  <div class="f2-legend-row"><span class="f2-layer-name"><span class="f2-layer-icon is-levee" v-html="layerIconSvg('levee')"></span>堤防</span></div>
                  <div class="f2-legend-row"><span class="f2-legend-line" style="border-top-color:#F53F3F;border-top-style:dashed;"></span>重大风险 ({{ legendCounts.levee.major }})</div>
                  <div class="f2-legend-row"><span class="f2-legend-line" style="border-top-color:#FF7D00;border-top-style:dashed;"></span>较大风险 ({{ legendCounts.levee.high }})</div>
                  <div class="f2-legend-row"><span class="f2-legend-line" style="border-top-color:#F7BA1E;border-top-style:dashed;"></span>一般风险 ({{ legendCounts.levee.medium }})</div>
                  <div class="f2-legend-row"><span class="f2-legend-line" style="border-top-color:#165DFF;border-top-style:dashed;"></span>低风险 ({{ legendCounts.levee.low }})</div>
                </div>
                <div v-if="layers.gate" class="f2-legend-group">
                  <div class="f2-legend-row"><span class="f2-layer-name"><span class="f2-layer-icon is-gate" v-html="layerIconSvg('gate')"></span>重点水闸</span></div>
                  <div class="f2-legend-row"><span class="f2-legend-dot" style="background:#009A29;"></span>开启 ({{ legendCounts.gate.open }})</div>
                  <div class="f2-legend-row"><span class="f2-legend-dot" style="background:#3491FA;"></span>关闭 ({{ legendCounts.gate.close }})</div>
                </div>
                <div v-if="layers.pump" class="f2-legend-group">
                  <div class="f2-legend-row"><span class="f2-layer-name"><span class="f2-layer-icon is-pump" v-html="layerIconSvg('pump')"></span>重点泵站</span></div>
                  <div class="f2-legend-row"><span class="f2-legend-dot" style="background:#009A29;"></span>运行 ({{ legendCounts.pump.run }})</div>
                  <div class="f2-legend-row"><span class="f2-legend-dot" style="background:#3491FA;"></span>停运 ({{ legendCounts.pump.stop }})</div>
                </div>
                <div v-if="layers.tide" class="f2-legend-group">
                  <div class="f2-legend-row"><span class="f2-layer-name"><span class="f2-layer-icon is-tide" v-html="layerIconSvg('tide')"></span>潮位站</span></div>
                  <div class="f2-legend-row"><span class="f2-legend-dot" style="background:#0FC6C2;"></span>可自排 ({{ legendCounts.tide.hasDrain }})</div>
                  <div class="f2-legend-row"><span class="f2-legend-dot" style="background:#FF7D00;"></span>顶托 ({{ legendCounts.tide.noDrain }})</div>
                </div>
                <div v-if="layers.rainGrid || layers.contour" class="f2-legend-group f2-legend-group--wide">
                  <div class="f2-legend-row f2-legend-rain-title">降雨等级（mm）</div>
                  <div class="f2-legend-rain-grid">
                    <div v-for="rg in rainfallLegendItems" :key="rg.label" class="f2-legend-row">
                      <span class="f2-legend-swatch" :style="{ background: rg.color, borderColor: rg.color }"></span>{{ rg.label }}
                    </div>
                  </div>
                </div>
              </div>
            </aside>

            <!-- 底部地图工具条（1:1 对齐一键模式 5 按钮） -->
            <div class="f2-map-toolbar" role="toolbar" aria-label="地图工具">
              <button type="button" :class="{ 'is-on': layersOpen }" @click="toggleMapPanel('layers')"><i class="fa-solid fa-layer-group"></i><span>图层</span></button>
              <button type="button" :class="{ 'is-on': mapPanel === 'base' }" @click="toggleMapPanel('base')"><i class="fa-solid fa-map"></i><span>底图</span></button>
              <button type="button" :class="{ 'is-on': mapPanel === 'tools' }" @click="toggleMapPanel('tools')"><i class="fa-solid fa-wrench"></i><span>工具</span></button>
              <button type="button" @click="resetMapView"><i class="fa-solid fa-crosshairs"></i><span>复位</span></button>
              <button type="button" :class="{ 'is-on': legendOpen }" @click="toggleMapPanel('legend')"><i class="fa-solid fa-list"></i><span>图例</span></button>
            </div>
          </div>

          <!-- 右侧三步递进式分步试算设置面板（对齐一键模式整体高度） -->
          <div class="f2-quick-side-pane" style="width:440px;">
            <div class="f2-quick-side-head">
              <a-space size="mini">
                <strong style="font-size:14px;">方案制作(专家)</strong>
                <a-tag size="small" color="purple">分步精算</a-tag>
              </a-space>
              <a-button size="mini" type="outline" @click="goQuickMode">
                <template #icon><icon-send /></template>
                切换方案制作(简易)
              </a-button>
            </div>

            <!-- 三步进度切换条 -->
            <div class="f2-expert-step-bar" :class="{ 'is-two': stepsMeta.length === 2 }">
              <button
                v-for="st in stepsMeta"
                :key="st.num"
                type="button"
                class="f2-expert-step-btn"
                :class="{
                  'is-active': currentStep === st.num,
                  'is-done': stepDone[st.num] && !stepStale[st.num],
                  'is-stale': stepStale[st.num],
                }"
                @click="goToStep(st.num)"
              >
                <span class="f2-expert-step-title">
                  <span>{{ st.title }}</span>
                  <icon-check-circle-fill v-if="stepDone[st.num] && !stepStale[st.num]" style="color:#009A29;font-size:13px;" />
                  <icon-exclamation-circle-fill v-else-if="stepStale[st.num]" style="color:#FF7D00;font-size:13px;" />
                </span>
                <span class="f2-expert-step-sub">{{ st.sub }}</span>
              </button>
            </div>

            <!-- 步骤表单主体（可滚动） -->
            <div class="f2-quick-side-body" style="padding:12px 14px;overflow-y:auto;">
              <a-alert v-if="hardViolations.length" type="error" :closable="false" style="margin-bottom:10px;">
                <strong>存在物理硬约束超限：</strong>{{ hardViolations[0] }}
              </a-alert>

              <!-- ==================== STEP 1：降雨预报参数设置试算 ==================== -->
              <div v-if="currentStep === 1">
                <a-form layout="vertical" size="small">
                  <a-row :gutter="10">
                    <a-col :span="24">
                      <a-form-item label="调度范围">
                        <a-radio-group v-model="cfg.scope" type="button" size="small" style="width:100%;" @change="onScopeChange">
                          <a-radio value="coupled">联合调度</a-radio>
                          <a-radio value="reservoir">水库群</a-radio>
                          <a-radio value="plain">平原河网</a-radio>
                        </a-radio-group>
                      </a-form-item>
                    </a-col>
                    <a-col v-if="cfg.scope === 'single-reservoir'" :span="24">
                      <a-form-item label="目标水库">
                        <a-select v-model="cfg.targetReservoirKey" @change="markStepDirty(2)">
                          <a-option v-for="r in cfg.reservoirs" :key="r.key" :value="r.key">{{ r.name }}</a-option>
                        </a-select>
                      </a-form-item>
                    </a-col>
                    <a-col :span="24">
                      <a-form-item label="关联洪水场次">
                        <a-select v-model="cfg.eventId" :options="events.map(e => ({ label: floodEventLabel(e), value: e.id }))" @change="markStepDirty(1)" />
                      </a-form-item>
                    </a-col>
                    <a-col :span="12">
                      <a-form-item label="起报时间">
                        <a-input v-model="cfg.t0" @change="rebuildHourlyRain" />
                      </a-form-item>
                    </a-col>
                    <a-col :span="12">
                      <a-form-item label="未来预见期">
                        <a-select v-model="cfg.leadHours" @change="rebuildHourlyRain">
                          <a-option :value="24">24 小时（1天）</a-option>
                          <a-option :value="48">48 小时（2天）</a-option>
                          <a-option :value="72">72 小时（3天）</a-option>
                        </a-select>
                      </a-form-item>
                    </a-col>
                  </a-row>

                  <a-divider orientation="left" style="margin:6px 0 10px;">降雨输入与逐时微调</a-divider>
                  <a-row :gutter="10">
                    <a-col :span="12">
                      <a-form-item label="降雨数据来源">
                        <a-select v-model="cfg.rainDataSource" @change="onRainSourceChange">
                          <a-option value="气象预报数据接入">气象预报数据接入</a-option>
                          <a-option value="人工填报">人工填报</a-option>
                        </a-select>
                      </a-form-item>
                    </a-col>
                    <a-col :span="12" v-if="cfg.rainDataSource === '气象预报数据接入'">
                      <a-form-item label="预报气象源">
                        <a-select v-model="cfg.rainSource" @change="onRainSourceChange">
                          <a-option value="宁波气象">宁波气象</a-option>
                          <a-option value="浙江气象">浙江气象</a-option>
                        </a-select>
                      </a-form-item>
                    </a-col>
                    <a-col :span="12" v-else>
                      <a-form-item label="降雨雨型">
                        <a-select v-model="cfg.rainPattern" :options="rainPatternOptions" @change="onRainPatternChange" />
                      </a-form-item>
                    </a-col>
                    <a-col :span="8">
                      <a-form-item label="基准面雨量(mm)">
                        <a-input-number v-model="cfg.rainTotalMm" :disabled="cfg.rainDataSource === '气象预报数据接入'" :min="0" :max="800" :step="5" :precision="1" @change="rebuildHourlyRain" />
                      </a-form-item>
                    </a-col>
                    <a-col :span="8">
                      <a-form-item>
                        <template #label>
                          <span>雨强系数</span>
                          <a-tooltip content="纵向缩放各时段雨强与总降雨量（如 1.20 表示暴雨偏强 20%，0.80 表示偏弱 20%）">
                            <icon-question-circle style="margin-left:3px;color:var(--color-text-3);cursor:help;" />
                          </a-tooltip>
                        </template>
                        <a-input-number v-model="cfg.rainScaleDelta" :min="0.5" :max="2.0" :step="0.05" :precision="2" @change="markStepDirty(1)" />
                      </a-form-item>
                    </a-col>
                    <a-col :span="8">
                      <a-form-item>
                        <template #label>
                          <span>雨峰平移(h)</span>
                          <a-tooltip content="横向提前（负值）或推迟（正值）主雨峰到达时刻，不改变总雨量，用于检验暴雨洪峰与外江高潮位遭遇影响">
                            <icon-question-circle style="margin-left:3px;color:var(--color-text-3);cursor:help;" />
                          </a-tooltip>
                        </template>
                        <a-input-number v-model="cfg.rainShiftDelta" :min="-6" :max="6" :step="1" @change="rebuildHourlyRain" />
                      </a-form-item>
                    </a-col>
                  </a-row>

                  <div class="f2-opt-card" style="background:var(--color-fill-1);margin-bottom:10px;">
                    <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;">
                      <div>
                        <strong style="font-size:12px;">逐小时雨量过程（共 {{ cfg.hourlyRain.length }} 时段）</strong>
                        <div class="f2-sub-meta">加权后余姚总面雨量 <strong>{{ effectiveCityRainMm }} mm</strong><span v-if="hourlyRainEditedCount">（已人工微调 {{ hourlyRainEditedCount }} 个时段）</span></div>
                      </div>
                      <a-button size="mini" type="outline" @click="openHourlyRainModal">
                        <template #icon><icon-edit /></template>
                        编辑逐时雨量
                      </a-button>
                    </div>
                  </div>

                  <!-- 平原分区降雨分配权重（按河区 / 按行政区划，默认值来自预报计算参数） -->
                  <div class="f2-opt-card" style="margin-bottom:10px;">
                    <div class="f2-opt-card-head">
                      <strong style="font-size:12px;">平原降雨分配权重</strong>
                      <a-space size="mini">
                        <a-radio-group v-model="cfg.plainWeightMode" type="button" size="mini" @change="markStepDirty(1)">
                          <a-radio value="riverZone">按河区(6)</a-radio>
                          <a-radio value="admin">按行政区划({{ cfg.adminWeights.length }})</a-radio>
                        </a-radio-group>
                        <a-button size="mini" type="text" @click="resetZoneWeights">恢复默认</a-button>
                      </a-space>
                    </div>
                    <div class="f2-sub-meta" style="margin-bottom:6px;">默认值读取自「预报计算参数 · 区域雨量默认系数」，可按分区微调：</div>
                    <div class="f2-weight-list">
                      <div v-for="z in activeZoneWeights" :key="z.id" class="f2-weight-item">
                        <div style="min-width:0;">
                          <div style="font-weight:500;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">{{ z.name }}</div>
                          <div class="f2-sub-meta">{{ (hourlyRainSum * Number(cfg.rainScaleDelta || 1) * Number(z.coef || 1)).toFixed(1) }}mm</div>
                        </div>
                        <a-input-number v-model="z.coef" size="mini" hide-button :min="0.3" :max="2.5" :step="0.05" :precision="2" style="width:62px;" @change="markStepDirty(1)" />
                      </div>
                    </div>
                  </div>

                  <!-- 下垫面土壤墒情与蒸发（仅水库参与时） -->
                  <div v-if="cfg.scope !== 'plain'" class="f2-opt-card" style="margin-bottom:10px;">
                    <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;">
                      <div>
                        <strong style="font-size:12px;">下垫面土壤墒情与蒸发（水库产汇流）</strong>
                        <div class="f2-sub-meta">日均蒸发 {{ cfg.evapDaily }} mm/d（随雨型自动联动）</div>
                      </div>
                      <a-select v-model="cfg.soilPreset" :options="soilStateOptions" size="mini" style="width:130px;" @change="applySoilPreset" />
                    </div>
                    <div style="margin-top:6px;">
                      <a-button size="mini" type="text" style="padding:0;" @click="showSoilDetail = !showSoilDetail">
                        {{ showSoilDetail ? '收起三层蓄水精调' : '展开三层蓄水与蒸发精调' }}
                      </a-button>
                    </div>
                    <a-row v-if="showSoilDetail" :gutter="8" style="margin-top:6px;">
                      <a-col :span="8"><div class="f2-sub-meta">上层WU0</div><a-input-number v-model="cfg.wu0" size="mini" @change="markStepDirty(1)" /></a-col>
                      <a-col :span="8"><div class="f2-sub-meta">下层WL0</div><a-input-number v-model="cfg.wl0" size="mini" @change="markStepDirty(1)" /></a-col>
                      <a-col :span="8"><div class="f2-sub-meta">蒸发(mm/d)</div><a-input-number v-model="cfg.evapDaily" size="mini" :step="0.2" :precision="1" @change="markStepDirty(1)" /></a-col>
                    </a-row>
                  </div>

                  <div class="f2-opt-card" style="background:var(--color-fill-1);">
                    <div style="font-size:12px;margin-bottom:4px;">
                      调度三期分界：前期 <strong>{{ cfg.stageT1 }}h</strong> ｜ 洪水期 <strong>{{ cfg.stageT2 - cfg.stageT1 }}h</strong> ｜ 后期 <strong>{{ cfg.leadHours - cfg.stageT2 }}h</strong>
                    </div>
                    <a-row :gutter="8">
                      <a-col :span="12"><a-slider v-model="cfg.stageT1" :min="4" :max="Math.max(8, cfg.stageT2 - 4)" @change="markStepDirty(2)" /></a-col>
                      <a-col :span="12"><a-slider v-model="cfg.stageT2" :min="Math.min(cfg.leadHours - 8, cfg.stageT1 + 4)" :max="cfg.leadHours - 4" @change="markStepDirty(2)" /></a-col>
                    </a-row>
                  </div>
                </a-form>
              </div>

              <!-- ==================== STEP 2：水库群调度设置试算 ==================== -->
              <div v-if="currentStep === 2">
                <a-alert v-if="stepStale[2]" type="warning" :closable="false" style="margin-bottom:10px;">
                  Step 1 降雨或本步规则已修改，请重新点击下方「试算本步」刷新水库调洪结果。
                </a-alert>

                <template v-if="cfg.scope === 'plain'">
                  <a-alert type="info" :closable="false" style="margin-bottom:10px;">
                    平原河网调度下，水库不参与调洪，仅设定 4 座水库的<strong>出库流量方案</strong>作为下游来水边界。
                  </a-alert>
                  <div v-for="r in cfg.reservoirs" :key="'of-' + r.key" class="f2-quick-gp-card">
                    <div style="display:flex;align-items:center;justify-content:space-between;margin-bottom:6px;">
                      <a-space size="mini">
                        <strong>{{ r.name }}</strong>
                      </a-space>
                      <a-button size="mini" type="outline" @click="openOutflowEditor(r)">
                        <template #icon><icon-edit /></template>
                        详细配置
                      </a-button>
                    </div>
                    <div class="f2-quick-res-kv">
                      <div class="f2-quick-res-kv-row"><span class="f2-quick-res-kv-label">出库方案</span><span class="f2-quick-res-kv-val">{{ r.outflowSchemeName }}</span></div>
                      <div class="f2-quick-res-kv-row"><span class="f2-quick-res-kv-label">峰值下泄</span><span class="f2-quick-res-kv-val">{{ outflowPeakText(r) }}（×{{ Number(r.outflowScale || 1).toFixed(2) }}）</span></div>
                      <div class="f2-quick-res-kv-row"><span class="f2-quick-res-kv-label">总下泄水量</span><span class="f2-quick-res-kv-val"><strong>{{ outflowVolumeText(r) }}</strong></span></div>
                    </div>
                  </div>
                </template>

                <template v-else>
                  <div style="display:flex;align-items:center;gap:8px;margin-bottom:10px;">
                    <a-select v-model="cfg.presetId" size="small" style="flex:1;" @change="applyPreset">
                      <a-option v-for="p in presets" :key="p.id" :value="p.id">{{ p.name }}</a-option>
                    </a-select>
                    <a-button size="small" @click="reloadPresetStore(true)">刷新预案</a-button>
                  </div>

                  <div v-for="r in expertVisibleReservoirs" :key="r.key" class="f2-quick-gp-card">
                    <div style="display:flex;align-items:center;justify-content:space-between;margin-bottom:6px;gap:4px;">
                      <a-space size="mini">
                        <strong>{{ r.name }}</strong>
                        <a-tag size="small" color="arcoblue">{{ modeLabel[r.mode] || r.mode }}</a-tag>
                      </a-space>
                      <a-space size="mini">
                        <a-button size="mini" type="text" @click="openHourlyResModal(r)">逐时精编</a-button>
                        <a-button size="mini" type="outline" @click="openResEditor(r)">
                          <template #icon><icon-edit /></template>
                          详细配置
                        </a-button>
                      </a-space>
                    </div>
                    <div class="f2-quick-res-kv">
                      <div class="f2-quick-res-kv-row"><span class="f2-quick-res-kv-label">起调水位</span><span class="f2-quick-res-kv-val">{{ Number(r.curLevel).toFixed(2) }} m（汛限 {{ r.floodLimit }} m）</span></div>
                      <div class="f2-quick-res-kv-row"><span class="f2-quick-res-kv-label">引用预案</span><span class="f2-quick-res-kv-val">{{ r.sourceSchemeName || '自定义参数' }}</span></div>
                      <div class="f2-quick-res-kv-row"><span class="f2-quick-res-kv-label">调度参数</span><span class="f2-quick-res-kv-val">{{ resSummary(r) }}</span></div>
                    </div>
                    <a-row :gutter="8" style="margin-top:6px;">
                      <a-col :span="12">
                        <div class="f2-sub-meta">洪水期最大下泄(m³/s)</div>
                        <a-input-number v-model="r.duringMaxOut" size="mini" :min="0" :max="r.safeDischarge * 2" :step="5" @change="markStepDirty(2)" />
                      </a-col>
                      <a-col :span="12">
                        <div class="f2-sub-meta">后期目标回蓄(m)</div>
                        <a-input-number v-model="r.postTargetLevel" size="mini" :step="0.05" :precision="2" @change="markStepDirty(2)" />
                      </a-col>
                    </a-row>
                  </div>
                </template>
              </div>

              <!-- ==================== STEP 3：平原河道设置试算 ==================== -->
              <div v-if="currentStep === 3">
                <a-alert type="info" :closable="false" style="margin-bottom:10px;">
                  已自动承接 Step 1 平原分区降雨产流与 Step 2 四库出库过程，以下配置平原闸泵、外江潮位与河道初态。
                </a-alert>

                <a-tabs v-model:active-key="step3Tab" size="small">
                  <a-tab-pane key="gatepump" title="重点闸泵">
                    <div v-for="item in gatePumpList" :key="item.kind + '-' + item.row.key" class="f2-quick-gp-card">
                      <div class="f2-quick-gp-head">
                        <strong class="f2-quick-gp-name">{{ item.row.name }}</strong>
                        <span class="f2-sub-meta">{{ item.kind === 'gate' ? ('可用 ' + item.row.availHoles + '/' + item.row.totalHoles + '孔') : ('可用 ' + item.row.availUnits + '/' + item.row.totalUnits + '台') }}</span>
                      </div>
                      <div v-if="item.row.statusText" class="f2-quick-gp-status">
                        <span v-for="(part, idx) in item.row.statusText.split(' ')" :key="idx" class="f2-quick-gp-status-item">{{ part }}</span>
                      </div>
                      <div class="f2-quick-gp-controls">
                        <a-radio-group v-model="item.row.enabled" class="f2-quick-gp-switch" type="button" @change="markStepDirty(3)">
                          <a-radio :value="true">开</a-radio>
                          <a-radio :value="false">关</a-radio>
                        </a-radio-group>
                        <template v-if="item.row.enabled && item.kind === 'pump'">
                          <a-input-number v-model="item.row.startLevel" class="f2-quick-gp-input" hide-button :min="0" :max="6" :step="0.1" :precision="1" @change="markStepDirty(3)"><template #suffix>(m)开</template></a-input-number>
                          <a-input-number v-model="item.row.designFlow" class="f2-quick-gp-input f2-quick-gp-input--flow" hide-button :min="0" :max="300" :step="5" @change="markStepDirty(3)"><template #suffix>m³/s</template></a-input-number>
                        </template>
                        <template v-else-if="item.row.enabled && item.kind === 'gate'">
                          <a-input-number v-model="item.row.opening" class="f2-quick-gp-input" hide-button :min="0" :max="6" :step="0.1" :precision="1" @change="markStepDirty(3)"><template #suffix>(m)开</template></a-input-number>
                          <a-input-number v-model="item.row.holes" class="f2-quick-gp-input f2-quick-gp-input--holes" hide-button :min="0" :max="item.row.availHoles" :step="1" @change="markStepDirty(3)"><template #suffix>孔</template></a-input-number>
                        </template>
                      </div>
                    </div>
                  </a-tab-pane>

                  <a-tab-pane key="tide" title="边界潮位">
                    <div v-for="td in cfg.tides" :key="td.key" class="f2-opt-card">
                      <div class="f2-opt-card-head">
                        <strong>{{ td.name }}</strong>
                        <span class="f2-sub-meta">天文潮峰 {{ td.astroPeak.toFixed(2) }} m</span>
                      </div>
                      <a-row :gutter="8">
                        <a-col :span="12">
                          <div class="f2-sub-meta">数据来源</div>
                          <a-select v-model="td.dataSource" :options="tideSourceOptions" size="mini" @change="markStepDirty(3)" />
                        </a-col>
                        <a-col :span="12">
                          <div class="f2-sub-meta">增水修正（m）</div>
                          <a-input-number v-model="td.surge" size="mini" :min="-0.5" :max="1.2" :step="0.05" :precision="2" @change="markStepDirty(3)" />
                        </a-col>
                      </a-row>
                    </div>
                  </a-tab-pane>

                  <a-tab-pane key="river" title="河道初态与片区">
                    <div class="f2-opt-card" style="margin-bottom:10px;background:var(--color-fill-1);">
                      <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;">
                        <span style="font-size:12px;font-weight:600;">平原 12 片区产流统一修正系数</span>
                        <a-input-number v-model="cfg.districtFactor" size="mini" :min="0.5" :max="2.0" :step="0.05" :precision="2" style="width:96px;" @change="markStepDirty(3)" />
                      </div>
                    </div>
                    <div class="f2-weight-list" style="max-height:360px;">
                      <div v-for="w in cfg.waterLevels" :key="w.key" class="f2-weight-item">
                        <div style="display:flex;align-items:center;gap:4px;min-width:0;flex:1;">
                          <span style="white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">{{ w.name }}</span>
                          <a-tag v-if="w.isDefaultFallback && !w.isEdited" size="mini" color="arcoblue" title="暂未获取到实测值，已自动带入预设默认初值">默认</a-tag>
                          <a-tag v-else-if="w.isEdited" size="mini" color="orange">已改</a-tag>
                        </div>
                        <a-input-number v-model="w.level" size="mini" hide-button :step="0.05" :precision="2" style="width:68px;flex:none;" @change="w.isEdited = true; markStepDirty(3)" />
                      </div>
                    </div>
                  </a-tab-pane>
                </a-tabs>
              </div>
            </div>

            <!-- 底部步骤操作栏 -->
            <div class="f2-quick-side-foot">
              <a-button type="primary" :loading="isCalculating" @click="runCurrentStep">
                <template #icon><icon-play-arrow /></template>
                {{ stepDone[currentStep] && !stepStale[currentStep] ? '重新试算本步' : ('试算第 ' + currentStep + ' 步') }}
              </a-button>
              <a-space size="mini">
                <a-button v-if="currentStep < lastStepNum" type="outline" :disabled="!stepDone[currentStep] || stepStale[currentStep]" @click="goNextStep">
                  下一步
                  <template #icon><icon-right /></template>
                </a-button>
                <a-button type="primary" status="success" :disabled="!canConfirmGenerate" @click="openGenerateModal">
                  <template #icon><icon-check /></template>
                  确认生成方案
                </a-button>
              </a-space>
            </div>
          </div>
        </div>

        <!-- 弹窗1：逐小时雨量点编辑（支持修改任意时间点的雨量值） -->
        <a-modal v-model:visible="hourlyRainModal.visible" title="逐小时雨量过程编辑（支持任意时间点修改）" width="680px" ok-text="保存并应用" @ok="saveHourlyRainModal">
          <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;margin-bottom:10px;flex-wrap:wrap;">
            <a-space size="small">
              <span>全时段按比例缩放：</span>
              <a-input-number v-model="hourlyRainModal.scaleAll" size="small" :min="0.2" :max="3.0" :step="0.1" :precision="2" style="width:92px;" />
              <a-button size="small" @click="applyHourlyRainScale">应用缩放</a-button>
              <a-button size="small" @click="resetHourlyRainRows">按雨型重置</a-button>
            </a-space>
            <span class="f2-sub-meta">当前累计：<strong>{{ hourlyRainModal.rows.reduce((s, r) => s + Number(r.rain || 0), 0).toFixed(1) }} mm</strong></span>
          </div>
          <a-table :data="hourlyRainModal.rows" :bordered="false" :pagination="false" size="small" :scroll="{ y: 340 }" row-key="hour">
            <template #columns>
              <a-table-column title="时段序号" :width="90"><template #cell="{ record }">第 {{ record.hour }} 小时</template></a-table-column>
              <a-table-column title="时间点" data-index="time" :width="180" />
              <a-table-column title="时段降雨量（mm）">
                <template #cell="{ record }">
                  <a-input-number v-model="record.rain" size="mini" :min="0" :max="120" :step="0.5" :precision="2" style="width:140px;" @change="record.edited = true" />
                  <a-tag v-if="record.edited" size="small" color="orange" style="margin-left:6px;">已手改</a-tag>
                </template>
              </a-table-column>
            </template>
          </a-table>
        </a-modal>

        <!-- 二级抽屉A：单水库完整调度参数（复用 DispatchParamForm） -->
        <a-drawer v-if="resEditorVisible" :visible="true" width="min(740px, 94vw)" :title="resEditorForm ? ('水库调度参数 · ' + resEditorForm.projectName) : '水库调度参数'" unmount-on-close @cancel="resEditorVisible = false">
          <a-form v-if="resEditorForm" :model="resEditorForm" layout="vertical">
            <a-row :gutter="14">
              <a-col :span="14">
                <a-form-item label="复用单工程调度预案">
                  <a-select v-model="resEditorSchemeRef" :options="resEditorSchemeOptions" placeholder="选择本库单工程预案带入" allow-clear @change="applyEditorScheme" />
                </a-form-item>
              </a-col>
              <a-col :span="10">
                <a-form-item label="起调水位（m）" required>
                  <a-input-number v-model="resEditorForm.curLevel" :min="resEditorForm.deadLevel" :max="resEditorForm.checkLevel" :step="0.05" :precision="2" style="width:100%;" />
                </a-form-item>
              </a-col>
            </a-row>
            <a-form-item label="调度模式" required>
              <a-radio-group v-model="resEditorForm.mode" type="button" @change="onEditorModeChange">
                <a-radio v-for="option in reservoirModes" :key="option.value" :value="option.value">{{ option.label }}</a-radio>
              </a-radio-group>
            </a-form-item>
            <dispatch-param-form :scheme="resEditorForm" :facility-options="resEditorFacilities" />
          </a-form>
          <template #footer>
            <a-space><a-button @click="resEditorVisible = false">取消</a-button><a-button type="primary" @click="saveResEditor">保存并应用</a-button></a-space>
          </template>
        </a-drawer>

        <!-- 弹窗2：单水库逐小时控泄精编 -->
        <a-modal v-model:visible="hourlyResModal.visible" :title="hourlyResModal.title" width="540px" ok-text="应用至本库" @ok="saveHourlyResModal">
          <div style="display:flex;align-items:center;gap:8px;margin-bottom:10px;">
            <span>批量赋值（m³/s）：</span>
            <a-input-number v-model="hourlyResModal.bulkValue" size="small" :min="0" :max="400" :step="5" style="width:110px;" />
            <a-button size="small" @click="applyBulkHourlyRes">应用全时段</a-button>
          </div>
          <a-table :data="hourlyResModal.rows" :bordered="false" :pagination="false" size="small" :scroll="{ y: 260 }">
            <template #columns>
              <a-table-column title="相对时段" data-index="hour" :width="110" />
              <a-table-column title="所属分期" data-index="stage" :width="130" />
              <a-table-column title="控泄流量（m³/s）"><template #cell="{ record }"><a-input-number v-model="record.flow" size="mini" :min="0" :max="400" :step="5" /></template></a-table-column>
            </template>
          </a-table>
        </a-modal>

        <!-- 二级抽屉B：平原河网单水库出库流量设置 -->
        <a-drawer v-if="outflowEditorVisible" :visible="true" width="min(780px, 94vw)" :title="outflowEditorForm ? ('水库出库流量设置 · ' + outflowEditorForm.name) : '水库出库流量设置'" unmount-on-close @cancel="outflowEditorVisible = false">
          <a-form v-if="outflowEditorForm" :model="outflowEditorForm" layout="vertical" size="small">
            <a-row :gutter="12">
              <a-col :span="12">
                <a-form-item label="复用出库流量方案">
                  <a-select v-model="outflowEditorSchemeRef" :options="outflowEditorSchemeOptions" allow-clear @change="applyOutflowEditorScheme" />
                </a-form-item>
              </a-col>
              <a-col :span="12">
                <a-form-item label="时间范围（按起报时间与预见期固定）">
                  <a-input :model-value="outflowEditorForm.timeWindowText" readonly />
                </a-form-item>
              </a-col>
              <a-col :span="12">
                <a-form-item label="缩放系数">
                  <a-input-number v-model="outflowEditorForm.scaleFactor" :min="0.1" :max="5" :step="0.05" :precision="2" style="width:100%;" />
                </a-form-item>
              </a-col>
              <a-col :span="12" style="display:flex;align-items:flex-end;padding-bottom:10px;">
                <span class="f2-sub-meta">缩放后峰值：<strong>{{ outflowEditorTotals.peak }} m³/s</strong> ｜ 总下泄：<strong>{{ outflowEditorTotals.volWan }} 万m³</strong></span>
              </a-col>
            </a-row>
            <a-table :data="outflowEditorForm.points" :bordered="false" :pagination="false" :scroll="{ y: 260 }" size="small" row-key="_rowKey">
              <template #columns>
                <a-table-column title="时间" data-index="time" :width="180" />
                <a-table-column title="原始流量(m³/s)"><template #cell="{ record }"><a-input-number v-model="record.flow" size="mini" :min="0" :precision="2" /></template></a-table-column>
                <a-table-column title="缩放后(m³/s)"><template #cell="{ record }">{{ (Number(record.flow || 0) * Number(outflowEditorForm.scaleFactor || 1)).toFixed(2) }}</template></a-table-column>
              </template>
            </a-table>
          </a-form>
          <template #footer>
            <a-space><a-button @click="outflowEditorVisible = false">取消</a-button><a-button type="primary" @click="saveOutflowEditor">保存并应用</a-button></a-space>
          </template>
        </a-drawer>

        <!-- 弹窗3：确认生成方案并进入预报调度一体化 -->
        <a-modal v-model:visible="generateModal.visible" title="确认生成专家调度方案" width="520px" ok-text="生成并进入预报调度一体化" @ok="confirmGeneratePlan">
          <a-alert type="success" :closable="false" style="margin-bottom:12px;">
            全部步骤已通过试算校验！确认后将归档至「预报调度任务」并自动跳转「预报调度一体化」展示完整成果。
          </a-alert>
          <a-form layout="vertical">
            <a-form-item label="任务与方案名称" required style="margin-bottom:0;">
              <a-input v-model="generateModal.name" />
            </a-form-item>
          </a-form>
        </a-modal>
      </div>
    `,
  }

  mountProPage({ pageKey: 'forecast2/expert', title: '方案制作(专家)', pageComponent: Page, breadcrumb: true })
})()
