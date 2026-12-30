/**
 * 实时态势 · 全域实时风险监测与运行态势分析数据引擎
 * - 全量对接 EngineeringArchive（5水库/13水闸/8重点+220全域泵站/堤防）、SpatialArchive（13重要断面）、
 *   WaterAssetImport（水雨情测站/泵站）、EmergencyObjectStore（10类113处应急资源）、Forecast2MapShared
 * - 实测过程线统一采用实线展示；页面禁止显示高程基准名与纵剖面桩号
 */
;(function (global) {
  const M = global.Forecast2MapShared || {}
  const GEO = M.GEO || { reservoirs: {}, rivers: {}, gates: {}, pumps: {}, tides: {}, videos: [], leveeLines: {} }
  const round = (v, d = 2) => (v === null || v === undefined || !Number.isFinite(Number(v)) ? 0 : Number(Number(v).toFixed(d)))
  const pad2 = (n) => String(n).padStart(2, '0')

  function fmtDateTime(d) {
    return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())} ${pad2(d.getHours())}:${pad2(d.getMinutes())}:${pad2(d.getSeconds())}`
  }

  function fmtHour(d) {
    return `${pad2(d.getMonth() + 1)}-${pad2(d.getDate())} ${pad2(d.getHours())}:00`
  }

  function hashNum(str) {
    let h = 2166136261
    const s = String(str || '')
    for (let i = 0; i < s.length; i += 1) {
      h ^= s.charCodeAt(i)
      h = Math.imul(h, 16777619)
    }
    return Math.abs(h >>> 0)
  }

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

  function validYuyaoCoord(lat, lng, fallback) {
    const la = Number(lat)
    const ln = Number(lng)
    if (Number.isFinite(la) && Number.isFinite(ln) && la >= 29.6 && la <= 30.38 && ln >= 120.84 && ln <= 121.78) {
      return [round(la, 6), round(ln, 6)]
    }
    return fallback || [30.032, 121.185]
  }

  function getArchiveList(type) {
    const api = global.EngineeringArchive
    if (!api) return []
    const list = typeof api.loadActive === 'function'
      ? api.loadActive()
      : (typeof api.load === 'function' ? api.load() : [])
    return list.filter((x) => x && x.type === type)
  }

  function hasArchiveStoreType(type) {
    const api = global.EngineeringArchive
    return Boolean(api && typeof api.load === 'function' && api.load().some((x) => x && x.type === type))
  }

  const POINT_ORDER = ['rain', 'level', 'flow', 'velocity']
  const POINT_META = {
    rain: { label: '雨量', color: 'purple', unit: 'mm' },
    level: { label: '水位', color: 'arcoblue', unit: 'm' },
    flow: { label: '流量', color: 'cyan', unit: 'm³/s' },
    velocity: { label: '流速', color: 'green', unit: 'm/s' },
  }
  const CATEGORY_META = {
    unknown: { label: '其他', color: 'gray' },
    'river-level': { label: '河道水位站', color: 'arcoblue' },
    rain: { label: '雨量站', color: 'purple' },
    'flow-station': { label: '流量站', color: 'gold' },
    tide: { label: '潮位', color: 'orange' },
    reservoir: { label: '水库站', color: 'cyan' },
    'gate-pump': { label: '闸泵站', color: 'green' },
  }
  const VIDEO_CAMERAS = [
    { id: 'CAM-YY-01', name: '姚江干流上游（左岸）', position: '左岸', online: true },
    { id: 'CAM-YY-02', name: '姚江干流上游（右岸）', position: '右岸', online: true },
    { id: 'CAM-YY-03', name: '开丰桥断面（上游）', position: '上游', online: true },
    { id: 'CAM-YY-04', name: '开丰桥断面（下游）', position: '下游', online: false },
    { id: 'CAM-YY-05', name: '姚江大闸（闸上）', position: '闸上', online: true },
    { id: 'CAM-YY-06', name: '姚江大闸（闸下）', position: '闸下', online: true },
  ]

  function getLiveStations() {
    const store = global.MonitoringPrepStore
    if (store && typeof store.loadStations === 'function') {
      const list = store.loadStations([])
      if (Array.isArray(list) && list.length) return list.filter((s) => s && s.deleted !== true)
    }
    return (global.WaterAssetImport && Array.isArray(global.WaterAssetImport.stations))
      ? global.WaterAssetImport.stations
      : []
  }

  function getImportedStations() {
    return getLiveStations()
  }

  function enabledPointTypesOf(station) {
    if (!station || !Array.isArray(station.devices)) return []
    const adopted = station.devices.filter((d) => d && d.adopted !== 'no')
    const source = (station.localEdited || adopted.length || !station.devices.length) ? adopted : station.devices
    return POINT_ORDER.filter((type) => source.some((d) => d.type === type))
  }

  function categoriesOfStation(station, pointTypesOverride) {
    if (!station && !Array.isArray(pointTypesOverride)) return []
    if (station && Array.isArray(station.categories)) {
      const explicit = []
      station.categories.forEach((item) => {
        const key = item === 'mountain-rain' ? 'rain' : item
        if (key && key !== 'unknown' && CATEGORY_META[key] && explicit.indexOf(key) === -1) explicit.push(key)
      })
      if (station.localEdited || explicit.length) return explicit
    }
    const ds = global.HydrologyDataset
    const base = (station && ds && ds.sites && typeof ds.sites.typesOf === 'function')
      ? ds.sites.typesOf(station)
      : (station && station.category && station.category !== 'unknown' ? [station.category] : [])
    const list = []
    base.forEach((k) => {
      if (k && k !== 'unknown' && CATEGORY_META[k] && list.indexOf(k) === -1) list.push(k)
    })
    const pts = Array.isArray(pointTypesOverride) ? pointTypesOverride : (station ? enabledPointTypesOf(station) : [])
    if (pts.indexOf('rain') !== -1 && list.indexOf('rain') === -1) list.push('rain')
    if (pts.indexOf('flow') !== -1 && list.indexOf('flow-station') === -1) list.push('flow-station')
    if (pts.indexOf('level') !== -1 && list.indexOf('river-level') === -1 && list.indexOf('reservoir') === -1 && list.indexOf('tide') === -1) {
      list.push('river-level')
    }
    return list
  }

  function resolveVideos(videoIds, stationCode, stationName, videoSynced) {
    const baseIds = Array.isArray(videoIds) ? videoIds.map(String).filter(Boolean) : []
    if (global.VideoStore && typeof global.VideoStore.resolveByIds === 'function') {
      let mergedIds = baseIds
      if (stationCode && typeof global.VideoStore.idsForObject === 'function') {
        const vsIds = global.VideoStore.idsForObject('station', stationCode, stationName)
        mergedIds = videoSynced ? vsIds : Array.from(new Set(baseIds.concat(vsIds)))
      }
      return global.VideoStore.resolveByIds(mergedIds, true)
    }
    if (!baseIds.length) return []
    return baseIds
      .map((id) => VIDEO_CAMERAS.find((v) => v.id === id))
      .filter(Boolean)
      .map((v) => ({ ...v }))
  }

  function sectionMetaByKey(sectionKey) {
    if (!sectionKey) return null
    const raw = (global.SpatialArchive && global.SpatialArchive.data && global.SpatialArchive.data.sections) || []
    return raw.find((s) => s && s.status !== 'disabled' && (s.key === sectionKey || s.code === sectionKey)) || null
  }

  function matchImportedStation(codeOrName, stationList) {
    const list = Array.isArray(stationList) ? stationList : getLiveStations()
    if (!list.length || !codeOrName) return null
    const q = String(codeOrName).trim()
    const byCode = list.find((s) => String(s.code || '') === q)
    if (byCode) return byCode
    const exact = list.find((s) => s.name === q)
    if (exact) return exact
    const bare = q.replace(/水库|水闸|大闸|节制闸|枢纽闸|泵站|闸|站$/g, '')
    const partial = list.filter((s) => s.name && (s.name === bare || s.name.indexOf(bare) === 0))
    partial.sort((a, b) => String(a.name).length - String(b.name).length)
    return partial[0] || null
  }

  function findActiveControlPlan(archiveIdOrName, nowDate) {
    const api = global.EngineeringArchive
    if (!api) return null
    if (typeof api.resolveWaterPlan === 'function') {
      const dtText = `${nowDate.getFullYear()}-${pad2(nowDate.getMonth() + 1)}-${pad2(nowDate.getDate())} ${pad2(nowDate.getHours())}:${pad2(nowDate.getMinutes())}`
      const hit = api.resolveWaterPlan(archiveIdOrName, dtText)
      if (hit && Number.isFinite(Number(hit.controlLevel != null ? hit.controlLevel : hit.level))) {
        return {
          ...hit,
          controlLevel: Number(hit.controlLevel != null ? hit.controlLevel : hit.level),
          year: hit.year,
          condition: hit.condition || hit.name || '分期控运',
        }
      }
    }
    if (typeof api.loadControlPlans === 'function') {
      const plans = (api.loadControlPlans() || []).filter((p) => p.reservoirName === archiveIdOrName && Array.isArray(p.periods) && p.periods.length)
      if (!plans.length) return null
      plans.sort((a, b) => Number(b.year || 0) - Number(a.year || 0))
      const latest = plans[0]
      const mmdd = `${pad2(nowDate.getMonth() + 1)}-${pad2(nowDate.getDate())}`
      const hit = latest.periods.find((p) => p.startDate && p.endDate && mmdd >= p.startDate && mmdd <= p.endDate)
        || latest.periods.find((p) => /主汛|梅汛|台汛/.test(p.condition || ''))
        || latest.periods[0]
      return hit ? { ...hit, year: latest.year, planName: latest.name || '' } : null
    }
    return null
  }

  function buildStationLiveIndex(stationByCode, rivers, flows, tides, allRains) {
    const riverByCode = {}
    ;(rivers || []).forEach((r) => { if (r && r.code) riverByCode[String(r.code)] = r })
    const flowByCode = {}
    ;(flows || []).forEach((f) => { if (f && f.code) flowByCode[String(f.code)] = f })
    const tideByCode = {}
    ;(tides || []).forEach((t) => { if (t && t.code) tideByCode[String(t.code)] = t })
    const rainByCode = {}
    ;(allRains || []).forEach((rn) => { if (rn && rn.code) rainByCode[String(rn.code)] = rn })

    // 水库主测站及重点闸泵附属测站实时基准值（按测站编码索引，切换绑定测站时数值随测站联动）
    const STATION_LEVEL_SEED = {
      '70305900': 15.62, // 四明湖
      '70309080': 41.18, // 梁辉
      '70311300': 46.42, // 陆埠
      '70311550': 59.75, // 双溪口
      '7010BG03': 2.18,  // 陶家路闸上
      '7010BG04': 1.56,  // 陶家路闸下
      '7010BG01': 1.88,  // 临海浦闸上
      '7010BG02': 1.48,  // 临海浦闸下
      '7010BG05': 2.02,  // 后海舍闸上
      '7010BG06': 1.58,  // 后海舍闸下
      '7030BG11': 2.14,  // 侯青江闸上
      '7030BG12': 1.98,  // 慈江 / 侯青江闸下
      '7030BB01': 1.96,  // 慈江大闸控制站
      '7030BG09': 2.24,  // 斗门闸上
      '7030BG01': 2.05,  // 上虞枢纽上
      '7030BG02': 2.36,  // 通明闸上
      '70301200': 2.42,  // 宁波（三江口潮位）
    }
    const STATION_FLOW_SEED = {
      '73300105': 68,  // 四明湖出库
      '7030BG43': 35,  // 梁辉出库
      '73300104': 32,  // 陆埠出库
      '7030BG05': 24,  // 双溪口出库
      '7030BG30': 148, // 蜀山闸下过闸流量
    }

    const levelOf = (code) => {
      const c = String(code || '').trim()
      if (!c) return null
      const rec = stationByCode && stationByCode[c]
      const isResRec = rec && (categoriesOfStation(rec).indexOf('reservoir') !== -1 || /水库/.test(rec.name || ''))
      if (isResRec && STATION_LEVEL_SEED[c] != null) return Number(STATION_LEVEL_SEED[c])
      if (!isResRec && riverByCode[c] && riverByCode[c].level != null) return Number(riverByCode[c].level)
      if (tideByCode[c] && tideByCode[c].tideLevel != null) return Number(tideByCode[c].tideLevel)
      if (flowByCode[c] && flowByCode[c].level != null) return Number(flowByCode[c].level)
      if (STATION_LEVEL_SEED[c] != null) return Number(STATION_LEVEL_SEED[c])
      if (rec) {
        const pts = enabledPointTypesOf(rec)
        if (pts.indexOf('level') !== -1 || categoriesOfStation(rec, pts).indexOf('tide') !== -1) {
          const h = hashNum(c || rec.name)
          const isRes = categoriesOfStation(rec, pts).indexOf('reservoir') !== -1 || /水库/.test(rec.name || '')
          const base = Number(rec.warning) > 0
            ? (Number(rec.warning) - (isRes ? 0.55 : 0.35))
            : (isRes ? 35.8 : 1.92)
          return round(base + ((h % 45) / 100), 2)
        }
      }
      return null
    }

    const flowOf = (code) => {
      const c = String(code || '').trim()
      if (!c) return null
      if (flowByCode[c] && flowByCode[c].flow != null) return Number(flowByCode[c].flow)
      if (STATION_FLOW_SEED[c] != null) return Number(STATION_FLOW_SEED[c])
      const rec = stationByCode && stationByCode[c]
      if (rec) {
        const pts = enabledPointTypesOf(rec)
        if (pts.indexOf('flow') !== -1) {
          const h = hashNum(c || rec.name)
          return round(18 + (h % 96), 1)
        }
      }
      return null
    }

    const rain24hOf = (code) => {
      const c = String(code || '').trim()
      if (!c) return null
      if (rainByCode[c] && rainByCode[c].rain24h != null) return Number(rainByCode[c].rain24h)
      const rec = stationByCode && stationByCode[c]
      if (rec) {
        const pts = enabledPointTypesOf(rec)
        if (pts.indexOf('rain') !== -1) {
          const h = hashNum(c || rec.name)
          return round(36 + (h % 68), 1)
        }
      }
      return null
    }

    const max1hOf = (code) => {
      const c = String(code || '').trim()
      if (!c) return null
      if (rainByCode[c] && rainByCode[c].max1h != null) return Number(rainByCode[c].max1h)
      const r24 = rain24hOf(c)
      return r24 != null ? round(r24 * 0.22, 1) : null
    }

    // 库区 24h 面雨量：严格取自「预报计算参数 → 区域权重（库区）」加权计算
    const basinRainOf = (archiveId, resName) => {
      if (!global.RainfallStationUtils || typeof global.RainfallStationUtils.loadMappings !== 'function') return null
      const all = global.RainfallStationUtils.loadMappings() || []
      const nm = String(resName || '')
      const shortNm = nm.replace(/水库$/, '')
      const rows = all.filter((row) => (
        row && row.regionType === '库区' && (
          row.region === nm
          || row.regionId === `reservoir:${archiveId}`
          || (shortNm && row.region && row.region.indexOf(shortNm) !== -1)
        )
      ))
      if (!rows.length) return null
      let wSum = 0
      let r24Sum = 0
      let max1hVal = 0
      rows.forEach((row) => {
        const w = Number(row.weight || 0)
        const r24 = rain24hOf(row.code)
        if (w > 0 && r24 != null) {
          wSum += w
          r24Sum += w * r24
          const m1 = max1hOf(row.code)
          if (m1 != null && m1 > max1hVal) max1hVal = m1
        }
      })
      if (!(wSum > 0)) return null
      return {
        areaRain: round(r24Sum / wSum, 1),
        maxRain1h: round(max1hVal || (r24Sum / wSum) * 0.22, 1),
        stationCount: rows.length,
      }
    }

    return {
      stationByCode,
      riverByCode,
      flowByCode,
      tideByCode,
      rainByCode,
      levelOf,
      flowOf,
      rain24hOf,
      max1hOf,
      basinRainOf,
    }
  }

  // 1. 全量在册水库（实时水位/出库/入库取自工程档案固定角色绑定测站，库区面雨量取自预报计算参数区域权重）
  function buildReservoirs(nowTs, stationByCode, liveCtx) {
    const arcApi = global.EngineeringArchive
    const stMap = stationByCode || {}
    const archives = getArchiveList('reservoir')
    const nowDate = new Date(nowTs || Date.now())
    const liveMap = {
      '四明湖水库': { key: 'smh', liveLevel: 15.62, delta24h: +0.34, areaRain24h: 64.8, maxRain1h: 16.4, inflow: 118, outflow: 68, baseCap: 7210, dCapPerM: 1280, rateCur: 0.042, coord: (GEO.reservoirs && GEO.reservoirs.smh) || [29.951, 121.048] },
      '梁辉水库':   { key: 'lh',  liveLevel: 41.18, delta24h: +0.26, areaRain24h: 72.4, maxRain1h: 19.2, inflow: 54,  outflow: 35, baseCap: 1931, dCapPerM: 360,  rateCur: 0.035, coord: (GEO.reservoirs && GEO.reservoirs.lh)  || [29.9869, 121.1569] },
      '车厩水库':   { key: 'cj',  liveLevel: 35.85, delta24h: +0.24, areaRain24h: 62.0, maxRain1h: 15.6, inflow: 34,  outflow: 20, baseCap: 1520, dCapPerM: 210,  rateCur: 0.032, coord: (GEO.reservoirs && GEO.reservoirs.cj)  || [29.9525, 121.2789] },
      '陆埠水库':   { key: 'lb',  liveLevel: 46.42, delta24h: +0.41, areaRain24h: 58.6, maxRain1h: 14.8, inflow: 48,  outflow: 32, baseCap: 457,  dCapPerM: 115,  rateCur: 0.056, coord: (GEO.reservoirs && GEO.reservoirs.lb)  || [29.961, 121.236] },
      '双溪口水库': { key: 'sxk', liveLevel: 59.75, delta24h: +0.22, areaRain24h: 51.2, maxRain1h: 12.6, inflow: 42,  outflow: 24, baseCap: 1564, dCapPerM: 210,  rateCur: 0.028, coord: (GEO.reservoirs && GEO.reservoirs.sxk) || [29.93015, 121.33352] },
    }
    const defaults = [
      { id: '1', code: 'SK-YY-001', name: '四明湖水库', grade: 'Ⅱ等', scale: '大(2)型', damType: '粘土斜墙坝', floodLimitLevel: 15.28, normalPoolLevel: 16.28, floodControlHighLevel: 17.28, designFloodLevel: 17.88, checkFloodLevel: 18.42, deadWaterLevel: 11.50, deadCapacity: 1200, totalCapacity: 11500, maxDischarge: 520, downstreamSafeDischarge: 80, minEcoDischarge: 2.5, levelChangeRateLimit: 0.30, catchmentArea: 103.1, runoffCoefficient: 0.56, dailySupplyCapacity: 15, river: '梁弄溪', manageUnit: '余姚市四明湖水库管理站' },
      { id: '2', code: 'SK-YY-002', name: '梁辉水库', grade: 'Ⅲ等', scale: '中型', damType: '混凝土面板堆石坝', floodLimitLevel: 41.50, normalPoolLevel: 45.20, floodControlHighLevel: 46.68, designFloodLevel: 47.08, checkFloodLevel: 48.05, deadWaterLevel: 36.20, deadCapacity: 400, totalCapacity: 4200, maxDischarge: 210, downstreamSafeDischarge: 100, minEcoDischarge: 1.5, levelChangeRateLimit: 1.00, catchmentArea: 35.6, runoffCoefficient: 0.60, dailySupplyCapacity: 12, river: '梁辉溪', manageUnit: '余姚市梁辉水库管理站' },
      { id: '3', code: 'SK-YY-003', name: '车厩水库', grade: 'Ⅲ等', scale: '中型', damType: '粘土心墙土石坝', floodLimitLevel: 36.40, normalPoolLevel: 38.20, floodControlHighLevel: 40.60, designFloodLevel: 41.20, checkFloodLevel: 42.10, deadWaterLevel: 30.80, deadCapacity: 300, totalCapacity: 2800, maxDischarge: 185, downstreamSafeDischarge: 90, minEcoDischarge: 1.0, levelChangeRateLimit: 0.50, catchmentArea: 26.8, runoffCoefficient: 0.58, dailySupplyCapacity: 6, river: '车厩溪', manageUnit: '余姚市车厩水库管理站' },
      { id: '4', code: 'SK-YY-004', name: '陆埠水库', grade: 'Ⅲ等', scale: '中型', damType: '粘土心墙砂壳坝', floodLimitLevel: 46.19, normalPoolLevel: 47.20, floodControlHighLevel: 48.19, designFloodLevel: 48.59, checkFloodLevel: 49.10, deadWaterLevel: 42.30, deadCapacity: 60, totalCapacity: 800, maxDischarge: 120, downstreamSafeDischarge: 100, minEcoDischarge: 0.8, levelChangeRateLimit: 0.08, catchmentArea: 21.4, runoffCoefficient: 0.60, dailySupplyCapacity: 4, river: '陆埠溪', manageUnit: '余姚市陆埠镇水利站' },
      { id: '13', code: 'SK-YY-013', name: '双溪口水库', grade: 'Ⅲ等', scale: '中型', damType: '混凝土重力坝', floodLimitLevel: 60.10, normalPoolLevel: 63.00, floodControlHighLevel: 67.20, designFloodLevel: 67.60, checkFloodLevel: 68.35, deadWaterLevel: 54.60, deadCapacity: 320, totalCapacity: 3200, maxDischarge: 240, downstreamSafeDischarge: 167, minEcoDischarge: 1.2, levelChangeRateLimit: 1.00, catchmentArea: 40.2, runoffCoefficient: 0.62, dailySupplyCapacity: 9, river: '隐溪河', manageUnit: '余姚市双溪口水库管理站' },
    ]
    const sourceList = hasArchiveStoreType('reservoir') ? archives : (archives.length ? archives : defaults)
    const camNames = ['坝顶全景', '溢洪道', '上游库区', '下游河道', '启闭机房', '水位尺']

    return sourceList.map((hit, idx) => {
      const def = defaults.find((d) => d.name === hit.name) || {}
      const live = liveMap[hit.name] || {
        key: `res-${hit.id || idx}`,
        liveLevel: Number(hit.floodLimitLevel || 30) - 0.35,
        delta24h: +0.18,
        areaRain24h: 48.5,
        maxRain1h: 12.0,
        inflow: 28,
        outflow: 16,
        baseCap: Math.round(Number(hit.totalCapacity || 1200) * 0.55),
        dCapPerM: Math.max(8, Math.round(Number(hit.totalCapacity || 1200) * 0.08)),
        rateCur: 0.03,
        coord: null,
      }
      const archiveId = String(hit.id || def.id || '')
      const boundRaw = (arcApi && typeof arcApi.monitorBindingsOf === 'function') ? arcApi.monitorBindingsOf(archiveId) : []
      const primaryBind = (arcApi && typeof arcApi.primaryStationBindingOf === 'function') ? arcApi.primaryStationBindingOf(archiveId) : (boundRaw[0] || null)
      const primaryStationRec = (primaryBind && stMap[String(primaryBind.code)]) || matchImportedStation(hit.name)
      const primaryStationCode = primaryStationRec ? String(primaryStationRec.code) : (primaryBind ? String(primaryBind.code) : '')
      const primaryStationName = primaryStationRec ? String(primaryStationRec.name) : hit.name.replace(/水库$/, '')
      const primaryPointTypes = primaryStationRec ? enabledPointTypesOf(primaryStationRec) : ['rain', 'level']
      const primaryCategories = primaryStationRec ? categoriesOfStation(primaryStationRec) : ['reservoir']
      const primaryDevicesRaw = (primaryStationRec && Array.isArray(primaryStationRec.devices))
        ? primaryStationRec.devices.map((d) => ({ ...d, sourceStation: primaryStationName, sourceCode: primaryStationCode }))
        : []
      const outflowBind = (arcApi && typeof arcApi.stationBindingByRole === 'function')
        ? arcApi.stationBindingByRole(archiveId, 'reservoir-outflow')
        : boundRaw.find((b) => b.role === 'reservoir-outflow' && String(b.code) !== primaryStationCode)
      const inflowBind = (arcApi && typeof arcApi.stationBindingByRole === 'function')
        ? arcApi.stationBindingByRole(archiveId, 'reservoir-inflow')
        : boundRaw.find((b) => b.role === 'reservoir-inflow')
      const outflowRec = outflowBind ? stMap[String(outflowBind.code)] : null
      const primaryDevices = primaryDevicesRaw.slice()
      if (outflowRec && Array.isArray(outflowRec.devices) && outflowRec.devices.some((d) => d.type === 'flow')) {
        outflowRec.devices.filter((d) => d.type === 'flow').forEach((d) => {
          primaryDevices.push({ ...d, sourceStation: outflowRec.name, sourceCode: outflowRec.code })
        })
      }
      const boundStations = boundRaw.map((b) => {
        const rec = stMap[String(b.code)] || null
        return {
          code: String(b.code),
          name: rec ? rec.name : String(b.code),
          role: b.role || 'reference',
          roleLabel: (arcApi && typeof arcApi.monitorRoleLabel === 'function') ? arcApi.monitorRoleLabel(b.role) : (b.role || '参考测站'),
          isPrimary: !!b.isPrimary || String(b.code) === primaryStationCode,
          note: b.note || '',
          pointTypes: rec ? enabledPointTypesOf(rec) : [],
          categories: rec ? categoriesOfStation(rec) : [],
        }
      })
      const stHit = primaryStationRec || matchImportedStation(hit.name)
      const coord = live.coord || validYuyaoCoord(hit.latitude || (stHit && stHit.lat), hit.longitude || (stHit && stHit.lng), [29.95 + idx * 0.015, 121.12 + idx * 0.04])
      const zvCurve = arcApi && typeof arcApi.capacityCurve === 'function' ? arcApi.capacityCurve(hit.name) : null
      const floodLimit = Number(hit.floodLimitLevel || def.floodLimitLevel || 35)
      const normalPool = Number(hit.normalPoolLevel || def.normalPoolLevel || floodLimit + 1.5)
      const floodHigh = Number(hit.floodControlHighLevel || def.floodControlHighLevel || floodLimit + 3.0)
      const designLevel = Number(hit.designFloodLevel || def.designFloodLevel || floodHigh + 0.5)
      const checkLevel = Number(hit.checkFloodLevel || def.checkFloodLevel || designLevel + 0.8)
      const deadLevel = Number(hit.deadWaterLevel || def.deadWaterLevel || floodLimit - 5.0)
      const deadCap = Number(hit.deadCapacity || def.deadCapacity || 200)
      const totalCap = Number(hit.totalCapacity || def.totalCapacity || 2000)
      const areaKm2 = Number(hit.controlledCatchmentArea || hit.catchmentArea || def.catchmentArea || 25)
      const runoff = Number(hit.runoffCoefficient || def.runoffCoefficient || 0.58)
      const damType = hit.damType || def.damType || '土石坝'
      const grade = hit.grade || def.grade || 'Ⅲ等'
      const scale = hit.scale || def.scale || '中型'
      const maxDischarge = Number(hit.maxDischarge || def.maxDischarge || 160)
      const safeDischarge = Number(hit.downstreamSafeDischarge || def.downstreamSafeDischarge || 90)
      const minEcoDischarge = (hit.minEcoDischarge != null && hit.minEcoDischarge !== '' && Number.isFinite(Number(hit.minEcoDischarge)))
        ? Number(hit.minEcoDischarge)
        : (def.minEcoDischarge != null ? def.minEcoDischarge : 1.5)
      const rateLimit = Number(hit.levelChangeRateLimit || def.levelChangeRateLimit || 0.5)
      const dailySupply = Number(hit.dailySupplyCapacity || def.dailySupplyCapacity || 6)
      const activePlanPeriod = findActiveControlPlan(archiveId || hit.name, nowDate)
      const ctrlLimit = activePlanPeriod && Number.isFinite(Number(activePlanPeriod.controlLevel))
        ? Number(activePlanPeriod.controlLevel)
        : floodLimit
      const ctrlLimitSource = activePlanPeriod
        ? `工程档案 · 控运计划（${activePlanPeriod.year ? activePlanPeriod.year + '年 ' : ''}${activePlanPeriod.condition}）`
        : '工程档案 · 汛限水位'

      const boundLevel = (liveCtx && primaryStationCode) ? liveCtx.levelOf(primaryStationCode) : null
      const baseLiveLevel = boundLevel != null ? boundLevel : live.liveLevel
      const level = round(baseLiveLevel + (Math.sin((nowTs / 600000) + idx) * 0.02), 2)
      const isMajorSeed = Boolean(liveMap[hit.name])
      const hasOutflow = Boolean(outflowBind && outflowBind.code) || isMajorSeed
      const boundOutflow = (liveCtx && outflowBind && outflowBind.code) ? liveCtx.flowOf(outflowBind.code) : null
      const outflow = hasOutflow ? (boundOutflow != null ? round(boundOutflow, 1) : live.outflow) : null
      const boundInflow = (liveCtx && inflowBind && inflowBind.code) ? liveCtx.flowOf(inflowBind.code) : null
      const inflow = (inflowBind && inflowBind.code) ? (boundInflow != null ? round(boundInflow, 1) : live.inflow) : (isMajorSeed ? live.inflow : null)
      const basinRainPack = liveCtx ? liveCtx.basinRainOf(archiveId, hit.name) : null
      const primaryRain24 = (liveCtx && primaryStationCode) ? liveCtx.rain24hOf(primaryStationCode) : null
      const areaRain = basinRainPack ? basinRainPack.areaRain : (primaryRain24 != null ? primaryRain24 : live.areaRain24h)
      const maxRain1h = basinRainPack ? basinRainPack.maxRain1h : ((liveCtx && primaryStationCode && liveCtx.max1hOf(primaryStationCode)) || live.maxRain1h)
      const capCur = round(zvCurve ? interpCurveY(zvCurve, level) : Math.max(deadCap, live.baseCap + (level - floodLimit) * live.dCapPerM), 1)
      const cap24hAgo = round(zvCurve ? interpCurveY(zvCurve, level - live.delta24h) : Math.max(deadCap, live.baseCap + (level - live.delta24h - floodLimit) * live.dCapPerM), 1)
      const capFlood = zvCurve ? interpCurveY(zvCurve, ctrlLimit) : live.baseCap
      const capDesign = zvCurve ? interpCurveY(zvCurve, designLevel) : (live.baseCap + (designLevel - floodLimit) * live.dCapPerM)
      const storageDelta = round(capCur - cap24hAgo, 0)
      const storagePct = totalCap > 0 ? round((capCur / totalCap) * 100, 1) : 0
      const diffFlood = round(level - ctrlLimit, 2)
      const rainToFloodLimit = level >= ctrlLimit ? '已越限' : `${round(((capFlood - capCur) / areaKm2 * 10) / runoff, 1)} mm`
      const rainToDesign = level >= designLevel ? '已越限' : `${round(((capDesign - capCur) / areaKm2 * 10) / runoff, 1)} mm`
      const supplyDays = dailySupply > 0 ? Math.max(0, Math.round((capCur - deadCap) / dailySupply)) : 0
      const primaryAllDisabled = primaryStationRec && primaryStationRec.localEdited && Array.isArray(primaryStationRec.devices) && primaryStationRec.devices.length > 0 && primaryPointTypes.length === 0
      const online = live.online !== false && !(primaryStationRec && primaryStationRec.status === 'offline') && !primaryAllDisabled
      const offlineSince = online ? '' : (live.offlineSince || '今日 09:30')
      const offlineReason = online ? '' : (primaryAllDisabled ? '主测站测项均已关闭' : (live.offlineReason || '遥测终端通信中断'))
      const status = !online ? '离线' : (level >= designLevel ? '超设计' : (level > ctrlLimit ? '超汛限' : '正常'))
      const color = !online ? '#86909C' : (status === '超设计' ? '#F53F3F' : (status === '超汛限' ? '#F7BA1E' : '#009A29'))
      const dam = Array.isArray(hit.damStructures) && hit.damStructures[0] ? hit.damStructures[0] : null
      const crest = dam && dam.crestElevation != null ? Number(dam.crestElevation) : round(checkLevel + 1.1, 2)
      const damHeight = dam && dam.maxHeight != null ? Number(dam.maxHeight) : round(crest - (deadLevel - 6), 1)

      // 6 项实时安全校核（口径与出处 1:1 对齐四预研判）
      const postTarget = round(floodLimit - 0.6, 2)
      const checks = [
        {
          name: '防洪高水位校核',
          expected: `≤ ${floodHigh.toFixed(2)} m`,
          actual: `${level.toFixed(2)} m`,
          status: level <= floodHigh ? '通过' : '超限',
          note: level <= floodHigh ? `距防洪高余量 +${(floodHigh - level).toFixed(2)} m` : `超防洪高 +${(level - floodHigh).toFixed(2)} m`,
          source: '工程档案 · 防洪高水位',
        },
        {
          name: '分期控运 / 汛限水位',
          expected: `≤ ${ctrlLimit.toFixed(2)} m`,
          actual: `${level.toFixed(2)} m`,
          status: level <= ctrlLimit ? '通过' : '超限',
          note: level <= ctrlLimit ? `距控运限值余量 +${(ctrlLimit - level).toFixed(2)} m` : `当前超控运限值 +${(level - ctrlLimit).toFixed(2)} m`,
          source: ctrlLimitSource,
        },
        {
          name: '下游河道安全泄量',
          expected: `≤ ${safeDischarge} m³/s`,
          actual: outflow != null ? `${outflow} m³/s` : '未设出库测流',
          status: outflow == null || outflow <= safeDischarge ? '通过' : '超限',
          note: outflow == null ? '未关联出库测流站' : (outflow <= safeDischarge ? '满足下游河道安全行洪' : `超下游安全泄量 +${round(outflow - safeDischarge, 1)} m³/s`),
          source: '工程档案 · 下游河道安全泄量',
        },
        {
          name: '库水位最大降率',
          expected: `≤ ${rateLimit.toFixed(2)} m/h`,
          actual: `${live.rateCur.toFixed(3)} m/h`,
          status: live.rateCur <= rateLimit ? '通过' : '超限',
          note: live.rateCur <= rateLimit ? '大坝边坡升降速率安全合规' : '降率偏大，注意防滑坡巡查',
          source: '工程档案 · 库水位升降速率上限',
        },
        {
          name: '最小生态下泄流量',
          expected: `≥ ${minEcoDischarge} m³/s`,
          actual: outflow != null ? `${outflow} m³/s` : '未设出库测流',
          status: outflow == null || outflow >= minEcoDischarge ? '通过' : '待核对',
          note: outflow == null ? '未关联出库测流站' : (outflow >= minEcoDischarge ? '满足下游生态基流保障要求' : '低于生态下泄下限，需核实生态放水设施'),
          source: '工程档案 · 最小生态下泄流量',
        },
        {
          name: '洪后保供目标水位',
          expected: `≥ ${postTarget.toFixed(2)} m`,
          actual: `${level.toFixed(2)} m`,
          status: level >= postTarget ? '通过' : '待核对',
          note: `当前蓄水可用保供约 ${supplyDays} 天`,
          source: '默认兜底（汛限 - 0.6m）',
        },
      ]

      const cams = camNames.map((cn, ci) => ({
        id: `${live.key}-cam-${ci}`,
        name: `${hit.name.replace(/水库$/, '')} · ${cn}`,
        shortName: cn,
        state: ci === 5 ? 'off' : (ci === 4 ? 'weak' : 'on'),
        stateLabel: ci === 5 ? '离线' : (ci === 4 ? '信号弱' : '在线'),
        ptz: ci === 5 ? '—' : `方位 ${(ci * 38) % 360}.0° · 俯仰 ${(ci % 3 - 1) * 4}.0° · ${(ci % 2 ? '1.5x' : '1.0x')}`,
      }))

      return {
        key: live.key,
        archiveId,
        code: hit.code || def.code || `SK-${idx + 1}`,
        name: hit.name,
        primaryStationCode,
        primaryStationName,
        primaryStation: primaryStationRec ? {
          code: primaryStationCode,
          name: primaryStationName,
          categories: primaryCategories,
          pointTypes: primaryPointTypes,
          devices: primaryDevicesRaw,
          videos: resolveVideos(primaryStationRec.videos, primaryStationCode, primaryStationName, primaryStationRec.videoStoreSynced),
          relatedStations: Array.isArray(primaryStationRec.relatedStations) ? primaryStationRec.relatedStations.slice() : [],
        } : null,
        boundStations,
        primaryDevices,
        grade,
        scale,
        gradeLabel: [grade, scale].filter(Boolean).join(' · ') || '骨干水库',
        coord,
        level,
        delta24h: live.delta24h,
        storage: capCur,
        totalCap,
        storagePct,
        storageDelta,
        areaRain,
        maxRain1h,
        inflow,
        outflow,
        hasOutflow,
        inflowStationCode: inflowBind ? String(inflowBind.code) : '',
        outflowStationCode: outflowBind ? String(outflowBind.code) : '',
        floodLimit,
        ctrlLimit,
        normalPool,
        floodHigh,
        designLevel,
        checkLevel,
        deadLevel,
        deadCap,
        maxDischarge,
        safeDischarge,
        minEcoDischarge,
        rateLimit,
        areaKm2,
        runoff,
        dailySupply,
        supplyDays,
        damType,
        crest,
        baseElev: round(crest - damHeight, 2),
        damHeight,
        zvCurve,
        activePlanPeriod,
        diffFlood,
        rainToFloodLimit,
        rainToDesign,
        checks,
        online,
        offlineSince,
        offlineReason,
        status,
        color,
        river: hit.river || def.river || '姚江支流',
        manageUnit: hit.manageUnit || def.manageUnit || '余姚市水库管理站',
        cams,
      }
    })
  }

  // 2. 河道水位站（全量对齐「水雨情测站」MonitoringPrepStore 中河道水位站，保留骨干代表站增强关联）
  function buildRivers() {
    const sectionsRaw = (global.SpatialArchive && global.SpatialArchive.data && global.SpatialArchive.data.sections) || []
    const secByCode = {}
    sectionsRaw.forEach((s) => { secByCode[s.code] = s })

    const keySpecs = [
      { key: 'st-ysq',  code: '7030BG08', name: '永思桥',     river: '姚江上游',   level: 2.34, warn: 2.70, ensure: 3.20, bed: 1.56, delta24h: +0.26, max24h: 2.38, sectionCode: 'DM-YJ-01', sectionKey: 'sec-yj-01', sectionName: '永思桥断面',   crestLeft: 4.11, crestRight: 4.11, leveeLen: 6.2, leveeKey: 'lv-1', fallbackCoord: [30.0062, 121.04316] },
      { key: 'st-jjd',  code: '7031BG76', name: '菁江渡',     river: '姚江干流',   level: 2.24, warn: 2.10, ensure: 2.60, bed: 0.96, delta24h: +0.32, max24h: 2.27, sectionCode: 'DM-YJ-02', sectionKey: 'sec-yj-02', sectionName: '菁江渡断面',   crestLeft: 4.13, crestRight: 3.96, leveeLen: 5.8, leveeKey: 'lv-1', fallbackCoord: [30.04917, 121.08472] },
      { key: 'st-kfq',  code: '70304100', name: '开丰桥',     river: '姚江干流',   level: 2.26, warn: 2.10, ensure: 2.60, bed: 0.96, delta24h: +0.34, max24h: 2.29, sectionCode: 'DM-YJ-03', sectionKey: 'sec-yj-03', sectionName: '开丰桥断面',   crestLeft: 4.13, crestRight: 4.13, leveeLen: 4.4, leveeKey: 'lv-1', fallbackCoord: [30.042777, 121.129166] },
      { key: 'st-yy',   code: '70304400', name: '余姚',       river: '姚江干流',   level: 2.28, warn: 2.10, ensure: 2.60, bed: 0.96, delta24h: +0.38, max24h: 2.31, sectionCode: 'DM-YJ-04', sectionKey: 'sec-yj-04', sectionName: '余姚断面',     crestLeft: 4.13, crestRight: 4.13, leveeLen: 4.8, leveeKey: 'lv-1', fallbackCoord: (GEO.rivers && GEO.rivers['st-yy']) || [30.046111, 121.161111] },
      { key: 'st-ss',   code: '70304700', name: '蜀山大闸上', river: '姚江干流',   level: 2.12, warn: 2.10, ensure: 2.60, bed: 0.96, delta24h: +0.28, max24h: 2.15, sectionCode: 'DM-YJ-05', sectionKey: 'sec-yj-05', sectionName: '蜀山闸上断面', crestLeft: 4.13, crestRight: 4.13, leveeLen: 3.6, leveeKey: 'lv-2', fallbackCoord: (GEO.rivers && GEO.rivers['st-ss']) || [30.026917, 121.221211] },
      { key: 'st-ssx',  code: '70304701', name: '蜀山大闸下', river: '姚江干流',   level: 2.04, warn: 2.00, ensure: 2.50, bed: 0.86, delta24h: +0.24, max24h: 2.06, sectionCode: 'DM-YJ-06', sectionKey: 'sec-yj-06', sectionName: '蜀山闸下断面', crestLeft: 4.13, crestRight: 4.13, leveeLen: 3.2, leveeKey: 'lv-2', fallbackCoord: [30.025209, 121.226281] },
      { key: 'st-zt',   code: '70311600', name: '丈亭',       river: '姚江干流',   level: 2.16, warn: 2.00, ensure: 2.50, bed: 0.86, delta24h: +0.31, max24h: 2.18, sectionCode: 'DM-YJ-07', sectionKey: 'sec-yj-07', sectionName: '丈亭断面',     crestLeft: 3.73, crestRight: 3.73, leveeLen: 5.4, leveeKey: 'lv-3', fallbackCoord: (GEO.rivers && GEO.rivers['st-zt']) || [30.011246, 121.283939] },
      { key: 'st-yjz',  code: '70305000', name: '姚江大闸上', river: '姚江干流',   level: 1.94, warn: 2.00, ensure: 2.60, bed: 0.86, delta24h: +0.18, max24h: 1.98, sectionCode: 'DM-YJ-10', sectionKey: 'sec-yj-10', sectionName: '姚江大闸断面', crestLeft: 3.73, crestRight: 3.87, leveeLen: 6.1, leveeKey: 'lv-4', fallbackCoord: (GEO.rivers && GEO.rivers['st-yjz']) || [29.903556, 121.541361] },
      { key: 'st-lhps', code: '7010BG01', name: '临海浦闸上', river: '姚西北平原', level: 1.88, warn: 2.15, ensure: 2.55, bed: -1.40, delta24h: +0.16, max24h: 1.91, sectionCode: 'DM-LHP-01', sectionKey: 'sec-yj-04', sectionName: '临海浦断面', crestLeft: 3.86, crestRight: 3.80, leveeLen: 3.9, leveeKey: 'lv-4', online: false, offlineSince: '今日 09:42', offlineReason: '遥测终端通信中断', fallbackCoord: (GEO.rivers && GEO.rivers['st-lhps']) || [30.231843, 120.951142] },
      { key: 'st-bd',   code: '70300800', name: '北渡',       river: '姚江下游',   level: 2.01, warn: 2.40, ensure: 3.40, bed: 1.26, delta24h: +0.21, max24h: 2.05, sectionCode: 'DM-YJ-12', sectionKey: 'sec-yj-12', sectionName: '北渡断面',     crestLeft: 4.13, crestRight: 4.13, leveeLen: 5.0, leveeKey: 'lv-5', fallbackCoord: (GEO.rivers && GEO.rivers['st-bd']) || [29.788167, 121.455444] },
      { key: 'st-hqj',  code: '7031BG68', name: '侯青江闸上', river: '侯青江支流', level: 2.14, warn: 2.10, ensure: 2.50, bed: -1.35, delta24h: +0.29, max24h: 2.16, sectionCode: 'DM-HQJ-01', sectionKey: 'sec-yj-04', sectionName: '侯青江断面', crestLeft: 3.95, crestRight: 3.92, leveeLen: 3.4, leveeKey: 'lv-2', fallbackCoord: [30.048908, 121.170766] },
    ]
    const keySpecByCode = {}
    const keyOrder = {}
    keySpecs.forEach((sp, idx) => {
      keySpecByCode[String(sp.code)] = sp
      keyOrder[String(sp.code)] = idx
    })

    const liveStations = getLiveStations()
    const matchedStations = liveStations.filter((st) => {
      if (!st || st.deleted === true) return false
      const cats = categoriesOfStation(st)
      const explicitEdited = st.localEdited && Array.isArray(st.categories)
      if (explicitEdited) return cats.indexOf('river-level') !== -1
      return cats.indexOf('river-level') !== -1 || Boolean(keySpecByCode[String(st.code)])
    })

    const enabledSections = sectionsRaw.filter((s) => s && s.status !== 'disabled')
    const enabledSecByCode = {}
    enabledSections.forEach((s) => { enabledSecByCode[s.code] = s })

    const sourceList = liveStations.length ? matchedStations : keySpecs
    const out = sourceList.map((st) => {
      const code = String(st.code || '')
      const seed = keySpecByCode[code] || null
      let sec = null
      if (st.localEdited && Object.prototype.hasOwnProperty.call(st, 'sectionKey')) {
        sec = st.sectionKey ? enabledSections.find((x) => x.key === st.sectionKey || x.code === st.sectionKey) : null
      } else {
        sec = (st.sectionKey && enabledSections.find((x) => x.key === st.sectionKey || x.code === st.sectionKey || x.code === st.sectionCode))
          || enabledSections.find((x) => Array.isArray(x.stations) && x.stations.some((s) => s && String(s.code) === code))
          || (seed ? enabledSecByCode[seed.sectionCode] : null)
          || null
      }
      const h = hashNum(code || st.name)
      const secWarn = (sec && sec.water && sec.water.warn != null) ? Number(sec.water.warn) : null
      const secEnsure = (sec && sec.water && sec.water.ensure != null) ? Number(sec.water.ensure) : null
      const baseWarn = secWarn != null
        ? secWarn
        : (Number(st.warning) > 0 ? Number(st.warning) : (seed ? seed.warn : round(2.40 + (h % 9) * 0.15, 2)))
      const baseEnsure = secEnsure != null
        ? secEnsure
        : (Number(st.guarantee) > 0 ? Number(st.guarantee) : (seed ? seed.ensure : round(baseWarn + 0.50, 2)))
      const crestLeft = Number((sec && sec.leftCrest != null) ? sec.leftCrest : (seed ? seed.crestLeft : round(baseEnsure + 1.35 + (h % 5) * 0.08, 2)))
      const crestRight = Number((sec && sec.rightCrest != null) ? sec.rightCrest : (seed ? seed.crestRight : crestLeft))
      const bed = Number((sec && sec.bed != null) ? sec.bed : (seed ? seed.bed : round(baseWarn - 1.15, 2)))
      const level = seed
        ? seed.level
        : round(Math.max(0.4, baseWarn - 0.65 + (h % 14) * 0.045), 2)
      const delta24h = seed ? seed.delta24h : round(0.08 + (h % 20) * 0.015, 2)
      const max24h = seed ? seed.max24h : round(level + 0.04, 2)
      const coord = validYuyaoCoord(st.lat, st.lng, seed ? seed.fallbackCoord : [30.03, 121.16])
      const stationOffline = st.status === 'offline'
      const online = stationOffline ? false : (seed ? (seed.online !== false) : (h % 47 !== 0))
      const offlineSince = online ? '' : ((seed && seed.offlineSince) || `今日 ${pad2(8 + (h % 3))}:${pad2(10 + (h % 45))}`)
      const offlineReason = online ? '' : ((seed && seed.offlineReason) || '遥测终端通信中断')
      const status = !online ? '离线' : (level >= baseEnsure ? '超保证' : (level >= baseWarn ? '超警戒' : '正常'))
      const color = !online ? '#86909C' : (status === '超保证' ? '#F53F3F' : (status === '超警戒' ? '#F7BA1E' : '#009A29'))
      const minCrest = Math.min(crestLeft, crestRight)
      const freeboard = round(minCrest - level, 2)
      const explicitClearedSec = st.localEdited && Object.prototype.hasOwnProperty.call(st, 'sectionKey') && !st.sectionKey
      return {
        key: seed ? seed.key : `st-imp-${code || h}`,
        code,
        name: st.name || (seed ? seed.name : code),
        river: (seed && seed.river) || st.river || ({ 上姚江: '姚江干流', 下姚江: '姚江干流', 姚西北区: '陶家路江', 西上河区: '西上河', 南部山区: '梁弄溪', 四明山区: '四明溪' }[st.basin]) || '姚江水系',
        region: st.basin || '',
        town: st.town || '',
        visible: st.visible || 'show',
        isKey: Boolean(seed),
        level,
        warn: baseWarn,
        ensure: baseEnsure,
        bed,
        delta24h,
        max24h,
        sectionCode: explicitClearedSec ? '' : ((sec && sec.code) || (seed && seed.sectionCode) || ''),
        sectionKey: explicitClearedSec ? '' : ((sec && sec.key) || (seed && seed.sectionKey) || ''),
        sectionName: explicitClearedSec ? '' : ((sec && sec.name) || (seed && seed.sectionName) || ''),
        crestLeft,
        crestRight,
        minCrest,
        leveeLen: (seed && seed.leveeLen) || 4.0,
        leveeKey: (seed && seed.leveeKey) || '',
        coord,
        online,
        offlineSince,
        offlineReason,
        status,
        color,
        freeboard,
        manageUnit: '余姚市水文站',
        hasVideo: ['st-yy', 'st-zt', 'st-ss', 'st-hqj', 'st-yjz'].includes(seed ? seed.key : ''),
      }
    })

    out.sort((a, b) => {
      const ia = Object.prototype.hasOwnProperty.call(keyOrder, a.code) ? keyOrder[a.code] : 9999
      const ib = Object.prototype.hasOwnProperty.call(keyOrder, b.code) ? keyOrder[b.code] : 9999
      if (ia !== ib) return ia - ib
      return String(a.code).localeCompare(String(b.code))
    })
    return {
      allRivers: out,
      rivers: out.filter((r) => r.visible !== 'hide'),
    }
  }

  // 3. 全部 13 个通用重要断面（全量接入 SpatialArchive.data.sections）
  function buildSections(rivers) {
    const raw = (global.SpatialArchive && global.SpatialArchive.data && global.SpatialArchive.data.sections) || []
    const fallbackCoords = {
      'DM-YJ-01': [30.0062, 121.04316],
      'DM-YJ-02': [30.04917, 121.08472],
      'DM-YJ-03': [30.042777, 121.129166],
      'DM-YJ-04': [30.046111, 121.161111],
      'DM-YJ-05': [30.026917, 121.221211],
      'DM-YJ-06': [30.025209, 121.226281],
      'DM-YJ-07': [30.011246, 121.283939],
      'DM-YJ-08': [29.978778, 121.330218],
      'DM-YJ-09': [29.974205, 121.314967],
      'DM-YJ-10': [29.903556, 121.541361],
      'DM-YJ-11': [29.8744, 121.5573],
      'DM-YJ-12': [29.788167, 121.455444],
      'DM-YJ-13': [29.856306, 121.544361],
    }
    const liveLevels = {
      'DM-YJ-01': 2.34, 'DM-YJ-02': 2.24, 'DM-YJ-03': 2.26, 'DM-YJ-04': 2.28,
      'DM-YJ-05': 2.12, 'DM-YJ-06': 2.04, 'DM-YJ-07': 2.16, 'DM-YJ-08': 2.09,
      'DM-YJ-09': 1.98, 'DM-YJ-10': 1.94, 'DM-YJ-11': 1.92, 'DM-YJ-12': 2.01, 'DM-YJ-13': 1.96,
    }
    if (!raw.length) {
      return rivers.map((r) => ({
        key: r.sectionKey, code: r.sectionCode, name: r.sectionName, river: r.river,
        stationKey: r.key, stationName: r.name, coord: r.coord, level: r.level,
        warn: r.warn, ensure: r.ensure, crestLeft: r.crestLeft, crestRight: r.crestRight,
        minCrest: r.minCrest, bed: r.bed, leveeLen: r.leveeLen, freeboard: r.freeboard,
        status: r.status, color: r.color, enabled: true,
      }))
    }
    return raw
      .filter((sec) => sec && sec.status !== 'disabled')
      .map((sec, idx) => {
        const stRef = Array.isArray(sec.stations) && sec.stations[0] ? sec.stations[0] : null
        const linkedRv = (stRef && stRef.code && rivers.find((r) => String(r.code) === String(stRef.code)))
          || rivers.find((r) => r.sectionKey === sec.key || r.sectionCode === sec.code || r.name === sec.name)
        const imp = (stRef && matchImportedStation(stRef.code)) || matchImportedStation(sec.name)
        const coord = imp
          ? validYuyaoCoord(imp.lat, imp.lng, fallbackCoords[sec.code])
          : (fallbackCoords[sec.code] || [30.03 - idx * 0.01, 121.15 + idx * 0.02])
        const level = linkedRv ? linkedRv.level : (liveLevels[sec.code] != null ? liveLevels[sec.code] : 2.05)
        const warn = (sec.water && sec.water.warn != null) ? Number(sec.water.warn) : (linkedRv ? linkedRv.warn : 2.10)
        const ensure = (sec.water && sec.water.ensure != null) ? Number(sec.water.ensure) : (linkedRv ? linkedRv.ensure : 2.60)
        const crestLeft = Number(sec.leftCrest != null ? sec.leftCrest : 4.00)
        const crestRight = Number(sec.rightCrest != null ? sec.rightCrest : 4.00)
        const minCrest = Math.min(crestLeft, crestRight)
        const bed = Number(sec.bed != null ? sec.bed : 0.85)
        const freeboard = round(minCrest - level, 2)
        const online = linkedRv ? linkedRv.online !== false : true
        const offlineSince = online ? '' : ((linkedRv && linkedRv.offlineSince) || '')
        const offlineReason = online ? '' : ((linkedRv && linkedRv.offlineReason) || '关联测站离线')
        const status = !online ? '离线' : (level >= ensure ? '超保证' : (level >= warn ? '超警戒' : '正常'))
        const color = !online ? '#86909C' : (status === '超保证' ? '#F53F3F' : (status === '超警戒' ? '#F7BA1E' : '#009A29'))
        return {
          key: sec.key || `sec-${idx + 1}`,
          code: sec.code,
          name: /断面/.test(sec.name) ? sec.name : `${sec.name}断面`,
          shortName: sec.name,
          river: '姚江干流',
          stationKey: linkedRv ? linkedRv.key : '',
          stationCode: (stRef && stRef.code) || (linkedRv && linkedRv.code) || '',
          stationName: (linkedRv && linkedRv.name) || (stRef && stRef.name) || sec.name,
          enabled: true,
          coord,
          level,
          warn,
          ensure,
          crestLeft,
          crestRight,
          minCrest,
          bed,
          leveeLen: linkedRv ? linkedRv.leveeLen : 4.2,
          freeboard,
          online,
          offlineSince,
          offlineReason,
          status,
          color,
        }
      })
  }

  // 4. 重点流量站（9 站全覆盖，真实站码与坐标，响应水雨情测站展示开关与离线状态）
  function buildFlows(stationByCode) {
    const stMap = stationByCode || {}
    const list = [
      { key: 'fl-smh', code: '73300105', name: '四明湖水库出库',   town: '梁弄镇',   basin: '南部山区', river: '梁弄溪',   flow: 68.4,  level: 7.42,  warnLevel: 8.50, warnFlow: 120, delta24h: +18.2, resKey: 'smh', coord: [29.961, 121.052] },
      { key: 'fl-lh',  code: '7030BG43', name: '梁辉水库出库站',   town: '梨洲街道', basin: '南部山区', river: '梁辉溪',   flow: 35.2,  level: 12.15, warnLevel: 13.50, warnFlow: 80,  delta24h: +11.4, resKey: 'lh',  coord: [29.990086, 121.152275] },
      { key: 'fl-sxk', code: '7030BG05', name: '双溪口出库流量站', town: '大隐镇',   basin: '南部山区', river: '隐溪河',   flow: 24.0,  level: 14.20, warnLevel: 16.00, warnFlow: 95,  delta24h: +7.8,  resKey: 'sxk', coord: [29.9286, 121.3412] },
      { key: 'fl-ysq', code: '7030BG08', name: '永思桥测流站',     town: '阳明街道', basin: '上姚江',   river: '姚江上游', flow: 142.6, level: 2.34,  warnLevel: 2.70,  warnFlow: 220, delta24h: +31.0, riverKey: 'st-ysq', coord: [30.0062, 121.04316] },
      { key: 'fl-yy',  code: '70304400', name: '余姚东江流量站',   town: '凤山街道', basin: '上姚江',   river: '姚江干流', flow: 196.0, level: 2.28,  warnLevel: 2.10,  warnFlow: 260, delta24h: +46.0, riverKey: 'st-yy',  coord: [30.044, 121.167] },
      { key: 'fl-ss',  code: '7030BG30', name: '蜀山闸下流量站',   town: '梨洲街道', basin: '下姚江',   river: '姚江干流', flow: 215.8, level: 2.04,  warnLevel: 2.00,  warnFlow: 290, delta24h: +39.8, riverKey: 'st-ssx', coord: [30.024132, 121.226723] },
      { key: 'fl-zt',  code: '70311600', name: '丈亭断面测流站',   town: '丈亭镇',   basin: '下姚江',   river: '姚江干流', flow: 238.5, level: 2.16,  warnLevel: 2.00,  warnFlow: 280, delta24h: +52.5, riverKey: 'st-zt',  coord: [30.013, 121.290] },
      { key: 'fl-hqj', code: '7030BG07', name: '侯青江分洪流量站', town: '凤山街道', basin: '姚西北区', river: '侯青江',   flow: 54.0,  level: 2.14,  warnLevel: 2.10,  warnFlow: 75,  delta24h: +14.0, riverKey: 'st-hqj', coord: [30.046836, 121.170093] },
      { key: 'fl-bd',  code: '70300800', name: '北渡下游流量站',   town: '河姆渡镇', basin: '下姚江',   river: '姚江下游', flow: 268.0, level: 2.01,  warnLevel: 2.40,  warnFlow: 340, delta24h: +42.0, riverKey: 'st-bd',  online: false, offlineSince: '今日 09:15', offlineReason: 'ADCP 测流仪通信中断', coord: [29.788167, 121.455444] },
    ]
    const allFlows = list.map((f) => {
      const rec = stMap[String(f.code)] || null
      const online = (rec && rec.status === 'offline') ? false : (f.online !== false)
      const offlineSince = online ? '' : (f.offlineSince || '今日 09:15')
      const offlineReason = online ? '' : (f.offlineReason || 'ADCP 测流仪通信中断')
      const overFlow = f.flow >= f.warnFlow
      const status = !online ? '离线' : (overFlow ? '流量预警' : '正常')
      const color = !online ? '#86909C' : (overFlow ? '#F53F3F' : '#009A29')
      const visible = (rec && rec.visible) || 'show'
      const coord = rec ? validYuyaoCoord(rec.lat, rec.lng, f.coord) : f.coord
      return { ...f, coord, visible, online, offlineSince, offlineReason, status, color, manageUnit: '余姚市水文站' }
    })
    return {
      allFlows,
      flows: allFlows.filter((f) => f.visible !== 'hide' && !(stMap[String(f.code)] && stMap[String(f.code)].deleted === true)),
    }
  }

  // 5. 5 座边界潮位站（含关联挡潮闸、对照内河站、近 48h 潮汐自排/顶托窗口，响应水雨情测站展示开关）
  function buildTides(stationByCode) {
    const stMap = stationByCode || {}
    const specs = [
      { key: 'td-tjl', code: '7011BG03', name: '陶家路',         seaArea: '杭州湾南岸 · 陶家路口门', dataSource: '实时遥测潮位', tideLevel: 1.56, innerLevel: 2.18, astroPeak: 2.86, surge: 0.34, innerKey: 'st-lhps', gateKey: 'g-tjl', nextWindow: '当前可自排（余约 3.2h）', coord: (GEO.tides && GEO.tides.tjl) || [30.260649, 121.005224] },
      { key: 'td-lhp', code: '70701180', name: '临海浦',         seaArea: '杭州湾南岸 · 临海浦口门', dataSource: '实时遥测潮位', tideLevel: 1.48, innerLevel: 1.88, astroPeak: 3.18, surge: 0.38, innerKey: 'st-lhps', gateKey: 'g-lhp', nextWindow: '当前可自排（余约 2.8h）', coord: (GEO.tides && GEO.tides.lhp) || [30.23371, 120.949753] },
      { key: 'td-sjk', code: '70301200', name: '三江口(南潮位)', seaArea: '甬江口 · 姚江汇口边界',   dataSource: '实时遥测潮位', tideLevel: 2.42, innerLevel: 1.94, astroPeak: 2.75, surge: 0.28, innerKey: 'st-yjz',  gateKey: 'g-yj',  nextWindow: '外江高潮顶托 · 约 2.5h 后转自排', coord: (GEO.tides && GEO.tides.sjk) || [29.8744, 121.5573] },
      { key: 'td-zh',  code: '70300100', name: '镇海',           seaArea: '甬江入海口 · 外海潮位',   dataSource: '海洋预报站同步', tideLevel: 2.68, innerLevel: 1.94, astroPeak: 2.95, surge: 0.42, innerKey: 'st-yjz',  gateKey: 'g-yj',  nextWindow: '外江高潮顶托 · 约 3.0h 后转自排', coord: (GEO.tides && GEO.tides.zh) || [29.9500, 121.7175] },
      { key: 'td-fhj', code: '70301000', name: '奉化江',         seaArea: '甬江南支 · 澄浪堰边界',   dataSource: '实时遥测潮位', tideLevel: 2.51, innerLevel: 2.01, astroPeak: 2.82, surge: 0.31, innerKey: 'st-bd',   gateKey: 'g-yj',  nextWindow: '设备离线', online: false, offlineSince: '今日 08:50', offlineReason: '', coord: (GEO.tides && GEO.tides.fhj) || [29.856306, 121.544361] },
    ]
    const allTides = specs.map((t) => {
      const rec = stMap[String(t.code)] || null
      const online = (rec && rec.status === 'offline') ? false : (t.online !== false)
      const offlineSince = online ? '' : (t.offlineSince || '今日 08:50')
      const offlineReason = online ? '' : (t.offlineReason || '潮位遥测中断')
      const canDrain = online ? (t.innerLevel > t.tideLevel + 0.05) : false
      const status = !online ? '离线' : (canDrain ? '可自排' : '顶托')
      const color = !online ? '#86909C' : (canDrain ? '#0FC6C2' : '#FF7D00')
      const headDiff = round(t.innerLevel - t.tideLevel, 2)
      const visible = (rec && rec.visible) || 'show'
      const windows = [
        { type: 'drain', label: '候潮自排窗', start: '前日 22:00', end: '昨日 04:00', hours: 6, note: `最大正向水头差 +${round(Math.abs(headDiff) + 0.42, 2)} m` },
        { type: 'block', label: '高潮顶托窗', start: '昨日 04:00', end: '昨日 10:00', hours: 6, note: `外潮峰值 ${round(t.astroPeak + t.surge - 0.15, 2)} m` },
        { type: 'drain', label: '候潮自排窗', start: '昨日 10:00', end: '昨日 16:00', hours: 6, note: `最大正向水头差 +${round(Math.abs(headDiff) + 0.35, 2)} m` },
        { type: canDrain ? 'drain' : 'block', label: !online ? '设备离线' : (canDrain ? '当前自排窗' : '当前顶托窗'), start: '今日 08:00', end: '今日 14:00', hours: 6, note: !online ? '设备离线' : (canDrain ? `当前水头差 +${headDiff.toFixed(2)} m` : `外江高潮 ${t.tideLevel.toFixed(2)} m 顶托`) },
      ]
      return { ...t, visible, online, offlineSince, offlineReason, canDrain, status, color, headDiff, drainHrs: 18, backwaterHrs: 30, windows }
    })
    return {
      allTides,
      tides: allTides.filter((t) => t.visible !== 'hide' && !(stMap[String(t.code)] && stMap[String(t.code)].deleted === true)),
    }
  }

  // 6. 20 处覆盖 6 大河区骨干代表雨量站 + 全域 237 处实测雨量站
  function buildRains(stationByCode) {
    const stMap = stationByCode || {}
    const keyRaw = [
      { key: 'rn-ln',  code: '70326400', name: '梁弄(四明湖)', region: '四明山区', town: '梁弄镇',   rain1h: 22.4, rain3h: 53.6, rain24h: 112.8, max1h: 32.5, max1hTime: '今日 09:00', coord: [29.946, 121.052] },
      { key: 'rn-dlt', code: '7032BG10', name: '大岚(四明山)', region: '四明山区', town: '大岚镇',   rain1h: 26.8, rain3h: 58.2, rain24h: 118.4, max1h: 33.1, max1hTime: '今日 10:00', coord: [29.835, 121.095] },
      { key: 'rn-sbh', code: '7032BG81', name: '四明山镇',     region: '四明山区', town: '四明山镇', rain1h: 20.5, rain3h: 49.4, rain24h: 104.2, max1h: 29.8, max1hTime: '今日 09:00', coord: [29.776, 121.062] },
      { key: 'rn-lh',  code: '70309080', name: '梨洲(梁辉)',   region: '南部山区', town: '梨洲街道', rain1h: 31.8, rain3h: 64.2, rain24h: 124.6, max1h: 34.2, max1hTime: '今日 11:00', coord: [29.9869, 121.1569] },
      { key: 'rn-dy',  code: '70311550', name: '大隐(双溪口)', region: '南部山区', town: '大隐镇',   rain1h: 14.5, rain3h: 36.0, rain24h: 76.2,  max1h: 21.0, max1hTime: '今日 10:00', coord: [29.9301, 121.3335] },
      { key: 'rn-cj',  code: '70311530', name: '车厩库区',     region: '南部山区', town: '大隐镇',   rain1h: 15.8, rain3h: 39.2, rain24h: 82.4,  max1h: 23.4, max1hTime: '今日 10:00', coord: [29.9525, 121.2789] },
      { key: 'rn-lb',  code: '70311400', name: '陆埠',         region: '上姚江',   town: '陆埠镇',   rain1h: 16.2, rain3h: 41.8, rain24h: 89.4,  max1h: 24.6, max1hTime: '今日 08:00', coord: [29.963, 121.236] },
      { key: 'rn-yy',  code: '70327800', name: '余姚城区',     region: '上姚江',   town: '阳明街道', rain1h: 12.8, rain3h: 33.4, rain24h: 68.5,  max1h: 19.4, max1hTime: '今日 10:00', coord: [30.045, 121.150] },
      { key: 'rn-fs',  code: '70327810', name: '凤山街道',     region: '上姚江',   town: '凤山街道', rain1h: 13.4, rain3h: 34.8, rain24h: 71.2,  max1h: 20.1, max1hTime: '今日 10:00', coord: [30.056, 121.178] },
      { key: 'rn-lj',  code: '70327820', name: '兰江街道',     region: '上姚江',   town: '兰江街道', rain1h: 14.2, rain3h: 36.6, rain24h: 74.0,  max1h: 21.5, max1hTime: '今日 09:00', coord: [30.025, 121.132] },
      { key: 'rn-zt',  code: '70311600', name: '丈亭',         region: '下姚江',   town: '丈亭镇',   rain1h: 11.0, rain3h: 28.6, rain24h: 59.2,  max1h: 16.8, max1hTime: '今日 07:00', coord: [30.0112, 121.2839] },
      { key: 'rn-hmd', code: '70311620', name: '河姆渡',       region: '下姚江',   town: '河姆渡镇', rain1h: 10.2, rain3h: 26.8, rain24h: 55.6,  max1h: 15.9, max1hTime: '今日 08:00', coord: [29.9788, 121.3302] },
      { key: 'rn-sqs', code: '70311640', name: '三七市',       region: '下姚江',   town: '三七市镇', rain1h: 9.8,  rain3h: 24.5, rain24h: 52.4,  max1h: 14.8, max1hTime: '今日 08:00', coord: [30.042, 121.338] },
      { key: 'rn-lx',  code: '70309110', name: '朗霞',         region: '西上河区', town: '朗霞街道', rain1h: 8.2,  rain3h: 22.0, rain24h: 51.4,  max1h: 14.0, max1hTime: '今日 08:00', coord: [30.092, 121.094] },
      { key: 'rn-mz',  code: '70309120', name: '马渚',         region: '西上河区', town: '马渚镇',   rain1h: 9.6,  rain3h: 25.4, rain24h: 54.8,  max1h: 15.6, max1hTime: '今日 09:00', coord: [30.064, 121.045] },
      { key: 'rn-fh',  code: '70309000', name: '牟山湖(丰惠)', region: '西上河区', town: '牟山镇',   rain1h: 10.4, rain3h: 27.2, rain24h: 58.0,  max1h: 16.2, max1hTime: '今日 09:00', coord: [30.0697, 121.0186] },
      { key: 'rn-sm',  code: '70701650', name: '泗门',         region: '姚西北区', town: '泗门镇',   rain1h: 6.4,  rain3h: 18.2, rain24h: 42.6,  max1h: 11.2, max1hTime: '今日 06:00', coord: [30.175, 121.036] },
      { key: 'rn-xce', code: '70701680', name: '小曹娥',       region: '姚西北区', town: '小曹娥镇', rain1h: 5.2,  rain3h: 14.6, rain24h: 36.8,  max1h: 9.4,  max1hTime: '今日 05:00', coord: [30.224, 121.022] },
      { key: 'rn-ls',  code: '70701180', name: '临山',         region: '姚西北区', town: '临山镇',   rain1h: 4.8,  rain3h: 13.4, rain24h: 34.2,  max1h: 8.6,  max1hTime: '今日 05:00', coord: [30.172, 120.955] },
      { key: 'rn-hjb', code: '70701190', name: '黄家埠',       region: '姚西北区', town: '黄家埠镇', rain1h: 5.6,  rain3h: 15.8, rain24h: 38.4,  max1h: 10.2, max1hTime: '今日 06:00', online: false, offlineSince: '今日 10:05', offlineReason: '雨量翻斗通信超时', coord: [30.128, 120.916] },
    ]
    const classifyRain = (r) => {
      const online = r.online !== false
      const offlineSince = online ? '' : (r.offlineSince || '今日 10:05')
      const offlineReason = online ? '' : (r.offlineReason || '雨量翻斗通信超时')
      if (!online) {
        return { ...r, online: false, offlineSince, offlineReason, status: '离线', color: '#86909C' }
      }
      let status = '正常'
      let color = '#009A29'
      if (r.rain24h >= 100) {
        status = '24h>100mm'
        color = '#F53F3F'
      } else if (r.rain3h >= 50) {
        status = '3h>50mm'
        color = '#F7BA1E'
      } else if (r.rain1h >= 30) {
        status = '1h>30mm'
        color = '#165DFF'
      }
      return { ...r, online: true, offlineSince: '', offlineReason: '', status, color }
    }
    const keyRainsRaw = keyRaw.map((r) => {
      const rec = stMap[String(r.code)] || null
      const online = (rec && rec.status === 'offline') ? false : (r.online !== false)
      const visible = (rec && rec.visible) || 'show'
      const deleted = Boolean(rec && rec.deleted === true)
      return classifyRain({ ...r, online, visible, deleted, isKey: true })
    })
    const keyRains = keyRainsRaw.filter((r) => !r.deleted && r.visible !== 'hide')

    // 接入全域实测雨量站（过滤出含 rain 设备的导入站点并空间合理赋值）
    const existingCodes = new Set(keyRainsRaw.map((r) => String(r.code)))
    const existingNames = new Set(keyRainsRaw.map((r) => r.name))
    const inferZone = (lat, lng) => {
      if (lat < 29.93 && lng < 121.14) return '四明山区'
      if (lat < 29.99 && lng >= 121.14 && lng < 121.35) return '南部山区'
      if (lat >= 30.11) return '姚西北区'
      if (lng < 121.10) return '西上河区'
      if (lng >= 121.25) return '下姚江'
      return '上姚江'
    }
    const extraRains = getLiveStations()
      .filter((s) => s.visible !== 'hide')
      .filter((s) => {
        const pts = enabledPointTypesOf(s)
        return pts.indexOf('rain') !== -1
      })
      .filter((s) => !existingCodes.has(String(s.code)) && !existingNames.has(s.name))
      .map((s) => {
        const coord = validYuyaoCoord(s.lat, s.lng, [30.03, 121.16])
        const region = inferZone(coord[0], coord[1])
        const h = hashNum(s.code || s.name)
        const base24 = region === '四明山区' ? 92 : (region === '南部山区' ? 78 : (region === '上姚江' ? 68 : (region === '下姚江' ? 54 : (region === '西上河区' ? 50 : 36))))
        const rain24h = round(Math.max(12, base24 + ((h % 36) - 14)), 1)
        const rain3h = round(rain24h * (0.38 + ((h % 14) / 100)), 1)
        const rain1h = round(rain3h * (0.32 + ((h % 12) / 100)), 1)
        const max1h = round(rain1h * 1.28, 1)
        const isOff = (h % 31 === 0)
        return classifyRain({
          key: `rn-imp-${s.code || h}`,
          code: String(s.code || `YL-${h % 9999}`),
          name: s.name,
          region,
          town: s.town || region,
          rain1h,
          rain3h,
          rain24h,
          max1h,
          max1hTime: `今日 ${pad2(6 + (h % 6))}:00`,
          coord,
          online: !isOff,
          offlineSince: isOff ? `今日 ${pad2(7 + (h % 4))}:${pad2(10 + (h % 45))}` : '',
          offlineReason: isOff ? '雨量翻斗通信超时' : '',
          isKey: false,
        })
      })

    const allRainsRaw = keyRainsRaw.filter((r) => !r.deleted).concat(extraRains)
    const allRains = keyRains.concat(extraRains)
    const zoneOrder = ['四明山区', '南部山区', '上姚江', '下姚江', '西上河区', '姚西北区']
    const zoneRainStats = zoneOrder.map((z) => {
      const subset = keyRainsRaw.filter((r) => !r.deleted && r.region === z)
      const avg24h = subset.length ? round(subset.reduce((s, r) => s + r.rain24h, 0) / subset.length, 1) : 0
      const max24h = subset.length ? Math.max(...subset.map((r) => r.rain24h)) : 0
      const max1h = subset.length ? Math.max(...subset.map((r) => r.rain1h)) : 0
      const heavyCnt = subset.filter((r) => r.rain24h >= 100 || r.rain1h >= 30).length
      return { zone: z, avg24h, max24h, max1h, count: subset.length, heavyCnt }
    })

    return { keyRains, allRains, allRainsRaw, zoneRainStats }
  }

  // 7. 全部 13 座水闸（实时水位/流量优先读取工程档案固定角色绑定测站）
  function buildGates(liveCtx) {
    const arcApi = global.EngineeringArchive
    const archives = getArchiveList('sluice')
    const liveSeed = {
      '蜀山大闸':     { key: 'g-ss',  openHoles: 3, opening: 3.0, upLevel: 2.12, downLevel: 2.04, flow: 148, hasTide: false, innerKey: 'st-ss',   tideKey: '',       coord: [30.026917, 121.221211] },
      '丈亭闸':       { key: 'g-zt',  openHoles: 2, opening: 2.4, upLevel: 2.16, downLevel: 2.01, flow: 82,  hasTide: true,  innerKey: 'st-zt',   tideKey: 'td-sjk', coord: [30.011246, 121.283939] },
      '双溪口水闸':   { key: 'g-sxk', openHoles: 1, opening: 1.8, upLevel: 14.20, downLevel: 13.65, flow: 34, hasTide: false, innerKey: 'st-zt',   tideKey: '',       coord: [29.9316, 121.3370] },
      '后横江闸':     { key: 'g-hhj', openHoles: 2, opening: 2.1, upLevel: 2.09, downLevel: 1.86, flow: 41,  hasTide: false, innerKey: 'st-hqj',  tideKey: '',       coord: [30.054, 121.186] },
      '姚江大闸':     { key: 'g-yj',  openHoles: 0, opening: 0,   upLevel: 1.94, downLevel: 2.42, flow: 0,   hasTide: true,  innerKey: 'st-yjz',  tideKey: 'td-sjk', coord: (GEO.gates && GEO.gates['g-yj']) || [29.903556, 121.541361] },
      '陶家路闸':     { key: 'g-tjl', openHoles: 5, opening: 3.1, upLevel: 2.18, downLevel: 1.56, flow: 112, hasTide: true,  innerKey: 'st-lhps', tideKey: 'td-tjl', coord: (GEO.gates && GEO.gates['g-tjl']) || [30.255802, 121.009495] },
      '临海浦闸':     { key: 'g-lhp', openHoles: 4, opening: 2.6, upLevel: 1.88, downLevel: 1.48, flow: 58,  hasTide: true,  innerKey: 'st-lhps', tideKey: 'td-lhp', coord: (GEO.gates && GEO.gates['g-lhp']) || [30.231843, 120.951142] },
      '后海舍节制闸': { key: 'g-hhs', openHoles: 4, opening: 2.2, upLevel: 2.02, downLevel: 1.58, flow: 62,  hasTide: false, innerKey: 'st-lhps', tideKey: '',       coord: (GEO.gates && GEO.gates['g-hhs']) || [30.190784, 121.043431] },
      '侯青江节制闸': { key: 'g-hqj', openHoles: 4, opening: 2.5, upLevel: 2.14, downLevel: 1.98, flow: 48,  hasTide: false, innerKey: 'st-hqj',  tideKey: '',       coord: (GEO.gates && GEO.gates['g-hqj']) || [30.048908, 121.170766] },
      '慈江大闸':     { key: 'g-cj',  openHoles: 0, opening: 0,   upLevel: 1.96, downLevel: 2.48, flow: 0,   hasTide: true,  innerKey: 'st-yjz',  tideKey: 'td-sjk', coord: (GEO.gates && GEO.gates['g-cj']) || [29.985610, 121.397155] },
      '斗门闸':       { key: 'g-dm',  openHoles: 3, opening: 2.8, upLevel: 2.24, downLevel: 1.56, flow: 68,  hasTide: false, innerKey: 'st-jjd',  tideKey: '',       coord: (GEO.gates && GEO.gates['g-dm']) || [30.050337, 121.083475] },
      '上虞枢纽闸':   { key: 'g-sy',  openHoles: 0, opening: 0,   upLevel: 2.05, downLevel: 2.32, flow: 0,   hasTide: false, innerKey: 'st-ysq',  tideKey: '',       online: false, offlineSince: '今日 08:30', offlineReason: '闸控 PLC 离线', coord: (GEO.gates && GEO.gates['g-sy']) || [30.032, 120.935] },
      '通明闸':       { key: 'g-tm',  openHoles: 3, opening: 2.6, upLevel: 2.36, downLevel: 2.08, flow: 74,  hasTide: false, innerKey: 'st-ysq',  tideKey: '',       coord: (GEO.gates && GEO.gates['g-tm']) || [29.961356, 121.000873] },
    }
    const srcList = hasArchiveStoreType('sluice')
      ? archives
      : (archives.length
        ? archives
        : Object.keys(liveSeed).map((name, idx) => ({ id: String(idx + 5), code: `ZA-YY-${pad2(idx + 1)}`, name, gateCount: 4, singleGateClearWidth: 6, sillElevation: -0.8, designFlow: 150, sluiceType: '节制闸', scale: '中型', river: '姚江干流' })))

    return srcList.map((hit, idx) => {
      const seed = liveSeed[hit.name] || {
        key: `g-${hit.id || idx}`,
        openHoles: 2,
        opening: 2.0,
        upLevel: 2.08,
        downLevel: 1.82,
        flow: 45,
        hasTide: /挡潮/.test(hit.sluiceType || ''),
        innerKey: 'st-yy',
        tideKey: '',
        coord: null,
      }
      const stHit = matchImportedStation(hit.name)
      const coord = seed.coord || validYuyaoCoord(hit.latitude || (stHit && stHit.lat), hit.longitude || (stHit && stHit.lng), [30.03, 121.18])
      const totalHoles = Number(hit.gateCount || 4)
      const archiveId = String(hit.id || '')
      const iot = (archiveId && arcApi && typeof arcApi.resolveLiveDispatchMonitor === 'function')
        ? arcApi.resolveLiveDispatchMonitor(archiveId)
        : null
      const online = (iot && iot.hasIot) ? Boolean(iot.commOnline) : (seed.online !== false)
      const offlineSince = online ? '' : ((iot && iot.hasIot && iot.updatedAt ? iot.updatedAt.slice(5) : '') || seed.offlineSince || '今日 08:30')
      const offlineReason = online ? '' : ((iot && iot.hasIot) ? '工情物联网点位通信中断' : (seed.offlineReason || '闸控 PLC 离线'))
      let rawOpenHoles = seed.openHoles
      if (iot && iot.hasIot && online) {
        if (iot.liveRunning === false) rawOpenHoles = 0
        else if (iot.liveOpenCount !== null && iot.liveOpenCount !== undefined) rawOpenHoles = iot.liveOpenCount
        else if (iot.liveRunning === true) rawOpenHoles = Math.max(1, seed.openHoles || 1)
      }
      const openHoles = online ? Math.min(totalHoles, Math.max(0, Number(rawOpenHoles) || 0)) : 0
      const isOpen = online && openHoles > 0
      const openPct = totalHoles > 0 ? Math.round((openHoles / totalHoles) * 100) : 0
      const hasTide = seed.hasTide != null ? seed.hasTide : /挡潮/.test(hit.sluiceType || '')
      const status = !online ? '离线' : (isOpen ? '开闸' : (hasTide ? '关闸挡潮' : '关闸'))
      const color = !online ? '#86909C' : (isOpen ? '#009A29' : '#3491FA')
      const singleWidth = Number(hit.singleGateClearWidth || 6.0)
      const holeSize = `${singleWidth}m 净宽`
      const upBind = (archiveId && arcApi && typeof arcApi.stationBindingByRole === 'function')
        ? arcApi.stationBindingByRole(archiveId, 'upstream-level')
        : null
      const downBind = (archiveId && arcApi && typeof arcApi.stationBindingByRole === 'function')
        ? arcApi.stationBindingByRole(archiveId, 'downstream-level')
        : null
      const flowBind = (archiveId && arcApi && typeof arcApi.stationBindingByRole === 'function')
        ? arcApi.stationBindingByRole(archiveId, 'sluice-flow')
        : null
      const boundUp = (liveCtx && upBind && upBind.code) ? liveCtx.levelOf(upBind.code) : null
      const boundDown = (liveCtx && downBind && downBind.code) ? liveCtx.levelOf(downBind.code) : null
      const boundFlow = (liveCtx && flowBind && flowBind.code) ? liveCtx.flowOf(flowBind.code) : null
      const upLevel = boundUp != null ? round(boundUp, 2) : seed.upLevel
      const downLevel = boundDown != null ? round(boundDown, 2) : seed.downLevel
      const seedFlowScaled = (seed.openHoles > 0 && openHoles !== seed.openHoles)
        ? round((seed.flow / seed.openHoles) * openHoles, 1)
        : (seed.flow > 0 ? seed.flow : round((Number(hit.designFlow || 150) / Math.max(1, totalHoles)) * openHoles * 0.65, 1))
      const flow = isOpen ? (boundFlow != null ? round(boundFlow, 1) : seedFlowScaled) : 0
      return {
        key: seed.key,
        archiveId,
        code: hit.code || `ZA-YY-${pad2(idx + 1)}`,
        name: hit.name,
        sluiceType: hit.sluiceType || (hasTide ? '挡潮闸' : '节制闸'),
        scale: hit.scale || '中型',
        river: hit.river || '姚江干流',
        hubName: hit.hubName && hit.hubName !== '—' ? hit.hubName : '',
        manageUnit: hit.manageUnit || '余姚市水利工程管理中心',
        designFlow: Number(hit.designFlow || 180),
        checkFlow: Number(hit.checkFlow || Math.round(Number(hit.designFlow || 180) * 1.25)),
        sillElevation: hit.sillElevation != null ? Number(hit.sillElevation) : -0.8,
        singleWidth,
        holeSize,
        gateType: hit.gateType || '平面钢闸门',
        hoistType: hit.hoistType || '卷扬式启闭机',
        totalHoles,
        openHoles,
        opening: seed.opening,
        openPct,
        upLevel,
        downLevel,
        headDiff: round(upLevel - downLevel, 2),
        flow,
        hasTide,
        innerKey: seed.innerKey || 'st-yy',
        tideKey: seed.tideKey || '',
        isOpen,
        online,
        offlineSince,
        offlineReason,
        status,
        color,
        coord,
      }
    })
  }

  // 8. 泵站全覆盖：实时水位/流量优先读取工程档案固定角色绑定测站，启停阈值读泵站档案
  function buildPumps(liveCtx) {
    const arcApi = global.EngineeringArchive
    const archives = getArchiveList('pump')
    const keySeed = {
      '乐安湖泵站': { key: 'p-lah', units: 5, totalUnits: 6, unitFlow: 20,   curLevel: 2.18, outLevel: 3.10, flow: 100,  startLevel: 2.20, stopLevel: 1.65, innerKey: 'st-yy',   outerName: '杭州湾北排通道', coord: (GEO.pumps && GEO.pumps['p-lah']) || [30.148, 121.055] },
      '泗门泵站':   { key: 'p-sm',  units: 4, totalUnits: 6, unitFlow: 16.7, curLevel: 2.12, outLevel: 2.94, flow: 66.7, startLevel: 2.20, stopLevel: 1.60, innerKey: 'st-lhps', outerName: '北排二通道',     coord: (GEO.pumps && GEO.pumps['p-sm'])  || [30.175, 121.036] },
      '侯青江泵站': { key: 'p-hqj', units: 4, totalUnits: 4, unitFlow: 20,   curLevel: 2.14, outLevel: 2.86, flow: 80,   startLevel: 2.10, stopLevel: 1.55, innerKey: 'st-hqj',  outerName: '姚江干流',       coord: (GEO.pumps && GEO.pumps['p-hqj']) || [30.048, 121.174] },
      '慈江泵站':   { key: 'p-cj',  units: 3, totalUnits: 4, unitFlow: 25,   curLevel: 1.96, outLevel: 2.68, flow: 75,   startLevel: 2.00, stopLevel: 1.50, innerKey: 'st-yjz',  outerName: '慈江外河',       coord: (GEO.pumps && GEO.pumps['p-cj'])  || [29.986, 121.394] },
      '上虞枢纽泵': { key: 'p-sy',  units: 0, totalUnits: 6, unitFlow: 27.5, curLevel: 2.05, outLevel: 2.40, flow: 0,    startLevel: 2.30, stopLevel: 1.70, innerKey: 'st-ysq',  outerName: '曹娥江',         coord: (GEO.pumps && GEO.pumps['p-sy'])  || [30.030, 120.938] },
      '陶家路泵站': { key: 'p-tjl', units: 6, totalUnits: 8, unitFlow: 25,   curLevel: 2.18, outLevel: 3.05, flow: 150,  startLevel: 2.15, stopLevel: 1.60, innerKey: 'st-lhps', outerName: '杭州湾',         coord: (GEO.pumps && GEO.pumps['p-tjl']) || [30.258426, 121.005605] },
      '梁辉泵站':   { key: 'p-lh',  units: 2, totalUnits: 3, unitFlow: 5.0,  curLevel: 2.22, outLevel: 2.95, flow: 10,   startLevel: 2.15, stopLevel: 1.65, innerKey: 'st-yy',   outerName: '梁辉溪',         coord: [29.994, 121.158] },
      '牟山湖泵站': { key: 'p-msh', units: 0, totalUnits: 2, unitFlow: 4.25, curLevel: 1.98, outLevel: 2.52, flow: 0,    startLevel: 2.25, stopLevel: 1.70, innerKey: 'st-ysq',  outerName: '牟山北干河',     online: false, offlineSince: '今日 09:20', offlineReason: '泵站监控终端离线', coord: [30.0697, 121.0186] },
    }
    const keyPumps = []
    const extraPumps = []
    const seenNames = new Set()

    const hasPumpStore = hasArchiveStoreType('pump')

    const makePumpObj = (hit, isKey, idx) => {
      const seed = keySeed[hit.name]
      const h = hashNum(hit.code || hit.name)
      const totalUnits = Number(hit.unitCount || (seed ? seed.totalUnits : (2 + (h % 3))))
      const designFlow = Number(hit.designFlow || (seed ? seed.totalUnits * seed.unitFlow : round(totalUnits * (1.2 + (h % 5) * 0.4), 1)))
      const unitFlow = round(designFlow / Math.max(1, totalUnits), 2)
      const archiveId = String(hit.id || '')
      const iot = (archiveId && arcApi && typeof arcApi.resolveLiveDispatchMonitor === 'function')
        ? arcApi.resolveLiveDispatchMonitor(archiveId)
        : null
      const online = (iot && iot.hasIot)
        ? Boolean(iot.commOnline)
        : (seed ? (seed.online !== false) : (h % 29 !== 0))
      let rawUnits = seed ? seed.units : ((h % 3 === 0) ? Math.min(totalUnits, 1 + (h % totalUnits)) : 0)
      if (iot && iot.hasIot && online) {
        if (iot.liveRunning === false) rawUnits = 0
        else if (iot.liveOpenCount !== null && iot.liveOpenCount !== undefined) rawUnits = iot.liveOpenCount
        else if (iot.liveRunning === true) rawUnits = Math.max(1, (seed ? seed.units : 1) || 1)
      }
      const units = online ? Math.min(totalUnits, Math.max(0, Number(rawUnits) || 0)) : 0
      const running = online && units > 0
      const intakeBind = (archiveId && arcApi && typeof arcApi.stationBindingByRole === 'function')
        ? arcApi.stationBindingByRole(archiveId, 'intake-level')
        : null
      const outletBind = (archiveId && arcApi && typeof arcApi.stationBindingByRole === 'function')
        ? arcApi.stationBindingByRole(archiveId, 'outlet-level')
        : null
      const flowBind = (archiveId && arcApi && typeof arcApi.stationBindingByRole === 'function')
        ? arcApi.stationBindingByRole(archiveId, 'pump-flow')
        : null
      const boundIntake = (liveCtx && intakeBind && intakeBind.code) ? liveCtx.levelOf(intakeBind.code) : null
      const boundOutlet = (liveCtx && outletBind && outletBind.code) ? liveCtx.levelOf(outletBind.code) : null
      const boundFlow = (liveCtx && flowBind && flowBind.code) ? liveCtx.flowOf(flowBind.code) : null
      const curLevel = boundIntake != null ? round(boundIntake, 2) : (seed ? seed.curLevel : round(1.86 + ((h % 38) / 100), 2))
      const outLevel = boundOutlet != null ? round(boundOutlet, 2) : (seed ? seed.outLevel : round(curLevel + 0.55 + ((h % 25) / 100), 2))
      // 抽排流量优先取实测流量站，未关联时按实时开机台数 × 单机流量折算
      const flow = running ? (boundFlow != null ? round(boundFlow, 1) : round(units * unitFlow, 1)) : 0
      const startLevel = (hit.startLevel !== undefined && hit.startLevel !== null && hit.startLevel !== '') ? Number(hit.startLevel) : (seed ? seed.startLevel : 2.15)
      const stopLevel = (hit.stopLevel !== undefined && hit.stopLevel !== null && hit.stopLevel !== '') ? Number(hit.stopLevel) : (seed ? seed.stopLevel : 1.60)
      const offlineSince = online ? '' : ((iot && iot.hasIot && iot.updatedAt ? iot.updatedAt.slice(5) : '') || (seed && seed.offlineSince) || `今日 ${pad2(7 + (h % 4))}:${pad2(12 + (h % 40))}`)
      const offlineReason = online ? '' : ((iot && iot.hasIot) ? '工情物联网点位通信中断' : ((seed && seed.offlineReason) || '泵站监控终端离线'))
      const status = !online ? '离线' : (running ? '运行' : '停运')
      const color = !online ? '#86909C' : (running ? '#009A29' : '#3491FA')
      const coord = (seed && seed.coord) || validYuyaoCoord(hit.latitude, hit.longitude, [30.04 + ((h % 22) - 11) * 0.01, 121.15 + (((h >> 4) % 24) - 12) * 0.01])
      return {
        key: seed ? seed.key : `p-arc-${hit.id || idx}`,
        archiveId,
        code: hit.code || `BZ-${idx + 1}`,
        name: hit.name,
        isKey,
        scale: hit.scale || '小型',
        purpose: hit.purpose || '排涝',
        river: hit.river || hit.town || '姚江平原排涝片',
        manageUnit: hit.manageUnit || '余姚市排涝泵站管理所',
        designFlow,
        unitFlow,
        totalUnits,
        units,
        curLevel,
        outLevel,
        startLevel,
        stopLevel,
        flow,
        innerKey: (seed && seed.innerKey) || 'st-yy',
        outerName: (seed && seed.outerName) || '外排河道',
        running,
        online,
        offlineSince,
        offlineReason,
        status,
        color,
        coord,
      }
    }

    // 先按顺序收录 8 座重点骨干泵站（若工程档案已停用则同步排除）
    Object.keys(keySeed).forEach((name, idx) => {
      const hit = archives.find((a) => a.name === name)
      if (hasPumpStore && !hit) return
      const rec = hit || { id: '', code: `BZ-KEY-${idx + 1}`, name, scale: idx < 6 ? '大型' : '中型', purpose: name === '牟山湖泵站' ? '灌溉' : '排涝' }
      seenNames.add(name)
      keyPumps.push(makePumpObj(rec, true, idx))
    })

    // 再全量收录工程档案中其余泵站（含 220 座导入泵站）
    archives.forEach((hit, idx) => {
      if (seenNames.has(hit.name)) return
      seenNames.add(hit.name)
      extraPumps.push(makePumpObj(hit, false, idx + 20))
    })

    return { keyPumps, allPumps: keyPumps.concat(extraPumps) }
  }

  // 9. 防洪堤防分段（直接读取工程档案「堤段沿程资料」分段与代表水位站，附带上级堤防工程属性与沿程高程）
  function buildLevees(allRivers, sections, liveCtx, stationByCode) {
    const arcApi = global.EngineeringArchive
    const arcLevees = getArchiveList('levee')
    const stMap = stationByCode || {}
    const orderRank = { 'lv-1': 1, 'lv-2': 2, 'lv-3': 3, 'lv-4': 4, 'lv-5': 5 }
    const segEntries = []

    arcLevees.forEach((arc) => {
      const segs = (arcApi && typeof arcApi.segmentsOf === 'function') ? arcApi.segmentsOf(arc) : []
      // 若已启用堤防工程暂未划分堤段，按整堤主档兜底生成一条记录，避免在一图总览完全隐身
      const effectiveSegs = segs.length
        ? segs
        : [{
            key: `lv-whole-${arc.id}`,
            segment: arc.name || '未分段堤防',
            startStake: arc.startStake || '—',
            endStake: arc.endStake || '—',
            lengthKm: arc.length != null ? Number(arc.length) : 0,
            protectedArea: arc.protectedArea != null ? Number(arc.protectedArea) : 0,
            protectedPop: arc.protectedPopulation != null ? Number(arc.protectedPopulation) : 0,
            designCrest: arc.crestElevation != null ? Number(arc.crestElevation) : null,
            actualCrest: null,
            floodLevel: arc.designFloodLevel != null ? Number(arc.designFloodLevel) : null,
            surveyDate: '',
            repStationCode: '',
            refStationCodes: [],
            sectionKeys: [],
            isWholeFallback: true,
          }]
      effectiveSegs.forEach((s, si) => {
        const segKey = s.key || `lv-${arc.id}-${si + 1}`
        const stakeRange = `${s.startStake || '—'}—${s.endStake || '—'}`
        const segDesignCrest = (s.designCrest != null && s.designCrest !== '' && Number.isFinite(Number(s.designCrest)))
          ? Number(s.designCrest)
          : (arc.crestElevation != null && Number.isFinite(Number(arc.crestElevation)) ? Number(arc.crestElevation) : null)
        const segActualCrest = (s.actualCrest != null && s.actualCrest !== '' && Number.isFinite(Number(s.actualCrest)))
          ? Number(s.actualCrest)
          : null
        const segFloodLevel = (s.floodLevel != null && s.floodLevel !== '' && Number.isFinite(Number(s.floodLevel)))
          ? Number(s.floodLevel)
          : (arc.designFloodLevel != null && Number.isFinite(Number(arc.designFloodLevel)) ? Number(arc.designFloodLevel) : null)
        segEntries.push({
          key: segKey,
          archiveId: String(arc.id || ''),
          code: arc.code || 'DF-YY-001',
          name: s.segment || arc.name,
          isWholeFallback: Boolean(s.isWholeFallback),
          parentArchiveId: String(arc.id || ''),
          parentName: arc.name || '',
          parentCode: arc.code || '',
          parentLeveeType: arc.leveeType || '河堤',
          parentTotalLength: Number(arc.length || 0),
          parentStakeRange: `${arc.startStake || '—'}—${arc.endStake || '—'}`,
          parentDesignFloodLevel: arc.designFloodLevel != null ? Number(arc.designFloodLevel) : null,
          parentCrestElevation: arc.crestElevation != null ? Number(arc.crestElevation) : null,
          segDesignCrest,
          segActualCrest,
          segFloodLevel,
          surveyDate: s.surveyDate || '',
          stakeRange,
          river: arc.river || '姚江干流',
          levelGrade: arc.level || '2级',
          standard: arc.planningStandard || '50年一遇',
          protectedArea: s.protectedArea != null ? Number(s.protectedArea) : Number(arc.protectedArea || 0),
          protectedPop: s.protectedPop != null ? Number(s.protectedPop) : Number(arc.protectedPopulation || 0),
          lengthKm: s.lengthKm != null ? Number(s.lengthKm) : Number(arc.length || 0),
          repStationCode: String(s.repStationCode || ''),
          refStationCodes: Array.isArray(s.refStationCodes) ? s.refStationCodes.map(String).filter(Boolean) : [],
          sectionKeys: Array.isArray(s.sectionKeys) ? s.sectionKeys.slice() : [],
          manageUnit: arc.manageUnit || '余姚市河道管理中心',
          _rank: orderRank[segKey] || (10 + si),
        })
      })
    })
    segEntries.sort((a, b) => a._rank - b._rank)

    return segEntries.map((seg) => {
      // 1) 由堤防分段配置的「代表水位站」查出实时水位站（使用未过滤隐藏的全量 allRivers，杜绝隐藏测站后串台到永思桥站）
      const st = (seg.repStationCode && allRivers.find((r) => String(r.code) === seg.repStationCode)) || null
      const rawRepRec = (!st && seg.repStationCode && stMap[seg.repStationCode]) ? stMap[seg.repStationCode] : null
      const fallbackRiver = (!seg.repStationCode ? allRivers[0] : null)
      const activeSt = st || fallbackRiver
      const repCode = activeSt ? String(activeSt.code) : seg.repStationCode
      const repName = activeSt ? activeSt.name : (rawRepRec ? rawRepRec.name : (seg.repStationCode || '未关联'))

      const secChecks = (seg.sectionKeys || []).map((sk) => {
        const s = sections.find((x) => x.enabled !== false && (x.key === sk || x.code === sk))
        if (!s) return null
        const rm = M.leveeRiskMeta ? M.leveeRiskMeta(s.level, s.warn, s.ensure, s.minCrest) : { risk: '低风险', color: '#165DFF', tagColor: 'arcoblue' }
        const secMinCrest = s.minCrest != null ? s.minCrest : Math.min(s.crestLeft, s.crestRight)
        return {
          key: s.key,
          code: s.code,
          name: s.shortName || s.name,
          stationKey: s.stationKey || '',
          stationCode: s.stationCode || '',
          stationName: s.stationName || '',
          coord: s.coord || null,
          isRep: Boolean(
            (activeSt && (s.stationKey === activeSt.key || s.code === activeSt.sectionCode || String(s.stationCode) === String(activeSt.code)))
            || (repCode && String(s.stationCode) === repCode)
          ),
          curMax: s.level,
          warn: s.warn,
          ensure: s.ensure,
          leftCrest: s.crestLeft,
          rightCrest: s.crestRight,
          minCrest: round(secMinCrest, 2),
          freeboard: s.freeboard,
          riskMeta: rm,
        }
      }).filter(Boolean)

      // 2) 通过代表水位站反查其关联启用断面，取该断面的警戒/保证阈值与左右岸堤顶高程
      const repSecKeyFromRec = rawRepRec && rawRepRec.sectionKey ? String(rawRepRec.sectionKey) : ''
      const repSec = (activeSt && sections.find((s) => s.enabled !== false && (s.key === activeSt.sectionKey || s.code === activeSt.sectionCode || s.stationKey === activeSt.key || String(s.stationCode) === String(activeSt.code))))
        || (repCode && sections.find((s) => s.enabled !== false && (String(s.stationCode) === repCode || (repSecKeyFromRec && (s.key === repSecKeyFromRec || s.code === repSecKeyFromRec)))))
        || secChecks.find((x) => x.isRep)
        || null
      if (repSec && !secChecks.some((x) => x.code === repSec.code)) {
        const rm = M.leveeRiskMeta ? M.leveeRiskMeta(repSec.level, repSec.warn, repSec.ensure, repSec.minCrest) : { risk: '低风险', color: '#165DFF', tagColor: 'arcoblue' }
        secChecks.unshift({
          key: repSec.key,
          code: repSec.code,
          name: repSec.shortName || repSec.name,
          stationKey: repSec.stationKey || (activeSt ? activeSt.key : ''),
          stationCode: repSec.stationCode || repCode,
          stationName: repSec.stationName || repName,
          coord: repSec.coord || null,
          isRep: true,
          curMax: repSec.level,
          warn: repSec.warn,
          ensure: repSec.ensure,
          leftCrest: repSec.crestLeft,
          rightCrest: repSec.crestRight,
          minCrest: round(repSec.minCrest, 2),
          freeboard: repSec.freeboard,
          riskMeta: rm,
        })
      }

      const liveLvFromCtx = (liveCtx && repCode) ? liveCtx.levelOf(repCode) : null
      const level = activeSt && activeSt.level != null
        ? Number(activeSt.level)
        : (liveLvFromCtx != null ? Number(liveLvFromCtx) : (repSec ? Number(repSec.level != null ? repSec.level : repSec.curMax) : 2.0))
      const warn = (repSec && repSec.warn != null)
        ? Number(repSec.warn)
        : (activeSt ? activeSt.warn : (rawRepRec && Number(rawRepRec.warning) > 0 ? Number(rawRepRec.warning) : 2.10))
      const ensure = (repSec && repSec.ensure != null)
        ? Number(repSec.ensure)
        : (activeSt ? activeSt.ensure : (rawRepRec && Number(rawRepRec.guarantee) > 0 ? Number(rawRepRec.guarantee) : (seg.segFloodLevel != null ? seg.segFloodLevel : 2.60)))
      const fallbackSegCrest = seg.segActualCrest != null
        ? seg.segActualCrest
        : (seg.segDesignCrest != null ? seg.segDesignCrest : (seg.parentCrestElevation != null ? seg.parentCrestElevation : 4.0))
      const crestLeft = (repSec && (repSec.crestLeft != null || repSec.leftCrest != null))
        ? Number(repSec.crestLeft != null ? repSec.crestLeft : repSec.leftCrest)
        : (seg.segActualCrest != null || seg.segDesignCrest != null ? fallbackSegCrest : (activeSt ? activeSt.crestLeft : fallbackSegCrest))
      const crestRight = (repSec && (repSec.crestRight != null || repSec.rightCrest != null))
        ? Number(repSec.crestRight != null ? repSec.crestRight : repSec.rightCrest)
        : (seg.segActualCrest != null || seg.segDesignCrest != null ? fallbackSegCrest : (activeSt ? activeSt.crestRight : fallbackSegCrest))
      const minCrest = Math.min(crestLeft, crestRight)
      // 3) 以代表水位站实测水位对比其关联断面的警戒/保证/有效堤顶阈值判定堤防段风险
      const meta = M.leveeRiskMeta ? M.leveeRiskMeta(level, warn, ensure, minCrest) : { risk: '低风险', color: '#165DFF', tagColor: 'arcoblue', ruleText: '低于警戒水位' }

      // 4) 地图折线：静态字典命中优先；新增/自定义堤段按关联断面与代表站坐标自动生成沿河折线兜底
      let coords = (GEO.leveeLines && Array.isArray(GEO.leveeLines[seg.key]) && GEO.leveeLines[seg.key].length)
        ? GEO.leveeLines[seg.key].slice()
        : []
      const repCoord = (activeSt && activeSt.coord)
        || (rawRepRec ? validYuyaoCoord(rawRepRec.lat, rawRepRec.lng, null) : null)
        || (repSec && repSec.coord)
        || null
      if (!coords.length) {
        const anchorPts = []
        const pushPt = (pt) => {
          if (!Array.isArray(pt) || pt.length < 2) return
          const la = Number(pt[0])
          const ln = Number(pt[1])
          if (!Number.isFinite(la) || !Number.isFinite(ln)) return
          if (!anchorPts.some((p) => Math.abs(p[0] - la) < 1e-4 && Math.abs(p[1] - ln) < 1e-4)) {
            anchorPts.push([la, ln])
          }
        }
        secChecks.forEach((sc) => pushPt(sc.coord))
        pushPt(repCoord)
        if (anchorPts.length >= 2) {
          anchorPts.sort((a, b) => a[1] - b[1])
          if (anchorPts.length === 2) {
            const mid = [
              round((anchorPts[0][0] + anchorPts[1][0]) / 2 + 0.0022, 6),
              round((anchorPts[0][1] + anchorPts[1][1]) / 2, 6),
            ]
            coords = [anchorPts[0], mid, anchorPts[1]]
          } else {
            coords = anchorPts
          }
        } else if (anchorPts.length === 1) {
          const [la, ln] = anchorPts[0]
          coords = [
            [round(la + 0.0028, 6), round(ln - 0.0095, 6)],
            [round(la + 0.0008, 6), round(ln, 6)],
            [round(la - 0.0024, 6), round(ln + 0.0095, 6)],
          ]
        }
      }
      const midCoord = coords.length
        ? coords[Math.floor(coords.length / 2)]
        : (repCoord || [30.03, 121.18])

      return {
        ...seg,
        stationKey: activeSt ? activeSt.key : '',
        stationCode: repCode,
        stationName: repName,
        repSectionKey: repSec ? repSec.key : '',
        repSectionCode: repSec ? repSec.code : '',
        repSectionName: repSec ? (repSec.shortName || repSec.name) : '',
        level: round(level, 2),
        warn: round(warn, 2),
        ensure: round(ensure, 2),
        crestLeft: round(crestLeft, 2),
        crestRight: round(crestRight, 2),
        minCrest: round(minCrest, 2),
        freeboard: round(minCrest - level, 2),
        risk: meta.risk,
        riskTagColor: meta.tagColor || (meta.risk === '重大风险' ? 'red' : meta.risk === '较大风险' ? 'orange' : meta.risk === '一般风险' ? 'gold' : 'arcoblue'),
        color: meta.color,
        ruleText: meta.ruleText || '',
        secChecks,
        coords,
        coord: midCoord,
      }
    })
  }

  // 10. 视频监控 / 无人机 / 机场（全量同步自 VideoStore）
  function buildMedia() {
    let videos = []
    let drones = []
    let docks = []
    if (global.VideoStore && typeof global.VideoStore.load === 'function') {
      const vStore = global.VideoStore.load()
      const cams = Array.isArray(vStore && vStore.cameras) ? vStore.cameras : []
      videos = cams
        .filter((cam) => cam && cam.status !== 'disabled' && cam.isFrontendVisible !== false)
        .map((cam) => {
          const online = cam.onlineStatus === 'online'
          const grpParts = [cam.townshipName, cam.objectName].filter(Boolean)
          return {
            key: cam.id,
            id: cam.id,
            name: cam.videoName,
            group: grpParts.join(' · ') || cam.orgName || '视频监控',
            objectType: cam.objectType || '',
            objectId: cam.objectId != null ? String(cam.objectId) : '',
            objectName: cam.objectName || '',
            bindings: typeof global.VideoStore.cameraBindings === 'function' ? global.VideoStore.cameraBindings(cam) : [],
            stationCodes: Array.isArray(cam.stationCodes) ? cam.stationCodes.slice() : [],
            category: cam.category || '',
            ptz: Boolean(cam.capabilities && cam.capabilities.ptz),
            online,
            coord: validYuyaoCoord(cam.latitude, cam.longitude, [30.032, 121.185]),
            scene: cam.remark || cam.category || cam.objectName || '实时监控画面',
            kind: 'video',
            status: online ? '在线' : '离线',
            color: online ? '#009A29' : '#86909C',
          }
        })
      const storeDrones = Array.isArray(vStore && vStore.drones) ? vStore.drones : []
      drones = storeDrones.map((dr) => {
        const online = dr.online !== false
        const flying = Boolean(online && dr.flying)
        return {
          key: dr.id || dr.key,
          id: dr.id || dr.key,
          name: dr.name,
          group: dr.group || '无人机巡检',
          online,
          flying,
          battery: dr.battery != null ? dr.battery : 0,
          alt: dr.alt != null ? dr.alt : 0,
          speed: dr.speed != null ? dr.speed : 0,
          route: dr.route || dr.task || '',
          dockId: dr.dockId || '',
          coord: validYuyaoCoord(dr.latitude, dr.longitude, [30.038, 121.154]),
          status: dr.status || (flying ? '巡航中' : (online ? '机场待命' : '离线')),
          color: online ? (flying ? '#0FC6C2' : '#165DFF') : '#86909C',
        }
      })
      const storeDocks = Array.isArray(vStore && vStore.docks) ? vStore.docks : []
      docks = storeDocks.map((dk) => ({
        ...dk,
        key: dk.id,
        coord: validYuyaoCoord(dk.latitude, dk.longitude, [30.039, 121.156]),
      }))
    }
    if (!videos.length) {
      videos = (GEO.videos && GEO.videos.length ? GEO.videos : [
        { key: 'v-smh-dam', name: '四明湖坝顶全景', group: '四明湖水库', online: true, coord: [29.9515, 121.0492], scene: '水库大坝全景巡检' },
        { key: 'v-hqj', name: '侯青江闸站上层', group: '重点关注', online: true, coord: [30.0495, 121.1712], scene: '城区节制闸内外水情' },
        { key: 'v-ss', name: '蜀山大闸枪机', group: '姚西北水闸所', online: true, coord: [30.0252, 121.2263], scene: '姚江干流闸下消能区' },
      ]).map((v) => ({
        ...v,
        kind: 'video',
        status: v.online ? '在线' : '离线',
        color: v.online ? '#009A29' : '#86909C',
      }))
    }
    if (!drones.length) {
      drones = [
        { key: 'drone-1', id: 'drone-1', name: '1号无人机 · 姚江城区段巡航', group: '四明山—余姚干流', online: true, flying: true, battery: 78, alt: 120, speed: 8.2, route: '余姚城区 → 蜀山大闸 → 丈亭', coord: [30.0376, 121.1542], status: '巡航中', color: '#0FC6C2' },
        { key: 'drone-smh', id: 'drone-smh', name: '2号无人机 · 四明湖库岸复核', group: '四明湖库区', online: true, flying: true, battery: 64, alt: 86, speed: 6.4, route: '大坝右岸 → 梁弄溢洪道', coord: [29.9682, 121.0784], status: '巡航中', color: '#0FC6C2' },
        { key: 'drone-standby', id: 'drone-standby', name: '3号无人机 · 北排二通道备勤机', group: '姚西北排涝', online: true, flying: false, battery: 100, alt: 0, speed: 0, route: '陶家路闸 — 临海浦闸备飞', coord: [30.238, 120.976], status: '机场待命', color: '#165DFF' },
        { key: 'drone-south', id: 'drone-south', name: '4号无人机 · 南岸险段监测机', group: '姚江下游堤防', online: false, flying: false, battery: 42, alt: 0, speed: 0, route: '北渡 — 慈江大闸', coord: [29.918, 121.452], status: '离线', color: '#86909C' },
      ]
    }
    return { videos, drones, docks }
  }

  // 11. 应急资源（严格读取 EmergencyObjectStore 真实台账字段，绝不虚构无来源字段）
  function resolveAdminRegionName(codeOrName) {
    if (!codeOrName) return '余姚市'
    const s = String(codeOrName).trim()
    const legacyMap = {
      '330281001': '梨洲街道', '330281002': '凤山街道', '330281003': '兰江街道',
      '330281004': '阳明街道', '330281005': '低塘街道', '330281006': '朗霞街道',
      '330281007': '小曹娥镇', '330281008': '泗门镇',   '330281009': '马渚镇',
      '330281010': '牟山镇',   '330281011': '丈亭镇',   '330281012': '三七市镇',
      '330281013': '河姆渡镇', '330281014': '大隐镇',   '330281015': '陆埠镇',
      '330281016': '梁弄镇',   '330281017': '大岚镇',   '330281018': '四明山镇',
      '330281019': '临山镇',   '330281020': '黄家埠镇', '330281021': '陆埠镇',
    }
    if (legacyMap[s]) return legacyMap[s]
    const towns = (global.SpatialArchive && global.SpatialArchive.data && global.SpatialArchive.data.townships) || []
    const hit = towns.find((t) => String(t.code) === s || t.name === s)
    return hit ? hit.name : s
  }

  function buildEmergency() {
    const store = global.EmergencyObjectStore
    const raw = store && typeof store.load === 'function' ? store.load() : {}

    const warehouses = (raw.warehouse || []).map((w, i) => ({
      id: w.id || ('wh-' + (i + 1)),
      key: w.id || ('wh-' + (i + 1)),
      code: w.id || `wh-${i + 1}`,
      kind: 'warehouse',
      subType: '物资仓库',
      kindLabel: '物资仓库',
      name: w.name || '',
      warehouseType: w.type || '',
      city: w.city || '余姚市',
      town: w.town || '',
      basin: w.basin || '',
      region: w.town || w.city || '余姚市',
      lat: w.lat || '',
      lng: w.lng || '',
      status: w.basin || '在册',
      color: '#165DFF',
      coord: validYuyaoCoord(w.lat, w.lng, [29.83, 121.13]),
    }))

    const shelters = (raw.shelter || []).map((s, i) => ({
      id: s.id || ('sh-' + (i + 1)),
      key: s.id || ('sh-' + (i + 1)),
      code: s.id || `sh-${i + 1}`,
      kind: 'shelter',
      subType: '避灾点',
      kindLabel: '避灾点',
      name: s.name || '',
      town: s.town || '',
      basin: s.basin || '',
      region: s.town || '余姚市',
      manager: s.manager || '',
      phone: s.phone || '',
      lat: s.lat || '',
      lng: s.lng || '',
      status: s.basin || '在册',
      color: '#00B42A',
      coord: validYuyaoCoord(s.lat, s.lng, [29.92, 121.25]),
    }))

    const floodLabel = (store && store.TYPES && store.TYPES.flood && store.TYPES.flood.label) || '易涝点'
    const floods = (raw.flood || []).map((item, idx) => {
      const lv = item.level || '中'
      const col = lv === '高' ? '#F53F3F' : (lv === '中' ? '#FF7D00' : '#165DFF')
      return {
        id: `fl-pt-${item.id || idx}`,
        key: `fl-pt-${item.id || idx}`,
        code: item.code || item.id || '',
        kind: 'flood',
        rawType: 'flood',
        subType: floodLabel,
        kindLabel: floodLabel,
        name: item.name || '',
        town: item.town || '',
        basin: item.basin || '',
        region: item.town || '',
        floodKind: item.kind || '',
        riskLevel: lv,
        manager: item.manager || '',
        phone: item.phone || '',
        lat: item.lat || '',
        lng: item.lng || '',
        status: `${lv}风险`,
        color: col,
        coord: validYuyaoCoord(item.lat, item.lng, [30.04, 121.15]),
      }
    })

    const keyTypes = ['plant', 'school', 'hospital', 'government', 'nursing', 'power', 'hazard']
    const keyobjs = []
    keyTypes.forEach((tKey) => {
      const label = (store && store.TYPES && store.TYPES[tKey] && store.TYPES[tKey].label) || tKey
      ;(raw[tKey] || []).forEach((item, idx) => {
        const townName = resolveAdminRegionName(item.region)
        const elev = (item.elevation !== '' && item.elevation != null && Number.isFinite(Number(item.elevation))) ? Number(item.elevation) : null
        const lowElev = elev != null && elev <= 2.2
        keyobjs.push({
          id: `ko-${tKey}-${item.id || idx}`,
          key: `ko-${tKey}-${item.id || idx}`,
          code: item.code || item.id || '',
          kind: 'keyobj',
          rawType: tKey,
          subType: label,
          kindLabel: label,
          name: item.name || '',
          regionCode: item.region || '',
          town: townName,
          region: townName,
          elevation: elev,
          lat: item.lat || '',
          lng: item.lng || '',
          status: elev != null ? `高程 ${elev.toFixed(2)}m` : '在册',
          color: lowElev ? '#FF7D00' : '#722ED1',
          coord: validYuyaoCoord(item.lat, item.lng, [30.03, 121.16]),
        })
      })
    })
    return { warehouses, shelters, floods, keyobjs }
  }

  function buildRiskItems(data) {
    const risks = []
    data.reservoirs.forEach((r) => {
      if (r.online === false) return
      if (r.status === '超设计' || r.status === '超汛限') {
        const high = r.status === '超设计'
        risks.push({
          id: `risk-res-${r.key}`,
          severity: high ? 'high' : 'warn',
          severityRank: high ? 1 : 2,
          levelLabel: high ? '高险' : '超限',
          tagColor: high ? 'red' : 'orange',
          category: '水库',
          kind: 'reservoir',
          key: r.key,
          name: r.name,
          metric: `${r.level.toFixed(2)}m（${r.diffFlood >= 0 ? '+' : ''}${r.diffFlood.toFixed(2)}m）`,
          detail: `${r.status} · 出库 ${r.outflow}m³/s · 蓄水率 ${r.storagePct}%`,
          coord: r.coord,
        })
      }
    })
    data.rivers.forEach((rv) => {
      if (rv.online === false) return
      if (rv.status === '超保证' || rv.status === '超警戒') {
        const high = rv.status === '超保证'
        risks.push({
          id: `risk-rv-${rv.key}`,
          severity: high ? 'high' : 'warn',
          severityRank: high ? 1 : 2,
          levelLabel: rv.status,
          tagColor: high ? 'red' : 'orange',
          category: '河道站',
          kind: 'river',
          key: rv.key,
          name: `${rv.name}站`,
          metric: `${rv.level.toFixed(2)}m（警 ${rv.warn}m）`,
          detail: `${rv.river} · 距堤顶 ${rv.freeboard}m`,
          coord: rv.coord,
        })
      }
    })
    data.levees.forEach((lv) => {
      if (lv.risk !== '低风险') {
        const high = lv.risk === '重大风险' || lv.risk === '较大风险'
        risks.push({
          id: `risk-lv-${lv.key}`,
          severity: high ? 'high' : 'warn',
          severityRank: lv.risk === '重大风险' ? 1 : (lv.risk === '较大风险' ? 2 : 3),
          levelLabel: lv.risk,
          tagColor: lv.riskTagColor,
          category: '堤防',
          kind: 'levee',
          key: lv.key,
          name: lv.name,
          metric: `水位 ${lv.level.toFixed(2)}m / 距堤顶 ${lv.freeboard}m`,
          detail: `${lv.lengthKm}km · ${lv.levelGrade}（${lv.standard}）`,
          coord: lv.coord,
        })
      }
    })
    data.rains.forEach((rn) => {
      if (rn.online === false) return
      if (rn.rain24h >= 100 || rn.rain1h >= 30) {
        const high = rn.rain24h >= 100 && rn.rain1h >= 30
        risks.push({
          id: `risk-rn-${rn.key}`,
          severity: high ? 'high' : 'warn',
          severityRank: high ? 1 : 3,
          levelLabel: rn.rain1h >= 30 ? '短时强雨' : '暴雨预警',
          tagColor: high ? 'red' : 'orange',
          category: '雨量站',
          kind: 'rain',
          key: rn.key,
          name: rn.name,
          metric: `24h ${rn.rain24h}mm`,
          detail: `${rn.region} · 1h ${rn.rain1h}mm（峰 ${rn.max1h}mm）`,
          coord: rn.coord,
        })
      }
    })
    data.tides.forEach((td) => {
      if (td.online === false) return
      if (!td.canDrain) {
        risks.push({
          id: `risk-td-${td.key}`,
          severity: 'warn',
          severityRank: 4,
          levelLabel: '外潮顶托',
          tagColor: 'orange',
          category: '潮位站',
          kind: 'tide',
          key: td.key,
          name: td.name,
          metric: `潮位 ${td.tideLevel.toFixed(2)}m（内河 ${td.innerLevel.toFixed(2)}m）`,
          detail: td.nextWindow,
          coord: td.coord,
        })
      }
    })
    ;(data.floods || []).filter((k) => k.riskLevel === '高').forEach((ko) => {
      risks.push({
        id: `risk-ko-${ko.key}`,
        severity: 'warn',
        severityRank: 4,
        levelLabel: '高风险易涝',
        tagColor: 'red',
        category: ko.subType || '易涝点',
        kind: 'flood',
        key: ko.key,
        name: ko.name,
        metric: ko.town || ko.region,
        detail: `${ko.floodKind || '易涝点'} · ${ko.basin || ''}`.trim(),
        coord: ko.coord,
      })
    })
    risks.sort((a, b) => a.severityRank - b.severityRank)
    return risks
  }

  function buildAnalytics(data) {
    const resTotalCap = round(data.reservoirs.reduce((s, r) => s + r.totalCap, 0), 0)
    const resTotalStorage = round(data.reservoirs.reduce((s, r) => s + r.storage, 0), 1)
    const resInflow = round(data.reservoirs.reduce((s, r) => s + (r.inflow != null ? r.inflow : 0), 0), 1)
    const resOutflow = round(data.reservoirs.reduce((s, r) => s + (r.outflow != null ? r.outflow : 0), 0), 1)
    const resOverLimit = data.reservoirs.filter((r) => r.status === '超汛限').length
    const resOverDesign = data.reservoirs.filter((r) => r.status === '超设计').length

    const rvOverEnsure = data.rivers.filter((r) => r.online !== false && r.status === '超保证').length
    const rvOverWarn = data.rivers.filter((r) => r.online !== false && r.status === '超警戒').length
    const rvOffline = data.rivers.filter((r) => r.online === false).length
    const rvMax = data.rivers.reduce((a, b) => (b.level > a.level ? b : a), data.rivers[0])
    const rvMinFree = data.rivers.reduce((a, b) => (b.freeboard < a.freeboard ? b : a), data.rivers[0])

    const secOverEnsure = data.sections.filter((s) => s.status === '超保证').length
    const secOverWarn = data.sections.filter((s) => s.status === '超警戒').length
    const secMinFree = data.sections.reduce((a, b) => (b.freeboard < a.freeboard ? b : a), data.sections[0])

    const flTotal = round(data.flows.reduce((s, f) => s + f.flow, 0), 1)
    const flWarn = data.flows.filter((f) => f.online !== false && f.status === '流量预警').length
    const flMax = data.flows.reduce((a, b) => (b.flow > a.flow ? b : a), data.flows[0])

    const lvTotalKm = round(data.levees.reduce((s, l) => s + l.lengthKm, 0), 1)
    const lvRiskCnt = data.levees.filter((l) => l.risk !== '低风险').length
    const lvMinFree = data.levees.reduce((a, b) => (b.freeboard < a.freeboard ? b : a), data.levees[0])
    const lvGrades = [
      { name: '重大风险', short: '重大', color: '#F53F3F', rule: '水位达或超有效堤顶' },
      { name: '较大风险', short: '较大', color: '#FF7D00', rule: '超保证水位未达堤顶' },
      { name: '一般风险', short: '一般', color: '#F7BA1E', rule: '超警戒水位未达保证' },
      { name: '低风险', short: '低风险', color: '#165DFF', rule: '低于警戒水位' },
    ].map((g) => {
      const hits = data.levees.filter((l) => l.risk === g.name)
      return { ...g, count: hits.length, lengthKm: round(hits.reduce((s, l) => s + l.lengthKm, 0), 1) }
    })

    const rnMax24 = data.rains.reduce((a, b) => (b.rain24h > a.rain24h ? b : a), data.rains[0])
    const rnMax1h = data.rains.reduce((a, b) => (b.rain1h > a.rain1h ? b : a), data.rains[0])
    const rnTopZone = data.zoneRainStats.reduce((a, b) => (b.avg24h > a.avg24h ? b : a), data.zoneRainStats[0])

    const gOpen = data.gates.filter((g) => g.online !== false && g.isOpen).length
    const gOffline = data.gates.filter((g) => g.online === false).length
    const gOpenHoles = data.gates.reduce((s, g) => s + g.openHoles, 0)
    const gTotalHoles = data.gates.reduce((s, g) => s + g.totalHoles, 0)
    const gFlow = round(data.gates.reduce((s, g) => s + g.flow, 0), 0)
    const gDesign = round(data.gates.reduce((s, g) => s + g.designFlow, 0), 0)

    const pKeyRun = data.pumps.filter((p) => p.online !== false && p.running).length
    const pKeyUnits = data.pumps.reduce((s, p) => s + p.units, 0)
    const pKeyTotalUnits = data.pumps.reduce((s, p) => s + p.totalUnits, 0)
    const pKeyFlow = round(data.pumps.reduce((s, p) => s + p.flow, 0), 1)
    const pKeyDesign = round(data.pumps.reduce((s, p) => s + p.designFlow, 0), 0)
    const pAllRun = data.allPumps.filter((p) => p.online !== false && p.running).length
    const pAllOffline = data.allPumps.filter((p) => p.online === false).length
    const pAllFlow = round(data.allPumps.reduce((s, p) => s + p.flow, 0), 1)
    const boundaryStationCodes = new Set(
      getLiveStations()
        .filter((s) => s && s.code && s.boundary === 'yes')
        .map((s) => String(s.code))
    )
    const fallbackBoundaryPumpKeys = new Set(['p-tjl', 'p-sm', 'p-lah', 'p-sy', 'p-cj'])
    const isBoundaryPump = (p) => {
      if (!p) return false
      if (p.archiveId && global.EngineeringArchive && typeof global.EngineeringArchive.monitorBindingsOf === 'function') {
        const bindings = global.EngineeringArchive.monitorBindingsOf(p.archiveId) || []
        const flowHit = bindings.find((b) => b && b.role === 'pump-flow')
        if (flowHit && flowHit.code) return boundaryStationCodes.has(String(flowHit.code))
        if (bindings.some((b) => b && b.code && boundaryStationCodes.has(String(b.code)))) return true
      }
      return fallbackBoundaryPumpKeys.has(p.key)
    }
    data.allPumps.forEach((p) => { p.isBoundary = isBoundaryPump(p) })
    const boundaryPumps = data.allPumps.filter((p) => p.isBoundary)
    data.gates.forEach((g) => {
      let bFlag = Boolean(g.hasTide)
      if (g.archiveId && global.EngineeringArchive && typeof global.EngineeringArchive.monitorBindingsOf === 'function') {
        const bindings = global.EngineeringArchive.monitorBindingsOf(g.archiveId) || []
        const flowHit = bindings.find((b) => b && b.role === 'sluice-flow')
        if (flowHit && flowHit.code) bFlag = boundaryStationCodes.has(String(flowHit.code))
        else if (bindings.some((b) => b && b.code && boundaryStationCodes.has(String(b.code)))) bFlag = true
      }
      g.isBoundary = bFlag
    })
    const pBoundaryTotal = boundaryPumps.length
    const pBoundaryRun = boundaryPumps.filter((p) => p.online !== false && p.running).length
    const pBoundaryFlow = round(boundaryPumps.reduce((s, p) => s + (p.online !== false && p.running ? p.flow : 0), 0), 1)

    const tdCanDrain = data.tides.filter((t) => t.online !== false && t.canDrain).length
    const tdOffline = data.tides.filter((t) => t.online === false).length
    const tdBlocked = data.tides.length - tdCanDrain - tdOffline
    const tdMax = data.tides.reduce((a, b) => (b.tideLevel > a.tideLevel ? b : a), data.tides[0])
    const tdBestDiff = data.tides.reduce((a, b) => (b.headDiff > a.headDiff ? b : a), data.tides[0])

    const vidOn = data.videos.filter((v) => v.online).length
    const drFly = data.drones.filter((d) => d.flying).length
    const drAvgBat = data.drones.length ? Math.round(data.drones.reduce((s, d) => s + d.battery, 0) / data.drones.length) : 0
    const floodList = data.floods || []
    const emTotal = data.warehouses.length + data.shelters.length + floodList.length + data.keyobjs.length
    const emHighFlood = floodList.filter((k) => k.riskLevel === '高').length
    const emLowElev = data.keyobjs.filter((k) => k.elevation != null && k.elevation <= 2.2).length
    const emAlert = emHighFlood + emLowElev

    return {
      reservoir: {
        total: data.reservoirs.length,
        totalStorage: resTotalStorage,
        totalCap: resTotalCap,
        storagePct: resTotalCap > 0 ? round((resTotalStorage / resTotalCap) * 100, 1) : 0,
        overLimit: resOverLimit,
        overDesign: resOverDesign,
        normal: data.reservoirs.length - resOverLimit - resOverDesign,
        totalInflow: resInflow,
        totalOutflow: resOutflow,
        netInflow: round(resInflow - resOutflow, 1),
      },
      river: {
        total: data.rivers.length,
        overEnsure: rvOverEnsure,
        overWarn: rvOverWarn,
        offline: rvOffline,
        normal: data.rivers.length - rvOverEnsure - rvOverWarn - rvOffline,
        maxName: rvMax ? rvMax.name : '—',
        maxLevel: rvMax ? rvMax.level : 0,
        minFreeName: rvMinFree ? rvMinFree.name : '—',
        minFree: rvMinFree ? rvMinFree.freeboard : 0,
      },
      section: {
        total: data.sections.length,
        overEnsure: secOverEnsure,
        overWarn: secOverWarn,
        normal: data.sections.length - secOverEnsure - secOverWarn,
        minFreeName: secMinFree ? secMinFree.shortName || secMinFree.name : '—',
        minFree: secMinFree ? secMinFree.freeboard : 0,
      },
      flow: {
        total: data.flows.length,
        warnCnt: flWarn,
        totalFlow: flTotal,
        maxName: flMax ? flMax.name : '—',
        maxFlow: flMax ? flMax.flow : 0,
      },
      levee: {
        total: data.levees.length,
        totalKm: lvTotalKm,
        riskCnt: lvRiskCnt,
        minFreeName: lvMinFree ? lvMinFree.name : '—',
        minFree: lvMinFree ? lvMinFree.freeboard : 0,
        grades: lvGrades,
      },
      rain: {
        keyTotal: data.rains.length,
        allTotal: data.allRains.length,
        avg24h: round(data.rains.reduce((s, r) => s + r.rain24h, 0) / Math.max(1, data.rains.length), 1),
        h1Cnt: data.rains.filter((r) => r.rain1h >= 30).length,
        h3Cnt: data.rains.filter((r) => r.rain3h >= 50).length,
        h24Cnt: data.rains.filter((r) => r.rain24h >= 100).length,
        max24Name: rnMax24 ? rnMax24.name : '—',
        max24Val: rnMax24 ? rnMax24.rain24h : 0,
        max1hName: rnMax1h ? rnMax1h.name : '—',
        max1hVal: rnMax1h ? rnMax1h.rain1h : 0,
        topZone: rnTopZone ? `${rnTopZone.zone}（${rnTopZone.avg24h}mm）` : '—',
      },
      gate: {
        total: data.gates.length,
        openCnt: gOpen,
        closeCnt: data.gates.length - gOpen - gOffline,
        offlineCnt: gOffline,
        openHoles: gOpenHoles,
        totalHoles: gTotalHoles,
        totalFlow: gFlow,
        utilPct: gDesign > 0 ? round((gFlow / gDesign) * 100, 1) : 0,
      },
      pump: {
        keyTotal: data.pumps.length,
        keyRunCnt: pKeyRun,
        keyUnits: pKeyUnits,
        keyTotalUnits: pKeyTotalUnits,
        keyFlow: pKeyFlow,
        keyUtilPct: pKeyDesign > 0 ? round((pKeyFlow / pKeyDesign) * 100, 1) : 0,
        allTotal: data.allPumps.length,
        allRunCnt: pAllRun,
        allStopCnt: data.allPumps.length - pAllRun - pAllOffline,
        allOfflineCnt: pAllOffline,
        allFlow: pAllFlow,
        boundaryTotal: pBoundaryTotal,
        boundaryRunCnt: pBoundaryRun,
        boundaryFlow: pBoundaryFlow,
      },
      tide: {
        total: data.tides.length,
        canDrain: tdCanDrain,
        blocked: tdBlocked,
        offlineCnt: tdOffline,
        maxName: tdMax ? tdMax.name : '—',
        maxTide: tdMax ? tdMax.tideLevel : 0,
        bestDiffName: tdBestDiff ? tdBestDiff.name : '—',
        bestDiff: tdBestDiff ? tdBestDiff.headDiff : 0,
      },
      media: {
        videoTotal: data.videos.length,
        videoOnline: vidOn,
        videoOnlinePct: data.videos.length ? Math.round((vidOn / data.videos.length) * 100) : 0,
        droneTotal: data.drones.length,
        droneFlying: drFly,
        droneAvgBat: drAvgBat,
        emTotal,
        emWh: data.warehouses.length,
        emSh: data.shelters.length,
        emFlood: floodList.length,
        emKo: data.keyobjs.length,
        emAlert,
      },
    }
  }

  function latestValueOfType(item, type) {
    if (!item) return null
    if (type === 'rain') return item.rain1h != null ? `${Number(item.rain1h).toFixed(1)} mm` : (item.rain24h != null ? `${Number(item.rain24h).toFixed(1)} mm` : '—')
    if (type === 'level') {
      const v = item.tideLevel != null ? item.tideLevel : item.level
      return v != null ? `${Number(v).toFixed(2)} m` : '—'
    }
    if (type === 'flow') return item.flow != null ? `${Number(item.flow).toFixed(1)} m³/s` : '—'
    if (type === 'velocity') return item.velocity != null ? `${Number(item.velocity).toFixed(2)} m/s` : '—'
    return '—'
  }

  function enrichStationsWithRegistry(core, stationByCode) {
    const arcApi = global.EngineeringArchive
    const flowByCode = {}
    const flowByRiverKey = {}
    core.flows.forEach((f) => {
      if (f.code) flowByCode[String(f.code)] = f
      if (f.riverKey) flowByRiverKey[f.riverKey] = f
    })
    const riverByCode = {}
    const riverByKey = {}
    core.rivers.forEach((r) => {
      if (r.code) riverByCode[String(r.code)] = r
      riverByKey[r.key] = r
    })
    const rainByCode = {}
    core.allRains.forEach((rn) => {
      if (rn.code) rainByCode[String(rn.code)] = rn
    })

    const applyCommon = (item, fallbackTypes) => {
      const code = String(item.code || '')
      const rec = stationByCode[code] || matchImportedStation(code || item.name, Object.values(stationByCode))
      const linkedFlow = flowByCode[code] || (item.key && flowByRiverKey[item.key]) || null
      const linkedRiver = riverByCode[code] || (item.riverKey && riverByKey[item.riverKey]) || (item.innerKey && riverByKey[item.innerKey]) || null
      const linkedRain = rainByCode[code] || null

      // 补齐同址水位 / 流量 / 雨量互补指标
      if (linkedFlow && item !== linkedFlow) {
        if (item.flow == null) item.flow = linkedFlow.flow
        if (item.warnFlow == null) item.warnFlow = linkedFlow.warnFlow
        if (item.flowDelta24h == null) item.flowDelta24h = linkedFlow.delta24h
      }
      if (linkedRiver && item !== linkedRiver) {
        if (item.warn == null) item.warn = linkedRiver.warn
        if (item.ensure == null) item.ensure = linkedRiver.ensure
        if (item.crestLeft == null) item.crestLeft = linkedRiver.crestLeft
        if (item.crestRight == null) item.crestRight = linkedRiver.crestRight
        if (item.minCrest == null) item.minCrest = linkedRiver.minCrest
        if (item.bed == null) item.bed = linkedRiver.bed
        if (item.freeboard == null) item.freeboard = linkedRiver.freeboard
        if (!item.sectionCode) item.sectionCode = linkedRiver.sectionCode
        if (!item.sectionKey) item.sectionKey = linkedRiver.sectionKey
        if (!item.sectionName) item.sectionName = linkedRiver.sectionName
      }
      if (linkedRain && item !== linkedRain) {
        if (item.rain1h == null) item.rain1h = linkedRain.rain1h
        if (item.rain3h == null) item.rain3h = linkedRain.rain3h
        if (item.rain24h == null) item.rain24h = linkedRain.rain24h
        if (item.max1h == null) item.max1h = linkedRain.max1h
        if (!item.max1hTime) item.max1hTime = linkedRain.max1hTime
      }

      // 若测站台账已维护关联断面，优先同步断面特征值
      if (rec && rec.sectionKey) {
        const secMeta = sectionMetaByKey(rec.sectionKey)
        if (secMeta) {
          item.sectionKey = secMeta.key
          item.sectionCode = secMeta.code
          item.sectionName = `${secMeta.name}断面`
          if (secMeta.water && secMeta.water.warn != null) item.warn = Number(secMeta.water.warn)
          if (secMeta.water && secMeta.water.ensure != null) item.ensure = Number(secMeta.water.ensure)
          if (secMeta.leftCrest != null) item.crestLeft = Number(secMeta.leftCrest)
          if (secMeta.rightCrest != null) item.crestRight = Number(secMeta.rightCrest)
          if (item.crestLeft != null && item.crestRight != null) item.minCrest = Math.min(item.crestLeft, item.crestRight)
          if (secMeta.bed != null) item.bed = Number(secMeta.bed)
          if (item.minCrest != null && item.level != null) item.freeboard = round(item.minCrest - item.level, 2)
        }
      }

      // 测项并集与启用/关闭联动：localEdited 为真时严格尊重台账启用状态
      const recPoints = rec ? enabledPointTypesOf(rec) : []
      let pointTypes = []
      if (rec && rec.localEdited) {
        pointTypes = recPoints
      } else {
        const merged = new Set(recPoints.concat(fallbackTypes || []))
        if (linkedFlow && item.flow != null) merged.add('flow')
        if (linkedRiver && item.level != null) merged.add('level')
        if (linkedRain && item.rain1h != null) merged.add('rain')
        pointTypes = POINT_ORDER.filter((t) => merged.has(t))
      }

      if (pointTypes.indexOf('velocity') !== -1 && item.velocity == null) {
        const h = hashNum(code || item.name)
        item.velocity = round(0.45 + ((h % 140) / 100), 2)
      }

      // 补充通道设备表（缺失时按生效测项生成只读通道示意）
      const devices = (rec && Array.isArray(rec.devices) && rec.devices.length)
        ? rec.devices.map((d) => ({ ...d }))
        : pointTypes.map((t, ti) => ({
            uid: `auto-${code || item.key}-${t}`,
            name: `${item.name} · ${POINT_META[t].label}`,
            sid: code ? `SID-${code}-0${ti + 1}` : '',
            adopted: 'yes',
            role: 'main',
            type: t,
            index: t === 'rain' ? '5分钟' : '1小时',
          }))

      const videos = rec ? resolveVideos(rec.videos, rec.code, rec.name, rec.videoStoreSynced) : []
      const relatedStations = rec && Array.isArray(rec.relatedStations) ? rec.relatedStations.slice() : []
      const engineerings = (arcApi && typeof arcApi.engineeringsForStation === 'function' && code)
        ? arcApi.engineeringsForStation(code)
        : []

      item.stationRecord = rec || null
      item.pointTypes = pointTypes
      item.categories = categoriesOfStation(rec, pointTypes)
      item.devices = devices
      item.videos = videos
      item.hasVideo = item.hasVideo || videos.length > 0
      item.relatedStations = relatedStations
      item.engineerings = engineerings
      item.town = (rec && rec.town) || item.town || ''
      item.basin = (rec && rec.basin) || item.basin || item.region || ''
      item.river = item.river || (rec && rec.river) || ({ 上姚江: '姚江干流', 下姚江: '姚江干流', 姚西北区: '陶家路江', 西上河区: '西上河', 南部山区: '梁弄溪', 四明山区: '四明溪' }[item.basin]) || ''
      item.visible = (rec && rec.visible) || 'show'
      item.appVisible = rec ? rec.appVisible !== false : true
    }

    core.allRivers.forEach((r) => applyCommon(r, ['level']))
    core.allFlows.forEach((f) => applyCommon(f, ['level', 'flow']))
    core.allTides.forEach((t) => applyCommon(t, ['level']))
    core.allRainsRaw.forEach((rn) => applyCommon(rn, ['rain']))
  }

  function buildDataset(nowInput) {
    const now = nowInput ? new Date(nowInput) : new Date()
    const nowTs = now.getTime()
    const liveStations = getLiveStations()
    const stationByCode = {}
    liveStations.forEach((s) => {
      if (s && s.code) stationByCode[String(s.code)] = s
    })

    // 1. 先构建全部多源监测站（保留未过滤隐藏的全量索引用于工程/断面实时数据联动），并先行同步测站台账与断面阈值
    const riverPack = buildRivers()
    const flowPack = buildFlows(stationByCode)
    const tidePack = buildTides(stationByCode)
    const rainPack = buildRains(stationByCode)
    const preStationCore = {
      rivers: riverPack.rivers,
      allRivers: riverPack.allRivers,
      flows: flowPack.flows,
      allFlows: flowPack.allFlows,
      tides: tidePack.tides,
      allTides: tidePack.allTides,
      allRains: rainPack.allRains,
      allRainsRaw: rainPack.allRainsRaw,
    }
    enrichStationsWithRegistry(preStationCore, stationByCode)

    const sections = buildSections(riverPack.allRivers)
    const liveCtx = buildStationLiveIndex(stationByCode, riverPack.allRivers, flowPack.allFlows, tidePack.allTides, rainPack.allRainsRaw)

    // 2. 再构建 4 类工程（水库/水闸/泵站/堤防分段），实时数值完全切到固定角色绑定测站与最新断面阈值
    const reservoirs = buildReservoirs(nowTs, stationByCode, liveCtx)
    const gates = buildGates(liveCtx)
    const pumpPack = buildPumps(liveCtx)
    const levees = buildLevees(riverPack.allRivers, sections, liveCtx, stationByCode)
    const media = buildMedia()
    const emergency = buildEmergency()
    const typhoonTracks = buildTyphoonTracks(nowTs)

    const core = {
      stations: liveStations,
      stationByCode,
      reservoirs,
      rivers: riverPack.rivers,
      allRivers: riverPack.allRivers,
      sections,
      flows: flowPack.flows,
      allFlows: flowPack.allFlows,
      tides: tidePack.tides,
      allTides: tidePack.allTides,
      rains: rainPack.keyRains,
      allRains: rainPack.allRains,
      zoneRainStats: rainPack.zoneRainStats,
      gates,
      pumps: pumpPack.keyPumps,
      allPumps: pumpPack.allPumps,
      levees,
      videos: media.videos,
      drones: media.drones,
      docks: media.docks,
      warehouses: emergency.warehouses,
      shelters: emergency.shelters,
      floods: emergency.floods,
      keyobjs: emergency.keyobjs,
      typhoonTracks,
    }
    const riskItems = buildRiskItems(core)
    const analytics = buildAnalytics(core)

    return {
      updatedAt: fmtDateTime(now),
      nowTs,
      summary: {
        cityAvgRain24h: analytics.rain.avg24h,
        maxRainName: analytics.rain.max24Name,
        maxRain24h: analytics.rain.max24Val,
        resOverCnt: analytics.reservoir.overLimit + analytics.reservoir.overDesign,
        resTotal: analytics.reservoir.total,
        resStoragePct: analytics.reservoir.storagePct,
        resTotalStorage: analytics.reservoir.totalStorage,
        resTotalOutflow: analytics.reservoir.totalOutflow,
        riverWarnCnt: analytics.river.overWarn,
        riverEnsureCnt: analytics.river.overEnsure,
        riverTotal: analytics.river.total,
        leveeRiskCnt: analytics.levee.riskCnt,
        leveeTotal: analytics.levee.total,
        gateOpenCnt: analytics.gate.openCnt,
        gateTotal: analytics.gate.total,
        gateTotalFlow: analytics.gate.totalFlow,
        pumpRunCnt: analytics.pump.keyRunCnt,
        pumpTotal: analytics.pump.keyTotal,
        pumpTotalFlow: analytics.pump.keyFlow,
        tideDrainCnt: analytics.tide.canDrain,
        tideBlockedCnt: analytics.tide.blocked,
        heavyRain1hCnt: analytics.rain.h1Cnt,
        heavyRain3hCnt: analytics.rain.h3Cnt,
        heavyRain24hCnt: analytics.rain.h24Cnt,
        totalDrainFlow: round(analytics.gate.totalFlow + analytics.pump.keyFlow, 0),
        riskTotal: riskItems.length,
        riskHighCnt: riskItems.filter((x) => x.severity === 'high').length,
      },
      riskItems,
      analytics,
      ...core,
    }
  }

  function buildReservoirSeries(r, hours, nowTs) {
    const hCount = Number(hours || 48)
    const end = nowTs || Date.now()
    const out = []
    for (let i = hCount - 1; i >= 0; i -= 1) {
      const dt = new Date(end - i * 3600000)
      const prog = 1 - i / Math.max(1, hCount - 1)
      const wave = Math.sin((hCount - i) * 0.25)
      const rain = round(Math.max(0, (r.maxRain1h * 0.65) * Math.exp(-Math.pow((prog - 0.62) / 0.22, 2)) + wave * 0.9), 1)
      const level = round(r.level - r.delta24h * (1 - prog) * 1.15 + wave * 0.03, 2)
      const inflow = r.inflow != null ? round(Math.max(6, r.inflow * (0.35 + 0.65 * Math.exp(-Math.pow((prog - 0.72) / 0.34, 2))) + wave * 3), 1) : null
      const outflow = r.outflow != null ? round(Math.max(r.minEcoDischarge || 2, r.outflow * (0.45 + 0.55 * prog)), 1) : null
      out.push({ idx: hCount - 1 - i, time: fmtHour(dt), rain, level, inflow, outflow })
    }
    return out
  }

  function buildStationSeries(item, hours, nowTs) {
    const hCount = Number(hours || 48)
    const end = nowTs || Date.now()
    const out = []
    const baseLv = Number(item.level != null ? item.level : (item.tideLevel != null ? item.tideLevel : 2.0))
    const delta = Number(item.delta24h || 0.28)
    const baseFlow = Number(item.flow || 0)
    const baseRain = Number(item.rain1h || (item.rain24h ? item.rain24h / 24 : 2.5))
    const baseVel = item.velocity != null ? Number(item.velocity) : 0.92
    const baseInner = item.innerLevel != null ? Number(item.innerLevel) : null
    const baseSurge = item.surge != null ? Number(item.surge) : 0
    for (let i = hCount - 1; i >= 0; i -= 1) {
      const dt = new Date(end - i * 3600000)
      const prog = 1 - i / Math.max(1, hCount - 1)
      const tideWave = item.tideLevel != null ? Math.sin(i * 0.52) * 0.78 : Math.sin(i * 0.28) * 0.04
      const astro = item.tideLevel != null ? round(baseLv - baseSurge + tideWave, 2) : null
      const level = item.tideLevel != null ? round(astro + baseSurge * (0.7 + 0.3 * prog), 2) : round(baseLv - delta * (1 - prog) + tideWave, 2)
      const innerLevel = baseInner != null ? round(baseInner - 0.18 * (1 - prog) + Math.sin(i * 0.22) * 0.03, 2) : null
      const flow = baseFlow ? round(Math.max(0, baseFlow * (0.55 + 0.45 * prog) + Math.sin(i * 0.32) * 4), 1) : null
      const rain = round(Math.max(0, baseRain * (0.4 + 1.2 * Math.exp(-Math.pow((prog - 0.68) / 0.25, 2))) + Math.cos(i * 0.5) * 0.8), 1)
      const velocity = round(Math.max(0.05, baseVel * (0.72 + 0.28 * prog) + Math.sin(i * 0.35) * 0.08), 2)
      out.push({ idx: hCount - 1 - i, time: fmtHour(dt), level, astro, surge: item.tideLevel != null ? round(level - astro, 2) : null, innerLevel, flow, rain, velocity })
    }
    return out
  }

  function buildWorksSeries(item, kind, hours, nowTs) {
    const hCount = Number(hours || 48)
    const end = nowTs || Date.now()
    const up0 = Number(kind === 'gate' ? item.upLevel : item.curLevel)
    const dn0 = Number(kind === 'gate' ? item.downLevel : item.outLevel)
    const q0 = Number(item.flow || 0)
    const out = []
    for (let i = hCount - 1; i >= 0; i -= 1) {
      const dt = new Date(end - i * 3600000)
      const prog = 1 - i / Math.max(1, hCount - 1)
      const up = round(up0 - 0.22 * (1 - prog) + Math.sin(i * 0.3) * 0.03, 2)
      const dn = round(dn0 + Math.sin(i * 0.5) * 0.36, 2)
      const flow = q0 > 0 ? round(Math.max(0, q0 * (0.65 + 0.35 * prog)), 1) : 0
      const openVal = kind === 'gate' ? (flow > 0 ? item.openHoles : 0) : (flow > 0 ? item.units : 0)
      out.push({ idx: hCount - 1 - i, time: fmtHour(dt), upLevel: up, downLevel: dn, openVal, flow, state: flow > 0 ? (kind === 'gate' ? '开闸' : '运行') : (kind === 'gate' ? '关闸' : '停运') })
    }
    return out
  }

  function buildReservoirHydroSpecs(series, r, stepHours) {
    const step = Math.max(1, Number(stepHours || 1))
    const rows = step === 1 ? series : series.filter((_, idx) => idx === 0 || idx === series.length - 1 || idx % step === 0)
    if (!rows.length) return { rainSpec: null, flowSpec: null, levelSpec: null }

    const timeMap = {}
    rows.forEach((p, i) => { timeMap[i] = p.time })
    const maxI = Math.max(1, rows.length - 1)
    const tickCount = Math.min(7, rows.length)
    const ticks = []
    for (let k = 0; k < tickCount; k += 1) {
      ticks.push(Math.round((k * maxI) / Math.max(1, tickCount - 1)))
    }
    const pLeft = 56
    const pRight = 18

    const rainSpec = {
      type: 'view',
      paddingLeft: pLeft,
      paddingRight: pRight,
      scale: {
        x: { domainMin: 0, domainMax: maxI },
        y: { nice: true, domainMin: 0 },
        color: { domain: ['时段雨量(mm)'], range: ['#165DFF'] },
      },
      axis: { x: false, y: { title: '雨量(mm)', titleFontSize: 10, labelFontSize: 10 } },
      legend: { color: { position: 'top' } },
      children: [
        {
          type: 'interval',
          data: rows.map((p, i) => ({ x: i, time: p.time, value: p.rain, series: '时段雨量(mm)' })),
          encode: { x: 'x', y: 'value', color: 'series' },
          style: { fillOpacity: 0.72, radius: 2 },
          tooltip: { title: (d) => d.time, items: [{ channel: 'y', name: '时段雨量', valueFormatter: (v) => `${v} mm` }] },
        },
      ],
    }
    const flowSpec = (r.hasOutflow && r.outflow != null) ? {
      type: 'view',
      paddingLeft: pLeft,
      paddingRight: pRight,
      scale: {
        x: { domainMin: 0, domainMax: maxI },
        y: { nice: true, domainMin: 0 },
        color: { domain: ['出库流量(m³/s)'], range: ['#165DFF'] },
      },
      axis: { x: false, y: { title: '流量(m³/s)', titleFontSize: 10, labelFontSize: 10 } },
      legend: { color: { position: 'top' } },
      interaction: { tooltip: { shared: true } },
      children: [
        { type: 'line', data: rows.map((p, i) => ({ x: i, time: p.time, value: p.outflow, series: '出库流量(m³/s)' })), encode: { x: 'x', y: 'value', color: 'series' }, style: { lineWidth: 2.2 }, tooltip: { title: (d) => d.time, items: [{ channel: 'y', name: '出库流量', valueFormatter: (v) => `${v} m³/s` }] } },
      ],
    } : null
    const lvValues = rows.map((p) => p.level).concat([r.ctrlLimit || r.floodLimit, r.designLevel])
    const minLv = Math.floor((Math.min(...lvValues) - 0.5) * 2) / 2
    const maxLv = Math.ceil((Math.max(...lvValues) + 0.5) * 2) / 2
    const levelSpec = {
      type: 'view',
      paddingLeft: pLeft,
      paddingRight: pRight,
      scale: {
        x: { domainMin: 0, domainMax: maxI, ticks },
        y: { domainMin: minLv, domainMax: maxLv, nice: true },
        color: { domain: ['实测库水位(m)'], range: ['#165DFF'] },
      },
      axis: {
        x: { title: false, labelFormatter: (v) => timeMap[Math.round(Number(v))] || '', labelAutoRotate: false, labelFontSize: 10 },
        y: { title: '水位(m)', titleFontSize: 10, labelFontSize: 10 },
      },
      legend: { color: { position: 'top' } },
      interaction: { tooltip: { shared: true } },
      children: [
        { type: 'line', data: rows.map((p, i) => ({ x: i, time: p.time, value: p.level, series: '实测库水位(m)' })), encode: { x: 'x', y: 'value', color: 'series' }, style: { lineWidth: 2.4 }, tooltip: { title: (d) => d.time, items: [{ channel: 'y', name: '实测库水位', valueFormatter: (v) => `${v} m` }] } },
        { type: 'lineY', data: [{ y: r.ctrlLimit || r.floodLimit, text: `汛限 ${(r.ctrlLimit || r.floodLimit).toFixed(2)}m` }], encode: { y: 'y' }, style: { stroke: '#F7BA1E', lineDash: [5, 3], lineWidth: 1.4 }, labels: [{ text: 'text', position: 'right', dy: -6, style: { fill: '#b7791f', fontSize: 10 } }], tooltip: false },
        { type: 'lineY', data: [{ y: r.designLevel, text: `设计 ${Number(r.designLevel).toFixed(2)}m` }], encode: { y: 'y' }, style: { stroke: '#F53F3F', lineDash: [4, 3], lineWidth: 1.4 }, labels: [{ text: 'text', position: 'right', dy: -6, style: { fill: '#F53F3F', fontSize: 10 } }], tooltip: false },
      ],
    }
    return { rainSpec, flowSpec, levelSpec }
  }

  // 水位—库容关系曲线（坐标轴与视觉样式对齐四预研判：横轴库容、纵轴水位）
  function buildZvCurveSpec(r) {
    const pts = Array.isArray(r.zvCurve) && r.zvCurve.length
      ? r.zvCurve.map((p) => ({ z: Number(p[0]), cap: Number(p[1]) }))
      : [
        { z: r.deadLevel, cap: r.deadCap },
        { z: round((r.deadLevel + r.floodLimit) / 2, 2), cap: round(r.deadCap + (r.storage - r.deadCap) * 0.45, 0) },
        { z: r.floodLimit, cap: round(Math.max(r.deadCap, r.storage - (r.level - r.floodLimit) * 320), 0) },
        { z: r.designLevel, cap: round(r.totalCap * 0.88, 0) },
        { z: r.checkLevel, cap: round(r.totalCap, 0) },
      ]
    return {
      type: 'view',
      scale: { x: { nice: true }, y: { nice: true } },
      axis: { x: { title: '库容（万m³）', titleFontSize: 10.5 }, y: { title: '水位（m）', titleFontSize: 10.5 } },
      children: [
        { type: 'area', data: pts, encode: { x: 'cap', y: 'z' }, style: { fill: '#165DFF', fillOpacity: 0.16 }, tooltip: false },
        { type: 'line', data: pts, encode: { x: 'cap', y: 'z' }, style: { stroke: '#165DFF', lineWidth: 2.2 }, tooltip: { title: (d) => `库容 ${d.cap} 万m³`, items: [{ channel: 'y', name: '对应库水位', valueFormatter: (v) => `${v} m` }] } },
        { type: 'lineY', data: [{ y: r.ctrlLimit || r.floodLimit, text: `汛限 ${(r.ctrlLimit || r.floodLimit).toFixed(2)}m` }], encode: { y: 'y' }, style: { stroke: '#F7BA1E', lineDash: [4, 3], lineWidth: 1.3 }, labels: [{ text: 'text', position: 'right', dy: -6, style: { fill: '#b7791f', fontSize: 10 } }], tooltip: false },
        { type: 'lineY', data: [{ y: r.level, text: `实测 ${r.level.toFixed(2)}m` }], encode: { y: 'y' }, style: { stroke: '#F53F3F', lineWidth: 1.6 }, labels: [{ text: 'text', position: 'left', dy: -6, style: { fill: '#cb2634', fontSize: 10 } }], tooltip: false },
      ],
    }
  }

  function buildTimeAxisMeta(rows) {
    const timeMap = {}
    rows.forEach((p, i) => { timeMap[i] = p.time })
    const maxI = Math.max(1, rows.length - 1)
    const tickCount = Math.min(7, rows.length)
    const ticks = []
    for (let k = 0; k < tickCount; k += 1) {
      ticks.push(Math.round((k * maxI) / Math.max(1, tickCount - 1)))
    }
    return {
      timeMap,
      xScale: { domainMin: 0, domainMax: maxI, ticks },
      xAxis: { title: false, labelFormatter: (v) => timeMap[Math.round(Number(v))] || '', labelAutoRotate: false, labelFontSize: 10 },
    }
  }

  function buildStationProcessSpec(series, item, procKey, stepHours) {
    const step = Math.max(1, Number(stepHours || 1))
    const rows = step === 1 ? series : series.filter((_, idx) => idx === 0 || idx === series.length - 1 || idx % step === 0)
    if (!rows.length) return null
    const ax = buildTimeAxisMeta(rows)
    if (procKey === 'rain') {
      return {
        type: 'view',
        scale: { x: ax.xScale, y: { nice: true, domainMin: 0 }, color: { domain: ['时段雨量(mm)'], range: ['#165DFF'] } },
        axis: { x: ax.xAxis, y: { title: '雨量(mm)', titleFontSize: 10.5 } },
        legend: { color: { position: 'top' } },
        interaction: { tooltip: { shared: true } },
        children: [
          {
            type: 'interval',
            data: rows.map((p, i) => ({ x: i, time: p.time, value: p.rain, series: '时段雨量(mm)' })),
            encode: { x: 'x', y: 'value', color: 'series' },
            style: { fillOpacity: 0.78, radius: 3 },
            tooltip: { title: (d) => d.time, items: [{ channel: 'y', name: '时段雨量', valueFormatter: (v) => `${v} mm` }] },
          },
        ],
      }
    }
    if (procKey === 'flow') {
      return {
        type: 'view',
        scale: { x: ax.xScale, y: { nice: true, domainMin: 0 }, color: { domain: ['实测流量(m³/s)'], range: ['#0FC6C2'] } },
        axis: { x: ax.xAxis, y: { title: '流量(m³/s)', titleFontSize: 10.5 } },
        legend: { color: { position: 'top' } },
        interaction: { tooltip: { shared: true } },
        children: [
          { type: 'line', data: rows.map((p, i) => ({ x: i, time: p.time, value: p.flow || 0, series: '实测流量(m³/s)' })), encode: { x: 'x', y: 'value', color: 'series' }, style: { lineWidth: 2.3 }, tooltip: { title: (d) => d.time, items: [{ channel: 'y', name: '实测流量', valueFormatter: (v) => `${v} m³/s` }] } },
          ...(item.warnFlow ? [{ type: 'lineY', data: [{ y: item.warnFlow, text: `预警 ${item.warnFlow}m³/s` }], encode: { y: 'y' }, style: { stroke: '#F53F3F', lineDash: [4, 3], lineWidth: 1.3 }, labels: [{ text: 'text', position: 'right', dy: -6, style: { fill: '#F53F3F', fontSize: 10 } }], tooltip: false }] : []),
        ],
      }
    }
    // 潮汐站：实测合成潮位 + 天文潮基线 + 对照内河水位（对齐四预研判）
    if (item.tideLevel != null) {
      const domain = ['实测合成潮位(m)', '天文潮基线(m)', '对照内河水位(m)']
      const range = ['#165DFF', '#86909C', '#009A29']
      return {
        type: 'view',
        scale: { x: ax.xScale, y: { nice: true }, color: { domain, range } },
        axis: { x: ax.xAxis, y: { title: '潮位 / 水位(m)', titleFontSize: 10.5 } },
        legend: { color: { position: 'top' } },
        interaction: { tooltip: { shared: true } },
        children: [
          { type: 'line', data: rows.map((p, i) => ({ x: i, time: p.time, value: p.astro, series: '天文潮基线(m)' })), encode: { x: 'x', y: 'value', color: 'series' }, style: { lineWidth: 1.6, lineDash: [4, 3] }, tooltip: { title: (d) => d.time, items: [{ channel: 'y', name: '天文潮基线', valueFormatter: (v) => `${v} m` }] } },
          { type: 'line', data: rows.map((p, i) => ({ x: i, time: p.time, value: p.level, series: '实测合成潮位(m)' })), encode: { x: 'x', y: 'value', color: 'series' }, style: { lineWidth: 2.3 }, tooltip: { title: (d) => d.time, items: [{ channel: 'y', name: '实测合成潮位', valueFormatter: (v) => `${v} m` }] } },
          { type: 'line', data: rows.map((p, i) => ({ x: i, time: p.time, value: p.innerLevel, series: '对照内河水位(m)' })), encode: { x: 'x', y: 'value', color: 'series' }, style: { lineWidth: 2.0 }, tooltip: { title: (d) => d.time, items: [{ channel: 'y', name: '对照内河水位', valueFormatter: (v) => `${v} m` }] } },
        ],
      }
    }
    const vals = rows.map((p) => p.level)
    if (item.warn != null) vals.push(item.warn)
    if (item.ensure != null) vals.push(item.ensure)
    const minY = Number((Math.min(...vals) - 0.25).toFixed(2))
    const maxY = Number((Math.max(...vals) + 0.25).toFixed(2))
    const children = [
      { type: 'line', data: rows.map((p, i) => ({ x: i, time: p.time, value: p.level, series: '实测水位(m)' })), encode: { x: 'x', y: 'value', color: 'series' }, style: { lineWidth: 2.3 }, tooltip: { title: (d) => d.time, items: [{ channel: 'y', name: '实测水位', valueFormatter: (v) => `${v} m` }] } },
    ]
    if (item.warn != null) {
      children.push({ type: 'lineY', data: [{ y: item.warn, text: `警戒 ${item.warn}m` }], encode: { y: 'y' }, style: { stroke: '#F7BA1E', lineDash: [5, 3], lineWidth: 1.4 }, labels: [{ text: 'text', position: 'right', dy: -6, style: { fill: '#b7791f', fontSize: 10 } }], tooltip: false })
    }
    if (item.ensure != null) {
      children.push({ type: 'lineY', data: [{ y: item.ensure, text: `保证 ${item.ensure}m` }], encode: { y: 'y' }, style: { stroke: '#F53F3F', lineDash: [4, 3], lineWidth: 1.4 }, labels: [{ text: 'text', position: 'right', dy: -6, style: { fill: '#F53F3F', fontSize: 10 } }], tooltip: false })
    }
    return {
      type: 'view',
      scale: { x: ax.xScale, y: { domainMin: minY, domainMax: maxY, nice: true }, color: { domain: ['实测水位(m)'], range: ['#165DFF'] } },
      axis: { x: ax.xAxis, y: { title: '水位(m)', titleFontSize: 10.5 } },
      legend: { color: { position: 'top' } },
      interaction: { tooltip: { shared: true } },
      children,
    }
  }

  function buildVelocityProcessSpec(series, stepHours) {
    const step = Math.max(1, Number(stepHours || 1))
    const rows = step === 1 ? series : series.filter((_, idx) => idx === 0 || idx === series.length - 1 || idx % step === 0)
    if (!rows.length) return null
    const ax = buildTimeAxisMeta(rows)
    return {
      type: 'view',
      scale: { x: ax.xScale, y: { nice: true, domainMin: 0 }, color: { domain: ['实测流速(m/s)'], range: ['#00B42A'] } },
      axis: { x: ax.xAxis, y: { title: '流速(m/s)', titleFontSize: 10.5 } },
      legend: { color: { position: 'top' } },
      interaction: { tooltip: { shared: true } },
      children: [
        { type: 'line', data: rows.map((p, i) => ({ x: i, time: p.time, value: p.velocity || 0, series: '实测流速(m/s)' })), encode: { x: 'x', y: 'value', color: 'series' }, style: { lineWidth: 2.2 }, tooltip: { title: (d) => d.time, items: [{ channel: 'y', name: '实测流速', valueFormatter: (v) => `${v} m/s` }] } },
      ],
    }
  }

  function buildMultiIndicatorSpecs(series, item, pointTypes, filterType, stepHours) {
    const types = Array.isArray(pointTypes) && pointTypes.length ? pointTypes : []
    const targetTypes = (filterType && filterType !== 'all' && types.indexOf(filterType) !== -1)
      ? [filterType]
      : POINT_ORDER.filter((t) => types.indexOf(t) !== -1)
    const multi = targetTypes.length > 1
    const heightMap = { rain: 112, level: 168, flow: 152, velocity: 138 }
    return targetTypes.map((type) => {
      const meta = POINT_META[type] || { label: type, unit: '' }
      const spec = type === 'velocity'
        ? buildVelocityProcessSpec(series, stepHours)
        : buildStationProcessSpec(series, item, type, stepHours)
      return {
        key: type,
        label: type === 'level' && item.tideLevel != null ? '潮位 / 内河对照' : `实测${meta.label}`,
        unit: meta.unit,
        height: multi ? (heightMap[type] || 152) : 220,
        spec,
      }
    }).filter((x) => x.spec)
  }

  function buildStationTableCols(item, pointTypes, filterType) {
    const types = Array.isArray(pointTypes) && pointTypes.length ? pointTypes : []
    const targetTypes = (filterType && filterType !== 'all' && types.indexOf(filterType) !== -1)
      ? [filterType]
      : POINT_ORDER.filter((t) => types.indexOf(t) !== -1)
    const cols = [{ title: '时刻', dataIndex: 'time', width: 120 }]
    if (targetTypes.indexOf('rain') !== -1) cols.push({ title: '时段雨量(mm)', dataIndex: 'rain', width: 105 })
    if (targetTypes.indexOf('level') !== -1) {
      if (item.tideLevel != null) {
        cols.push({ title: '天文潮(m)', dataIndex: 'astro', width: 82 })
        cols.push({ title: '增水(m)', dataIndex: 'surge', width: 72 })
        cols.push({ title: '合成潮位(m)', dataIndex: 'level', width: 92 })
        cols.push({ title: '内河(m)', dataIndex: 'innerLevel', width: 78 })
      } else {
        cols.push({ title: '实测水位(m)', dataIndex: 'level', width: 98 })
        if (item.warn != null) cols.push({ title: '距警戒(m)', dataIndex: 'toWarn', width: 88 })
        if (item.minCrest != null) cols.push({ title: '距堤顶(m)', dataIndex: 'free', width: 92 })
      }
    }
    if (targetTypes.indexOf('flow') !== -1) cols.push({ title: '实测流量(m³/s)', dataIndex: 'flow', width: 112 })
    if (targetTypes.indexOf('velocity') !== -1) cols.push({ title: '实测流速(m/s)', dataIndex: 'velocity', width: 105 })
    return cols
  }

  function buildGenericStationObj(stationRecord, dataset) {
    if (!stationRecord) return null
    const code = String(stationRecord.code || '')
    const h = hashNum(code || stationRecord.name)
    const pointTypes = enabledPointTypesOf(stationRecord)
    const categories = categoriesOfStation(stationRecord, pointTypes)
    const coord = validYuyaoCoord(stationRecord.lat, stationRecord.lng, [30.032, 121.185])
    const secMeta = stationRecord.sectionKey ? sectionMetaByKey(stationRecord.sectionKey) : null
    const warn = (secMeta && secMeta.water && secMeta.water.warn != null) ? Number(secMeta.water.warn) : (Number(stationRecord.warning) > 0 ? Number(stationRecord.warning) : null)
    const ensure = (secMeta && secMeta.water && secMeta.water.ensure != null) ? Number(secMeta.water.ensure) : (Number(stationRecord.guarantee) > 0 ? Number(stationRecord.guarantee) : null)
    const crestLeft = (secMeta && secMeta.leftCrest != null) ? Number(secMeta.leftCrest) : null
    const crestRight = (secMeta && secMeta.rightCrest != null) ? Number(secMeta.rightCrest) : null
    const minCrest = (crestLeft != null && crestRight != null) ? Math.min(crestLeft, crestRight) : null
    const bed = (secMeta && secMeta.bed != null) ? Number(secMeta.bed) : null
    const isRes = categories.indexOf('reservoir') !== -1 || /水库|四明湖|梁辉|陆埠|双溪口/.test(stationRecord.name || '')
    const matchedRes = dataset && Array.isArray(dataset.reservoirs)
      ? dataset.reservoirs.find((r) => String(r.primaryStationCode) === code || (r.boundStations || []).some((b) => String(b.code) === code))
      : null
    const matchedRv = dataset && Array.isArray(dataset.allRivers)
      ? dataset.allRivers.find((r) => String(r.code) === code)
      : null
    const matchedFl = dataset && Array.isArray(dataset.allFlows)
      ? dataset.allFlows.find((f) => String(f.code) === code)
      : null
    const level = pointTypes.indexOf('level') !== -1
      ? (matchedRes ? matchedRes.level : (matchedRv ? matchedRv.level : round((isRes ? 15.6 : 1.92) + ((h % 95) / 100), 2)))
      : null
    const flow = pointTypes.indexOf('flow') !== -1
      ? (matchedRes && matchedRes.outflow != null ? matchedRes.outflow : (matchedFl ? matchedFl.flow : round(18 + (h % 96), 1)))
      : null
    const rain24h = pointTypes.indexOf('rain') !== -1
      ? (matchedRes ? matchedRes.areaRain : round(24 + (h % 72), 1))
      : null
    const rain3h = rain24h != null ? round(rain24h * 0.42, 1) : null
    const rain1h = rain3h != null ? round(rain3h * 0.36, 1) : null
    const max1h = rain1h != null ? round(rain1h * 1.32, 1) : null
    const velocity = pointTypes.indexOf('velocity') !== -1 ? round(0.48 + ((h % 120) / 100), 2) : null
    const freeboard = (minCrest != null && level != null) ? round(minCrest - level, 2) : null
    const online = stationRecord.status !== 'offline' && !(stationRecord.localEdited && Array.isArray(stationRecord.devices) && stationRecord.devices.length && !pointTypes.length)
    const status = !online
      ? '离线'
      : (level != null && ensure != null && level >= ensure)
        ? '超保证'
        : (level != null && warn != null && level >= warn)
          ? '超警戒'
          : '正常'
    const arcApi = global.EngineeringArchive
    const engineerings = (arcApi && typeof arcApi.engineeringsForStation === 'function' && code)
      ? arcApi.engineeringsForStation(code)
      : []
    return {
      key: code,
      code,
      name: stationRecord.name || code,
      river: stationRecord.river || ({ 上姚江: '姚江干流', 下姚江: '姚江干流', 姚西北区: '陶家路江', 西上河区: '西上河', 南部山区: '梁弄溪', 四明山区: '四明溪' }[stationRecord.basin]) || '姚江水系',
      basin: stationRecord.basin || '',
      town: stationRecord.town || '',
      coord,
      level,
      delta24h: round(0.18 + ((h % 20) / 100), 2),
      max24h: level != null ? round(level + 0.06, 2) : null,
      flow,
      warnFlow: flow != null ? round(flow * 1.35, 0) : null,
      rain1h,
      rain3h,
      rain24h,
      max1h,
      max1hTime: rain1h != null ? '今日 09:00' : '',
      velocity,
      warn,
      ensure,
      crestLeft,
      crestRight,
      minCrest,
      bed,
      freeboard,
      sectionKey: secMeta ? secMeta.key : '',
      sectionCode: secMeta ? secMeta.code : '',
      sectionName: secMeta ? `${secMeta.name}断面` : '',
      online,
      offlineSince: online ? '' : '近期',
      offlineReason: online ? '' : (pointTypes.length ? '遥测通信中断' : '测项均已关闭'),
      status,
      visible: stationRecord.visible || 'show',
      appVisible: stationRecord.appVisible !== false,
      pointTypes,
      categories,
      devices: Array.isArray(stationRecord.devices) ? stationRecord.devices.map((d) => ({ ...d })) : [],
      videos: resolveVideos(stationRecord.videos, code, stationRecord.name, stationRecord.videoStoreSynced),
      hasVideo: false,
      relatedStations: Array.isArray(stationRecord.relatedStations) ? stationRecord.relatedStations.slice() : [],
      engineerings,
      stationRecord,
      manageUnit: '余姚市水文站',
    }
  }

  function buildWorksProcessSpec(series, kind, stepHours) {
    const step = Math.max(1, Number(stepHours || 1))
    const rows = step === 1 ? series : series.filter((_, idx) => idx === 0 || idx === series.length - 1 || idx % step === 0)
    const ax = buildTimeAxisMeta(rows)
    const upName = kind === 'pump' ? '站前内河水位' : '闸上内河水位'
    const dnName = kind === 'pump' ? '出水池/外河水位' : '闸下外江水位'
    return {
      type: 'view',
      paddingLeft: 56,
      paddingRight: 18,
      scale: { x: ax.xScale, y: { nice: true }, color: { domain: [upName, dnName], range: ['#165DFF', '#0FC6C2'] } },
      axis: { x: ax.xAxis, y: { title: '水位(m)', titleFontSize: 10.5 } },
      legend: { color: { position: 'top' } },
      interaction: { tooltip: { shared: true } },
      children: [
        { type: 'line', data: rows.map((p, i) => ({ x: i, time: p.time, value: p.upLevel, series: upName })), encode: { x: 'x', y: 'value', color: 'series' }, style: { lineWidth: 2.2 }, tooltip: { title: (d) => d.time, items: [{ channel: 'y', name: upName, valueFormatter: (v) => `${v} m` }] } },
        { type: 'line', data: rows.map((p, i) => ({ x: i, time: p.time, value: p.downLevel, series: dnName })), encode: { x: 'x', y: 'value', color: 'series' }, style: { lineWidth: 1.9 }, tooltip: { title: (d) => d.time, items: [{ channel: 'y', name: dnName, valueFormatter: (v) => `${v} m` }] } },
      ],
    }
  }

  function buildWorksFlowSpec(series, kind, stepHours) {
    const step = Math.max(1, Number(stepHours || 1))
    const rows = step === 1 ? series : series.filter((_, idx) => idx === 0 || idx === series.length - 1 || idx % step === 0)
    const ax = buildTimeAxisMeta(rows)
    const qName = kind === 'pump' ? '实测抽排流量' : '实测过闸流量'
    return {
      type: 'area',
      paddingLeft: 56,
      paddingRight: 18,
      data: rows.map((p, i) => ({ x: i, time: p.time, value: p.flow })),
      encode: { x: 'x', y: 'value' },
      scale: { x: ax.xScale, y: { nice: true, domainMin: 0 } },
      axis: { x: ax.xAxis, y: { title: '流量(m³/s)', titleFontSize: 10.5 } },
      style: { fill: '#009A29', fillOpacity: 0.22, stroke: '#009A29', lineWidth: 2 },
      tooltip: { title: (d) => d.time, items: [{ channel: 'y', name: qName, valueFormatter: (v) => `${v} m³/s` }] },
    }
  }

  // 概览 · 全市近 24h 逐小时面雨量过程图（柱状逐时雨量 + 累计面雨量曲线）
  function buildCityRainProcessSpec(nowTs, cityAvg24h) {
    const end = nowTs || Date.now()
    const totalTarget = Number(cityAvg24h || 70.3)
    const weights = [0.4, 0.5, 0.7, 1.0, 1.4, 1.9, 2.6, 3.8, 5.2, 6.8, 8.1, 7.6, 6.2, 4.9, 4.1, 3.4, 2.9, 2.5, 2.1, 1.8, 1.4, 1.1, 0.9, 0.7]
    const wSum = weights.reduce((s, v) => s + v, 0)
    let cum = 0
    const rows = weights.map((w, i) => {
      const dt = new Date(end - (23 - i) * 3600000)
      const val = round((w / wSum) * totalTarget, 1)
      cum = round(cum + val, 1)
      return {
        x: i,
        time: `${pad2(dt.getHours())}:00`,
        fullTime: fmtHour(dt),
        rain: val,
        cum,
      }
    })
    const timeMap = {}
    rows.forEach((r) => { timeMap[r.x] = r.time })
    const ticks = [0, 4, 8, 12, 16, 20, 23]
    return {
      type: 'view',
      paddingLeft: 38,
      paddingRight: 42,
      paddingTop: 18,
      paddingBottom: 16,
      scale: {
        x: { domainMin: 0, domainMax: 23, ticks },
        color: { domain: ['时段雨量', '累计面雨量'], range: ['#165DFF', '#FF7D00'] },
      },
      axis: {
        x: { title: false, labelFormatter: (v) => timeMap[Math.round(Number(v))] || '', labelAutoRotate: false, labelFontSize: 10 },
      },
      legend: { color: { position: 'top' } },
      interaction: { tooltip: { shared: true } },
      children: [
        {
          type: 'interval',
          data: rows.map((r) => ({ x: r.x, fullTime: r.fullTime, value: r.rain, series: '时段雨量' })),
          encode: { x: 'x', y: 'value', color: 'series' },
          scale: { y: { nice: true, domainMin: 0 } },
          axis: { y: { title: '时段(mm)', titleFontSize: 9.5, labelFontSize: 9.5 } },
          style: { fillOpacity: 0.78, radiusTopLeft: 2, radiusTopRight: 2 },
          tooltip: { title: (d) => d.fullTime, items: [{ channel: 'y', name: '时段面雨量', valueFormatter: (v) => `${v} mm` }] },
        },
        {
          type: 'line',
          data: rows.map((r) => ({ x: r.x, fullTime: r.fullTime, value: r.cum, series: '累计面雨量' })),
          encode: { x: 'x', y: 'value', color: 'series' },
          scale: { y: { independent: true, nice: true, domainMin: 0 } },
          axis: { y: { position: 'right', title: '累计(mm)', titleFontSize: 9.5, labelFontSize: 9.5, grid: false } },
          style: { lineWidth: 2 },
          tooltip: { title: (d) => d.fullTime, items: [{ channel: 'y', name: '累计面雨量', valueFormatter: (v) => `${v} mm` }] },
        },
      ],
    }
  }

  function buildZoneRainBarSpec(zoneRainStats) {
    if (!Array.isArray(zoneRainStats) || !zoneRainStats.length) return null
    return {
      type: 'interval',
      paddingRight: 48,
      coordinate: { transform: [{ type: 'transpose' }] },
      data: zoneRainStats.map((z) => ({ zone: z.zone, avg24h: z.avg24h, max24h: z.max24h })),
      encode: { x: 'zone', y: 'avg24h', color: (d) => (d.avg24h >= 100 ? '特大暴雨' : d.avg24h >= 60 ? '暴雨' : '大雨及以下') },
      scale: {
        y: { nice: true, domainMin: 0 },
        color: { domain: ['特大暴雨', '暴雨', '大雨及以下'], range: ['#F53F3F', '#FF7D00', '#165DFF'] },
      },
      axis: {
        x: { title: false, labelAutoHide: false, labelAutoRotate: false, labelFontSize: 10.5 },
        y: { title: '24h面雨量(mm)', titleFontSize: 10, labelFontSize: 10 },
      },
      legend: false,
      style: { radiusTopLeft: 3, radiusTopRight: 3, maxWidth: 13 },
      labels: [{ text: (d) => `${d.avg24h}mm`, position: 'outside', dx: 4, style: { fill: '#4E5969', fontSize: 10, textAlign: 'start' } }],
      tooltip: {
        title: 'zone',
        items: [
          { channel: 'y', name: '分区24h均值', valueFormatter: (v) => `${v} mm` },
          { field: 'max24h', name: '分区站极值', valueFormatter: (v) => `${v} mm` },
        ],
      },
    }
  }

  // 实时纵剖面：姚江干流对齐全部 10 启用控制断面，不显示桩号
  function buildLiveProfileSpec(branchKey, dataset) {
    const secs = dataset.sections || []
    const bySecCode = {}
    secs.forEach((s) => { bySecCode[s.code] = s })
    const byRvKey = {}
    ;(dataset.rivers || []).forEach((r) => { byRvKey[r.key] = r })

    let rows = []
    if (branchKey === 'main') {
      const mainCodes = ['DM-YJ-01', 'DM-YJ-02', 'DM-YJ-03', 'DM-YJ-04', 'DM-YJ-05', 'DM-YJ-06', 'DM-YJ-07', 'DM-YJ-08', 'DM-YJ-10', 'DM-YJ-11']
      rows = mainCodes.map((c) => bySecCode[c]).filter(Boolean).map((s) => {
        const rv = s.stationKey ? byRvKey[s.stationKey] : null
        const stName = (rv && rv.name) || s.stationName || s.shortName || s.name.replace(/断面$/, '')
        const axisLabel = String(stName).replace(/（.*?）/g, '').replace(/站$/, '')
        return {
          label: axisLabel,
          stationKey: s.stationKey || '',
          stationCode: s.stationCode || '',
          sectionKey: s.key || '',
          targetKind: s.stationKey ? 'river' : 'section',
          targetKey: s.stationKey || s.key || '',
          curLevel: s.level,
          crestL: s.crestLeft,
          crestR: s.crestRight,
          warn: s.warn,
          ensure: s.ensure,
          bed: s.bed,
          minBase: -2.0,
          status: s.status,
        }
      })
    } else if (branchKey === 'hqj') {
      rows = ['st-yy', 'st-hqj', 'st-ss'].map((k) => byRvKey[k]).filter(Boolean).map((r) => ({
        label: r.name,
        stationKey: r.key,
        stationCode: r.code || '',
        sectionKey: r.sectionKey || '',
        targetKind: 'river',
        targetKey: r.key,
        curLevel: r.level,
        crestL: r.crestLeft,
        crestR: r.crestRight,
        warn: r.warn,
        ensure: r.ensure,
        bed: r.bed,
        minBase: -2.0,
        status: r.status,
      }))
    } else {
      rows = ['st-ysq', 'st-jjd', 'st-yy', 'st-ss'].map((k) => byRvKey[k]).filter(Boolean).map((r) => ({
        label: r.name,
        stationKey: r.key,
        stationCode: r.code || '',
        sectionKey: r.sectionKey || '',
        targetKind: 'river',
        targetKey: r.key,
        curLevel: r.level,
        crestL: r.crestLeft,
        crestR: r.crestRight,
        warn: r.warn,
        ensure: r.ensure,
        bed: r.bed,
        minBase: -2.0,
        status: r.status,
      }))
    }
    if (!rows.length) return null
    return {
      type: 'view',
      paddingLeft: 56,
      paddingRight: 28,
      scale: { x: { padding: 0.06 }, y: { domainMin: -2.0, domainMax: 4.8, nice: true }, color: { domain: ['当前实测水面', '左岸堤顶', '右岸堤顶', '警戒水位', '保证水位'], range: ['#165DFF', '#00B42A', '#F53F3F', '#F7BA1E', '#FF7D00'] } },
      axis: {
        x: { title: false, labelAutoRotate: false, labelAutoHide: false, labelAutoEllipsis: false, labelFontSize: 10 },
        y: { title: '高程(m)', titleFontSize: 10 },
      },
      legend: { color: { position: 'top' } },
      interaction: { tooltip: { shared: true } },
      children: [
        { type: 'area', data: rows, encode: { x: 'label', y: ['minBase', 'bed'] }, style: { fill: '#86909C', fillOpacity: 0.32 }, tooltip: false },
        { type: 'area', data: rows, encode: { x: 'label', y: ['bed', 'curLevel'] }, style: { fill: '#165DFF', fillOpacity: 0.22 }, tooltip: false },
        { type: 'line', data: rows.map((r) => ({ label: r.label, value: r.crestL, series: '左岸堤顶', targetKind: r.targetKind, targetKey: r.targetKey, stationCode: r.stationCode })), encode: { x: 'label', y: 'value', color: 'series' }, style: { lineWidth: 1.6 }, tooltip: { title: 'label', items: [{ channel: 'y', name: '左岸堤顶', valueFormatter: (v) => `${v} m` }] } },
        { type: 'line', data: rows.map((r) => ({ label: r.label, value: r.crestR, series: '右岸堤顶', targetKind: r.targetKind, targetKey: r.targetKey, stationCode: r.stationCode })), encode: { x: 'label', y: 'value', color: 'series' }, style: { lineWidth: 1.6, lineDash: [2, 2] }, tooltip: { title: 'label', items: [{ channel: 'y', name: '右岸堤顶', valueFormatter: (v) => `${v} m` }] } },
        { type: 'line', data: rows.map((r) => ({ label: r.label, value: r.warn, series: '警戒水位', targetKind: r.targetKind, targetKey: r.targetKey, stationCode: r.stationCode })), encode: { x: 'label', y: 'value', color: 'series' }, style: { lineWidth: 1.3, lineDash: [4, 3] }, tooltip: { title: 'label', items: [{ channel: 'y', name: '警戒水位', valueFormatter: (v) => `${v} m` }] } },
        { type: 'line', data: rows.map((r) => ({ label: r.label, value: r.ensure, series: '保证水位', targetKind: r.targetKind, targetKey: r.targetKey, stationCode: r.stationCode })), encode: { x: 'label', y: 'value', color: 'series' }, style: { lineWidth: 1.3, lineDash: [5, 3] }, tooltip: { title: 'label', items: [{ channel: 'y', name: '保证水位', valueFormatter: (v) => `${v} m` }] } },
        { type: 'line', data: rows.map((r) => ({ label: r.label, value: r.curLevel, series: '当前实测水面', targetKind: r.targetKind, targetKey: r.targetKey, stationCode: r.stationCode })), encode: { x: 'label', y: 'value', color: 'series' }, style: { lineWidth: 2.5 }, tooltip: { title: 'label', items: [{ channel: 'y', name: '当前实测水面', valueFormatter: (v) => `${v} m` }] } },
        { type: 'point', data: rows.map((r) => ({ label: r.label, value: r.curLevel, note: `${r.curLevel.toFixed(2)}`, targetKind: r.targetKind, targetKey: r.targetKey, stationCode: r.stationCode })), encode: { x: 'label', y: 'value' }, style: { fill: '#165DFF', stroke: '#fff', lineWidth: 1.5, r: 4.5, cursor: 'pointer' }, labels: [{ text: 'note', dy: -10, style: { fill: '#0e42d2', fontSize: 10, fontWeight: 600, stroke: '#fff', lineWidth: 2 } }], tooltip: false },
      ],
    }
  }

  function buildDamSvg(r) {
    if (!r) return ''
    const minZ = Math.floor(Number(r.deadLevel) - 2)
    const maxZ = Math.ceil(Number(r.checkLevel) + 2)
    const span = Math.max(4, maxZ - minZ)
    const yOf = (z) => Number((190 - ((Number(z) - minZ) / span) * 155).toFixed(1))
    const yWater = yOf(Math.min(maxZ, Math.max(minZ, r.level)))
    const yCrest = yOf(r.crest)
    const yCheck = yOf(r.checkLevel)
    const yDesign = yOf(r.designLevel)
    const yLimit = yOf(r.ctrlLimit || r.floodLimit)
    const yDead = yOf(r.deadLevel)
    const damCol = /混凝土/.test(r.damType || '') ? '#94a3b8' : '#b48a64'
    return (
      `<svg viewBox="0 0 560 220" role="img" aria-label="${r.name}大坝剖面与实时库水位">` +
      `<rect x="0" y="0" width="560" height="220" fill="#f8fafc" rx="4"/>` +
      `<polygon points="24,${yWater} 230,${yWater} 200,192 24,192" fill="rgba(22,93,255,0.26)"/>` +
      `<line x1="24" y1="${yWater}" x2="232" y2="${yWater}" stroke="#165DFF" stroke-width="2.2"/>` +
      `<polygon points="180,192 242,${yCrest} 274,${yCrest} 368,192" fill="${damCol}" stroke="#475569" stroke-width="1.4"/>` +
      `<rect x="24" y="192" width="512" height="16" fill="#cbd5e1"/>` +
      `<line x1="24" y1="${yCheck}" x2="215" y2="${yCheck}" stroke="#F53F3F" stroke-width="1" stroke-dasharray="4,3"/>` +
      `<text x="380" y="${yCheck + 3}" font-size="11" fill="#F53F3F">校核 ${Number(r.checkLevel).toFixed(2)}m</text>` +
      `<line x1="24" y1="${yDesign}" x2="225" y2="${yDesign}" stroke="#FF7D00" stroke-width="1" stroke-dasharray="4,3"/>` +
      `<text x="380" y="${yDesign + 3}" font-size="11" fill="#FF7D00">设计 ${Number(r.designLevel).toFixed(2)}m</text>` +
      `<line x1="24" y1="${yLimit}" x2="220" y2="${yLimit}" stroke="#F7BA1E" stroke-width="1.2" stroke-dasharray="5,3"/>` +
      `<text x="380" y="${yLimit + 3}" font-size="11" fill="#b7791f">汛限 ${Number(r.ctrlLimit || r.floodLimit).toFixed(2)}m</text>` +
      `<line x1="24" y1="${yDead}" x2="195" y2="${yDead}" stroke="#64748b" stroke-width="1" stroke-dasharray="3,3"/>` +
      `<text x="380" y="${yDead + 3}" font-size="11" fill="#475569">死水位 ${Number(r.deadLevel).toFixed(2)}m</text>` +
      `<text x="32" y="${Math.max(22, yWater - 6)}" font-size="12" font-weight="700" fill="#165DFF">实时库水位 ${r.level.toFixed(2)}m${r.outflow != null ? '（出库 ' + r.outflow + 'm³/s）' : ''}</text>` +
      `<text x="228" y="${Math.max(18, yCrest - 5)}" font-size="11" font-weight="600" fill="#334155">${r.damType}</text>` +
      `</svg>`
    )
  }

  function buildCrossSectionSvg(sec, curLv) {
    if (!sec) return ''
    const leftC = Number(sec.crestLeft || 4.0)
    const rightC = Number(sec.crestRight || 4.0)
    const bed = Number(sec.bed != null ? sec.bed : -1.5)
    const minZ = Math.min(bed - 0.6, -2.5)
    const maxZ = Math.max(leftC, rightC, Number(curLv || 2)) + 0.9
    const span = Math.max(2, maxZ - minZ)
    const yOf = (z) => Number((186 - ((Number(z) - minZ) / span) * 145).toFixed(1))
    const yL = yOf(leftC)
    const yR = yOf(rightC)
    const yBed = yOf(bed)
    const yW = yOf(curLv)
    const yWarn = yOf(sec.warn)
    const yEnsure = yOf(sec.ensure)
    return (
      `<svg viewBox="0 0 560 212" role="img" aria-label="${sec.name}横断面与实时水面">` +
      `<rect x="0" y="0" width="560" height="212" fill="#f8fafc" rx="4"/>` +
      `<polygon points="105,${yW} 455,${yW} 400,${yBed} 160,${yBed}" fill="rgba(22,93,255,0.28)"/>` +
      `<polygon points="24,${yL} 95,${yL} 160,${yBed} 400,${yBed} 465,${yR} 536,${yR} 536,196 24,196" fill="none" stroke="#64748b" stroke-width="2.2"/>` +
      `<line x1="88" y1="${yW}" x2="472" y2="${yW}" stroke="#165DFF" stroke-width="2.4"/>` +
      `<line x1="78" y1="${yWarn}" x2="482" y2="${yWarn}" stroke="#F7BA1E" stroke-width="1.2" stroke-dasharray="5,3"/>` +
      `<line x1="78" y1="${yEnsure}" x2="482" y2="${yEnsure}" stroke="#FF7D00" stroke-width="1.2" stroke-dasharray="4,3"/>` +
      `<text x="28" y="${Math.max(16, yL - 6)}" font-size="11" font-weight="600" fill="#1d2129">左堤顶 ${leftC.toFixed(2)}m</text>` +
      `<text x="454" y="${Math.max(16, yR - 6)}" font-size="11" font-weight="600" fill="#1d2129">右堤顶 ${rightC.toFixed(2)}m</text>` +
      `<text x="280" y="${Math.max(24, yW - 7)}" text-anchor="middle" font-size="12" font-weight="700" fill="#165DFF">实时水位 ${Number(curLv).toFixed(2)}m</text>` +
      `<text x="128" y="${yWarn - 4}" text-anchor="start" font-size="10" fill="#b7791f">警戒 ${sec.warn}m</text>` +
      `<text x="432" y="${yEnsure - 4}" text-anchor="end" font-size="10" fill="#d95d00">保证 ${sec.ensure}m</text>` +
      `<text x="240" y="${Math.min(198, yBed + 14)}" font-size="10" fill="#475569">河底高程 ${bed.toFixed(2)}m</text>` +
      `</svg>`
    )
  }

  function buildSluiceGateSvg(g) {
    if (!g) return ''
    const total = Math.max(1, Number(g.totalHoles || 4))
    const showBays = Math.min(total, 12)
    const openHoles = Number(g.openHoles || 0)
    const openRatio = openHoles / total
    const bayW = Math.floor(420 / showBays)
    const startX = Math.round((560 - bayW * showBays) / 2)
    let baysHtml = ''
    for (let i = 0; i < showBays; i += 1) {
      const x = startX + i * bayW
      const isOpen = (i / showBays) < openRatio && openHoles > 0
      const gateH = isOpen ? 24 : 58
      baysHtml += `<rect x="${x + 2}" y="54" width="${bayW - 4}" height="${gateH}" fill="${isOpen ? '#009A29' : '#3491FA'}" opacity="0.82" rx="2"/>`
      baysHtml += `<rect x="${x}" y="48" width="4" height="86" fill="#475569"/>`
    }
    const inner = Number(g.upLevel || 2.0)
    const outer = Number(g.downLevel || 1.8)
    const diff = (inner - outer).toFixed(2)
    return (
      `<svg viewBox="0 0 560 176" role="img" aria-label="${g.name}闸门立面与内外水位示意">` +
      `<rect x="0" y="0" width="560" height="176" fill="#f8fafc" rx="4"/>` +
      `<rect x="${startX - 8}" y="40" width="${bayW * showBays + 20}" height="12" fill="#334155" rx="2"/>` +
      baysHtml +
      `<rect x="${startX - 10}" y="134" width="${bayW * showBays + 24}" height="12" fill="#94a3b8"/>` +
      `<text x="20" y="24" font-size="12" font-weight="700" fill="#1d2129">${g.name} · 共 ${total} 孔（${g.holeSize || '标准孔口'}）${total > 12 ? ' · 立面按12组示意' : ''}</text>` +
      `<text x="20" y="164" font-size="11" fill="#165DFF">闸上内河 ${inner.toFixed(2)}m</text>` +
      `<text x="155" y="164" font-size="11" fill="#0e9f6e">闸下外江 ${outer.toFixed(2)}m（水头差 ${Number(diff) >= 0 ? '+' : ''}${diff}m）</text>` +
      `<text x="392" y="164" font-size="11" font-weight="600" fill="${openHoles > 0 ? '#009A29' : '#3491FA'}">${g.isOpen ? '开闸' : '关闭'} · ${openHoles}/${total} 孔</text>` +
      `</svg>`
    )
  }

  function buildPumpUnitSvg(p) {
    if (!p) return ''
    const inLv = Number(p.curLevel || 2.0)
    const outLv = Number(p.outLevel || 2.9)
    const isRun = Boolean(p.running)
    return (
      `<svg viewBox="0 0 560 165" role="img" aria-label="${p.name}进水池与出水池工况剖面">` +
      `<rect x="0" y="0" width="560" height="165" fill="#f8fafc" rx="4"/>` +
      `<rect x="28" y="88" width="165" height="52" fill="rgba(22,93,255,0.22)" stroke="#165DFF"/>` +
      `<rect x="367" y="64" width="165" height="76" fill="rgba(15,198,194,0.24)" stroke="#0FC6C2"/>` +
      `<rect x="218" y="42" width="124" height="98" fill="#e2e8f0" stroke="#475569" rx="4"/>` +
      `<path d="M 110 112 L 260 112 L 260 76 L 450 76" fill="none" stroke="${isRun ? '#009A29' : '#86909C'}" stroke-width="8" stroke-linecap="round"/>` +
      `<circle cx="280" cy="94" r="18" fill="${isRun ? '#009A29' : '#86909C'}"/>` +
      `<text x="267" y="98" font-size="11" font-weight="700" fill="#fff">${isRun ? '运行' : '停机'}</text>` +
      `<text x="38" y="78" font-size="11" font-weight="600" fill="#165DFF">站前水位 ${inLv.toFixed(2)}m（开${p.startLevel}/停${p.stopLevel}m）</text>` +
      `<text x="372" y="54" font-size="11" font-weight="600" fill="#0e7490">出水池/外河 ${outLv.toFixed(2)}m</text>` +
      `<text x="200" y="156" font-size="11" fill="#334155">开机 ${p.units}/${p.totalUnits} 台 · 当前流量 ${p.flow} m³/s</text>` +
      `</svg>`
    )
  }

  function buildLeveeSectionSvg(lv, sec) {
    if (!lv) return ''
    const hasSec = Boolean(sec && sec.name)
    const cL = Number(hasSec ? sec.leftCrest : (lv.crestLeft || 4.13))
    const cR = Number(hasSec ? sec.rightCrest : (lv.crestRight || 3.96))
    const h = Number(hasSec ? sec.curMax : (lv.level || 2.2))
    const warn = Number(hasSec && sec.warn != null ? sec.warn : lv.warn)
    const ensure = Number(hasSec && sec.ensure != null ? sec.ensure : lv.ensure)
    const fb = Number(hasSec && sec.freeboard != null ? sec.freeboard : (Math.min(cL, cR) - h))
    const lineColor = (hasSec && sec.riskMeta && sec.riskMeta.color) || lv.color || '#165DFF'
    const secDisp = hasSec ? (/断面/.test(sec.name) ? sec.name : `${sec.name}断面`) : ''
    const titleLabel = hasSec
      ? `${secDisp} · 实测水位 ${h.toFixed(2)}m（距堤顶 ${fb.toFixed(2)}m）`
      : `代表站实时水位 ${h.toFixed(2)}m（距堤顶 ${fb.toFixed(2)}m）`
    const minZ = 0
    const maxZ = Math.max(cL, cR, h, ensure || 0) + 0.8
    const span = Math.max(2, maxZ - minZ)
    const yOf = (z) => Number((176 - ((Number(z) - minZ) / span) * 136).toFixed(1))
    const yL = yOf(cL)
    const yR = yOf(cR)
    const yW = yOf(h)
    const yEnsure = yOf(ensure)
    const yWarn = yOf(warn)
    return (
      `<svg viewBox="0 0 560 198" role="img" aria-label="${lv.name}${hasSec ? ' ' + sec.name : ''}左右岸堤防断面校核">` +
      `<rect x="0" y="0" width="560" height="198" fill="#f8fafc" rx="4"/>` +
      `<polygon points="24,${yL} 112,${yL} 152,176 24,176" fill="#d6c29f" stroke="#7c5d36" stroke-width="1.5"/>` +
      `<polygon points="408,176 448,${yR} 536,${yR} 536,176" fill="#d6c29f" stroke="#7c5d36" stroke-width="1.5"/>` +
      `<polygon points="118,${yW} 442,${yW} 408,176 152,176" fill="rgba(22,93,255,0.28)"/>` +
      `<line x1="108" y1="${yW}" x2="452" y2="${yW}" stroke="${lineColor}" stroke-width="2.5"/>` +
      `<line x1="120" y1="${yWarn}" x2="440" y2="${yWarn}" stroke="#F7BA1E" stroke-width="1.2" stroke-dasharray="5,3"/>` +
      `<line x1="120" y1="${yEnsure}" x2="440" y2="${yEnsure}" stroke="#FF7D00" stroke-width="1.2" stroke-dasharray="4,3"/>` +
      `<text x="26" y="${Math.max(16, yL - 6)}" font-size="11" font-weight="600" fill="#1d2129">左岸堤顶 ${cL.toFixed(2)}m</text>` +
      `<text x="534" y="${Math.max(16, yR - 6)}" text-anchor="end" font-size="11" font-weight="600" fill="#1d2129">右岸堤顶 ${cR.toFixed(2)}m</text>` +
      `<text x="280" y="22" text-anchor="middle" font-size="12" font-weight="700" fill="${lineColor}">${titleLabel}</text>` +
      `<text x="158" y="${yWarn - 4}" font-size="10" fill="#b7791f">警戒 ${warn.toFixed(2)}m</text>` +
      `<text x="402" y="${yEnsure - 4}" text-anchor="end" font-size="10" fill="#d95d00">保证 ${ensure.toFixed(2)}m</text>` +
      `</svg>`
    )
  }

  function buildTyphoonTracks(nowTs) {
    const store = global.FieldTyphoonStore
    const catalog = (store && typeof store.impactedTyphoonTracks === 'function')
      ? store.impactedTyphoonTracks()
      : [
        { id: '202633', code: '202633', name: '灿都', startTime: '2026-12-24 08:00', maxWind: '14级', summary: '强台风级，外围环流影响余姚' },
        { id: '202632', code: '202632', name: '查帕卡', startTime: '2026-12-04 00:00', maxWind: '11级', summary: '强热带风暴级，影响余姚沿海及山区' },
        { id: '202631', code: '202631', name: '烟花', startTime: '2026-08-10 08:00', maxWind: '13级', summary: '台风级，近距离正面影响余姚' },
      ]
    const list = (catalog && catalog.length ? catalog : []).slice(0, 5)
    return list.map((item, idx) => {
      const parsed = item.startTime ? new Date(String(item.startTime).replace(' ', 'T')) : new Date(nowTs || Date.now())
      const anchorTs = Number.isFinite(parsed.getTime()) ? parsed.getTime() + 24 * 3600000 : Number(nowTs || Date.now())
      const fmtPoint = (offsetH) => fmtHour(new Date(anchorTs + offsetH * 3600000))
      const latShift = (idx % 3 - 1) * 0.14
      const lngShift = (idx % 2 === 0 ? 0 : 0.18)
      const pts = [
        { offsetH: -24, phase: '-24h 实测', observed: true, isCurrent: false, coord: [28.78 + latShift, 122.74 + lngShift], level: '台风', pressure: 966, windSpeed: 36, color: '#165DFF' },
        { offsetH: -18, phase: '-18h 实测', observed: true, isCurrent: false, coord: [29.08 + latShift, 122.44 + lngShift], level: '强台风', pressure: 958, windSpeed: 40, color: '#165DFF' },
        { offsetH: -12, phase: '-12h 实测', observed: true, isCurrent: false, coord: [29.38 + latShift, 122.12 + lngShift], level: '强台风', pressure: 955, windSpeed: 42, color: '#165DFF' },
        { offsetH: -6,  phase: '-6h 实测',  observed: true, isCurrent: false, coord: [29.74 + latShift, 121.66 + lngShift], level: '强台风', pressure: 958, windSpeed: 42, color: '#165DFF' },
        { offsetH: 0,   phase: '0h 峰期',   observed: true, isCurrent: true,  coord: [29.96 + latShift, 121.38 + lngShift], level: '强台风', pressure: 960, windSpeed: 40, color: '#F53F3F' },
        { offsetH: 6,   phase: '+6h 预报',  observed: false, isCurrent: false, coord: [30.08 + latShift, 121.14 + lngShift], level: '台风', pressure: 968, windSpeed: 35, color: '#FF7D00' },
        { offsetH: 12,  phase: '+12h 预报', observed: false, isCurrent: false, coord: [30.21 + latShift, 120.89 + lngShift], level: '台风', pressure: 975, windSpeed: 32, color: '#FF7D00' },
        { offsetH: 24,  phase: '+24h 预报', observed: false, isCurrent: false, coord: [30.46 + latShift, 120.48 + lngShift], level: '强热带风暴', pressure: 982, windSpeed: 26, color: '#F7BA1E' },
        { offsetH: 48,  phase: '+48h 预报', observed: false, isCurrent: false, coord: [30.88 + latShift, 119.95 + lngShift], level: '热带风暴', pressure: 990, windSpeed: 20, color: '#3491FA' },
      ]
      return {
        key: item.id || item.code,
        id: item.id || item.code,
        name: item.name || '烟花',
        code: item.code || '202631',
        statusText: item.status || '历史回放',
        startTime: item.startTime || '',
        summary: item.summary || '',
        level: idx === 1 ? '强热带风暴 (STS)' : '强台风 (STY)',
        pressure: 960 + idx * 4,
        windSpeed: Math.max(28, 40 - idx * 3),
        moveDir: '西北偏西',
        moveSpeed: 18,
        r7Km: 220,
        r10Km: 65,
        r12Km: 24,
        currentCoord: pts[4].coord,
        points: pts.map((p) => ({ ...p, time: fmtPoint(p.offsetH) })),
      }
    })
  }

  function buildVideoSceneSvg(title, sceneTag, online, isDrone) {
    if (!online) {
      return (
        `<svg viewBox="0 0 640 300" style="width:100%;height:auto;border-radius:6px;background:#1e293b;">` +
        `<text x="320" y="140" text-anchor="middle" fill="#94a3b8" font-size="16" font-weight="600">设备离线 · 暂未接入视频信号</text>` +
        `<text x="320" y="168" text-anchor="middle" fill="#64748b" font-size="12">${title}</text>` +
        `</svg>`
      )
    }
    const bg = isDrone ? '#0f293c' : '#132f44'
    const water = isDrone ? '#175e7a' : '#1c6d8c'
    return (
      `<svg viewBox="0 0 640 300" style="width:100%;height:auto;border-radius:6px;background:${bg};">` +
      `<rect x="0" y="175" width="640" height="125" fill="${water}" opacity="0.82"/>` +
      `<path d="M130 205 L210 135 H430 L510 205 Z" fill="#1e4964" stroke="rgba(127,251,245,0.55)" stroke-width="1.8"/>` +
      (isDrone
        ? `<polyline points="90,235 210,180 340,145 480,120 570,90" fill="none" stroke="#f8c247" stroke-width="2.5" stroke-dasharray="8,5"/><circle cx="340" cy="145" r="24" fill="none" stroke="#7ffbf5" stroke-width="1.4"/><line x1="312" y1="145" x2="368" y2="145" stroke="#7ffbf5" stroke-width="1.2"/><line x1="340" y1="117" x2="340" y2="173" stroke="#7ffbf5" stroke-width="1.2"/>`
        : `<rect x="200" y="150" width="24" height="55" fill="#2b6484"/><rect x="275" y="150" width="24" height="55" fill="#2b6484"/><rect x="350" y="150" width="24" height="55" fill="#2b6484"/><rect x="425" y="150" width="24" height="55" fill="#2b6484"/>`) +
      `<circle cx="24" cy="24" r="5" fill="#13f6bb"/>` +
      `<text x="36" y="28" fill="#e2f8ff" font-size="12" font-weight="600">LIVE · ${title}</text>` +
      `<text x="618" y="28" text-anchor="end" fill="#9fd7e4" font-size="11">${sceneTag || '实时监控画面'}</text>` +
      `</svg>`
    )
  }

  global.Forecast2SituationData = {
    POINT_ORDER,
    POINT_META,
    CATEGORY_META,
    VIDEO_CAMERAS,
    buildDataset,
    buildTyphoonTracks,
    buildReservoirSeries,
    buildStationSeries,
    buildWorksSeries,
    buildReservoirHydroSpecs,
    buildZvCurveSpec,
    buildStationProcessSpec,
    buildMultiIndicatorSpecs,
    buildStationTableCols,
    buildGenericStationObj,
    latestValueOfType,
    buildWorksProcessSpec,
    buildWorksFlowSpec,
    buildCityRainProcessSpec,
    buildZoneRainBarSpec,
    buildLiveProfileSpec,
    buildDamSvg,
    buildCrossSectionSvg,
    buildSluiceGateSvg,
    buildPumpUnitSvg,
    buildLeveeSectionSvg,
    buildVideoSceneSvg,
  }
})(window)
