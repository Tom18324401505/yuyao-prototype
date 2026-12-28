/**
 * 实时态势 · 全域实时风险监测与运行态势分析一张图
 * - 定位：全项目实时风险监测 + 工程运行态势分析
 * - 右侧抽屉第 1 页为「概览」（实时风险点 + 6 大河区面雨量 + 运行态势），所有分类 Tab 均配备专属统计分析模块
 * - 站点/工程非阻塞弹窗（头部、等级标签、副标题、关联跳转、4格KPI、剖面SVG、完整基础档案与水库6项校核）1:1 对齐「四预研判」
 */
;(function () {
  const SD = window.Forecast2SituationData
  const M = window.Forecast2MapShared || {}
  const GEO = M.GEO || { reservoirs: {}, rivers: {}, gates: {}, pumps: {}, tides: {}, mainRiverLine: [], tributaries: [], roads: [], leveeLines: {} }
  const RAINFALL_LEGEND_ITEMS = M.RAINFALL_LEGEND_ITEMS || []

  const MAP_HOME = M.MAP_HOME || { center: [30.032, 121.185], zoom: 11 }
  // 与「四预研判 · 方案简报 / 概览统计」严格对齐的核心防汛骨架站点名单
  const BRIEF_RES_NAMES = ['四明湖', '双溪口', '梁辉', '陆埠']
  const BRIEF_RIVER_NAMES = ['余姚', '丈亭', '渚北', '低塘上', '临山上']
  const BRIEF_TIDE_NAMES = ['陶家路', '临海浦', '三江口', '镇海', '奉化江']
  const BRIEF_GATE_NAMES = ['斗门闸', '后海舍节制闸', '侯青江节制闸', '慈江大闸', '上虞枢纽闸', '通明闸', '陶家路闸', '临海浦闸', '姚江大闸']
  const BRIEF_PUMP_NAMES = ['乐安湖泵站', '泗门泵站', '侯青江泵站', '慈江泵站', '上虞枢纽泵', '陶家路泵站']
  function nameHits(name, list) {
    const s = String(name || '')
    return list.some((k) => s === k || s.indexOf(k) >= 0)
  }
  function isBriefKeyObj(kind, obj) {
    if (!obj) return false
    const nm = obj.name || ''
    if (kind === 'reservoir') return nameHits(nm, BRIEF_RES_NAMES)
    if (kind === 'river') return nameHits(nm, BRIEF_RIVER_NAMES)
    if (kind === 'tide') return nameHits(nm, BRIEF_TIDE_NAMES)
    if (kind === 'gate') return nameHits(nm, BRIEF_GATE_NAMES)
    if (kind === 'pump') return nameHits(nm, BRIEF_PUMP_NAMES)
    return false
  }
  function alertLevelOf(kind, obj) {
    if (!obj) return 0
    if (obj.online === false) return 1
    if (kind === 'reservoir') return obj.status === '超设计' ? 3 : (obj.status === '超汛限' ? 2 : 0)
    if (kind === 'river' || kind === 'section') return obj.status === '超保证' ? 3 : (obj.status === '超警戒' ? 2 : 0)
    if (kind === 'flow') return obj.status === '流量预警' ? 2 : 0
    if (kind === 'rain') return obj.rain24h >= 100 ? 3 : ((obj.rain3h >= 50 || obj.rain1h >= 30) ? 2 : 0)
    if (kind === 'flood') return obj.riskLevel === '高' ? 2 : 0
    return 0
  }
  function parseStationMinZoom(obj, fallbackZoom) {
    const raw = obj && obj.stationRecord && obj.stationRecord.zoomLevel
    if (raw === '一级') return 11
    if (raw === '二级') return 12
    if (raw === '三级') return 13
    const n = Number(raw)
    if (Number.isFinite(n) && n >= 6 && n <= 16) return n
    return fallbackZoom
  }
  const BASEMAPS = M.BASEMAPS || {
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

  const LAYER_GROUPS = [
    {
      key: 'plan',
      label: '工程区划',
      items: [
        { key: 'riverNet', label: '水网', icon: 'riverNet' },
        { key: 'riverZone', label: '姚江分区', icon: 'riverZone' },
        { key: 'township', label: '乡镇', icon: 'township' },
        { key: 'riverZoneArea', label: '河区', icon: 'riverZoneArea' },
        { key: 'levee', label: '堤防', icon: 'levee' },
        { key: 'gate', label: '水闸', icon: 'gate' },
        { key: 'allPumps', label: '泵站', icon: 'allPumps' },
      ],
    },
    {
      key: 'monitor',
      label: '多源监测',
      items: [
        { key: 'reservoir', label: '全域水库', icon: 'reservoir' },
        { key: 'river', label: '水位站', icon: 'river' },
        { key: 'section', label: '断面', icon: 'section' },
        { key: 'flow', label: '流量站', icon: 'flow' },
        { key: 'tide', label: '潮位站', icon: 'tide' },
        { key: 'rain', label: '雨量站', icon: 'rain' },
        { key: 'video', label: '视频监控', icon: 'video' },
        { key: 'drone', label: '无人机', icon: 'drone' },
      ],
    },
    {
      key: 'weather',
      label: '气象实况',
      items: [
        { key: 'cloud', label: '云图', icon: 'cloud' },
        { key: 'radar', label: '雷达回波', icon: 'radar' },
        { key: 'contour', label: '实况等值面', icon: 'contour' },
        { key: 'typhoonPath', label: '台风路径', icon: 'typhoonPath' },
      ],
    },
    {
      key: 'emergency',
      label: '应急资源',
      items: [
        { key: 'warehouse', label: '物资仓库', icon: 'warehouse' },
        { key: 'shelter', label: '避灾点', icon: 'shelter' },
        { key: 'flood', label: '易涝点', icon: 'flood' },
        { key: 'keyobj', label: '重点防汛对象', icon: 'keyobj' },
      ],
    },
  ]

  function specialPinHtml(badgeText, color, glyphSvg, active) {
    return (
      `<div class="f2-sit-badge-pin ${active ? 'is-active' : ''}" style="background:${color};" title="${badgeText}">` +
      glyphSvg +
      `</div>`
    )
  }

  function makeLiveMarkerHtml(kind, opts) {
    if (['reservoir', 'river', 'gate', 'pump', 'tide', 'video'].includes(kind) && M.stationMarkerHtml) {
      return M.stationMarkerHtml(kind, opts)
    }
    const glyphs = {
      section: '<svg viewBox="0 0 24 24" width="13" height="13" fill="none" stroke="#fff" stroke-width="2"><path d="M4 17l4.5-6 3.5 3.5 4-6.5 4 5"/></svg>',
      flow: '<svg viewBox="0 0 24 24" width="13" height="13" fill="none" stroke="#fff" stroke-width="2"><path d="M4 9h11M11 5l4 4-4 4M4 16h9"/></svg>',
      rain: '<svg viewBox="0 0 24 24" width="13" height="13" fill="#fff"><path d="M12 3.5S6.5 9.8 6.5 14a5.5 5.5 0 0 0 11 0C17.5 9.8 12 3.5 12 3.5z"/></svg>',
      drone: '<svg viewBox="0 0 24 24" width="13" height="13" fill="none" stroke="#fff" stroke-width="2"><circle cx="6.5" cy="7.5" r="2.2"/><circle cx="17.5" cy="7.5" r="2.2"/><circle cx="6.5" cy="16.5" r="2.2"/><circle cx="17.5" cy="16.5" r="2.2"/><rect x="9.5" y="9.5" width="5" height="5" rx="1"/></svg>',
      warehouse: '<svg viewBox="0 0 24 24" width="13" height="13" fill="none" stroke="#fff" stroke-width="2"><path d="M4 10.5 12 5l8 5.5V20H4z"/><path d="M9 20v-6h6v6"/></svg>',
      shelter: '<svg viewBox="0 0 24 24" width="13" height="13" fill="none" stroke="#fff" stroke-width="2"><path d="M4 11 12 4l8 7v9H4z"/><path d="M10 20v-5h4v5"/></svg>',
      flood: '<svg viewBox="0 0 24 24" width="13" height="13" fill="none" stroke="#fff" stroke-width="2"><path d="M12 3.5S6.5 9.8 6.5 14a5.5 5.5 0 0 0 11 0C17.5 9.8 12 3.5 12 3.5z"/><path d="M7.5 19h9"/></svg>',
      keyobj: '<svg viewBox="0 0 24 24" width="13" height="13" fill="none" stroke="#fff" stroke-width="2"><path d="M12 3.5 21 19.5H3z"/><path d="M12 9.5v4.5M12 16.8v.5"/></svg>',
    }
    const accent = opts.color || '#165DFF'
    const pin = specialPinHtml(opts.name || '', accent, glyphs[kind] || glyphs.keyobj, opts.active)
    const showPanel = opts.showPanel !== false
    const bubblePos = opts.bubblePos || ''
    const posCls = showPanel && bubblePos ? ` is-pos-${bubblePos}` : ''
    const arrowProp = bubblePos === 'bottom'
      ? 'border-bottom-color'
      : (bubblePos === 'right' ? 'border-right-color' : (bubblePos === 'left' ? 'border-left-color' : 'border-top-color'))
    const headStyle = ` style="background:${accent};"`
    const boxStyle = ` style="border-color:${accent};"`
    const arrowStyle = ` style="${arrowProp}:${accent};"`
    const bubble = (opts.name || (opts.lines && opts.lines.length))
      ? (
        `<div class="f2-station-bubble"${boxStyle}>` +
        `<div class="f2-station-bubble-head"${headStyle}>` +
        `<span class="f2-station-bubble-name">${opts.name || ''}</span>` +
        (opts.badge ? `<span class="f2-station-bubble-badge">${opts.badge}</span>` : '') +
        `</div>` +
        `<div class="f2-station-bubble-body">${(opts.lines || []).map((l) => `<div>${l}</div>`).join('')}</div>` +
        `<span class="f2-station-bubble-arrow"${arrowStyle} aria-hidden="true"></span>` +
        `</div>`
      )
      : ''
    return `<div class="f2-station-marker ${opts.active ? 'is-active' : ''} ${showPanel ? 'has-bubble' : 'is-panel-hidden'}${posCls}">${bubble}${pin}</div>`
  }

  function downloadCsv(filename, cols, rows) {
    if (!Array.isArray(cols) || !cols.length) return
    const esc = (v) => `"${String(v == null ? '' : v).replace(/"/g, '""')}"`
    const header = cols.map((c) => esc(c.title)).join(',')
    const body = (rows || []).map((r) => cols.map((c) => esc(r[c.dataIndex])).join(',')).join('\n')
    const blob = new Blob([`\uFEFF${header}\n${body}`], { type: 'text/csv;charset=utf-8;' })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = filename
    document.body.appendChild(a)
    a.click()
    document.body.removeChild(a)
    URL.revokeObjectURL(url)
  }

  const Page = {
    name: 'Forecast2SituationPage',
    components: {
      Forecast2G2Chart: window.Forecast2G2Chart,
      MediaViewerModal: window.MediaViewerModal,
    },
    data() {
      const dataset = SD
        ? SD.buildDataset(Date.now())
        : {
          summary: {}, analytics: {}, riskItems: [], zoneRainStats: [],
          reservoirs: [], rivers: [], sections: [], flows: [], tides: [],
          rains: [], allRains: [], gates: [], pumps: [], allPumps: [],
          levees: [], videos: [], drones: [], docks: [], warehouses: [], shelters: [], floods: [], keyobjs: [],
        }
      return {
        dataset,
        basemap: 'basic',
        drawerOpen: true,
        drawerTab: 'overview',
        drawerSubTab: { river: 'station', rain: 'key', works: 'gate', media: 'video' },
        emergencySubType: 'all',
        riskFilter: 'all',
        drawerSearch: '',
        drawerOnlyAlert: false,
        pumpOnlyBoundary: false,
        crossOpen: false,
        crossBranch: 'main',
        layersOpen: true,
        legendOpen: false,
        mapPanel: '',
        searchKw: '',
        measureMode: '',
        measureHint: '',
        infoPanelMode: 'focus', // focus(重点/异常) | all(全部·防压盖) | none(隐藏)
        currentZoom: MAP_HOME.zoom,
        homeZoom: MAP_HOME.zoom,
        hasActiveClusters: false,
        contourWindow: '24h',
        layerGroups: LAYER_GROUPS,
        collapsedGroups: { plan: false, monitor: false, weather: false, emergency: false },
        layers: {
          riverNet: true,
          riverZone: false,
          township: false,
          riverZoneArea: false,
          levee: true,
          gate: false,
          allPumps: false,
          reservoir: true,
          river: true,
          section: false,
          flow: false,
          tide: true,
          rain: false,
          video: false,
          drone: false,
          cloud: false,
          radar: false,
          contour: false,
          typhoonPath: false,
          warehouse: false,
          shelter: false,
          flood: false,
          keyobj: false,
        },
        popup: null,
        popupTab: 'process',
        popupPointFilter: 'all',
        popupWindow: 48,
        popupStep: 1,
        popupView: 'chart',
        resCamIdx: 0,
        mediaPopupKind: 'video',
        mediaPopupId: '',
        mediaSearch: '',
        rainfallLegendItems: RAINFALL_LEGEND_ITEMS,
      }
    },
    computed: {
      summary() {
        return this.dataset.summary || {}
      },
      analytics() {
        return this.dataset.analytics || {}
      },
      cityRainProcessSpec() {
        return SD && SD.buildCityRainProcessSpec
          ? SD.buildCityRainProcessSpec(this.dataset.nowTs, this.summary.cityAvgRain24h)
          : null
      },
      filteredRiskItems() {
        const list = this.dataset.riskItems || []
        const kw = String(this.drawerSearch || '').trim().toLowerCase()
        return list.filter((it) => {
          if (this.riskFilter === 'high' && it.severity !== 'high') return false
          if (this.riskFilter === 'warn' && it.severity !== 'warn') return false
          if (kw && !it.name.toLowerCase().includes(kw) && !it.category.toLowerCase().includes(kw) && !it.detail.toLowerCase().includes(kw)) return false
          return true
        })
      },
      allLayerKeys() {
        const list = []
        this.layerGroups.forEach((g) => g.items.forEach((it) => list.push(it.key)))
        return list
      },
      allLayersSelected() {
        return this.allLayerKeys.every((k) => Boolean(this.layers[k]))
      },
      legendCounts() {
        const d = this.dataset
        const countBy = (arr, fn) => (arr || []).reduce((n, x) => n + (fn(x) ? 1 : 0), 0)
        const pumpSrc = d.allPumps || d.pumps || []
        return {
          res: {
            overDesign: countBy(d.reservoirs, (x) => x.online !== false && x.status === '超设计'),
            overFlood: countBy(d.reservoirs, (x) => x.online !== false && x.status === '超汛限'),
            normal: countBy(d.reservoirs, (x) => x.online !== false && x.status === '正常'),
            offline: countBy(d.reservoirs, (x) => x.online === false),
          },
          river: {
            overEnsure: countBy(d.rivers, (x) => x.online !== false && x.status === '超保证'),
            overWarn: countBy(d.rivers, (x) => x.online !== false && x.status === '超警戒'),
            normal: countBy(d.rivers, (x) => x.online !== false && x.status === '正常'),
            offline: countBy(d.rivers, (x) => x.online === false),
          },
          section: {
            overEnsure: countBy(d.sections, (x) => x.online !== false && x.status === '超保证'),
            overWarn: countBy(d.sections, (x) => x.online !== false && x.status === '超警戒'),
            normal: countBy(d.sections, (x) => x.online !== false && x.status === '正常'),
            offline: countBy(d.sections, (x) => x.online === false),
          },
          flow: {
            flowWarn: countBy(d.flows, (x) => x.online !== false && x.status === '流量预警'),
            normal: countBy(d.flows, (x) => x.online !== false && x.status !== '流量预警'),
            offline: countBy(d.flows, (x) => x.online === false),
          },
          levee: {
            major: countBy(d.levees, (x) => x.risk === '重大风险'),
            high: countBy(d.levees, (x) => x.risk === '较大风险'),
            medium: countBy(d.levees, (x) => x.risk === '一般风险'),
            low: countBy(d.levees, (x) => x.risk === '低风险'),
          },
          gate: {
            open: countBy(d.gates, (x) => x.online !== false && x.isOpen),
            close: countBy(d.gates, (x) => x.online !== false && !x.isOpen),
            offline: countBy(d.gates, (x) => x.online === false),
          },
          pump: {
            run: countBy(pumpSrc, (x) => x.online !== false && x.running),
            stop: countBy(pumpSrc, (x) => x.online !== false && !x.running),
            offline: countBy(pumpSrc, (x) => x.online === false),
          },
          tide: {
            canDrain: countBy(d.tides, (x) => x.online !== false && x.canDrain),
            blocked: countBy(d.tides, (x) => x.online !== false && !x.canDrain),
            offline: countBy(d.tides, (x) => x.online === false),
          },
          rain: {
            h24: countBy(d.rains, (x) => x.online !== false && x.status === '24h>100mm'),
            h3: countBy(d.rains, (x) => x.online !== false && x.status === '3h>50mm'),
            h1: countBy(d.rains, (x) => x.online !== false && x.status === '1h>30mm'),
            normal: countBy(d.rains, (x) => x.online !== false && x.status === '正常'),
            offline: countBy(d.rains, (x) => x.online === false),
          },
          media: {
            videoOn: countBy(d.videos, (x) => x.online),
            videoOff: countBy(d.videos, (x) => !x.online),
            droneFly: countBy(d.drones, (x) => x.online !== false && x.flying),
            droneIdle: countBy(d.drones, (x) => x.online !== false && !x.flying),
            droneOff: countBy(d.drones, (x) => x.online === false),
          },
          emergency: {
            wh: (d.warehouses || []).length,
            sh: (d.shelters || []).length,
            fl: (d.floods || []).length,
            ko: (d.keyobjs || []).length,
          },
        }
      },
      legendHasItems() {
        const l = this.layers
        return Boolean(
          l.reservoir || l.river || l.section || l.flow || l.levee || l.gate || l.allPumps || l.tide ||
          l.rain || l.video || l.drone || l.contour || l.cloud || l.radar || l.typhoonPath || l.warehouse || l.shelter || l.flood || l.keyobj
        )
      },
      searchResults() {
        const kw = String(this.searchKw || '').trim().toLowerCase()
        if (!kw) return []
        const d = this.dataset
        const pool = []
          .concat(d.reservoirs.map((x) => ({ kind: 'reservoir', tag: '水库', key: x.key, name: x.name, val: `${x.level}m`, coord: x.coord })))
          .concat(d.rivers.map((x) => ({ kind: 'river', tag: '水位站', key: x.key, name: `${x.name}站`, val: `${x.level}m`, coord: x.coord })))
          .concat(d.sections.map((x) => ({ kind: 'section', tag: '断面', key: x.key, name: x.name, val: `${x.level}m`, coord: x.coord })))
          .concat(d.flows.map((x) => ({ kind: 'flow', tag: '流量站', key: x.key, name: x.name, val: `${x.flow}m³/s`, coord: x.coord })))
          .concat(d.levees.map((x) => ({ kind: 'levee', tag: '堤防', key: x.key, name: x.name, val: x.risk, coord: x.coord })))
          .concat(d.gates.map((x) => ({ kind: 'gate', tag: '水闸', key: x.key, name: x.name, val: x.status, coord: x.coord })))
          .concat(d.allPumps.map((x) => ({ kind: 'pump', tag: '泵站', key: x.key, name: x.name, val: x.status, coord: x.coord })))
          .concat(d.tides.map((x) => ({ kind: 'tide', tag: '潮位站', key: x.key, name: x.name, val: `${x.tideLevel}m`, coord: x.coord })))
          .concat(d.allRains.map((x) => ({ kind: 'rain', tag: '雨量站', key: x.key, name: x.name, val: `${x.rain24h}mm`, coord: x.coord })))
          .concat(d.videos.map((x) => ({ kind: 'video', tag: '视频', key: x.key, name: x.name, val: x.status, coord: x.coord })))
          .concat(d.drones.map((x) => ({ kind: 'drone', tag: '无人机', key: x.key, name: x.name, val: x.status, coord: x.coord })))
          .concat(d.warehouses.map((x) => ({ kind: 'warehouse', tag: '仓库', key: x.key, name: x.name, val: x.status, coord: x.coord })))
          .concat((d.floods || []).map((x) => ({ kind: 'flood', tag: '易涝点', key: x.key, name: x.name, val: x.status, coord: x.coord })))
          .concat(d.shelters.map((x) => ({ kind: 'shelter', tag: '避灾点', key: x.key, name: x.name, val: x.status, coord: x.coord })))
          .concat(d.keyobjs.map((x) => ({ kind: 'keyobj', tag: x.subType || '重点对象', key: x.key, name: x.name, val: x.status, coord: x.coord })))
        const existingCodes = new Set(
          []
            .concat(d.rivers, d.flows, d.tides, d.allRains)
            .map((x) => String(x.code || ''))
            .filter(Boolean)
        )
        const extraStations = (d.stations || [])
          .filter((s) => s && s.code && !existingCodes.has(String(s.code)))
          .filter((s) => String(s.name || '').toLowerCase().includes(kw) || String(s.code || '').toLowerCase().includes(kw))
          .slice(0, 8)
          .map((s) => ({
            kind: 'station',
            tag: '水雨情测站',
            key: String(s.code),
            name: `${s.name}（${s.code}）`,
            val: s.basin || '测站',
            coord: [Number(s.lat) || 30.03, Number(s.lng) || 121.16],
          }))
        return pool
          .filter((x) => x.name.toLowerCase().includes(kw) || x.tag.toLowerCase().includes(kw))
          .concat(extraStations)
          .slice(0, 18)
      },
      drawerFilterFn() {
        const kw = String(this.drawerSearch || '').trim().toLowerCase()
        const onlyAlert = this.drawerOnlyAlert
        return (row, isAlert) => {
          if (onlyAlert && !isAlert) return false
          if (kw) {
            const hay = `${row.name || ''} ${row.code || ''} ${row.river || ''} ${row.region || ''} ${row.town || ''} ${row.group || ''} ${row.subType || ''}`.toLowerCase()
            if (!hay.includes(kw)) return false
          }
          return true
        }
      },
      drawerReservoirs() {
        return (this.dataset.reservoirs || []).filter((r) => this.drawerFilterFn(r, r.status !== '正常'))
      },
      drawerRiverList() {
        const sub = this.drawerSubTab.river
        if (sub === 'section') return (this.dataset.sections || []).filter((r) => this.drawerFilterFn(r, r.status !== '正常'))
        if (sub === 'flow') return (this.dataset.flows || []).filter((r) => this.drawerFilterFn(r, r.status !== '正常'))
        if (sub === 'levee') return (this.dataset.levees || []).filter((l) => this.drawerFilterFn(l, l.risk !== '低风险'))
        return (this.dataset.rivers || []).filter((r) => this.drawerFilterFn(r, r.status !== '正常'))
      },
      drawerRainList() {
        const src = this.drawerSubTab.rain === 'all' ? (this.dataset.allRains || []) : (this.dataset.rains || [])
        return src.filter((r) => this.drawerFilterFn(r, r.rain1h >= 30 || r.rain3h >= 50 || r.rain24h >= 100))
      },
      drawerWorksList() {
        const sub = this.drawerSubTab.works
        if (sub === 'pump') {
          return (this.dataset.allPumps || [])
            .filter((p) => !this.pumpOnlyBoundary || p.isBoundary)
            .filter((p) => this.drawerFilterFn(p, p.running))
        }
        if (sub === 'tide') return (this.dataset.tides || []).filter((t) => this.drawerFilterFn(t, !t.canDrain))
        return (this.dataset.gates || []).filter((g) => this.drawerFilterFn(g, g.isOpen))
      },
      emergencyTypeOptions() {
        const d = this.dataset
        const all = [].concat(d.warehouses || []).concat(d.shelters || []).concat(d.floods || []).concat(d.keyobjs || [])
        const map = {}
        all.forEach((it) => {
          const k = it.subType || it.kindLabel || '其他'
          map[k] = (map[k] || 0) + 1
        })
        return [{ label: `全部分类 (${all.length})`, value: 'all' }].concat(
          Object.keys(map).map((k) => ({ label: `${k} (${map[k]})`, value: k }))
        )
      },
      drawerVideoList() {
        const sub = this.drawerSubTab.media
        if (sub === 'drone') return (this.dataset.drones || []).filter((x) => this.drawerFilterFn(x, !x.online || x.flying))
        return (this.dataset.videos || []).filter((x) => this.drawerFilterFn(x, !x.online))
      },
      drawerEmergencyList() {
        const all = [].concat(this.dataset.warehouses || []).concat(this.dataset.shelters || []).concat(this.dataset.floods || []).concat(this.dataset.keyobjs || [])
        return all
          .filter((x) => this.emergencySubType === 'all' || (x.subType || x.kindLabel) === this.emergencySubType)
          .filter((x) => this.drawerFilterFn(x, (x.rawType === 'flood' && x.riskLevel === '高') || (x.elevation != null && x.elevation <= 2.2)))
      },
      liveProfileSpec() {
        return SD ? SD.buildLiveProfileSpec(this.crossBranch, this.dataset) : null
      },
      // 统一弹窗数据结构（1:1 对齐四预研判 popupMeta 结构）
      popupMeta() {
        if (!this.popup || !SD) return null
        const { kind, key } = this.popup
        const d = this.dataset
        const winH = this.popupWindow
        const step = this.popupStep

        const pointMeta = (SD && SD.POINT_META) || {
          rain: { label: '雨量', color: 'purple', unit: 'mm' },
          level: { label: '水位', color: 'arcoblue', unit: 'm' },
          flow: { label: '流量', color: 'cyan', unit: 'm³/s' },
          velocity: { label: '流速', color: 'green', unit: 'm/s' },
        }
        const categoryMeta = (SD && SD.CATEGORY_META) || {}
        const dedupeLinks = (list) => {
          const seen = new Set()
          return list.filter((lk) => {
            if (!lk || !lk.key) return false
            const sig = `${lk.kind}:${lk.key}`
            if (seen.has(sig)) return false
            seen.add(sig)
            return true
          })
        }
        const enrichMnLinks = (baseLinks, item) => {
          const links = (baseLinks || []).slice()
          const relCodes = Array.isArray(item && item.relatedStations) ? item.relatedStations : []
          relCodes.forEach((c) => {
            const codeStr = String(c)
            if (!codeStr || codeStr === String(item.code || '')) return
            const rec = (d.stationByCode && d.stationByCode[codeStr]) || null
            links.push({
              kind: 'stationCode',
              key: codeStr,
              label: rec ? rec.name : codeStr,
              role: '水雨情站',
            })
          })
          const engs = Array.isArray(item && item.engineerings) ? item.engineerings : []
          engs.forEach((eng) => {
            if (eng.type === 'reservoir') {
              const hit = d.reservoirs.find((x) => String(x.archiveId) === String(eng.id) || x.name === eng.name)
              if (hit) links.push({ kind: 'reservoir', key: hit.key, label: hit.name, role: '水库' })
            } else if (eng.type === 'sluice') {
              const hit = d.gates.find((x) => String(x.archiveId) === String(eng.id) || x.name === eng.name)
              if (hit) links.push({ kind: 'gate', key: hit.key, label: hit.name, role: '水闸' })
            } else if (eng.type === 'pump') {
              const hit = d.allPumps.find((x) => String(x.archiveId) === String(eng.id) || x.name === eng.name)
              if (hit) links.push({ kind: 'pump', key: hit.key, label: hit.name, role: '泵站' })
            }
          })
          return dedupeLinks(links)
        }
        const buildStationDetailPack = (item, pointTypes) => {
          const categoriesText = (item.categories || []).map((t) => (categoryMeta[t] ? categoryMeta[t].label : t)).join('、') || '其他'
          const pointsText = (pointTypes || []).map((t) => (pointMeta[t] ? pointMeta[t].label : t)).join('、') || '未关联'
          const coordArr = Array.isArray(item.coord) ? item.coord : []
          const coordText = coordArr.length >= 2 ? `${Number(coordArr[1]).toFixed(4)}°E, ${Number(coordArr[0]).toFixed(4)}°N` : '—'
          const engText = (item.engineerings || []).map((e) => `${e.name}（${(e.roles || []).join(' / ')}）`).join('、') || '未关联'
          const relText = (item.relatedStations || []).map((c) => {
            const rec = d.stationByCode && d.stationByCode[String(c)]
            return rec ? `${rec.name}（${rec.code}）` : String(c)
          }).join('、') || '未关联'
          const rawCams = (item.videos || []).slice()
          if (item.code && Array.isArray(d.videos)) {
            d.videos.forEach((v) => {
              if (Array.isArray(v.stationCodes) && v.stationCodes.indexOf(String(item.code)) !== -1) {
                if (!rawCams.some((rc) => rc.id === v.id || rc.name === v.name)) {
                  rawCams.push({ id: v.id, name: v.name, position: v.category || v.objectName || '', online: v.online })
                }
              }
            })
          }
          const cams = rawCams.map((v) => ({
            id: v.id,
            name: v.name,
            shortName: v.name,
            state: v.online ? 'on' : 'off',
            stateLabel: v.online ? '在线' : '离线',
            ptz: v.position ? `点位：${v.position}` : '在线监控画面',
          }))
          const infoItems = [
            { label: '站点类别', value: categoriesText },
            { label: '启用监测指标', value: pointsText },
            { label: '所在河区', value: item.basin || '—' },
            { label: '所在乡镇', value: item.town || '—' },
            { label: '关联水利工程', value: engText },
            { label: '关联水雨情站点', value: relText },
            { label: '警戒 / 保证水位', value: (item.warn != null || item.ensure != null) ? `${item.warn != null ? item.warn + ' m' : '—'} / ${item.ensure != null ? item.ensure + ' m' : '—'}` : '—' },
            { label: '设备数量', value: `${(item.devices || []).length} 台` },
            { label: '设备状态', value: item.online === false ? '离线' : '正常' },
            { label: '展示设置', value: `${item.visible === 'hide' ? '隐藏' : '显示'} / ${item.appVisible === false ? 'APP 不展示' : 'APP 展示'}` },
            { label: '关联视频', value: cams.length ? `${cams.length} 路` : '未关联' },
          ]
          const deviceRows = (item.devices || []).map((dev, di) => {
            const enabled = dev.adopted !== 'no'
            const pm = pointMeta[dev.type] || { label: dev.type || '测项', color: 'gray' }
            const stateColor = !enabled ? 'gray' : (item.online === false ? 'red' : 'green')
            const stateLabel = !enabled ? '已关闭' : (item.online === false ? '离线' : '正常')
            return {
              uid: dev.uid || `${item.code || item.key}-dev-${di}`,
              name: dev.name || '—',
              sid: dev.sid || '—',
              enabled,
              typeLabel: pm.label,
              typeColor: pm.color,
              stateLabel,
              stateColor,
              latestValue: enabled && SD && typeof SD.latestValueOfType === 'function' ? SD.latestValueOfType(item, dev.type) : '—',
              updatedAt: d.updatedAt || '实时',
            }
          })
          return { infoItems, deviceRows, cams, curCam: cams[this.resCamIdx] || cams[0] || null }
        }
        const buildPointFilterOptions = (pointTypes) => {
          if (!Array.isArray(pointTypes) || pointTypes.length <= 1) return []
          return [{ label: '全部', value: 'all' }].concat(
            pointTypes.map((t) => ({ label: (pointMeta[t] && pointMeta[t].label) || t, value: t }))
          )
        }
        const buildStationTypeTags = (item, fallbackCatKey) => {
          const cats = Array.isArray(item && item.categories) && item.categories.length
            ? item.categories
            : (fallbackCatKey ? [fallbackCatKey] : [])
          const uniq = []
          cats.forEach((c) => {
            if (c && !uniq.includes(c)) uniq.push(c)
          })
          return uniq.map((c) => {
            const meta = categoryMeta[c]
            return { text: meta ? meta.label : c, color: (meta && meta.color) || 'arcoblue' }
          })
        }
        const buildStationSubtitle = (item) => {
          if (!item) return ''
          const townText = item.town || (item.stationRecord && item.stationRecord.town) || '—'
          const basinText = item.basin || (item.stationRecord && item.stationRecord.basin) || '—'
          const riverText = item.river || (item.stationRecord && item.stationRecord.river) || '—'
          return [`所在乡镇：${townText}`, `所在河区：${basinText}`, `所属河道：${riverText}`].join(' ｜ ')
        }

        if (kind === 'reservoir') {
          const r = d.reservoirs.find((x) => x.key === key) || d.reservoirs[0]
          if (!r) return null
          const series = SD.buildReservoirSeries(r, winH, d.nowTs)
          const triadSpecs = SD.buildReservoirHydroSpecs(series, r, step)
          const primaryDeviceRows = (r.primaryDevices || []).map((dev, di) => {
            const enabled = dev.adopted !== 'no'
            const pm = pointMeta[dev.type] || { label: dev.type || '测项', color: 'gray' }
            const latestVal = dev.type === 'rain'
              ? `${Number(r.areaRain || 0).toFixed(1)} mm(24h)`
              : dev.type === 'level'
                ? `${Number(r.level || 0).toFixed(2)} m`
                : dev.type === 'flow'
                  ? `出库 ${r.outflow} m³/s`
                  : '—'
            return {
              uid: dev.uid || `res-dev-${di}`,
              source: dev.sourceStation ? `${dev.sourceStation}${dev.sourceCode ? '（' + dev.sourceCode + '）' : ''}` : `${r.primaryStationName}`,
              name: dev.name || '—',
              sid: dev.sid || '—',
              enabled,
              typeLabel: pm.label,
              typeColor: pm.color,
              latestValue: enabled ? latestVal : '—',
              stateLabel: !enabled ? '已关闭' : (r.online === false ? '离线' : '正常'),
              stateColor: !enabled ? 'gray' : (r.online === false ? 'red' : 'green'),
            }
          })
          const outFlowHit = d.flows.find((f) => f.resKey === r.key)
          const resMnLinks = dedupeLinks([
            ...(r.primaryStationCode ? [{ kind: 'stationCode', key: r.primaryStationCode, label: r.primaryStationName, role: '水库主站' }] : []),
            ...(outFlowHit ? [{ kind: 'flow', key: outFlowHit.key, label: outFlowHit.name, role: '出库流量' }] : []),
            { kind: 'river', key: 'st-yy', label: '余姚站', role: '下游对照' },
          ])
          return {
            kind: 'reservoir',
            obj: r,
            title: r.name,
            typeLabel: r.gradeLabel || '骨干水库',
            statusTag: r.online === false
              ? { text: '设备离线', color: 'gray' }
              : { text: r.status, color: r.status === '超设计' ? 'red' : (r.status === '超汛限' ? 'orange' : 'green') },
            subtitle: `流域面积 ${r.areaKm2} km² ｜ 总库容 ${r.totalCap} 万m³`,
            archiveUrl: r.archiveId ? `./engineering-detail.html?type=reservoir&id=${encodeURIComponent(r.archiveId)}` : '',
            stationArchiveUrl: '',
            primarySourceNote: r.primaryStationCode ? { name: r.primaryStationName, code: r.primaryStationCode } : null,
            mnLinks: resMnLinks,
            kpis: [
              { label: '实时库水位', value: `${r.level.toFixed(2)} m`, sub: r.diffFlood >= 0 ? `较汛限 +${r.diffFlood.toFixed(2)} m` : `距汛限 ${r.diffFlood.toFixed(2)} m` },
              { label: '当前出库流量', value: `${r.outflow} m³/s`, sub: '实时泄流' },
              { label: '当前蓄水量 / 蓄水率', value: `${r.storage} 万m³`, sub: `占总库容 ${r.storagePct}% · 较昨日 ${r.storageDelta >= 0 ? '+' : ''}${r.storageDelta}` },
              { label: '库区24h雨量 / 可纳雨', value: `${r.areaRain.toFixed(1)} mm`, sub: `超设计可纳 ${r.rainToDesign}` },
            ],
            tabs: [
              { key: 'process', label: '降雨-水位-出库' },
              { key: 'archive', label: '坝体剖面与档案' },
              { key: 'rule', label: '水位库容与控运' },
              { key: 'video', label: '视频监控' },
            ],
            triadSpecs,
            boundStations: r.boundStations || [],
            primaryDeviceRows,
            zvSpec: SD.buildZvCurveSpec(r),
            svgHtml: SD.buildDamSvg(r),
            archiveItems: [
              { label: '工程编号 / 等别规模', value: `${r.code} · ${r.gradeLabel}` },
              { label: '水库主测站', value: r.primaryStationCode ? `${r.primaryStationName}（${r.primaryStationCode}）` : '未指定' },
              { label: '工程坝型 / 坝顶高程', value: `${r.damType} · 坝顶 ${r.crest} m（坝高 ${r.damHeight} m）` },
              { label: '死水位 / 汛限水位', value: `${r.deadLevel} m / ${r.floodLimit} m` },
              { label: '正常蓄水位 / 防洪高', value: `${r.normalPool} m / ${r.floodHigh} m` },
              { label: '设计 / 校核洪水位', value: `${r.designLevel} m / ${r.checkLevel} m` },
              { label: '最大泄流 / 安全泄量', value: `${r.maxDischarge} m³/s / ${r.safeDischarge} m³/s` },
              { label: '最小生态下泄 / 降率限值', value: `${r.minEcoDischarge} m³/s / ≤${r.rateLimit} m/h` },
              { label: '当前控运计划', value: r.activePlanPeriod ? `${r.activePlanPeriod.year ? r.activePlanPeriod.year + '年 ' : ''}${r.activePlanPeriod.condition}（控运 ${r.activePlanPeriod.controlLevel}m）` : '常规汛限控制' },
              { label: '所在水系 / 管理单位', value: `${r.river} · ${r.manageUnit}` },
              { label: '可用保供天数', value: `约 ${r.supplyDays} 天（日供水 ${r.dailySupply} 万m³）` },
            ],
            resChecks: r.checks || [],
            cams: r.cams || [],
            curCam: (r.cams && r.cams[this.resCamIdx]) || (r.cams && r.cams[0]) || null,
            tableCols: [
              { title: '时刻', dataIndex: 'time', width: 120 },
              { title: '雨量(mm)', dataIndex: 'rain', width: 80 },
              { title: '水位(m)', dataIndex: 'level', width: 80 },
              { title: '出库(m³/s)', dataIndex: 'outflow', width: 88 },
            ],
            tableRows: series,
          }
        }

        if (kind === 'river' || kind === 'section') {
          const item = kind === 'river'
            ? (d.rivers.find((x) => x.key === key) || d.rivers[0])
            : (d.sections.find((x) => x.key === key) || d.sections[0])
          if (!item) return null
          const linkedRiverForSec = kind === 'section'
            ? (d.rivers.find((r) => r.key === item.stationKey || r.code === item.stationCode) || null)
            : item
          const stationSource = linkedRiverForSec || item
          const pointTypes = (stationSource.pointTypes && stationSource.pointTypes.length)
            ? stationSource.pointTypes
            : ((stationSource.stationRecord && stationSource.stationRecord.localEdited) ? [] : ['level'])
          const series = SD.buildStationSeries(stationSource, winH, d.nowTs)
          const linkedSec = kind === 'section'
            ? item
            : (d.sections.find((s) => s.code === item.sectionCode || s.key === item.sectionKey) || item)
          const baseLinks = []
          if (kind === 'river' && linkedSec && linkedSec.key && linkedSec.key !== item.key) {
            baseLinks.push({ kind: 'section', key: linkedSec.key, label: linkedSec.name, role: '断面' })
          }
          if (kind === 'section' && item.stationKey) {
            const rv = d.rivers.find((r) => r.key === item.stationKey)
            if (rv) baseLinks.push({ kind: 'river', key: rv.key, label: `${rv.name}站`, role: '水位站' })
          }
          const rvKey = kind === 'river' ? item.key : item.stationKey
          d.gates.filter((g) => g.innerKey === rvKey).slice(0, 2).forEach((g) => {
            baseLinks.push({ kind: 'gate', key: g.key, label: g.name, role: '水闸' })
          })
          d.pumps.filter((p) => p.innerKey === rvKey).slice(0, 2).forEach((p) => {
            baseLinks.push({ kind: 'pump', key: p.key, label: p.name, role: '泵站' })
          })
          const lvHit = d.levees.find((l) => l.stationKey === rvKey || (l.secChecks || []).some((sc) => sc.code === (item.sectionCode || item.code)))
          if (lvHit) baseLinks.push({ kind: 'levee', key: lvHit.key, label: lvHit.name, role: '堤防' })
          const mnLinks = enrichMnLinks(baseLinks, stationSource)
          const pack = buildStationDetailPack(stationSource, pointTypes)
          const stCode = kind === 'river' ? item.code : (item.stationCode || '')

          return {
            kind,
            obj: item,
            title: kind === 'river' ? `${item.name}站（${item.code}）` : `${item.name}（${item.code}）`,
            typeLabel: kind === 'river' ? '河道水位站' : '重要断面',
            typeTags: kind === 'river'
              ? buildStationTypeTags(stationSource, 'river-level')
              : [{ text: '重要断面', color: 'arcoblue' }],
            statusTag: item.online === false
              ? { text: '设备离线', color: 'gray' }
              : { text: item.status, color: item.status === '超保证' ? 'red' : (item.status === '超警戒' ? 'orange' : 'green') },
            subtitle: buildStationSubtitle(stationSource),
            stationArchiveUrl: kind === 'river' && stCode ? `./monitoring-bindings.html?code=${encodeURIComponent(stCode)}` : '',
            mnLinks,
            pointTypes,
            pointFilterOptions: buildPointFilterOptions(pointTypes),
            processCharts: SD.buildMultiIndicatorSpecs(series, stationSource, pointTypes, this.popupPointFilter, step),
            kpis: [
              { label: '当前实测水位', value: `${item.level.toFixed(2)} m`, sub: `警戒 ${item.warn}m / 保证 ${item.ensure}m` },
              { label: '24h 最高 / 变幅', value: `${(item.max24h || item.level).toFixed(2)} m`, sub: `24h 变幅 ${item.delta24h >= 0 ? '+' : ''}${item.delta24h || 0.22} m` },
              { label: '有效堤顶 / 超高', value: `${item.minCrest.toFixed(2)} m`, sub: `实时超高 ${item.freeboard.toFixed(2)} m` },
              { label: '距警戒 / 保证余量', value: `${(item.warn - item.level) >= 0 ? '+' : ''}${(item.warn - item.level).toFixed(2)} m`, sub: `距保证 ${(item.ensure - item.level) >= 0 ? '+' : ''}${(item.ensure - item.level).toFixed(2)} m` },
            ],
            tabs: [
              { key: 'process', label: '过程数据' },
              { key: 'section', label: '关联断面' },
              { key: 'video', label: '关联视频' },
              { key: 'info', label: '详细信息' },
            ],
            svgHtml: SD.buildCrossSectionSvg(linkedSec, item.level),
            sectionMeta: linkedSec,
            cams: pack.cams,
            curCam: pack.curCam,
            infoItems: pack.infoItems,
            deviceRows: pack.deviceRows,
            tableCols: SD.buildStationTableCols(stationSource, pointTypes, this.popupPointFilter),
            tableRows: series.map((pt) => ({
              ...pt,
              toWarn: item.warn != null ? Number((pt.level - item.warn).toFixed(2)) : '—',
              free: item.minCrest != null ? Number((item.minCrest - pt.level).toFixed(2)) : '—',
            })),
          }
        }

        if (kind === 'flow') {
          const f = d.flows.find((x) => x.key === key) || d.flows[0]
          if (!f) return null
          const pointTypes = (f.pointTypes && f.pointTypes.length)
            ? f.pointTypes
            : ((f.stationRecord && f.stationRecord.localEdited) ? [] : ['level', 'flow'])
          const series = SD.buildStationSeries(f, winH, d.nowTs)
          const baseLinks = []
          if (f.resKey) {
            const r = d.reservoirs.find((x) => x.key === f.resKey)
            if (r) baseLinks.push({ kind: 'reservoir', key: r.key, label: r.name, role: '水库' })
          }
          if (f.riverKey) {
            const rv = d.rivers.find((x) => x.key === f.riverKey)
            if (rv) baseLinks.push({ kind: 'river', key: rv.key, label: `${rv.name}站`, role: '水位站' })
          }
          const mnLinks = enrichMnLinks(baseLinks, f)
          const pack = buildStationDetailPack(f, pointTypes)
          const linkedSec = f.sectionCode ? d.sections.find((s) => s.code === f.sectionCode || s.key === f.sectionKey) : null
          return {
            kind: 'flow',
            obj: f,
            title: `${f.name}（${f.code}）`,
            typeLabel: '流量站',
            typeTags: buildStationTypeTags(f, 'flow-station'),
            statusTag: f.online === false
              ? { text: '设备离线', color: 'gray' }
              : { text: f.status, color: f.status === '流量预警' ? 'red' : 'green' },
            subtitle: buildStationSubtitle(f),
            stationArchiveUrl: f.code ? `./monitoring-bindings.html?code=${encodeURIComponent(f.code)}` : '',
            mnLinks,
            pointTypes,
            pointFilterOptions: buildPointFilterOptions(pointTypes),
            processCharts: SD.buildMultiIndicatorSpecs(series, f, pointTypes, this.popupPointFilter, step),
            kpis: [
              { label: '当前实测流量', value: `${f.flow} m³/s`, sub: `24h 变化 ${f.delta24h >= 0 ? '+' : ''}${f.delta24h} m³/s` },
              { label: '同址实测水位', value: `${f.level.toFixed(2)} m`, sub: `警戒水位 ${f.warnLevel} m` },
              { label: '预警流量上限', value: `${f.warnFlow} m³/s`, sub: `余量 ${Math.max(0, f.warnFlow - f.flow).toFixed(1)} m³/s` },
            ],
            tabs: [
              { key: 'process', label: '过程数据' },
              { key: 'section', label: '关联断面' },
              { key: 'video', label: '关联视频' },
              { key: 'info', label: '详细信息' },
            ],
            svgHtml: linkedSec ? SD.buildCrossSectionSvg(linkedSec, f.level) : '',
            sectionMeta: linkedSec,
            cams: pack.cams,
            curCam: pack.curCam,
            infoItems: pack.infoItems,
            deviceRows: pack.deviceRows,
            tableCols: SD.buildStationTableCols(f, pointTypes, this.popupPointFilter),
            tableRows: series.map((pt) => ({
              ...pt,
              toWarn: f.warn != null ? Number((pt.level - f.warn).toFixed(2)) : (f.warnLevel != null ? Number((pt.level - f.warnLevel).toFixed(2)) : '—'),
              free: f.minCrest != null ? Number((f.minCrest - pt.level).toFixed(2)) : '—',
            })),
          }
        }

        if (kind === 'rain') {
          const rn = d.allRains.find((x) => x.key === key) || d.rains[0]
          if (!rn) return null
          const pointTypes = (rn.pointTypes && rn.pointTypes.length)
            ? rn.pointTypes
            : ((rn.stationRecord && rn.stationRecord.localEdited) ? [] : ['rain'])
          const series = SD.buildStationSeries(rn, winH, d.nowTs)
          const mnLinks = enrichMnLinks([], rn)
          const pack = buildStationDetailPack(rn, pointTypes)
          const linkedSec = rn.sectionCode ? d.sections.find((s) => s.code === rn.sectionCode || s.key === rn.sectionKey) : null
          return {
            kind: 'rain',
            obj: rn,
            title: `${rn.name}（${rn.code}）`,
            typeLabel: '雨量站',
            typeTags: buildStationTypeTags(rn, 'rain'),
            statusTag: rn.online === false
              ? { text: '设备离线', color: 'gray' }
              : { text: rn.status, color: rn.rain24h >= 100 ? 'red' : (rn.rain3h >= 50 ? 'orange' : (rn.rain1h >= 30 ? 'arcoblue' : 'green')) },
            subtitle: buildStationSubtitle(rn),
            stationArchiveUrl: rn.code ? `./monitoring-bindings.html?code=${encodeURIComponent(rn.code)}` : '',
            mnLinks,
            pointTypes,
            pointFilterOptions: buildPointFilterOptions(pointTypes),
            processCharts: SD.buildMultiIndicatorSpecs(series, rn, pointTypes, this.popupPointFilter, step),
            kpis: [
              { label: '近 1h 实测雨量', value: `${rn.rain1h} mm`, sub: rn.rain1h >= 30 ? '达短时强降雨阈值' : '常规雨强' },
              { label: '近 3h 累计雨量', value: `${rn.rain3h} mm`, sub: rn.rain3h >= 50 ? '达 3h>50mm 关注' : '正常范围' },
              { label: '近 24h 累计雨量', value: `${rn.rain24h} mm`, sub: rn.rain24h >= 100 ? '达大暴雨等级' : '持续监测' },
              { label: '最大 1h 雨强', value: `${rn.max1h} mm`, sub: `出现于 ${rn.max1hTime}` },
            ],
            tabs: [
              { key: 'process', label: '过程数据' },
              { key: 'section', label: '关联断面' },
              { key: 'video', label: '关联视频' },
              { key: 'info', label: '详细信息' },
            ],
            svgHtml: linkedSec ? SD.buildCrossSectionSvg(linkedSec, rn.level != null ? rn.level : linkedSec.level) : '',
            sectionMeta: linkedSec,
            cams: pack.cams,
            curCam: pack.curCam,
            infoItems: pack.infoItems,
            deviceRows: pack.deviceRows,
            tableCols: SD.buildStationTableCols(rn, pointTypes, this.popupPointFilter),
            tableRows: series.map((pt) => ({
              ...pt,
              toWarn: rn.warn != null ? Number((pt.level - rn.warn).toFixed(2)) : '—',
              free: rn.minCrest != null ? Number((rn.minCrest - pt.level).toFixed(2)) : '—',
            })),
          }
        }

        if (kind === 'tide') {
          const td = d.tides.find((x) => x.key === key) || d.tides[0]
          if (!td) return null
          const pointTypes = (td.pointTypes && td.pointTypes.length)
            ? td.pointTypes
            : ((td.stationRecord && td.stationRecord.localEdited) ? [] : ['level'])
          const series = SD.buildStationSeries(td, winH, d.nowTs)
          const surgeText = td.surge >= 0 ? `+${td.surge}` : `${td.surge}`
          const baseLinks = []
          const gObj = d.gates.find((g) => g.key === td.gateKey)
          if (gObj) baseLinks.push({ kind: 'gate', key: gObj.key, label: gObj.name, role: '水闸' })
          const rvObj = d.rivers.find((r) => r.key === td.innerKey)
          if (rvObj) baseLinks.push({ kind: 'river', key: rvObj.key, label: `${rvObj.name}站`, role: '水位站' })
          const mnLinks = enrichMnLinks(baseLinks, td)
          const pack = buildStationDetailPack(td, pointTypes)
          const linkedSec = td.sectionCode ? d.sections.find((s) => s.code === td.sectionCode || s.key === td.sectionKey) : null
          return {
            kind: 'tide',
            obj: td,
            title: `${td.name}（${td.code}）`,
            typeLabel: '潮位',
            typeTags: buildStationTypeTags(td, 'tide'),
            statusTag: td.online === false
              ? { text: '设备离线', color: 'gray' }
              : { text: td.canDrain ? '可候潮自排' : '外潮顶托', color: td.canDrain ? 'green' : 'orange' },
            subtitle: buildStationSubtitle(td),
            stationArchiveUrl: td.code ? `./monitoring-bindings.html?code=${encodeURIComponent(td.code)}` : '',
            mnLinks,
            pointTypes,
            pointFilterOptions: buildPointFilterOptions(pointTypes),
            processCharts: SD.buildMultiIndicatorSpecs(series, td, pointTypes, this.popupPointFilter, step),
            kpis: [
              { label: '实测合成潮位', value: `${td.tideLevel.toFixed(2)} m`, sub: `增水 ${surgeText} m` },
              { label: '对照内河 / 水头差', value: `${td.innerLevel.toFixed(2)} m`, sub: `水头差 ${td.headDiff >= 0 ? '+' : ''}${td.headDiff.toFixed(2)} m` },
              { label: '今日天文潮峰', value: `${td.astroPeak.toFixed(2)} m`, sub: td.nextWindow },
              { label: '近48h 自排 / 顶托', value: `${td.drainHrs}h / ${td.backwaterHrs}h`, sub: `共 ${td.windows.length} 个潮汐窗` },
            ],
            tabs: [
              { key: 'process', label: '过程数据' },
              { key: 'section', label: '口门窗口与断面' },
              { key: 'video', label: '关联视频' },
              { key: 'info', label: '详细信息' },
            ],
            tideWindows: td.windows,
            svgHtml: linkedSec ? SD.buildCrossSectionSvg(linkedSec, td.innerLevel != null ? td.innerLevel : td.tideLevel) : '',
            sectionMeta: linkedSec,
            cams: pack.cams,
            curCam: pack.curCam,
            infoItems: pack.infoItems,
            deviceRows: pack.deviceRows,
            tableCols: SD.buildStationTableCols(td, pointTypes, this.popupPointFilter),
            tableRows: series,
          }
        }

        if (kind === 'station') {
          const rec = (d.stationByCode && d.stationByCode[String(key)]) || null
          if (!rec || !SD || typeof SD.buildGenericStationObj !== 'function') return null
          const st = SD.buildGenericStationObj(rec, d)
          const pointTypes = st.pointTypes || []
          const series = SD.buildStationSeries(st, winH, d.nowTs)
          const mnLinks = enrichMnLinks([], st)
          const pack = buildStationDetailPack(st, pointTypes)
          const linkedSec = st.sectionCode ? d.sections.find((s) => s.code === st.sectionCode || s.key === st.sectionKey) : null
          const stKpis = [
            st.level != null
              ? { label: '实时水位', value: `${st.level.toFixed(2)} m`, sub: st.warn != null ? `警戒 ${st.warn}m` : '测站实时水位' }
              : { label: '所属河区', value: st.basin || '—', sub: st.town || '余姚市' },
            st.flow != null
              ? { label: '实时流量', value: `${st.flow.toFixed(1)} m³/s`, sub: st.warnFlow != null ? `预警 ${st.warnFlow} m³/s` : '实时过流' }
              : { label: '启用监测指标', value: pointTypes.map((t) => (pointMeta[t] ? pointMeta[t].label : t)).join('、') || '无', sub: '同步自水雨情测站' },
            st.rain24h != null
              ? { label: '近 24h 雨量', value: `${st.rain24h.toFixed(1)} mm`, sub: `1h ${st.rain1h.toFixed(1)} mm` }
              : { label: '设备通道数', value: `${(st.devices || []).length} 台`, sub: `关联视频 ${pack.cams.length} 路` },
            { label: '关联水利工程', value: `${(st.engineerings || []).length} 处`, sub: (st.engineerings || [])[0] ? st.engineerings[0].name : '未关联' },
          ]
          return {
            kind: 'station',
            obj: st,
            title: `${st.name}（${st.code}）`,
            typeLabel: (st.categories || []).map((c) => (categoryMeta[c] ? categoryMeta[c].label : c)).join(' / ') || '水雨情测站',
            typeTags: buildStationTypeTags(st, ''),
            statusTag: st.online === false
              ? { text: '设备离线', color: 'gray' }
              : { text: st.status, color: st.status === '超保证' ? 'red' : (st.status === '超警戒' ? 'orange' : 'green') },
            subtitle: buildStationSubtitle(st),
            stationArchiveUrl: `./monitoring-bindings.html?code=${encodeURIComponent(st.code)}`,
            mnLinks,
            pointTypes,
            pointFilterOptions: buildPointFilterOptions(pointTypes),
            processCharts: SD.buildMultiIndicatorSpecs(series, st, pointTypes, this.popupPointFilter, step),
            kpis: stKpis,
            tabs: [
              { key: 'process', label: '过程数据' },
              { key: 'section', label: '关联断面' },
              { key: 'video', label: '关联视频' },
              { key: 'info', label: '详细信息' },
            ],
            svgHtml: linkedSec ? SD.buildCrossSectionSvg(linkedSec, st.level != null ? st.level : linkedSec.level) : '',
            sectionMeta: linkedSec,
            cams: pack.cams,
            curCam: pack.curCam,
            infoItems: pack.infoItems,
            deviceRows: pack.deviceRows,
            tableCols: SD.buildStationTableCols(st, pointTypes, this.popupPointFilter),
            tableRows: series.map((pt) => ({
              ...pt,
              toWarn: st.warn != null && pt.level != null ? Number((pt.level - st.warn).toFixed(2)) : '—',
              free: st.minCrest != null && pt.level != null ? Number((st.minCrest - pt.level).toFixed(2)) : '—',
            })),
          }
        }

        if (kind === 'gate') {
          const g = d.gates.find((x) => x.key === key) || d.gates[0]
          if (!g) return null
          const series = SD.buildWorksSeries(g, 'gate', winH, d.nowTs)
          const rawLinks = []
          const arcApi = window.EngineeringArchive
          if (g.archiveId && arcApi && typeof arcApi.monitorBindingsOf === 'function') {
            ;(arcApi.monitorBindingsOf(g.archiveId) || []).forEach((b) => {
              if (!b || !b.code) return
              const rec = d.stationByCode && d.stationByCode[String(b.code)]
              const roleLabel = typeof arcApi.monitorRoleLabel === 'function' ? arcApi.monitorRoleLabel(b.role) : (b.role || '测站')
              rawLinks.push({ kind: 'stationCode', key: String(b.code), label: rec ? rec.name : String(b.code), role: roleLabel })
            })
          }
          const rvObj = d.rivers.find((r) => r.key === g.innerKey)
          if (!rawLinks.length && rvObj) rawLinks.push({ kind: 'river', key: rvObj.key, label: `${rvObj.name}站`, role: '水位站' })
          if (g.tideKey) {
            const tdObj = d.tides.find((t) => t.key === g.tideKey)
            if (tdObj) rawLinks.push({ kind: 'tide', key: tdObj.key, label: tdObj.name, role: '潮位站' })
          }
          const mnLinks = dedupeLinks(rawLinks)
          const gateTypeTags = [{ text: `${g.scale} · ${g.sluiceType}`, color: 'arcoblue' }]
          if (g.isBoundary) gateTypeTags.push({ text: '边界站', color: 'purple' })
          return {
            kind: 'gate',
            obj: g,
            title: g.name,
            typeLabel: `${g.scale} · ${g.sluiceType}`,
            typeTags: gateTypeTags,
            statusTag: g.online === false
              ? { text: '设备离线', color: 'gray' }
              : { text: g.isOpen ? '开闸' : (g.hasTide ? '关闸挡潮' : '关闸'), color: g.isOpen ? 'green' : 'arcoblue' },
            subtitle: `${g.river} ｜ 设计流量 ${g.designFlow} m³/s`,
            archiveUrl: g.archiveId ? `./engineering-detail.html?type=sluice&id=${encodeURIComponent(g.archiveId)}` : '',
            mnLinks,
            kpis: [
              { label: '闸上 / 闸下水位', value: `${g.upLevel.toFixed(2)} / ${g.downLevel.toFixed(2)} m`, sub: `水头差 ${g.headDiff >= 0 ? '+' : ''}${g.headDiff.toFixed(2)} m` },
              { label: '实时过闸流量', value: `${g.flow} m³/s`, sub: `设计 ${g.designFlow} m³/s` },
              { label: '闸门类型 / 启闭', value: g.gateType, sub: g.hoistType },
            ],
            tabs: [
              { key: 'process', label: '过程数据' },
              { key: 'archive', label: '立面与档案' },
              { key: 'video', label: '现场监控' },
            ],
            spec: SD.buildWorksProcessSpec(series, 'gate', step),
            auxSpec: SD.buildWorksFlowSpec(series, 'gate', step),
            svgHtml: SD.buildSluiceGateSvg(g),
            archiveItems: [
              { label: '工程编号 / 规模', value: `${g.code} · ${g.scale}` },
              { label: '水闸类型 / 所属水系', value: `${g.sluiceType} · ${g.river}` },
              { label: '闸底板高程', value: `${g.sillElevation} m` },
              { label: '设计 / 校核流量', value: `${g.designFlow} m³/s / ${g.checkFlow} m³/s` },
              { label: '闸门与启闭机', value: `${g.gateType} · ${g.hoistType}` },
              { label: '管理单位', value: g.manageUnit },
            ],
            tableCols: [
              { title: '时刻', dataIndex: 'time', width: 120 },
              { title: '闸上(m)', dataIndex: 'upLevel', width: 82 },
              { title: '闸下(m)', dataIndex: 'downLevel', width: 82 },
              { title: '流量(m³/s)', dataIndex: 'flow', width: 88 },
              { title: '工况', dataIndex: 'state', width: 76 },
            ],
            tableRows: series,
          }
        }

        if (kind === 'pump') {
          const p = d.allPumps.find((x) => x.key === key) || d.pumps[0]
          if (!p) return null
          const series = SD.buildWorksSeries(p, 'pump', winH, d.nowTs)
          const rawLinks = []
          const arcApi = window.EngineeringArchive
          if (p.archiveId && arcApi && typeof arcApi.monitorBindingsOf === 'function') {
            ;(arcApi.monitorBindingsOf(p.archiveId) || []).forEach((b) => {
              if (!b || !b.code) return
              const rec = d.stationByCode && d.stationByCode[String(b.code)]
              const roleLabel = typeof arcApi.monitorRoleLabel === 'function' ? arcApi.monitorRoleLabel(b.role) : (b.role || '测站')
              rawLinks.push({ kind: 'stationCode', key: String(b.code), label: rec ? rec.name : String(b.code), role: roleLabel })
            })
          }
          const rvObj = d.rivers.find((r) => r.key === p.innerKey)
          if (!rawLinks.length && rvObj) rawLinks.push({ kind: 'river', key: rvObj.key, label: `${rvObj.name}站`, role: '水位站' })
          const mnLinks = dedupeLinks(rawLinks)
          const pumpTypeTags = [{ text: `${p.scale} · ${p.purpose}泵站`, color: 'arcoblue' }]
          if (p.isBoundary) pumpTypeTags.push({ text: '边界站', color: 'purple' })
          return {
            kind: 'pump',
            obj: p,
            title: p.name,
            typeLabel: `${p.scale} · ${p.purpose}泵站`,
            typeTags: pumpTypeTags,
            statusTag: p.online === false
              ? { text: '设备离线', color: 'gray' }
              : { text: p.running ? '运行' : '停运', color: p.running ? 'green' : 'arcoblue' },
            subtitle: `${p.river} ｜ 设计流量 ${p.designFlow} m³/s`,
            archiveUrl: p.archiveId ? `./engineering-detail.html?type=pump&id=${encodeURIComponent(p.archiveId)}` : '',
            mnLinks,
            kpis: [
              { label: '站前 / 出水池水位', value: `${p.curLevel.toFixed(2)} / ${p.outLevel.toFixed(2)} m`, sub: `开 ${p.startLevel}m / 停 ${p.stopLevel}m` },
              { label: '当前抽排流量', value: `${p.flow} m³/s`, sub: `负荷率 ${p.designFlow > 0 ? Math.round((p.flow / p.designFlow) * 100) : 0}%` },
              { label: '装机规模 / 设计能力', value: `${p.totalUnits} 台 · ${p.designFlow} m³/s`, sub: `运行 ${p.units} 台 · 单机 ${p.unitFlow} m³/s` },
            ],
            tabs: [
              { key: 'process', label: '过程数据' },
              { key: 'archive', label: '机组与档案' },
              { key: 'video', label: '现场监控' },
            ],
            spec: SD.buildWorksProcessSpec(series, 'pump', step),
            auxSpec: SD.buildWorksFlowSpec(series, 'pump', step),
            svgHtml: SD.buildPumpUnitSvg(p),
            archiveItems: [
              { label: '工程编号 / 规模', value: `${p.code} · ${p.scale}` },
              { label: '装机与设计能力', value: `${p.totalUnits} 台 · ${p.designFlow} m³/s` },
              { label: '启停控制阈值', value: `开机 ${p.startLevel} m / 停机 ${p.stopLevel} m` },
              { label: '工程用途 / 出水去向', value: `${p.purpose} → ${p.outerName}` },
              { label: '所在片区', value: p.river },
              { label: '管理单位', value: p.manageUnit },
            ],
            tableCols: [
              { title: '时刻', dataIndex: 'time', width: 120 },
              { title: '站前(m)', dataIndex: 'upLevel', width: 76 },
              { title: '出水(m)', dataIndex: 'downLevel', width: 76 },
              { title: '开机台数', dataIndex: 'openVal', width: 74 },
              { title: '流量(m³/s)', dataIndex: 'flow', width: 84 },
            ],
            tableRows: series,
          }
        }

        if (kind === 'levee') {
          const lv = d.levees.find((x) => x.key === key) || d.levees[0]
          if (!lv) return null
          const st = d.rivers.find((r) => r.key === lv.stationKey) || d.rivers[0]
          const series = SD.buildStationSeries(st, winH, d.nowTs)
          const mnLinks = []
          if (st) mnLinks.push({ kind: 'river', key: st.key, label: `${st.name}站`, role: '水位站' })
          return {
            kind: 'levee',
            obj: lv,
            title: lv.name,
            typeLabel: `${lv.levelGrade}堤防 · ${lv.lengthKm}km`,
            statusTag: { text: lv.risk, color: lv.riskTagColor },
            subtitle: `断面 ${(lv.secChecks || []).map((s) => s.name).join(' / ')} ｜ 防洪标准 ${lv.standard}`,
            mnLinks,
            kpis: [
              { label: '代表站实时水位', value: `${lv.level.toFixed(2)} m`, sub: `代表测站 ${lv.stationName}站` },
              { label: '左/右岸实时超高', value: `${(lv.crestLeft - lv.level).toFixed(2)} / ${(lv.crestRight - lv.level).toFixed(2)} m`, sub: `有效堤顶 ${lv.minCrest.toFixed(2)} m` },
              { label: '防洪标准 / 级别', value: lv.standard, sub: `${lv.levelGrade} · 长 ${lv.lengthKm} km` },
              { label: '保护面积 / 人口', value: `${lv.protectedArea} km²`, sub: `保护人口约 ${lv.protectedPop} 万人` },
            ],
            tabs: [
              { key: 'process', label: '过程数据与断面校核' },
              { key: 'archive', label: '左右岸堤防剖面与档案' },
            ],
            spec: SD.buildStationProcessSpec(series, st, 'level', step),
            leveeSecChecks: lv.secChecks || [],
            svgHtml: SD.buildLeveeSectionSvg(lv),
            archiveItems: [
              { label: '工程编号 / 级别', value: `${lv.code} · ${lv.levelGrade}` },
              { label: '所在水系 / 防洪标准', value: `${lv.river} · ${lv.standard}` },
              { label: '防护堤段长度', value: `${lv.lengthKm} km` },
              { label: '左/右岸最低堤顶', value: `${lv.crestLeft} m / ${lv.crestRight} m（有效 ${lv.minCrest} m）` },
              { label: '警戒 / 保证水位', value: `${lv.warn} m / ${lv.ensure} m` },
              { label: '当前风险判定', value: `${lv.risk}（${lv.ruleText || '实时监测'}）` },
              { label: '保护面积 / 人口', value: `${lv.protectedArea} km² / ${lv.protectedPop} 万人` },
              { label: '管理单位', value: lv.manageUnit },
            ],
            tableCols: [
              { title: '时刻', dataIndex: 'time', width: 125 },
              { title: '代表水位(m)', dataIndex: 'level', width: 100 },
              { title: '最小超高(m)', dataIndex: 'free', width: 95 },
            ],
            tableRows: series.map((pt) => ({ ...pt, free: Number((lv.minCrest - pt.level).toFixed(2)) })),
          }
        }

        if (['warehouse', 'shelter', 'flood', 'keyobj'].includes(kind)) {
          const pool = kind === 'warehouse'
            ? d.warehouses
            : (kind === 'shelter' ? d.shelters : (kind === 'flood' ? (d.floods || []) : d.keyobjs))
          const item = pool.find((x) => x.key === key)
          if (!item) return null
          const coordText = (item.lng && item.lat) ? `${item.lng}, ${item.lat}` : (Array.isArray(item.coord) ? `${item.coord[1]}, ${item.coord[0]}` : '—')

          if (kind === 'warehouse') {
            return {
              kind,
              obj: item,
              title: item.name,
              typeLabel: '物资仓库',
              statusTag: item.basin ? { text: item.basin, color: 'arcoblue' } : null,
              subtitle: `所在城市 ${item.city || '余姚市'} ｜ 行政区划 ${item.town || '—'} ｜ 所在河区 ${item.basin || '—'}`,
              mnLinks: [],
              kpis: [
                { label: '所在城市', value: item.city || '余姚市', sub: '应急对象台账' },
                { label: '行政区划', value: item.town || '—', sub: '乡镇 / 街道' },
                { label: '所在河区', value: item.basin || '—', sub: '流域防汛片区' },
                { label: '仓库类型', value: item.warehouseType || '未分类', sub: '基础属性' },
              ],
              archiveItems: [
                { label: '物资仓库名称', value: item.name },
                { label: '行政区划 / 河区', value: `${item.city || '余姚市'} · ${item.town || '—'}（${item.basin || '—'}）` },
                { label: '经纬度坐标', value: coordText },
                { label: '数据来源', value: '应急对象台账 · 物资仓库' },
              ],
            }
          }

          if (kind === 'shelter') {
            return {
              kind,
              obj: item,
              title: item.name,
              typeLabel: '避灾点',
              statusTag: item.basin ? { text: item.basin, color: 'green' } : null,
              subtitle: `行政区划 ${item.town || '—'} ｜ 所在河区 ${item.basin || '—'}`,
              mnLinks: [],
              kpis: [
                { label: '行政区划', value: item.town || '—', sub: '乡镇 / 街道' },
                { label: '所在河区', value: item.basin || '—', sub: '流域片区' },
                { label: '管理人员', value: item.manager || '未登记', sub: '台账联系人' },
                { label: '联系电话', value: item.phone || '未登记', sub: '应急联络' },
              ],
              archiveItems: [
                { label: '避灾点名称', value: item.name },
                { label: '行政区划 / 河区', value: `${item.town || '—'} · ${item.basin || '—'}` },
                { label: '管理人员 / 电话', value: item.manager ? `${item.manager}${item.phone ? '（' + item.phone + '）' : ''}` : '台账暂未登记' },
                { label: '经纬度坐标', value: coordText },
                { label: '数据来源', value: '应急对象台账 · 避灾点' },
              ],
            }
          }

          if (kind === 'flood' || item.rawType === 'flood') {
            const lvColor = item.riskLevel === '高' ? 'red' : (item.riskLevel === '中' ? 'orange' : 'arcoblue')
            return {
              kind,
              obj: item,
              title: `${item.name}${item.code ? '（' + item.code + '）' : ''}`,
              typeLabel: `易涝点 · ${item.floodKind || '积水点'}`,
              statusTag: { text: `${item.riskLevel}风险`, color: lvColor },
              subtitle: `行政区划 ${item.town || '—'} ｜ 所在河区 ${item.basin || '—'}`,
              mnLinks: [],
              kpis: [
                { label: '易涝类型', value: item.floodKind || '—', sub: item.code || '易涝点' },
                { label: '风险等级', value: `${item.riskLevel}风险`, sub: '台账评定等级' },
                { label: '行政区划 / 河区', value: item.town || '—', sub: item.basin || '—' },
                { label: '责任人 / 电话', value: item.manager || '未登记', sub: item.phone || '—' },
              ],
              archiveItems: [
                { label: '编码 / 名称', value: `${item.code || '—'} · ${item.name}` },
                { label: '易涝类型 / 风险等级', value: `${item.floodKind || '—'} · ${item.riskLevel}风险` },
                { label: '行政区划 / 河区', value: `${item.town || '—'} · ${item.basin || '—'}` },
                { label: '责任人 / 联系电话', value: item.manager ? `${item.manager}${item.phone ? '（' + item.phone + '）' : ''}` : '未登记' },
                { label: '经纬度坐标', value: coordText },
                { label: '数据来源', value: '应急对象台账 · 易涝点' },
              ],
            }
          }

          // 水厂 / 学校 / 医院 / 政府机构 / 敬老院 / 电力设施 / 危化企业（严格按台账真实字段展示：编码、行政区划、地面高程、经纬度）
          const hasElev = item.elevation != null
          return {
            kind,
            obj: item,
            title: item.name,
            typeLabel: item.subType || '重点防汛对象',
            statusTag: hasElev ? { text: `地面高程 ${item.elevation.toFixed(2)}m`, color: item.elevation <= 2.2 ? 'orange' : 'arcoblue' } : null,
            subtitle: `编码 ${item.code || '—'} ｜ 行政区划 ${item.town || '—'}`,
            mnLinks: [],
            kpis: [
              { label: '对象类别', value: item.subType || '重点防汛对象', sub: '重点防汛保护对象' },
              { label: '对象编码', value: item.code || '—', sub: '台账编码' },
              { label: '行政区划', value: item.town || '—', sub: item.regionCode ? `区划码 ${item.regionCode}` : '余姚市' },
              { label: '地面高程', value: hasElev ? `${item.elevation.toFixed(2)} m` : '—', sub: hasElev && item.elevation <= 2.2 ? '地势偏低，需重点关注' : '台账实测高程' },
            ],
            archiveItems: [
              { label: '对象名称', value: item.name },
              { label: '行政区划', value: `${item.town || '—'}${item.regionCode ? '（' + item.regionCode + '）' : ''}` },
              { label: '地面高程', value: hasElev ? `${item.elevation.toFixed(2)} m` : '—' },
              { label: '经纬度坐标', value: coordText },
              { label: '数据来源', value: `应急对象台账 · ${item.subType || '重点防汛对象'}` },
            ],
          }
        }
        if (kind === 'typhoon') {
          const tracks = d.typhoonTracks || []
          const tp = tracks.find((t) => t.key === key || t.id === key) || tracks[0]
          if (!tp) return null
          return {
            kind,
            obj: tp,
            title: `${tp.name}（台风编号 ${tp.code}）`,
            typeLabel: '台风路径',
            statusTag: { text: tp.level, color: 'red' },
            subtitle: `当前中心 ${tp.currentCoord[0].toFixed(2)}°N, ${tp.currentCoord[1].toFixed(2)}°E ｜ ${tp.moveDir} ${tp.moveSpeed} km/h`,
            mnLinks: [],
            kpis: [
              { label: '当前强度', value: tp.level, sub: `中心风速 ${tp.windSpeed} m/s` },
              { label: '中心气压', value: `${tp.pressure} hPa`, sub: '中央气象台实况' },
              { label: '移动方向 / 速度', value: `${tp.moveDir}`, sub: `${tp.moveSpeed} km/h` },
              { label: '风圈半径（7/10/12级）', value: `${tp.r7Km} / ${tp.r10Km} km`, sub: `12级风圈 ${tp.r12Km} km` },
            ],
            tabs: [
              { key: 'info', label: '路径预报明细' },
            ],
            archiveItems: [
              { label: '台风名称 / 编号', value: `${tp.name}（${tp.code}）` },
              { label: '强度等级', value: tp.level },
              { label: '中心经纬度', value: `${tp.currentCoord[0].toFixed(2)}°N, ${tp.currentCoord[1].toFixed(2)}°E` },
              { label: '风圈半径', value: `7级 ${tp.r7Km}km · 10级 ${tp.r10Km}km · 12级 ${tp.r12Km}km` },
            ],
            trackRows: (tp.points || []).map((pt) => ({
              phase: pt.phase,
              time: pt.time,
              level: pt.level,
              pressure: `${pt.pressure} hPa`,
              windSpeed: `${pt.windSpeed} m/s`,
              coordText: `${pt.coord[0].toFixed(2)}°N, ${pt.coord[1].toFixed(2)}°E`,
            })),
          }
        }
        return null
      },
    },
    mounted() {
      this.$nextTick(() => {
        setTimeout(() => this.initMap(), 90)
      })
      this._liveTimer = window.setInterval(() => {
        this.refreshDataset(false)
      }, 60000)
    },
    beforeUnmount() {
      if (this._liveTimer) clearInterval(this._liveTimer)
      this.destroyMap()
    },
    watch: {
      layers: {
        deep: true,
        handler() {
          this.renderOverlays()
        },
      },
      infoPanelMode() {
        this.renderOverlays()
      },
      contourWindow() {
        this.renderOverlays()
      },
      'drawerSubTab.works'(val) {
        if (val === 'gate' && !this.layers.gate) {
          this.layers.gate = true
        }
        if (val === 'pump' && !this.layers.allPumps) {
          this.layers.allPumps = true
        }
      },
      'drawerSubTab.river'(val) {
        if (val === 'section' && !this.layers.section) this.layers.section = true
        if (val === 'flow' && !this.layers.flow) this.layers.flow = true
        if (val === 'levee' && !this.layers.levee) this.layers.levee = true
      },
    },
    methods: {
      layerIconSvg(key) {
        return M.layerIconSvg ? M.layerIconSvg(key) : ''
      },
      videoSceneSvg(title, sceneTag, online, isDrone) {
        return SD && typeof SD.buildVideoSceneSvg === 'function'
          ? SD.buildVideoSceneSvg(title, sceneTag, online, isDrone)
          : ''
      },
      refreshDataset(notify) {
        if (!SD) return
        this.dataset = SD.buildDataset(Date.now())
        this.renderOverlays()
        if (notify) ArcoVue.Message.success(`已同步最新实测水雨工情（${this.dataset.updatedAt}）`)
      },
      openProfileStation(item) {
        if (!item) return
        if (item.targetKind === 'river' && item.targetKey) {
          this.focusAndOpen('river', item.targetKey, true)
          return
        }
        if (item.stationCode) {
          this.focusAndOpenStationCode(item.stationCode)
          return
        }
        if (item.targetKind && item.targetKey) {
          this.focusAndOpen(item.targetKind, item.targetKey, true)
        }
      },
      onProfileElementClick(datum) {
        if (!datum) return
        if (datum.targetKey || datum.stationCode) {
          this.openProfileStation(datum)
          return
        }
        const pts = (this.liveProfileSpec && Array.isArray(this.liveProfileSpec.children) && this.liveProfileSpec.children[this.liveProfileSpec.children.length - 1])
          ? (this.liveProfileSpec.children[this.liveProfileSpec.children.length - 1].data || [])
          : []
        const hit = pts.find((p) => p.label === datum.label)
        if (hit) this.openProfileStation(hit)
      },
      onProfilePlotClick(pos) {
        if (!pos || !this.liveProfileSpec || !Array.isArray(this.liveProfileSpec.children)) return
        if (pos.offsetY < 28) return
        const ptLayer = this.liveProfileSpec.children[this.liveProfileSpec.children.length - 1]
        const pts = (ptLayer && Array.isArray(ptLayer.data)) ? ptLayer.data : []
        if (!pts.length) return
        const padL = Number(this.liveProfileSpec.paddingLeft || 44)
        const padR = Number(this.liveProfileSpec.paddingRight || 20)
        const span = Math.max(1, pos.width - padL - padR)
        const clamped = Math.max(0, Math.min(span, pos.offsetX - padL))
        const idx = pts.length === 1 ? 0 : Math.round((clamped / span) * (pts.length - 1))
        const hit = pts[Math.max(0, Math.min(pts.length - 1, idx))]
        if (hit) this.openProfileStation(hit)
      },
      goCreateForecast() {
        location.href = './forecast2-quick.html?scope=coupled'
      },
      openArchiveDetail() {
        if (this.popupMeta && this.popupMeta.archiveUrl) {
          window.open(this.popupMeta.archiveUrl, '_blank')
        }
      },
      openStationArchive() {
        if (this.popupMeta && this.popupMeta.stationArchiveUrl) {
          window.open(this.popupMeta.stationArchiveUrl, '_blank')
        }
      },
      focusAndOpenStationCode(code) {
        const target = String(code || '').trim()
        if (!target) return
        const d = this.dataset
        const rv = (d.rivers || []).find((x) => String(x.code) === target)
        if (rv) return this.focusAndOpen('river', rv.key, true)
        const fl = (d.flows || []).find((x) => String(x.code) === target)
        if (fl) return this.focusAndOpen('flow', fl.key, true)
        const td = (d.tides || []).find((x) => String(x.code) === target)
        if (td) return this.focusAndOpen('tide', td.key, true)
        const rn = (d.allRains || []).find((x) => String(x.code) === target)
        if (rn) return this.focusAndOpen('rain', rn.key, true)
        const rec = d.stationByCode && d.stationByCode[target]
        if (rec) {
          const coord = (Number(rec.lat) && Number(rec.lng)) ? [Number(rec.lat), Number(rec.lng)] : true
          return this.openPopup('station', target, coord)
        }
        ArcoVue.Message.warning(`未找到编码为 ${target} 的测站`)
      },
      exportPopupCsv() {
        const m = this.popupMeta
        if (!m || !m.tableCols || !m.tableRows) return
        downloadCsv(`${m.title}-实测过程.csv`, m.tableCols, m.tableRows)
        ArcoVue.Message.success('已导出当前实测过程数据')
      },
      drawerOffsetPx() {
        if (!this.drawerOpen || !this.map) return 0
        const w = this.map.getSize().x || 0
        return w > 640 ? 212 : 0
      },
      getFitBoundsOpts() {
        if (!this.map || this.map.getSize().x <= 640) {
          return { padding: [18, 18] }
        }
        const w = this.map.getSize().x
        const leftPad = this.layersOpen && w > 960 ? 296 : 24
        const rightPad = this.drawerOpen ? 436 : 24
        return { paddingTopLeft: [leftPad, 16], paddingBottomRight: [rightPad, 16] }
      },
      flyToVisualCenter(coord, targetZoom) {
        if (!this.map || !coord || coord.length < 2) return
        const z = targetZoom != null ? targetZoom : this.map.getZoom()
        const dx = this.drawerOffsetPx()
        if (!dx) {
          this.map.flyTo(coord, z, { duration: 0.45 })
          return
        }
        const projected = this.map.project(coord, z).add([dx, 0])
        this.map.flyTo(this.map.unproject(projected, z), z, { duration: 0.45 })
      },
      toggleDrawer() {
        this.drawerOpen = !this.drawerOpen
        this.$nextTick(() => {
          if (!this.map) return
          this.map.invalidateSize({ animate: false })
          const w = this.map.getSize().x || 0
          if (w > 640) {
            this.map.panBy([this.drawerOpen ? 212 : -212, 0], { animate: true, duration: 0.28 })
          }
        })
      },
      toggleGroup(gKey) {
        this.collapsedGroups[gKey] = !this.collapsedGroups[gKey]
      },
      toggleGroupAll(g) {
        const allOn = g.items.every((it) => Boolean(this.layers[it.key]))
        g.items.forEach((it) => { this.layers[it.key] = !allOn })
      },
      toggleAllLayers() {
        const next = !this.allLayersSelected
        this.allLayerKeys.forEach((k) => { this.layers[k] = next })
      },
      onLayerCheck(key) {
        if (this.layers[key] && !this.legendOpen) {
          this.legendOpen = true
          this.mapPanel = ''
        }
      },
      toggleMapPanel(kind) {
        this.mapPanel = this.mapPanel === kind ? '' : kind
        if (this.mapPanel) {
          this.layersOpen = false
          this.legendOpen = false
        }
      },
      toggleLayersDock() {
        this.layersOpen = !this.layersOpen
        if (this.layersOpen) this.mapPanel = ''
      },
      toggleLegendDock() {
        this.legendOpen = !this.legendOpen
        if (this.legendOpen) this.mapPanel = ''
      },
      setBasemap(mode) {
        this.basemap = mode
        if (!this.map || !window.L) return
        if (this.tileLayer) this.map.removeLayer(this.tileLayer)
        const cfg = BASEMAPS[mode] || BASEMAPS.basic
        this.tileLayer = window.L.tileLayer(cfg.url, { subdomains: cfg.subdomains, maxZoom: 18, attribution: cfg.attribution }).addTo(this.map)
        this.tileLayer.bringToBack()
      },
      resetMapView() {
        if (!this.map) return
        if (this.yuyaoBounds) {
          this.map.fitBounds(this.yuyaoBounds, Object.assign({}, this.getFitBoundsOpts(), { animate: false }))
          this.homeZoom = this.map.getZoom()
        } else {
          this.map.setView(MAP_HOME.center, MAP_HOME.zoom)
          this.homeZoom = this.map.getZoom()
        }
      },
      startMeasure(mode) {
        if (!this.map || !window.L) return
        this.clearMeasure()
        this.measureMode = mode
        this.measureHint = mode === 'line' ? '请在地图上点击两点及以上进行测距（双击结束）' : '请在地图上点击三点及以上围成区域测面（双击结束）'
        this.measurePts = []
        this.measureLayer = window.L.layerGroup().addTo(this.map)
        this._onMeasureClick = (e) => {
          this.measurePts.push(e.latlng)
          window.L.circleMarker(e.latlng, { radius: 4, color: '#165DFF', fillColor: '#fff', fillOpacity: 1 }).addTo(this.measureLayer)
          if (this.measurePts.length >= 2) {
            if (this.measureShape) this.measureLayer.removeLayer(this.measureShape)
            if (mode === 'line') {
              this.measureShape = window.L.polyline(this.measurePts, { color: '#165DFF', weight: 2.5 }).addTo(this.measureLayer)
              let dist = 0
              for (let i = 1; i < this.measurePts.length; i += 1) dist += this.measurePts[i - 1].distanceTo(this.measurePts[i])
              this.measureHint = `测距总长：${(dist / 1000).toFixed(2)} km`
            } else if (this.measurePts.length >= 3) {
              this.measureShape = window.L.polygon(this.measurePts, { color: '#165DFF', fillOpacity: 0.16 }).addTo(this.measureLayer)
              let area = 0
              const pts = this.measurePts
              for (let i = 0; i < pts.length; i += 1) {
                const p1 = pts[i], p2 = pts[(i + 1) % pts.length]
                area += (p1.lng * p2.lat - p2.lng * p1.lat) * 111000 * 96000 * 0.5
              }
              this.measureHint = `测算面积：${(Math.abs(area) / 1e6).toFixed(2)} km²`
            }
          }
        }
        this._onMeasureDbl = () => {
          if (this._onMeasureClick) this.map.off('click', this._onMeasureClick)
          if (this._onMeasureDbl) this.map.off('dblclick', this._onMeasureDbl)
          this.measureMode = ''
        }
        this.map.on('click', this._onMeasureClick)
        this.map.on('dblclick', this._onMeasureDbl)
      },
      clearMeasure() {
        if (this.map && this._onMeasureClick) this.map.off('click', this._onMeasureClick)
        if (this.map && this._onMeasureDbl) this.map.off('dblclick', this._onMeasureDbl)
        if (this.measureLayer && this.map) this.map.removeLayer(this.measureLayer)
        this.measureLayer = null
        this.measureShape = null
        this.measurePts = []
        this.measureMode = ''
        this.measureHint = ''
      },
      focusAndOpen(kind, key, flyToCoord) {
        if (kind === 'pump') {
          if (!this.layers.allPumps) this.layers.allPumps = true
        } else if (kind && Object.prototype.hasOwnProperty.call(this.layers, kind) && !this.layers[kind]) {
          this.layers[kind] = true
        }
        this.openPopup(kind, key, flyToCoord)
      },
      openMediaWall(tab, cameraId) {
        if (!this.$refs.mediaViewer) return
        this.$refs.mediaViewer.open({
          tab: tab || 'cam',
          cameraId: cameraId || '',
          layout: cameraId ? 1 : 4,
        })
      },
      onMediaLocate(kind, item) {
        if (!this.map || !item) return
        const lat = item.latitude != null ? Number(item.latitude) : (Array.isArray(item.coord) ? Number(item.coord[0]) : null)
        const lng = item.longitude != null ? Number(item.longitude) : (Array.isArray(item.coord) ? Number(item.coord[1]) : null)
        if (Number.isFinite(lat) && Number.isFinite(lng)) {
          this.flyToVisualCenter([lat, lng], Math.max(this.map.getZoom(), 12))
        }
      },
      onMediaUpdated() {
        if (!SD || typeof SD.buildDataset !== 'function') return
        const fresh = SD.buildDataset(this.dataset.nowTs || Date.now())
        if (fresh) {
          this.dataset.videos = fresh.videos || []
          this.dataset.drones = fresh.drones || []
          this.dataset.docks = fresh.docks || []
          if (fresh.analytics && fresh.analytics.media && this.dataset.analytics) {
            this.dataset.analytics.media = fresh.analytics.media
          }
        }
      },
      openPopup(kind, key, coordOrFly) {
        if (kind === 'video' || kind === 'drone' || kind === 'dock') {
          this.popup = null
          if (coordOrFly && this.map) {
            const target = Array.isArray(coordOrFly) ? coordOrFly : null
            if (target) this.flyToVisualCenter(target, Math.max(this.map.getZoom(), 12))
          }
          if (this.$refs.mediaViewer) {
            this.$refs.mediaViewer.open({
              tab: kind === 'video' ? 'cam' : kind,
              cameraId: kind === 'video' ? key : '',
              droneId: kind === 'drone' ? key : '',
              dockId: kind === 'dock' ? key : '',
              layout: 1,
            })
          }
          this.renderOverlays()
          return
        }
        this.popupTab = 'process'
        this.popupPointFilter = 'all'
        this.popupView = 'chart'
        this.resCamIdx = 0
        this.popup = { kind, key }
        this.renderOverlays()
        if (coordOrFly && this.map) {
          let target = Array.isArray(coordOrFly) ? coordOrFly : null
          if (!target && this.popupMeta && this.popupMeta.obj && this.popupMeta.obj.coord) {
            target = this.popupMeta.obj.coord
          }
          if (target) this.flyToVisualCenter(target, Math.max(this.map.getZoom(), 12))
        }
      },
      locateCurPopup() {
        const det = this.popupMeta
        const c = (det && det.obj && det.obj.coord) || (det && det.cur && det.cur.coord)
        if (c && this.map) this.flyToVisualCenter(c, 13)
      },
      closePopup() {
        this.popup = null
        this.renderOverlays()
      },
      initMap() {
        if (!window.L || !this.$refs.mapCanvas || this.map) return
        const L = window.L
        const map = L.map(this.$refs.mapCanvas, {
          center: MAP_HOME.center,
          zoom: MAP_HOME.zoom,
          zoomSnap: 0.5,
          zoomDelta: 0.5,
          minZoom: 6,
          maxZoom: 16,
          zoomControl: false,
          attributionControl: true,
        })
        L.control.zoom({ position: 'bottomright' }).addTo(map)
        this.map = map
        this.setBasemap(this.basemap)
        this.weatherRenderer = L.svg({ padding: 0.35 })
        this.weatherRenderer.addTo(map)

        const cityGeo = window.PlainMapBoundaries && window.PlainMapBoundaries.city
        const rings = M.extractYuyaoRings ? M.extractYuyaoRings(cityGeo) : []
        if (rings.length) {
          if (M.setYuyaoRings) M.setYuyaoRings(rings)
          const outer = [[28.5, 119.5], [28.5, 123.0], [31.5, 123.0], [31.5, 119.5]]
          L.polygon([outer, ...rings], { stroke: false, fillColor: '#e2e8f0', fillOpacity: 0.48, interactive: false }).addTo(map)
          rings.forEach((r) => {
            L.polyline(r, { color: '#165DFF', weight: 2.2, opacity: 0.88, interactive: false }).addTo(map)
          })
          this.yuyaoClipPoly = L.polygon(rings, { renderer: this.weatherRenderer, stroke: false, fillOpacity: 0, interactive: false }).addTo(map)
          this.yuyaoBounds = this.yuyaoClipPoly.getBounds()
          map.fitBounds(this.yuyaoBounds, Object.assign({}, this.getFitBoundsOpts(), { animate: false }))
          this.homeZoom = map.getZoom()
        }

        this.weatherGroup = L.layerGroup().addTo(map)
        this.typhoonGroup = L.layerGroup().addTo(map)
        this.zoneGroup = L.layerGroup().addTo(map)
        this.riverGroup = L.layerGroup().addTo(map)
        this.markerGroup = L.layerGroup().addTo(map)

        this.currentZoom = map.getZoom()
        map.on('zoomend', () => {
          if (this._moveRenderTimer) {
            clearTimeout(this._moveRenderTimer)
            this._moveRenderTimer = null
          }
          this.currentZoom = map.getZoom()
          if (M.syncYuyaoRainClip && this.weatherRenderer && this.yuyaoClipPoly) {
            M.syncYuyaoRainClip(this.weatherRenderer, this.yuyaoClipPoly, 'f2-sit-rain-clip')
          }
          this.renderOverlays()
        })
        map.on('viewreset moveend', () => {
          if (M.syncYuyaoRainClip && this.weatherRenderer && this.yuyaoClipPoly) {
            M.syncYuyaoRainClip(this.weatherRenderer, this.yuyaoClipPoly, 'f2-sit-rain-clip')
          }
          if (!this.hasActiveClusters && (this.infoPanelMode === 'all' || this.map.getZoom() >= 13)) {
            if (this._moveRenderTimer) clearTimeout(this._moveRenderTimer)
            this._moveRenderTimer = setTimeout(() => {
              this._moveRenderTimer = null
              this.renderOverlays()
            }, 60)
          }
        })
        this.renderOverlays()
      },
      destroyMap() {
        this.clearMeasure()
        if (this.map) {
          try { this.map.remove() } catch (_) { /* ignore */ }
          this.map = null
        }
      },
      renderOverlays() {
        if (!this.map || !window.L) return
        const L = window.L
        const d = this.dataset
        const l = this.layers
        const activeKey = this.popup ? `${this.popup.kind}:${this.popup.key}` : ''

        this.weatherGroup.clearLayers()
        if (this.typhoonGroup) this.typhoonGroup.clearLayers()
        this.zoneGroup.clearLayers()
        this.riverGroup.clearLayers()
        this.markerGroup.clearLayers()

        // 1. 气象实况图层（裁剪在余姚边界内）
        if (l.contour && M.buildContourBands) {
          const ratio = this.contourWindow === '1h' ? 0.35 : (this.contourWindow === '3h' ? 0.65 : 1.05)
          const bands = M.buildContourBands(ratio)
          bands.forEach((b) => {
            L.polygon(b.ring, {
              renderer: this.weatherRenderer,
              stroke: false,
              fillColor: b.color,
              fillOpacity: 0.42,
              interactive: false,
            }).addTo(this.weatherGroup)
          })
        }
        if (l.radar) {
          const blobs = [
            { center: [29.93, 121.11], rad: [0.09, 0.12], color: '#00D166' },
            { center: [29.90, 121.13], rad: [0.055, 0.08], color: '#F7BA1E' },
            { center: [29.89, 121.12], rad: [0.032, 0.048], color: '#F53F3F' },
            { center: [30.06, 121.22], rad: [0.06, 0.085], color: '#00D166' },
          ]
          blobs.forEach((b) => {
            const pts = Array.from({ length: 24 }, (_, idx) => {
              const a = (idx / 24) * Math.PI * 2
              return [b.center[0] + Math.sin(a) * b.rad[0], b.center[1] + Math.cos(a) * b.rad[1]]
            })
            L.polygon(pts, { renderer: this.weatherRenderer, stroke: false, fillColor: b.color, fillOpacity: 0.34, interactive: false }).addTo(this.weatherGroup)
          })
        }
        if (l.cloud) {
          const clouds = [{ c: [30.12, 121.05], r: [0.11, 0.16] }, { c: [29.92, 121.24], r: [0.13, 0.18] }]
          clouds.forEach((cl) => {
            const pts = Array.from({ length: 24 }, (_, idx) => {
              const a = (idx / 24) * Math.PI * 2
              return [cl.c[0] + Math.sin(a) * cl.r[0], cl.c[1] + Math.cos(a) * cl.r[1]]
            })
            L.polygon(pts, { renderer: this.weatherRenderer, stroke: true, color: '#ffffff', weight: 1, opacity: 0.45, fillColor: '#ffffff', fillOpacity: 0.36, interactive: false }).addTo(this.weatherGroup)
          })
        }
        if (M.syncYuyaoRainClip && this.weatherRenderer && this.yuyaoClipPoly) {
          M.syncYuyaoRainClip(this.weatherRenderer, this.yuyaoClipPoly, 'f2-sit-rain-clip')
        }

        // 1b. 台风路径图层（不裁剪，完整显示海上至陆上路径、风圈及预报路径）
        if (l.typhoonPath && this.typhoonGroup && Array.isArray(d.typhoonTracks)) {
          d.typhoonTracks.forEach((tp) => {
            const pts = tp.points || []
            const obsPts = pts.filter((p) => p.observed)
            const curPt = pts.find((p) => p.isCurrent) || obsPts[obsPts.length - 1]
            const fcPts = (curPt ? [curPt] : []).concat(pts.filter((p) => !p.observed))

            // 7级 / 10级 / 12级风圈（围绕当前台风中心）
            if (curPt && curPt.coord) {
              const rings = [
                { r: (tp.r7Km || 220) * 1000, color: '#165DFF', dash: '6,5', fill: 0.04, label: '7级风圈' },
                { r: (tp.r10Km || 65) * 1000, color: '#FF7D00', dash: '5,4', fill: 0.07, label: '10级风圈' },
                { r: (tp.r12Km || 24) * 1000, color: '#F53F3F', dash: '4,3', fill: 0.11, label: '12级核心圈' },
              ]
              rings.forEach((rg) => {
                L.circle(curPt.coord, {
                  radius: rg.r,
                  color: rg.color,
                  weight: 1.3,
                  dashArray: rg.dash,
                  fillColor: rg.color,
                  fillOpacity: rg.fill,
                  interactive: false,
                }).addTo(this.typhoonGroup)
              })
            }

            if (obsPts.length >= 2) {
              L.polyline(obsPts.map((p) => p.coord), {
                color: '#165DFF',
                weight: 3.2,
                opacity: 0.9,
                interactive: false,
              }).addTo(this.typhoonGroup)
            }
            if (fcPts.length >= 2) {
              L.polyline(fcPts.map((p) => p.coord), {
                color: '#FF7D00',
                weight: 2.8,
                dashArray: '7,6',
                opacity: 0.92,
                interactive: false,
              }).addTo(this.typhoonGroup)
            }

            pts.forEach((pt) => {
              if (pt.isCurrent) {
                const eyeHtml =
                  `<div style="position:relative;display:flex;align-items:center;gap:5px;transform:translate(-14px,-14px);">` +
                  `<svg width="28" height="28" viewBox="0 0 28 28" style="filter:drop-shadow(0 2px 6px rgba(245,63,63,0.45));flex:none;">` +
                  `<circle cx="14" cy="14" r="11" fill="rgba(245,63,63,0.18)" stroke="#F53F3F" stroke-width="2"/>` +
                  `<path d="M14 3.5a10.5 10.5 0 0 1 9.5 6.2M14 24.5a10.5 10.5 0 0 1-9.5-6.2" fill="none" stroke="#F53F3F" stroke-width="2.2" stroke-linecap="round"/>` +
                  `<circle cx="14" cy="14" r="3.4" fill="#F53F3F" stroke="#fff" stroke-width="1.4"/>` +
                  `</svg>` +
                  `<span style="background:rgba(245,63,63,0.92);color:#fff;font-size:11px;font-weight:600;padding:2px 7px;border-radius:4px;white-space:nowrap;box-shadow:0 2px 6px rgba(0,0,0,0.18);">${tp.name}(${tp.code}) · ${tp.level}</span>` +
                  `</div>`
                const eyeMarker = L.marker(pt.coord, {
                  icon: L.divIcon({ className: 'f2-typhoon-eye', html: eyeHtml, iconSize: [28, 28] }),
                  zIndexOffset: 900,
                }).addTo(this.typhoonGroup)
                eyeMarker.bindTooltip(`${tp.name}（${tp.code}）当前中心 · ${pt.pressure}hPa / ${pt.windSpeed}m/s · 点击查看路径详情`)
                eyeMarker.on('click', () => this.openPopup('typhoon', tp.key))
              } else {
                const cm = L.circleMarker(pt.coord, {
                  radius: pt.observed ? 4.5 : 4,
                  color: pt.color || '#165DFF',
                  weight: 2,
                  fillColor: pt.observed ? (pt.color || '#165DFF') : '#ffffff',
                  fillOpacity: 1,
                }).addTo(this.typhoonGroup)
                cm.bindTooltip(`${tp.name} · ${pt.phase}（${pt.time}）<br/>${pt.level} · ${pt.pressure} hPa · ${pt.windSpeed} m/s`)
                cm.on('click', () => this.openPopup('typhoon', tp.key))
              }
            })
          })
        }

        // 2. 工程区划面图层
        if (l.riverZone && Array.isArray(GEO.zones)) {
          GEO.zones.forEach((z) => {
            L.polygon(z.ring, { color: '#3b82f6', weight: 1.4, dashArray: '4,4', fillColor: '#165DFF', fillOpacity: 0.06, interactive: false }).addTo(this.zoneGroup)
          })
        }
        if (l.riverZoneArea && Array.isArray(M.RIVER_ZONE_POLYGONS)) {
          M.RIVER_ZONE_POLYGONS.forEach((z) => {
            L.polygon(z.ring, { renderer: this.weatherRenderer, color: z.color, weight: 1.5, dashArray: '4,3', fillColor: z.color, fillOpacity: 0.08, interactive: false }).addTo(this.zoneGroup)
            L.marker(z.center, { icon: L.divIcon({ className: 'f2-zone-name-tag', html: `<span style="color:${z.color};">${z.name}</span>`, iconSize: [72, 20] }), interactive: false }).addTo(this.zoneGroup)
          })
        }
        if (l.township) {
          const towns = (window.SpatialArchive && window.SpatialArchive.data && window.SpatialArchive.data.townships) || []
          towns.forEach((tw) => {
            if (tw.lat && tw.lng) {
              L.marker([tw.lat, tw.lng], {
                icon: L.divIcon({ className: 'f2-zone-name-tag', html: `<span>${tw.name}</span>`, iconSize: [64, 18] }),
                interactive: false,
              }).addTo(this.zoneGroup)
            }
          })
        }

        // 3. 水网 & 可点击堤防线段
        if (l.riverNet) {
          if (GEO.mainRiverLine && GEO.mainRiverLine.length) {
            L.polyline(GEO.mainRiverLine, { color: '#165DFF', weight: 3.4, opacity: 0.85, interactive: false }).addTo(this.riverGroup)
          }
          ;(GEO.tributaries || []).forEach((line) => {
            L.polyline(line, { color: '#38bdf8', weight: 2.2, opacity: 0.8, interactive: false }).addTo(this.riverGroup)
          })
        }
        if (l.levee) {
          d.levees.forEach((seg) => {
            if (seg.coords && seg.coords.length) {
              const isAct = activeKey === `levee:${seg.key}`
              const pl = L.polyline(seg.coords, {
                color: seg.color,
                weight: isAct ? 7 : 5,
                dashArray: isAct ? '' : '7,4',
                opacity: 0.92,
                interactive: true,
              }).addTo(this.riverGroup)
              pl.bindTooltip(`${seg.name} · ${seg.risk}（水位 ${seg.level.toFixed(2)}m / 超高 ${seg.freeboard}m）`, { sticky: true })
              pl.on('click', () => this.openPopup('levee', seg.key))
            }
          })
        }

        const zoom = this.map.getZoom()
        this.currentZoom = zoom
        const overviewMaxZoom = Math.min(11, Math.max(10, Number(this.homeZoom || MAP_HOME.zoom)))
        const panelMode = this.infoPanelMode || 'focus'
        const pinCandidates = []
        let clustersRendered = 0
        const queuePin = (kind, key, coord, opts) => {
          if (!coord || coord.length < 2) return
          const isAct = activeKey === `${kind}:${key}`
          const isBrief = Boolean(opts.isBrief)
          const alertLv = Number(opts.alertLv || 0)
          // 优先级：选中(100) > 红警(90) > 橙警(80) > 简报重点(70) > 离线(55) > 骨干(40) > 普通站(20)
          const priority = isAct
            ? 100
            : (alertLv >= 3 ? 90 : (alertLv === 2 ? 80 : (isBrief ? 70 : (alertLv === 1 ? 55 : (opts.isSecondary ? 20 : 40)))))
          const wantsBubble = isAct
            ? true
            : (panelMode === 'none'
              ? false
              : (panelMode === 'all'
                ? true
                : (isBrief || alertLv >= 2)))
          pinCandidates.push({ kind, key, coord, opts, isAct, isBrief, alertLv, priority, wantsBubble })
        }

        const renderClusteredOrDots = (kind, items, clusterCfg, buildOpts) => {
          const clusterPool = []
          items.forEach((item) => {
            if (!item || !item.coord || item.coord.length < 2) return
            const isAct = activeKey === `${kind}:${item.key}`
            const isBrief = isBriefKeyObj(kind, item)
            const alertLv = alertLevelOf(kind, item)
            // 方案简报重点站、告警/超限站、当前选中站永远独立置顶，不参与聚合
            if (isAct || isBrief || alertLv >= 2) {
              queuePin(kind, item.key, item.coord, { ...buildOpts(item), isBrief, alertLv, isSecondary: false })
              return
            }
            clusterPool.push({ item, alertLv })
          })
          if (!clusterPool.length) return

          // 1) 高层级（市域全景及更宏观 zoom <= overviewMaxZoom）：不显示聚合点，也不显示不重要点位，仅保留重点/告警站
          if (zoom <= overviewMaxZoom) {
            if (clusterPool.length <= 10 && kind !== 'river' && kind !== 'rain' && kind !== 'pump') {
              clusterPool.forEach(({ item, alertLv }) => {
                queuePin(kind, item.key, item.coord, { ...buildOpts(item), isBrief: false, alertLv, isSecondary: true })
              })
            }
            return
          }

          // 2) 限定聚合层级（overviewMaxZoom < zoom <= 12 且点位密集）：触发网格聚合，保持原图标用于单站
          if (zoom <= 12 && clusterPool.length > 12) {
            const cellSize = zoom <= 11 ? 68 : 56
            const buckets = new Map()
            clusterPool.forEach(({ item, alertLv }) => {
              const pt = this.map.latLngToContainerPoint(item.coord)
              const bx = Math.floor(pt.x / cellSize)
              const by = Math.floor(pt.y / cellSize)
              const bk = `${bx}:${by}`
              if (!buckets.has(bk)) buckets.set(bk, [])
              buckets.get(bk).push({ item, alertLv })
            })
            buckets.forEach((arr) => {
              if (arr.length === 1) {
                const { item, alertLv } = arr[0]
                const minZ = parseStationMinZoom(item, clusterCfg.singleMinZoom || 12)
                if (zoom >= minZ || alertLv >= 1) {
                  queuePin(kind, item.key, item.coord, { ...buildOpts(item), isBrief: false, alertLv, isSecondary: true })
                }
                return
              }
              clustersRendered += 1
              const lat = arr.reduce((s, x) => s + Number(x.item.coord[0]), 0) / arr.length
              const lng = arr.reduce((s, x) => s + Number(x.item.coord[1]), 0) / arr.length
              const count = arr.length
              const size = count >= 30 ? 34 : (count >= 10 ? 30 : 26)
              const html =
                `<div class="f2-sit-cluster" style="--cluster-color:${clusterCfg.color};width:${size}px;height:${size}px;" ` +
                `title="聚合 ${count} 处${clusterCfg.label}（点击放大展开）"><span>${count}</span></div>`
              const mk = L.marker([lat, lng], {
                icon: L.divIcon({ className: 'f2-leaflet-pin-wrap', html, iconSize: [size, size], iconAnchor: [size / 2, size / 2] }),
                zIndexOffset: 150,
              }).addTo(this.markerGroup)
              mk.on('click', () => {
                const nextZoom = Math.min(15, Math.max(13, zoom + 1))
                this.map.flyTo([lat, lng], nextZoom, { duration: 0.45 })
              })
            })
            return
          }

          // 3) 细节展开层级（zoom >= 13 或点位稀疏）：散开为原行业/监测图标
          clusterPool.forEach(({ item, alertLv }) => {
            const minZ = parseStationMinZoom(item, clusterCfg.unpackMinZoom || 13)
            if (zoom >= minZ || alertLv >= 1 || clusterPool.length <= 12) {
              queuePin(kind, item.key, item.coord, { ...buildOpts(item), isBrief: false, alertLv, isSecondary: !item.isKey })
            }
          })
        }

        // 4. 点位图层（核心防汛骨架 + 方案简报重点对齐 + 分级显隐 + 高密度聚合 + 气泡防压盖）
        if (l.reservoir) {
          d.reservoirs.forEach((r) => queuePin('reservoir', r.key, r.coord, {
            name: r.name,
            badge: r.online === false ? '离线' : r.status,
            color: r.color,
            offline: r.online === false,
            isBrief: isBriefKeyObj('reservoir', r),
            alertLv: alertLevelOf('reservoir', r),
            lines: r.online === false
              ? ['设备离线']
              : [
                `实测水位：<strong>${r.level.toFixed(2)}m</strong>`,
                `出库流量：<strong>${r.outflow}m³/s</strong>`,
              ],
          }))
        }
        if (l.river) {
          renderClusteredOrDots('river', d.rivers || [], {
            color: '#009A29',
            label: '正常水位站',
            singleMinZoom: 12,
            unpackMinZoom: 13,
          }, (r) => ({
            name: `${r.name}站`,
            badge: r.online === false ? '离线' : r.status,
            color: r.color,
            offline: r.online === false,
            lines: r.online === false
              ? ['设备离线']
              : [
                `实测水位：<strong>${r.level.toFixed(2)}m</strong>`,
                `警 ${r.warn}m / 保 ${r.ensure}m`,
              ],
          }))
        }
        if (l.section) {
          d.sections.forEach((s) => queuePin('section', s.key, s.coord, {
            name: s.name,
            badge: s.online === false ? '离线' : s.status,
            color: s.color,
            offline: s.online === false,
            isBrief: false,
            alertLv: alertLevelOf('section', s),
            lines: s.online === false
              ? ['设备离线']
              : [`断面水位：<strong>${s.level.toFixed(2)}m</strong>`, `最小超高 ${s.freeboard}m`],
          }))
        }
        if (l.flow) {
          d.flows.forEach((f) => queuePin('flow', f.key, f.coord, {
            name: f.name,
            badge: f.online === false ? '离线' : f.status,
            color: f.color,
            offline: f.online === false,
            isBrief: false,
            alertLv: alertLevelOf('flow', f),
            lines: f.online === false
              ? ['设备离线']
              : [`实测流量：<strong>${f.flow}m³/s</strong>`],
          }))
        }
        if (l.tide) {
          d.tides.forEach((t) => queuePin('tide', t.key, t.coord, {
            name: t.name,
            badge: t.online === false ? '离线' : (t.canDrain ? '可自排' : '顶托'),
            color: t.color,
            offline: t.online === false,
            isBrief: isBriefKeyObj('tide', t),
            alertLv: alertLevelOf('tide', t),
            lines: t.online === false
              ? ['设备离线']
              : [
                `实测潮位：<strong>${t.tideLevel.toFixed(2)}m</strong>`,
                `内河 ${t.innerLevel.toFixed(2)}m`,
              ],
          }))
        }
        if (l.rain) {
          renderClusteredOrDots('rain', d.rains || [], {
            color: '#165DFF',
            label: '常规雨量站',
            singleMinZoom: 12,
            unpackMinZoom: 13,
          }, (r) => ({
            name: r.name,
            badge: r.online === false ? '离线' : (r.status === '正常' ? '' : r.status),
            color: r.color,
            offline: r.online === false,
            lines: r.online === false
              ? ['设备离线']
              : [`近1h ${r.rain1h}mm · 24h ${r.rain24h}mm`],
          }))
        }
        if (l.gate) {
          d.gates.forEach((g) => queuePin('gate', g.key, g.coord, {
            name: g.name,
            badge: g.online === false ? '离线' : (g.isOpen ? '开闸' : '关闸'),
            color: g.color,
            offline: g.online === false,
            isBrief: isBriefKeyObj('gate', g),
            alertLv: g.online === false ? 1 : 0,
            lines: g.online === false
              ? ['设备离线']
              : [
                `闸上水位：<strong>${g.upLevel.toFixed(2)}m</strong>`,
                `过闸流量：<strong>${g.flow}m³/s</strong>`,
              ],
          }))
        }
        if (l.allPumps) {
          renderClusteredOrDots('pump', d.allPumps || [], {
            color: '#3491FA',
            label: '排涝泵站',
            singleMinZoom: 12,
            unpackMinZoom: 13,
          }, (p) => ({
            name: p.name,
            badge: p.online === false ? '离线' : (p.running ? '运行' : '停运'),
            color: p.color,
            offline: p.online === false,
            lines: p.online === false
              ? ['设备离线']
              : [
                `开机：<strong>${p.units}/${p.totalUnits}台</strong>`,
                `抽排流量：<strong>${p.flow}m³/s</strong>`,
              ],
          }))
        }
        if (l.video) {
          d.videos.forEach((v) => queuePin('video', v.key, v.coord, {
            name: v.name,
            badge: v.status,
            color: v.color,
            offline: !v.online,
            lines: [v.scene],
          }))
        }
        if (l.drone) {
          d.drones.forEach((dr) => queuePin('drone', dr.key, dr.coord, {
            name: dr.name,
            badge: dr.online === false ? '离线' : dr.status,
            color: dr.color,
            offline: dr.online === false,
            lines: dr.online === false ? ['设备离线', dr.route] : [dr.route],
          }))
        }
        if (l.warehouse) {
          renderClusteredOrDots('warehouse', d.warehouses || [], {
            color: '#165DFF',
            label: '物资仓库',
            singleMinZoom: 12,
            unpackMinZoom: 13,
          }, (w) => ({
            name: w.name,
            badge: w.basin || '',
            color: w.color,
            lines: [`行政区划：${w.town || '—'}`, `河区：${w.basin || '—'}`],
          }))
        }
        if (l.shelter) {
          renderClusteredOrDots('shelter', d.shelters || [], {
            color: '#00B42A',
            label: '避灾点',
            singleMinZoom: 12,
            unpackMinZoom: 13,
          }, (s) => ({
            name: s.name,
            badge: s.basin || '',
            color: s.color,
            lines: [`行政区划：${s.town || '—'}`, s.manager ? `管理人：${s.manager}` : `河区：${s.basin || '—'}`],
          }))
        }
        if (l.flood) {
          renderClusteredOrDots('flood', d.floods || [], {
            color: '#FF7D00',
            label: '易涝点',
            singleMinZoom: 12,
            unpackMinZoom: 13,
          }, (f) => ({
            name: f.name,
            badge: `${f.riskLevel}风险`,
            color: f.color,
            lines: [
              `类型：${f.floodKind || '易涝点'}`,
              `${f.town || '—'}${f.basin ? ' · ' + f.basin : ''}`,
            ],
          }))
        }
        if (l.keyobj) {
          renderClusteredOrDots('keyobj', d.keyobjs || [], {
            color: '#722ED1',
            label: '重点防汛对象',
            singleMinZoom: 12,
            unpackMinZoom: 13,
          }, (k) => ({
            name: k.name,
            badge: k.elevation != null ? `${k.elevation.toFixed(2)}m` : k.subType,
            color: k.color,
            lines: [
              `类别：${k.subType}`,
              `区划：${k.town || '—'}${k.elevation != null ? ' · 高程 ' + k.elevation.toFixed(2) + 'm' : ''}`,
            ],
          }))
        }

        // 5. 按业务优先级执行四方位屏幕像素防压盖避让并落图（聚合态下自动隐藏站点信息面板；始终保持原站型图标）
        const isClusteringActive = clustersRendered > 0
        this.hasActiveClusters = isClusteringActive
        pinCandidates.sort((a, b) => b.priority - a.priority)
        const mapSize = this.map.getSize()
        const mapW = mapSize.x || 1000
        const mapH = mapSize.y || 760
        const rightBound = (this.drawerOpen && mapW > 640) ? (mapW - 432) : (mapW - 8)
        const placedBubbles = []
        const overlapsRect = (a, b) => !(a.x2 < b.x1 || a.x1 > b.x2 || a.y2 < b.y1 || a.y1 > b.y2)
        const pinRects = pinCandidates.map((c) => {
          const p = this.map.latLngToContainerPoint(c.coord)
          return { cand: c, pt: p, box: { x1: p.x - 13, y1: p.y - 13, x2: p.x + 13, y2: p.y + 13 } }
        })
        const inViewport = (pt) => pt.x >= 4 && pt.x <= rightBound && pt.y >= 20 && pt.y <= mapH - 20
        const fitsInView = (r) => r.x1 >= 6 && r.x2 <= rightBound && r.y1 >= 40 && r.y2 <= mapH - 50

        pinRects.forEach(({ cand, pt }) => {
          let showPanel = false
          let bubblePos = 'top'
          const allowBubble = isClusteringActive ? cand.isAct : cand.wantsBubble
          if (allowBubble && (cand.isAct || inViewport(pt))) {
            const nameLen = String(cand.opts.name || '').length + String(cand.opts.badge || '').length * 0.85
            const estW = Math.min(182, Math.max(134, Math.round(nameLen * 11 + 44)))
            const halfW = estW / 2
            const boxH = (cand.opts.lines && cand.opts.lines.length > 1) ? 68 : 50
            const candidates = [
              { pos: 'top', rect: { x1: pt.x - halfW, y1: pt.y - 20 - boxH, x2: pt.x + halfW, y2: pt.y - 20 } },
              { pos: 'bottom', rect: { x1: pt.x - halfW, y1: pt.y + 20, x2: pt.x + halfW, y2: pt.y + 20 + boxH } },
              { pos: 'right', rect: { x1: pt.x + 22, y1: pt.y - boxH / 2, x2: pt.x + 22 + estW, y2: pt.y + boxH / 2 } },
              { pos: 'left', rect: { x1: pt.x - 22 - estW, y1: pt.y - boxH / 2, x2: pt.x - 22, y2: pt.y + boxH / 2 } },
            ]
            const noBubbleOverlap = (r) => !placedBubbles.some((b) => overlapsRect(r, b))
            const noPinOverlap = (r) => !pinRects.some((pr) => pr.cand !== cand && overlapsRect(r, pr.box))
            let chosen = candidates.find((c) => fitsInView(c.rect) && noBubbleOverlap(c.rect) && noPinOverlap(c.rect))
            if (!chosen) {
              chosen = candidates.find((c) => fitsInView(c.rect) && noBubbleOverlap(c.rect))
            }
            if (!chosen && cand.isAct) {
              chosen = candidates[0]
            }
            if (chosen) {
              showPanel = true
              bubblePos = chosen.pos
              placedBubbles.push(chosen.rect)
            }
          }
          const html = makeLiveMarkerHtml(cand.kind, {
            ...cand.opts,
            active: cand.isAct,
            showPanel,
            bubblePos,
          })
          const sz = 28
          const zOff = cand.isAct ? 900 : (cand.alertLv >= 3 ? 700 : (cand.alertLv === 2 ? 600 : (cand.isBrief ? 450 : (cand.opts.isSecondary ? 160 : 250))))
          const mk = L.marker(cand.coord, {
            icon: L.divIcon({ className: 'f2-leaflet-pin-wrap', html, iconSize: [sz, sz], iconAnchor: [sz / 2, sz / 2] }),
            zIndexOffset: zOff,
          }).addTo(this.markerGroup)
          mk.on('click', () => this.openPopup(cand.kind, cand.key))
        })
      },
    },
    template: `
      <div class="container f2-sit-page">
        <div class="f2-sit-shell" :class="{ 'is-drawer-open': drawerOpen }">
          <!-- 左侧：全域实时态势一张图 -->
          <div class="f2-sit-map-pane">
            <div ref="mapCanvas" class="f2-sit-map-canvas"></div>

            <!-- 顶部左侧实况监测状态条 -->
            <div class="f2-sit-top-bar">
              <div class="f2-sit-top-chip">
                <span class="f2-sit-live-dot"></span>
                <span>实时监测 · {{ dataset.updatedAt }}</span>
                <a-button size="mini" type="text" @click="refreshDataset(true)">
                  <template #icon><icon-refresh /></template>
                  刷新
                </a-button>
              </div>
            </div>

            <!-- 干支流实时沿程纵剖面浮窗 -->
            <div v-if="crossOpen" class="f2-corner-pop f2-diag-cross-pop f2-sit-cross-pop" role="region" aria-label="实时干支流沿程纵剖面">
              <div class="f2-nonblock-popup-head f2-corner-pop-head">
                <div class="f2-nonblock-popup-title">
                  <span>干支流实时纵剖面</span>
                  <a-radio-group v-model="crossBranch" type="button" size="mini">
                    <a-radio value="main">姚江干流</a-radio>
                    <a-radio value="hqj">侯青江</a-radio>
                    <a-radio value="xhh">西横河</a-radio>
                  </a-radio-group>
                </div>
                <a-button size="mini" type="text" @click="crossOpen = false">收起</a-button>
              </div>
              <div class="f2-corner-pop-body">
                <forecast2-g2-chart
                  v-if="liveProfileSpec"
                  :spec="liveProfileSpec"
                  :height="215"
                  :clickable="true"
                  aria-label="干支流实时沿程纵剖面图"
                  @element-click="onProfileElementClick"
                  @plot-click="onProfilePlotClick"
                />
              </div>
            </div>

            <!-- 底部嵌入式工具条（概览已移入右侧抽屉第一页） -->
            <div class="f2-map-toolbar" role="toolbar" aria-label="综合态势地图工具栏">
              <button type="button" :class="{ 'is-on': layersOpen }" @click="toggleLayersDock"><i class="pro-fa-icon fa-sharp fa-light fa-layer-group"></i><span>图层</span></button>
              <button type="button" :class="{ 'is-on': mapPanel === 'base' }" @click="toggleMapPanel('base')"><i class="pro-fa-icon fa-sharp fa-light fa-map"></i><span>底图</span></button>
              <button type="button" :class="{ 'is-on': mapPanel === 'tools' }" @click="toggleMapPanel('tools')"><i class="pro-fa-icon fa-sharp fa-light fa-ruler-combined"></i><span>工具</span></button>
              <button type="button" :class="{ 'is-on': crossOpen }" @click="crossOpen = !crossOpen"><i class="pro-fa-icon fa-sharp fa-light fa-chart-area"></i><span>纵剖面</span></button>
              <button type="button" @click="resetMapView"><i class="pro-fa-icon fa-sharp fa-light fa-arrows-rotate"></i><span>复位</span></button>
              <button type="button" :class="{ 'is-on': legendOpen }" @click="toggleLegendDock"><i class="pro-fa-icon fa-sharp fa-light fa-list"></i><span>图例</span></button>
            </div>

            <!-- 图层控制浮窗（4 大分组） -->
            <aside v-show="layersOpen" class="f2-map-dock f2-sit-layer-dock" aria-label="综合态势图层控制">
              <div class="f2-map-panel-head f2-map-panel-head--flex">
                <span>图层控制</span>
                <button type="button" class="f2-layer-all-btn" @click="toggleAllLayers">{{ allLayersSelected ? '清空' : '全选' }}</button>
              </div>
              <div class="f2-map-panel-body f2-sit-layer-body">
                <div v-for="grp in layerGroups" :key="grp.key" class="f2-sit-layer-grp">
                  <div class="f2-sit-layer-grp-head">
                    <span style="cursor:pointer;" @click="toggleGroup(grp.key)">
                      <i class="pro-fa-icon fa-sharp fa-light" :class="collapsedGroups[grp.key] ? 'fa-chevron-right' : 'fa-chevron-down'" style="margin-right:4px;font-size:10px;"></i>
                      {{ grp.label }}
                    </span>
                    <button type="button" class="f2-layer-all-btn" @click="toggleGroupAll(grp)">全选</button>
                  </div>
                  <div v-show="!collapsedGroups[grp.key]" class="f2-map-layer-grid">
                    <label v-for="item in grp.items" :key="item.key" class="f2-map-layer-chk">
                      <input type="checkbox" v-model="layers[item.key]" @change="onLayerCheck(item.key)" />
                      <span class="f2-layer-name">
                        <span v-if="item.icon" class="f2-layer-icon" :class="'is-' + item.icon" v-html="layerIconSvg(item.icon)"></span>
                        {{ item.label }}
                      </span>
                    </label>
                  </div>
                  <div v-if="grp.key === 'weather' && layers.contour && !collapsedGroups.weather" style="padding:4px 6px 6px;">
                    <a-radio-group v-model="contourWindow" type="button" size="mini">
                      <a-radio value="1h">近1h</a-radio>
                      <a-radio value="3h">近3h</a-radio>
                      <a-radio value="24h">近24h</a-radio>
                    </a-radio-group>
                  </div>
                </div>
                <div v-if="!hasActiveClusters" class="f2-sit-panel-mode">
                  <div class="f2-sit-panel-mode-head">
                    <span>站点信息面板</span>
                    <span class="f2-sub-meta">缩放 L{{ currentZoom }}</span>
                  </div>
                  <a-radio-group v-model="infoPanelMode" type="button" size="mini" style="width:100%;">
                    <a-radio value="focus" style="flex:1;text-align:center;">重点/异常</a-radio>
                    <a-radio value="all" style="flex:1;text-align:center;">全部</a-radio>
                    <a-radio value="none" style="flex:1;text-align:center;">隐藏</a-radio>
                  </a-radio-group>
                </div>
              </div>
            </aside>

            <!-- 底图面板 -->
            <aside v-if="mapPanel === 'base'" class="f2-map-panel f2-sit-map-panel" aria-label="底图切换">
              <div class="f2-map-panel-head">底图</div>
              <div class="f2-map-panel-body">
                <div class="f2-map-base-list">
                  <button type="button" :class="{ 'is-on': basemap === 'basic' }" @click="setBasemap('basic')">基础地图</button>
                  <button type="button" :class="{ 'is-on': basemap === 'satellite' }" @click="setBasemap('satellite')">卫星地图</button>
                </div>
              </div>
            </aside>

            <!-- 工具面板（全域搜索 + 测距/测面） -->
            <aside v-if="mapPanel === 'tools'" class="f2-map-panel f2-sit-map-panel" aria-label="工具">
              <div class="f2-map-panel-head">工具（全域定位与量算）</div>
              <div class="f2-map-panel-body">
                <a-input-search v-model="searchKw" size="mini" allow-clear placeholder="搜索水库 / 水位 / 断面 / 闸泵 / 堤防 / 应急" style="margin-bottom:6px;" />
                <div v-if="searchResults.length" class="f2-sit-search-list">
                  <div v-for="sr in searchResults" :key="sr.kind + sr.key" class="f2-sit-search-item" @click="focusAndOpen(sr.kind, sr.key, sr.coord)">
                    <span><a-tag size="mini">{{ sr.tag }}</a-tag> {{ sr.name }}</span>
                    <span class="f2-sub-meta">{{ sr.val }}</span>
                  </div>
                </div>
                <div class="f2-map-measure" style="margin-top:6px;">
                  <button type="button" :class="{ 'is-on': measureMode === 'line' }" @click="startMeasure('line')">测距</button>
                  <button type="button" :class="{ 'is-on': measureMode === 'area' }" @click="startMeasure('area')">测面</button>
                  <button type="button" @click="clearMeasure">清除</button>
                </div>
                <p v-if="measureHint" class="f2-map-measure-result">{{ measureHint }}</p>
              </div>
            </aside>

            <!-- 图例面板（与勾选图层实时联动） -->
            <aside v-if="legendOpen" class="f2-map-panel f2-map-legend-panel f2-sit-legend-panel" aria-label="图例">
              <div class="f2-map-panel-head f2-map-panel-head--flex">
                <span>图例与实时统计</span>
                <button type="button" class="f2-layer-all-btn" @click="legendOpen = false">收起</button>
              </div>
              <div class="f2-map-panel-body f2-map-legend-list">
                <template v-if="legendHasItems">
                  <div v-if="layers.reservoir" class="f2-legend-group">
                    <div class="f2-legend-row"><span class="f2-layer-name">全域水库</span></div>
                    <div class="f2-legend-row"><span class="f2-legend-dot" style="background:#F53F3F;"></span>超设计 ({{ legendCounts.res.overDesign }})</div>
                    <div class="f2-legend-row"><span class="f2-legend-dot" style="background:#F7BA1E;"></span>超汛限 ({{ legendCounts.res.overFlood }})</div>
                    <div class="f2-legend-row"><span class="f2-legend-dot" style="background:#009A29;"></span>正常 ({{ legendCounts.res.normal }})</div>
                    <div class="f2-legend-row"><span class="f2-legend-dot" style="background:#86909C;"></span>离线 ({{ legendCounts.res.offline }})</div>
                  </div>
                  <div v-if="layers.river" class="f2-legend-group">
                    <div class="f2-legend-row"><span class="f2-layer-name">水位站</span></div>
                    <div class="f2-legend-row"><span class="f2-legend-dot" style="background:#F53F3F;"></span>超保证 ({{ legendCounts.river.overEnsure }})</div>
                    <div class="f2-legend-row"><span class="f2-legend-dot" style="background:#F7BA1E;"></span>超警戒 ({{ legendCounts.river.overWarn }})</div>
                    <div class="f2-legend-row"><span class="f2-legend-dot" style="background:#009A29;"></span>正常 ({{ legendCounts.river.normal }})</div>
                    <div class="f2-legend-row"><span class="f2-legend-dot" style="background:#86909C;"></span>离线 ({{ legendCounts.river.offline }})</div>
                  </div>
                  <div v-if="layers.section" class="f2-legend-group">
                    <div class="f2-legend-row"><span class="f2-layer-name">断面</span></div>
                    <div class="f2-legend-row"><span class="f2-legend-dot" style="background:#F53F3F;"></span>超保证 ({{ legendCounts.section.overEnsure }})</div>
                    <div class="f2-legend-row"><span class="f2-legend-dot" style="background:#F7BA1E;"></span>超警戒 ({{ legendCounts.section.overWarn }})</div>
                    <div class="f2-legend-row"><span class="f2-legend-dot" style="background:#009A29;"></span>正常 ({{ legendCounts.section.normal }})</div>
                    <div class="f2-legend-row"><span class="f2-legend-dot" style="background:#86909C;"></span>离线 ({{ legendCounts.section.offline }})</div>
                  </div>
                  <div v-if="layers.flow" class="f2-legend-group">
                    <div class="f2-legend-row"><span class="f2-layer-name">流量站</span></div>
                    <div class="f2-legend-row"><span class="f2-legend-dot" style="background:#F53F3F;"></span>流量预警 ({{ legendCounts.flow.flowWarn }})</div>
                    <div class="f2-legend-row"><span class="f2-legend-dot" style="background:#009A29;"></span>正常 ({{ legendCounts.flow.normal }})</div>
                    <div class="f2-legend-row"><span class="f2-legend-dot" style="background:#86909C;"></span>离线 ({{ legendCounts.flow.offline }})</div>
                  </div>
                  <div v-if="layers.gate" class="f2-legend-group">
                    <div class="f2-legend-row"><span class="f2-layer-name">水闸</span></div>
                    <div class="f2-legend-row"><span class="f2-legend-dot" style="background:#009A29;"></span>开闸 ({{ legendCounts.gate.open }})</div>
                    <div class="f2-legend-row"><span class="f2-legend-dot" style="background:#3491FA;"></span>关闸 ({{ legendCounts.gate.close }})</div>
                    <div class="f2-legend-row"><span class="f2-legend-dot" style="background:#86909C;"></span>离线 ({{ legendCounts.gate.offline }})</div>
                  </div>
                  <div v-if="layers.allPumps" class="f2-legend-group">
                    <div class="f2-legend-row"><span class="f2-layer-name">泵站</span></div>
                    <div class="f2-legend-row"><span class="f2-legend-dot" style="background:#009A29;"></span>运行 ({{ legendCounts.pump.run }})</div>
                    <div class="f2-legend-row"><span class="f2-legend-dot" style="background:#3491FA;"></span>停运 ({{ legendCounts.pump.stop }})</div>
                    <div class="f2-legend-row"><span class="f2-legend-dot" style="background:#86909C;"></span>离线 ({{ legendCounts.pump.offline }})</div>
                  </div>
                  <div v-if="layers.tide" class="f2-legend-group">
                    <div class="f2-legend-row"><span class="f2-layer-name">潮位站</span></div>
                    <div class="f2-legend-row"><span class="f2-legend-dot" style="background:#0FC6C2;"></span>可自排 ({{ legendCounts.tide.canDrain }})</div>
                    <div class="f2-legend-row"><span class="f2-legend-dot" style="background:#FF7D00;"></span>顶托 ({{ legendCounts.tide.blocked }})</div>
                    <div class="f2-legend-row"><span class="f2-legend-dot" style="background:#86909C;"></span>离线 ({{ legendCounts.tide.offline }})</div>
                  </div>
                  <div v-if="layers.rain" class="f2-legend-group">
                    <div class="f2-legend-row"><span class="f2-layer-name">雨量站</span></div>
                    <div class="f2-legend-row"><span class="f2-legend-dot" style="background:#F53F3F;"></span>24h&gt;100mm ({{ legendCounts.rain.h24 }})</div>
                    <div class="f2-legend-row"><span class="f2-legend-dot" style="background:#F7BA1E;"></span>3h&gt;50mm ({{ legendCounts.rain.h3 }})</div>
                    <div class="f2-legend-row"><span class="f2-legend-dot" style="background:#165DFF;"></span>1h&gt;30mm ({{ legendCounts.rain.h1 }})</div>
                    <div class="f2-legend-row"><span class="f2-legend-dot" style="background:#009A29;"></span>正常 ({{ legendCounts.rain.normal }})</div>
                    <div class="f2-legend-row"><span class="f2-legend-dot" style="background:#86909C;"></span>离线 ({{ legendCounts.rain.offline }})</div>
                  </div>
                  <div v-if="layers.levee" class="f2-legend-group f2-legend-group--wide">
                    <div class="f2-legend-row"><span class="f2-layer-name">堤防风险</span></div>
                    <div class="f2-legend-row"><span class="f2-legend-dot" style="background:#F53F3F;"></span>重大风险 · 达或超堤顶 ({{ legendCounts.levee.major }})</div>
                    <div class="f2-legend-row"><span class="f2-legend-dot" style="background:#FF7D00;"></span>较大风险 · 超保证未达堤顶 ({{ legendCounts.levee.high }})</div>
                    <div class="f2-legend-row"><span class="f2-legend-dot" style="background:#F7BA1E;"></span>一般风险 · 超警戒未达保证 ({{ legendCounts.levee.medium }})</div>
                    <div class="f2-legend-row"><span class="f2-legend-dot" style="background:#165DFF;"></span>低风险 · 低于警戒水位 ({{ legendCounts.levee.low }})</div>
                  </div>
                  <div v-if="layers.video || layers.drone" class="f2-legend-group">
                    <div class="f2-legend-row"><span class="f2-layer-name">视频 / 无人机</span></div>
                    <div v-if="layers.video" class="f2-legend-row"><span class="f2-legend-dot" style="background:#009A29;"></span>视频在线 ({{ legendCounts.media.videoOn }}/{{ dataset.videos.length }})</div>
                    <div v-if="layers.video" class="f2-legend-row"><span class="f2-legend-dot" style="background:#86909C;"></span>视频离线 ({{ legendCounts.media.videoOff }})</div>
                    <div v-if="layers.drone" class="f2-legend-row"><span class="f2-legend-dot" style="background:#0FC6C2;"></span>无人机巡航 ({{ legendCounts.media.droneFly }}/{{ dataset.drones.length }})</div>
                    <div v-if="layers.drone" class="f2-legend-row"><span class="f2-legend-dot" style="background:#165DFF;"></span>无人机待命 ({{ legendCounts.media.droneIdle }})</div>
                    <div v-if="layers.drone" class="f2-legend-row"><span class="f2-legend-dot" style="background:#86909C;"></span>无人机离线 ({{ legendCounts.media.droneOff }})</div>
                  </div>
                  <div v-if="layers.warehouse || layers.shelter || layers.flood || layers.keyobj" class="f2-legend-group">
                    <div class="f2-legend-row"><span class="f2-layer-name">应急资源</span></div>
                    <div v-if="layers.warehouse" class="f2-legend-row"><span class="f2-legend-dot" style="background:#165DFF;"></span>物资仓库 ({{ legendCounts.emergency.wh }})</div>
                    <div v-if="layers.shelter" class="f2-legend-row"><span class="f2-legend-dot" style="background:#00B42A;"></span>避灾点 ({{ legendCounts.emergency.sh }})</div>
                    <div v-if="layers.flood" class="f2-legend-row"><span class="f2-legend-dot" style="background:#F53F3F;"></span>易涝点 ({{ legendCounts.emergency.fl }})</div>
                    <div v-if="layers.keyobj" class="f2-legend-row"><span class="f2-legend-dot" style="background:#722ED1;"></span>重点对象 ({{ legendCounts.emergency.ko }})</div>
                  </div>
                  <div v-if="layers.contour" class="f2-legend-group f2-legend-group--wide">
                    <div class="f2-legend-row f2-legend-rain-title">降雨等值面（mm）</div>
                    <div class="f2-legend-rain-grid">
                      <div v-for="rg in rainfallLegendItems" :key="rg.label" class="f2-legend-row">
                        <span class="f2-legend-swatch" :style="{ background: rg.color, borderColor: rg.color }"></span>{{ rg.label }}
                      </div>
                    </div>
                  </div>
                  <div v-if="layers.typhoonPath" class="f2-legend-group f2-legend-group--wide">
                    <div class="f2-legend-row"><span class="f2-layer-name">台风路径（{{ dataset.typhoonTracks && dataset.typhoonTracks[0] ? dataset.typhoonTracks[0].name + ' ' + dataset.typhoonTracks[0].code : '烟花' }}）</span></div>
                    <div class="f2-legend-row"><span style="display:inline-block;width:16px;height:2.5px;background:#165DFF;margin-right:6px;vertical-align:middle;"></span>实测路径</div>
                    <div class="f2-legend-row"><span style="display:inline-block;width:16px;border-top:2.5px dashed #FF7D00;margin-right:6px;vertical-align:middle;"></span>预报路径</div>
                    <div class="f2-legend-row"><span class="f2-legend-dot" style="background:#F53F3F;"></span>当前台风中心</div>
                    <div class="f2-legend-row"><span class="f2-legend-dot" style="background:#FF7D00;"></span>7 / 10 / 12 级风圈</div>
                  </div>
                </template>
                <div v-else class="f2-sub-meta">请先勾选需要展示的图层</div>
              </div>
            </aside>

            <!-- 统一非阻塞站点/工程监测详情浮窗（1:1 对齐四预研判 .f2-nonblock-popup 样式与信息架构） -->
            <div v-if="popupMeta" class="f2-nonblock-popup f2-sit-popup" role="dialog" aria-label="实时监测详情弹窗">
              <div class="f2-nonblock-popup-head">
                <div style="min-width:0;flex:1;">
                  <div class="f2-nonblock-popup-title">
                    <span>{{ popupMeta.title }}</span>
                    <template v-if="popupMeta.typeTags && popupMeta.typeTags.length">
                      <a-tag v-for="(tg, ti) in popupMeta.typeTags" :key="ti" size="small" :color="tg.color || 'arcoblue'">{{ tg.text }}</a-tag>
                    </template>
                    <a-tag v-else-if="popupMeta.typeLabel" size="small" color="arcoblue">{{ popupMeta.typeLabel }}</a-tag>
                    <a-tag v-if="popupMeta.statusTag && !['reservoir', 'river', 'section', 'flow', 'rain', 'tide', 'station'].includes(popupMeta.kind)" size="small" :color="popupMeta.statusTag.color">{{ popupMeta.statusTag.text }}</a-tag>
                  </div>
                  <div v-if="popupMeta.subtitle" class="f2-nonblock-popup-sub">
                    <span>{{ popupMeta.subtitle }}</span>
                  </div>
                  <div v-if="popupMeta.mnLinks && popupMeta.mnLinks.length" class="f2-mn-badges" style="margin-top:6px;">
                    <span class="f2-sub-meta">关联站点与工程：</span>
                    <a-tag
                      v-for="(lk, li) in popupMeta.mnLinks"
                      :key="li"
                      size="small"
                      color="blue"
                      bordered
                      class="f2-mn-link"
                      @click="lk.kind === 'stationCode' ? focusAndOpenStationCode(lk.key) : focusAndOpen(lk.kind, lk.key, true)"
                    >
                      {{ lk.label }}（{{ lk.role }}）
                    </a-tag>
                  </div>
                </div>
                <a-space size="mini" style="flex:none;">
                  <a-button size="mini" type="outline" @click="locateCurPopup">定位地图</a-button>
                  <a-button v-if="popupMeta.stationArchiveUrl" size="mini" type="outline" @click="openStationArchive">测站档案</a-button>
                  <a-button v-if="popupMeta.archiveUrl" size="mini" type="outline" @click="openArchiveDetail">工程档案</a-button>
                  <a-button size="mini" type="text" @click="closePopup">关闭</a-button>
                </a-space>
              </div>

              <div class="f2-nonblock-popup-body">
                <!-- 台风路径弹窗 -->
                <template v-if="popupMeta.kind === 'typhoon'">
                  <div class="f2-popup-kpis">
                    <div v-for="(k, ki) in popupMeta.kpis" :key="ki" class="f2-popup-kpi">
                      <div class="f2-popup-kpi-label">{{ k.label }}</div>
                      <div class="f2-popup-kpi-val"><span>{{ k.value }}</span></div>
                      <div class="f2-popup-kpi-sub">{{ k.sub }}</div>
                    </div>
                  </div>
                  <a-descriptions :column="2" bordered size="mini" style="margin-bottom:10px;">
                    <a-descriptions-item v-for="(it, idx) in popupMeta.archiveItems" :key="idx" :label="it.label">{{ it.value }}</a-descriptions-item>
                  </a-descriptions>
                  <div class="f2-sub-meta" style="margin-bottom:6px;font-weight:600;">台风实测与预报路径明细</div>
                  <a-table :data="popupMeta.trackRows" :bordered="false" :pagination="false" size="mini">
                    <template #columns>
                      <a-table-column title="阶段" data-index="phase" :width="92" />
                      <a-table-column title="时间" data-index="time" :width="102" />
                      <a-table-column title="强度等级" data-index="level" :width="90" />
                      <a-table-column title="中心气压" data-index="pressure" :width="84" />
                      <a-table-column title="最大风速" data-index="windSpeed" :width="84" />
                      <a-table-column title="中心坐标" data-index="coordText" />
                    </template>
                  </a-table>
                </template>

                <!-- 应急资源弹窗（复用统一 .f2-popup-kpis + 基础台账） -->
                <template v-else-if="['warehouse', 'shelter', 'flood', 'keyobj'].includes(popupMeta.kind)">
                  <div class="f2-popup-kpis">
                    <div v-for="(k, ki) in popupMeta.kpis" :key="ki" class="f2-popup-kpi">
                      <div class="f2-popup-kpi-label">{{ k.label }}</div>
                      <div class="f2-popup-kpi-val">
                        <span>{{ k.value }}</span>
                        <a-tag
                          v-if="ki === 0 && popupMeta.statusTag && ['reservoir', 'river', 'section', 'flow', 'rain', 'tide', 'station'].includes(popupMeta.kind)"
                          size="small"
                          :color="popupMeta.statusTag.color"
                        >{{ popupMeta.statusTag.text }}</a-tag>
                      </div>
                      <div class="f2-popup-kpi-sub">{{ k.sub }}</div>
                    </div>
                  </div>
                  <a-descriptions :column="1" bordered size="mini">
                    <a-descriptions-item v-for="(it, idx) in popupMeta.archiveItems" :key="idx" :label="it.label">{{ it.value }}</a-descriptions-item>
                  </a-descriptions>
                </template>

                <!-- 通用水雨工情与防洪工程弹窗（水库 / 水位站 / 断面 / 流量 / 雨量 / 潮位 / 水闸 / 泵站 / 堤防） -->
                <template v-else>
                  <div class="f2-popup-kpis">
                    <div v-for="(k, ki) in popupMeta.kpis" :key="ki" class="f2-popup-kpi">
                      <div class="f2-popup-kpi-label">{{ k.label }}</div>
                      <div class="f2-popup-kpi-val">
                        <span>{{ k.value }}</span>
                        <a-tag
                          v-if="ki === 0 && popupMeta.statusTag && ['reservoir', 'river', 'section', 'flow', 'rain', 'tide', 'station'].includes(popupMeta.kind)"
                          size="small"
                          :color="popupMeta.statusTag.color"
                        >{{ popupMeta.statusTag.text }}</a-tag>
                      </div>
                      <div class="f2-popup-kpi-sub">{{ k.sub }}</div>
                    </div>
                  </div>

                  <a-tabs v-if="popupMeta.tabs && popupMeta.tabs.length > 1" v-model:active-key="popupTab" size="small">
                    <a-tab-pane v-for="t in popupMeta.tabs" :key="t.key" :title="t.label" />
                  </a-tabs>

                  <!-- Tab A: 过程数据（含水库三联同步图、闸泵双图、堤防沿线断面校核） -->
                  <template v-if="popupTab === 'process'">
                    <div class="f2-popup-toolbar">
                      <a-space size="small" wrap>
                        <a-radio-group v-model="popupView" type="button" size="mini">
                          <a-radio value="chart">过程曲线</a-radio>
                          <a-radio value="table">数值明细表</a-radio>
                        </a-radio-group>
                        <a-radio-group v-if="popupMeta.pointFilterOptions && popupMeta.pointFilterOptions.length" v-model="popupPointFilter" type="button" size="mini">
                          <a-radio v-for="opt in popupMeta.pointFilterOptions" :key="opt.value" :value="opt.value">{{ opt.label }}</a-radio>
                        </a-radio-group>
                        <a-radio-group v-model="popupWindow" type="button" size="mini">
                          <a-radio :value="24">近24h</a-radio>
                          <a-radio :value="48">近48h</a-radio>
                          <a-radio :value="72">近72h</a-radio>
                        </a-radio-group>
                        <a-radio-group v-model="popupStep" type="button" size="mini">
                          <a-radio :value="1">1h</a-radio>
                          <a-radio :value="3">3h</a-radio>
                        </a-radio-group>
                      </a-space>
                      <a-button size="mini" @click="exportPopupCsv">
                        <template #icon><icon-download /></template>
                        导出
                      </a-button>
                    </div>

                    <template v-if="popupView === 'chart'">
                      <template v-if="popupMeta.kind === 'reservoir' && popupMeta.triadSpecs">
                        <div v-if="popupMeta.primarySourceNote" class="f2-source-banner">
                          <span>数据来源于关联水库主测站：<strong>{{ popupMeta.primarySourceNote.name }}（{{ popupMeta.primarySourceNote.code }}）</strong></span>
                          <a-link @click="focusAndOpenStationCode(popupMeta.primarySourceNote.code)">查看主测站详情 &gt;</a-link>
                        </div>
                        <div class="f2-sub-meta" style="margin-bottom:4px;">水库实测降雨—出库流量—库水位三联同步过程</div>
                        <forecast2-g2-chart v-if="popupMeta.triadSpecs.rainSpec" :key="'res-r-' + popup.key + '-' + popupWindow + '-' + popupStep" :spec="popupMeta.triadSpecs.rainSpec" :height="112" aria-label="水库面雨量过程" />
                        <forecast2-g2-chart v-if="popupMeta.triadSpecs.flowSpec" :key="'res-f-' + popup.key + '-' + popupWindow + '-' + popupStep" :spec="popupMeta.triadSpecs.flowSpec" :height="152" aria-label="水库出库流量过程" />
                        <forecast2-g2-chart v-if="popupMeta.triadSpecs.levelSpec" :key="'res-l-' + popup.key + '-' + popupWindow + '-' + popupStep" :spec="popupMeta.triadSpecs.levelSpec" :height="168" aria-label="水库实测水位过程" />
                      </template>
                      <template v-else-if="popupMeta.processCharts && popupMeta.processCharts.length">
                        <div v-for="ch in popupMeta.processCharts" :key="(popup ? popup.kind + ':' + popup.key : '') + ':' + ch.key + ':' + popupPointFilter + ':' + popupWindow + ':' + popupStep" class="f2-multi-chart-item">
                          <div v-if="popupMeta.processCharts.length > 1" class="f2-multi-chart-title">
                            <span>{{ ch.label }}</span>
                            <span class="f2-sub-meta">{{ ch.unit }}</span>
                          </div>
                          <forecast2-g2-chart :spec="ch.spec" :height="ch.height" :aria-label="ch.label + '过程曲线'" />
                        </div>
                      </template>
                      <div v-else-if="popupMeta.pointTypes && !popupMeta.pointTypes.length" class="f2-popup-empty">
                        <span>该测站在「水雨情测站」中暂未启用任何监测指标。</span>
                        <a-button v-if="popupMeta.stationArchiveUrl" size="mini" type="outline" @click="openStationArchive">前往配置</a-button>
                      </div>
                      <template v-else>
                        <forecast2-g2-chart v-if="popupMeta.spec" :spec="popupMeta.spec" :height="popupMeta.auxSpec ? 172 : 220" aria-label="实测监测过程曲线" />
                        <forecast2-g2-chart v-if="popupMeta.auxSpec" :spec="popupMeta.auxSpec" :height="140" aria-label="闸泵实时过流过程图" />
                      </template>
                    </template>
                    <a-table
                      v-else
                      :data="popupMeta.tableRows"
                      :bordered="false"
                      :pagination="{ pageSize: 8, simple: true }"
                      size="mini"
                    >
                      <template #columns>
                        <a-table-column v-for="col in popupMeta.tableCols" :key="col.dataIndex" :title="col.title" :data-index="col.dataIndex" :width="col.width" />
                      </template>
                    </a-table>

                    <!-- 堤防沿线断面实时水位校核 -->
                    <template v-if="popupMeta.leveeSecChecks && popupMeta.leveeSecChecks.length">
                      <div style="font-weight:600;font-size:12px;margin:10px 0 6px;">沿线断面实时水位校核（点击断面查看测站）</div>
                      <a-table :data="popupMeta.leveeSecChecks" :bordered="false" :pagination="false" size="mini">
                        <template #columns>
                          <a-table-column title="断面" :width="110">
                            <template #cell="{ record }">
                              <a-link v-if="record.stationKey" @click="focusAndOpen('river', record.stationKey, true)">{{ record.name }}</a-link>
                              <span v-else>{{ record.name }}</span>
                            </template>
                          </a-table-column>
                          <a-table-column title="实测水位" :width="85"><template #cell="{ record }">{{ record.curMax }}m</template></a-table-column>
                          <a-table-column title="左右岸顶" :width="95"><template #cell="{ record }">{{ record.leftCrest }}/{{ record.rightCrest }}m</template></a-table-column>
                          <a-table-column title="实时超高" :width="80"><template #cell="{ record }">{{ record.freeboard }}m</template></a-table-column>
                          <a-table-column title="风险分级" :width="105">
                            <template #cell="{ record }">
                              <a-tag size="small" :color="(record.riskMeta && record.riskMeta.tagColor) || 'arcoblue'">{{ record.riskMeta ? record.riskMeta.risk : '' }}</a-tag>
                            </template>
                          </a-table-column>
                        </template>
                      </a-table>
                    </template>
                  </template>

                  <!-- Tab B: 工程剖面 SVG + 闸孔/机组工况 + 潮位口门窗 + 完整工程档案 -->
                  <template v-else-if="popupTab === 'archive'">
                    <div v-if="popupMeta.svgHtml" class="f2-svg-stage" v-html="popupMeta.svgHtml"></div>

                    <div v-if="popupMeta.holeList && popupMeta.holeList.length" class="f2-pump-unit-grid">
                      <div v-for="h in popupMeta.holeList" :key="h.no" class="f2-pump-unit-card" :class="{ 'is-on': h.on }">
                        <div style="display:flex;align-items:center;justify-content:space-between;">
                          <strong>{{ h.no }}</strong>
                          <a-tag size="small" :color="h.on ? 'green' : 'arcoblue'">{{ h.on ? '开启' : '关闭' }}</a-tag>
                        </div>
                      </div>
                    </div>

                    <div v-if="popupMeta.pumpUnits && popupMeta.pumpUnits.length" class="f2-pump-unit-grid">
                      <div v-for="u in popupMeta.pumpUnits" :key="u.no" class="f2-pump-unit-card" :class="{ 'is-on': u.running }">
                        <div style="display:flex;align-items:center;justify-content:space-between;">
                          <strong>{{ u.no }}</strong>
                          <a-tag size="small" :color="u.running ? 'green' : 'gray'">{{ u.running ? '运行中' : '停机待命' }}</a-tag>
                        </div>
                        <div class="f2-sub-meta" style="margin-top:4px;">抽排流量：{{ u.flow }} m³/s</div>
                      </div>
                    </div>

                    <template v-if="popupMeta.tideWindows && popupMeta.tideWindows.length">
                      <div style="font-weight:600;font-size:12px;margin-bottom:6px;">近 48h 潮汐自排与顶托窗口</div>
                      <a-table :data="popupMeta.tideWindows" :bordered="false" :pagination="false" size="mini" style="margin-bottom:10px;">
                        <template #columns>
                          <a-table-column title="窗口类型" :width="105">
                            <template #cell="{ record }"><a-tag size="small" :color="record.type==='drain'?'green':'orange'">{{ record.label }}</a-tag></template>
                          </a-table-column>
                          <a-table-column title="起止时段" :width="185">
                            <template #cell="{ record }">{{ record.start }} ~ {{ record.end }}</template>
                          </a-table-column>
                          <a-table-column title="历时" :width="62"><template #cell="{ record }">{{ record.hours }}h</template></a-table-column>
                          <a-table-column title="水头 / 潮位说明" data-index="note" />
                        </template>
                      </a-table>
                    </template>

                    <a-descriptions :column="2" bordered size="mini">
                      <a-descriptions-item v-for="(it, idx) in popupMeta.archiveItems" :key="idx" :label="it.label">{{ it.value }}</a-descriptions-item>
                    </a-descriptions>
                  </template>

                  <!-- Tab B2 (测站融合): 关联断面 / 口门窗口与断面 -->
                  <template v-else-if="popupTab === 'section'">
                    <template v-if="popupMeta.tideWindows && popupMeta.tideWindows.length">
                      <div style="font-weight:600;font-size:12px;margin-bottom:6px;">近 48h 潮汐自排与顶托窗口</div>
                      <a-table :data="popupMeta.tideWindows" :bordered="false" :pagination="false" size="mini" style="margin-bottom:10px;">
                        <template #columns>
                          <a-table-column title="窗口类型" :width="105">
                            <template #cell="{ record }"><a-tag size="small" :color="record.type==='drain'?'green':'orange'">{{ record.label }}</a-tag></template>
                          </a-table-column>
                          <a-table-column title="起止时段" :width="185">
                            <template #cell="{ record }">{{ record.start }} ~ {{ record.end }}</template>
                          </a-table-column>
                          <a-table-column title="历时" :width="62"><template #cell="{ record }">{{ record.hours }}h</template></a-table-column>
                          <a-table-column title="水头 / 潮位说明" data-index="note" />
                        </template>
                      </a-table>
                    </template>
                    <template v-if="popupMeta.svgHtml">
                      <div class="f2-svg-stage" v-html="popupMeta.svgHtml"></div>
                      <a-descriptions v-if="popupMeta.sectionMeta" :column="2" bordered size="mini" style="margin-top:8px;">
                        <a-descriptions-item label="断面编码 / 名称">{{ popupMeta.sectionMeta.code || '—' }} · {{ popupMeta.sectionMeta.name || '—' }}</a-descriptions-item>
                        <a-descriptions-item label="所在河道">{{ popupMeta.sectionMeta.river || '姚江干流' }}</a-descriptions-item>
                        <a-descriptions-item label="左岸 / 右岸堤顶">{{ popupMeta.sectionMeta.crestLeft }} m / {{ popupMeta.sectionMeta.crestRight }} m</a-descriptions-item>
                        <a-descriptions-item label="河底高程 / 警戒 / 保证">{{ popupMeta.sectionMeta.bed }} / {{ popupMeta.sectionMeta.warn }} / {{ popupMeta.sectionMeta.ensure }} m</a-descriptions-item>
                      </a-descriptions>
                    </template>
                    <div v-else-if="!(popupMeta.tideWindows && popupMeta.tideWindows.length)" class="f2-popup-empty">
                      <span>该测站尚未关联断面</span>
                      <a-button v-if="popupMeta.stationArchiveUrl" size="mini" type="outline" @click="openStationArchive">前往「水雨情测站」关联断面</a-button>
                    </div>
                  </template>

                  <!-- Tab D2 (测站融合): 详细信息 -->
                  <template v-else-if="popupTab === 'info'">
                    <a-descriptions :column="2" bordered size="mini">
                      <a-descriptions-item v-for="(it, idx) in popupMeta.infoItems" :key="idx" :label="it.label">{{ it.value }}</a-descriptions-item>
                    </a-descriptions>
                  </template>

                  <!-- Tab C (水库): 水位库容曲线 -->
                  <template v-else-if="popupTab === 'rule' && popupMeta.kind === 'reservoir'">
                    <div v-if="popupMeta.zvSpec" class="f2-chart-box">
                      <div class="f2-chart-title" style="margin-bottom:4px;">水位 — 库容关系曲线与实时库水位</div>
                      <forecast2-g2-chart :spec="popupMeta.zvSpec" :height="210" aria-label="水库水位库容关系曲线" />
                    </div>
                  </template>

                  <!-- Tab D: 现场视频监控 -->
                  <template v-else-if="popupTab === 'video'">
                    <template v-if="popupMeta.cams && popupMeta.cams.length">
                      <div style="display:flex;align-items:center;justify-content:space-between;flex-wrap:wrap;gap:6px;margin-bottom:8px;">
                        <a-space wrap>
                          <a-button
                            v-for="(cam, idx) in popupMeta.cams"
                            :key="cam.id"
                            size="mini"
                            :type="resCamIdx === idx ? 'primary' : 'outline'"
                            @click="resCamIdx = idx"
                          >
                            {{ cam.shortName }}（{{ cam.stateLabel }}）
                          </a-button>
                        </a-space>
                        <a-button size="mini" type="primary" @click="openMediaWall('cam', popupMeta.curCam && popupMeta.curCam.id)">多画面查看</a-button>
                      </div>
                      <div v-if="popupMeta.curCam" v-html="videoSceneSvg(popupMeta.curCam.name, popupMeta.curCam.ptz, popupMeta.curCam.state !== 'off', false)"></div>
                    </template>
                    <div v-else-if="['river', 'section', 'flow', 'rain', 'tide', 'station'].includes(popupMeta.kind)" class="f2-popup-empty">
                      <span>该测站尚未关联视频监控</span>
                      <a-button v-if="popupMeta.stationArchiveUrl" size="mini" type="outline" @click="openStationArchive">前往「水雨情测站」关联视频</a-button>
                    </div>
                    <div v-else v-html="videoSceneSvg(popupMeta.title + ' · 现场实时监控', '工程与水情在线监控', true, false)"></div>
                  </template>
                </template>
              </div>
            </div>
          </div>

          <!-- 右侧可折叠浮层清单抽屉（第 1 页为「概览」，各分类 Tab 均内置统计分析） -->
          <button
            type="button"
            class="f2-sit-drawer-handle"
            :title="drawerOpen ? '收起面板' : '展开面板'"
            @click="toggleDrawer"
          >
            {{ drawerOpen ? '收起' : '展开' }}
          </button>

          <aside v-show="drawerOpen" class="f2-sit-drawer" aria-label="实时风险监测与运行态势抽屉" @wheel.stop>
            <div class="f2-sit-drawer-body">
              <a-tabs v-model:active-key="drawerTab" size="medium" class="f2-sit-drawer-tabs">
                <!-- Tab 1: 概览（聚焦 降雨 / 水库 / 河道 / 运行 / 潮位） -->
                <a-tab-pane key="overview" title="概览">
                  <!-- 1. 降雨 -->
                  <section class="f2-sit-stat-block" aria-label="概览-雨量实况">
                    <div class="f2-sit-sec-title">
                      <span class="f2-sit-sec-label"><i class="f2-sit-sec-dot" style="background:#165DFF;"></i>降雨</span>
                      <a-link size="mini" @click="drawerTab = 'rain'">明细 &gt;</a-link>
                    </div>
                    <div class="f2-sit-stat-strip is-3" v-if="analytics.rain" style="margin-bottom:4px;">
                      <div class="f2-sit-strip-item" :title="'最大片区：' + analytics.rain.topZone">
                        <span class="f2-sit-strip-lbl">24h面雨量</span>
                        <strong class="f2-sit-strip-val">{{ analytics.rain.avg24h }}<small>mm</small></strong>
                        <span class="f2-sit-strip-sub">{{ analytics.rain.topZone }}</span>
                      </div>
                      <div class="f2-sit-strip-item is-click" :title="analytics.rain.max24Name" @click="focusAndOpen('rain', dataset.rains.reduce((a,b)=>b.rain24h>a.rain24h?b:a, dataset.rains[0]).key, true)">
                        <span class="f2-sit-strip-lbl">极值测站</span>
                        <strong class="f2-sit-strip-val" style="color:#F53F3F;">{{ analytics.rain.max24Val }}<small>mm</small></strong>
                        <span class="f2-sit-strip-sub">{{ analytics.rain.max24Name }}</span>
                      </div>
                      <div class="f2-sit-strip-item" title="24h>100mm / 3h>50mm / 1h>30mm">
                        <span class="f2-sit-strip-lbl">强雨站(24/3/1h)</span>
                        <strong class="f2-sit-strip-val">{{ analytics.rain.h24Cnt }}/{{ analytics.rain.h3Cnt }}/{{ analytics.rain.h1Cnt }}</strong>
                        <span class="f2-sit-strip-sub">超阈值站数</span>
                      </div>
                    </div>
                    <forecast2-g2-chart v-if="cityRainProcessSpec" :spec="cityRainProcessSpec" :height="156" aria-label="近24h降雨分布" />
                    <div class="f2-sub-meta" style="text-align:center;margin-top:0;line-height:1.2;">近24h降雨分布</div>
                  </section>

                  <!-- 2. 水库水情 -->
                  <section class="f2-sit-stat-block" aria-label="概览-水库水情">
                    <div class="f2-sit-sec-title">
                      <span class="f2-sit-sec-label"><i class="f2-sit-sec-dot" style="background:#F7BA1E;"></i>水库水情</span>
                      <a-link size="mini" @click="drawerTab = 'reservoir'">明细 &gt;</a-link>
                    </div>
                    <div class="f2-sit-stat-strip is-3" v-if="analytics.reservoir">
                      <div class="f2-sit-strip-item">
                        <span class="f2-sit-strip-lbl">超汛限/总数</span>
                        <strong class="f2-sit-strip-val" :style="{ color: analytics.reservoir.overLimit ? '#F7BA1E' : '#009A29' }">{{ analytics.reservoir.overLimit }}/{{ analytics.reservoir.total }}<small>座</small></strong>
                        <span class="f2-sit-strip-sub">超设计 {{ analytics.reservoir.overDesign }} 座</span>
                      </div>
                      <div class="f2-sit-strip-item">
                        <span class="f2-sit-strip-lbl">总蓄/蓄水率</span>
                        <strong class="f2-sit-strip-val">{{ analytics.reservoir.storagePct }}<small>%</small></strong>
                        <span class="f2-sit-strip-sub">{{ analytics.reservoir.totalStorage }}万m³</span>
                      </div>
                      <div class="f2-sit-strip-item">
                        <span class="f2-sit-strip-lbl">总出库流量</span>
                        <strong class="f2-sit-strip-val">{{ analytics.reservoir.totalOutflow }}<small>m³/s</small></strong>
                        <span class="f2-sit-strip-sub">实时下泄合计</span>
                      </div>
                    </div>
                  </section>

                  <!-- 3. 河道水情 -->
                  <section class="f2-sit-stat-block" aria-label="概览-河道水情">
                    <div class="f2-sit-sec-title">
                      <span class="f2-sit-sec-label"><i class="f2-sit-sec-dot" style="background:#F53F3F;"></i>河道水情</span>
                      <a-link size="mini" @click="drawerTab = 'river'; drawerSubTab.river = 'station'">明细 &gt;</a-link>
                    </div>
                    <div class="f2-sit-stat-strip is-3" v-if="analytics.river">
                      <div class="f2-sit-strip-item">
                        <span class="f2-sit-strip-lbl">超保/超警</span>
                        <strong class="f2-sit-strip-val" style="color:#F53F3F;">{{ analytics.river.overEnsure }}/{{ analytics.river.overWarn }}<small>站</small></strong>
                        <span class="f2-sit-strip-sub">监测 {{ analytics.river.total }} 站</span>
                      </div>
                      <div class="f2-sit-strip-item">
                        <span class="f2-sit-strip-lbl">最高水位</span>
                        <strong class="f2-sit-strip-val">{{ analytics.river.maxLevel }}<small>m</small></strong>
                        <span class="f2-sit-strip-sub">{{ analytics.river.maxName }}站</span>
                      </div>
                      <div class="f2-sit-strip-item">
                        <span class="f2-sit-strip-lbl">最小超高</span>
                        <strong class="f2-sit-strip-val">{{ analytics.river.minFree }}<small>m</small></strong>
                        <span class="f2-sit-strip-sub">{{ analytics.river.minFreeName }}站</span>
                      </div>
                    </div>
                  </section>

                  <!-- 4. 运行（闸泵站外排运行） -->
                  <section class="f2-sit-stat-block" aria-label="概览-闸泵站运行">
                    <div class="f2-sit-sec-title">
                      <span class="f2-sit-sec-label"><i class="f2-sit-sec-dot" style="background:#009A29;"></i>运行</span>
                      <a-space size="small">
                        <a-link size="mini" @click="drawerTab = 'works'; drawerSubTab.works = 'gate'">水闸 &gt;</a-link>
                        <a-link size="mini" @click="drawerTab = 'works'; drawerSubTab.works = 'pump'">泵站 &gt;</a-link>
                      </a-space>
                    </div>
                    <div class="f2-sit-stat-strip is-2" v-if="analytics.gate && analytics.pump">
                      <div class="f2-sit-strip-item">
                        <span class="f2-sit-strip-lbl">水闸开启</span>
                        <strong class="f2-sit-strip-val" style="color:#009A29;">{{ analytics.gate.openCnt }}/{{ analytics.gate.total }}<small>座</small></strong>
                        <span class="f2-sit-strip-sub">过闸 {{ analytics.gate.totalFlow }}m³/s · 离线 {{ analytics.gate.offlineCnt }}</span>
                      </div>
                      <div class="f2-sit-strip-item">
                        <span class="f2-sit-strip-lbl">泵站运行</span>
                        <strong class="f2-sit-strip-val" style="color:#009A29;">{{ analytics.pump.allRunCnt }}/{{ analytics.pump.allTotal }}<small>座</small></strong>
                        <span class="f2-sit-strip-sub">边界抽排 {{ analytics.pump.boundaryFlow }}m³/s</span>
                      </div>
                    </div>
                  </section>

                  <!-- 5. 潮位 -->
                  <section class="f2-sit-stat-block" aria-label="概览-外江潮位" style="margin-bottom:0;">
                    <div class="f2-sit-sec-title">
                      <span class="f2-sit-sec-label"><i class="f2-sit-sec-dot" style="background:#FF7D00;"></i>潮位</span>
                      <a-link size="mini" @click="drawerTab = 'works'; drawerSubTab.works = 'tide'">明细 &gt;</a-link>
                    </div>
                    <div class="f2-sit-stat-strip is-3" v-if="analytics.tide">
                      <div class="f2-sit-strip-item">
                        <span class="f2-sit-strip-lbl">自排/顶托</span>
                        <strong class="f2-sit-strip-val">{{ analytics.tide.canDrain }}/{{ analytics.tide.blocked }}<small>站</small></strong>
                        <span class="f2-sit-strip-sub">离线 {{ analytics.tide.offlineCnt }} · 共 {{ analytics.tide.total }}</span>
                      </div>
                      <div class="f2-sit-strip-item">
                        <span class="f2-sit-strip-lbl">最高潮位</span>
                        <strong class="f2-sit-strip-val" style="color:#FF7D00;">{{ analytics.tide.maxTide }}<small>m</small></strong>
                        <span class="f2-sit-strip-sub">{{ analytics.tide.maxName }}</span>
                      </div>
                      <div class="f2-sit-strip-item">
                        <span class="f2-sit-strip-lbl">最大水头差</span>
                        <strong class="f2-sit-strip-val">{{ analytics.tide.bestDiff >= 0 ? '+' : '' }}{{ analytics.tide.bestDiff }}<small>m</small></strong>
                        <span class="f2-sit-strip-sub">{{ analytics.tide.bestDiffName }}</span>
                      </div>
                    </div>
                  </section>
                </a-tab-pane>

                <!-- Tab 2: 水库（全量在册水库 + 精简统计条 + 分页列表） -->
                <a-tab-pane key="reservoir" title="水库">
                  <div class="f2-sit-stat-strip is-3" v-if="analytics.reservoir" style="margin-bottom:6px;">
                    <div class="f2-sit-strip-item">
                      <span class="f2-sit-strip-lbl">超汛限/正常</span>
                      <strong class="f2-sit-strip-val" :style="{ color: analytics.reservoir.overLimit ? '#F7BA1E' : '#009A29' }">{{ analytics.reservoir.overLimit }}/{{ analytics.reservoir.normal }}<small>座</small></strong>
                      <span class="f2-sit-strip-sub">超设计 {{ analytics.reservoir.overDesign }} 座</span>
                    </div>
                    <div class="f2-sit-strip-item">
                      <span class="f2-sit-strip-lbl">蓄水率</span>
                      <strong class="f2-sit-strip-val">{{ analytics.reservoir.storagePct }}<small>%</small></strong>
                      <span class="f2-sit-strip-sub">{{ analytics.reservoir.totalStorage }}万m³</span>
                    </div>
                    <div class="f2-sit-strip-item">
                      <span class="f2-sit-strip-lbl">出库合计</span>
                      <strong class="f2-sit-strip-val">{{ analytics.reservoir.totalOutflow }}<small>m³/s</small></strong>
                      <span class="f2-sit-strip-sub">实时下泄合计</span>
                    </div>
                  </div>
                  <div class="f2-sit-drawer-filter" style="margin-bottom:6px;">
                    <a-input-search v-model="drawerSearch" size="mini" allow-clear placeholder="检索水库名称/水系" style="flex:1;" />
                    <a-space size="mini"><span class="f2-sub-meta">仅看超限</span><a-switch v-model="drawerOnlyAlert" size="small" /></a-space>
                  </div>
                  <a-table
                    key="tbl-reservoir"
                    :data="drawerReservoirs"
                    :pagination="{ pageSize: 8, simple: true, showTotal: true, size: 'mini' }"
                    size="mini"
                    :bordered="false"
                    @row-click="(r) => focusAndOpen('reservoir', r.key, r.coord)"
                  >
                    <template #columns>
                      <a-table-column title="水库" :width="84">
                        <template #cell="{ record }">
                          <a-link>{{ record.name.replace(/水库$/, '') }}</a-link>
                          <div class="f2-sub-meta">{{ record.scale }}</div>
                        </template>
                      </a-table-column>
                      <a-table-column title="水位(m)" :width="68">
                        <template #cell="{ record }">
                          <strong>{{ record.level.toFixed(2) }}</strong>
                          <div class="f2-sub-meta" :class="record.diffFlood >= 0 ? 'f2-tone-warning' : 'f2-tone-ok'">{{ record.diffFlood >= 0 ? '+' : '' }}{{ record.diffFlood.toFixed(2) }}</div>
                        </template>
                      </a-table-column>
                      <a-table-column title="蓄水率" :width="60">
                        <template #cell="{ record }">{{ record.storagePct }}%</template>
                      </a-table-column>
                      <a-table-column title="出库(m³/s)" :width="76">
                        <template #cell="{ record }">{{ record.outflow }}</template>
                      </a-table-column>
                      <a-table-column title="状态" :width="62">
                        <template #cell="{ record }"><a-tag size="mini" :color="record.online === false ? 'gray' : (record.status === '超设计' ? 'red' : (record.status === '超汛限' ? 'orange' : 'green'))">{{ record.status }}</a-tag></template>
                      </a-table-column>
                    </template>
                  </a-table>
                </a-tab-pane>

                <!-- Tab 3: 河道（水位站 / 断面 / 流量站 / 堤防 + 精简统计条 + 分页列表） -->
                <a-tab-pane key="river" title="河道">
                  <a-radio-group v-model="drawerSubTab.river" type="button" size="mini" style="margin-bottom:6px;width:100%;">
                    <a-radio value="station">水位({{ dataset.rivers.length }})</a-radio>
                    <a-radio value="section">断面({{ dataset.sections.length }})</a-radio>
                    <a-radio value="flow">流量({{ dataset.flows.length }})</a-radio>
                    <a-radio value="levee">堤防({{ dataset.levees.length }})</a-radio>
                  </a-radio-group>

                  <div class="f2-sit-stat-strip is-3" v-if="drawerSubTab.river === 'station' && analytics.river" style="margin-bottom:6px;">
                    <div class="f2-sit-strip-item">
                      <span class="f2-sit-strip-lbl">超保/超警</span>
                      <strong class="f2-sit-strip-val" style="color:#FF7D00;">{{ analytics.river.overEnsure }}/{{ analytics.river.overWarn }}<small>站</small></strong>
                      <span class="f2-sit-strip-sub">正常 {{ analytics.river.normal }} 站</span>
                    </div>
                    <div class="f2-sit-strip-item">
                      <span class="f2-sit-strip-lbl">最高水位</span>
                      <strong class="f2-sit-strip-val">{{ analytics.river.maxLevel }}<small>m</small></strong>
                      <span class="f2-sit-strip-sub">{{ analytics.river.maxName }}站</span>
                    </div>
                    <div class="f2-sit-strip-item">
                      <span class="f2-sit-strip-lbl">最小超高</span>
                      <strong class="f2-sit-strip-val">{{ analytics.river.minFree }}<small>m</small></strong>
                      <span class="f2-sit-strip-sub">{{ analytics.river.minFreeName }}站</span>
                    </div>
                  </div>
                  <div class="f2-sit-stat-strip is-2" v-else-if="drawerSubTab.river === 'section' && analytics.section" style="margin-bottom:6px;">
                    <div class="f2-sit-strip-item">
                      <span class="f2-sit-strip-lbl">超保/超警/正常</span>
                      <strong class="f2-sit-strip-val" style="color:#FF7D00;">{{ analytics.section.overEnsure }}/{{ analytics.section.overWarn }}/{{ analytics.section.normal }}</strong>
                      <span class="f2-sit-strip-sub">共 {{ analytics.section.total }} 断面</span>
                    </div>
                    <div class="f2-sit-strip-item">
                      <span class="f2-sit-strip-lbl">最薄弱超高</span>
                      <strong class="f2-sit-strip-val">{{ analytics.section.minFree }}<small>m</small></strong>
                      <span class="f2-sit-strip-sub">{{ analytics.section.minFreeName }}</span>
                    </div>
                  </div>
                  <div class="f2-sit-stat-strip is-2" v-else-if="drawerSubTab.river === 'flow' && analytics.flow" style="margin-bottom:6px;">
                    <div class="f2-sit-strip-item">
                      <span class="f2-sit-strip-lbl">监测流量合计</span>
                      <strong class="f2-sit-strip-val">{{ analytics.flow.totalFlow }}<small>m³/s</small></strong>
                      <span class="f2-sit-strip-sub">预警 {{ analytics.flow.warnCnt }} 站</span>
                    </div>
                    <div class="f2-sit-strip-item">
                      <span class="f2-sit-strip-lbl">最大实测流量</span>
                      <strong class="f2-sit-strip-val">{{ analytics.flow.maxFlow }}<small>m³/s</small></strong>
                      <span class="f2-sit-strip-sub">{{ analytics.flow.maxName }}</span>
                    </div>
                  </div>
                  <div class="f2-sit-stat-strip is-2" v-else-if="drawerSubTab.river === 'levee' && analytics.levee" style="margin-bottom:6px;">
                    <div class="f2-sit-strip-item">
                      <span class="f2-sit-strip-lbl">堤防总里程</span>
                      <strong class="f2-sit-strip-val">{{ analytics.levee.totalKm }}<small>km</small></strong>
                      <span class="f2-sit-strip-sub">重点堤防 {{ analytics.levee.total }} 段</span>
                    </div>
                    <div class="f2-sit-strip-item">
                      <span class="f2-sit-strip-lbl">风险堤段</span>
                      <strong class="f2-sit-strip-val" style="color:#FF7D00;">{{ analytics.levee.riskCnt }}/{{ analytics.levee.total }}<small>段</small></strong>
                      <span class="f2-sit-strip-sub">最小超高 {{ analytics.levee.minFree }}m</span>
                    </div>
                  </div>

                  <div class="f2-sit-drawer-filter" style="margin-bottom:6px;">
                    <a-input-search v-model="drawerSearch" size="mini" allow-clear placeholder="检索站点/断面/堤段" style="flex:1;" />
                    <a-space size="mini"><span class="f2-sub-meta">仅看异常</span><a-switch v-model="drawerOnlyAlert" size="small" /></a-space>
                  </div>

                  <a-table
                    :key="'tbl-river-' + drawerSubTab.river"
                    :data="drawerRiverList"
                    :pagination="{ pageSize: 8, simple: true, showTotal: true, size: 'mini' }"
                    size="mini"
                    :bordered="false"
                    @row-click="(r) => focusAndOpen(drawerSubTab.river === 'station' ? 'river' : drawerSubTab.river, r.key, r.coord)"
                  >
                    <template #columns>
                      <a-table-column :title="drawerSubTab.river === 'levee' ? '堤防段' : '站点/断面'" :width="120">
                        <template #cell="{ record }">
                          <a-link>{{ record.name }}</a-link>
                          <div v-if="drawerSubTab.river === 'levee'" class="f2-sub-meta">{{ record.lengthKm }}km · {{ record.levelGrade }}</div>
                        </template>
                      </a-table-column>
                      <a-table-column :title="drawerSubTab.river === 'flow' ? '流量(m³/s)' : '实测(m)'" :width="68">
                        <template #cell="{ record }"><strong>{{ drawerSubTab.river === 'flow' ? record.flow : record.level.toFixed(2) }}</strong></template>
                      </a-table-column>
                      <a-table-column :title="drawerSubTab.river === 'flow' ? '预警值' : (drawerSubTab.river === 'levee' ? '超高(m)' : '警 / 保')" :width="78">
                        <template #cell="{ record }">
                          <template v-if="drawerSubTab.river === 'flow'">{{ record.warnFlow }}</template>
                          <template v-else-if="drawerSubTab.river === 'levee'">{{ record.freeboard }}m</template>
                          <template v-else>{{ record.warn }}/{{ record.ensure }}</template>
                        </template>
                      </a-table-column>
                      <a-table-column title="状态" :width="74">
                        <template #cell="{ record }">
                          <a-tag v-if="drawerSubTab.river === 'levee'" size="mini" :color="record.riskTagColor">{{ record.risk }}</a-tag>
                          <a-tag v-else size="mini" :color="record.online === false ? 'gray' : (record.status === '正常' ? 'green' : (record.status === '超保证' || record.status === '流量预警' ? 'red' : 'orange'))">{{ record.status }}</a-tag>
                        </template>
                      </a-table-column>
                    </template>
                  </a-table>
                </a-tab-pane>

                <!-- Tab 4: 雨量（骨干代表站 / 全域站 + 精简统计条 + 分页列表） -->
                <a-tab-pane key="rain" title="雨量">
                  <div class="f2-sit-stat-strip is-3" v-if="analytics.rain" style="margin-bottom:6px;">
                    <div class="f2-sit-strip-item" :title="'最大片区：' + analytics.rain.topZone">
                      <span class="f2-sit-strip-lbl">24h面雨量</span>
                      <strong class="f2-sit-strip-val">{{ analytics.rain.avg24h }}<small>mm</small></strong>
                      <span class="f2-sit-strip-sub">{{ analytics.rain.topZone }}</span>
                    </div>
                    <div class="f2-sit-strip-item" :title="analytics.rain.max24Name">
                      <span class="f2-sit-strip-lbl">24h极值站</span>
                      <strong class="f2-sit-strip-val" style="color:#F53F3F;">{{ analytics.rain.max24Val }}<small>mm</small></strong>
                      <span class="f2-sit-strip-sub">{{ analytics.rain.max24Name }}</span>
                    </div>
                    <div class="f2-sit-strip-item" title="24h>100mm / 3h>50mm / 1h>30mm">
                      <span class="f2-sit-strip-lbl">强雨(24/3/1h)</span>
                      <strong class="f2-sit-strip-val">{{ analytics.rain.h24Cnt }}/{{ analytics.rain.h3Cnt }}/{{ analytics.rain.h1Cnt }}</strong>
                      <span class="f2-sit-strip-sub">超阈值站数</span>
                    </div>
                  </div>
                  <div style="display:flex;align-items:center;justify-content:space-between;gap:6px;margin-bottom:6px;">
                    <a-radio-group v-model="drawerSubTab.rain" type="button" size="mini">
                      <a-radio value="key">骨干站({{ dataset.rains.length }})</a-radio>
                      <a-radio value="all">全域站({{ dataset.allRains.length }})</a-radio>
                    </a-radio-group>
                    <a-space size="mini"><span class="f2-sub-meta">仅看强雨</span><a-switch v-model="drawerOnlyAlert" size="small" /></a-space>
                  </div>
                  <a-input-search v-model="drawerSearch" size="mini" allow-clear placeholder="检索雨量站/河区/乡镇" style="margin-bottom:6px;" />
                  <a-table
                    :key="'tbl-rain-' + drawerSubTab.rain"
                    :data="drawerRainList"
                    :pagination="{ pageSize: 8, simple: true, showTotal: true, size: 'mini' }"
                    size="mini"
                    :bordered="false"
                    @row-click="(r) => focusAndOpen('rain', r.key, r.coord)"
                  >
                    <template #columns>
                      <a-table-column title="测站" :width="106">
                        <template #cell="{ record }">
                          <a-link>{{ record.name }}</a-link>
                          <div class="f2-sub-meta">{{ record.region }}</div>
                        </template>
                      </a-table-column>
                      <a-table-column title="1h" data-index="rain1h" :width="50" />
                      <a-table-column title="3h" data-index="rain3h" :width="50" />
                      <a-table-column title="24h" :width="58">
                        <template #cell="{ record }"><strong>{{ record.rain24h }}</strong></template>
                      </a-table-column>
                      <a-table-column title="等级" :width="78">
                        <template #cell="{ record }"><a-tag size="mini" :color="record.online === false ? 'gray' : (record.status === '24h>100mm' ? 'red' : (record.status === '3h>50mm' ? 'orange' : (record.status === '1h>30mm' ? 'arcoblue' : 'green')))">{{ record.status }}</a-tag></template>
                      </a-table-column>
                    </template>
                  </a-table>
                </a-tab-pane>

                <!-- Tab 5: 闸泵潮（水闸 / 泵站 / 潮位站 + 精简统计条 + 分页列表） -->
                <a-tab-pane key="works" title="闸泵潮">
                  <a-radio-group v-model="drawerSubTab.works" type="button" size="mini" style="margin-bottom:6px;width:100%;">
                    <a-radio value="gate">水闸({{ dataset.gates.length }})</a-radio>
                    <a-radio value="pump">泵站({{ dataset.allPumps.length }})</a-radio>
                    <a-radio value="tide">潮位站({{ dataset.tides.length }})</a-radio>
                  </a-radio-group>

                  <div class="f2-sit-stat-strip is-2" v-if="drawerSubTab.works === 'gate' && analytics.gate" style="margin-bottom:6px;">
                    <div class="f2-sit-strip-item">
                      <span class="f2-sit-strip-lbl">开闸/总数</span>
                      <strong class="f2-sit-strip-val" style="color:#009A29;">{{ analytics.gate.openCnt }}/{{ analytics.gate.total }}<small>座</small></strong>
                      <span class="f2-sit-strip-sub">关闸 {{ analytics.gate.closeCnt }} · 离线 {{ analytics.gate.offlineCnt }}</span>
                    </div>
                    <div class="f2-sit-strip-item">
                      <span class="f2-sit-strip-lbl">过闸总流量</span>
                      <strong class="f2-sit-strip-val">{{ analytics.gate.totalFlow }}<small>m³/s</small></strong>
                      <span class="f2-sit-strip-sub">利用率 {{ analytics.gate.utilPct }}%</span>
                    </div>
                  </div>
                  <div class="f2-sit-stat-strip is-2" v-else-if="drawerSubTab.works === 'pump' && analytics.pump" style="margin-bottom:6px;">
                    <div class="f2-sit-strip-item">
                      <span class="f2-sit-strip-lbl">运行/总数</span>
                      <strong class="f2-sit-strip-val" style="color:#009A29;">{{ analytics.pump.allRunCnt }}/{{ analytics.pump.allTotal }}<small>座</small></strong>
                      <span class="f2-sit-strip-sub">停运 {{ analytics.pump.allStopCnt }} · 离线 {{ analytics.pump.allOfflineCnt }}</span>
                    </div>
                    <div class="f2-sit-strip-item">
                      <span class="f2-sit-strip-lbl">边界站抽排</span>
                      <strong class="f2-sit-strip-val">{{ analytics.pump.boundaryFlow }}<small>m³/s</small></strong>
                      <span class="f2-sit-strip-sub">边界运行 {{ analytics.pump.boundaryRunCnt }}/{{ analytics.pump.boundaryTotal }} 座</span>
                    </div>
                  </div>
                  <div class="f2-sit-stat-strip is-2" v-else-if="drawerSubTab.works === 'tide' && analytics.tide" style="margin-bottom:6px;">
                    <div class="f2-sit-strip-item">
                      <span class="f2-sit-strip-lbl">自排/顶托</span>
                      <strong class="f2-sit-strip-val">{{ analytics.tide.canDrain }}/{{ analytics.tide.blocked }}<small>站</small></strong>
                      <span class="f2-sit-strip-sub">最大差 {{ analytics.tide.bestDiff >= 0 ? '+' : '' }}{{ analytics.tide.bestDiff }}m</span>
                    </div>
                    <div class="f2-sit-strip-item">
                      <span class="f2-sit-strip-lbl">最高潮位</span>
                      <strong class="f2-sit-strip-val" style="color:#FF7D00;">{{ analytics.tide.maxTide }}<small>m</small></strong>
                      <span class="f2-sit-strip-sub">{{ analytics.tide.maxName }}</span>
                    </div>
                  </div>

                  <div class="f2-sit-drawer-filter" style="margin-bottom:6px;">
                    <a-input-search v-model="drawerSearch" size="mini" allow-clear placeholder="检索工程/潮位站/水系" style="flex:1;" />
                    <a-space v-if="drawerSubTab.works === 'pump'" size="mini"><span class="f2-sub-meta">仅边界</span><a-switch v-model="pumpOnlyBoundary" size="small" /></a-space>
                    <a-space size="mini"><span class="f2-sub-meta">{{ drawerSubTab.works === 'tide' ? '仅看顶托' : '仅看运行' }}</span><a-switch v-model="drawerOnlyAlert" size="small" /></a-space>
                  </div>

                  <a-table
                    :key="'tbl-works-' + drawerSubTab.works"
                    :data="drawerWorksList"
                    :pagination="{ pageSize: 8, simple: true, showTotal: true, size: 'mini' }"
                    size="mini"
                    :bordered="false"
                    @row-click="(r) => focusAndOpen(drawerSubTab.works, r.key, r.coord)"
                  >
                    <template #columns>
                      <a-table-column title="工程/站名" :width="118">
                        <template #cell="{ record }">
                          <a-link>{{ record.name }}</a-link>
                          <div class="f2-sub-meta">{{ record.scale || record.seaArea || record.river }}</div>
                        </template>
                      </a-table-column>
                      <a-table-column :title="drawerSubTab.works === 'tide' ? '潮/内河(m)' : '流量(m³/s)'" :width="86">
                        <template #cell="{ record }"><strong>{{ drawerSubTab.works === 'tide' ? (record.tideLevel + '/' + record.innerLevel) : record.flow }}</strong></template>
                      </a-table-column>
                      <a-table-column title="工况状态" :width="116">
                        <template #cell="{ record }">
                          <a-tag size="mini" :color="record.online === false ? 'gray' : (drawerSubTab.works === 'tide' ? (record.canDrain ? 'cyan' : 'orange') : ((record.isOpen || record.running) ? 'green' : 'arcoblue'))">{{ record.status }}</a-tag>
                        </template>
                      </a-table-column>
                    </template>
                  </a-table>
                </a-tab-pane>

                <!-- Tab 6: 视频（视频监控 / 无人机 + 精简统计条 + 分页列表） -->
                <a-tab-pane key="video" title="视频">
                  <div style="display:flex;align-items:center;gap:6px;margin-bottom:6px;">
                    <a-radio-group v-model="drawerSubTab.media" type="button" size="mini" style="flex:1;min-width:0;">
                      <a-radio value="video">视频({{ dataset.videos.length }})</a-radio>
                      <a-radio value="drone">无人机({{ dataset.drones.length }})</a-radio>
                    </a-radio-group>
                    <a-button size="mini" type="primary" @click="openMediaWall(drawerSubTab.media === 'drone' ? 'drone' : 'cam')">多画面墙</a-button>
                  </div>

                  <div class="f2-sit-stat-strip is-2" v-if="drawerSubTab.media !== 'drone' && analytics.media" style="margin-bottom:6px;">
                    <div class="f2-sit-strip-item">
                      <span class="f2-sit-strip-lbl">在线点位</span>
                      <strong class="f2-sit-strip-val" style="color:#009A29;">{{ analytics.media.videoOnline }}/{{ analytics.media.videoTotal }}<small>路</small></strong>
                      <span class="f2-sit-strip-sub">在线率 {{ analytics.media.videoOnlinePct }}%</span>
                    </div>
                    <div class="f2-sit-strip-item">
                      <span class="f2-sit-strip-lbl">离线待查</span>
                      <strong class="f2-sit-strip-val" :style="{ color: (analytics.media.videoTotal - analytics.media.videoOnline) ? '#FF7D00' : '#009A29' }">{{ analytics.media.videoTotal - analytics.media.videoOnline }}<small>路</small></strong>
                      <span class="f2-sit-strip-sub">点击行实时预览</span>
                    </div>
                  </div>
                  <div class="f2-sit-stat-strip is-2" v-else-if="analytics.media" style="margin-bottom:6px;">
                    <div class="f2-sit-strip-item">
                      <span class="f2-sit-strip-lbl">在飞巡航</span>
                      <strong class="f2-sit-strip-val" style="color:#0FC6C2;">{{ analytics.media.droneFlying }}/{{ analytics.media.droneTotal }}<small>架</small></strong>
                      <span class="f2-sit-strip-sub">均值电量 {{ analytics.media.droneAvgBat }}%</span>
                    </div>
                    <div class="f2-sit-strip-item">
                      <span class="f2-sit-strip-lbl">待命/离线</span>
                      <strong class="f2-sit-strip-val">{{ analytics.media.droneTotal - analytics.media.droneFlying }}<small>架</small></strong>
                      <span class="f2-sit-strip-sub">机库待命调遣</span>
                    </div>
                  </div>

                  <div class="f2-sit-drawer-filter" style="margin-bottom:6px;">
                    <a-input-search v-model="drawerSearch" size="mini" allow-clear placeholder="检索视频/无人机名称" style="flex:1;" />
                    <a-space size="mini"><span class="f2-sub-meta">仅看关注</span><a-switch v-model="drawerOnlyAlert" size="small" /></a-space>
                  </div>

                  <a-table
                    :key="'tbl-media-' + drawerSubTab.media"
                    :data="drawerVideoList"
                    :pagination="{ pageSize: 8, simple: true, showTotal: true, size: 'mini' }"
                    size="mini"
                    :bordered="false"
                    @row-click="(r) => focusAndOpen(drawerSubTab.media === 'drone' ? 'drone' : 'video', r.key, r.coord)"
                  >
                    <template #columns>
                      <a-table-column title="名称" :width="136">
                        <template #cell="{ record }"><a-link>{{ record.name }}</a-link></template>
                      </a-table-column>
                      <a-table-column title="分组/类别" :width="102">
                        <template #cell="{ record }">{{ record.subType || record.group || record.region }}</template>
                      </a-table-column>
                      <a-table-column title="状态" :width="84">
                        <template #cell="{ record }">
                          <a-tag size="mini" :color="record.online ? 'green' : 'gray'">{{ record.status }}</a-tag>
                        </template>
                      </a-table-column>
                    </template>
                  </a-table>
                </a-tab-pane>

                <!-- Tab 7: 应急（物资仓库 / 避灾点 / 易涝点 / 重点对象 + 精简统计条 + 分页列表） -->
                <a-tab-pane key="emergency" title="应急">
                  <div class="f2-sit-stat-strip is-2" v-if="analytics.media" style="margin-bottom:6px;">
                    <div class="f2-sit-strip-item">
                      <span class="f2-sit-strip-lbl">仓/避灾/重点</span>
                      <strong class="f2-sit-strip-val">{{ analytics.media.emWh }}/{{ analytics.media.emSh }}/{{ analytics.media.emKo }}</strong>
                      <span class="f2-sit-strip-sub">共 {{ analytics.media.emTotal }} 处台账</span>
                    </div>
                    <div class="f2-sit-strip-item">
                      <span class="f2-sit-strip-lbl">高风险/低洼点</span>
                      <strong class="f2-sit-strip-val" style="color:#FF7D00;">{{ analytics.media.emAlert }}<small>处</small></strong>
                      <span class="f2-sit-strip-sub">重点布防盯守</span>
                    </div>
                  </div>

                  <div class="f2-sit-drawer-filter" style="margin-bottom:6px;">
                    <a-input-search v-model="drawerSearch" size="mini" allow-clear placeholder="检索名称/片区" style="flex:1;" />
                    <a-select v-model="emergencySubType" :options="emergencyTypeOptions" size="mini" style="width:128px;" />
                  </div>

                  <a-table
                    :key="'tbl-emergency-' + emergencySubType"
                    :data="drawerEmergencyList"
                    :pagination="{ pageSize: 8, simple: true, showTotal: true, size: 'mini' }"
                    size="mini"
                    :bordered="false"
                    @row-click="(r) => focusAndOpen(r.kind, r.key, r.coord)"
                  >
                    <template #columns>
                      <a-table-column title="名称" :width="136">
                        <template #cell="{ record }"><a-link>{{ record.name }}</a-link></template>
                      </a-table-column>
                      <a-table-column title="类别" :width="102">
                        <template #cell="{ record }">{{ record.subType || record.group || record.region }}</template>
                      </a-table-column>
                      <a-table-column title="区划 / 特征" :width="84">
                        <template #cell="{ record }">
                          <a-tag
                            size="mini"
                            :color="record.rawType === 'flood' ? (record.riskLevel === '高' ? 'red' : (record.riskLevel === '中' ? 'orange' : 'arcoblue')) : (record.elevation != null && record.elevation <= 2.2 ? 'orange' : 'arcoblue')"
                          >
                            {{ record.status }}
                          </a-tag>
                        </template>
                      </a-table-column>
                    </template>
                  </a-table>
                </a-tab-pane>
              </a-tabs>
            </div>
          </aside>
        </div>
        <media-viewer-modal ref="mediaViewer" @locate="onMediaLocate" @updated="onMediaUpdated" />
      </div>
    `,
  }

  mountProPage({ pageKey: 'forecast2/situation', title: '一图总览', pageComponent: Page, breadcrumb: false })
})()
