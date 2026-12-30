/**
 * 泰森多边形（Thiessen Polygon / Voronoi）空间剖分几何引擎与 Leaflet 地图组件。
 * 供「预报计算参数 → 区域雨量站权重」右侧地图视图使用。
 * - 边界数据取自本地 window.PlainMapBoundaries（余姚市及 21 个乡镇街道）；
 * - 河区、库区暂无独立矢量边界时，使用市域边界作为裁剪参考边界并显式标注；
 * - 站点坐标取自台账 MonitoringPrepStore / WaterAssetImport，纯本地几何计算，无第三方 CDN。
 */
;(function (global) {
  const BASEMAPS = {
    satellite: {
      url: 'https://webst0{s}.is.autonavi.com/appmaptile?style=6&x={x}&y={y}&z={z}',
      labelUrl: 'https://webst0{s}.is.autonavi.com/appmaptile?style=8&x={x}&y={y}&z={z}',
      subdomains: ['1', '2', '3', '4'],
    },
    basic: {
      url: 'https://webrd0{s}.is.autonavi.com/appmaptile?lang=zh_cn&size=1&scale=1&style=7&x={x}&y={y}&z={z}',
      subdomains: ['1', '2', '3', '4'],
    },
  }

  const PALETTE = [
    '#00e5ff', '#f472b6', '#a855f7', '#22c55e',
    '#f59e0b', '#ef4444', '#38bdf8', '#facc15',
    '#ec4899', '#10b981', '#fb923c', '#818cf8',
    '#2dd4bf', '#e879f9', '#84cc16', '#fb7185',
  ]

  const RAIN_ICON_SVG =
    '<svg viewBox="0 0 16 16" width="13" height="13" fill="none" aria-hidden="true">' +
    '<path d="M4.2 9.8h7.4a2.3 2.3 0 0 0 .2-4.6 3.5 3.5 0 0 0-6.7-.9A2.6 2.6 0 0 0 4.2 9.8Z" fill="#fff"/>' +
    '<path d="M5.4 11.4l-.8 2M8.3 11.4l-.8 2M11.2 11.4l-.8 2" stroke="#dbeafe" stroke-width="1.35" stroke-linecap="round"/>' +
    '</svg>'

  function escapeHtml(text) {
    return String(text == null ? '' : text)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;')
  }

  /* ---------- 几何计算核心 ---------- */

  function signedArea(ring) {
    let sum = 0
    for (let i = 0; i < ring.length; i += 1) {
      const a = ring[i]
      const b = ring[(i + 1) % ring.length]
      sum += a[0] * b[1] - b[0] * a[1]
    }
    return sum / 2
  }

  function stripClosingPoint(coords) {
    const pts = (coords || []).map((p) => [Number(p[0]), Number(p[1])]).filter((p) => Number.isFinite(p[0]) && Number.isFinite(p[1]))
    while (pts.length > 1) {
      const first = pts[0]
      const last = pts[pts.length - 1]
      if (Math.abs(first[0] - last[0]) < 1e-12 && Math.abs(first[1] - last[1]) < 1e-12) pts.pop()
      else break
    }
    return pts
  }

  function ensureCCW(ring) {
    if (ring.length < 3) return ring.slice()
    return signedArea(ring) < 0 ? ring.slice().reverse() : ring.slice()
  }

  function extractRingsFromGeoJSON(geo) {
    const rings = []
    if (!geo) return rings
    const features = Array.isArray(geo.features) ? geo.features : (geo.geometry ? [geo] : [])
    features.forEach((feature) => {
      const geom = feature && feature.geometry
      if (!geom || !geom.coordinates) return
      if (geom.type === 'Polygon') {
        const ring = ensureCCW(stripClosingPoint(geom.coordinates[0]))
        if (ring.length >= 3) rings.push(ring)
      } else if (geom.type === 'MultiPolygon') {
        geom.coordinates.forEach((poly) => {
          if (!poly || !poly[0]) return
          const ring = ensureCCW(stripClosingPoint(poly[0]))
          if (ring.length >= 3) rings.push(ring)
        })
      }
    })
    return rings
  }

  function resolveBoundary(region) {
    const boundaries = global.PlainMapBoundaries
    if (!region || !boundaries) return { rings: [], exact: false, geo: null }
    const cityGeo = boundaries.city
    if (region.id === 'admin:330281' || region.name === '余姚市') {
      return { rings: extractRingsFromGeoJSON(cityGeo), exact: true, geo: cityGeo }
    }
    if (region.type === '行政区划' && boundaries.towns && Array.isArray(boundaries.towns.features)) {
      const targetName = String(region.name || '').trim()
      const targetCode = String(region.code || '').trim()
      const hit = boundaries.towns.features.find((f) => {
        const props = (f && f.properties) || {}
        return (targetName && props.name === targetName) || (targetCode && String(props.adcode) === targetCode)
      })
      if (hit) {
        const geo = { type: 'FeatureCollection', features: [hit] }
        return { rings: extractRingsFromGeoJSON(geo), exact: true, geo }
      }
    }
    return { rings: extractRingsFromGeoJSON(cityGeo), exact: false, geo: cityGeo }
  }

  function buildStationCoordMap() {
    const map = new Map()
    const sources = []
    if (global.MonitoringPrepStore && typeof global.MonitoringPrepStore.loadStations === 'function') {
      const list = global.MonitoringPrepStore.loadStations([])
      if (Array.isArray(list)) sources.push(list)
    }
    if (global.WaterAssetImport && Array.isArray(global.WaterAssetImport.stations)) {
      sources.push(global.WaterAssetImport.stations)
    }
    sources.forEach((list) => {
      list.forEach((s) => {
        if (!s || !s.code) return
        const code = String(s.code)
        if (map.has(code)) return
        const lng = Number(s.lng)
        const lat = Number(s.lat)
        if (Number.isFinite(lng) && Number.isFinite(lat) && lng >= 120 && lng <= 122 && lat >= 29 && lat <= 31) {
          map.set(code, { lng, lat })
        }
      })
    })
    return map
  }

  function resolveStations(stationRows) {
    const coordMap = buildStationCoordMap()
    return (stationRows || []).map((row, index) => {
      const code = String((row && row.code) || '')
      const coord = coordMap.get(code)
      return {
        code,
        name: String((row && row.name) || code),
        weight: Number((row && row.weight) || 0),
        lng: coord ? coord.lng : null,
        lat: coord ? coord.lat : null,
        located: !!coord,
        color: PALETTE[index % PALETTE.length],
      }
    })
  }

  function computeBounds(rings, stations) {
    let minLng = Infinity
    let maxLng = -Infinity
    let minLat = Infinity
    let maxLat = -Infinity
    rings.forEach((ring) => {
      ring.forEach(([lng, lat]) => {
        if (lng < minLng) minLng = lng
        if (lng > maxLng) maxLng = lng
        if (lat < minLat) minLat = lat
        if (lat > maxLat) maxLat = lat
      })
    })
    ;(stations || []).forEach((s) => {
      if (s.lng < minLng) minLng = s.lng
      if (s.lng > maxLng) maxLng = s.lng
      if (s.lat < minLat) minLat = s.lat
      if (s.lat > maxLat) maxLat = s.lat
    })
    return { minLng, maxLng, minLat, maxLat }
  }

  function makeProjection(lng0, lat0) {
    const cosLat = Math.cos((lat0 * Math.PI) / 180)
    const metersPerDeg = 111320
    return {
      toXY(lng, lat) {
        return [(lng - lng0) * cosLat * metersPerDeg, (lat - lat0) * metersPerDeg]
      },
      toLatLng(x, y) {
        return [lat0 + y / metersPerDeg, lng0 + x / (cosLat * metersPerDeg)]
      },
    }
  }

  /**
   * Sutherland-Hodgman：用半平面 a*x + b*y + c <= 0 裁剪多边形。
   */
  function clipByHalfPlane(poly, a, b, c) {
    const n = poly.length
    if (n === 0) return []
    const out = []
    const eps = 1e-9
    for (let i = 0; i < n; i += 1) {
      const p1 = poly[i]
      const p2 = poly[(i + 1) % n]
      const d1 = a * p1[0] + b * p1[1] + c
      const d2 = a * p2[0] + b * p2[1] + c
      const in1 = d1 <= eps
      const in2 = d2 <= eps
      if (in1 && in2) {
        out.push(p2)
      } else if (in1 && !in2) {
        const denom = d1 - d2
        if (Math.abs(denom) > 1e-12) {
          const t = d1 / denom
          out.push([p1[0] + t * (p2[0] - p1[0]), p1[1] + t * (p2[1] - p1[1])])
        }
      } else if (!in1 && in2) {
        const denom = d1 - d2
        if (Math.abs(denom) > 1e-12) {
          const t = d1 / denom
          out.push([p1[0] + t * (p2[0] - p1[0]), p1[1] + t * (p2[1] - p1[1])])
        }
        out.push(p2)
      }
    }
    return out
  }

  function clipPolygonByConvex(subjectRing, convexClipCCW) {
    let result = subjectRing.slice()
    for (let i = 0; i < convexClipCCW.length; i += 1) {
      if (result.length < 3) return []
      const e1 = convexClipCCW[i]
      const e2 = convexClipCCW[(i + 1) % convexClipCCW.length]
      const dx = e2[0] - e1[0]
      const dy = e2[1] - e1[1]
      // CCW 有向边 (e1 -> e2) 的左侧（内侧）满足 (x - e1.x)*dy - (y - e1.y)*dx <= 0
      const a = dy
      const b = -dx
      const c = -(a * e1[0] + b * e1[1])
      result = clipByHalfPlane(result, a, b, c)
    }
    return result
  }

  function pointToSegmentDist(px, py, ax, ay, bx, by) {
    const abx = bx - ax
    const aby = by - ay
    const lenSq = abx * abx + aby * aby
    if (lenSq < 1e-12) return Math.hypot(px - ax, py - ay)
    let t = ((px - ax) * abx + (py - ay) * aby) / lenSq
    if (t < 0) t = 0
    else if (t > 1) t = 1
    return Math.hypot(px - (ax + t * abx), py - (ay + t * aby))
  }

  function minDistToRings(px, py, rings) {
    let min = Infinity
    for (let r = 0; r < rings.length; r += 1) {
      const ring = rings[r]
      for (let i = 0; i < ring.length; i += 1) {
        const a = ring[i]
        const b = ring[(i + 1) % ring.length]
        const d = pointToSegmentDist(px, py, a[0], a[1], b[0], b[1])
        if (d < min) min = d
      }
    }
    return min
  }

  function pointInRing(px, py, ring) {
    let inside = false
    for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
      const xi = ring[i][0], yi = ring[i][1]
      const xj = ring[j][0], yj = ring[j][1]
      const intersect = ((yi > py) !== (yj > py)) && (px < ((xj - xi) * (py - yi)) / (yj - yi + 1e-12) + xi)
      if (intersect) inside = !inside
    }
    return inside
  }

  function pointInRings(px, py, rings) {
    for (let r = 0; r < rings.length; r += 1) {
      if (pointInRing(px, py, rings[r])) return true
    }
    return false
  }

  function segmentIntersectT(ax, ay, bx, by, cx, cy, dx, dy) {
    const rdx = bx - ax
    const rdy = by - ay
    const sdx = dx - cx
    const sdy = dy - cy
    const denom = rdx * sdy - rdy * sdx
    if (Math.abs(denom) < 1e-10) return null
    const qpx = cx - ax
    const qpy = cy - ay
    const t = (qpx * sdy - qpy * sdx) / denom
    const u = (qpx * rdy - qpy * rdx) / denom
    if (t >= -1e-6 && t <= 1 + 1e-6 && u >= -1e-6 && u <= 1 + 1e-6) {
      return Math.max(0, Math.min(1, t))
    }
    return null
  }

  function chainSegments(segments) {
    if (!segments.length) return []
    const eps = 0.5
    const lines = []
    let current = [segments[0][0], segments[0][1]]
    for (let i = 1; i < segments.length; i += 1) {
      const prev = current[current.length - 1]
      const nextA = segments[i][0]
      const nextB = segments[i][1]
      if (Math.hypot(prev[0] - nextA[0], prev[1] - nextA[1]) <= eps) {
        current.push(nextB)
      } else {
        lines.push(current)
        current = [nextA, nextB]
      }
    }
    lines.push(current)
    return lines
  }

  /**
   * 从非凸裁剪环中提取真实边界线段，剔除 Sutherland-Hodgman 在外部凹湾处产生的零宽桥接虚线。
   */
  function extractTrueBorderSegments(clippedRing, projectedOriginalRings) {
    const kept = []
    const n = clippedRing.length
    if (n < 2) return []
    for (let i = 0; i < n; i += 1) {
      const a = clippedRing[i]
      const b = clippedRing[(i + 1) % n]
      const len = Math.hypot(b[0] - a[0], b[1] - a[1])
      if (len < 0.5) continue
      const mx = (a[0] + b[0]) / 2
      const my = (a[1] + b[1]) / 2
      const q1x = a[0] + 0.25 * (b[0] - a[0])
      const q1y = a[1] + 0.25 * (b[1] - a[1])
      const q3x = a[0] + 0.75 * (b[0] - a[0])
      const q3y = a[1] + 0.75 * (b[1] - a[1])
      if (
        minDistToRings(mx, my, projectedOriginalRings) < 1.0 &&
        minDistToRings(q1x, q1y, projectedOriginalRings) < 1.0 &&
        minDistToRings(q3x, q3y, projectedOriginalRings) < 1.0
      ) {
        kept.push([a, b])
        continue
      }
      // 位于泰森分割线：与原边界全部边求交，仅保留落在区域内部的子段
      const ts = [0, 1]
      for (let r = 0; r < projectedOriginalRings.length; r += 1) {
        const ring = projectedOriginalRings[r]
        for (let k = 0; k < ring.length; k += 1) {
          const c = ring[k]
          const d = ring[(k + 1) % ring.length]
          const t = segmentIntersectT(a[0], a[1], b[0], b[1], c[0], c[1], d[0], d[1])
          if (t !== null) ts.push(t)
        }
      }
      ts.sort((u, v) => u - v)
      const uniq = [ts[0]]
      for (let k = 1; k < ts.length; k += 1) {
        if (ts[k] - uniq[uniq.length - 1] > 1e-6) uniq.push(ts[k])
      }
      for (let k = 0; k < uniq.length - 1; k += 1) {
        const t0 = uniq[k]
        const t1 = uniq[k + 1]
        if ((t1 - t0) * len < 0.5) continue
        const tm = (t0 + t1) / 2
        const sx = a[0] + tm * (b[0] - a[0])
        const sy = a[1] + tm * (b[1] - a[1])
        if (pointInRings(sx, sy, projectedOriginalRings)) {
          kept.push([
            [a[0] + t0 * (b[0] - a[0]), a[1] + t0 * (b[1] - a[1])],
            [a[0] + t1 * (b[0] - a[0]), a[1] + t1 * (b[1] - a[1])],
          ])
        }
      }
    }
    return chainSegments(kept)
  }

  /**
   * 按站点坐标将区域边界环剖分为泰森多边形单元，返回填充环、无桥接虚线边框及面积占比。
   */
  function partitionRegion(rings, locatedStations) {
    const stations = (locatedStations || []).filter((s) => Number.isFinite(s.lng) && Number.isFinite(s.lat))
    if (!rings || !rings.length || !stations.length) {
      return { cells: [], totalAreaSqKm: 0 }
    }
    const bounds = computeBounds(rings, stations)
    const lng0 = (bounds.minLng + bounds.maxLng) / 2
    const lat0 = (bounds.minLat + bounds.maxLat) / 2
    const proj = makeProjection(lng0, lat0)

    const projRings = rings.map((ring) => ensureCCW(ring.map(([lng, lat]) => proj.toXY(lng, lat))))
    const projSites = stations.map((s) => proj.toXY(s.lng, s.lat))

    let minX = Infinity
    let maxX = -Infinity
    let minY = Infinity
    let maxY = -Infinity
    projRings.forEach((ring) => {
      ring.forEach(([x, y]) => {
        if (x < minX) minX = x
        if (x > maxX) maxX = x
        if (y < minY) minY = y
        if (y > maxY) maxY = y
      })
    })
    projSites.forEach(([x, y]) => {
      if (x < minX) minX = x
      if (x > maxX) maxX = x
      if (y < minY) minY = y
      if (y > maxY) maxY = y
    })
    const pad = Math.max(50000, maxX - minX, maxY - minY)
    const superBox = [
      [minX - pad, minY - pad],
      [maxX + pad, minY - pad],
      [maxX + pad, maxY + pad],
      [minX - pad, maxY + pad],
    ]

    let totalAreaSqKm = 0
    const cells = stations.map((station, i) => {
      const pi = projSites[i]
      let voronoi = superBox.slice()
      for (let j = 0; j < stations.length; j += 1) {
        if (i === j) continue
        const pj = projSites[j]
        const nx = pj[0] - pi[0]
        const ny = pj[1] - pi[1]
        if (nx * nx + ny * ny < 1e-4) continue
        const mx = (pi[0] + pj[0]) / 2
        const my = (pi[1] + pj[1]) / 2
        const c = -(nx * mx + ny * my)
        voronoi = clipByHalfPlane(voronoi, nx, ny, c)
        if (voronoi.length < 3) break
      }

      const polygonsLatLng = []
      const borderLinesLatLng = []
      let areaSqM = 0
      if (voronoi.length >= 3) {
        const voronoiCCW = ensureCCW(voronoi)
        projRings.forEach((ring) => {
          const clipped = clipPolygonByConvex(ring, voronoiCCW)
          if (clipped.length < 3) return
          const ringArea = Math.abs(signedArea(clipped))
          if (ringArea < 1) return
          areaSqM += ringArea
          polygonsLatLng.push(clipped.map(([x, y]) => proj.toLatLng(x, y)))
          const borderChains = extractTrueBorderSegments(clipped, projRings)
          borderChains.forEach((chain) => {
            if (chain.length >= 2) borderLinesLatLng.push(chain.map(([x, y]) => proj.toLatLng(x, y)))
          })
        })
      }
      const areaSqKm = areaSqM / 1e6
      totalAreaSqKm += areaSqKm
      return {
        station,
        code: station.code,
        color: station.color || PALETTE[i % PALETTE.length],
        polygonsLatLng,
        borderLinesLatLng,
        areaSqKm,
        areaRatio: 0,
      }
    })

    cells.forEach((cell) => {
      cell.areaRatio = totalAreaSqKm > 0 ? (cell.areaSqKm / totalAreaSqKm) * 100 : 0
    })

    return { cells, totalAreaSqKm }
  }

  global.ThiessenGeometry = {
    BASEMAPS,
    PALETTE,
    extractRingsFromGeoJSON,
    resolveBoundary,
    resolveStations,
    partitionRegion,
  }

  /* ---------- Vue 3 地图组件 ---------- */

  const ThiessenMap = {
    name: 'ThiessenMap',
    props: {
      region: { type: Object, default: null },
      stations: { type: Array, default: () => [] },
      activeCode: { type: String, default: '' },
      panelCollapsed: { type: Boolean, default: false },
    },
    emits: ['select-station', 'hover-station'],
    data() {
      return {
        basemap: 'satellite',
        ready: false,
        boundaryExact: true,
        locatedCount: 0,
        unlocatedCount: 0,
        lastRegionId: '',
      }
    },
    computed: {
      statusBadge() {
        if (!this.region) return ''
        if (this.locatedCount === 0 && this.stations.length === 0) return '未配置代表站'
        if (this.locatedCount === 0 && this.unlocatedCount > 0) return '站点缺坐标'
        if (!this.boundaryExact) return '市域范围剖分'
        return ''
      },
    },
    watch: {
      region: {
        deep: true,
        handler() {
          this.renderMap(true)
        },
      },
      stations: {
        deep: true,
        handler() {
          this.renderMap(false)
        },
      },
      activeCode() {
        this.syncHighlight()
      },
      panelCollapsed() {
        this.$nextTick(() => {
          window.setTimeout(() => {
            if (this._map) this._map.invalidateSize({ pan: false })
          }, 60)
        })
      },
    },
    mounted() {
      this.initMap()
    },
    beforeUnmount() {
      if (this._resizeRaf) {
        window.cancelAnimationFrame(this._resizeRaf)
        this._resizeRaf = 0
      }
      if (this._resizeObserver) {
        this._resizeObserver.disconnect()
        this._resizeObserver = null
      }
      if (this._map) {
        this._map.remove()
        this._map = null
      }
      this._tileLayers = []
      this._boundaryLayer = null
      this._thiessenLayer = null
      this._markerLayer = null
      this._cellRefs = null
      this._markerRefs = null
    },
    methods: {
      initMap() {
        const host = this.$refs.mapHost
        if (!host || !global.L) return
        const map = Vue.markRaw(
          global.L.map(host, {
            center: [30.02, 121.15],
            zoom: 10,
            minZoom: 8,
            maxZoom: 18,
            zoomControl: false,
            attributionControl: false,
          })
        )
        global.L.control.zoom({ position: 'bottomleft' }).addTo(map)
        this._map = map
        this._tileLayers = []
        this._boundaryLayer = Vue.markRaw(global.L.layerGroup().addTo(map))
        this._thiessenLayer = Vue.markRaw(global.L.layerGroup().addTo(map))
        this._markerLayer = Vue.markRaw(global.L.layerGroup().addTo(map))
        this._cellRefs = new Map()
        this._markerRefs = new Map()
        this.applyBasemap()
        this.renderMap(true)
        if (typeof ResizeObserver !== 'undefined') {
          this._resizeObserver = new ResizeObserver(() => {
            if (this._resizeRaf) window.cancelAnimationFrame(this._resizeRaf)
            this._resizeRaf = window.requestAnimationFrame(() => {
              this._resizeRaf = 0
              if (this._map) this._map.invalidateSize({ pan: false })
            })
          })
          this._resizeObserver.observe(host)
        }
        window.setTimeout(() => {
          if (this._map) this._map.invalidateSize({ pan: false })
        }, 120)
        this.ready = true
      },
      applyBasemap() {
        if (!this._map || !global.L) return
        this._tileLayers.forEach((layer) => this._map.removeLayer(layer))
        this._tileLayers = []
        const spec = BASEMAPS[this.basemap] || BASEMAPS.satellite
        const base = Vue.markRaw(
          global.L.tileLayer(spec.url, {
            subdomains: spec.subdomains,
            maxZoom: 18,
            crossOrigin: true,
          }).addTo(this._map)
        )
        base.bringToBack()
        this._tileLayers.push(base)
        if (spec.labelUrl) {
          const labels = Vue.markRaw(
            global.L.tileLayer(spec.labelUrl, {
              subdomains: spec.subdomains,
              maxZoom: 18,
              crossOrigin: true,
            }).addTo(this._map)
          )
          this._tileLayers.push(labels)
          base.bringToBack()
        }
      },
      setBasemap(next) {
        if (this.basemap === next) return
        this.basemap = next
        this.applyBasemap()
      },
      resetView() {
        if (!this._map) return
        this.fitCurrentRegion(this._lastBoundary, this._lastLocated || [])
      },
      fitCurrentRegion(boundary, locatedStations) {
        if (!this._map || !global.L) return
        const L = global.L
        if (boundary && boundary.exact && boundary.geo) {
          const temp = L.geoJSON(boundary.geo)
          const bounds = temp.getBounds()
          if (bounds.isValid()) {
            this._map.fitBounds(bounds, { padding: [28, 28], animate: false })
            return
          }
        }
        if (locatedStations.length >= 2) {
          const bounds = L.latLngBounds(locatedStations.map((s) => [s.lat, s.lng]))
          if (bounds.isValid()) {
            this._map.fitBounds(bounds, { padding: [64, 64], maxZoom: 13, animate: false })
            return
          }
        }
        if (locatedStations.length === 1) {
          this._map.setView([locatedStations[0].lat, locatedStations[0].lng], 12, { animate: false })
          return
        }
        if (boundary && boundary.geo) {
          const temp = L.geoJSON(boundary.geo)
          const bounds = temp.getBounds()
          if (bounds.isValid()) {
            this._map.fitBounds(bounds, { padding: [28, 28], animate: false })
          }
        }
      },
      tooltipHtml(station, cell) {
        const weightText = Number(station.weight || 0).toFixed(2) + '%'
        const areaText = cell ? cell.areaRatio.toFixed(1) + '%' : '—'
        const areaKmText = cell ? cell.areaSqKm.toFixed(1) + ' km²' : '—'
        return (
          '<div class="dpr-thiessen-tip">' +
          '<div class="dpr-thiessen-tip-title">' + escapeHtml(station.name) + '</div>' +
          '<div>编码：' + escapeHtml(station.code) + '</div>' +
          '<div>配置权重：<strong>' + weightText + '</strong></div>' +
          '<div>泰森面积占比：<strong>' + areaText + '</strong>（' + areaKmText + '）</div>' +
          '</div>'
        )
      },
      renderMap(forceFit) {
        if (!this._map || !global.L) return
        const L = global.L
        this._boundaryLayer.clearLayers()
        this._thiessenLayer.clearLayers()
        this._markerLayer.clearLayers()
        this._cellRefs.clear()
        this._markerRefs.clear()

        if (!this.region) {
          this.locatedCount = 0
          this.unlocatedCount = 0
          return
        }

        const boundary = resolveBoundary(this.region)
        this.boundaryExact = boundary.exact
        this._lastBoundary = boundary

        const resolved = resolveStations(this.stations)
        const located = resolved.filter((s) => s.located)
        this.locatedCount = located.length
        this.unlocatedCount = resolved.length - located.length
        this._lastLocated = located

        const regionId = this.region.id || ''
        const regionChanged = forceFit || regionId !== this.lastRegionId
        this.lastRegionId = regionId

        if (located.length === 0) {
          if (boundary.geo) {
            L.geoJSON(boundary.geo, {
              interactive: false,
              style: {
                color: '#38bdf8',
                weight: 2.2,
                dashArray: '6 4',
                fillColor: '#38bdf8',
                fillOpacity: 0.16,
              },
            }).addTo(this._boundaryLayer)
          }
        } else {
          if (boundary.geo) {
            L.geoJSON(boundary.geo, {
              interactive: false,
              style: {
                color: 'rgba(255, 255, 255, 0.55)',
                weight: 1.2,
                fillOpacity: 0,
              },
            }).addTo(this._boundaryLayer)
          }

          const partitioned = partitionRegion(boundary.rings, located)
          const cellMap = new Map()

          partitioned.cells.forEach((cell) => {
            cellMap.set(cell.code, cell)
            const fills = []
            const borders = []
            const tip = this.tooltipHtml(cell.station, cell)
            const isActive = this.activeCode && this.activeCode === cell.code

            cell.polygonsLatLng.forEach((latLngs) => {
              const poly = L.polygon(latLngs, {
                stroke: false,
                fillColor: cell.color,
                fillOpacity: isActive ? 0.42 : 0.24,
              })
              poly.bindTooltip(tip, { sticky: true, direction: 'top', opacity: 0.96, className: 'dpr-thiessen-tooltip-wrap' })
              poly.on('mouseover', () => this.$emit('hover-station', cell.code))
              poly.on('mouseout', () => this.$emit('hover-station', ''))
              poly.on('click', () => this.$emit('select-station', cell.code))
              poly.addTo(this._thiessenLayer)
              fills.push(poly)
            })

            cell.borderLinesLatLng.forEach((line) => {
              const border = L.polyline(line, {
                color: cell.color,
                weight: isActive ? 3.2 : 2.2,
                dashArray: '6 4',
                opacity: 0.95,
                interactive: false,
              })
              border.addTo(this._thiessenLayer)
              borders.push(border)
            })

            this._cellRefs.set(cell.code, { fills, borders })
          })

          located.forEach((station) => {
            const isActive = this.activeCode && this.activeCode === station.code
            const cell = cellMap.get(station.code)
            const html =
              '<div class="dpr-thiessen-marker' + (isActive ? ' is-active' : '') + '">' +
              '<span class="dpr-thiessen-pin" style="--pin-color:' + escapeHtml(station.color) + '">' + RAIN_ICON_SVG + '</span>' +
              '<span class="dpr-thiessen-name">' + escapeHtml(station.name) + '</span>' +
              '</div>'
            const icon = L.divIcon({
              className: 'dpr-thiessen-div-icon',
              html,
              iconSize: null,
              iconAnchor: [12, 12],
            })
            const marker = L.marker([station.lat, station.lng], {
              icon,
              zIndexOffset: isActive ? 600 : 100,
              keyboard: true,
              alt: station.name,
            })
            marker.bindTooltip(this.tooltipHtml(station, cell), { direction: 'top', offset: [0, -14], opacity: 0.96, className: 'dpr-thiessen-tooltip-wrap' })
            marker.on('mouseover', () => this.$emit('hover-station', station.code))
            marker.on('mouseout', () => this.$emit('hover-station', ''))
            marker.on('click', () => this.$emit('select-station', station.code))
            marker.addTo(this._markerLayer)
            this._markerRefs.set(station.code, marker)
          })
        }

        if (regionChanged) this.fitCurrentRegion(boundary, located)
      },
      syncHighlight() {
        if (!this._cellRefs || !this._markerRefs) return
        const active = this.activeCode || ''
        this._cellRefs.forEach((ref, code) => {
          const isOn = active && code === active
          ref.fills.forEach((poly) => poly.setStyle({ fillOpacity: isOn ? 0.42 : 0.24 }))
          ref.borders.forEach((border) => border.setStyle({ weight: isOn ? 3.2 : 2.2 }))
        })
        this._markerRefs.forEach((marker, code) => {
          const isOn = active && code === active
          marker.setZIndexOffset(isOn ? 600 : 100)
          const el = marker.getElement()
          const inner = el && el.querySelector('.dpr-thiessen-marker')
          if (inner) inner.classList.toggle('is-active', !!isOn)
        })
      },
    },
    template: `
      <div class="dpr-thiessen-map-wrap">
        <div ref="mapHost" class="dpr-thiessen-map-host" aria-label="区域泰森多边形空间剖分地图"></div>
        <div class="dpr-thiessen-top-left">
          <button type="button" class="dpr-thiessen-reset-btn" title="复位视图" @click="resetView">复位</button>
          <span v-if="statusBadge" class="dpr-thiessen-status-badge" :class="{ 'is-warn': unlocatedCount > 0 && locatedCount === 0 }">{{ statusBadge }}</span>
          <span v-else-if="unlocatedCount > 0" class="dpr-thiessen-status-badge is-warn">{{ unlocatedCount }} 站缺坐标</span>
        </div>
        <div class="dpr-thiessen-basemap-card" role="radiogroup" aria-label="底图切换">
          <label class="dpr-thiessen-radio" :class="{ 'is-checked': basemap === 'satellite' }">
            <input type="radio" name="dpr-basemap" value="satellite" :checked="basemap === 'satellite'" @change="setBasemap('satellite')" />
            <span>卫星图</span>
          </label>
          <label class="dpr-thiessen-radio" :class="{ 'is-checked': basemap === 'basic' }">
            <input type="radio" name="dpr-basemap" value="basic" :checked="basemap === 'basic'" @change="setBasemap('basic')" />
            <span>一张图</span>
          </label>
        </div>
      </div>
    `,
  }

  global.ThiessenMap = ThiessenMap
})(window)
