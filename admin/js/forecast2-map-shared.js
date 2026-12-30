/**
 * 预报调度 2.0 · 流域 GIS 地图共享几何、站点符号、雨量网格与边界裁剪工具
 * - 全链路统一对齐 WaterAssetImport 台账坐标与 PlainMapBoundaries 余姚边界
 * - 供「一键模式」与「成果诊断中心」共用，避免重复维护与 SVG 模板散落
 */
;(function (global) {
  const MAP_HOME = { center: [30.032, 121.185], zoom: 11 }
  const BASEMAPS = {
    basic: {
      url: 'https://webrd0{s}.is.autonavi.com/appmaptile?lang=zh_cn&size=1&scale=1&style=7&x={x}&y={y}&z={z}',
      subdomains: ['1', '2', '3', '4'],
      attribution: '基础地图 © 高德',
    },
    satellite: {
      url: 'https://webst0{s}.is.autonavi.com/appmaptile?style=6&x={x}&y={y}&z={z}',
      subdomains: ['1', '2', '3', '4'],
      attribution: '卫星地图 © 高德',
    },
  }

  function roundVal(v, d) {
    const n = Number(v)
    if (!Number.isFinite(n)) return 0
    return Number(n.toFixed(d == null ? 2 : d))
  }

  function resolveAssetCoord(candidates, fallback, offset) {
    const imp = global.WaterAssetImport || {}
    const stations = imp.stations || []
    const pumps = imp.pumps || []
    const pools = [stations, pumps]
    const dLat = offset && Number.isFinite(Number(offset[0])) ? Number(offset[0]) : 0
    const dLng = offset && Number.isFinite(Number(offset[1])) ? Number(offset[1]) : 0
    for (let i = 0; i < candidates.length; i += 1) {
      const name = candidates[i]
      for (let p = 0; p < pools.length; p += 1) {
        const hit = pools[p].find((s) => s && (s.name === name || s.stnm === name) && s.lat != null && s.lng != null)
        if (hit) {
          const lat = Number(hit.lat)
          const lng = Number(hit.lng)
          if (Number.isFinite(lat) && Number.isFinite(lng) && lat > 29 && lat < 31 && lng > 120 && lng < 122) {
            return [roundVal(lat + dLat, 6), roundVal(lng + dLng, 6)]
          }
        }
      }
    }
    return [roundVal((fallback && fallback[0] || 30.0) + dLat, 6), roundVal((fallback && fallback[1] || 121.1) + dLng, 6)]
  }

  const reservoirs = {
    smh: resolveAssetCoord(['四明湖'], [29.950876, 121.048490]),
    lh:  resolveAssetCoord(['梁辉'], [29.986944, 121.156944]),
    lb:  resolveAssetCoord(['陆埠'], [29.956510, 121.230010]),
    sxk: resolveAssetCoord(['双溪口'], [29.930150, 121.333520]),
  }

  const gates = {
    'g-dm':  resolveAssetCoord(['斗门闸上', '斗门闸'], [30.050337, 121.083475]),
    'g-hhs': resolveAssetCoord(['后海舍闸上', '后海舍闸下'], [30.190784, 121.043431]),
    'g-hqj': resolveAssetCoord(['侯青江闸上', '侯青江闸下'], [30.048908, 121.170766], [0.0012, 0.0015]),
    'g-cj':  resolveAssetCoord(['慈江大闸', '慈江'], [29.985610, 121.397155]),
    'g-sy':  resolveAssetCoord(['上虞枢纽闸'], [29.972000, 120.965000]),
    'g-tm':  resolveAssetCoord(['通明闸上', '通明闸'], [29.961356, 121.000873]),
    'g-tjl': resolveAssetCoord(['陶家路闸上', '陶家路闸下'], [30.255802, 121.009495], [0, 0.0022]),
    'g-lhp': resolveAssetCoord(['临海浦闸上', '临海浦闸下'], [30.231843, 120.951142], [0, 0.0022]),
    'g-yj':  resolveAssetCoord(['姚江大闸上', '姚江大闸下'], [29.903556, 121.541361], [-0.0018, 0.0018]),
  }
  gates['g-1'] = gates['g-yj']
  gates['g-2'] = resolveAssetCoord(['蜀山大闸上', '蜀山大闸下'], [30.026917, 121.221211])
  gates['g-3'] = gates['g-tjl']
  gates['g-4'] = gates['g-lhp']
  gates['g-5'] = resolveAssetCoord(['丈亭'], [30.011246, 121.283939])

  const pumps = {
    'p-lah': resolveAssetCoord(['乐安湖泵站'], [30.042000, 121.032000]),
    'p-sm':  resolveAssetCoord(['泗门泵站'], [30.178000, 121.031300]),
    'p-hqj': resolveAssetCoord(['侯青江泵站', '侯青江闸下'], [30.046836, 121.170093], [-0.0024, -0.0016]),
    'p-cj':  resolveAssetCoord(['慈江泵站', '慈江'], [29.991473, 121.366128]),
    'p-sy':  resolveAssetCoord(['上虞枢纽泵'], [29.969000, 120.962000], [-0.0024, -0.0020]),
    'p-tjl': resolveAssetCoord(['陶家路泵站'], [30.258426, 121.005605], [0.0016, -0.0024]),
  }
  pumps['p-1'] = pumps['p-lah']
  pumps['p-2'] = pumps['p-sm']
  pumps['p-3'] = pumps['p-hqj']

  const rivers = {
    'wl-yy':   resolveAssetCoord(['余姚'], [30.046111, 121.161111]),
    'st-yy':   resolveAssetCoord(['余姚'], [30.046111, 121.161111]),
    'wl-zt':   resolveAssetCoord(['丈亭'], [30.011246, 121.283939]),
    'st-zt':   resolveAssetCoord(['丈亭'], [30.011246, 121.283939]),
    'wl-ss':   resolveAssetCoord(['蜀山大闸上'], [30.026917, 121.221211]),
    'st-ss':   resolveAssetCoord(['蜀山大闸上'], [30.026917, 121.221211]),
    'wl-yjz':  resolveAssetCoord(['姚江大闸上'], [29.903556, 121.541361], [0.0018, -0.0018]),
    'st-yjz':  resolveAssetCoord(['姚江大闸上'], [29.903556, 121.541361], [0.0018, -0.0018]),
    'wl-xhhy': resolveAssetCoord(['西横河堰上'], [30.056600, 121.132500]),
    'st-xhhy': resolveAssetCoord(['西横河堰上'], [30.056600, 121.132500]),
    'wl-lhps': resolveAssetCoord(['临海浦闸上'], [30.231843, 120.951142], [-0.0020, -0.0018]),
    'st-lhps': resolveAssetCoord(['临海浦闸上'], [30.231843, 120.951142], [-0.0020, -0.0018]),
    'wl-bd':   resolveAssetCoord(['北渡', '北渡站'], [29.895800, 121.483200]),
    'st-bd':   resolveAssetCoord(['北渡', '北渡站'], [29.895800, 121.483200]),
  }

  const tides = {
    tjl:      resolveAssetCoord(['陶家路闸下', '陶家路闸上'], [30.260649, 121.005224], [0.0028, 0.0012]),
    'td-tjl': resolveAssetCoord(['陶家路闸下', '陶家路闸上'], [30.260649, 121.005224], [0.0028, 0.0012]),
    lhp:      resolveAssetCoord(['临海浦闸下', '临海浦闸上'], [30.233710, 120.949753], [0.0025, 0.0005]),
    'td-lhp': resolveAssetCoord(['临海浦闸下', '临海浦闸上'], [30.233710, 120.949753], [0.0025, 0.0005]),
    sjk:      resolveAssetCoord(['三江口', '宁波', '姚江大闸下'], [29.874353, 121.557296]),
    'td-sjk': resolveAssetCoord(['三江口', '宁波', '姚江大闸下'], [29.874353, 121.557296]),
    zh:       resolveAssetCoord(['镇海'], [29.950000, 121.717472]),
    'td-zh':  resolveAssetCoord(['镇海'], [29.950000, 121.717472]),
    fhj:      resolveAssetCoord(['奉化江', '澄浪堰', '北渡'], [29.856306, 121.544361]),
    'td-fhj': resolveAssetCoord(['奉化江', '澄浪堰', '北渡'], [29.856306, 121.544361]),
  }
  tides['td-1'] = tides.zh
  tides['td-2'] = tides.lhp
  tides['td-3'] = tides.tjl

  const leveeLines = {
    'lv-1': [[30.050, 121.132], [30.048, 121.150], [30.046, 121.170]],
    'lv-2': [[30.036, 121.198], [30.027, 121.221], [30.019, 121.242]],
    'lv-3': [[30.017, 121.262], [30.011, 121.284], [29.998, 121.312]],
    'lv-4': [[29.978, 121.330], [29.945, 121.435], [29.908, 121.535]],
    'lv-5': [[29.918, 121.483], [29.904, 121.522], [29.882, 121.554]],
  }

  const GEO = {
    reservoirs,
    gates,
    pumps,
    rivers,
    tides,
    mainRiverLine: [
      [29.961356, 121.000873], [30.052250, 121.081972], [30.046111, 121.161111],
      [30.026917, 121.221211], [30.011246, 121.283939], [29.978778, 121.330218],
      [29.985610, 121.397155], [29.903556, 121.541361],
    ],
    tributaries: [
      [[29.950876, 121.048490], [30.005000, 121.068000], [30.052250, 121.081972]],
      [[29.986944, 121.156944], [30.022000, 121.159000], [30.046111, 121.161111]],
      [[29.956510, 121.230010], [29.995000, 121.255000], [30.011246, 121.283939]],
      [[29.930150, 121.333520], [29.958000, 121.332000], [29.978778, 121.330218]],
    ],
    roads: [
      [[30.082, 121.00], [30.055, 121.10], [30.042, 121.20], [30.024, 121.34], [30.006, 121.42]],
      [[29.960, 121.10], [30.018, 121.14], [30.044, 121.16]],
      [[30.120, 121.05], [30.090, 121.12], [30.060, 121.18], [30.040, 121.25]],
    ],
    leveeLines,
    videos: [
      { key: 'v-smh-dam', name: '四明湖坝顶全景', group: '四明湖水库', online: true,  coord: resolveAssetCoord(['四明湖'], [29.9515, 121.0492]), scene: '水库大坝全景巡检' },
      { key: 'v-smh-in',  name: '四明湖管理房取水口', group: '四明湖水库', online: false, coord: resolveAssetCoord(['四明湖水库出库'], [29.9567, 121.0446]), scene: '取水口及库岸监测' },
      { key: 'v-lb-dam',  name: '陆埠水库坝顶', group: '陆埠水库', online: true,  coord: resolveAssetCoord(['陆埠出库', '陆埠'], [29.9572, 121.2305]), scene: '坝顶与溢洪道入口' },
      { key: 'v-sxk-sp',  name: '双溪口溢洪道', group: '双溪口水库', online: true,  coord: resolveAssetCoord(['双溪口生态流量', '双溪口'], [29.9316, 121.3369]), scene: '溢洪道闸门工况' },
      { key: 'v-hqj',     name: '侯青江闸站上层', group: '重点关注', online: true,  coord: resolveAssetCoord(['侯青江闸上'], [30.0495, 121.1712]), scene: '城区节制闸内外水情' },
      { key: 'v-ss',      name: '蜀山大闸枪机', group: '姚西北水闸所', online: true,  coord: resolveAssetCoord(['蜀山大闸下'], [30.0252, 121.2263]), scene: '姚江干流闸下消能区' },
      { key: 'v-zt',      name: '丈亭河道球机', group: '重点关注', online: true,  coord: resolveAssetCoord(['丈亭'], [30.0120, 121.2845]), scene: '丈亭断面岸线巡视' },
      { key: 'v-sm',      name: '泗门泵站房', group: '姚西北水闸所', online: false, coord: [30.1785, 121.0318], scene: '北排二通道泵房' },
    ],
    zones: [
      { name: '姚西北', ring: [[30.12, 120.98], [30.12, 121.12], [30.04, 121.12], [30.04, 120.98]] },
      { name: '姚中', ring: [[30.08, 121.12], [30.08, 121.28], [29.98, 121.28], [29.98, 121.12]] },
      { name: '姚东', ring: [[30.08, 121.28], [30.08, 121.45], [29.98, 121.45], [29.98, 121.28]] },
    ],
  }

  let _yuyaoBoundaryRings = null
  function extractYuyaoRings(geo) {
    const rings = []
    const features = (geo && geo.features) ? geo.features : (geo && geo.geometry ? [geo] : [])
    features.forEach((f) => {
      const g = f && f.geometry
      if (!g || !g.coordinates) return
      if (g.type === 'Polygon' && g.coordinates[0]) {
        rings.push(g.coordinates[0].map((pt) => [pt[1], pt[0]]))
      } else if (g.type === 'MultiPolygon') {
        g.coordinates.forEach((poly) => {
          if (poly && poly[0]) rings.push(poly[0].map((pt) => [pt[1], pt[0]]))
        })
      }
    })
    return rings
  }
  function setYuyaoRings(rings) {
    if (Array.isArray(rings) && rings.length) _yuyaoBoundaryRings = rings
  }
  function getYuyaoRings() {
    if (_yuyaoBoundaryRings && _yuyaoBoundaryRings.length) return _yuyaoBoundaryRings
    const cityGeo = global.PlainMapBoundaries && global.PlainMapBoundaries.city
    if (cityGeo) _yuyaoBoundaryRings = extractYuyaoRings(cityGeo)
    return _yuyaoBoundaryRings || []
  }
  function pointInRing(lat, lng, ring) {
    let inside = false
    for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
      const yi = ring[i][0], xi = ring[i][1]
      const yj = ring[j][0], xj = ring[j][1]
      const intersect = ((yi > lat) !== (yj > lat)) && (lng < ((xj - xi) * (lat - yi)) / (yj - yi + 1e-12) + xi)
      if (intersect) inside = !inside
    }
    return inside
  }
  function isPointInYuyaoBoundary(lat, lng) {
    const rings = getYuyaoRings()
    if (!rings.length) return true
    for (let i = 0; i < rings.length; i += 1) {
      if (pointInRing(lat, lng, rings[i])) return true
    }
    return false
  }
  function cellIntersectsYuyao(lat, lng, dLat, dLng) {
    const hLat = dLat / 2
    const hLng = dLng / 2
    const probes = [
      [lat, lng],
      [lat - hLat, lng - hLng], [lat - hLat, lng + hLng],
      [lat + hLat, lng - hLng], [lat + hLat, lng + hLng],
      [lat, lng - hLng], [lat, lng + hLng],
      [lat - hLat, lng], [lat + hLat, lng],
    ]
    return probes.some((p) => isPointInYuyaoBoundary(p[0], p[1]))
  }
  function syncYuyaoRainClip(renderer, clipPoly, clipId) {
    const id = clipId || 'f2-yuyao-rain-clip'
    if (!renderer || !clipPoly || !renderer._container || !renderer._rootGroup || !clipPoly._path) return
    const svg = renderer._container
    const ns = 'http://www.w3.org/2000/svg'
    let defs = svg.querySelector('defs[data-yuyao-clip="1"]')
    if (!defs) {
      defs = document.createElementNS(ns, 'defs')
      defs.setAttribute('data-yuyao-clip', '1')
      const cp = document.createElementNS(ns, 'clipPath')
      cp.setAttribute('id', id)
      const p = document.createElementNS(ns, 'path')
      cp.appendChild(p)
      defs.appendChild(cp)
      svg.insertBefore(defs, svg.firstChild)
    }
    const clipPathEl = defs.querySelector('#' + id + ' > path')
    const d = clipPoly._path.getAttribute('d') || ''
    if (clipPathEl && d) clipPathEl.setAttribute('d', d)
    renderer._rootGroup.setAttribute('clip-path', 'url(#' + id + ')')
  }

  const RAINFALL_LEVELS = [
    { min: 250, label: '≥250 特大暴雨', color: '#800040' },
    { min: 100, label: '100~250 大暴雨', color: '#FA00FA' },
    { min: 50,  label: '50~100 暴雨', color: '#0000FF' },
    { min: 25,  label: '25~50 大雨', color: '#61B8FF' },
    { min: 10,  label: '10~25 中雨', color: '#3DBA3D' },
    { min: 0.1, label: '0.1~10 小雨', color: '#A6F28F' },
  ]
  const RAINFALL_LEGEND_ITEMS = RAINFALL_LEVELS.slice().reverse()

  function rainfallColor(mm) {
    const v = Number(mm)
    if (!Number.isFinite(v) || v < 0.1) return null
    for (let i = 0; i < RAINFALL_LEVELS.length; i += 1) {
      if (v >= RAINFALL_LEVELS[i].min) return RAINFALL_LEVELS[i].color
    }
    return null
  }

  function calcFieldRainMm(lat, lng, ratio) {
    const d1 = Math.pow((lat - 29.88) / 0.14, 2) + Math.pow((lng - 121.11) / 0.14, 2)
    const d2 = Math.pow((lat - 29.97) / 0.16, 2) + Math.pow((lng - 121.25) / 0.16, 2)
    const base = 18 + 128 * Math.exp(-d1) + 48 * Math.exp(-d2)
    return roundVal(base * Number(ratio == null ? 1 : ratio), 0)
  }

  function smoothClosedRing(ring, passes) {
    if (!Array.isArray(ring) || ring.length < 3) return ring || []
    let pts = ring.slice()
    const count = Math.max(1, Number(passes || 3))
    for (let p = 0; p < count; p += 1) {
      const next = []
      const n = pts.length
      for (let i = 0; i < n; i += 1) {
        const a = pts[i]
        const b = pts[(i + 1) % n]
        next.push([
          Number((a[0] * 0.75 + b[0] * 0.25).toFixed(5)),
          Number((a[1] * 0.75 + b[1] * 0.25).toFixed(5)),
        ])
        next.push([
          Number((a[0] * 0.25 + b[0] * 0.75).toFixed(5)),
          Number((a[1] * 0.25 + b[1] * 0.75).toFixed(5)),
        ])
      }
      pts = next
    }
    return pts
  }

  function buildContourBands(ratio) {
    const peak = calcFieldRainMm(29.88, 121.11, ratio)
    const specs = [
      { min: 0.1, color: '#A6F28F', tag: '',   ring: [[30.38, 120.85], [30.38, 121.46], [29.65, 121.46], [29.65, 120.85]] },
      { min: 10,  color: '#3DBA3D', tag: '10', ring: smoothClosedRing([[30.25, 120.96], [30.26, 121.14], [30.16, 121.32], [30.02, 121.42], [29.82, 121.36], [29.70, 121.16], [29.74, 120.94], [29.98, 120.90]], 3) },
      { min: 25,  color: '#61B8FF', tag: '25', ring: smoothClosedRing([[30.16, 121.00], [30.17, 121.15], [30.08, 121.30], [29.96, 121.35], [29.80, 121.28], [29.74, 121.12], [29.80, 120.98], [29.98, 120.95]], 3) },
      { min: 50,  color: '#0000FF', tag: '50', ring: smoothClosedRing([[30.07, 121.04], [30.08, 121.17], [30.01, 121.27], [29.92, 121.28], [29.81, 121.20], [29.79, 121.07], [29.86, 121.00], [29.97, 121.01]], 3) },
      { min: 100, color: '#FA00FA', tag: '100', ring: smoothClosedRing([[29.98, 121.07], [29.99, 121.17], [29.93, 121.22], [29.85, 121.19], [29.83, 121.09], [29.89, 121.04]], 3) },
      { min: 250, color: '#800040', tag: '250', ring: smoothClosedRing([[29.92, 121.09], [29.925, 121.145], [29.88, 121.16], [29.85, 121.12], [29.87, 121.08]], 3) },
    ]
    return specs.filter((b) => peak >= b.min)
  }

  // 余姚 6 大水文河区示意面（裁剪至余姚市界内展示）
  const RIVER_ZONE_POLYGONS = [
    { key: 'zone-yxb', name: '姚西北区', color: '#165DFF', center: [30.175, 121.055], ring: [[30.36, 120.86], [30.36, 121.24], [30.09, 121.19], [30.08, 120.88]] },
    { key: 'zone-xsh', name: '西上河区', color: '#0FC6C2', center: [30.045, 120.995], ring: [[30.09, 120.88], [30.09, 121.10], [29.95, 121.08], [29.94, 120.88]] },
    { key: 'zone-syj', name: '上姚江',   color: '#009A29', center: [30.035, 121.170], ring: [[30.09, 121.10], [30.10, 121.26], [29.96, 121.26], [29.95, 121.08]] },
    { key: 'zone-xyj', name: '下姚江',   color: '#722ED1', center: [30.005, 121.330], ring: [[30.12, 121.26], [30.12, 121.47], [29.90, 121.47], [29.93, 121.26]] },
    { key: 'zone-sms', name: '四明山区', color: '#FF7D00', center: [29.835, 121.095], ring: [[29.95, 120.88], [29.95, 121.20], [29.66, 121.18], [29.66, 120.88]] },
    { key: 'zone-nbs', name: '南部山区', color: '#F7BA1E', center: [29.845, 121.285], ring: [[29.95, 121.20], [29.93, 121.47], [29.66, 121.47], [29.66, 121.18]] },
  ]

  const QUICK_LAYER_ITEMS = [
    { key: 'adminZone', label: '行政区划' },
    { key: 'riverZoneArea', label: '河区' },
    { key: 'riverZone', label: '姚江分区' },
    { key: 'roads', label: '路网' },
    { key: 'rainGrid', label: '降雨网格' },
    { key: 'contour', label: '等值面' },
    { key: 'reservoir', label: '重点水库', icon: true, iconClass: 'is-res' },
    { key: 'river', label: '河道站', icon: true, iconClass: 'is-river' },
    { key: 'levee', label: '堤防', icon: true, iconClass: 'is-levee' },
    { key: 'gate', label: '重点水闸', icon: true, iconClass: 'is-gate' },
    { key: 'pump', label: '重点泵站', icon: true, iconClass: 'is-pump' },
    { key: 'tide', label: '潮位站', icon: true, iconClass: 'is-tide' },
    { key: 'video', label: '视频监控', icon: true, iconClass: 'is-video' },
  ]
  const DIAG_LAYER_ITEMS = QUICK_LAYER_ITEMS.filter((item) => item.key !== 'video')

  const HYDRO_ICON_GREEN = '#009A29'
  const HYDRO_ICON_STOP = '#3491FA'
  const LAYER_ICON_PATHS = {
    riverNet: '<path d="M3 8.5c2.2-2 4.3-2 6.5 0s4.3 2 6.5 0 3.2-1.8 5 0"/><path d="M3 15.5c2.2-2 4.3-2 6.5 0s4.3 2 6.5 0 3.2-1.8 5 0"/>',
    riverZone: '<polygon points="4,7 12,4 20,8 18,18 7,20" fill="none" stroke-dasharray="3 2"/>',
    township: '<path d="M12 21s6.5-5.6 6.5-10.5a6.5 6.5 0 1 0-13 0C5.5 15.4 12 21 12 21z"/><circle cx="12" cy="10.5" r="2.2"/>',
    riverZoneArea: '<rect x="4" y="4" width="7" height="7" rx="1"/><rect x="13" y="4" width="7" height="7" rx="1"/><rect x="4" y="13" width="7" height="7" rx="1"/><rect x="13" y="13" width="7" height="7" rx="1"/>',
    levee: '<path d="M3 16 8 8h8l5 8"/><path d="M3 19h18"/>',
    pump: '<circle cx="12" cy="12" r="3.2"/><path d="M12 5v3.2M12 15.8V19M5 12h3.2M15.8 12H19"/>',
    allPumps: '<circle cx="12" cy="12" r="3.2"/><path d="M12 5v3.2M12 15.8V19M5 12h3.2M15.8 12H19"/><circle cx="12" cy="12" r="8.5" stroke-dasharray="2.5 2"/>',
    section: '<path d="M3 17l4.5-6.5 3.5 3.5 4.5-7 5.5 6"/><path d="M3 20h18"/>',
    flow: '<path d="M4 9h12M12 5l4 4-4 4"/><path d="M4 16h10M10 13l4 3-4 3"/>',
    tide: '<path d="M3 11c2.2-2.2 4.3-2.2 6.5 0s4.3 2.2 6.5 0 3.2-1.8 5 0"/><path d="M3 16c2.2-2.2 4.3-2.2 6.5 0s4.3 2.2 6.5 0 3.2-1.8 5 0"/>',
    rain: '<path d="M12 3.5S6.5 9.8 6.5 14a5.5 5.5 0 0 0 11 0C17.5 9.8 12 3.5 12 3.5z"/>',
    video: '<rect x="3.5" y="6.5" width="11.5" height="11" rx="2"/><path d="M15 10l5.5-3v10L15 14z"/>',
    drone: '<circle cx="6.5" cy="7.5" r="2.2"/><circle cx="17.5" cy="7.5" r="2.2"/><circle cx="6.5" cy="16.5" r="2.2"/><circle cx="17.5" cy="16.5" r="2.2"/><rect x="9.5" y="9.5" width="5" height="5" rx="1"/>',
    cloud: '<path d="M7 18h10.5a3.5 3.5 0 0 0 .5-6.95A5.5 5.5 0 0 0 7.4 9.5 4 4 0 0 0 7 18z"/>',
    radar: '<circle cx="12" cy="12" r="8.5"/><circle cx="12" cy="12" r="4.5"/><path d="M12 12l5.8-5.8"/>',
    contour: '<rect x="3.5" y="5" width="5.5" height="14" rx="1"/><rect x="9.5" y="5" width="5.5" height="14" rx="1"/><rect x="15.5" y="5" width="5" height="14" rx="1"/>',
    typhoonPath: '<circle cx="12" cy="12" r="3.4"/><path d="M12 4.2a7.8 7.8 0 0 1 7.4 5.5M12 19.8a7.8 7.8 0 0 1-7.4-5.5"/><circle cx="12" cy="12" r="1.2" fill="currentColor"/>',
    warehouse: '<path d="M4 10.5 12 5l8 5.5V20H4z"/><path d="M9 20v-6h6v6"/>',
    shelter: '<path d="M4 11 12 4l8 7v9H4z"/><path d="M10 20v-5h4v5"/>',
    flood: '<path d="M12 3.5S6.5 9.8 6.5 14a5.5 5.5 0 0 0 11 0C17.5 9.8 12 3.5 12 3.5z"/><path d="M7.5 19h9"/>',
    keyobj: '<path d="M12 3.5 21 19.5H3z"/><path d="M12 9.5v4.5M12 16.8v.6"/>',
  }
  const PIN_MARK = {
    pump: {
      color: HYDRO_ICON_GREEN,
      shape: '<circle r="11.4"/>',
      glyph: '<circle cx="12" cy="12" r="6.2" fill="none"/><path d="M12 9.6V5.2M13.7 13l3.8 2.2M10.3 13l-3.8 2.2"/>',
    },
    tide: {
      color: '#0FC6C2',
      shape: '<rect x="-11" y="-11" width="22" height="22" rx="11"/>',
      glyph: '<path d="M3.5 10.5c2-2 4-2 6 0s4 2 6 0 3.5-1.5 5 0"/><path d="M3.5 15.5c2-2 4-2 6 0s4 2 6 0 3.5-1.5 5 0"/>',
    },
    levee: {
      color: '#C9A227',
      shape: '<rect x="-12" y="-12" width="24" height="24" rx="4"/>',
      glyph: '<path d="M3.4 16.2 8.2 8.4h7.6l4.8 7.8"/><path d="M3.4 19h17.2"/>',
    },
    video: {
      color: HYDRO_ICON_GREEN,
      shape: '<circle r="10.4"/>',
      glyph: '<rect x="3.2" y="6.4" width="11.6" height="11.2" rx="2"/><path d="M14.8 10l5.6-3.2v10.4L14.8 14z"/>',
    },
  }

  function reservoirSymbolInner(color) {
    const c = color || HYDRO_ICON_GREEN
    return (
      `<circle r="9.6" fill="#fff" stroke="${c}" stroke-width="1.7"/>` +
      `<path d="M-9.6 0A9.6 9.6 0 0 0 9.6 0Z" fill="${c}" stroke="none"/>` +
      `<line x1="-12.8" y1="0" x2="12.8" y2="0" stroke="${c}" stroke-width="2.1" stroke-linecap="round"/>`
    )
  }
  function sluiceSymbolInner(color) {
    const c = color || HYDRO_ICON_GREEN
    return (
      `<circle r="10" fill="#fff" stroke="${c}" stroke-width="1.7"/>` +
      `<path d="M-7.5-5.5 0.8 0-7.5 5.5Z" fill="${c}" stroke="none"/>` +
      `<path d="M7.5-5.5-0.8 0 7.5 5.5Z" fill="${c}" stroke="none"/>`
    )
  }
  function riverSymbolInner(color) {
    const c = color || HYDRO_ICON_GREEN
    return `<path d="M0 -10.8 L10 9.2 L-10 9.2 Z" fill="${c}" stroke="#fff" stroke-width="1.5" stroke-linejoin="round"/>`
  }
  function reservoirLayerInner(color) {
    const c = color || HYDRO_ICON_GREEN
    return (
      `<circle cx="12" cy="12" r="7.6" fill="#fff" stroke="${c}" stroke-width="1.5"/>` +
      `<path d="M4.4 12A7.6 7.6 0 0 0 19.6 12Z" fill="${c}" stroke="none"/>` +
      `<line x1="2.2" y1="12" x2="21.8" y2="12" stroke="${c}" stroke-width="1.8" stroke-linecap="round"/>`
    )
  }
  function sluiceLayerInner(color) {
    const c = color || HYDRO_ICON_GREEN
    return (
      `<circle cx="12" cy="12" r="8" fill="#fff" stroke="${c}" stroke-width="1.5"/>` +
      `<path d="M6.2 7.6 12.6 12 6.2 16.4Z" fill="${c}" stroke="none"/>` +
      `<path d="M17.8 7.6 11.4 12 17.8 16.4Z" fill="${c}" stroke="none"/>`
    )
  }
  function riverLayerInner(color) {
    const c = color || HYDRO_ICON_GREEN
    return `<path d="M12 3.2 L20.4 19.6 H3.6 Z" fill="${c}" stroke="${c}" stroke-width="1" stroke-linejoin="round"/>`
  }

  function reservoirLevelStatus(r, overrideLv) {
    const lv = overrideLv != null ? Number(overrideLv) : Number(r && r.curLevel)
    if (!Number.isFinite(lv)) return { label: '正常', color: HYDRO_ICON_GREEN }
    if (Number.isFinite(Number(r && r.designLevel)) && lv >= Number(r.designLevel)) return { label: '超设计', color: '#F53F3F' }
    if (Number.isFinite(Number(r && r.floodLimit)) && lv > Number(r.floodLimit)) return { label: '超汛限', color: '#F7BA1E' }
    return { label: '正常', color: HYDRO_ICON_GREEN }
  }

  function riverLevelStatus(w, overrideLv) {
    const lv = overrideLv != null ? Number(overrideLv) : Number(w && w.level)
    if (!Number.isFinite(lv)) return { label: '正常', color: HYDRO_ICON_GREEN }
    if (Number.isFinite(Number(w && w.ensure)) && lv >= Number(w.ensure)) return { label: '超保证', color: '#F53F3F' }
    if (Number.isFinite(Number(w && w.warn)) && lv >= Number(w.warn)) return { label: '超警戒', color: '#F7BA1E' }
    return { label: '正常', color: HYDRO_ICON_GREEN }
  }

  function leveeRiskMeta(levelOrFreeboard, warn, ensure, crest) {
    if (global.Forecast2Store && typeof global.Forecast2Store.classifyLeveeRisk === 'function' && (ensure != null || crest != null || (levelOrFreeboard && typeof levelOrFreeboard === 'object'))) {
      if (levelOrFreeboard && typeof levelOrFreeboard === 'object') {
        return global.Forecast2Store.classifyLeveeRisk(levelOrFreeboard.level, levelOrFreeboard.warn, levelOrFreeboard.ensure, levelOrFreeboard.minCrest != null ? levelOrFreeboard.minCrest : levelOrFreeboard.crest)
      }
      return global.Forecast2Store.classifyLeveeRisk(levelOrFreeboard, warn, ensure, crest)
    }
    if (ensure != null || crest != null) {
      const lv = Number(levelOrFreeboard)
      const w = Number(warn)
      const e = Number(ensure)
      const c = Number(crest)
      if (Number.isFinite(c) && lv >= c) return { risk: '重大风险', label: '重大风险', ruleText: '达或超堤顶', color: '#F53F3F', tagColor: 'red' }
      if (Number.isFinite(e) && lv >= e) return { risk: '较大风险', label: '较大风险', ruleText: '超保证未达堤顶', color: '#FF7D00', tagColor: 'orange' }
      if (Number.isFinite(w) && lv >= w) return { risk: '一般风险', label: '一般风险', ruleText: '超警戒未达保证', color: '#F7BA1E', tagColor: 'gold' }
      return { risk: '低风险', label: '低风险', ruleText: '低于警戒水位', color: '#165DFF', tagColor: 'arcoblue' }
    }
    const fb = Number(levelOrFreeboard)
    if (!Number.isFinite(fb)) return { risk: '低风险', label: '低风险', ruleText: '低于警戒水位', color: '#165DFF', tagColor: 'arcoblue' }
    if (fb <= 0) return { risk: '重大风险', label: '重大风险', ruleText: '达或超堤顶', color: '#F53F3F', tagColor: 'red' }
    if (fb < 0.5) return { risk: '较大风险', label: '较大风险', ruleText: '超保证未达堤顶', color: '#FF7D00', tagColor: 'orange' }
    return { risk: '低风险', label: '低风险', ruleText: '低于警戒水位', color: '#165DFF', tagColor: 'arcoblue' }
  }

  function leveeRiskColor(levelOrFreeboard, warn, ensure, crest) {
    return leveeRiskMeta(levelOrFreeboard, warn, ensure, crest).color
  }

  function layerIconSvg(key, customColor) {
    if (key === 'reservoir') return `<svg class="f2-hydro-symbol" viewBox="0 0 24 24" aria-hidden="true">${reservoirLayerInner(customColor)}</svg>`
    if (key === 'gate') return `<svg class="f2-hydro-symbol" viewBox="0 0 24 24" aria-hidden="true">${sluiceLayerInner(customColor)}</svg>`
    if (key === 'river') return `<svg class="f2-hydro-symbol" viewBox="0 0 24 24" aria-hidden="true">${riverLayerInner(customColor)}</svg>`
    const path = LAYER_ICON_PATHS[key]
    if (!path) return ''
    return `<svg viewBox="0 0 24 24" aria-hidden="true">${path}</svg>`
  }

  function industryPinOnlyHtml(kind, active, offline, customColor) {
    const color = offline ? '#86909C' : (customColor || HYDRO_ICON_GREEN)
    if (kind === 'reservoir' || kind === 'gate' || kind === 'river') {
      const inner = kind === 'reservoir'
        ? reservoirSymbolInner(color)
        : kind === 'gate'
          ? sluiceSymbolInner(color)
          : riverSymbolInner(color)
      return (
        `<div class="f2-industry-pin f2-industry-pin--hydro ${active ? 'is-active' : ''}">` +
        `<svg class="f2-pin-mark" viewBox="-16 -16 32 32" aria-hidden="true">${inner}</svg>` +
        `</div>`
      )
    }
    const spec = PIN_MARK[kind]
    if (!spec) return ''
    const fill = offline ? '#86909C' : (customColor || spec.color)
    return (
      `<div class="f2-industry-pin ${active ? 'is-active' : ''}">` +
      `<svg class="f2-pin-mark" viewBox="-16 -16 32 32" aria-hidden="true">` +
      `<g class="f2-pin-body" fill="${fill}" stroke="#fff" stroke-width="1.4">${spec.shape}</g>` +
      `<g class="f2-pin-glyph" fill="none" stroke="#fff" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" transform="translate(-7.5 -7.5) scale(0.625)">${spec.glyph}</g>` +
      `</svg>` +
      `</div>`
    )
  }

  function stationMarkerHtml(kind, opts) {
    const options = opts || {}
    const name = options.name || ''
    const lines = options.lines || []
    const badge = options.badge || ''
    const active = !!options.active
    const offline = !!options.offline
    const showPanel = options.showPanel !== false
    const footerNote = options.footerNote ? String(options.footerNote) : ''
    const accent = options.color || ''
    const bubblePos = options.bubblePos || ''
    const posCls = showPanel && bubblePos ? ` is-pos-${bubblePos}` : ''
    const arrowProp = bubblePos === 'bottom'
      ? 'border-bottom-color'
      : (bubblePos === 'right' ? 'border-right-color' : (bubblePos === 'left' ? 'border-left-color' : 'border-top-color'))
    const pin = industryPinOnlyHtml(kind, active, offline, accent)
    const headStyle = accent ? ` style="background:${accent};"` : ''
    const boxStyle = accent ? ` style="border-color:${accent};"` : ''
    const arrowStyle = accent ? ` style="${arrowProp}:${accent};"` : ''
    const head =
      `<div class="f2-station-bubble-head"${headStyle}>` +
      `<span class="f2-station-bubble-name">${name}</span>` +
      (badge ? `<span class="f2-station-bubble-badge">${badge}</span>` : '') +
      `</div>`
    const footer = footerNote
      ? `<div class="f2-station-bubble-footer">${footerNote}</div>`
      : ''
    const bubble = (name || lines.length)
      ? (
        `<div class="f2-station-bubble"${boxStyle}>` +
        head +
        `<div class="f2-station-bubble-body">${lines.map((line) => `<div>${line}</div>`).join('')}</div>` +
        footer +
        `<span class="f2-station-bubble-arrow"${arrowStyle} aria-hidden="true"></span>` +
        `</div>`
      )
      : ''
    return `<div class="f2-station-marker ${active ? 'is-active' : ''} ${showPanel ? 'has-bubble' : 'is-panel-hidden'}${posCls}">${bubble}${pin}</div>`
  }

  global.Forecast2MapShared = {
    MAP_HOME,
    BASEMAPS,
    GEO,
    QUICK_LAYER_ITEMS,
    DIAG_LAYER_ITEMS,
    HYDRO_ICON_GREEN,
    HYDRO_ICON_STOP,
    RAINFALL_LEVELS,
    RAINFALL_LEGEND_ITEMS,
    RIVER_ZONE_POLYGONS,
    smoothClosedRing,
    resolveAssetCoord,
    extractYuyaoRings,
    setYuyaoRings,
    getYuyaoRings,
    isPointInYuyaoBoundary,
    cellIntersectsYuyao,
    syncYuyaoRainClip,
    rainfallColor,
    calcFieldRainMm,
    buildContourBands,
    reservoirLevelStatus,
    riverLevelStatus,
    leveeRiskMeta,
    leveeRiskColor,
    layerIconSvg,
    industryPinOnlyHtml,
    stationMarkerHtml,
  }
})(window)
