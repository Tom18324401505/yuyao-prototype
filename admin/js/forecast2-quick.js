/**
 * 预报调度 2.0 · 方案制作（简易模式 / 专家模式一体化单页 · 支持方案优化参数带入）
 */
;(function () {
  const S = window.Forecast2Store
  const P = window.DispatchPreset
  const M = window.Forecast2MapShared || {}
  const MK = window.Forecast2MakerShared || {}
  const WATCH_KEY = 'yy.forecast2.watch.v1'
  const ROLL_STATION_OPTIONS = [
    { key: 'st-yy', name: '余姚站', kind: '河道水位站', defaultLevel: 2.10, warnLevel: 2.10 },
    { key: 'st-zt', name: '丈亭站', kind: '河道水位站', defaultLevel: 2.00, warnLevel: 2.00 },
    { key: 'st-zb', name: '渚北站', kind: '河道水位站', defaultLevel: 2.10, warnLevel: 2.10 },
    { key: 'st-dts', name: '低塘上', kind: '河道水位站', defaultLevel: 2.10, warnLevel: 2.10 },
    { key: 'st-lss', name: '临山上', kind: '河道水位站', defaultLevel: 2.10, warnLevel: 2.10 },
    { key: 'st-ysq', name: '永思桥', kind: '河道水位站', defaultLevel: 2.70, warnLevel: 2.70 },
    { key: 'st-jjd', name: '菁江渡', kind: '河道水位站', defaultLevel: 2.10, warnLevel: 2.10 },
    { key: 'st-kfq', name: '开丰桥', kind: '河道水位站', defaultLevel: 2.10, warnLevel: 2.10 },
    { key: 'st-ssz', name: '蜀山闸上', kind: '河道水位站', defaultLevel: 2.10, warnLevel: 2.10 },
    { key: 'st-hmd', name: '河姆渡', kind: '河道水位站', defaultLevel: 2.00, warnLevel: 2.00 },
    { key: 'res-smh', name: '四明湖水库', kind: '水库水位站', defaultLevel: 15.28, warnLevel: 15.28 },
    { key: 'res-lh', name: '梁辉水库', kind: '水库水位站', defaultLevel: 41.50, warnLevel: 41.50 },
    { key: 'res-lb', name: '陆埠水库', kind: '水库水位站', defaultLevel: 46.19, warnLevel: 46.19 },
    { key: 'res-sxk', name: '双溪口水库', kind: '水库水位站', defaultLevel: 60.10, warnLevel: 60.10 },
  ]
  const DEFAULT_WATCH_POLICY = {
    enabled: true,
    routineIntervalHours: 6,
    eventIntervalHours: 3,
    defaultScope: 'coupled',
    defaultLeadHours: 72,
    triggerHourly: true,
    triggerByRain: true,
    rain1hThreshold: 15,
    rain3hThreshold: 30,
    triggerByDeviation: true,
    levelDevThreshold: 0.20,
    flowDevThresholdPct: 20,
    triggerByStationLevel: true,
    stationLevelRules: [
      { id: 'slr-1', stationKey: 'st-yy', stationName: '余姚站', threshold: 2.10 },
    ],
    primaryRainSource: '宁波气象',
    backupRainSource: '浙江气象',
    autoFallbackRain: true,
    missingWaterFallback: 'preset_default',
    failFallbackMode: 'keep_last_valid',
    validHours: 6,
  }
  function formatRollStamp(date) {
    const pad = (v) => String(v).padStart(2, '0')
    return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())} ${pad(date.getHours())}:${pad(date.getMinutes())}`
  }
  function parseRollTs(str) {
    const ms = Date.parse(String(str || '2026-08-10 18:00').replace(' ', 'T'))
    return Number.isFinite(ms) ? ms : Date.parse('2026-08-10T18:00:00')
  }
  function fmtRollStamp(ms) { return formatRollStamp(new Date(ms)) }
  function fmtRollShort(str) {
    const s = String(str || '')
    return s.length >= 16 ? s.slice(5, 16) : s
  }
  function buildSeedRollIssuesForEvent(ev) {
    const evId = ev ? ev.id : 'ty-5'
    const evName = ev ? ev.name : '烟花'
    if (evId === 'ty-5') {
      return [
        { id: 'ROLL-0810-0000', eventId: 'ty-5', t0: '2026-08-10 00:00', leadHours: 72, triggerLabel: '整点定时滚动', rainSource: '宁波气象', rainTotalMm: 102.6, status: 'success', taskId: 'T-20260810-1800', runId: 'AUTO-1800' },
        { id: 'ROLL-0810-1800', eventId: 'ty-5', t0: '2026-08-10 18:00', leadHours: 72, triggerLabel: '场次加密滚动', rainSource: '宁波气象', rainTotalMm: 128.4, status: 'success', taskId: 'T-20260810-1800', runId: 'AUTO-1800' },
      ]
    }
    const baseMs = parseRollTs((ev && ev.startTime) || '2026-08-10 08:00')
    return [0, 6].map((off, idx) => ({
      id: `ROLL-${evId}-${idx + 1}`,
      eventId: evId,
      t0: fmtRollStamp(baseMs + off * 3600000),
      leadHours: 72,
      triggerLabel: idx === 0 ? '场次建档触发' : '整点定时滚动',
      rainSource: '宁波气象',
      rainTotalMm: S.round(78 + idx * 11.4, 1),
      status: 'success',
      changeNote: `${evName} 滚动基线`,
      taskId: 'T-20260810-1800',
      runId: 'AUTO-1800',
    }))
  }
  function loadWatchStore() {
    try {
      const raw = JSON.parse(localStorage.getItem(WATCH_KEY) || 'null')
      if (raw && raw.policy && raw.issuesByEvent) {
        const merged = { ...S.clone(DEFAULT_WATCH_POLICY), ...raw.policy }
        delete merged.triggerByEvent
        if (!Array.isArray(merged.stationLevelRules) || !merged.stationLevelRules.length) {
          merged.stationLevelRules = S.clone(DEFAULT_WATCH_POLICY.stationLevelRules)
        }
        return {
          policy: merged,
          issuesByEvent: raw.issuesByEvent || {},
        }
      }
    } catch (_) { /* ignore */ }
    return { policy: S.clone(DEFAULT_WATCH_POLICY), issuesByEvent: {} }
  }
  function saveWatchStore(store) {
    try { localStorage.setItem(WATCH_KEY, JSON.stringify(store)) } catch (_) { /* ignore */ }
  }
  const query = new URLSearchParams(location.search)
  const QUICK_MAP_HOME = M.MAP_HOME || { center: [30.032, 121.185], zoom: 11 }
  const QUICK_BASEMAPS = M.BASEMAPS || {}
  const QUICK_GEO = M.GEO || { reservoirs: {}, gates: {}, pumps: {}, rivers: {}, tides: {}, mainRiverLine: [], tributaries: [], roads: [], levees: [], videos: [], zones: [] }
  const RAINFALL_LEGEND_ITEMS = M.RAINFALL_LEGEND_ITEMS || []
  const QUICK_LAYER_ITEMS = M.QUICK_LAYER_ITEMS || []
  const HYDRO_ICON_GREEN = M.HYDRO_ICON_GREEN || '#009A29'
  const HYDRO_ICON_STOP = M.HYDRO_ICON_STOP || '#3491FA'
  const extractYuyaoRings = M.extractYuyaoRings || (() => [])
  const setYuyaoRings = M.setYuyaoRings || (() => {})
  const isPointInYuyaoBoundary = M.isPointInYuyaoBoundary || (() => true)
  const cellIntersectsYuyao = M.cellIntersectsYuyao || (() => true)
  const rainfallColor = M.rainfallColor || (() => null)
  const calcFieldRainMm = M.calcFieldRainMm || (() => 0)
  const buildContourBands = M.buildContourBands || (() => [])
  const reservoirLevelStatus = M.reservoirLevelStatus || (() => ({ label: '正常', color: HYDRO_ICON_GREEN }))
  const riverLevelStatus = M.riverLevelStatus || (() => ({ label: '正常', color: HYDRO_ICON_GREEN }))
  const leveeRiskMeta = M.leveeRiskMeta || (() => ({ risk: '低风险', ruleText: '低于警戒水位', color: '#165DFF', tagColor: 'arcoblue' }))
  const layerIconSvg = M.layerIconSvg || (() => '')
  const stationMarkerHtml = M.stationMarkerHtml || (() => '')
  const syncYuyaoRainClip = M.syncYuyaoRainClip || (() => {})
  const QUICK_RES_SPEC = [
    { key: 'smh', wlKey: 'wl-smh', name: '四明湖水库', sizeTag: '大Ⅱ型', defaultLevel: 14.99, currentFlow: 80, rainCoef: 1.12 },
    { key: 'lh',  wlKey: 'wl-lh',  name: '梁辉水库',   sizeTag: '中型',   defaultLevel: 41.20, currentFlow: 35, rainCoef: 1.05 },
    { key: 'lb',  wlKey: 'wl-lb',  name: '陆埠水库',   sizeTag: '中型',   defaultLevel: 45.90, currentFlow: 25, rainCoef: 1.08 },
    { key: 'sxk', wlKey: 'wl-sxk', name: '双溪口水库', sizeTag: '中型',   defaultLevel: 59.60, currentFlow: 18, rainCoef: 1.15 },
  ]
  const FORECAST_CAPABLE_RES_NAMES = new Set(['四明湖水库', '梁辉水库', '陆埠水库', '双溪口水库', '四明湖', '梁辉', '陆埠', '双溪口'])
  const EXTRA_RESERVOIR_STATION_DEFS = [
    { code: '70309040', name: '前溪湖水库', fallback: [30.02694, 121.08434] },
    { code: '70309060', name: '向家弄水库', fallback: [29.98955, 121.12125] },
    { code: '70310650', name: '黄明水库',   fallback: [29.93012, 121.12514] },
    { code: '70311515', name: '姚岭水库',   fallback: [30.04769, 121.29898] },
    { code: '70302135', name: '外牌楼水库', fallback: [29.76754, 121.293758] },
    { code: '70302165', name: '卖柴岙水库', fallback: [29.743642, 121.351115] },
    { code: '70311920', name: '英雄水库',   fallback: [30.0287237, 121.4282477] },
    { code: '70302500', name: '横山水库',   fallback: [29.573527, 121.35548] },
  ]
  const DEV_TYPE_LABELS = { rain: '雨量', level: '水位', flow: '流量' }
  const NON_FORECAST_LEVEL_MAP = {
    '前溪湖水库': 34.82,
    '向家弄水库': 42.15,
    '黄明水库': 68.40,
    '姚岭水库': 51.30,
    '外牌楼水库': 28.65,
    '卖柴岙水库': 39.10,
    '英雄水库': 31.45,
    '横山水库': 54.20,
    '车厩水库': 36.70,
  }
  function resolveNonForecastLevel(item) {
    if (item && item.floodLimitLevel != null && Number.isFinite(Number(item.floodLimitLevel))) {
      return Number((Number(item.floodLimitLevel) - 0.85).toFixed(2))
    }
    const name = (item && item.name) || ''
    if (NON_FORECAST_LEVEL_MAP[name] != null) return NON_FORECAST_LEVEL_MAP[name]
    let hash = 0
    for (let i = 0; i < name.length; i += 1) hash = (hash * 31 + name.charCodeAt(i)) % 3500
    return Number((24 + hash / 100).toFixed(2))
  }
  function getNonForecastReservoirs() {
    const out = []
    const seen = new Set()
    const resolveAsset = M.resolveAssetCoord || ((_, fb) => fb)
    const arcApi = window.EngineeringArchive
    const arcList = (arcApi && typeof arcApi.loadActive === 'function')
      ? arcApi.loadActive().filter((x) => x && x.type === 'reservoir')
      : []
    arcList.forEach((rec) => {
      const name = String(rec.name || '').trim()
      if (!name || FORECAST_CAPABLE_RES_NAMES.has(name)) return
      const bare = name.replace(/水库$/, '')
      if (FORECAST_CAPABLE_RES_NAMES.has(bare)) return
      const coord = resolveAsset([name, bare], bare === '车厩' ? [29.9525, 121.278888] : [30.0, 121.18])
      if (!coord) return
      seen.add(name)
      seen.add(bare)
      out.push({
        key: 'nf-arc-' + (rec.id || name),
        name,
        coord,
        hasArchive: true,
        scale: rec.scale || '—',
        river: rec.river || '—',
        floodLimitLevel: rec.floodLimitLevel != null ? rec.floodLimitLevel : null,
        code: rec.code || '',
        devText: '',
      })
    })
    const impStations = (window.WaterAssetImport && Array.isArray(window.WaterAssetImport.stations))
      ? window.WaterAssetImport.stations
      : []
    EXTRA_RESERVOIR_STATION_DEFS.forEach((def) => {
      const bare = def.name.replace(/水库$/, '')
      if (seen.has(def.name) || seen.has(bare)) return
      const hit = impStations.find((s) => s && String(s.code) === def.code)
      const lat = hit ? Number(hit.lat) : NaN
      const lng = hit ? Number(hit.lng) : NaN
      const coord = (Number.isFinite(lat) && Number.isFinite(lng) && lat > 29 && lat < 31 && lng > 120 && lng < 122)
        ? [lat, lng]
        : def.fallback
      const devTypes = (hit && Array.isArray(hit.devices))
        ? Array.from(new Set(hit.devices.map((d) => DEV_TYPE_LABELS[d.type] || d.type).filter(Boolean)))
        : []
      seen.add(def.name)
      seen.add(bare)
      out.push({
        key: 'nf-st-' + def.code,
        name: def.name,
        coord,
        hasArchive: false,
        scale: '',
        river: '',
        floodLimitLevel: null,
        code: def.code,
        devText: devTypes.length ? devTypes.join('、') : '雨量、水位',
      })
    })
    return out
  }
  const RAIN_PATTERN_OPTIONS = [
    { value: 'average', label: '平均（均匀分配）', evap: 3.2 },
    { value: 'yanhua',  label: '烟花雨型',        evap: 2.4 },
    { value: 'feite',   label: '菲特雨型',        evap: 2.6 },
    { value: 'shenzhen', label: '深圳暴雨',       evap: 2.1 },
    { value: 'lekima',  label: '利奇马雨型',      evap: 2.5 },
  ]
  function calcEvapByRainPattern(pattern) {
    const hit = RAIN_PATTERN_OPTIONS.find((o) => o.value === pattern)
    return hit ? hit.evap : 2.4
  }
  const SOIL_STATE_OPTIONS = [
    { value: 'humid', label: '偏湿润' },
    { value: 'normal', label: '不干不湿中间态' },
    { value: 'dry', label: '偏干旱' },
  ]
  const SOIL_STATE_LABELS = {
    humid: '偏湿润',
    normal: '不干不湿中间态',
    dry: '偏干旱',
    wet: '偏湿润',
  }
  const SOIL_DEFAULT_VALUES = {
    humid: { wu0: 15.03, wl0: 176.23, wd0: 29.05, s0: 38.03, fr0: 0.25 },
    normal: null,
    dry: null,
  }
  function loadLandSurfacePreset() {
    try {
      const raw = JSON.parse(localStorage.getItem('arco-pro-land-surface-initial-defaults-v2') || '{}')
      const values = raw && raw.values ? raw.values : {}
      const order = ['humid', 'normal', 'dry']
      for (let i = 0; i < order.length; i += 1) {
        const k = order[i]
        if (values[k] && Object.keys(values[k]).length) return k
      }
    } catch (_) { /* ignore */ }
    return 'humid'
  }
  function readLandSurfaceStateParams(stateKey) {
    const key = stateKey === 'wet' ? 'humid' : (stateKey || 'humid')
    try {
      const raw = JSON.parse(localStorage.getItem('arco-pro-land-surface-initial-defaults-v2') || '{}')
      const stateValues = raw && raw.values && raw.values[key] ? raw.values[key] : null
      if (stateValues) {
        const firstRes = stateValues.siminghu || Object.values(stateValues)[0]
        if (firstRes && firstRes.wu0 != null) return firstRes
      }
    } catch (_) { /* ignore */ }
    return SOIL_DEFAULT_VALUES[key] || null
  }
  const OUTFLOW_SOURCE_LABELS = {
    measured: '历史实测',
    design: '设计过程',
    manual: '人工录入',
    // 承接上游水库方案：起报前 24h 取实测出库，起报后取该方案演算出库
    inherited: '实测+方案出库',
  }
  // 起报前实测预热时长（小时），与 Forecast2Store.buildSimulationBundle 的 preHours 一致
  const OUTFLOW_OBS_PRE_HOURS = 24
  // 仅当实测段正好接在当前起报时间之前才有效；起报时间改动后旧实测段不再沿用
  function alignedOutflowObsPoints(res, t0Str) {
    const pts = (res && Array.isArray(res.outflowObsPoints)) ? res.outflowObsPoints : []
    if (!pts.length) return []
    const t0Ms = Date.parse(String(t0Str || '').slice(0, 16).replace(' ', 'T'))
    const lastMs = Date.parse(String(pts[pts.length - 1].time || '').replace(' ', 'T'))
    if (!Number.isFinite(t0Ms) || !Number.isFinite(lastMs)) return []
    return t0Ms - lastMs === 3600000 ? pts : []
  }
  const OUTFLOW_SOURCE_OPTIONS = [
    { label: '历史实测', value: 'measured' },
    { label: '设计过程', value: 'design' },
    { label: '人工录入', value: 'manual' },
  ]
  const OUTFLOW_STEP_OPTIONS = [1, 2, 3, 6, 12, 24].map((v) => ({ label: v + ' 小时', value: v }))
  const DEFAULT_OUTFLOW_CONDITIONS = [
    { key: 'pre-flood', name: '前汛期（汛限水位）', start: '04-01', end: '06-15' },
    { key: 'main-flood', name: '主汛期（汛限水位）', start: '06-16', end: '09-15' },
    { key: 'post-flood', name: '后汛期（汛限水位）', start: '09-16', end: '10-31' },
  ]
  function outflowConditionOptions() {
    const list = (window.EngineeringArchive && window.EngineeringArchive.OPERATION_CONDITIONS) || DEFAULT_OUTFLOW_CONDITIONS
    return list.map((item) => ({
      label: item.name + (item.start && item.end ? `（${item.start} ~ ${item.end}）` : ''),
      value: item.key,
      name: item.name,
    }))
  }
  function makeOutflowPoints(date, startHour, values, stepHours) {
    const pad = (v) => String(v).padStart(2, '0')
    const step = Number(stepHours || 1)
    return values.map((flow, idx) => ({ time: `${date} ${pad(startHour + idx * step)}:00`, flow }))
  }
  const OUTFLOW_SEED_FALLBACK = [
    { id: 'of-1', code: 'OF-YY-001', name: '四明湖水库 主汛期控泄出库过程', applicableObjects: ['四明湖水库'], conditionKey: 'main-flood', condition: '主汛期（汛限水位）', source: 'measured', timeStart: '2026-09-12 08:00', timeEnd: '2026-09-12 19:00', stepHours: 1, scaleFactor: 1, sourceDesc: '2026 年汛期实测下泄流量过程（闸门开度换算）', points: makeOutflowPoints('2026-09-12', 8, [22, 30, 42, 55, 68, 80, 80, 74, 65, 55, 45, 36], 1) },
    { id: 'of-2', code: 'OF-YY-002', name: '梁辉水库设计防洪下泄过程（P=1%）', applicableObjects: ['梁辉水库'], conditionKey: 'main-flood', condition: '主汛期（汛限水位）', source: 'design', timeStart: '2026-07-01 06:00', timeEnd: '2026-07-01 17:00', stepHours: 1, scaleFactor: 1, sourceDesc: '按汛期控泄规则演算出库过程（P=1%）', points: makeOutflowPoints('2026-07-01', 6, [10, 15, 22, 32, 42, 52, 60, 62, 56, 48, 38, 28], 1) },
    { id: 'of-3', code: 'OF-YY-003', name: '陆埠水库后汛期下泄流量复核', applicableObjects: ['陆埠水库'], conditionKey: 'post-flood', condition: '后汛期（汛限水位）', source: 'manual', timeStart: '2026-10-05 08:00', timeEnd: '2026-10-05 15:00', stepHours: 1, scaleFactor: 1, sourceDesc: '人工录入下泄复核过程', points: makeOutflowPoints('2026-10-05', 8, [18, 22, 28, 35, 40, 45, 42, 35], 1) },
    { id: 'of-4', code: 'OF-YY-004', name: '四明湖水库后汛期滞洪错峰下泄', applicableObjects: ['四明湖水库'], conditionKey: 'post-flood', condition: '后汛期（汛限水位）', source: 'measured', timeStart: '2024-09-15 07:00', timeEnd: '2024-09-15 16:00', stepHours: 1, scaleFactor: 1, sourceDesc: '2024 年 9 月历史台风调洪出库实测过程', points: makeOutflowPoints('2024-09-15', 7, [18, 26, 38, 52, 68, 76, 72, 60, 48, 38], 1) },
    { id: 'of-5', code: 'OF-YY-005', name: '双溪口水库主汛期计划下泄过程', applicableObjects: ['双溪口水库'], conditionKey: 'main-flood', condition: '主汛期（汛限水位）', source: 'manual', timeStart: '2026-08-20 09:00', timeEnd: '2026-08-20 18:00', stepHours: 1, scaleFactor: 1, sourceDesc: '主汛期安全控泄下泄估算过程', points: makeOutflowPoints('2026-08-20', 9, [5, 8, 12, 16, 20, 24, 22, 18, 14, 10], 1) },
  ]
  function loadOutflowSchemesForReservoir(resName) {
    const prep = window.ForecastPreparationData
    if (prep && typeof prep.current === 'function' && typeof prep.appliesTo === 'function') {
      try {
        return prep.current('outflows').filter((rec) => prep.appliesTo(rec, resName))
      } catch (_) { /* ignore */ }
    }
    return OUTFLOW_SEED_FALLBACK.filter((rec) => (rec.applicableObjects || []).includes(resName))
  }
  function matchOutflowForReservoir(resName, t0Str) {
    const prep = window.ForecastPreparationData
    if (prep && typeof prep.matchOutflow === 'function') {
      try {
        const hit = prep.matchOutflow(resName, t0Str)
        if (hit) return hit
      } catch (_) { /* ignore */ }
    }
    const list = loadOutflowSchemesForReservoir(resName)
    return list[0] || null
  }
  function calcOutflowPeak(pointsOrScheme, scaleFactor) {
    const pts = Array.isArray(pointsOrScheme) ? pointsOrScheme : ((pointsOrScheme && pointsOrScheme.points) || [])
    if (!pts.length) return 0
    const valid = pts.map((p) => Number(p.flow)).filter((v) => Number.isFinite(v) && v >= 0)
    if (!valid.length) return 0
    const maxRaw = Math.max.apply(null, valid)
    const fallbackScale = !Array.isArray(pointsOrScheme) && pointsOrScheme ? pointsOrScheme.scaleFactor : 1
    return S.round(maxRaw * Number(scaleFactor != null ? scaleFactor : (fallbackScale || 1)), 1)
  }
  function calcOutflowVolumeWan(points, stepHours, scaleFactor) {
    const pts = points || []
    if (!pts.length) return null
    const step = Number(stepHours || 1)
    const scale = Number(scaleFactor != null ? scaleFactor : 1)
    let sum = 0
    for (let i = 0; i < pts.length; i += 1) {
      const f = pts[i] && pts[i].flow
      if (f === null || f === undefined || f === '' || !Number.isFinite(Number(f)) || Number(f) < 0) return null
      sum += Number(f)
    }
    return S.round((sum * step * 3600) / 10000 * scale, 2)
  }
  function computeForecastWindow(t0Str, leadHours) {
    const startStr = String(t0Str || '2026-08-10 19:00').slice(0, 16)
    const startMs = Date.parse(startStr.replace(' ', 'T'))
    const hours = Math.max(1, Number(leadHours || 72))
    const baseMs = Number.isFinite(startMs) ? startMs : Date.now()
    const start = formatStamp(new Date(baseMs))
    const end = formatStamp(new Date(baseMs + hours * 3600000))
    return { start, end, hours, text: `${start} ~ ${end}` }
  }
  function alignOutflowPointsToWindow(rawPoints, t0Str, leadHours, stepHours) {
    const win = computeForecastWindow(t0Str, leadHours)
    const step = Math.max(1, Number(stepHours || 1))
    const src = (rawPoints || []).map((p) => Number(p && p.flow)).filter((v) => Number.isFinite(v) && v >= 0)
    const srcList = src.length ? src : [20, 40, 20]
    const totalSteps = Math.max(1, Math.floor(win.hours / step))
    const baseMs = Date.parse(win.start.replace(' ', 'T'))
    const aligned = []
    for (let i = 0; i <= totalSteps; i += 1) {
      const u = totalSteps > 0 ? i / totalSteps : 0
      const pos = u * (srcList.length - 1)
      const lo = Math.floor(pos)
      const hi = Math.min(srcList.length - 1, lo + 1)
      const frac = pos - lo
      const flow = S.round(srcList[lo] * (1 - frac) + srcList[hi] * frac, 2)
      aligned.push({
        time: formatStamp(new Date(baseMs + i * step * 3600000)),
        flow,
        _rowKey: `ofpt-${i}-${Date.now()}`,
      })
    }
    return { win, points: aligned }
  }
  function applyOutflowSchemeFields(res, scheme, t0Str, leadHours) {
    if (!res || !scheme) return res
    const step = Number(scheme.stepHours || 1)
    const { win, points } = alignOutflowPointsToWindow(scheme.points, t0Str, leadHours, step)
    res.outflowSchemeId = scheme.id || ''
    res.outflowSchemeName = scheme.name || '自定义出库过程'
    res.outflowConditionKey = scheme.conditionKey || 'main-flood'
    res.outflowCondition = scheme.condition || '主汛期（汛限水位）'
    res.outflowSource = scheme.source || 'measured'
    res.outflowSourceDesc = scheme.sourceDesc || ''
    res.outflowTimeStart = win.start
    res.outflowTimeEnd = win.end
    res.outflowStepHours = step
    res.outflowScale = scheme.scaleFactor != null ? Number(scheme.scaleFactor) : 1.0
    res.outflowPoints = points
    return res
  }
  function parseOutflowCsvText(text) {
    const points = []
    String(text || '').split(/\r?\n/).forEach((line) => {
      if (!line.trim()) return
      const cells = line.split(/[,，\t]/).map((c) => c.trim())
      if (/^(时间|time)$/i.test(cells[0])) return
      const f = cells[1] === '' || cells[1] == null ? null : Number(cells[1])
      points.push({ time: cells[0] || '', flow: Number.isFinite(f) ? f : null, _rowKey: 'csv-' + points.length + '-' + Date.now() })
    })
    return points
  }
  const TIDE_SOURCE_OPTIONS = [
    { value: '预报数据', label: '预报数据' },
    { value: 'AI生成',   label: 'AI生成' },
    { value: '实测数据', label: '实测数据' },
    { value: '手工填报', label: '手工填报' },
  ]
  const QUICK_TIDE_SPEC = [
    { key: 'tjl', name: '陶家路',         dataSource: '预报数据', astroPeak: 3.12, surge: 0.00 },
    { key: 'lhp', name: '临海浦',         dataSource: '预报数据', astroPeak: 3.18, surge: 0.00 },
    { key: 'sjk', name: '三江口(南潮位)', dataSource: '预报数据', astroPeak: 2.96, surge: 0.00 },
    { key: 'zh',  name: '镇海',           dataSource: '预报数据', astroPeak: 2.95, surge: 0.00 },
    { key: 'fhj', name: '奉化江',         dataSource: 'AI生成',   astroPeak: 3.04, surge: 0.00 },
  ]
  function buildTideStationSeries(spec, t0Str, leadHours) {
    const baseMs = new Date(String(t0Str || '').replace(' ', 'T')).getTime()
    const t0Ms = Number.isFinite(baseMs) ? baseMs : Date.now()
    const lh = Math.max(24, Number(leadHours || 72))
    const observed = []
    const forecast = []
    const amp = (Number(spec.astroPeak || 3.0) - 0.8) * 0.55
    const mid = 1.65
    for (let h = -23; h <= 0; h += 1) {
      const d = new Date(t0Ms + h * 3600000)
      const val = S.round(mid + amp * Math.sin(((h + 24) / 12.4) * Math.PI * 2) + 0.35 * Math.cos(((h + 24) / 6.2) * Math.PI), 2)
      observed.push({ time: formatStamp(d), value: val })
    }
    const surge = Number(spec.surge || 0)
    for (let h = 1; h <= lh; h += 1) {
      const d = new Date(t0Ms + h * 3600000)
      const raw = mid + amp * Math.sin(((h + 24) / 12.4) * Math.PI * 2) + 0.35 * Math.cos(((h + 24) / 6.2) * Math.PI)
      forecast.push({ time: formatStamp(d), value: S.round(raw + surge, 2) })
    }
    return { observed, forecast }
  }
  function buildQuickTides(t0Str, leadHours) {
    return QUICK_TIDE_SPEC.map((spec) => {
      const series = buildTideStationSeries(spec, t0Str, leadHours)
      return {
        ...spec,
        observedSeries: series.observed,
        forecastSeries: series.forecast,
      }
    })
  }
  function formatStamp(date) {
    const pad = (v) => String(v).padStart(2, '0')
    return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())} ${pad(date.getHours())}:${pad(date.getMinutes())}`
  }
  const RAIN_FORECAST_MM = {
    宁波气象: 128.4,
    浙江气象: 116.8,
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
          const prefix = sc.projectName ? `${sc.projectName} · ` : ''
          list.push({ id: sc.id, name: prefix + sc.name, kind: '单工程调度预案' })
        })
      }
    } catch (_) { /* ignore */ }
    if (list.length === 1) {
      ;(S.getDispatchPresets() || []).forEach((p) => {
        if (p && p.id && p.name) list.push({ id: p.id, name: p.name, kind: p.kind || '调度预案' })
      })
    }
    return list
  }

  function buildCurrentStatusReservoir(spec, liveProjects, schemes) {
    const meta = P && P.reservoirMeta ? P.reservoirMeta(spec.name) : {
      deadLevel: 11.5, floodLimit: 15.28, floodHigh: 17.28, designLevel: 17.88, checkLevel: 18.42, maxDischarge: 520, safeDischarge: 80,
    }
    const proj = liveProjects.find((item) => item.type === 'reservoir' && item.name === spec.name)
    const defScheme = schemes && schemes[0] ? schemes[0] : null
    // 按现状调度：按照工程当前开度与出库流量进行流量控制调度
    const params = P
      ? P.normalizeReservoirParams('flow', {
        controlFlow: spec.currentFlow,
        afterFloodLevel: Number(meta.floodLimit.toFixed(2)),
        maxProtectLevel: Number(meta.floodHigh.toFixed(2)),
      }, spec.name)
      : { controlFlow: spec.currentFlow, afterFloodLevel: meta.floodLimit, maxProtectLevel: meta.floodHigh }
    return {
      key: spec.key,
      wlKey: spec.wlKey,
      projectId: (defScheme && defScheme.projectId) || (proj && proj.id) || ('res-' + spec.key),
      projectType: 'reservoir',
      projectName: spec.name,
      name: spec.name,
      rainCoef: spec.rainCoef || 1.0,
      basinRainMm: S.round(128.4 * (spec.rainCoef || 1.0), 1),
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
      preFlow: spec.currentFlow,
      duringMaxOut: Math.min(meta.safeDischarge, Math.round(meta.safeDischarge * 0.9)),
      postTargetLevel: S.round(meta.floodLimit - 0.10, 2),
    }
  }

  function buildQuickReservoirs(storeOverride, t0Str, leadHours) {
    const store = storeOverride || (P && P.load ? P.load() : { schemes: [], scenarios: [], defaults: {} })
    const liveProjects = P && P.projects ? P.projects() : []
    const t0 = t0Str || '2026-08-10 19:00'
    const lh = Number(leadHours || 72)
    return QUICK_RES_SPEC.map((spec) => {
      const schemes = P && P.schemesFor ? P.schemesFor('reservoir', spec.name, store) : []
      const res = buildCurrentStatusReservoir(spec, liveProjects, schemes)
      const outflowHit = matchOutflowForReservoir(spec.name, t0)
      if (outflowHit) {
        applyOutflowSchemeFields(res, outflowHit, t0, lh)
      } else {
        res.outflowSchemeId = ''
        res.outflowSchemeName = '未匹配方案'
        res.outflowConditionKey = 'main-flood'
        res.outflowCondition = '主汛期（汛限水位）'
        res.outflowSource = 'manual'
        res.outflowSourceDesc = ''
        res.outflowTimeStart = ''
        res.outflowTimeEnd = ''
        res.outflowStepHours = 1
        res.outflowScale = 1.0
        res.outflowPoints = []
      }
      return res
    })
  }

  function buildDefaultQuickState(events) {
    const ev = (events && events[0]) || { id: 'ty-5', name: '烟花' }
    const t0 = '2026-08-10 19:00'
    const leadHours = 72
    const rainSource = '宁波气象'
    const rainTotalMm = RAIN_FORECAST_MM[rainSource]
    return {
      visible: false,
      activeTab: 'basic',
      basemap: 'basic',
      layers: {
        adminZone: false,
        riverZoneArea: false,
        riverZone: true,
        roads: false,
        rainGrid: false,
        contour: false,
        reservoir: true,
        river: false,
        levee: false,
        gate: true,
        pump: true,
        tide: false,
        video: false,
      },
      selectedPin: null,
      showInfoPanels: true,
      scope: 'coupled',
      selectedReservoirKeys: ['smh', 'lh', 'lb', 'sxk'],
      targetReservoirKey: 'smh',
      eventId: ev.id,
      planName: S.formatTaskName(ev.name, leadHours, rainTotalMm, t0),
      runName: S.formatRunName('coupled', '', t0, 1),
      t0,
      leadHours,
      rainBoundary: '余姚市',
      rainDataSource: '气象预报',
      rainSource,
      rainPattern: 'yanhua',
      rainTotalMm,
      rainScale: 1.0,
      rainScaleDelta: 1.0,
      rainShiftDelta: 0,
      stageSplitEnabled: false,
      stageT1: 12,
      stageT2: 40,
      hourlyRain: MK.buildHourlyRainSeries ? MK.buildHourlyRainSeries(t0, leadHours, rainTotalMm, 'yanhua', 0) : [],
      plainWeightMode: 'riverZone',
      riverZoneWeights: MK.loadZoneWeights ? MK.loadZoneWeights('riverZone') : [],
      adminWeights: MK.loadZoneWeights ? MK.loadZoneWeights('admin') : [],
      presetId: 'preset-current',
      soilPreset: 'humid',
      wu0: 18,
      wl0: 68,
      wd0: 25,
      s0: 14,
      evapDaily: calcEvapByRainPattern('yanhua'),
      surgeAdd: 0.00,
      districtSource: '实时流量',
      districtFactor: 1.0,
      reservoirs: buildQuickReservoirs(null, t0, leadHours),
      // 站点名称与起算初值全链路单源对齐 Forecast2Store.DEFAULT_WATER_LEVELS（44 处真实水雨情控制断面）
      waterLevels: (S.DEFAULT_WATER_LEVELS || []).map((w) => {
        const missing = w.level === null || w.level === undefined || w.level === ''
        return {
          ...w,
          level: missing ? Number(w.defaultLevel != null ? w.defaultLevel : 1.50) : Number(w.level),
          isDefaultFallback: missing,
          isEdited: false,
        }
      }),
      // 重点闸泵清单与工程档案（孔洞数及设计流量全量对齐 EngineeringArchive）
      gates: [
        { key: 'g-dm',  name: '斗门闸',       enabled: false, opening: 0,   holes: 3,  totalHoles: 3,  availHoles: 3,  showHoles: true, curLevel: 2.10, statusText: '总孔数3（3×6.0m）', mapPin: true },
        { key: 'g-hhs', name: '后海舍节制闸', enabled: true,  opening: 1,   holes: 7,  totalHoles: 7,  availHoles: 7,  showHoles: true, curLevel: 2.05, statusText: '总孔数7（7×8.0m）', mapPin: true },
        { key: 'g-hqj', name: '侯青江节制闸', enabled: true,  opening: 0,   holes: 6,  totalHoles: 6,  availHoles: 6,  showHoles: true, curLevel: 1.27, statusText: '上游水位1.27m 下游水位1.28m 总孔数6', mapPin: true },
        { key: 'g-cj',  name: '慈江大闸',     enabled: false, opening: 0,   holes: 4,  totalHoles: 4,  availHoles: 4,  showHoles: true, curLevel: 1.21, statusText: '总孔数4（4×8.25m）', mapPin: true },
        { key: 'g-sy',  name: '上虞枢纽闸',   enabled: true,  opening: 3.6, holes: 6,  totalHoles: 6,  availHoles: 6,  showHoles: true, curLevel: 2.80, statusText: '总孔数6（完好示意）', mapPin: true },
        { key: 'g-tm',  name: '通明闸',       enabled: false, opening: 0,   holes: 4,  totalHoles: 4,  availHoles: 4,  showHoles: true, curLevel: 3.94, statusText: '当前水位3.94m 闸上水位3.95m 总孔数4（完好示意）', mapPin: true },
        { key: 'g-tjl', name: '陶家路闸',     enabled: true,  opening: 1.5, holes: 7,  totalHoles: 7,  availHoles: 7,  showHoles: true, curLevel: 2.38, statusText: '上游水位2.38m 下游水位4.51m 总孔数7', mapPin: true },
        { key: 'g-lhp', name: '临海浦闸',     enabled: true,  opening: 1.5, holes: 6,  totalHoles: 6,  availHoles: 6,  showHoles: true, curLevel: 1.83, statusText: '上游水位1.83m 下游水位4.59m 总孔数6（完好示意）', mapPin: true },
        { key: 'g-yj',  name: '姚江大闸',     enabled: true,  opening: 0,   holes: 36, totalHoles: 36, availHoles: 36, showHoles: true, curLevel: 1.26, statusText: '上游水位1.26m 下游水位2.05m 总孔数36', mapPin: true },
      ],
      pumps: [
        { key: 'p-lah', name: '乐安湖泵站', purpose: '排涝', enabled: true,  startLevel: 2.8, baselineStart: 2.8, designFlow: 120, totalUnits: 6, availUnits: 6, curLevel: 2.20, statusText: '6×20m³/s · 设计120m³/s', mapPin: true },
        { key: 'p-sm',  name: '泗门泵站',   purpose: '排涝', enabled: true,  startLevel: 1.5, baselineStart: 1.5, designFlow: 100, totalUnits: 5, availUnits: 5, curLevel: 2.28, statusText: '上游水位2.28m 下游水位2.4m 设计流量100m³/s', mapPin: true },
        { key: 'p-hqj', name: '侯青江泵站', purpose: '排涝', enabled: true,  startLevel: 1.2, baselineStart: 1.2, designFlow: 80,  totalUnits: 4, availUnits: 4, curLevel: 1.27, statusText: '上游水位1.27m 下游水位1.28m 设计流量80m³/s', mapPin: true },
        { key: 'p-cj',  name: '慈江泵站',   purpose: '排涝', enabled: false, startLevel: 1.5, baselineStart: 1.5, designFlow: 100, totalUnits: 4, availUnits: 4, curLevel: 1.21, statusText: '当前水位1.21m 设计流量100m³/s（4×25）', mapPin: true },
        { key: 'p-sy',  name: '上虞枢纽泵', purpose: '排涝', enabled: true,  startLevel: 3.0, baselineStart: 3.0, designFlow: 165, totalUnits: 6, availUnits: 6, curLevel: 2.80, statusText: '6×27.5m³/s · 设计165m³/s', mapPin: true },
        { key: 'p-tjl', name: '陶家路泵站', purpose: '排涝', enabled: true,  startLevel: 1.5, baselineStart: 1.5, designFlow: 200, totalUnits: 5, availUnits: 5, curLevel: 2.38, statusText: '当前水位2.38m 设计流量200m³/s（5×40）', mapPin: true },
      ],
      gatePumpOrder: [
        { kind: 'pump', key: 'p-lah' },
        { kind: 'gate', key: 'g-dm' },
        { kind: 'pump', key: 'p-sm' },
        { kind: 'gate', key: 'g-hhs' },
        { kind: 'pump', key: 'p-hqj' },
        { kind: 'gate', key: 'g-hqj' },
        { kind: 'pump', key: 'p-cj' },
        { kind: 'gate', key: 'g-cj' },
        { kind: 'pump', key: 'p-sy' },
        { kind: 'gate', key: 'g-sy' },
        { kind: 'gate', key: 'g-tm' },
        { kind: 'pump', key: 'p-tjl' },
        { kind: 'gate', key: 'g-tjl' },
        { kind: 'gate', key: 'g-lhp' },
        { kind: 'gate', key: 'g-yj' },
      ],
      tides: buildQuickTides(t0, leadHours),
      districts: S.clone(S.DEFAULT_DISTRICTS),
      videos: QUICK_GEO.videos.map((v) => ({ ...v })),
    }
  }


  function resolveInitialScope(state) {
    const scParam = query.get('scope') || ''
    const action = query.get('action') || ''
    if (action === 'plain-from-reservoir') return 'plain'
    if (scParam === 'coupled' || scParam === 'reservoir' || scParam === 'plain' || scParam === 'watershed') return scParam
    const qTaskId = query.get('task') || ''
    const qRunId = query.get('run') || ''
    if (qTaskId && state) {
      const found = S.findTaskAndRun(state, qTaskId, qRunId)
      if (found && found.task) {
        const sc = S.runScope(found.task, found.run)
        return sc === 'single-reservoir' ? 'reservoir' : sc
      }
    }
    return 'coupled'
  }

  function hydrateQuickStateFromTaskRun(q, state, taskId, runId) {
    if (!q || !state || !taskId) return null
    const found = S.findTaskAndRun(state, taskId, runId || '')
    const task = found && found.task
    if (!task) return null
    const run = (found && found.run) || (task.runs && task.runs[0]) || null
    const action = query.get('action') || 'optimize'
    const scopeParam = query.get('scope') || ''
    const rawScope = S.runScope(task, run)
    const isPlainCarry = action === 'plain-from-reservoir' || (scopeParam === 'plain' && rawScope !== 'plain')
    let scope = isPlainCarry
      ? 'plain'
      : (scopeParam === 'coupled' || scopeParam === 'reservoir' || scopeParam === 'plain' || scopeParam === 'watershed'
        ? scopeParam
        : (rawScope === 'single-reservoir' ? 'reservoir' : rawScope))
    const targetRes = S.runTargetReservoirKey(task, run) || 'smh'
    q.scope = scope
    q.targetReservoirKey = targetRes
    const savedKeys = (run && Array.isArray(run.selectedReservoirKeys) && run.selectedReservoirKeys.length)
      ? run.selectedReservoirKeys
      : (Array.isArray(task.selectedReservoirKeys) && task.selectedReservoirKeys.length
        ? task.selectedReservoirKeys
        : (rawScope === 'single-reservoir' ? [targetRes] : ['smh', 'lh', 'lb', 'sxk']))
    q.selectedReservoirKeys = savedKeys.slice()
    if (task.eventId) q.eventId = task.eventId
    if (task.t0) q.t0 = task.t0
    if (task.leadHours) q.leadHours = Number(task.leadHours)
    const lh = Number(q.leadHours || 72)
    q.stageSplitEnabled = false
    q.stageT1 = task.stageT1 ? Math.min(lh - 6, Math.max(4, Number(task.stageT1))) : Math.round(lh * 0.2)
    q.stageT2 = task.stageT2 ? Math.min(lh - 2, Math.max(q.stageT1 + 6, Number(task.stageT2))) : Math.round(lh * 0.6)
    q.rainBoundary = task.rainBoundary || '余姚市'
    q.rainDataSource = task.rainDataSource === '人工填报' ? '人工填报' : '气象预报'
    if (q.rainDataSource === '人工填报' && task.rainPattern) q.rainPattern = task.rainPattern
    else if (String(task.rainSource || '').indexOf('浙江') >= 0) q.rainSource = '浙江气象'
    else q.rainSource = '宁波气象'
    q.rainTotalMm = Number(task.rainTotalMm || q.rainTotalMm || 128.4)
    const scale = Number((run && run.rainScaleDelta) || task.rainScale || 1.0)
    const shift = Number((run && run.rainShiftDelta) || task.rainShift || 0)
    q.rainScale = scale
    q.rainScaleDelta = scale
    q.rainShiftDelta = shift
    if (MK.buildHourlyRainSeries) {
      q.hourlyRain = MK.buildHourlyRainSeries(q.t0, q.leadHours, q.rainTotalMm, q.rainPattern, q.rainShiftDelta)
    }
    const soilKey = task.soilPreset === 'wet' ? 'humid' : (task.soilPreset || 'humid')
    q.soilPreset = soilKey
    const sp = (S.SOIL_PRESETS || []).find((x) => x.value === (soilKey === 'humid' ? 'wet' : soilKey)) || (S.SOIL_PRESETS && S.SOIL_PRESETS[1])
    if (sp) { q.wu0 = sp.wu0; q.wl0 = sp.wl0; q.wd0 = sp.wd0; q.s0 = sp.s0 }
    if (task.evapDaily != null) q.evapDaily = Number(task.evapDaily)
    q.districtFactor = Number(task.districtFactor || task.districtUniformFactor || 1.0)
    if (task.presetId) q.presetId = task.presetId

    // 带入水库调度规则
    const resPlans = (run && Array.isArray(run.reservoirPlans) && run.reservoirPlans.length)
      ? run.reservoirPlans
      : (Array.isArray(task.reservoirPlans) ? task.reservoirPlans : [])
    q.reservoirs.forEach((r, idx) => {
      r.basinRainMm = S.round(q.rainTotalMm * Number(r.rainCoef || 1.0), 1)
      const hit = resPlans.find((rp) => rp.key === r.key || rp.projectName === r.name)
      if (hit) {
        if (hit.curLevel != null) r.curLevel = Number(hit.curLevel)
        if (hit.mode) r.mode = hit.mode
        if (hit.params && P && P.normalizeReservoirParams) {
          r.params = P.normalizeReservoirParams(r.mode, hit.params, r.name)
        } else if (hit.params) {
          r.params = S.clone(hit.params)
        }
        r.sourceSchemeId = hit.sourceSchemeId || ''
        r.sourceSchemeName = hit.sourceSchemeName || (run ? `沿用「${run.name}」` : '沿用原方案')
        r.preFlow = Number((r.params && (r.params.controlFlow || r.params.maxDischarge)) || r.preFlow || 50)
      } else if (run && run.preReleaseFlow != null) {
        const baseFlow = idx === 0 ? Number(run.preReleaseFlow) : Math.round(Number(run.preReleaseFlow) * [1, 0.45, 0.35, 0.25][idx])
        r.preFlow = baseFlow
        if (r.params && r.params.controlFlow != null) r.params.controlFlow = baseFlow
      }
    })
    // 带入平原河网水库出库流量方案（优先承接上游水库方案实际演算下泄过程）
    if (isPlainCarry && run) {
      const upBundle = S.buildSimulationBundle(task, run)
      const upResList = (upBundle && upBundle.reservoirs) || []
      q.reservoirs.forEach((r) => {
        const upR = upResList.find((x) => x && x.spec && (x.spec.key === r.key || x.spec.name === r.name))
        if (!upR || !Array.isArray(upR.series) || !upR.series.length) return
        const pts = upR.series
          .filter((pt) => Number(pt.relHour) >= 0)
          .map((pt, idx) => ({
            time: pt.time,
            flow: Number(pt.outflow || 0),
            _rowKey: `upof-${r.key}-${idx}-${Date.now()}`,
          }))
        if (!pts.length) return
        // 起报前 24h 实测出库：取上游方案成果中的实测值，作为平原计算的预热段，不参与缩放与编辑
        r.outflowObsPoints = upR.series
          .filter((pt) => Number(pt.relHour) < 0 && Number(pt.relHour) >= -OUTFLOW_OBS_PRE_HOURS && pt.obsOutflow != null)
          .map((pt) => ({ time: pt.time, flow: Number(pt.obsOutflow) }))
        r.outflowSchemeId = ''
        r.outflowSchemeName = `继承「${run.name}」出库过程`
        r.outflowCondition = task.seasonMode || '汛期实况联动'
        r.outflowSource = 'inherited'
        r.outflowStepHours = 1
        r.outflowScale = 1.0
        r.outflowTimeStart = pts[0].time
        r.outflowTimeEnd = pts[pts.length - 1].time
        r.outflowPoints = pts
      })
      q.activeTab = 'reservoir'
    } else {
      const resOutflows = (run && Array.isArray(run.reservoirOutflows) && run.reservoirOutflows.length)
        ? run.reservoirOutflows
        : (Array.isArray(task.reservoirOutflows) ? task.reservoirOutflows : [])
      if (resOutflows.length) {
        q.reservoirs.forEach((r) => {
          const hit = resOutflows.find((of) => of.key === r.key || of.projectName === r.name)
          if (!hit) return
          r.outflowSchemeId = hit.schemeId || ''
          r.outflowSchemeName = hit.schemeName || r.outflowSchemeName
          r.outflowCondition = hit.condition || r.outflowCondition
          r.outflowStepHours = Number(hit.stepHours || 1)
          r.outflowScale = Number(hit.scaleFactor != null ? hit.scaleFactor : 1)
          if (Array.isArray(hit.points) && hit.points.length) {
            const aligned = alignOutflowPointsToWindow(hit.points, q.t0, q.leadHours, r.outflowStepHours)
            r.outflowTimeStart = aligned.win.start
            r.outflowTimeEnd = aligned.win.end
            r.outflowPoints = aligned.points
          }
        })
      }
    }
    // 带入重点水闸与泵站参数
    const gateCfgs = (run && Array.isArray(run.gateConfigs) && run.gateConfigs.length)
      ? run.gateConfigs
      : (Array.isArray(task.gateConfigs) ? task.gateConfigs : [])
    if (gateCfgs.length) {
      q.gates.forEach((g) => {
        const hit = gateCfgs.find((x) => x.key === g.key || x.name === g.name)
        if (!hit) return
        g.enabled = hit.enabled !== false
        if (hit.opening != null) g.opening = Number(hit.opening)
        if (hit.holes != null) g.holes = Number(hit.holes)
      })
    }
    const pumpCfgs = (run && Array.isArray(run.pumpConfigs) && run.pumpConfigs.length)
      ? run.pumpConfigs
      : (Array.isArray(task.pumpConfigs) ? task.pumpConfigs : [])
    if (pumpCfgs.length) {
      q.pumps.forEach((p) => {
        const hit = pumpCfgs.find((x) => x.key === p.key || x.name === p.name)
        if (!hit) return
        p.enabled = hit.enabled !== false
        if (hit.startLevel != null) p.startLevel = Number(hit.startLevel)
        if (hit.designFlow != null) p.designFlow = Number(hit.designFlow)
      })
    } else if (run && run.pumpEarlyOffset) {
      q.pumps.forEach((p) => {
        p.startLevel = S.round(Math.max(0.5, Number(p.baselineStart || p.startLevel) - Number(run.pumpEarlyOffset || 0)), 1)
      })
    }
    // 带入潮位与水位初态
    const surgeFallback = Number((run && run.surgeDelta) || task.surgeAdd || 0)
    const taskTides = Array.isArray(task.tides) ? task.tides : []
    q.tides = buildQuickTides(q.t0, q.leadHours).map((td) => {
      const hit = taskTides.find((x) => x.quickKey === td.key || x.name === td.name)
      const merged = {
        ...td,
        dataSource: (hit && (hit.dataSource || hit.source)) || td.dataSource,
        surge: hit && hit.surge != null ? Number(hit.surge) : surgeFallback,
      }
      const series = buildTideStationSeries(merged, q.t0, q.leadHours)
      merged.observedSeries = series.observed
      merged.forecastSeries = series.forecast
      return merged
    })
    q.surgeAdd = S.round(q.tides.reduce((s, t) => s + Number(t.surge || 0), 0) / Math.max(1, q.tides.length), 2)
    if (Array.isArray(task.waterLevels) && task.waterLevels.length) {
      q.waterLevels.forEach((w) => {
        const hit = task.waterLevels.find((x) => x.key === w.key || x.name === w.name)
        if (hit && hit.level != null && hit.level !== '') {
          w.level = Number(hit.level)
          w.isDefaultFallback = false
        }
      })
    }
    // 带入任务名与自动递增的下一编号方案名
    q.planName = task.name || q.planName
    q.runName = S.nextRunName(task, scope, targetRes, q.t0)
    return {
      taskId: task.id,
      taskName: task.name,
      runId: run ? run.id : '',
      runName: run ? run.name : '',
      action,
    }
  }

  const _bootState = S.loadState()
  const _initialScope = resolveInitialScope(_bootState)
  const _initialPageKey = `forecast2/quick/${_initialScope}`

  const Page = {
    name: 'Forecast2QuickPage',
    components: {
      DispatchParamForm: window.DispatchParamForm,
      Forecast2G2Chart: window.Forecast2G2Chart,
    },
    data() {
      const state = _bootState
      const events = S.getFloodEvents()
      const presetStore = P && P.load ? P.load() : { schemes: [], scenarios: [], defaults: {} }
      const initialMode = query.get('mode') === 'expert' ? 'expert' : 'simple'
      const quickDrawer = buildDefaultQuickState(events)
      quickDrawer.scope = _initialScope
      const qTaskId = query.get('task') || ''
      const qRunId = query.get('run') || ''
      const optimizeSource = qTaskId ? hydrateQuickStateFromTaskRun(quickDrawer, state, qTaskId, qRunId) : null
      if (quickDrawer.scope === 'plain' && !qTaskId) {
        // 默认按当前 t0/leadHours 对齐平原模式出库方案
      }
      const isNewSchemeMode = Boolean(initialMode === 'expert' && optimizeSource && optimizeSource.action === 'new-scheme')
      if (initialMode === 'expert') {
        quickDrawer.layers.rainGrid = !isNewSchemeMode
        quickDrawer.layers.reservoir = true
        quickDrawer.layers.gate = false
        quickDrawer.layers.pump = false
      }
      return {
        state,
        events,
        presetStore,
        workMode: initialMode,
        optimizeSource,
        reservoirSpecList: QUICK_RES_SPEC,
        presets: loadDispatchSchemeOptions(presetStore),
        rainPatternOptions: RAIN_PATTERN_OPTIONS,
        tideSourceOptions: TIDE_SOURCE_OPTIONS,
        soilStateOptions: SOIL_STATE_OPTIONS,
        outflowSourceLabels: OUTFLOW_SOURCE_LABELS,
        outflowSourceOptions: OUTFLOW_SOURCE_OPTIONS,
        outflowStepOptions: OUTFLOW_STEP_OPTIONS,
        outflowCondOptions: outflowConditionOptions(),
        outflowRevision: 0,
        rainfallLegendItems: RAINFALL_LEGEND_ITEMS,
        reservoirModes: P ? P.RESERVOIR_MODES : [],
        modeLabel: P ? P.MODE_LABEL : {},
        belowOptions: P ? P.BELOW_RULE_OPTIONS : [],
        aboveOptions: P ? P.ABOVE_RULE_OPTIONS : [],
        quickDrawer,
        // 专家模式分步试算状态机
        currentStep: isNewSchemeMode ? 2 : 1,
        stepDone: { 1: isNewSchemeMode, 2: false, 3: false },
        stepStale: { 1: false, 2: false, 3: false },
        step3Tab: 'gatepump',
        isCalculating: false,
        showSoilDetail: false,
        resultOpen: false,
        resultStep: 1,
        step1Cat: 'reservoir',
        step1SelectedKey: 'smh',
        step1TablePage: 1,
        step2SelectedKey: 'smh',
        step3ResultTab: 'focus',
        expertPopup: { visible: false, kind: '', key: '' },
        simBundle: null,
        hourlyRainModal: { visible: false, rows: [], scaleAll: 1.0 },
        hourlyResModal: { visible: false, title: '', rows: [], bulkValue: 80, targetRes: null },
        generateModal: { visible: false, taskName: '', runName: '' },
        // 简易模式：降雨参数微调弹窗（交互优化版）
        rainTuneModal: {
          visible: false,
          tab: 'scale',
          rainScaleDelta: 1.0,
          rainShiftDelta: 0,
          plainWeightMode: 'riverZone',
          riverZoneWeights: [],
          adminWeights: [],
          hourlyRain: [],
          scaleAll: 1.0,
        },
        // 左上角自动滚动预报控制（与「预报调度一体化」共用 WATCH_KEY）
        watchStore: (() => {
          const ws = loadWatchStore()
          const firstEv = events.find((e) => e.autoForecast) || events[0] || { id: 'ty-5', name: '烟花', code: '202631', autoForecast: true, intervalHours: 6 }
          if (!ws.issuesByEvent[firstEv.id]) {
            ws.issuesByEvent[firstEv.id] = buildSeedRollIssuesForEvent(firstEv)
            saveWatchStore(ws)
          }
          return ws
        })(),
        rollPolicyVisible: false,
        rollPolicyDraft: S.clone(loadWatchStore().policy),
        rollStationOptions: ROLL_STATION_OPTIONS,
        isRollingNow: false,
        resEditorVisible: false,
        resEditorForm: null,
        resEditorSchemeRef: '',
        outflowEditorVisible: false,
        outflowEditorForm: null,
        outflowEditorSchemeRef: '',
        outflowEditorHoverIdx: null,
        saveOutflowModalVisible: false,
        saveOutflowForm: { name: '', desc: '' },
        tideModalVisible: false,
        tideModalTab: 'forecast',
        tideModalForm: null,
        tideModalHoverIdx: null,
        savePresetModalVisible: false,
        savePresetForm: { name: '', remark: '', setAsDefault: false },
        layersOpen: false,
        legendOpen: false,
        mapPanel: '',
        measureMode: '',
        measureHint: '',
        layerItems: QUICK_LAYER_ITEMS,
      }
    },
    computed: {
      isRainBoundaryLocked() {
        return Boolean(this.optimizeSource && this.optimizeSource.action === 'new-scheme')
      },
      nonForecastReservoirCount() {
        return getNonForecastReservoirs().length
      },
      reservoirIssueList() {
        if (this.quickDrawer.scope === 'plain') return []
        const list = []
        ;(this.quickDrawer.reservoirs || []).forEach((r) => {
          const errs = this.resIssues(r)
          if (errs.length) list.push({ key: r.key, name: r.name, error: errs[0] })
        })
        return list
      },
      allReadyPassed() {
        return this.reservoirIssueList.length === 0
      },
      quickChecklist() {
        const preset = this.presets.find((p) => p.id === this.quickDrawer.presetId)
        const base = [
          { title: '水雨情实测初态同步', ok: true, desc: `同步 ${this.quickDrawer.t0 || '当前整点'} 四库、河网、潮位及前期实测面雨量` },
          { title: '土壤墒情与蒸发边界', ok: true, desc: `承接实测水情同步初值及多年同期旬均蒸发（${this.quickDrawer.evapDaily} mm/d）` },
          {
            title: '预报分期与调度预案',
            ok: true,
            desc: `启用三期划分（12h / 28h / 后期）及「${preset ? preset.name : '按现状调度'}」`,
          },
          { title: '工程可用状态与检修扣减', ok: true, desc: '已自动校核水库、水闸、泵站可用孔台数上限' },
        ]
        if (this.quickDrawer.scope !== 'plain') {
          base.push({
            title: '水库调度参数物理校核',
            ok: this.reservoirIssueList.length === 0,
            desc: this.reservoirIssueList.length
              ? `${this.reservoirIssueList[0].name}：${this.reservoirIssueList[0].error}`
              : '四库起调水位与五模式参数均通过工程档案上下限校核',
          })
        }
        if (this.quickDrawer.scope === 'plain') {
          base.push({ title: '上游水库出库流量方案', ok: true, desc: '已从「预报计算参数 · 出库流量」按起报时间自动匹配四库下泄过程' })
        }
        return base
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
        void this.outflowRevision
        if (!this.outflowEditorForm) return []
        return loadOutflowSchemesForReservoir(this.outflowEditorForm.name).map((sc) => ({
          label: `${sc.name}（${sc.condition || ''}）`,
          value: sc.id,
        }))
      },
      outflowEditorTotals() {
        const f = this.outflowEditorForm
        if (!f) return { rawVol: null, scaledVol: null, peak: 0 }
        const rawVol = calcOutflowVolumeWan(f.points, f.stepHours, 1)
        const scaledVol = calcOutflowVolumeWan(f.points, f.stepHours, f.scaleFactor)
        const peak = calcOutflowPeak(f.points, f.scaleFactor)
        return { rawVol, scaledVol, peak }
      },
      outflowEditorChart() {
        const f = this.outflowEditorForm
        if (!f || !f.points || !f.points.length) return null
        const validPts = f.points.filter((p) => p.flow != null && p.flow !== '' && Number.isFinite(Number(p.flow)) && Number(p.flow) >= 0)
        if (!validPts.length) return null
        const W = 700
        const H = 196
        const padL = 46
        const padR = 16
        const padT = 14
        const padB = 24
        const plotW = W - padL - padR
        const plotH = H - padT - padB
        const scale = Number(f.scaleFactor || 1)
        const rawVals = validPts.map((p) => Number(p.flow))
        const scaledVals = validPts.map((p) => S.round(Number(p.flow) * scale, 2))
        const allVals = rawVals.concat(scaledVals)
        const minY = 0
        const maxY = Math.max(10, Math.ceil(Math.max.apply(null, allVals) * 1.15))
        const spanY = Math.max(1, maxY - minY)
        const toX = (i) => padL + (validPts.length > 1 ? (i / (validPts.length - 1)) * plotW : plotW / 2)
        const toY = (v) => padT + ((maxY - Number(v)) / spanY) * plotH
        const rawLine = validPts.map((p, i) => `${toX(i).toFixed(1)},${toY(p.flow).toFixed(1)}`).join(' ')
        const scaledLine = validPts.map((p, i) => `${toX(i).toFixed(1)},${toY(scaledVals[i]).toFixed(1)}`).join(' ')
        const yTicks = [0, 0.25, 0.5, 0.75, 1].map((r) => {
          const val = Math.round(maxY * (1 - r))
          return { val, y: padT + r * plotH }
        })
        const xTicks = []
        const stepTick = Math.max(1, Math.ceil((validPts.length - 1) / 4))
        for (let i = 0; i < validPts.length; i += stepTick) {
          xTicks.push({ x: toX(i), label: String(validPts[i].time || '').slice(11, 16) || `#${i + 1}` })
        }
        const points = validPts.map((p, i) => ({
          idx: i,
          x: toX(i),
          y: toY(scaledVals[i]),
          time: p.time,
          raw: Number(p.flow),
          scaled: scaledVals[i],
        }))
        return { W, H, padL, padR, padT, padB, rawLine, scaledLine, hasScaled: Math.abs(scale - 1) > 1e-4, yTicks, xTicks, points }
      },
      selectedQuickPinObj() {
        const pin = this.quickDrawer.selectedPin
        if (!pin) return null
        if (pin.kind === 'reservoir') return this.quickDrawer.reservoirs.find((x) => x.key === pin.key) || null
        if (pin.kind === 'gate') return this.quickDrawer.gates.find((x) => x.key === pin.key) || null
        if (pin.kind === 'pump') return this.quickDrawer.pumps.find((x) => x.key === pin.key) || null
        if (pin.kind === 'river') return this.quickDrawer.waterLevels.find((x) => x.key === pin.key) || null
        if (pin.kind === 'tide') return (this.quickDrawer.tides || []).find((x) => x.key === pin.key) || null
        if (pin.kind === 'video') return (this.quickDrawer.videos || []).find((x) => x.key === pin.key) || null
        return null
      },
      gatePumpList() {
        const q = this.quickDrawer
        return (q.gatePumpOrder || []).map((item) => {
          const row = item.kind === 'pump'
            ? q.pumps.find((x) => x.key === item.key)
            : q.gates.find((x) => x.key === item.key)
          return row ? { kind: item.kind, row } : null
        }).filter(Boolean)
      },
      rainMmLocked() {
        return this.quickDrawer.rainDataSource === '气象预报'
      },
      quickVisibleReservoirs() {
        const list = (this.quickDrawer && this.quickDrawer.reservoirs) || []
        if (this.quickDrawer && this.quickDrawer.scope === 'reservoir') {
          const keys = Array.isArray(this.quickDrawer.selectedReservoirKeys) ? this.quickDrawer.selectedReservoirKeys : []
          const filtered = keys.length ? list.filter((r) => keys.includes(r.key)) : list
          return filtered.length ? filtered : list
        }
        return list
      },
      quickIsResOnly() {
        return !!(this.quickDrawer && S.isReservoirOnlyScope(this.quickDrawer.scope))
      },
      legendHasItems() {
        const q = this.quickDrawer
        const l = q.layers || {}
        const hasPlain = S.scopeHasPlain(q.scope)
        return (
          !!l.reservoir ||
          (l.river && hasPlain) ||
          !!l.levee ||
          (l.gate && hasPlain) ||
          (l.pump && hasPlain) ||
          !!l.tide ||
          !!l.video ||
          !!l.roads ||
          !!l.riverZone ||
          !!l.rainGrid ||
          !!l.contour
        )
      },
      manualPatternLabel() {
        const hit = this.rainPatternOptions.find((o) => o.value === this.quickDrawer.rainPattern)
        return hit ? hit.label : '平均'
      },
      soilPresetLabel() {
        return SOIL_STATE_LABELS[this.quickDrawer.soilPreset] || '偏湿润'
      },
      soilPresetMetricsText() {
        const vals = readLandSurfaceStateParams(this.quickDrawer.soilPreset)
        if (!vals) return '该墒情态暂未配置详细参数，可在「预报入参预设」中补充'
        return `WU0=${vals.wu0} / WL0=${vals.wl0} / WD0=${vals.wd0} / S0=${vals.s0} mm · FR0=${vals.fr0}`
      },
      tideModalChart() {
        const f = this.tideModalForm
        if (!f) return null
        const obs = f.observedSeries || []
        const fc = f.forecastSeries || []
        const all = obs.concat(fc)
        if (!all.length) return null
        const W = 460
        const H = 260
        const padL = 36
        const padR = 14
        const padT = 16
        const padB = 28
        const plotW = W - padL - padR
        const plotH = H - padT - padB
        const vals = all.map((p) => Number(p.value || 0))
        const minY = Math.min(-1, Math.floor(Math.min.apply(null, vals) * 2) / 2)
        const maxY = Math.max(5, Math.ceil(Math.max.apply(null, vals) * 2) / 2)
        const spanY = Math.max(1, maxY - minY)
        const toX = (idx) => padL + (all.length > 1 ? (idx / (all.length - 1)) * plotW : plotW / 2)
        const toY = (v) => padT + ((maxY - Number(v || 0)) / spanY) * plotH
        const obsPts = obs.map((p, i) => `${toX(i).toFixed(1)},${toY(p.value).toFixed(1)}`).join(' ')
        const fcStartIdx = Math.max(0, obs.length - 1)
        const fcPtsList = (obs.length ? [obs[obs.length - 1]] : []).concat(fc)
        const fcPts = fcPtsList.map((p, i) => `${toX(fcStartIdx + i).toFixed(1)},${toY(p.value).toFixed(1)}`).join(' ')
        const splitX = toX(obs.length - 1)
        const yTicks = []
        for (let t = Math.ceil(minY); t <= Math.floor(maxY); t += 1) {
          yTicks.push({ val: t, y: toY(t) })
        }
        const xLabels = []
        ;[0, Math.floor(all.length * 0.33), Math.floor(all.length * 0.66), all.length - 1].forEach((idx) => {
          if (all[idx]) xLabels.push({ x: toX(idx), text: String(all[idx].time || '').slice(5, 16) })
        })
        const points = all.map((p, i) => ({
          idx: i,
          x: toX(i),
          y: toY(p.value),
          time: p.time,
          value: p.value,
          kind: i < obs.length ? '实测' : '预报',
        }))
        return { W, H, padL, padR, padT, padB, obsPts, fcPts, splitX, yTicks, xLabels, points }
      },
      allLayersSelected() {
        const l = (this.quickDrawer && this.quickDrawer.layers) || {}
        return (this.layerItems || []).length > 0 && this.layerItems.every((item) => Boolean(l[item.key]))
      },
      // 专家模式步骤与试算成果计算属性（共享 Forecast2MakerShared）
      stepsMeta() {
        const base = [
          { num: 1, title: '1. 降雨预报', sub: '气象/雨型/分区权重' },
          { num: 2, title: this.quickDrawer.scope === 'plain' ? '2. 水库出流' : '2. 水库调度', sub: this.quickDrawer.scope === 'plain' ? '下泄过程边界' : '5模式/分期控泄' },
        ]
        if (!this.quickIsResOnly) base.push({ num: 3, title: '3. 平原河道', sub: '闸泵/潮位/河道初态' })
        return base
      },
      lastStepNum() {
        return this.stepsMeta.length
      },
      activeZoneWeights() {
        return this.quickDrawer.plainWeightMode === 'admin'
          ? (this.quickDrawer.adminWeights || [])
          : (this.quickDrawer.riverZoneWeights || [])
      },
      hourlyRainSum() {
        return S.round((this.quickDrawer.hourlyRain || []).reduce((s, r) => s + Number(r.rain || 0), 0), 1)
      },
      hourlyRainEditedCount() {
        return (this.quickDrawer.hourlyRain || []).filter((r) => r.edited).length
      },
      zoneWeightEditedCount() {
        return (this.activeZoneWeights || []).filter((z) => Math.abs(Number(z.coef || 1) - Number(z.defaultCoef || 1)) > 0.005).length
      },
      hasRainTuning() {
        const q = this.quickDrawer
        if (!q) return false
        return Math.abs(Number(q.rainScaleDelta != null ? q.rainScaleDelta : 1) - 1) > 0.005
          || Number(q.rainShiftDelta || 0) !== 0
          || this.hourlyRainEditedCount > 0
          || this.zoneWeightEditedCount > 0
      },
      simpleRainSummaryText() {
        const q = this.quickDrawer
        const parts = [`雨强 ×${Number(q.rainScaleDelta != null ? q.rainScaleDelta : 1).toFixed(2)}`]
        const sh = Number(q.rainShiftDelta || 0)
        if (sh !== 0) parts.push(`雨峰 ${sh > 0 ? '+' : ''}${sh}h`)
        if (this.hourlyRainEditedCount > 0) parts.push(`手改 ${this.hourlyRainEditedCount} 时段`)
        if (this.zoneWeightEditedCount > 0) parts.push(`权重微调 ${this.zoneWeightEditedCount} 区`)
        parts.push(`加权 ${this.effectiveCityRainMm} mm`)
        return parts.join(' · ')
      },
      effectiveCityRainMm() {
        const useTuned = this.workMode === 'expert' || this.hasRainTuning
        const scale = Number(useTuned ? (this.quickDrawer.rainScaleDelta != null ? this.quickDrawer.rainScaleDelta : 1) : (this.quickDrawer.rainScale || 1))
        const wts = this.activeZoneWeights
        const avgCoef = useTuned && wts.length
          ? wts.reduce((s, z) => s + Number(z.coef || 1), 0) / wts.length
          : 1
        const base = useTuned && (this.quickDrawer.hourlyRain || []).length
          ? this.hourlyRainSum
          : Number(this.quickDrawer.rainTotalMm || 0)
        return S.round(base * scale * avgCoef, 1)
      },
      rainTuneDraftActiveWeights() {
        const m = this.rainTuneModal
        return m.plainWeightMode === 'admin' ? (m.adminWeights || []) : (m.riverZoneWeights || [])
      },
      rainTuneDraftHourlySum() {
        return S.round((this.rainTuneModal.hourlyRain || []).reduce((s, r) => s + Number(r.rain || 0), 0), 1)
      },
      rainTuneDraftEditedCount() {
        return (this.rainTuneModal.hourlyRain || []).filter((r) => r.edited).length
      },
      rainTuneDraftAvgCoef() {
        const wts = this.rainTuneDraftActiveWeights
        if (!wts.length) return 1
        return S.round(wts.reduce((s, z) => s + Number(z.coef || 1), 0) / wts.length, 3)
      },
      rainTuneDraftEffectiveMm() {
        const base = (this.rainTuneModal.hourlyRain || []).length ? this.rainTuneDraftHourlySum : Number(this.quickDrawer.rainTotalMm || 0)
        const scale = Number(this.rainTuneModal.rainScaleDelta || 1)
        return S.round(base * scale * this.rainTuneDraftAvgCoef, 1)
      },
      rainTunePreviewChart() {
        const rows = this.rainTuneModal.hourlyRain || []
        if (!rows.length) return null
        const scale = Number(this.rainTuneModal.rainScaleDelta || 1)
        const vals = rows.map((r) => S.round(Number(r.rain || 0) * scale, 2))
        const maxVal = Math.max(1, ...vals)
        let peakIdx = 0
        vals.forEach((v, i) => { if (v > vals[peakIdx]) peakIdx = i })
        const W = 680
        const H = 124
        const padL = 34
        const padR = 12
        const padT = 14
        const padB = 22
        const plotW = W - padL - padR
        const plotH = H - padT - padB
        const step = plotW / rows.length
        const barW = Math.max(2, step - 1.5)
        const bars = rows.map((r, i) => {
          const v = vals[i]
          const h = Math.max(0.5, (v / (maxVal * 1.12)) * plotH)
          return {
            hour: r.hour,
            time: r.time,
            val: v,
            edited: !!r.edited,
            isPeak: i === peakIdx,
            x: +(padL + i * step + (step - barW) / 2).toFixed(1),
            y: +(padT + plotH - h).toFixed(1),
            w: +barW.toFixed(1),
            h: +h.toFixed(1),
          }
        })
        const xTicks = [0, Math.floor(rows.length * 0.33), Math.floor(rows.length * 0.66), rows.length - 1]
          .filter((idx, i, arr) => rows[idx] && arr.indexOf(idx) === i)
          .map((idx) => ({
            x: +(padL + (idx + 0.5) * step).toFixed(1),
            text: String(rows[idx].time || '').slice(5, 16),
          }))
        return {
          W, H, padL, padR, padT, padB,
          yTop: (maxVal * 1.12).toFixed(1),
          yMid: (maxVal * 0.56).toFixed(1),
          peakVal: vals[peakIdx].toFixed(1),
          peakTime: String(rows[peakIdx].time || '').slice(5, 16),
          bars,
          xTicks,
        }
      },
      rollPolicy() {
        return (this.watchStore && this.watchStore.policy) || DEFAULT_WATCH_POLICY
      },
      activeRollingEvent() {
        const qId = this.quickDrawer && this.quickDrawer.eventId
        if (qId) {
          const hit = (this.events || []).find((e) => e.id === qId)
          if (hit) return hit
        }
        return (this.events || []).find((e) => e.autoForecast) || (this.events || [])[0] || { id: 'ty-5', name: '烟花', code: '202631', autoForecast: true, intervalHours: 6 }
      },
      nextRollLabel() {
        if (!this.rollPolicy.enabled) return '已暂停'
        const ev = this.activeRollingEvent
        const hrs = ev && ev.autoForecast
          ? Number(ev.intervalHours || this.rollPolicy.eventIntervalHours || 3)
          : Number(this.rollPolicy.routineIntervalHours || 6)
        const list = (this.watchStore && this.watchStore.issuesByEvent && this.watchStore.issuesByEvent[ev.id]) || []
        const latest = list.length ? list[list.length - 1] : null
        const baseMs = latest ? parseRollTs(latest.t0) : Date.now()
        const nextStr = fmtRollStamp(baseMs + hrs * 3600000).slice(5, 16)
        return `下次 ${nextStr}（每${hrs}h）`
      },
      hardViolations() {
        const list = []
        if (this.quickDrawer.scope !== 'plain') {
          ;(this.quickVisibleReservoirs || []).forEach((r) => {
            const lv = Number(r.curLevel)
            if (lv < r.deadLevel || lv > r.checkLevel) {
              list.push(`${r.name}起调水位(${lv}m)越界（须在死水位 ${r.deadLevel}m ~ 校核 ${r.checkLevel}m 之间）`)
            }
            const errs = this.resIssues(r)
            if (errs.length) list.push(`${r.name}：${errs[0]}`)
          })
        }
        return list
      },
      canConfirmGenerate() {
        if (this.hardViolations.length) return false
        const last = this.lastStepNum
        return this.stepDone[1] && this.stepDone[last] && !this.stepStale[1] && !this.stepStale[last]
      },
      step1AllGroups() {
        if (!MK.buildStep1Groups) return { reservoir: [], riverZone: [], admin: [] }
        return MK.buildStep1Groups(
          this.quickDrawer.hourlyRain,
          this.quickDrawer.rainScaleDelta,
          this.quickDrawer.soilPreset,
          this.quickVisibleReservoirs,
          this.quickDrawer.riverZoneWeights,
          this.quickDrawer.adminWeights
        )
      },
      step1ActiveRows() {
        return this.step1AllGroups[this.step1Cat] || []
      },
      step1PagedRows() {
        const ps = 6
        const start = (this.step1TablePage - 1) * ps
        return this.step1ActiveRows.slice(start, start + ps)
      },
      step1ActiveItem() {
        const rows = this.step1ActiveRows
        return rows.find((x) => x.key === this.step1SelectedKey) || rows[0] || null
      },
      step1RainFlowSpec() {
        return MK.buildStep1RainFlowSpec ? MK.buildStep1RainFlowSpec(this.step1ActiveItem) : null
      },
      step2ActiveRes() {
        const list = (this.simBundle && this.simBundle.reservoirs) || []
        return list.find((r) => r.spec.key === this.step2SelectedKey) || list[0] || null
      },
      step2ChartSpec() {
        return MK.buildStep2ChartSpec ? MK.buildStep2ChartSpec(this.step2ActiveRes) : null
      },
      step3FocusSummary() {
        const list = (this.simBundle && this.simBundle.focusStations) || []
        let normal = 0
        let warn = 0
        let ensure = 0
        let maxWarnHrs = 0
        let maxEnsureHrs = 0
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
      expertPopupDetail() {
        if (this.workMode !== 'expert' || !MK.buildExpertPopupDetail) return null
        return MK.buildExpertPopupDetail(this.expertPopup, this.simBundle, this.currentStep, this.stepDone)
      },
    },
    mounted() {
      this.quickDrawer.visible = true
      if (!this.optimizeSource) this.refreshQuickRunName()
      const typicalId = query.get('fromTypical') || ''
      if (typicalId) {
        try {
          const raw = JSON.parse(localStorage.getItem('yy.typicalFloods.v1') || 'null')
          const hit = Array.isArray(raw) ? raw.find((x) => x && x.id === typicalId) : null
          if (hit) {
            this._hydratingTypical = true
            const q = this.quickDrawer
            // 0) 同步历史场次到场次下拉选项 & 匹配雨型标识
            if (Array.isArray(this.events) && !this.events.some((e) => e && e.id === hit.id)) {
              this.events.unshift({
                id: hit.id,
                name: hit.name,
                code: hit.code || hit.id,
                type: hit.eventType || 'typhoon',
                startTime: hit.startTime,
                endTime: hit.endTime,
              })
            }
            q.eventId = hit.id
            const nm = String(hit.name || '')
            if (nm.includes('菲特')) q.rainPattern = 'feite'
            else if (nm.includes('利奇马')) q.rainPattern = 'lekima'
            else if (nm.includes('烟花')) q.rainPattern = 'yanhua'
            else if (hit.eventType === 'meiyu') q.rainPattern = 'average'
            else q.rainPattern = 'yanhua'
            q.evapDaily = calcEvapByRainPattern(q.rainPattern)

            // 1) 历史时间窗口与完整逐时实测雨型（完全复现历史）
            const lh = Number(hit.durationHours || 72)
            const snapLead = lh <= 12 ? 6 : (lh <= 36 ? 24 : (lh <= 60 ? 48 : 72))
            if (hit.startTime) q.t0 = String(hit.startTime).slice(0, 16)
            q.leadHours = snapLead
            q.rainDataSource = '人工填报'
            q.rainTotalMm = Math.min(800, Math.max(10, Number(hit.cityObsRainMm || 128.4)))
            if (Array.isArray(hit.hourlyRain) && hit.hourlyRain.length) {
              const srcHr = hit.hourlyRain
              const mapped = []
              for (let i = 0; i < snapLead; i += 1) {
                const srcPt = srcHr[Math.min(srcHr.length - 1, Math.floor((i / snapLead) * srcHr.length))]
                const ts = srcPt && srcPt.time ? String(srcPt.time).slice(0, 16) : q.t0
                mapped.push({
                  hour: i + 1,
                  time: ts,
                  short: ts.slice(5, 16),
                  rain: Number((srcPt && srcPt.mm) || 0),
                  edited: true,
                })
              }
              const mappedSum = mapped.reduce((s, p) => s + Number(p.rain || 0), 0)
              if (mappedSum > 0 && Math.abs(mappedSum - q.rainTotalMm) > 0.5) {
                const factor = q.rainTotalMm / mappedSum
                mapped.forEach((p) => { p.rain = S.round(p.rain * factor, 2) })
              }
              q.hourlyRain = mapped
            } else if (typeof this.onManualRainChange === 'function') {
              this.onManualRainChange()
            }

            // 2) 历史初态：前期土壤湿润度 + 河网起涨底水 + 四大水库起调水位与库区面雨量
            const init = hit.initialState || {}
            if (init.soilPreset) {
              q.soilPreset = init.soilPreset
              if (init.soilPreset === 'wet') { q.wu0 = 20; q.wl0 = 76; q.wd0 = 29; q.s0 = 18 }
              else if (init.soilPreset === 'dry') { q.wu0 = 10; q.wl0 = 42; q.wd0 = 16; q.s0 = 8 }
              else { q.wu0 = 18; q.wl0 = 68; q.wd0 = 25; q.s0 = 14 }
            }
            const hydroList = Array.isArray(hit.hydroStations) ? hit.hydroStations : []
            if (Array.isArray(q.waterLevels)) {
              const yyInit = Number(init.yuyaoInitLevel)
              q.waterLevels.forEach((wl) => {
                if (!wl) return
                const stHit = hydroList.find((s) => s && s.category === 'river' && (s.name === wl.name || wl.name.includes(s.name.replace(/站$/, ''))))
                if (stHit && Number.isFinite(Number(stHit.startVal))) {
                  wl.level = Number(stHit.startVal)
                  wl.isDefaultFallback = false
                  wl.isEdited = true
                } else if (Number.isFinite(yyInit) && wl.name && wl.name.includes('余姚')) {
                  wl.level = yyInit
                  wl.isDefaultFallback = false
                  wl.isEdited = true
                }
              })
            }

            const resInit = init.reservoirInitLevels || {}
            const resRainList = Array.isArray(hit.reservoirRain) ? hit.reservoirRain : []
            let appliedDispatchCount = 0
            const dispList = Array.isArray(hit.dispatchList) ? hit.dispatchList : []
            ;(q.reservoirs || []).forEach((r) => {
              if (!r) return
              if (Number.isFinite(Number(resInit[r.key]))) {
                r.curLevel = Number(resInit[r.key])
              }
              const rr = resRainList.find((x) => x && (x.key === r.key || r.name.includes(x.name)))
              if (rr && Number.isFinite(Number(rr.totalMm))) {
                r.basinRainMm = Number(rr.totalMm)
              } else {
                r.basinRainMm = S.round(q.rainTotalMm * Number(r.rainCoef || 1.0), 1)
              }
              // 4) 带入已记录的水库历史调度参数
              const dHit = dispList.find((d) => d && d.projType === 'reservoir' && (d.projName === r.name || r.name.includes(d.projName) || d.projName.includes(r.name.replace(/水库$/, ''))))
              if (dHit) {
                const flow = Number(dHit.controlFlow != null ? dHit.controlFlow : dHit.maxFlow)
                if (Number.isFinite(flow) && flow > 0) {
                  r.mode = 'flow'
                  r.preFlow = flow
                  r.params = P && P.normalizeReservoirParams
                    ? P.normalizeReservoirParams('flow', { controlFlow: flow, afterFloodLevel: Number(r.floodLimit || 15.28), maxProtectLevel: Number(r.floodHigh || 17.28) }, r.projectName)
                    : { ...(r.params || {}), controlFlow: flow }
                  r.sourceSchemeName = `典型场次历史调度（${flow} m³/s）`
                  appliedDispatchCount += 1
                }
              }
            })

            // 3) 历史外江潮位过程（镇海 / 陶家路 / 三江口等）
            const tidePeakTarget = Number(hit.tidePeak || 2.95)
            ;(q.tides || []).forEach((td) => {
              if (!td) return
              const stTide = hydroList.find((s) => s && s.category === 'tide' && (s.name.includes(td.name.replace(/\(.*?\)/g, '')) || td.name.includes(s.name.replace(/潮位站|站$/g, ''))))
              td.dataSource = '实测数据'
              if (stTide && Array.isArray(stTide.series) && stTide.series.length) {
                td.astroPeak = Number(stTide.peakVal || tidePeakTarget)
                td.surge = S.round(Math.max(0, td.astroPeak - 2.95), 2)
                td.forecastSeries = stTide.series.slice(0, snapLead).map((pt) => ({ time: pt.time, value: Number(pt.value) }))
              } else {
                td.astroPeak = tidePeakTarget
                td.surge = S.round(Math.max(0, tidePeakTarget - 2.95), 2)
                const ser = buildTideStationSeries(td, q.t0, snapLead)
                td.observedSeries = ser.observed
                td.forecastSeries = ser.forecast
              }
            })
            q.surgeAdd = S.round((q.tides || []).reduce((s, t) => s + Number(t.surge || 0), 0) / Math.max(1, (q.tides || []).length), 2)

            // 4) 带入已记录的重点水闸与泵站历史调度参数（部分工程调度数据）
            ;(q.gates || []).forEach((g) => {
              const dHit = dispList.find((d) => d && d.projType === 'sluice' && (d.projName === g.name || g.name.includes(d.projName) || d.projName.includes(g.name)))
              if (dHit) {
                g.enabled = true
                if (Number.isFinite(Number(dHit.holes))) g.holes = Math.min(g.totalHoles || 36, Math.max(1, Number(dHit.holes)))
                if (Number.isFinite(Number(dHit.opening))) g.opening = Number(dHit.opening)
                appliedDispatchCount += 1
              }
            })
            ;(q.pumps || []).forEach((pm) => {
              const dHit = dispList.find((d) => d && d.projType === 'pump' && (d.projName === pm.name || pm.name.includes(d.projName) || d.projName.includes(pm.name)))
              if (dHit) {
                pm.enabled = true
                if (Number.isFinite(Number(dHit.startLevel))) pm.startLevel = Number(dHit.startLevel)
                if (Number.isFinite(Number(dHit.maxFlow)) && Number(dHit.maxFlow) > 0) pm.designFlow = Math.min(300, Number(dHit.maxFlow))
                appliedDispatchCount += 1
              }
            })

            const shortName = String(hit.name || typicalId).replace(/（.*?）/g, '').slice(0, 18)
            q.planName = `${shortName}/${snapLead}h/${Number(q.rainTotalMm).toFixed(1)}mm（历史复现）`
            q.runName = `${shortName}-历史复现-01`
            this.$nextTick(() => {
              this._hydratingTypical = false
            })
            if (window.ArcoVue && ArcoVue.Message) {
              ArcoVue.Message.success(
                `已完整复现「${hit.name}」：历史雨型(${q.rainTotalMm}mm) + 外江潮型(${tidePeakTarget}m) + 历史初态 + ${appliedDispatchCount} 处历史工程调度`
              )
            }
          }
        } catch (_) { this._hydratingTypical = false }
      }
      if (this.isRainBoundaryLocked && this.workMode === 'expert') {
        const { vTask, vRun } = this.buildVirtualTaskAndRun()
        this.simBundle = S.buildSimulationBundle(vTask, vRun)
      }
      this._onStorageSync = (e) => {
        if (P && e && e.key === P.STORAGE_KEY) this.reloadPresetStore(false)
        if (e && e.key === WATCH_KEY) this.watchStore = loadWatchStore()
      }
      window.addEventListener('storage', this._onStorageSync)
      window.__onForecast2MenuSelect = (key) => {
        if (String(key || '').indexOf('forecast2/quick/') !== 0) return false
        const sc = key.split('/')[2]
        if (sc !== 'coupled' && sc !== 'reservoir' && sc !== 'plain') return false
        if (this.quickDrawer.scope !== sc) {
          this.quickDrawer.scope = sc
          if (sc === 'plain') this.quickDrawer.activeTab = 'reservoir'
          if (sc === 'reservoir' && (this.quickDrawer.activeTab === 'boundary' || this.quickDrawer.activeTab === 'gatepump')) {
            this.quickDrawer.activeTab = 'basic'
          }
        }
        return true
      }
      window.dispatchEvent(new CustomEvent('f2-scope-sync', { detail: { scope: this.quickDrawer.scope } }))
      this.$nextTick(() => {
        setTimeout(() => this.initQuickMap(), 120)
      })
    },
    beforeUnmount() {
      if (this._onStorageSync) window.removeEventListener('storage', this._onStorageSync)
      if (window.__onForecast2MenuSelect) delete window.__onForecast2MenuSelect
      this.destroyQuickMap()
    },
    watch: {
      'quickDrawer.layers': {
        deep: true,
        handler() { this.renderQuickMapOverlays() },
      },
      'quickDrawer.showInfoPanels'() { this.renderQuickMapOverlays() },
      'quickDrawer.scope'(nextScope) {
        if (this.quickDrawer && this.quickDrawer.layers) this.quickDrawer.layers.river = false
        if (nextScope === 'plain') this.autoMatchPlainOutflows(false)
        if (S.isReservoirOnlyScope(nextScope) && this.currentStep === 3) this.currentStep = 2
        if (nextScope === 'reservoir' && (this.quickDrawer.activeTab === 'boundary' || this.quickDrawer.activeTab === 'gatepump')) {
          this.quickDrawer.activeTab = 'basic'
        }
        if (this.workMode === 'expert') this.markStepDirty(1)
        try {
          const u = new URL(location.href)
          u.searchParams.set('scope', nextScope)
          window.history.replaceState({}, '', u.toString())
        } catch (_) { /* ignore */ }
        window.dispatchEvent(new CustomEvent('f2-scope-sync', { detail: { scope: nextScope } }))
        this.refreshQuickRunName()
        this.renderQuickMapOverlays()
      },
      'quickDrawer.selectedReservoirKeys': {
        deep: true,
        handler() {
          if (this.workMode === 'expert') {
            this.markStepDirty(1)
            const list = this.quickVisibleReservoirs
            if (list.length && !list.some((r) => r.key === this.step1SelectedKey)) this.step1SelectedKey = list[0].key
            if (list.length && !list.some((r) => r.key === this.step2SelectedKey)) this.step2SelectedKey = list[0].key
          }
          this.refreshQuickRunName()
          this.renderQuickMapOverlays()
        },
      },
      'quickDrawer.t0'() {
        if (this._hydratingTypical) return
        this.refreshQuickTides()
        this.rebuildHourlyRain()
        this.refreshQuickRunName()
        if (this.quickDrawer && this.quickDrawer.scope === 'plain') this.autoMatchPlainOutflows(false)
      },
      'quickDrawer.leadHours'() {
        if (this._hydratingTypical) return
        this.refreshQuickTides()
        this.rebuildHourlyRain()
        this.refreshQuickName()
        if (this.quickDrawer && this.quickDrawer.scope === 'plain') this.autoMatchPlainOutflows(false)
      },
      'quickDrawer.rainDataSource'(v) {
        if (this._hydratingTypical) return
        if (v === '气象预报') this.applyForecastRainMm(true)
        else {
          this.syncManualReservoirRain()
          this.rebuildHourlyRain()
          this.refreshQuickName()
        }
      },
      'quickDrawer.rainPattern'(v) {
        if (this._hydratingTypical) return
        if (this.quickDrawer) this.quickDrawer.evapDaily = calcEvapByRainPattern(v)
        this.rebuildHourlyRain()
      },
      'quickDrawer.rainSource'() {
        if (this._hydratingTypical) return
        if (this.rainMmLocked) this.applyForecastRainMm(true)
      },
      'quickDrawer.rainTotalMm'() {
        if (this._hydratingTypical) return
        this.syncManualReservoirRain()
      },
    },
    methods: {
      floodEventLabel(e) {
        const store = window.FieldTyphoonStore
        if (store && typeof store.eventDisplayLabel === 'function') return store.eventDisplayLabel(e)
        return (e && e.name) || ''
      },
      layerIconSvg,
      refreshQuickTides() {
        const q = this.quickDrawer
        if (!q) return
        const nextList = buildQuickTides(q.t0, q.leadHours)
        const oldMap = {}
        ;(q.tides || []).forEach((t) => { oldMap[t.key] = t })
        q.tides = nextList.map((item) => {
          const prev = oldMap[item.key]
          if (!prev) return item
          const merged = { ...item, dataSource: prev.dataSource || item.dataSource, surge: Number(prev.surge || 0) }
          const series = buildTideStationSeries(merged, q.t0, q.leadHours)
          merged.observedSeries = series.observed
          merged.forecastSeries = series.forecast
          return merged
        })
      },
      syncManualReservoirRain() {
        const total = Number(this.quickDrawer && this.quickDrawer.rainTotalMm)
        const base = Number.isFinite(total) && total >= 0 ? total : 0
        this.quickDrawer.cityRainMm = S.round(base * 1.0, 1)
        ;(this.quickDrawer.reservoirs || []).forEach((r) => {
          const coef = Number(r.rainCoef || 1.0)
          r.basinRainMm = S.round(base * coef, 1)
        })
      },
      onManualRainChange() {
        this.syncManualReservoirRain()
        this.refreshQuickName()
      },
      outflowSchemesOf(resName) {
        void this.outflowRevision
        return loadOutflowSchemesForReservoir(resName)
      },
      selectedOutflowOf(r) {
        if (!r) return null
        if (r.outflowPoints && r.outflowPoints.length) {
          return {
            id: r.outflowSchemeId || '',
            name: r.outflowSchemeName || '自定义出库过程',
            conditionKey: r.outflowConditionKey || '',
            condition: r.outflowCondition || '—',
            source: r.outflowSource || 'manual',
            timeStart: r.outflowTimeStart || r.outflowPoints[0].time,
            timeEnd: r.outflowTimeEnd || r.outflowPoints[r.outflowPoints.length - 1].time,
            stepHours: Number(r.outflowStepHours || 1),
            scaleFactor: Number(r.outflowScale != null ? r.outflowScale : 1.0),
            points: r.outflowPoints,
            obsPoints: alignedOutflowObsPoints(r, this.quickDrawer && this.quickDrawer.t0),
          }
        }
        const list = loadOutflowSchemesForReservoir(r.name)
        return list.find((s) => s.id === r.outflowSchemeId) || list[0] || null
      },
      outflowPeakText(r) {
        const sc = this.selectedOutflowOf(r)
        if (!sc) return '—'
        return `${calcOutflowPeak(sc.points, r.outflowScale)} m³/s`
      },
      outflowVolumeText(r) {
        const sc = this.selectedOutflowOf(r)
        if (!sc) return '—'
        const vol = calcOutflowVolumeWan(sc.points, sc.stepHours, r.outflowScale)
        return vol == null ? '—' : `${vol.toFixed(2)} 万m³`
      },
      autoMatchPlainOutflows(showTip) {
        const t0 = this.quickDrawer && this.quickDrawer.t0
        const lh = this.quickDrawer && this.quickDrawer.leadHours
        ;(this.quickDrawer.reservoirs || []).forEach((r) => {
          const hit = matchOutflowForReservoir(r.name, t0)
          if (hit) applyOutflowSchemeFields(r, hit, t0, lh)
        })
        this.renderQuickMapOverlays()
        if (showTip) ArcoVue.Message.success('已按起报时间与预见期自动匹配各水库出库流量方案')
      },
      openOutflowEditor(r) {
        if (!r) return
        const sc = this.selectedOutflowOf(r)
        const t0 = this.quickDrawer && this.quickDrawer.t0
        const lh = this.quickDrawer && this.quickDrawer.leadHours
        const step = Number(r.outflowStepHours || (sc && sc.stepHours) || 1)
        const win = computeForecastWindow(t0, lh)
        const rawPts = (r.outflowPoints && r.outflowPoints.length) ? r.outflowPoints : ((sc && sc.points) || [])
        const aligned = (r.outflowTimeStart === win.start && r.outflowTimeEnd === win.end && rawPts.length)
          ? rawPts.map((p, idx) => ({ time: p.time, flow: p.flow != null ? Number(p.flow) : null, _rowKey: `eopt-${idx}-${Date.now()}` }))
          : alignOutflowPointsToWindow(rawPts, t0, lh, step).points
        this.outflowEditorSchemeRef = r.outflowSchemeId || (sc ? sc.id : '')
        this.outflowEditorHoverIdx = null
        this.outflowEditorForm = {
          resKey: r.key,
          name: r.name,
          schemeName: r.outflowSchemeName || (sc ? sc.name : `${r.name} 出库过程`),
          conditionKey: r.outflowConditionKey || (sc && sc.conditionKey) || 'main-flood',
          source: r.outflowSource || (sc && sc.source) || 'measured',
          sourceDesc: r.outflowSourceDesc || (sc && sc.sourceDesc) || '',
          timeRange: [win.start, win.end],
          timeWindowText: win.text,
          stepHours: step,
          scaleFactor: Number(r.outflowScale != null ? r.outflowScale : 1.0),
          points: aligned,
          fileName: aligned.length ? '当前过程' : '',
        }
        this.outflowEditorVisible = true
      },
      closeOutflowEditor() {
        this.outflowEditorVisible = false
      },
      onOutflowStepChange() {
        const f = this.outflowEditorForm
        if (!f) return
        const t0 = this.quickDrawer && this.quickDrawer.t0
        const lh = this.quickDrawer && this.quickDrawer.leadHours
        const { win, points } = alignOutflowPointsToWindow(f.points, t0, lh, f.stepHours)
        f.timeRange = [win.start, win.end]
        f.timeWindowText = win.text
        f.points = points
      },
      applyOutflowEditorScheme(schemeId) {
        const f = this.outflowEditorForm
        if (!f) return
        if (!schemeId) {
          this.outflowEditorSchemeRef = ''
          return
        }
        const sc = loadOutflowSchemesForReservoir(f.name).find((s) => s.id === schemeId)
        if (!sc) return
        const t0 = this.quickDrawer && this.quickDrawer.t0
        const lh = this.quickDrawer && this.quickDrawer.leadHours
        const step = Number(sc.stepHours || f.stepHours || 1)
        const { win, points } = alignOutflowPointsToWindow(sc.points, t0, lh, step)
        f.schemeName = sc.name
        f.conditionKey = sc.conditionKey || 'main-flood'
        f.source = sc.source || 'measured'
        f.sourceDesc = sc.sourceDesc || ''
        f.timeRange = [win.start, win.end]
        f.timeWindowText = win.text
        f.stepHours = step
        f.scaleFactor = Number(sc.scaleFactor != null ? sc.scaleFactor : 1)
        f.points = points
        f.fileName = '已对齐预报时段'
        ArcoVue.Message.success(`已带入「${sc.name}」并对齐至 ${win.text}`)
      },
      addOutflowPoint() {
        const f = this.outflowEditorForm
        if (!f) return
        const pts = f.points || []
        const step = Number(f.stepHours || 1)
        let nextTime = f.timeRange && f.timeRange[0] ? String(f.timeRange[0]) : (this.quickDrawer.t0 || formatStamp(new Date()))
        if (pts.length) {
          const prev = new Date(String(pts[pts.length - 1].time).replace(' ', 'T'))
          if (!isNaN(prev.getTime())) {
            prev.setHours(prev.getHours() + step)
            nextTime = formatStamp(prev)
          }
        }
        pts.push({ time: nextTime, flow: 0, _rowKey: 'opt-' + Date.now() })
        if (pts.length) f.timeRange = [pts[0].time, pts[pts.length - 1].time]
      },
      removeOutflowPoint(idx) {
        const f = this.outflowEditorForm
        if (!f || !f.points) return
        f.points.splice(idx, 1)
        if (f.points.length) f.timeRange = [f.points[0].time, f.points[f.points.length - 1].time]
      },
      downloadOutflowTemplate() {
        const csv = '时间,流量m3/s\n2026-09-12 08:00,22\n2026-09-12 09:00,30\n2026-09-12 10:00,42\n'
        const blob = new Blob([csv], { type: 'text/csv;charset=utf-8' })
        const a = document.createElement('a')
        a.href = URL.createObjectURL(blob)
        a.download = '出库流量过程模板.csv'
        a.click()
        URL.revokeObjectURL(a.href)
      },
      pickOutflowFile() {
        if (this.$refs.outflowFileInput) this.$refs.outflowFileInput.click()
      },
      onOutflowFile(ev) {
        const file = ev.target && ev.target.files && ev.target.files[0]
        if (ev.target) ev.target.value = ''
        if (!file || !this.outflowEditorForm) return
        const reader = new FileReader()
        reader.onload = () => {
          const pts = parseOutflowCsvText(reader.result).sort((a, b) => String(a.time).localeCompare(String(b.time)))
          if (!pts.length) {
            ArcoVue.Message.warning('文件中没有可用的出库流量过程')
            return
          }
          this.outflowEditorForm.points = pts
          this.outflowEditorForm.fileName = file.name
          this.outflowEditorForm.timeRange = [pts[0].time, pts[pts.length - 1].time]
          ArcoVue.Message.success(`已导入「${file.name}」共 ${pts.length} 个时刻`)
        }
        reader.readAsText(file, 'utf-8')
      },
      validateOutflowEditorForm() {
        const f = this.outflowEditorForm
        if (!f) return '表单为空'
        if (!String(f.schemeName || '').trim()) return '请填写出库方案名称'
        if (!f.points || !f.points.length) return '请添加或上传出库流量过程'
        const invalid = f.points.some((p) => p.flow === null || p.flow === '' || !Number.isFinite(Number(p.flow)) || Number(p.flow) < 0 || !Number.isFinite(Date.parse(String(p.time).replace(' ', 'T'))))
        if (invalid) return '过程存在缺值、负流量或无效时间，请补齐后再保存'
        if (!(Number(f.scaleFactor) > 0)) return '缩放系数必须大于 0'
        return ''
      },
      saveOutflowEditor() {
        const err = this.validateOutflowEditorForm()
        if (err) {
          ArcoVue.Message.warning(err)
          return
        }
        const f = this.outflowEditorForm
        const r = this.quickDrawer.reservoirs.find((item) => item.key === f.resKey)
        if (r) {
          const condOpt = (this.outflowCondOptions || []).find((c) => c.value === f.conditionKey)
          const pts = f.points.slice().sort((a, b) => String(a.time).localeCompare(String(b.time)))
          r.outflowSchemeId = this.outflowEditorSchemeRef || ''
          r.outflowSchemeName = String(f.schemeName).trim()
          r.outflowConditionKey = f.conditionKey
          r.outflowCondition = condOpt ? condOpt.name : '主汛期（汛限水位）'
          r.outflowSource = f.source
          r.outflowSourceDesc = f.sourceDesc
          r.outflowTimeStart = (f.timeRange && f.timeRange[0]) || pts[0].time
          r.outflowTimeEnd = (f.timeRange && f.timeRange[1]) || pts[pts.length - 1].time
          r.outflowStepHours = Number(f.stepHours || 1)
          r.outflowScale = Number(f.scaleFactor || 1)
          r.outflowPoints = pts.map((p) => ({ time: p.time, flow: Number(p.flow), _rowKey: p._rowKey }))
        }
        this.outflowEditorVisible = false
        if (this.workMode === 'expert') this.markStepDirty(2)
        this.renderQuickMapOverlays()
        ArcoVue.Message.success(`${f.name}出库流量设置已应用`)
      },
      openSaveOutflowModal() {
        const err = this.validateOutflowEditorForm()
        if (err) {
          ArcoVue.Message.warning(err)
          return
        }
        const f = this.outflowEditorForm
        this.saveOutflowForm = {
          name: `${f.schemeName.replace(/（自定义）$/, '')}`,
          desc: f.sourceDesc || '由一键模式平原河网设置沉淀至预报计算参数',
        }
        this.saveOutflowModalVisible = true
      },
      confirmSaveAsOutflow() {
        const f = this.outflowEditorForm
        const nextName = String(this.saveOutflowForm.name || '').trim()
        if (!nextName) {
          ArcoVue.Message.warning('请填写出库流量方案名称')
          return
        }
        const condOpt = (this.outflowCondOptions || []).find((c) => c.value === f.conditionKey)
        const stepH = Number(f.stepHours || 1)
        const pts = f.points.slice().sort((a, b) => String(a.time).localeCompare(String(b.time))).map((p, idx) => {
          const h = Number((idx * stepH).toFixed(2))
          return { offsetHours: h, time: h + 'h', flow: Number(p.flow) }
        })
        const durH = pts.length >= 2 ? Number((pts[pts.length - 1].offsetHours - pts[0].offsetHours).toFixed(2)) : Math.max(stepH, Number(this.cfg && this.cfg.leadHours) || 24)
        const prepStore = window.MonitoringPrepStore
        const prepData = window.ForecastPreparationData
        const list = prepStore
          ? prepStore.load(prepStore.KEYS.outflowSchemes, (prepData && prepData.seeds && prepData.seeds.outflows) || OUTFLOW_SEED_FALLBACK)
          : OUTFLOW_SEED_FALLBACK.slice()
        const code = 'OF-YY-' + String(list.length + 1).padStart(3, '0')
        const nowStamp = formatStamp(new Date())
        const newRec = {
          id: 'of-' + Date.now(),
          code,
          name: nextName,
          applicableObjects: [f.name],
          conditionKey: f.conditionKey,
          condition: condOpt ? condOpt.name : '主汛期（汛限水位）',
          source: f.source || 'manual',
          durationHours: durH > 0 ? durH : 24,
          stepHours: stepH,
          scaleFactor: Number(f.scaleFactor || 1),
          updatedAt: nowStamp,
          sourceDesc: String(this.saveOutflowForm.desc || '').trim() || '由一键模式另存为出库流量方案',
          points: pts,
        }
        list.unshift(newRec)
        if (prepStore) prepStore.save(prepStore.KEYS.outflowSchemes, list)
        this.outflowRevision += 1
        this.outflowEditorSchemeRef = newRec.id
        f.schemeName = newRec.name
        this.saveOutflowModalVisible = false
        ArcoVue.Message.success(`已保存为「预报计算参数 · 出库流量」方案：${newRec.name}（${code}）`)
      },
      schemesForReservoir(name) {
        if (!P || !P.schemesFor) return []
        return P.schemesFor('reservoir', name, this.presetStore)
      },
      resSummary(r) {
        return P && P.summary ? P.summary(r) : '—'
      },
      resIssues(r) {
        const errs = []
        if (!r) return errs
        const lv = Number(r.curLevel)
        if (!Number.isFinite(lv)) {
          errs.push('请填写起调水位')
        } else if (lv < Number(r.deadLevel) || lv > Number(r.checkLevel)) {
          errs.push(`起调水位须在死水位 ${r.deadLevel} m 至校核水位 ${r.checkLevel} m 之间`)
        }
        if (P && P.issues) errs.push(...P.issues(r))
        return [...new Set(errs)]
      },
      reloadPresetStore(showTip) {
        if (!P || !P.load) return
        this.presetStore = P.load()
        this.presets = loadDispatchSchemeOptions(this.presetStore)
        if (showTip) ArcoVue.Message.success('已从「调度预案」同步最新预案列表')
      },
      goDispatchSchemes() {
        location.href = S.navUrl('dispatch-parameter-schemes.html')
      },
      onResLevelChange(r) {
        if (!r) return
        const row = (this.quickDrawer.waterLevels || []).find((w) => w.key === r.wlKey)
        if (row && Number.isFinite(Number(r.curLevel))) row.level = Number(r.curLevel)
        this.renderQuickMapOverlays()
      },
      onWaterLevelChange(w) {
        if (w) {
          const hit = (this.quickDrawer.reservoirs || []).find((r) => r.wlKey === w.key)
          if (hit && Number.isFinite(Number(w.level))) hit.curLevel = Number(w.level)
        }
        this.renderQuickMapOverlays()
      },
      applyQuickPreset(presetId) {
        if (!P) return
        const store = P.load()
        this.presetStore = store
        this.presets = loadDispatchSchemeOptions(store)
        if (!presetId || presetId === 'preset-current') {
          const fresh = buildDefaultQuickState(this.events)
          this.quickDrawer.reservoirs.forEach((r) => {
            const spec = QUICK_RES_SPEC.find((s) => s.key === r.key) || { currentFlow: 50, name: r.name }
            r.mode = 'flow'
            r.params = P.normalizeReservoirParams('flow', {
              controlFlow: spec.currentFlow,
              afterFloodLevel: Number(Number(r.floodLimit).toFixed(2)),
              maxProtectLevel: Number(Number(r.floodHigh).toFixed(2)),
            }, r.name)
            r.sourceSchemeId = ''
            r.sourceSchemeName = '按现状调度（当前流量控制）'
          })
          this.quickDrawer.gates = fresh.gates
          this.quickDrawer.pumps = fresh.pumps
          this.renderQuickMapOverlays()
          ArcoVue.Message.success('已按各工程当前开度与流量恢复现状调度（流量控制）')
          return
        }
        const scenario = (store.scenarios || []).find((sc) => sc.id === presetId)
        if (scenario) {
          let matchedRes = 0
          let matchedGate = 0
          let matchedPump = 0
          this.quickDrawer.reservoirs.forEach((r) => {
            const member = (scenario.members || []).find((m) => m.projectType === 'reservoir' && m.projectName === r.name)
            if (!member) return
            r.mode = member.mode
            r.params = P.normalizeReservoirParams(member.mode, member.params, r.name)
            r.sourceSchemeId = member.sourceSchemeId || ''
            r.sourceSchemeName = member.sourceSchemeName || scenario.name
            matchedRes += 1
          })
          ;(this.quickDrawer.gates || []).forEach((g) => {
            const member = (scenario.members || []).find((m) => m.projectType === 'sluice' && m.projectName === g.name)
            if (!member) return
            const norm = P.normalizeGateParams ? P.normalizeGateParams(member.params, g.name) : member.params
            g.enabled = norm.enabled !== false
            g.opening = Number(norm.openLevel != null ? norm.openLevel : g.opening)
            g.holes = Number(norm.holes != null ? norm.holes : g.holes)
            matchedGate += 1
          })
          ;(this.quickDrawer.pumps || []).forEach((p) => {
            const member = (scenario.members || []).find((m) => m.projectType === 'pump' && m.projectName === p.name)
            if (!member) return
            const norm = P.normalizePumpParams ? P.normalizePumpParams(member.params, p.name) : member.params
            p.enabled = norm.enabled !== false
            p.startLevel = Number(norm.startLevel != null ? norm.startLevel : p.startLevel)
            p.designFlow = Number(norm.designFlow != null ? norm.designFlow : p.designFlow)
            matchedPump += 1
          })
          this.renderQuickMapOverlays()
          ArcoVue.Message.success(`已带入联合调度预案「${scenario.name}」（同步 ${matchedRes} 座水库、${matchedGate} 座水闸、${matchedPump} 座泵站）`)
          return
        }
        const scheme = (store.schemes || []).find((sc) => sc.id === presetId)
        if (scheme && scheme.projectType === 'reservoir') {
          const target = this.quickDrawer.reservoirs.find((r) => r.name === scheme.projectName)
          if (target) {
            target.mode = scheme.mode
            target.params = P.normalizeReservoirParams(scheme.mode, scheme.params, target.name)
            target.sourceSchemeId = scheme.id
            target.sourceSchemeName = scheme.name
            this.renderQuickMapOverlays()
            ArcoVue.Message.success(`已为「${target.name}」带入方案「${scheme.name}」`)
          }
        }
      },
      applySingleResScheme(r, schemeId) {
        if (!r || !P) return
        if (!schemeId) {
          r.sourceSchemeId = ''
          r.sourceSchemeName = ''
          return
        }
        const scheme = this.schemesForReservoir(r.name).find((sc) => sc.id === schemeId)
        if (!scheme) return
        r.mode = scheme.mode
        r.params = P.normalizeReservoirParams(scheme.mode, scheme.params, r.name)
        r.sourceSchemeId = scheme.id
        r.sourceSchemeName = scheme.name
        this.renderQuickMapOverlays()
        ArcoVue.Message.success(`已为「${r.name}」带入「${scheme.name}」参数`)
      },
      onQuickResModeChange(r) {
        if (!r || !P) return
        r.params = P.emptyParams('reservoir', r.mode, r.name)
        r.sourceSchemeId = ''
        r.sourceSchemeName = '自定义参数'
        this.renderQuickMapOverlays()
      },
      onQuickResParamMutate(r) {
        if (r && r.sourceSchemeId) {
          r.sourceSchemeId = ''
          r.sourceSchemeName = r.sourceSchemeName ? r.sourceSchemeName.replace(/（已微调）$/, '') + '（已微调）' : '自定义参数'
        }
        this.renderQuickMapOverlays()
      },
      confirmQuickPin() {
        const pin = this.quickDrawer.selectedPin
        if (pin && pin.kind === 'reservoir' && this.selectedQuickPinObj) {
          const errs = this.resIssues(this.selectedQuickPinObj)
          if (errs.length) {
            ArcoVue.Message.warning(`${this.selectedQuickPinObj.name}：${errs[0]}`)
            return
          }
        }
        this.quickDrawer.selectedPin = null
        this.renderQuickMapOverlays()
        ArcoVue.Message.success('站点调度参数已同步生效')
      },
      openResEditor(r) {
        if (!r || !P) return
        this.reloadPresetStore(false)
        this.resEditorForm = P.clone(r)
        this.resEditorForm.params = P.normalizeReservoirParams(this.resEditorForm.mode, this.resEditorForm.params, this.resEditorForm.projectName)
        this.resEditorSchemeRef = r.sourceSchemeId || ''
        this.resEditorVisible = true
      },
      closeResEditor() {
        this.resEditorVisible = false
      },
      openTideModal(station) {
        if (!station) return
        this.tideModalForm = {
          key: station.key,
          name: station.name,
          dataSource: station.dataSource || '预报数据',
          surge: Number(station.surge || 0),
          appliedSurge: Number(station.surge || 0),
          pendingCorrection: Number(station.surge || 0),
          observedSeries: (station.observedSeries || []).map((r) => ({ ...r })),
          forecastSeries: (station.forecastSeries || []).map((r) => ({ ...r })),
        }
        this.tideModalTab = 'forecast'
        this.tideModalHoverIdx = null
        this.tideModalVisible = true
      },
      applyTideCorrection() {
        const f = this.tideModalForm
        if (!f) return
        const nextVal = Number(f.pendingCorrection || 0)
        const delta = nextVal - Number(f.appliedSurge || 0)
        f.forecastSeries = (f.forecastSeries || []).map((r) => ({
          ...r,
          value: S.round(Number(r.value || 0) + delta, 2),
        }))
        f.appliedSurge = nextVal
        f.surge = nextVal
        ArcoVue.Message.success(`已应用修正系数 ${nextVal >= 0 ? '+' : ''}${nextVal.toFixed(2)} m`)
      },
      saveTideModal() {
        const f = this.tideModalForm
        if (!f) return
        const idx = (this.quickDrawer.tides || []).findIndex((t) => t.key === f.key)
        if (idx >= 0) {
          this.quickDrawer.tides.splice(idx, 1, {
            ...this.quickDrawer.tides[idx],
            dataSource: f.dataSource,
            surge: Number(f.surge || 0),
            observedSeries: (f.observedSeries || []).map((r) => ({ ...r })),
            forecastSeries: (f.forecastSeries || []).map((r) => ({ ...r })),
          })
          const sum = this.quickDrawer.tides.reduce((s, t) => s + Number(t.surge || 0), 0)
          this.quickDrawer.surgeAdd = S.round(sum / Math.max(1, this.quickDrawer.tides.length), 2)
        }
        this.tideModalVisible = false
        ArcoVue.Message.success(`已保存「${f.name}」潮位边界设置`)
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
        const scheme = this.schemesForReservoir(this.resEditorForm.projectName).find((sc) => sc.id === schemeId)
        if (!scheme) return
        this.resEditorForm.mode = scheme.mode
        this.resEditorForm.params = P.normalizeReservoirParams(scheme.mode, scheme.params, this.resEditorForm.projectName)
        this.resEditorForm.sourceSchemeId = scheme.id
        this.resEditorForm.sourceSchemeName = scheme.name
        ArcoVue.Message.success(`已带入「${scheme.name}」参数，可继续调整`)
      },
      saveResEditor() {
        const form = this.resEditorForm
        if (!form) return
        const errs = this.resIssues(form)
        if (errs.length) {
          ArcoVue.Message.warning(errs[0])
          return
        }
        const idx = this.quickDrawer.reservoirs.findIndex((r) => r.key === form.key)
        if (idx >= 0) {
          this.quickDrawer.reservoirs.splice(idx, 1, P.clone(form))
          this.onResLevelChange(this.quickDrawer.reservoirs[idx])
        }
        this.resEditorVisible = false
        if (this.workMode === 'expert') this.markStepDirty(2)
        ArcoVue.Message.success(`${form.projectName}调度参数已应用`)
      },
      openSavePresetModal() {
        const form = this.resEditorForm
        if (!form || !P) return
        const errs = P.issues(form)
        if (errs.length) {
          ArcoVue.Message.warning(errs[0])
          return
        }
        const shortName = form.projectName.replace(/水库$/, '')
        this.savePresetForm = {
          name: `${shortName}${this.modeLabel[form.mode] || ''}方案`,
          remark: '由一键模式配置沉淀至调度预案库',
          setAsDefault: false,
        }
        this.savePresetModalVisible = true
      },
      confirmSaveAsPreset() {
        const form = this.resEditorForm
        const name = String(this.savePresetForm.name || '').trim()
        if (!name) {
          ArcoVue.Message.warning('请填写调度预案名称')
          return
        }
        const errs = P.issues(form)
        if (errs.length) {
          ArcoVue.Message.warning(errs[0])
          return
        }
        const store = P.load()
        const proj = P.projects().find((item) => item.type === 'reservoir' && item.name === form.projectName)
        const projectId = (proj && proj.id) || form.projectId
        const record = {
          id: P.nextId('ps'),
          projectId,
          projectType: 'reservoir',
          projectName: form.projectName,
          name,
          mode: form.mode,
          params: P.clone(form.params),
          remark: String(this.savePresetForm.remark || '').trim(),
          updatedAt: formatStamp(new Date()),
        }
        store.schemes.unshift(record)
        if (this.savePresetForm.setAsDefault || !store.defaults[projectId]) {
          store.defaults[projectId] = record.id
        }
        P.save(store)
        this.presetStore = P.load()
        this.presets = loadDispatchSchemeOptions(this.presetStore)
        form.sourceSchemeId = record.id
        form.sourceSchemeName = record.name
        this.resEditorSchemeRef = record.id
        this.savePresetModalVisible = false
        ArcoVue.Message.success(`已另存为「${form.projectName} · ${name}」并同步至调度预案`)
      },
      applyForecastRainMm(refreshName) {
        const mm = RAIN_FORECAST_MM[this.quickDrawer.rainSource]
        if (mm == null) return
        this.quickDrawer.rainTotalMm = mm
        this.syncManualReservoirRain()
        this.rebuildHourlyRain()
        if (refreshName) this.refreshQuickName()
      },
      toggleAllLayers() {
        const nextVal = !this.allLayersSelected
        ;(this.layerItems || []).forEach((item) => {
          this.quickDrawer.layers[item.key] = nextVal
        })
        if (nextVal) this.legendOpen = true
        this.renderQuickMapOverlays()
      },
      resetQuickState() {
        this.reloadPresetStore(false)
        const fresh = buildDefaultQuickState(this.events)
        fresh.visible = true
        this.quickDrawer = fresh
        this.$nextTick(() => {
          setTimeout(() => this.initQuickMap(), 80)
        })
      },
      goTasks() {
        location.href = S.navUrl('forecast2-tasks.html')
      },
      destroyQuickMap() {
        this.clearQuickMeasure()
        if (this._quickMap) {
          try { this._quickMap.remove() } catch (_) { /* ignore */ }
          this._quickMap = null
          this._quickOverlay = null
          this._rainLayerGroup = null
          this._rainRenderer = null
          this._rainClipBoundary = null
          this._quickTile = null
          this._quickBoundary = null
        }
      },
      initQuickMap() {
        const el = this.$refs.quickMapCanvas
        if (!el || !window.L) return
        if (this._quickMap) {
          this._quickMap.invalidateSize()
          this.renderQuickMapOverlays()
          return
        }
        const map = Vue.markRaw(L.map(el, { zoomControl: false, attributionControl: true, minZoom: 9, maxZoom: 17 }))
        L.control.zoom({ position: 'bottomright' }).addTo(map)
        map.setView(QUICK_MAP_HOME.center, QUICK_MAP_HOME.zoom)
        map.attributionControl.setPrefix(false)
        this._quickMap = map
        if (typeof map.createPane === 'function' && typeof L.svg === 'function') {
          const rainPane = map.createPane('yuyaoRainPane')
          rainPane.style.zIndex = 390
          rainPane.style.pointerEvents = 'none'
          const rainRenderer = Vue.markRaw(L.svg({ pane: 'yuyaoRainPane' }))
          this._rainRenderer = rainRenderer
          if (typeof rainRenderer.on === 'function') {
            rainRenderer.on('update', () => this.syncYuyaoRainClip())
          }
          this._rainLayerGroup = Vue.markRaw(L.layerGroup().addTo(map))
        }
        this._quickOverlay = Vue.markRaw(L.layerGroup().addTo(map))
        this.applyQuickBasemap()
        this.loadQuickBoundary()
        this.renderQuickMapOverlays()
        setTimeout(() => { if (this._quickMap) this._quickMap.invalidateSize() }, 160)
      },
      applyQuickBasemap() {
        if (!this._quickMap || !window.L) return
        const spec = QUICK_BASEMAPS[this.quickDrawer.basemap] || QUICK_BASEMAPS.basic
        if (this._quickTile) this._quickMap.removeLayer(this._quickTile)
        this._quickTile = Vue.markRaw(L.tileLayer(spec.url, {
          maxZoom: 17, subdomains: spec.subdomains, attribution: spec.attribution,
        })).addTo(this._quickMap)
      },
      setQuickBasemap(v) {
        this.quickDrawer.basemap = v
        this.applyQuickBasemap()
      },
      resetQuickMapView() {
        this.layersOpen = false
        this.legendOpen = false
        this.mapPanel = ''
        this.clearQuickMeasure()
        if (this._quickMap) this._quickMap.setView(QUICK_MAP_HOME.center, QUICK_MAP_HOME.zoom)
      },
      toggleMapPanel(key) {
        if (key === 'layers') {
          this.layersOpen = !this.layersOpen
          return
        }
        if (key === 'legend') {
          this.legendOpen = !this.legendOpen
          if (this.legendOpen) {
            this.mapPanel = ''
            this.clearQuickMeasure()
          }
          return
        }
        this.legendOpen = false
        this.mapPanel = this.mapPanel === key ? '' : key
        if (this.mapPanel !== 'tools') this.clearQuickMeasure()
      },
      onLayerToggle(key) {
        if (this.quickDrawer && this.quickDrawer.layers && this.quickDrawer.layers[key]) {
          this.legendOpen = true
          if (this.mapPanel === 'base' || this.mapPanel === 'tools') {
            this.mapPanel = ''
            this.clearQuickMeasure()
          }
        }
        this.renderQuickMapOverlays()
      },
      clearQuickMeasure() {
        this.measureMode = ''
        this.measureHint = ''
        this._measurePoints = []
        if (this._measureLayer && this._quickMap) {
          try { this._quickMap.removeLayer(this._measureLayer) } catch (_) { /* ignore */ }
          this._measureLayer = null
        }
        if (this._quickMap && this._measureClickHandler) {
          this._quickMap.off('click', this._measureClickHandler)
          this._measureClickHandler = null
        }
      },
      startQuickMeasure(mode) {
        if (!this._quickMap || !window.L) return
        this.clearQuickMeasure()
        this.measureMode = mode
        this.measureHint = mode === 'area' ? '点击地图取样，至少 3 点后双击结束测面' : '点击地图取样，双击结束测距'
        this._measurePoints = []
        this._measureLayer = Vue.markRaw(L.layerGroup().addTo(this._quickMap))
        this._measureClickHandler = (e) => {
          this._measurePoints.push([e.latlng.lat, e.latlng.lng])
          this._drawQuickMeasure()
        }
        this._quickMap.on('click', this._measureClickHandler)
        this._quickMap.once('dblclick', (e) => {
          L.DomEvent.stop(e)
          this._finishQuickMeasure()
        })
      },
      _drawQuickMeasure() {
        if (!this._measureLayer || !window.L) return
        this._measureLayer.clearLayers()
        const pts = this._measurePoints
        pts.forEach((p) => {
          L.circleMarker(p, { radius: 4, color: '#165DFF', weight: 2, fillColor: '#fff', fillOpacity: 1 }).addTo(this._measureLayer)
        })
        if (pts.length < 2) return
        if (this.measureMode === 'area' && pts.length >= 3) {
          L.polygon(pts, { color: '#165DFF', weight: 2, fillColor: '#165DFF', fillOpacity: 0.12 }).addTo(this._measureLayer)
        } else {
          L.polyline(pts, { color: '#165DFF', weight: 2.5 }).addTo(this._measureLayer)
        }
      },
      _finishQuickMeasure() {
        const pts = this._measurePoints || []
        if (this.measureMode === 'line' && pts.length >= 2) {
          let m = 0
          for (let i = 1; i < pts.length; i += 1) {
            m += this._quickMap.distance(pts[i - 1], pts[i])
          }
          this.measureHint = `测距结果：${m >= 1000 ? (m / 1000).toFixed(2) + ' km' : Math.round(m) + ' m'}`
        } else if (this.measureMode === 'area' && pts.length >= 3) {
          const ring = pts.concat([pts[0]])
          let area = 0
          for (let i = 0; i < ring.length - 1; i += 1) {
            const a = ring[i]
            const b = ring[i + 1]
            area += (a[1] * b[0] - b[1] * a[0])
          }
          const sqm = Math.abs(area) * 0.5 * 111320 * 111320 * Math.cos((QUICK_MAP_HOME.center[0] * Math.PI) / 180)
          this.measureHint = `测面结果：${sqm >= 1e6 ? (sqm / 1e6).toFixed(2) + ' km²' : Math.round(sqm) + ' m²'}`
        } else {
          this.measureHint = '取样点不足，请重新测量'
        }
        this.measureMode = ''
        if (this._quickMap && this._measureClickHandler) {
          this._quickMap.off('click', this._measureClickHandler)
          this._measureClickHandler = null
        }
      },
      applyYuyaoBoundaryGeo(geo) {
        if (!geo || !this._quickMap || !window.L) return
        const rings = extractYuyaoRings(geo)
        setYuyaoRings(rings)
        if (this._quickBoundary) {
          try { this._quickMap.removeLayer(this._quickBoundary) } catch (_) { /* ignore */ }
        }
        this._quickBoundary = Vue.markRaw(L.geoJSON(geo, {
          style: { color: '#165DFF', weight: 2.2, opacity: 0.9, fillColor: '#165DFF', fillOpacity: 0.05 },
          interactive: false,
        }).addTo(this._quickMap))
        if (this._rainRenderer && rings.length) {
          if (this._rainClipBoundary) {
            try { this._quickMap.removeLayer(this._rainClipBoundary) } catch (_) { /* ignore */ }
          }
          this._rainClipBoundary = Vue.markRaw(L.polygon(rings, {
            pane: 'yuyaoRainPane',
            renderer: this._rainRenderer,
            interactive: false,
            stroke: false,
            fill: true,
            fillOpacity: 0,
          }).addTo(this._quickMap))
          this.syncYuyaoRainClip()
        }
      },
      syncYuyaoRainClip() {
        syncYuyaoRainClip(this._rainRenderer, this._rainClipBoundary, 'f2-yuyao-rain-clip')
      },
      loadQuickBoundary() {
        if (!this._quickMap || !window.L) return
        if (window.PlainMapBoundaries && window.PlainMapBoundaries.city) {
          this.applyYuyaoBoundaryGeo(window.PlainMapBoundaries.city)
          return
        }
        if (typeof fetch !== 'function') return
        fetch('./data/yuyao-boundary.json')
          .then((r) => (r.ok ? r.json() : null))
          .then((geo) => {
            if (!geo || !this._quickMap) return
            this.applyYuyaoBoundaryGeo(geo)
            this.renderQuickMapOverlays()
          })
          .catch(() => {})
      },
      focusQuickPin(kind, key, panMap) {
        this.quickDrawer.selectedPin = { kind, key }
        if (kind === 'reservoir') this.quickDrawer.activeTab = 'reservoir'
        else if (kind === 'gate' || kind === 'pump') {
          if (this.quickDrawer.scope !== 'reservoir') this.quickDrawer.activeTab = 'gatepump'
        } else if (kind === 'tide') {
          if (this.quickDrawer.scope !== 'reservoir') this.quickDrawer.activeTab = 'boundary'
          if (this.quickDrawer.layers) this.quickDrawer.layers.tide = true
        }
        if (panMap && this._quickMap) {
          const coord = kind === 'reservoir' ? QUICK_GEO.reservoirs[key]
            : kind === 'gate' ? QUICK_GEO.gates[key]
            : kind === 'pump' ? QUICK_GEO.pumps[key]
            : kind === 'tide' ? QUICK_GEO.tides[key]
            : kind === 'video' ? ((this.quickDrawer.videos || []).find((v) => v.key === key) || {}).coord
            : QUICK_GEO.rivers[key]
          if (coord) this._quickMap.setView(coord, Math.max(this._quickMap.getZoom(), 12))
        }
        this.renderQuickMapOverlays()
      },
      renderQuickMapOverlays() {
        if (!this._quickOverlay || !window.L) return
        this._quickOverlay.clearLayers()
        const q = this.quickDrawer
        const sel = q.selectedPin

        if (q.layers.adminZone && window.PlainMapBoundaries && window.PlainMapBoundaries.towns) {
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
              }).addTo(this._quickOverlay)
            },
          }).addTo(this._quickOverlay)
        }

        if (q.layers.riverZone) {
          QUICK_GEO.zones.forEach((z) => {
            L.polygon(z.ring, {
              color: '#165DFF', weight: 1.2, opacity: 0.55, fillColor: '#165DFF', fillOpacity: 0.06, interactive: false,
            }).addTo(this._quickOverlay)
          })
          L.polyline(QUICK_GEO.mainRiverLine, { color: '#165DFF', weight: 4, opacity: 0.8 }).addTo(this._quickOverlay)
          QUICK_GEO.tributaries.forEach((line) => {
            L.polyline(line, { color: '#4080FF', weight: 2.2, opacity: 0.65, dashArray: '5,4' }).addTo(this._quickOverlay)
          })
        }

        if (q.layers.roads) {
          QUICK_GEO.roads.forEach((line) => {
            L.polyline(line, { color: '#86909C', weight: 2, opacity: 0.85 }).addTo(this._quickOverlay)
          })
        }

        if (q.layers.levee) {
          const wlMap = {}
          ;(q.waterLevels || []).forEach((w) => { wlMap[w.key] = Number(w.level) })
          const quickLevees = [
            { key: 'lv-1', name: '余姚城区—侯青江堤段', river: '姚江干流 · 城区核心', section: '开丰桥 / 余姚', wlKey: 'wl-yy', warn: 2.10, ensure: 2.60, crest: 4.13 },
            { key: 'lv-2', name: '丈亭—河姆渡堤段', river: '姚江干流 · 中下游', section: '丈亭 / 河姆渡', wlKey: 'wl-zt', warn: 2.00, ensure: 2.50, crest: 3.69 },
            { key: 'lv-3', name: '蜀山闸上下—西横河堤段', river: '姚江干流 · 蜀山—西横河', section: '蜀山闸上 / 蜀山闸下', wlKey: 'wl-ss', warn: 2.00, ensure: 2.60, crest: 4.13 },
            { key: 'lv-4', name: '姚江上游—永思桥/开丰桥段', river: '姚江干流 · 姚西上游', section: '永思桥 / 菁江渡 / 开丰桥', wlKey: 'wl-xhhy', warn: 2.00, ensure: 2.50, crest: 3.96 },
            { key: 'lv-5', name: '姚江下游—三江口/北渡堤段', river: '姚江干流 · 三江口/北渡', section: '姚江大闸 / 宁波三江口 / 北渡', wlKey: 'wl-bd', warn: 2.40, ensure: 3.40, crest: 3.73 },
          ]
          quickLevees.forEach((lv) => {
            const pts = (QUICK_GEO.leveeLines && QUICK_GEO.leveeLines[lv.key]) || []
            if (!pts.length) return
            const cur = Number.isFinite(wlMap[lv.wlKey]) ? wlMap[lv.wlKey] : 1.5
            const meta = leveeRiskMeta(cur, lv.warn, lv.ensure, lv.crest)
            const fb = S.round(lv.crest - cur, 2)
            const tip =
              `<div class="f2-levee-tip">` +
              `<strong>${lv.name}（${meta.risk}）</strong>` +
              `<div>关联河段：${lv.river}</div>` +
              `<div>断面：${lv.section}</div>` +
              `<div>有效堤顶 ${lv.crest.toFixed(2)}m · 水位 ${cur.toFixed(2)}m · 超高 ${fb.toFixed(2)}m</div>` +
              `</div>`
            L.polyline(pts, {
              color: meta.color,
              weight: 3.6,
              opacity: 0.92,
              dashArray: '8,4',
            })
              .bindTooltip(tip, {
                sticky: true,
                direction: 'top',
                opacity: 1,
                className: 'f2-levee-tooltip',
              })
              .addTo(this._quickOverlay)
          })
        }

        if (this._rainLayerGroup) this._rainLayerGroup.clearLayers()
        const rainTarget = this._rainLayerGroup || this._quickOverlay
        const rainVecOpts = this._rainRenderer ? { pane: 'yuyaoRainPane', renderer: this._rainRenderer } : {}
        if (q.layers.riverZoneArea && Array.isArray(M.RIVER_ZONE_POLYGONS)) {
          M.RIVER_ZONE_POLYGONS.forEach((z) => {
            L.polygon(z.ring, { ...rainVecOpts, color: z.color, weight: 1.6, dashArray: '5,4', fillColor: z.color, fillOpacity: 0.14, interactive: false }).addTo(rainTarget)
            L.marker(z.center, {
              interactive: false,
              icon: L.divIcon({ className: 'f2-leaflet-pin-wrap', html: `<span class="f2-zone-map-label" style="border-color:${z.color};color:${z.color};">${z.name}</span>`, iconSize: [0, 0], iconAnchor: [24, 10] }),
            }).addTo(this._quickOverlay)
          })
        }

        if (q.layers.contour) {
          const scaleFactor = this.workMode === 'expert' ? Number(q.rainScaleDelta || 1) : Number(q.rainScale || 1)
          const ratio = (Number(q.rainTotalMm || 128.4) / 128.4) * scaleFactor
          const bands = buildContourBands(ratio)
          bands.forEach((band) => {
            L.polygon(band.ring, {
              ...rainVecOpts,
              color: band.color,
              weight: 1.4,
              opacity: 0.85,
              fillColor: band.color,
              fillOpacity: 0.30,
              smoothFactor: 2.0,
              interactive: false,
            }).addTo(rainTarget)
            if (band.tag) {
              const tagPt = band.ring.find((pt) => isPointInYuyaoBoundary(pt[0], pt[1]))
              if (tagPt) {
                L.marker(tagPt, {
                  interactive: false,
                  icon: L.divIcon({
                    className: 'f2-leaflet-pin-wrap',
                    html: `<span class="f2-contour-label">${band.tag}</span>`,
                    iconSize: [0, 0],
                    iconAnchor: [0, 0],
                  }),
                }).addTo(this._quickOverlay)
              }
            }
          })
        }

        if (q.layers.rainGrid) {
          const scaleFactor = this.workMode === 'expert' ? Number(q.rainScaleDelta || 1) : Number(q.rainScale || 1)
          const ratio = (Number(q.rainTotalMm || 128.4) / 128.4) * scaleFactor
          const dLat = 0.055
          const dLng = 0.065
          for (let r = 0; r < 13; r += 1) {
            const lat = 29.69 + r * dLat
            for (let c = 0; c < 9; c += 1) {
              const lng = 120.88 + c * dLng
              if (!cellIntersectsYuyao(lat, lng, dLat, dLng)) continue
              const val = calcFieldRainMm(lat, lng, ratio)
              const col = rainfallColor(val)
              if (!col) continue
              const bounds = [[lat - dLat / 2, lng - dLng / 2], [lat + dLat / 2, lng + dLng / 2]]
              L.rectangle(bounds, {
                ...rainVecOpts,
                color: 'rgba(255, 255, 255, 0.72)',
                weight: 0.9,
                fillColor: col,
                fillOpacity: 0.36,
                interactive: false,
              }).addTo(rainTarget)
              if (isPointInYuyaoBoundary(lat, lng)) {
                L.marker([lat, lng], {
                  interactive: false,
                  icon: L.divIcon({
                    className: 'f2-leaflet-pin-wrap',
                    html: `<span class="f2-rain-grid-label">${val}</span>`,
                    iconSize: [0, 0],
                    iconAnchor: [0, 0],
                  }),
                }).addTo(this._quickOverlay)
              }
            }
          }
        }
        if ((q.layers.contour || q.layers.rainGrid) && this._rainRenderer) {
          this.syncYuyaoRainClip()
        }

        if (q.layers.reservoir) {
          const b = this.workMode === 'expert' ? this.simBundle : null
          const resList = q.scope === 'reservoir' ? this.quickVisibleReservoirs : q.reservoirs
          resList.forEach((r) => {
            const coord = QUICK_GEO.reservoirs[r.key]
            if (!coord) return
            const active = this.workMode === 'expert'
              ? (this.expertPopup.visible && this.expertPopup.kind === 'reservoir' && this.expertPopup.key === r.key)
              : (sel && sel.kind === 'reservoir' && sel.key === r.key)
            const st = reservoirLevelStatus(r)
            let badge = ''
            let color = q.scope === 'plain' ? HYDRO_ICON_GREEN : st.color
            let lines = []
            if (this.workMode === 'expert' && this.stepDone[1]) {
              const simR = b ? (b.reservoirs || []).find((x) => x.spec.key === r.key) : null
              if (this.currentStep === 1 && !this.stepDone[2]) {
                const s1 = (this.step1AllGroups && this.step1AllGroups.reservoir || []).find((x) => x.key === r.key)
                badge = ''
                color = '#165DFF'
                const rainMm = s1 ? s1.rainTotal : (simR ? simR.stats.areaRain : 0)
                const peakQ = s1 ? s1.peakFlow : (simR ? simR.stats.inflowPeak : 0)
                const volWan = s1 ? s1.totalVolWan : (simR ? simR.stats.inflowVolume : 0)
                lines = [`库区面雨量：${rainMm}mm`, `天然入峰：${peakQ}m³/s`, `总入库水量：${volWan}万m³`]
              } else if (simR && this.stepDone[2]) {
                badge = simR.stats.riskStatus
                color = simR.stats.riskStatus === '超设计' ? '#F53F3F' : simR.stats.riskStatus === '超汛限' ? '#F7BA1E' : HYDRO_ICON_GREEN
                lines = [`最高水位：${simR.stats.maxLevel}m`, `最大出库：${simR.stats.outflowPeak}m³/s（削峰${simR.stats.peakReduction}%）`]
              }
            }
            if (!lines.length) {
              if (q.scope === 'plain') {
                badge = '出流'
                lines = [
                  `出库峰值：${this.outflowPeakText(r)}`,
                  `总下泄量：${this.outflowVolumeText(r)}`,
                ]
              } else {
                const outflow = P && P.estimateOutflow ? Number(P.estimateOutflow(r.mode, r.params, r.name) || 0) : 0
                badge = outflow > 0 ? '泄' : '蓄'
                lines = [
                  `当前水位：${Number(r.curLevel).toFixed(2)}m`,
                  `出库流量：${outflow.toFixed(0)}m³/s`,
                ]
              }
            }
            const html = stationMarkerHtml('reservoir', {
              name: r.name,
              badge,
              color,
              lines,
              active,
              showPanel: !!q.showInfoPanels,
            })
            const mk = L.marker(coord, { icon: L.divIcon({ className: 'f2-leaflet-pin-wrap', html, iconSize: [0, 0], iconAnchor: [0, 0] }) })
            mk.on('click', () => {
              if (this.workMode === 'expert' && this.simBundle) {
                this.expertPopup = { visible: true, kind: 'reservoir', key: r.key }
                this.renderQuickMapOverlays()
              } else {
                this.focusQuickPin('reservoir', r.key, false)
                if (q.scope === 'plain') this.openOutflowEditor(r)
                else this.openResEditor(r)
              }
            })
            mk.addTo(this._quickOverlay)
          })
          // 水库预报调度视图：除一大三中外，其余无预报能力水库面板与一大三中对齐，底部附带「暂无预报能力」说明
          if (q.scope === 'reservoir') {
            getNonForecastReservoirs().forEach((item) => {
              const curLv = resolveNonForecastLevel(item)
              const lines = [
                `当前水位：${curLv.toFixed(2)}m`,
                '出库流量：0m³/s',
              ]
              const html = stationMarkerHtml('reservoir', {
                name: item.name,
                badge: '蓄',
                color: '#86909C',
                offline: true,
                showPanel: false,
                lines,
                footerNote: '暂无预报能力',
              })
              const mk = L.marker(item.coord, {
                zIndexOffset: -50,
                icon: L.divIcon({
                  className: 'f2-leaflet-pin-wrap f2-pin-no-forecast',
                  html,
                  iconSize: [0, 0],
                  iconAnchor: [0, 0],
                }),
              })
              mk.on('click', () => {
                ArcoVue.Message.info(`${item.name} 暂无预报能力，暂不支持参数配置`)
              })
              mk.addTo(this._quickOverlay)
            })
          }
        }

        if (q.layers.gate && S.scopeHasPlain(q.scope)) {
          const b = this.workMode === 'expert' && this.stepDone[3] ? this.simBundle : null
          if (b && b.gateResults) {
            b.gateResults.forEach((g) => {
              const coord = QUICK_GEO.gates[g.key]
              if (!coord) return
              const open = Number(g.maxFlow || 0) > 0
              const html = stationMarkerHtml('gate', {
                name: g.name,
                badge: open ? '开启' : '关闭',
                color: open ? HYDRO_ICON_GREEN : HYDRO_ICON_STOP,
                lines: [`最大过闸流量：${g.maxFlow} m³/s`, `自排量：${g.totalVol} 万m³`],
                active: this.expertPopup.visible && this.expertPopup.kind === 'gate' && this.expertPopup.key === g.key,
                showPanel: !!q.showInfoPanels,
              })
              const mk = L.marker(coord, { icon: L.divIcon({ className: 'f2-leaflet-pin-wrap', html, iconSize: [0, 0], iconAnchor: [0, 0] }) })
              mk.on('click', () => { this.expertPopup = { visible: true, kind: 'gate', key: g.key }; this.renderQuickMapOverlays() })
              mk.addTo(this._quickOverlay)
            })
          } else {
            q.gates.filter((g) => g.mapPin !== false).forEach((g) => {
              const coord = QUICK_GEO.gates[g.key]
              if (!coord) return
              const active = sel && sel.kind === 'gate' && sel.key === g.key
              const lines = [`当前水位：${Number(g.curLevel).toFixed(2)}m`]
              if (g.enabled) {
                lines.push(`开度：${Number(g.opening || 0).toFixed(1)}m`)
                if (g.showHoles) lines.push(`孔数：${Number(g.holes || 0)}孔`)
              }
              const html = stationMarkerHtml('gate', {
                name: g.name,
                badge: g.enabled ? '开' : '关',
                color: g.enabled ? HYDRO_ICON_GREEN : HYDRO_ICON_STOP,
                lines,
                active,
                offline: false,
                showPanel: !!q.showInfoPanels,
              })
              const mk = L.marker(coord, { icon: L.divIcon({ className: 'f2-leaflet-pin-wrap', html, iconSize: [0, 0], iconAnchor: [0, 0] }) })
              mk.on('click', () => this.focusQuickPin('gate', g.key, false))
              mk.addTo(this._quickOverlay)
            })
          }
        }

        if (q.layers.pump && S.scopeHasPlain(q.scope)) {
          const b = this.workMode === 'expert' && this.stepDone[3] ? this.simBundle : null
          if (b && b.pumpResults) {
            b.pumpResults.forEach((p) => {
              const coord = QUICK_GEO.pumps[p.key]
              if (!coord) return
              const run = Number(p.maxFlow || 0) > 0
              const html = stationMarkerHtml('pump', {
                name: p.name,
                badge: run ? '运行' : '停运',
                color: run ? HYDRO_ICON_GREEN : HYDRO_ICON_STOP,
                lines: [`最大抽排流量：${p.maxFlow} m³/s`, `强排量：${p.totalVol} 万m³`],
                active: this.expertPopup.visible && this.expertPopup.kind === 'pump' && this.expertPopup.key === p.key,
                showPanel: !!q.showInfoPanels,
              })
              const mk = L.marker(coord, { icon: L.divIcon({ className: 'f2-leaflet-pin-wrap', html, iconSize: [0, 0], iconAnchor: [0, 0] }) })
              mk.on('click', () => { this.expertPopup = { visible: true, kind: 'pump', key: p.key }; this.renderQuickMapOverlays() })
              mk.addTo(this._quickOverlay)
            })
          } else {
            q.pumps.filter((p) => p.mapPin !== false).forEach((p) => {
              const coord = QUICK_GEO.pumps[p.key]
              if (!coord) return
              const active = sel && sel.kind === 'pump' && sel.key === p.key
              const flow = p.enabled ? Number(p.designFlow || 0) : 0
              const html = stationMarkerHtml('pump', {
                name: p.name,
                badge: p.enabled ? '开' : '关',
                color: p.enabled ? HYDRO_ICON_GREEN : HYDRO_ICON_STOP,
                lines: [
                  `当前水位：${Number(p.curLevel).toFixed(2)}m`,
                  `流量：${flow.toFixed(0)}m³/s`,
                ],
                active,
                offline: false,
                showPanel: !!q.showInfoPanels,
              })
              const mk = L.marker(coord, { icon: L.divIcon({ className: 'f2-leaflet-pin-wrap', html, iconSize: [0, 0], iconAnchor: [0, 0] }) })
              mk.on('click', () => this.focusQuickPin('pump', p.key, false))
              mk.addTo(this._quickOverlay)
            })
          }
        }

        if (q.layers.video) {
          ;(q.videos || []).forEach((v) => {
            if (!v.coord) return
            const active = sel && sel.kind === 'video' && sel.key === v.key
            const html = stationMarkerHtml('video', {
              name: v.name,
              badge: v.online ? '在线' : '离线',
              color: v.online ? HYDRO_ICON_GREEN : '#86909C',
              lines: [
                `所属分组：${v.group}`,
                `状态：${v.online ? '在线监控' : '设备离线'}`,
              ],
              active,
              offline: !v.online,
              showPanel: !!q.showInfoPanels,
            })
            const mk = L.marker(v.coord, { icon: L.divIcon({ className: 'f2-leaflet-pin-wrap', html, iconSize: [0, 0], iconAnchor: [0, 0] }) })
            mk.on('click', () => this.focusQuickPin('video', v.key, false))
            mk.addTo(this._quickOverlay)
          })
        }

        if (q.layers.river && S.scopeHasPlain(q.scope)) {
          const b = this.workMode === 'expert' && this.stepDone[3] ? this.simBundle : null
          if (b && b.riverStations) {
            b.riverStations.forEach((st) => {
              const coord = QUICK_GEO.rivers[st.key]
              if (!coord) return
              const isEnsure = Number(st.maxLevel) >= Number(st.ensure)
              const isWarn = !isEnsure && Number(st.maxLevel) >= Number(st.warn)
              const badge = isEnsure ? '超保证' : isWarn ? '超警戒' : '正常'
              const color = isEnsure ? '#F53F3F' : isWarn ? '#F7BA1E' : HYDRO_ICON_GREEN
              const html = stationMarkerHtml('river', {
                name: st.name,
                badge,
                color,
                lines: [`最高水位：${Number(st.maxLevel).toFixed(2)}m`, `峰现：${MK.fmtShort ? MK.fmtShort(st.maxTime) : st.maxTime}`],
                active: this.expertPopup.visible && this.expertPopup.kind === 'river' && this.expertPopup.key === st.key,
                showPanel: !!q.showInfoPanels,
              })
              const mk = L.marker(coord, { icon: L.divIcon({ className: 'f2-leaflet-pin-wrap', html, iconSize: [0, 0], iconAnchor: [0, 0] }) })
              mk.on('click', () => { this.expertPopup = { visible: true, kind: 'river', key: st.key }; this.renderQuickMapOverlays() })
              mk.addTo(this._quickOverlay)
            })
          } else {
            q.waterLevels.filter((w) => w.mapPin).forEach((w) => {
              const coord = QUICK_GEO.rivers[w.key]
              if (!coord) return
              const active = sel && sel.kind === 'river' && sel.key === w.key
              const levelText = w.level == null || w.level === '' ? '—' : `${Number(w.level).toFixed(2)}m`
              const st = riverLevelStatus(w)
              const html = stationMarkerHtml('river', {
                name: w.name,
                color: st.color,
                lines: [
                  `当前水位：${levelText}`,
                ],
                active,
                showPanel: !!q.showInfoPanels,
              })
              const mk = L.marker(coord, { icon: L.divIcon({ className: 'f2-leaflet-pin-wrap', html, iconSize: [0, 0], iconAnchor: [0, 0] }) })
              mk.on('click', () => this.focusQuickPin('river', w.key, false))
              mk.addTo(this._quickOverlay)
            })
          }
        }

        if (q.layers.tide) {
          const b = this.workMode === 'expert' && this.stepDone[3] ? this.simBundle : null
          if (b && b.tideStations) {
            b.tideStations.forEach((td) => {
              const coord = QUICK_GEO.tides[td.key]
              if (!coord) return
              const canDrain = Number(td.drainHrs || 0) > 0
              const html = stationMarkerHtml('tide', {
                name: td.name,
                badge: canDrain ? '可自排' : '顶托',
                color: canDrain ? '#0FC6C2' : '#FF7D00',
                lines: [`最高潮位：${Number(td.maxTide).toFixed(2)}m`, `自排/顶托：${td.drainHrs}h / ${td.backwaterHrs}h`],
                active: false,
                showPanel: !!q.showInfoPanels,
              })
              L.marker(coord, { icon: L.divIcon({ className: 'f2-leaflet-pin-wrap', html, iconSize: [0, 0], iconAnchor: [0, 0] }) }).addTo(this._quickOverlay)
            })
          } else {
            ;(q.tides || []).forEach((t) => {
              const coord = QUICK_GEO.tides[t.key]
              if (!coord) return
              const active = sel && sel.kind === 'tide' && sel.key === t.key
              const surgeText = Number(t.surge || 0) === 0
                ? '未修正'
                : `${Number(t.surge) > 0 ? '+' : ''}${Number(t.surge).toFixed(2)}m`
              const html = stationMarkerHtml('tide', {
                name: t.name,
                badge: t.dataSource,
                color: '#0FC6C2',
                lines: [
                  `天文潮峰：${Number(t.astroPeak || 0).toFixed(2)}m`,
                  `修正：${surgeText}`,
                ],
                active,
                showPanel: !!q.showInfoPanels,
              })
              const mk = L.marker(coord, { icon: L.divIcon({ className: 'f2-leaflet-pin-wrap', html, iconSize: [0, 0], iconAnchor: [0, 0] }) })
              mk.on('click', () => {
                this.focusQuickPin('tide', t.key, false)
                this.openTideModal(t)
              })
              mk.addTo(this._quickOverlay)
            })
          }
        }
      },
      refreshQuickName() {
        const q = this.quickDrawer
        const ev = this.events.find((e) => e.id === q.eventId) || this.events[0] || { name: '烟花' }
        const mm = (this.workMode === 'expert' || this.hasRainTuning)
          ? this.effectiveCityRainMm
          : S.round(Number(q.rainTotalMm || 0) * Number(q.rainScale || 1), 1)
        q.planName = S.formatTaskName(ev.name, q.leadHours, mm, q.t0)
        this.refreshQuickRunName()
      },
      refreshQuickRunName() {
        const q = this.quickDrawer
        if (!q) return
        const ev = this.events.find((e) => e.id === q.eventId) || this.events[0] || { name: '烟花' }
        const mm = S.round(Number(q.rainTotalMm || 0) * Number(q.rainScale || 1), 1)
        const matched = (this.state && Array.isArray(this.state.tasks) ? this.state.tasks : []).find((t) => (
          t && !t.simulated
          && String(t.t0 || '') === String(q.t0 || '')
          && Number(t.leadHours || 72) === Number(q.leadHours || 72)
          && String(t.eventName || '') === String(ev.name || '')
          && Math.abs(Number(t.rainTotalMm) - Number(mm)) <= 0.5
        ))
        q.runName = matched
          ? S.nextRunName(matched, q.scope, q.targetReservoirKey, q.t0)
          : S.formatRunName(q.scope, q.targetReservoirKey, q.t0, 1)
      },
      syncQuickRealtime() {
        this.reloadPresetStore(false)
        const fresh = buildDefaultQuickState(this.events)
        fresh.visible = true
        fresh.activeTab = this.quickDrawer.activeTab
        fresh.scope = this.quickDrawer.scope
        fresh.showInfoPanels = this.quickDrawer.showInfoPanels
        fresh.layers = { ...this.quickDrawer.layers }
        this.quickDrawer = fresh
        this.renderQuickMapOverlays()
        ArcoVue.Message.success('已同步当前最新实测水雨情与工程工况')
      },
      setWorkMode(mode) {
        const next = mode === 'expert' ? 'expert' : 'simple'
        if (this.workMode === next) return
        this.workMode = next
        this.quickDrawer.selectedPin = null
        this.expertPopup = { visible: false, kind: '', key: '' }
        if (next === 'expert') {
          this.currentStep = 1
          if (!this.quickDrawer.hourlyRain || this.quickDrawer.hourlyRain.length !== Number(this.quickDrawer.leadHours || 72)) {
            this.rebuildHourlyRain()
          }
          if (!this.stepDone[1]) {
            this.quickDrawer.layers.rainGrid = true
            this.quickDrawer.layers.gate = false
            this.quickDrawer.layers.pump = false
          }
        } else {
          this.resultOpen = false
          this.quickDrawer.layers.rainGrid = false
          this.quickDrawer.layers.contour = false
          this.quickDrawer.layers.reservoir = true
          this.quickDrawer.layers.gate = S.scopeHasPlain(this.quickDrawer.scope)
          this.quickDrawer.layers.pump = S.scopeHasPlain(this.quickDrawer.scope)
        }
        try {
          const u = new URL(location.href)
          if (next === 'expert') u.searchParams.set('mode', 'expert')
          else u.searchParams.delete('mode')
          window.history.replaceState({}, '', u.toString())
        } catch (_) { /* ignore */ }
        this.renderQuickMapOverlays()
      },
      clearOptimizeSource() {
        this.optimizeSource = null
        this.refreshQuickName()
        try {
          const u = new URL(location.href)
          u.searchParams.delete('task')
          u.searchParams.delete('run')
          u.searchParams.delete('action')
          window.history.replaceState({}, '', u.toString())
        } catch (_) { /* ignore */ }
        ArcoVue.Message.info('已切换为新建空白方案')
      },
      onSelectedResChange(vals) {
        if (!Array.isArray(vals) || !vals.length) {
          ArcoVue.Message.warning('请至少勾选 1 座参与预报调度的水库')
          if (!this.quickDrawer.selectedReservoirKeys.length) {
            this.quickDrawer.selectedReservoirKeys = ['smh']
          }
          return
        }
        this.quickDrawer.selectedReservoirKeys = vals.slice()
      },
      onStageSplitChange(enabled) {
        const q = this.quickDrawer
        q.stageSplitEnabled = Boolean(enabled)
        if (q.stageSplitEnabled) {
          const lh = Math.max(24, Number(q.leadHours || 72))
          if (!(Number(q.stageT1) >= 4 && Number(q.stageT2) > Number(q.stageT1) + 4 && Number(q.stageT2) < lh - 2)) {
            q.stageT1 = Math.max(4, Math.round(lh * 0.2))
            q.stageT2 = Math.min(lh - 4, Math.round(lh * 0.6))
          }
        }
        if (this.workMode === 'expert') this.markStepDirty(2)
      },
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
      rebuildHourlyRain() {
        if (!MK.buildHourlyRainSeries || !this.quickDrawer) return
        const q = this.quickDrawer
        q.hourlyRain = MK.buildHourlyRainSeries(q.t0, q.leadHours, q.rainTotalMm, q.rainPattern, q.rainShiftDelta)
        if (this.workMode === 'expert') this.markStepDirty(1)
      },
      applySoilPreset() {
        const q = this.quickDrawer
        const key = q.soilPreset === 'humid' ? 'wet' : q.soilPreset
        const s = (S.SOIL_PRESETS || []).find((x) => x.value === key) || (S.SOIL_PRESETS && S.SOIL_PRESETS[1])
        if (s) { q.wu0 = s.wu0; q.wl0 = s.wl0; q.wd0 = s.wd0; q.s0 = s.s0 }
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
          rows: (this.quickDrawer.hourlyRain || []).map((r) => ({ ...r })),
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
        if (!MK.buildHourlyRainSeries) return
        const q = this.quickDrawer
        this.hourlyRainModal.rows = MK.buildHourlyRainSeries(q.t0, q.leadHours, q.rainTotalMm, q.rainPattern, q.rainShiftDelta)
      },
      saveHourlyRainModal() {
        this.quickDrawer.hourlyRain = this.hourlyRainModal.rows.map((r) => ({ ...r }))
        this.quickDrawer.rainTotalMm = this.hourlyRainSum
        this.hourlyRainModal.visible = false
        this.markStepDirty(1)
        this.refreshQuickName()
        ArcoVue.Message.success(`已应用逐小时雨量过程（累计 ${this.hourlyRainSum} mm），请点击「试算本步」更新产汇流结果`)
      },
      // 简易模式：打开/交互/应用「降雨参数微调」弹窗
      openRainTuneModal() {
        const q = this.quickDrawer
        if (!q.hourlyRain || q.hourlyRain.length !== Number(q.leadHours || 72)) {
          this.rebuildHourlyRain()
        }
        this.rainTuneModal = {
          visible: true,
          tab: 'scale',
          rainScaleDelta: Number(q.rainScaleDelta != null ? q.rainScaleDelta : (q.rainScale || 1.0)),
          rainShiftDelta: Number(q.rainShiftDelta || 0),
          plainWeightMode: q.plainWeightMode || 'riverZone',
          riverZoneWeights: (q.riverZoneWeights || []).map((z) => ({ ...z })),
          adminWeights: (q.adminWeights || []).map((z) => ({ ...z })),
          hourlyRain: (q.hourlyRain || []).map((r) => ({ ...r })),
          scaleAll: 1.0,
        }
      },
      setRainTuneScale(val) {
        this.rainTuneModal.rainScaleDelta = Number(val)
      },
      setRainTuneShift(val) {
        this.rainTuneModal.rainShiftDelta = Number(val)
        this.rebuildRainTuneHourly()
      },
      rebuildRainTuneHourly() {
        if (!MK.buildHourlyRainSeries) return
        const q = this.quickDrawer
        const m = this.rainTuneModal
        const baseMm = m.hourlyRain.some((r) => r.edited) ? this.rainTuneDraftHourlySum : Number(q.rainTotalMm || 128.4)
        m.hourlyRain = MK.buildHourlyRainSeries(q.t0, q.leadHours, baseMm, q.rainPattern, m.rainShiftDelta)
      },
      applyRainTuneHourlyScale() {
        const k = Number(this.rainTuneModal.scaleAll || 1)
        this.rainTuneModal.hourlyRain.forEach((r) => {
          r.rain = S.round(Math.max(0, Number(r.rain || 0) * k), 2)
          r.edited = true
        })
      },
      resetRainTuneHourly() {
        if (!MK.buildHourlyRainSeries) return
        const q = this.quickDrawer
        const m = this.rainTuneModal
        m.hourlyRain = MK.buildHourlyRainSeries(q.t0, q.leadHours, Number(q.rainTotalMm || 128.4), q.rainPattern, m.rainShiftDelta)
      },
      resetRainTuneWeights() {
        this.rainTuneDraftActiveWeights.forEach((z) => { z.coef = z.defaultCoef })
        ArcoVue.Message.success('已恢复当前分区雨量默认权重')
      },
      resetAllRainTune() {
        const q = this.quickDrawer
        const m = this.rainTuneModal
        m.rainScaleDelta = 1.0
        m.rainShiftDelta = 0
        m.scaleAll = 1.0
        ;(m.riverZoneWeights || []).forEach((z) => { z.coef = z.defaultCoef })
        ;(m.adminWeights || []).forEach((z) => { z.coef = z.defaultCoef })
        if (MK.buildHourlyRainSeries) {
          m.hourlyRain = MK.buildHourlyRainSeries(q.t0, q.leadHours, Number(q.rainTotalMm || 128.4), q.rainPattern, 0)
        }
        ArcoVue.Message.info('已重置所有降雨微调参数为默认状态')
      },
      confirmRainTuneModal() {
        const q = this.quickDrawer
        const m = this.rainTuneModal
        q.rainScaleDelta = Number(m.rainScaleDelta || 1.0)
        q.rainScale = q.rainScaleDelta
        q.rainShiftDelta = Number(m.rainShiftDelta || 0)
        q.plainWeightMode = m.plainWeightMode || 'riverZone'
        q.riverZoneWeights = (m.riverZoneWeights || []).map((z) => ({ ...z }))
        q.adminWeights = (m.adminWeights || []).map((z) => ({ ...z }))
        q.hourlyRain = (m.hourlyRain || []).map((r) => ({ ...r }))
        if (m.hourlyRain.some((r) => r.edited)) {
          q.rainTotalMm = this.rainTuneDraftHourlySum
          this.onManualRainChange()
        }
        this.markStepDirty(1)
        this.refreshQuickName()
        this.rainTuneModal.visible = false
        ArcoVue.Message.success(`已应用降雨参数微调（加权面雨量 ${this.effectiveCityRainMm} mm）`)
      },
      // 方案制作左上角：自动滚动预报控制方法（与「预报调度一体化」共用 WATCH_KEY）
      onRollMasterSwitch(val) {
        this.watchStore.policy.enabled = Boolean(val)
        saveWatchStore(this.watchStore)
        ArcoVue.Message[val ? 'success' : 'info'](val ? '已开启自动滚动预报' : '已暂停自动滚动预报，仅支持手动触发计算')
      },
      openRollPolicyDrawer() {
        const draft = S.clone(this.rollPolicy)
        if (!Array.isArray(draft.stationLevelRules) || !draft.stationLevelRules.length) {
          draft.stationLevelRules = S.clone(DEFAULT_WATCH_POLICY.stationLevelRules)
        }
        this.rollPolicyDraft = draft
        this.rollPolicyVisible = true
      },
      addStationTriggerRule() {
        if (!Array.isArray(this.rollPolicyDraft.stationLevelRules)) this.rollPolicyDraft.stationLevelRules = []
        const used = new Set(this.rollPolicyDraft.stationLevelRules.map((r) => r.stationKey))
        const pick = ROLL_STATION_OPTIONS.find((s) => !used.has(s.key)) || ROLL_STATION_OPTIONS[0]
        this.rollPolicyDraft.stationLevelRules.push({
          id: 'slr-' + Date.now() + '-' + Math.random().toString(36).slice(2, 5),
          stationKey: pick.key,
          stationName: pick.name,
          threshold: pick.defaultLevel,
        })
      },
      removeStationTriggerRule(idx) {
        const list = this.rollPolicyDraft.stationLevelRules || []
        if (list.length <= 1) return
        list.splice(idx, 1)
      },
      onStationTriggerChange(rule, stationKey) {
        const hit = ROLL_STATION_OPTIONS.find((s) => s.key === stationKey)
        if (!hit) return
        rule.stationName = hit.name
        rule.threshold = hit.defaultLevel
      },
      saveRollPolicy() {
        const next = S.clone(this.rollPolicyDraft)
        if (next.triggerByStationLevel) {
          const rules = Array.isArray(next.stationLevelRules) ? next.stationLevelRules : []
          const invalid = rules.some((r) => !r.stationKey || r.threshold === null || r.threshold === undefined || !Number.isFinite(Number(r.threshold)))
          if (!rules.length || invalid) {
            ArcoVue.Message.warning('请完善水位站自动触发条件中的站点与触发水位')
            return
          }
        }
        this.watchStore.policy = next
        saveWatchStore(this.watchStore)
        this.rollPolicyVisible = false
        ArcoVue.Message.success('滚动策略已保存并同步生效')
      },
      triggerRollNow() {
        if (this.isRollingNow) return
        this.isRollingNow = true
        setTimeout(() => {
          const ev = this.activeRollingEvent
          if (!this.watchStore.issuesByEvent[ev.id]) {
            this.watchStore.issuesByEvent[ev.id] = buildSeedRollIssuesForEvent(ev)
          }
          const list = this.watchStore.issuesByEvent[ev.id] || []
          const prev = list.length ? list[list.length - 1] : null
          const stepH = ev.autoForecast
            ? Number(ev.intervalHours || this.rollPolicy.eventIntervalHours || 3)
            : Number(this.rollPolicy.routineIntervalHours || 6)
          const nextMs = prev ? parseRollTs(prev.t0) + stepH * 3600000 : Date.now()
          const nextT0 = fmtRollStamp(nextMs)
          const deltaMm = S.round(4.6 + (list.length % 3) * 2.1, 1)
          const nextRain = S.round((prev ? prev.rainTotalMm : 118.4) + deltaMm, 1)
          const taskId = 'T-' + Date.now().toString().slice(-6)
          const runId = 'AUTO-' + nextT0.slice(11, 16).replace(':', '')
          const scope = this.rollPolicy.defaultScope || 'coupled'
          const newTask = {
            id: taskId,
            name: S.formatTaskName(ev.name, this.rollPolicy.defaultLeadHours || 72, nextRain, nextT0),
            eventId: ev.id,
            eventName: ev.name,
            scope,
            t0: nextT0,
            leadHours: this.rollPolicy.defaultLeadHours || 72,
            stepHours: 1,
            seasonMode: '主汛期（台汛）',
            rainBoundary: '余姚市',
            rainDataSource: '气象预报',
            rainSource: `气象预报 · ${this.rollPolicy.primaryRainSource || '宁波气象'}`,
            rainTotalMm: nextRain,
            soilPreset: 'humid',
            evapDaily: 2.4,
            stageSplitEnabled: false,
            stageT1: 14,
            stageT2: 42,
            districtUniformFactor: 1.0,
            hotStartLabel: `实测水情同步（${nextT0.slice(11, 16)} 实况）`,
            presetId: 'preset-typhoon-2',
            focusPinned: false,
            createdAt: nextT0,
            runs: [
              {
                id: runId,
                name: S.formatRunName(scope, '', nextT0, 1),
                scope,
                track: 'auto',
                calcKind: 'forward-base',
                status: 'success',
                elapsedSec: 38,
                isStale: false,
                pinned: true,
                inPool: true,
                reviewed: false,
                recommended: false,
                preReleaseFlow: 30,
                pumpEarlyOffset: 0,
                rainScaleDelta: S.round(nextRain / 128.4, 2),
                rainShiftDelta: 0,
                surgeDelta: 0,
                linkedOrderId: '',
                degraded: false,
                failReason: '',
                ruleChanges: [],
              },
            ],
          }
          const latestState = S.loadState()
          latestState.tasks.unshift(newTask)
          S.saveState(latestState)
          S.syncBigScreenBridge(latestState, { task: newTask, run: newTask.runs[0] })
          this.state = latestState

          list.push({
            id: 'ROLL-' + Date.now().toString().slice(-6),
            eventId: ev.id,
            t0: nextT0,
            leadHours: this.rollPolicy.defaultLeadHours || 72,
            triggerLabel: '手动触发滚动计算',
            rainSource: this.rollPolicy.primaryRainSource || '宁波气象',
            rainTotalMm: nextRain,
            rainScaleDelta: S.round(nextRain / 128.4, 2),
            rainShiftDelta: 0,
            preReleaseFlow: 30,
            surgeDelta: 0,
            status: 'success',
            reviewed: false,
            reviewNote: '',
            changeNote: `最新气象更新，累计面雨量较上期变化 +${deltaMm}mm，已同步至预报调度一体化与工作台`,
            taskId,
            runId,
          })
          this.watchStore.issuesByEvent[ev.id] = list
          saveWatchStore(this.watchStore)
          this.isRollingNow = false
          ArcoVue.Message.success(`已完成 ${fmtRollShort(nextT0)} 滚动计算并新增方案「${newTask.runs[0].name}」`)
        }, 420)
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
      buildVirtualTaskAndRun() {
        const q = this.quickDrawer
        const ev = this.events.find((e) => e.id === q.eventId) || { id: 'ty-5', name: '烟花' }
        const activeRes = this.quickVisibleReservoirs
        const smh = activeRes[0] || q.reservoirs[0]
        const smhFlow = smh
          ? Number((smh.params && (smh.params.controlFlow || smh.params.maxDischarge)) || smh.preFlow || 80)
          : 80
        const avgEarly = (q.pumps || []).length
          ? S.round(q.pumps.reduce((s, p) => s + (Number(p.baselineStart || p.startLevel) - Number(p.startLevel)), 0) / q.pumps.length, 2)
          : 0
        const avgSurge = (q.tides || []).length
          ? S.round(q.tides.reduce((s, td) => s + Number(td.surge || 0), 0) / q.tides.length, 2)
          : 0
        const vTask = {
          id: 'EXP-DRAFT',
          name: q.planName || S.formatTaskName(ev.name, q.leadHours, this.effectiveCityRainMm, q.t0),
          eventId: ev.id,
          eventName: ev.name,
          scope: q.scope,
          selectedReservoirKeys: q.scope === 'reservoir' ? [...q.selectedReservoirKeys] : ['smh', 'lh', 'lb', 'sxk'],
          t0: q.t0,
          leadHours: q.leadHours,
          stepHours: 1,
          rainSource: q.rainDataSource === '气象预报' ? `气象预报 · ${q.rainSource}` : `人工填报 · ${this.manualPatternLabel}`,
          rainDataSource: q.rainDataSource,
          rainPattern: q.rainDataSource === '人工填报' ? q.rainPattern : '',
          rainTotalMm: this.effectiveCityRainMm,
          soilPreset: q.soilPreset,
          evapDaily: q.evapDaily,
          stageSplitEnabled: false,
          stageT1: 12,
          stageT2: 40,
          districtUniformFactor: q.districtFactor,
          waterLevels: q.waterLevels,
          hotStartLabel: `实测水情同步（${String(q.t0 || '').slice(11, 16)} 实况）`,
        }
        const vRun = {
          id: 'EXP-RUN',
          name: q.runName || '专家分步试算',
          scope: q.scope,
          selectedReservoirKeys: q.scope === 'reservoir' ? [...q.selectedReservoirKeys] : ['smh', 'lh', 'lb', 'sxk'],
          targetReservoirKey: '',
          track: 'expert',
          calcKind: 'forward-manual',
          status: 'success',
          preReleaseFlow: smhFlow,
          pumpEarlyOffset: Math.max(-0.2, Math.min(0.6, avgEarly)),
          rainScaleDelta: Number(q.rainScaleDelta || 1.0),
          rainShiftDelta: Number(q.rainShiftDelta || 0),
          surgeDelta: avgSurge,
        }
        return { vTask, vRun }
      },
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
      applyMapPresetForStep(step) {
        const l = this.quickDrawer.layers
        if (step === 1) {
          l.rainGrid = true; l.contour = true; l.reservoir = true
          l.river = false; l.levee = false; l.gate = false; l.pump = false; l.tide = false
        } else if (step === 2) {
          l.rainGrid = false; l.contour = false; l.reservoir = true
          l.river = false; l.levee = false; l.gate = false; l.pump = false; l.tide = false
        } else {
          l.rainGrid = false; l.contour = false; l.reservoir = this.quickDrawer.scope !== 'plain'
          l.river = true; l.levee = true; l.gate = true; l.pump = true; l.tide = true
        }
        this.legendOpen = false
        this.expertPopup = { visible: false, kind: '', key: '' }
        this.renderQuickMapOverlays()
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
          if (step === 2 && this.quickVisibleReservoirs.length) {
            this.step2SelectedKey = this.quickVisibleReservoirs[0].key
          }
          this.applyMapPresetForStep(step)
          const labels = {
            1: `Step 1 降雨与产汇流试算完成（余姚面雨量 ${this.effectiveCityRainMm} mm），请在左上角「试算成果」查看图表与分区统计`,
            2: this.quickDrawer.scope === 'plain'
              ? 'Step 2 水库出库流量边界已就绪，可进入第 3 步平原河道试算'
              : 'Step 2 水库调度试算完成，请在左上角「试算成果」查看调洪指标与过程线',
            3: 'Step 3 平原河网试算完成，已展示 6 大重点站水位、重点闸泵最大流量及堤防潮位风险',
          }
          ArcoVue.Message.success(labels[step])
        }, 360)
      },
      goToStep(num) {
        if (num > 1 && !this.stepDone[1]) {
          ArcoVue.Message.warning('请先完成「第 1 步：降雨预报试算」')
          return
        }
        if (num === 3 && !this.stepDone[2]) {
          ArcoVue.Message.warning('请先完成「第 2 步：水库调度试算」')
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
      openGenerateModal() {
        if (!this.canConfirmGenerate) {
          ArcoVue.Message.warning('请先完成全部步骤的试算并通过物理约束校验')
          return
        }
        const q = this.quickDrawer
        if (!String(q.planName || '').trim()) this.refreshQuickName()
        if (!String(q.runName || '').trim()) this.refreshQuickRunName()
        this.generateModal = {
          visible: true,
          taskName: q.planName,
          runName: q.runName,
        }
      },
      confirmGeneratePlan() {
        const taskName = String(this.generateModal.taskName || '').trim()
        const runName = String(this.generateModal.runName || '').trim()
        if (!taskName) {
          ArcoVue.Message.warning('请填写预报任务名称')
          return
        }
        if (!runName) {
          ArcoVue.Message.warning('请填写调度方案名称')
          return
        }
        this.quickDrawer.planName = taskName
        this.quickDrawer.runName = runName
        this.generateModal.visible = false
        const q = this.quickDrawer
        this.persistAndNavigate({
          track: 'expert',
          taskName,
          runName,
          rainScale: Number(q.rainScaleDelta || 1.0),
          rainShift: Number(q.rainShiftDelta || 0),
          ruleChanges: [
            {
              target: 'Step 1 降雨与产流',
              broughtIn: `${q.rainDataSource}（${q.rainTotalMm}mm）`,
              edited: `雨强 ×${Number(q.rainScaleDelta || 1).toFixed(2)} · 平移 ${q.rainShiftDelta}h · 分区权重(${q.plainWeightMode === 'admin' ? '行政区划' : '河区'}) · 有效面雨量 ${this.effectiveCityRainMm}mm`,
              confirmed: 'Step 1 产汇流试算通过',
            },
            {
              target: q.scope === 'plain' ? 'Step 2 水库出库边界' : 'Step 2 水库调度',
              broughtIn: q.scope === 'plain' ? '预报计算参数 · 出库流量方案' : ((this.presets.find((p) => p.id === q.presetId) || {}).name || '按现状调度'),
              edited: q.scope === 'plain'
                ? q.reservoirs.map((r) => `${r.name.replace(/水库$/, '')}峰值${this.outflowPeakText(r)}`).join(' · ')
                : this.quickVisibleReservoirs.map((r) => `${r.name.replace(/水库$/, '')}(${this.modeLabel[r.mode] || r.mode})`).join(' · '),
              confirmed: 'Step 2 调洪试算通过',
            },
          ],
        })
      },
      persistAndNavigate(opts) {
        const q = this.quickDrawer
        const activeResList = this.quickVisibleReservoirs
        const ev = this.events.find((e) => e.id === q.eventId) || this.events[0] || { id: 'ty-5', name: '烟花' }
        const preset = this.presets.find((p) => p.id === q.presetId) || this.presets.find((p) => p.id === 'preset-current') || this.presets[0]
        const taskId = 'T-' + Date.now().toString().slice(-6)
        const name = String(opts.taskName || q.planName || '').trim()
        const runName = String(opts.runName || q.runName || '').trim()
        const runId = (opts.track === 'expert' ? 'EXP-' : 'RUN-') + Date.now().toString().slice(-4)
        const upTask = (this.state.tasks || []).find((t) => (t.runs || []).some((r) => r.status === 'success' && S.scopeHasReservoir(S.runScope(t, r))))
        const upRun = upTask ? upTask.runs.find((r) => r.status === 'success' && S.scopeHasReservoir(S.runScope(upTask, r))) : null
        const smh = activeResList[0] || q.reservoirs[0]
        const smhFlow = smh && P && P.estimateOutflow
          ? P.estimateOutflow(smh.mode, smh.params, smh.name)
          : 80
        const reservoirPlans = activeResList.map((r) => ({
          key: r.key,
          projectId: r.projectId,
          projectName: r.name,
          curLevel: Number(r.curLevel),
          mode: r.mode,
          modeLabel: (P && P.MODE_LABEL && P.MODE_LABEL[r.mode]) || r.mode,
          params: S.clone(r.params),
          summary: this.resSummary(r),
          sourceSchemeId: r.sourceSchemeId || '',
          sourceSchemeName: r.sourceSchemeName || '',
        }))
        const reservoirOutflows = q.scope === 'plain'
          ? q.reservoirs.map((r) => {
            const sc = this.selectedOutflowOf(r)
            const pts = (r.outflowPoints && r.outflowPoints.length) ? r.outflowPoints : (sc ? sc.points : [])
            const stepH = Number(r.outflowStepHours || (sc && sc.stepHours) || 1)
            const scaleF = Number(r.outflowScale != null ? r.outflowScale : 1.0)
            return {
              key: r.key,
              projectName: r.name,
              schemeId: r.outflowSchemeId || (sc ? sc.id : ''),
              schemeCode: sc ? sc.code : '',
              schemeName: r.outflowSchemeName || (sc ? sc.name : ''),
              condition: r.outflowCondition || (sc ? sc.condition : ''),
              timeStart: r.outflowTimeStart || (sc ? sc.timeStart : ''),
              timeEnd: r.outflowTimeEnd || (sc ? sc.timeEnd : ''),
              stepHours: stepH,
              scaleFactor: scaleF,
              peakFlow: calcOutflowPeak(pts, scaleF),
              totalVolumeWan: calcOutflowVolumeWan(pts, stepH, scaleF),
              points: S.clone(pts),
              observedPoints: S.clone(alignedOutflowObsPoints(r, q.t0)),
            }
          })
          : []
        const waterLevels = (q.waterLevels || []).map((w) => ({
          key: w.key,
          name: w.name,
          level: w.level === null || w.level === '' || w.level === undefined ? null : Number(w.level),
          warn: w.warn != null ? Number(w.warn) : null,
          ensure: w.ensure != null ? Number(w.ensure) : null,
          mapPin: !!w.mapPin,
        }))
        const tides = (q.tides || []).map((t) => ({
          key: 'td-' + t.key,
          quickKey: t.key,
          name: t.name,
          dataSource: t.dataSource || '预报数据',
          source: t.dataSource || '预报数据',
          astroPeak: Number(t.astroPeak || 0),
          surge: Number(t.surge || 0),
          surgePeak: Number(t.surge || 0),
          totalPeak: S.round(Number(t.astroPeak || 0) + Number(t.surge || 0), 2),
          observedSeries: S.clone(t.observedSeries || []),
          forecastSeries: S.clone(t.forecastSeries || []),
        }))
        const gateConfigs = (q.gates || []).map((g) => ({
          key: g.key,
          name: g.name,
          enabled: !!g.enabled,
          opening: Number(g.opening || 0),
          holes: g.holes != null ? Number(g.holes) : null,
          showHoles: !!g.showHoles,
          curLevel: Number(g.curLevel || 0),
        }))
        const pumpConfigs = (q.pumps || []).map((p) => ({
          key: p.key,
          name: p.name,
          purpose: p.purpose || '排涝',
          enabled: !!p.enabled,
          startLevel: Number(p.startLevel || 0),
          baselineStart: Number(p.baselineStart != null ? p.baselineStart : (p.startLevel || 0)),
          designFlow: Number(p.designFlow || 0),
          curLevel: Number(p.curLevel || 0),
        }))
        const openPumps = q.pumps.filter((p) => p.enabled)
        const avgEarly = openPumps.length
          ? S.round(openPumps.reduce((s, p) => s + (Number(p.baselineStart || p.startLevel) - Number(p.startLevel)), 0) / openPumps.length, 2)
          : 0.15
        const avgSurge = (q.tides || []).length
          ? S.round(q.tides.reduce((s, td) => s + Number(td.surge || 0), 0) / q.tides.length, 2)
          : 0
        const selKeys = q.scope === 'reservoir' ? [...(q.selectedReservoirKeys || ['smh', 'lh', 'lb', 'sxk'])] : ['smh', 'lh', 'lb', 'sxk']
        const scopeTagText = S.runScopeLabel({ scope: q.scope, selectedReservoirKeys: selKeys }, { scope: q.scope, selectedReservoirKeys: selKeys })
        const rainMmFinal = (opts.track === 'expert' || this.hasRainTuning) ? this.effectiveCityRainMm : Number(q.rainTotalMm || 0)
        const newRun = {
          id: runId,
          name: runName,
          scope: q.scope,
          selectedReservoirKeys: selKeys,
          targetReservoirKey: '',
          track: opts.track || 'manual',
          calcKind: 'forward-manual',
          sourceRunId: this.optimizeSource ? this.optimizeSource.runId : '',
          status: 'success',
          queue: 'P0',
          elapsedSec: q.scope === 'reservoir' && selKeys.length === 1 ? 14 : (opts.track === 'expert' ? 32 : 26),
          isStale: false,
          pinned: true,
          inPool: true,
          reviewed: false,
          recommended: false,
          reservoirPlans: q.scope === 'plain' ? [] : reservoirPlans,
          reservoirOutflows: q.scope === 'plain' ? reservoirOutflows : undefined,
          gateConfigs: S.isReservoirOnlyScope(q.scope) ? [] : gateConfigs,
          pumpConfigs: S.isReservoirOnlyScope(q.scope) ? [] : pumpConfigs,
          preReleaseFlow: smhFlow,
          pumpEarlyOffset: S.isReservoirOnlyScope(q.scope) ? 0 : Math.max(-0.2, Math.min(0.6, avgEarly)),
          cityRainSnapshot: {
            totalMm: (opts.track === 'expert' || this.hasRainTuning) ? rainMmFinal : S.round(rainMmFinal * Number(opts.rainScale ?? 1), 1),
            shiftHours: Number(opts.rainShift || 0),
            hourly: (q.hourlyRain || []).map((p) => Number(p.rain)),
          },
          rainScaleDelta: Number(opts.rainScale != null ? opts.rainScale : 1.0),
          rainShiftDelta: Number(opts.rainShift || 0),
          surgeDelta: avgSurge,
          linkedOrderId: '',
          degraded: false,
          failReason: '',
          ruleChanges: opts.ruleChanges || [
            {
              target: this.optimizeSource ? `优化自「${this.optimizeSource.runName}」` : '简易模式配置',
              broughtIn: q.scope === 'plain'
                ? '水库出库流量方案（预报计算参数）'
                : (preset ? preset.name : '按现状调度'),
              edited: q.scope === 'plain'
                ? reservoirOutflows.map((x) => `${x.projectName.replace(/水库$/, '')}下泄峰值 ${x.peakFlow}m³/s`).join(' · ')
                : (smh ? `${smh.name}（${this.modeLabel[smh.mode] || smh.mode} · ${this.resSummary(smh)}）` : `四明湖估算泄量 ${smhFlow}m³/s`),
              confirmed: q.scope === 'plain'
                ? '已匹配预报计算参数出库流量过程并完成求解'
                : '水库参数物理校核通过并完成求解',
            },
          ],
        }
        const task = {
          id: taskId,
          name,
          eventId: ev.id,
          eventName: ev.name,
          scope: q.scope,
          selectedReservoirKeys: selKeys,
          capabilityLevel: S.isReservoirOnlyScope(q.scope) ? 'L1' : 'L2',
          t0: q.t0,
          leadHours: q.leadHours,
          stepHours: 1,
          seasonMode: '台汛期（主汛期）',
          driverMode: q.scope === 'plain' ? 'LINKED_RESERVOIR' : 'RAINFALL',
          upstreamTaskId: q.scope === 'plain' && upTask ? upTask.id : '',
          upstreamRunId: q.scope === 'plain' && upRun ? upRun.id : '',
          modelType: 'improved-xinanjiang',
          hotStartMode: 'sync',
          hotStartLabel: `实测水情同步（${String(q.t0).slice(11, 16)} 实况）`,
          stageSplitEnabled: false,
          customStageSplit: false,
          stageT1: Math.min(12, Math.max(2, Math.round(q.leadHours * 0.2))),
          stageT2: Math.min(q.leadHours - 2, Math.max(4, Math.round(q.leadHours * 0.6))),
          rainBoundary: q.rainBoundary || '余姚市',
          rainSource: q.rainDataSource === '人工填报' ? `人工填报 · ${this.manualPatternLabel}` : `气象预报 · ${q.rainSource}`,
          rainDataSource: q.rainDataSource,
          rainPattern: q.rainDataSource === '人工填报' ? q.rainPattern : '',
          rainTotalMm: rainMmFinal,
          cityRainMm: rainMmFinal,
          basinRainfalls: q.scope !== 'plain'
            ? (q.reservoirs || []).map((r) => ({ key: r.key, name: r.name, rainCoef: r.rainCoef, basinRainMm: r.basinRainMm }))
            : [],
          rainScale: Number(opts.rainScale != null ? opts.rainScale : 1.0),
          rainShift: Number(opts.rainShift || 0),
          surgeAdd: avgSurge,
          soilPreset: q.soilPreset || 'humid',
          evapDaily: Number(q.evapDaily || 2.4),
          districtMode: 'specified',
          districtFactor: Number(q.districtFactor || 1.0),
          districts: S.clone(q.districts),
          waterLevels,
          tides,
          gateConfigs,
          pumpConfigs,
          presetId: preset ? preset.id : 'preset-current',
          presetName: preset ? preset.name : '按现状调度',
          reservoirPlans,
          reservoirOutflows,
          focusPinned: false,
          runs: [newRun],
        }
        const resUpsert = S.upsertTaskForForecast(this.state, task, newRun)
        S.saveState(this.state)
        ArcoVue.Message.success(resUpsert.reused
          ? `已在同降雨预报任务下生成新方案「${runName}（${scopeTagText}）」，正在进入四预研判`
          : `已生成「${name} · ${runName}」，正在进入四预研判`)
        setTimeout(() => {
          location.href = S.navUrl('forecast2-diagnosis.html', resUpsert.task.id, resUpsert.run.id)
        }, 420)
      },
      submitQuickMode() {
        const q = this.quickDrawer
        if (q.scope === 'watershed') {
          ArcoVue.Message.info('小流域预报为下期规划功能，暂不可发起计算')
          return
        }
        if (!q.t0) {
          ArcoVue.Message.warning('请选择起报时间')
          return
        }
        if (!String(q.planName || '').trim()) {
          ArcoVue.Message.warning('请填写预报任务名称')
          return
        }
        if (!String(q.runName || '').trim()) {
          ArcoVue.Message.warning('请填写调度方案名称')
          return
        }
        const activeResList = this.quickVisibleReservoirs
        if (q.scope !== 'plain') {
          for (let i = 0; i < activeResList.length; i += 1) {
            const r = activeResList[i]
            const errs = this.resIssues(r)
            if (errs.length) {
              this.quickDrawer.activeTab = 'reservoir'
              this.quickDrawer.selectedPin = { kind: 'reservoir', key: r.key }
              this.renderQuickMapOverlays()
              ArcoVue.Message.warning(`${r.name}：${errs[0]}`)
              return
            }
          }
        }
        this.persistAndNavigate({
          track: 'manual',
          taskName: q.planName,
          runName: q.runName,
          rainScale: Number(q.rainScaleDelta != null ? q.rainScaleDelta : (q.rainScale || 1.0)),
          rainShift: Number(q.rainShiftDelta || 0),
        })
      },
    },
    template: `
      <div class="container forecast2-quick-page">
<div class="f2-quick-layout f2-quick-layout--page">
            <!-- 左侧：Leaflet 流域交互地图（简易模式就地快设 / 专家模式分步试算结果叠加） -->
            <div class="f2-quick-map-pane" :class="{ 'is-layers-open': layersOpen, 'is-expert-map': workMode === 'expert' }">
              <div ref="quickMapCanvas" class="f2-quick-map-canvas"></div>

              <!-- 专家模式左上角：可展开/收起「试算成果」控件 -->
              <template v-if="workMode === 'expert'">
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
                        <a-radio v-if="!quickIsResOnly" :value="3" :disabled="!stepDone[3]">3. 平原河道</a-radio>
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
                            <a-radio value="reservoir">水库库区 ({{ step1AllGroups.reservoir.length }})</a-radio>
                            <a-radio value="riverZone">河区 ({{ step1AllGroups.riverZone.length }})</a-radio>
                            <a-radio value="admin">行政区划 ({{ step1AllGroups.admin.length }})</a-radio>
                          </a-radio-group>
                          <a-select
                            v-model="step1SelectedKey"
                            size="mini"
                            style="width:168px;"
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
                            <span class="f2-sub-meta">产汇流洪峰</span>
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
                              <strong>{{ step1ActiveItem ? step1ActiveItem.name : '' }} · 降雨与产汇流</strong>
                              <span class="f2-expert-chart-legend">
                                <span class="f2-expert-chart-legend-item"><i style="display:inline-block;width:9px;height:9px;border-radius:50%;background:#C9A90C;"></i>流量(m³/s)</span>
                                <span class="f2-expert-chart-legend-item"><i style="display:inline-block;width:12px;height:8px;border-radius:2px;background:#1AE5EC;"></i>雨量(mm)</span>
                              </span>
                            </a-space>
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
                            <strong style="font-size:12px;">{{ String(quickDrawer.t0 || '').slice(5) }}</strong>
                            <span class="f2-sub-meta">预见期 {{ quickDrawer.leadHours }}h</span>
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

                <!-- 专家模式地图点击浮窗 -->
                <div v-if="expertPopupDetail" class="f2-expert-popup">
                  <div style="display:flex;align-items:center;justify-content:space-between;margin-bottom:8px;">
                    <a-space size="small">
                      <strong style="font-size:14px;">{{ expertPopupDetail.title }}</strong>
                      <a-tag size="small" :color="expertPopupDetail.tagColor">{{ expertPopupDetail.tag }}</a-tag>
                    </a-space>
                    <a-button size="mini" type="text" @click="expertPopup.visible = false; renderQuickMapOverlays()">关闭</a-button>
                  </div>
                  <div style="display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:8px;margin-bottom:8px;">
                    <div v-for="k in expertPopupDetail.kpis" :key="k.label" style="padding:6px 8px;border-radius:4px;background:var(--color-fill-1);">
                      <div class="f2-sub-meta">{{ k.label }}</div>
                      <strong style="font-size:12px;">{{ k.val }}</strong>
                    </div>
                  </div>
                  <forecast2-g2-chart :spec="expertPopupDetail.spec" :height="195" :aria-label="expertPopupDetail.title" />
                </div>
              </template>

              <!-- 简易模式地图右上角：水闸/泵站/河道站/视频监控就地弹窗（水库与潮位站点击直接弹出设置弹窗） -->
              <div v-if="workMode === 'simple' && quickDrawer.selectedPin && quickDrawer.selectedPin.kind !== 'reservoir' && quickDrawer.selectedPin.kind !== 'tide' && selectedQuickPinObj" class="f2-map-quick-pop">
                <div style="display:flex;align-items:center;justify-content:space-between;margin-bottom:8px;">
                  <strong style="font-size:13px;">
                    {{ selectedQuickPinObj.name }} · {{ quickDrawer.selectedPin.kind === 'video' ? '视频监控详情' : '快速参数设置' }}
                  </strong>
                  <a-button size="mini" type="text" @click="quickDrawer.selectedPin = null; renderQuickMapOverlays()">
                    <template #icon><icon-close /></template>
                  </a-button>
                </div>

                <!-- 水闸快设（开度；(m)开；姚江大闸另设孔数） -->
                <template v-if="quickDrawer.selectedPin.kind === 'gate'">
                  <div class="f2-sub-meta" style="margin-bottom:8px;">闸前水位 {{ selectedQuickPinObj.curLevel }}m</div>
                  <a-form layout="vertical" size="mini">
                    <a-form-item label="启闭状态">
                      <a-radio-group v-model="selectedQuickPinObj.enabled" type="button" @change="renderQuickMapOverlays">
                        <a-radio :value="true">开</a-radio>
                        <a-radio :value="false">关</a-radio>
                      </a-radio-group>
                    </a-form-item>
                    <a-row v-if="selectedQuickPinObj.enabled" :gutter="8">
                      <a-col :span="selectedQuickPinObj.showHoles ? 12 : 24">
                        <a-form-item label="开度(m)">
                          <a-input-number v-model="selectedQuickPinObj.opening" :min="0" :max="6" :step="0.1" :precision="1" @change="renderQuickMapOverlays" />
                        </a-form-item>
                      </a-col>
                      <a-col v-if="selectedQuickPinObj.showHoles" :span="12">
                        <a-form-item label="孔数">
                          <a-input-number v-model="selectedQuickPinObj.holes" :min="0" :max="36" :step="1" @change="renderQuickMapOverlays" />
                        </a-form-item>
                      </a-col>
                    </a-row>
                  </a-form>
                </template>

                <!-- 泵站快设（开机水位 + 流量） -->
                <template v-else-if="quickDrawer.selectedPin.kind === 'pump'">
                  <div class="f2-sub-meta" style="margin-bottom:8px;">当前水位 {{ selectedQuickPinObj.curLevel }}m</div>
                  <a-form layout="vertical" size="mini">
                    <a-form-item label="启停状态">
                      <a-radio-group v-model="selectedQuickPinObj.enabled" type="button" @change="renderQuickMapOverlays">
                        <a-radio :value="true">开</a-radio>
                        <a-radio :value="false">关</a-radio>
                      </a-radio-group>
                    </a-form-item>
                    <a-row v-if="selectedQuickPinObj.enabled" :gutter="8">
                      <a-col :span="12">
                        <a-form-item label="开机水位(m)">
                          <a-input-number v-model="selectedQuickPinObj.startLevel" :min="0" :max="6" :step="0.1" :precision="1" @change="renderQuickMapOverlays" />
                        </a-form-item>
                      </a-col>
                      <a-col :span="12">
                        <a-form-item label="抽排流量(m³/s)">
                          <a-input-number v-model="selectedQuickPinObj.designFlow" :min="0" :max="300" :step="5" @change="renderQuickMapOverlays" />
                        </a-form-item>
                      </a-col>
                    </a-row>
                  </a-form>
                </template>

                <!-- 视频监控点位详情 -->
                <template v-else-if="quickDrawer.selectedPin.kind === 'video'">
                  <div class="f2-quick-res-kv" style="margin-bottom:8px;">
                    <div class="f2-quick-res-kv-row">
                      <span class="f2-quick-res-kv-label">监控分组</span>
                      <span class="f2-quick-res-kv-val">{{ selectedQuickPinObj.group }}</span>
                    </div>
                    <div class="f2-quick-res-kv-row">
                      <span class="f2-quick-res-kv-label">设备状态</span>
                      <a-tag size="small" :color="selectedQuickPinObj.online ? 'green' : 'gray'">{{ selectedQuickPinObj.online ? '在线' : '离线' }}</a-tag>
                    </div>
                    <div class="f2-quick-res-kv-row">
                      <span class="f2-quick-res-kv-label">监控画面</span>
                      <span class="f2-quick-res-kv-val">{{ selectedQuickPinObj.scene }}</span>
                    </div>
                  </div>
                  <div class="f2-quick-video-preview">
                    <icon-video-camera />
                    <span>{{ selectedQuickPinObj.online ? '实时视频流已接入（点击可全屏预览）' : '当前监控设备离线，暂无法拉流' }}</span>
                  </div>
                </template>

                <!-- 潮位站快设 -->
                <template v-else-if="quickDrawer.selectedPin.kind === 'tide'">
                  <div class="f2-quick-res-kv" style="margin-bottom:8px;">
                    <div class="f2-quick-res-kv-row">
                      <span class="f2-quick-res-kv-label">数据来源</span>
                      <span class="f2-quick-res-kv-val">{{ selectedQuickPinObj.dataSource }}</span>
                    </div>
                    <div class="f2-quick-res-kv-row">
                      <span class="f2-quick-res-kv-label">天文潮峰</span>
                      <span class="f2-quick-res-kv-val">{{ Number(selectedQuickPinObj.astroPeak || 0).toFixed(2) }} m</span>
                    </div>
                    <div class="f2-quick-res-kv-row">
                      <span class="f2-quick-res-kv-label">当前修正</span>
                      <span class="f2-quick-res-kv-val">{{ Number(selectedQuickPinObj.surge || 0).toFixed(2) }} m</span>
                    </div>
                  </div>
                </template>

                <!-- 河道水位站快设 -->
                <template v-else>
                  <a-form layout="vertical" size="mini">
                    <a-form-item label="起算初始水位（m）">
                      <a-input-number v-model="selectedQuickPinObj.level" :min="0" :max="5" :step="0.05" :precision="2" @change="renderQuickMapOverlays" />
                    </a-form-item>
                  </a-form>
                </template>

                <div style="display:flex;justify-content:flex-end;margin-top:4px;gap:6px;">
                  <a-button v-if="quickDrawer.selectedPin.kind === 'tide'" size="mini" type="outline" @click="openTideModal(selectedQuickPinObj)">详细曲线设置</a-button>
                  <a-button v-if="quickDrawer.selectedPin.kind === 'video' || quickDrawer.selectedPin.kind === 'tide'" size="mini" type="primary" @click="quickDrawer.selectedPin = null; renderQuickMapOverlays()">关闭</a-button>
                  <a-button v-else size="mini" type="primary" @click="confirmQuickPin">应用到方案</a-button>
                </div>
              </div>

              <aside v-show="layersOpen" class="f2-map-dock" aria-label="图层">
                <div class="f2-map-panel-head f2-map-panel-head--flex">
                  <span>图层</span>
                  <button type="button" class="f2-layer-all-btn" @click="toggleAllLayers">{{ allLayersSelected ? '取消全选' : '全选' }}</button>
                </div>
                <div class="f2-map-panel-body">
                  <div class="f2-map-layer-grid">
                    <label v-for="item in layerItems" :key="item.key" class="f2-map-layer-chk">
                      <input type="checkbox" v-model="quickDrawer.layers[item.key]" @change="onLayerToggle(item.key)" />
                      <span class="f2-layer-name">
                        <span v-if="item.icon" class="f2-layer-icon" :class="item.iconClass" v-html="layerIconSvg(item.key)"></span>
                        {{ item.label }}
                      </span>
                    </label>
                  </div>
                  <div class="f2-map-layer-panel-switch">
                    <span>站点信息面板</span>
                    <a-switch
                      v-model="quickDrawer.showInfoPanels"
                      size="small"
                      @change="renderQuickMapOverlays"
                    />
                  </div>
                </div>
              </aside>

              <aside v-if="mapPanel === 'base'" class="f2-map-panel" aria-label="底图">
                <div class="f2-map-panel-head">底图</div>
                <div class="f2-map-panel-body">
                  <div class="f2-map-base-list" role="group" aria-label="底图类型">
                    <button type="button" :class="{ 'is-on': quickDrawer.basemap === 'basic' }" @click="setQuickBasemap('basic')">基础地图</button>
                    <button type="button" :class="{ 'is-on': quickDrawer.basemap === 'satellite' }" @click="setQuickBasemap('satellite')">卫星地图</button>
                  </div>
                </div>
              </aside>

              <aside v-if="mapPanel === 'tools'" class="f2-map-panel" aria-label="工具">
                <div class="f2-map-panel-head">工具</div>
                <div class="f2-map-panel-body">
                  <div class="f2-map-measure">
                    <button type="button" :class="{ 'is-on': measureMode === 'line' }" @click="startQuickMeasure('line')">测距</button>
                    <button type="button" :class="{ 'is-on': measureMode === 'area' }" @click="startQuickMeasure('area')">测面</button>
                    <button type="button" @click="clearQuickMeasure">清除</button>
                  </div>
                  <p v-if="measureHint" class="f2-map-measure-result">{{ measureHint }}</p>
                </div>
              </aside>

              <aside v-if="legendOpen" class="f2-map-panel f2-map-legend-panel" aria-label="图例">
                <div class="f2-map-panel-head">图例</div>
                <div class="f2-map-panel-body">
                  <div v-if="legendHasItems" class="f2-map-legend-list">
                    <div v-if="quickDrawer.layers.reservoir" class="f2-legend-group">
                      <div class="f2-legend-row"><span class="f2-layer-name"><span class="f2-layer-icon is-res" v-html="layerIconSvg('reservoir')"></span>重点水库</span></div>
                      <div class="f2-legend-row f2-legend-sub"><span class="f2-layer-name"><i class="f2-legend-dot" style="background:#009A29;"></i>正常</span></div>
                      <div class="f2-legend-row f2-legend-sub"><span class="f2-layer-name"><i class="f2-legend-dot" style="background:#F7BA1E;"></i>超汛限</span></div>
                      <div class="f2-legend-row f2-legend-sub"><span class="f2-layer-name"><i class="f2-legend-dot" style="background:#F53F3F;"></i>超设计</span></div>
                      <div class="f2-legend-row f2-legend-sub"><span class="f2-layer-name"><i class="f2-legend-dot" style="background:#86909C;"></i>离线</span></div>
                    </div>
                    <div v-if="quickDrawer.layers.river && !quickIsResOnly" class="f2-legend-group">
                      <div class="f2-legend-row"><span class="f2-layer-name"><span class="f2-layer-icon is-river" v-html="layerIconSvg('river')"></span>河道站</span></div>
                      <div class="f2-legend-row f2-legend-sub"><span class="f2-layer-name"><i class="f2-legend-dot" style="background:#F53F3F;"></i>超保证</span></div>
                      <div class="f2-legend-row f2-legend-sub"><span class="f2-layer-name"><i class="f2-legend-dot" style="background:#F7BA1E;"></i>超警戒</span></div>
                      <div class="f2-legend-row f2-legend-sub"><span class="f2-layer-name"><i class="f2-legend-dot" style="background:#009A29;"></i>正常</span></div>
                      <div class="f2-legend-row f2-legend-sub"><span class="f2-layer-name"><i class="f2-legend-dot" style="background:#86909C;"></i>离线</span></div>
                    </div>
                    <div v-if="quickDrawer.layers.levee" class="f2-legend-group">
                      <div class="f2-legend-row"><span class="f2-layer-name"><span class="f2-layer-icon is-levee" v-html="layerIconSvg('levee')"></span>堤防</span></div>
                      <div class="f2-legend-row f2-legend-sub"><span class="f2-layer-name"><i class="f2-legend-dot" style="background:#F53F3F;"></i>重大风险（达或超堤顶）</span></div>
                      <div class="f2-legend-row f2-legend-sub"><span class="f2-layer-name"><i class="f2-legend-dot" style="background:#FF7D00;"></i>较大风险（超保证未达堤顶）</span></div>
                      <div class="f2-legend-row f2-legend-sub"><span class="f2-layer-name"><i class="f2-legend-dot" style="background:#F7BA1E;"></i>一般风险（超警戒未达保证）</span></div>
                      <div class="f2-legend-row f2-legend-sub"><span class="f2-layer-name"><i class="f2-legend-dot" style="background:#165DFF;"></i>低风险（低于警戒水位）</span></div>
                    </div>
                    <div v-if="quickDrawer.layers.gate && !quickIsResOnly" class="f2-legend-group">
                      <div class="f2-legend-row"><span class="f2-layer-name"><span class="f2-layer-icon is-gate" v-html="layerIconSvg('gate')"></span>重点水闸</span></div>
                      <div class="f2-legend-row f2-legend-sub"><span class="f2-layer-name"><i class="f2-legend-dot" style="background:#009A29;"></i>开闸</span></div>
                      <div class="f2-legend-row f2-legend-sub"><span class="f2-layer-name"><i class="f2-legend-dot" style="background:#3491FA;"></i>关闸</span></div>
                      <div class="f2-legend-row f2-legend-sub"><span class="f2-layer-name"><i class="f2-legend-dot" style="background:#86909C;"></i>离线</span></div>
                    </div>
                    <div v-if="quickDrawer.layers.pump && !quickIsResOnly" class="f2-legend-group">
                      <div class="f2-legend-row"><span class="f2-layer-name"><span class="f2-layer-icon is-pump" v-html="layerIconSvg('pump')"></span>重点泵站</span></div>
                      <div class="f2-legend-row f2-legend-sub"><span class="f2-layer-name"><i class="f2-legend-dot" style="background:#009A29;"></i>运行</span></div>
                      <div class="f2-legend-row f2-legend-sub"><span class="f2-layer-name"><i class="f2-legend-dot" style="background:#3491FA;"></i>停运</span></div>
                      <div class="f2-legend-row f2-legend-sub"><span class="f2-layer-name"><i class="f2-legend-dot" style="background:#86909C;"></i>离线</span></div>
                    </div>
                    <div v-if="quickDrawer.layers.tide" class="f2-legend-row">
                      <span class="f2-layer-name"><span class="f2-layer-icon is-tide" v-html="layerIconSvg('tide')"></span>潮位站</span>
                    </div>
                    <div v-if="quickDrawer.layers.video" class="f2-legend-group">
                      <div class="f2-legend-row"><span class="f2-layer-name"><span class="f2-layer-icon is-video" v-html="layerIconSvg('video')"></span>视频监控</span></div>
                      <div class="f2-legend-row f2-legend-sub"><span class="f2-layer-name"><i class="f2-legend-dot" style="background:#009A29;"></i>在线</span></div>
                      <div class="f2-legend-row f2-legend-sub"><span class="f2-layer-name"><i class="f2-legend-dot" style="background:#86909C;"></i>离线</span></div>
                    </div>
                    <div v-if="quickDrawer.layers.roads" class="f2-legend-row"><span><i class="f2-legend-line" style="background:#86909C;"></i>路网</span></div>
                    <div v-if="quickDrawer.layers.riverZone" class="f2-legend-row"><span><i class="f2-legend-swatch" style="background:rgba(22,93,255,0.18);border-color:#165DFF;"></i>姚江分区</span></div>
                    <div v-if="quickDrawer.layers.rainGrid || quickDrawer.layers.contour" class="f2-legend-group f2-legend-group--wide">
                      <div class="f2-legend-row">
                        <span class="f2-legend-rain-title">
                          {{ quickDrawer.layers.rainGrid && quickDrawer.layers.contour ? '降雨网格 / 等值面' : (quickDrawer.layers.rainGrid ? '降雨网格' : '降雨等值面') }}（mm）
                        </span>
                      </div>
                      <div class="f2-legend-rain-grid">
                        <div v-for="lv in rainfallLegendItems" :key="lv.label" class="f2-legend-row f2-legend-sub">
                          <span class="f2-layer-name">
                            <i class="f2-legend-swatch" :style="{ background: lv.color, borderColor: lv.color, marginRight: 0 }"></i>
                            {{ lv.label }}
                          </span>
                        </div>
                      </div>
                    </div>
                  </div>
                  <div v-else class="f2-sub-meta">暂无已勾选图层</div>
                </div>
              </aside>

              <div class="f2-map-bottom-bar">
                <div class="f2-map-toolbar" role="toolbar" aria-label="地图工具">
                  <button type="button" :class="{ 'is-on': layersOpen }" @click="toggleMapPanel('layers')">
                    <i class="fa-solid fa-layer-group"></i><span>图层</span>
                  </button>
                  <button type="button" :class="{ 'is-on': mapPanel === 'base' }" @click="toggleMapPanel('base')">
                    <i class="fa-solid fa-map"></i><span>底图</span>
                  </button>
                  <button type="button" :class="{ 'is-on': mapPanel === 'tools' }" @click="toggleMapPanel('tools')">
                    <i class="fa-solid fa-wrench"></i><span>工具</span>
                  </button>
                  <button type="button" @click="resetQuickMapView">
                    <i class="fa-solid fa-crosshairs"></i><span>复位</span>
                  </button>
                  <button type="button" :class="{ 'is-on': legendOpen }" @click="toggleMapPanel('legend')">
                    <i class="fa-solid fa-list"></i><span>图例</span>
                  </button>
                </div>
                <div class="f2-diag-roll-inline f2-diag-roll-map" role="region" aria-label="自动滚动预报控制" :title="'关联场次：' + activeRollingEvent.name">
                  <span class="f2-diag-roll-label">自动滚动</span>
                  <a-switch :model-value="rollPolicy.enabled" size="small" @change="onRollMasterSwitch" />
                  <span class="f2-sub-meta f2-diag-roll-next" :title="nextRollLabel">{{ nextRollLabel }}</span>
                  <a-button size="mini" @click="openRollPolicyDrawer">
                    <template #icon><icon-settings /></template>
                    策略配置
                  </a-button>
                  <a-button size="mini" type="primary" :loading="isRollingNow" @click="triggerRollNow">
                    <template #icon><icon-sync /></template>
                    立即计算
                  </a-button>
                </div>
              </div>
            </div>

            <!-- 右侧：统一方案制作面板（支持「简易模式 / 专家模式」无缝同页切换，状态零丢失） -->
            <div class="f2-quick-side-pane" :style="workMode === 'expert' ? 'width:440px;' : ''">
              <div class="f2-quick-side-head">
                <a-space size="mini">
                  <strong style="font-size:14px;">方案制作</strong>
                  <a-tag v-if="workMode === 'simple'" size="small" :color="allReadyPassed ? 'green' : 'orange'">
                    <template #icon>
                      <icon-check-circle v-if="allReadyPassed" />
                      <icon-exclamation-circle v-else />
                    </template>
                    {{ allReadyPassed ? '就绪' : ('待修 ' + reservoirIssueList.length) }}
                  </a-tag>
                  <a-tag v-else size="small" color="purple">分步精算</a-tag>
                </a-space>
                <a-radio-group :model-value="workMode" type="button" size="mini" @change="setWorkMode">
                  <a-radio value="simple">简易模式</a-radio>
                  <a-radio value="expert">专家模式</a-radio>
                </a-radio-group>
              </div>

              <!-- 从预报调度方案点击「优化」或「方案制作（发起平原）」带入时的来源提示条 -->
              <div v-if="optimizeSource" class="f2-opt-context-banner" style="display:flex;align-items:center;justify-content:space-between;gap:8px;padding:7px 12px;background:rgba(22,93,255,0.06);border-bottom:1px solid rgba(22,93,255,0.18);font-size:12px;">
                <span v-if="optimizeSource.action === 'plain-from-reservoir'" style="color:var(--color-text-1);min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;" :title="'已承接「' + (optimizeSource.runName || optimizeSource.taskName) + '」水库出库过程至平原河网 · 请调整闸泵与潮位参数后计算'">
                  <icon-bulb style="color:rgb(var(--primary-6));margin-right:4px;" />
                  已带入「<strong>{{ optimizeSource.runName || optimizeSource.taskName }}</strong>」水库出库至平原调度
                </span>
                <span v-else-if="optimizeSource.action === 'new-scheme'" style="color:var(--color-text-1);min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;" :title="'基于任务「' + optimizeSource.taskName + '」新增调度方案 · 降雨边界已锁定，请从水库调度开始设置'">
                  <icon-bulb style="color:rgb(var(--primary-6));margin-right:4px;" />
                  任务「<strong>{{ optimizeSource.taskName }}</strong>」新增调度方案 · 降雨边界已锁定
                </span>
                <span v-else style="color:var(--color-text-1);min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;" :title="'基于「' + (optimizeSource.runName || optimizeSource.taskName) + '」优化调参 · 保留原方案，计算后将生成新调度方案'">
                  <icon-bulb style="color:rgb(var(--primary-6));margin-right:4px;" />
                  基于「<strong>{{ optimizeSource.runName || optimizeSource.taskName }}</strong>」优化调参 · 计算后生成新方案
                </span>
                <a-button size="mini" type="text" style="flex:none;padding:0 4px;" @click="clearOptimizeSource">新建空白</a-button>
              </div>

              <!-- 专家模式步骤进度条 -->
              <div v-if="workMode === 'expert'" class="f2-expert-step-bar" :class="{ 'is-two': stepsMeta.length === 2 }">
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

              <div class="f2-quick-side-body" :style="workMode === 'expert' ? 'padding:12px 14px;overflow-y:auto;' : ''">
                <a-tabs v-if="workMode === 'simple'" v-model:active-key="quickDrawer.activeTab" size="mini">
                  <!-- Tab 1: 基本设置 -->
                  <a-tab-pane key="basic" title="基本设置">
                    <a-form layout="vertical" size="small">
                      <a-form-item label="预报调度范围" required>
                        <div style="width:100%;">
                          <a-radio-group v-model="quickDrawer.scope" type="button" size="small" class="f2-scope-radio-4">
                            <a-radio value="coupled">联合预报调度</a-radio>
                            <a-radio value="reservoir">水库预报调度</a-radio>
                            <a-radio value="plain">姚江流域</a-radio>
                            <a-radio value="watershed">小流域预报</a-radio>
                          </a-radio-group>
                          <div v-if="quickDrawer.scope === 'watershed'" style="margin-top:6px;font-size:12px;color:#86909C;line-height:1.4;">
                            下期规划功能，当前暂不支持发起计算
                          </div>
                        </div>
                      </a-form-item>

                      <a-form-item v-if="quickDrawer.scope === 'reservoir'" :label="'可预报水库（' + reservoirSpecList.length + '座），暂无计算能力（' + nonForecastReservoirCount + '座）'" required>
                        <a-checkbox-group :model-value="quickDrawer.selectedReservoirKeys" @change="onSelectedResChange" style="display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:6px 8px;width:100%;">
                          <a-checkbox v-for="sp in reservoirSpecList" :key="sp.key" :value="sp.key" style="margin-right:0;white-space:nowrap;">
                            <span style="font-size:12px;white-space:nowrap;">{{ sp.name }}<span class="f2-sub-meta" style="font-size:11px;">({{ sp.sizeTag === '大Ⅱ型' ? '大Ⅱ' : '中' }})</span></span>
                          </a-checkbox>
                        </a-checkbox-group>
                      </a-form-item>

                      <a-form-item label="洪水场次">
                        <a-select v-model="quickDrawer.eventId" allow-search @change="refreshQuickName">
                          <a-option v-for="e in events" :key="e.id" :value="e.id">{{ floodEventLabel(e) }}</a-option>
                        </a-select>
                      </a-form-item>

                      <a-row :gutter="8">
                        <a-col :span="14">
                          <a-form-item label="起报时间" required>
                            <a-date-picker
                              v-model="quickDrawer.t0"
                              show-time
                              format="YYYY-MM-DD HH:mm"
                              value-format="YYYY-MM-DD HH:mm"
                              style="width:100%;"
                              @change="refreshQuickName"
                            />
                          </a-form-item>
                        </a-col>
                        <a-col :span="10">
                          <a-form-item label="未来预见期" required>
                            <a-select v-model="quickDrawer.leadHours" @change="refreshQuickName">
                              <a-option :value="6">6 小时</a-option>
                              <a-option :value="24">24 小时</a-option>
                              <a-option :value="48">48 小时</a-option>
                              <a-option :value="72">72 小时（3天）</a-option>
                            </a-select>
                          </a-form-item>
                        </a-col>
                      </a-row>

                      <a-row :gutter="8">
                        <a-col :span="12">
                          <a-form-item label="降雨数据来源">
                            <a-select v-model="quickDrawer.rainDataSource">
                              <a-option value="气象预报">气象预报</a-option>
                              <a-option value="人工填报">人工填报</a-option>
                            </a-select>
                          </a-form-item>
                        </a-col>
                        <a-col :span="12">
                          <a-form-item v-if="quickDrawer.rainDataSource === '人工填报'" label="选择雨型" required>
                            <a-select v-model="quickDrawer.rainPattern" :options="rainPatternOptions" />
                          </a-form-item>
                          <a-form-item v-else label="气象接口" required>
                            <a-select v-model="quickDrawer.rainSource">
                              <a-option value="宁波气象">宁波气象</a-option>
                              <a-option value="浙江气象">浙江气象</a-option>
                            </a-select>
                          </a-form-item>
                        </a-col>
                      </a-row>

                      <a-row :gutter="8">
                        <a-col :span="12">
                          <a-form-item label="累计降雨量（mm）">
                            <a-input-number
                              v-model="quickDrawer.rainTotalMm"
                              :min="0"
                              :max="600"
                              :step="5"
                              :precision="1"
                              :disabled="rainMmLocked"
                              @change="onManualRainChange"
                            />
                          </a-form-item>
                        </a-col>
                        <a-col :span="12">
                          <a-form-item label="引用调度预案">
                            <a-select
                              v-model="quickDrawer.presetId"
                              :options="presets.map(p => ({ label: p.name, value: p.id }))"
                              @change="applyQuickPreset"
                            />
                          </a-form-item>
                        </a-col>
                      </a-row>

                      <!-- 简易模式：降雨过程与分区权重微调入口（弹窗交互优化版） -->
                      <div class="f2-simple-rain-tune-box">
                        <div class="f2-simple-rain-tune-info">
                          <div class="f2-simple-rain-tune-title">
                            <span>降雨过程与分区微调</span>
                            <a-tag v-if="hasRainTuning" size="small" color="arcoblue">已微调</a-tag>
                            <a-tag v-else size="small" color="gray">默认</a-tag>
                          </div>
                          <div class="f2-sub-meta f2-simple-rain-tune-meta">{{ simpleRainSummaryText }}</div>
                        </div>
                        <a-button size="mini" type="outline" :disabled="isRainBoundaryLocked" @click="openRainTuneModal">
                          <template #icon><icon-edit /></template>
                          降雨微调
                        </a-button>
                      </div>

                      <div v-if="quickDrawer.rainDataSource === '人工填报' && quickDrawer.scope !== 'plain'" class="f2-quick-basin-rain">
                        <div class="f2-quick-basin-rain-head">
                          <span>各库区与全市面雨量自动换算</span>
                          <span class="f2-sub-meta">均根据累计降雨量按系数换算</span>
                        </div>
                        <div class="f2-quick-basin-rain-grid">
                          <div class="f2-quick-basin-rain-item">
                            <span class="f2-quick-basin-rain-name">余姚市</span>
                            <span class="f2-quick-basin-rain-val">{{ Number(quickDrawer.rainTotalMm || 0).toFixed(1) }} mm</span>
                          </div>
                          <div v-for="r in quickVisibleReservoirs" :key="r.key" class="f2-quick-basin-rain-item">
                            <span class="f2-quick-basin-rain-name">{{ r.name.replace(/水库$/, '') }}</span>
                            <span class="f2-quick-basin-rain-val">{{ Number(r.basinRainMm || 0).toFixed(1) }} mm</span>
                          </div>
                        </div>
                      </div>

                      <a-form-item label="预报任务名称" required>
                        <a-input v-model="quickDrawer.planName" :disabled="isRainBoundaryLocked" placeholder="场次/预见期/面雨量/起报" />
                      </a-form-item>
                      <a-form-item label="调度方案名称" required>
                        <a-input v-model="quickDrawer.runName" placeholder="调度范围-日期-3位自然号" />
                      </a-form-item>
                    </a-form>
                  </a-tab-pane>

                  <!-- Tab 2: 水库（统一标题「水库」；平原河网展示已设置出库流量摘要并点击详细配置打开单水库出库设置抽屉） -->
                  <a-tab-pane key="reservoir" title="水库">
                    <template v-if="quickDrawer.scope === 'plain'">
                      <div class="f2-quick-res-toolbar">
                        <span>平原河网引用水库出库边界（预报计算参数）</span>
                        <a-button size="mini" type="text" @click="autoMatchPlainOutflows(true)">
                          <template #icon><icon-refresh /></template>
                          按起报匹配
                        </a-button>
                      </div>
                      <div
                        v-for="r in quickDrawer.reservoirs"
                        :key="'outflow-' + r.key"
                        class="f2-quick-gp-card is-clickable"
                        :class="{ 'is-active': quickDrawer.selectedPin && quickDrawer.selectedPin.kind === 'reservoir' && quickDrawer.selectedPin.key === r.key }"
                        @click="focusQuickPin('reservoir', r.key, true)"
                      >
                        <div style="display:flex;align-items:center;justify-content:space-between;margin-bottom:6px;gap:4px;">
                          <a-space size="mini">
                            <strong>{{ r.name }}</strong>
                          </a-space>
                          <a-button size="mini" type="outline" @click.stop="openOutflowEditor(r)">
                            <template #icon><icon-edit /></template>
                            详细配置
                          </a-button>
                        </div>

                        <div v-if="selectedOutflowOf(r)" class="f2-quick-res-kv">
                          <div class="f2-quick-res-kv-row">
                            <span class="f2-quick-res-kv-label">出库方案</span>
                            <span class="f2-quick-res-kv-val">{{ selectedOutflowOf(r).name }}</span>
                          </div>
                          <div class="f2-quick-res-kv-row">
                            <span class="f2-quick-res-kv-label">过程时段</span>
                            <span class="f2-quick-res-kv-val">{{ selectedOutflowOf(r).timeStart }} ~ {{ String(selectedOutflowOf(r).timeEnd || '').slice(5) }}</span>
                          </div>
                          <div v-if="selectedOutflowOf(r).obsPoints && selectedOutflowOf(r).obsPoints.length" class="f2-quick-res-kv-row">
                            <span class="f2-quick-res-kv-label">起报前实测</span>
                            <span class="f2-quick-res-kv-val">{{ selectedOutflowOf(r).obsPoints[0].time }} 起 {{ selectedOutflowOf(r).obsPoints.length }} h</span>
                          </div>
                          <div class="f2-quick-res-kv-row">
                            <span class="f2-quick-res-kv-label">峰值下泄</span>
                            <span class="f2-quick-res-kv-val">{{ outflowPeakText(r) }}（比例 ×{{ Number(r.outflowScale || 1).toFixed(2) }}）</span>
                          </div>
                          <div class="f2-quick-res-kv-row">
                            <span class="f2-quick-res-kv-label">总下泄水量</span>
                            <span class="f2-quick-res-kv-val"><strong style="color:rgb(var(--primary-6));">{{ outflowVolumeText(r) }}</strong></span>
                          </div>
                        </div>
                      </div>
                    </template>

                    <template v-else>
                      <div class="f2-quick-res-toolbar">
                        <span>水库参数与「调度预案」实时同步</span>
                        <a-space size="mini">
                          <a-button size="mini" type="text" @click="reloadPresetStore(true)">
                            <template #icon><icon-refresh /></template>
                            刷新预案
                          </a-button>
                        </a-space>
                      </div>
                      <div
                        v-for="r in quickVisibleReservoirs"
                        :key="r.key"
                        class="f2-quick-gp-card is-clickable"
                        :class="{ 'is-active': quickDrawer.selectedPin && quickDrawer.selectedPin.kind === 'reservoir' && quickDrawer.selectedPin.key === r.key }"
                        @click="focusQuickPin('reservoir', r.key, true)"
                      >
                        <div style="display:flex;align-items:center;justify-content:space-between;margin-bottom:6px;gap:4px;">
                          <a-space size="mini">
                            <strong>{{ r.name }}</strong>
                            <a-tag size="small" color="arcoblue">{{ modeLabel[r.mode] || r.mode }}</a-tag>
                          </a-space>
                          <a-button size="mini" type="outline" @click.stop="openResEditor(r)">
                            <template #icon><icon-edit /></template>
                            详细配置
                          </a-button>
                        </div>

                        <div class="f2-quick-res-kv">
                          <div class="f2-quick-res-kv-row">
                            <span class="f2-quick-res-kv-label">起调水位</span>
                            <span class="f2-quick-res-kv-val">{{ Number(r.curLevel).toFixed(2) }} m（汛限 {{ r.floodLimit }} m）</span>
                          </div>
                          <div class="f2-quick-res-kv-row">
                            <span class="f2-quick-res-kv-label">引用预案</span>
                            <span class="f2-quick-res-kv-val">{{ r.sourceSchemeName || '自定义参数' }}</span>
                          </div>
                          <div class="f2-quick-res-kv-row">
                            <span class="f2-quick-res-kv-label">调度参数</span>
                            <span class="f2-quick-res-kv-val">{{ resSummary(r) }}</span>
                          </div>
                        </div>

                        <div v-if="resIssues(r).length" class="f2-quick-res-err">
                          <icon-exclamation-circle /> {{ resIssues(r)[0] }}
                        </div>
                      </div>
                    </template>
                  </a-tab-pane>

                  <!-- Tab 3: 边界潮位（5座潮位站，支持定位及各自详细设置弹窗；水位tab初始水位已由模型内置默认，不向用户展示） -->
                  <a-tab-pane v-if="quickDrawer.scope !== 'reservoir'" key="boundary" title="边界潮位">
                    <div class="f2-tide-station-list">
                      <div
                        v-for="t in quickDrawer.tides"
                        :key="t.key"
                        class="f2-tide-station-item is-clickable"
                        :class="{ 'is-active': quickDrawer.selectedPin && quickDrawer.selectedPin.kind === 'tide' && quickDrawer.selectedPin.key === t.key }"
                        @click="focusQuickPin('tide', t.key, true)"
                      >
                        <div class="f2-tide-station-top">
                          <div class="f2-tide-station-name">
                            <span>{{ t.name }}</span>
                            <span v-if="Number(t.surge || 0) !== 0" class="f2-tide-station-surge">
                              修正 {{ Number(t.surge) > 0 ? '+' : '' }}{{ Number(t.surge).toFixed(2) }}m
                            </span>
                          </div>
                        </div>
                        <div class="f2-tide-station-ctrl" @click.stop>
                          <a-select v-model="t.dataSource" size="small" :options="tideSourceOptions" style="flex:1;" />
                          <a-button size="small" type="outline" @click.stop="openTideModal(t)">详细设置</a-button>
                        </div>
                      </div>
                    </div>
                  </a-tab-pane>

                  <!-- Tab 5: 重点闸泵（附件顺序混排；工况水位/流量；关则隐藏可设参数） -->
                  <a-tab-pane v-if="quickDrawer.scope !== 'reservoir'" key="gatepump" title="重点闸泵">
                    <div
                      v-for="item in gatePumpList"
                      :key="item.kind + '-' + item.row.key"
                      class="f2-quick-gp-card is-clickable"
                      :class="{ 'is-active': quickDrawer.selectedPin && quickDrawer.selectedPin.kind === item.kind && quickDrawer.selectedPin.key === item.row.key }"
                      @click="focusQuickPin(item.kind, item.row.key, true)"
                    >
                      <div class="f2-quick-gp-head">
                        <strong class="f2-quick-gp-name">{{ item.row.name }}</strong>
                      </div>
                      <div v-if="item.row.statusText" class="f2-quick-gp-status">
                        <span
                          v-for="(part, idx) in item.row.statusText.split(' ')"
                          :key="idx"
                          class="f2-quick-gp-status-item"
                        >{{ part }}</span>
                      </div>
                      <div class="f2-quick-gp-controls" @click.stop>
                        <a-radio-group v-model="item.row.enabled" class="f2-quick-gp-switch" type="button" @change="renderQuickMapOverlays">
                          <a-radio :value="true">开</a-radio>
                          <a-radio :value="false">关</a-radio>
                        </a-radio-group>
                        <template v-if="item.row.enabled && item.kind === 'pump'">
                          <a-input-number v-model="item.row.startLevel" class="f2-quick-gp-input" hide-button :min="0" :max="6" :step="0.1" :precision="1" @change="renderQuickMapOverlays">
                            <template #suffix>(m)开</template>
                          </a-input-number>
                          <a-input-number v-model="item.row.designFlow" class="f2-quick-gp-input f2-quick-gp-input--flow" hide-button :min="0" :max="300" :step="5" @change="renderQuickMapOverlays">
                            <template #suffix>m³/s</template>
                          </a-input-number>
                        </template>
                        <template v-else-if="item.row.enabled && item.kind === 'gate'">
                          <a-input-number v-model="item.row.opening" class="f2-quick-gp-input" hide-button :min="0" :max="6" :step="0.1" :precision="1" @change="renderQuickMapOverlays">
                            <template #suffix>(m)开</template>
                          </a-input-number>
                          <a-input-number
                            v-if="item.row.showHoles"
                            v-model="item.row.holes"
                            class="f2-quick-gp-input f2-quick-gp-input--holes"
                            hide-button
                            :min="0"
                            :max="36"
                            :step="1"
                            @change="renderQuickMapOverlays"
                          >
                            <template #suffix>孔</template>
                          </a-input-number>
                        </template>
                      </div>
                    </div>
                  </a-tab-pane>

                </a-tabs>

                <!-- 专家模式：三步递进式分步试算表单（与简易模式共享 quickDrawer 全量数据） -->
                <template v-else>
                  <a-alert v-if="hardViolations.length" type="error" :closable="false" style="margin-bottom:10px;">
                    <strong>存在物理硬约束超限：</strong>{{ hardViolations[0] }}
                  </a-alert>

                  <!-- ==================== STEP 1：降雨预报参数设置试算 ==================== -->
                  <div v-if="currentStep === 1">
                    <a-alert v-if="isRainBoundaryLocked" type="info" :closable="false" style="margin-bottom:10px;">
                      已带入并锁定「<strong>{{ optimizeSource.taskName }}</strong>」的降雨边界参数（场次、起报时间、预见期、雨量过程及分区权重不可修改），请直接进入第 2 步设置水库调度参数。
                    </a-alert>
                    <a-form layout="vertical" size="small">
                      <a-row :gutter="10">
                        <a-col :span="24">
                          <a-form-item label="预报调度范围" required>
                            <div style="width:100%;">
                              <a-radio-group v-model="quickDrawer.scope" type="button" size="small" class="f2-scope-radio-4">
                                <a-radio value="coupled">联合预报调度</a-radio>
                                <a-radio value="reservoir">水库预报调度</a-radio>
                                <a-radio value="plain">姚江流域</a-radio>
                                <a-radio value="watershed">小流域预报</a-radio>
                              </a-radio-group>
                              <div v-if="quickDrawer.scope === 'watershed'" style="margin-top:6px;font-size:12px;color:#86909C;line-height:1.4;">
                                下期规划功能，当前暂不支持发起计算
                              </div>
                            </div>
                          </a-form-item>
                        </a-col>
                        <a-col v-if="quickDrawer.scope === 'reservoir'" :span="24">
                          <a-form-item :label="'可预报水库（' + reservoirSpecList.length + '座），暂无计算能力（' + nonForecastReservoirCount + '座）'" required>
                            <a-checkbox-group :model-value="quickDrawer.selectedReservoirKeys" @change="onSelectedResChange" style="display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:6px 8px;width:100%;">
                              <a-checkbox v-for="sp in reservoirSpecList" :key="sp.key" :value="sp.key" style="margin-right:0;white-space:nowrap;">
                                <span style="font-size:12px;white-space:nowrap;">{{ sp.name }}<span class="f2-sub-meta" style="font-size:11px;">({{ sp.sizeTag === '大Ⅱ型' ? '大Ⅱ' : '中' }})</span></span>
                              </a-checkbox>
                            </a-checkbox-group>
                          </a-form-item>
                        </a-col>
                        <a-col :span="24">
                          <a-form-item label="洪水场次">
                            <a-select v-model="quickDrawer.eventId" :disabled="isRainBoundaryLocked" allow-search @change="refreshQuickName(); markStepDirty(1)">
                              <a-option v-for="e in events" :key="e.id" :value="e.id">{{ floodEventLabel(e) }}</a-option>
                            </a-select>
                          </a-form-item>
                        </a-col>
                        <a-col :span="14">
                          <a-form-item label="起报时间" required>
                            <a-date-picker
                              v-model="quickDrawer.t0"
                              :disabled="isRainBoundaryLocked"
                              show-time
                              format="YYYY-MM-DD HH:mm"
                              value-format="YYYY-MM-DD HH:mm"
                              style="width:100%;"
                              @change="refreshQuickName"
                            />
                          </a-form-item>
                        </a-col>
                        <a-col :span="10">
                          <a-form-item label="未来预见期" required>
                            <a-select v-model="quickDrawer.leadHours" :disabled="isRainBoundaryLocked" @change="refreshQuickName">
                              <a-option :value="6">6 小时</a-option>
                              <a-option :value="24">24 小时</a-option>
                              <a-option :value="48">48 小时</a-option>
                              <a-option :value="72">72 小时（3天）</a-option>
                            </a-select>
                          </a-form-item>
                        </a-col>
                      </a-row>

                      <a-divider orientation="left" style="margin:6px 0 10px;">降雨输入与逐时微调</a-divider>
                      <a-row :gutter="10">
                        <a-col :span="12">
                          <a-form-item label="降雨数据来源">
                            <a-select v-model="quickDrawer.rainDataSource" :disabled="isRainBoundaryLocked">
                              <a-option value="气象预报">气象预报</a-option>
                              <a-option value="人工填报">人工填报</a-option>
                            </a-select>
                          </a-form-item>
                        </a-col>
                        <a-col :span="12" v-if="quickDrawer.rainDataSource === '气象预报'">
                          <a-form-item label="气象接口" required>
                            <a-select v-model="quickDrawer.rainSource" :disabled="isRainBoundaryLocked">
                              <a-option value="宁波气象">宁波气象</a-option>
                              <a-option value="浙江气象">浙江气象</a-option>
                            </a-select>
                          </a-form-item>
                        </a-col>
                        <a-col :span="12" v-else>
                          <a-form-item label="选择雨型" required>
                            <a-select v-model="quickDrawer.rainPattern" :disabled="isRainBoundaryLocked" :options="rainPatternOptions" />
                          </a-form-item>
                        </a-col>
                        <a-col :span="8">
                          <a-form-item label="累计降雨量(mm)">
                            <a-input-number v-model="quickDrawer.rainTotalMm" :disabled="rainMmLocked || isRainBoundaryLocked" :min="0" :max="800" :step="5" :precision="1" @change="onManualRainChange(); rebuildHourlyRain()" />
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
                            <a-input-number v-model="quickDrawer.rainScaleDelta" :disabled="isRainBoundaryLocked" :min="0.5" :max="2.0" :step="0.05" :precision="2" @change="markStepDirty(1)" />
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
                            <a-input-number v-model="quickDrawer.rainShiftDelta" :disabled="isRainBoundaryLocked" :min="-6" :max="6" :step="1" @change="rebuildHourlyRain" />
                          </a-form-item>
                        </a-col>
                      </a-row>

                      <div class="f2-opt-card" style="background:var(--color-fill-1);margin-bottom:10px;">
                        <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;">
                          <div>
                            <strong style="font-size:12px;">逐小时雨量过程（共 {{ quickDrawer.hourlyRain.length }} 时段）</strong>
                            <div class="f2-sub-meta">加权后余姚总面雨量 <strong>{{ effectiveCityRainMm }} mm</strong><span v-if="hourlyRainEditedCount">（已人工微调 {{ hourlyRainEditedCount }} 个时段）</span></div>
                          </div>
                          <a-button size="mini" type="outline" :disabled="isRainBoundaryLocked" @click="openHourlyRainModal">
                            <template #icon><icon-edit /></template>
                            编辑逐时雨量
                          </a-button>
                        </div>
                      </div>

                      <!-- 平原分区降雨分配权重 -->
                      <div class="f2-opt-card" style="margin-bottom:10px;">
                        <div class="f2-opt-card-head">
                          <strong style="font-size:12px;">平原降雨分配权重</strong>
                          <a-space size="mini">
                            <a-radio-group v-model="quickDrawer.plainWeightMode" type="button" size="mini" @change="markStepDirty(1)">
                              <a-radio value="riverZone">按河区({{ quickDrawer.riverZoneWeights.length }})</a-radio>
                              <a-radio value="admin">按行政区划({{ quickDrawer.adminWeights.length }})</a-radio>
                            </a-radio-group>
                            <a-button size="mini" type="text" :disabled="isRainBoundaryLocked" @click="resetZoneWeights">恢复默认</a-button>
                          </a-space>
                        </div>
                        <div class="f2-sub-meta" style="margin-bottom:6px;">默认值读取自「预报计算参数 · 区域雨量默认系数」，可按分区微调：</div>
                        <div class="f2-weight-list">
                          <div v-for="z in activeZoneWeights" :key="z.id" class="f2-weight-item">
                            <div style="min-width:0;">
                              <div style="font-weight:500;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">{{ z.name }}</div>
                              <div class="f2-sub-meta">{{ (hourlyRainSum * Number(quickDrawer.rainScaleDelta || 1) * Number(z.coef || 1)).toFixed(1) }}mm</div>
                            </div>
                            <a-input-number v-model="z.coef" :disabled="isRainBoundaryLocked" size="mini" hide-button :min="0.3" :max="2.5" :step="0.05" :precision="2" style="width:62px;" @change="markStepDirty(1)" />
                          </div>
                        </div>
                      </div>

                      <a-form-item label="预报任务名称" required>
                        <a-input v-model="quickDrawer.planName" :disabled="isRainBoundaryLocked" placeholder="场次/预见期/面雨量/起报" />
                      </a-form-item>
                      <a-form-item label="调度方案名称" required style="margin-bottom:4px;">
                        <a-input v-model="quickDrawer.runName" placeholder="调度范围-日期-3位自然号" />
                      </a-form-item>
                    </a-form>
                  </div>

                  <!-- ==================== STEP 2：水库调度设置试算 ==================== -->
                  <div v-if="currentStep === 2">
                    <a-alert v-if="stepStale[2]" type="warning" :closable="false" style="margin-bottom:10px;">
                      Step 1 降雨或本步规则已修改，请重新点击下方「试算本步」刷新水库调洪结果。
                    </a-alert>

                    <template v-if="quickDrawer.scope === 'plain'">
                      <a-alert type="info" :closable="false" style="margin-bottom:10px;">
                        平原河网调度下，水库不参与调洪，仅设定 4 座水库的<strong>出库流量方案</strong>作为下游来水边界。
                      </a-alert>
                      <div v-for="r in quickDrawer.reservoirs" :key="'ex-of-' + r.key" class="f2-quick-gp-card">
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
                        <a-select v-model="quickDrawer.presetId" size="small" style="flex:1;" @change="(id) => { applyQuickPreset(id); markStepDirty(2); markStepDirty(3) }">
                          <a-option v-for="p in presets" :key="p.id" :value="p.id">{{ p.name }}</a-option>
                        </a-select>
                        <a-button size="small" @click="reloadPresetStore(true)">刷新预案</a-button>
                      </div>

                      <div v-for="r in quickVisibleReservoirs" :key="'ex-r-' + r.key" class="f2-quick-gp-card">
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
                      </div>
                    </template>
                  </div>

                  <!-- ==================== STEP 3：平原河道设置试算 ==================== -->
                  <div v-if="currentStep === 3">
                    <a-alert type="info" :closable="false" style="margin-bottom:10px;">
                      已自动承接 Step 1 平原分区降雨产流与 Step 2 水库出库过程，以下配置平原闸泵、外江潮位与河道初态。
                    </a-alert>

                    <a-tabs v-model:active-key="step3Tab" size="small">
                      <a-tab-pane v-if="quickDrawer.scope !== 'reservoir'" key="gatepump" title="重点闸泵">
                        <div v-for="item in gatePumpList" :key="'ex-' + item.kind + '-' + item.row.key" class="f2-quick-gp-card">
                          <div class="f2-quick-gp-head">
                            <strong class="f2-quick-gp-name">{{ item.row.name }}</strong>
                            <span class="f2-sub-meta">{{ item.kind === 'gate' ? ('可用 ' + (item.row.availHoles || item.row.holes) + '/' + (item.row.totalHoles || item.row.holes) + '孔') : ('可用 ' + (item.row.availUnits || 4) + '/' + (item.row.totalUnits || 4) + '台') }}</span>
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
                              <a-input-number v-model="item.row.holes" class="f2-quick-gp-input f2-quick-gp-input--holes" hide-button :min="0" :max="item.row.availHoles || 36" :step="1" @change="markStepDirty(3)"><template #suffix>孔</template></a-input-number>
                            </template>
                          </div>
                        </div>
                      </a-tab-pane>

                      <a-tab-pane key="tide" title="边界潮位">
                        <div v-for="td in quickDrawer.tides" :key="'ex-td-' + td.key" class="f2-opt-card">
                          <div class="f2-opt-card-head">
                            <strong>{{ td.name }}</strong>
                            <a-space size="mini">
                              <span class="f2-sub-meta">天文潮峰 {{ Number(td.astroPeak || 0).toFixed(2) }} m</span>
                              <a-button size="mini" type="text" @click="openTideModal(td)">曲线</a-button>
                            </a-space>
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
                            <a-input-number v-model="quickDrawer.districtFactor" size="mini" :min="0.5" :max="2.0" :step="0.05" :precision="2" style="width:96px;" @change="markStepDirty(3)" />
                          </div>
                        </div>
                        <div class="f2-weight-list" style="max-height:360px;">
                          <div v-for="w in quickDrawer.waterLevels" :key="'ex-wl-' + w.key" class="f2-weight-item">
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
                </template>
              </div>

              <!-- 右下角底部操作条（双模式自适应） -->
              <div class="f2-quick-side-foot">
                <template v-if="workMode === 'simple'">
                  <a-space size="mini">
                    <a-button size="small" @click="syncQuickRealtime">同步最新实况</a-button>
                    <a-button size="small" @click="resetQuickState">恢复默认</a-button>
                  </a-space>
                  <a-space size="mini">
                    <a-button size="small" type="primary" :disabled="quickDrawer.scope === 'watershed'" @click="submitQuickMode">开始计算</a-button>
                  </a-space>
                </template>
                <template v-else>
                  <a-button size="small" type="primary" :loading="isCalculating" :disabled="quickDrawer.scope === 'watershed'" @click="runCurrentStep">
                    <template #icon><icon-play-arrow /></template>
                    {{ stepDone[currentStep] && !stepStale[currentStep] ? '重新试算本步' : ('试算第 ' + currentStep + ' 步') }}
                  </a-button>
                  <a-space size="mini">
                    <a-button v-if="currentStep < lastStepNum" size="small" type="outline" :disabled="!stepDone[currentStep] || stepStale[currentStep]" @click="goNextStep">
                      下一步
                      <template #icon><icon-right /></template>
                    </a-button>
                    <a-button size="small" type="primary" status="success" :disabled="!canConfirmGenerate" @click="openGenerateModal">
                      <template #icon><icon-check /></template>
                      确认生成方案
                    </a-button>
                  </a-space>
                </template>
              </div>
            </div>
        </div>

        <!-- 水库完整调度参数抽屉：复用「调度预案」同一 DispatchParamForm 组件，支持双向另存为预案 -->
        <a-drawer
          v-if="resEditorVisible"
          :visible="true"
          width="min(740px, 94vw)"
          :title="resEditorForm ? ('水库调度参数 · ' + resEditorForm.projectName) : '水库调度参数'"
          unmount-on-close
          @cancel="closeResEditor"
        >
          <a-form v-if="resEditorForm" :model="resEditorForm" layout="vertical">
            <a-row :gutter="14">
              <a-col :span="14">
                <a-form-item label="复用单工程调度预案">
                  <a-select
                    v-model="resEditorSchemeRef"
                    :options="resEditorSchemeOptions"
                    placeholder="选择本库单工程预案快速带入"
                    allow-clear
                    @change="applyEditorScheme"
                  />
                </a-form-item>
              </a-col>
              <a-col :span="10">
                <a-form-item label="起调水位（m）" required asterisk-position="end">
                  <a-input-number
                    v-model="resEditorForm.curLevel"
                    :min="resEditorForm.deadLevel"
                    :max="resEditorForm.checkLevel"
                    :step="0.05"
                    :precision="2"
                    style="width:100%;"
                  />
                </a-form-item>
              </a-col>
            </a-row>

            <a-form-item label="调度模式" required asterisk-position="end">
              <a-radio-group v-model="resEditorForm.mode" type="button" @change="onEditorModeChange">
                <a-radio v-for="option in reservoirModes" :key="option.value" :value="option.value">{{ option.label }}</a-radio>
              </a-radio-group>
            </a-form-item>

            <dispatch-param-form :scheme="resEditorForm" :facility-options="resEditorFacilities" />
          </a-form>

          <template #footer>
            <div class="f2-quick-drawer-foot">
              <a-button type="outline" @click="openSavePresetModal">
                <template #icon><icon-plus /></template>
                另存为调度预案
              </a-button>
              <a-space>
                <a-button @click="closeResEditor">取消</a-button>
                <a-button type="primary" @click="saveResEditor">保存并应用</a-button>
              </a-space>
            </div>
          </template>
        </a-drawer>

        <!-- 平原河网单水库出库流量设置抽屉：参照「预报计算参数 · 出库流量」编辑页设计，支持复用预设方案、曲线预览与逐时编辑 -->
        <a-drawer
          v-if="outflowEditorVisible"
          :visible="true"
          width="min(840px, 95vw)"
          :title="outflowEditorForm ? ('水库出库流量设置 · ' + outflowEditorForm.name) : '水库出库流量设置'"
          unmount-on-close
          @cancel="closeOutflowEditor"
        >
          <a-form v-if="outflowEditorForm" :model="outflowEditorForm" layout="vertical" size="small">
            <a-row :gutter="12">
              <a-col :span="12">
                <a-form-item label="复用出库流量方案">
                  <a-select
                    v-model="outflowEditorSchemeRef"
                    :options="outflowEditorSchemeOptions"
                    placeholder="选择预报计算参数中的出库方案带入"
                    allow-clear
                    @change="applyOutflowEditorScheme"
                  />
                </a-form-item>
              </a-col>
              <a-col :span="12">
                <a-form-item label="时间范围（按起报时间与预见期固定）">
                  <a-input :model-value="outflowEditorForm.timeWindowText" readonly />
                </a-form-item>
              </a-col>
              <a-col :span="12">
                <a-form-item label="时间步长">
                  <a-select v-model="outflowEditorForm.stepHours" :options="outflowStepOptions" @change="onOutflowStepChange" />
                </a-form-item>
              </a-col>
              <a-col :span="12">
                <a-form-item label="缩放系数" required asterisk-position="end">
                  <a-input-number v-model="outflowEditorForm.scaleFactor" :min="0.01" :max="10" :step="0.05" :precision="2" style="width:100%;" />
                </a-form-item>
              </a-col>
            </a-row>

            <div v-if="outflowEditorChart" class="f2-outflow-chart-card">
              <div style="display:flex;align-items:center;justify-content:space-between;margin-bottom:4px;font-size:12px;">
                <strong>出库（下泄）流量过程线预览（m³/s）</strong>
                <div class="f2-tide-chart-legend" style="margin-top:0;">
                  <span><i style="display:inline-block;width:12px;height:2px;background:#165DFF;vertical-align:middle;margin-right:4px;"></i>原始出库流量</span>
                  <span v-if="outflowEditorChart.hasScaled"><i style="display:inline-block;width:12px;height:2px;border-top:2px dashed #FF7D00;vertical-align:middle;margin-right:4px;"></i>缩放后下泄流量</span>
                </div>
              </div>
              <svg class="f2-outflow-chart-svg" :viewBox="'0 0 ' + outflowEditorChart.W + ' ' + outflowEditorChart.H">
                <g v-for="tk in outflowEditorChart.yTicks" :key="tk.val">
                  <line :x1="outflowEditorChart.padL" :y1="tk.y" :x2="outflowEditorChart.W - outflowEditorChart.padR" :y2="tk.y" stroke="#e5e6eb" stroke-width="1" />
                  <text :x="outflowEditorChart.padL - 6" :y="tk.y + 4" text-anchor="end" font-size="10" fill="#86909c">{{ tk.val }}</text>
                </g>
                <polyline fill="none" stroke="#165DFF" stroke-width="2" :points="outflowEditorChart.rawLine" />
                <polyline v-if="outflowEditorChart.hasScaled" fill="none" stroke="#FF7D00" stroke-width="2" stroke-dasharray="5,4" :points="outflowEditorChart.scaledLine" />
                <g v-for="xl in outflowEditorChart.xTicks" :key="xl.x">
                  <text :x="xl.x" :y="outflowEditorChart.H - 6" text-anchor="middle" font-size="10" fill="#86909c">{{ xl.label }}</text>
                </g>
                <circle
                  v-for="pt in outflowEditorChart.points"
                  :key="pt.idx"
                  :cx="pt.x"
                  :cy="pt.y"
                  :r="outflowEditorHoverIdx === pt.idx ? 4.5 : 3.5"
                  :fill="outflowEditorHoverIdx === pt.idx ? '#FF7D00' : 'transparent'"
                  style="cursor:pointer;"
                  @mouseenter="outflowEditorHoverIdx = pt.idx"
                  @mouseleave="outflowEditorHoverIdx = null"
                />
              </svg>
              <div v-if="outflowEditorHoverIdx !== null && outflowEditorChart.points[outflowEditorHoverIdx]" class="f2-tide-chart-tip">
                <div style="font-weight:600;">{{ outflowEditorChart.points[outflowEditorHoverIdx].time }}</div>
                <div>原始：{{ outflowEditorChart.points[outflowEditorHoverIdx].raw }} m³/s ｜ 缩放后：<strong>{{ outflowEditorChart.points[outflowEditorHoverIdx].scaled }} m³/s</strong></div>
              </div>
            </div>

            <div class="f2-outflow-toolbar">
              <a-space size="small">
                <a-button size="small" @click="downloadOutflowTemplate">下载模板</a-button>
                <a-button size="small" type="outline" @click="pickOutflowFile">上传过程</a-button>
                <a-button size="small" type="primary" @click="addOutflowPoint"><template #icon><icon-plus /></template>新增数据点</a-button>
              </a-space>
              <input ref="outflowFileInput" type="file" accept=".csv,.txt" hidden @change="onOutflowFile" />
              <span class="f2-sub-meta">{{ outflowEditorForm.fileName || '当前过程' }} · {{ outflowEditorForm.points.length }} 个时刻</span>
            </div>

            <a-table
              :data="outflowEditorForm.points"
              :bordered="false"
              :pagination="false"
              :scroll="{ y: 210 }"
              size="small"
              row-key="_rowKey"
            >
              <template #columns>
                <a-table-column title="序号" :width="60">
                  <template #cell="{ rowIndex }">{{ rowIndex + 1 }}</template>
                </a-table-column>
                <a-table-column title="时间" :width="195">
                  <template #cell="{ record }">
                    <a-input v-model="record.time" size="mini" placeholder="YYYY-MM-DD HH:mm" />
                  </template>
                </a-table-column>
                <a-table-column title="原始流量（m³/s）" :width="155">
                  <template #cell="{ record }">
                    <a-input-number v-model="record.flow" :min="0" :precision="2" size="mini" style="width:100%;" />
                  </template>
                </a-table-column>
                <a-table-column title="缩放后流量（m³/s）" :width="145">
                  <template #cell="{ record }">
                    <span>{{ record.flow == null ? '—' : (Number(record.flow) * Number(outflowEditorForm.scaleFactor || 1)).toFixed(2) }}</span>
                  </template>
                </a-table-column>
                <a-table-column title="操作" :width="70">
                  <template #cell="{ rowIndex }">
                    <a-button type="text" status="danger" size="mini" @click="removeOutflowPoint(rowIndex)"><template #icon><icon-delete /></template></a-button>
                  </template>
                </a-table-column>
              </template>
            </a-table>

            <div class="f2-outflow-totals">
              <span>原始总下泄水量：<strong>{{ outflowEditorTotals.rawVol == null ? '—' : outflowEditorTotals.rawVol.toFixed(2) }} 万m³</strong></span>
              <span>缩放后总下泄水量：<strong>{{ outflowEditorTotals.scaledVol == null ? '—' : outflowEditorTotals.scaledVol.toFixed(2) }} 万m³</strong></span>
              <span>缩放后峰值下泄流量：<strong>{{ outflowEditorTotals.peak }} m³/s</strong></span>
            </div>
          </a-form>

          <template #footer>
            <div class="f2-quick-drawer-foot">
              <a-button type="outline" @click="openSaveOutflowModal">
                <template #icon><icon-plus /></template>
                另存为出库流量方案
              </a-button>
              <a-space>
                <a-button @click="closeOutflowEditor">取消</a-button>
                <a-button type="primary" @click="saveOutflowEditor">保存并应用</a-button>
              </a-space>
            </div>
          </template>
        </a-drawer>

        <!-- 另存为单水库出库流量方案弹窗 -->
        <a-modal
          v-model:visible="saveOutflowModalVisible"
          title="另存为出库流量方案"
          :width="440"
          ok-text="保存到预报计算参数"
          @ok="confirmSaveAsOutflow"
        >
          <a-form :model="saveOutflowForm" layout="vertical">
            <a-form-item label="适用水库">
              <a-input :model-value="outflowEditorForm ? outflowEditorForm.name : ''" readonly />
            </a-form-item>
            <a-form-item label="方案名称" required asterisk-position="end">
              <a-input v-model="saveOutflowForm.name" :max-length="48" placeholder="如：四明湖台风错峰下泄方案" allow-clear />
            </a-form-item>
            <a-form-item label="来源说明">
              <a-textarea v-model="saveOutflowForm.desc" :auto-size="{ minRows: 2, maxRows: 3 }" />
            </a-form-item>
          </a-form>
        </a-modal>

        <!-- 潮位边界站点详细设置弹窗（过程曲线 + 实测/预报切换 + 单站修正系数） -->
        <a-modal
          v-if="tideModalVisible && tideModalForm"
          :visible="true"
          :title="tideModalForm.name"
          :width="820"
          unmount-on-close
          @cancel="tideModalVisible = false"
        >
          <div class="f2-tide-modal-grid">
            <div class="f2-tide-chart-box">
              <div style="font-size:12px;font-weight:600;color:var(--color-text-2);margin-bottom:4px;">水位 (m)</div>
              <svg v-if="tideModalChart" class="f2-tide-chart-svg" :viewBox="'0 0 ' + tideModalChart.W + ' ' + tideModalChart.H">
                <g v-for="tk in tideModalChart.yTicks" :key="tk.val">
                  <line :x1="tideModalChart.padL" :y1="tk.y" :x2="tideModalChart.W - tideModalChart.padR" :y2="tk.y" stroke="#e5e6eb" stroke-width="1" />
                  <text :x="tideModalChart.padL - 6" :y="tk.y + 4" text-anchor="end" font-size="10" fill="#86909c">{{ tk.val }}</text>
                </g>
                <line :x1="tideModalChart.splitX" :y1="tideModalChart.padT" :x2="tideModalChart.splitX" :y2="tideModalChart.H - tideModalChart.padB" stroke="#86909c" stroke-dasharray="4,3" stroke-width="1" />
                <polyline fill="none" stroke="#00B42A" stroke-width="2" :points="tideModalChart.obsPts" />
                <polyline fill="none" stroke="#165DFF" stroke-width="2" stroke-dasharray="6,4" :points="tideModalChart.fcPts" />
                <g v-for="xl in tideModalChart.xLabels" :key="xl.text">
                  <text :x="xl.x" :y="tideModalChart.H - 8" text-anchor="middle" font-size="10" fill="#86909c">{{ xl.text }}</text>
                </g>
                <circle
                  v-for="pt in tideModalChart.points"
                  :key="pt.idx"
                  :cx="pt.x"
                  :cy="pt.y"
                  :r="tideModalHoverIdx === pt.idx ? 4.5 : 3.5"
                  :fill="tideModalHoverIdx === pt.idx ? '#165DFF' : 'transparent'"
                  style="cursor:pointer;"
                  @mouseenter="tideModalHoverIdx = pt.idx"
                  @mouseleave="tideModalHoverIdx = null"
                />
              </svg>
              <div v-if="tideModalChart && tideModalHoverIdx !== null && tideModalChart.points[tideModalHoverIdx]" class="f2-tide-chart-tip">
                <div style="font-weight:600;">{{ tideModalChart.points[tideModalHoverIdx].time }}</div>
                <div>{{ tideModalChart.points[tideModalHoverIdx].kind }}水位：<strong>{{ Number(tideModalChart.points[tideModalHoverIdx].value).toFixed(2) }} m</strong></div>
              </div>
              <div class="f2-tide-chart-legend">
                <span><i style="display:inline-block;width:12px;height:2px;background:#00B42A;vertical-align:middle;margin-right:4px;"></i>实测数据</span>
                <span><i style="display:inline-block;width:14px;height:0;border-top:2px dashed #165DFF;vertical-align:middle;margin-right:4px;"></i>预报数据</span>
              </div>
            </div>

            <div class="f2-tide-series-panel">
              <a-radio-group v-model="tideModalTab" type="button" size="small">
                <a-radio value="observed">实测数据</a-radio>
                <a-radio value="forecast">预报数据</a-radio>
              </a-radio-group>

              <div v-if="tideModalTab === 'forecast'" class="f2-tide-corr-bar">
                <span style="white-space:nowrap;font-weight:600;">修正：</span>
                <a-input-number v-model="tideModalForm.pendingCorrection" :min="-5" :max="5" :step="0.1" :precision="2" size="small" style="flex:1;" />
                <a-button size="small" type="primary" @click="applyTideCorrection">确定</a-button>
              </div>

              <div class="f2-tide-series-list">
                <div
                  v-for="(row, rIdx) in (tideModalTab === 'observed' ? tideModalForm.observedSeries : tideModalForm.forecastSeries)"
                  :key="row.time + '-' + rIdx"
                  class="f2-tide-series-row"
                >
                  <span>{{ row.time }}</span>
                  <a-input-number v-model="row.value" :min="-5" :max="10" :step="0.05" :precision="2" size="small" />
                </div>
              </div>
            </div>
          </div>
          <template #footer>
            <a-space>
              <a-button @click="tideModalVisible = false">取消</a-button>
              <a-button type="primary" @click="saveTideModal">保存</a-button>
            </a-space>
          </template>
        </a-modal>

        <!-- 另存为单工程调度预案弹窗 -->
        <a-modal
          v-model:visible="savePresetModalVisible"
          title="另存为单工程调度预案"
          :width="440"
          ok-text="保存到调度预案"
          @ok="confirmSaveAsPreset"
        >
          <a-form :model="savePresetForm" layout="vertical">
            <a-form-item label="所属水库">
              <a-input :model-value="resEditorForm ? resEditorForm.projectName : ''" readonly />
            </a-form-item>
            <a-form-item label="预案名称" required asterisk-position="end">
              <a-input v-model="savePresetForm.name" :max-length="40" placeholder="如：四明湖台风预泄控泄方案" allow-clear />
            </a-form-item>
            <a-form-item label="说明">
              <a-textarea v-model="savePresetForm.remark" :auto-size="{ minRows: 2, maxRows: 3 }" />
            </a-form-item>
            <a-form-item>
              <a-checkbox v-model="savePresetForm.setAsDefault">同时设为本水库默认调度预案</a-checkbox>
            </a-form-item>
          </a-form>
        </a-modal>

        <!-- 简易模式弹窗：降雨参数微调（三页签交互优化版：雨强与雨峰 / 逐时雨量编辑 / 分区降雨权重） -->
        <a-modal
          v-model:visible="rainTuneModal.visible"
          title="降雨参数微调"
          width="760px"
          ok-text="确认应用"
          cancel-text="取消"
          @ok="confirmRainTuneModal"
        >
          <div class="f2-rain-tune-summary">
            <div class="f2-rain-tune-summary-left">
              <span>来源：<strong>{{ quickDrawer.rainDataSource === '气象预报' ? ('气象预报 · ' + quickDrawer.rainSource) : ('人工填报 · ' + manualPatternLabel) }}</strong></span>
              <span class="f2-tasks-roll-sep"></span>
              <span>基础累计：<strong>{{ rainTuneDraftHourlySum }} mm</strong></span>
              <span class="f2-tasks-roll-sep"></span>
              <span>加权面雨量：<strong style="color:rgb(var(--primary-6));font-size:14px;">{{ rainTuneDraftEffectiveMm }} mm</strong></span>
            </div>
            <a-button size="mini" type="text" @click="resetAllRainTune">全部恢复默认</a-button>
          </div>

          <a-tabs v-model:active-key="rainTuneModal.tab" size="small" style="margin-top:8px;">
            <a-tab-pane key="scale" title="雨强与雨峰">
              <div class="f2-rain-tune-cards">
                <div class="f2-rain-tune-card">
                  <div class="f2-rain-tune-card-head">
                    <strong>雨强系数</strong>
                    <a-input-number v-model="rainTuneModal.rainScaleDelta" size="small" :min="0.5" :max="2.0" :step="0.05" :precision="2" style="width:104px;" />
                  </div>
                  <div class="f2-rain-tune-presets">
                    <a-button v-for="k in [0.8, 1.0, 1.2, 1.5]" :key="k" size="mini" :type="Math.abs(Number(rainTuneModal.rainScaleDelta) - k) < 0.005 ? 'primary' : 'secondary'" @click="setRainTuneScale(k)">
                      ×{{ k.toFixed(1) }}
                    </a-button>
                  </div>
                  <div class="f2-sub-meta">按比例整体放大或缩小各时段雨强与总雨量（1.20 表示偏强 20%）。</div>
                </div>

                <div class="f2-rain-tune-card">
                  <div class="f2-rain-tune-card-head">
                    <strong>雨峰平移（h）</strong>
                    <a-input-number v-model="rainTuneModal.rainShiftDelta" size="small" :min="-6" :max="6" :step="1" style="width:104px;" @change="rebuildRainTuneHourly" />
                  </div>
                  <div class="f2-rain-tune-presets">
                    <a-button v-for="sh in [-3, -1, 0, 1, 3]" :key="sh" size="mini" :type="Number(rainTuneModal.rainShiftDelta) === sh ? 'primary' : 'secondary'" @click="setRainTuneShift(sh)">
                      {{ sh > 0 ? ('+' + sh + 'h') : (sh + 'h') }}
                    </a-button>
                  </div>
                  <div class="f2-sub-meta">负值提前、正值推迟主雨峰到达时刻，不改变原始总雨量。</div>
                </div>
              </div>

              <div v-if="rainTunePreviewChart" class="f2-rain-tune-preview">
                <div class="f2-rain-tune-preview-head">
                  <strong>逐小时降雨过程预览（{{ rainTuneModal.hourlyRain.length }}h）</strong>
                  <span class="f2-sub-meta">
                    最大雨强 <strong style="color:rgb(var(--primary-6));">{{ rainTunePreviewChart.peakVal }} mm/h</strong>（{{ rainTunePreviewChart.peakTime }}）
                    <span v-if="rainTuneDraftEditedCount"> · 已手改 {{ rainTuneDraftEditedCount }} 时段</span>
                  </span>
                </div>
                <svg class="f2-rain-tune-svg" :viewBox="'0 0 ' + rainTunePreviewChart.W + ' ' + rainTunePreviewChart.H">
                  <line :x1="rainTunePreviewChart.padL" :y1="rainTunePreviewChart.padT" :x2="rainTunePreviewChart.W - rainTunePreviewChart.padR" :y2="rainTunePreviewChart.padT" stroke="#e5e6eb" stroke-dasharray="3,3" />
                  <line :x1="rainTunePreviewChart.padL" :y1="(rainTunePreviewChart.padT + rainTunePreviewChart.H - rainTunePreviewChart.padB) / 2" :x2="rainTunePreviewChart.W - rainTunePreviewChart.padR" :y2="(rainTunePreviewChart.padT + rainTunePreviewChart.H - rainTunePreviewChart.padB) / 2" stroke="#e5e6eb" stroke-dasharray="3,3" />
                  <line :x1="rainTunePreviewChart.padL" :y1="rainTunePreviewChart.H - rainTunePreviewChart.padB" :x2="rainTunePreviewChart.W - rainTunePreviewChart.padR" :y2="rainTunePreviewChart.H - rainTunePreviewChart.padB" stroke="#c9cdd4" />
                  <text :x="rainTunePreviewChart.padL - 5" :y="rainTunePreviewChart.padT + 4" text-anchor="end" font-size="10" fill="#86909c">{{ rainTunePreviewChart.yTop }}</text>
                  <text :x="rainTunePreviewChart.padL - 5" :y="(rainTunePreviewChart.padT + rainTunePreviewChart.H - rainTunePreviewChart.padB) / 2 + 4" text-anchor="end" font-size="10" fill="#86909c">{{ rainTunePreviewChart.yMid }}</text>
                  <text :x="rainTunePreviewChart.padL - 5" :y="rainTunePreviewChart.H - rainTunePreviewChart.padB + 3" text-anchor="end" font-size="10" fill="#86909c">0</text>
                  <rect
                    v-for="bar in rainTunePreviewChart.bars"
                    :key="bar.hour"
                    :x="bar.x"
                    :y="bar.y"
                    :width="bar.w"
                    :height="bar.h"
                    rx="1.2"
                    :fill="bar.isPeak ? '#165DFF' : (bar.edited ? '#FF7D00' : '#6AA1FF')"
                  >
                    <title>{{ bar.time }}：{{ bar.val }} mm</title>
                  </rect>
                  <text v-for="xt in rainTunePreviewChart.xTicks" :key="xt.text" :x="xt.x" :y="rainTunePreviewChart.H - 6" text-anchor="middle" font-size="10" fill="#86909c">{{ xt.text }}</text>
                </svg>
              </div>
            </a-tab-pane>

            <a-tab-pane key="hourly" :title="'逐时雨量编辑' + (rainTuneDraftEditedCount ? (' (' + rainTuneDraftEditedCount + ')') : '')">
              <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;margin-bottom:8px;flex-wrap:wrap;">
                <a-space size="small">
                  <span style="font-size:12px;">全时段缩放：</span>
                  <a-input-number v-model="rainTuneModal.scaleAll" size="small" :min="0.2" :max="3.0" :step="0.1" :precision="2" style="width:88px;" />
                  <a-button size="small" @click="applyRainTuneHourlyScale">应用缩放</a-button>
                  <a-button size="small" @click="resetRainTuneHourly">按雨型重置</a-button>
                </a-space>
                <span class="f2-sub-meta">逐时累计：<strong>{{ rainTuneDraftHourlySum }} mm</strong></span>
              </div>
              <a-table :data="rainTuneModal.hourlyRain" :bordered="false" :pagination="false" size="small" :scroll="{ y: 270 }" row-key="hour">
                <template #columns>
                  <a-table-column title="时段" :width="88"><template #cell="{ record }">第 {{ record.hour }} 小时</template></a-table-column>
                  <a-table-column title="时间点" data-index="time" :width="176" />
                  <a-table-column title="时段降雨量（mm）">
                    <template #cell="{ record }">
                      <a-input-number v-model="record.rain" size="mini" :min="0" :max="120" :step="0.5" :precision="2" style="width:136px;" @change="record.edited = true" />
                      <a-tag v-if="record.edited" size="small" color="orange" style="margin-left:6px;">已手改</a-tag>
                    </template>
                  </a-table-column>
                </template>
              </a-table>
            </a-tab-pane>

            <a-tab-pane key="weights" title="分区降雨权重">
              <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;margin-bottom:10px;flex-wrap:wrap;">
                <a-space size="small">
                  <a-radio-group v-model="rainTuneModal.plainWeightMode" type="button" size="small">
                    <a-radio value="riverZone">按河区（{{ rainTuneModal.riverZoneWeights.length }}）</a-radio>
                    <a-radio value="admin">按行政区划（{{ rainTuneModal.adminWeights.length }}）</a-radio>
                  </a-radio-group>
                  <a-button size="small" type="text" @click="resetRainTuneWeights">恢复默认权重</a-button>
                </a-space>
                <span class="f2-sub-meta">分区均值系数：<strong>×{{ rainTuneDraftAvgCoef.toFixed(2) }}</strong></span>
              </div>
              <div class="f2-rain-tune-weight-grid">
                <div
                  v-for="z in rainTuneDraftActiveWeights"
                  :key="z.id"
                  class="f2-rain-tune-weight-item"
                  :class="{ 'is-changed': Math.abs(Number(z.coef || 1) - Number(z.defaultCoef || 1)) > 0.005 }"
                >
                  <div class="f2-rain-tune-weight-meta">
                    <span class="f2-rain-tune-weight-name">{{ z.name }}</span>
                    <span class="f2-sub-meta">{{ (rainTuneDraftHourlySum * Number(rainTuneModal.rainScaleDelta || 1) * Number(z.coef || 1)).toFixed(1) }} mm</span>
                  </div>
                  <a-input-number v-model="z.coef" size="mini" hide-button :min="0.3" :max="2.5" :step="0.05" :precision="2" style="width:62px;" />
                </div>
              </div>
            </a-tab-pane>
          </a-tabs>
        </a-modal>

        <!-- 抽屉：滚动策略配置（与「预报调度一体化」共用配置并实时同步） -->
        <a-drawer v-model:visible="rollPolicyVisible" width="min(560px, 94vw)" title="滚动策略配置" ok-text="保存生效" @ok="saveRollPolicy">
          <a-form :model="rollPolicyDraft" layout="vertical" size="small">
            <a-form-item label="自动滚动总开关">
              <a-space>
                <a-switch v-model="rollPolicyDraft.enabled" />
                <span class="f2-sub-meta">{{ rollPolicyDraft.enabled ? '已开启：按以下周期与触发条件自动执行滚动基线' : '已关闭：仅允许手动触发滚动计算' }}</span>
              </a-space>
            </a-form-item>
            <a-row :gutter="12">
              <a-col :span="12">
                <a-form-item label="常态滚动周期">
                  <a-select v-model="rollPolicyDraft.routineIntervalHours">
                    <a-option :value="6">每 6 小时整点</a-option>
                    <a-option :value="12">每 12 小时整点</a-option>
                    <a-option :value="24">每日 08:00</a-option>
                  </a-select>
                </a-form-item>
              </a-col>
              <a-col :span="12">
                <a-form-item label="台风/暴雨场次加密周期">
                  <a-select v-model="rollPolicyDraft.eventIntervalHours">
                    <a-option :value="1">每 1 小时加密</a-option>
                    <a-option :value="3">每 3 小时加密</a-option>
                    <a-option :value="6">每 6 小时常规</a-option>
                  </a-select>
                </a-form-item>
              </a-col>
            </a-row>
            <a-row :gutter="12">
              <a-col :span="12">
                <a-form-item label="默认预报调度范围">
                  <a-select v-model="rollPolicyDraft.defaultScope">
                    <a-option value="coupled">联合预报调度</a-option>
                    <a-option value="reservoir">水库预报调度</a-option>
                    <a-option value="plain">姚江流域</a-option>
                  </a-select>
                </a-form-item>
              </a-col>
              <a-col :span="12">
                <a-form-item label="默认未来预见期">
                  <a-select v-model="rollPolicyDraft.defaultLeadHours">
                    <a-option :value="24">24 小时（1天）</a-option>
                    <a-option :value="48">48 小时（2天）</a-option>
                    <a-option :value="72">72 小时（3天）</a-option>
                  </a-select>
                </a-form-item>
              </a-col>
            </a-row>
            <a-divider orientation="left" style="margin:10px 0;">自动触发条件</a-divider>
            <div style="display:flex;flex-direction:column;gap:8px;margin-bottom:12px;">
              <a-checkbox v-model="rollPolicyDraft.triggerHourly">整点定时自动滚动（保持基线连续）</a-checkbox>
              <a-checkbox v-model="rollPolicyDraft.triggerByRain">强降雨自动加报（1h 面雨量 ≥ {{ rollPolicyDraft.rain1hThreshold }}mm 或 3h ≥ {{ rollPolicyDraft.rain3hThreshold }}mm）</a-checkbox>
              <a-checkbox v-model="rollPolicyDraft.triggerByDeviation">实测水位偏差超阈值（±{{ rollPolicyDraft.levelDevThreshold }}m）自动触发纠偏重算</a-checkbox>
              <a-checkbox v-model="rollPolicyDraft.triggerByStationLevel">指定水位站达到设定水位时自动触发计算</a-checkbox>
              <div v-if="rollPolicyDraft.triggerByStationLevel" class="f2-roll-station-box">
                <div v-for="(rule, idx) in (rollPolicyDraft.stationLevelRules || [])" :key="rule.id || idx" class="f2-roll-station-row">
                  <a-select
                    v-model="rule.stationKey"
                    size="small"
                    allow-search
                    placeholder="选择水位站"
                    style="flex:1;min-width:168px;"
                    @change="(val) => onStationTriggerChange(rule, val)"
                  >
                    <a-option v-for="st in rollStationOptions" :key="st.key" :value="st.key" :label="st.name">
                      <span>{{ st.name }}</span>
                      <span style="float:right;color:var(--color-text-3);font-size:11px;">{{ st.kind === '水库水位站' ? '汛限' : '警戒' }} {{ st.warnLevel.toFixed(2) }}m</span>
                    </a-option>
                  </a-select>
                  <span class="f2-roll-station-op">达到</span>
                  <a-input-number
                    v-model="rule.threshold"
                    size="small"
                    :min="0"
                    :max="120"
                    :step="0.05"
                    :precision="2"
                    hide-button
                    style="width:88px;"
                  >
                    <template #suffix>m</template>
                  </a-input-number>
                  <span class="f2-roll-station-op">自动计算</span>
                  <a-button
                    size="mini"
                    type="text"
                    status="danger"
                    :disabled="(rollPolicyDraft.stationLevelRules || []).length <= 1"
                    @click="removeStationTriggerRule(idx)"
                  >删除</a-button>
                </div>
                <div class="f2-roll-station-foot">
                  <a-button size="mini" type="dashed" @click="addStationTriggerRule">添加站点阈值</a-button>
                  <span class="f2-sub-meta">任一站点实测水位达到阈值即触发自动计算</span>
                </div>
              </div>
            </div>
            <a-divider orientation="left" style="margin:10px 0;">气象源与资料兜底</a-divider>
            <a-row :gutter="12">
              <a-col :span="12">
                <a-form-item label="主预报气象源">
                  <a-select v-model="rollPolicyDraft.primaryRainSource">
                    <a-option value="宁波气象">宁波气象</a-option>
                    <a-option value="浙江气象">浙江气象</a-option>
                  </a-select>
                </a-form-item>
              </a-col>
              <a-col :span="12">
                <a-form-item label="备用气象源">
                  <a-select v-model="rollPolicyDraft.backupRainSource">
                    <a-option value="浙江气象">浙江气象</a-option>
                    <a-option value="宁波气象">宁波气象</a-option>
                  </a-select>
                </a-form-item>
              </a-col>
            </a-row>
            <a-form-item label="主气象源延迟时自动切换备用源" style="margin-bottom:0;">
              <a-switch v-model="rollPolicyDraft.autoFallbackRain" />
            </a-form-item>
          </a-form>
        </a-drawer>

        <!-- 专家模式弹窗 1：逐小时雨量过程编辑 -->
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

        <!-- 专家模式弹窗 2：单水库逐小时控泄精编 -->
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

        <!-- 专家模式弹窗 3：确认生成方案并直达四预研判 -->
        <a-modal v-model:visible="generateModal.visible" title="确认生成调度方案" width="520px" ok-text="生成并进入四预研判" @ok="confirmGeneratePlan">
          <a-alert type="success" :closable="false" style="margin-bottom:12px;">
            全部步骤已通过试算校验！确认后将保存为新调度方案，并直接跳转至「四预研判」展示完整成果。
          </a-alert>
          <a-form layout="vertical" size="small">
            <a-form-item label="预报任务名称" required>
              <a-input v-model="generateModal.taskName" placeholder="场次/预见期/面雨量/起报" />
            </a-form-item>
            <a-form-item label="调度方案名称" required style="margin-bottom:0;">
              <a-input v-model="generateModal.runName" placeholder="调度范围-日期-3位自然号" />
            </a-form-item>
          </a-form>
        </a-modal>
      </div>
    `,
  }

  mountProPage({ pageKey: _initialPageKey, title: '方案制作', pageComponent: Page, breadcrumb: false })
})()
