/**
 * 共享组件：水雨情站点详情弹窗（water-station detail modal）
 * 供「水雨情测站（monitoring-bindings.html）」与「数据查询（rainfall-list.html）」等模块复用。
 * 包含 4 个页签：过程数据（AntV G2 v5 图/表）、关联断面（SVG 横剖面示意）、关联视频、详细信息。
 */
;(function (global) {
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

  const FALLBACK_VIDEO_CAMERAS = [
    { id: 'CAM-YY-01', name: '姚江干流-永思桥断面（左岸）', position: '河道断面/水尺', online: true },
    { id: 'CAM-YY-02', name: '姚江干流-永思桥断面（右岸）', position: '河道断面/水尺', online: true },
    { id: 'CAM-YY-03', name: '姚江干流-开丰桥断面（上游）', position: '河道断面/水尺', online: true },
    { id: 'CAM-YY-04', name: '姚江干流-开丰桥断面（下游）', position: '河道断面/水尺', online: false },
    { id: 'CAM-YY-05', name: '姚江大闸-闸上候潮排涝球机', position: '闸门/闸上下游', online: true },
    { id: 'CAM-YY-06', name: '姚江大闸-闸下外江潮位枪机', position: '闸门/闸上下游', online: false },
  ]

  function loadVideoCatalog() {
    if (global.VideoStore && typeof global.VideoStore.catalogForSelect === 'function') {
      const list = global.VideoStore.catalogForSelect(true)
      if (Array.isArray(list) && list.length) return list
    }
    return FALLBACK_VIDEO_CAMERAS.slice()
  }

  function resolveStationVideoIds(station) {
    if (!station) return []
    const base = Array.isArray(station.videos) ? station.videos.map(String).filter(Boolean) : []
    if (global.VideoStore && typeof global.VideoStore.idsForObject === 'function' && station.code) {
      const vsIds = global.VideoStore.idsForObject('station', station.code, station.name)
      if (station.videoStoreSynced) return vsIds
      return Array.from(new Set(base.concat(vsIds)))
    }
    return base
  }

  const DETAIL_FLOW_WARNING = 50

  function pad2(n) {
    return n < 10 ? '0' + n : String(n)
  }

  function round(v, digits) {
    const p = Math.pow(10, digits)
    return Math.round(v * p) / p
  }

  function fmtDateTime(date) {
    return (
      pad2(date.getMonth() + 1) + '-' + pad2(date.getDate()) + ' ' +
      pad2(date.getHours()) + ':' + pad2(date.getMinutes())
    )
  }

  function fmtNum(v, digits) {
    return v === null || v === undefined ? '—' : Number(v).toFixed(digits)
  }

  function dateKey(date) {
    return date.getFullYear() + '-' + pad2(date.getMonth() + 1) + '-' + pad2(date.getDate())
  }

  function parseDateKey(text) {
    const parts = String(text || '').split('-')
    return new Date(Number(parts[0]), Number(parts[1]) - 1, Number(parts[2]), 0, 0, 0, 0)
  }

  function fmtCnTime(ts) {
    const date = new Date(ts)
    return (
      (date.getMonth() + 1) + '月' + date.getDate() + '日 ' +
      pad2(date.getHours()) + ':' + pad2(date.getMinutes())
    )
  }

  function datasetToday() {
    return (global.HydrologyDataset && global.HydrologyDataset.TODAY) || '2026-12-28'
  }

  function shiftDayText(text, days) {
    const date = parseDateKey(text)
    date.setDate(date.getDate() + days)
    return dateKey(date)
  }

  function detailBounds() {
    const today = datasetToday()
    return { from: shiftDayText(today, -364), to: today }
  }

  function defaultDetailRange() {
    const to = detailBounds().to
    return [shiftDayText(to, -6), to]
  }

  function clampRange(range) {
    const bounds = detailBounds()
    if (!Array.isArray(range) || range.length !== 2 || !range[0] || !range[1]) {
      return defaultDetailRange()
    }
    let from = String(range[0]).slice(0, 10)
    let to = String(range[1]).slice(0, 10)
    if (from > to) {
      const tmp = from
      from = to
      to = tmp
    }
    if (to > bounds.to) to = bounds.to
    if (from < bounds.from) from = bounds.from
    if (from > to) from = to
    return [from, to]
  }

  function spatialList(name) {
    const archive = global.SpatialArchive
    return archive && archive.data && Array.isArray(archive.data[name]) ? archive.data[name] : []
  }

  function sectionByKey(key) {
    if (!key) return null
    return spatialList('sections').find((section) => section.key === key) || null
  }

  function reachInfoOf(section) {
    const link = section && Array.isArray(section.reachLinks) ? section.reachLinks[0] : null
    const reach = link ? spatialList('reaches').find((item) => item.key === link.reachKey) : null
    return { reachName: reach ? reach.name : '', stake: link ? link.stake || '' : '' }
  }

  function sectionGeometry(section) {
    const num = (value) => (value === null || value === undefined || value === '' ? null : (Number.isFinite(Number(value)) ? Number(value) : null))
    return {
      bed: num(section && section.bed),
      leftBank: num(section && section.leftCrest),
      rightBank: num(section && section.rightCrest),
    }
  }

  function pointTypesOfRecord(record) {
    if (!record || !record.devices) return []
    const adopted = record.devices.filter((d) => d.adopted !== 'no')
    const source = record.localEdited || adopted.length || !record.devices.length ? adopted : record.devices
    const types = []
    source.forEach((d) => {
      if (POINT_META[d.type] && types.indexOf(d.type) === -1) types.push(d.type)
    })
    return POINT_ORDER.filter((key) => types.indexOf(key) !== -1)
  }

  function normalizeCategoryList(list) {
    const raw = Array.isArray(list) ? list : (list ? [list] : [])
    const result = []
    raw.forEach((item) => {
      const key = item === 'mountain-rain' ? 'rain' : item
      if (key && key !== 'unknown' && CATEGORY_META[key] && result.indexOf(key) === -1) result.push(key)
    })
    return result
  }

  function buildDetailSeries(station, from, to, stepMinutes) {
    const dataset = global.HydrologyDataset
    const types = pointTypesOfRecord(station)
    if (!dataset || !dataset.sites || !types.length) return []
    const series = {}
    types.forEach((type) => {
      series[type] = dataset.sites.series(station.code, type, from, to, stepMinutes)
    })
    const timeline = series[types[0]] || []
    return timeline.map(function (point, index) {
      const row = { ts: point.ts, time: fmtDateTime(new Date(point.ts)) }
      types.forEach((type) => {
        const item = series[type][index]
        row[type] = item && item.value !== null && item.value !== undefined ? item.value : null
      })
      return row
    })
  }

  function loadAllStations() {
    const seed = global.MonitoringBindingsSeed || []
    const store = global.MonitoringPrepStore
    const list = store && typeof store.loadStations === 'function' ? store.loadStations(seed) : seed.slice()
    return (list || []).filter((r) => r && !r.deleted)
  }

  function resolveStationByCode(code, fallbackName, fallbackPoints) {
    const targetCode = String(code || '').trim()
    const list = loadAllStations()
    const hit = list.find((s) => String(s.code) === targetCode)
    if (hit) return hit
    const pts = Array.isArray(fallbackPoints) && fallbackPoints.length
      ? fallbackPoints.filter((p) => POINT_META[p])
      : ['rain']
    const devices = pts.map((p, idx) => ({
      uid: 'SYN-' + targetCode + '-' + idx,
      name: (fallbackName || targetCode) + (POINT_META[p] ? POINT_META[p].label + '计' : '测点'),
      sid: targetCode + '-' + p.toUpperCase(),
      adopted: 'yes',
      role: 'main',
      type: p,
      index: '5分钟',
    }))
    return {
      id: 'syn-' + targetCode,
      code: targetCode,
      name: fallbackName || targetCode,
      category: pts.indexOf('flow') !== -1 ? 'flow-station' : (pts.indexOf('level') !== -1 ? 'river-level' : 'rain'),
      categories: pts.indexOf('flow') !== -1 ? ['flow-station'] : (pts.indexOf('level') !== -1 ? ['river-level'] : ['rain']),
      basin: '—',
      town: '—',
      status: 'normal',
      visible: 'show',
      appVisible: true,
      videos: [],
      devices,
    }
  }

  const StationDetailModal = {
    name: 'StationDetailModal',
    props: {
      visible: { type: Boolean, default: false },
      station: { type: Object, default: null },
      allStations: { type: Array, default: () => [] },
      initialRange: { type: Array, default: null },
      initialTypeTab: { type: String, default: '' },
      editable: { type: Boolean, default: false },
    },
    emits: ['close', 'edit-station'],
    data() {
      return {
        categoryMeta: CATEGORY_META,
        pointMeta: POINT_META,
        detailMainTab: 'process',
        activeVideoId: '',
        detailView: 'chart',
        detailTypeTab: 'all',
        detailRange: defaultDetailRange(),
        detailInterval: 60,
        intervalOptions: [
          { label: '15分钟', value: 15 },
          { label: '30分钟', value: 30 },
          { label: '1小时', value: 60 },
        ],
        detailPage: 1,
        detailPageSize: 20,
      }
    },
    computed: {
      stationList() {
        return this.allStations && this.allStations.length ? this.allStations : loadAllStations()
      },
      detailPointTypes() {
        return this.station ? pointTypesOfRecord(this.station) : []
      },
      detailMainTabs() {
        return [
          { key: 'process', label: '过程数据' },
          { key: 'section', label: '关联断面' },
          { key: 'video', label: '关联视频' },
          { key: 'info', label: '详细信息' },
        ]
      },
      detailSection() {
        return sectionByKey(this.station && this.station.sectionKey)
      },
      detailSectionMeta() {
        const section = this.detailSection
        if (!section) return null
        const water = section.water || {}
        const reach = reachInfoOf(section)
        return {
          key: section.key,
          name: section.name,
          code: section.code,
          reachName: reach.reachName,
          stake: reach.stake,
          warn: Number(water.warn) > 0 ? Number(water.warn) : null,
          ensure: Number(water.ensure) > 0 ? Number(water.ensure) : null,
        }
      },
      detailWarnLevel() {
        const meta = this.detailSectionMeta
        if (meta && meta.warn !== null) return meta.warn
        const legacy = Number(this.station && this.station.warning)
        return legacy > 0 ? legacy : null
      },
      detailEnsureLevel() {
        const meta = this.detailSectionMeta
        if (meta && meta.ensure !== null) return meta.ensure
        const legacy = Number(this.station && this.station.guarantee)
        return legacy > 0 ? legacy : null
      },
      detailLatestLevel() {
        const rows = this.detailFilteredRows
        for (let i = rows.length - 1; i >= 0; i--) {
          if (rows[i].level !== null && rows[i].level !== undefined) return rows[i].level
        }
        return null
      },
      detailRangeMaxLevel() {
        let max = null
        this.detailFilteredRows.forEach((row) => {
          if (row.level === null || row.level === undefined) return
          if (max === null || row.level > max) max = row.level
        })
        return max
      },
      detailVideos() {
        const ids = resolveStationVideoIds(this.station)
        const catalog = loadVideoCatalog()
        return ids.map((id) => catalog.find((cam) => cam.id === id)).filter(Boolean)
      },
      detailVideoCount() {
        return this.detailVideos.length
      },
      activeVideo() {
        const videos = this.detailVideos
        if (!videos.length) return null
        return videos.find((cam) => cam.id === this.activeVideoId) || videos[0]
      },
      videoClock() {
        return datasetToday() + ' 10:53:44'
      },
      detailInfoItems() {
        const station = this.station
        if (!station) return []
        const categories = this.displayCategories(station).map((type) => CATEGORY_META[type].label).join('、')
        const points = pointTypesOfRecord(station).map((type) => POINT_META[type].label).join('、')
        const lng = Number(station.lng)
        const lat = Number(station.lat)
        const sectionMeta = this.detailSectionMeta
        const warning = sectionMeta && sectionMeta.warn !== null && sectionMeta.warn !== undefined ? sectionMeta.warn : Number(station.warning)
        const guarantee = sectionMeta && sectionMeta.ensure !== null && sectionMeta.ensure !== undefined ? sectionMeta.ensure : Number(station.guarantee)
        const status = { normal: '正常', offline: '离线', unknown: '未知' }[station.status] || '未知'
        const engRefs = (global.EngineeringArchive && global.EngineeringArchive.engineeringsForStation)
          ? global.EngineeringArchive.engineeringsForStation(station.code)
              .map((e) => {
                const segSuffix = (e.type === 'levee' && Array.isArray(e.segmentNames) && e.segmentNames.length)
                  ? ` · ${e.segmentNames.join(' / ')}`
                  : ''
                return `${e.name}${segSuffix}（${e.roles.join(' / ')}）`
              })
              .join('、')
          : ''
        return [
          { label: '站点编码', value: station.code || '—' },
          { label: '站点名称', value: station.name || '—' },
          { label: '站点类别', value: categories || '—' },
          { label: '监测指标', value: points || '未关联' },
          { label: '所在流域', value: station.basin || '—' },
          { label: '所在乡镇', value: station.town || '—' },
          { label: '经纬度', value: lng && lat ? lng.toFixed(4) + '°E, ' + lat.toFixed(4) + '°N' : '—' },
          { label: '关联断面', value: sectionMeta ? sectionMeta.name + '（' + sectionMeta.code + '）' : '未关联' },
          { label: '关联水利工程', value: engRefs || '未关联' },
          { label: '警戒水位', value: warning > 0 ? Number(warning).toFixed(2) + ' m' : '—' },
          { label: '保证水位', value: guarantee > 0 ? Number(guarantee).toFixed(2) + ' m' : '—' },
          { label: '历史最高水位', value: Number(station.historyMaxLevel) > 0 ? Number(station.historyMaxLevel).toFixed(2) + ' m' : '—' },
          { label: '设备数量', value: (station.devices || []).length + ' 台' },
          { label: '设备状态', value: status },
          { label: '展示设置', value: (station.visible === 'hide' ? '隐藏' : '显示') + ' / ' + (station.appVisible === false ? 'APP 不展示' : 'APP 展示') },
          { label: '关联视频', value: this.detailVideoCount ? this.detailVideoCount + ' 路' : '未关联' },
          {
            label: '关联测站测项',
            value: (Array.isArray(station.relatedStationItems) && station.relatedStationItems.length)
              ? station.relatedStationItems
                  .map((token) => {
                    const parts = String(token || '').split('::')
                    const stCode = parts[0] || ''
                    const itemId = parts[1] || ''
                    const hit = this.stationList.find((r) => r.code === stCode)
                    const dev = hit && Array.isArray(hit.devices)
                      ? hit.devices.find((d) => (d.sid || d.uid || d.type) === itemId)
                      : null
                    if (hit && dev) {
                      const typeLabel = (POINT_META[dev.type] && POINT_META[dev.type].label) || dev.type || '测项'
                      const stName = hit.name || hit.code
                      const devName = dev.name || typeLabel
                      const fullDev = devName.indexOf(stName) === 0 ? devName : (stName + ' · ' + devName)
                      return fullDev + '（' + typeLabel + '）'
                    }
                    return token
                  })
                  .join('、')
              : ((station.relatedStations || []).length
                ? station.relatedStations
                    .map((code) => {
                      const hit = this.stationList.find((r) => r.code === code)
                      return hit ? hit.name + '（' + hit.code + '）' : code
                    })
                    .join('、')
                : '未关联'),
          },
        ]
      },
      sectionView() {
        const meta = this.detailSectionMeta
        if (!meta) return null
        const geom = sectionGeometry(this.detailSection)
        if (geom.bed === null || geom.leftBank === null || geom.rightBank === null) return null
        const latest = this.detailLatestLevel
        const rangeMax = this.detailRangeMaxLevel
        const values = [geom.bed, geom.leftBank, geom.rightBank, meta.warn, meta.ensure, latest, rangeMax]
          .filter((value) => typeof value === 'number' && isFinite(value))
        const min = Math.min.apply(null, values) - 0.2
        const max = Math.max.apply(null, values) + 0.2
        const span = max - min || 1
        const top = 64
        const bottom = 250
        const leftTop = 88
        const rightTop = 632
        const leftBed = 286
        const rightBed = 434
        const yFor = (value) => round(top + ((max - value) / span) * (bottom - top), 1)
        const leftY = yFor(geom.leftBank)
        const rightY = yFor(geom.rightBank)
        const bedY = yFor(geom.bed)
        const clampY = (y) => Math.min(bedY, Math.max(Math.max(leftY, rightY), y))
        const xLeftAt = (y) => round(leftTop + (leftBed - leftTop) * (leftY === bedY ? 0 : (y - leftY) / (bedY - leftY)), 1)
        const xRightAt = (y) => round(rightTop - (rightTop - rightBed) * (rightY === bedY ? 0 : (y - rightY) / (bedY - rightY)), 1)
        const levelLine = (value, key) => {
          if (typeof value !== 'number' || !isFinite(value)) return null
          const y = clampY(yFor(value))
          return { key, y: round(y, 1), x1: xLeftAt(y), x2: xRightAt(y), label: value.toFixed(2) }
        }
        const waterY = latest === null ? null : round(clampY(yFor(latest)), 1)
        const status = latest === null ? '' : (meta.ensure !== null && latest >= meta.ensure ? '超保证' : meta.warn !== null && latest >= meta.warn ? '超警戒' : '正常')
        return {
          leftY: round(leftY, 1),
          rightY: round(rightY, 1),
          bedY: round(bedY, 1),
          leftTop,
          rightTop,
          leftBed,
          rightBed,
          leftText: geom.leftBank.toFixed(2),
          rightText: geom.rightBank.toFixed(2),
          bedText: geom.bed.toFixed(2),
          warn: levelLine(meta.warn, 'warn'),
          ensure: levelLine(meta.ensure, 'ensure'),
          rangeMax: levelLine(rangeMax, 'max'),
          waterY,
          waterLeft: waterY === null ? null : xLeftAt(waterY),
          waterRight: waterY === null ? null : xRightAt(waterY),
          latestText: latest === null ? '' : latest.toFixed(2),
          status,
        }
      },
      detailAllRows() {
        if (!this.station) return []
        const range = this.detailRange
        const bounds = detailBounds()
        const from = range && range[0] ? range[0] : bounds.from
        const to = range && range[1] ? range[1] : bounds.to
        const spanDays = Math.round((parseDateKey(to) - parseDateKey(from)) / 86400000) + 1
        const step = spanDays <= 3 ? 15 : spanDays <= 40 ? 60 : 1440
        return buildDetailSeries(this.station, from, to, step)
      },
      detailFilteredRows() {
        const rows = this.detailAllRows
        const range = this.detailRange
        if (!rows.length) return []
        if (!range || range.length !== 2 || !range[0] || !range[1]) return rows
        const from = parseDateKey(range[0]).getTime()
        const to = parseDateKey(range[1]).getTime() + 24 * 60 * 60 * 1000 - 1
        return rows.filter((row) => row.ts >= from && row.ts <= to)
      },
      detailTypeTabs() {
        const types = this.detailPointTypes
        const tabs = [{ key: 'all', label: '全部' }]
        if (types.indexOf('rain') !== -1) tabs.push({ key: 'rain', label: '雨量' })
        if (types.indexOf('flow') !== -1) tabs.push({ key: 'flow', label: '流量' })
        if (types.indexOf('level') !== -1) tabs.push({ key: 'level', label: '水位' })
        if (types.indexOf('velocity') !== -1) tabs.push({ key: 'velocity', label: '流速' })
        return tabs
      },
      detailShowRain() {
        return this.detailPointTypes.indexOf('rain') !== -1 && (this.detailTypeTab === 'all' || this.detailTypeTab === 'rain')
      },
      detailShowLevel() {
        return this.detailPointTypes.indexOf('level') !== -1 && (this.detailTypeTab === 'all' || this.detailTypeTab === 'level')
      },
      detailShowFlow() {
        return this.detailPointTypes.indexOf('flow') !== -1 && (this.detailTypeTab === 'all' || this.detailTypeTab === 'flow')
      },
      detailShowVelocity() {
        return this.detailPointTypes.indexOf('velocity') !== -1 && this.detailTypeTab === 'velocity'
      },
      detailBins() {
        const rows = this.detailFilteredRows
        const intervalMs = Number(this.detailInterval) * 60000
        const bucketMap = {}
        const order = []
        rows.forEach((row) => {
          const key = Math.floor(row.ts / intervalMs) * intervalMs
          if (!bucketMap[key]) {
            bucketMap[key] = { ts: key, rain: null, level: null, flow: null, velocity: null }
            order.push(key)
          }
          const bin = bucketMap[key]
          if (row.rain !== null) bin.rain = round((bin.rain || 0) + row.rain, 1)
          if (row.level !== null) bin.level = row.level
          if (row.flow !== null) bin.flow = row.flow
          if (row.velocity !== null) bin.velocity = row.velocity
        })
        order.sort((a, b) => a - b)
        let cum = 0
        return order.map((key) => {
          const bin = bucketMap[key]
          if (bin.rain !== null) cum = round(cum + bin.rain, 1)
          bin.cum = cum
          return bin
        })
      },
      detailLegend() {
        const list = []
        if (this.detailShowRain) {
          list.push({ key: 'rain', label: '实时雨量', shape: 'bar', color: 'rain' })
          list.push({ key: 'cum', label: '累计雨量', shape: 'line', color: 'cum' })
        }
        if (this.detailShowLevel) {
          list.push({ key: 'level', label: '实时水位', shape: 'line', color: 'level' })
          list.push({ key: 'warning', label: '警戒水位', shape: 'dash', color: 'warning' })
          if (this.detailEnsureLevel !== null) list.push({ key: 'ensure', label: '保证水位', shape: 'dash', color: 'ensure' })
        }
        if (this.detailShowFlow) {
          list.push({ key: 'flow', label: '实时流量', shape: 'line', color: 'flow' })
          list.push({ key: 'flowWarning', label: '警戒流量', shape: 'dash', color: 'flowWarning' })
        }
        if (this.detailShowVelocity) {
          list.push({ key: 'velocity', label: '实时流速', shape: 'line', color: 'velocity' })
        }
        return list
      },
      detailStatItems() {
        const rows = this.detailFilteredRows
        if (!rows.length) return []
        const items = []
        if (this.detailShowRain) {
          const totalRain = rows.reduce((sum, row) => sum + (row.rain || 0), 0)
          items.push({ key: 'rain', label: '时间范围累计雨量', value: totalRain.toFixed(1) + 'mm' })
        }
        if (this.detailShowLevel) {
          let maxRow = null
          let lastRow = null
          rows.forEach((row) => {
            if (row.level === null) return
            lastRow = row
            if (!maxRow || row.level > maxRow.level) maxRow = row
          })
          if (maxRow) {
            items.push({ key: 'levelMax', label: '时间范围最高水位', value: maxRow.level.toFixed(2) + 'm', extra: '（' + fmtCnTime(maxRow.ts) + '）' })
          }
          if (lastRow) items.push({ key: 'levelLast', label: '最新水位', value: lastRow.level.toFixed(2) + 'm' })
        }
        if (this.detailShowFlow) {
          let maxRow = null
          let lastRow = null
          rows.forEach((row) => {
            if (row.flow === null) return
            lastRow = row
            if (!maxRow || row.flow > maxRow.flow) maxRow = row
          })
          if (maxRow) {
            items.push({ key: 'flowMax', label: '时间范围最高流量', value: maxRow.flow.toFixed(1) + 'm³/s' })
          }
          if (lastRow) items.push({ key: 'flowLast', label: '最新流量', value: lastRow.flow.toFixed(1) + 'm³/s' })
        }
        if (this.detailShowVelocity) {
          let maxRow = null
          let lastRow = null
          rows.forEach((row) => {
            if (row.velocity === null) return
            lastRow = row
            if (!maxRow || row.velocity > maxRow.velocity) maxRow = row
          })
          if (maxRow) {
            items.push({ key: 'velocityMax', label: '时间范围最大流速', value: maxRow.velocity.toFixed(2) + 'm/s', extra: '（' + fmtCnTime(maxRow.ts) + '）' })
          }
          if (lastRow) items.push({ key: 'velocityLast', label: '最新流速', value: lastRow.velocity.toFixed(2) + 'm/s' })
        }
        return items
      },
      detailTableColumns() {
        const columns = [{ title: '时间', dataIndex: 'time', width: 150 }]
        if (this.detailShowRain) {
          columns.push({ title: '雨量(mm)', dataIndex: 'rainText', width: 120, align: 'right' })
          columns.push({ title: '累计雨量(mm)', dataIndex: 'cumText', width: 140, align: 'right' })
        }
        if (this.detailShowLevel) columns.push({ title: '水位(m)', dataIndex: 'levelText', width: 120, align: 'right' })
        if (this.detailShowFlow) columns.push({ title: '流量(m³/s)', dataIndex: 'flowText', width: 140, align: 'right' })
        if (this.detailShowVelocity) columns.push({ title: '流速(m/s)', dataIndex: 'velocityText', width: 120, align: 'right' })
        return columns
      },
      detailTableRows() {
        let cum = 0
        return this.detailFilteredRows.map((row) => {
          const item = { time: row.time }
          if (this.detailShowRain) {
            if (row.rain !== null) cum = round(cum + row.rain, 1)
            item.rainText = fmtNum(row.rain, 1)
            item.cumText = cum.toFixed(1)
          }
          if (this.detailShowLevel) item.levelText = fmtNum(row.level, 2)
          if (this.detailShowFlow) item.flowText = fmtNum(row.flow, 1)
          if (this.detailShowVelocity) item.velocityText = fmtNum(row.velocity, 2)
          return item
        })
      },
      detailTableData() {
        const start = (this.detailPage - 1) * this.detailPageSize
        return this.detailTableRows.slice(start, start + this.detailPageSize)
      },
      detailTableTotal() {
        return this.detailTableRows.length
      },
    },
    created() {
      this._processCharts = {}
    },
    watch: {
      visible(value) {
        if (value) {
          this.syncOpenState()
          this.$nextTick(() => this.renderProcessCharts())
        } else {
          this.destroyProcessCharts()
        }
      },
      station() {
        if (this.visible) {
          this.syncOpenState()
          this.$nextTick(() => this.renderProcessCharts())
        }
      },
      detailTypeTab() { this.detailPage = 1 },
      detailRange() { this.detailPage = 1 },
      detailInterval() { this.detailPage = 1 },
      detailBins: { deep: true, handler() { this.renderProcessCharts() } },
      detailShowRain() { this.renderProcessCharts() },
      detailShowLevel() { this.renderProcessCharts() },
      detailShowFlow() { this.renderProcessCharts() },
      detailShowVelocity() { this.renderProcessCharts() },
      detailView() { this.renderProcessCharts() },
      detailMainTab() { this.renderProcessCharts() },
    },
    beforeUnmount() {
      this.destroyProcessCharts()
    },
    methods: {
      syncOpenState() {
        this.detailMainTab = 'process'
        this.detailView = 'chart'
        this.activeVideoId = (this.detailVideos[0] || {}).id || ''
        const types = this.detailPointTypes
        if (this.initialTypeTab && (this.initialTypeTab === 'all' || types.indexOf(this.initialTypeTab) !== -1)) {
          this.detailTypeTab = this.initialTypeTab
        } else {
          this.detailTypeTab = types.length === 1 ? types[0] : 'all'
        }
        this.detailRange = clampRange(this.initialRange)
        this.detailInterval = 60
        this.detailPage = 1
      },
      closeDetail() {
        this.$emit('close')
      },
      displayCategories(record) {
        if (!record) return []
        if (Array.isArray(record.categories)) return normalizeCategoryList(record.categories)
        const dataset = global.HydrologyDataset
        if (dataset && dataset.sites && dataset.sites.typesOf) return dataset.sites.typesOf(record)
        return record.category && record.category !== 'unknown' ? [record.category] : []
      },
      deviceState(device, station) {
        if (!device) return { label: '未知', color: 'gray' }
        if (device.adopted === 'no') return { label: '未启用', color: 'gray' }
        if (station && station.status === 'offline') return { label: '离线', color: 'gray' }
        return { label: '正常', color: 'green' }
      },
      latestText(record, type) {
        const dataset = global.HydrologyDataset
        if (!dataset || !dataset.sites) return '—'
        const hourly = dataset.sites.hourly(record.code, type, dataset.TODAY)
        if (!hourly) return '—'
        const value = hourly[hourly.length - 1]
        if (value === null || value === undefined) return '—'
        const unit = (POINT_META[type] && POINT_META[type].unit) || ''
        return Number(value).toFixed(type === 'rain' ? 1 : 2) + unit
      },
      latestTimeText() {
        return datasetToday() + ' 23:00'
      },
      setDetailRangeAll() {
        const bounds = detailBounds()
        this.detailRange = [bounds.from, bounds.to]
      },
      shiftDetailRange(days) {
        const bounds = detailBounds()
        const from = parseDateKey(this.detailRange[0])
        const to = parseDateKey(this.detailRange[1])
        from.setDate(from.getDate() + days)
        to.setDate(to.getDate() + days)
        if (to.getTime() < parseDateKey(bounds.from).getTime() || from.getTime() > parseDateKey(bounds.to).getTime()) return
        this.detailRange = [dateKey(from), dateKey(to)]
      },
      onDetailPageChange(page) {
        this.detailPage = page
      },
      openSectionArchive() {
        const meta = this.detailSectionMeta
        if (!meta) return
        global.open('./control-section-archives.html?panel=detail&id=' + encodeURIComponent(meta.key), '_blank')
      },
      openStationEditorFromDetail() {
        if (!this.station) return
        if (this.editable) {
          this.$emit('close')
          this.$emit('edit-station', this.station)
        } else {
          global.location.href = './monitoring-bindings.html?code=' + encodeURIComponent(this.station.code)
        }
      },
      chartTimeLabel(ts) {
        const date = new Date(ts)
        return pad2(date.getMonth() + 1) + '-' + pad2(date.getDate()) + ' ' + pad2(date.getHours()) + ':' + pad2(date.getMinutes())
      },
      ensureProcessChart(key, refName, height) {
        const G2Ref = global.G2
        const el = this.$refs[refName]
        if (!G2Ref || !el || el.clientWidth <= 0) return null
        if (!this._processCharts[key]) {
          this._processCharts[key] = new G2Ref.Chart({ container: el, autoFit: true, height })
        }
        return this._processCharts[key]
      },
      processChartData() {
        return this.detailBins.map((bin) => ({
          time: this.chartTimeLabel(bin.ts),
          rain: bin.rain === null ? 0 : bin.rain,
          cum: bin.cum,
          level: bin.level,
          flow: bin.flow,
          velocity: bin.velocity,
        }))
      },
      renderProcessCharts() {
        if (!this.visible || this.detailMainTab !== 'process' || this.detailView !== 'chart') return
        if (!this.detailBins.length || !global.G2) return
        const data = this.processChartData()
        if (this.detailShowRain) this.drawRainChart(data)
        if (this.detailShowLevel) {
          this.drawMeasureChart('level', 'chartLevel', data, 'level', {
            title: '水位(m)', color: '#2f7fd8', tooltip: '水位(m)',
            warning: this.detailWarnLevel, warnColor: '#f7ba1e', warnLabel: '警戒水位',
            ensure: this.detailEnsureLevel, ensureColor: '#f53f3f',
          })
        }
        if (this.detailShowFlow) {
          this.drawMeasureChart('flow', 'chartFlow', data, 'flow', {
            title: '流量(m³/s)', color: '#13a8a8', tooltip: '流量(m³/s)',
            warning: DETAIL_FLOW_WARNING, warnColor: '#f7ba1e', warnLabel: '警戒流量', zero: true,
          })
        }
        if (this.detailShowVelocity) {
          this.drawMeasureChart('velocity', 'chartVelocity', data, 'velocity', {
            title: '流速(m/s)', color: '#23c343', tooltip: '流速(m/s)',
            warning: null, zero: true,
          })
        }
      },
      chartXAxis(data) {
        const step = Math.max(1, Math.ceil(data.length / 7))
        return {
          title: false,
          labelAutoRotate: false,
          labelAutoHide: false,
          labelFontSize: 11,
          labelFormatter: (value, index) => (index % step === 0 ? value : ''),
        }
      },
      drawRainChart(data) {
        const chart = this.ensureProcessChart('rain', 'chartRain', 170)
        if (!chart) return
        const xAxis = this.chartXAxis(data)
        chart.options({
          type: 'view',
          autoFit: true,
          data,
          children: [
            {
              type: 'interval',
              encode: { x: 'time', y: 'rain' },
              scale: { x: { type: 'band', padding: 0.2 }, y: { domainMin: 0, nice: true } },
              axis: { x: xAxis, y: { title: false } },
              style: { fill: '#8b7cf6', radiusTopLeft: 1, radiusTopRight: 1 },
              legend: false,
              tooltip: { title: 'time', items: [{ channel: 'y', name: '时段雨量(mm)' }] },
            },
            {
              type: 'line',
              encode: { x: 'time', y: 'cum' },
              scale: { y: { independent: true, domainMin: 0, nice: true } },
              axis: { x: xAxis, y: { title: false, position: 'right' } },
              style: { stroke: '#f2a33c', lineWidth: 2 },
              legend: false,
              tooltip: { title: 'time', items: [{ channel: 'y', name: '累计雨量(mm)' }] },
            },
          ],
          legend: false,
          animate: false,
        })
        chart.render().catch(function () {})
      },
      drawMeasureChart(key, refName, data, field, config) {
        const chart = this.ensureProcessChart(key, refName, 180)
        if (!chart) return
        const values = data
          .map((item) => item[field])
          .filter((value) => value !== null && value !== undefined && Number.isFinite(Number(value)))
          .map(Number)
        if (!values.length) return
        const warn = config.warning === null || config.warning === undefined ? null : Number(config.warning)
        const ensure = config.ensure === null || config.ensure === undefined ? null : Number(config.ensure)
        const extra = []
        if (warn !== null) extra.push(warn)
        if (ensure !== null) extra.push(ensure)
        const domain = [
          config.zero ? 0 : Math.min.apply(null, values.concat(extra)) - 0.1,
          Math.max.apply(null, values.concat(extra)) + 0.1,
        ]
        const xAxis = this.chartXAxis(data)
        chart.options({
          type: 'view',
          autoFit: true,
          data,
          scale: { x: { type: 'band', padding: 0.2 }, y: { domain } },
          children: [
            {
              type: 'line',
              encode: { x: 'time', y: field },
              axis: { x: xAxis, y: { title: false } },
              style: { stroke: config.color, lineWidth: 2 },
              legend: false,
              tooltip: { title: 'time', items: [{ channel: 'y', name: config.tooltip }] },
            },
            warn === null ? null : {
              type: 'lineY',
              data: [{ value: warn }],
              encode: { y: 'value' },
              style: { stroke: config.warnColor, lineDash: [6, 4], lineWidth: 1 },
              legend: false,
            },
            ensure === null ? null : {
              type: 'lineY',
              data: [{ value: ensure }],
              encode: { y: 'value' },
              style: { stroke: config.ensureColor, lineDash: [3, 3], lineWidth: 1 },
              legend: false,
            },
          ].filter(Boolean),
          legend: false,
          animate: false,
        })
        chart.render().catch(function () {})
      },
      destroyProcessCharts() {
        const charts = this._processCharts || {}
        Object.keys(charts).forEach((key) => {
          if (charts[key]) {
            try { charts[key].destroy() } catch (_) { /* ignore */ }
          }
        })
        this._processCharts = {}
      },
    },
    template: `
      <a-modal
        v-if="visible && station"
        :visible="true"
        :width="1040"
        :top="40"
        :align-center="false"
        :footer="false"
        modal-class="mon-detail-modal"
        unmount-on-close
        @cancel="closeDetail"
      >
        <template #title>
          <div class="mon-detail-head">
            <span class="mon-detail-title">{{ station.name }}</span>
            <a-tag v-for="type in displayCategories(station)" :key="type" :color="categoryMeta[type].color" size="small">{{ categoryMeta[type].label }}</a-tag>
            <a-tag v-if="!displayCategories(station).length" :color="categoryMeta.unknown.color" size="small">{{ categoryMeta.unknown.label }}</a-tag>
          </div>
        </template>

        <div class="mon-detail-body">
          <div class="mon-detail-main-tabs">
            <button
              v-for="tab in detailMainTabs"
              :key="tab.key"
              type="button"
              :class="{ 'is-active': detailMainTab === tab.key }"
              @click="detailMainTab = tab.key"
            >{{ tab.label }}</button>
          </div>

          <div v-show="detailMainTab === 'process'">
            <div class="mon-detail-toolbar">
              <div class="mon-detail-tabs">
                <button
                  v-for="tab in detailTypeTabs"
                  :key="tab.key"
                  type="button"
                  :class="{ 'is-active': detailTypeTab === tab.key }"
                  @click="detailTypeTab = tab.key"
                >{{ tab.label }}</button>
              </div>
              <div class="mon-detail-range">
                <a-range-picker
                  v-model="detailRange"
                  class="mon-detail-picker"
                  size="small"
                  format="YYYY-MM-DD"
                  value-format="YYYY-MM-DD"
                  :allow-clear="false"
                />
                <a-button-group size="small">
                  <a-button @click="setDetailRangeAll">全部</a-button>
                  <a-button @click="shiftDetailRange(-1)">前一天</a-button>
                  <a-button @click="shiftDetailRange(1)">后一天</a-button>
                </a-button-group>
                <a-select v-model="detailInterval" class="mon-detail-interval" size="small" :options="intervalOptions" />
              </div>
              <a-radio-group v-model="detailView" type="button" size="small" class="mon-detail-view">
                <a-radio value="chart">图</a-radio>
                <a-radio value="table">表</a-radio>
              </a-radio-group>
            </div>

            <div v-show="detailView === 'chart'" class="mon-detail-chart">
              <div v-if="detailBins.length && detailPointTypes.length" class="mon-chart-canvas">
                <div v-show="detailShowRain" class="mon-g2-block">
                  <div ref="chartRain" class="mon-g2-chart"></div>
                </div>
                <div v-show="detailShowLevel" class="mon-g2-block">
                  <div ref="chartLevel" class="mon-g2-chart is-level"></div>
                </div>
                <div v-show="detailShowFlow" class="mon-g2-block">
                  <div ref="chartFlow" class="mon-g2-chart is-level"></div>
                </div>
                <div v-show="detailShowVelocity" class="mon-g2-block">
                  <div ref="chartVelocity" class="mon-g2-chart is-level"></div>
                </div>
                <div class="mon-chart-legend">
                  <span v-for="item in detailLegend" :key="item.key" class="mon-chart-legend-item">
                    <i class="mon-legend-mark" :class="['is-' + item.shape, 'is-' + item.color]"></i>{{ item.label }}
                  </span>
                </div>
              </div>
              <div v-else-if="!detailPointTypes.length" class="mon-detail-empty">
                该站未关联雨量 / 水位 / 流量 / 流速测点，暂无可绘制的过程曲线。
              </div>
              <div v-else class="mon-detail-empty">当前时间范围无监测数据，请调整时间范围。</div>
            </div>

            <div v-show="detailView === 'table'" class="mon-table-panel">
              <a-table
                :columns="detailTableColumns"
                :data="detailTableData"
                :pagination="false"
                :bordered="false"
                size="small"
                :scroll="{ x: 760 }"
                row-key="time"
              />
              <div class="mon-table-footer">
                <span class="mon-table-hint">15 分钟粒度，缺测以「—」表示，不补 0</span>
                <a-pagination
                  v-model:current="detailPage"
                  :total="detailTableTotal"
                  :page-size="detailPageSize"
                  :show-total="true"
                  size="small"
                  @change="onDetailPageChange"
                />
              </div>
            </div>

            <div v-if="detailStatItems.length" class="mon-detail-stats">
              <div v-for="item in detailStatItems" :key="item.key" class="mon-stat-item">
                <span class="mon-stat-label">{{ item.label }}</span>
                <span class="mon-stat-value">{{ item.value }}</span>
                <span v-if="item.extra" class="mon-stat-extra">{{ item.extra }}</span>
              </div>
            </div>
          </div>

          <div v-show="detailMainTab === 'section'" class="mon-detail-section">
            <div v-if="!detailSectionMeta" class="mon-detail-empty is-column">
              <span>未关联断面</span>
              <a-button size="small" type="primary" @click="openStationEditorFromDetail">{{ editable ? '关联断面' : '前往测站管理配置' }}</a-button>
            </div>
            <div v-else-if="sectionView" class="mon-section-card">
              <div class="mon-section-head">
                <div>
                  <div class="mon-section-name">{{ detailSectionMeta.name }}</div>
                  <div class="mon-section-sub">
                    <template v-if="detailSectionMeta.reachName">{{ detailSectionMeta.reachName }}<template v-if="detailSectionMeta.stake"> · {{ detailSectionMeta.stake }}</template></template>
                    <template v-else>{{ detailSectionMeta.code }} · 河段待补</template>
                  </div>
                </div>
                <a-button size="small" @click="openSectionArchive">定位断面</a-button>
              </div>
              <div class="mon-section-canvas">
                <svg viewBox="0 0 720 300" role="img" :aria-label="detailSectionMeta.name + '断面示意'">
                  <path
                    class="mon-section-channel"
                    :d="'M ' + sectionView.leftTop + ' ' + sectionView.leftY + ' L ' + sectionView.leftBed + ' ' + sectionView.bedY + ' L ' + sectionView.rightBed + ' ' + sectionView.bedY + ' L ' + sectionView.rightTop + ' ' + sectionView.rightY + ' Z'"
                  />
                  <path
                    v-if="sectionView.waterY !== null"
                    class="mon-section-water"
                    :d="'M ' + sectionView.waterLeft + ' ' + sectionView.waterY + ' L ' + sectionView.leftBed + ' ' + sectionView.bedY + ' L ' + sectionView.rightBed + ' ' + sectionView.bedY + ' L ' + sectionView.waterRight + ' ' + sectionView.waterY + ' Z'"
                  />
                  <line
                    v-if="sectionView.waterY !== null"
                    class="mon-section-waterline"
                    :x1="sectionView.waterLeft"
                    :x2="sectionView.waterRight"
                    :y1="sectionView.waterY"
                    :y2="sectionView.waterY"
                  />
                  <g v-if="sectionView.ensure" class="mon-section-threshold is-ensure">
                    <line :x1="sectionView.ensure.x1" :x2="sectionView.ensure.x2" :y1="sectionView.ensure.y" :y2="sectionView.ensure.y" />
                    <text :x="sectionView.ensure.x2 + 8" :y="sectionView.ensure.y + 4">保证 {{ sectionView.ensure.label }}</text>
                  </g>
                  <g v-if="sectionView.rangeMax" class="mon-section-threshold is-max">
                    <line :x1="sectionView.rangeMax.x1" :x2="sectionView.rangeMax.x2" :y1="sectionView.rangeMax.y" :y2="sectionView.rangeMax.y" />
                    <text :x="sectionView.rangeMax.x2 + 8" :y="sectionView.rangeMax.y + 4">时段最高 {{ sectionView.rangeMax.label }}</text>
                  </g>
                  <g v-if="sectionView.warn" class="mon-section-threshold is-warn">
                    <line :x1="sectionView.warn.x1" :x2="sectionView.warn.x2" :y1="sectionView.warn.y" :y2="sectionView.warn.y" />
                    <text :x="sectionView.warn.x2 + 8" :y="sectionView.warn.y + 4">警戒 {{ sectionView.warn.label }}</text>
                  </g>
                  <rect class="mon-section-bank-mark" :x="sectionView.leftTop - 26" :y="sectionView.leftY - 7" width="52" height="7" rx="2" />
                  <rect class="mon-section-bank-mark" :x="sectionView.rightTop - 26" :y="sectionView.rightY - 7" width="52" height="7" rx="2" />
                  <text class="mon-section-label" :x="sectionView.leftTop - 24" :y="sectionView.leftY - 14">左岸堤顶 {{ sectionView.leftText }} m</text>
                  <text class="mon-section-label" :x="sectionView.rightTop + 24" :y="sectionView.rightY - 14" text-anchor="end">右岸堤顶 {{ sectionView.rightText }} m</text>
                  <text class="mon-section-axis" :x="sectionView.leftBed - 16" :y="sectionView.bedY + 20" text-anchor="end">左岸</text>
                  <text class="mon-section-axis" :x="sectionView.rightBed + 16" :y="sectionView.bedY + 20">右岸</text>
                  <text class="mon-section-label" x="360" :y="sectionView.bedY + 20" text-anchor="middle">河底 {{ sectionView.bedText }} m</text>
                  <g v-if="sectionView.waterY !== null">
                    <rect class="mon-section-pill" x="276" :y="sectionView.waterY - 13" width="168" height="26" rx="13" />
                    <text class="mon-section-pill-text" x="360" :y="sectionView.waterY + 5" text-anchor="middle">实时水位 {{ sectionView.latestText }} m · {{ sectionView.status }}</text>
                  </g>
                  <text v-else class="mon-section-axis" x="360" y="168" text-anchor="middle">该站暂无水位测点数据</text>
                </svg>
              </div>
            </div>
            <div v-else class="mon-detail-empty is-column">
              <span>断面左右堤顶或河底高程不完整，暂不能绘制横剖面</span>
              <a-button size="small" @click="openSectionArchive">查看断面档案</a-button>
            </div>
          </div>

          <div v-show="detailMainTab === 'video'" class="mon-detail-video">
            <div v-if="!detailVideos.length" class="mon-detail-empty is-column">
              <span>未关联视频监控</span>
              <a-button size="small" type="primary" @click="openStationEditorFromDetail">{{ editable ? '关联视频' : '前往测站管理配置' }}</a-button>
            </div>
            <div v-else class="mon-video-layout">
              <div class="mon-video-stage">
                <div class="mon-video-screen" :class="{ 'is-offline': activeVideo && !activeVideo.online }">
                  <div class="mon-video-hud is-top">
                    <span class="mon-video-cam">{{ activeVideo ? activeVideo.name : '' }}<em>1080P · 2Mbps</em></span>
                    <span class="mon-video-live">
                      <i class="mon-video-dot" :class="{ 'is-offline': activeVideo && !activeVideo.online }"></i>
                      {{ activeVideo && activeVideo.online ? 'LIVE' : 'OFFLINE' }} {{ videoClock }}
                    </span>
                  </div>
                  <div class="mon-video-scene" aria-hidden="true">
                    <span class="mon-video-hill is-left"></span>
                    <span class="mon-video-hill is-right"></span>
                    <span class="mon-video-water"></span>
                  </div>
                  <div class="mon-video-hud is-bottom">
                    <span>{{ station.name }} {{ station.code }}</span>
                    <span>云台 方位 0.0° · 俯仰 0.0° · 变倍 1.0x</span>
                  </div>
                </div>
              </div>
              <div class="mon-video-side">
                <div class="mon-video-side-head">
                  <span>关联视频</span>
                  <span class="mon-video-count">{{ detailVideos.length }} 路</span>
                </div>
                <div class="mon-video-list">
                  <button
                    v-for="cam in detailVideos"
                    :key="cam.id"
                    type="button"
                    class="mon-video-item"
                    :class="{ 'is-active': activeVideo && activeVideo.id === cam.id }"
                    :title="cam.name + ' · ' + cam.position"
                    @click="activeVideoId = cam.id"
                  >
                    <i class="mon-video-dot" :class="{ 'is-offline': !cam.online }"></i>
                    <span class="mon-video-item-name">{{ cam.name }}</span>
                    <span class="mon-video-item-state">{{ cam.online ? '在线' : '离线' }}</span>
                  </button>
                </div>
              </div>
            </div>
          </div>

          <div v-show="detailMainTab === 'info'" class="mon-detail-info">
            <div class="mon-info-grid">
              <div v-for="item in detailInfoItems" :key="item.label" class="mon-info-item">
                <span class="mon-info-label">{{ item.label }}</span>
                <span class="mon-info-value">{{ item.value }}</span>
              </div>
            </div>
            <div class="mon-info-devices">
              <div class="mon-info-section-title">监测项</div>
              <div v-if="station.devices && station.devices.length" class="mon-expand-scroll">
                <table class="mon-expand-table">
                  <thead>
                    <tr>
                      <th>测点名称</th>
                      <th>SID 编码</th>
                      <th>采用设备</th>
                      <th>监测项目</th>
                      <th>设备状态</th>
                      <th>最新测值</th>
                      <th>更新时间</th>
                    </tr>
                  </thead>
                  <tbody>
                    <tr v-for="device in station.devices" :key="device.uid || device.type">
                      <td>{{ device.name || '—' }}</td>
                      <td>{{ device.sid || '—' }}</td>
                      <td>
                        <a-switch :model-value="device.adopted !== 'no'" size="small" disabled />
                      </td>
                      <td>
                        <a-tag :color="pointMeta[device.type] ? pointMeta[device.type].color : 'gray'" size="small">
                          {{ pointMeta[device.type] ? pointMeta[device.type].label : device.type }}
                        </a-tag>
                      </td>
                      <td>
                        <a-tag :color="deviceState(device, station).color" size="small">{{ deviceState(device, station).label }}</a-tag>
                      </td>
                      <td class="mon-expand-value">{{ latestText(station, device.type) }}</td>
                      <td>{{ latestTimeText() }}</td>
                    </tr>
                  </tbody>
                </table>
              </div>
              <div v-else class="mon-detail-empty"><span>未关联测点</span></div>
            </div>
          </div>
        </div>
      </a-modal>
    `,
  }

  global.StationDetailModal = StationDetailModal
  global.StationDetailModalHelper = {
    loadAllStations,
    resolveStationByCode,
    clampRange,
    defaultDetailRange,
  }
})(window)
