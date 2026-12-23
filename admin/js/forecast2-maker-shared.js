/**
 * 预报调度 · 方案制作（简易模式 & 专家模式共用计算与图表工具模块）
 * - 抽离分区降雨权重读取、逐小时降雨过程生成、Step 1 产汇流试算、
 *   Step 1/2/3 与地图点击浮窗 G2 图表规格，避免主页面脚本臃肿。
 */
;(function (global) {
  const S = global.Forecast2Store
  const RD = global.RainfallDataset
  const SA = global.SpatialArchive

  const RES_BASIN_META = {
    smh: { areaKm2: 103.0, lagH: 3 },
    lh:  { areaKm2: 36.5,  lagH: 2 },
    lb:  { areaKm2: 28.8,  lagH: 2 },
    sxk: { areaKm2: 21.4,  lagH: 2 },
  }

  const ZONE_AREA_MAP = {
    'zone-yxb': 310, 'zone-xsh': 185, 'zone-syj': 165,
    'zone-xyj': 240, 'zone-sms': 350, 'zone-nbs': 293,
  }

  const FALLBACK_RIVER_ZONES = [
    { key: 'zone-yxb', code: '330281_hq-0', name: '姚西北区', defaultCoef: 0.96 },
    { key: 'zone-xyj', code: '330281_hq-1', name: '下姚江',   defaultCoef: 1.02 },
    { key: 'zone-sms', code: '330281_hq-2', name: '四明山区', defaultCoef: 1.14 },
    { key: 'zone-nbs', code: '330281_hq-3', name: '南部山区', defaultCoef: 1.10 },
    { key: 'zone-xsh', code: '330281_hq-4', name: '西上河区', defaultCoef: 0.94 },
    { key: 'zone-syj', code: '330281_hq-6', name: '上姚江',   defaultCoef: 1.00 },
  ]

  function pad2(v) { return String(v).padStart(2, '0') }
  function fmtStamp(ms) {
    const d = new Date(ms)
    return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())} ${pad2(d.getHours())}:${pad2(d.getMinutes())}`
  }
  function fmtShort(ts) {
    const s = String(ts || '')
    return s.length >= 16 ? s.slice(5, 16) : s
  }

  function loadZoneWeights(mode) {
    const saData = (SA && SA.data) ? SA.data : (SA || {})
    if (mode === 'admin') {
      const list = Array.isArray(saData.townships) && saData.townships.length ? saData.townships : []
      const src = list.length ? list : [
        { key: 'tw-lz', name: '梨洲街道' }, { key: 'tw-fs', name: '凤山街道' }, { key: 'tw-lj', name: '兰江街道' },
        { key: 'tw-ym', name: '阳明街道' }, { key: 'tw-sm', name: '泗门镇' }, { key: 'tw-zt', name: '丈亭镇' },
        { key: 'tw-hmd', name: '河姆渡镇' }, { key: 'tw-lb', name: '陆埠镇' }, { key: 'tw-ln', name: '梁弄镇' },
      ]
      return src.map((tw) => {
        const rid = 'admin:' + tw.key
        const rp = RD && typeof RD.regionParam === 'function' ? RD.regionParam(rid) : { areaCoef: 1 }
        const presetCoef = Number(rp.areaCoef != null ? rp.areaCoef : 1)
        return { id: rid, key: tw.key, name: tw.name, defaultCoef: presetCoef, coef: presetCoef }
      })
    }
    const zones = Array.isArray(saData.riverZones) && saData.riverZones.length ? saData.riverZones : FALLBACK_RIVER_ZONES
    return zones.map((z) => {
      const rid = 'zone:' + z.key
      const rp = RD && typeof RD.regionParam === 'function' ? RD.regionParam(rid) : null
      const fb = FALLBACK_RIVER_ZONES.find((f) => f.key === z.key)
      const presetCoef = (rp && rp.areaCoef != null && rp.areaCoef !== 1) ? Number(rp.areaCoef) : (fb ? fb.defaultCoef : 1.0)
      return { id: rid, key: z.key, name: z.name, defaultCoef: presetCoef, coef: presetCoef }
    })
  }

  function buildHourlyRainSeries(t0Str, leadHours, totalMm, pattern, shiftH) {
    const startMs = Date.parse(String(t0Str || '2026-08-10 19:00').replace(' ', 'T'))
    const baseMs = Number.isFinite(startMs) ? startMs : Date.now()
    const lh = Math.max(6, Number(leadHours || 72))
    const peakPosMap = { yanhua: 0.30, feite: 0.42, lekima: 0.36, shenzhen: 0.25, average: 0.50 }
    const peakFrac = peakPosMap[pattern] || 0.32
    const peakIdx = Math.max(2, Math.min(lh - 2, Math.round(lh * peakFrac) + Number(shiftH || 0)))
    const raw = []
    let sum = 0
    for (let h = 1; h <= lh; h += 1) {
      let w
      if (pattern === 'average') {
        w = 1
      } else {
        const dist = (h - peakIdx) / Math.max(4, lh * 0.14)
        w = 0.08 + Math.exp(-0.5 * dist * dist)
      }
      raw.push(w)
      sum += w
    }
    const target = Math.max(0, Number(totalMm || 0))
    return raw.map((w, i) => {
      const val = sum > 0 ? S.round((w / sum) * target, 2) : 0
      const ts = fmtStamp(baseMs + (i + 1) * 3600000)
      return {
        hour: i + 1,
        time: ts,
        short: fmtShort(ts),
        rain: val,
        edited: false,
      }
    })
  }

  function buildStep1ZoneSeries(hourlyRain, rainScale, coef, areaKm2, soilPreset) {
    const scale = Number(rainScale || 1) * Number(coef || 1)
    const runoffCoef = soilPreset === 'dry' ? 0.44 : soilPreset === 'normal' ? 0.58 : 0.72
    const area = Math.max(10, Number(areaKm2 || 80))
    const kStorage = Math.max(2.2, Math.min(5.2, 1.8 + Math.sqrt(area) * 0.14))
    let qPrev = Number((area * 0.08).toFixed(1))
    const points = []
    let rainTotal = 0
    let maxRain = 0
    let maxRainTime = ''
    let peakFlow = 0
    let peakFlowTime = ''
    let flowSum = 0
    ;(hourlyRain || []).forEach((pt, idx) => {
      const p = S.round(Math.max(0, Number(pt.rain || 0) * scale), 2)
      rainTotal += p
      if (p >= maxRain) {
        maxRain = p
        maxRainTime = pt.short || pt.time
      }
      const pEff = p * runoffCoef
      const qRaw = (pEff * area * 1000) / 3600
      const qOut = S.round(qPrev + (qRaw - qPrev) / kStorage, 1)
      qPrev = qOut
      flowSum += qOut
      if (qOut >= peakFlow) {
        peakFlow = qOut
        peakFlowTime = pt.short || pt.time
      }
      points.push({
        hour: idx + 1,
        time: pt.time,
        short: pt.short || fmtShort(pt.time),
        rain: p,
        flow: qOut,
      })
    })
    const totalVolWan = S.round((flowSum * 3600) / 10000, 1)
    return {
      points,
      rainTotal: S.round(rainTotal, 1),
      maxRain: S.round(maxRain, 2),
      maxRainTime: maxRainTime || '—',
      peakFlow: S.round(peakFlow, 1),
      peakFlowTime: peakFlowTime || '—',
      totalVolWan,
      runoffCoef: S.round(runoffCoef, 2),
    }
  }

  function buildStep1Groups(hourlyRain, rainScale, soilPreset, reservoirs, riverZoneWeights, adminWeights) {
    const resList = (reservoirs || []).map((r) => {
      const meta = RES_BASIN_META[r.key] || { areaKm2: 50 }
      const sim = buildStep1ZoneSeries(hourlyRain, rainScale, r.rainCoef || 1, meta.areaKm2, soilPreset)
      return { key: r.key, name: r.name, areaKm2: meta.areaKm2, coef: Number(r.rainCoef || 1), ...sim }
    })
    const riverZones = (riverZoneWeights || []).map((z) => {
      const areaKm2 = ZONE_AREA_MAP[z.key] || 220
      const sim = buildStep1ZoneSeries(hourlyRain, rainScale, z.coef || 1, areaKm2, soilPreset)
      return { key: z.key, name: z.name, areaKm2, coef: Number(z.coef || 1), ...sim }
    })
    const adminTowns = (adminWeights || []).map((a, idx) => {
      const areaKm2 = 48 + ((idx * 17) % 68)
      const sim = buildStep1ZoneSeries(hourlyRain, rainScale, a.coef || 1, areaKm2, soilPreset)
      return { key: a.key, name: a.name, areaKm2, coef: Number(a.coef || 1), ...sim }
    })
    const cityAreaKm2 = adminTowns.length ? adminTowns.reduce((s, x) => s + Number(x.areaKm2 || 0), 0) : 1527
    const cityCoef = adminTowns.length
      ? S.round(adminTowns.reduce((s, x) => s + Number(x.coef || 1) * Number(x.areaKm2 || 0), 0) / Math.max(1, cityAreaKm2), 2)
      : 1.0
    const citySim = buildStep1ZoneSeries(hourlyRain, rainScale, cityCoef, cityAreaKm2, soilPreset)
    const admin = [{ key: 'admin-yuyao', name: '余姚市', areaKm2: cityAreaKm2, coef: cityCoef, ...citySim }].concat(adminTowns)
    return { reservoir: resList, riverZone: riverZones, admin }
  }

  function buildStep1RainFlowSpec(item) {
    if (!item || !item.points || !item.points.length) return null
    const pts = item.points
    const leadMax = pts.length
    const timeMap = {}
    pts.forEach((p) => { timeMap[p.hour] = p.short })
    const maxRain = Math.max(5, Number(item.maxRain || 10))
    const rainAxisMax = Math.max(20, Math.ceil((maxRain * 2.35) / 10) * 10)
    const maxFlow = Math.max(10, Number(item.peakFlow || 20))
    const flowAxisMax = Math.max(20, Math.ceil((maxFlow * 1.45) / 10) * 10)
    const xTicks = [1]
    for (let h = 12; h < leadMax; h += 12) xTicks.push(h)
    if (xTicks[xTicks.length - 1] !== leadMax) xTicks.push(leadMax)

    const rainData = pts.map((p) => ({ hour: p.hour, time: p.short, rain: p.rain, series: '雨量' }))
    const flowData = pts.map((p) => ({ hour: p.hour, time: p.short, flow: p.flow, series: '流量' }))
    const stepTick = Math.max(1, Math.floor(leadMax / 10))
    const markerPts = flowData.filter((_, idx) => idx === 0 || idx === flowData.length - 1 || idx % stepTick === 0)

    return {
      type: 'view',
      paddingLeft: 50,
      paddingRight: 50,
      paddingTop: 12,
      paddingBottom: 34,
      scale: {
        x: { domainMin: 1, domainMax: leadMax, ticks: xTicks },
        color: { domain: ['流量', '雨量'], range: ['#C9A90C', '#1AE5EC'] },
      },
      axis: {
        x: {
          title: false,
          labelAutoHide: true,
          labelAutoRotate: false,
          labelFontSize: 10,
          labelFormatter: (v) => timeMap[Math.round(Number(v))] || `+${v}h`,
        },
      },
      legend: false,
      interaction: { tooltip: { shared: true } },
      children: [
        {
          type: 'interval',
          data: rainData,
          encode: { x: 'hour', y: 'rain', color: 'series' },
          scale: { y: { independent: true, domainMin: 0, domainMax: rainAxisMax, range: [0, 1], nice: false } },
          axis: { y: { position: 'right', title: '雨量(mm)', grid: false, labelFormatter: (v) => String(Math.round(Number(v))) } },
          style: { fill: '#1AE5EC', fillOpacity: 0.88, radius: 1 },
          tooltip: { title: (d) => d.time, items: [{ channel: 'y', name: '雨量', valueFormatter: (v) => `${Number(v).toFixed(2)}(mm)` }] },
        },
        {
          type: 'line',
          data: flowData,
          encode: { x: 'hour', y: 'flow', color: 'series' },
          scale: { y: { independent: true, domainMin: 0, domainMax: flowAxisMax, range: [1, 0], nice: true } },
          axis: { y: { position: 'left', title: '流量(m³/s)', grid: true } },
          style: { stroke: '#C9A90C', lineWidth: 2.2 },
          tooltip: { title: (d) => d.time, items: [{ channel: 'y', name: '流量', valueFormatter: (v) => `${Number(v).toFixed(1)}(m³/s)` }] },
        },
        {
          type: 'point',
          data: markerPts,
          encode: { x: 'hour', y: 'flow', color: 'series' },
          scale: { y: { independent: true, domainMin: 0, domainMax: flowAxisMax, range: [1, 0], nice: true } },
          axis: { y: false },
          style: { fill: '#C9A90C', r: 3 },
          tooltip: false,
        },
      ],
    }
  }

  function buildStep2ChartSpec(r) {
    if (!r) return null
    const timeMap = {}
    r.series.forEach((pt) => { timeMap[pt.relHour] = pt.short })
    const pts = r.series.filter((pt) => pt.relHour >= 0)
    return {
      type: 'view',
      paddingLeft: 50,
      paddingRight: 18,
      paddingTop: 10,
      paddingBottom: 28,
      scale: { color: { domain: ['入库流量', '出库流量'], range: ['#FF7D00', '#165DFF'] } },
      axis: {
        x: { title: false, labelFormatter: (v) => timeMap[Number(v)] || `+${v}h` },
        y: { title: '流量(m³/s)' },
      },
      legend: { color: { position: 'top' } },
      interaction: { tooltip: { shared: true } },
      children: [
        { type: 'line', data: pts.map((p) => ({ h: p.relHour, v: p.inflow, t: p.short, s: '入库流量' })), encode: { x: 'h', y: 'v', color: 's' }, style: { lineWidth: 2, lineDash: [5, 3] } },
        { type: 'line', data: pts.map((p) => ({ h: p.relHour, v: p.outflow, t: p.short, s: '出库流量' })), encode: { x: 'h', y: 'v', color: 's' }, style: { lineWidth: 2.3, lineDash: [6, 4] } },
        { type: 'lineY', data: [{ y: r.spec.safeDischarge }], encode: { y: 'y' }, style: { stroke: '#F53F3F', lineDash: [4, 3] }, tooltip: false },
      ],
    }
  }

  function buildExpertPopupDetail(popup, simBundle, currentStep, stepDone) {
    if (!popup || !popup.visible || !simBundle) return null
    if (popup.kind === 'reservoir') {
      const r = (simBundle.reservoirs || []).find((x) => x.spec.key === popup.key)
      if (!r) return null
      const isStep1 = currentStep === 1 && !(stepDone && stepDone[2])
      const timeMap = {}
      r.series.forEach((pt) => { timeMap[pt.relHour] = pt.short })
      const data = r.series.filter((pt) => pt.relHour >= 0)
      const children = isStep1
        ? [
          { type: 'interval', data: data.map((d) => ({ h: d.relHour, v: d.rain, t: d.short })), encode: { x: 'h', y: 'v' }, style: { fill: '#165DFF', fillOpacity: 0.45 }, tooltip: { title: 't', items: [{ field: 'v', name: '时段雨量', valueFormatter: (v) => `${v} mm` }] } },
          { type: 'line', data: data.map((d) => ({ h: d.relHour, v: d.inflow, t: d.short })), encode: { x: 'h', y: 'v' }, style: { stroke: '#FF7D00', lineWidth: 2.2, lineDash: [6, 4] }, tooltip: { title: 't', items: [{ field: 'v', name: '天然入库流量', valueFormatter: (v) => `${v} m³/s` }] } },
        ]
        : [
          { type: 'line', data: data.map((d) => ({ h: d.relHour, v: d.inflow, t: d.short, s: '入库流量' })), encode: { x: 'h', y: 'v', color: 's' }, style: { lineWidth: 2, lineDash: [6, 4] } },
          { type: 'line', data: data.map((d) => ({ h: d.relHour, v: d.outflow, t: d.short, s: '出库流量' })), encode: { x: 'h', y: 'v', color: 's' }, style: { lineWidth: 2.2, lineDash: [6, 4] } },
        ]
      return {
        title: r.spec.name,
        tag: isStep1 ? '降雨与天然入库' : r.stats.riskStatus,
        tagColor: isStep1 ? 'arcoblue' : (r.stats.riskStatus === '超设计' ? 'red' : r.stats.riskStatus === '超汛限' ? 'orange' : 'green'),
        kpis: isStep1
          ? [
            { label: '库区累计面雨量', val: `${r.stats.areaRain} mm` },
            { label: '天然入库洪峰', val: `${r.stats.inflowPeak} m³/s` },
            { label: '起调水位', val: `${r.spec.startLevel} m` },
          ]
          : [
            { label: '最高水位 / 峰现', val: `${r.stats.maxLevel} m（${fmtShort(r.stats.maxLevelTime)}）` },
            { label: '最大出库流量', val: `${r.stats.outflowPeak} m³/s` },
            { label: '削峰率 / 控运校核', val: `${r.stats.peakReduction}% · 超限 ${r.checkSummary.exceeded} 项` },
          ],
        spec: {
          type: 'view',
          paddingLeft: 48, paddingRight: 16, paddingTop: 10, paddingBottom: 26,
          axis: { x: { title: false, labelFormatter: (v) => timeMap[Number(v)] ? timeMap[Number(v)].slice(0, 11) : '' }, y: { title: isStep1 ? '雨量(mm)/入库(m³/s)' : '流量(m³/s)' } },
          scale: isStep1 ? {} : { color: { domain: ['入库流量', '出库流量'], range: ['#FF7D00', '#165DFF'] } },
          legend: isStep1 ? false : { color: { position: 'top' } },
          interaction: { tooltip: { shared: true } },
          children,
        },
      }
    }
    if (popup.kind === 'river') {
      const st = (simBundle.riverStations || []).find((x) => x.key === popup.key)
      if (!st) return null
      const timeMap = {}
      st.series.forEach((pt) => { timeMap[pt.relHour] = pt.short })
      const data = st.series.filter((pt) => pt.relHour >= 0).map((pt) => ({ h: pt.relHour, v: pt.level, t: pt.short }))
      return {
        title: `${st.name}（河道水位站）`,
        tag: Number(st.maxLevel) >= Number(st.ensure) ? '超保证' : Number(st.maxLevel) >= Number(st.warn) ? '超警戒' : '正常',
        tagColor: Number(st.maxLevel) >= Number(st.ensure) ? 'red' : Number(st.maxLevel) >= Number(st.warn) ? 'orange' : 'green',
        kpis: [
          { label: '最高水位', val: `${Number(st.maxLevel).toFixed(2)} m` },
          { label: '峰现时间', val: fmtShort(st.maxTime) },
          { label: '警戒 / 保证', val: `${st.warn}m / ${st.ensure}m` },
        ],
        spec: {
          type: 'view',
          paddingLeft: 46, paddingRight: 16, paddingTop: 10, paddingBottom: 26,
          axis: { x: { title: false, labelFormatter: (v) => timeMap[Number(v)] ? timeMap[Number(v)].slice(0, 11) : '' }, y: { title: '水位(m)' } },
          interaction: { tooltip: { shared: true } },
          children: [
            { type: 'line', data, encode: { x: 'h', y: 'v' }, style: { stroke: '#165DFF', lineWidth: 2.2, lineDash: [6, 4] }, tooltip: { title: 't', items: [{ field: 'v', name: '预报水位', valueFormatter: (v) => `${v} m` }] } },
            { type: 'lineY', data: [{ y: st.warn }], encode: { y: 'y' }, style: { stroke: '#FF7D00', lineDash: [5, 3] }, tooltip: false },
            { type: 'lineY', data: [{ y: st.ensure }], encode: { y: 'y' }, style: { stroke: '#F53F3F', lineDash: [4, 3] }, tooltip: false },
          ],
        },
      }
    }
    if (popup.kind === 'gate' || popup.kind === 'pump') {
      const arr = popup.kind === 'gate' ? (simBundle.gateResults || []) : (simBundle.pumpResults || [])
      const obj = arr.find((x) => x.key === popup.key)
      if (!obj) return null
      const timeMap = {}
      obj.series.forEach((pt) => { timeMap[pt.relHour] = pt.short })
      const data = obj.series.filter((pt) => pt.relHour >= 0).map((pt) => ({ h: pt.relHour, v: pt.flow, t: pt.short }))
      return {
        title: obj.name,
        tag: popup.kind === 'gate' ? `最大过闸 ${obj.maxFlow} m³/s` : `最大抽排 ${obj.maxFlow} m³/s`,
        tagColor: 'arcoblue',
        kpis: popup.kind === 'gate'
          ? [
            { label: '最大过闸流量', val: `${obj.maxFlow} m³/s` },
            { label: '有效自排时长', val: `${obj.drainHrs} 小时` },
            { label: '累计自排量', val: `${obj.totalVol} 万m³` },
          ]
          : [
            { label: '最大抽排流量', val: `${obj.maxFlow} m³/s` },
            { label: '累计开机时长', val: `${obj.runHrs} 小时` },
            { label: '累计强排量', val: `${obj.totalVol} 万m³` },
          ],
        spec: {
          type: 'view',
          paddingLeft: 48, paddingRight: 16, paddingTop: 10, paddingBottom: 26,
          axis: { x: { title: false, labelFormatter: (v) => timeMap[Number(v)] ? timeMap[Number(v)].slice(0, 11) : '' }, y: { title: '流量(m³/s)' } },
          interaction: { tooltip: { shared: true } },
          children: [
            { type: 'area', data, encode: { x: 'h', y: 'v' }, style: { fill: popup.kind === 'gate' ? '#009A29' : '#722ED1', fillOpacity: 0.16 }, tooltip: false },
            { type: 'line', data, encode: { x: 'h', y: 'v' }, style: { stroke: popup.kind === 'gate' ? '#009A29' : '#722ED1', lineWidth: 2.2, lineDash: [6, 4] }, tooltip: { title: 't', items: [{ field: 'v', name: popup.kind === 'gate' ? '过闸流量' : '抽排流量', valueFormatter: (v) => `${v} m³/s` }] } },
          ],
        },
      }
    }
    return null
  }

  global.Forecast2MakerShared = {
    RES_BASIN_META,
    ZONE_AREA_MAP,
    FALLBACK_RIVER_ZONES,
    fmtStamp,
    fmtShort,
    loadZoneWeights,
    buildHourlyRainSeries,
    buildStep1ZoneSeries,
    buildStep1Groups,
    buildStep1RainFlowSpec,
    buildStep2ChartSpec,
    buildExpertPopupDetail,
  }
})(window)
