/**
 * 水雨情统一模拟数据模块（桌面端 / 大屏可共用的唯一取数入口）。
 *
 * 口径与边界：
 * - 区域与代表雨量站来自「参数预设 → 区域雨量站权重」（RainfallStationUtils.loadMappings），
 *   保存后的配置优先，未保存区域沿用预置代表站；本模块不修改配置，只负责读取与计算。
 * - 降雨、水位、流量均由站点编码与日期确定性生成：同一站同一时刻，任何模块取到的值都一致，
 *   便于日 / 月 / 年、列表 / 图表 / 导出互相核对。
 * - 未来日期返回 null，界面显示「—」，不补 0；区域面雨量按已选站权重归一。
 * - 全部为原型示意值，不代表正式观测或模型成果。正式环境接入水雨情实时库时，
 *   只需替换本文件的 rain / level / flow 取数实现，调用方无需改动。
 */
;(function () {
  const TODAY = '2026-11-28'
  const TYPE_ORDER = ['行政区划', '河区', '库区']
  // 月度降水系数：夏季高、冬季低，仅影响降雨出现的概率与量级。
  const SEASON = [0.42, 0.62, 1.05, 1.38, 1.75, 2.1, 1.92, 1.78, 1.55, 1, 0.66, 0.48]

  /* ---------- 时间与数值工具 ---------- */

  function pad2(n) {
    return n < 10 ? '0' + n : String(n)
  }

  function round1(value) {
    return Math.round(Number(value || 0) * 10) / 10
  }

  function round2(value) {
    return Math.round(Number(value || 0) * 100) / 100
  }

  function dayKey(date) {
    return date.getFullYear() + '-' + pad2(date.getMonth() + 1) + '-' + pad2(date.getDate())
  }

  function parseDay(text) {
    const parts = String(text || '').split('-')
    return new Date(Number(parts[0]), Number(parts[1]) - 1, Number(parts[2]))
  }

  function shiftDay(text, days) {
    const date = parseDay(text)
    date.setDate(date.getDate() + days)
    return dayKey(date)
  }

  function daysInMonth(year, month) {
    return new Date(year, month, 0).getDate()
  }

  function dateText(year, month, day) {
    return year + '-' + pad2(month) + '-' + pad2(day)
  }

  function isFuture(text) {
    return text > TODAY
  }

  function cnDay(text) {
    const parts = text.split('-')
    return Number(parts[0]) + '年' + Number(parts[1]) + '月' + Number(parts[2]) + '日'
  }

  function cnMonth(text) {
    const parts = text.split('-')
    return Number(parts[0]) + '年' + Number(parts[1]) + '月'
  }

  function hourRange(start, span) {
    return start + '-' + (start + span) + '时'
  }

  /* ---------- 确定性随机源 ---------- */

  function hash32(text) {
    let h = 2166136261
    const source = String(text)
    for (let i = 0; i < source.length; i++) {
      h ^= source.charCodeAt(i)
      h = Math.imul(h, 16777619)
    }
    return h >>> 0
  }

  function random01(seed, salt) {
    let h = (seed ^ hash32(salt)) >>> 0
    h = Math.imul(h ^ (h >>> 15), 2246822507) >>> 0
    h = Math.imul(h ^ (h >>> 13), 3266489909) >>> 0
    return ((h ^ (h >>> 16)) >>> 0) / 4294967296
  }

  const dailyCache = new Map()
  const hourlyCache = new Map()
  const dayStatsCache = new Map()
  const monthStatsCache = new Map()
  const yearStatsCache = new Map()

  /* ---------- 降雨时序 ---------- */

  // 单站日雨量（mm）。非降雨日返回 0；未来日期由调用方先判断。
  function dailyRain(code, date) {
    const key = code + '|' + date
    if (dailyCache.has(key)) return dailyCache.get(key)
    const seed = hash32(code)
    const month = Number(date.slice(5, 7))
    const season = SEASON[month - 1] || 1
    const wetChance = 0.13 + 0.15 * season / 2.1
    let value = 0
    if (random01(seed, 'wet:' + date) < wetChance) {
      const base = 0.6 + Math.pow(random01(seed, 'amount:' + date), 2.3) * 42
      const scale = 0.72 + (seed % 97) / 180
      value = Math.min(96, round1(base * season * scale))
    }
    dailyCache.set(key, value)
    return value
  }

  // 小时雨量拆成等分时段：前缀舍入后做差分，各段非负且合计等于原小时雨量。
  function splitAmount(total, parts) {
    const count = Math.max(1, Math.round(parts))
    const whole = round1(total)
    const prefix = [0]
    for (let index = 1; index <= count; index += 1) {
      prefix.push(index === count ? whole : round1((whole * index) / count))
    }
    const values = []
    for (let index = 0; index < count; index += 1) {
      values.push(Math.max(0, round1(prefix[index + 1] - prefix[index])))
    }
    const drift = round1(whole - round1(values.reduce((sum, value) => sum + value, 0)))
    if (drift) values[count - 1] = Math.max(0, round1(values[count - 1] + drift))
    return values
  }

  function dayKeyFromMs(ms) {
    const date = new Date(ms)
    return date.getFullYear() + '-' + pad2(date.getMonth() + 1) + '-' + pad2(date.getDate())
  }

  // 窗口雨量：整点小时直接取小时值，不足一小时按分钟守恒拆分后求和；任一落点晚于 TODAY 则为缺测。
  function rainfallInWindow(code, startMs, endMs) {
    if (!(endMs > startMs)) return null
    const hourMs = 3600000
    const start = new Date(startMs)
    const alignedHour = start.getMinutes() === 0 && start.getSeconds() === 0 && start.getMilliseconds() === 0
    if (alignedHour && (endMs - startMs) % hourMs === 0) {
      let total = 0
      for (let cursor = startMs; cursor < endMs - 0.5; cursor += hourMs) {
        const date = dayKeyFromMs(cursor)
        if (isFuture(date)) return null
        total += hourlyRain(code, date)[new Date(cursor).getHours()]
      }
      return round1(total)
    }
    const hourStart = new Date(start.getFullYear(), start.getMonth(), start.getDate(), start.getHours(), 0, 0, 0).getTime()
    const slot = endMs - startMs
    if (endMs <= hourStart + hourMs && slot > 0 && hourMs % slot === 0 && (startMs - hourStart) % slot === 0) {
      const date = dayKeyFromMs(startMs)
      if (isFuture(date)) return null
      const parts = splitAmount(hourlyRain(code, date)[start.getHours()], hourMs / slot)
      return parts[(startMs - hourStart) / slot]
    }
    let cursor = startMs
    let total = 0
    while (cursor < endMs - 0.5) {
      const date = dayKeyFromMs(cursor)
      if (isFuture(date)) return null
      const current = new Date(cursor)
      const bucketStart = new Date(current.getFullYear(), current.getMonth(), current.getDate(), current.getHours(), 0, 0, 0).getTime()
      const sliceEnd = Math.min(endMs, bucketStart + hourMs)
      const minutes = splitAmount(hourlyRain(code, date)[current.getHours()], 60)
      const from = Math.round((Math.max(startMs, bucketStart) - bucketStart) / 60000)
      const to = Math.round((sliceEnd - bucketStart) / 60000)
      for (let index = from; index < to; index += 1) total += minutes[index] || 0
      cursor = sliceEnd
    }
    return round1(total)
  }

  // 按时段起点标签与时长（小时）取单站雨量。标签格式与 RainfallDataset.realAxis 一致：YYYY-MM-DD HH:mm。
  function intervalSeries(code, times, durations) {
    const labels = times || []
    const spans = durations || []
    return labels.map((label, index) => {
      const start = Date.parse(String(label || '').replace(' ', 'T'))
      const hours = Number(spans[index])
      if (!Number.isFinite(start) || !(hours > 0)) return null
      return rainfallInWindow(code, start, start + hours * 3600000)
    })
  }

  // 单站 24 小时雨量，合计等于当日日雨量；降雨集中在双峰时段，舍入差补到峰值小时。
  function hourlyRain(code, date) {
    const key = code + '|' + date
    if (hourlyCache.has(key)) return hourlyCache.get(key)
    const total = dailyRain(code, date)
    let values
    if (!total) {
      values = new Array(24).fill(0)
    } else {
      const seed = hash32(code + '#' + date)
      const peak = 5 + Math.floor(random01(seed, 'peak') * 14)
      const second = (peak + 5 + Math.floor(random01(seed, 'second') * 6)) % 24
      const weights = []
      let sum = 0
      for (let hour = 0; hour < 24; hour++) {
        const main = Math.exp(-Math.pow(hour - peak, 2) / 9)
        const sub = Math.exp(-Math.pow(hour - second, 2) / 6) * 0.55
        const noise = 0.12 + random01(seed, 'hour:' + hour) * 0.35
        const weight = main + sub + noise
        weights.push(weight)
        sum += weight
      }
      const prefix = [0]
      let acc = 0
      weights.forEach((weight) => {
        acc += weight / sum
        prefix.push(acc)
      })
      prefix[24] = 1
      values = weights.map(function (unused, index) {
        const next = round1(total * prefix[index + 1])
        const prev = round1(total * prefix[index])
        return Math.max(0, round1(next - prev))
      })
      const actual = round1(values.reduce(function (sumValue, value) { return sumValue + value }, 0))
      const diff = round1(total - actual)
      if (diff) values[peak] = round1(values[peak] + diff)
    }
    hourlyCache.set(key, values)
    return values
  }

  function monthTotal(code, year, month) {
    let total = 0
    const size = daysInMonth(year, month)
    for (let day = 1; day <= size; day++) {
      const date = dateText(year, month, day)
      if (isFuture(date)) continue
      total += dailyRain(code, date)
    }
    return round1(total)
  }

  function yearTotal(code, year) {
    let total = 0
    for (let month = 1; month <= 12; month++) {
      const size = daysInMonth(year, month)
      for (let day = 1; day <= size; day++) {
        const date = dateText(year, month, day)
        if (isFuture(date)) continue
        total += dailyRain(code, date)
      }
    }
    return round1(total)
  }

  // 滑动窗口最大值，用于最大 1 小时 / 最大 3 小时雨量；start 为窗口起始小时，-1 表示无效。
  function maxWindow(values, span) {
    let best = null
    let start = -1
    for (let index = 0; index + span <= values.length; index++) {
      let sum = 0
      let valid = true
      for (let step = 0; step < span; step++) {
        const value = values[index + step]
        if (value === null || value === undefined) {
          valid = false
          break
        }
        sum += Number(value)
      }
      if (!valid) continue
      if (best === null || sum > best) {
        best = sum
        start = index
      }
    }
    return { value: best === null ? null : round1(best), start: start }
  }

  /* ---------- 站点统计（日 / 月 / 年） ---------- */

  function stationDay(code, date) {
    const key = code + '|' + date
    if (dayStatsCache.has(key)) return dayStatsCache.get(key)
    const future = isFuture(date)
    const hourly = future ? new Array(24).fill(null) : hourlyRain(code, date)
    const total = future ? null : round1(hourly.reduce(function (sum, value) { return sum + value }, 0))
    const max1 = future ? null : maxWindow(hourly, 1)
    const max3 = future ? null : maxWindow(hourly, 3)
    const result = {
      hourly: hourly,
      total: total,
      yesterday: dailyRain(code, shiftDay(date, -1)),
      max1: max1 ? max1.value : null,
      max1Start: max1 ? max1.start : -1,
      max3: max3 ? max3.value : null,
      max3Start: max3 ? max3.start : -1,
    }
    dayStatsCache.set(key, result)
    return result
  }

  function stationMonth(code, year, month) {
    const key = code + '|' + year + '-' + pad2(month)
    if (monthStatsCache.has(key)) return monthStatsCache.get(key)
    const size = daysInMonth(year, month)
    const daily = []
    let total = 0
    let rainDays = 0
    let max = 0
    let maxDate = ''
    for (let day = 1; day <= size; day++) {
      const date = dateText(year, month, day)
      if (isFuture(date)) {
        daily.push(null)
        continue
      }
      const value = dailyRain(code, date)
      daily.push(value)
      total += value
      if (value > 0) rainDays += 1
      if (value > max) {
        max = value
        maxDate = date
      }
    }
    const result = {
      daily: daily,
      total: round1(total),
      rainDays: rainDays,
      max: round1(max),
      maxDate: maxDate,
    }
    monthStatsCache.set(key, result)
    return result
  }

  function stationYear(code, year) {
    const key = code + '|' + year
    if (yearStatsCache.has(key)) return yearStatsCache.get(key)
    const monthly = new Array(12).fill(0)
    const active = new Array(12).fill(false)
    let total = 0
    let rainDays = 0
    let max = 0
    let maxDate = ''
    for (let month = 1; month <= 12; month++) {
      const size = daysInMonth(year, month)
      for (let day = 1; day <= size; day++) {
        const date = dateText(year, month, day)
        if (isFuture(date)) continue
        active[month - 1] = true
        const value = dailyRain(code, date)
        monthly[month - 1] += value
        total += value
        if (value > 0) rainDays += 1
        if (value > max) {
          max = value
          maxDate = date
        }
      }
    }
    const result = {
      monthly: monthly.map(function (value, index) { return active[index] ? round1(value) : null }),
      total: round1(total),
      rainDays: rainDays,
      max: round1(max),
      maxDate: maxDate,
    }
    yearStatsCache.set(key, result)
    return result
  }

  /* ---------- 水位 / 流量时序（示意，供后续水情模块调用） ---------- */

  // 站点基准水位 1.60—3.49 m，基准流量 6.0—44.0 m³/s，按站点编码固定。
  function baseLevel(code) {
    return 1.6 + (hash32(code) % 190) / 100
  }

  function baseFlow(code) {
    return 6 + (hash32('flow:' + code) % 380) / 10
  }

  // 24 个整点水位（m，两位小数）；当日降雨抬升水位，未来日期返回 null。
  function levelSeries(code, date) {
    if (isFuture(date)) return null
    const rise = Math.min(0.6, dailyRain(code, date) * 0.02)
    const base = baseLevel(code) + rise
    const seed = hash32(code + '|lv|' + date)
    const phase = random01(seed, 'phase') * Math.PI * 2
    return Array.from({ length: 24 }, function (unused, hour) {
      const wave = Math.sin(((hour - 4) / 24) * Math.PI * 2 + phase) * 0.06
      const noise = (random01(seed, 'lv:' + hour) - 0.5) * 0.04
      return round2(base + wave + noise)
    })
  }

  // 24 个整点流量（m³/s，一位小数）；小时降雨越大流量越高，未来日期返回 null。
  function flowSeries(code, date) {
    if (isFuture(date)) return null
    const hourly = hourlyRain(code, date)
    const base = baseFlow(code)
    const seed = hash32(code + '|fl|' + date)
    const phase = random01(seed, 'phase') * Math.PI * 2
    return hourly.map(function (rain, hour) {
      const surge = base * Math.min(0.9, rain * 0.06)
      const wave = Math.sin(((hour - 6) / 24) * Math.PI * 2 + phase) * base * 0.03
      return round1(base + surge + wave)
    })
  }

  /* ---------- 区域与代表站（来自参数预设） ---------- */

  function inferRegionType(row) {
    if (row.regionType) return row.regionType
    if (String(row.regionId || '').indexOf('admin:') === 0) return '行政区划'
    if (String(row.regionId || '').indexOf('reservoir:') === 0) return '库区'
    if (row.region === '余姚市') return '行政区划'
    if (/水库$/.test(String(row.region || ''))) return '库区'
    return '河区'
  }

  // 站点元数据：每次读取参数预设的最新保存结果，便于参数预设页保存后即时生效。
  function stations() {
    const rows = window.RainfallStationUtils ? window.RainfallStationUtils.loadMappings() : []
    return rows.filter(function (row) {
      return row && row.region && row.code
    }).map(function (row) {
      return {
        code: row.code,
        name: row.name || row.code,
        region: row.region,
        regionType: inferRegionType(row),
        regionId: row.regionId || '',
        weight: Number(row.weight || 0),
      }
    })
  }

  // 按「行政区划 / 河区 / 库区」分组的区域与代表站，供测站树等界面直接使用。
  function regionGroups() {
    const groups = []
    const groupMap = {}
    stations().forEach(function (row) {
      const key = row.regionId || row.regionType + ':' + row.region
      let group = groupMap[key]
      if (!group) {
        group = { key: key, name: row.region, type: row.regionType, stations: [] }
        groupMap[key] = group
        groups.push(group)
      }
      if (group.stations.some(function (station) { return station.code === row.code })) return
      group.stations.push({
        key: key + '::' + row.code,
        code: row.code,
        name: row.name,
        weight: row.weight,
      })
    })
    return TYPE_ORDER.map(function (type) {
      return { type: type, regions: groups.filter(function (group) { return group.type === type }) }
    }).filter(function (group) { return group.regions.length })
  }

  // 区域面雨量：Σ（站值 × 权重）÷ 已选站权重合计，部分选站时自动归一；任一值为 null 则整体 null。
  function areal(selected, getter) {
    let sum = 0
    let weightSum = 0
    for (let index = 0; index < selected.length; index++) {
      const station = selected[index]
      const value = getter(station)
      if (value === null || value === undefined) return null
      sum += Number(value) * Number(station.weight || 0)
      weightSum += Number(station.weight || 0)
    }
    if (!(weightSum > 0)) return null
    return round1(sum / weightSum)
  }

  /* ---------- 水雨情站点台账（站点管理模块）与近一年序列 ---------- */

  // 站点台账：沿用「水雨情监测管理」保存的站点，未保存时用其内置示例，站点清单不在此重复维护。
  function siteRecords() {
    const seed = window.MonitoringBindingsSeed || []
    const store = window.MonitoringPrepStore
    return store ? store.loadStations(seed) : seed.slice()
  }

  function findSite(code) {
    return siteRecords().find(function (site) { return site.code === code }) || null
  }

  // 站点测项：已启用设备优先（adopted !== 'no'），按雨量 / 水位 / 流量 / 流速排序。
  function sitePoints(site) {
    const devices = (site && site.devices) || []
    const adopted = devices.filter(function (device) { return device.adopted !== 'no' })
    const source = site && site.localEdited ? adopted : (adopted.length ? adopted : devices)
    return ['rain', 'level', 'flow', 'velocity'].filter(function (type) {
      return source.some(function (device) { return device.type === type })
    })
  }

  function siteStations() {
    return siteRecords().map(function (site) {
      return {
        code: site.code,
        name: site.name,
        category: site.category || 'unknown',
        categories: Array.isArray(site.categories) ? site.categories.slice() : null,
        basin: site.basin || '',
        town: site.town || '',
        status: site.status || 'unknown',
        warning: Number(site.warning) > 0 ? Number(site.warning) : null,
        guarantee: Number(site.guarantee) > 0 ? Number(site.guarantee) : null,
        points: sitePoints(site),
      }
    })
  }

  function dayOfYear(date) {
    return Math.floor((parseDay(date) - new Date(Number(date.slice(0, 4)), 0, 1)) / 86400000) + 1
  }

  // 近 7 日降雨的指数加权（0—1），作为水位与流量的产流响应，保证跨日连续。
  function runoffIndex(code, date) {
    let sum = 0
    let weight = 0
    for (let step = 0; step < 7; step++) {
      const decay = Math.exp(-step / 2.5)
      sum += dailyRain(code, shiftDay(date, -step)) * decay
      weight += decay
    }
    return Math.min(1, sum / (weight * 28))
  }

  // 水位以警戒水位为参照，叠加季节波动与降雨响应；汛期强降雨可接近或超过警戒。
  function siteLevel(code, date, site) {
    const warning = site && Number(site.warning) > 0 ? Number(site.warning) : 3.5
    const season = Math.sin(((dayOfYear(date) - 100) / 365.25) * Math.PI * 2) * 0.16
    const jitter = (random01(hash32(code + '|level|' + date), 'j') - 0.5) * 0.05
    return round2(warning - 0.55 + season + runoffIndex(code, date) * 0.62 + jitter)
  }

  function siteFlow(code, date) {
    const season = 0.75 + 0.25 * Math.sin(((dayOfYear(date) - 100) / 365.25) * Math.PI * 2)
    return round1(baseFlow(code) * season * (1 + 0.9 * runoffIndex(code, date)))
  }

  // 流速按流量与断面宽度估算，控制在 0.15—2.5 m/s。
  function siteVelocity(code, date) {
    const width = 6 + (hash32('w:' + code) % 8)
    return round2(Math.min(2.5, Math.max(0.15, siteFlow(code, date) / (width * 1.6))))
  }

  // 单站单日单测项；未来日期返回 null。site 可由上层传入，避免批量取数时重复读台账。
  function siteDaily(code, type, date, site) {
    if (isFuture(date)) return null
    if (type === 'rain') return dailyRain(code, date)
    const target = site || findSite(code)
    if (type === 'level') return siteLevel(code, date, target)
    if (type === 'flow') return siteFlow(code, date)
    if (type === 'velocity') return siteVelocity(code, date)
    return null
  }

  // 单站单日 24 个整点值：雨量按小时分配，其余在日值上叠加日内波动。
  function siteHourly(code, type, date) {
    if (isFuture(date)) return null
    if (type === 'rain') return hourlyRain(code, date)
    const daily = siteDaily(code, type, date)
    if (daily === null) return null
    const seed = hash32(code + '|hourly|' + type + '|' + date)
    const phase = random01(seed, 'phase') * Math.PI * 2
    return Array.from({ length: 24 }, function (unused, hour) {
      const wave = Math.sin((hour / 24) * Math.PI * 2 + phase)
      if (type === 'level') return round2(daily + wave * 0.03)
      return round1(Math.max(0, daily * (1 + wave * 0.06)))
    })
  }

  // 按日期区间逐日取数，默认近一年（含今天）。
  function siteRange(code, type, options) {
    const settings = options || {}
    const from = settings.from || shiftDay(TODAY, -364)
    const to = settings.to || TODAY
    const site = findSite(code)
    const rows = []
    let cursor = from
    while (cursor <= to) {
      rows.push({ date: cursor, value: siteDaily(code, type, cursor, site) })
      cursor = shiftDay(cursor, 1)
    }
    return rows
  }

  function siteLastYear(code, type) {
    return siteRange(code, type, { from: shiftDay(TODAY, -364), to: TODAY })
  }

  // 单站单测项年度序列：逐日值 + 简单统计，未来日期为 null 且不参与统计。
  function siteYear(code, type, year) {
    const site = findSite(code)
    const days = []
    let sum = 0
    let count = 0
    let max = -Infinity
    let min = Infinity
    let maxDate = ''
    let minDate = ''
    for (let month = 1; month <= 12; month++) {
      const size = daysInMonth(year, month)
      for (let day = 1; day <= size; day++) {
        const date = dateText(year, month, day)
        if (isFuture(date)) {
          days.push({ date: date, value: null })
          continue
        }
        const value = siteDaily(code, type, date, site)
        days.push({ date: date, value: value })
        sum += value
        count += 1
        if (value > max) {
          max = value
          maxDate = date
        }
        if (value < min) {
          min = value
          minDate = date
        }
      }
    }
    return {
      days: days,
      count: count,
      sum: round1(sum),
      avg: count ? round1(sum / count) : null,
      max: count ? round1(max) : null,
      maxDate: maxDate,
      min: count ? round1(min) : null,
      minDate: minDate,
    }
  }

  /* ---------- 站点业务类型与区间序列 ---------- */

  const SITE_TYPE_META = {
    reservoir: { label: '水库站' },
    'gate-pump': { label: '闸泵站' },
    tide: { label: '潮位' },
    'flow-station': { label: '流量站' },
    'river-level': { label: '河道水位站' },
    rain: { label: '雨量站' },
    unknown: { label: '待核实' },
  }

  // 台账未维护类别时，按潮位站编码清单识别（宁波沿海潮位站，见站点类型确认图）。
  const TIDE_CODES = ['70300800', '70301000', '70301200', '70301400', '73300155', '73300159', '73300160', '73300161']

  // 导入台账的 category 多为 unknown，按已维护类别、站点名称与测项推断业务类型。
  function siteType(site) {
    if (!site) return 'unknown'
    const category = site.category || 'unknown'
    if (category === 'mountain-rain') return 'rain'
    if (category !== 'unknown' && SITE_TYPE_META[category]) return category
    if (TIDE_CODES.indexOf(String(site.code || '')) !== -1) return 'tide'
    const name = String(site.name || '')
    const points = site.points && site.points.length ? site.points : sitePoints(site)
    if (name.indexOf('水库') !== -1) return 'reservoir'
    if (/闸|泵|堰/.test(name)) return 'gate-pump'
    if (name.indexOf('潮') !== -1) return 'tide'
    if (points.indexOf('flow') !== -1) return 'flow-station'
    if (points.indexOf('level') !== -1) return 'river-level'
    if (points.indexOf('rain') !== -1) return 'rain'
    return 'unknown'
  }

  // 一个站点可归属多个类别：优先使用已维护多选类别，否则按台账分类、站名与启用测项自动推导（含雨量站同步）。
  function siteTypes(site) {
    if (!site) return []
    if (Array.isArray(site.categories)) {
      const explicit = []
      site.categories.forEach(function (item) {
        const key = item === 'mountain-rain' ? 'rain' : item
        if (key && key !== 'unknown' && SITE_TYPE_META[key] && explicit.indexOf(key) === -1) explicit.push(key)
      })
      return explicit
    }
    const list = []
    function pushType(key) {
      if (key && key !== 'unknown' && SITE_TYPE_META[key] && list.indexOf(key) === -1) list.push(key)
    }
    const rawCat = site.category || 'unknown'
    if (rawCat === 'mountain-rain') pushType('rain')
    else if (rawCat !== 'unknown' && SITE_TYPE_META[rawCat]) pushType(rawCat)
    if (TIDE_CODES.indexOf(String(site.code || '')) !== -1) pushType('tide')
    const name = String(site.name || '')
    if (name.indexOf('水库') !== -1) pushType('reservoir')
    if (/闸|泵|堰/.test(name)) {
      pushType('gate-pump')
      pushType('river-level')
    }
    if (name.indexOf('潮') !== -1) pushType('tide')
    const points = site.points && site.points.length ? site.points : sitePoints(site)
    if (points.indexOf('rain') !== -1) pushType('rain')
    if (points.indexOf('flow') !== -1) pushType('flow-station')
    if (points.indexOf('level') !== -1 && list.indexOf('reservoir') === -1 && list.indexOf('tide') === -1 && list.indexOf('gate-pump') === -1) {
      pushType('river-level')
    }
    if (list.indexOf('gate-pump') !== -1) pushType('river-level')
    return list
  }

  function timeAt(date, hour) {
    const parts = date.split('-')
    return new Date(Number(parts[0]), Number(parts[1]) - 1, Number(parts[2]), hour || 0, 0, 0, 0).getTime()
  }

  // 单站单测项区间序列：stepMinutes 为 15 / 30 / 60 时走逐小时插值，1440 时走逐日。
  function siteSeries(code, type, from, to, stepMinutes) {
    const startDate = from || shiftDay(TODAY, -364)
    const endDate = to || TODAY
    const step = Number(stepMinutes) || 60
    const site = findSite(code)
    const rows = []
    let cursor = startDate
    while (cursor && cursor <= endDate) {
      if (step >= 1440) {
        rows.push({ ts: timeAt(cursor, 0), value: siteDaily(code, type, cursor, site) })
      } else {
        const hourly = siteHourly(code, type, cursor)
        if (hourly) {
          if (step >= 60) {
            for (let hour = 0; hour < 24; hour++) {
              rows.push({ ts: timeAt(cursor, hour), value: hourly[hour] })
            }
          } else {
            const per = Math.max(1, Math.round(60 / step))
            for (let hour = 0; hour < 24; hour++) {
              const current = hourly[hour]
              const next = hour + 1 < 24 ? hourly[hour + 1] : current
              for (let index = 0; index < per; index++) {
                const value = type === 'rain'
                  ? round1(current / per)
                  : round2(current + (next - current) * (index / per))
                rows.push({ ts: timeAt(cursor, hour) + index * step * 60000, value: value })
              }
            }
          }
        }
      }
      cursor = shiftDay(cursor, 1)
    }
    return rows
  }

  window.HydrologyDataset = {
    TODAY: TODAY,
    TYPE_ORDER: TYPE_ORDER,
    utils: {
      pad2: pad2,
      round1: round1,
      round2: round2,
      dayKey: dayKey,
      parseDay: parseDay,
      shiftDay: shiftDay,
      daysInMonth: daysInMonth,
      dateText: dateText,
      isFuture: isFuture,
      cnDay: cnDay,
      cnMonth: cnMonth,
      hourRange: hourRange,
    },
    rain: {
      daily: dailyRain,
      hourly: hourlyRain,
      monthTotal: monthTotal,
      yearTotal: yearTotal,
      maxWindow: maxWindow,
      intervalSeries: intervalSeries,
    },
    stats: {
      day: stationDay,
      month: stationMonth,
      year: stationYear,
    },
    level: { series: levelSeries },
    flow: { series: flowSeries },
    areal: areal,
    stations: stations,
    regionGroups: regionGroups,
    inferRegionType: inferRegionType,
    sites: {
      stations: siteStations,
      points: sitePoints,
      daily: siteDaily,
      hourly: siteHourly,
      range: siteRange,
      lastYear: siteLastYear,
      year: siteYear,
      series: siteSeries,
      typeOf: siteType,
      typesOf: siteTypes,
      typeMeta: SITE_TYPE_META,
    },
  }
})()
