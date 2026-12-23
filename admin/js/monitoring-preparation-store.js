/**
 * 水雨情监测与数据准备模块的本地存储。
 * 原型阶段统一在这里约定 key，页面只通过本模块读写，避免各页各存一套。
 */
(function () {
  const PREFIX = 'yy.monitoringPrep.v1.'
  const KEYS = {
    stations: PREFIX + 'stations',
    inflowSchemes: PREFIX + 'inflowSchemes.v2',
    outflowSchemes: PREFIX + 'outflowSchemes.v1',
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

  const TOWN_COORDS = [
    { name: '阳明街道', lat: 30.048, lng: 121.152 },
    { name: '梨洲街道', lat: 30.008, lng: 121.162 },
    { name: '凤山街道', lat: 30.056, lng: 121.182 },
    { name: '兰江街道', lat: 30.025, lng: 121.132 },
    { name: '朗霞街道', lat: 30.092, lng: 121.094 },
    { name: '低塘街道', lat: 30.128, lng: 121.148 },
    { name: '梁弄镇',   lat: 29.946, lng: 121.052 },
    { name: '大岚镇',   lat: 29.835, lng: 121.095 },
    { name: '四明山镇', lat: 29.776, lng: 121.062 },
    { name: '鹿亭乡',   lat: 29.855, lng: 121.185 },
    { name: '大隐镇',   lat: 29.930, lng: 121.333 },
    { name: '陆埠镇',   lat: 29.963, lng: 121.236 },
    { name: '丈亭镇',   lat: 30.011, lng: 121.284 },
    { name: '河姆渡镇', lat: 29.979, lng: 121.330 },
    { name: '三七市镇', lat: 30.042, lng: 121.338 },
    { name: '马渚镇',   lat: 30.064, lng: 121.045 },
    { name: '牟山镇',   lat: 30.070, lng: 121.019 },
    { name: '泗门镇',   lat: 30.175, lng: 121.036 },
    { name: '小曹娥镇', lat: 30.224, lng: 121.022 },
    { name: '临山镇',   lat: 30.172, lng: 120.955 },
    { name: '黄家埠镇', lat: 30.128, lng: 120.916 },
  ]

  function inferRiverZone(lat, lng) {
    if (lat < 29.93 && lng < 121.17) return '四明山区'
    if (lat < 29.99 && lng >= 121.14 && lng < 121.36) return '南部山区'
    if (lat >= 30.11) return '姚西北区'
    if (lng < 121.10) return '西上河区'
    if (lng >= 121.25) return '下姚江'
    return '上姚江'
  }

  function inferNearestTown(lat, lng) {
    let best = TOWN_COORDS[0].name
    let bestDist = Infinity
    for (let i = 0; i < TOWN_COORDS.length; i += 1) {
      const t = TOWN_COORDS[i]
      const d = (lat - t.lat) * (lat - t.lat) + (lng - t.lng) * (lng - t.lng)
      if (d < bestDist) {
        bestDist = d
        best = t.name
      }
    }
    return best
  }

  function hydrateStationSpatial(record) {
    if (!record) return record
    const lat = Number(record.lat)
    const lng = Number(record.lng)
    if (Number.isFinite(lat) && Number.isFinite(lng) && lat >= 29.6 && lat <= 30.4 && lng >= 120.8 && lng <= 121.8) {
      if (!String(record.basin || '').trim()) record.basin = inferRiverZone(lat, lng)
      if (!String(record.town || '').trim()) record.town = inferNearestTown(lat, lng)
    }
    return record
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
    if (!incomingStations.length) {
      return records.filter((record) => record.deleted !== true).map(hydrateStationSpatial)
    }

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
    return records.filter((record) => record.deleted !== true).map(hydrateStationSpatial)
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
