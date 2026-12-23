;(function () {
  /**
   * 水利一张图。底图为高德（GCJ-02）。
   * 市界、乡镇界来自行政区划边界，不是测绘红线。
   * 水闸、泵站优先取工程档案的经纬度；档案缺坐标时，水闸回退同名测站坐标，泵站回退泵站.xlsx 导入坐标。
   * 没有线位或坐标的河区、分区、水系、堤防只出现在清单里。
   */
  const HOME = { center: [30.045, 121.156], zoom: 11 }
  const BASEMAPS = {
    basic: {
      label: '基础地图',
      url: 'https://webrd0{s}.is.autonavi.com/appmaptile?lang=zh_cn&size=1&scale=1&style=7&x={x}&y={y}&z={z}',
      subdomains: ['1', '2', '3', '4'],
      attribution: '基础地图 © 高德',
    },
    satellite: {
      label: '卫星地图',
      url: 'https://webst0{s}.is.autonavi.com/appmaptile?style=6&x={x}&y={y}&z={z}',
      subdomains: ['1', '2', '3', '4'],
      attribution: '卫星地图 © 高德',
    },
  }

  // 边界双层描边：浅色外沿压住底图，深青主线勾出行政范围。
  const PATH_STYLE = {
    cityCasing: { color: 'rgba(255,255,255,.92)', weight: 5.5, opacity: 0.9, fill: false, interactive: false, lineCap: 'round', lineJoin: 'round' },
    city: { color: '#0B4F6C', weight: 2, opacity: 0.92, fill: false, interactive: false, lineCap: 'round', lineJoin: 'round', className: 'wm-boundary-city' },
    township: { color: 'rgba(11,79,108,.5)', weight: 1.1, opacity: 0.8, dashArray: '5 4', fillColor: '#0B4F6C', fillOpacity: 0.035, lineCap: 'round', lineJoin: 'round' },
  }

  const HYDRO_ICON_GREEN = '#009A29'
  const PIN_MARK = {
    pump: {
      shape: '<circle r="11.4"/>',
      glyph: '<circle cx="12" cy="12" r="6.2" fill="none"/><path d="M12 9.6V5.2M13.7 13l3.8 2.2M10.3 13l-3.8 2.2"/>',
    },
  }

  function reservoirSymbolInner(color) {
    const c = color || HYDRO_ICON_GREEN
    return (
      '<circle r="9.6" fill="#fff" stroke="' + c + '" stroke-width="1.7"/>' +
      '<path d="M-9.6 0A9.6 9.6 0 0 0 9.6 0Z" fill="' + c + '" stroke="none"/>' +
      '<line x1="-12.8" y1="0" x2="12.8" y2="0" stroke="' + c + '" stroke-width="2.1" stroke-linecap="round"/>'
    )
  }

  function sluiceSymbolInner(color) {
    const c = color || HYDRO_ICON_GREEN
    return (
      '<circle r="10" fill="#fff" stroke="' + c + '" stroke-width="1.7"/>' +
      '<path d="M-7.5-5.5 0.8 0-7.5 5.5Z" fill="' + c + '" stroke="none"/>' +
      '<path d="M7.5-5.5-0.8 0 7.5 5.5Z" fill="' + c + '" stroke="none"/>'
    )
  }

  function reservoirLayerInner(color) {
    const c = color || HYDRO_ICON_GREEN
    return (
      '<circle cx="12" cy="12" r="7.6" fill="#fff" stroke="' + c + '" stroke-width="1.5"/>' +
      '<path d="M4.4 12A7.6 7.6 0 0 0 19.6 12Z" fill="' + c + '" stroke="none"/>' +
      '<line x1="2.2" y1="12" x2="21.8" y2="12" stroke="' + c + '" stroke-width="1.8" stroke-linecap="round"/>'
    )
  }

  function sluiceLayerInner(color) {
    const c = color || HYDRO_ICON_GREEN
    return (
      '<circle cx="12" cy="12" r="8" fill="#fff" stroke="' + c + '" stroke-width="1.5"/>' +
      '<path d="M6.2 7.6 12.6 12 6.2 16.4Z" fill="' + c + '" stroke="none"/>' +
      '<path d="M17.8 7.6 11.4 12 17.8 16.4Z" fill="' + c + '" stroke="none"/>'
    )
  }

  const DIVISION_KEYS = ['township', 'riverZone', 'spatialZone', 'waterSystem']
  const ENGINEERING_KEYS = ['reservoir', 'sluice', 'pump', 'levee']
  const EMERGENCY_KEYS = ['warehouse', 'shelter', 'flood', 'plant', 'school', 'hospital', 'government', 'nursing', 'power', 'hazard']
  const LAYER_META = [
    { key: 'township', label: '乡镇／街道', group: 'division' },
    { key: 'riverZone', label: '河区', group: 'division' },
    { key: 'spatialZone', label: '分区', group: 'division' },
    { key: 'waterSystem', label: '水系', group: 'division' },
    { key: 'reservoir', label: '水库', group: 'engineering' },
    { key: 'sluice', label: '水闸', group: 'engineering' },
    { key: 'pump', label: '泵站', group: 'engineering' },
    { key: 'levee', label: '堤防', group: 'engineering' },
    { key: 'warehouse', label: '仓库', group: 'emergency' },
    { key: 'shelter', label: '避灾点', group: 'emergency' },
    { key: 'flood', label: '易涝点', group: 'emergency' },
    { key: 'plant', label: '水厂', group: 'emergency' },
    { key: 'school', label: '学校', group: 'emergency' },
    { key: 'hospital', label: '医院', group: 'emergency' },
    { key: 'government', label: '政府机构', group: 'emergency' },
    { key: 'nursing', label: '敬老院', group: 'emergency' },
    { key: 'power', label: '电力设施', group: 'emergency' },
    { key: 'hazard', label: '危化企业', group: 'emergency' },
  ]
  const GROUP_META = [
    { key: 'division', label: '空间划分', keys: DIVISION_KEYS },
    { key: 'engineering', label: '工程分布', keys: ENGINEERING_KEYS },
    { key: 'emergency', label: '应急对象', keys: EMERGENCY_KEYS },
  ]
  const LAYER_ICONS = {
    township: '<path d="M12 21s7-6.2 7-11a7 7 0 1 0-14 0c0 4.8 7 11 7 11z"/><circle cx="12" cy="10" r="2.2"/>',
    riverZone: '<path d="M4 7h7v6H4zM13 11h7v6h-7z"/><path d="M8 7V4M16 11V8"/>',
    spatialZone: '<path d="M4 4h7v7H4zM13 4h7v7h-7zM4 13h7v7H4zM13 13h7v7h-7z"/>',
    waterSystem: '<path d="M3 8c2 0 2-2 4-2s2 2 4 2 2-2 4-2 2 2 4 2"/><path d="M3 13c2 0 2-2 4-2s2 2 4 2 2-2 4-2 2 2 4 2"/><path d="M3 18c2 0 2-2 4-2s2 2 4 2 2-2 4-2 2 2 4 2"/>',
    pump: '<circle cx="12" cy="12" r="3.2"/><path d="M12 5v3.2M12 15.8V19M5 12h3.2M15.8 12H19"/>',
    levee: '<path d="M3 16 8 8h8l5 8"/><path d="M3 19h18"/>',
  }
  const LIST_COLUMNS = {
    township: [
      { key: 'name', title: '名称' },
      { key: 'code', title: '编码' },
      { key: 'kind', title: '类型' },
    ],
    riverZone: [
      { key: 'name', title: '名称' },
      { key: 'code', title: '编码' },
      { key: 'kind', title: '类型' },
    ],
    spatialZone: [
      { key: 'name', title: '名称' },
      { key: 'code', title: '编码' },
      { key: 'kind', title: '类型' },
    ],
    waterSystem: [
      { key: 'name', title: '名称' },
      { key: 'code', title: '编码' },
      { key: 'kind', title: '类型' },
    ],
    reservoir: [
      { key: 'name', title: '工程名称' },
      { key: 'code', title: '工程代码' },
      { key: 'scale', title: '规模' },
      { key: 'grade', title: '等别' },
    ],
    sluice: [
      { key: 'name', title: '工程名称' },
      { key: 'code', title: '工程代码' },
      { key: 'sluiceType', title: '水闸类型' },
      { key: 'scale', title: '规模' },
    ],
    pump: [
      { key: 'name', title: '工程名称' },
      { key: 'code', title: '工程代码' },
      { key: 'purpose', title: '用途' },
      { key: 'scale', title: '规模' },
    ],
    levee: [
      { key: 'name', title: '工程名称' },
      { key: 'code', title: '工程代码' },
      { key: 'leveeType', title: '堤防类型' },
      { key: 'level', title: '堤防级别' },
    ],
  }
  EMERGENCY_KEYS.forEach((key) => {
    LIST_COLUMNS[key] = [
      { key: 'name', title: '名称' },
      { key: 'code', title: '编码' },
      { key: 'summary', title: '位置' },
    ]
  })

  const ENGINEERED = [
    { id: '1', type: 'reservoir', code: 'SK-YY-001', name: '四明湖水库', scale: '大(2)型', grade: 'Ⅱ等', location: '梁弄镇四明湖库区' },
    { id: '2', type: 'reservoir', code: 'SK-YY-002', name: '梁辉水库', scale: '中型', grade: 'Ⅲ等', location: '梁辉溪' },
    { id: '3', type: 'reservoir', code: 'SK-YY-003', name: '车厩水库', scale: '中型', grade: 'Ⅲ等', location: '车厩溪' },
    { id: '4', type: 'reservoir', code: 'SK-YY-004', name: '陆埠水库', scale: '小(1)型', grade: 'Ⅳ等', location: '陆埠溪' },
    { id: '5', type: 'sluice', code: 'ZA-YY-001', name: '蜀山大闸', sluiceType: '节制闸', scale: '大型', location: '姚江干流' },
    { id: '6', type: 'sluice', code: 'ZA-YY-002', name: '丈亭闸', sluiceType: '挡潮闸', scale: '中型', location: '姚江干流' },
    { id: '7', type: 'sluice', code: 'ZA-YY-003', name: '双溪口水闸', sluiceType: '进水闸', scale: '中型', location: '双溪河' },
    { id: '8', type: 'sluice', code: 'ZA-YY-004', name: '后横江闸', sluiceType: '排水（涝）闸', scale: '小型', location: '后横江' },
    { id: '9', type: 'pump', code: 'BZ-YY-001', name: '梁辉泵站', purpose: '排涝', scale: '中型', location: '梁辉溪' },
    { id: '10', type: 'pump', code: 'BZ-YY-002', name: '牟山湖泵站', purpose: '灌溉', scale: '小型', location: '牟山北干河' },
    { id: '11', type: 'levee', code: 'DF-YY-001', name: '姚江干流左岸堤防', leveeType: '河堤', level: '2级', location: '姚江干流' },
    { id: '12', type: 'levee', code: 'DF-YY-002', name: '慈江右岸堤防', leveeType: '河堤', level: '3级', location: '慈江' },
  ]

  const FEATURES = []

  function featureById(id) {
    return FEATURES.find((item) => item.id === id) || null
  }

  function markSvg(pin, active) {
    if (pin === 'reservoir') {
      return '<svg class="wm-mark wm-mark--hydro' + (active ? ' is-active' : '') + '" viewBox="-16 -16 32 32" aria-hidden="true">'
        + reservoirSymbolInner()
        + '</svg>'
    }
    if (pin === 'sluice') {
      return '<svg class="wm-mark wm-mark--hydro' + (active ? ' is-active' : '') + '" viewBox="-16 -16 32 32" aria-hidden="true">'
        + sluiceSymbolInner()
        + '</svg>'
    }
    const spec = PIN_MARK[pin]
    if (!spec) return ''
    return '<svg class="wm-mark' + (active ? ' is-active' : '') + '" viewBox="-16 -16 32 32" aria-hidden="true">'
      + '<g class="wm-mark-body">' + spec.shape + '</g>'
      + '<g class="wm-mark-glyph" transform="translate(-7.5 -7.5) scale(0.625)">' + spec.glyph + '</g>'
      + '</svg>'
  }

  function escapeHtml(value) {
    return String(value == null ? '' : value)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
  }

  function archiveHref(entity, id) {
    if (!window.SpatialArchive) return ''
    return window.SpatialArchive.href(entity, 'detail', { id: id })
  }

  function matchStation(name) {
    const stations = (window.WaterAssetImport && window.WaterAssetImport.stations) || []
    const bare = String(name || '').replace(/水库|水闸|大闸|泵站|闸$/g, '')
    const hits = stations.filter((item) => {
      if (!item.lng || !item.lat) return false
      return item.name === name || item.name === bare || String(item.name).indexOf(name) === 0
    })
    hits.sort((a, b) => String(a.name).length - String(b.name).length)
    return hits[0] || null
  }

  function coordPair(lng, lat) {
    // 空值会被 Number 转成 0，必须先拦截，否则工程档案缺坐标时会落到 (0, 0)。
    if (lng === '' || lat === '' || lng == null || lat == null) return null
    const x = Number(lng)
    const y = Number(lat)
    if (!isFinite(x) || !isFinite(y) || (x === 0 && y === 0)) return null
    if (x < -180 || x > 180 || y < -90 || y > 90) return null
    return [y, x]
  }

  // 工程档案是泵站、水闸坐标的维护入口，地图只读取已录入的经纬度。
  const ARCHIVE_BY_KEY = (() => {
    const index = {}
    if (!window.EngineeringArchive) return index
    const records = window.EngineeringArchive.load() || []
    records.forEach((record) => {
      if (!record || !record.code) return
      index[record.type + '|' + record.code] = record
    })
    return index
  })()

  function archiveCoord(type, code) {
    const record = ARCHIVE_BY_KEY[type + '|' + code]
    return record ? coordPair(record.longitude, record.latitude) : null
  }

  function pushFeature(feature) {
    FEATURES.push(feature)
  }

  function buildCatalogFeatures() {
    const store = window.SpatialArchive
    const data = store && store.data
    if (!data) return
    ;(data.riverZones || []).forEach((item) => {
      pushFeature({
        id: item.key,
        layer: 'riverZone',
        name: item.name,
        kind: '河区',
        code: item.code || '',
        summary: '河区',
        rows: [
          { label: '类型', value: '河区' },
          { label: '编码', value: item.code || '' },
        ].filter((row) => row.value),
        href: archiveHref('riverZone', item.key),
        linkLabel: '查看档案',
      })
    })
    ;(data.spatialZones || []).forEach((item) => {
      pushFeature({
        id: item.key,
        layer: 'spatialZone',
        name: item.name,
        kind: item.zoneType || '分区',
        code: item.code || '',
        summary: item.zoneType || '分区',
        rows: [
          { label: '类型', value: item.zoneType || '分区' },
          { label: '编码', value: item.code || '' },
        ].filter((row) => row.value),
        href: archiveHref('spatialZone', item.key),
        linkLabel: '查看档案',
      })
    })
    ;(data.rivers || []).forEach((item) => {
      pushFeature({
        id: item.key,
        layer: 'waterSystem',
        name: item.name,
        kind: '水系',
        code: item.code || '',
        summary: '河流',
        rows: [
          { label: '类型', value: '河流' },
          { label: '编码', value: item.code || '' },
        ].filter((row) => row.value),
        href: archiveHref('river', item.key),
        linkLabel: '查看档案',
      })
    })
  }

  function engineeringShown(type, code, name) {
    if (!window.EngineeringArchive) return true
    const records = window.EngineeringArchive.load() || []
    const record = records.find((item) => item.type === type && ((code && item.code === code) || (name && item.name === name)))
    if (!record) return true
    return window.EngineeringArchive.isEnabled ? window.EngineeringArchive.isEnabled(record) : record.enabled !== false
  }

  function buildEngineeringFeatures() {
    const imported = (window.WaterAssetImport && window.WaterAssetImport.pumps) || []
    const importedNames = {}
    imported.forEach((pump) => { importedNames[pump.name] = true })
    ENGINEERED.forEach((item) => {
      if (!engineeringShown(item.type, item.code, item.name)) return
      if (item.type === 'pump' && importedNames[item.name]) return
      const station = item.type === 'reservoir' || item.type === 'sluice' ? matchStation(item.name) : null
      const fromArchive = item.type === 'sluice' || item.type === 'pump' ? archiveCoord(item.type, item.code) : null
      const latlng = fromArchive || (station ? coordPair(station.lng, station.lat) : null)
      const badge = item.grade || item.sluiceType || item.level || item.scale || ''
      const rows = []
      if (item.code) rows.push({ label: '工程代码', value: item.code })
      if (item.scale) rows.push({ label: '规模', value: item.scale })
      if (item.grade) rows.push({ label: '等别', value: item.grade })
      if (item.sluiceType) rows.push({ label: '水闸类型', value: item.sluiceType })
      if (item.purpose) rows.push({ label: '用途', value: item.purpose })
      if (item.leveeType) rows.push({ label: '堤防类型', value: item.leveeType })
      if (item.level) rows.push({ label: '堤防级别', value: item.level })
      if (item.location) rows.push({ label: '位置', value: item.location })
      pushFeature({
        id: item.type + '-' + item.id,
        layer: item.type,
        name: item.name,
        kind: { reservoir: '水库', sluice: '水闸', pump: '泵站', levee: '堤防' }[item.type],
        pin: item.type === 'levee' ? '' : item.type,
        code: item.code,
        scale: item.scale || '',
        grade: item.grade || '',
        sluiceType: item.sluiceType || '',
        purpose: item.purpose || '',
        leveeType: item.leveeType || '',
        level: item.level || '',
        summary: badge,
        badge: badge,
        latlng: latlng,
        rows: rows,
        href: './engineering-detail.html?type=' + item.type + '&id=' + item.id + '&tab=spatial',
        linkLabel: '查看工程档案',
      })
    })
    imported.forEach((pump) => {
      if (!engineeringShown('pump', pump.code, pump.name)) return
      const latlng = archiveCoord('pump', pump.code) || coordPair(pump.longitude, pump.latitude)
      const known = ENGINEERED.find((item) => item.type === 'pump' && item.name === pump.name)
      pushFeature({
        id: 'pump-import-' + pump.code,
        layer: 'pump',
        name: pump.name,
        kind: '泵站',
        pin: 'pump',
        code: pump.code || '',
        purpose: known ? known.purpose : '',
        scale: known ? known.scale : '',
        summary: known ? (known.scale || '泵站') : '泵站',
        badge: known ? (known.scale || '') : '',
        latlng: latlng,
        rows: [
          { label: '工程代码', value: pump.code || '' },
          known && known.purpose ? { label: '用途', value: known.purpose } : null,
          known && known.scale ? { label: '规模', value: known.scale } : null,
        ].filter((row) => row && row.value),
        href: known ? './engineering-detail.html?type=pump&id=' + known.id + '&tab=spatial' : '',
        linkLabel: known ? '查看工程档案' : '',
      })
    })
  }

  function addTownFeatures(collection) {
    const towns = (window.SpatialArchive && window.SpatialArchive.data && window.SpatialArchive.data.townships) || []
    const features = (collection && collection.features) || []
    if (!features.length) {
      towns.forEach((item) => {
        if (featureById(item.key)) return
        pushFeature({
          id: item.key,
          layer: 'township',
          name: item.name,
          kind: item.catalogType === 'street' ? '街道' : '乡镇',
          code: '',
          summary: item.catalogType === 'street' ? '街道' : '乡镇',
          rows: [{ label: '类型', value: item.catalogType === 'street' ? '街道' : '乡镇' }],
          href: archiveHref('township', item.key),
          linkLabel: '查看档案',
        })
      })
      return
    }
    features.forEach((feature, index) => {
      const name = (feature.properties && (feature.properties.name || feature.properties.fullname)) || ('乡镇' + (index + 1))
      const town = towns.find((item) => item.name === name)
      const kind = name.indexOf('街道') >= 0 ? '街道' : (name.indexOf('乡') >= 0 && name.indexOf('镇') < 0 ? '乡' : '乡镇')
      pushFeature({
        id: town ? town.key : 'town-' + index,
        layer: 'township',
        name: name,
        kind: kind,
        code: '',
        summary: kind,
        geojson: feature.geometry,
        rows: [{ label: '类型', value: kind }],
        href: town ? archiveHref('township', town.key) : '',
        linkLabel: town ? '查看档案' : '',
      })
    })
  }

  function ringArea(points) {
    const earth = 6378137
    if (points.length < 3) return 0
    let area = 0
    for (let i = 0; i < points.length; i += 1) {
      const p1 = points[i]
      const p2 = points[(i + 1) % points.length]
      area += (p2.lng - p1.lng) * Math.PI / 180 * (2 + Math.sin(p1.lat * Math.PI / 180) + Math.sin(p2.lat * Math.PI / 180))
    }
    return Math.abs(area * earth * earth / 2)
  }

  function buildEmergencyFeatures() {
    const catalog = window.EmergencyObjectStore
    if (!catalog) return
    const records = catalog.load()
    catalog.ORDER.forEach((type) => {
      const meta = catalog.TYPES[type]
      ;(records[type] || []).forEach((item) => {
        const archive = window.SpatialArchive
        const placeName = (entity, value) => {
          if (!value || !archive) return value || ''
          const named = archive.nameOf(entity, value)
          return named && named !== '—' ? named : value
        }
        const adminName = (value) => {
          if (!value || !archive) return value || ''
          const row = archive.administrativeRegions().find((item) => item.code === value || item.key === value || item.name === value)
          return row ? row.name : value
        }
        const latlng = coordPair(item.lng, item.lat)
        const place = [placeName('township', item.town), placeName('riverZone', item.basin), adminName(item.region), item.city].filter(Boolean).join(' · ')
        const rows = meta.fields
          .filter((field) => item[field.key])
          .map((field) => ({
            label: field.label,
            value: field.source === 'admin'
              ? adminName(item[field.key])
              : field.source === 'adminTown' || field.source === 'township'
                ? (function () {
                  const row = archive && archive.administrativeRegions().find((region) => region.code === item[field.key] || region.key === item[field.key] || region.name === item[field.key])
                  if (!row) return item[field.key]
                  return row.parentAdmin ? row.parentAdmin + ' / ' + row.name : row.name
                })()
                : field.source
                  ? placeName(field.source === 'township' ? 'township' : 'riverZone', item[field.key])
                  : item[field.key],
          }))
        pushFeature({
          id: 'emergency-' + type + '-' + item.id,
          layer: type,
          name: item.name || meta.label,
          kind: meta.label,
          pin: type,
          code: item.code || '',
          summary: place,
          badge: meta.label,
          latlng: latlng,
          rows: rows,
          href: './emergency-objects.html?type=' + type,
          linkLabel: '查看应急对象',
        })
      })
    })
  }

  const emergencyIcons = (window.EmergencyObjectStore && window.EmergencyObjectStore.ICONS) || {}
  EMERGENCY_KEYS.forEach((key) => {
    PIN_MARK[key] = {
      shape: '<circle r="11.4"/>',
      glyph: emergencyIcons[key] || '<circle cx="12" cy="12" r="2.4" fill="#fff" stroke="none"/>',
    }
  })

  buildCatalogFeatures()
  buildEngineeringFeatures()
  buildEmergencyFeatures()

  const WaterMapPage = {
    name: 'WaterMapPage',
    data() {
      return {
        layers: {
          township: false,
          riverZone: false,
          spatialZone: false,
          waterSystem: false,
          reservoir: true,
          sluice: true,
          pump: false,
          levee: false,
          warehouse: false,
          shelter: false,
          flood: false,
          plant: false,
          school: false,
          hospital: false,
          government: false,
          nursing: false,
          power: false,
          hazard: false,
        },
        basemap: 'basic',
        panel: '',
        layersOpen: true,
        legendOpen: false,
        listOpen: true,
        labelsOn: false,
        listGroup: 'engineering',
        listType: 'reservoir',
        page: 1,
        pageSize: 8,
        zoom: HOME.zoom,
        activeId: '',
        keyword: '',
        hits: [],
        measureMode: '',
        measureKind: '',
        measurePoints: [],
      }
    },
    computed: {
      active() {
        return featureById(this.activeId)
      },
      layerDivision: {
        get() {
          return DIVISION_KEYS.filter((key) => this.layers[key])
        },
        set(values) {
          DIVISION_KEYS.forEach((key) => { this.layers[key] = values.includes(key) })
        },
      },
      layerEngineering: {
        get() {
          return ENGINEERING_KEYS.filter((key) => this.layers[key])
        },
        set(values) {
          ENGINEERING_KEYS.forEach((key) => { this.layers[key] = values.includes(key) })
        },
      },
      divisionAll() {
        return DIVISION_KEYS.every((key) => this.layers[key])
      },
      engineeringAll() {
        return ENGINEERING_KEYS.every((key) => this.layers[key])
      },
      layerEmergency: {
        get() {
          return EMERGENCY_KEYS.filter((key) => this.layers[key])
        },
        set(values) {
          EMERGENCY_KEYS.forEach((key) => { this.layers[key] = values.includes(key) })
        },
      },
      emergencyAll() {
        return EMERGENCY_KEYS.every((key) => this.layers[key])
      },
      emergencyLayerMeta() {
        return LAYER_META.filter((item) => item.group === 'emergency')
      },
      divisionLayerMeta() {
        return LAYER_META.filter((item) => item.group === 'division')
      },
      engineeringLayerMeta() {
        return LAYER_META.filter((item) => item.group === 'engineering')
      },
      visibleGroups() {
        return GROUP_META.filter((group) => group.keys.some((key) => this.layers[key]))
      },
      activeGroupKeys() {
        const group = GROUP_META.find((item) => item.key === this.listGroup)
        return group ? group.keys.filter((key) => this.layers[key]) : []
      },
      checkedTypeMeta() {
        return LAYER_META.filter((item) => item.group === this.listGroup && this.layers[item.key])
      },
      filteredList() {
        const text = this.keyword.trim()
        const focus = this.listType && this.layers[this.listType] ? [this.listType] : this.activeGroupKeys
        return FEATURES.filter((item) => {
          if (!focus.includes(item.layer)) return false
          if (!text) return true
          return [item.name, item.kind, item.code, item.summary].some((value) => String(value || '').indexOf(text) >= 0)
        })
      },
      listColumns() {
        if (this.listType && LIST_COLUMNS[this.listType]) return LIST_COLUMNS[this.listType]
        return [
          { key: 'name', title: '名称' },
          { key: 'kind', title: '类型' },
          { key: 'code', title: '编码' },
        ]
      },
      pageCount() {
        return Math.max(1, Math.ceil(this.filteredList.length / this.pageSize))
      },
      pageRows() {
        const page = Math.min(this.page, this.pageCount)
        const start = (page - 1) * this.pageSize
        return this.filteredList.slice(start, start + this.pageSize)
      },
      measureText() {
        const points = this.measurePoints
        if (!this.measureKind || points.length < 2) return ''
        if (this.measureKind === 'line') {
          let meters = 0
          for (let i = 1; i < points.length; i += 1) {
            meters += L.latLng(points[i - 1]).distanceTo(L.latLng(points[i]))
          }
          return meters >= 1000 ? (meters / 1000).toFixed(2) + ' km' : Math.round(meters) + ' m'
        }
        if (points.length < 3) return ''
        const area = ringArea(points)
        return area >= 1e6 ? (area / 1e6).toFixed(2) + ' km²' : Math.round(area) + ' m²'
      },
    },
    watch: {
      layers: {
        deep: true,
        handler() {
          const prev = this._layerSnapshot || {}
          let opened = ''
          LAYER_META.forEach((item) => {
            if (this.layers[item.key] && !prev[item.key]) opened = item.key
          })
          this._layerSnapshot = Object.assign({}, this.layers)
          if (opened) {
            const group = GROUP_META.find((item) => item.keys.includes(opened))
            if (group) this.listGroup = group.key
            this.listType = opened
            this.listOpen = true
          } else if (!this.visibleGroups.some((group) => group.key === this.listGroup)) {
            this.listGroup = this.visibleGroups.length ? this.visibleGroups[0].key : ''
            this.listType = this.activeGroupKeys[0] || ''
          } else if (this.listType && !this.layers[this.listType]) {
            this.listType = this.activeGroupKeys[0] || ''
          }
          this.page = 1
          this.syncLayers()
        },
      },
      keyword() { this.page = 1 },
      listGroup(group) {
        const meta = GROUP_META.find((item) => item.key === group)
        const keys = meta ? meta.keys.filter((key) => this.layers[key]) : []
        if (!keys.includes(this.listType)) this.listType = keys[0] || ''
        this.page = 1
      },
      listType() { this.page = 1 },
      activeId() {
        this.paintActive()
        this.openCard(this.active)
      },
      labelsOn() { this.refreshSymbols() },
      listOpen() {
        if (this.map) this.$nextTick(() => this.map.invalidateSize())
      },
    },
    mounted() {
      this._drawn = {}
      this._layerSnapshot = Object.assign({}, this.layers)
      this.$nextTick(() => this.initMap())
    },
    beforeUnmount() {
      if (this.map) this.map.remove()
      window.removeEventListener('resize', this._onResize)
    },
    methods: {
      initMap() {
        const host = this.$refs.map
        if (!host || this.map) return
        const map = Vue.markRaw(L.map(host, {
          zoomControl: false,
          attributionControl: true,
          minZoom: 9,
          maxZoom: 18,
          maxBounds: L.latLngBounds([29.45, 120.55], [30.55, 121.85]),
          maxBoundsViscosity: 0.6,
        }))
        map.setView(HOME.center, HOME.zoom)
        map.attributionControl.setPrefix(false)
        L.control.zoom({ position: 'topleft' }).addTo(map)
        L.control.scale({ imperial: false, position: 'bottomleft', maxWidth: 120 }).addTo(map)
        this.map = map
        this._drawn = {}
        this.applyBasemap()
        this.loadBoundary()
        this.loadTowns()
        this.syncLayers()
        map.on('click', (event) => {
          if (this.measureMode) {
            this.measurePoints.push({ lat: event.latlng.lat, lng: event.latlng.lng })
            this.redrawMeasure()
            return
          }
          this.activeId = ''
        })
        map.on('popupclose', () => {
          if (this._suspendClose) return
          if (this.activeId) this.activeId = ''
        })
        map.on('zoomend', () => {
          this.zoom = map.getZoom()
          this.refreshSymbols()
        })
        this._onResize = () => map.invalidateSize()
        window.addEventListener('resize', this._onResize)
        window.setTimeout(() => map.invalidateSize(), 0)
      },
      loadBoundary() {
        fetch('./data/yuyao-boundary.json')
          .then((response) => response.json())
          .then((geo) => {
            if (!this.map) return
            if (this._cityCasing) this.map.removeLayer(this._cityCasing)
            if (this._city) this.map.removeLayer(this._city)
            this._cityCasing = Vue.markRaw(L.geoJSON(geo, {
              interactive: false,
              style: PATH_STYLE.cityCasing,
            }).addTo(this.map))
            this._city = Vue.markRaw(L.geoJSON(geo, {
              interactive: false,
              style: PATH_STYLE.city,
            }).addTo(this.map))
            if (this._base) this._base.bringToBack()
            this._cityCasing.bringToFront()
            this._city.bringToFront()
            Object.values(this._drawn || {}).forEach((layer) => layer.bringToFront && layer.bringToFront())
            this.map.fitBounds(this._city.getBounds().pad(0.04), { animate: false })
          })
          .catch(() => {})
      },
      loadTowns() {
        fetch('./data/yuyao-towns.json')
          .then((response) => (response.ok ? response.json() : null))
          .then((geo) => {
            addTownFeatures(geo)
            this.syncLayers()
          })
          .catch(() => {
            addTownFeatures(null)
            this.syncLayers()
          })
      },
      applyBasemap() {
        if (!this.map) return
        const spec = BASEMAPS[this.basemap] || BASEMAPS.basic
        if (this._base) this.map.removeLayer(this._base)
        this._base = Vue.markRaw(L.tileLayer(spec.url, {
          maxZoom: 18,
          subdomains: spec.subdomains || 'abc',
          attribution: spec.attribution,
        }))
        this._base.addTo(this.map)
        if (this._cityCasing) this._cityCasing.bringToFront()
        if (this._city) this._city.bringToFront()
        if (this._drawn) {
          Object.values(this._drawn).forEach((layer) => layer.bringToFront && layer.bringToFront())
        }
        if (this._measureLayer) this._measureLayer.bringToFront()
      },
      setBasemap(kind) {
        if (this.basemap === kind) return
        this.basemap = kind
        this.applyBasemap()
      },
      togglePanel(name) {
        this.panel = this.panel === name ? '' : name
      },
      setGroup(keys, on) {
        keys.forEach((key) => { this.layers[key] = on })
      },
      cellValue(row, key) {
        const value = row[key]
        if (value === undefined || value === null || value === '' || value === '待来源核定') return '—'
        return value
      },
      markHtml(pin) {
        return markSvg(pin, false)
      },
      emergencyIcon(type) {
        const store = window.EmergencyObjectStore
        return store && store.ICONS[type] ? store.iconSvg(type) : ''
      },
      layerIcon(type) {
        if (type === 'reservoir') {
          return '<svg class="wm-hydro-symbol" viewBox="0 0 24 24" aria-hidden="true">' + reservoirLayerInner() + '</svg>'
        }
        if (type === 'sluice') {
          return '<svg class="wm-hydro-symbol" viewBox="0 0 24 24" aria-hidden="true">' + sluiceLayerInner() + '</svg>'
        }
        const body = LAYER_ICONS[type]
        if (body) return '<svg viewBox="0 0 24 24" aria-hidden="true">' + body + '</svg>'
        return this.emergencyIcon(type)
      },
      goPage(page) {
        this.page = Math.min(this.pageCount, Math.max(1, page))
      },
      popupHtml(feature) {
        const rows = (feature.rows || []).map((row) => (
          '<p><span>' + escapeHtml(row.label) + '</span>' + escapeHtml(row.value) + '</p>'
        )).join('')
        const link = feature.href
          ? '<a href="' + escapeHtml(feature.href) + '">' + escapeHtml(feature.linkLabel || '查看档案') + '</a>'
          : ''
        return '<div class="wm-popup"><h3>' + escapeHtml(feature.name) + '</h3>' + rows + link + '</div>'
      },
      featureLatLng(feature) {
        if (!feature) return null
        if (feature.latlng) return L.latLng(feature.latlng[0], feature.latlng[1])
        if (!feature.geojson) return null
        const bounds = L.geoJSON(feature.geojson).getBounds()
        return bounds.isValid() ? bounds.getCenter() : null
      },
      openCard(feature) {
        if (!this.map) return
        this._suspendClose = true
        if (!feature) {
          this.map.closePopup()
          this.$nextTick(() => { this._suspendClose = false })
          return
        }
        const latlng = this.featureLatLng(feature)
        if (!latlng) {
          this.map.closePopup()
          this.$nextTick(() => { this._suspendClose = false })
          return
        }
        const popup = L.popup({
          className: 'wm-popup-wrap',
          closeButton: true,
          autoPan: true,
          autoPanPaddingTopLeft: [this.layersOpen ? 248 : 24, 24],
          autoPanPaddingBottomRight: [this.listOpen ? 400 : 24, 72],
          offset: [0, -12],
          maxWidth: 280,
        }).setLatLng(latlng).setContent(this.popupHtml(feature))
        popup.openOn(this.map)
        this.$nextTick(() => { this._suspendClose = false })
      },
      addFeature(feature) {
        if (!feature.latlng && !feature.geojson) return null
        const map = this.map
        let layer
        if (feature.latlng) {
          layer = L.marker(feature.latlng, {
            icon: this.pinIcon(feature, false),
            keyboard: true,
            title: feature.name,
            zIndexOffset: 200,
          })
          layer.setActive = (on) => layer.setIcon(this.pinIcon(feature, on))
        } else {
          layer = L.geoJSON(feature.geojson, {
            style: () => this.pathStyle(feature, false),
          })
          layer.setActive = (on) => layer.setStyle(this.pathStyle(feature, on))
        }
        layer.on('click', (event) => {
          if (this.measureMode) return
          L.DomEvent.stopPropagation(event)
          this.activeId = feature.id
          this.revealInList(feature)
        })
        this.bindPathLabel(layer, feature)
        layer.addTo(map)
        if (this.activeId === feature.id && layer.setActive) layer.setActive(true)
        return Vue.markRaw(layer)
      },
      pinLabel(feature) {
        const zoom = this.zoom || HOME.zoom
        if (!this.labelsOn && zoom < 12) return ''
        if (zoom >= 14 && feature.badge) return feature.name + ' · ' + feature.badge
        return feature.name
      },
      pinIcon(feature, active) {
        const label = this.pinLabel(feature)
        return L.divIcon({
          className: 'wm-divicon',
          html: '<div class="wm-pin is-' + feature.pin + (active ? ' is-active' : '') + '">'
            + markSvg(feature.pin, active)
            + (label ? '<span>' + escapeHtml(label) + '</span>' : '')
            + '</div>',
          iconSize: [28, 28],
          iconAnchor: [14, 14],
        })
      },
      bindPathLabel(layer, feature) {
        if (!layer || feature.latlng || !layer.bindTooltip) return
        const zoom = this.zoom || HOME.zoom
        const text = zoom >= 14 && feature.badge ? feature.name + ' · ' + feature.badge : feature.name
        const permanent = this.labelsOn || zoom >= 13
        layer.unbindTooltip()
        layer.bindTooltip(text, { sticky: !permanent, permanent, direction: 'center', className: 'wm-tip', opacity: 1 })
      },
      refreshSymbols() {
        if (!this._drawn) return
        Object.keys(this._drawn).forEach((id) => {
          const feature = featureById(id)
          const layer = this._drawn[id]
          if (!feature || !layer) return
          if (feature.latlng && layer.setIcon) layer.setIcon(this.pinIcon(feature, id === this.activeId))
          else this.bindPathLabel(layer, feature)
        })
      },
      revealInList(feature) {
        if (!feature) return
        const group = (GROUP_META.find((item) => item.keys.includes(feature.layer)) || {}).key || ''
        const changed = this.listGroup !== group || this.listType !== feature.layer
        if (group) this.listGroup = group
        this.listType = feature.layer
        const apply = () => {
          const index = this.filteredList.findIndex((item) => item.id === feature.id)
          if (index >= 0) this.page = Math.floor(index / this.pageSize) + 1
        }
        if (changed) this.$nextTick(apply)
        else apply()
      },
      pathStyle(feature, active) {
        const base = PATH_STYLE[feature.layer] || PATH_STYLE.township
        if (!active) return base
        return Object.assign({}, base, {
          weight: (base.weight || 2) + 1.5,
          fillOpacity: base.fillOpacity ? 0.28 : base.fillOpacity,
        })
      },
      syncLayers() {
        if (!this.map) return
        FEATURES.forEach((feature) => {
          const visible = !!this.layers[feature.layer]
          const drawn = this._drawn[feature.id]
          if (visible && !drawn) {
            const layer = this.addFeature(feature)
            if (layer) this._drawn[feature.id] = layer
          }
          if (!visible && drawn) {
            this.map.removeLayer(drawn)
            delete this._drawn[feature.id]
            if (this.activeId === feature.id) this.activeId = ''
          }
        })
        this.paintActive()
        this.refreshSymbols()
      },
      paintActive() {
        if (!this._drawn) return
        Object.keys(this._drawn).forEach((id) => {
          const layer = this._drawn[id]
          if (layer.setActive) layer.setActive(id === this.activeId)
        })
      },
      offsetFocus() {
        if (!this.map) return
        const root = this.map.getContainer().parentElement
        const list = root.querySelector('.wm-list')
        const layers = root.querySelector('.wm-layers')
        const listW = this.listOpen && list ? list.offsetWidth + 24 : 0
        const layerW = this.layersOpen && layers ? layers.offsetWidth + 24 : 0
        const dx = (layerW - listW) / 2
        if (dx) this.map.panBy([-dx, 0], { animate: false })
      },
      locate(feature) {
        if (!feature || !this.map) return
        this.layers[feature.layer] = true
        this.revealInList(feature)
        this.activeId = feature.id
        this.$nextTick(() => {
          this.syncLayers()
          if (feature.latlng) {
            this.map.setView(feature.latlng, Math.max(this.map.getZoom(), 14), { animate: false })
            this.offsetFocus()
          } else if (feature.geojson) {
            const bounds = L.geoJSON(feature.geojson).getBounds()
            if (bounds.isValid()) this.map.fitBounds(bounds.pad(0.3), { maxZoom: 14, animate: false })
            this.offsetFocus()
          }
          this.openCard(feature)
        })
      },
      runSearch() {
        const text = this.keyword.trim()
        if (!text) return
        const match = (item) => [item.name, item.kind, item.code, item.summary].some((value) => String(value || '').indexOf(text) >= 0)
        const target = this.filteredList.find(match)
          || FEATURES.find((item) => this.layers[item.layer] && match(item))
        if (target) this.locate(target)
      },
      startMeasure(kind) {
        if (this.measureMode === kind) {
          this.finishMeasure()
          return
        }
        this.clearMeasure(false)
        this.measureMode = kind
        this.measureKind = kind
        if (this.map) {
          this.map.doubleClickZoom.disable()
          this.map.getContainer().classList.add('is-measuring')
        }
      },
      finishMeasure() {
        this.measureMode = ''
        if (this.measurePoints.length < (this.measureKind === 'area' ? 3 : 2)) this.clearMeasure(true)
        if (this.map) {
          this.map.doubleClickZoom.enable()
          this.map.getContainer().classList.remove('is-measuring')
        }
      },
      clearMeasure(keepKind) {
        this.measurePoints = []
        this.measureMode = ''
        if (!keepKind) this.measureKind = ''
        if (this._measureLayer && this.map) {
          this.map.removeLayer(this._measureLayer)
          this._measureLayer = null
        }
        if (this.map) {
          this.map.doubleClickZoom.enable()
          this.map.getContainer().classList.remove('is-measuring')
        }
      },
      redrawMeasure() {
        if (!this.map) return
        if (this._measureLayer) this.map.removeLayer(this._measureLayer)
        const points = this.measurePoints.map((item) => L.latLng(item.lat, item.lng))
        const group = L.layerGroup()
        if (this.measureKind === 'area' && points.length >= 3) {
          L.polygon(points, { color: '#165DFF', weight: 2, fillColor: '#165DFF', fillOpacity: 0.15 }).addTo(group)
        } else if (points.length >= 2) {
          L.polyline(points, { color: '#165DFF', weight: 2 }).addTo(group)
        }
        points.forEach((point) => {
          L.circleMarker(point, {
            radius: 4,
            color: '#165DFF',
            weight: 2,
            fillColor: '#fff',
            fillOpacity: 1,
          }).addTo(group)
        })
        group.addTo(this.map)
        this._measureLayer = Vue.markRaw(group)
      },
      resetView() {
        this.clearMeasure(false)
        this.activeId = ''
        if (!this.map) return
        if (this._city) this.map.fitBounds(this._city.getBounds().pad(0.04), { animate: false })
        else this.map.setView(HOME.center, HOME.zoom, { animate: false })
      },
    },
    template: `
      <div class="spatial-page is-water-map">
        <div class="wm-stage" :class="{ 'is-layers-open': layersOpen, 'is-list-open': listOpen }">
          <div ref="map" class="wm-map"></div>

          <aside v-show="layersOpen" class="wm-dock wm-layers" aria-label="图层">
            <div class="wm-panel-head">图层</div>
            <div class="wm-panel-body">
              <div class="wm-group-head">
                <span>空间划分</span>
                <button type="button" @click="setGroup(['township', 'riverZone', 'spatialZone', 'waterSystem'], !divisionAll)">{{ divisionAll ? '取消全选' : '全选' }}</button>
              </div>
              <a-checkbox-group v-model="layerDivision" direction="vertical">
                <a-checkbox v-for="item in divisionLayerMeta" :key="item.key" :value="item.key">
                  <span class="wm-type-name"><span class="wm-type-icon" v-html="layerIcon(item.key)"></span>{{ item.label }}</span>
                </a-checkbox>
              </a-checkbox-group>
              <div class="wm-group-head">
                <span>工程分布</span>
                <button type="button" @click="setGroup(['reservoir', 'sluice', 'pump', 'levee'], !engineeringAll)">{{ engineeringAll ? '取消全选' : '全选' }}</button>
              </div>
              <a-checkbox-group v-model="layerEngineering" direction="vertical">
                <a-checkbox v-for="item in engineeringLayerMeta" :key="item.key" :value="item.key">
                  <span class="wm-type-name"><span class="wm-type-icon" v-html="layerIcon(item.key)"></span>{{ item.label }}</span>
                </a-checkbox>
              </a-checkbox-group>
              <div class="wm-group-head">
                <span>应急对象</span>
                <button type="button" @click="setGroup(['warehouse', 'shelter', 'flood', 'plant', 'school', 'hospital', 'government', 'nursing', 'power', 'hazard'], !emergencyAll)">{{ emergencyAll ? '取消全选' : '全选' }}</button>
              </div>
              <a-checkbox-group v-model="layerEmergency" direction="vertical">
                <a-checkbox v-for="item in emergencyLayerMeta" :key="item.key" :value="item.key">
                  <span class="wm-type-name"><span class="wm-type-icon" v-html="layerIcon(item.key)"></span>{{ item.label }}</span>
                </a-checkbox>
              </a-checkbox-group>
            </div>
            <label class="wm-label-toggle">
              <input type="checkbox" v-model="labelsOn">
              <span>图标信息</span>
            </label>
          </aside>

          <button type="button" class="wm-list-handle" :class="{ 'is-open': listOpen }" @click="listOpen = !listOpen">{{ listOpen ? '收起' : '清单' }}</button>

          <aside v-show="listOpen" class="wm-dock wm-list" aria-label="对象清单">
            <div class="wm-panel-head">对象清单</div>
            <div class="wm-list-body">
              <a-tabs v-if="visibleGroups.length" :active-key="listGroup" class="wm-line-tabs" @change="listGroup = $event">
                <a-tab-pane v-for="group in visibleGroups" :key="group.key" :title="group.label" />
              </a-tabs>
              <a-tabs v-if="checkedTypeMeta.length" :active-key="listType" class="wm-line-tabs wm-line-tabs--type" @change="listType = $event">
                <a-tab-pane v-for="item in checkedTypeMeta" :key="item.key">
                  <template #title><span class="wm-type-name"><span class="wm-type-icon" v-html="layerIcon(item.key)"></span>{{ item.label }}</span></template>
                </a-tab-pane>
              </a-tabs>
              <div class="wm-search">
                <input v-model="keyword" type="search" placeholder="搜索名称或编码" aria-label="地图搜索" @keydown.enter.prevent="runSearch">
                <button type="button" @click="runSearch">定位</button>
              </div>
              <div class="wm-table-wrap">
                <table class="wm-table">
                  <thead>
                    <tr><th v-for="col in listColumns" :key="col.key">{{ col.title }}</th></tr>
                  </thead>
                  <tbody>
                    <tr v-for="row in pageRows" :key="row.id" :class="{ 'is-on': row.id === activeId }" @click="locate(row)">
                      <td v-for="col in listColumns" :key="col.key">{{ cellValue(row, col.key) }}</td>
                    </tr>
                    <tr v-if="!pageRows.length"><td :colspan="listColumns.length">当前图层没有匹配对象</td></tr>
                  </tbody>
                </table>
              </div>
              <div class="wm-pager">
                <span>{{ filteredList.length }} 条</span>
                <button type="button" :disabled="page <= 1" @click="goPage(page - 1)">上一页</button>
                <span>{{ Math.min(page, pageCount) }} / {{ pageCount }}</span>
                <button type="button" :disabled="page >= pageCount" @click="goPage(page + 1)">下一页</button>
              </div>
            </div>
          </aside>

          <aside v-if="panel === 'base'" class="wm-panel" aria-label="底图">
            <div class="wm-panel-head">底图</div>
            <div class="wm-panel-body">
              <div class="wm-base-list" role="group" aria-label="底图类型">
                <button type="button" :class="{ 'is-on': basemap === 'basic' }" @click="setBasemap('basic')">基础地图</button>
                <button type="button" :class="{ 'is-on': basemap === 'satellite' }" @click="setBasemap('satellite')">卫星地图</button>
              </div>
            </div>
          </aside>

          <aside v-if="panel === 'tools'" class="wm-panel" aria-label="工具">
            <div class="wm-panel-head">工具</div>
            <div class="wm-panel-body">
              <div class="wm-measure">
                <button type="button" :class="{ 'is-on': measureMode === 'line' }" @click="startMeasure('line')">测距</button>
                <button type="button" :class="{ 'is-on': measureMode === 'area' }" @click="startMeasure('area')">测面</button>
                <button type="button" @click="finishMeasure">完成</button>
                <button type="button" @click="clearMeasure(false)">清除</button>
              </div>
              <p v-if="measureText" class="wm-measure-result">{{ measureKind === 'area' ? '面积' : '长度' }} {{ measureText }}</p>
            </div>
          </aside>

          <div class="wm-toolbar" role="toolbar" aria-label="地图工具">
            <button type="button" :class="{ 'is-on': layersOpen }" @click="layersOpen = !layersOpen"><i class="fa-solid fa-layer-group"></i><span>图层</span></button>
            <button type="button" :class="{ 'is-on': panel === 'base' }" @click="togglePanel('base')"><i class="fa-solid fa-map"></i><span>底图</span></button>
            <button type="button" :class="{ 'is-on': panel === 'tools' }" @click="togglePanel('tools')"><i class="fa-solid fa-wrench"></i><span>工具</span></button>
            <button type="button" @click="resetView"><i class="fa-solid fa-crosshairs"></i><span>复位</span></button>
          </div>
        </div>
      </div>
    `,
  }

  mountProPage({
    pageKey: 'water/map',
    title: '水利一张图 · 空间划分与工程分布',
    pageComponent: WaterMapPage,
    breadcrumb: true,
  })
})()
