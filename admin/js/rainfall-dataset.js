/**
 * 区域降雨数据集：设计暴雨、历史暴雨、历史洪水（可选降雨资料）与水库发起页共用。
 * 口径依据 PRD 5.5.1—5.5.6、03 字段字典 1.7—1.12：
 * - 站点权重按区域分别合计 100%；区域面雨量 = Σ（站雨量 × 本区域权重 ÷ 100），按时间对齐，缺测不补 0。
 * - 场次平均累计面雨量 = Σ（计算分区面积 × 分区累计面雨量）÷ Σ 面积，只用不重叠且完整覆盖的分区。
 * - 雨强调整只改变时间集中程度、保持累计量；这里使用的幂变换是梳理稿 §10.3 的候选算法，待模型平台核定（V-07），
 *   不是已核定水文公式。
 * 原型数据保存在 localStorage，不代表正式观测接口或模型计算成果。
 */
;(function () {
  const PREFIX = 'yy.monitoringPrep.v1.'
  const PARAM_KEY = PREFIX + 'regionParams'
  const PARTITION_KEY = PREFIX + 'calcPartitions'
  const CONFIGURED_KEY = PREFIX + 'regionRainfallConfigured'

  // 水库预报参与库区，与发起页参与水库一致。
  const ZONES = ['四明湖水库', '梁辉水库', '陆埠水库', '双溪口水库']

  const CHECK = {
    pending: { label: '待校核', color: 'orange' },
    passed: { label: '不重叠且完整覆盖', color: 'green' },
    overlap: { label: '存在重叠', color: 'red' },
    coverage: { label: '覆盖不完整', color: 'red' },
  }

  const STATE = {
    ready: { label: '可复用', color: 'green' },
    stale: { label: '待重算', color: 'orange' },
    invalid: { label: '校核异常', color: 'red' },
    missing: { label: '缺输入', color: 'gray' },
  }

  const PATH = {
    DESIGN_CONDITIONS: '设计条件生成',
    STATION_PROCESS: '站点过程换算',
    IMPORTED: '区域降雨导入',
    PATTERN: '雨型换算',
  }

  function clone(value) {
    return JSON.parse(JSON.stringify(value))
  }

  function pad(value) {
    return String(value).padStart(2, '0')
  }

  function stamp(ms) {
    const date = new Date(ms)
    return date.getFullYear() + '-' + pad(date.getMonth() + 1) + '-' + pad(date.getDate()) + ' ' + pad(date.getHours()) + ':' + pad(date.getMinutes())
  }

  // 未经 MonitoringPrepStore 加载的页面（如发起页）直接读写同一组 key。
  function read(key, fallback) {
    const store = window.MonitoringPrepStore
    if (store) return store.load(key, fallback)
    try {
      const raw = window.localStorage.getItem(key)
      return raw ? JSON.parse(raw) : clone(fallback)
    } catch (error) {
      return clone(fallback)
    }
  }

  function write(key, value) {
    const store = window.MonitoringPrepStore
    if (store) return store.save(key, value)
    try {
      window.localStorage.setItem(key, JSON.stringify(value))
    } catch (error) {
      // 存储不可用时保留页面内数据。
    }
    return value
  }

  // 与发起页区域匹配规则相同：去掉「水库 / 库区 / 以上」后按名称对应。
  function regionName(name) {
    return String(name || '').replace(/水库|库区|以上/g, '').trim()
  }

  /* ---------- 参数预设：区域默认参数与计算分区 ---------- */

  function loadRegionParams() {
    const rows = read(PARAM_KEY, {})
    return rows && typeof rows === 'object' && !Array.isArray(rows) ? rows : {}
  }

  // 预置区域默认参数：余姚市映射到预置计算分区；面雨量系数与雨强调整系数均为 1。已保存的区域参数优先。
  const PRESET_REGION_PARAMS = { 'admin:330281': { areaCoef: 1, intensityCoef: 1, partitionId: 'cp-330281' } }
  // 预置计算分区：余姚市全域为单一分区，与场次范围边界一致，天然不重叠且完整覆盖；库区位于市域内，作为应用对象不参与场次汇总。
  // 面积按 admin/data/yuyao-boundary.json（adcode 330281）几何计算，待与空间档案的核定面积核对。已保存的分区集合优先。
  const PRESET_PARTITIONS = {
    checkStatus: 'passed',
    rows: [{ id: 'cp-330281', code: '330281', name: '余姚市全域', boundaryRef: '余姚市行政边界（adcode 330281）', area: 1542.95 }],
  }

  // 区域默认参数：面雨量系数（不要求合计 100%）、雨强调整系数（默认 1 且 > 0）、映射的计算分区。
  function regionParam(regionId) {
    const saved = loadRegionParams()[regionId] || PRESET_REGION_PARAMS[regionId] || {}
    // 预置分区已被移除时不再带回映射，避免指向不存在的分区。
    const preset = PRESET_REGION_PARAMS[regionId]
    const partitionMissing = saved === preset && !loadPartitions().rows.some((row) => row.id === saved.partitionId)
    return {
      areaCoef: saved.areaCoef === undefined || saved.areaCoef === null || saved.areaCoef === '' ? 1 : Number(saved.areaCoef),
      intensityCoef: saved.intensityCoef === undefined || saved.intensityCoef === null || saved.intensityCoef === '' ? 1 : Number(saved.intensityCoef),
      partitionId: partitionMissing ? '' : (saved.partitionId || ''),
    }
  }

  function saveRegionParams(patch) {
    const rows = loadRegionParams()
    Object.keys(patch || {}).forEach((id) => {
      if (patch[id]) rows[id] = Object.assign({}, patch[id])
      else delete rows[id]
    })
    write(PARAM_KEY, rows)
    return rows
  }

  function loadPartitions() {
    const set = read(PARTITION_KEY, null)
    const source = set && Array.isArray(set.rows) ? set : PRESET_PARTITIONS
    return {
      checkStatus: (source && CHECK[source.checkStatus] && source.checkStatus) || 'pending',
      updatedAt: (source && source.updatedAt) || '',
      rows: source.rows,
    }
  }

  function savePartitions(set) {
    const next = { checkStatus: set.checkStatus || 'pending', rows: set.rows || [], updatedAt: stamp(Date.now()) }
    write(PARTITION_KEY, next)
    return next
  }

  // 已在参数预设中显式保存过代表站配置（含保存为空）的区域。与区域默认参数分开记录：调整系数或计算分区不影响代表站；
  // 预置代表站只补从未保存过的区域，保存后的配置优先于预置。
  function loadConfiguredRegions() {
    const list = read(CONFIGURED_KEY, [])
    return Array.isArray(list) ? list : []
  }

  function markRegionConfigured(regionId) {
    const list = loadConfiguredRegions()
    if (regionId && !list.includes(regionId)) {
      list.push(regionId)
      write(CONFIGURED_KEY, list)
    }
    return list
  }

  /* ---------- 区域与时段 ---------- */

  function pickRegion(row) {
    return { id: row.id, type: row.type, name: row.name }
  }

  // 参与水库中暂无工程档案的（原型的双溪口水库），沿用调度预案使用的示例工程标识，保证区域标识稳定。
  const SAMPLE_IDS = { 双溪口水库: 'reservoir:x-sxk-reservoir' }

  // 默认区域：余姚市 + 参与水库的库区，与发起页「余姚市 / 各库区」入参同构。
  function defaultRegionDefs() {
    const catalog = window.RainfallPageTools ? window.RainfallPageTools.catalog() : []
    const rows = []
    const city = catalog.find((r) => r.id === 'admin:330281') || catalog.find((r) => r.type === '行政区划' && r.name === '余姚市')
    if (city) rows.push(pickRegion(city))
    ZONES.forEach((name) => {
      const hit = catalog.find((r) => r.type === '库区' && r.name === name)
      rows.push(hit ? pickRegion(hit) : { id: SAMPLE_IDS[name] || 'zone:' + name, type: '库区', name })
    })
    return rows
  }

  function regionDef(def) {
    const param = regionParam(def.id)
    return {
      id: def.id,
      type: def.type,
      name: def.name,
      areaCoef: param.areaCoef,
      intensityCoef: param.intensityCoef,
      partitionId: param.partitionId,
      baseTotal: null,
      stations: [],
      pattern: [],
      generated: [],
      series: [],
      edited: false,
    }
  }

  // 各时段时长（小时）；不足一个完整步长的末段取实际时长。
  function durations(totalHours, step) {
    const size = Number(step)
    const total = Number(totalHours)
    if (!(size > 0) || !(total > 0)) return []
    const count = Math.ceil(total / size - 1e-9)
    return Array.from({ length: count }, (unused, index) => Number(Math.min(size, total - index * size).toFixed(6)))
  }

  function clock(hours) {
    const minutes = Math.round(hours * 60)
    return String(Math.floor(minutes / 60)).padStart(2, '0') + ':' + pad(minutes % 60)
  }

  function timeAxis(list, startMs) {
    let start = 0
    return list.map((hours) => {
      const begin = start
      start = Number((start + hours).toFixed(6))
      return Number.isFinite(startMs) ? stamp(startMs + begin * 3600000) : clock(begin) + '—' + clock(start)
    })
  }

  function endAxis(list, startMs) {
    let start = 0
    return list.map((hours) => {
      start = Number((start + hours).toFixed(6))
      return stamp(startMs + start * 3600000)
    })
  }

  function valid(value) {
    return value !== null && value !== undefined && value !== '' && Number.isFinite(Number(value)) && Number(value) >= 0
  }

  /* ---------- 设计条件生成（候选幂变换，待模型平台核定） ---------- */

  function generate(total, pattern, list) {
    const target = Number(total)
    const coef = Number(pattern.coef)
    if (!valid(total)) throw Error('累计面雨量须为不小于 0 的数值')
    if (!Number.isFinite(coef) || coef <= 0) throw Error('雨强调整系数须大于 0')
    const amounts = pattern.amounts || []
    if (!list.length || amounts.length !== list.length) throw Error('雨型时间分布不完整，请建立时段并填写各时段分布')
    amounts.forEach((value, index) => {
      if (!valid(value)) throw Error('雨型时间分布第 ' + (index + 1) + ' 时段缺值或为负，0 与缺失须分开填写')
    })
    // q 为时段平均强度；不等时长的时段先除以时长，不能对时段雨量直接做幂变换。
    const intensity = amounts.map((amount, index) => Number(amount) / list[index])
    const peak = Math.max.apply(null, intensity)
    if (target > 0 && !(peak > 0)) throw Error('雨型时间分布全为零，无法生成；不能自动套用平均雨型')
    const shares = (k) => {
      const weights = intensity.map((q, index) => Math.pow(q / peak, k) * list[index])
      const sum = weights.reduce((a, b) => a + b, 0)
      return weights.map((weight) => weight / sum)
    }
    // 累计值舍入后作累计差分：ΣP = H 且各点非负，不因逐点舍入产生负雨量。
    // 两个累计端点分别由累计权重舍入得到、末点强制对齐总量，避免逐点累加的舍入漂移。
    const build = (weights) => {
      const prefix = [0]
      weights.forEach((weight) => prefix.push(prefix[prefix.length - 1] + weight))
      prefix[weights.length] = 1
      return weights.map((weight, index) => {
        const next = Math.round(target * prefix[index + 1] * 1e6) / 1e6
        const prev = Math.round(target * prefix[index] * 1e6) / 1e6
        return Math.max(0, Number((next - prev).toFixed(6)))
      })
    }
    if (!(peak > 0)) return { series: list.map(() => 0), original: list.map(() => 0), uniform: true }
    return { series: build(shares(coef)), original: build(shares(1)), uniform: intensity.every((q) => q === intensity[0]) }
  }

  /* ---------- 站点过程换算 ---------- */

  function weightTotal(stations) {
    return (stations || []).reduce((sum, station) => sum + Number(station.weight || 0), 0)
  }

  // 区域时段面雨量 = Σ（该站同时段雨量 × 本区域该站权重 ÷ 100）；按时间对齐，缺测不能按零处理。
  function convert(list, input, stations) {
    if (!stations.length) throw Error('缺少代表雨量站')
    if (Math.abs(weightTotal(stations) - 100) > 0.000001) throw Error('代表站权重合计应为 100%')
    const codes = new Set()
    stations.forEach((station) => {
      if (codes.has(station.code)) throw Error('代表站 ' + station.name + ' 重复')
      codes.add(station.code)
    })
    return list.map((unused, index) => {
      let areal = 0
      stations.forEach((station) => {
        const row = input.find((item) => item.code === station.code)
        const value = row ? row.series[index] : null
        if (!valid(value)) throw Error(station.name + '第 ' + (index + 1) + ' 时段缺测，不能按零处理')
        areal += Number(value) * Number(station.weight) / 100
      })
      return Number(areal.toFixed(6))
    })
  }

  /* ---------- 统计、汇总与就绪 ---------- */

  function stats(series, list) {
    const values = series || []
    let total = 0
    let peak = 0
    const intensity = values.map((value, index) => {
      const amount = Number(value) || 0
      total += amount
      const q = list[index] > 0 ? amount / list[index] : 0
      if (q > peak) peak = q
      return q
    })
    const peakIndexes = intensity.map((q, index) => (q === peak && peak > 0 ? index : -1)).filter((index) => index >= 0)
    // 峰值雨强带统计尺度：时段峰值不冒称其他时长的平均雨强。
    return { total: Number(total.toFixed(6)), intensity, peakIntensity: peak, peakIndexes, peakWindow: peakIndexes.length ? list[peakIndexes[0]] : 0 }
  }

  function summarize(regions, list, partitionSet) {
    const set = partitionSet || { rows: [], checkStatus: 'pending' }
    const base = { available: false, eventMeanTotal: null, method: 'AREA_WEIGHTED', quality: 'none', reason: '', usedIds: [], totalArea: null }
    if (!set.rows.length) return Object.assign(base, { reason: '未配置计算分区' })
    if (set.checkStatus !== 'passed') return Object.assign(base, { quality: set.checkStatus, reason: CHECK[set.checkStatus].label })
    const used = []
    const seen = new Set()
    for (const region of regions) {
      if (!region.partitionId) continue
      const partition = set.rows.find((row) => row.id === region.partitionId)
      if (!partition) continue
      if (seen.has(partition.id)) return Object.assign(base, { quality: 'duplicate', reason: partition.name + '被多个区域映射' })
      seen.add(partition.id)
      const area = Number(partition.area)
      if (!(area > 0)) return Object.assign(base, { quality: 'area', reason: partition.name + '缺少有效面积' })
      if (!(region.series && region.series.length)) return Object.assign(base, { quality: 'missing', reason: region.name + '缺少降雨过程' })
      used.push({ region, area })
    }
    if (!used.length) return Object.assign(base, { quality: 'none', reason: '各区域未映射到计算分区' })
    const totalArea = used.reduce((sum, item) => sum + item.area, 0)
    const mean = used.reduce((sum, item) => sum + item.area * stats(item.region.series, list).total, 0) / totalArea
    return { available: true, eventMeanTotal: Number(mean.toFixed(3)), method: 'AREA_WEIGHTED', quality: 'passed', reason: '', usedIds: used.map((item) => item.region.id), totalArea }
  }

  // 保存前统一重算各区域累计量、峰值与场次汇总，并给出校核缺项。
  function finalize(dataset) {
    const errors = []
    const list = dataset.durations || []
    if (!dataset.regions.length) errors.push('未选择区域')
    dataset.regions.forEach((region) => {
      if (!(region.series && region.series.length && list.length)) {
        errors.push(region.name + '缺少降雨过程')
        return
      }
      Object.assign(region, stats(region.series, list))
      if (dataset.inputPath === 'IMPORTED' || dataset.inputPath === 'PATTERN') return
      if (dataset.inputPath === 'DESIGN_CONDITIONS') {
        if (!valid(region.baseTotal)) errors.push(region.name + '缺少累计面雨量')
        else if (Math.abs(region.total - Number(region.baseTotal)) > 0.000001) errors.push(region.name + '过程累计量与目标累计面雨量不一致，偏差 ' + (region.total - Number(region.baseTotal)).toFixed(2) + ' mm')
      } else {
        if (!region.stations.length) errors.push(region.name + '缺少代表雨量站')
        else if (Math.abs(weightTotal(region.stations) - 100) > 0.000001) errors.push(region.name + '代表站权重合计不为 100%')
      }
    })
    // 汇总只取映射到计算分区的区域；未映射的区域仅作查看/应用对象，不重复计入。
    dataset.summary = summarize(dataset.regions, list, dataset.partitionSet)
    if (dataset.inputPath === 'DESIGN_CONDITIONS' && dataset.design && dataset.design.totalControlMode === 'EVENT') {
      const raw = dataset.design.targetEventTotal
      const target = Number(raw)
      if (!valid(raw)) errors.push('缺少场次总量')
      else if (dataset.summary.available && Math.abs(dataset.summary.eventMeanTotal - target) > 0.01) errors.push('区域分配后面积加权场次总量（' + dataset.summary.eventMeanTotal + ' mm）与输入场次总量不一致')
    }
    dataset.validationErrors = [...new Set(errors)]
    dataset.calculationState = errors.length ? 'invalid' : 'ready'
    return dataset
  }

  /* ---------- 历史暴雨：真实时段、质量校核与修订 ---------- */

  function parseTime(text) {
    return Date.parse(String(text || '').replace(' ', 'T'))
  }

  // 历史暴雨按发生起止时间建立时段；末点含结束时刻，与发起页采用副本的覆盖校验一致。
  function realAxis(start, end, step) {
    const from = parseTime(start), to = parseTime(end), size = Number(step) * 3600000
    if (!Number.isFinite(from) || !Number.isFinite(to) || !(to > from) || !(size > 0)) return null
    const count = (to - from) / size
    if (Math.abs(count - Math.round(count)) > 1e-6) return null
    const list = Array.from({ length: Math.round(count) }, () => Number(step))
    return { times: timeAxis(list, from), durations: list, count: Math.round(count) }
  }

  const ISSUE = {
    missing: { label: '缺测', color: 'orange' },
    negative: { label: '负值', color: 'red' },
    duplicate: { label: '重复记录', color: 'red' },
    reset: { label: '计数复位', color: 'orange' },
    misaligned: { label: '时间未对齐', color: 'red' },
  }

  // 质量校核只标记问题，不补 0、不自动归一化剩余站点权重；处理方式由人工决定并留痕。
  // sourceKind：interval 为时段雨量，counter 为累计计数（需按核定采集口径转换，原型不做自动转换）。
  function qualityCheck(input, axis, options) {
    const opt = options || {}
    const issues = []
    if (!input.length) return { issues, byCode: {}, passed: false }
    const times = axis.times
    input.forEach((station) => {
      const seen = new Set()
      let previous = null
      station.series.forEach((value, index) => {
        const time = station.times ? station.times[index] : times[index]
        const row = { code: station.code, name: station.name, index, time }
        if (time !== times[index]) issues.push(Object.assign({ kind: 'misaligned' }, row))
        if (seen.has(time)) issues.push(Object.assign({ kind: 'duplicate' }, row))
        seen.add(time)
        if (value === null || value === undefined || value === '') issues.push(Object.assign({ kind: 'missing' }, row))
        else if (!(Number(value) >= 0)) issues.push(Object.assign({ kind: 'negative' }, row))
        else if (opt.sourceKind === 'counter' && previous !== null && Number(value) < previous) issues.push(Object.assign({ kind: 'reset' }, row))
        else previous = value === null || value === undefined || value === '' ? previous : Number(value)
      })
    })
    const byCode = {}
    issues.forEach((issue) => { byCode[issue.code] = (byCode[issue.code] || 0) + 1 })
    return { issues, byCode, passed: issues.every((issue) => issue.kind === 'reset'), checkedAt: stamp(Date.now()) }
  }

  // 修订值与原始观测分开保存：original 为最初导入/查询的观测，不随修订改变；revisions 记录修订值、理由、人员和时间。
  function applyRevisions(originalInput, revisions) {
    const list = Array.isArray(revisions) ? revisions : []
    return originalInput.map((station) => {
      const rows = list.filter((r) => r.code === station.code)
      const original = station.original ? station.original.slice() : (station.series || []).slice()
      const series = original.map((value, index) => {
        const hit = rows.find((r) => r.index === index)
        return hit ? Number(hit.value) : value
      })
      return Object.assign({}, station, { original, series })
    })
  }

  function ruleSnapshot(regions) {
    return {
      takenAt: stamp(Date.now()),
      regions: regions.map((region) => ({ id: region.id, name: region.name, areaCoef: region.areaCoef, intensityCoef: region.intensityCoef, partitionId: region.partitionId, stations: (region.stations || []).map((s) => ({ code: s.code, name: s.name, weight: Number(s.weight) })) })),
      partitionSet: clone(loadPartitions()),
    }
  }

  function readiness(record) {
    const dataset = record && record.dataset
    if (!dataset || !Array.isArray(dataset.regions) || !dataset.regions.some((region) => region && Array.isArray(region.series) && region.series.length)) {
      return { state: 'missing', label: STATE.missing.label, color: STATE.missing.color, errors: ['缺少完整区域降雨过程'] }
    }
    const errors = Array.isArray(dataset.validationErrors) ? dataset.validationErrors : []
    if (dataset.calculationState === 'stale') return { state: 'stale', label: STATE.stale.label, color: STATE.stale.color, errors }
    if (errors.length || dataset.calculationState !== 'ready') return { state: 'invalid', label: STATE.invalid.label, color: STATE.invalid.color, errors: errors.length ? errors : ['数据集未通过校核'] }
    return { state: 'ready', label: STATE.ready.label, color: STATE.ready.color, errors: [] }
  }

  window.RainfallDataset = {
    ZONES, CHECK, STATE, PATH, ISSUE, PRESET_REGION_PARAMS,
    clone, stamp, regionName, valid, durations, timeAxis, endAxis, parseTime, realAxis, qualityCheck, applyRevisions,
    loadRegionParams, regionParam, saveRegionParams, loadPartitions, savePartitions, loadConfiguredRegions, markRegionConfigured,
    defaultRegionDefs, regionDef, generate, weightTotal, convert, stats, summarize, finalize, ruleSnapshot, readiness,
  }
})()
