/**
 * 水雨情监测与数据准备模块的本地存储。
 * 原型阶段统一在这里约定 key，页面只通过本模块读写，避免各页各存一套。
 */
(function () {
  const PREFIX = 'yy.monitoringPrep.v1.'
  const KEYS = {
    stations: PREFIX + 'stations',
    inflowSchemes: PREFIX + 'inflowSchemes',
    designStorms: PREFIX + 'designStorms',
    historicalStorms: PREFIX + 'historicalStorms',
    historicalFloods: PREFIX + 'historicalFloods',
    regionRainfall: PREFIX + 'regionRainfall',
    // 区域默认参数（面雨量系数、雨强调整系数、映射分区）与计算分区集合，由 RainfallDataset 读写。
    regionParams: PREFIX + 'regionParams',
    calcPartitions: PREFIX + 'calcPartitions',
    curves: PREFIX + 'engineeringCurves',
    emergencyObjects: PREFIX + 'emergencyObjects',
  }

  function clone(value) {
    return JSON.parse(JSON.stringify(value))
  }

  function read(key) {
    try {
      const raw = window.localStorage.getItem(key)
      return raw ? JSON.parse(raw) : null
    } catch (error) {
      // file:// 或禁用存储时退回页面内存数据。
      return null
    }
  }

  function write(key, value) {
    try {
      window.localStorage.setItem(key, JSON.stringify(value))
    } catch (error) {
      // 存储不可用时保留当前页面内的编辑结果。
    }
    return value
  }

  function load(key, fallback) {
    const saved = read(key)
    if (saved !== null && saved !== undefined) return saved
    return clone(typeof fallback === 'function' ? fallback() : fallback)
  }

  function clear(key) {
    try {
      window.localStorage.removeItem(key)
    } catch (error) {
      // 忽略不可用的存储环境。
    }
  }

  /**
   * 测站台账：已有本地数据优先，其次导入数据与内置示例。
   * 未人工编辑过的测站随导入版本更新；人工编辑过的测站保持本地内容。
   */
  function loadStations(seed) {
    const incoming = window.WaterAssetImport
    const incomingStations = incoming && Array.isArray(incoming.stations) ? incoming.stations : []
    const saved = read(KEYS.stations)
    const base = Array.isArray(saved)
      ? clone(saved)
      : (incomingStations.length ? [] : clone(seed || []))
    const records = base
    if (!incomingStations.length) return records.filter((record) => record.deleted !== true)

    incomingStations.forEach((item) => {
      const index = records.findIndex((record) => record.code === item.code)
      if (index < 0) {
        records.push(Object.assign({}, clone(item), { sourceImportRevision: incoming.revision }))
        return
      }
      const current = records[index]
      if (!current.localEdited && current.sourceImportRevision !== incoming.revision) {
        records[index] = Object.assign({}, current, clone(item), { sourceImportRevision: incoming.revision })
      }
    })
    return records.filter((record) => record.deleted !== true)
  }

  function saveStations(records) {
    return write(KEYS.stations, records)
  }

  function loadCurves(engineeringId, fallback) {
    const all = read(KEYS.curves)
    const key = String(engineeringId)
    if (all && Array.isArray(all[key])) return clone(all[key])
    return clone(fallback || [])
  }

  function saveCurves(engineeringId, curves) {
    const all = read(KEYS.curves) || {}
    all[String(engineeringId)] = clone(curves || [])
    return write(KEYS.curves, all)
  }

  window.MonitoringPrepStore = {
    KEYS,
    clone,
    load,
    save: write,
    clear,
    loadStations,
    saveStations,
    loadCurves,
    saveCurves,
  }
})()
