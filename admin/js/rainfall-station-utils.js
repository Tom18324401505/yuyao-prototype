/**
 * 区域雨量站折算工具。
 * 预置代表站为原型配置，正式站点与权重待业务依据水文报告核定；可在「参数预设 → 区域雨量站权重」中维护，保存后的配置优先于预置。
 */
(function () {
  // 预置代表站选站规则（站点与编码均取自水雨情台账，距离按台账经纬度计算，候选站限定在余姚市行政边界内）：
  // - 库区：台账中与水库同名的站为锚点，加距离最近的 3 个市内雨量站，各 25%；
  // - 余姚市：4 个库区锚点站，加平原 / 城区 6 个节点站，各 10%。
  // 权重为等权占位，不代表已核定的面雨量权重。
  const preset = (regionId, region, regionType, list) => list.map(([code, name, weight]) => ({ regionId, region, regionType, code, name, weight }))
  const PRESET_MAPPINGS = [
    ...preset('reservoir:1', '四明湖水库', '库区', [['70305900', '四明湖', 25], ['73300123', '下坞', 25], ['73300125', '横路', 25], ['73300124', '后俞', 25]]),
    ...preset('reservoir:2', '梁辉水库', '库区', [['70309080', '梁辉', 25], ['73300197', '苏家园村', 25], ['701021505', '渔场', 25], ['7030BG22', '黄明大溪', 25]]),
    ...preset('reservoir:4', '陆埠水库', '库区', [['70311300', '陆埠', 25], ['7032BG77', '项家', 25], ['7032BG90', '青龙山', 25], ['73300121', '孙郎埠', 25]]),
    ...preset('reservoir:x-sxk-reservoir', '双溪口水库', '库区', [['70311550', '双溪口', 25], ['70311590', '森林', 25], ['7032BG55', '章山新村（隐溪河）', 25], ['7032BG66', '陶家', 25]]),
    ...preset('admin:330281', '余姚市', '行政区划', [['70305900', '四明湖', 10], ['70309080', '梁辉', 10], ['70311300', '陆埠', 10], ['70311550', '双溪口', 10], ['70327800', '余姚', 10], ['70305000', '姚江大闸上', 10], ['70311600', '丈亭', 10], ['70309000', '牟山湖', 10], ['70701400', '临山上', 10], ['7032BG10', '大岚', 10]]),
  ]
  const DEFAULT_MAPPINGS = PRESET_MAPPINGS.concat([
    { region: '姚江干流', code: '7011BG04', name: '横泾', weight: 40 },
    { region: '姚江干流', code: '701021504', name: '和睦', weight: 30 },
    { region: '姚江干流', code: '701021505', name: '渔场', weight: 30 },
    { region: '牟山湖片区', code: '701021505', name: '渔场', weight: 100 },
  ])

  function clone(value) {
    return JSON.parse(JSON.stringify(value))
  }

  function round(value, digits) {
    const factor = Math.pow(10, digits === undefined ? 2 : digits)
    return Math.round(Number(value || 0) * factor) / factor
  }

  // 已保存的区域配置优先；预置（带 preset 标记）只补从未在参数预设中保存过代表站的区域，保存为空的区域不再补预置。
  // 是否保存过以显式记录为准，不用区域默认参数推断：调整系数或计算分区不应使代表站丢失。
  function loadMappings() {
    const store = window.MonitoringPrepStore
    if (!store) return clone(DEFAULT_MAPPINGS)
    const rows = store.load(store.KEYS.regionRainfall, null)
    const saved = Array.isArray(rows) ? rows : []
    const configuredIds = window.RainfallDataset ? window.RainfallDataset.loadConfiguredRegions() : []
    const configured = (row) => saved.some((item) => (row.regionId && item.regionId === row.regionId) || item.region === row.region) || configuredIds.indexOf(row.regionId) > -1
    return saved.concat(DEFAULT_MAPPINGS.filter((row) => !configured(row)).map((row) => Object.assign({}, row, { preset: true })))
  }

  function regions() {
    const list = []
    loadMappings().forEach((row) => {
      if (list.indexOf(row.region) === -1) list.push(row.region)
    })
    return list
  }

  function defaultsFor(region) {
    return loadMappings()
      .filter((row) => row.region === region)
      .map((row, index) => ({ code: row.code, name: row.name, weight: Number(row.weight || 0), _key: 'rs-' + index + '-' + Date.now() }))
  }

  function inferRegion(text) {
    const value = String(text || '')
    if (value.indexOf('四明湖') > -1) return '四明湖水库'
    if (value.indexOf('梁辉') > -1) return '梁辉水库'
    if (value.indexOf('牟山湖') > -1) return '牟山湖片区'
    if (value.indexOf('姚江') > -1 || value.indexOf('丈亭') > -1 || value.indexOf('蜀山') > -1) return '姚江干流'
    return regions()[0] || '四明湖水库'
  }

  function designTimes(count, step) {
    const size = Number(step || 1)
    return Array.from({ length: count }, (unused, index) => {
      const start = index * size
      const end = start + size
      return String(start).padStart(2, '0') + ':00–' + String(end).padStart(2, '0') + ':00'
    })
  }

  /**
   * 由面雨量过程生成各雨量站过程，保证按系数加权后还原面雨量。
   * 仅用于没有多站过程的存量示例，正式数据应通过多站 CSV 导入。
   */
  function buildStations(region, arealValues, times) {
    const stations = defaultsFor(region)
    if (!stations.length) return []
    const values = arealValues || []
    const labels = times && times.length === values.length ? times : designTimes(values.length, 1)
    const factors = [0.92, 1.06, 1.0, 0.97, 1.03, 0.95]
    const norm = stations.reduce((total, station, index) => total + (Number(station.weight || 0) / 100) * factors[index % factors.length], 0) || 1
    stations.forEach((station, index) => {
      const factor = factors[index % factors.length]
      station.series = values.map((value, rowIndex) => ({
        time: labels[rowIndex],
        rainfall: round(Number(value || 0) * factor / norm, 2),
      }))
    })
    return stations
  }

  function ensureStations(record, baseValues, times) {
    if (Array.isArray(record.stations) && record.stations.length) {
      return record.stations.map((station, index) => ({
        code: station.code,
        name: station.name,
        weight: Number(station.weight || 0),
        series: (station.series || []).map((row) => ({ time: row.time, rainfall: Number(row.rainfall || 0) })),
        _key: station._key || 'rs-' + index + '-' + Date.now(),
      }))
    }
    const region = record.region || inferRegion(record.name)
    record.region = region
    const stations = buildStations(region, baseValues, times)
    record.times = times
    return stations
  }

  function parseCsv(text, stations) {
    const rows = String(text || '').split(/\r?\n/).map((line) => line.trim()).filter(Boolean)
    if (rows.length < 2) return null
    const header = rows[0].split(/[,，\t]/).map((cell) => cell.trim())
    const columns = header.slice(1).map((label, index) => {
      const matched = (stations || []).find((station) => station.code === label || station.name === label || label.indexOf(station.code) > -1 || label.indexOf(station.name) > -1)
      return matched ? { index: index + 1, code: matched.code } : null
    })
    if (!columns.some(Boolean)) return null
    const times = []
    const seriesMap = {}
    ;(stations || []).forEach((station) => { seriesMap[station.code] = [] })
    rows.slice(1).forEach((line) => {
      const cells = line.split(/[,，\t]/).map((cell) => cell.trim())
      if (!cells.length) return
      const time = cells[0]
      if (!time) return
      times.push(time)
      columns.forEach((column) => {
        if (!column) return
        const value = Number(cells[column.index])
        seriesMap[column.code].push(isNaN(value) ? 0 : value)
      })
    })
    if (!times.length) return null
    const next = (stations || []).map((station) => ({
      code: station.code,
      name: station.name,
      weight: Number(station.weight || 0),
      series: times.map((time, index) => ({ time: time, rainfall: round(seriesMap[station.code] && seriesMap[station.code][index] !== undefined ? seriesMap[station.code][index] : 0, 2) })),
      _key: station._key || 'rs-' + Date.now(),
    }))
    return { times: times, stations: next }
  }

  function computeRows(stations) {
    const list = stations || []
    const count = list.reduce((max, station) => Math.max(max, (station.series || []).length), 0)
    if (!count) return []
    const times = []
    for (let index = 0; index < count; index += 1) {
      const time = list.reduce((found, station) => found || (station.series && station.series[index] && station.series[index].time), '')
      times.push(time || String(index + 1))
    }
    return times.map((time, rowIndex) => {
      const values = {}
      let areal = 0
      list.forEach((station) => {
        const row = station.series && station.series[rowIndex]
        const rainfall = row ? Number(row.rainfall || 0) : 0
        values[station.code] = round(rainfall, 2)
        areal += rainfall * Number(station.weight || 0) / 100
      })
      return { time: time, areal: round(areal, 2), values: values }
    })
  }

  function totalRow(stations, rows) {
    const row = { time: '合计', areal: 0, values: {}, isTotal: true }
    ;(stations || []).forEach((station) => {
      const total = (rows || []).reduce((sum, item) => sum + Number(item.values[station.code] || 0), 0)
      row.values[station.code] = round(total, 2)
      row.areal += total * Number(station.weight || 0) / 100
    })
    row.areal = round(row.areal, 2)
    return row
  }

  function csvTemplate(stations) {
    const list = stations || []
    const header = ['时间'].concat(list.map((station) => station.code || station.name))
    const first = ['2026-01-01 00:00'].concat(list.map(() => '0.0'))
    const second = ['2026-01-01 01:00'].concat(list.map(() => '0.0'))
    return [header.join(','), first.join(','), second.join(',')].join('\n') + '\n'
  }

  function weightsTotal(stations) {
    return round((stations || []).reduce((total, station) => total + Number(station.weight || 0), 0), 2)
  }

  // 水库预报参与库区，与发起页参与水库一致。
  const RESERVOIR_ZONES = ['四明湖水库', '梁辉水库', '陆埠水库', '双溪口水库']

  // 与发起页采用时的区域匹配规则相同：去掉「水库 / 库区 / 以上」后按名称对应。
  function regionName(name) {
    return String(name || '').replace(/水库|库区|以上/g, '').trim()
  }

  function validNumber(value) {
    return value !== null && value !== undefined && value !== '' && Number.isFinite(Number(value)) && Number(value) >= 0
  }

  /**
   * 区域面雨量行：余姚市 + 各库区，与水库发起页「余姚市累计面雨量 / 各库区雨量」入参同构。
   * total 本区域累计面雨量(mm)，areaCoef 面雨量系数，intensityCoef 雨强系数。
   * 发起页采用资料时直接读取 record.regions，字段名不可改。
   */
  function regionRows(source) {
    const list = Array.isArray(source) ? source : []
    const pick = (name) => list.find((item) => item && regionName(item.name || item.region || item.zone) === regionName(name))
    const build = (name) => {
      const row = pick(name)
      return {
        name: name,
        total: row && row.total !== undefined && row.total !== null ? row.total : null,
        areaCoef: row && row.areaCoef !== undefined && row.areaCoef !== null ? Number(row.areaCoef) : 1,
        intensityCoef: row && row.intensityCoef !== undefined && row.intensityCoef !== null ? Number(row.intensityCoef) : 1,
      }
    }
    return [build('余姚市')].concat(RESERVOIR_ZONES.map(build))
  }

  // 换算后面雨量＝本区域面雨量×面雨量系数，保留三位；雨强系数不叠乘累计雨量。
  function convertedTotal(row) {
    return validNumber(row && row.total) && validNumber(row && row.areaCoef) ? Math.round(Number(row.total) * Number(row.areaCoef) * 1000) / 1000 : null
  }

  function roundTotal(values) {
    return Math.round((values || []).reduce((total, value) => total + Number(value || 0), 0) * 1000) / 1000
  }

  // 适用区域即面雨量过程所属区域，其区域面雨量行恒为过程合计。
  function syncApplicableRegion(regions, region, values) {
    const key = regionName(region)
    const total = roundTotal(values)
    if (key && values && values.length) regions.forEach((row) => { if (regionName(row.name) === key) row.total = total })
  }

  window.RainfallStationUtils = {
    DEFAULT_MAPPINGS,
    clone,
    round,
    loadMappings,
    regions,
    defaultsFor,
    inferRegion,
    designTimes,
    buildStations,
    ensureStations,
    parseCsv,
    computeRows,
    totalRow,
    csvTemplate,
    weightsTotal,
    RESERVOIR_ZONES,
    regionName,
    regionRows,
    convertedTotal,
    roundTotal,
    syncApplicableRegion,
    validNumber,
  }
})()
