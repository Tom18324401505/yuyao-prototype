/**
 * 预报调度 2.0 · 成果诊断中心
 * - Tab 1 全流域态势地图：本地 Leaflet + 余姚市界裁剪 + 全要素专题图层(对齐一键模式) + 点击弹窗 AntV G2 v5 趋势分析
 * - Tab 2 水库群调洪与六维统计：共用时间轴对齐的水文三联图（G2 v5）+ 分阶段调度建议/出入库表/联合调度下游错峰图 + 分期六维矩阵(含联合合计)
 * - Tab 3 平原纵剖面与站闸泵潮堤：G2 v5 姚江左右岸纵剖面 + 感潮闸门水位差与过闸流量/启闭时刻双联图 + 全闸站对齐卡片 + 重点水闸/重点泵站调度参数与流量启闭图
 * - Tab 4 精度与物理健康诊断 & Tab 5 入参快照溯源（全链路数据对齐 + 图表可视化 + 对比参照差异高亮）
 */
;(function () {
  const S = window.Forecast2Store
  const R = window.Forecast2ReplayStore || null
  const P = window.DispatchPreset || null
  const M = window.Forecast2MapShared || {}
  const DIAG_PAGE_CFG = window.Forecast2DiagnosisPage || {
    pageKey: 'forecast2/diagnosis',
    title: '调度优化',
    pageFile: 'forecast2-diagnosis.html',
  }
  const PLAIN_TABS = ['river', 'gate', 'pump', 'tide', 'levee']
  const OBSERVED_REF_ID = '__OBSERVED__'

  // 根据当前预报方案的时间段，构建同时间轴对齐的「历史实况数据包」（0~obsHorizon 为实测值，超出已到报时段不伪造未来数据）
  function buildObservedBundleFrom(bundle, task, run) {
    if (!bundle) return null
    const times = Array.isArray(bundle.times) ? bundle.times : []
    const leadHours = Number((task && task.leadHours) || 72)
    const obsHorizon = Number(bundle.obsHorizon != null ? bundle.obsHorizon : Math.min(leadHours, 36))
    let obsEndIdx = 0
    times.forEach((t, i) => {
      if (Number(t.relHour) <= obsHorizon) obsEndIdx = i
    })
    const t0Pt = times.find((t) => Number(t.relHour) === 0) || times[0]
    const obsEndPt = times[obsEndIdx] || t0Pt

    // 1. 骨干水库实测序列与统计（严格基于 0~obsHorizon 实测区间重算极值）
    const reservoirs = (bundle.reservoirs || []).map((r) => {
      let cumRain = 0
      let maxLevel = -Infinity
      let maxLevelTime = ''
      let outflowPeak = 0
      let inflowPeak = 0
      let obsCount = 0
      const series = (r.series || []).map((p) => {
        const h = Number(p.relHour)
        const avail = h <= obsHorizon
        if (avail) {
          const lv = p.observedLevel != null ? Number(p.observedLevel) : Number(p.level)
          const rn = p.obsRain != null ? Number(p.obsRain) : Number(p.rain || 0)
          const inf = p.obsInflow != null ? Number(p.obsInflow) : Number(p.inflow || 0)
          const out = p.obsOutflow != null ? Number(p.obsOutflow) : Number(p.outflow || 0)
          if (h > 0 && Number.isFinite(rn)) cumRain = S.round(cumRain + rn, 2)
          if (h >= 0) {
            obsCount += 1
            if (Number.isFinite(lv) && lv > maxLevel) { maxLevel = lv; maxLevelTime = p.short || p.time || '' }
            if (Number.isFinite(out) && out > outflowPeak) outflowPeak = out
            if (Number.isFinite(inf) && inf > inflowPeak) inflowPeak = inf
          }
          return {
            ...p,
            level: lv,
            rain: rn,
            cumRain,
            inflow: inf,
            outflow: out,
            obsAvailable: true,
          }
        }
        return {
          ...p,
          level: null,
          rain: null,
          cumRain,
          inflow: null,
          outflow: null,
          obsAvailable: false,
        }
      })
      if (!Number.isFinite(maxLevel)) {
        const fb = series[obsEndIdx] || series[0]
        maxLevel = Number((fb && fb.level) || (r.stats && r.stats.maxLevel) || 0)
        maxLevelTime = (fb && fb.short) || (r.stats && r.stats.maxLevelTime) || ''
      }
      const riskStatus = M.reservoirLevelStatus
        ? M.reservoirLevelStatus(r.spec, maxLevel).label
        : (maxLevel >= Number(r.spec.designLevel || 999) ? '超设计' : (maxLevel >= Number(r.spec.floodLimit || 999) ? '超汛限' : '正常'))
      return {
        ...r,
        series,
        advices: [],
        stats: {
          ...(r.stats || {}),
          maxLevel: S.round(maxLevel, 2),
          maxLevelTime,
          outflowPeak: S.round(outflowPeak, 1),
          inflowPeak: S.round(inflowPeak, 1),
          areaRain: S.round(cumRain, 1),
          riskStatus,
          obsCount,
        },
      }
    })

    // 2. 全市逐小时实测面雨量（按四大水库实测/预报雨量比值换算，严格截至 obsHorizon）
    let obsCityCum = 0
    const cityRainSeries = (bundle.cityRainSeries || []).map((p, i) => {
      const h = Number(p.relHour)
      if (h < 0) return { ...p, obsAvailable: true }
      if (h === 0) return { ...p, rain: 0, cumRain: 0, obsAvailable: true }
      if (h <= obsHorizon) {
        let fcSum = 0
        let obsSum = 0
        ;(bundle.reservoirs || []).forEach((r) => {
          const rp = r.series && r.series[i]
          if (!rp) return
          if (Number.isFinite(Number(rp.rain))) fcSum += Number(rp.rain)
          if (rp.obsRain != null && Number.isFinite(Number(rp.obsRain))) obsSum += Number(rp.obsRain)
        })
        const ratio = fcSum > 0.05 && obsSum > 0 ? Math.max(0.55, Math.min(1.35, obsSum / fcSum)) : 0.92
        const obsRn = S.round(Math.max(0, Number(p.rain || 0) * ratio), 2)
        obsCityCum = S.round(obsCityCum + obsRn, 2)
        return { ...p, rain: obsRn, cumRain: obsCityCum, obsAvailable: true }
      }
      return { ...p, rain: null, cumRain: obsCityCum, obsAvailable: false }
    })

    // 3. 河道水位站 & 全量水位站实测过程
    const mapObservedStation = (st) => {
      if (!st) return st
      let maxLevel = -Infinity
      let maxTime = ''
      let overWarnHrs = 0
      let overEnsureHrs = 0
      const series = (st.series || []).map((p) => {
        const h = Number(p.relHour)
        if (h <= obsHorizon) {
          const lv = p.observed != null ? Number(p.observed) : Number(p.level)
          const fl = p.obsFlow != null ? Number(p.obsFlow) : (p.flow != null ? Number(p.flow) : null)
          if (h >= 0 && Number.isFinite(lv)) {
            if (lv > maxLevel) { maxLevel = lv; maxTime = p.short || p.time || '' }
            if (st.warn != null && lv >= Number(st.warn)) overWarnHrs += 1
            if (st.ensure != null && lv >= Number(st.ensure)) overEnsureHrs += 1
          }
          return { ...p, level: lv, flow: fl, obsAvailable: true }
        }
        return { ...p, level: null, flow: null, obsAvailable: false }
      })
      if (!Number.isFinite(maxLevel)) {
        const fb = series[obsEndIdx] || series[0]
        maxLevel = Number((fb && fb.level) || st.maxLevel || 0)
        maxTime = (fb && fb.short) || st.maxTime || ''
      }
      const status = (st.ensure != null && maxLevel >= Number(st.ensure))
        ? '超保证'
        : ((st.warn != null && maxLevel >= Number(st.warn)) ? '超警戒' : '正常')
      return {
        ...st,
        series,
        maxLevel: S.round(maxLevel, 2),
        maxTime,
        overWarnHrs,
        overEnsureHrs,
        status,
      }
    }
    const riverStations = (bundle.riverStations || []).map(mapObservedStation)
    const allWaterLevelStations = (bundle.allWaterLevelStations || []).map(mapObservedStation)
    const focusStations = (bundle.focusStations || []).map(mapObservedStation)

    // 4. 重点水闸实测工情
    const gateResults = (bundle.gateResults || []).map((g) => {
      let drainHrs = 0
      let maxFlow = 0
      let totalVol = 0
      let innerPeak = -Infinity
      let innerPeakTime = ''
      const series = (g.series || []).map((p) => {
        const h = Number(p.relHour)
        if (h <= obsHorizon) {
          const inner = p.obsInner != null ? Number(p.obsInner) : Number(p.inner)
          const outer = p.obsOuter != null ? Number(p.obsOuter) : Number(p.outer)
          const isOpen = p.obsIsOpen != null ? Boolean(p.obsIsOpen) : Boolean(p.isOpen)
          const openHoles = p.obsOpenHoles != null ? Number(p.obsOpenHoles) : Number(p.openHoles || 0)
          const opening = p.obsOpening != null ? Number(p.obsOpening) : Number(p.opening || 0)
          const flow = p.obsFlow != null ? Number(p.obsFlow) : Number(p.flow || 0)
          if (h >= 0) {
            if (Number.isFinite(inner) && inner > innerPeak) { innerPeak = inner; innerPeakTime = p.short || '' }
            if (isOpen) {
              drainHrs += 1
              if (flow > maxFlow) maxFlow = flow
              totalVol += flow * 0.36
            }
          }
          return { ...p, inner, outer, isOpen, openHoles, opening, flow, state: p.obsState || (isOpen ? '实测开闸' : '实测闭闸'), obsAvailable: true }
        }
        return { ...p, inner: null, outer: null, isOpen: false, openHoles: 0, opening: 0, flow: null, state: '待实测', obsAvailable: false }
      })
      if (!Number.isFinite(innerPeak)) {
        const fb = series[obsEndIdx] || series[0]
        innerPeak = Number((fb && fb.inner) || g.innerPeak || 0)
        innerPeakTime = (fb && fb.short) || g.innerPeakTime || ''
      }
      return {
        ...g,
        series,
        drainHrs,
        maxFlow: S.round(maxFlow, 1),
        totalVol: S.round(totalVol, 0),
        innerPeak: S.round(innerPeak, 2),
        innerPeakTime,
      }
    })

    // 5. 重点泵站实测工情
    const pumpResults = (bundle.pumpResults || []).map((p) => {
      let runHrs = 0
      let maxFlow = 0
      let totalVol = 0
      let peakUnits = 0
      let inPeak = -Infinity
      let inPeakTime = ''
      const series = (p.series || []).map((pt) => {
        const h = Number(pt.relHour)
        if (h <= obsHorizon) {
          const level = pt.obsLevel != null ? Number(pt.obsLevel) : Number(pt.level)
          const units = pt.obsUnits != null ? Number(pt.obsUnits) : Number(pt.units || 0)
          const flow = pt.obsFlow != null ? Number(pt.obsFlow) : Number(pt.flow || 0)
          if (h >= 0) {
            if (Number.isFinite(level) && level > inPeak) { inPeak = level; inPeakTime = pt.short || '' }
            if (units > 0) {
              runHrs += 1
              if (units > peakUnits) peakUnits = units
              if (flow > maxFlow) maxFlow = flow
              totalVol += flow * 0.36
            }
          }
          return { ...pt, level, units, flow, state: pt.obsState || (units > 0 ? `实测运行 ${units}台` : '实测停机'), obsAvailable: true }
        }
        return { ...pt, level: null, units: 0, flow: null, state: '待实测', obsAvailable: false }
      })
      if (!Number.isFinite(inPeak)) {
        const fb = series[obsEndIdx] || series[0]
        inPeak = Number((fb && fb.level) || p.inPeak || 0)
        inPeakTime = (fb && fb.short) || p.inPeakTime || ''
      }
      return {
        ...p,
        series,
        runHrs,
        peakUnits,
        maxFlow: S.round(maxFlow, 1),
        totalVol: S.round(totalVol, 0),
        inPeak: S.round(inPeak, 2),
        inPeakTime,
      }
    })

    // 6. 潮位站实测潮位与自排窗口
    const tideStations = (bundle.tideStations || []).map((td) => {
      let maxTide = -Infinity
      let maxTideTime = ''
      let drainHrs = 0
      let backwaterHrs = 0
      const windows = []
      let curWin = null
      const series = (td.series || []).map((pt) => {
        const h = Number(pt.relHour)
        if (h <= obsHorizon) {
          const total = pt.obsTide != null ? Number(pt.obsTide) : Number(pt.total)
          const innerLevel = pt.obsInner != null ? Number(pt.obsInner) : (pt.innerLevel != null ? Number(pt.innerLevel) : null)
          if (h >= 0) {
            if (Number.isFinite(total) && total > maxTide) { maxTide = total; maxTideTime = pt.short || '' }
            const canDrain = innerLevel != null ? innerLevel > total : total < 2.2
            if (canDrain) drainHrs += 1
            else backwaterHrs += 1
            const wType = canDrain ? 'drain' : 'backwater'
            if (!curWin || curWin.type !== wType) {
              if (curWin) windows.push(curWin)
              curWin = { type: wType, start: pt.short || '', end: pt.short || '', hours: 1 }
            } else {
              curWin.end = pt.short || ''
              curWin.hours += 1
            }
          }
          return { ...pt, total, innerLevel, obsAvailable: true }
        }
        return { ...pt, total: null, innerLevel: null, obsAvailable: false }
      })
      if (curWin) windows.push(curWin)
      if (!Number.isFinite(maxTide)) {
        const fb = series[obsEndIdx] || series[0]
        maxTide = Number((fb && fb.total) || td.maxTide || 0)
        maxTideTime = (fb && fb.short) || td.maxTideTime || ''
      }
      return {
        ...td,
        series,
        maxTide: S.round(maxTide, 2),
        maxTideTime,
        drainHrs,
        backwaterHrs,
        windows,
      }
    })

    // 7. 堤防风险实测重评
    const leveeSegments = (bundle.leveeSegments || []).map((lv) => {
      const st = riverStations.find((s) => s.key === lv.stationKey) || riverStations[0]
      const maxLevel = st ? st.maxLevel : lv.maxLevel
      const maxTime = st ? st.maxTime : lv.maxTime
      const meta = M.leveeRiskMeta
        ? M.leveeRiskMeta(maxLevel, lv.warn, lv.ensure, lv.minCrest)
        : { risk: lv.risk, color: lv.riskColor, tagColor: lv.riskTagColor, ruleText: lv.riskRule }
      return {
        ...lv,
        maxLevel,
        maxTime,
        freeboard: S.round(lv.minCrest - maxLevel, 2),
        risk: meta.risk || lv.risk,
        riskColor: meta.color || lv.riskColor,
        riskTagColor: meta.tagColor || lv.riskTagColor,
        riskRule: meta.ruleText || lv.riskRule,
      }
    })

    return {
      ...bundle,
      isObservedBundle: true,
      obsHorizon,
      leadHours,
      obsEndIdx,
      obsStartShort: (t0Pt && t0Pt.short) || '',
      obsEndShort: (obsEndPt && obsEndPt.short) || '',
      cityRainTotal: S.round(obsCityCum, 1),
      cityRainSeries,
      reservoirs,
      riverStations,
      allWaterLevelStations,
      focusStations,
      gateResults,
      pumpResults,
      tideStations,
      leveeSegments,
    }
  }
  const WATCH_KEY = 'yy.forecast2.watch.v1'
  const ROLL_STATION_OPTIONS = [
    { key: 'st-yy', name: '余姚站', kind: '河道水位站', defaultLevel: 2.10, warnLevel: 2.10 },
    { key: 'st-zt', name: '丈亭站', kind: '河道水位站', defaultLevel: 2.00, warnLevel: 2.00 },
    { key: 'st-zb', name: '渚北站', kind: '河道水位站', defaultLevel: 2.10, warnLevel: 2.10 },
    { key: 'st-dts', name: '低塘上', kind: '河道水位站', defaultLevel: 2.10, warnLevel: 2.10 },
    { key: 'st-lss', name: '临山上', kind: '河道水位站', defaultLevel: 2.10, warnLevel: 2.10 },
    { key: 'st-ysq', name: '永思桥', kind: '河道水位站', defaultLevel: 2.70, warnLevel: 2.70 },
    { key: 'st-jjd', name: '菁江渡', kind: '河道水位站', defaultLevel: 2.10, warnLevel: 2.10 },
    { key: 'st-kfq', name: '开丰桥', kind: '河道水位站', defaultLevel: 2.10, warnLevel: 2.10 },
    { key: 'st-ssz', name: '蜀山闸上', kind: '河道水位站', defaultLevel: 2.10, warnLevel: 2.10 },
    { key: 'st-hmd', name: '河姆渡', kind: '河道水位站', defaultLevel: 2.00, warnLevel: 2.00 },
    { key: 'res-smh', name: '四明湖水库', kind: '水库水位站', defaultLevel: 15.28, warnLevel: 15.28 },
    { key: 'res-lh', name: '梁辉水库', kind: '水库水位站', defaultLevel: 41.50, warnLevel: 41.50 },
    { key: 'res-lb', name: '陆埠水库', kind: '水库水位站', defaultLevel: 46.19, warnLevel: 46.19 },
    { key: 'res-sxk', name: '双溪口水库', kind: '水库水位站', defaultLevel: 60.10, warnLevel: 60.10 },
  ]
  const DEFAULT_WATCH_POLICY = {
    enabled: true,
    routineIntervalHours: 6,
    eventIntervalHours: 3,
    defaultScope: 'coupled',
    defaultLeadHours: 72,
    triggerHourly: true,
    triggerByRain: true,
    rain1hThreshold: 15,
    rain3hThreshold: 30,
    triggerByDeviation: true,
    levelDevThreshold: 0.20,
    flowDevThresholdPct: 20,
    triggerByStationLevel: true,
    stationLevelRules: [
      { id: 'slr-1', stationKey: 'st-yy', stationName: '余姚站', threshold: 2.10 },
    ],
    primaryRainSource: '宁波气象',
    backupRainSource: '浙江气象',
    autoFallbackRain: true,
    missingWaterFallback: 'preset_default',
    failFallbackMode: 'keep_last_valid',
    validHours: 6,
  }
  function formatRollStamp(date) {
    const pad = (v) => String(v).padStart(2, '0')
    return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())} ${pad(date.getHours())}:${pad(date.getMinutes())}`
  }
  function parseRollTs(str) {
    const ms = Date.parse(String(str || '2026-08-10 18:00').replace(' ', 'T'))
    return Number.isFinite(ms) ? ms : Date.parse('2026-08-10T18:00:00')
  }
  function fmtRollStamp(ms) { return formatRollStamp(new Date(ms)) }
  function fmtRollShort(str) {
    const s = String(str || '')
    return s.length >= 16 ? s.slice(5, 16) : s
  }
  function buildSeedRollIssuesForEvent(ev) {
    const evId = ev ? ev.id : 'ty-5'
    const evName = ev ? ev.name : '烟花'
    if (evId === 'ty-5') {
      return [
        { id: 'ROLL-0810-0000', eventId: 'ty-5', t0: '2026-08-10 00:00', leadHours: 72, triggerLabel: '整点定时滚动', rainSource: '宁波气象', rainTotalMm: 102.6, status: 'success', taskId: 'T-20260810-1800', runId: 'AUTO-1800' },
        { id: 'ROLL-0810-1800', eventId: 'ty-5', t0: '2026-08-10 18:00', leadHours: 72, triggerLabel: '场次加密滚动', rainSource: '宁波气象', rainTotalMm: 128.4, status: 'success', taskId: 'T-20260810-1800', runId: 'AUTO-1800' },
      ]
    }
    const baseMs = parseRollTs((ev && ev.startTime) || '2026-08-10 08:00')
    return [0, 6].map((off, idx) => ({
      id: `ROLL-${evId}-${idx + 1}`,
      eventId: evId,
      t0: fmtRollStamp(baseMs + off * 3600000),
      leadHours: 72,
      triggerLabel: idx === 0 ? '场次建档触发' : '整点定时滚动',
      rainSource: '宁波气象',
      rainTotalMm: S.round(78 + idx * 11.4, 1),
      status: 'success',
      changeNote: `${evName} 滚动基线`,
      taskId: 'T-20260810-1800',
      runId: 'AUTO-1800',
    }))
  }
  function loadWatchStore() {
    try {
      const raw = JSON.parse(localStorage.getItem(WATCH_KEY) || 'null')
      if (raw && raw.policy && raw.issuesByEvent) {
        const merged = { ...S.clone(DEFAULT_WATCH_POLICY), ...raw.policy }
        delete merged.triggerByEvent
        if (!Array.isArray(merged.stationLevelRules) || !merged.stationLevelRules.length) {
          merged.stationLevelRules = S.clone(DEFAULT_WATCH_POLICY.stationLevelRules)
        }
        return {
          policy: merged,
          issuesByEvent: raw.issuesByEvent || {},
        }
      }
    } catch (_) { /* ignore */ }
    return { policy: S.clone(DEFAULT_WATCH_POLICY), issuesByEvent: {} }
  }
  function saveWatchStore(store) {
    try { localStorage.setItem(WATCH_KEY, JSON.stringify(store)) } catch (_) { /* ignore */ }
  }
  const OPT_GATE_PUMP_ORDER = [
    { kind: 'pump', key: 'p-lah' },
    { kind: 'gate', key: 'g-dm' },
    { kind: 'pump', key: 'p-sm' },
    { kind: 'gate', key: 'g-hhs' },
    { kind: 'pump', key: 'p-hqj' },
    { kind: 'gate', key: 'g-hqj' },
    { kind: 'pump', key: 'p-cj' },
    { kind: 'gate', key: 'g-cj' },
    { kind: 'pump', key: 'p-sy' },
    { kind: 'gate', key: 'g-sy' },
    { kind: 'gate', key: 'g-tm' },
    { kind: 'pump', key: 'p-tjl' },
    { kind: 'gate', key: 'g-tjl' },
    { kind: 'gate', key: 'g-lhp' },
    { kind: 'gate', key: 'g-yj' },
  ]
  const query = new URLSearchParams(location.search)

  const MAP_HOME = M.MAP_HOME || { center: [30.032, 121.185], zoom: 11 }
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
  const DIAG_GEO = M.GEO || { reservoirs: {}, rivers: {}, gates: {}, pumps: {}, tides: {}, mainRiverLine: [], tributaries: [], roads: [], leveeLines: {}, zones: [] }
  const DIAG_LAYER_ITEMS = M.DIAG_LAYER_ITEMS || []
  const RAINFALL_LEGEND_ITEMS = M.RAINFALL_LEGEND_ITEMS || []
  const HYDRO_ICON_GREEN = M.HYDRO_ICON_GREEN || '#009A29'
  const HYDRO_ICON_STOP = M.HYDRO_ICON_STOP || '#3491FA'

  const ACTION_OPTIONS = ['维持现状', '预泄腾库', '拦洪蓄水', '限泄', '退水', '回蓄']

  // 概览统计「河道水情」重点关注的 5 处水位站（与业务重点监测清单一致）
  const FOCUS_RIVER_STATIONS = [
    { key: 'st-yy', wlKey: 'wl-yy', name: '余姚站', shortName: '余姚' },
    { key: 'st-zt', wlKey: 'wl-zt', name: '丈亭站', shortName: '丈亭' },
    { key: 'wl-zb', wlKey: 'wl-zb', name: '渚北站', shortName: '渚北' },
    { key: 'wl-dts', wlKey: 'wl-dts', name: '低塘上站', shortName: '低塘上' },
    { key: 'wl-lss', wlKey: 'wl-lss', name: '临山上站', shortName: '临山上' },
  ]

  const RUN_STATUS_META = {
    submitted: { label: '已提交', color: 'cyan' },
    queued: { label: '已提交', color: 'cyan' },
    running: { label: '计算中', color: 'arcoblue' },
    success: { label: '计算成功', color: 'green' },
    failed: { label: '计算失败', color: 'red' },
    draft: { label: '试算草稿', color: 'orange' },
  }

  function getRunStatusMeta(status) {
    if (!status) return null
    return RUN_STATUS_META[status] || { label: String(status), color: 'gray' }
  }

  function resolveRiverStation(bundle, key, allowFallback = true) {
    if (!bundle) return null
    const rivers = bundle.riverStations || []
    const direct = rivers.find((s) => s.key === key || s.wlKey === key)
    if (direct) return direct
    const allWl = bundle.allWaterLevelStations || []
    const wl = allWl.find((w) => w.key === key || w.wlKey === key || (w.stationKey && w.stationKey === key))
    const allProf = Object.values(bundle.profileBranches || {}).flatMap((b) => (b && b.sections) || [])
    const profHit = allProf.find((p) => p && (p.queryKey === key || p.wlKey === key))
    if (wl) {
      if (wl.stationKey) {
        const rep = rivers.find((s) => s.key === wl.stationKey)
        if (rep) return rep
      }
      const baseRep = profHit && profHit.stationKey ? rivers.find((s) => s.key === profHit.stationKey) : null
      const offset = profHit ? Number(profHit.offset || 0) : 0
      const series = baseRep && Array.isArray(baseRep.series)
        ? baseRep.series.map((p) => ({
          ...p,
          level: S.round(Number(p.level) + offset, 2),
          observed: p.observed != null ? S.round(Number(p.observed) + offset, 2) : null,
        }))
        : (Array.isArray(wl.series) ? wl.series : [])
      const fcPts = series.filter((p) => Number(p.relHour) >= 0)
      const evalPts = fcPts.length ? fcPts : series
      let maxLevel = -Infinity
      let maxTime = ''
      let overWarnHrs = 0
      let overEnsureHrs = 0
      const warn = wl.warn != null && Number.isFinite(Number(wl.warn)) ? Number(wl.warn) : (profHit && profHit.warn != null ? Number(profHit.warn) : null)
      const ensure = wl.ensure != null && Number.isFinite(Number(wl.ensure)) ? Number(wl.ensure) : (profHit && profHit.ensure != null ? Number(profHit.ensure) : null)
      evalPts.forEach((p) => {
        const lv = Number(p.level)
        if (Number.isFinite(lv)) {
          if (lv > maxLevel) { maxLevel = lv; maxTime = p.short || p.time || '' }
          if (warn != null && lv >= warn) overWarnHrs += 1
          if (ensure != null && lv >= ensure) overEnsureHrs += 1
        }
      })
      if (!Number.isFinite(maxLevel)) maxLevel = Number(wl.initLevel || 0)
      const status = (ensure != null && maxLevel >= ensure)
        ? '超保证'
        : (warn != null && maxLevel >= warn) ? '超警戒' : '正常'
      const rawName = String((profHit && profHit.name) || wl.name || key)
      return {
        key: wl.key,
        wlKey: wl.wlKey || wl.key,
        name: rawName.endsWith('站') ? rawName : `${rawName}站`,
        stationCode: (profHit && profHit.stationCode) || wl.code || String(wl.key || '').toUpperCase(),
        sectionCode: (profHit && profHit.sectionCode) || wl.sectionCode || '—',
        warn,
        ensure,
        crestLeft: profHit && profHit.crestL != null ? Number(profHit.crestL) : null,
        crestRight: profHit && profHit.crestR != null ? Number(profHit.crestR) : null,
        bed: profHit && profHit.bed != null ? Number(profHit.bed) : -1.5,
        initLevel: series[0] ? Number(series[0].level) : (wl.initLevel != null ? Number(wl.initLevel) : null),
        maxLevel: S.round(maxLevel, 2),
        maxTime,
        overWarnHrs,
        overEnsureHrs,
        status,
        series,
        isExtended: true,
      }
    }
    return allowFallback ? (rivers[0] || null) : null
  }

  // 水库六维统计对比 · 15 项指标数据出处、计算逻辑与联合合计口径（已逐项核对工程档案与模型输出）
  const SIX_DIM_METRIC_DOCS = [
    {
      key: 'riskStatus',
      group: '1. 防洪安全与约束',
      name: '水库风险状态',
      shortSource: '模型演算水位 + 工程档案(汛限/设计水位)',
      fullSource: '水库调洪模型逐时预报库水位；工程档案《水库基本属性》汛限水位(floodLimitLevel)、设计洪水位(designFloodLevel)',
      formula: '统计时段最高库水位 Zmax ≥ 设计洪水位 →「超设计」；Zmax > 汛限水位 →「超汛限」；其余 →「正常」',
      jointRule: '取参与计算各库中的最高风险等级（超设计 > 超汛限 > 正常）',
    },
    {
      key: 'overFloodLimit',
      group: '1. 防洪安全与约束',
      name: '超汛限幅度 / 历时',
      shortSource: '模型演算水位 + 工程档案(汛限水位)',
      fullSource: '模型逐时预报库水位 Z(t)；工程档案《水库基本属性》汛限水位 Z汛限(floodLimitLevel)',
      formula: '超汛限幅度 = max(Z(t) - Z汛限)；超限历时 = 统计时段内满足 Z(t) > Z汛限 的小时数累计（步长 1h）',
      jointRule: '统计存在超汛限水库座数（如「3 库超汛限」或「均未超限」）',
    },
    {
      key: 'marginToFloodHigh',
      group: '1. 防洪安全与约束',
      name: '距防洪高水位余量（m）',
      shortSource: '模型演算水位 + 工程档案(防洪高水位)',
      fullSource: '模型统计时段最高库水位 Zmax；工程档案《水库基本属性》防洪高水位 Z防洪高(floodControlHighLevel)',
      formula: '安全余量 = Z防洪高 - Zmax（正值表示仍有安全余量，负值表示已超防洪高水位）',
      jointRule: '取参与计算各库中的最小安全余量 min(Z防洪高 - Zmax)，暴露最薄弱水库',
    },
    {
      key: 'overSafeDischarge',
      group: '1. 防洪安全与约束',
      name: '超下游安全泄量 / 历时',
      shortSource: '模型出库流量 + 工程档案(下游安全泄量)',
      fullSource: '模型逐时出库流量 Q出(t)；工程档案《水库基本属性》下游河道安全泄量 Q安全(downstreamSafeDischarge)',
      formula: '超限幅度 = max(Q出(t) - Q安全)；超限历时 = 统计时段内满足 Q出(t) > Q安全 的小时数累计',
      jointRule: '统计存在超下游安全泄量水库座数（如「1 库超限」或「均未超限」）',
    },
    {
      key: 'checkSummary',
      group: '1. 防洪安全与约束',
      name: '控运-规程校核汇总',
      shortSource: '工程档案(控运计划/规程) + 模型成果',
      fullSource: '工程档案最新年份《控运计划》及《水库特征约束》（防洪高/汛限/安全泄量/降率上限 levelChangeRateLimit）；注：生态基流下限 ≥2.5 m³/s 为防洪调度通用校验常数',
      formula: '按所选分期逐项比对防洪高水位、分期汛限水位、下游安全泄量、库水位最大降率（及后期保供目标），汇总超限/待核/通过项数',
      jointRule: '累加各参与水库的超限项数与通过项数',
    },
    {
      key: 'startEndLevel',
      group: '2. 过程状态',
      name: '起调 / 期末水位 & 变幅（m）',
      shortSource: '水雨情实测初态 + 模型演算水位',
      fullSource: '起报时刻取自水雨情实测初态（或入参自定义起调水位）及分期首末时刻模型预报库水位 Z始、Z末',
      formula: '水位变幅 ΔZ = Z末 - Z始（正值表示蓄水抬升，负值表示腾库降低）',
      jointRule: '各库高程基准区段不同，水位不可直接相加，联合列以「—」表示',
    },
    {
      key: 'storageChange',
      group: '2. 过程状态',
      name: '蓄变量 / 腾库量（万m³）',
      shortSource: '模型演算水位 + 工程档案(Z-V 特征曲线)',
      fullSource: '统计时段首末库水位 Z始、Z末；工程档案《特征曲线》水位-库容曲线（Z-V 分段线性插值）',
      formula: '蓄变量 ΔV = V(Z末) - V(Z始)（正值为净蓄水拦洪量，负值为净腾库泄水量）',
      jointRule: '各参与水库 ΔV 直接求和 ΣΔV（反映水库群总拦蓄或总腾库规模）',
    },
    {
      key: 'maxLevel',
      group: '3. 极值特征',
      name: '最高库水位（m / 出现时刻）',
      shortSource: '水库调洪模型逐时预报成果',
      fullSource: '当前方案水库调洪演算输出的逐小时库水位过程 Z(t)',
      formula: 'Zmax = max(Z(t))，并记录首次达到该最高库水位对应的预报时刻',
      jointRule: '各库高程不可叠加，联合列以「—」表示',
    },
    {
      key: 'peakFlow',
      group: '3. 极值特征',
      name: '入库洪峰 / 最大出库（m³/s）',
      shortSource: '产汇流模型入库 + 调洪模型出库',
      fullSource: '流域产汇流模型计算的逐时入库流量 Q入(t)；水库调洪模型演算的逐时出库流量 Q出(t)',
      formula: '单库取统计时段内峰值 max(Q入(t)) 与 max(Q出(t))',
      jointRule: '按同一时刻同步叠加四库入库/出库流量过程后再取峰值 max(ΣQ(t))，而非各库非同时峰简单相加',
    },
    {
      key: 'volumeBalance',
      group: '4. 水量与削峰',
      name: '来水量 / 累计出库 / 净入库（万m³）',
      shortSource: '产汇流与调洪模型逐时流量过程',
      fullSource: '模型逐小时入库流量 Q入(t) 与出库流量 Q出(t)（步长 Δt = 1h）',
      formula: '梯形积分：W = Σ[(Q(t)+Q(t-1))/2 × 0.36]（1 m³/s × 3600s = 0.36 万m³）；净入库 = 来水量 - 累计出库',
      jointRule: '各参与水库来水量、累计出库量、净入库量分别求和',
    },
    {
      key: 'peakReduction',
      group: '4. 水量与削峰',
      name: '削峰流量 / 削峰率 / 错峰滞后',
      shortSource: '模型入库与出库流量过程推导',
      fullSource: '统计时段入库洪峰 Q入max 及其峰现时刻 T入峰；最大出库 Q出max 及其峰值平台中点时刻 T出峰',
      formula: '削峰流量 = Q入max - Q出max；削峰率 = (Q入max - Q出max) / Q入max × 100%；错峰滞后 = max(0, T出峰 - T入峰)',
      jointRule: '基于四库同步叠加后的入库总过程与出库总过程，按相同公式计算联合削峰流量、削峰率与错峰时长',
    },
    {
      key: 'areaRain',
      group: '5. 降雨与涨落',
      name: '库区面雨量 / 最大1h雨量（mm）',
      shortSource: '方案降雨边界 + 工程档案(集雨面积)',
      fullSource: '预报任务锁定的库区逐小时面雨量 P(t)；工程档案《水库基本属性》坝址以上集雨面积 A(catchmentArea)',
      formula: '库区面雨量 = ΣP(t)；最大1h雨量 = max(P(t))',
      jointRule: '总面雨量按各库集雨面积加权平均 Σ(P_i × A_i) / ΣA_i；最大1h雨量取各库最大值',
    },
    {
      key: 'riseFallRate',
      group: '5. 降雨与涨落',
      name: '最大1h/3h涨幅 · 最大涨/降率',
      shortSource: '水库调洪模型逐时水位过程',
      fullSource: '当前方案逐小时预报库水位序列 Z(t)（用于复核大坝边坡抗滑稳定降速约束）',
      formula: '最大1h涨幅 = max(Z(t)-Z(t-1))；最大3h涨幅 = max(Z(t)-Z(t-3))；最大涨/降率 = max(±[Z(t)-Z(t-1)]) (m/h)',
      jointRule: '反映单库大坝边坡安全特性，各库不可合并，联合列以「—」表示',
    },
    {
      key: 'rainCapacity',
      group: '6. 可纳雨量与保供',
      name: '距超汛限 / 超设计可纳雨量（mm）',
      shortSource: '模型最高水位 + 工程档案(Z-V/集雨面积/径流系数)',
      fullSource: '模型最高库水位对应库容 V峰；工程档案 Z-V 曲线(V汛限/V设计)、集雨面积 A(km²)、径流系数 α(runoffCoefficient)',
      formula: '若 Zmax 未越限，剩余纳雨量 P = [(V特征 - V峰) / A × 10] / α（mm）；若 Zmax 已达或超过特征水位则显示「已越限」',
      jointRule: '各库集雨区与径流系数独立，联合列以「—」表示',
    },
    {
      key: 'supplyDays',
      group: '6. 可纳雨量与保供',
      name: '期末可用保供天数（d）',
      shortSource: '模型期末库容 + 工程档案(死库容/日供水能力)',
      fullSource: '模型统计时段期末库容 V末；工程档案《水库基本属性》死水位(deadWaterLevel)、死库容 V死(deadCapacity)与日供水能力 Q日供(dailySupplyCapacity，万m³/d)',
      formula: '若期末水位 < 死水位显示「低于死水位」；否则 保供天数 = round(max(0, V末 - V死) / Q日供)',
      jointRule: '取参与计算各库中的最短保供天数 min(保供天数)，突出供水短板水库',
    },
  ]
  const SIX_DIM_METRIC_MAP = SIX_DIM_METRIC_DOCS.reduce((acc, item) => {
    acc[item.key] = item
    return acc
  }, {})

  function filterSeriesByStep(series, stepHours) {
    const step = Math.max(1, Number(stepHours || 1))
    if (step === 1 || !Array.isArray(series)) return series || []
    return series.filter((pt, idx) => Number(pt.relHour) === 0 || idx === series.length - 1 || (Math.abs(Number(pt.relHour)) % step === 0))
  }

  function fmtPeakTime(t) {
    const s = String(t || '').trim()
    if (!s) return '—'
    return (s.length > 11 && /^\d{4}-/.test(s)) ? s.slice(5) : s
  }

  function buildScheduleSummary(series, isActiveFn, flowField, openWord, closeWord) {
    const fc = (series || []).filter((p) => Number(p.relHour) >= 0)
    const segs = []
    let cur = null
    for (let i = 0; i < fc.length; i += 1) {
      const pt = fc[i]
      const active = isActiveFn(pt)
      if (active) {
        const ts = pt.short || fmtPeakTime(pt.time)
        const q = Number(pt[flowField] || 0)
        if (!cur) cur = { start: ts, end: ts, sumFlow: q, count: 1 }
        else {
          cur.end = ts
          cur.sumFlow += q
          cur.count += 1
        }
      } else if (cur) {
        segs.push(cur)
        cur = null
      }
    }
    if (cur) segs.push(cur)
    if (!segs.length) return `全程${closeWord}（0 m³/s）`
    const fmtSeg = (seg) => {
      const avgQ = Math.round(seg.sumFlow / Math.max(1, seg.count))
      return `${seg.start} ${openWord} ~ ${seg.end} ${closeWord}（${avgQ} m³/s）`
    }
    if (segs.length <= 2) return segs.map(fmtSeg).join('；')
    return `${fmtSeg(segs[0])}；${fmtSeg(segs[1])}（共 ${segs.length} 段）`
  }

  const STATION_CAT_META = {
    'river-level': { label: '河道水位站', color: 'arcoblue' },
    rain: { label: '雨量站', color: 'purple' },
    'flow-station': { label: '流量站', color: 'gold' },
    tide: { label: '潮位站', color: 'orange' },
    reservoir: { label: '水库站', color: 'cyan' },
    'gate-pump': { label: '闸泵站', color: 'green' },
  }
  const STATION_POINT_ORDER = ['rain', 'level', 'flow', 'velocity']

  function getMonitoringStationsList() {
    const store = window.MonitoringPrepStore
    if (store && typeof store.loadStations === 'function') {
      const list = store.loadStations([])
      if (Array.isArray(list) && list.length) return list.filter((s) => s && s.deleted !== true)
    }
    return (window.WaterAssetImport && Array.isArray(window.WaterAssetImport.stations))
      ? window.WaterAssetImport.stations
      : []
  }

  function resolveMonitoringStationInfo(code, name, fallbackCatKey) {
    const list = getMonitoringStationsList()
    const cleanCode = String(code || '').trim()
    const cleanName = String(name || '').trim()
    const bareName = cleanName.replace(/站$/, '')
    let record = null
    if (cleanCode) record = list.find((s) => String(s.code || '').trim() === cleanCode) || null
    if (!record && cleanName) {
      record = list.find((s) => s.name === cleanName || s.name === bareName) || null
    }
    let pointTypes = []
    if (record && Array.isArray(record.devices)) {
      const adopted = record.devices.filter((d) => d && d.adopted !== 'no')
      const src = (record.localEdited || adopted.length || !record.devices.length) ? adopted : record.devices
      pointTypes = STATION_POINT_ORDER.filter((tp) => src.some((d) => d.type === tp))
    }
    const cats = []
    const pushCat = (k) => {
      const norm = k === 'mountain-rain' ? 'rain' : k
      if (norm && norm !== 'unknown' && STATION_CAT_META[norm] && cats.indexOf(norm) === -1) cats.push(norm)
    }
    if (record && Array.isArray(record.categories) && (record.localEdited || record.categories.length)) {
      record.categories.forEach(pushCat)
    } else {
      if (fallbackCatKey) pushCat(fallbackCatKey)
      if (record && record.category) pushCat(record.category)
      if (pointTypes.indexOf('rain') !== -1) pushCat('rain')
      if (pointTypes.indexOf('flow') !== -1) pushCat('flow-station')
      if (pointTypes.indexOf('level') !== -1 && cats.indexOf('river-level') === -1 && cats.indexOf('reservoir') === -1 && cats.indexOf('tide') === -1) {
        pushCat('river-level')
      }
    }
    if (!cats.length && fallbackCatKey) pushCat(fallbackCatKey)
    const typeTags = cats.map((k) => {
      const meta = STATION_CAT_META[k]
      return { key: k, text: meta ? meta.label : k, color: (meta && meta.color) || 'arcoblue' }
    })
    return {
      record,
      pointTypes,
      categories: cats,
      typeTags,
      hasRain: cats.indexOf('rain') !== -1 || pointTypes.indexOf('rain') !== -1,
      hasFlow: cats.indexOf('flow-station') !== -1 || pointTypes.indexOf('flow') !== -1,
    }
  }

  function buildStationRainData(cityRainSeries, seedText, obsHorizon, showObserved) {
    const src = Array.isArray(cityRainSeries) ? cityRainSeries : []
    if (!src.length) return { series: [], totalFcRain: 0, maxHourRain: 0, obsTotalRain: 0 }
    let h = 0
    const text = String(seedText || 'station')
    for (let i = 0; i < text.length; i += 1) h = (h * 31 + text.charCodeAt(i)) | 0
    const factor = 0.92 + (Math.abs(h) % 21) * 0.01
    const obsLimit = showObserved ? (obsHorizon != null ? Number(obsHorizon) : 36) : 0
    let cumFc = 0
    let maxHourRain = 0
    let obsTotalRain = 0
    const series = src.map((pt) => {
      const relH = Number(pt.relHour)
      const baseRain = Math.max(0, Number(pt.rain || 0) * factor)
      const rain = S.round(baseRain, 1)
      if (relH > 0) {
        cumFc = S.round(cumFc + rain, 1)
        if (rain > maxHourRain) maxHourRain = rain
      } else if (relH <= 0) {
        obsTotalRain = S.round(obsTotalRain + rain, 1)
      }
      const obsRain = relH <= obsLimit
        ? S.round(Math.max(0, baseRain * (relH <= 0 ? 1 : (0.94 + 0.06 * Math.cos(relH * 0.45)))), 1)
        : null
      return {
        relHour: relH,
        time: pt.time,
        short: pt.short,
        rain,
        obsRain,
        cumRain: relH > 0 ? cumFc : 0,
      }
    })
    return { series, totalFcRain: cumFc, maxHourRain, obsTotalRain }
  }

  function buildStationRainSpec(opts) {
    const { rainData, leadMax, timeMap, pal, showObserved, obsHorizon, curFrameRelHour } = opts
    if (!rainData || !Array.isArray(rainData.series) || !rainData.series.length) return null
    const obsLimit = showObserved ? (obsHorizon != null ? Number(obsHorizon) : 36) : 0
    const barRows = []
    rainData.series.forEach((pt) => {
      if (pt.relHour <= 0) {
        barRows.push({ relHour: pt.relHour, time: pt.short, value: pt.obsRain != null ? pt.obsRain : pt.rain, cumRain: pt.cumRain, series: '实测时段雨量' })
      } else {
        barRows.push({ relHour: pt.relHour, time: pt.short, value: pt.rain, cumRain: pt.cumRain, series: '预报时段雨量' })
        if (showObserved && pt.relHour <= obsLimit && pt.obsRain != null) {
          barRows.push({ relHour: pt.relHour, time: pt.short, value: pt.obsRain, cumRain: pt.cumRain, series: '实测时段雨量' })
        }
      }
    })
    const cumRows = rainData.series
      .filter((pt) => pt.relHour >= 0)
      .map((pt) => ({ relHour: pt.relHour, time: pt.short, cumRain: pt.cumRain, series: '预报累计雨量' }))
    const children = [
      {
        type: 'interval',
        data: barRows,
        encode: { x: 'relHour', y: 'value', color: 'series' },
        transform: [{ type: 'dodgeX' }],
        style: { fillOpacity: 0.78, radiusTopLeft: 2, radiusTopRight: 2 },
        scale: { y: { key: 'rainY', domainMin: 0, nice: true } },
        axis: { y: { title: '时段雨量(mm)', titleFontSize: 10, labelFontSize: 10 } },
        tooltip: {
          title: (d) => `${d.time}`,
          items: [{ channel: 'y', valueFormatter: (v) => `${v} mm` }],
        },
      },
      {
        type: 'line',
        data: cumRows,
        encode: { x: 'relHour', y: 'cumRain', color: 'series' },
        style: { lineWidth: 1.8 },
        scale: { y: { key: 'cumY', independent: true, domainMin: 0, nice: true } },
        axis: { y: { position: 'right', title: '累计(mm)', titleFontSize: 10, labelFontSize: 10, grid: false } },
        tooltip: {
          title: (d) => `${d.time}`,
          items: [{ channel: 'y', name: '预报累计雨量', valueFormatter: (v) => `${v} mm` }],
        },
      },
      { type: 'lineX', data: [{ x: 0 }], encode: { x: 'x' }, style: { stroke: '#4E5969', lineWidth: 1.1, lineDash: [3, 2] }, tooltip: false },
      { type: 'lineX', data: [{ x: curFrameRelHour }], encode: { x: 'x' }, style: { stroke: pal.danger || '#F53F3F', lineWidth: 1.6 }, tooltip: false },
    ]
    return {
      type: 'view',
      paddingLeft: 48,
      paddingRight: 48,
      paddingTop: 30,
      paddingBottom: 6,
      scale: {
        x: { domainMin: -24, domainMax: leadMax },
        color: {
          domain: ['实测时段雨量', '预报时段雨量', '预报累计雨量'],
          range: ['#1D2129', '#722ED1', '#FF7D00'],
        },
      },
      axis: { x: false },
      legend: { color: { position: 'top' } },
      interaction: { tooltip: { shared: true } },
      children,
    }
  }

  function buildStationFlowData(station, refStation, obsHorizon, showObserved) {
    const src = (station && Array.isArray(station.series)) ? station.series : []
    if (!src.length) return { series: [], maxFlow: 0, maxFlowTime: '', obsMaxFlow: null, hasRef: false }
    const refSeries = (refStation && Array.isArray(refStation.series)) ? refStation.series : []
    const refByHour = {}
    refSeries.forEach((p) => { refByHour[Number(p.relHour)] = p })
    const obsLimit = showObserved ? (obsHorizon != null ? Number(obsHorizon) : 36) : 0
    const bed = station.bed != null && Number.isFinite(Number(station.bed)) ? Number(station.bed) : -1.5
    const levelToFlow = (lv) => {
      if (lv == null || !Number.isFinite(Number(lv))) return null
      const depth = Math.max(0.15, Number(lv) - bed)
      return S.round(12 + Math.pow(depth, 1.65) * 18.5, 1)
    }
    let maxFlow = -1
    let maxFlowTime = ''
    let obsMaxFlow = null
    let hasRef = false
    const series = src.map((pt) => {
      const relHour = Number(pt.relHour)
      const directFlow = pt.flow != null && Number.isFinite(Number(pt.flow)) ? S.round(Number(pt.flow), 1) : null
      const flow = directFlow != null ? directFlow : levelToFlow(pt.level)
      const directObs = pt.obsFlow != null && Number.isFinite(Number(pt.obsFlow)) ? S.round(Number(pt.obsFlow), 1) : null
      const obsFlow = relHour <= obsLimit
        ? (directObs != null ? directObs : (pt.observed != null ? levelToFlow(pt.observed) : (pt.obsTide != null ? levelToFlow(pt.obsTide) : null)))
        : null
      const refPt = refByHour[relHour]
      const refFlow = refPt
        ? (refPt.flow != null && Number.isFinite(Number(refPt.flow)) ? S.round(Number(refPt.flow), 1) : levelToFlow(refPt.level != null ? refPt.level : refPt.total))
        : null
      if (refFlow != null) hasRef = true
      if (relHour >= 0 && flow != null && flow > maxFlow) {
        maxFlow = flow
        maxFlowTime = pt.short || pt.time || ''
      }
      if (obsFlow != null && (obsMaxFlow == null || obsFlow > obsMaxFlow)) obsMaxFlow = obsFlow
      return {
        relHour,
        time: pt.time,
        short: pt.short,
        flow,
        obsFlow,
        refFlow,
      }
    })
    return { series, maxFlow: maxFlow > 0 ? maxFlow : 0, maxFlowTime, obsMaxFlow, hasRef }
  }

  function buildStationFlowSpec(opts) {
    const { flowData, leadMax, timeMap, pal, showObserved, obsHorizon, curFrameRelHour } = opts
    if (!flowData || !Array.isArray(flowData.series) || !flowData.series.length) return null
    const refArr = flowData.hasRef
      ? flowData.series.map((p) => ({ relHour: p.relHour, short: p.short, flow: p.refFlow }))
      : null
    const flMarks = buildHydroLineMarks({
      arr: flowData.series,
      obsHorizon,
      showObserved,
      obsField: 'obsFlow',
      valField: 'flow',
      refArr,
      obsName: '实测流量',
      fcName: '本方案预报流量',
      refName: '对比方案预报流量',
      obsColor: '#1D2129',
      fcColor: pal.secondary || '#0FC6C2',
      refColor: pal.muted || '#86909C',
      unit: 'm³/s',
    })
    const children = flMarks.children.slice()
    children.push({ type: 'lineX', data: [{ x: 0 }], encode: { x: 'x' }, style: { stroke: '#4E5969', lineWidth: 1.1, lineDash: [3, 2] }, tooltip: false })
    children.push({ type: 'lineX', data: [{ x: curFrameRelHour }], encode: { x: 'x' }, style: { stroke: pal.danger || '#F53F3F', lineWidth: 1.6 }, tooltip: false })
    const allVals = flMarks.allVals.filter(Number.isFinite)
    const minY = allVals.length ? Math.max(0, Math.min(...allVals) * 0.9) : 0
    const maxY = allVals.length ? Math.max(...allVals) * 1.12 : 100
    return {
      type: 'view',
      scale: {
        x: { domainMin: -24, domainMax: leadMax },
        y: { domainMin: Number(minY.toFixed(1)), domainMax: Number(maxY.toFixed(1)), nice: true },
        color: { domain: flMarks.domain, range: flMarks.range },
      },
      axis: {
        x: { title: false, labelFormatter: (v) => (timeMap[Number(v)] ? timeMap[Number(v)].slice(0, 11) : '') },
        y: { title: '流量（m³/s）' },
      },
      legend: { color: { position: 'top' } },
      interaction: { tooltip: { shared: true } },
      children,
    }
  }

  function buildHydroLineMarks(opts) {
    const {
      arr, obsHorizon, showObserved, obsField, valField, refArr,
      obsName, fcName, refName, obsColor, fcColor, refColor, unit, lineWidth,
    } = opts
    const obsLimit = showObserved ? (obsHorizon != null ? Number(obsHorizon) : 36) : 0
    const srcArr = Array.isArray(arr) ? arr : []
    const obsData = srcArr
      .filter((p) => p.relHour <= obsLimit && p[obsField] != null)
      .map((p) => ({ relHour: p.relHour, time: p.short, value: Number(p[obsField]), series: obsName }))
    const fcData = srcArr
      .filter((p) => p.relHour >= 0 && p[valField] != null)
      .map((p) => ({ relHour: p.relHour, time: p.short, value: Number(p[valField]), series: fcName }))
    const refData = (Array.isArray(refArr) && refArr.length)
      ? refArr.filter((p) => p.relHour >= 0 && p[valField] != null).map((p) => ({ relHour: p.relHour, time: p.short, value: Number(p[valField]), series: refName || '对比方案预报' }))
      : []

    const children = []
    const domain = []
    const range = []
    if (refData.length) {
      const rn = refName || '对比方案预报'
      children.push({
        type: 'line',
        data: refData,
        encode: { x: 'relHour', y: 'value', color: 'series' },
        style: { lineWidth: 1.9, lineDash: [3, 3] },
        tooltip: { title: (d) => `${d.time}`, items: [{ channel: 'y', name: rn, valueFormatter: (v) => `${v} ${unit}` }] },
      })
      domain.push(rn)
      range.push(refColor || '#86909C')
    }
    if (obsData.length) {
      children.push({
        type: 'line',
        data: obsData,
        encode: { x: 'relHour', y: 'value', color: 'series' },
        style: { lineWidth: 2.3 },
        tooltip: { title: (d) => `${d.time}`, items: [{ channel: 'y', name: obsName, valueFormatter: (v) => `${v} ${unit}` }] },
      })
      domain.push(obsName)
      range.push(obsColor || '#1D2129')
    }
    if (fcData.length) {
      children.push({
        type: 'line',
        data: fcData,
        encode: { x: 'relHour', y: 'value', color: 'series' },
        style: { lineWidth: lineWidth || 2.2, lineDash: [6, 4] },
        tooltip: { title: (d) => `${d.time}`, items: [{ channel: 'y', name: fcName, valueFormatter: (v) => `${v} ${unit}` }] },
      })
      domain.push(fcName)
      range.push(fcColor || '#165DFF')
    }
    const allVals = obsData.concat(fcData, refData).map((d) => d.value)
    return { children, domain, range, allVals }
  }

  function buildReservoirTriadSpecs(opts) {
    const { res, refRes, leadMax, timeMap, pal, showObserved, obsHorizon, curFrameRelHour, compact } = opts
    if (!res || !res.spec) return null
    const s = res.series || []
    const sp = res.spec
    const refS = refRes ? (refRes.series || null) : null
    const obsLimit = showObserved ? (obsHorizon != null ? Number(obsHorizon) : 36) : 0
    const pLeft = compact ? 52 : 56
    const pRight = compact ? 16 : 20

    const rainChildren = [
      {
        type: 'interval',
        data: s.map((p) => ({
          relHour: p.relHour,
          time: p.short,
          rain: p.relHour <= 0 ? Number(p.obsRain != null ? p.obsRain : (p.rain || 0)) : Number(p.rain || 0),
          series: p.relHour <= 0 ? '实测已落雨量' : '预报面雨量',
        })),
        encode: { x: 'relHour', y: 'rain', color: 'series' },
        style: { radius: 2, fillOpacity: 0.78 },
        tooltip: { title: (d) => `${d.time}`, items: [{ channel: 'y', valueFormatter: (v) => `${v} mm/h` }] },
      },
    ]
    const rainDomain = ['实测已落雨量', '预报面雨量']
    const rainRange = ['#0E42D2', '#6AA1FF']
    if (showObserved) {
      const obsRainPts = s
        .filter((p) => p.relHour <= obsLimit && p.obsRain != null)
        .map((p) => ({ relHour: p.relHour, time: p.short, rain: Number(p.obsRain), series: '实测面雨量线' }))
      if (obsRainPts.length) {
        rainChildren.push({
          type: 'line',
          data: obsRainPts,
          encode: { x: 'relHour', y: 'rain', color: 'series' },
          style: { lineWidth: 2 },
          tooltip: { title: (d) => `${d.time}`, items: [{ channel: 'y', name: '实测面雨量', valueFormatter: (v) => `${v} mm/h` }] },
        })
        rainDomain.push('实测面雨量线')
        rainRange.push('#1D2129')
      }
    }
    rainChildren.push({
      type: 'lineX',
      data: [{ x: 0 }],
      encode: { x: 'x' },
      style: { stroke: '#4E5969', lineDash: [4, 2], lineWidth: 1.2 },
      tooltip: false,
    })
    if (curFrameRelHour != null) {
      rainChildren.push({ type: 'lineX', data: [{ x: curFrameRelHour }], encode: { x: 'x' }, style: { stroke: pal.danger, lineWidth: 1.5 }, tooltip: false })
    }
    const rainSpec = {
      type: 'view',
      paddingLeft: pLeft,
      paddingRight: pRight,
      paddingTop: 8,
      paddingBottom: 4,
      scale: {
        x: { domainMin: -24, domainMax: leadMax },
        y: { domainMin: 0, nice: true },
        color: { domain: rainDomain, range: rainRange },
      },
      axis: { x: false, y: { title: '雨量(mm)', labelFormatter: (v) => String(v) } },
      legend: { color: { position: 'top' } },
      interaction: { tooltip: { shared: true } },
      children: rainChildren,
    }

    const inMarks = buildHydroLineMarks({
      arr: s,
      obsHorizon,
      showObserved,
      obsField: 'obsInflow',
      valField: 'inflow',
      obsName: '实测入库',
      fcName: '预报入库',
      obsColor: '#0E42D2',
      fcColor: pal.primary || '#165DFF',
      unit: 'm³/s',
      lineWidth: 2.0,
    })
    const outMarks = buildHydroLineMarks({
      arr: s,
      obsHorizon,
      showObserved,
      obsField: 'obsOutflow',
      valField: 'outflow',
      refArr: refS,
      obsName: '实测出库',
      fcName: '本方案预报出库',
      refName: '对比方案预报出库',
      obsColor: '#009A29',
      fcColor: pal.ok || '#00B42A',
      refColor: pal.muted || '#86909C',
      unit: 'm³/s',
      lineWidth: 2.2,
    })
    const flowChildren = inMarks.children.concat(outMarks.children)
    flowChildren.push({
      type: 'lineY',
      data: [{ y: sp.safeDischarge, text: `下游安全泄量 ${sp.safeDischarge} m³/s` }],
      encode: { y: 'y' },
      style: { stroke: pal.danger, lineDash: [5, 3], lineWidth: 1.3 },
      labels: [{ text: 'text', position: 'right', dy: -6, style: { fill: pal.danger, fontSize: 10 } }],
      tooltip: false,
    })
    flowChildren.push({ type: 'lineX', data: [{ x: 0 }], encode: { x: 'x' }, style: { stroke: '#4E5969', lineDash: [4, 2], lineWidth: 1.2 }, tooltip: false })
    if (curFrameRelHour != null) {
      flowChildren.push({ type: 'lineX', data: [{ x: curFrameRelHour }], encode: { x: 'x' }, style: { stroke: pal.danger, lineWidth: 1.5 }, tooltip: false })
    }
    const flowSpec = {
      type: 'view',
      paddingLeft: pLeft,
      paddingRight: pRight,
      paddingTop: 8,
      paddingBottom: 4,
      scale: {
        x: { domainMin: -24, domainMax: leadMax },
        y: { domainMin: 0, nice: true },
        color: { domain: inMarks.domain.concat(outMarks.domain), range: inMarks.range.concat(outMarks.range) },
      },
      axis: { x: false, y: { title: '流量(m³/s)' } },
      legend: { color: { position: 'top' } },
      interaction: { tooltip: { shared: true } },
      children: flowChildren,
    }

    const lvMarks = buildHydroLineMarks({
      arr: s,
      obsHorizon,
      showObserved,
      obsField: 'observedLevel',
      valField: 'level',
      refArr: refS,
      obsName: '实测水位',
      fcName: '本方案预报水位',
      refName: '对比方案预报水位',
      obsColor: '#1D2129',
      fcColor: pal.tertiary || '#722ED1',
      refColor: pal.muted || '#86909C',
      unit: 'm',
      lineWidth: 2.2,
    })
    const allLvVals = lvMarks.allVals.concat([sp.floodLimit, sp.floodHigh])
    const domainMin = Number((Math.min(...allLvVals) - 0.35).toFixed(2))
    const domainMax = Number((Math.max(...allLvVals) + 0.35).toFixed(2))
    const lvChildren = lvMarks.children.slice()
    lvChildren.push({
      type: 'lineY',
      data: [{ y: sp.floodLimit, text: `汛限 ${sp.floodLimit}m` }],
      encode: { y: 'y' },
      style: { stroke: pal.warn, lineDash: [5, 3], lineWidth: 1.4 },
      labels: [{ text: 'text', position: 'right', dy: -6, style: { fill: pal.warn, fontSize: 10 } }],
      tooltip: false,
    })
    lvChildren.push({
      type: 'lineY',
      data: [{ y: sp.floodHigh, text: `防洪高 ${sp.floodHigh}m` }],
      encode: { y: 'y' },
      style: { stroke: pal.danger, lineDash: [4, 3], lineWidth: 1.4 },
      labels: [{ text: 'text', position: 'right', dy: -6, style: { fill: pal.danger, fontSize: 10 } }],
      tooltip: false,
    })
    lvChildren.push({
      type: 'lineX',
      data: [{ x: 0, text: '起报时间' }],
      encode: { x: 'x' },
      style: { stroke: '#4E5969', lineDash: [4, 2], lineWidth: 1.2 },
      labels: [{ text: 'text', position: 'top', dx: 4, dy: 4, style: { fill: '#4E5969', fontSize: 10 } }],
      tooltip: false,
    })
    if (curFrameRelHour != null) {
      lvChildren.push({ type: 'lineX', data: [{ x: curFrameRelHour }], encode: { x: 'x' }, style: { stroke: pal.danger, lineWidth: 1.8 }, tooltip: false })
    }
    const levelSpec = {
      type: 'view',
      paddingLeft: pLeft,
      paddingRight: pRight,
      paddingTop: 8,
      paddingBottom: 26,
      scale: {
        x: { domainMin: -24, domainMax: leadMax, ticks: [-24, -12, 0, 12, 24, 36, 48, 60, 72] },
        y: { domainMin, domainMax, nice: true },
        color: { domain: lvMarks.domain, range: lvMarks.range },
      },
      axis: {
        x: { title: false, labelFormatter: (v) => (timeMap[Number(v)] ? (compact ? timeMap[Number(v)].slice(0, 11) : timeMap[Number(v)]) : '') },
        y: { title: '水位(m)' },
      },
      legend: { color: { position: 'top' } },
      interaction: { tooltip: { shared: true } },
      children: lvChildren,
    }
    return { rainSpec, flowSpec, levelSpec }
  }

  function buildDamProfileSvg(res, curPt, isOverview) {
    if (!res || !res.spec) return ''
    const sp = res.spec
    const lv = isOverview
      ? Number(res.stats && res.stats.maxLevel != null ? res.stats.maxLevel : (curPt ? curPt.level : sp.startLevel))
      : (curPt ? Number(curPt.level) : Number(sp.startLevel))
    const minZ = Math.floor(Number(sp.deadLevel) - 2)
    const maxZ = Math.ceil(Number(sp.checkLevel) + 2)
    const span = Math.max(4, maxZ - minZ)
    const yOf = (z) => Number((190 - ((Number(z) - minZ) / span) * 155).toFixed(1))
    const yWater = yOf(Math.min(maxZ, Math.max(minZ, lv)))
    const yCrest = yOf(Number(sp.checkLevel) + 1.1)
    const yCheck = yOf(sp.checkLevel)
    const yDesign = yOf(sp.designLevel)
    const yLimit = yOf(sp.floodLimit)
    const yDead = yOf(sp.deadLevel)
    const damCol = /混凝土/.test(sp.damType || '') ? '#94a3b8' : '#b48a64'
    const waterTitle = isOverview
      ? `预报最高库水位 ${lv.toFixed(2)}m（最大出库 ${res.stats ? res.stats.outflowPeak : 0}m³/s）`
      : `实时库水位 ${lv.toFixed(2)}m（出库 ${curPt ? curPt.outflow : 0}m³/s）`
    return (
      `<svg viewBox="0 0 560 220" role="img" aria-label="${sp.name}大坝剖面与库水位">` +
      `<rect x="0" y="0" width="560" height="220" fill="#f8fafc" rx="4"/>` +
      `<polygon points="24,${yWater} 230,${yWater} 200,192 24,192" fill="rgba(22,93,255,0.26)"/>` +
      `<line x1="24" y1="${yWater}" x2="232" y2="${yWater}" stroke="#165DFF" stroke-width="2.2"/>` +
      `<polygon points="180,192 242,${yCrest} 274,${yCrest} 368,192" fill="${damCol}" stroke="#475569" stroke-width="1.4"/>` +
      `<rect x="24" y="192" width="512" height="16" fill="#cbd5e1"/>` +
      `<line x1="24" y1="${yCheck}" x2="215" y2="${yCheck}" stroke="#F53F3F" stroke-width="1" stroke-dasharray="4,3"/>` +
      `<text x="380" y="${yCheck + 3}" font-size="11" fill="#F53F3F">校核 ${Number(sp.checkLevel).toFixed(2)}m</text>` +
      `<line x1="24" y1="${yDesign}" x2="225" y2="${yDesign}" stroke="#FF7D00" stroke-width="1" stroke-dasharray="4,3"/>` +
      `<text x="380" y="${yDesign + 3}" font-size="11" fill="#FF7D00">设计 ${Number(sp.designLevel).toFixed(2)}m</text>` +
      `<line x1="24" y1="${yLimit}" x2="220" y2="${yLimit}" stroke="#F7BA1E" stroke-width="1.2" stroke-dasharray="5,3"/>` +
      `<text x="380" y="${yLimit + 3}" font-size="11" fill="#b7791f">汛限 ${Number(sp.floodLimit).toFixed(2)}m</text>` +
      `<line x1="24" y1="${yDead}" x2="195" y2="${yDead}" stroke="#64748b" stroke-width="1" stroke-dasharray="3,3"/>` +
      `<text x="380" y="${yDead + 3}" font-size="11" fill="#475569">死水位 ${Number(sp.deadLevel).toFixed(2)}m</text>` +
      `<text x="32" y="${Math.max(22, yWater - 6)}" font-size="12" font-weight="700" fill="#165DFF">${waterTitle}</text>` +
      `<text x="228" y="${Math.max(18, yCrest - 5)}" font-size="11" font-weight="600" fill="#334155">${sp.damType || '水库大坝'}</text>` +
      `</svg>`
    )
  }

  function buildRiverSectionSvg(st, curLv, secObj, isOverview) {
    if (!st) return ''
    const leftC = Number((secObj && secObj.leftCrest) || st.crestLeft || 4.13)
    const rightC = Number((secObj && secObj.rightCrest) || st.crestRight || 4.13)
    const bed = Number(st.bed != null ? st.bed : -1.5)
    const minZ = Math.min(bed - 0.6, -2.5)
    const maxZ = Math.max(leftC, rightC, Number(curLv || 2)) + 0.9
    const span = Math.max(2, maxZ - minZ)
    const yOf = (z) => Number((186 - ((Number(z) - minZ) / span) * 145).toFixed(1))
    const yL = yOf(leftC)
    const yR = yOf(rightC)
    const yBed = yOf(bed)
    const yW = yOf(curLv)
    const hasWarn = st.warn != null && Number.isFinite(Number(st.warn))
    const hasEnsure = st.ensure != null && Number.isFinite(Number(st.ensure))
    const yWarn = hasWarn ? yOf(st.warn) : 0
    const yEnsure = hasEnsure ? yOf(st.ensure) : 0
    const levelLabel = isOverview ? `预报最高水位 ${Number(curLv).toFixed(2)}m` : `实时水位 ${Number(curLv).toFixed(2)}m`
    return (
      `<svg viewBox="0 0 560 212" role="img" aria-label="${st.name}通用断面几何与水面">` +
      `<rect x="0" y="0" width="560" height="212" fill="#f8fafc" rx="4"/>` +
      `<polygon points="105,${yW} 455,${yW} 400,${yBed} 160,${yBed}" fill="rgba(22,93,255,0.28)"/>` +
      `<polygon points="24,${yL} 95,${yL} 160,${yBed} 400,${yBed} 465,${yR} 536,${yR} 536,196 24,196" fill="none" stroke="#64748b" stroke-width="2.2"/>` +
      `<line x1="88" y1="${yW}" x2="472" y2="${yW}" stroke="#165DFF" stroke-width="2.4"/>` +
      (hasWarn ? `<line x1="78" y1="${yWarn}" x2="482" y2="${yWarn}" stroke="#F7BA1E" stroke-width="1.2" stroke-dasharray="5,3"/>` : '') +
      (hasEnsure ? `<line x1="78" y1="${yEnsure}" x2="482" y2="${yEnsure}" stroke="#FF7D00" stroke-width="1.2" stroke-dasharray="4,3"/>` : '') +
      `<text x="28" y="${Math.max(16, yL - 6)}" font-size="11" font-weight="600" fill="#1d2129">左堤顶 ${leftC.toFixed(2)}m</text>` +
      `<text x="454" y="${Math.max(16, yR - 6)}" font-size="11" font-weight="600" fill="#1d2129">右堤顶 ${rightC.toFixed(2)}m</text>` +
      `<text x="195" y="${Math.max(24, yW - 7)}" font-size="12" font-weight="700" fill="#165DFF">${levelLabel}</text>` +
      (hasWarn ? `<text x="28" y="${yWarn + 4}" font-size="10" fill="#b7791f">警戒 ${st.warn}m</text>` : '') +
      (hasEnsure ? `<text x="28" y="${yEnsure + 4}" font-size="10" fill="#d95d00">保证 ${st.ensure}m</text>` : '') +
      `<text x="240" y="${Math.min(198, yBed + 14)}" font-size="10" fill="#475569">河底高程 ${bed.toFixed(2)}m</text>` +
      `</svg>`
    )
  }

  function buildSluiceGateSvg(g, curPt) {
    if (!g) return ''
    const total = Math.max(1, Number(g.totalHoles || 4))
    const showBays = Math.min(total, 12)
    const openHoles = curPt ? Number(curPt.openHoles || 0) : 0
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
    const inner = curPt ? Number(curPt.inner) : 2.1
    const outer = curPt ? Number(curPt.outer) : 2.0
    const diff = (inner - outer).toFixed(2)
    return (
      `<svg viewBox="0 0 560 176" role="img" aria-label="${g.name}闸门立面与内外水位示意">` +
      `<rect x="0" y="0" width="560" height="176" fill="#f8fafc" rx="4"/>` +
      `<rect x="${startX - 8}" y="40" width="${bayW * showBays + 20}" height="12" fill="#334155" rx="2"/>` +
      baysHtml +
      `<rect x="${startX - 10}" y="134" width="${bayW * showBays + 24}" height="12" fill="#94a3b8"/>` +
      `<text x="20" y="24" font-size="12" font-weight="700" fill="#1d2129">${g.name} · 共 ${total} 孔（${g.holeSize || '标准孔口'}）${total > 12 ? ' · 立面按12组示意' : ''}</text>` +
      `<text x="20" y="164" font-size="11" fill="#165DFF">内河 ${inner.toFixed(2)}m</text>` +
      `<text x="150" y="164" font-size="11" fill="#0e9f6e">外江 ${outer.toFixed(2)}m（水头差 ${Number(diff) >= 0 ? '+' : ''}${diff}m）</text>` +
      `<text x="380" y="164" font-size="11" font-weight="600" fill="${openHoles > 0 ? '#009A29' : '#3491FA'}">${curPt ? curPt.state : ''} · 开 ${openHoles}/${total} 孔</text>` +
      `</svg>`
    )
  }

  function buildPumpUnitSvg(p, curPt) {
    if (!p) return ''
    const inLv = curPt ? Number(curPt.level) : Number(p.effStart || 2.0)
    const outLv = curPt ? Number(curPt.outerLevel || 3.1) : 3.1
    const isRun = curPt && Number(curPt.units || 0) > 0
    return (
      `<svg viewBox="0 0 560 165" role="img" aria-label="${p.name}进水池与出水池工况剖面">` +
      `<rect x="0" y="0" width="560" height="165" fill="#f8fafc" rx="4"/>` +
      `<rect x="28" y="88" width="165" height="52" fill="rgba(22,93,255,0.22)" stroke="#165DFF"/>` +
      `<rect x="367" y="64" width="165" height="76" fill="rgba(15,198,194,0.24)" stroke="#0FC6C2"/>` +
      `<rect x="218" y="42" width="124" height="98" fill="#e2e8f0" stroke="#475569" rx="4"/>` +
      `<path d="M 110 112 L 260 112 L 260 76 L 450 76" fill="none" stroke="${isRun ? '#009A29' : '#86909C'}" stroke-width="8" stroke-linecap="round"/>` +
      `<circle cx="280" cy="94" r="18" fill="${isRun ? '#009A29' : '#86909C'}"/>` +
      `<text x="267" y="98" font-size="11" font-weight="700" fill="#fff">${isRun ? '运行' : '停机'}</text>` +
      `<text x="38" y="78" font-size="11" font-weight="600" fill="#165DFF">站前水位 ${inLv.toFixed(2)}m（开${p.effStart}/停${p.stopLevel}m）</text>` +
      `<text x="372" y="54" font-size="11" font-weight="600" fill="#0e7490">出水池/外河 ${outLv.toFixed(2)}m</text>` +
      `<text x="210" y="156" font-size="11" fill="#334155">开机 ${curPt ? curPt.units : 0}/${p.availUnits} 台 · 当前流量 ${curPt ? curPt.flow : 0} m³/s</text>` +
      `</svg>`
    )
  }

  function buildLeveeSectionSvg(lv, curLv) {
    if (!lv) return ''
    const cL = Number(lv.crestLeft || 4.13)
    const cR = Number(lv.crestRight || 3.96)
    const h = Number(curLv || lv.maxLevel || 2.5)
    const minZ = 0
    const maxZ = Math.max(cL, cR, h) + 0.8
    const span = Math.max(2, maxZ - minZ)
    const yOf = (z) => Number((176 - ((Number(z) - minZ) / span) * 136).toFixed(1))
    const yL = yOf(cL)
    const yR = yOf(cR)
    const yW = yOf(h)
    const yEnsure = yOf(lv.ensure)
    const yWarn = yOf(lv.warn)
    return (
      `<svg viewBox="0 0 560 198" role="img" aria-label="${lv.name}左右岸堤防断面校核">` +
      `<rect x="0" y="0" width="560" height="198" fill="#f8fafc" rx="4"/>` +
      `<polygon points="24,${yL} 112,${yL} 152,176 24,176" fill="#d6c29f" stroke="#7c5d36" stroke-width="1.5"/>` +
      `<polygon points="408,176 448,${yR} 536,${yR} 536,176" fill="#d6c29f" stroke="#7c5d36" stroke-width="1.5"/>` +
      `<polygon points="118,${yW} 442,${yW} 408,176 152,176" fill="rgba(22,93,255,0.28)"/>` +
      `<line x1="108" y1="${yW}" x2="452" y2="${yW}" stroke="${lv.riskColor || '#165DFF'}" stroke-width="2.5"/>` +
      `<line x1="120" y1="${yWarn}" x2="440" y2="${yWarn}" stroke="#F7BA1E" stroke-width="1.2" stroke-dasharray="5,3"/>` +
      `<line x1="120" y1="${yEnsure}" x2="440" y2="${yEnsure}" stroke="#FF7D00" stroke-width="1.2" stroke-dasharray="4,3"/>` +
      `<text x="26" y="${Math.max(16, yL - 6)}" font-size="11" font-weight="600" fill="#1d2129">左岸堤顶 ${cL.toFixed(2)}m</text>` +
      `<text x="444" y="${Math.max(16, yR - 6)}" font-size="11" font-weight="600" fill="#1d2129">右岸堤顶 ${cR.toFixed(2)}m</text>` +
      `<text x="200" y="${Math.max(22, yW - 7)}" font-size="12" font-weight="700" fill="${lv.frameColor || lv.riskColor || '#165DFF'}">判定水位 ${h.toFixed(2)}m（超高 ${(Math.min(cL, cR) - h).toFixed(2)}m）</text>` +
      `<text x="155" y="${yWarn + 4}" font-size="10" fill="#b7791f">预警 ${lv.warn}m</text>` +
      `<text x="330" y="${yEnsure + 4}" font-size="10" fill="#d95d00">保证 ${lv.ensure}m</text>` +
      `</svg>`
    )
  }

  const Page = {
    name: 'Forecast2DiagnosisPage',
    components: {
      Forecast2G2Chart: window.Forecast2G2Chart,
      DispatchParamForm: window.DispatchParamForm,
    },
    data() {
      const state = S.loadState()
      const isIntegratedMode = DIAG_PAGE_CFG.pageKey === 'forecast2/integrated'
      const requestedTask = query.get('task') || ''
      const requestedRun = query.get('run') || ''
      let task = null
      let run = null
      if (isIntegratedMode) {
        const pushedList = typeof S.getPushedPlans === 'function' ? S.getPushedPlans(state) : []
        const hitPush = (requestedTask && requestedRun)
          ? pushedList.find((p) => p.taskId === requestedTask && p.runId === requestedRun)
          : (requestedTask ? pushedList.find((p) => p.taskId === requestedTask) : null)
        const targetPush = hitPush || pushedList[0] || null
        if (targetPush && typeof S.findExactTaskAndRun === 'function') {
          const found = S.findExactTaskAndRun(state, targetPush.taskId, targetPush.runId)
          if (found) { task = found.task; run = found.run }
        }
      } else {
        const found = requestedTask
          ? S.findTaskAndRun(state, requestedTask, requestedRun)
          : S.latestDispatchScheme(state)
        task = found.task
        run = found.run
      }
      const initScope = (task && run) ? S.runScope(task, run) : 'coupled'
      const defaultRef = task
        ? (task.runs.find((r) => r.calcKind === 'forward-base' && r.id !== (run && run.id) && S.runScope(task, r) === initScope) || null)
        : null
      return {
        state,
        taskId: task ? task.id : '',
        runId: run ? run.id : '',
        cascadeRenderKey: 0,
        refRunId: OBSERVED_REF_ID,
        activeTab: 'map',
        // Tab 1 Leaflet 态势地图
        basemap: 'basic',
        layers: { adminZone: false, riverZoneArea: false, riverZone: true, roads: false, rainGrid: false, contour: true, reservoir: true, river: true, levee: true, gate: false, pump: false, tide: true },
        diagLayersOpen: true,
        diagRightOpen: true,
        diagRightTab: DIAG_PAGE_CFG.pageKey === 'forecast2/integrated' ? 'fourPre' : 'summary',
        diagSummaryCopied: false,
        diagLegendOpen: false,
        refDiagRightOpen: false,
        refDiagRightTab: 'summary',
        refDiagSummaryCopied: false,
        diagMapPanel: '',
        diagMeasureMode: '',
        diagMeasureHint: '',
        diagShowInfoPanels: true,
        diagShowDispatchAdvice: true,
        diagLayerItems: DIAG_LAYER_ITEMS,
        rainfallLegendItems: RAINFALL_LEGEND_ITEMS,
        playStep: 0, // 0 = 第0帧（全过程极值概览）；1..leadHours = 预报演进帧
        playing: false,
        playSpeed: 1,
        playTimer: null,
        showObserved: true,
        mapPopup: null,
        popupTab: 'process',
        popupStep: 1,
        popupView: 'chart',
        crossModal: { visible: !S.isReservoirOnlyScope(initScope), branch: 'yaojiang' },
        // Tab 2 水库
        resSubView: 'both', // both | chart | stats
        resSideTab: 'table', // table | advice | stagger
        resStageFilter: 'all', // all | pre | during | post
        selectedResKey: S.runTargetReservoirKey(task, run) || 'smh',
        resTablePage: 1,
        adviceEdits: {},
        adviceModal: { visible: false, resKey: '', stageKey: '', stageLabel: '', action: '', target: '', condition: '', stop: '', basis: '' },
        checkModal: null,
        planModal: null,
        safetyModal: null,
        playbackExpanded: Boolean(run && run.id),
        // Tab 3 平原综合列表
        plainObjTab: 'river', // river | gate | pump | tide | levee
        waterLevelCat: 'river', // river（河道水位站） | reservoir（水库站）
        selectedPlainKey: 'st-yy',
        plainSearch: '',
        plainStatusFilter: 'all',
        plainFlowFilter: 'all',
        plainPage: 1,
        plainPageSize: 6,
        // 降雨入流 Tab（参考专家模式第一步降雨入流试算数据，默认河区）
        step1Cat: 'riverZone',
        step1SelectedKey: '',
        step1TablePage: 1,
        // Tab 4 精度分析筛选、分页、评定规则弹窗与过程对比弹窗（感潮潮汐站不参与评审）
        accCategoryFilter: 'all',
        accGradeFilter: 'all',
        accSearch: '',
        accPage: 1,
        accPageSize: 10,
        accuracyRuleModal: false,
        accuracyCurveModal: null,
        // Tab 5 入参快照：降雨页签、起算水位检索筛选与多表分页、参照差异过滤及只读弹窗
        inputRainTab: 'city',
        snapshotDiffOnly: false,
        snapshotCurveModal: null,
        snapWlSearch: '',
        snapWlFilter: 'all',
        snapWlPage: 1,
        snapWlPageSize: 8,
        snapGatePage: 1,
        snapPumpPage: 1,
        snapTidePage: 1,
        snapDistrictPage: 1,
        // 目标反算与圆整计算抽屉
        reverseDrawer: {
          visible: false,
          strategy: 'balanced',
          targets: [],
        },
        roundingDrawer: {
          visible: false,
          activeTab: 'reservoir',
          resItems: [],
          gateItems: [],
          pumpItems: [],
          runName: '',
        },
        optimizeDrawer: {
          visible: false,
          calculating: false,
          activeTab: 'reservoir',
          runName: '',
          resItems: [],
          gateItems: [],
          pumpItems: [],
          gatePumpOrder: OPT_GATE_PUMP_ORDER,
        },
        optPresetStore: P && P.load ? P.load() : { schemes: [], scenarios: [], defaults: {} },
        optResEditorVisible: false,
        optResEditorForm: null,
        optResEditorSchemeRef: '',
        // 单方案《洪水调度建议单》预览与编辑弹窗（与方案比选共享台账与 A4 公文格式）
        adviceVisible: false,
        adviceMode: 'preview',
        adviceForm: null,
        // 顶栏自动滚动预报控制（与「预报调度一体化」共用 WATCH_KEY）
        events: S.getFloodEvents ? S.getFloodEvents() : [],
        watchStore: loadWatchStore(),
        rollPolicyVisible: false,
        rollPolicyDraft: S.clone(loadWatchStore().policy),
        rollStationOptions: ROLL_STATION_OPTIONS,
        isRollingNow: false,
        // 双视口对比模式（左：原方案/当前方案；右：对比方案）
        dualCompareMode: false,
        isIntegratedMode,
        consultDetailModal: { visible: false, record: null },
      }
    },
    mounted() {
      if (this.$root && 'showFooter' in this.$root) this.$root.showFooter = false
      if (!query.get('task') && this.taskId) {
        history.replaceState(null, '', S.navUrl(DIAG_PAGE_CFG.pageFile, this.taskId, this.runId))
      }
      this.$nextTick(() => {
        if (this.activeTab === 'map' && this.task && this.run && (!this.isIntegratedMode || this.currentPushRecord)) this.initLeafletMap()
        const act = query.get('action')
        if (act === 'reverse') {
          if (this.isReverseRun) this.openRoundingDrawer()
          else this.openReverseDrawer()
        } else if (act === 'round' && this.isReverseRun) {
          this.openRoundingDrawer()
        }
      })
    },
    beforeUnmount() {
      if (this.playTimer) clearInterval(this.playTimer)
      this.clearDiagMeasure()
      this.destroyCompareLeafletMap()
      if (this._leafletMap) {
        try { this._leafletMap.remove() } catch (_) { /* ignore */ }
        this._leafletMap = null
      }
    },
    watch: {
      confirmedReplayAccuracy(val) {
        if (!val && this.activeTab === 'health') this.activeTab = 'map'
      },
      activeTab(val) {
        if (val === 'map') {
          this.$nextTick(() => {
            if (!this._leafletMap) this.initLeafletMap()
            else {
              this._leafletMap.invalidateSize()
              if (this.isDualCompareActive) {
                if (!this._leafletCompareMap) this.initCompareLeafletMap()
                else this._leafletCompareMap.invalidateSize()
              }
              this.renderLeafletOverlays()
            }
          })
        } else if (PLAIN_TABS.includes(val)) {
          this.plainObjTab = val
          if (!this._drillingPlain) {
            this.onPlainTabChange(val)
          }
        }
      },
      isDualCompareActive(active) {
        if (active) {
          this._prevDualPanels = {
            layers: this.diagLayersOpen,
            rightOpen: this.diagRightOpen,
            cross: this.crossModal.visible,
          }
          this.diagLayersOpen = false
          this.diagRightOpen = false
          this.refDiagRightOpen = false
          this.crossModal.visible = false
          this.$nextTick(() => {
            if (!this._leafletMap) this.initLeafletMap()
            if (this._leafletMap) this._leafletMap.invalidateSize()
            this.initCompareLeafletMap()
            this.renderLeafletOverlays()
            setTimeout(() => {
              if (this._leafletMap) this._leafletMap.invalidateSize()
              if (this._leafletCompareMap) this._leafletCompareMap.invalidateSize()
            }, 120)
          })
        } else {
          this.destroyCompareLeafletMap()
          if (this._prevDualPanels) {
            this.diagLayersOpen = this._prevDualPanels.layers
            this.diagRightOpen = this._prevDualPanels.rightOpen
            this.crossModal.visible = this._prevDualPanels.cross
            this._prevDualPanels = null
          }
          this.$nextTick(() => {
            if (this._leafletMap) this._leafletMap.invalidateSize()
            this.renderLeafletOverlays()
            setTimeout(() => { if (this._leafletMap) this._leafletMap.invalidateSize() }, 120)
          })
        }
      },
      layers: {
        deep: true,
        handler() { this.renderLeafletOverlays() },
      },
      playStep() { this.renderLeafletOverlays() },
      playing() { this.renderLeafletOverlays() },
      runId() { this.renderLeafletOverlays() },
      showObserved(val) {
        if (val) {
          this.refRunId = OBSERVED_REF_ID
        } else if (this.refRunId === OBSERVED_REF_ID) {
          this.refRunId = ''
        }
      },
      refRunId(val) {
        if (val === OBSERVED_REF_ID && !this.showObserved) this.showObserved = true
        if (!val && this.dualCompareMode) this.dualCompareMode = false
        this.renderLeafletOverlays()
      },
      taskId() { this.renderLeafletOverlays() },
    },
    computed: {
      task() {
        if (this.isIntegratedMode) {
          if (!this.taskId) return null
          return this.state.tasks.find((t) => t.id === this.taskId) || null
        }
        return this.state.tasks.find((t) => t.id === this.taskId) || this.state.tasks[0] || null
      },
      isPlainTab() { return PLAIN_TABS.includes(this.activeTab) },
      run() {
        if (!this.task) return null
        if (this.isIntegratedMode) {
          if (!this.runId) return null
          return (this.task.runs || []).find((r) => r.id === this.runId) || null
        }
        return this.task.runs.find((r) => r.id === this.runId) || this.task.runs[0] || null
      },
      pushedPlansList() {
        return typeof S.getPushedPlans === 'function' ? S.getPushedPlans(this.state) : []
      },
      currentPushRecord() {
        if (!this.taskId || !this.runId) return null
        return typeof S.getPushRecord === 'function' ? S.getPushRecord(this.state, this.taskId, this.runId) : null
      },
      isConsultationPushed() {
        return Boolean(this.currentPushRecord && this.currentPushRecord.pushType === 'consultation')
      },
      pushedPlanSelectValue() {
        return (this.taskId && this.runId && this.currentPushRecord) ? `${this.taskId}::${this.runId}` : ''
      },
      isObservedRef() { return this.refRunId === OBSERVED_REF_ID },
      refTaskAndRun() {
        if (!this.refRunId || this.isObservedRef) return null
        const raw = String(this.refRunId)
        if (raw.startsWith('PUSHREF::')) {
          const parts = raw.split('::')
          const tid = parts[1] || ''
          const rid = parts[2] || ''
          if (!tid || !rid || typeof S.findExactTaskAndRun !== 'function') return null
          return S.findExactTaskAndRun(this.state, tid, rid)
        }
        if (!this.task) return null
        const found = (this.task.runs || []).find((r) => r.id === raw)
        return found ? { task: this.task, run: found } : null
      },
      refTask() { return this.refTaskAndRun ? this.refTaskAndRun.task : this.task },
      refRun() { return this.refTaskAndRun ? this.refTaskAndRun.run : null },
      observedBundle() { return (this.task && this.run && this.bundle) ? buildObservedBundleFrom(this.bundle, this.task, this.run) : null },
      observedRun() {
        if (!this.task || !this.observedBundle) return null
        const obsH = this.observedBundle.obsHorizon != null ? Number(this.observedBundle.obsHorizon) : 0
        const obsMode = this.observedBundle.obsMode || (obsH >= Number(this.task.leadHours || 72) ? 'full' : 'partial')
        const leadH = Number(this.task.leadHours || 72)
        const rangeText = `${this.observedBundle.obsStartShort || ''} ~ ${this.observedBundle.obsEndShort || ''}`.trim()
        const suffix = obsMode === 'future'
          ? '尚未到起报时刻'
          : (obsH >= leadH
            ? `全过程 ${leadH}h`
            : (obsH === 0 ? '实时初态 0h' : `实时已到报 ${obsH}h`))
        return {
          id: OBSERVED_REF_ID,
          name: `历史实况数据（${suffix}）`,
          windowLabel: (obsMode === 'future' || obsH === 0)
            ? `${this.observedBundle.obsStartShort || ''}（${suffix}）`
            : (rangeText ? `${rangeText}（${suffix}）` : suffix),
          obsMode,
          isObserved: true,
          rainScaleDelta: 1,
        }
      },
      dualRefRun() { return this.isObservedRef ? this.observedRun : this.refRun },
      dualRefBundle() { return this.isObservedRef ? this.observedBundle : this.refBundle },
      canDualCompare() { return Boolean(this.activeTab === 'map' && this.dualRefRun && this.dualRefBundle) },
      isDualCompareActive() { return Boolean(this.dualCompareMode && this.canDualCompare) },
      isDualObsBeyondHorizon() {
        return Boolean(
          this.isDualCompareActive
          && this.isObservedRef
          && !this.isOverviewFrame
          && this.observedBundle
          && this.curFrameTime
          && Number(this.curFrameTime.relHour) > Number(this.observedBundle.obsHorizon)
        )
      },
      isReplayTask() { return Boolean(this.task && this.task.replayOnly) },
      replayBackId() { return query.get('fromReplay') || (this.task && this.task.replayId) || '' },
      confirmedReplayAccuracy() {
        if (!R || typeof R.getConfirmedAccuracy !== 'function' || !this.task || !this.run) return null
        return R.getConfirmedAccuracy(this.task.id, this.run.id)
      },
      confirmedAccuracyEval() {
        const rec = this.confirmedReplayAccuracy
        if (!rec || !R || !this.task || !this.run) return null
        return R.evaluateReplayAccuracy(this.task, this.run, {
          excludedMap: rec.excludedMap || {},
          causeMap: rec.causeMap || {},
        })
      },
      cascadeOptions() {
        return (this.state.tasks || []).filter((t) => t && (!t.replayOnly || t.id === this.taskId)).map((t) => {
          const runs = (t.runs || []).filter((r) => r.status === 'success' || r.id === this.runId)
          return {
            value: t.id,
            label: t.name,
            disabled: !runs.length,
            children: runs.map((r) => {
              const scopeTxt = S.runScopeLabel(t, r)
              const hasPrefix = String(r.name || '').startsWith(scopeTxt.split(' · ')[0])
              const pushRec = typeof S.getPushRecord === 'function' ? S.getPushRecord(this.state, t.id, r.id) : null
              return {
                value: `${t.id}::${r.id}`,
                label: hasPrefix ? r.name : `[${scopeTxt}] ${r.name}`,
                isReverse: r.calcKind === 'reverse-opt',
                status: r.status || 'success',
                statusMeta: getRunStatusMeta(r.status || 'success'),
                pushType: pushRec ? pushRec.pushType : '',
              }
            }),
          }
        })
      },
      cascadeValue() {
        return (this.taskId && this.runId) ? `${this.taskId}::${this.runId}` : ''
      },
      runStatusMeta() {
        return this.run ? getRunStatusMeta(this.run.status) : null
      },
      rollPolicy() {
        return (this.watchStore && this.watchStore.policy) || DEFAULT_WATCH_POLICY
      },
      activeRollingEvent() {
        const list = this.events || []
        if (this.task) {
          const byId = this.task.eventId && list.find((e) => e.id === this.task.eventId)
          if (byId) return byId
          const byName = this.task.eventName && list.find((e) => e.name === this.task.eventName)
          if (byName) return byName
        }
        return list.find((e) => e.autoForecast) || list[0] || { id: 'ty-5', name: '烟花', code: '202631', autoForecast: true, intervalHours: 6 }
      },
      nextRollLabel() {
        if (!this.rollPolicy.enabled) return '已暂停'
        const ev = this.activeRollingEvent
        const hrs = ev && ev.autoForecast
          ? Number(ev.intervalHours || this.rollPolicy.eventIntervalHours || 3)
          : Number(this.rollPolicy.routineIntervalHours || 6)
        const list = (this.watchStore && this.watchStore.issuesByEvent && this.watchStore.issuesByEvent[ev.id]) || []
        const latest = list.length ? list[list.length - 1] : null
        const baseMs = latest ? parseRollTs(latest.t0) : Date.now()
        const nextStr = fmtRollStamp(baseMs + hrs * 3600000).slice(5, 16)
        return `下次 ${nextStr}（每${hrs}h）`
      },
      activeScope() { return S.runScope(this.task, this.run) },
      activeScopeMeta() { return S.runScopeMeta(this.task, this.run) },
      activeScopeLabel() { return S.runScopeLabel(this.task, this.run) },
      isResOnlyScope() { return S.isReservoirOnlyScope(this.activeScope) },
      refOptions() {
        const curScope = this.activeScope
        const curTarget = S.runTargetReservoirKey(this.task, this.run)
        const obsHrs = (this.bundle && this.bundle.obsHorizon != null) ? Number(this.bundle.obsHorizon) : 0
        const obsMode = (this.bundle && this.bundle.obsMode) || 'partial'
        const leadHrs = Number((this.task && this.task.leadHours) || 72)
        const obsLabel = obsMode === 'future'
          ? '历史实况数据（尚未到起报时刻）'
          : (obsHrs >= leadHrs
            ? `历史实况数据（全过程 0~${leadHrs}h）`
            : (obsHrs === 0 ? '历史实况数据（仅起报初态 0h）' : `历史实况数据（实时已到报 0~${obsHrs}h）`))
        const baseOpts = [
          { label: '不选择对比方案', value: '' },
          { label: obsLabel, value: OBSERVED_REF_ID },
        ]
        if (this.isIntegratedMode) {
          const added = new Set()
          // 1) 同任务自动滚动基线方案
          if (this.task && Array.isArray(this.task.runs)) {
            this.task.runs.forEach((r) => {
              if (!r || r.status !== 'success' || r.id === this.runId) return
              if (r.track !== 'auto' && r.calcKind !== 'forward-base') return
              if (S.runScope(this.task, r) !== curScope) return
              if (curScope === 'single-reservoir' && S.runTargetReservoirKey(this.task, r) !== curTarget) return
              added.add(`${this.task.id}::${r.id}`)
              baseOpts.push({ label: `[滚动基线] ${r.name}`, value: r.id })
            })
          }
          // 2) 其他已推送方案（会商推送 / 方案直推，支持跨任务对比）
          this.pushedPlansList.forEach((p) => {
            if (!p || !p.taskId || !p.runId) return
            const pairKey = `${p.taskId}::${p.runId}`
            if (pairKey === `${this.taskId}::${this.runId}` || added.has(pairKey)) return
            added.add(pairKey)
            const tagTxt = p.pushType === 'consultation' ? '会商推送' : '方案直推'
            const tTxt = p.pushedAt ? `（${String(p.pushedAt).slice(5, 16)}）` : ''
            const val = p.taskId === this.taskId ? p.runId : `PUSHREF::${p.taskId}::${p.runId}`
            baseOpts.push({ label: `[${tagTxt}] ${p.runName}${tTxt}`, value: val })
          })
          return baseOpts
        }
        return baseOpts.concat(
          (this.task ? this.task.runs.filter((r) => {
            if (r.status !== 'success' || r.id === this.runId) return false
            if (S.runScope(this.task, r) !== curScope) return false
            if (curScope === 'single-reservoir' && S.runTargetReservoirKey(this.task, r) !== curTarget) return false
            return true
          }) : []).map((r) => ({
            label: r.name,
            value: r.id,
          }))
        )
      },
      isCoupled() { return this.activeScope === 'coupled' },
      showPlainTabs() { return S.scopeHasPlain(this.activeScope) },
      showReservoirTabs() { return S.scopeHasReservoir(this.activeScope) },
      bundle() { return (this.task && this.run) ? S.buildSimulationBundle(this.task, this.run) : null },
      refBundle() { return this.refTaskAndRun ? S.buildSimulationBundle(this.refTaskAndRun.task, this.refTaskAndRun.run) : null },
      t0Idx() {
        if (!this.bundle || !Array.isArray(this.bundle.times)) return 24
        const i = this.bundle.times.findIndex((t) => Number(t.relHour) === 0)
        return i >= 0 ? i : 24
      },
      playMaxStep() {
        if (!this.bundle || !Array.isArray(this.bundle.times)) return 72
        return Math.max(1, this.bundle.times.length - 1 - this.t0Idx)
      },
      frameIdx() {
        if (!this.bundle || !Array.isArray(this.bundle.times)) return 24
        return Math.min(this.bundle.times.length - 1, Math.max(0, this.t0Idx + Number(this.playStep || 0)))
      },
      isOverviewFrame() {
        return Number(this.playStep || 0) === 0 && !this.playing
      },
      curFrameTime() {
        if (!this.bundle) return { time: '', short: '', relHour: 0 }
        return this.bundle.times[Math.min(this.frameIdx, this.bundle.times.length - 1)] || this.bundle.times[0]
      },
      stageMatrix() {
        if (!this.bundle || !this.task) return null
        const effStage = this.task.stageSplitEnabled === false ? 'all' : this.resStageFilter
        return S.computeReservoirStageMatrix(this.bundle, this.task, effStage)
      },
      actionOptions() { return ACTION_OPTIONS },
      accuracyRulesSpec() {
        return (R && typeof R.getAccuracyRules === 'function' ? R.getAccuracyRules() : null) || S.ACCURACY_RULES || {
          standardCode: 'GB/T 22482-2008《水文情报预报规范》',
          waterGrades: [
            { grade: '甲级', color: 'green',   nseMin: 0.90, peakErrMax: 0.15, timeErrMax: 2, desc: '过程拟合优，可直接作为调度决策依据' },
            { grade: '乙级', color: 'arcoblue', nseMin: 0.70, peakErrMax: 0.25, timeErrMax: 3, desc: '过程合格，满足防洪作业预报与调度参考' },
            { grade: '丙级', color: 'orange',  nseMin: 0.50, peakErrMax: 0.35, timeErrMax: 5, desc: '误差偏大，仅作趋势参考，建议洪后率定' },
            { grade: '不合格', color: 'red',   nseMin: 0,    peakErrMax: Infinity, timeErrMax: Infinity, desc: '不达标，须排查边界输入或工程工况' },
          ],
          flowGrades: [
            { grade: '甲级', color: 'green',   nseMin: 0.90, relErrPctMax: 15, volErrPctMax: 15, timeErrMax: 2 },
            { grade: '乙级', color: 'arcoblue', nseMin: 0.70, relErrPctMax: 20, volErrPctMax: 20, timeErrMax: 3 },
            { grade: '丙级', color: 'orange',  nseMin: 0.50, relErrPctMax: 30, volErrPctMax: 30, timeErrMax: 5 },
            { grade: '不合格', color: 'red',   nseMin: 0,    relErrPctMax: Infinity, volErrPctMax: Infinity, timeErrMax: Infinity },
          ],
          schemeGrades: [
            { grade: '甲级', qrMin: 85, nseMin: 0.90 },
            { grade: '乙级', qrMin: 70, nseMin: 0.70 },
            { grade: '丙级', qrMin: 60, nseMin: 0.50 },
          ],
        }
      },
      accuracyRows() {
        return (this.confirmedAccuracyEval && Array.isArray(this.confirmedAccuracyEval.rows))
          ? this.confirmedAccuracyEval.rows
          : []
      },
      accuracyRainfallChecks() {
        return (this.confirmedAccuracyEval && Array.isArray(this.confirmedAccuracyEval.rainfallChecks))
          ? this.confirmedAccuracyEval.rainfallChecks
          : []
      },
      accuracyCategoryOptions() {
        const cats = []
        const seen = new Set()
        this.accuracyRows.forEach((r) => {
          if (r.category && !seen.has(r.category)) {
            seen.add(r.category)
            cats.push({ label: r.category, value: r.category })
          }
        })
        return [{ label: '全部类别', value: 'all' }].concat(cats)
      },
      filteredAccuracyRows() {
        const kw = String(this.accSearch || '').trim()
        const cat = this.accCategoryFilter || 'all'
        const gr = this.accGradeFilter || 'all'
        return this.accuracyRows.filter((r) => {
          if (kw && String(r.name || '').indexOf(kw) === -1) return false
          if (cat !== 'all' && r.category !== cat) return false
          if (gr !== 'all' && (r.effectiveGrade || r.grade) !== gr) return false
          return true
        })
      },
      accuracySummary() {
        if (this.confirmedAccuracyEval && this.confirmedAccuracyEval.summary) {
          return this.confirmedAccuracyEval.summary
        }
        return {
          totalAll: 0,
          evalTotal: 0,
          excludedTotal: 0,
          unEvalTotal: 0,
          qualified: 0,
          qrPct: 0,
          avgNse: 0,
          avgWaterRmse: 0,
          counts: { A: 0, B: 0, C: 0, fail: 0 },
          schemeGrade: '待核定',
          schemeColor: 'gray',
          causeSummary: [],
        }
      },
      isReverseRun() {
        return Boolean(this.run && this.run.calcKind === 'reverse-opt')
      },
      reverseComplianceIssues() {
        if (!this.bundle || !this.run) return []
        const list = []
        const hasRes = this.showReservoirTabs
        const hasPlain = this.showPlainTabs
        if (hasRes) {
          const smh = (this.bundle.reservoirs || [])[0]
          const lh = (this.bundle.reservoirs || [])[1]
          const lb = (this.bundle.reservoirs || [])[2]
          const smhPeakOut = smh ? Number(smh.stats.outflowPeak || 96) : 96
          const lbPeakOut = lb ? Math.max(112, Number(lb.stats.outflowPeak || 112)) : 112
          const lhEnd = lh ? Number(lh.stats.endLevel || 40.92) : 40.92
          list.push({
            id: 'iss-rate',
            project: '四明湖水库',
            severity: 'hard',
            severityLabel: '硬不合规',
            type: '下泄小时变幅超限',
            actual: `单小时最大变幅 +48 m³/s/h（峰值 ${smhPeakOut} m³/s）`,
            standard: '规程限值 ≤ 30 m³/s/h（防止下游行洪突变冲刷）',
            action: '按小时变幅 ≤ 30 m³/s/h 平顺限幅',
          })
          list.push({
            id: 'iss-safe',
            project: '陆埠水库',
            severity: 'hard',
            severityLabel: '硬不合规',
            type: '超下游河道安全泄量',
            actual: `反算瞬时最大下泄 ${lbPeakOut} m³/s`,
            standard: '下游安全泄量上限 ≤ 100 m³/s',
            action: '削峰封顶至 ≤ 100 m³/s',
          })
          list.push({
            id: 'iss-step',
            project: '四明湖 / 四大水库群',
            severity: 'deviation',
            severityLabel: '工程偏离',
            type: '下泄非阶梯连续高频变流',
            actual: '72h 内逐时连续调整 24 次（含小数流量）',
            standard: '调度令宜按 ≥ 6h 阶梯恒定流量下达，取整步长 5/10 m³/s',
            action: '圆整为阶梯恒定下泄（步长取整）',
          })
          list.push({
            id: 'iss-supply',
            project: '梁辉水库',
            severity: 'deviation',
            severityLabel: '工程偏离',
            type: '洪后期末水位偏低',
            actual: `期末蓄水位 ${lhEnd.toFixed(2)} m（低于汛限 41.50 m）`,
            standard: '洪后宜回蓄至汛限附近保障城镇日供水',
            action: '洪水后期收口回蓄至 ≥ 41.35 m',
          })
        }
        if (hasPlain) {
          const ops = Number(this.bundle.summary.gateOpsCount || 18)
          list.push({
            id: 'iss-maint',
            project: '蜀山大闸 / 重点泵站',
            severity: 'hard',
            severityLabel: '硬不合规',
            type: '未扣减现场检修孔台',
            actual: '反算按全孔全机满发（8/8孔、满台数）',
            standard: '须扣除当前检修孔洞与停备机组上限',
            action: '按现场可用孔台上限自动折算',
          })
          list.push({
            id: 'iss-gate',
            project: '姚江大闸 / 陶家路闸',
            severity: 'deviation',
            severityLabel: '工程偏离',
            type: '闸门高频非整点启闭',
            actual: `全过程频繁启闭 ${Math.max(ops, 16)} 次（含短时脉冲）`,
            standard: '现场整点启闭，全过程宜 ≤ 6 次',
            action: '整点合并短时脉冲，压减至 ≤ 6 次',
          })
        }
        return list
      },
      reverseIssueCounts() {
        const hasRes = this.showReservoirTabs
        const hasPlain = this.showPlainTabs
        const resCount = hasRes ? 3 : 0
        const gateCount = hasPlain ? 3 : 0
        const pumpCount = hasPlain ? 2 : 0
        return {
          total: resCount + gateCount + pumpCount,
          hard: (hasRes ? 2 : 0) + (hasPlain ? 2 : 0),
          deviation: (hasRes ? 1 : 0) + (hasPlain ? 3 : 0),
          res: resCount,
          gate: gateCount,
          pump: pumpCount,
        }
      },
      roundingStatusSummary() {
        const d = this.roundingDrawer
        const resRemain = (d.resItems || []).filter((it) => !this.resRoundCheck(it).ok).length
        const gateRemain = (d.gateItems || []).filter((it) => !this.gateRoundCheck(it).ok).length
        const pumpRemain = (d.pumpItems || []).filter((it) => !this.pumpRoundCheck(it).ok).length
        const resRaw = (d.resItems || []).filter((it) => it.rawIssues && it.rawIssues.length).length
        const gateRaw = (d.gateItems || []).filter((it) => it.rawIssues && it.rawIssues.length).length
        const pumpRaw = (d.pumpItems || []).filter((it) => it.rawIssues && it.rawIssues.length).length
        return {
          resRaw,
          gateRaw,
          pumpRaw,
          resRemain,
          gateRemain,
          pumpRemain,
          totalRaw: resRaw + gateRaw + pumpRaw,
          totalRemain: resRemain + gateRemain + pumpRemain,
        }
      },
      allDiagLayersSelected() {
        const items = (this.diagLayerItems || []).filter((item) => !this.isDiagLayerDisabled(item.key))
        return items.length > 0 && items.every((item) => Boolean(this.layers && this.layers[item.key]))
      },
      diagLayerToggleText() {
        return this.allDiagLayersSelected ? '取消全选' : '全选'
      },
      // 堤段列表、图例、地图与概览共用本方案的同一帧。第 0 帧按各段预见期最高水位判定。
      leveeFrameRows() {
        return this.buildLeveeFrameRowsFor(this.bundle)
      },
      leveeSummary() {
        return this.buildLeveeSummaryFor(this.bundle)
      },
      refLeveeSummary() {
        return this.dualRefBundle ? this.buildLeveeSummaryFor(this.dualRefBundle) : { count: 0, length: '0.0', grades: [] }
      },
      legendCounts() {
        const res = { overDesign: 0, overFlood: 0, normal: 0 }
        const river = { overEnsure: 0, overWarn: 0, normal: 0 }
        const gate = { open: 0, close: 0 }
        const pump = { run: 0, stop: 0 }
        const tide = { hasDrain: 0, noDrain: 0 }
        if (!this.bundle) return { res, river, gate, pump, tide }
        const idx = Math.min(this.frameIdx, Math.max(0, this.bundle.times.length - 1))
        const isOverview = this.isOverviewFrame
        ;(this.bundle.reservoirs || []).forEach((r) => {
          const curPt = r.series[idx] || r.series[0]
          const refLv = isOverview ? r.stats.maxLevel : curPt.level
          const st = M.reservoirLevelStatus ? M.reservoirLevelStatus(r.spec, refLv) : { label: '正常' }
          if (st.label === '超设计') res.overDesign += 1
          else if (st.label === '超汛限') res.overFlood += 1
          else res.normal += 1
        })
        ;(this.bundle.riverStations || []).forEach((st) => {
          const curLv = isOverview ? st.maxLevel : (st.series[idx] || st.series[0]).level
          const lvSt = M.riverLevelStatus ? M.riverLevelStatus(st, curLv) : { label: '正常' }
          if (lvSt.label === '超保证') river.overEnsure += 1
          else if (lvSt.label === '超警戒') river.overWarn += 1
          else river.normal += 1
        })
        ;(this.bundle.gateResults || []).forEach((g) => {
          const curPt = g.series[idx] || g.series[0]
          const isOpen = isOverview ? (Number(g.drainHrs || 0) > 0 && g.enabled !== false) : Boolean(curPt && curPt.isOpen)
          if (isOpen) gate.open += 1
          else gate.close += 1
        })
        ;(this.bundle.pumpResults || []).forEach((p) => {
          const curPt = p.series[idx] || p.series[0]
          const isRun = isOverview ? (Number(p.runHrs || 0) > 0 && p.enabled !== false) : Boolean(curPt && Number(curPt.units || 0) > 0)
          if (isRun) pump.run += 1
          else pump.stop += 1
        })
        ;(this.bundle.tideStations || []).forEach((td) => {
          const hasWindow = Number(td.drainHrs || 0) > 0 || (Array.isArray(td.windows) && td.windows.some((w) => w.type === 'drain'))
          if (hasWindow) tide.hasDrain += 1
          else tide.noDrain += 1
        })
        return { res, river, gate, pump, tide }
      },
      plainStatusOptions() {
        const k = this.plainObjTab
        if (k === 'river') {
          if (this.waterLevelCat === 'reservoir') {
            return [
              { label: '全部状态', value: 'all' },
              { label: '超汛限及以上', value: 'overWarn' },
              { label: '超防洪高', value: '超防洪高' },
              { label: '超汛限', value: '超汛限' },
              { label: '正常', value: '正常' },
            ]
          }
          return [
            { label: '全部状态', value: 'all' },
            { label: '超警戒及以上', value: 'overWarn' },
            { label: '超保证', value: '超保证' },
            { label: '超警戒', value: '超警戒' },
            { label: '正常', value: '正常' },
          ]
        }
        if (k === 'gate') {
          return [
            { label: '全部状态', value: 'all' },
            { label: '开启', value: '开启' },
            { label: '关闭', value: '关闭' },
          ]
        }
        if (k === 'pump') {
          return [
            { label: '全部状态', value: 'all' },
            { label: '运行', value: '运行' },
            { label: '停运', value: '停运' },
          ]
        }
        if (k === 'tide') {
          return [
            { label: '全部状态', value: 'all' },
            { label: '可自排', value: 'hasDrain' },
            { label: '顶托', value: 'noDrain' },
          ]
        }
        return [
          { label: '全部风险等级', value: 'all' },
          ...this.leveeSummary.grades.map(g => ({ label: g.name, value: g.name })),
        ]
      },
      plainStatusPills() {
        const k = this.plainObjTab
        const rows = this.plainEnrichedRows || []
        const matchFn = (r, st) => {
          if (st === 'all') return true
          if (k === 'river') {
            return st === 'overWarn'
              ? (r.frameStatus === '超警戒' || r.frameStatus === '超保证' || r.frameStatus === '超汛限' || r.frameStatus === '超防洪高')
              : r.frameStatus === st
          }
          if (k === 'gate') return r.frameStatus === st
          if (k === 'pump') return r.frameStatus === st
          if (k === 'tide') return st === 'hasDrain' ? !!r.hasWindow : !r.hasWindow
          return r.frameStatus === st
        }
        return (this.plainStatusOptions || []).map((opt) => ({
          ...opt,
          count: rows.filter((r) => matchFn(r, opt.value)).length,
        }))
      },
      plainFlowStatusPills() {
        const k = this.plainObjTab
        if (k !== 'gate' && k !== 'pump') return []
        const rows = this.plainEnrichedRows || []
        const prefix = k === 'gate' ? '过闸流量' : '抽排流量'
        return [
          { label: `全部${prefix}`, value: 'all', count: rows.length },
          { label: '超设计', value: 'over', count: rows.filter((r) => r.isFlowNormal === false).length },
        ]
      },
      step1AllGroups() {
        const MK = window.Forecast2MakerShared
        if (!MK || !MK.buildStep1Groups || !this.bundle) return { reservoir: [], riverZone: [], admin: [] }
        const t = this.task || {}
        const rawHr = (Array.isArray(t.hourlyRain) && t.hourlyRain.length)
          ? t.hourlyRain
          : (this.bundle.cityRainSeries || []).filter((p) => Number(p.relHour) >= 1)
        const hr = rawHr.map((p, idx) => ({
          hour: Number(p.hour != null ? p.hour : (p.relHour || idx + 1)),
          time: p.time || '',
          short: p.short || (p.time ? String(p.time).slice(5, 16) : `+${idx + 1}h`),
          rain: Number(p.rain != null ? p.rain : 0),
        }))
        const rzWeights = MK.loadZoneWeights ? MK.loadZoneWeights('riverZone') : []
        const adWeights = MK.loadZoneWeights ? MK.loadZoneWeights('admin') : []
        const resSpecs = (this.bundle.reservoirs || []).map((r) => r.spec)
        return MK.buildStep1Groups(
          hr,
          Number(t.rainScale || 1),
          t.soilPreset || 'humid',
          resSpecs,
          rzWeights,
          adWeights
        )
      },
      step1ActiveRows() {
        return this.step1AllGroups[this.step1Cat] || []
      },
      step1PagedRows() {
        const ps = 6
        const start = (this.step1TablePage - 1) * ps
        return this.step1ActiveRows.slice(start, start + ps)
      },
      step1ActiveItem() {
        const rows = this.step1ActiveRows
        return rows.find((x) => x.key === this.step1SelectedKey) || rows[0] || null
      },
      step1RainFlowSpec() {
        const MK = window.Forecast2MakerShared
        return (MK && MK.buildStep1RainFlowSpec) ? MK.buildStep1RainFlowSpec(this.step1ActiveItem) : null
      },
      allRiverStations() {
        if (!this.bundle) return []
        return typeof S.getAllRiverStations === 'function'
          ? S.getAllRiverStations(this.bundle)
          : (this.bundle.riverStations || [])
      },
      plainEnrichedRows() {
        if (!this.bundle) return []
        const k = this.plainObjTab
        const idx = Math.min(this.frameIdx, Math.max(0, this.bundle.times.length - 1))
        const isOverview = this.isOverviewFrame
        const frameShort = this.curFrameTime ? this.curFrameTime.short : ''
        if (k === 'river') {
          if (this.waterLevelCat === 'reservoir') {
            return (this.bundle.reservoirs || []).map((r) => {
              const sp = r.spec || {}
              const st = r.stats || {}
              const curPt = (r.series && (r.series[idx] || r.series[0])) || { level: st.maxLevel }
              const evalLv = isOverview ? st.maxLevel : curPt.level
              let frameStatus = '正常'
              if (sp.floodHigh != null && Number(evalLv) >= Number(sp.floodHigh)) frameStatus = '超防洪高'
              else if (sp.floodLimit != null && Number(evalLv) >= Number(sp.floodLimit)) frameStatus = '超汛限'
              const frameStatusColor = frameStatus === '超防洪高' ? 'red' : frameStatus === '超汛限' ? 'orange' : 'green'
              const frameLevelText = `${Number(evalLv).toFixed(2)} m`
              const frameBasis = isOverview ? `峰现 ${fmtPeakTime(st.maxTime)}` : `${frameShort}`
              const freeboard = sp.damCrest != null ? S.round(Number(sp.damCrest) - Number(st.maxLevel), 2) : (sp.checkLevel != null ? S.round(Number(sp.checkLevel) - Number(st.maxLevel), 2) : null)
              return {
                key: sp.key,
                name: sp.name,
                isReservoir: true,
                maxLevel: st.maxLevel,
                maxTime: st.maxTime,
                warn: sp.floodLimit,
                overWarnHrs: st.overLimitHrs || 0,
                ensure: sp.floodHigh,
                overEnsureHrs: st.overHighHrs || 0,
                freeboard,
                curLevel: curPt.level,
                frameStatus,
                frameStatusColor,
                frameLevelText,
                frameBasis,
              }
            })
          }
          return this.allRiverStations.map((st) => {
            const curPt = (st.series && (st.series[idx] || st.series[0])) || { level: st.maxLevel }
            const evalLv = isOverview ? st.maxLevel : curPt.level
            let frameStatus = '正常'
            if (st.ensure != null && Number(evalLv) >= Number(st.ensure)) frameStatus = '超保证'
            else if (st.warn != null && Number(evalLv) >= Number(st.warn)) frameStatus = '超警戒'
            else if (st.warn == null && st.ensure == null) frameStatus = '正常'
            const frameStatusColor = frameStatus === '超保证' ? 'red' : frameStatus === '超警戒' ? 'orange' : 'green'
            const frameLevelText = `${Number(evalLv).toFixed(2)} m`
            const frameBasis = isOverview
              ? `峰现 ${fmtPeakTime(st.maxTime)}`
              : `${frameShort}`
            return { ...st, isReservoir: false, curLevel: curPt.level, frameStatus, frameStatusColor, frameLevelText, frameBasis }
          })
        }
        if (k === 'gate') {
          return (this.bundle.gateResults || []).map((g) => {
            const curPt = g.series[idx] || g.series[0]
            const isOpen = isOverview ? (Number(g.drainHrs || 0) > 0 && g.enabled !== false) : Boolean(curPt && curPt.isOpen)
            let maxFlowPt = null
            ;(g.series || []).forEach((pt) => {
              if (pt && Number(pt.relHour) >= 0) {
                if (!maxFlowPt || Number(pt.flow || 0) > Number(maxFlowPt.flow || 0)) maxFlowPt = pt
              }
            })
            const maxFlowTime = (Number(g.maxFlow || 0) > 0 && maxFlowPt)
              ? (maxFlowPt.short || fmtPeakTime(maxFlowPt.time))
              : '—'
            const frameStatus = isOpen ? '开启' : '关闭'
            const frameStatusColor = isOpen ? 'green' : 'arcoblue'
            const frameFlowVal = isOpen ? Number(isOverview ? (g.maxFlow || 0) : (curPt.flow || 0)) : 0
            const designLimit = Number(g.designFlow || 0)
            const isFlowNormal = !isOpen || designLimit <= 0 || frameFlowVal <= designLimit
            const frameFlowText = `${Number.isFinite(frameFlowVal) ? S.round(frameFlowVal, 1) : 0} m³/s`
            const frameBasis = isOverview
              ? (isOpen ? `峰现 ${maxFlowTime}` : '全过程关闭')
              : `${frameShort}`
            const dispatchAdvice = g.enabled === false
              ? '全程关闸（0 m³/s）'
              : buildScheduleSummary(g.series, (pt) => Boolean(pt && pt.isOpen && Number(pt.flow || 0) > 0), 'flow', '开闸', '关闸')
            return { ...g, maxFlowTime, curFlow: curPt.flow, curInner: curPt.inner, curOuter: curPt.outer, frameStatus, frameStatusColor, isFlowNormal, frameFlowText, frameBasis, dispatchAdvice }
          })
        }
        if (k === 'pump') {
          return (this.bundle.pumpResults || []).map((p) => {
            const curPt = p.series[idx] || p.series[0]
            const isRun = isOverview ? (Number(p.runHrs || 0) > 0 && p.enabled !== false) : Boolean(curPt && Number(curPt.units || 0) > 0)
            let maxFlowPt = null
            ;(p.series || []).forEach((pt) => {
              if (pt && Number(pt.relHour) >= 0) {
                if (!maxFlowPt || Number(pt.flow || 0) > Number(maxFlowPt.flow || 0)) maxFlowPt = pt
              }
            })
            const maxFlowTime = (Number(p.maxFlow || 0) > 0 && maxFlowPt)
              ? (maxFlowPt.short || fmtPeakTime(maxFlowPt.time))
              : '—'
            const frameStatus = isRun ? '运行' : '停运'
            const frameStatusColor = isRun ? 'green' : 'arcoblue'
            const frameFlowVal = isRun ? Number(isOverview ? (p.maxFlow || 0) : (curPt.flow || 0)) : 0
            const designLimit = Number(p.designFlow || 0)
            const isFlowNormal = !isRun || designLimit <= 0 || frameFlowVal <= designLimit
            const frameFlowText = `${Number.isFinite(frameFlowVal) ? S.round(frameFlowVal, 1) : 0} m³/s`
            const frameBasis = isOverview
              ? (isRun ? `累计 ${p.runHrs}h` : '全过程停运')
              : (isRun ? `${frameShort} · ${curPt.units}/${p.availUnits}台` : `${frameShort}`)
            const dispatchAdvice = p.enabled === false
              ? '全程停机（0 m³/s）'
              : buildScheduleSummary(p.series, (pt) => Boolean(pt && Number(pt.units || 0) > 0 && Number(pt.flow || 0) > 0), 'flow', '开机', '关机')
            return { ...p, maxFlowTime, curLevel: curPt.level, curFlow: curPt.flow, frameStatus, frameStatusColor, isFlowNormal, frameFlowText, frameBasis, dispatchAdvice }
          })
        }
        if (k === 'tide') {
          return (this.bundle.tideStations || []).map((td) => {
            const curPt = td.series[idx] || td.series[0]
            const hasWindow = Number(td.drainHrs || 0) > 0 || (Array.isArray(td.windows) && td.windows.some((w) => w.type === 'drain'))
            const hasInner = curPt.innerLevel != null
            const isBack = hasInner ? Number(curPt.total) >= Number(curPt.innerLevel) : Number(curPt.total) >= 2.2
            const frameStatus = isOverview ? (hasWindow ? '可自排' : '顶托') : (isBack ? '顶托' : '可自排')
            const frameStatusColor = (isOverview ? hasWindow : !isBack) ? 'cyan' : 'orange'
            const frameTideVal = isOverview ? td.maxTide : curPt.total
            const frameTideText = `${Number(frameTideVal || 0).toFixed(2)} m`
            const frameBasis = isOverview
              ? `峰现 ${fmtPeakTime(td.maxTideTime)}`
              : `${frameShort}`
            return { ...td, curTide: curPt.total, hasWindow, frameStatus, frameStatusColor, frameTideText, frameBasis }
          })
        }
        return this.leveeFrameRows
      },
      reverseSelectedCount() {
        return (this.reverseDrawer && this.reverseDrawer.targets || []).filter((t) => t.enabled).length
      },
      optResModeOptions() {
        return P && P.RESERVOIR_MODES ? P.RESERVOIR_MODES : [
          { value: 'level', label: '水位控制' },
          { value: 'flow', label: '流量控制' },
          { value: 'directive', label: '流量指令调度' },
          { value: 'rule', label: '规则调度' },
        ]
      },
      optResModeLabelMap() {
        return P && P.MODE_LABEL ? P.MODE_LABEL : {
          level: '水位控制',
          flow: '流量控制',
          directive: '流量指令调度',
          rule: '规则调度',
        }
      },
      optResEditorFacilities() {
        return this.optResEditorForm && P && P.facilityOptions ? P.facilityOptions(this.optResEditorForm.projectName) : []
      },
      optResEditorSchemeOptions() {
        if (!this.optResEditorForm) return []
        const list = this.optSchemesForReservoir(this.optResEditorForm.projectName)
        return list.map((sc) => ({
          label: `${sc.name}（${this.optResModeLabelMap[sc.mode] || sc.mode}${sc.isDefault ? ' · 默认' : ''}）`,
          value: sc.id,
        }))
      },
      optGatePumpList() {
        const d = this.optimizeDrawer
        if (!d) return []
        const order = Array.isArray(d.gatePumpOrder) && d.gatePumpOrder.length ? d.gatePumpOrder : OPT_GATE_PUMP_ORDER
        const list = order.map((item) => {
          const row = item.kind === 'pump'
            ? (d.pumpItems || []).find((x) => x.key === item.key)
            : (d.gateItems || []).find((x) => x.key === item.key)
          return row ? { kind: item.kind, row } : null
        }).filter(Boolean)
        ;(d.pumpItems || []).forEach((p) => {
          if (!list.some((x) => x.kind === 'pump' && x.row.key === p.key)) list.push({ kind: 'pump', row: p })
        })
        ;(d.gateItems || []).forEach((g) => {
          if (!list.some((x) => x.kind === 'gate' && x.row.key === g.key)) list.push({ kind: 'gate', row: g })
        })
        return list
      },
      optimizeChangedCount() {
        const d = this.optimizeDrawer
        if (!d) return 0
        let count = 0
        ;(d.resItems || []).forEach((it) => {
          if (this.isOptResChanged(it)) count += 1
        })
        ;(d.gateItems || []).forEach((it) => {
          if (Boolean(it.enabled) !== Boolean(it.origEnabled) || Number(it.holes) !== Number(it.origHoles) || Number(it.opening) !== Number(it.origOpening)) count += 1
        })
        ;(d.pumpItems || []).forEach((it) => {
          if (Boolean(it.enabled) !== Boolean(it.origEnabled) || Number(it.startLevel) !== Number(it.origStartLevel) || Number(it.designFlow) !== Number(it.origDesignFlow)) count += 1
        })
        return count
      },
      reverseModalTitle() {
        if (!this.task) return '目标反算设置'
        if (this.activeScope === 'single-reservoir') {
          const r0 = this.bundle && this.bundle.reservoirs && this.bundle.reservoirs[0]
          return `目标反算设置（${r0 ? r0.spec.name : '单水库'}目标水位）`
        }
        return this.isResOnlyScope
          ? '目标反算设置（水库群目标水位）'
          : '目标反算设置（余姚站 / 丈亭站控制水位）'
      },
      reverseEstTimeText() {
        const n = this.reverseSelectedCount
        if (n <= 0) return '请至少勾选 1 个控制目标'
        if (n === 1) return '约 30 ~ 60 秒（单目标快速反算）'
        if (n === 2) return '约 2 ~ 3 分钟（双目标联合寻优）'
        return `约 ${n * 2} ~ ${n * 3} 分钟（${n} 目标高维耦合寻优，运算耗时显著增加）`
      },
      filteredPlainRows() {
        const k = this.plainObjTab
        const kw = String(this.plainSearch || '').trim().toLowerCase()
        const st = this.plainStatusFilter || 'all'
        const fl = this.plainFlowFilter || 'all'
        let rows = this.plainEnrichedRows || []
        if (st !== 'all') {
          rows = rows.filter((r) => {
            if (k === 'river') {
              return st === 'overWarn'
                ? (r.frameStatus === '超警戒' || r.frameStatus === '超保证' || r.frameStatus === '超汛限' || r.frameStatus === '超防洪高')
                : r.frameStatus === st
            }
            if (k === 'gate') return r.frameStatus === st
            if (k === 'pump') return r.frameStatus === st
            if (k === 'tide') return st === 'hasDrain' ? !!r.hasWindow : !r.hasWindow
            return r.frameStatus === st
          })
        }
        if ((k === 'gate' || k === 'pump') && fl !== 'all') {
          rows = rows.filter((r) => (fl === 'normal' ? r.isFlowNormal !== false : r.isFlowNormal === false))
        }
        if (kw) {
          rows = rows.filter((r) => {
            const hay = [r.name, r.stationCode, r.sectionCode, r.controlModeLabel, r.controlMode, r.purpose, r.dataSource, r.source, r.frameStatus, r.frameRule, r.risk, r.riskRule].filter(Boolean).join(' ').toLowerCase()
            return hay.includes(kw)
          })
        }
        return rows
      },
      // 站点/工程预报诊断浮窗全量详情（Tab + 动态帧 KPI + 关联工程互跳 + 工程剖面）
      popupMeta() {
        if (!this.mapPopup || !this.bundle) return null
        const { kind, key } = this.mapPopup
        const pal = window.Forecast2ChartPalette ? window.Forecast2ChartPalette() : {
          primary: '#165DFF', secondary: '#0FC6C2', tertiary: '#722ED1', muted: '#86909C', warn: '#FF7D00', danger: '#F53F3F', ok: '#00B42A',
        }
        const leadMax = Number((this.task && this.task.leadHours) || 72)
        const obsHorizon = this.bundle.obsHorizon != null ? Number(this.bundle.obsHorizon) : Math.min(leadMax, 36)
        const timeMap = {}
        this.bundle.times.forEach((t) => { timeMap[t.relHour] = t.short })
        const EA = window.EngineeringArchive
        const step = Number(this.popupStep || 1)
        const resKeyByName = (nm) => {
          const r = this.bundle.reservoirs.find((x) => x.spec.name === nm || nm.indexOf(x.spec.name.replace('水库', '')) >= 0)
          return r ? r.spec.key : ''
        }
        const gateKeyByName = (nm) => {
          const g = this.bundle.gateResults.find((x) => x.name === nm)
          return g ? g.key : ''
        }
        const pumpKeyByName = (nm) => {
          const p = this.bundle.pumpResults.find((x) => x.name === nm)
          return p ? p.key : ''
        }

        let title = '', typeLabel = '', typeTags = [], statusTag = { text: '正常', color: 'green' }, statusKpiIndex = null, subtitle = ''
        let unit = 'm', primaryName = '主过程', refName = '', jumpTab = 'plain', jumpObj = 'river'
        let kpis = [], tabs = [{ key: 'process', label: '过程数据' }, { key: 'archive', label: '工程档案' }]
        let spec = null, auxSpec = null, rainSpec = null, flowSpec = null, triadSpecs = null, zvSpec = null, svgHtml = '', mnLinks = [], archiveItems = []
        let tableCols = [], tableRows = [], pumpUnits = [], tideWindows = [], leveeSecChecks = [], resAdvices = [], resChecks = []
        const isOv = this.isOverviewFrame
        const relH = Number(this.curFrameTime && this.curFrameTime.relHour != null ? this.curFrameTime.relHour : 0)
        const stageT1 = Number((this.task && this.task.stageT1) || 14)
        const stageT2 = Number((this.task && this.task.stageT2) || 42)
        const curStageKey = relH < stageT1 ? 'pre' : (relH < stageT2 ? 'during' : 'post')

        if (kind === 'reservoir') {
          const res = this.bundle.reservoirs.find((r) => r.spec.key === key) || this.bundle.reservoirs[0]
          const sp = res.spec
          const curPt = res.series[this.frameIdx] || res.series[0]
          const refRes = this.refBundle ? this.refBundle.reservoirs.find((r) => r.spec.key === sp.key) : null
          const evalLevel = isOv ? Number(res.stats.maxLevel) : Number(curPt.level)
          const st = M.reservoirLevelStatus ? M.reservoirLevelStatus(sp, evalLevel) : { label: '正常', color: HYDRO_ICON_GREEN }
          title = sp.name
          typeLabel = [sp.grade, sp.scale].filter(Boolean).join(' · ') || '骨干水库'
          statusTag = { text: st.label, color: st.label === '超设计' ? 'red' : st.label === '超汛限' ? 'orange' : 'green' }
          statusKpiIndex = 0
          subtitle = `流域面积 ${sp.areaKm2 || sp.basinArea || '—'} km² ｜ 总库容 ${sp.totalCap || '—'} 万m³`
          tabs = [
            { key: 'process', label: '过程数据' },
            { key: 'archive', label: '坝体剖面与档案' },
            { key: 'rule', label: '水位库容' },
            { key: 'compliance', label: '控运合规校验' },
          ]
          const zvRaw = Array.isArray(sp.zvCurve) && sp.zvCurve.length
            ? sp.zvCurve
            : (Array.isArray(sp.capacityCurve) ? sp.capacityCurve : [])
          const zvPts = zvRaw.map((c) => (
            Array.isArray(c)
              ? { z: Number(c[0]), cap: Number(c[1]), note: '' }
              : { cap: Number(c.cap), z: Number(c.z), note: c.note || '' }
          )).filter((c) => Number.isFinite(c.z) && Number.isFinite(c.cap))
          const calcCapAtZ = (zVal) => {
            const zNum = Number(zVal)
            if (!Number.isFinite(zNum)) return null
            if (zvPts.length >= 2) {
              const sorted = zvPts.slice().sort((a, b) => a.z - b.z)
              if (zNum <= sorted[0].z) return sorted[0].cap
              for (let i = 1; i < sorted.length; i += 1) {
                if (zNum <= sorted[i].z) {
                  const span = sorted[i].z - sorted[i - 1].z
                  const t = span > 0 ? (zNum - sorted[i - 1].z) / span : 0
                  return sorted[i - 1].cap + (sorted[i].cap - sorted[i - 1].cap) * t
                }
              }
              const last = sorted[sorted.length - 1]
              const prev = sorted[sorted.length - 2]
              const slope = last.z > prev.z ? (last.cap - prev.cap) / (last.z - prev.z) : 0
              return last.cap + (zNum - last.z) * slope
            }
            const baseCap = Number(sp.baseCap || 0)
            const dCap = Number(sp.dCapPerM || 150)
            return baseCap + (zNum - Number(sp.startLevel || 0)) * dCap
          }
          const absorbRefZ = isOv ? Number(sp.startLevel) : Number(curPt.level)
          const areaKm2 = Math.max(1, Number(sp.areaKm2 || sp.basinArea || 40))
          const runoffCoef = Math.max(0.25, Math.min(1, Number(sp.runoff || 0.6)))
          const curCapWan = calcCapAtZ(absorbRefZ)
          const floodCapWan = calcCapAtZ(sp.floodLimit)
          const designCapWan = calcCapAtZ(sp.designLevel)
          const dvFlood = (curCapWan != null && floodCapWan != null) ? S.round(floodCapWan - curCapWan, 1) : 0
          const dvDesign = (curCapWan != null && designCapWan != null) ? S.round(designCapWan - curCapWan, 1) : 0
          const rainToFlood = dvFlood > 0 ? S.round((10 * dvFlood) / (areaKm2 * runoffCoef), 1) : 0
          const rainToDesign = dvDesign > 0 ? S.round((10 * dvDesign) / (areaKm2 * runoffCoef), 1) : 0
          const floodCardVal = dvFlood > 0 ? `${rainToFlood.toFixed(1)} mm` : '已超汛限'
          const floodCardSub = dvFlood > 0
            ? `距汛限 ${dvFlood} 万m³ · 汛限 ${sp.floodLimit}m`
            : `超汛限 +${Math.abs(S.round(absorbRefZ - Number(sp.floodLimit), 2))} m（汛限 ${sp.floodLimit}m）`
          const designCardVal = dvDesign > 0 ? `${rainToDesign.toFixed(1)} mm` : '已超设计'
          const designCardSub = dvDesign > 0
            ? `距设计 ${dvDesign} 万m³ · 设计 ${sp.designLevel}m`
            : `超设计 +${Math.abs(S.round(absorbRefZ - Number(sp.designLevel), 2))} m（设计 ${sp.designLevel}m）`
          const absorbTitle = `按${isOv ? '起调' : '当前'}水位 ${absorbRefZ.toFixed(2)} m 核算：可纳雨量 = 10 × 剩余防洪库容(万m³) / (流域面积 ${areaKm2} km² × 径流系数 ${runoffCoef})`
          kpis = isOv
            ? [
              { label: '预报最高库水位', value: `${Number(res.stats.maxLevel).toFixed(2)} m`, sub: `峰现 ${fmtPeakTime(res.stats.maxLevelTime)}` },
              { label: '最大入库 / 出库', value: `${res.stats.inflowPeak} / ${res.stats.outflowPeak}`, sub: '单位 m³/s（预见期峰值）' },
              { label: '距超汛限可纳雨量', value: floodCardVal, sub: floodCardSub, title: absorbTitle },
              { label: '距超设计可纳雨量', value: designCardVal, sub: designCardSub, title: absorbTitle },
            ]
            : [
              { label: `${this.curFrameTime.short} 库水位`, value: `${Number(curPt.level).toFixed(2)} m`, sub: refRes ? `最高 ${Number(res.stats.maxLevel).toFixed(2)} m · 对比方案 ${refRes.stats.maxLevel} m` : `预见期最高 ${Number(res.stats.maxLevel).toFixed(2)} m` },
              { label: '当前入库 / 出库', value: `${curPt.inflow} / ${curPt.outflow}`, sub: `单位 m³/s（峰值 ${res.stats.inflowPeak}/${res.stats.outflowPeak}）` },
              { label: '距超汛限可纳雨量', value: floodCardVal, sub: floodCardSub, title: absorbTitle },
              { label: '距超设计可纳雨量', value: designCardVal, sub: designCardSub, title: absorbTitle },
            ]
          triadSpecs = buildReservoirTriadSpecs({
            res,
            refRes,
            leadMax,
            timeMap,
            pal,
            showObserved: this.showObserved,
            obsHorizon,
            curFrameRelHour: this.curFrameTime.relHour,
            compact: true,
          })
          spec = triadSpecs ? triadSpecs.levelSpec : null
          if (zvPts.length) {
            zvSpec = {
              type: 'view',
              scale: { x: { nice: true }, y: { nice: true } },
              axis: { x: { title: '库容（万m³）' }, y: { title: '水位（m）' } },
              children: [
                { type: 'area', data: zvPts, encode: { x: 'cap', y: 'z' }, style: { fill: pal.primary, fillOpacity: 0.16 }, tooltip: false },
                { type: 'line', data: zvPts, encode: { x: 'cap', y: 'z' }, style: { stroke: pal.primary, lineWidth: 2.2 }, tooltip: { title: (d) => `库容 ${d.cap} 万m³`, items: [{ channel: 'y', name: '对应库水位', valueFormatter: (v) => `${v} m` }] } },
                {
                  type: 'lineY',
                  data: [{ y: sp.floodLimit, text: `汛限 ${sp.floodLimit}m` }],
                  encode: { y: 'y' },
                  style: { stroke: pal.warn, lineDash: [4, 3], lineWidth: 1.3 },
                  labels: [{ text: 'text', position: 'right', dy: -6, style: { fill: pal.warn, fontSize: 10 } }],
                  tooltip: false,
                },
                {
                  type: 'lineY',
                  data: [{ y: evalLevel, text: isOv ? `最高 ${evalLevel.toFixed(2)}m` : `当前 ${evalLevel.toFixed(2)}m` }],
                  encode: { y: 'y' },
                  style: { stroke: pal.danger, lineWidth: 1.6 },
                  labels: [{ text: 'text', position: 'left', dy: -6, style: { fill: pal.danger, fontSize: 10 } }],
                  tooltip: false,
                },
              ],
            }
          }
          svgHtml = buildDamProfileSvg(res, curPt, isOv)
          archiveItems = [
            { label: '工程坝型', value: sp.damType || '—' },
            { label: '死水位 / 汛限水位', value: `${sp.deadLevel} m / ${sp.floodLimit} m` },
            { label: '正常蓄水位 / 防洪高', value: `${sp.normalPool || sp.normalLevel || sp.floodLimit} m / ${sp.floodHigh} m` },
            { label: '设计 / 校核洪水位', value: `${sp.designLevel} m / ${sp.checkLevel} m` },
            { label: '最大泄流 / 安全泄量', value: `${sp.maxDischarge} m³/s / ${sp.safeDischarge} m³/s` },
            { label: '调度运用计划', value: sp.activePlanPeriod ? `${sp.activePlanPeriod.year ? sp.activePlanPeriod.year + '年 ' : ''}${sp.activePlanPeriod.condition}（控运 ${sp.activePlanPeriod.controlLevel}m）` : '常规汛限控制' },
          ]
          resAdvices = (res.advices || []).map((ad) => {
            const editKey = `${sp.key}::${ad.stageKey}`
            const edited = this.adviceEdits && this.adviceEdits[editKey]
            return edited ? { ...ad, ...edited, isEdited: true } : { ...ad, isEdited: false }
          })
          resChecks = res.checks || []
          if (this.showPlainTabs) {
            mnLinks = [{ kind: 'river', key: 'st-yy', label: '余姚站（下游干流对照）', role: '下游防洪控制' }]
          }
          tableCols = [
            { title: '时刻', dataIndex: 'time', width: 120 },
            { title: '雨量(mm)', dataIndex: 'rain', width: 78 },
            { title: '水位(m)', dataIndex: 'level', width: 78 },
            { title: '入库(m³/s)', dataIndex: 'inflow', width: 88 },
            { title: '出库(m³/s)', dataIndex: 'outflow', width: 88 },
          ]
          tableRows = filterSeriesByStep(res.series, step)
          jumpTab = 'reservoir'
        } else if (kind === 'river') {
          const st = resolveRiverStation(this.bundle, key, true)
          const refSt = this.refBundle ? resolveRiverStation(this.refBundle, st.key, false) : null
          const curPt = st.series[this.frameIdx] || st.series[0]
          const evalLevel = isOv ? Number(st.maxLevel) : Number(curPt.level)
          const lvSt = (st.warn != null && st.ensure != null && M.riverLevelStatus)
            ? M.riverLevelStatus(st, evalLevel)
            : {
              label: (st.ensure != null && evalLevel >= st.ensure) ? '超保证' : ((st.warn != null && evalLevel >= st.warn) ? '超警戒' : '正常'),
              color: HYDRO_ICON_GREEN,
            }
          const secObj = (window.SpatialArchive && window.SpatialArchive.data && Array.isArray(window.SpatialArchive.data.sections))
            ? (window.SpatialArchive.data.sections.find((s) => s.code === st.sectionCode || s.station === st.name || s.station + '站' === st.name) || null)
            : null
          const hasCrest = st.crestLeft != null && st.crestRight != null && Number.isFinite(Number(st.crestLeft)) && Number.isFinite(Number(st.crestRight))
          const minCrest = hasCrest ? Math.min(Number(st.crestLeft), Number(st.crestRight)) : null
          const initLv = st.initLevel != null ? Number(st.initLevel) : Number((st.series[this.t0Idx] || curPt).level)
          const warnTxt = st.warn != null ? `${st.warn}m` : '—'
          const ensureTxt = st.ensure != null ? `${st.ensure}m` : '—'
          const monInfo = resolveMonitoringStationInfo(st.stationCode || st.code, st.name, 'river-level')
          const stationRain = monInfo.hasRain
            ? buildStationRainData(this.bundle.cityRainSeries, st.stationCode || st.name, obsHorizon, this.showObserved)
            : null
          const rainByHour = {}
          if (stationRain) {
            stationRain.series.forEach((rp) => { rainByHour[rp.relHour] = rp })
          }
          const hasRiverFlow = monInfo.hasFlow || (Array.isArray(st.series) && st.series.some((pt) => pt && pt.flow != null && Number.isFinite(Number(pt.flow))))
          const stationFlow = hasRiverFlow
            ? buildStationFlowData(st, refSt, obsHorizon, this.showObserved)
            : null
          const flowByHour = {}
          if (stationFlow) {
            stationFlow.series.forEach((fp) => { flowByHour[fp.relHour] = fp })
          }
          title = `${st.name}（${st.stationCode || '核心水位站'}）`
          typeLabel = monInfo.typeTags.map((tg) => tg.text).join(' / ') || '河道水位站'
          typeTags = monInfo.typeTags
          statusTag = { text: lvSt.label, color: lvSt.label === '超保证' ? 'red' : lvSt.label === '超警戒' ? 'orange' : 'green' }
          statusKpiIndex = 0
          subtitle = [
            st.isExtended ? '重点关注河道水位站 · 预报水位过程' : `断面 ${st.sectionCode || '—'}`,
            stationRain ? `预见期测站累计雨量 ${stationRain.totalFcRain.toFixed(1)} mm（最大小时 ${stationRain.maxHourRain.toFixed(1)} mm）` : '',
            stationFlow ? `预报峰值流量 ${stationFlow.maxFlow.toFixed(1)} m³/s` : '',
          ].filter(Boolean).join(' ｜ ')
          tabs = [{ key: 'process', label: '过程数据' }, { key: 'archive', label: '关联断面与工程' }]
          kpis = isOv
            ? [
              { label: '预报最高水位', value: `${Number(st.maxLevel).toFixed(2)} m`, sub: `峰现 ${fmtPeakTime(st.maxTime)}` },
              {
                label: '警戒 / 保证水位',
                value: `${warnTxt} / ${ensureTxt}`,
                sub: hasCrest
                  ? `起报水位 ${initLv.toFixed(2)} m`
                  : (st.warn != null
                    ? `峰较警 ${st.maxLevel - st.warn >= 0 ? '+' : ''}${S.round(st.maxLevel - st.warn, 2)} m`
                    : '水位预警阈值'),
              },
              hasCrest
                ? { label: '有效堤顶 / 峰时超高', value: `${minCrest.toFixed(2)} m`, sub: `峰时超高 ${S.round(minCrest - st.maxLevel, 2)} m` }
                : { label: '起报水位 / 最大涨幅', value: `${initLv.toFixed(2)} m`, sub: `预见期涨幅 +${S.round(Math.max(0, st.maxLevel - initLv), 2)} m` },
              { label: '超警 / 超保历时', value: `${st.overWarnHrs || 0}h / ${st.overEnsureHrs || 0}h`, sub: refSt ? `对比方案峰 ${refSt.maxLevel}m` : (st.isExtended ? '重点关注河道水位站' : '代表断面校核') },
            ]
            : [
              { label: `${this.curFrameTime.short} 水位`, value: `${Number(curPt.level).toFixed(2)} m`, sub: `警戒 ${warnTxt} / 保证 ${ensureTxt}` },
              { label: `${leadMax}h 最高水位`, value: `${Number(st.maxLevel).toFixed(2)} m`, sub: `峰现 ${fmtPeakTime(st.maxTime)}` },
              hasCrest
                ? { label: '有效堤顶 / 实时超高', value: `${minCrest.toFixed(2)} m`, sub: `实时超高 ${S.round(minCrest - curPt.level, 2)} m` }
                : {
                  label: '距警戒水位',
                  value: st.warn != null ? `${curPt.level - st.warn >= 0 ? '+' : ''}${S.round(curPt.level - st.warn, 2)} m` : '—',
                  sub: st.ensure != null ? `距保证 ${curPt.level - st.ensure >= 0 ? '+' : ''}${S.round(curPt.level - st.ensure, 2)} m` : '重点关注水位站',
                },
              { label: '超警 / 超保历时', value: `${st.overWarnHrs || 0}h / ${st.overEnsureHrs || 0}h`, sub: refSt ? `对比方案峰 ${refSt.maxLevel}m` : (st.isExtended ? '重点关注河道水位站' : '代表断面实时校核') },
            ]
          const rvMarks = buildHydroLineMarks({
            arr: st.series,
            obsHorizon,
            showObserved: this.showObserved,
            obsField: 'observed',
            valField: 'level',
            refArr: refSt ? refSt.series : null,
            obsName: '实测水位',
            fcName: '本方案预报水位',
            refName: '对比方案预报水位',
            obsColor: '#1D2129',
            fcColor: pal.primary,
            refColor: pal.muted,
            unit: 'm',
          })
          const children = rvMarks.children.slice()
          const extraLines = []
          if (st.warn != null && Number.isFinite(Number(st.warn))) extraLines.push({ y: Number(st.warn), color: pal.warn, text: `警戒 ${st.warn}m` })
          if (st.ensure != null && Number.isFinite(Number(st.ensure))) extraLines.push({ y: Number(st.ensure), color: '#FF7D00', text: `保证 ${st.ensure}m` })
          if (hasCrest) extraLines.push({ y: minCrest, color: pal.danger, text: `有效堤顶 ${minCrest.toFixed(2)}m` })
          extraLines.forEach((ln) => {
            children.push({ type: 'lineY', data: [{ y: ln.y, text: ln.text }], encode: { y: 'y' }, style: { stroke: ln.color, lineWidth: 1.3, lineDash: [5, 3] }, labels: [{ text: 'text', position: 'right', dy: -6, style: { fill: ln.color, fontSize: 10 } }], tooltip: false })
          })
          children.push({ type: 'lineX', data: [{ x: 0 }], encode: { x: 'x' }, style: { stroke: '#4E5969', lineWidth: 1.1, lineDash: [3, 2] }, tooltip: false })
          children.push({ type: 'lineX', data: [{ x: this.curFrameTime.relHour }], encode: { x: 'x' }, style: { stroke: pal.danger, lineWidth: 1.8 }, tooltip: false })
          const allVals = rvMarks.allVals.concat(extraLines.map((ln) => ln.y)).filter(Number.isFinite)
          const minY = allVals.length ? Math.min(...allVals) : 0
          const maxY = allVals.length ? Math.max(...allVals) : 4
          const pad = Math.max((maxY - minY) * 0.14, 0.2)
          spec = {
            type: 'view',
            scale: { x: { domainMin: -24, domainMax: leadMax }, y: { domainMin: Number((minY - pad).toFixed(2)), domainMax: Number((maxY + pad).toFixed(2)), nice: true }, color: { domain: rvMarks.domain, range: rvMarks.range } },
            axis: { x: { title: false, labelFormatter: (v) => (timeMap[Number(v)] ? timeMap[Number(v)].slice(0, 11) : '') }, y: { title: '水位（m）' } },
            legend: { color: { position: 'top' } },
            interaction: { tooltip: { shared: true } },
            children,
          }
          if (stationRain) {
            rainSpec = buildStationRainSpec({
              rainData: stationRain,
              leadMax,
              timeMap,
              pal,
              showObserved: this.showObserved,
              obsHorizon,
              curFrameRelHour: this.curFrameTime.relHour,
            })
          }
          if (stationFlow) {
            flowSpec = buildStationFlowSpec({
              flowData: stationFlow,
              leadMax,
              timeMap,
              pal,
              showObserved: this.showObserved,
              obsHorizon,
              curFrameRelHour: this.curFrameTime.relHour,
            })
          }
          svgHtml = buildRiverSectionSvg(st, evalLevel, secObj, isOv)
          archiveItems = [
            { label: '测站名称 / 编码', value: `${st.name}（${st.stationCode || '—'}）` },
            { label: '测站类型（对齐水雨情）', value: typeLabel },
            { label: '对应通用断面', value: `${st.sectionCode || '—'} · 河底 ${st.bed != null ? st.bed : '-1.5'} m` },
            { label: '左岸 / 右岸堤顶', value: hasCrest ? `${st.crestLeft} m / ${st.crestRight} m` : '—' },
            { label: '警戒 / 保证水位', value: `${warnTxt} / ${ensureTxt}` },
          ]
          if (stationRain) {
            archiveItems.push({
              label: '测站降雨统计',
              value: `预报累计 ${stationRain.totalFcRain.toFixed(1)} mm · 最大1h ${stationRain.maxHourRain.toFixed(1)} mm · 实测前24h ${stationRain.obsTotalRain.toFixed(1)} mm`,
            })
          }
          if (stationFlow) {
            archiveItems.push({
              label: '测站流量统计',
              value: `预报峰值流量 ${stationFlow.maxFlow.toFixed(1)} m³/s（${fmtPeakTime(stationFlow.maxFlowTime)}）` + (stationFlow.obsMaxFlow != null ? ` · 实测最大 ${stationFlow.obsMaxFlow.toFixed(1)} m³/s` : ''),
            })
          }
          // 关联水利工程列表
          if (EA && typeof EA.engineeringsForStation === 'function') {
            const rels = EA.engineeringsForStation(st.name)
            rels.forEach((rel) => {
              const pName = rel.project && rel.project.name
              if (!pName) return
              if (rel.project.type === 'gate') {
                const gk = gateKeyByName(pName)
                if (gk) mnLinks.push({ kind: 'gate', key: gk, label: pName, role: rel.roleLabel })
              } else if (rel.project.type === 'pump') {
                const pk = pumpKeyByName(pName)
                if (pk) mnLinks.push({ kind: 'pump', key: pk, label: pName, role: rel.roleLabel })
              } else if (rel.project.type === 'reservoir') {
                const rk = resKeyByName(pName)
                if (rk) mnLinks.push({ kind: 'reservoir', key: rk, label: pName, role: rel.roleLabel })
              } else if (rel.project.type === 'levee') {
                const hitLv = this.bundle.leveeSegments.find((l) => l.stationKey === st.key)
                if (hitLv) mnLinks.push({ kind: 'levee', key: hitLv.key, label: hitLv.name, role: rel.roleLabel })
              }
            })
          }
          ;(this.bundle.leveeSegments || []).filter((l) => l.stationKey === st.key).forEach((lv) => {
            if (!mnLinks.some((m) => m.kind === 'levee' && m.key === lv.key)) {
              mnLinks.push({ kind: 'levee', key: lv.key, label: lv.name, role: '沿程堤防风险段' })
            }
          })
          tableCols = [
            { title: '时刻', dataIndex: 'time', width: 124 },
            ...(stationRain ? [
              { title: '时段雨量(mm)', dataIndex: 'rain', width: 92 },
              { title: '累计雨量(mm)', dataIndex: 'cumRain', width: 92 },
            ] : []),
            { title: '预测水位(m)', dataIndex: 'level', width: 92 },
            ...(stationFlow ? [{ title: '预测流量(m³/s)', dataIndex: 'flow', width: 102 }] : []),
            { title: '距警戒(m)', dataIndex: 'toWarn', width: 86 },
            { title: '最小超高(m)', dataIndex: 'free', width: 86 },
          ]
          tableRows = filterSeriesByStep(st.series, step).map((pt) => {
            const rp = rainByHour[Number(pt.relHour)]
            const fp = flowByHour[Number(pt.relHour)]
            return {
              ...pt,
              rain: rp ? rp.rain : 0,
              cumRain: rp ? rp.cumRain : 0,
              flow: fp && fp.flow != null ? fp.flow : '—',
              toWarn: st.warn != null ? S.round(pt.level - st.warn, 2) : '—',
              free: hasCrest ? S.round(minCrest - pt.level, 2) : '—',
            }
          })
          jumpObj = 'river'
        } else if (kind === 'gate') {
          const g = this.bundle.gateResults.find((x) => x.key === key) || this.bundle.gateResults[0]
          const curPt = g.series[this.frameIdx] || g.series[0]
          const isOpen = Boolean(curPt && curPt.isOpen)
          title = g.name
          typeLabel = g.hasTide ? '外江挡潮闸' : '内河节制闸'
          statusTag = { text: curPt.state || (g.enabled ? '关闭' : '禁用'), color: isOpen ? 'green' : 'arcoblue' }
          statusKpiIndex = 2
          subtitle = `总孔数 ${g.totalHoles} 孔（${g.holeSize || '标准'}）${g.note ? ' · ' + g.note : ''} ｜ ${g.controlModeLabel}`
          tabs = [{ key: 'process', label: '过程数据' }, { key: 'archive', label: '闸门立面与档案' }]
          kpis = [
            { label: '内河 / 外江水位', value: `${curPt.inner} / ${curPt.outer} m`, sub: `水头差 ${(curPt.inner - curPt.outer).toFixed(2)} m` },
            { label: '最高闸上水位 / 峰现', value: `${g.innerPeak || curPt.inner} m`, sub: `峰现 ${fmtPeakTime(g.innerPeakTime)}` },
            { label: `${leadMax}h 峰值过流`, value: `${g.maxFlow} m³/s`, sub: `设计 ${g.designFlow} m³/s · 当前 ${curPt.flow}m³/s` },
            { label: g.hasTide ? '自排 / 挡潮次数' : '有效开启时长', value: g.hasTide ? `${g.drainHrs}h / ${g.blockCount}次` : `${g.drainHrs}h`, sub: `总排量 ${g.totalVol} 万m³` },
          ]
          spec = this.buildGateLevelSpec(g, true)
          auxSpec = this.buildGateFlowSpec(g)
          svgHtml = buildSluiceGateSvg(g, curPt)
          archiveItems = [
            { label: '工程类型 / 孔径', value: `${typeLabel} · ${g.totalHoles}孔（${g.holeSize || '—'}）` },
            { label: '调度方式 / 参数', value: `${g.controlModeLabel} · 设定开度 ${g.opening}m · 开闸差 ≥${g.openDiff}m` },
            { label: '绑定内河参考站', value: (this.bundle.riverStations.find((s) => s.key === g.innerKey) || {}).name || '余姚站' },
            { label: '绑定外江潮位边界', value: g.hasTide ? ((this.bundle.tideStations.find((t) => t.key === g.tideKey) || {}).name || '外江潮位') : '内河衔接段（无外江挡潮）' },
          ]
          if (g.innerKey) {
            const innerSt = this.bundle.riverStations.find((s) => s.key === g.innerKey)
            if (innerSt) mnLinks.push({ kind: 'river', key: innerSt.key, label: innerSt.name, role: '内河代表水位' })
          }
          if (g.hasTide && g.tideKey) {
            const outerTd = this.bundle.tideStations.find((t) => t.key === g.tideKey)
            if (outerTd) mnLinks.push({ kind: 'tide', key: outerTd.key, label: outerTd.name, role: '外江潮位边界' })
          }
          tableCols = [
            { title: '时刻', dataIndex: 'time', width: 120 },
            { title: '内河(m)', dataIndex: 'inner', width: 72 },
            { title: '外江(m)', dataIndex: 'outer', width: 72 },
            { title: '开孔', dataIndex: 'openHoles', width: 58 },
            { title: '流量(m³/s)', dataIndex: 'flow', width: 82 },
            { title: '工况', dataIndex: 'state', width: 82 },
          ]
          tableRows = filterSeriesByStep(g.series, step)
          jumpObj = 'gate'
        } else if (kind === 'pump') {
          const p = this.bundle.pumpResults.find((x) => x.key === key) || this.bundle.pumpResults[0]
          const curPt = p.series[this.frameIdx] || p.series[0]
          const isRun = Number(curPt.units || 0) > 0
          title = p.name
          typeLabel = '重点泵站'
          statusTag = { text: isRun ? `运行 ${curPt.units}/${p.availUnits}台` : (p.enabled ? '停机待命' : '停用'), color: isRun ? 'green' : 'arcoblue' }
          statusKpiIndex = 2
          subtitle = `装机 ${p.totalUnits} 台 · 单机 ${p.unitFlow} m³/s · 设计总流量 ${p.designFlow} m³/s`
          tabs = [{ key: 'process', label: '过程数据' }, { key: 'archive', label: '机组工况与档案' }]
          kpis = [
            { label: '站前 / 出水池水位', value: `${curPt.level} / ${curPt.outerLevel || '—'} m`, sub: `开 ${p.effStart}m / 停 ${p.stopLevel}m` },
            { label: '最高站前水位 / 峰现', value: `${p.inPeak || curPt.level} m`, sub: `峰现 ${fmtPeakTime(p.inPeakTime)}` },
            { label: `${leadMax}h 峰值抽排`, value: `${p.maxFlow} m³/s`, sub: `峰值 ${p.peakUnits}/${p.availUnits} 台 · 当前 ${curPt.flow}m³/s` },
            { label: '累计运行 / 水量', value: `${p.runHrs}h`, sub: `累计 ${p.totalVol} 万m³` },
          ]
          spec = this.buildPumpLevelSpec(p)
          auxSpec = this.buildPumpFlowSpec(p)
          svgHtml = buildPumpUnitSvg(p, curPt)
          pumpUnits = Array.isArray(curPt.unitDetails) && curPt.unitDetails.length
            ? curPt.unitDetails
            : Array.from({ length: p.totalUnits }, (_, i) => ({
              no: `${i + 1}#机组`,
              running: i < Number(curPt.units || 0),
              flow: i < Number(curPt.units || 0) ? p.unitFlow : 0,
            }))
          archiveItems = [
            { label: '装机与单机能力', value: `${p.totalUnits} 台可用 · 单机 ${p.unitFlow} m³/s · 总设计 ${p.designFlow} m³/s` },
            { label: '控制方式与阈值', value: `${p.controlMode} · 开机 ${p.effStart} m / 停机 ${p.stopLevel} m` },
            { label: '代表内河站 / 出水口', value: `${(this.bundle.riverStations.find((s) => s.key === p.innerKey) || {}).name || '—'} → ${p.outerName || '外河'}` },
          ]
          if (p.innerKey) {
            const innerSt = this.bundle.riverStations.find((s) => s.key === p.innerKey)
            if (innerSt) mnLinks.push({ kind: 'river', key: innerSt.key, label: innerSt.name, role: '站前内河监测' })
          }
          tableCols = [
            { title: '时刻', dataIndex: 'time', width: 120 },
            { title: '站前(m)', dataIndex: 'level', width: 72 },
            { title: '出水(m)', dataIndex: 'outerLevel', width: 72 },
            { title: '开机台数', dataIndex: 'units', width: 72 },
            { title: '流量(m³/s)', dataIndex: 'flow', width: 85 },
          ]
          tableRows = filterSeriesByStep(p.series, step)
          jumpObj = 'pump'
        } else if (kind === 'tide') {
          const td = this.bundle.tideStations.find((x) => x.key === key) || this.bundle.tideStations[0]
          const refTd = this.refBundle ? this.refBundle.tideStations.find((x) => x.key === td.key) : null
          const curPt = td.series[this.frameIdx] || td.series[0]
          const surgeText = Number(td.surgePeak) >= 0 ? `+${td.surgePeak}` : `${td.surgePeak}`
          const isBackwater = curPt.innerLevel != null ? Number(curPt.total) >= Number(curPt.innerLevel) : Number(curPt.total) >= 2.2
          const tdMonInfo = resolveMonitoringStationInfo(td.stationCode || td.code, td.name, 'tide')
          const tdRain = tdMonInfo.hasRain
            ? buildStationRainData(this.bundle.cityRainSeries, td.stationCode || td.name, obsHorizon, this.showObserved)
            : null
          const tdRainByHour = {}
          if (tdRain) tdRain.series.forEach((rp) => { tdRainByHour[rp.relHour] = rp })
          const hasTdFlow = tdMonInfo.hasFlow || (Array.isArray(td.series) && td.series.some((pt) => pt && pt.flow != null && Number.isFinite(Number(pt.flow))))
          const tdFlow = hasTdFlow
            ? buildStationFlowData({ ...td, series: td.series.map((pt) => ({ ...pt, level: pt.total, observed: pt.obsTide })) }, refTd ? { ...refTd, series: refTd.series.map((pt) => ({ ...pt, level: pt.total })) } : null, obsHorizon, this.showObserved)
            : null
          const tdFlowByHour = {}
          if (tdFlow) tdFlow.series.forEach((fp) => { tdFlowByHour[fp.relHour] = fp })
          title = td.name
          typeLabel = `潮汐站 · ${td.dataSource || td.source}`
          typeTags = tdMonInfo.typeTags.length ? tdMonInfo.typeTags : [{ text: typeLabel, color: 'orange' }]
          statusTag = { text: isBackwater ? '外潮顶托（倒灌风险）' : '可候潮自排', color: isBackwater ? 'orange' : 'green' }
          statusKpiIndex = 0
          subtitle = [
            `${td.seaArea || '杭州湾-甬江口边界'} ｜ 风暴增水 ${surgeText}m`,
            tdRain ? `预见期测站累计雨量 ${tdRain.totalFcRain.toFixed(1)} mm` : '',
            tdFlow ? `预报峰值流量 ${tdFlow.maxFlow.toFixed(1)} m³/s` : '',
          ].filter(Boolean).join(' ｜ ')
          tabs = [{ key: 'process', label: '过程数据' }, { key: 'archive', label: '口门窗口与边界档案' }]
          const diff = curPt.innerLevel != null ? S.round(curPt.innerLevel - curPt.total, 2) : null
          kpis = [
            { label: '当前合成潮位', value: `${curPt.total} m`, sub: `天文潮 ${curPt.astro}m` },
            { label: '对照内河 / 水头差', value: curPt.innerLevel != null ? `${curPt.innerLevel} m` : '—', sub: diff != null ? `水头差 ${diff >= 0 ? '+' : ''}${diff}m` : '对照外潮基线' },
            { label: `${leadMax}h 最高潮位`, value: `${td.maxTide} m`, sub: `峰现 ${fmtPeakTime(td.maxTideTime)} · 天文 ${td.astroPeak}m` },
            { label: '顶托 / 自排历时', value: `${td.backwaterHrs}h / ${td.drainHrs || 0}h`, sub: `共 ${td.windows ? td.windows.length : 0} 个潮汐周期窗` },
          ]
          const tdMarks = buildHydroLineMarks({
            arr: td.series,
            obsHorizon,
            showObserved: this.showObserved,
            obsField: 'obsTide',
            valField: 'total',
            refArr: refTd ? refTd.series : null,
            obsName: '实测潮位',
            fcName: '预报合成潮位',
            refName: '对比方案预报潮位',
            obsColor: '#1D2129',
            fcColor: pal.primary,
            refColor: pal.muted,
            unit: 'm',
          })
          const aData = td.series.map((pt) => ({ relHour: pt.relHour, time: pt.short, value: pt.astro, series: '天文潮基线' }))
          const children = tdMarks.children.slice()
          children.unshift({ type: 'line', data: aData, encode: { x: 'relHour', y: 'value', color: 'series' }, style: { lineWidth: 1.7, lineDash: [4, 3] }, tooltip: { title: (d) => `${d.time}`, items: [{ channel: 'y', name: '天文潮基线', valueFormatter: (v) => `${v} m` }] } })
          const dom = ['天文潮基线'].concat(tdMarks.domain)
          const rng = [pal.secondary].concat(tdMarks.range)
          if (td.series.some((pt) => pt.innerLevel != null)) {
            const innerMarks = buildHydroLineMarks({
              arr: td.series,
              obsHorizon,
              showObserved: this.showObserved,
              obsField: 'obsInner',
              valField: 'innerLevel',
              obsName: '实测对照内河',
              fcName: '预报对照内河',
              obsColor: '#009A29',
              fcColor: pal.ok,
              unit: 'm',
              lineWidth: 2.0,
            })
            innerMarks.children.forEach((c) => children.push(c))
            innerMarks.domain.forEach((d, di) => { dom.push(d); rng.push(innerMarks.range[di]) })
          }
          children.push({ type: 'lineX', data: [{ x: 0 }], encode: { x: 'x' }, style: { stroke: '#4E5969', lineWidth: 1.1, lineDash: [3, 2] }, tooltip: false })
          children.push({ type: 'lineX', data: [{ x: this.curFrameTime.relHour }], encode: { x: 'x' }, style: { stroke: pal.danger, lineWidth: 1.8 }, tooltip: false })
          spec = {
            type: 'view',
            scale: { x: { domainMin: -24, domainMax: leadMax }, y: { nice: true }, color: { domain: dom, range: rng } },
            axis: { x: { title: false, labelFormatter: (v) => (timeMap[Number(v)] ? timeMap[Number(v)].slice(0, 11) : '') }, y: { title: '潮位 / 水位（m）' } },
            legend: { color: { position: 'top' } },
            interaction: { tooltip: { shared: true } },
            children,
          }
          if (tdRain) {
            rainSpec = buildStationRainSpec({
              rainData: tdRain,
              leadMax,
              timeMap,
              pal,
              showObserved: this.showObserved,
              obsHorizon,
              curFrameRelHour: this.curFrameTime.relHour,
            })
          }
          if (tdFlow) {
            flowSpec = buildStationFlowSpec({
              flowData: tdFlow,
              leadMax,
              timeMap,
              pal,
              showObserved: this.showObserved,
              obsHorizon,
              curFrameRelHour: this.curFrameTime.relHour,
            })
          }
          tideWindows = td.windows || []
          archiveItems = [
            { label: '边界站点 / 海区', value: `${td.name} · ${td.seaArea || '杭州湾南岸'}` },
            { label: '数据来源 / 增水修正', value: `${td.dataSource || td.source} · ${surgeText} m` },
            { label: '对照内河测站', value: (this.bundle.riverStations.find((s) => s.key === td.innerKey) || {}).name || '—' },
            { label: '对应挡潮口门', value: (this.bundle.gateResults.find((g) => g.key === td.gateKey) || {}).name || '甬江口/外潮边界' },
          ]
          if (td.gateKey) {
            const gObj = this.bundle.gateResults.find((g) => g.key === td.gateKey)
            if (gObj) mnLinks.push({ kind: 'gate', key: gObj.key, label: gObj.name, role: '关联挡潮闸' })
          }
          if (td.innerKey) {
            const stObj = this.bundle.riverStations.find((s) => s.key === td.innerKey)
            if (stObj) mnLinks.push({ kind: 'river', key: stObj.key, label: stObj.name, role: '对照内河水位' })
          }
          tableCols = [
            { title: '时刻', dataIndex: 'time', width: 120 },
            ...(tdRain ? [
              { title: '时段雨量(mm)', dataIndex: 'rain', width: 88 },
              { title: '累计雨量(mm)', dataIndex: 'cumRain', width: 88 },
            ] : []),
            { title: '天文潮(m)', dataIndex: 'astro', width: 82 },
            { title: '增水(m)', dataIndex: 'surge', width: 72 },
            { title: '合成潮位(m)', dataIndex: 'total', width: 92 },
            ...(tdFlow ? [{ title: '预测流量(m³/s)', dataIndex: 'flow', width: 102 }] : []),
            { title: '内河(m)', dataIndex: 'innerLevel', width: 78 },
          ]
          tableRows = filterSeriesByStep(td.series, step).map((pt) => {
            const rp = tdRainByHour[Number(pt.relHour)]
            const fp = tdFlowByHour[Number(pt.relHour)]
            return {
              ...pt,
              ...(tdRain ? { rain: rp ? rp.rain : 0, cumRain: rp ? rp.cumRain : 0 } : {}),
              ...(tdFlow ? { flow: fp && fp.flow != null ? fp.flow : '—' } : {}),
            }
          })
          jumpObj = 'tide'
        } else {
          const lv = this.leveeFrameRows.find((x) => x.key === key) || this.leveeFrameRows[0] || this.bundle.leveeSegments[0]
          const st = this.bundle.riverStations.find((s) => s.key === lv.stationKey) || this.bundle.riverStations[0]
          const refSt = this.refBundle ? this.refBundle.riverStations.find((s) => s.key === st.key) : null
          const curPt = { level: lv.curLevel ?? lv.maxLevel }
          title = lv.name
          typeLabel = `堤防风险段 · ${lv.lengthKm}km`
          statusTag = { text: lv.frameStatus || lv.risk, color: lv.frameStatusColor || lv.riskTagColor }
          statusKpiIndex = 0
          subtitle = `断面 ${(lv.secChecks || []).map((s) => s.name).join(' / ') || lv.stationName} ｜ ${lv.frameBasis || lv.maxTime}`
          tabs = [{ key: 'process', label: '过程数据与断面校核' }, { key: 'archive', label: '左右岸堤防剖面与档案' }]
          kpis = this.isOverviewFrame
            ? [
              { label: '代表站最高水位', value: `${lv.maxLevel} m`, sub: `代表测站 ${st.name} · 峰现 ${fmtPeakTime(lv.maxTime)}` },
              { label: '左/右岸最小超高', value: `${S.round(lv.crestLeft - lv.maxLevel, 2)} / ${S.round(lv.crestRight - lv.maxLevel, 2)} m`, sub: `有效堤顶 ${lv.minCrest} m` },
              { label: '预警 / 保证水位', value: `${lv.warn} / ${lv.ensure} m`, sub: `最薄弱超高 ${lv.freeboard} m` },
              { label: '超警 / 超保历时', value: `${lv.overWarnHrs || 0}h / ${lv.overEnsureHrs || 0}h`, sub: `全过程最高：${lv.risk}` },
            ]
            : [
              { label: '代表站当前水位', value: `${curPt.level} m`, sub: `代表测站 ${st.name}` },
              { label: '左/右岸当前超高', value: `${S.round(lv.crestLeft - curPt.level, 2)} / ${S.round(lv.crestRight - curPt.level, 2)} m`, sub: `有效堤顶 ${lv.minCrest} m` },
              { label: `${leadMax}h 最高 / 最小超高`, value: `${lv.maxLevel} m`, sub: `峰现 ${fmtPeakTime(lv.maxTime)} · 超高 ${lv.freeboard}m` },
              { label: '超警 / 超保历时', value: `${lv.overWarnHrs || 0}h / ${lv.overEnsureHrs || 0}h`, sub: `全过程最高：${lv.risk}` },
            ]
          const lvMarks = buildHydroLineMarks({
            arr: st.series,
            obsHorizon,
            showObserved: this.showObserved,
            obsField: 'observed',
            valField: 'level',
            refArr: refSt ? refSt.series : null,
            obsName: `${st.name}实测水位`,
            fcName: `${st.name}预报水位`,
            refName: '对比方案预报水位',
            obsColor: '#1D2129',
            fcColor: pal.primary,
            refColor: pal.muted,
            unit: 'm',
          })
          const children = lvMarks.children.slice()
          ;[
            { y: lv.warn, color: '#F7BA1E', text: `预警水位 ${lv.warn}m` },
            { y: lv.ensure, color: '#FF7D00', text: `保证水位 ${lv.ensure}m` },
            { y: lv.minCrest, color: '#F53F3F', text: `有效堤顶 ${lv.minCrest}m` },
          ].forEach((ln) => {
            children.push({ type: 'lineY', data: [{ y: ln.y, text: ln.text }], encode: { y: 'y' }, style: { stroke: ln.color, lineWidth: 1.3, lineDash: [5, 3] }, labels: [{ text: 'text', position: 'right', dy: -6, style: { fill: ln.color, fontSize: 10 } }], tooltip: false })
          })
          children.push({ type: 'lineX', data: [{ x: 0 }], encode: { x: 'x' }, style: { stroke: '#4E5969', lineWidth: 1.1, lineDash: [3, 2] }, tooltip: false })
          children.push({ type: 'lineX', data: [{ x: this.curFrameTime.relHour }], encode: { x: 'x' }, style: { stroke: pal.danger, lineWidth: 1.8 }, tooltip: false })
          const allVals = lvMarks.allVals.concat([lv.warn, lv.minCrest])
          const pad = Math.max((Math.max(...allVals) - Math.min(...allVals)) * 0.14, 0.25)
          spec = {
            type: 'view',
            scale: { x: { domainMin: -24, domainMax: leadMax }, y: { domainMin: Number((Math.min(...allVals) - pad).toFixed(2)), domainMax: Number((Math.max(...allVals) + pad).toFixed(2)), nice: true }, color: { domain: lvMarks.domain, range: lvMarks.range } },
            axis: { x: { title: false, labelFormatter: (v) => (timeMap[Number(v)] ? timeMap[Number(v)].slice(0, 11) : '') }, y: { title: '沿程水位（m）' } },
            legend: { color: { position: 'top' } },
            interaction: { tooltip: { shared: true } },
            children,
          }
          svgHtml = buildLeveeSectionSvg(lv, curPt.level)
          leveeSecChecks = lv.secChecks || []
          archiveItems = [
            { label: '堤防名称 / 薄弱点', value: `${lv.name} · ${lv.dangerTag}` },
            { label: '堤段长度', value: `${lv.lengthKm} km` },
            { label: '左岸 / 右岸有效堤顶', value: `${lv.crestLeft} m / ${lv.crestRight} m（取低 ${lv.minCrest} m）` },
            { label: '预警 / 保证水位', value: `${lv.warn} m / ${lv.ensure} m` },
            { label: '关联代表测站与岸别', value: `${lv.stationName} · ${lv.bank || '左/右岸全线'}` },
          ]
          mnLinks = [{ kind: 'river', key: st.key, label: st.name, role: '沿程代表水尺' }]
          if (lv.archiveId) {
            ;(this.bundle.leveeSegments || []).forEach((sib) => {
              if (!sib || sib.key === lv.key) return
              if (String(sib.archiveId || '') !== String(lv.archiveId)) return
              mnLinks.push({ kind: 'levee', key: sib.key, label: sib.name, role: '同工程堤段' })
            })
          }
          tableCols = [
            { title: '时刻', dataIndex: 'time', width: 120 },
            { title: '预测水位(m)', dataIndex: 'level', width: 92 },
            { title: '距保证(m)', dataIndex: 'toEnsure', width: 88 },
            { title: '有效超高(m)', dataIndex: 'free', width: 92 },
          ]
          tableRows = filterSeriesByStep(st.series, step).map((pt) => ({
            ...pt,
            toEnsure: S.round(lv.ensure - pt.level, 2),
            free: S.round(lv.minCrest - pt.level, 2),
          }))
          jumpObj = 'levee'
        }

        return {
          kind,
          key,
          title,
          typeLabel,
          typeTags,
          statusTag,
          statusKpiIndex,
          subtitle,
          unit,
          kpis,
          tabs,
          mnLinks,
          spec,
          auxSpec,
          rainSpec,
          flowSpec,
          triadSpecs,
          zvSpec,
          svgHtml,
          archiveItems,
          tableCols,
          tableRows,
          pumpUnits,
          tideWindows,
          leveeSecChecks,
          resAdvices,
          resChecks,
          curStageKey,
          jumpTab,
          jumpObj,
        }
      },
      // Tab 2 当前选中水库及合并后的分阶段调度建议
      activeRes() {
        if (!this.bundle) return null
        return this.bundle.reservoirs.find((r) => r.spec.key === this.selectedResKey) || this.bundle.reservoirs[0]
      },
      activeRefRes() {
        if (!this.refBundle) return null
        return this.refBundle.reservoirs.find((r) => r.spec.key === this.selectedResKey) || null
      },
      activeResAdvices() {
        if (!this.activeRes) return []
        return (this.activeRes.advices || []).map((ad) => {
          const key = `${this.activeRes.spec.key}::${ad.stageKey}`
          const edited = this.adviceEdits[key]
          return edited ? { ...ad, ...edited, isEdited: true } : { ...ad, isEdited: false }
        })
      },
      activeResTableRows() {
        if (!this.activeRes) return []
        const size = 8
        const rows = this.activeRes.series.filter((p) => p.relHour >= 0)
        const start = (this.resTablePage - 1) * size
        return rows.slice(start, start + size)
      },
      activeResForecastCount() {
        return this.activeRes ? this.activeRes.series.filter((p) => p.relHour >= 0).length : 0
      },
      // Tab 2A：共用时间轴对齐的水文三联图（面雨量 + 出入库流量 + 库水位，实线实测 / 虚线预报）
      resTriadSpecs() {
        if (!this.activeRes || !this.bundle) return null
        const pal = window.Forecast2ChartPalette ? window.Forecast2ChartPalette() : {
          primary: '#165DFF', secondary: '#0FC6C2', tertiary: '#722ED1', muted: '#86909C', ok: '#00B42A', warn: '#FF7D00', danger: '#F53F3F',
        }
        const leadMax = Number((this.task && this.task.leadHours) || 72)
        const obsHorizon = this.bundle.obsHorizon != null ? Number(this.bundle.obsHorizon) : Math.min(leadMax, 36)
        const timeMap = {}
        this.bundle.times.forEach((t) => { timeMap[t.relHour] = t.short })
        return buildReservoirTriadSpecs({
          res: this.activeRes,
          refRes: this.activeRefRes,
          leadMax,
          timeMap,
          pal,
          showObserved: this.showObserved,
          obsHorizon,
          curFrameRelHour: null,
          compact: false,
        })
      },
      resRainSpec() { return this.resTriadSpecs ? this.resTriadSpecs.rainSpec : null },
      resFlowSpec() { return this.resTriadSpecs ? this.resTriadSpecs.flowSpec : null },
      resLevelSpec() { return this.resTriadSpecs ? this.resTriadSpecs.levelSpec : null },
      // Tab 2 右侧：下游演进错峰统计指标（严格基于 staggerSeries 实际数据计算）
      staggerStats() {
        if (!this.bundle || !this.isCoupled || !Array.isArray(this.bundle.staggerSeries) || !this.bundle.staggerSeries.length) return null
        const arr = this.bundle.staggerSeries
        let maxLocal = arr[0], maxRes = arr[0], maxTotal = arr[0]
        arr.forEach((p) => {
          if (Number(p.localInflow) > Number(maxLocal.localInflow)) maxLocal = p
          if (Number(p.routedReservoir) > Number(maxRes.routedReservoir)) maxRes = p
          if (Number(p.total) > Number(maxTotal.total)) maxTotal = p
        })
        const syncPeak = Number(maxLocal.localInflow) + Number(maxRes.routedReservoir)
        const totalPeak = Number(maxTotal.total)
        const shaveFlow = Math.max(0, syncPeak - totalPeak)
        const shavePct = syncPeak > 0 ? (shaveFlow / syncPeak) * 100 : 0
        const lagHours = Number(maxRes.relHour) - Number(maxLocal.relHour)
        const lagText = lagHours > 0 ? `滞后 ${lagHours}h` : lagHours < 0 ? `提前 ${Math.abs(lagHours)}h` : '同峰遭遇'
        const resShareAtPeak = totalPeak > 0 ? (Number(maxTotal.routedReservoir) / totalPeak) * 100 : 0
        return {
          totalPeak: totalPeak.toFixed(1),
          totalPeakTime: maxTotal.short,
          localPeak: Number(maxLocal.localInflow).toFixed(1),
          localPeakTime: maxLocal.short,
          resPeak: Number(maxRes.routedReservoir).toFixed(1),
          resPeakTime: maxRes.short,
          lagHours,
          lagText,
          shaveFlow: shaveFlow.toFixed(1),
          shavePct: shavePct.toFixed(1),
          resShareAtPeak: resShareAtPeak.toFixed(1),
        }
      },
      // Tab 2 右侧：下游演进错峰图（仅联合调度时使用，全预报曲线均虚线展示）
      staggerChartSpec() {
        if (!this.bundle || !this.isCoupled) return null
        const pal = window.Forecast2ChartPalette ? window.Forecast2ChartPalette() : {
          primary: '#165DFF', warn: '#FF7D00', danger: '#F53F3F',
        }
        const arr = this.bundle.staggerSeries
        const timeMap = {}
        arr.forEach((p) => { timeMap[p.relHour] = p.short })
        return {
          type: 'view',
          scale: {
            y: { domainMin: 0, nice: true },
            color: {
              domain: ['下游区间暴雨来水', '库群出流演进(4h时滞)', '余姚断面叠加总流量'],
              range: [pal.warn, pal.primary, pal.danger],
            },
          },
          axis: {
            x: { title: false, labelFormatter: (v) => (timeMap[Number(v)] ? timeMap[Number(v)] : '') },
            y: { title: '流量(m³/s)' },
          },
          legend: { color: { position: 'top' } },
          interaction: { tooltip: { shared: true } },
          children: [
            {
              type: 'line',
              data: arr.map((p) => ({ relHour: p.relHour, time: p.short, value: p.localInflow, series: '下游区间暴雨来水' })),
              encode: { x: 'relHour', y: 'value', color: 'series' },
              style: { lineWidth: 2, lineDash: [6, 4] },
              tooltip: { title: (d) => `${d.time}`, items: [{ channel: 'y', name: '区间暴雨来水', valueFormatter: (v) => `${v} m³/s` }] },
            },
            {
              type: 'line',
              data: arr.map((p) => ({ relHour: p.relHour, time: p.short, value: p.routedReservoir, series: '库群出流演进(4h时滞)' })),
              encode: { x: 'relHour', y: 'value', color: 'series' },
              style: { lineWidth: 2.2, lineDash: [6, 4] },
              tooltip: { title: (d) => `${d.time}`, items: [{ channel: 'y', name: '库群演进出流', valueFormatter: (v) => `${v} m³/s` }] },
            },
            {
              type: 'line',
              data: arr.map((p) => ({ relHour: p.relHour, time: p.short, value: p.total, series: '余姚断面叠加总流量' })),
              encode: { x: 'relHour', y: 'value', color: 'series' },
              style: { lineWidth: 2.2, lineDash: [4, 3] },
              tooltip: { title: (d) => `${d.time}`, items: [{ channel: 'y', name: '叠加总流量', valueFormatter: (v) => `${v} m³/s` }] },
            },
          ],
        }
      },
      // 「四预统计」（预报 / 预警 / 预案）真实联动统计，供「四预研判」右侧默认 Tab 展示
      fourPreStats() {
        const curTask = this.task || null
        const eventId = (curTask && curTask.eventId) || ''
        const eventName = (curTask && curTask.eventName) || ''
        const ov = this.diagOverviewData || {}
        const lvRows = Array.isArray(this.leveeFrameRows) ? this.leveeFrameRows : []
        const lvGrades = (this.leveeSummary && Array.isArray(this.leveeSummary.grades)) ? this.leveeSummary.grades : []
        const highGrades = lvGrades.filter((g) => g && (g.name.includes('重大') || g.name.includes('较大')))
        const highRiskLeveeCount = highGrades.reduce((s, g) => s + Number(g.count || 0), 0)
        const highRiskLeveeKm = S.round(highGrades.reduce((s, g) => s + Number(g.length || 0), 0), 1)
        const resTotal = (this.bundle && Array.isArray(this.bundle.reservoirs)) ? this.bundle.reservoirs.length : 0
        const riverStationsAll = (this.bundle && Array.isArray(this.bundle.riverStations)) ? this.bundle.riverStations : []
        const leveeTotal = (this.bundle && Array.isArray(this.bundle.leveeSegments)) ? this.bundle.leveeSegments.length : 0

        // 1. 预报：仅统计水文产汇流模型（降雨入流）生成的结果数据
        const s1Groups = this.step1AllGroups || {}
        const s1Admin = Array.isArray(s1Groups.admin) ? s1Groups.admin : []
        const s1Res = Array.isArray(s1Groups.reservoir) ? s1Groups.reservoir : []
        const s1Zones = Array.isArray(s1Groups.riverZone) ? s1Groups.riverZone : []
        const cityRow = s1Admin[0] || null
        const resPeakSum = S.round(s1Res.reduce((s, r) => s + Number((r && r.peakFlow) || 0), 0), 1)
        const resVolSum = S.round(s1Res.reduce((s, r) => s + Number((r && r.totalVolWan) || 0), 0), 1)
        const topZone = s1Zones.reduce((best, cur) => {
          if (!cur) return best
          if (!best) return cur
          return Number(cur.rainTotal || 0) > Number(best.rainTotal || 0) ? cur : best
        }, null)
        const topRes = s1Res.reduce((best, cur) => {
          if (!cur) return best
          if (!best) return cur
          return Number(cur.peakFlow || 0) > Number(best.peakFlow || 0) ? cur : best
        }, null)

        // 2. 预警：水库/河道/堤防风险 + 当前生效预警状态 + 基于应急对象台账的受灾影响统计（不展示历史已解除预警）
        const WS = window.FieldWarningStore || null
        const allWs = WS && typeof WS.read === 'function' ? WS.read() : []
        const warnAll = WS && typeof WS.warningRows === 'function'
          ? WS.warningRows(allWs)
          : allWs.filter((r) => r && r.category && r.category !== '应急响应')
        const matchEv = (r) => {
          if (!r) return false
          if (eventId && r.typhoonId && r.typhoonId === eventId) return true
          if (eventName && r.typhoonName && String(r.typhoonName).includes(eventName)) return true
          return false
        }
        const evActiveWarns = (eventId || eventName)
          ? warnAll.filter((r) => r && r.active && matchEv(r))
          : []
        const activeWarnCount = evActiveWarns.length
          ? evActiveWarns.length
          : warnAll.filter((r) => r && r.active).length

        // 受灾影响统计：基于风险堤段、超警河道水位与 EmergencyObjectStore 真实台账动态关联
        const LEVEE_TOWNS = {
          'lv-1': [
            { name: '梨洲街道', codes: ['330281001'] },
            { name: '凤山街道', codes: ['330281002'] },
            { name: '兰江街道', codes: ['330281003'] },
            { name: '阳明街道', codes: ['330281004'] },
          ],
          'lv-2': [
            { name: '梨洲街道', codes: ['330281001'] },
            { name: '兰江街道', codes: ['330281003'] },
            { name: '陆埠镇', codes: ['330281021', '330281113'] },
          ],
          'lv-3': [
            { name: '丈亭镇', codes: ['330281011', '330281109'] },
          ],
          'lv-4': [
            { name: '河姆渡镇', codes: ['330281013', '330281111'] },
            { name: '三七市镇', codes: ['330281012', '330281110'] },
          ],
          'lv-5': [
            { name: '三七市镇', codes: ['330281012', '330281110'] },
            { name: '河姆渡镇', codes: ['330281013', '330281111'] },
          ],
        }
        const riskLevees = lvRows.filter((lv) => lv && (lv.risk === '重大风险' || lv.risk === '较大风险' || lv.risk === '一般风险'))
        const affectedTownNameSet = new Set()
        const affectedCodeSet = new Set()
        riskLevees.forEach((lv) => {
          const list = LEVEE_TOWNS[lv.key] || []
          list.forEach((tw) => {
            affectedTownNameSet.add(tw.name)
            tw.codes.forEach((c) => affectedCodeSet.add(c))
          })
        })
        const overWarnStations = riverStationsAll.filter((st) => st && st.warn != null && Number(st.maxLevel || 0) >= Number(st.warn))
        const peakRefLevel = overWarnStations.length
          ? Math.max(...overWarnStations.map((st) => Number(st.maxLevel || 0)))
          : 0
        const elevThreshold = overWarnStations.length ? Math.max(peakRefLevel + 1.2, 3.8) : 0

        const EO = window.EmergencyObjectStore || null
        const eoData = (EO && typeof EO.load === 'function') ? EO.load() : {}
        const eoList = (k) => (Array.isArray(eoData[k]) ? eoData[k] : [])
        const matchTownName = (rec) => {
          const t = String((rec && (rec.town || rec.region)) || '')
          return Boolean(t && affectedTownNameSet.has(t))
        }
        const floodHits = eoList('flood').filter(matchTownName)
        const highFloodCount = floodHits.filter((x) => x && x.level === '高').length
        const shelterHits = eoList('shelter').filter(matchTownName)
        const keyDefs = [
          { key: 'school', label: '学校' },
          { key: 'hospital', label: '医院' },
          { key: 'nursing', label: '敬老院' },
          { key: 'plant', label: '水厂' },
          { key: 'power', label: '电力' },
          { key: 'hazard', label: '危化' },
        ]
        const breakdown = []
        let keyObjTotal = 0
        if (affectedCodeSet.size && elevThreshold > 0) {
          keyDefs.forEach((def) => {
            const cnt = eoList(def.key).filter((rec) => {
              if (!rec) return false
              const code = String(rec.region || '')
              const elev = Number(rec.elevation)
              if (!affectedCodeSet.has(code)) return false
              return !Number.isFinite(elev) || elev <= elevThreshold
            }).length
            if (cnt > 0) {
              breakdown.push({ key: def.key, label: def.label, count: cnt })
              keyObjTotal += cnt
            }
          })
        }
        const affectedTownNames = Array.from(affectedTownNameSet)

        // 3. 预案与调令统计（读取 DispatchPreset 与 Forecast2OrdersStore）
        const presetStore = (P && typeof P.load === 'function') ? P.load() : { schemes: [], scenarios: [] }
        const singleSchemes = Array.isArray(presetStore.schemes) ? presetStore.schemes : []
        const jointScenarios = Array.isArray(presetStore.scenarios) ? presetStore.scenarios : []
        const resSchemeCount = singleSchemes.filter((s) => s && s.projectType === 'reservoir').length
        const gateSchemeCount = singleSchemes.filter((s) => s && s.projectType === 'sluice').length
        const pumpSchemeCount = singleSchemes.filter((s) => s && s.projectType === 'pump').length

        const OS = window.Forecast2OrdersStore || null
        const allAdvices = (OS && typeof OS.loadAdvices === 'function') ? OS.loadAdvices() : []
        const allOrders = (OS && typeof OS.loadOrders === 'function') ? OS.loadOrders() : []
        const matchOrderEv = (x) => {
          if (!x) return false
          if (eventId && x.eventId && x.eventId === eventId) return true
          if (eventName && x.eventName && x.eventName === eventName) return true
          return false
        }
        const evAdvices = (eventId || eventName) ? allAdvices.filter(matchOrderEv) : allAdvices
        const evOrders = (eventId || eventName) ? allOrders.filter(matchOrderEv) : allOrders
        const activeOrderCount = evOrders.filter((o) => o && o.status === 'active').length

        const resList = (this.bundle && Array.isArray(this.bundle.reservoirs)) ? this.bundle.reservoirs : []
        const modeMap = { flow: '控泄', level: '控水位', directive: '指令', rule: '规则' }
        const reservoirItems = resList.map((r) => {
          const sp = r.spec || {}
          const plans = (this.run && Array.isArray(this.run.reservoirPlans)) ? this.run.reservoirPlans : []
          const hit = plans.find((p) => p && (p.key === sp.key || p.projectName === sp.name))
          return {
            key: sp.key || sp.name,
            name: String(sp.name || '').replace(/水库$/, ''),
            modeLabel: (hit && modeMap[hit.mode]) || '规程',
            schemeName: (hit && hit.sourceSchemeName) || (curTask && curTask.presetName) || '按现状调度',
          }
        })
        const matchedResCount = reservoirItems.filter((x) => x.schemeName && x.schemeName !== '按现状调度').length

        // 结合当前方案水雨情特征值智能匹配推荐联合调度预案
        const rainSeries = (this.bundle && Array.isArray(this.bundle.cityRainSeries)) ? this.bundle.cityRainSeries : []
        let max24hRain = 0
        if (rainSeries.length) {
          for (let i = 0; i < rainSeries.length; i += 1) {
            let winSum = 0
            for (let j = i; j < Math.min(rainSeries.length, i + 24); j += 1) {
              winSum += Number((rainSeries[j] && (rainSeries[j].fcRain ?? rainSeries[j].rain)) || 0)
            }
            if (winSum > max24hRain) max24hRain = winSum
          }
        }
        const fallbackRain = Number(cityRow ? cityRow.rainTotal : (ov.areaRain || 0))
        const rain24hVal = max24hRain > 0 ? max24hRain : fallbackRain
        const yySt = riverStationsAll.find((st) => st && (st.name === '余姚站' || st.name === '余姚'))
        const ztSt = riverStationsAll.find((st) => st && (st.name === '丈亭站' || st.name === '丈亭'))
        const smhObj = resList.find((r) => r && r.spec && String(r.spec.name || '').includes('四明湖'))
        const tideStationsAll = (this.bundle && Array.isArray(this.bundle.tideStations)) ? this.bundle.tideStations : []
        const matchedRec = (P && typeof P.matchRecommendedScenario === 'function')
          ? P.matchRecommendedScenario({
            rain24h: rain24hVal,
            yuyaoPeak: yySt ? Number(yySt.maxLevel) : Number((this.bundle && this.bundle.summary && this.bundle.summary.yuyaoPeak) || NaN),
            zhangtingPeak: ztSt ? Number(ztSt.maxLevel) : NaN,
            smhPeak: (smhObj && smhObj.stats) ? Number(smhObj.stats.maxLevel) : NaN,
            tidePeak: tideStationsAll.length ? Math.max(...tideStationsAll.map((t) => Number(t.maxLevel || 0))) : NaN,
          }, presetStore)
          : null

        return {
          forecast: {
            eventName: eventName || '当前场次',
            leadHours: (curTask && curTask.leadHours) || 72,
            areaRain: cityRow ? cityRow.rainTotal : (ov.areaRain != null ? ov.areaRain : '—'),
            maxRain: cityRow ? cityRow.maxRain : 0,
            maxRainTime: cityRow ? cityRow.maxRainTime : '—',
            peakFlow: cityRow ? cityRow.peakFlow : 0,
            peakFlowTime: cityRow ? cityRow.peakFlowTime : '—',
            totalVolWan: cityRow ? cityRow.totalVolWan : 0,
            runoffCoef: cityRow ? cityRow.runoffCoef : '—',
            resPeakSum,
            resVolSum,
            topResName: topRes ? String(topRes.name || '').replace(/水库$/, '') : '—',
            topResPeak: topRes ? topRes.peakFlow : 0,
            topZoneName: topZone ? topZone.name : '—',
            topZoneRain: topZone ? topZone.rainTotal : 0,
            topZonePeak: topZone ? topZone.peakFlow : 0,
          },
          warning: {
            scopeNote: activeWarnCount > 0 ? ('生效预警 ' + activeWarnCount + ' 条') : '风险与受灾研判',
            activeWarnCount,
            resOverFlood: ov.flood || 0,
            resOverDesign: ov.design || 0,
            resTotal,
            riverOverWarn: ov.warn || 0,
            riverOverGuar: ov.guar || 0,
            riverTotal: riverStationsAll.length,
            highRiskLeveeCount,
            highRiskLeveeKm,
            leveeTotal,
            impact: {
              townCount: affectedTownNames.length,
              townNamesText: affectedTownNames.length ? affectedTownNames.join('、') : '暂无超警影响镇街',
              floodCount: floodHits.length,
              highFloodCount,
              shelterCount: shelterHits.length,
              keyObjTotal,
              breakdown,
              elevText: elevThreshold > 0 ? ('≤' + S.round(elevThreshold, 1) + 'm') : '—',
            },
          },
          plan: {
            jointCount: jointScenarios.length,
            singleCount: singleSchemes.length,
            resSchemeCount,
            gateSchemeCount,
            pumpSchemeCount,
            adviceCount: evAdvices.length,
            orderCount: evOrders.length,
            activeOrderCount,
            currentPresetName: (curTask && curTask.presetName) || '按现状调度',
            seasonMode: (curTask && curTask.seasonMode) || '主汛期（台汛）',
            matchedResCount,
            totalResCount: reservoirItems.length,
            reservoirItems,
            recommendedPlan: matchedRec ? {
              id: matchedRec.scenario.id,
              name: matchedRec.scenario.name,
              version: matchedRec.scenario.version || 'v1.0',
              season: matchedRec.scenario.season || '',
              reasonText: matchedRec.hitReasons.join('；'),
            } : null,
          },
        }
      },
      // 概览统计：第 0 帧展示预见期最高水位，播放态/拖动时间轴后水库与河道水位随当前演进帧动态更新
      diagOverviewData() {
        return this.buildDiagOverviewDataFor(this.bundle, this.run, false)
      },
      refDiagOverviewData() {
        return this.dualRefBundle ? this.buildDiagOverviewDataFor(this.dualRefBundle, this.dualRefRun, true, this.refTask) : null
      },
      // 「方案简报」结构化文本（异常状态按地图图例配色，支持一键复制纯文本）
      diagConclusionReport() {
        return this.buildDiagConclusionReportFor(this.bundle, this.run, this.task)
      },
      refDiagConclusionReport() {
        return this.dualRefBundle ? this.buildDiagConclusionReportFor(this.dualRefBundle, this.dualRefRun, this.refTask) : null
      },
      overviewRainSpec() {
        return this.buildOverviewRainSpecFor(this.bundle)
      },
      refOverviewRainSpec() {
        return this.dualRefBundle ? this.buildOverviewRainSpecFor(this.dualRefBundle) : null
      },
      dispatchOverview() {
        return this.buildDispatchOverviewFor(this.bundle)
      },
      refDispatchOverview() {
        return this.dualRefBundle ? this.buildDispatchOverviewFor(this.dualRefBundle) : []
      },
      // 右下角无蒙层浮窗：干支流纵剖面全断面数据与实时状态摘要
      profileRows() {
        if (!this.bundle) return []
        const branches = this.bundle.profileBranches || {}
        const bKey = (this.crossModal && this.crossModal.branch) || 'yaojiang'
        const branchObj = branches[bKey] || branches.yaojiang || { sections: this.bundle.profileSections || [] }
        // 姚江干流沿程纵剖面对齐水位站展示查询：永思桥、菁江渡、开丰桥、余姚、蜀山闸上、蜀山闸下、丈亭、姚江大闸、宁波三江口（9 站）
        const rawSecs = branchObj.sections || []
        const secs = bKey === 'yaojiang'
          ? rawSecs.filter((s) => s.sectionKey !== 'sec-yj-08')
          : rawSecs
        const refBranchStations = this.refBundle ? this.refBundle.riverStations : []
        const idx = Math.min(this.frameIdx, Math.max(0, this.bundle.times.length - 1))
        const t0i = Math.min(this.t0Idx, Math.max(0, this.bundle.times.length - 1))
        const isOverview = this.isOverviewFrame

        return secs.map((s) => {
          const st = this.bundle.riverStations.find((x) => x.key === s.stationKey) || this.bundle.riverStations[0]
          const refSt = refBranchStations.find((x) => x.key === st.key)
          const offset = Number(s.offset || 0)
          const t0Val = S.round(Number(st.series[t0i] ? st.series[t0i].level : st.series[0].level) + offset, 2)
          const curVal = S.round(Number(st.series[idx] ? st.series[idx].level : st.maxLevel) + offset, 2)
          const prevVal = idx > 0 ? S.round(Number(st.series[idx - 1] ? st.series[idx - 1].level : curVal) + offset, 2) : curVal
          const envVal = S.round(Number(st.maxLevel) + offset, 2)
          const refEnv = refSt ? S.round(Number(refSt.maxLevel) + offset, 2) : null
          const minC = Math.min(Number(s.crestL), Number(s.crestR))
          const warn = Number(s.warn || st.warn || 2.1)
          const ensure = Number(s.ensure || st.ensure || 2.6)
          const deltaFromT0 = S.round(curVal - t0Val, 2)
          const deltaPrev = S.round(curVal - prevVal, 2)
          const trendArrow = deltaPrev > 0.005 ? '↑' : (deltaPrev < -0.005 ? '↓' : (deltaFromT0 > 0.01 ? '↑' : deltaFromT0 < -0.01 ? '↓' : ''))
          const judgeStatus = (val) => (val >= ensure ? '超保证' : val >= warn ? '超警戒' : '正常')
          const envStatus = judgeStatus(envVal)
          const curStatus = judgeStatus(curVal)
          const evalVal = isOverview ? envVal : curVal
          const status = isOverview ? envStatus : curStatus
          const deltaText = `${deltaFromT0 >= 0 ? '+' : ''}${deltaFromT0.toFixed(2)}m`
          return {
            label: s.name,
            stationKey: s.stationKey || (st && st.key) || '',
            queryKey: s.queryKey || s.wlKey || s.stationKey || (st && st.key) || '',
            minBase: -2.0,
            bed: s.bed,
            t0Level: t0Val,
            curLevel: curVal,
            envLevel: envVal,
            refEnv,
            crestL: s.crestL,
            crestR: s.crestR,
            minCrest: minC,
            warn,
            ensure,
            deltaFromT0,
            deltaText,
            trendArrow,
            envStatus,
            curStatus,
            evalVal,
            status,
            freeboard: S.round(minC - evalVal, 2),
          }
        })
      },
      profileSummary() {
        const rows = this.profileRows
        if (!rows.length) return null
        const isOverview = this.isOverviewFrame
        let peakRow = rows[0]
        let envPeakRow = rows[0]
        let minFreeboard = rows[0].freeboard
        let overEnsure = 0
        let overWarn = 0
        let normal = 0
        rows.forEach((r) => {
          if (r.evalVal > peakRow.evalVal) peakRow = r
          if (r.envLevel > envPeakRow.envLevel) envPeakRow = r
          if (r.freeboard < minFreeboard) minFreeboard = r.freeboard
          if (r.status === '超保证') overEnsure += 1
          else if (r.status === '超警戒') overWarn += 1
          else normal += 1
        })
        const statusColor = peakRow.status === '超保证' ? 'red' : peakRow.status === '超警戒' ? 'orange' : 'green'
        const deltaClass = peakRow.deltaFromT0 > 0.01 ? 'f2-cross-delta-up' : (peakRow.deltaFromT0 < -0.01 ? 'f2-cross-delta-down' : 'f2-cross-delta-flat')
        const gapToPeak = S.round(envPeakRow.envLevel - peakRow.curLevel, 2)
        return {
          isOverview,
          peakName: peakRow.label,
          peakVal: peakRow.evalVal,
          peakStatus: peakRow.status,
          peakStatusColor: statusColor,
          peakDeltaText: `${peakRow.deltaText}${peakRow.trendArrow ? ' ' + peakRow.trendArrow : ''}`,
          deltaClass,
          envPeakVal: envPeakRow.envLevel,
          gapToPeak,
          minFreeboard,
          overEnsure,
          overWarn,
          normal,
        }
      },
      // 右下角无蒙层浮窗：干支流纵剖面动态演进（全断面最高水位、状态及预演水位变化均可见）
      profileChartSpec() {
        const rows = this.profileRows
        if (!rows.length) return null
        const pal = window.Forecast2ChartPalette ? window.Forecast2ChartPalette() : {
          primary: '#165DFF', tertiary: '#722ED1', muted: '#86909C', ok: '#00B42A', warn: '#FF7D00', danger: '#F53F3F',
        }
        const isOverview = this.isOverviewFrame
        const peakSeriesName = `${this.task ? this.task.leadHours : 72}h沿程最高水位`
        const children = [
          { type: 'area', data: rows, encode: { x: 'label', y: ['minBase', 'bed'] }, style: { fill: '#86909C', fillOpacity: 0.42 }, tooltip: false },
          { type: 'area', data: rows, encode: { x: 'label', y: ['bed', 'curLevel'] }, style: { fill: pal.primary, fillOpacity: isOverview ? 0.18 : 0.30 }, tooltip: false },
          { type: 'line', data: rows.map((r) => ({ label: r.label, value: r.crestL, series: '左岸堤顶' })), encode: { x: 'label', y: 'value', color: 'series' }, style: { lineWidth: 1.8 }, tooltip: { title: 'label', items: [{ channel: 'y', name: '左岸堤顶', valueFormatter: (v) => `${v} m` }] } },
          { type: 'line', data: rows.map((r) => ({ label: r.label, value: r.crestR, series: '右岸堤顶' })), encode: { x: 'label', y: 'value', color: 'series' }, style: { lineWidth: 1.8, lineDash: [2, 2] }, tooltip: { title: 'label', items: [{ channel: 'y', name: '右岸堤顶', valueFormatter: (v) => `${v} m` }] } },
          { type: 'line', data: rows.map((r) => ({ label: r.label, value: r.ensure, series: '保证水位' })), encode: { x: 'label', y: 'value', color: 'series' }, style: { lineWidth: 1.4, lineDash: [5, 3] }, tooltip: { title: 'label', items: [{ channel: 'y', name: '保证水位', valueFormatter: (v) => `${v} m` }] } },
          {
            type: 'line',
            data: rows.map((r) => ({ label: r.label, value: r.envLevel, envStatus: r.envStatus, series: peakSeriesName })),
            encode: { x: 'label', y: 'value', color: 'series' },
            style: { lineWidth: isOverview ? 2.4 : 1.7, lineDash: [6, 4] },
            tooltip: {
              title: 'label',
              items: [{ name: peakSeriesName, value: (d) => `${Number(d.value).toFixed(2)} m（${d.envStatus}）` }],
            },
          },
          {
            type: 'line',
            data: rows.map((r) => ({ label: r.label, value: r.curLevel, curStatus: r.curStatus, deltaText: r.deltaText, trendArrow: r.trendArrow, series: '当前帧水面' })),
            encode: { x: 'label', y: 'value', color: 'series' },
            style: { lineWidth: isOverview ? 1.8 : 2.6, lineDash: isOverview ? [4, 3] : [] },
            tooltip: {
              title: 'label',
              items: [{
                name: '当前帧水面',
                value: (d) => isOverview
                  ? `${Number(d.value).toFixed(2)} m（起报初态 · ${d.curStatus}）`
                  : `${Number(d.value).toFixed(2)} m（${d.curStatus} · 较起报 ${d.deltaText}${d.trendArrow}）`,
              }],
            },
          },
        ]

        const domain = ['当前帧水面', peakSeriesName, '左岸堤顶', '右岸堤顶', '保证水位']
        const range = [pal.primary, pal.tertiary, pal.ok, pal.danger, pal.warn]

        if (rows.some((r) => r.refEnv != null)) {
          children.push({ type: 'line', data: rows.map((r) => ({ label: r.label, value: r.refEnv, series: '对比方案沿程最高水位' })), encode: { x: 'label', y: 'value', color: 'series' }, style: { lineWidth: 1.6, lineDash: [3, 3] }, tooltip: { title: 'label', items: [{ channel: 'y', name: '对比方案沿程最高水位', valueFormatter: (v) => `${v} m` }] } })
          domain.push('对比方案沿程最高水位')
          range.push(pal.muted)
        }

        // 全断面状态点标与水位数值标签：第 0 帧标 72h 最高水位及状态；预演播放时标当前帧实时水位、状态与升降变化（↑/↓）
        const groups = [
          { key: '超保证', fill: pal.danger, textColor: '#cb2634' },
          { key: '超警戒', fill: pal.warn, textColor: '#c76100' },
          { key: '正常', fill: isOverview ? pal.ok : pal.primary, textColor: isOverview ? '#007a21' : '#0e42d2' },
        ]
        groups.forEach((grp) => {
          const pts = rows
            .filter((r) => r.status === grp.key)
            .map((r) => ({
              label: r.label,
              value: isOverview ? r.envLevel : r.curLevel,
              note: isOverview
                ? `${Number(r.envLevel).toFixed(2)}`
                : `${Number(r.curLevel).toFixed(2)}${r.trendArrow}`,
            }))
          if (!pts.length) return
          children.push({
            type: 'point',
            data: pts,
            encode: { x: 'label', y: 'value' },
            style: { fill: grp.fill, stroke: '#ffffff', lineWidth: 1.5, r: 4 },
            labels: [{
              text: 'note',
              dy: -10,
              style: { fill: grp.textColor, fontSize: 10, fontWeight: 600, stroke: '#ffffff', lineWidth: 2.2 },
            }],
            tooltip: false,
          })
        })

        return {
          type: 'view',
          paddingTop: 4,
          paddingLeft: 42,
          paddingRight: 16,
          paddingBottom: 2,
          scale: { y: { domainMin: -2.0, domainMax: 4.8, nice: true }, color: { domain, range } },
          axis: {
            x: { title: false, label: false, tick: false },
            y: { title: '高程(m)', titleFontSize: 10 },
          },
          legend: { color: { position: 'top', itemSpacing: 8, itemMarkerSize: 8 } },
          interaction: { tooltip: { shared: true } },
          children,
        }
      },
      // Tab 5 入参快照：差异元数据、分期进度、降雨对比、土壤墒情、水库参数、出库过程、初始水位、潮位与闸泵片区图表
      snapshotDiffMeta() {
        const hasRef = !!(this.run && this.refRun)
        if (!hasRef) {
          return { hasRef: false, rainChanged: false, resFlowChanged: false, pumpChanged: false, surgeChanged: false, items: [] }
        }
        const rainChanged = Number(this.run.rainScaleDelta || 1) !== Number(this.refRun.rainScaleDelta || 1)
          || Number(this.run.rainShiftDelta || 0) !== Number(this.refRun.rainShiftDelta || 0)
        const surgeChanged = Number(this.run.surgeDelta || 0) !== Number(this.refRun.surgeDelta || 0)
        const items = []
        if (rainChanged) items.push('降雨倍率或雨峰偏移发生变化')
        if (surgeChanged) items.push('外江增水修正 ' + (this.run.surgeDelta || 0) + ' m')
        const inputColumn = (run, bundle) => ({
          run, res: this.showReservoirTabs ? bundle.reservoirs : [],
          gates: this.showPlainTabs ? bundle.gateResults : [], pumps: this.showPlainTabs ? bundle.pumpResults : [],
        })
        const rows = window.F2Decision.strategyDiffs([
          inputColumn(this.refRun, this.refBundle), inputColumn(this.run, this.bundle),
        ])
        for (const row of rows.filter((r) => r.cells[1].changed)) {
          items.push(row.name + ' · ' + row.label + ' ' + row.cells[0].text + ' → ' + row.cells[1].text + (row.unit || ''))
        }
        return { hasRef, rainChanged, surgeChanged, items }
      },
      snapshotStagesTimeline() {
        if (!this.task) return []
        const lh = Math.max(12, Number(this.task.leadHours || 72))
        if (this.task.stageSplitEnabled === false) {
          return [
            { key: 'unified', cls: 'f2-stage-pre', label: `全时段统一执行 · ${lh}h`, widthPct: 100 },
          ]
        }
        const t1 = Math.min(lh - 2, Number(this.task.stageT1 || 14))
        const t2 = Math.min(lh - 1, Math.max(t1 + 1, Number(this.task.stageT2 || 42)))
        return [
          { key: 'pre', cls: 'f2-stage-pre', label: `洪水前期 · ${t1}h`, widthPct: S.round(t1 / lh * 100, 1) },
          { key: 'during', cls: 'f2-stage-during', label: `洪水期 · ${t2 - t1}h`, widthPct: S.round((t2 - t1) / lh * 100, 1) },
          { key: 'post', cls: 'f2-stage-post', label: `洪水后期 · ${lh - t2}h`, widthPct: S.round((lh - t2) / lh * 100, 1) },
        ]
      },
      snapshotRainSourceLabel() {
        if (!this.task) return '气象预报'
        const raw = String(this.task.rainSource || '气象预报')
        return raw.replace(/[（(][^）)]*累计[^）)]*[）)]/g, '').trim() || raw
      },
      snapshotBasinRainRows() {
        if (!this.bundle) return []
        const saved = Array.isArray(this.task && this.task.basinRainfalls) ? this.task.basinRainfalls : []
        const refRes = this.refBundle ? this.refBundle.reservoirs : []
        const cityVal = Number(this.bundle.cityRainTotal != null ? this.bundle.cityRainTotal : ((this.task && this.task.rainTotalMm) || 128.4))
        const refCityVal = this.refBundle && this.refBundle.cityRainTotal != null ? Number(this.refBundle.cityRainTotal) : null
        const rows = [
          {
            key: 'city',
            name: '余姚市(全市)',
            fullName: '余姚市全市面雨量',
            rainCoef: 1.0,
            basinRainMm: S.round(cityVal, 1),
            refRainMm: refCityVal !== null ? S.round(refCityVal, 1) : null,
            isDiff: refCityVal !== null && Math.abs(cityVal - refCityVal) > 0.05,
          },
        ]
        this.bundle.reservoirs.forEach((r, i) => {
          const hit = saved.find((b) => b && (b.key === r.spec.key || b.name === r.spec.name))
          const ref = refRes[i]
          const val = hit && hit.basinRainMm != null ? S.round(Number(hit.basinRainMm) * Number((this.run && this.run.rainScaleDelta) || 1), 1) : r.stats.areaRain
          const refVal = ref ? ref.stats.areaRain : null
          rows.push({
            key: r.spec.key,
            name: r.spec.name.replace('水库', ''),
            fullName: r.spec.name,
            rainCoef: hit && hit.rainCoef != null ? hit.rainCoef : [1.12, 1.05, 1.08, 1.15][i],
            basinRainMm: val,
            refRainMm: refVal,
            isDiff: refVal !== null && Math.abs(val - refVal) > 0.05,
          })
        })
        return (this.snapshotDiffOnly && this.snapshotDiffMeta.hasRef) ? rows.filter((r) => r.isDiff) : rows
      },
      snapshotBasinRainChartSpec() {
        const rows = this.snapshotBasinRainRows
        if (!rows.length) return null
        const pal = window.Forecast2ChartPalette ? window.Forecast2ChartPalette() : { primary: '#165DFF', muted: '#86909C' }
        const data = []
        rows.forEach((r) => {
          data.push({ name: r.name, value: r.basinRainMm, series: '本方案面雨量(mm)' })
          if (r.refRainMm !== null) data.push({ name: r.name, value: r.refRainMm, series: '对比方案面雨量(mm)' })
        })
        const hasRef = rows.some((r) => r.refRainMm !== null)
        return {
          type: 'view',
          scale: { y: { domainMin: 0, nice: true }, color: { domain: hasRef ? ['本方案面雨量(mm)', '对比方案面雨量(mm)'] : ['本方案面雨量(mm)'], range: hasRef ? [pal.primary, pal.muted] : [pal.primary] } },
          axis: { x: { title: false }, y: { title: '累计雨量(mm)' } },
          legend: { color: { position: 'top' } },
          interaction: { tooltip: { shared: true } },
          children: [
            {
              type: 'interval',
              data,
              encode: { x: 'name', y: 'value', color: 'series' },
              transform: hasRef ? [{ type: 'dodgeX' }] : [],
              style: { radiusTopLeft: 3, radiusTopRight: 3 },
              tooltip: { title: 'name', items: [{ channel: 'y', valueFormatter: (v) => `${v} mm` }] },
            },
          ],
        }
      },
      snapshotReservoirRows() {
        if (!this.bundle) return []
        const resFlow = (this.run && this.run.preReleaseFlow) || 80
        const refFlow = (this.refRun && this.refRun.preReleaseFlow) || null
        const plans = Array.isArray(this.task && this.task.reservoirPlans) ? this.task.reservoirPlans : []
        const soilName = (this.snapshotSoilInfo && this.snapshotSoilInfo.name) || '偏湿润'
        const rows = this.bundle.reservoirs.map((r, i) => {
          const hit = r.plan || plans.find((p) => p && (p.key === r.spec.key || p.projectName === r.spec.name))
          const preQ = Math.round(resFlow * [1, 0.45, 0.35, 0.25][i])
          const refQ = refFlow !== null ? Math.round(refFlow * [1, 0.45, 0.35, 0.25][i]) : null
          const refPlan = this.refBundle?.reservoirs.find((x) => x.spec.key === r.spec.key)?.plan
          const isDiff = refQ !== null && (hit && refPlan
            ? hit.mode !== refPlan.mode || JSON.stringify(hit.params) !== JSON.stringify(refPlan.params)
            : preQ !== refQ)
          const modeText = (hit && hit.modeLabel) || (i === 0 ? '流量控制' : '规则调度')
          const schemeText = (hit && hit.sourceSchemeName) || (this.task && this.task.presetName) || '按现状调度'
          let paramText = (hit && hit.summary) ? hit.summary : ''
          if (!paramText) {
            paramText = i === 0
              ? `定流 ${preQ} m³/s / 停泄 ${r.spec.floodLimit.toFixed(2)} m / 保坝 ${r.spec.floodHigh.toFixed(2)} m`
              : `汛限 ${r.spec.floodLimit.toFixed(2)} m 控泄（上限 ${Math.round(r.spec.safeDischarge * 0.9)} m³/s）`
          }
          if (isDiff) paramText += refPlan?.summary ? '（对比方案 ' + refPlan.summary + '）' : `（对比方案预泄 ${refQ} m³/s）`
          return {
            key: r.spec.key,
            name: r.spec.name,
            mode: modeText,
            schemeName: schemeText,
            startLevel: Number(r.spec.startLevel).toFixed(2) + ' m',
            floodLimitText: Number(r.spec.floodLimit).toFixed(2) + ' m',
            paramSummary: paramText,
            soilName,
            isDiff,
          }
        })
        return (this.snapshotDiffOnly && this.snapshotDiffMeta.hasRef) ? rows.filter((r) => r.isDiff) : rows
      },
      snapshotResInitChartSpec() {
        if (!this.bundle) return null
        const pal = window.Forecast2ChartPalette ? window.Forecast2ChartPalette() : { primary: '#165DFF', warn: '#FF7D00', danger: '#F53F3F' }
        const data = []
        this.bundle.reservoirs.forEach((r) => {
          const nm = r.spec.name.replace('水库', '')
          data.push({ name: nm, value: Number(r.spec.startLevel), series: '起调水位' })
          data.push({ name: nm, value: Number(r.spec.floodLimit), series: '汛限水位' })
          data.push({ name: nm, value: Number(r.spec.floodHigh), series: '防洪高水位' })
        })
        return {
          type: 'view',
          scale: { y: { nice: true }, color: { domain: ['起调水位', '汛限水位', '防洪高水位'], range: [pal.primary, pal.warn, pal.danger] } },
          axis: { x: { title: false }, y: { title: '高程(m)' } },
          legend: { color: { position: 'top' } },
          interaction: { tooltip: { shared: true } },
          children: [
            {
              type: 'interval',
              data,
              encode: { x: 'name', y: 'value', color: 'series' },
              transform: [{ type: 'dodgeX' }],
              style: { radiusTopLeft: 3, radiusTopRight: 3 },
              tooltip: { title: 'name', items: [{ channel: 'y', valueFormatter: (v) => `${v} m` }] },
            },
          ],
        }
      },
      snapshotSoilInfo() {
        const preset = S.resolveSoilPreset(this.task && this.task.soilPreset)
        return {
          name: preset.name || '偏湿润',
          label: preset.label,
          wu0: preset.wu0,
          wl0: preset.wl0,
          wd0: preset.wd0,
          s0: preset.s0,
          fr0: preset.fr0,
          evapDaily: (this.task && this.task.evapDaily) || preset.evapDaily,
        }
      },
      snapshotSoilRows() {
        if (!this.bundle || !this.task) return []
        const preset = this.snapshotSoilInfo
        return this.bundle.reservoirs.map((r, i) => ({
          engineering: r.spec.name,
          shortName: r.spec.name.replace('水库', ''),
          wu0: S.round(preset.wu0 * [1.0, 0.96, 0.98, 0.94][i], 2),
          wl0: S.round(preset.wl0 * [1.0, 0.98, 0.97, 0.95][i], 2),
          wd0: S.round(preset.wd0 * [1.0, 0.97, 0.99, 0.96][i], 2),
          s0: S.round(preset.s0 * [1.0, 0.95, 0.97, 0.92][i], 2),
          fr0: preset.fr0,
        }))
      },
      snapshotSoilChartSpec() {
        const rows = this.snapshotSoilRows
        if (!rows.length) return null
        const pal = window.Forecast2ChartPalette ? window.Forecast2ChartPalette() : { primary: '#165DFF', ok: '#00B42A', warn: '#FF7D00', tertiary: '#722ED1' }
        const data = []
        rows.forEach((r) => {
          data.push({ metric: 'WU0 上层', value: r.wu0, reservoir: r.shortName })
          data.push({ metric: 'WL0 下层', value: r.wl0, reservoir: r.shortName })
          data.push({ metric: 'WD0 深层', value: r.wd0, reservoir: r.shortName })
          data.push({ metric: 'S0 自由水', value: r.s0, reservoir: r.shortName })
        })
        return {
          type: 'view',
          scale: { y: { domainMin: 0, nice: true }, color: { range: [pal.primary, pal.ok, pal.warn, pal.tertiary] } },
          axis: { x: { title: false }, y: { title: '含水量(mm)' } },
          legend: { color: { position: 'top' } },
          interaction: { tooltip: { shared: true } },
          children: [
            {
              type: 'interval',
              data,
              encode: { x: 'metric', y: 'value', color: 'reservoir' },
              transform: [{ type: 'dodgeX' }],
              style: { radiusTopLeft: 2, radiusTopRight: 2 },
              tooltip: { title: 'metric', items: [{ channel: 'y', valueFormatter: (v) => `${v} mm` }] },
            },
          ],
        }
      },
      snapshotOutflowRows() {
        if (!this.task || !this.bundle) return []
        const saved = Array.isArray(this.task.reservoirOutflows) ? this.task.reservoirOutflows : []
        if (saved.length) {
          return saved.map((o) => {
            const pts = Array.isArray(o.points) && o.points.length
              ? o.points
              : this.bundle.reservoirs.find((r) => r.spec.key === o.key)?.series.filter((p) => p.relHour >= 0 && p.relHour <= 24).map((p) => ({ time: p.time, flow: p.outflow })) || []
            return {
              ...o,
              timeRange: o.timeStart && o.timeEnd ? `${o.timeStart} ~ ${o.timeEnd}` : `${this.task.t0} (+${this.task.leadHours}h)`,
              points: pts,
            }
          })
        }
        return this.bundle.reservoirs.map((r) => {
          const fc = r.series.filter((p) => p.relHour >= 0)
          return {
            key: r.spec.key,
            projectName: r.spec.name,
            schemeName: `${r.spec.name} 默认出库边界过程`,
            condition: '主汛期（汛限水位）',
            timeRange: `${this.task.t0} (+${this.task.leadHours}h)`,
            stepHours: 1,
            scaleFactor: 1.0,
            peakFlow: r.stats.outflowPeak,
            totalVolumeWan: r.stats.outflowVolume,
            points: fc.map((p) => ({ time: p.time, flow: p.outflow })),
          }
        })
      },
      snapshotPlainOutflowSpec() {
        const rows = this.snapshotOutflowRows
        if (!rows.length) return null
        const pal = window.Forecast2ChartPalette ? window.Forecast2ChartPalette() : { primary: '#165DFF', ok: '#00B42A', warn: '#FF7D00', tertiary: '#722ED1' }
        const data = []
        rows.forEach((o) => {
          const resName = String(o.projectName || '').replace('水库', '')
          const scale = Number(o.scaleFactor != null ? o.scaleFactor : 1)
          ;(o.points || []).forEach((pt, idx) => {
            data.push({ step: idx + 1, time: String(pt.time || '').slice(5, 16), value: S.round(Number(pt.flow || 0) * scale, 1), reservoir: resName })
          })
        })
        return {
          type: 'view',
          scale: { y: { domainMin: 0, nice: true }, color: { range: [pal.primary, pal.ok, pal.warn, pal.tertiary] } },
          axis: { x: { title: '过程序号' }, y: { title: '出库流量(m³/s)' } },
          legend: { color: { position: 'top' } },
          interaction: { tooltip: { shared: true } },
          children: [
            {
              type: 'line',
              data,
              encode: { x: 'step', y: 'value', color: 'reservoir' },
              style: { lineWidth: 2 },
              tooltip: { title: (d) => `${d.time || '第 ' + d.step + ' 点'}`, items: [{ channel: 'y', valueFormatter: (v) => `${v} m³/s` }] },
            },
          ],
        }
      },
      snapshotWaterLevelRows() {
        if (!this.bundle) return []
        if (!this.showPlainTabs) {
          return this.bundle.reservoirs.map((r) => {
            const lv = Number(r.spec.startLevel)
            const overDesign = lv >= r.spec.designLevel
            const overLimit = lv > r.spec.floodLimit
            return {
              key: r.spec.key,
              name: r.spec.name,
              level: lv,
              levelText: `${lv.toFixed(2)} m`,
              warn: r.spec.floodLimit,
              ensure: r.spec.designLevel,
              warnText: `汛限 ${r.spec.floodLimit.toFixed(2)} m`,
              statusCode: overDesign || overLimit ? 'alert' : 'synced',
              statusLabel: overDesign ? '起算超设计' : overLimit ? '起算超汛限' : '实测同步',
              statusColor: overDesign ? 'red' : overLimit ? 'orange' : 'green',
              tone: overDesign ? 'danger' : overLimit ? 'warning' : 'normal',
            }
          })
        }
        const saved = Array.isArray(this.task && this.task.waterLevels) ? this.task.waterLevels : []
        const src = S.waterLevelInputs(saved)
        const defMap = {}
        ;(S.DEFAULT_WATER_LEVELS || []).forEach((d) => { if (d && d.key) defMap[d.key] = d.defaultLevel })
        return src.map((w) => {
          const hasVal = w.level !== null && w.level !== '' && w.level !== undefined && Number.isFinite(Number(w.level))
          const fallbackVal = w.defaultLevel != null ? Number(w.defaultLevel) : (defMap[w.key] != null ? Number(defMap[w.key]) : 2.20)
          const lv = hasVal ? Number(w.level) : fallbackVal
          const overEnsure = w.ensure != null && lv >= Number(w.ensure)
          const overWarn = w.warn != null && lv >= Number(w.warn)
          return {
            key: w.key,
            name: w.name,
            level: lv,
            levelText: `${lv.toFixed(2)} m`,
            warn: w.warn != null ? Number(w.warn) : null,
            ensure: w.ensure != null ? Number(w.ensure) : null,
            warnText: [w.warn, w.ensure].map((v) => v == null ? '—' : Number(v).toFixed(2)).join(' / ') + (w.simulatedThreshold ? '（模拟）' : ''),
            statusCode: !hasVal ? 'default' : (overEnsure || overWarn) ? 'alert' : 'synced',
            statusLabel: !hasVal ? '后台默认' : this.task.simulated ? '模拟起算' : overEnsure ? '起算超保证' : overWarn ? '起算超警戒' : '实测同步',
            statusColor: !hasVal ? 'arcoblue' : overEnsure ? 'red' : overWarn ? 'orange' : 'green',
            tone: overEnsure ? 'danger' : overWarn ? 'warning' : 'normal',
          }
        })
      },
      filteredSnapshotWaterLevelRows() {
        const kw = String(this.snapWlSearch || '').trim()
        const st = this.snapWlFilter || 'all'
        return this.snapshotWaterLevelRows.filter((w) => {
          if (kw && String(w.name || '').indexOf(kw) === -1) return false
          if (st !== 'all' && w.statusCode !== st) return false
          return true
        })
      },
      snapshotInitWaterChartSpec() {
        if (!this.bundle) return null
        const pal = window.Forecast2ChartPalette ? window.Forecast2ChartPalette() : { primary: '#165DFF', warn: '#FF7D00' }
        const data = []
        const wlList = this.snapshotWaterLevelRows || []
        this.bundle.riverStations.forEach((st) => {
          const hit = wlList.find((w) => w.key === st.wlKey || w.name === st.name || w.name === st.name.replace(/站$/, ''))
          const curVal = hit && hit.level != null ? Number(hit.level) : Number(st.initLevel != null ? st.initLevel : (st.series[24] ? st.series[24].level : st.minLevel))
          const label = st.name.replace('站', '')
          data.push({ name: label, value: curVal, series: '起报时刻起算水位(T0)' })
          data.push({ name: label, value: st.warn, series: '警戒水位' })
        })
        return {
          type: 'view',
          scale: { y: { domainMin: 0, nice: true }, color: { domain: ['起报时刻起算水位(T0)', '警戒水位'], range: [pal.primary, pal.warn] } },
          axis: { x: { title: false }, y: { title: '水位(m)' } },
          legend: { color: { position: 'top' } },
          interaction: { tooltip: { shared: true } },
          children: [
            {
              type: 'interval',
              data,
              encode: { x: 'name', y: 'value', color: 'series' },
              transform: [{ type: 'dodgeX' }],
              style: { radiusTopLeft: 3, radiusTopRight: 3 },
              tooltip: { title: 'name', items: [{ channel: 'y', valueFormatter: (v) => `${v} m` }] },
            },
          ],
        }
      },
      snapshotTideRows() {
        if (!this.bundle) return []
        const refTides = this.refBundle ? this.refBundle.tideStations : []
        const rows = this.bundle.tideStations.map((td, idx) => {
          const refTd = refTides.find((rt) => rt.key === td.key) || refTides[idx]
          const isDiff = !!(refTd && (Math.abs(Number(refTd.maxTide) - Number(td.maxTide)) > 0.01 || Math.abs(Number(refTd.surgePeak) - Number(td.surgePeak)) > 0.01))
          return {
            ...td,
            dataSource: td.dataSource || td.source || '预报数据',
            isDiff,
            refMaxTide: refTd ? refTd.maxTide : null,
          }
        })
        return (this.snapshotDiffOnly && this.snapshotDiffMeta.hasRef) ? rows.filter((r) => r.isDiff) : rows
      },
      snapshotTideCurveSpec() {
        if (!this.bundle) return null
        const pal = window.Forecast2ChartPalette ? window.Forecast2ChartPalette() : {
          primary: '#165DFF', secondary: '#0FC6C2', ok: '#00B42A', warn: '#FF7D00', tertiary: '#722ED1',
        }
        const leadMax = Number((this.task && this.task.leadHours) || 72)
        const timeMap = {}
        const data = []
        this.bundle.tideStations.forEach((td) => {
          td.series.filter((p) => p.relHour >= 0 && p.relHour <= leadMax).forEach((p) => {
            timeMap[p.relHour] = p.short
            data.push({ relHour: p.relHour, time: p.short, value: p.total, station: td.name })
          })
        })
        return {
          type: 'view',
          scale: { x: { domainMin: 0, domainMax: leadMax }, y: { nice: true }, color: { range: [pal.primary, pal.secondary, pal.ok, pal.warn, pal.tertiary] } },
          axis: { x: { title: false, labelFormatter: (v) => (timeMap[Number(v)] ? timeMap[Number(v)] : '') }, y: { title: '潮位(m)' } },
          legend: { color: { position: 'top' } },
          interaction: { tooltip: { shared: true } },
          children: [
            {
              type: 'line',
              data,
              encode: { x: 'relHour', y: 'value', color: 'station' },
              style: { lineWidth: 2, lineDash: [6, 4] },
              tooltip: { title: (d) => `${d.time}`, items: [{ channel: 'y', valueFormatter: (v) => `${v} m` }] },
            },
          ],
        }
      },
      snapshotTidePeakSpec() {
        if (!this.bundle) return null
        const pal = window.Forecast2ChartPalette ? window.Forecast2ChartPalette() : { secondary: '#0FC6C2', primary: '#165DFF' }
        const data = []
        this.bundle.tideStations.forEach((td) => {
          const shortNm = td.name.replace('(南潮位)', '')
          data.push({ name: shortNm, value: td.astroPeak, series: '天文潮峰' })
          data.push({ name: shortNm, value: td.maxTide, series: '合成最高潮位' })
        })
        return {
          type: 'view',
          scale: { y: { domainMin: 0, nice: true }, color: { domain: ['天文潮峰', '合成最高潮位'], range: [pal.secondary, pal.primary] } },
          axis: { x: { title: false }, y: { title: '高程(m)' } },
          legend: { color: { position: 'top' } },
          interaction: { tooltip: { shared: true } },
          children: [
            {
              type: 'interval',
              data,
              encode: { x: 'name', y: 'value', color: 'series' },
              transform: [{ type: 'dodgeX' }],
              style: { radiusTopLeft: 3, radiusTopRight: 3 },
              tooltip: { title: 'name', items: [{ channel: 'y', valueFormatter: (v) => `${v} m` }] },
            },
          ],
        }
      },
      snapshotGateRows() {
        if (!this.bundle) return []
        const refGates = this.refBundle ? this.refBundle.gateResults : []
        const rows = this.bundle.gateResults.map((g) => {
          const rg = refGates.find((x) => x.key === g.key)
          const isDiff = !!(rg && (rg.enabled !== g.enabled || Number(rg.opening) !== Number(g.opening) || Number(rg.availHoles) !== Number(g.availHoles)))
          const isEnabled = g.enabled !== false
          return {
            ...g,
            isDiff,
            openCtrlText: isEnabled ? `${Number(g.opening || 0).toFixed(1)} m` : '—',
            holesText: `${isEnabled ? g.availHoles : 0}/${g.totalHoles} 孔`,
          }
        })
        return (this.snapshotDiffOnly && this.snapshotDiffMeta.hasRef) ? rows.filter((r) => r.isDiff) : rows
      },
      snapshotPumpRows() {
        if (!this.bundle) return []
        const refPumps = this.refBundle ? this.refBundle.pumpResults : []
        const rows = this.bundle.pumpResults.map((p, i) => {
          const refP = refPumps[i]
          const isDiff = !!refP && (refP.effStart !== p.effStart || refP.designFlow !== p.designFlow || refP.enabled !== p.enabled || refP.availUnits !== p.availUnits)
          const isEnabled = p.enabled !== false
          const flowVal = Number(p.designFlow || (p.availUnits * p.unitFlow) || 0)
          return {
            ...p,
            isDiff,
            refEffStart: refP ? refP.effStart : null,
            startLevelText: isEnabled ? `${Number(p.effStart).toFixed(2)} m` : '—',
            flowText: isEnabled ? `${flowVal.toFixed(0)} m³/s` : '0 m³/s',
            archiveSpecText: `停机 ${Number(p.stopLevel).toFixed(2)} m · ${p.availUnits}/${p.totalUnits} 台`,
          }
        })
        return (this.snapshotDiffOnly && this.snapshotDiffMeta.hasRef) ? rows.filter((r) => r.isDiff) : rows
      },
      snapshotDistrictChartSpec() {
        const list = (this.task && this.task.districts) || []
        if (!list.length) return null
        const pal = window.Forecast2ChartPalette ? window.Forecast2ChartPalette() : { primary: '#165DFF', secondary: '#0FC6C2' }
        const data = []
        list.forEach((d) => {
          const nm = d.name.replace(/(街道|镇|开发区)/g, '')
          data.push({ name: nm, value: S.round(Number(d.baseFlow || 0) * Number(d.factor || 1), 1), series: '采用入流(m³/s)' })
          data.push({ name: nm, value: Number(d.designRef || 0), series: '设计参考(m³/s)' })
        })
        return {
          type: 'view',
          scale: { y: { domainMin: 0, nice: true }, color: { domain: ['采用入流(m³/s)', '设计参考(m³/s)'], range: [pal.primary, pal.secondary] } },
          axis: { x: { title: false }, y: { title: '流量(m³/s)' } },
          legend: { color: { position: 'top' } },
          interaction: { tooltip: { shared: true } },
          children: [
            {
              type: 'interval',
              data,
              encode: { x: 'name', y: 'value', color: 'series' },
              transform: [{ type: 'dodgeX' }],
              style: { radiusTopLeft: 2, radiusTopRight: 2 },
              tooltip: { title: 'name', items: [{ channel: 'y', valueFormatter: (v) => `${v} m³/s` }] },
            },
          ],
        }
      },
      snapshotRainSpec() {
        if (!this.bundle) return null
        let s = []
        let areaLabel = '余姚市'
        if (this.inputRainTab === 'city' && Array.isArray(this.bundle.cityRainSeries) && this.bundle.cityRainSeries.length) {
          s = this.bundle.cityRainSeries.filter((p) => p.relHour >= 0)
          areaLabel = '余姚市全市'
        } else {
          const target = this.bundle.reservoirs.find((r) => r.spec.key === this.inputRainTab) || this.bundle.reservoirs[0]
          s = target ? target.series.filter((p) => p.relHour >= 0) : []
          areaLabel = target ? target.spec.name : '库区'
        }
        const timeMap = {}
        s.forEach((p) => { timeMap[p.relHour] = p.short })
        return {
          type: 'view',
          scale: { y: { domainMin: 0, nice: true } },
          axis: { x: { title: false, labelFormatter: (v) => (timeMap[Number(v)] ? timeMap[Number(v)] : '') }, y: { title: '雨量(mm/h)' } },
          children: [
            {
              type: 'interval',
              data: s.map((p) => ({ relHour: p.relHour, time: p.short, rain: p.rain || 0 })),
              encode: { x: 'relHour', y: 'rain' },
              style: { fill: this.inputRainTab === 'city' ? '#165DFF' : '#4080FF', radius: 3 },
              tooltip: { title: (d) => `${areaLabel} · ${d.time}`, items: [{ channel: 'y', name: '时段面雨量', valueFormatter: (v) => `${v} mm` }] },
            },
          ],
        }
      },
    },
    methods: {
      // 构造水闸双联图表（上图：实测实线/预报虚线水位 + 方案/实测开闭闸竖线与节点；下图：过闸流量）
      buildGateLevelSpec(g, withFrameLine) {
        const pal = window.Forecast2ChartPalette ? window.Forecast2ChartPalette() : {
          primary: '#165DFF', secondary: '#0FC6C2', ok: '#00B42A', danger: '#F53F3F',
        }
        const leadMax = Number((this.task && this.task.leadHours) || 72)
        const obsHorizon = (this.bundle && this.bundle.obsHorizon != null) ? Number(this.bundle.obsHorizon) : Math.min(leadMax, 36)
        const obsLimit = this.showObserved ? obsHorizon : 0
        const fcEvByHour = {}
        ;(g.switchEvents || []).forEach((ev) => { fcEvByHour[Number(ev.relHour)] = ev })
        const obsEvByHour = {}
        ;(g.obsSwitchEvents || []).filter((ev) => Number(ev.relHour) <= obsLimit).forEach((ev) => { obsEvByHour[Number(ev.relHour)] = ev })
        const drainRanges = []
        let startH = null
        g.series.forEach((p, idx) => {
          if (p.relHour >= 0 && p.isOpen) {
            if (startH === null) startH = p.relHour
          } else if (startH !== null) {
            drainRanges.push({ start: startH, end: g.series[idx - 1].relHour + 0.5 })
            startH = null
          }
        })
        if (startH !== null) drainRanges.push({ start: startH, end: leadMax })

        const children = drainRanges.map((rg) => ({
          type: 'rangeX',
          data: [rg],
          encode: { x: 'start', x1: 'end' },
          style: { fill: 'rgba(0, 180, 42, 0.08)' },
          tooltip: false,
        }))

        const fmtFcGateStatus = (p) => {
          return p.isOpen
            ? `开闸（${p.openHoles || 0}孔 · 开度${Number(p.opening || g.opening || 0).toFixed(1)}m · ${p.flow} m³/s）`
            : `闭闸（${p.state || '关闸'} · 0 m³/s）`
        }
        const fmtObsGateStatus = (p) => {
          const openFlag = p.obsIsOpen != null ? p.obsIsOpen : (Number(p.obsFlow || 0) > 0)
          const holes = p.obsOpenHoles != null ? p.obsOpenHoles : (openFlag ? (g.availHoles || 0) : 0)
          const opening = p.obsOpening != null ? p.obsOpening : (openFlag ? Number(g.opening || 0) : 0)
          return openFlag
            ? `开闸（${holes}孔 · 开度${Number(opening).toFixed(1)}m · ${p.obsFlow != null ? p.obsFlow : 0} m³/s）`
            : `闭闸（0孔 · 0 m³/s）`
        }

        const obsInnerData = g.series
          .filter((p) => p.relHour <= obsLimit && p.obsInner != null)
          .map((p) => ({
            relHour: p.relHour,
            time: p.short,
            value: Number(p.obsInner),
            series: '实测内河水位',
            obsIsOpen: p.obsIsOpen != null ? p.obsIsOpen : (Number(p.obsFlow || 0) > 0),
            obsStatusText: fmtObsGateStatus(p),
          }))
        const fcInnerData = g.series
          .filter((p) => p.relHour >= 0 && p.inner != null)
          .map((p) => ({
            relHour: p.relHour,
            time: p.short,
            value: Number(p.inner),
            series: '预报内河水位',
            isOpen: Boolean(p.isOpen),
            fcStatusText: fmtFcGateStatus(p),
          }))
        const outerMarks = buildHydroLineMarks({
          arr: g.series,
          obsHorizon,
          showObserved: this.showObserved,
          obsField: 'obsOuter',
          valField: 'outer',
          obsName: '实测外江潮位',
          fcName: '预报外江潮位',
          obsColor: '#0E7490',
          fcColor: pal.secondary,
          unit: 'm',
          lineWidth: 2.0,
        })
        const domain = []
        const range = []
        if (obsInnerData.length) {
          children.push({
            type: 'line',
            data: obsInnerData,
            encode: { x: 'relHour', y: 'value', color: 'series' },
            style: { lineWidth: 2.3 },
            tooltip: {
              title: (d) => `${d.time}`,
              items: [
                { channel: 'y', name: '实测内河水位', valueFormatter: (v) => `${v} m` },
                (d) => ({ name: '实测工情', value: d.obsStatusText, color: d.obsIsOpen ? '#0E7490' : '#B91C1C' }),
              ],
            },
          })
          domain.push('实测内河水位')
          range.push('#1D2129')
        }
        if (fcInnerData.length) {
          children.push({
            type: 'line',
            data: fcInnerData,
            encode: { x: 'relHour', y: 'value', color: 'series' },
            style: { lineWidth: 2.2, lineDash: [6, 4] },
            tooltip: {
              title: (d) => `${d.time}`,
              items: [
                { channel: 'y', name: '预报内河水位', valueFormatter: (v) => `${v} m` },
                (d) => ({ name: '方案工情', value: d.fcStatusText, color: d.isOpen ? (pal.ok || '#00B42A') : (pal.danger || '#F53F3F') }),
              ],
            },
          })
          domain.push('预报内河水位')
          range.push(pal.primary || '#165DFF')
        }
        outerMarks.children.forEach((c) => children.push(c))
        outerMarks.domain.forEach((dn, di) => { domain.push(dn); range.push(outerMarks.range[di]) })

        // 区分预报调度方案（虚线+菱形节点，Lane 0）与实测工情（实线+圆点节点，Lane 1）的开/闭闸竖线，双通道防重叠
        const fcEvents = (g.switchEvents || []).slice(0, 6).map((ev) => ({ ...ev, source: ev.source || 'forecast' }))
        const obsEvents = (g.obsSwitchEvents || []).filter((ev) => Number(ev.relHour) <= obsLimit).slice(0, 6).map((ev) => ({ ...ev, source: 'observed' }))
        const allGateEvents = fcEvents.concat(obsEvents).sort((a, b) => Number(a.relHour) - Number(b.relHour))
        const laneLastX = { top0: -999, top1: -999, bot0: -999, bot1: -999 }
        allGateEvents.forEach((ev) => {
          const isOpen = ev.type === 'open'
          const isObs = ev.source === 'observed'
          const strokeColor = isObs
            ? (isOpen ? '#0E7490' : '#B91C1C')
            : (isOpen ? (pal.ok || '#00B42A') : (pal.danger || '#F53F3F'))
          const posTop = isOpen
          const laneKey = (posTop ? 'top' : 'bot') + (isObs ? '1' : '0')
          const showLbl = Math.abs(Number(ev.relHour) - laneLastX[laneKey]) >= 14
          if (showLbl) laneLastX[laneKey] = Number(ev.relHour)
          const dy = posTop ? (isObs ? 18 : 3) : (isObs ? -18 : -3)
          const lblText = ev.label || `${isObs ? '实测' : '方案'}${isOpen ? '开闸' : '闭闸'}(${String(ev.short || '').slice(6)})`
          children.push({
            type: 'lineX',
            data: [{ x: ev.relHour, text: lblText }],
            encode: { x: 'x' },
            style: isObs
              ? { stroke: strokeColor, lineWidth: 1.5 }
              : { stroke: strokeColor, lineWidth: 1.2, lineDash: [4, 3] },
            labels: showLbl
              ? [{ text: 'text', position: posTop ? 'top' : 'bottom', dy, style: { fill: strokeColor, fontSize: 9, fontWeight: isObs ? 600 : 400 } }]
              : [],
            tooltip: false,
          })
          const ptY = ev.inner != null ? ev.inner : null
          if (ptY != null) {
            children.push({
              type: 'point',
              data: [{ relHour: ev.relHour, value: Number(ptY) }],
              encode: { x: 'relHour', y: 'value' },
              style: {
                shape: isObs ? 'circle' : 'diamond',
                r: isObs ? 4 : 4.5,
                fill: strokeColor,
                stroke: '#FFFFFF',
                lineWidth: 1.2,
              },
              tooltip: false,
            })
          }
        })
        children.push({ type: 'lineX', data: [{ x: 0 }], encode: { x: 'x' }, style: { stroke: '#4E5969', lineWidth: 1.1, lineDash: [3, 2] }, tooltip: false })
        if (withFrameLine) {
          children.push({
            type: 'lineX',
            data: [{ x: this.curFrameTime.relHour }],
            encode: { x: 'x' },
            style: { stroke: '#1D2129', lineWidth: 1.5 },
            tooltip: false,
          })
        }
        return {
          type: 'view',
          paddingLeft: 52,
          paddingRight: 18,
          paddingTop: 34,
          paddingBottom: 14,
          insetTop: 28,
          insetBottom: 28,
          scale: {
            x: { domainMin: -24, domainMax: leadMax },
            y: { nice: true },
            color: { domain, range },
          },
          axis: { x: false, y: { title: '水位(m)' } },
          legend: { color: { position: 'top' } },
          interaction: { tooltip: { shared: true } },
          children,
        }
      },
      buildGateFlowSpec(g) {
        const pal = window.Forecast2ChartPalette ? window.Forecast2ChartPalette() : { primary: '#165DFF', ok: '#00B42A', danger: '#F53F3F' }
        const leadMax = Number((this.task && this.task.leadHours) || 72)
        const obsHorizon = (this.bundle && this.bundle.obsHorizon != null) ? Number(this.bundle.obsHorizon) : Math.min(leadMax, 36)
        const obsLimit = this.showObserved ? obsHorizon : 0
        const timeMap = {}
        g.series.forEach((p) => { timeMap[p.relHour] = p.short })
        const obsFlowData = g.series
          .filter((p) => p.relHour <= obsLimit && p.obsFlow != null)
          .map((p) => ({
            relHour: p.relHour,
            time: p.short,
            value: Number(p.obsFlow),
            series: '实测过闸流量',
            obsIsOpen: p.obsIsOpen != null ? p.obsIsOpen : (Number(p.obsFlow || 0) > 0),
            obsDetail: (p.obsIsOpen != null ? p.obsIsOpen : Number(p.obsFlow || 0) > 0)
              ? `实测开闸 · ${p.obsOpenHoles != null ? p.obsOpenHoles : (g.availHoles || 0)}孔 · 开度${Number(p.obsOpening || g.opening || 0).toFixed(1)}m`
              : '实测闭闸 · 0孔',
          }))
        const fcFlowData = g.series
          .filter((p) => p.relHour >= 0 && p.flow != null)
          .map((p) => ({
            relHour: p.relHour,
            time: p.short,
            value: Number(p.flow),
            series: '预报过闸流量',
            isOpen: Boolean(p.isOpen),
            fcDetail: p.isOpen
              ? `方案开闸 · ${p.openHoles || 0}孔 · 开度${Number(p.opening || g.opening || 0).toFixed(1)}m`
              : `方案闭闸（${p.state || '关闸'}）`,
          }))
        const domain = []
        const range = []
        const children = [
          {
            type: 'area',
            data: g.series.filter((p) => p.relHour >= 0).map((p) => ({ relHour: p.relHour, time: p.short, flow: p.flow })),
            encode: { x: 'relHour', y: 'flow' },
            style: { fill: '#165DFF', fillOpacity: 0.14 },
            tooltip: false,
          },
        ]
        if (obsFlowData.length) {
          children.push({
            type: 'line',
            data: obsFlowData,
            encode: { x: 'relHour', y: 'value', color: 'series' },
            style: { lineWidth: 2.3 },
            tooltip: {
              title: (d) => `${d.time}`,
              items: [
                { channel: 'y', name: '实测过闸流量', valueFormatter: (v) => `${v} m³/s` },
                (d) => ({ name: '实测工情', value: d.obsDetail, color: d.obsIsOpen ? '#0E7490' : '#B91C1C' }),
              ],
            },
          })
          domain.push('实测过闸流量')
          range.push('#1D2129')
        }
        if (fcFlowData.length) {
          children.push({
            type: 'line',
            data: fcFlowData,
            encode: { x: 'relHour', y: 'value', color: 'series' },
            style: { lineWidth: 2.2, lineDash: [6, 4] },
            tooltip: {
              title: (d) => `${d.time}`,
              items: [
                { channel: 'y', name: '预报过闸流量', valueFormatter: (v) => `${v} m³/s` },
                (d) => ({ name: '方案工情', value: d.fcDetail, color: d.isOpen ? (pal.ok || '#00B42A') : (pal.danger || '#F53F3F') }),
              ],
            },
          })
          domain.push('预报过闸流量')
          range.push(pal.primary || '#165DFF')
        }
        ;(g.switchEvents || []).slice(0, 6).forEach((ev) => {
          children.push({
            type: 'lineX',
            data: [{ x: ev.relHour }],
            encode: { x: 'x' },
            style: { stroke: ev.type === 'open' ? pal.ok : pal.danger, lineWidth: 1.1, lineDash: [4, 3] },
            tooltip: false,
          })
        })
        ;(g.obsSwitchEvents || []).filter((ev) => Number(ev.relHour) <= obsLimit).slice(0, 6).forEach((ev) => {
          children.push({
            type: 'lineX',
            data: [{ x: ev.relHour }],
            encode: { x: 'x' },
            style: { stroke: ev.type === 'open' ? '#0E7490' : '#B91C1C', lineWidth: 1.4 },
            tooltip: false,
          })
        })
        children.push({ type: 'lineX', data: [{ x: 0 }], encode: { x: 'x' }, style: { stroke: '#4E5969', lineWidth: 1.1, lineDash: [3, 2] }, tooltip: false })
        return {
          type: 'view',
          paddingLeft: 52,
          paddingRight: 18,
          paddingTop: 30,
          paddingBottom: 26,
          scale: { x: { domainMin: -24, domainMax: leadMax }, y: { domainMin: 0, nice: true }, color: { domain, range } },
          axis: { x: { title: false, labelFormatter: (v) => (timeMap[Number(v)] ? timeMap[Number(v)] : '') }, y: { title: '流量(m³/s)' } },
          legend: { color: { position: 'top' } },
          interaction: { tooltip: { shared: true } },
          children,
        }
      },
      // 构造泵站双联图表（上图：实测实线/预报虚线水位 + 方案/实测启停竖线；下图：抽排流量）
      buildPumpLevelSpec(p) {
        const pal = window.Forecast2ChartPalette ? window.Forecast2ChartPalette() : {
          primary: '#165DFF', ok: '#00B42A', warn: '#FF7D00', muted: '#86909C',
        }
        const leadMax = Number((this.task && this.task.leadHours) || 72)
        const obsHorizon = (this.bundle && this.bundle.obsHorizon != null) ? Number(this.bundle.obsHorizon) : Math.min(leadMax, 36)
        const obsLimit = this.showObserved ? obsHorizon : 0
        const availUnits = Number(p.availUnits || p.totalUnits || 0)
        const obsLvData = p.series
          .filter((pt) => pt.relHour <= obsLimit && pt.obsLevel != null)
          .map((pt) => {
            const run = pt.obsRunning != null ? pt.obsRunning : (Number(pt.obsFlow || 0) > 0)
            const units = pt.obsUnits != null ? pt.obsUnits : (run ? (pt.units || 1) : 0)
            return {
              relHour: pt.relHour,
              time: pt.short,
              value: Number(pt.obsLevel),
              series: '实测站前水位',
              obsRunning: run,
              obsStatusText: run ? `实测开机（${units}/${availUnits}台 · ${pt.obsFlow != null ? pt.obsFlow : 0} m³/s）` : '实测停机（0台 · 0 m³/s）',
            }
          })
        const fcLvData = p.series
          .filter((pt) => pt.relHour >= 0 && pt.level != null)
          .map((pt) => {
            const run = Number(pt.units || 0) > 0
            return {
              relHour: pt.relHour,
              time: pt.short,
              value: Number(pt.level),
              series: '预报站前水位',
              running: run,
              fcStatusText: run ? `方案开机（${pt.units}/${availUnits}台 · ${pt.flow} m³/s）` : '方案停机（0台 · 0 m³/s）',
            }
          })
        const children = []
        const domain = []
        const range = []
        if (obsLvData.length) {
          children.push({
            type: 'line',
            data: obsLvData,
            encode: { x: 'relHour', y: 'value', color: 'series' },
            style: { lineWidth: 2.3 },
            tooltip: {
              title: (d) => `${d.time}`,
              items: [
                { channel: 'y', name: '实测站前水位', valueFormatter: (v) => `${v} m` },
                (d) => ({ name: '实测工情', value: d.obsStatusText, color: d.obsRunning ? '#0E7490' : '#6B7280' }),
              ],
            },
          })
          domain.push('实测站前水位')
          range.push('#1D2129')
        }
        if (fcLvData.length) {
          children.push({
            type: 'line',
            data: fcLvData,
            encode: { x: 'relHour', y: 'value', color: 'series' },
            style: { lineWidth: 2.2, lineDash: [6, 4] },
            tooltip: {
              title: (d) => `${d.time}`,
              items: [
                { channel: 'y', name: '预报站前水位', valueFormatter: (v) => `${v} m` },
                (d) => ({ name: '方案工情', value: d.fcStatusText, color: d.running ? (pal.ok || '#00B42A') : (pal.muted || '#86909C') }),
              ],
            },
          })
          domain.push('预报站前水位')
          range.push(pal.primary || '#165DFF')
        }
        children.push(
          {
            type: 'lineY',
            data: [{ y: p.effStart, text: `开机水位 ${p.effStart}m` }],
            encode: { y: 'y' },
            style: { stroke: pal.warn, lineDash: [5, 3], lineWidth: 1.3 },
            labels: [{ text: 'text', position: 'right', dy: -6, style: { fill: pal.warn, fontSize: 10 } }],
            tooltip: false,
          },
          {
            type: 'lineY',
            data: [{ y: p.stopLevel, text: `停机水位 ${p.stopLevel}m` }],
            encode: { y: 'y' },
            style: { stroke: pal.muted, lineDash: [4, 3], lineWidth: 1.3 },
            labels: [{ text: 'text', position: 'right', dy: 10, style: { fill: pal.muted, fontSize: 10 } }],
            tooltip: false,
          }
        )
        const fcPumpEvs = (p.switchEvents || []).slice(0, 6).map((ev) => ({ ...ev, source: ev.source || 'forecast' }))
        const obsPumpEvs = (p.obsSwitchEvents || []).filter((ev) => Number(ev.relHour) <= obsLimit).slice(0, 6).map((ev) => ({ ...ev, source: 'observed' }))
        const allPumpEvs = fcPumpEvs.concat(obsPumpEvs).sort((a, b) => Number(a.relHour) - Number(b.relHour))
        const pLaneLastX = { top0: -999, top1: -999, bot0: -999, bot1: -999 }
        allPumpEvs.forEach((ev) => {
          const isStart = ev.type === 'start'
          const isObs = ev.source === 'observed'
          const strokeColor = isObs
            ? (isStart ? '#0E7490' : '#6B7280')
            : (isStart ? (pal.ok || '#00B42A') : (pal.muted || '#86909C'))
          const laneKey = (isStart ? 'top' : 'bot') + (isObs ? '1' : '0')
          const showLbl = Math.abs(Number(ev.relHour) - pLaneLastX[laneKey]) >= 14
          if (showLbl) pLaneLastX[laneKey] = Number(ev.relHour)
          const dy = isStart ? (isObs ? 18 : 3) : (isObs ? -18 : -3)
          children.push({
            type: 'lineX',
            data: [{ x: ev.relHour, text: ev.label }],
            encode: { x: 'x' },
            style: isObs
              ? { stroke: strokeColor, lineWidth: 1.5 }
              : { stroke: strokeColor, lineWidth: 1.3, lineDash: [4, 3] },
            labels: showLbl
              ? [{ text: 'text', position: isStart ? 'top' : 'bottom', dy, style: { fill: strokeColor, fontSize: 9, fontWeight: isObs ? 600 : 400 } }]
              : [],
            tooltip: false,
          })
          if (ev.level != null) {
            children.push({
              type: 'point',
              data: [{ relHour: ev.relHour, value: Number(ev.level) }],
              encode: { x: 'relHour', y: 'value' },
              style: { shape: isObs ? 'circle' : 'diamond', r: isObs ? 4 : 4.5, fill: strokeColor, stroke: '#FFFFFF', lineWidth: 1.2 },
              tooltip: false,
            })
          }
        })
        children.push({ type: 'lineX', data: [{ x: 0 }], encode: { x: 'x' }, style: { stroke: '#4E5969', lineWidth: 1.1, lineDash: [3, 2] }, tooltip: false })
        return {
          type: 'view',
          paddingLeft: 52,
          paddingRight: 18,
          paddingTop: 34,
          paddingBottom: 14,
          insetTop: 28,
          insetBottom: 28,
          scale: { x: { domainMin: -24, domainMax: leadMax }, y: { nice: true }, color: { domain, range } },
          axis: { x: false, y: { title: '水位(m)' } },
          legend: { color: { position: 'top' } },
          interaction: { tooltip: { shared: true } },
          children,
        }
      },
      buildPumpFlowSpec(p) {
        const pal = window.Forecast2ChartPalette ? window.Forecast2ChartPalette() : { ok: '#00B42A', muted: '#86909C' }
        const leadMax = Number((this.task && this.task.leadHours) || 72)
        const obsHorizon = (this.bundle && this.bundle.obsHorizon != null) ? Number(this.bundle.obsHorizon) : Math.min(leadMax, 36)
        const obsLimit = this.showObserved ? obsHorizon : 0
        const availUnits = Number(p.availUnits || p.totalUnits || 0)
        const timeMap = {}
        p.series.forEach((pt) => { timeMap[pt.relHour] = pt.short })
        const obsFlowData = p.series
          .filter((pt) => pt.relHour <= obsLimit && pt.obsFlow != null)
          .map((pt) => {
            const run = pt.obsRunning != null ? pt.obsRunning : (Number(pt.obsFlow || 0) > 0)
            const units = pt.obsUnits != null ? pt.obsUnits : (run ? (pt.units || 1) : 0)
            return {
              relHour: pt.relHour,
              time: pt.short,
              value: Number(pt.obsFlow),
              series: '实测抽排流量',
              obsRunning: run,
              obsDetail: run ? `实测开机 · ${units}/${availUnits}台` : '实测停机 · 0台',
            }
          })
        const fcFlowData = p.series
          .filter((pt) => pt.relHour >= 0 && pt.flow != null)
          .map((pt) => {
            const run = Number(pt.units || 0) > 0
            return {
              relHour: pt.relHour,
              time: pt.short,
              value: Number(pt.flow),
              series: `预报${p.purpose}流量`,
              running: run,
              fcDetail: run ? `方案开机 · ${pt.units}/${availUnits}台` : '方案停机 · 0台',
            }
          })
        const domain = []
        const range = []
        const children = [
          {
            type: 'area',
            data: p.series.filter((pt) => pt.relHour >= 0).map((pt) => ({ relHour: pt.relHour, time: pt.short, flow: pt.flow })),
            encode: { x: 'relHour', y: 'flow' },
            style: { fill: '#722ED1', fillOpacity: 0.14 },
            tooltip: false,
          },
        ]
        if (obsFlowData.length) {
          children.push({
            type: 'line',
            data: obsFlowData,
            encode: { x: 'relHour', y: 'value', color: 'series' },
            style: { lineWidth: 2.3 },
            tooltip: {
              title: (d) => `${d.time}`,
              items: [
                { channel: 'y', name: '实测抽排流量', valueFormatter: (v) => `${v} m³/s` },
                (d) => ({ name: '实测工情', value: d.obsDetail, color: d.obsRunning ? '#0E7490' : '#6B7280' }),
              ],
            },
          })
          domain.push('实测抽排流量')
          range.push('#1D2129')
        }
        if (fcFlowData.length) {
          children.push({
            type: 'line',
            data: fcFlowData,
            encode: { x: 'relHour', y: 'value', color: 'series' },
            style: { lineWidth: 2.2, lineDash: [6, 4] },
            tooltip: {
              title: (d) => `${d.time}`,
              items: [
                { channel: 'y', name: `预报${p.purpose}流量`, valueFormatter: (v) => `${v} m³/s` },
                (d) => ({ name: '方案工情', value: d.fcDetail, color: d.running ? (pal.ok || '#00B42A') : (pal.muted || '#86909C') }),
              ],
            },
          })
          domain.push(`预报${p.purpose}流量`)
          range.push('#722ED1')
        }
        ;(p.switchEvents || []).slice(0, 6).forEach((ev) => {
          children.push({
            type: 'lineX',
            data: [{ x: ev.relHour }],
            encode: { x: 'x' },
            style: { stroke: ev.type === 'start' ? pal.ok : pal.muted, lineWidth: 1.2, lineDash: [4, 3] },
            tooltip: false,
          })
        })
        ;(p.obsSwitchEvents || []).filter((ev) => Number(ev.relHour) <= obsLimit).slice(0, 6).forEach((ev) => {
          children.push({
            type: 'lineX',
            data: [{ x: ev.relHour }],
            encode: { x: 'x' },
            style: { stroke: ev.type === 'start' ? '#0E7490' : '#6B7280', lineWidth: 1.4 },
            tooltip: false,
          })
        })
        children.push({ type: 'lineX', data: [{ x: 0 }], encode: { x: 'x' }, style: { stroke: '#4E5969', lineWidth: 1.1, lineDash: [3, 2] }, tooltip: false })
        return {
          type: 'view',
          paddingLeft: 52,
          paddingRight: 18,
          paddingTop: 30,
          paddingBottom: 26,
          scale: { x: { domainMin: -24, domainMax: leadMax }, y: { domainMin: 0, nice: true }, color: { domain, range } },
          axis: { x: { title: false, labelFormatter: (v) => (timeMap[Number(v)] ? timeMap[Number(v)] : '') }, y: { title: '流量(m³/s)' } },
          legend: { color: { position: 'top' } },
          interaction: { tooltip: { shared: true } },
          children,
        }
      },
      // Leaflet 地图方法（共享水雨情坐标 + 余姚市界裁剪 + 行业站符卡片）
      layerIconSvg(key, customColor) {
        return M.layerIconSvg ? M.layerIconSvg(key, customColor) : ''
      },
      isDiagLayerDisabled(key) {
        if (this.showPlainTabs) return false
        return ['river', 'levee', 'gate', 'pump', 'tide'].includes(key)
      },
      buildLeveeSummaryFor(targetBundle) {
        const rows = this.buildLeveeFrameRowsFor(targetBundle)
        const grades = [
          { name: '重大风险', rule: '达或超堤顶', color: '#F53F3F' },
          { name: '较大风险', rule: '超保证未达堤顶', color: '#FF7D00' },
          { name: '一般风险', rule: '超警戒未达保证', color: '#F7BA1E' },
          { name: '低风险', rule: '低于警戒水位', color: '#165DFF' },
        ]
        const length = items => S.round(items.reduce((km, row) => km + Number(row.lengthKm), 0), 1).toFixed(1)
        return {
          count: rows.length,
          length: length(rows),
          grades: grades.map(grade => {
            const group = rows.filter(row => row.frameStatus === grade.name)
            return { ...grade, count: group.length, length: length(group) }
          }),
        }
      },
      buildDiagOverviewDataFor(targetBundle, targetRun, isRefSide, targetTask) {
        const effTask = targetTask || this.task
        if (!effTask || !targetRun || !targetBundle) return null
        const b = targetBundle
        const isObs = Boolean(b.isObservedBundle)
        const isOv = this.isOverviewFrame
        const rawIdx = Math.min(this.frameIdx, Math.max(0, (b.times || []).length - 1))
        const idx = (isObs && b.obsEndIdx != null) ? Math.min(rawIdx, b.obsEndIdx) : rawIdx
        const frameShort = (b.times && b.times[idx] && b.times[idx].short) || (this.curFrameTime ? this.curFrameTime.short : '—')
        const history = (b.cityRainSeries || []).filter(p => p.relHour >= -24 && p.relHour < 0)
        const historyComplete = history.length === 24 && history.every(p => Number.isFinite(p.rain))
        const yy = (b.riverStations || []).find(st => st.key === 'st-yy')
        const relH = Number(this.curFrameTime && this.curFrameTime.relHour != null ? this.curFrameTime.relHour : 0)
        const stageT1 = Number((effTask && effTask.stageT1) || 14)
        const stageT2 = Number((effTask && effTask.stageT2) || 42)
        const curStageKey = relH < stageT1 ? 'pre' : (relH < stageT2 ? 'during' : 'post')
        const isUnifiedStage = Boolean(effTask && effTask.stageSplitEnabled === false)
        const peaks = (b.reservoirs || []).map((r) => {
          const curPt = r.series && (r.series[idx] || r.series[0])
          const evalLv = isOv ? Number(r.stats.maxLevel) : Number(curPt ? curPt.level : r.stats.maxLevel)
          const riskStatus = isOv
            ? ((r.stats && r.stats.riskStatus) || '正常')
            : (M.reservoirLevelStatus ? M.reservoirLevelStatus(r.spec, evalLv).label : '正常')
          const getStageAction = (sk) => {
            if (!isRefSide) {
              const ed = this.adviceEdits && this.adviceEdits[`${r.spec.key}::${sk}`]
              if (ed && ed.action) return ed.action
            }
            const ad = (r.advices || []).find((a) => a.stageKey === sk)
            return ad && ad.action ? ad.action : ''
          }
          const evalOutflow = isOv
            ? Number(r.stats && r.stats.outflowPeak != null ? r.stats.outflowPeak : 0)
            : Number(curPt && curPt.outflow != null ? curPt.outflow : 0)
          let adviceAction = ''
          let adviceTone = 'idle'
          if (isObs) {
            adviceAction = evalOutflow > Number(r.spec && r.spec.minEcoDischarge || 2.5) ? '实测下泄' : '实测蓄水'
            adviceTone = evalOutflow > Number(r.spec && r.spec.minEcoDischarge || 2.5) ? 'pre' : 'flood'
          } else {
            const preAction = getStageAction('pre')
            const duringAction = getStageAction('during') || '拦洪蓄水'
            const unifiedAction = getStageAction('unified')
            if (isUnifiedStage) {
              adviceAction = unifiedAction || duringAction
            } else if (!isOv) {
              adviceAction = getStageAction(curStageKey) || duringAction
            } else {
              adviceAction = preAction === '预泄腾库' ? '预泄腾库' : duringAction
            }
            adviceTone = adviceAction === '预泄腾库'
              ? 'pre'
              : (adviceAction === '拦洪蓄水' || adviceAction === '限泄')
                ? 'flood'
                : (adviceAction === '退水' || adviceAction === '回蓄')
                  ? 'post'
                  : 'idle'
          }
          const safeQ = Number(r.spec && r.spec.safeDischarge ? r.spec.safeDischarge : 0)
          const outflowOver = safeQ > 0 && evalOutflow > safeQ
          const outflowStatus = outflowOver ? '超限' : '正常'
          const outflowText = Number.isFinite(evalOutflow) ? evalOutflow.toFixed(1).replace(/\.0$/, '') : '0'
          const levelTone = riskStatus === '超设计' ? 'danger' : (riskStatus === '超汛限' ? 'warn' : 'ok')
          return {
            key: r.spec.key,
            name: r.spec.name.replace(/水库$/, ''),
            fullName: r.spec.name,
            level: Number.isFinite(evalLv) ? evalLv.toFixed(2) : '—',
            at: isOv ? (r.stats.maxLevelTime || '—') : frameShort,
            riskStatus,
            levelTone,
            outflowText,
            outflowOver,
            outflowStatus,
            safeDischarge: safeQ,
            adviceAction,
            adviceTone,
          }
        })
        const riverPeaks = FOCUS_RIVER_STATIONS.map((item) => {
          const st = resolveRiverStation(b, item.key, false) || resolveRiverStation(b, item.wlKey, false)
          const curPt = st && st.series ? (st.series[idx] || st.series[0]) : null
          const evalLv = st ? (isOv ? Number(st.maxLevel) : Number(curPt ? curPt.level : st.maxLevel)) : NaN
          const status = !st
            ? '正常'
            : (isOv
              ? (st.status || '正常')
              : ((st.ensure != null && evalLv >= st.ensure) ? '超保证' : ((st.warn != null && evalLv >= st.warn) ? '超警戒' : '正常')))
          return {
            key: st ? st.key : item.key,
            name: item.name,
            shortName: item.shortName,
            level: Number.isFinite(evalLv) ? evalLv.toFixed(2) : '—',
            at: isOv ? ((st && st.maxTime) || '—') : frameShort,
            warn: st ? st.warn : null,
            ensure: st ? st.ensure : null,
            status,
          }
        })
        const baseSafety = S.safetyOverview(b)
        const flood = peaks.filter((p) => p.riskStatus !== '正常').length
        const design = peaks.filter((p) => p.riskStatus === '超设计').length
        let warn = baseSafety.warn
        let guar = baseSafety.guar
        if (!isOv) {
          warn = 0
          guar = 0
          const targetRivers = (S && typeof S.getAllRiverStations === 'function')
            ? S.getAllRiverStations(b)
            : (b.riverStations || [])
          targetRivers.forEach((st) => {
            const curPt = st.series && (st.series[idx] || st.series[0])
            const curLv = curPt ? Number(curPt.level) : NaN
            if (st.warn != null && Number.isFinite(curLv) && curLv >= st.warn) warn += 1
            if (st.ensure != null && Number.isFinite(curLv) && curLv >= st.ensure) guar += 1
          })
        }
        return {
          ...baseSafety,
          flood,
          design,
          warn,
          guar,
          historyRain: historyComplete ? history.reduce((sum, p) => sum + p.rain, 0).toFixed(1) : '—',
          areaRain: Number.isFinite(b.cityRainTotal) ? b.cityRainTotal.toFixed(1) : '—',
          peaks,
          riverPeaks,
          peakLevel: Number.isFinite(yy?.maxLevel) ? yy.maxLevel.toFixed(2) : '—',
          peakAt: yy?.maxTime || '—',
        }
      },
      buildDiagConclusionReportFor(targetBundle, targetRun, targetTask) {
        const effTask = targetTask || this.task
        if (!effTask || !targetRun || !targetBundle) return null
        const b = targetBundle
        const t0Raw = String(effTask.t0 || '').trim()
        const yearPrefix = /^\d{4}/.test(t0Raw) ? t0Raw.slice(0, 4) : '2026'
        const toSlashFullTime = (val, withSec = false) => {
          const s = String(val || '').trim()
          if (!s || s === '—') return '—'
          let full = s
          if (/^\d{2}-\d{2}\s/.test(s)) full = `${yearPrefix}-${s}`
          full = full.replace(/-/g, '/')
          if (withSec && /^\d{4}\/\d{2}\/\d{2}\s\d{2}:\d{2}$/.test(full)) full += ':00'
          return full
        }
        const fmtFlowNum = (v) => {
          const n = Number(v)
          if (!Number.isFinite(n)) return '0'
          return n.toFixed(1).replace(/\.0$/, '')
        }
        const fmtKmNum = (v) => {
          const n = Number(v)
          if (!Number.isFinite(n) || Math.abs(n) < 0.05) return '0'
          return n.toFixed(1).replace(/\.0$/, '')
        }
        const mkLine = (parts) => ({
          parts,
          text: parts.map((p) => p.text).join(''),
        })

        const startText = toSlashFullTime(t0Raw, true)
        const leadHours = Number(effTask.leadHours || 72)
        const isObs = Boolean(b.isObservedBundle)
        const obsHrs = Number(b.obsHorizon != null ? b.obsHorizon : leadHours)
        const endObsText = toSlashFullTime(b.obsEndShort || '', false)
        const areaRain = Number.isFinite(Number(b.cityRainTotal))
          ? Number(b.cityRainTotal).toFixed(2)
          : Number(this.task.rainTotalMm || 0).toFixed(2)
        const leadLine = isObs
          ? (b.obsMode === 'future'
            ? `该方案起报时刻（${startText}）尚未到达当前系统时钟，暂展示起报初态实况，累计面雨量 ${areaRain}mm。`
            : (obsHrs === 0
              ? `实时观测截至起报初态（${startText} · 0h），实测累计面雨量 ${areaRain}mm。`
              : `实测统计时段：${startText} ～ ${endObsText || '—'}（${obsHrs >= leadHours ? ('全过程 ' + leadHours + ' 小时') : ('实时已到报 ' + obsHrs + ' 小时')}），实测累计面雨量 ${areaRain}mm。`))
          : `预报开始时间：${startText}，预报未来${leadHours}小时，预报面雨量${areaRain}mm。`

        const baseSafety = S.safetyOverview(b)
        const sections = []

        if (this.showPlainTabs) {
          const yy = resolveRiverStation(b, 'st-yy', false) || (b.riverStations || [])[0]
          const yyLevel = yy && Number.isFinite(Number(yy.maxLevel)) ? Number(yy.maxLevel).toFixed(2) : '—'
          const yyTime = toSlashFullTime(yy && yy.maxTime)
          const yyTone = yy
            ? (yy.ensure != null && Number(yy.maxLevel) >= Number(yy.ensure)
              ? 'danger'
              : (yy.warn != null && Number(yy.maxLevel) >= Number(yy.warn) ? 'warn' : 'ok'))
            : ''
          sections.push({
            title: isObs ? '河道水情实况：' : '河道水情预报：',
            lines: [
              mkLine([
                { text: '超警戒：' },
                { text: `${baseSafety.warn}个`, tone: baseSafety.warn > 0 ? 'warn' : '' },
                { text: '，超保证：' },
                { text: `${baseSafety.guar}个`, tone: baseSafety.guar > 0 ? 'danger' : '' },
                { text: '。' },
              ]),
              mkLine([
                { text: isObs ? '实测最高水位余姚站：' : '预报最高水位余姚站：' },
                { text: `${yyLevel}m`, tone: yyTone },
                { text: `，峰现时间：${yyTime}。` },
              ]),
            ],
          })
        }

        if (this.showReservoirTabs && (b.reservoirs || []).length) {
          const resOrder = ['smh', 'sxk', 'lh', 'lb']
          const sortedRes = (b.reservoirs || []).slice().sort((a, c) => {
            const ia = resOrder.indexOf(a.spec?.key)
            const ic = resOrder.indexOf(c.spec?.key)
            return (ia < 0 ? 99 : ia) - (ic < 0 ? 99 : ic)
          })
          const resLines = [
            mkLine([
              { text: '水库：超汛限：' },
              { text: `${baseSafety.flood}个`, tone: baseSafety.flood > 0 ? 'warn' : '' },
              { text: '，超设计：' },
              { text: `${baseSafety.design}个`, tone: baseSafety.design > 0 ? 'danger' : '' },
              { text: '。' },
            ]),
            ...sortedRes.map((r) => {
              const nm = String(r.spec?.name || '').replace(/水库$/, '')
              const lv = Number.isFinite(Number(r.stats?.maxLevel)) ? Number(r.stats.maxLevel).toFixed(2) : '—'
              const tm = toSlashFullTime(r.stats?.maxLevelTime)
              const st = r.stats?.riskStatus || '正常'
              const tone = st === '超设计' ? 'danger' : (st === '超汛限' ? 'warn' : 'ok')
              return mkLine([
                { text: `${nm}最高水位：` },
                { text: `${lv}m`, tone },
                { text: `，峰现时间：${tm}` },
              ])
            }),
          ]
          sections.push({ title: isObs ? '重点水库水情实况：' : '重点水库水情预报：', lines: resLines })
        }

        if (this.showPlainTabs) {
          const leveeSegs = b.leveeSegments || []
          const gradeDefs = [
            { name: '重大风险', rule: '达或超堤顶', tone: 'danger' },
            { name: '较大风险', rule: '超保证未达堤顶', tone: 'high' },
            { name: '一般风险', rule: '超警戒未达保证', tone: 'warn' },
            { name: '低风险', rule: '低于警戒水位', tone: 'low' },
          ]
          const leveeLines = gradeDefs.map((gd) => {
            const km = leveeSegs
              .filter((seg) => seg.risk === gd.name)
              .reduce((sum, seg) => sum + Number(seg.lengthKm || 0), 0)
            const activeTone = km > 0.04 ? gd.tone : ''
            return mkLine([
              { text: `${gd.name}（${gd.rule}）：`, tone: activeTone },
              { text: `${fmtKmNum(km)}km`, tone: activeTone },
              { text: '；' },
            ])
          })
          sections.push({ title: '风险堤防：', lines: leveeLines })
        }

        if (this.showReservoirTabs && (b.reservoirs || []).length) {
          const resOrder = ['smh', 'sxk', 'lh', 'lb']
          const sortedRes = (b.reservoirs || []).slice().sort((a, c) => {
            const ia = resOrder.indexOf(a.spec?.key)
            const ic = resOrder.indexOf(c.spec?.key)
            return (ia < 0 ? 99 : ia) - (ic < 0 ? 99 : ic)
          })
          const resDispLines = sortedRes.map((r) => {
            const nm = String(r.spec?.name || '').replace(/水库$/, '')
            const startLvRaw = Number.isFinite(Number(r.spec?.startLevel))
              ? Number(r.spec.startLevel)
              : (Number.isFinite(Number(r.series?.[this.t0Idx]?.level)) ? Number(r.series[this.t0Idx].level) : null)
            const startLvText = startLvRaw != null ? `起调水位 ${startLvRaw.toFixed(2)}m，` : ''
            const maxOut = Number(r.stats?.outflowPeak || 0)
            const minEco = Number(r.spec?.minEcoDischarge || 2.5)
            const safeQ = Number(r.spec?.safeDischarge || 0)
            if (maxOut > minEco) {
              const over = safeQ > 0 && maxOut > safeQ
              return mkLine([
                { text: `${nm}：${startLvText}下泄，最大出库：` },
                { text: `${fmtFlowNum(maxOut)}m³/s`, tone: over ? 'danger' : '' },
                { text: `（${over ? '超限' : '正常'}）`, tone: over ? 'danger' : 'ok' },
              ])
            }
            return mkLine([
              { text: `${nm}：${startLvText}` },
              { text: '蓄水', tone: 'muted' },
            ])
          })
          sections.push({ title: isObs ? '重点水库实测下泄：' : '重点水库调度：', lines: resDispLines })
        }

        if (this.showPlainTabs) {
          const workLines = []
          ;(b.gateResults || []).forEach((g) => {
            const maxQ = Number(g.maxFlow || 0)
            const isOpen = Number(g.drainHrs || 0) > 0 && maxQ > 0
            if (isOpen) {
              const over = Number(g.designFlow || 0) > 0 && maxQ > Number(g.designFlow)
              workLines.push(mkLine([
                { text: `${g.name}：` },
                { text: '开启', tone: 'strong' },
                { text: '，最大流量：' },
                { text: `${fmtFlowNum(maxQ)}m³/s`, tone: over ? 'danger' : '' },
                { text: `（${over ? '超限' : '正常'}）`, tone: over ? 'danger' : 'ok' },
              ]))
            } else {
              workLines.push(mkLine([
                { text: `${g.name}：` },
                { text: '关闭', tone: 'strong' },
              ]))
            }
          })
          ;(b.pumpResults || []).forEach((p) => {
            const maxQ = Number(p.maxFlow || 0)
            const isRun = Number(p.runHrs || 0) > 0 && maxQ > 0
            if (isRun) {
              const over = Number(p.designFlow || 0) > 0 && maxQ > Number(p.designFlow)
              workLines.push(mkLine([
                { text: `${p.name}：` },
                { text: '开启', tone: 'strong' },
                { text: '，最大流量：' },
                { text: `${fmtFlowNum(maxQ)}m³/s`, tone: over ? 'danger' : '' },
                { text: `（${over ? '超限' : '正常'}）`, tone: over ? 'danger' : 'ok' },
              ]))
            } else {
              workLines.push(mkLine([
                { text: `${p.name}：` },
                { text: '关闭', tone: 'strong' },
              ]))
            }
          })
          if (workLines.length) {
            sections.push({ title: isObs ? '重点闸泵站实测运行：' : '重点闸泵站调度：', lines: workLines })
          }
          const tides = b.tideStations || []
          if (tides.length) {
            const canDrainList = tides.filter((td) => Number(td.drainHrs || 0) > 0)
            const totalDrainHrs = tides.reduce((sum, td) => sum + Number(td.drainHrs || 0), 0)
            const tideLines = [
              mkLine([
                { text: '可自排站：' },
                { text: `${canDrainList.length}/${tides.length}站`, tone: canDrainList.length ? 'ok' : 'warn' },
                { text: `，累计可自排历时 ${totalDrainHrs}h。` },
              ]),
              ...tides.map((td) => {
                const dHrs = Number(td.drainHrs || 0)
                const bwHrs = Number(td.backwaterHrs || 0)
                const drainWins = (td.windows || []).filter((w) => w.type === 'drain')
                const winSummary = drainWins.length
                  ? `（首窗 ${drainWins[0].start}~${drainWins[0].end}）`
                  : '（全程外潮顶托）'
                return mkLine([
                  { text: `${td.name}：自排 ` },
                  { text: `${dHrs}h`, tone: dHrs > 0 ? 'strong' : 'warn' },
                  { text: ` / 顶托 ${bwHrs}h${winSummary}` },
                ])
              }),
            ]
            sections.push({ title: isObs ? '潮汐实测自排窗口：' : '潮汐自排窗口：', lines: tideLines })
          }
        }

        const plainText = [
          leadLine,
          ...sections.map((sec) => [sec.title, ...sec.lines.map((l) => l.text)].join('\n')),
        ].join('\n\n')

        return { leadLine, sections, plainText }
      },
      buildOverviewRainSpecFor(targetBundle) {
        const points = (targetBundle?.cityRainSeries || []).filter(p => p.relHour >= -24)
        if (!points.length) return null
        const isObs = Boolean(targetBundle && targetBundle.isObservedBundle)
        const step = Math.max(6, Math.ceil((points.length - 1) / 48) * 6)
        const data = points.map(p => ({
          at: p.short,
          rain: p.rain != null ? p.rain : 0,
          period: p.relHour < 0 ? '历史' : (isObs ? '实测' : '预报'),
          tick: p.relHour === 0 ? '起报' : p.relHour % step === 0 ? (p.relHour > 0 ? '+' : '') + p.relHour + 'h' : '',
        }))
        const labels = new Map(data.map(p => [p.at, p.tick]))
        return {
          type: 'interval', data,
          encode: { x: 'at', y: 'rain', color: 'period' },
          scale: {
            x: { type: 'band', paddingInner: 0.18, paddingOuter: 0.1 },
            y: { domainMin: 0, tickCount: 3, nice: true },
            color: { domain: isObs ? ['历史', '实测'] : ['历史', '预报'], range: isObs ? ['#86909C', '#0BA6AB'] : ['#0BA6AB', '#3478F6'] },
          },
          legend: false,
          axis: {
            x: { title: false, tick: false, labelAutoRotate: false, labelFontSize: 10, labelFormatter: v => labels.get(v) || '' },
            y: { title: false, tick: false, labelFontSize: 10, grid: true, gridLineDash: [3, 3] },
          },
          margin: 0, padding: 0, paddingTop: 6, paddingBottom: 18, paddingLeft: 23, paddingRight: 14,
          tooltip: { title: d => d.period + ' · ' + d.at, items: [{ channel: 'y', name: '时段面雨量', valueFormatter: v => v + ' mm' }] },
        }
      },
      buildDispatchOverviewFor(targetBundle) {
        if (!targetBundle) return []
        const rawIdx = this.frameIdx
        const idx = (targetBundle.isObservedBundle && targetBundle.obsEndIdx != null)
          ? Math.min(rawIdx, targetBundle.obsEndIdx)
          : rawIdx
        const at = item => item.series?.[idx]
        const ratio = (label, rows, read, title) => {
          const flags = rows.map(row => read(at(row)))
          const valid = flags.length && flags.every(v => typeof v === 'boolean')
          return { label, title, value: valid ? flags.filter(Boolean).length : '—', unit: valid ? '/' + flags.length : '' }
        }
        const flow = (label, rows, field, title) => {
          const values = rows.map(row => at(row)?.[field])
          const valid = values.length && values.every(Number.isFinite)
          return { label, title, value: valid ? values.reduce((sum, v) => sum + v, 0).toFixed(2) : '—', unit: 'm³/s' }
        }
        if (!this.showPlainTabs) {
          const reservoirs = targetBundle.reservoirs || []
          return [
            { ...flow('入库总流量', reservoirs, 'inflow', '所选水库同一时刻入库流量合计，点击查看水库调度表'), drillTarget: { tab: 'reservoir', resSubView: 'both', resSideTab: 'table' } },
            { ...flow('下泄总流量', reservoirs, 'outflow', '所选水库同一时刻出库流量合计，点击查看水库调度表'), drillTarget: { tab: 'reservoir', resSubView: 'both', resSideTab: 'table' } },
          ]
        }
        const gates = targetBundle.gateResults || []
        const pumps = targetBundle.pumpResults || []
        const outlets = gates.filter(g => g.hasTide)
        const external = outlets.concat(pumps.filter(p => p.key === 'p-tjl'))
        return [
          {
            ...ratio('自排窗口', outlets, p => Number.isFinite(p?.inner) && Number.isFinite(p?.outer) ? p.inner > p.outer : null,
              '内水位高于外潮位的口门数 / 感潮口门总数，点击穿透至潮汐站列表'),
            drillTarget: { tab: 'plain', objTab: 'tide', filter: 'hasDrain' },
          },
          {
            ...ratio('闸门开启', gates, p => p?.isOpen, '开启水闸数 / 方案水闸总数（座），点击穿透至重点水闸列表'),
            drillTarget: { tab: 'plain', objTab: 'gate', filter: 'all' },
          },
          {
            ...ratio('泵站运行', pumps, p => Number.isFinite(p?.units) ? p.units > 0 : null, '有机组运行的泵站数 / 方案泵站总数（座），点击穿透至重点泵站列表'),
            drillTarget: { tab: 'plain', objTab: 'pump', filter: 'all' },
          },
          {
            ...flow('外排总流量', external, 'flow', '外排工程同一时刻流量合计 · ' + external.map(e => e.name).join('、') + '，点击穿透至外江挡潮闸列表'),
            drillTarget: { tab: 'plain', objTab: 'gate', filter: 'tide' },
          },
        ]
      },
      buildLeveeFrameRowsFor(targetBundle) {
        if (!targetBundle || !this.showPlainTabs) return []
        const isObs = Boolean(targetBundle.isObservedBundle)
        const rawIdx = Math.min(this.frameIdx, Math.max(0, (targetBundle.times || []).length - 1))
        const idx = (isObs && targetBundle.obsEndIdx != null) ? Math.min(rawIdx, targetBundle.obsEndIdx) : rawIdx
        const isOverview = this.isOverviewFrame
        const frameShort = (targetBundle.times && targetBundle.times[idx] && targetBundle.times[idx].short) || (this.curFrameTime ? this.curFrameTime.short : '')
        const yyFallback = (targetBundle.riverStations || [])[0]
        return (targetBundle.leveeSegments || []).map((lv) => {
          const st = (targetBundle.riverStations || []).find((s) => s.key === lv.stationKey) || yyFallback
          const curPt = st ? (st.series[idx] || st.series[0]) : null
          const evalLv = isOverview ? lv.maxLevel : (curPt ? curPt.level : lv.maxLevel)
          const meta = M.leveeRiskMeta ? M.leveeRiskMeta(evalLv, lv.warn, lv.ensure, lv.minCrest) : { risk: lv.risk || '低风险', ruleText: lv.riskRule || '', tagColor: lv.riskTagColor || 'arcoblue' }
          const frameLevelText = `${Number(evalLv).toFixed(2)} m`
          const frameBasis = isOverview
            ? `峰现 ${fmtPeakTime(lv.maxTime)}`
            : `${frameShort}`
          return {
            ...lv,
            curLevel: evalLv,
            curFreeboard: S.round(lv.minCrest - evalLv, 2),
            frameColor: meta.color || lv.riskColor,
            frameStatus: meta.risk,
            frameStatusColor: meta.tagColor || 'arcoblue',
            frameRule: meta.ruleText || lv.riskRule,
            frameLevelText,
            frameBasis,
          }
        })
      },
      toggleDualCompareMode() {
        if (!this.canDualCompare) {
          ArcoVue.Message.warning('请先在右侧选择一个对比方案')
          return
        }
        this.dualCompareMode = !this.dualCompareMode
      },
      initLeafletMap() {
        const el = this.$refs.leafletMap
        if (!el || !window.L || this._leafletMap) return
        const map = Vue.markRaw(L.map(el, { zoomControl: false, attributionControl: true, minZoom: 9, maxZoom: 17 }))
        map.setView(MAP_HOME.center, MAP_HOME.zoom)
        map.attributionControl.setPrefix(false)
        L.control.zoom({ position: 'topright' }).addTo(map)
        this._leafletMap = map
        if (typeof map.createPane === 'function' && typeof L.svg === 'function') {
          const rainPane = map.createPane('yuyaoRainPane')
          rainPane.style.zIndex = 390
          rainPane.style.pointerEvents = 'none'
          const rainRenderer = Vue.markRaw(L.svg({ pane: 'yuyaoRainPane' }))
          this._diagRainRenderer = rainRenderer
          if (typeof rainRenderer.on === 'function') {
            rainRenderer.on('update', () => requestAnimationFrame(() => this.syncDiagRainClip()))
          }
          map.on('moveend zoomend', () => requestAnimationFrame(() => this.syncDiagRainClip()))
          this._diagRainLayerGroup = Vue.markRaw(L.layerGroup().addTo(map))
        }
        this._overlayGroup = Vue.markRaw(L.layerGroup().addTo(map))
        this.applyBasemap()
        this.loadCityBoundary()
        this.renderLeafletOverlays()
        setTimeout(() => { if (this._leafletMap) this._leafletMap.invalidateSize() }, 120)
      },
      initCompareLeafletMap() {
        const el = this.$refs.leafletCompareMap
        if (!el || !window.L || this._leafletCompareMap) return
        const map = Vue.markRaw(L.map(el, { zoomControl: false, attributionControl: true, minZoom: 9, maxZoom: 17 }))
        const initCenter = this._leafletMap ? this._leafletMap.getCenter() : MAP_HOME.center
        const initZoom = this._leafletMap ? this._leafletMap.getZoom() : MAP_HOME.zoom
        map.setView(initCenter, initZoom)
        map.attributionControl.setPrefix(false)
        L.control.zoom({ position: 'topright' }).addTo(map)
        this._leafletCompareMap = map
        if (typeof map.createPane === 'function' && typeof L.svg === 'function') {
          const rainPane = map.createPane('yuyaoRainPane')
          rainPane.style.zIndex = 390
          rainPane.style.pointerEvents = 'none'
          const rainRenderer = Vue.markRaw(L.svg({ pane: 'yuyaoRainPane' }))
          this._compareRainRenderer = rainRenderer
          if (typeof rainRenderer.on === 'function') {
            rainRenderer.on('update', () => requestAnimationFrame(() => this.syncDiagRainClip()))
          }
          map.on('moveend zoomend', () => requestAnimationFrame(() => this.syncDiagRainClip()))
          this._compareRainLayerGroup = Vue.markRaw(L.layerGroup().addTo(map))
        }
        this._compareOverlayGroup = Vue.markRaw(L.layerGroup().addTo(map))
        this.applyBasemap()
        if (this._boundaryGeo) this.applyCompareBoundaryGeo(this._boundaryGeo)
        this.bindDualMapSync()
        this.renderLeafletOverlays()
        setTimeout(() => { if (this._leafletCompareMap) this._leafletCompareMap.invalidateSize() }, 120)
      },
      destroyCompareLeafletMap() {
        this.unbindDualMapSync()
        if (this._leafletCompareMap) {
          try { this._leafletCompareMap.remove() } catch (_) { /* ignore */ }
        }
        this._leafletCompareMap = null
        this._compareTileLayer = null
        this._compareOverlayGroup = null
        this._compareRainLayerGroup = null
        this._compareRainRenderer = null
        this._compareCityCasing = null
        this._compareCityLine = null
        this._compareRainClipBoundary = null
      },
      bindDualMapSync() {
        this.unbindDualMapSync()
        const main = this._leafletMap
        const cmp = this._leafletCompareMap
        if (!main || !cmp) return
        const sync = (src, dst) => () => {
          if (this._syncingDualView) return
          this._syncingDualView = true
          try {
            dst.setView(src.getCenter(), src.getZoom(), { animate: false })
          } finally {
            this._syncingDualView = false
          }
        }
        const syncEnd = (src, dst) => () => {
          if (!this._syncingDualView) {
            this._syncingDualView = true
            try {
              dst.setView(src.getCenter(), src.getZoom(), { animate: false })
            } finally {
              this._syncingDualView = false
            }
          }
          requestAnimationFrame(() => this.syncDiagRainClip())
        }
        this._onMainDualMove = sync(main, cmp)
        this._onCmpDualMove = sync(cmp, main)
        this._onMainDualEnd = syncEnd(main, cmp)
        this._onCmpDualEnd = syncEnd(cmp, main)
        main.on('move zoom', this._onMainDualMove)
        main.on('moveend zoomend', this._onMainDualEnd)
        cmp.on('move zoom', this._onCmpDualMove)
        cmp.on('moveend zoomend', this._onCmpDualEnd)
      },
      unbindDualMapSync() {
        if (this._leafletMap) {
          if (this._onMainDualMove) this._leafletMap.off('move zoom', this._onMainDualMove)
          if (this._onMainDualEnd) this._leafletMap.off('moveend zoomend', this._onMainDualEnd)
        }
        if (this._leafletCompareMap) {
          if (this._onCmpDualMove) this._leafletCompareMap.off('move zoom', this._onCmpDualMove)
          if (this._onCmpDualEnd) this._leafletCompareMap.off('moveend zoomend', this._onCmpDualEnd)
        }
        this._onMainDualMove = null
        this._onCmpDualMove = null
        this._onMainDualEnd = null
        this._onCmpDualEnd = null
      },
      applyBasemap() {
        const spec = BASEMAPS[this.basemap] || BASEMAPS.basic
        if (this._leafletMap) {
          if (this._tileLayer) this._leafletMap.removeLayer(this._tileLayer)
          this._tileLayer = Vue.markRaw(L.tileLayer(spec.url, {
            maxZoom: 17, subdomains: spec.subdomains, attribution: spec.attribution,
          })).addTo(this._leafletMap)
          if (this._cityCasing) this._cityCasing.bringToFront()
          if (this._cityLine) this._cityLine.bringToFront()
        }
        if (this._leafletCompareMap) {
          if (this._compareTileLayer) this._leafletCompareMap.removeLayer(this._compareTileLayer)
          this._compareTileLayer = Vue.markRaw(L.tileLayer(spec.url, {
            maxZoom: 17, subdomains: spec.subdomains, attribution: spec.attribution,
          })).addTo(this._leafletCompareMap)
          if (this._compareCityCasing) this._compareCityCasing.bringToFront()
          if (this._compareCityLine) this._compareCityLine.bringToFront()
        }
      },
      setBasemap(kind) { this.basemap = kind; this.applyBasemap() },
      resetMapView() {
        this.diagLegendOpen = false
        this.diagMapPanel = ''
        this.clearDiagMeasure()
        this._syncingDualView = true
        try {
          if (this._leafletMap) this._leafletMap.setView(MAP_HOME.center, MAP_HOME.zoom, { animate: false })
          if (this._leafletCompareMap) this._leafletCompareMap.setView(MAP_HOME.center, MAP_HOME.zoom, { animate: false })
        } finally {
          this._syncingDualView = false
        }
        this.$nextTick(() => {
          this.syncDiagRainClip()
          requestAnimationFrame(() => this.syncDiagRainClip())
        })
      },
      toggleDiagMapPanel(key) {
        if (key === 'layers') {
          this.diagLayersOpen = !this.diagLayersOpen
          if (this.diagLayersOpen && !this.crossModal.visible) {
            this.diagLegendOpen = true
          }
          return
        }
        if (key === 'legend') {
          this.diagLegendOpen = !this.diagLegendOpen
          if (this.diagLegendOpen) {
            this.diagMapPanel = ''
            this.clearDiagMeasure()
          }
          return
        }
        this.diagLegendOpen = false
        this.diagMapPanel = this.diagMapPanel === key ? '' : key
        if (this.diagMapPanel !== 'tools') this.clearDiagMeasure()
      },
      copyDiagSummary(isRef = false) {
        const rep = isRef ? this.refDiagConclusionReport : this.diagConclusionReport
        const text = rep && rep.plainText
        if (!text) return
        const done = () => {
          if (isRef) {
            this.refDiagSummaryCopied = true
            clearTimeout(this._refSummaryCopyTimer)
            this._refSummaryCopyTimer = setTimeout(() => { this.refDiagSummaryCopied = false }, 1800)
          } else {
            this.diagSummaryCopied = true
            clearTimeout(this._summaryCopyTimer)
            this._summaryCopyTimer = setTimeout(() => { this.diagSummaryCopied = false }, 1800)
          }
          ArcoVue.Message.success(isRef ? (this.isObservedRef ? '已复制历史实况简报' : '已复制对比方案简报') : '已复制方案简报')
        }
        if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
          navigator.clipboard.writeText(text).then(done).catch(() => {
            const ta = document.createElement('textarea')
            ta.value = text
            ta.style.position = 'fixed'
            ta.style.opacity = '0'
            document.body.appendChild(ta)
            ta.select()
            try { document.execCommand('copy') } catch (_) { /* ignore */ }
            document.body.removeChild(ta)
            done()
          })
        } else {
          const ta = document.createElement('textarea')
          ta.value = text
          ta.style.position = 'fixed'
          ta.style.opacity = '0'
          document.body.appendChild(ta)
          ta.select()
          try { document.execCommand('copy') } catch (_) { /* ignore */ }
          document.body.removeChild(ta)
          done()
        }
      },
      onDiagLayerToggle(key) {
        if (this.layers && this.layers[key]) {
          this.diagLegendOpen = true
          if (this.diagMapPanel === 'base' || this.diagMapPanel === 'tools') {
            this.diagMapPanel = ''
            this.clearDiagMeasure()
          }
        }
        this.renderLeafletOverlays()
      },
      toggleAllDiagLayers() {
        const next = !this.allDiagLayersSelected
        ;(this.diagLayerItems || []).forEach((item) => {
          if (!this.isDiagLayerDisabled(item.key)) {
            this.layers[item.key] = next
          }
        })
        this.diagLegendOpen = next
        if (next && (this.diagMapPanel === 'base' || this.diagMapPanel === 'tools')) {
          this.diagMapPanel = ''
          this.clearDiagMeasure()
        }
        this.renderLeafletOverlays()
      },
      clearDiagMeasure() {
        this.diagMeasureMode = ''
        this.diagMeasureHint = ''
        this._diagMeasurePoints = []
        if (this._diagMeasureLayer && this._leafletMap) {
          try { this._leafletMap.removeLayer(this._diagMeasureLayer) } catch (_) { /* ignore */ }
          this._diagMeasureLayer = null
        }
        if (this._leafletMap && this._diagMeasureClickHandler) {
          this._leafletMap.off('click', this._diagMeasureClickHandler)
          this._diagMeasureClickHandler = null
        }
      },
      startDiagMeasure(mode) {
        if (!this._leafletMap || !window.L) return
        this.clearDiagMeasure()
        this.diagMeasureMode = mode
        this.diagMeasureHint = mode === 'area' ? '点击地图取样，至少 3 点后双击结束测面' : '点击地图取样，双击结束测距'
        this._diagMeasurePoints = []
        this._diagMeasureLayer = Vue.markRaw(L.layerGroup().addTo(this._leafletMap))
        this._diagMeasureClickHandler = (e) => {
          this._diagMeasurePoints.push([e.latlng.lat, e.latlng.lng])
          this._drawDiagMeasure()
        }
        this._leafletMap.on('click', this._diagMeasureClickHandler)
        this._leafletMap.once('dblclick', (e) => {
          L.DomEvent.stop(e)
          this._finishDiagMeasure()
        })
      },
      _drawDiagMeasure() {
        if (!this._diagMeasureLayer || !window.L) return
        this._diagMeasureLayer.clearLayers()
        const pts = this._diagMeasurePoints
        pts.forEach((p) => {
          L.circleMarker(p, { radius: 4, color: '#165DFF', weight: 2, fillColor: '#fff', fillOpacity: 1 }).addTo(this._diagMeasureLayer)
        })
        if (pts.length < 2) return
        if (this.diagMeasureMode === 'area' && pts.length >= 3) {
          L.polygon(pts, { color: '#165DFF', weight: 2, fillColor: '#165DFF', fillOpacity: 0.12 }).addTo(this._diagMeasureLayer)
        } else {
          L.polyline(pts, { color: '#165DFF', weight: 2.5 }).addTo(this._diagMeasureLayer)
        }
      },
      _finishDiagMeasure() {
        const pts = this._diagMeasurePoints || []
        if (this.diagMeasureMode === 'line' && pts.length >= 2) {
          let m = 0
          for (let i = 1; i < pts.length; i += 1) m += this._leafletMap.distance(pts[i - 1], pts[i])
          this.diagMeasureHint = `测距结果：${m >= 1000 ? (m / 1000).toFixed(2) + ' km' : Math.round(m) + ' m'}`
        } else if (this.diagMeasureMode === 'area' && pts.length >= 3) {
          const ring = pts.concat([pts[0]])
          let area = 0
          for (let i = 0; i < ring.length - 1; i += 1) {
            area += (ring[i][1] * ring[i + 1][0] - ring[i + 1][1] * ring[i][0])
          }
          const sqm = Math.abs(area) * 0.5 * 111320 * 111320 * Math.cos((MAP_HOME.center[0] * Math.PI) / 180)
          this.diagMeasureHint = `测面结果：${sqm >= 1e6 ? (sqm / 1e6).toFixed(2) + ' km²' : Math.round(sqm) + ' m²'}`
        } else {
          this.diagMeasureHint = '取样点不足，请重新测量'
        }
        this.diagMeasureMode = ''
        if (this._leafletMap && this._diagMeasureClickHandler) {
          this._leafletMap.off('click', this._diagMeasureClickHandler)
          this._diagMeasureClickHandler = null
        }
      },
      applyDiagBoundaryGeo(geo) {
        if (!geo || !window.L) return
        this._boundaryGeo = geo
        if (this._leafletMap) {
          const rings = M.extractYuyaoRings ? M.extractYuyaoRings(geo) : []
          if (M.setYuyaoRings) M.setYuyaoRings(rings)
          if (this._cityCasing) try { this._leafletMap.removeLayer(this._cityCasing) } catch (_) { /* ignore */ }
          if (this._cityLine) try { this._leafletMap.removeLayer(this._cityLine) } catch (_) { /* ignore */ }
          this._cityCasing = Vue.markRaw(L.geoJSON(geo, {
            interactive: false,
            style: { color: 'rgba(255,255,255,0.9)', weight: 4.5, opacity: 0.9, fill: false },
          }).addTo(this._leafletMap))
          this._cityLine = Vue.markRaw(L.geoJSON(geo, {
            interactive: false,
            style: { color: '#165DFF', weight: 2.2, opacity: 0.9, fillColor: '#165DFF', fillOpacity: 0.04 },
          }).addTo(this._leafletMap))
          if (this._diagRainRenderer && rings.length) {
            if (this._diagRainClipBoundary) {
              try { this._leafletMap.removeLayer(this._diagRainClipBoundary) } catch (_) { /* ignore */ }
            }
            this._diagRainClipBoundary = Vue.markRaw(L.polygon(rings, {
              pane: 'yuyaoRainPane',
              renderer: this._diagRainRenderer,
              interactive: false,
              stroke: false,
              fill: true,
              fillOpacity: 0,
            }).addTo(this._leafletMap))
          }
        }
        if (this._leafletCompareMap) this.applyCompareBoundaryGeo(geo)
        this.syncDiagRainClip()
      },
      applyCompareBoundaryGeo(geo) {
        if (!geo || !this._leafletCompareMap || !window.L) return
        const rings = M.extractYuyaoRings ? M.extractYuyaoRings(geo) : []
        if (this._compareCityCasing) try { this._leafletCompareMap.removeLayer(this._compareCityCasing) } catch (_) { /* ignore */ }
        if (this._compareCityLine) try { this._leafletCompareMap.removeLayer(this._compareCityLine) } catch (_) { /* ignore */ }
        this._compareCityCasing = Vue.markRaw(L.geoJSON(geo, {
          interactive: false,
          style: { color: 'rgba(255,255,255,0.9)', weight: 4.5, opacity: 0.9, fill: false },
        }).addTo(this._leafletCompareMap))
        this._compareCityLine = Vue.markRaw(L.geoJSON(geo, {
          interactive: false,
          style: { color: '#165DFF', weight: 2.2, opacity: 0.9, fillColor: '#165DFF', fillOpacity: 0.04 },
        }).addTo(this._leafletCompareMap))
        if (this._compareRainRenderer && rings.length) {
          if (this._compareRainClipBoundary) {
            try { this._leafletCompareMap.removeLayer(this._compareRainClipBoundary) } catch (_) { /* ignore */ }
          }
          this._compareRainClipBoundary = Vue.markRaw(L.polygon(rings, {
            pane: 'yuyaoRainPane',
            renderer: this._compareRainRenderer,
            interactive: false,
            stroke: false,
            fill: true,
            fillOpacity: 0,
          }).addTo(this._leafletCompareMap))
        }
        this.syncDiagRainClip()
      },
      syncDiagRainClip() {
        if (M.syncYuyaoRainClip) {
          if (this._diagRainRenderer && this._diagRainClipBoundary) {
            M.syncYuyaoRainClip(this._diagRainRenderer, this._diagRainClipBoundary, 'f2-diag-yuyao-rain-clip')
          }
          if (this._compareRainRenderer && this._compareRainClipBoundary) {
            M.syncYuyaoRainClip(this._compareRainRenderer, this._compareRainClipBoundary, 'f2-cmp-yuyao-rain-clip')
          }
        }
      },
      loadCityBoundary() {
        if (!this._leafletMap || !window.L) return
        if (window.PlainMapBoundaries && window.PlainMapBoundaries.city) {
          this.applyDiagBoundaryGeo(window.PlainMapBoundaries.city)
          return
        }
        if (typeof fetch !== 'function') return
        fetch('./data/yuyao-boundary.json')
          .then((res) => (res.ok ? res.json() : null))
          .then((geo) => {
            if (!geo || !this._leafletMap) return
            this.applyDiagBoundaryGeo(geo)
            this.renderLeafletOverlays()
          })
          .catch(() => {})
      },
      renderLeafletOverlays() {
        if (this._leafletMap && this._overlayGroup && this.bundle) {
          this._renderOverlaysToTarget({
            overlayGroup: this._overlayGroup,
            rainLayerGroup: this._diagRainLayerGroup,
            rainRenderer: this._diagRainRenderer,
            targetBundle: this.bundle,
            targetRun: this.run,
            isRefSide: false,
          })
        }
        if (this.isDualCompareActive && this._leafletCompareMap && this._compareOverlayGroup && this.dualRefBundle) {
          this._renderOverlaysToTarget({
            overlayGroup: this._compareOverlayGroup,
            rainLayerGroup: this._compareRainLayerGroup,
            rainRenderer: this._compareRainRenderer,
            targetBundle: this.dualRefBundle,
            targetRun: this.dualRefRun,
            isRefSide: true,
          })
        }
      },
      _renderOverlaysToTarget({ overlayGroup, rainLayerGroup, rainRenderer, targetBundle, targetRun, isRefSide }) {
        if (!overlayGroup || !targetBundle) return
        overlayGroup.clearLayers()
        const isObsSide = Boolean(targetBundle.isObservedBundle)
        const rawIdx = Math.min(this.frameIdx, Math.max(0, targetBundle.times.length - 1))
        const idx = (isObsSide && targetBundle.obsEndIdx != null) ? Math.min(rawIdx, targetBundle.obsEndIdx) : rawIdx
        const sel = isRefSide ? null : this.mapPopup
        const showPanel = !!this.diagShowInfoPanels
        const markerHtml = M.stationMarkerHtml || (() => '')

        if (this.layers.adminZone && window.PlainMapBoundaries && window.PlainMapBoundaries.towns) {
          L.geoJSON(window.PlainMapBoundaries.towns, {
            style: { color: '#4E5969', weight: 1.3, opacity: 0.78, dashArray: '4,3', fillColor: '#722ED1', fillOpacity: 0.05 },
            interactive: false,
            onEachFeature: (feature, layer) => {
              const nm = feature && feature.properties && feature.properties.name
              if (!nm || !layer.getBounds) return
              const c = layer.getBounds().getCenter()
              L.marker([c.lat, c.lng], {
                interactive: false,
                icon: L.divIcon({ className: 'f2-leaflet-pin-wrap', html: `<span class="f2-admin-map-label">${nm}</span>`, iconSize: [0, 0], iconAnchor: [18, 8] }),
              }).addTo(overlayGroup)
            },
          }).addTo(overlayGroup)
        }

        if (this.layers.riverZone) {
          ;(DIAG_GEO.zones || []).forEach((z) => {
            L.polygon(z.ring, {
              color: '#165DFF', weight: 1.2, opacity: 0.55, fillColor: '#165DFF', fillOpacity: 0.05, interactive: false,
            }).addTo(overlayGroup)
          })
          ;(DIAG_GEO.tributaries || []).forEach((pts) => {
            L.polyline(pts, { color: '#4080FF', weight: 2.2, opacity: 0.65, dashArray: '5,4', interactive: false }).addTo(overlayGroup)
          })
          const yySt = targetBundle.riverStations[0]
          const yyLv = yySt.series[idx].level
          const riverColor = yyLv >= yySt.ensure ? '#F53F3F' : yyLv >= yySt.warn ? '#F7BA1E' : '#165DFF'
          const mainRiver = L.polyline(DIAG_GEO.mainRiverLine || [], { color: riverColor, weight: 4.5, opacity: 0.85 })
          mainRiver.on('click', () => this.openMapPopup('river', 'st-yy', false))
          mainRiver.bindTooltip(`姚江干流 · 余姚站${isObsSide ? '实测帧' : '当前帧'} ${yyLv}m（点击查看过程趋势）`, { sticky: true })
          mainRiver.addTo(overlayGroup)
        }

        if (this.layers.roads) {
          ;(DIAG_GEO.roads || []).forEach((pts) => {
            L.polyline(pts, { color: '#86909C', weight: 2, opacity: 0.85, interactive: false }).addTo(overlayGroup)
          })
        }

        if (rainLayerGroup) rainLayerGroup.clearLayers()
        const rainTarget = rainLayerGroup || overlayGroup
        const rainVecOpts = rainRenderer ? { pane: 'yuyaoRainPane', renderer: rainRenderer } : {}
        if (this.layers.riverZoneArea && Array.isArray(M.RIVER_ZONE_POLYGONS)) {
          M.RIVER_ZONE_POLYGONS.forEach((z) => {
            L.polygon(z.ring, { ...rainVecOpts, color: z.color, weight: 1.6, dashArray: '5,4', fillColor: z.color, fillOpacity: 0.14, interactive: false }).addTo(rainTarget)
            L.marker(z.center, {
              interactive: false,
              icon: L.divIcon({ className: 'f2-leaflet-pin-wrap', html: `<span class="f2-zone-map-label" style="border-color:${z.color};color:${z.color};">${z.name}</span>`, iconSize: [0, 0], iconAnchor: [24, 10] }),
            }).addTo(overlayGroup)
          })
        }
        const rainScale = Number((this.task && this.task.rainScale) || 1) * Number((targetRun && targetRun.rainScaleDelta) || 1)
        const avgCumRain = targetBundle.reservoirs.reduce((s, r) => s + Number((r.series[idx] && r.series[idx].cumRain) || 0), 0) / Math.max(1, targetBundle.reservoirs.length)
        const timeRatio = Math.max(0.20, (avgCumRain > 0 ? avgCumRain : 22) / 110) * rainScale

        if (this.layers.contour && M.buildContourBands) {
          const bands = M.buildContourBands(timeRatio)
          bands.forEach((band) => {
            L.polygon(band.ring, {
              ...rainVecOpts,
              color: band.color,
              weight: 1.4,
              opacity: 0.85,
              fillColor: band.color,
              fillOpacity: 0.28,
              smoothFactor: 2.0,
              interactive: false,
            }).addTo(rainTarget)
            if (band.tag) {
              const tagPt = M.isPointInYuyaoBoundary ? band.ring.find((pt) => M.isPointInYuyaoBoundary(pt[0], pt[1])) : band.ring[0]
              if (tagPt) {
                L.marker(tagPt, {
                  interactive: false,
                  icon: L.divIcon({
                    className: 'f2-leaflet-pin-wrap',
                    html: `<span class="f2-contour-label">${band.tag}</span>`,
                    iconSize: [0, 0],
                    iconAnchor: [0, 0],
                  }),
                }).addTo(overlayGroup)
              }
            }
          })
        }

        if (this.layers.rainGrid && M.cellIntersectsYuyao) {
          const dLat = 0.055
          const dLng = 0.065
          for (let r = 0; r < 13; r += 1) {
            const lat = 29.69 + r * dLat
            for (let c = 0; c < 9; c += 1) {
              const lng = 120.88 + c * dLng
              if (!M.cellIntersectsYuyao(lat, lng, dLat, dLng)) continue
              const val = M.calcFieldRainMm(lat, lng, timeRatio)
              const col = M.rainfallColor(val)
              if (!col) continue
              L.rectangle([[lat - dLat / 2, lng - dLng / 2], [lat + dLat / 2, lng + dLng / 2]], {
                ...rainVecOpts,
                color: 'rgba(255, 255, 255, 0.72)',
                weight: 0.9,
                fillColor: col,
                fillOpacity: 0.34,
                interactive: false,
              }).addTo(rainTarget)
              if (M.isPointInYuyaoBoundary(lat, lng)) {
                L.marker([lat, lng], {
                  interactive: false,
                  icon: L.divIcon({
                    className: 'f2-leaflet-pin-wrap',
                    html: `<span class="f2-rain-grid-label">${val}</span>`,
                    iconSize: [0, 0],
                    iconAnchor: [0, 0],
                  }),
                }).addTo(overlayGroup)
              }
            }
          }
        }
        if ((this.layers.contour || this.layers.rainGrid) && rainRenderer) {
          this.syncDiagRainClip()
        }

        if (this.layers.levee && this.showPlainTabs) {
          const leveeRows = isRefSide ? this.buildLeveeFrameRowsFor(targetBundle) : this.leveeFrameRows
          leveeRows.forEach((lv) => {
            const pts = (DIAG_GEO.leveeLines && DIAG_GEO.leveeLines[lv.key]) || []
            if (!pts.length) return
            const curFree = lv.curFreeboard
            const tip =
              `<div class="f2-levee-tip">` +
              `<strong>${lv.name}（${lv.frameStatus}）</strong>` +
              `<div>代表测站：${lv.stationName}（${lv.frameBasis}）</div>` +
              `<div>长度 ${lv.lengthKm} km · 左右岸顶 ${lv.crestLeft}/${lv.crestRight}m（取低 ${lv.minCrest}m）· ${this.isOverviewFrame ? '最小' : '当前'}超高 ${curFree}m</div>` +
              `</div>`
            const isSel = sel && sel.kind === 'levee' && sel.key === lv.key
            const line = L.polyline(pts, { color: lv.frameColor, weight: isSel ? 6 : 4.5, dashArray: isSel ? null : '8,4', opacity: 0.95 })
            line.on('click', () => this.openMapPopup('levee', lv.key, false))
            line.bindTooltip(tip, { sticky: true, direction: 'top', opacity: 1, className: 'f2-levee-tooltip' })
            line.addTo(overlayGroup)
          })
        }

        if (sel && this.popupMeta && this.popupMeta.mnLinks && this.popupMeta.mnLinks.length) {
          const coordOf = (kind, k) => (
            kind === 'reservoir' ? DIAG_GEO.reservoirs[k]
              : kind === 'gate' ? DIAG_GEO.gates[k]
                : kind === 'pump' ? DIAG_GEO.pumps[k]
                  : kind === 'tide' ? DIAG_GEO.tides[k]
                    : kind === 'levee' ? ((DIAG_GEO.leveeLines[k] || [])[1] || (DIAG_GEO.leveeLines[k] || [])[0])
                      : DIAG_GEO.rivers[k]
          )
          const srcCoord = coordOf(sel.kind, sel.key)
          if (srcCoord) {
            this.popupMeta.mnLinks.forEach((lk) => {
              const dstCoord = coordOf(lk.kind, lk.key)
              if (!dstCoord) return
              L.polyline([srcCoord, dstCoord], {
                color: '#165DFF', weight: 2.2, dashArray: '6,4', opacity: 0.85, interactive: false,
              }).addTo(overlayGroup)
              L.circleMarker(dstCoord, {
                radius: 15, color: '#165DFF', weight: 2, dashArray: '4,3', fillColor: '#165DFF', fillOpacity: 0.08, interactive: false,
              }).addTo(overlayGroup)
            })
          }
        }

        const showOverviewStats = this.isOverviewFrame
        const showAdvice = !showOverviewStats && !isObsSide && !!this.diagShowDispatchAdvice
        const curRelH = Number((this.curFrameTime && this.curFrameTime.relHour) || 0)
        const stageT1 = Number((this.task && this.task.stageT1) || 14)
        const stageT2 = Number((this.task && this.task.stageT2) || 42)
        const curStageKey = curRelH < stageT1 ? 'pre' : (curRelH < stageT2 ? 'during' : 'post')

        if (this.layers.reservoir) {
          targetBundle.reservoirs.forEach((r) => {
            const coord = DIAG_GEO.reservoirs[r.spec.key]
            if (!coord) return
            const curPt = r.series[idx] || r.series[0]
            const evalLv = showOverviewStats ? r.stats.maxLevel : curPt.level
            const st = M.reservoirLevelStatus ? M.reservoirLevelStatus(r.spec, evalLv) : { label: '正常', color: HYDRO_ICON_GREEN }
            const lines = showOverviewStats
              ? [
                `${isObsSide ? '实测最高' : '最高水位'}：${Number(r.stats.maxLevel).toFixed(2)}m`,
                `峰现时间：${fmtPeakTime(r.stats.maxLevelTime)}`,
              ]
              : [`${isObsSide ? '实测' : '当前'}：${Number(curPt.level).toFixed(2)}m · 出库 ${Number(curPt.outflow).toFixed(0)}m³/s`]
            if (showAdvice) {
              const ad = (r.advices || []).find((a) => a.stageKey === curStageKey) || (r.advices || [])[0]
              const edited = !isRefSide && this.adviceEdits && this.adviceEdits[`${r.spec.key}::${curStageKey}`]
              const act = (edited && edited.action) || (ad && ad.action) || (curPt.outflow > 0 ? '控泄调度' : '拦洪蓄水')
              lines.push(`调度建议：${act}（${Number(curPt.outflow).toFixed(0)}m³/s）`)
            }
            const html = markerHtml('reservoir', {
              name: r.spec.name,
              badge: st.label === '正常' ? (showOverviewStats ? '正常' : (curPt.outflow > 0 ? '泄' : '蓄')) : st.label,
              color: st.color,
              lines,
              active: !!(sel && sel.kind === 'reservoir' && sel.key === r.spec.key),
              showPanel,
            })
            const mk = L.marker(coord, { icon: L.divIcon({ className: 'f2-leaflet-pin-wrap', html, iconSize: [0, 0], iconAnchor: [0, 0] }) })
            mk.on('click', () => this.openMapPopup('reservoir', r.spec.key, false))
            mk.addTo(overlayGroup)
          })
        }

        if (this.layers.river && this.showPlainTabs) {
          targetBundle.riverStations.forEach((st) => {
            const coord = DIAG_GEO.rivers[st.key]
            if (!coord) return
            const curLv = st.series[idx].level
            const evalLv = showOverviewStats ? st.maxLevel : curLv
            const lvSt = M.riverLevelStatus ? M.riverLevelStatus(st, evalLv) : { label: '正常', color: HYDRO_ICON_GREEN }
            const lines = showOverviewStats
              ? [
                `${isObsSide ? '实测最高' : '最高水位'}：${Number(st.maxLevel).toFixed(2)}m`,
                `峰现时间：${fmtPeakTime(st.maxTime)}`,
              ]
              : [`${isObsSide ? '实测' : '当前'}：${Number(curLv).toFixed(2)}m（警/保 ${st.warn}/${st.ensure}）`]
            const html = markerHtml('river', {
              name: st.name,
              badge: lvSt.label,
              color: lvSt.color,
              lines,
              active: !!(sel && sel.kind === 'river' && sel.key === st.key),
              showPanel,
            })
            const mk = L.marker(coord, { icon: L.divIcon({ className: 'f2-leaflet-pin-wrap', html, iconSize: [0, 0], iconAnchor: [0, 0] }) })
            mk.on('click', () => this.openMapPopup('river', st.key, false))
            mk.addTo(overlayGroup)
          })
        }

        if (this.layers.gate && this.showPlainTabs) {
          targetBundle.gateResults.forEach((g) => {
            const coord = DIAG_GEO.gates[g.key]
            if (!coord) return
            const curPt = g.series[idx] || g.series[0]
            const isOpen = showOverviewStats ? (Number(g.drainHrs || 0) > 0 && g.enabled !== false) : Boolean(curPt && curPt.isOpen)
            const lines = showOverviewStats
              ? [
                `最高闸上：${Number(g.innerPeak || curPt.inner).toFixed(2)}m`,
                `峰现时间：${fmtPeakTime(g.innerPeakTime)}`,
              ]
              : [`内/外：${Number(curPt.inner).toFixed(2)}/${Number(curPt.outer).toFixed(2)}m · ${Number(curPt.flow).toFixed(0)}m³/s`]
            if (showAdvice) {
              const gateAdv = g.enabled === false
                ? '调度建议：停用关闸'
                : curPt.isOpen
                  ? `调度建议：开闸抢排 ${Number(curPt.flow).toFixed(0)}m³/s`
                  : (g.hasTide && Number(curPt.outer) >= Number(curPt.inner))
                    ? '调度建议：关闸挡潮（外潮顶托）'
                    : '调度建议：关闸控蓄'
              lines.push(gateAdv)
            }
            const html = markerHtml('gate', {
              name: g.name,
              badge: isOpen ? '开' : '关',
              color: isOpen ? HYDRO_ICON_GREEN : HYDRO_ICON_STOP,
              lines,
              active: !!(sel && sel.kind === 'gate' && sel.key === g.key),
              showPanel,
            })
            const mk = L.marker(coord, { icon: L.divIcon({ className: 'f2-leaflet-pin-wrap', html, iconSize: [0, 0], iconAnchor: [0, 0] }) })
            mk.on('click', () => this.openMapPopup('gate', g.key, false))
            mk.addTo(overlayGroup)
          })
        }

        if (this.layers.pump && this.showPlainTabs) {
          targetBundle.pumpResults.forEach((p) => {
            const coord = DIAG_GEO.pumps[p.key]
            if (!coord) return
            const curPt = p.series[idx] || p.series[0]
            const isRun = showOverviewStats ? (Number(p.runHrs || 0) > 0 && p.enabled !== false) : (curPt.units > 0)
            const lines = showOverviewStats
              ? [
                `最高站前：${Number(p.inPeak || curPt.level).toFixed(2)}m`,
                `峰现时间：${fmtPeakTime(p.inPeakTime)}`,
              ]
              : [`站前：${Number(curPt.level).toFixed(2)}m（${curPt.units}/${p.availUnits}台 · ${Number(curPt.flow).toFixed(0)}m³/s）`]
            if (showAdvice) {
              const pumpAdv = p.enabled === false
                ? '调度建议：停用待命'
                : Number(curPt.units || 0) > 0
                  ? `调度建议：开机强排 ${curPt.units}台 · ${Number(curPt.flow).toFixed(0)}m³/s`
                  : '调度建议：停机待命'
              lines.push(pumpAdv)
            }
            const html = markerHtml('pump', {
              name: p.name,
              badge: isRun ? '运行' : '停运',
              color: isRun ? HYDRO_ICON_GREEN : HYDRO_ICON_STOP,
              lines,
              active: !!(sel && sel.kind === 'pump' && sel.key === p.key),
              showPanel,
            })
            const mk = L.marker(coord, { icon: L.divIcon({ className: 'f2-leaflet-pin-wrap', html, iconSize: [0, 0], iconAnchor: [0, 0] }) })
            mk.on('click', () => this.openMapPopup('pump', p.key, false))
            mk.addTo(overlayGroup)
          })
        }

        if (this.layers.tide && this.showPlainTabs) {
          targetBundle.tideStations.forEach((td) => {
            const coord = DIAG_GEO.tides[td.key]
            if (!coord) return
            const curPt = td.series[idx] || td.series[0]
            const hasInner = curPt.innerLevel != null
            const hasWindow = Number(td.drainHrs || 0) > 0 || (Array.isArray(td.windows) && td.windows.some((w) => w.type === 'drain'))
            const isBack = hasInner ? Number(curPt.total) >= Number(curPt.innerLevel) : Number(curPt.total) >= 2.2
            const headDiff = hasInner ? S.round(Number(curPt.innerLevel) - Number(curPt.total), 2) : null
            const lines = showOverviewStats
              ? [
                `${isObsSide ? '实测最高潮位' : '最高潮位'}：${Number(td.maxTide).toFixed(2)}m`,
                `峰现时间：${fmtPeakTime(td.maxTideTime)}`,
              ]
              : [`${isObsSide ? '实测' : '当前'}：${Number(curPt.total).toFixed(2)}m` + (headDiff != null ? `（差 ${headDiff >= 0 ? '+' : ''}${headDiff}m）` : '')]
            const badgeText = showOverviewStats ? (hasWindow ? '可自排' : '顶托') : (isBack ? '顶托' : '可自排')
            const pinColor = showOverviewStats ? (hasWindow ? '#0FC6C2' : '#FF7D00') : (isBack ? '#FF7D00' : '#0FC6C2')
            const html = markerHtml('tide', {
              name: td.name,
              badge: badgeText,
              color: pinColor,
              lines,
              active: !!(sel && sel.kind === 'tide' && sel.key === td.key),
              showPanel,
            })
            const mk = L.marker(coord, { icon: L.divIcon({ className: 'f2-leaflet-pin-wrap', html, iconSize: [0, 0], iconAnchor: [0, 0] }) })
            mk.on('click', () => this.openMapPopup('tide', td.key, false))
            mk.addTo(overlayGroup)
          })
        }
      },
      onPushedPlanChange(val) {
        if (!val) return
        const [tid, rid] = String(val).split('::')
        if (!tid || !rid) return
        const wasEmpty = !this.taskId || !this.runId
        this.onTaskRunCascadeChange(val)
        this.$nextTick(() => {
          if (this.activeTab === 'snapshot') this.activeTab = 'map'
          const validRef = this.refOptions.some((o) => o.value === this.refRunId)
          if (!validRef) this.refRunId = this.showObserved ? OBSERVED_REF_ID : ''
          if (wasEmpty && this.activeTab === 'map') this.initLeafletMap()
          else this.renderLeafletOverlays()
        })
      },
      openConsultDetail() {
        const rec = this.currentPushRecord
        if (!rec || rec.pushType !== 'consultation') return
        let fullMeeting = null
        try {
          const raw = JSON.parse(localStorage.getItem('yy.dispatch.consultations.v1') || 'null')
          const list = raw && Array.isArray(raw.records) ? raw.records : []
          if (rec.consultationId) fullMeeting = list.find((m) => m && m.id === rec.consultationId) || null
          if (!fullMeeting) fullMeeting = list.find((m) => m && m.taskId === rec.taskId && m.runId === rec.runId) || null
        } catch (_) { /* ignore */ }
        this.consultDetailModal = {
          visible: true,
          record: {
            ...rec,
            people: fullMeeting && Array.isArray(fullMeeting.people) ? fullMeeting.people : (rec.expertNames || []).map((n) => ({ name: n, role: '', opinion: '' })),
            topic: (fullMeeting && fullMeeting.topic) || '',
            place: (fullMeeting && fullMeeting.place) || rec.consultationPlace || '',
            time: fullMeeting && fullMeeting.time ? String(fullMeeting.time).replace('T', ' ') : (rec.consultationTime || ''),
            consensus: (fullMeeting && fullMeeting.consensus) || rec.consensus || '',
            title: (fullMeeting && fullMeeting.title) || rec.consultationTitle || '',
          },
        }
      },
      onTaskRunCascadeChange(val) {
        const [tid, rid] = String(val || '').split('::')
        if (!tid || !rid) return
        this.taskId = tid
        this.runId = rid
        if (this.refRunId === rid) this.refRunId = ''
        const t = this.task
        const r = this.run
        const nextScope = S.runScope(t, r)
        if (t && this.refRunId !== OBSERVED_REF_ID && !t.runs.some((x) => x.id === this.refRunId && S.runScope(t, x) === nextScope)) {
          this.refRunId = this.showObserved ? OBSERVED_REF_ID : ''
        }
        if (S.isReservoirOnlyScope(nextScope) && PLAIN_TABS.includes(this.activeTab)) this.activeTab = 'reservoir'
        if (nextScope === 'plain' && this.activeTab === 'reservoir') this.activeTab = 'river'
        if (nextScope !== 'coupled' && this.resSideTab === 'stagger') this.resSideTab = 'table'
        if (nextScope === 'single-reservoir') {
          this.selectedResKey = S.runTargetReservoirKey(t, r) || 'smh'
        } else if (this.bundle && this.bundle.reservoirs && !this.bundle.reservoirs.some((x) => x.spec.key === this.selectedResKey)) {
          this.selectedResKey = this.bundle.reservoirs[0].spec.key
        }
        if (S.isReservoirOnlyScope(nextScope)) this.crossModal.visible = false
        this.playbackExpanded = Boolean(this.runId)
        if (this.playTimer) { clearInterval(this.playTimer); this.playTimer = null }
        this.playing = false
        this.playStep = 0
        history.replaceState(null, '', S.navUrl(DIAG_PAGE_CFG.pageFile, this.taskId, this.runId))
      },
      setPlaySpeed(spd) {
        this.playSpeed = Number(spd || 1)
        if (this.playing) {
          clearInterval(this.playTimer)
          this.playTimer = setInterval(() => {
            if (!this.bundle) return
            this.playStep = this.playStep >= this.playMaxStep ? 1 : this.playStep + 1
          }, Math.round(520 / this.playSpeed))
        }
      },
      togglePlay() {
        if (this.playing) {
          clearInterval(this.playTimer)
          this.playTimer = null
          this.playing = false
        } else {
          this.playing = true
          if (this.playStep === 0 || this.playStep >= this.playMaxStep) this.playStep = 1
          this.playTimer = setInterval(() => {
            if (!this.bundle) return
            this.playStep = this.playStep >= this.playMaxStep ? 1 : this.playStep + 1
          }, Math.round(520 / Number(this.playSpeed || 1)))
        }
      },
      playStepTimeLabel(step) {
        if (!this.bundle || !Array.isArray(this.bundle.times)) return ''
        const idx = Math.min(this.bundle.times.length - 1, Math.max(0, this.t0Idx + Number(step || 0)))
        const t = this.bundle.times[idx]
        return t ? (t.short || t.time || '') : ''
      },
      onSliderChange(val) {
        if (Number(val) === 0 && this.playing) {
          clearInterval(this.playTimer)
          this.playTimer = null
          this.playing = false
        }
      },
      stepFrame(delta) {
        if (!this.bundle) return
        const next = Math.max(0, Math.min(this.playMaxStep, Number(this.playStep || 0) + delta))
        if (next === 0 && this.playing) {
          clearInterval(this.playTimer)
          this.playTimer = null
          this.playing = false
        }
        this.playStep = next
      },
      jumpToObsHorizon() {
        if (!this.observedBundle) return
        const obsH = this.observedBundle.obsHorizon != null ? Number(this.observedBundle.obsHorizon) : 0
        if (this.playTimer) { clearInterval(this.playTimer); this.playTimer = null }
        this.playing = false
        this.playStep = Math.max(0, Math.min(this.playMaxStep, obsH))
      },
      jumpToPeak() {
        if (!this.bundle) return
        const s = this.bundle.riverStations[0].series
        let best = this.t0Idx
        s.forEach((p, i) => { if (p.relHour >= 0 && p.level > s[best].level) best = i })
        this.playStep = Math.max(1, best - this.t0Idx)
        ArcoVue.Message.info(`已定位至余姚站洪峰时刻（${s[best].short} · ${s[best].level}m）`)
      },
      jumpToDrainWindow() {
        if (!this.bundle) return
        const g = this.bundle.gateResults.find((x) => x.hasTide) || this.bundle.gateResults[0]
        const idx = g.series.findIndex((p) => p.relHour >= 2 && p.isOpen)
        this.playStep = idx >= this.t0Idx ? (idx - this.t0Idx) : 6
        ArcoVue.Message.info(`已定位至${g.name}有效候潮自排窗口（${this.bundle.times[this.frameIdx].short}）`)
      },
      selectDiagRightTab(tab) {
        this.diagRightTab = tab
        this.diagRightOpen = true
      },
      toggleDiagRightPanel() {
        const next = !this.diagRightOpen
        this.diagRightOpen = next
        if (this.isDualCompareActive) {
          this.refDiagRightOpen = next
        }
      },
      selectRefDiagRightTab(tab) {
        this.refDiagRightTab = tab
        this.refDiagRightOpen = true
      },
      toggleRefDiagRightPanel() {
        const next = !this.refDiagRightOpen
        this.refDiagRightOpen = next
        if (this.isDualCompareActive) {
          this.diagRightOpen = next
        }
      },
      goPage(href) {
        if (href) location.href = href
      },
      openCrossModal() {
        this.crossModal.visible = !this.crossModal.visible
      },
      onProfileElementClick(datum) {
        if (!datum || !this.profileRows || !this.profileRows.length) return
        const hit = this.profileRows.find((r) => r.label === datum.label)
        const targetKey = hit && (hit.queryKey || hit.stationKey)
        if (targetKey) this.openMapPopup('river', targetKey, false)
      },
      onProfilePlotClick(pos) {
        if (!pos || !this.profileRows || !this.profileRows.length) return
        if (pos.offsetY != null && pos.offsetY < 24) return
        const padL = 42
        const padR = 16
        const innerW = Math.max(1, Number(pos.width || 620) - padL - padR)
        const ratio = Math.max(0, Math.min(1, (Number(pos.offsetX || 0) - padL) / innerW))
        const n = this.profileRows.length
        const idx = n <= 1 ? 0 : Math.min(n - 1, Math.max(0, Math.round(ratio * (n - 1))))
        const hit = this.profileRows[idx]
        const targetKey = hit && (hit.queryKey || hit.stationKey)
        if (targetKey) this.openMapPopup('river', targetKey, false)
      },
      openMapPopup(kind, key, panMap) {
        const changed = !this.mapPopup || this.mapPopup.kind !== kind || this.mapPopup.key !== key
        this.mapPopup = { kind, key }
        if (changed) this.popupTab = 'process'
        if (panMap !== false && this._leafletMap) {
          const coord = kind === 'reservoir' ? DIAG_GEO.reservoirs[key]
            : kind === 'gate' ? DIAG_GEO.gates[key]
              : kind === 'pump' ? DIAG_GEO.pumps[key]
                : kind === 'tide' ? DIAG_GEO.tides[key]
                  : kind === 'levee' ? ((DIAG_GEO.leveeLines[key] || [])[1] || (DIAG_GEO.leveeLines[key] || [])[0])
                    : DIAG_GEO.rivers[key]
          if (coord) this._leafletMap.setView(coord, Math.max(this._leafletMap.getZoom(), 12), { animate: true })
        }
        this.renderLeafletOverlays()
      },
      closeMapPopup() {
        this.mapPopup = null
        this.renderLeafletOverlays()
      },
      exportPopupCsv() {
        const pm = this.popupMeta
        if (!pm || !pm.tableCols || !pm.tableRows) return
        const headers = pm.tableCols.map((c) => c.title)
        const rows = [headers].concat(pm.tableRows.map((r) => pm.tableCols.map((c) => (r[c.dataIndex] != null ? r[c.dataIndex] : ''))))
        this.downloadCsv(`${pm.title}-过程明细.csv`, rows)
        ArcoVue.Message.success(`已导出「${pm.title}」过程数据 CSV`)
      },
      jumpFromPopup() {
        if (!this.popupMeta) return
        if (this.popupMeta.jumpTab === 'plain') {
          this.drillToPlain(this.popupMeta.jumpObj || 'river', 'all', this.mapPopup ? this.mapPopup.key : '')
        } else {
          this.activeTab = this.popupMeta.jumpTab
          if (this.popupMeta.jumpTab === 'reservoir' && this.mapPopup) this.selectedResKey = this.mapPopup.key
        }
        this.closeMapPopup()
      },
      drillToReservoir(resKey, subView = 'both', sideTab = 'table') {
        if (!this.showReservoirTabs) return
        this.activeTab = 'reservoir'
        this.resSubView = subView
        this.resSideTab = sideTab
        if (resKey && this.bundle && (this.bundle.reservoirs || []).some((r) => r.spec.key === resKey)) {
          this.selectedResKey = resKey
        }
        this.resTablePage = 1
      },
      drillReservoirByRisk(kind) {
        if (!this.showReservoirTabs || !this.bundle) return
        const resList = this.bundle.reservoirs || []
        const hit = kind === 'design'
          ? resList.find((r) => r.stats && r.stats.riskStatus === '超设计')
          : kind === 'flood'
            ? resList.find((r) => r.stats && r.stats.riskStatus !== '正常')
            : resList[0]
        this.drillToReservoir(hit ? hit.spec.key : '', 'stats', 'table')
      },
      drillToPlain(objTab, statusFilter = 'all', targetKey = '') {
        if (!this.showPlainTabs) return
        const targetTab = PLAIN_TABS.includes(objTab) ? objTab : 'river'
        this._drillingPlain = true
        this.plainObjTab = targetTab
        this.activeTab = targetTab
        this.plainSearch = ''
        this.plainStatusFilter = statusFilter
        this.plainFlowFilter = 'all'
        this.plainPage = 1
        this.$nextTick(() => {
          this._drillingPlain = false
          const rows = this.filteredPlainRows || []
          if (targetKey) {
            this.selectedPlainKey = targetKey
            const idx = rows.findIndex((r) => r.key === targetKey)
            if (idx >= 0) this.plainPage = Math.floor(idx / this.plainPageSize) + 1
          } else if (rows.length) {
            this.selectedPlainKey = rows[0].key
          }
        })
      },
      drillDispatchMetric(item) {
        const dt = item && item.drillTarget
        if (!dt) return
        if (dt.tab === 'plain') this.drillToPlain(dt.objTab, dt.filter || 'all', '')
        else if (dt.tab === 'reservoir') this.drillToReservoir('', dt.resSubView || 'both', dt.resSideTab || 'table')
      },
      onWaterLevelCatChange(cat) {
        this.waterLevelCat = cat
        this.plainStatusFilter = 'all'
        this.plainPage = 1
        this.selectedPlainKey = cat === 'reservoir'
          ? ((this.bundle && this.bundle.reservoirs[0] && this.bundle.reservoirs[0].spec.key) || 'smh')
          : 'st-yy'
      },
      switchStep1Cat(cat) {
        this.step1Cat = cat
        this.step1TablePage = 1
        const rows = this.step1AllGroups[cat] || []
        this.step1SelectedKey = rows[0] ? rows[0].key : ''
      },
      drillToStep1(cat) {
        this.activeTab = 'step1'
        if (cat) this.switchStep1Cat(cat)
      },
      selectStep1Row(rec) {
        if (rec && rec.key) this.step1SelectedKey = rec.key
      },
      onPlainTabChange(k) {
        this.plainSearch = ''
        this.plainStatusFilter = 'all'
        this.plainFlowFilter = 'all'
        this.plainPage = 1
        this.selectedPlainKey = k === 'river'
          ? (this.waterLevelCat === 'reservoir'
            ? ((this.bundle && this.bundle.reservoirs[0] && this.bundle.reservoirs[0].spec.key) || 'smh')
            : 'st-yy')
          : k === 'gate' ? ((this.bundle && this.bundle.gateResults[0] && this.bundle.gateResults[0].key) || 'g-yj')
          : k === 'pump' ? ((this.bundle && this.bundle.pumpResults[0] && this.bundle.pumpResults[0].key) || 'p-lah')
          : k === 'tide' ? ((this.bundle && this.bundle.tideStations[0] && this.bundle.tideStations[0].key) || 'td-tjl')
          : 'lv-1'
      },
      openSnapshotOutflowModal(row) {
        if (!row) return
        const pal = window.Forecast2ChartPalette ? window.Forecast2ChartPalette() : { primary: '#165DFF' }
        const scale = Number(row.scaleFactor != null ? row.scaleFactor : 1)
        const data = (row.points || []).map((pt, idx) => ({
          idx: idx + 1,
          time: String(pt.time || ''),
          short: String(pt.time || '').slice(5, 16) || `第${idx + 1}点`,
          flow: S.round(Number(pt.flow || 0) * scale, 2),
        }))
        this.snapshotCurveModal = {
          title: `${row.projectName} · 出库流量边界过程（只读）`,
          sub: `${row.schemeName || '出库过程方案'} ｜ 固定时段：${row.timeRange} ｜ 步长 ${row.stepHours || 1}h ｜ 缩放比例 ${scale.toFixed(2)} ｜ 峰值 ${row.peakFlow} m³/s · 总下泄 ${row.totalVolumeWan != null ? row.totalVolumeWan : '—'} 万m³`,
          kind: 'outflow',
          chartSpec: {
            type: 'view',
            scale: { y: { domainMin: 0, nice: true } },
            axis: { x: { title: '过程时刻' }, y: { title: '出库流量(m³/s)' } },
            children: [
              { type: 'area', data, encode: { x: 'short', y: 'flow' }, style: { fill: pal.primary, fillOpacity: 0.2 }, tooltip: false },
              {
                type: 'line', data, encode: { x: 'short', y: 'flow' }, style: { stroke: pal.primary, lineWidth: 2.2 },
                tooltip: { title: 'time', items: [{ channel: 'y', name: '下泄流量', valueFormatter: (v) => `${v} m³/s` }] },
              },
            ],
          },
          rows: data,
        }
      },
      openSnapshotTideModal(td) {
        if (!td) return
        const pal = window.Forecast2ChartPalette ? window.Forecast2ChartPalette() : { primary: '#165DFF', secondary: '#0FC6C2' }
        const leadMax = Number((this.task && this.task.leadHours) || 72)
        const s = (td.series || []).filter((p) => p.relHour >= 0 && p.relHour <= leadMax)
        const timeMap = {}
        s.forEach((p) => { timeMap[p.relHour] = p.short })
        const data = []
        s.forEach((p) => {
          data.push({ relHour: p.relHour, time: p.short, value: p.total, series: '合成潮位(含修正)' })
          data.push({ relHour: p.relHour, time: p.short, value: p.astro, series: '天文潮基线' })
        })
        this.snapshotCurveModal = {
          title: `${td.name} · 边界潮位过程（只读）`,
          sub: `数据来源：${td.dataSource || td.source} ｜ 天文潮峰 ${td.astroPeak}m ｜ 风暴增水 ${td.surgePeak >= 0 ? '+' : ''}${td.surgePeak}m ｜ 合成峰值 ${td.maxTide}m`,
          kind: 'tide',
          chartSpec: {
            type: 'view',
            scale: { x: { domainMin: 0, domainMax: leadMax }, y: { nice: true }, color: { domain: ['合成潮位(含修正)', '天文潮基线'], range: [pal.primary, pal.secondary] } },
            axis: { x: { title: false, labelFormatter: (v) => (timeMap[Number(v)] ? timeMap[Number(v)] : '') }, y: { title: '潮位(m)' } },
            legend: { color: { position: 'top' } },
            interaction: { tooltip: { shared: true } },
            children: [
              {
                type: 'line', data, encode: { x: 'relHour', y: 'value', color: 'series' }, style: { lineWidth: 2, lineDash: [6, 4] },
                tooltip: { title: (d) => `${d.time}`, items: [{ channel: 'y', valueFormatter: (v) => `${v} m` }] },
              },
            ],
          },
          rows: s.map((p) => ({ time: p.time, astro: p.astro, surge: p.surge, total: p.total })),
        }
      },
      snapshotDiffRowClass(record) {
        return record && record.isDiff ? 'f2-snapshot-diff-row' : ''
      },
      plainRowClass(record) {
        return record && record.key === this.selectedPlainKey ? 'f2-table-active-row' : ''
      },
      openAdviceEditor(ad) {
        if (!this.activeRes) return
        this.adviceModal = {
          visible: true,
          resKey: this.activeRes.spec.key,
          stageKey: ad.stageKey,
          stageLabel: ad.stageLabel,
          action: ad.action,
          target: ad.target,
          condition: ad.condition,
          stop: ad.stop,
          basis: ad.basis,
        }
      },
      saveAdviceEditor() {
        const m = this.adviceModal
        if (!m.action || !m.target.trim()) {
          ArcoVue.Message.warning('请完善调度建议与控制目标')
          return
        }
        this.adviceEdits[`${m.resKey}::${m.stageKey}`] = {
          action: m.action,
          target: m.target.trim(),
          condition: m.condition.trim(),
          stop: m.stop.trim(),
          basis: m.basis.trim(),
        }
        this.adviceModal.visible = false
        ArcoVue.Message.success(`已保存「${m.stageLabel}」人工研判建议`)
      },
      openCheckModal(res, stage) {
        this.checkModal = {
          name: stage ? `${res.spec.name} · ${stage.stageLabel}` : res.spec.name,
          rows: (stage && stage.checkRows) ? stage.checkRows : res.checks,
        }
      },
      openPlanModal(res, stage) {
        const sp = res.spec || {}
        const detail = stage.planDetail || []
        const findVal = (kw, fallback) => {
          const hit = detail.find((it) => it && String(it.label || '').includes(kw))
          return hit ? hit.value : fallback
        }
        const taskPlan = res.plan
        const modeVal = (taskPlan && taskPlan.modeLabel) || findVal('调度模式', stage.planText || '流量控制')
        const paramSummary = (taskPlan && taskPlan.summary) || findVal('入参控制', stage.planText || '按本方案配置规则执行')

        // 三、参照控运计划：实时从工程档案同步，并优先取最近年份的控运要求
        const EA = window.EngineeringArchive
        const archiveKey = sp.archiveId || sp.key || sp.name
        const latestInfo = (EA && typeof EA.latestWaterPlansOf === 'function')
          ? EA.latestWaterPlansOf(archiveKey)
          : null
        const matchedPlan = (EA && typeof EA.resolveWaterPlan === 'function')
          ? EA.resolveWaterPlan(archiveKey, (this.task && this.task.t0) || '2026-08-10 18:00')
          : null
        const planYear = (matchedPlan && matchedPlan.year) || (latestInfo && latestInfo.year) || 2026
        const latestPlans = (latestInfo && Array.isArray(latestInfo.plans)) ? latestInfo.plans : []
        const periodSummaryText = latestPlans.length
          ? latestPlans
            .map((p) => `${String(p.condition || '').replace(/（.*?）/, '')} ${p.level != null ? Number(p.level).toFixed(2) + 'm' : '—'}`)
            .join(' ｜ ')
          : `当前汛限 ${sp.floodLimit} m`
        const matchedText = matchedPlan
          ? `${matchedPlan.year} 年 · ${matchedPlan.condition}（${matchedPlan.start} ~ ${matchedPlan.end}），控制水位 ${matchedPlan.controlLevel != null ? Number(matchedPlan.controlLevel).toFixed(2) : sp.floodLimit} m（升限 ${matchedPlan.upLimit || '+0.10'} / 降限 ${matchedPlan.downLimit || '-0.10'}）`
          : `${planYear} 年 · 当前汛限控制水位 ${sp.floodLimit} m`
        const sourceText = (matchedPlan && matchedPlan.source) || '调度规程'

        this.planModal = {
          title: `${sp.name} · ${stage.stageLabel} · 调度建议与控运依据`,
          isEdited: Boolean(stage.isEdited),
          range: stage.range,
          action: stage.action,
          adviceRows: [
            { label: '调度建议', value: stage.action || '—' },
            { label: '建议时段', value: stage.range || '—' },
            { label: '控制目标', value: stage.target || '—' },
            { label: '启动条件', value: stage.condition || '—' },
            { label: '退出条件', value: stage.stop || '—' },
            { label: '模型 / 研判依据', value: stage.basis || '—' },
          ],
          inputRows: [
            { label: '起调水位', value: `${sp.startLevel != null ? Number(sp.startLevel).toFixed(2) : '—'} m` },
            { label: '本次调度模式', value: modeVal },
            { label: '本次入参控制摘要', value: paramSummary },
            { label: '前期预泄 / 安全泄量上限', value: `${this.run && this.run.preReleaseFlow != null ? this.run.preReleaseFlow : '—'} m³/s（下游安全泄量 ${sp.safeDischarge || '—'} m³/s）` },
          ],
          controlRows: [
            { label: '控运计划年份 / 来源', value: `${planYear} 年度（同步自工程档案 · ${sourceText} · 优先取最近年份）` },
            { label: '起报适用控运时期', value: matchedText },
            { label: `${planYear} 年各时期控制水位`, value: periodSummaryText },
            { label: '防洪高 / 设计 / 校核水位', value: `${sp.floodHigh} m / ${sp.designLevel} m / ${sp.checkLevel} m` },
            { label: '最大泄流能力 / 变幅限值', value: `${sp.maxDischarge} m³/s ｜ 水位小时变幅 ≤ ${sp.rateLimit} m/h` },
          ],
        }
      },
      openSafetyModal(res, stage) {
        this.safetyModal = {
          title: `${res.spec.name} · ${stage.stageLabel} · 防洪安全约束统计`,
          range: stage.range,
          rows: stage.safetyRows || [],
        }
      },
      downloadCsv(filename, rows) {
        const blob = new Blob(['\uFEFF' + rows.map((r) => r.join(',')).join('\r\n')], { type: 'text/csv;charset=utf-8' })
        const url = URL.createObjectURL(blob)
        const a = document.createElement('a')
        a.href = url
        a.download = filename
        a.click()
        setTimeout(() => URL.revokeObjectURL(url), 1000)
      },
      exportResProcessCsv() {
        if (!this.activeRes) return
        const rows = [['时间', '时段面雨量(mm)', '累计面雨量(mm)', '库水位(m)', '入库流量(m³/s)', '出库流量(m³/s)']]
        this.activeRes.series.filter((p) => p.relHour >= 0).forEach((p) => {
          rows.push([p.time, p.rain ?? '', p.cumRain ?? '', p.level, p.inflow, p.outflow])
        })
        this.downloadCsv(`${this.activeRes.spec.name}-降雨水位出入库表.csv`, rows)
        ArcoVue.Message.success('已导出降雨-水位-出入库过程表 CSV')
      },
      sixDimDoc(key) {
        return SIX_DIM_METRIC_MAP[key] || { name: '', shortSource: '', fullSource: '', formula: '', jointRule: '' }
      },
      exportReservoirCsv() {
        if (!this.stageMatrix) return
        const m = this.stageMatrix
        const rows = [['六维统计指标（' + m.stageLabel + '）', ...m.cols.map((r) => r.spec.name), '四库联合合计']]
        const add = (label, fn, jointVal) => rows.push([label, ...m.cols.map(fn), jointVal])
        add('水库风险状态', (r) => r.stats.riskStatus, m.joint.riskStatus)
        add('超汛限幅度/历时', (r) => r.stats.overFloodLimit, m.joint.overFloodLimit)
        add('最高库水位(m)', (r) => r.stats.maxLevel, '—')
        add('入库洪峰(m³/s)', (r) => r.stats.inflowPeak, m.joint.inflowPeak)
        add('最大出库(m³/s)', (r) => r.stats.outflowPeak, m.joint.outflowPeak)
        add('来水量(万m³)', (r) => r.stats.inflowVolume, m.joint.inflowVolume)
        add('累计出库(万m³)', (r) => r.stats.outflowVolume, m.joint.outflowVolume)
        add('削峰率(%)', (r) => r.stats.peakReduction, m.joint.peakReduction)
        add('库区面雨量(mm)', (r) => r.stats.areaRain, m.joint.areaRain + '(面积加权)')
        add('期末保供天数(d)', (r) => r.stats.supplyDays, m.joint.supplyDays)
        this.downloadCsv(`${this.run.name}-水库六维统计-${this.resStageFilter}.csv`, rows)
        ArcoVue.Message.success('已导出水库六维统计分析表（含联合合计）')
      },
      exportPlainCsv() {
        if (!this.bundle) return
        const tab = this.plainObjTab
        let rows = []
        if (tab === 'river') {
          rows = [['河道站点', '最高水位(m)', '峰现时刻', '警戒水位(m)', '保证水位(m)', '超警历时(h)', '最小超高(m)', '状态']]
          this.bundle.riverStations.forEach((s) => rows.push([s.name, s.maxLevel, s.maxTime, s.warn, s.ensure, s.overWarnHrs, s.freeboard, s.status]))
        } else if (tab === 'gate') {
          rows = [['水闸名称', '控制模式', '开启开度(m)', '开闸水位差(m)', '可用/总孔', '内河峰(m)', '外江峰(m)', '峰值流量(m³/s)', '有效自排(h)', '挡潮拦截(次)', '累计排量(万m³)', '调度建议']]
          this.plainEnrichedRows.forEach((g) => rows.push([g.name, g.controlModeLabel, g.opening, g.openDiff, `${g.availHoles}/${g.totalHoles}`, g.innerPeak, g.outerPeak, g.maxFlow, g.drainHrs, g.blockCount, g.totalVol, g.dispatchAdvice]))
        } else if (tab === 'pump') {
          rows = [['泵站名称', '用途', '控制模式', '开机/停机水位(m)', '峰值/可用台', '单台流量(m³/s)', '峰值流量(m³/s)', '运行时长(h)', '累计流量(万m³)', '调度建议']]
          this.plainEnrichedRows.forEach((p) => rows.push([p.name, p.purpose, p.controlMode, `${p.effStart}/${p.stopLevel}`, `${p.peakUnits}/${p.availUnits}`, p.unitFlow, p.maxFlow, p.runHrs, p.totalVol, p.dispatchAdvice]))
        } else if (tab === 'tide') {
          rows = [['潮汐站', '天文潮峰(m)', '风暴增水(m)', '合成高潮(m)', '顶托时长(h)']]
          this.bundle.tideStations.forEach((td) => rows.push([td.name, td.astroPeak, td.surgePeak, td.maxTide, td.backwaterHrs]))
        } else {
          rows = [['堤防风险段', '长度(km)', '左岸顶(m)', '右岸顶(m)', '最高水位(m)', '最小超高(m)', '风险等级', '判定时刻', '判定水位(m)']]
          this.filteredPlainRows.forEach(lv => rows.push([lv.name, lv.lengthKm, lv.crestLeft, lv.crestRight, lv.maxLevel, lv.freeboard, lv.frameStatus, this.isOverviewFrame ? lv.maxTime : this.curFrameTime.short, lv.curLevel]))
        }
        this.downloadCsv(`${this.run.name}-平原${tab}列表.csv`, rows)
        ArcoVue.Message.success('已导出当前分类明细列表 CSV')
      },
      exportAccuracyCsv() {
        const rows = [['站点/工程', '类别', '单位', '实测峰值', '预报峰值', '洪峰误差', '相对误差(%)', '洪量误差(%)', 'RMSE', '峰现时差(h)', 'NSE', '评定等级', '误差原因']]
        this.filteredAccuracyRows.forEach((r) => {
          rows.push([
            r.name,
            r.category,
            r.unit || 'm',
            r.hasObserved && r.obsMax != null ? r.obsMax : '无实测',
            r.fcMax != null ? r.fcMax : '—',
            r.hasObserved && r.peakErr != null ? r.peakErr : '—',
            r.relErrPct != null ? r.relErrPct : '—',
            r.volRelErrPct != null ? r.volRelErrPct : '—',
            r.rmse != null ? r.rmse : '—',
            r.hasObserved && r.timeErr != null ? r.timeErr : '—',
            r.hasObserved && r.nse != null ? r.nse : '—',
            r.effectiveGrade || r.grade,
            r.cause || '未标注',
          ])
        })
        this.downloadCsv(`${this.run.name}-精度评定明细.csv`, rows)
        ArcoVue.Message.success('已导出精度评定明细 CSV')
      },
      openAccuracyCompareModal(record) {
        if (!record) return
        const pal = window.Forecast2ChartPalette ? window.Forecast2ChartPalette() : { primary: '#165DFF' }
        const obsH = Number((this.confirmedAccuracyEval && this.confirmedAccuracyEval.leadHours) || (this.task && this.task.leadHours) || 72)
        const arr = (record.series || []).filter((p) => p.relHour >= 0 && p.relHour <= obsH)
        const timeMap = {}
        arr.forEach((p) => { timeMap[p.relHour] = p.short })
        const unit = record.unit || 'm'
        const hm = buildHydroLineMarks({
          arr,
          obsHorizon: obsH,
          showObserved: record.hasObserved,
          obsField: record.obsKey || 'observed',
          valField: record.fcKey || 'level',
          obsName: '实测过程(实线)',
          fcName: '预报过程(虚线)',
          obsColor: '#1D2129',
          fcColor: pal.primary,
          unit,
        })
        const minV = hm.allVals.length ? Math.floor((Math.min(...hm.allVals) - (unit === 'm' ? 0.15 : 5)) * 10) / 10 : 0
        const chartSpec = {
          type: 'view',
          scale: { x: { domainMin: 0, domainMax: obsH }, y: { domainMin: Math.max(0, minV), nice: true }, color: { domain: hm.domain, range: hm.range } },
          axis: { x: { title: false, labelFormatter: (v) => (timeMap[Number(v)] ? timeMap[Number(v)] : '') }, y: { title: unit === 'm' ? '水位(m)' : '流量(m³/s)' } },
          legend: { color: { position: 'top' } },
          interaction: { tooltip: { shared: true } },
          children: hm.children,
        }
        this.accuracyCurveModal = {
          title: `${record.name} · 预报与实测过程对比`,
          record,
          obsH,
          chartSpec,
        }
      },
      exportSnapshotJson() {
        const blob = new Blob([JSON.stringify({ task: this.task, run: this.run, summary: this.bundle.summary }, null, 2)], { type: 'application/json' })
        const url = URL.createObjectURL(blob)
        const a = document.createElement('a')
        a.href = url
        a.download = `${this.task.name}-入参快照.json`
        a.click()
        setTimeout(() => URL.revokeObjectURL(url), 1000)
        ArcoVue.Message.success('已导出本方案入参快照 JSON')
      },
      fmtPeakTime,
      openReverseDrawer() {
        if (!this.task || !this.run || !this.bundle) return
        const targets = []
        if (this.isResOnlyScope) {
          const scaleTags = ['大Ⅱ型', '中型', '中型', '中型']
          ;(this.bundle.reservoirs || []).forEach((r, idx) => {
            const cur = Number(r.stats.maxLevel)
            const fl = Number(r.spec.floodLimit)
            const fh = Number(r.spec.floodHigh)
            targets.push({
              key: r.spec.key,
              enabled: idx === 0,
              name: r.spec.name,
              typeLabel: scaleTags[idx] || '骨干水库',
              currentMax: cur,
              refText: `汛限 ${fl}m / 防洪高 ${fh}m`,
              targetMax: S.round(Math.min(fh - 0.15, Math.max(fl + 0.10, cur - 0.35)), 2),
              min: Number(r.spec.deadLevel),
              max: Number(r.spec.designLevel),
              step: 0.10,
            })
          })
        } else {
          // 联合调度与平原河网调度：支持控制余姚站、丈亭站最高水位进行反算
          const rivers = this.bundle.riverStations || []
          const yy = rivers.find((s) => s.key === 'st-yy') || rivers[0]
          const zt = rivers.find((s) => s.key === 'st-zt') || rivers[1]
          const yyPeak = yy ? Number(yy.maxLevel) : Number(this.bundle.summary.yuyaoPeak || 2.84)
          const yyWarn = yy ? Number(yy.warn) : 2.10
          const yyEnsure = yy ? Number(yy.ensure) : 2.60
          targets.push({
            key: 'yuyao',
            enabled: true,
            name: '余姚站',
            typeLabel: '姚江干流核心控制站',
            currentMax: yyPeak,
            refText: `警戒 ${yyWarn.toFixed(2)}m / 保证 ${yyEnsure.toFixed(2)}m`,
            targetMax: S.round(Math.min(yyEnsure - 0.05, Math.max(yyWarn, yyPeak - 0.25)), 2),
            min: 1.50,
            max: 3.50,
            step: 0.05,
          })
          const ztPeak = zt ? Number(zt.maxLevel) : S.round(yyPeak - 0.14, 2)
          const ztWarn = zt ? Number(zt.warn) : 2.00
          const ztEnsure = zt ? Number(zt.ensure) : 2.50
          targets.push({
            key: 'zhangting',
            enabled: false,
            name: '丈亭站',
            typeLabel: '姚江下游控制站',
            currentMax: ztPeak,
            refText: `警戒 ${ztWarn.toFixed(2)}m / 保证 ${ztEnsure.toFixed(2)}m`,
            targetMax: S.round(Math.min(ztEnsure - 0.05, Math.max(ztWarn, ztPeak - 0.20)), 2),
            min: 1.40,
            max: 3.50,
            step: 0.05,
          })
        }
        this.reverseDrawer = {
          visible: true,
          strategy: 'balanced',
          targets,
        }
      },
      submitReverseOpt() {
        if (!this.task || !this.run) return
        const activeTargets = (this.reverseDrawer.targets || []).filter((t) => t.enabled)
        if (!activeTargets.length) {
          ArcoVue.Message.warning('请至少勾选 1 个目标控制对象后再启动反算')
          return
        }
        const base = this.run
        base.pinned = true
        base.inPool = true
        const optId = 'OPT-' + Date.now().toString().slice(-4)
        const targetText = activeTargets.map((t) => `${t.name.replace(/水库$|站$/, '')}≤${Number(t.targetMax).toFixed(2)}m`).join('·')
        const optRun = {
          id: optId,
          name: S.nextRunName(this.task, S.runScope(this.task, base), base.targetReservoirKey),
          scope: S.runScope(this.task, base),
          targetReservoirKey: base.targetReservoirKey || '',
          track: 'expert',
          calcKind: 'reverse-opt',
          status: 'success',
          queue: 'P0',
          elapsedSec: activeTargets.length > 1 ? 145 : 48,
          isStale: false,
          pinned: true,
          inPool: true,
          reviewed: false,
          recommended: false,
          sourceRunId: base.id,
          completedAt: new Date().toISOString(),
          preReleaseFlow: 94,
          pumpEarlyOffset: 0.25,
          cityRainSnapshot: base.cityRainSnapshot ? S.clone(base.cityRainSnapshot) : undefined,
          rainScaleDelta: Number(base.rainScaleDelta ?? 1.0),
          rainShiftDelta: Number(base.rainShiftDelta ?? 0),
          surgeDelta: Number(base.surgeDelta ?? 0),
          linkedOrderId: '',
          degraded: false,
          failReason: '',
          reverseTargets: activeTargets.map((t) => ({ key: t.key, name: t.name, targetMax: t.targetMax })),
          ruleChanges: [
            {
              target: '目标反算求解',
              broughtIn: base.name,
              edited: activeTargets.map((t) => `${t.name.replace(/水库$/, '')}≤${Number(t.targetMax).toFixed(2)}m`).join('、'),
              confirmed: '已求出理论最优过程（存在工程偏离项，待正算圆整）',
            },
          ],
        }
        this.task.runs = [...this.task.runs, optRun]
        this.taskId = this.task.id
        this.runId = optId
        this.refRunId = base.id
        this.playStep = 0
        this.cascadeRenderKey += 1
        S.saveState(this.state)
        this.reverseDrawer.visible = false
        history.replaceState(null, '', S.navUrl(DIAG_PAGE_CFG.pageFile, this.task.id, optId))
        this.$nextTick(() => {
          this.cascadeRenderKey += 1
          if (this.activeTab === 'map') this.renderLeafletOverlays()
        })
        ArcoVue.Message.success('目标反算计算完成，已自动定位至当前反算方案！可点击「正算圆整」查看偏离并生成可执行方案')
      },
      resRoundCheck(item) {
        if (!item) return { ok: true, reasons: [] }
        const reasons = []
        if (Number(item.stepFlow) > Number(item.safeDischarge)) {
          reasons.push(`控泄 ${item.stepFlow} 超安全泄量 ${item.safeDischarge}`)
        }
        if (Number(item.stepFlow) % 5 !== 0) {
          reasons.push('流量需按 5/10 整档取整')
        }
        if (Number(item.maxRate) > 30) {
          reasons.push(`小时变幅 ${item.maxRate} 超 30`)
        }
        if (Number(item.postTarget) < Number(item.floodLimit) - 0.2) {
          reasons.push(`洪后目标低于汛限 ${Number(item.floodLimit).toFixed(2)}m`)
        }
        return { ok: reasons.length === 0, reasons }
      },
      gateRoundCheck(item) {
        if (!item || !item.enabled) return { ok: true, reasons: [] }
        const reasons = []
        if (Number(item.useHoles) > Number(item.availHoles)) {
          reasons.push(`开启 ${item.useHoles} 孔超可用 ${item.availHoles} 孔`)
        }
        if (Number(item.maxOps) > 6) {
          reasons.push(`启闭 ${item.maxOps} 次超限 6 次`)
        }
        return { ok: reasons.length === 0, reasons }
      },
      pumpRoundCheck(item) {
        if (!item || !item.enabled) return { ok: true, reasons: [] }
        const reasons = []
        if (Number(item.useUnits) > Number(item.availUnits)) {
          reasons.push(`开机 ${item.useUnits} 台超可用 ${item.availUnits} 台`)
        }
        if (Math.round(Number(item.startLevel || 0) * 100) % 5 !== 0) {
          reasons.push('开机水位需按 0.05m 整档')
        }
        if (Number(item.flow) > Number(item.availMaxFlow)) {
          reasons.push(`流量超可用上限 ${item.availMaxFlow}`)
        }
        return { ok: reasons.length === 0, reasons }
      },
      applyAllRoundingDefaults() {
        const d = this.roundingDrawer
        ;(d.resItems || []).forEach((it) => {
          it.stepFlow = it.recFlow
          it.maxRate = 30
          it.postTarget = Number(it.floodLimit)
        })
        ;(d.gateItems || []).forEach((it) => {
          it.useHoles = it.availHoles
          it.maxOps = Math.min(6, it.recOps)
        })
        ;(d.pumpItems || []).forEach((it) => {
          it.useUnits = it.availUnits
          it.startLevel = it.recStartLevel
          it.flow = it.availMaxFlow
        })
        ArcoVue.Message.success('已按工程规程将全部不合规参数圆整为推荐可执行值')
      },
      openRoundingDrawer() {
        if (!this.task || !this.run || !this.bundle) return
        const hasRes = this.showReservoirTabs
        const hasPlain = this.showPlainTabs

        const resItems = hasRes
          ? (this.bundle.reservoirs || []).map((r, idx) => {
            const safe = Number(r.spec.safeDischarge || 100)
            const fl = Number(r.spec.floodLimit || 15.28)
            const rawPeak = idx === 2
              ? Math.max(safe + 12, Number(r.stats.outflowPeak || 112))
              : Number(r.stats.outflowPeak || [76, 92, 112, 55.1][idx] || 60)
            const rawRate = idx === 0 ? 48 : (idx === 2 ? 34 : 22)
            const rawEnd = idx === 1 ? S.round(fl - 0.58, 2) : Number(r.stats.endLevel || fl)
            const rawIssues = []
            if (rawPeak > safe) rawIssues.push(`下泄峰值 ${rawPeak} m³/s（超安全泄量 ${safe}）`)
            if (rawRate > 30) rawIssues.push(`小时变幅 +${rawRate} m³/s/h（限 ≤30）`)
            if (Math.round(rawPeak) % 5 !== 0) rawIssues.push(`非整档变流 ${rawPeak} m³/s（需按 5/10 取整）`)
            if (rawEnd < fl - 0.2) rawIssues.push(`期末水位 ${rawEnd.toFixed(2)}m（低于汛限 ${fl.toFixed(2)}m）`)
            const recFlow = Math.max(10, Math.min(safe, Math.floor(Math.min(rawPeak, safe) / 10) * 10 || 20))
            return {
              key: r.spec.key,
              name: r.spec.name,
              safeDischarge: safe,
              floodLimit: fl,
              rawPeak,
              rawRate,
              rawEnd,
              rawIssues,
              mode: idx === 0 ? 'flow' : (idx === 1 ? 'level' : 'flow'),
              recFlow,
              stepFlow: rawIssues.length ? Math.round(rawPeak) : recFlow,
              maxRate: rawRate > 30 ? rawRate : 30,
              postTarget: rawEnd < fl - 0.2 ? rawEnd : fl,
            }
          })
          : []

        const gateItems = hasPlain
          ? (this.bundle.gateResults || []).map((g) => {
            const total = Number(g.totalHoles || 4)
            const isShushan = g.name.includes('蜀山')
            const avail = isShushan ? Math.max(1, total - 1) : Number(g.availHoles || total)
            const rawHoles = isShushan ? total : avail
            const rawOps = g.name.includes('姚江') ? 18 : (g.name.includes('陶家路') ? 14 : 4)
            const rawIssues = []
            if (rawHoles > avail) rawIssues.push(`按 ${rawHoles} 孔排泄（1孔检修，可用 ${avail} 孔）`)
            if (rawOps > 6) rawIssues.push(`高频启闭 ${rawOps} 次（规程限 ≤6 次）`)
            return {
              key: g.key,
              name: g.name,
              enabled: g.enabled !== false,
              totalHoles: total,
              availHoles: avail,
              rawHoles,
              rawOps,
              rawIssues,
              useHoles: rawHoles,
              opening: Number(g.opening || 2.2),
              maxOps: rawOps,
              recOps: Math.min(6, rawOps > 6 ? 4 : rawOps),
            }
          })
          : []

        const pumpItems = hasPlain
          ? (this.bundle.pumpResults || []).map((p) => {
            const total = Number(p.totalUnits || 4)
            const unitFlow = Number(p.unitFlow || 20)
            const isSimen = p.name.includes('泗门')
            const isLean = p.name.includes('乐安湖')
            const avail = isSimen ? Math.max(1, total - 1) : Number(p.availUnits || total)
            const availMaxFlow = Math.round(avail * unitFlow)
            const rawUnits = isSimen ? total : avail
            const baseStart = Number(p.effStart || 2.1)
            const rawStart = isLean ? S.round(Math.floor(baseStart * 10) / 10 + 0.03, 2) : S.round(Math.round(baseStart * 20) / 20, 2)
            const recStartLevel = S.round(Math.round(rawStart * 20) / 20, 2)
            const rawIssues = []
            if (rawUnits > avail) rawIssues.push(`投入 ${rawUnits} 台（1台检修，可用 ${avail} 台）`)
            if (Math.round(rawStart * 100) % 5 !== 0) rawIssues.push(`开机水位 ${rawStart.toFixed(2)}m（非 0.05m 整档）`)
            return {
              key: p.key,
              name: p.name,
              enabled: p.enabled !== false,
              totalUnits: total,
              availUnits: avail,
              unitFlow,
              availMaxFlow,
              rawUnits,
              rawStart,
              rawIssues,
              useUnits: rawUnits,
              startLevel: rawStart,
              recStartLevel,
              flow: Math.round(rawUnits * unitFlow),
            }
          })
          : []

        // 不合规项优先排在前面，便于调度员一眼先改问题工程
        resItems.sort((a, b) => (b.rawIssues.length > 0 ? 1 : 0) - (a.rawIssues.length > 0 ? 1 : 0))
        gateItems.sort((a, b) => (b.rawIssues.length > 0 ? 1 : 0) - (a.rawIssues.length > 0 ? 1 : 0))
        pumpItems.sort((a, b) => (b.rawIssues.length > 0 ? 1 : 0) - (a.rawIssues.length > 0 ? 1 : 0))

        const hhmm = new Date().toTimeString().slice(0, 5)
        this.roundingDrawer = {
          visible: true,
          activeTab: hasRes ? 'reservoir' : 'gate',
          resItems,
          gateItems,
          pumpItems,
          runName: S.nextRunName(this.task, this.activeScope, this.run && this.run.targetReservoirKey),
        }
      },
      submitRoundingForward2() {
        if (!this.task || !this.run) return
        const d = this.roundingDrawer
        if (!String(d.runName || '').trim()) {
          ArcoVue.Message.warning('请填写圆整后方案名称')
          return
        }
        const badRes = (d.resItems || []).find((it) => !this.resRoundCheck(it).ok)
        if (badRes) {
          d.activeTab = 'reservoir'
          ArcoVue.Message.warning(`${badRes.name}仍有不合规项（${this.resRoundCheck(badRes).reasons[0]}），可点击「一键按规程圆整」`)
          return
        }
        const badGate = (d.gateItems || []).find((it) => !this.gateRoundCheck(it).ok)
        if (badGate) {
          d.activeTab = 'gate'
          ArcoVue.Message.warning(`${badGate.name}仍有不合规项（${this.gateRoundCheck(badGate).reasons[0]}），可点击「一键按规程圆整」`)
          return
        }
        const badPump = (d.pumpItems || []).find((it) => !this.pumpRoundCheck(it).ok)
        if (badPump) {
          d.activeTab = 'pump'
          ArcoVue.Message.warning(`${badPump.name}仍有不合规项（${this.pumpRoundCheck(badPump).reasons[0]}），可点击「一键按规程圆整」`)
          return
        }
        const optRun = this.run
        optRun.pinned = true
        optRun.inPool = true
        const baseRun = this.task.runs.find((r) => r.id === optRun.sourceRunId)
        if (baseRun) {
          baseRun.pinned = true
          baseRun.inPool = true
        }
        const smhAdj = (d.resItems || []).find((x) => x.key === 'smh') || (d.resItems || [])[0]
        const landId = 'V-LAND-' + Date.now().toString().slice(-3)
        const gateSummary = (d.gateItems || []).filter((g) => g.enabled).map((g) => `${g.name.replace('大闸', '')}≤${g.maxOps}次`).slice(0, 3).join('、')
        const landing = {
          id: landId,
          name: d.runName.trim(),
          scope: S.runScope(this.task, optRun),
          targetReservoirKey: optRun.targetReservoirKey || '',
          track: 'expert',
          calcKind: 'forward-landing',
          status: 'success',
          queue: 'P0',
          elapsedSec: 44,
          isStale: false,
          pinned: true,
          inPool: true,
          reviewed: false,
          recommended: false,
          sourceRunId: optRun.id,
          completedAt: new Date().toISOString(),
          reservoirPlans: d.resItems.map((item) => {
            const spec = this.bundle.reservoirs.find((r) => r.spec.key === item.key).spec
            return {
              key: item.key, projectName: item.name, curLevel: spec.startLevel, mode: 'flow', modeLabel: '流量控制',
              params: { controlFlow: item.stepFlow, maxRate: item.maxRate, afterFloodLevel: item.postTarget, maxProtectLevel: spec.floodHigh },
              summary: '控泄 ' + item.stepFlow + ' m³/s，小时变幅上限 ' + item.maxRate + ' m³/s/h，洪后目标 ' + item.postTarget + ' m',
            }
          }),
          gateConfigs: d.gateItems.map((g) => ({
            key: g.key, name: g.name, enabled: g.enabled, opening: g.opening, holes: g.useHoles, maxOps: g.maxOps,
          })),
          pumpConfigs: d.pumpItems.map((p) => ({
            key: p.key, name: p.name, enabled: p.enabled, startLevel: p.startLevel, useUnits: p.useUnits, designFlow: p.flow,
          })),
          preReleaseFlow: smhAdj ? Number(smhAdj.stepFlow || 70) : 70,
          pumpEarlyOffset: 0.20,
          cityRainSnapshot: optRun.cityRainSnapshot ? S.clone(optRun.cityRainSnapshot) : undefined,
          rainScaleDelta: Number(optRun.rainScaleDelta ?? 1.0),
          rainShiftDelta: Number(optRun.rainShiftDelta ?? 0),
          surgeDelta: Number(optRun.surgeDelta ?? 0),
          linkedOrderId: '',
          degraded: false,
          failReason: '',
          ruleChanges: [
            smhAdj
              ? {
                target: '水库圆整参数',
                broughtIn: optRun.name,
                edited: `四明湖控泄 ${smhAdj.stepFlow} m³/s、小时变幅 ≤ ${smhAdj.maxRate} m³/s/h、洪后目标 ${Number(smhAdj.postTarget).toFixed(2)} m`,
                confirmed: '水库全部合规',
              }
              : null,
            this.showPlainTabs
              ? {
                target: '闸泵圆整参数',
                broughtIn: optRun.name,
                edited: `检修孔台已扣减，重点闸启闭压减（${gateSummary || '≤6次'}），泵站开机水位已按 0.05m 整档`,
                confirmed: '闸泵全部合规',
              }
              : null,
          ].filter(Boolean),
        }
        this.task.runs.push(landing)
        this.runId = landId
        if (baseRun) this.refRunId = baseRun.id
        S.saveState(this.state)
        this.roundingDrawer.visible = false
        history.replaceState(null, '', S.navUrl(DIAG_PAGE_CFG.pageFile, this.task.id, landId))
        this.$nextTick(() => { if (this.activeTab === 'map') this.renderLeafletOverlays() })
        ArcoVue.Message.success('正算圆整计算完成！各项工程参数均已合规，可打开调度建议单或进入方案比选')
      },
      // 水库成果转下游平原：进入方案制作，承接本方案各库出库过程，设置闸泵与潮位后计算生成新方案（与预报调度方案列表同一入口）
      goPlainFromReservoir() {
        if (!this.task || !this.run) return
        location.href = S.navUrl('forecast2-quick.html', this.task.id, this.run.id, { scope: 'plain', action: 'plain-from-reservoir' })
      },
      goWatershedFromRun() {
        if (!this.task || !this.run) return
        location.href = S.navUrl('forecast2-quick.html', this.task.id, this.run.id, { scope: 'watershed', action: 'watershed-from-run' })
      },
      // 研判页头部「更多」下拉分发
      onToolbarMoreSelect(val) {
        if (val === 'optimize') this.openOptimizeDrawer()
        else if (val === 'reverse') this.openReverseDrawer()
        else if (val === 'scheme') this.goSchemeMaker()
        else if (val === 'decision') this.goDecision()
        else if (val === 'advice') this.openAdviceGenerator()
        else if (val === 'plain') this.goPlainFromReservoir()
        else if (val === 'watershed') this.goWatershedFromRun()
      },
      // 头部「调度优化」：带入当前调度方案数据，设置方式 1:1 对齐「方案制作 · 简易模式」水库与重点闸泵，仅对工程调度二次调参并生成新方案
      optSchemesForReservoir(name) {
        if (!P || !P.schemesFor) return []
        return P.schemesFor('reservoir', name, this.optPresetStore)
      },
      optResSummary(r) {
        return P && P.summary ? P.summary(r) : '—'
      },
      optResIssues(r) {
        const errs = []
        if (!r) return errs
        const lv = Number(r.curLevel)
        if (!Number.isFinite(lv)) {
          errs.push('请填写起调水位')
        } else if (lv < Number(r.deadLevel) || lv > Number(r.checkLevel)) {
          errs.push(`起调水位须在死水位 ${r.deadLevel} m 至校核水位 ${r.checkLevel} m 之间`)
        }
        if (P && P.issues) errs.push(...P.issues(r))
        return [...new Set(errs)]
      },
      isOptResChanged(r) {
        if (!r) return false
        const curSnap = JSON.stringify({
          curLevel: S.round(r.curLevel, 2),
          mode: r.mode,
          params: r.params || {},
        })
        return curSnap !== r.origSnapshot
      },
      openOptResEditor(r) {
        if (!r) return
        if (P && P.load) this.optPresetStore = P.load()
        const form = S.clone(r)
        if (P && P.normalizeReservoirParams) {
          form.params = P.normalizeReservoirParams(form.mode, form.params, form.projectName)
        }
        this.optResEditorForm = form
        this.optResEditorSchemeRef = form.sourceSchemeId || ''
        this.optResEditorVisible = true
      },
      closeOptResEditor() {
        this.optResEditorVisible = false
      },
      onOptEditorModeChange(mode) {
        if (!this.optResEditorForm) return
        if (P && P.emptyParams) {
          this.optResEditorForm.params = P.emptyParams('reservoir', mode, this.optResEditorForm.projectName)
        }
        this.optResEditorSchemeRef = ''
        this.optResEditorForm.sourceSchemeId = ''
        this.optResEditorForm.sourceSchemeName = '自定义参数'
      },
      applyOptEditorScheme(schemeId) {
        if (!schemeId || !this.optResEditorForm) return
        const scheme = this.optSchemesForReservoir(this.optResEditorForm.projectName).find((sc) => sc.id === schemeId)
        if (!scheme) return
        this.optResEditorForm.mode = scheme.mode
        this.optResEditorForm.params = P && P.normalizeReservoirParams
          ? P.normalizeReservoirParams(scheme.mode, scheme.params, this.optResEditorForm.projectName)
          : S.clone(scheme.params || {})
        this.optResEditorForm.sourceSchemeId = scheme.id
        this.optResEditorForm.sourceSchemeName = scheme.name
        ArcoVue.Message.success(`已带入「${scheme.name}」参数，可继续调整`)
      },
      saveOptResEditor() {
        const form = this.optResEditorForm
        if (!form) return
        const errs = this.optResIssues(form)
        if (errs.length) {
          ArcoVue.Message.warning(errs[0])
          return
        }
        const idx = (this.optimizeDrawer.resItems || []).findIndex((r) => r.key === form.key)
        if (idx >= 0) {
          this.optimizeDrawer.resItems.splice(idx, 1, S.clone(form))
        }
        this.optResEditorVisible = false
        ArcoVue.Message.success(`${form.projectName}调度参数已更新`)
      },
      openOptimizeDrawer() {
        if (!this.task || !this.run || !this.bundle) return
        if (P && P.load) this.optPresetStore = P.load()
        const resPlans = (this.run && Array.isArray(this.run.reservoirPlans) && this.run.reservoirPlans.length)
          ? this.run.reservoirPlans
          : (Array.isArray(this.task.reservoirPlans) ? this.task.reservoirPlans : [])
        const liveProjects = P && P.projects ? P.projects() : []
        const resItems = this.showReservoirTabs
          ? (this.bundle.reservoirs || []).map((r, idx) => {
            const sp = r.spec || {}
            const meta = P && P.reservoirMeta ? P.reservoirMeta(sp.name) : {
              deadLevel: Number(sp.deadLevel || 11.5),
              floodLimit: Number(sp.floodLimit || 15.28),
              floodHigh: Number(sp.floodHigh || 17.28),
              designLevel: Number(sp.designLevel || 17.88),
              checkLevel: Number(sp.checkLevel || 18.42),
              maxDischarge: Number(sp.maxDischarge || 300),
              safeDischarge: Number(sp.safeDischarge || 100),
            }
            const hit = resPlans.find((rp) => rp && (rp.key === sp.key || rp.projectName === sp.name))
            const mode = (hit && hit.mode) || (idx === 0 ? 'flow' : 'level')
            const rawParams = (hit && hit.params) ? S.clone(hit.params) : {
              controlFlow: idx === 0 ? (this.run.preReleaseFlow || meta.safeDischarge) : meta.safeDischarge,
              allowedMaxFlow: meta.safeDischarge,
              controlLevel: meta.floodHigh,
              afterFloodLevel: meta.floodLimit,
              maxProtectLevel: meta.floodHigh,
            }
            const normParams = P && P.normalizeReservoirParams
              ? P.normalizeReservoirParams(mode, rawParams, sp.name)
              : rawParams
            const curLevel = Number(hit && hit.curLevel != null ? hit.curLevel : (sp.startLevel || meta.floodLimit))
            const proj = liveProjects.find((item) => item.type === 'reservoir' && item.name === sp.name)
            const origSnapshot = JSON.stringify({ curLevel: S.round(curLevel, 2), mode, params: normParams })
            return {
              key: sp.key,
              projectId: (proj && proj.id) || ('res-' + sp.key),
              projectType: 'reservoir',
              projectName: sp.name,
              name: sp.name,
              curLevel: S.round(curLevel, 2),
              deadLevel: Number(meta.deadLevel),
              floodLimit: Number(meta.floodLimit),
              floodHigh: Number(meta.floodHigh),
              designLevel: Number(meta.designLevel),
              checkLevel: Number(meta.checkLevel),
              maxDischarge: Number(meta.maxDischarge),
              safeDischarge: Number(meta.safeDischarge),
              mode,
              params: normParams,
              sourceSchemeId: (hit && hit.sourceSchemeId) || '',
              sourceSchemeName: (hit && hit.sourceSchemeName) || `沿用「${this.run.name}」`,
              origSnapshot,
              origCurLevel: S.round(curLevel, 2),
              origMode: mode,
              origParams: S.clone(normParams),
              origSourceSchemeId: (hit && hit.sourceSchemeId) || '',
              origSourceSchemeName: (hit && hit.sourceSchemeName) || `沿用「${this.run.name}」`,
            }
          })
          : []

        const gateCfgs = (this.run && Array.isArray(this.run.gateConfigs) && this.run.gateConfigs.length)
          ? this.run.gateConfigs
          : (Array.isArray(this.task.gateConfigs) ? this.task.gateConfigs : [])
        const gateItems = this.showPlainTabs
          ? (this.bundle.gateResults || []).map((g) => {
            const cfg = gateCfgs.find((x) => x && (x.key === g.key || x.name === g.name))
            const enabled = cfg && cfg.enabled !== undefined ? Boolean(cfg.enabled) : (g.enabled !== false)
            const totalHoles = Number(g.totalHoles || 4)
            const availHoles = Number(g.availHoles || totalHoles)
            const holes = cfg && cfg.holes != null ? Math.min(totalHoles, Math.max(0, Number(cfg.holes))) : availHoles
            const opening = cfg && cfg.opening != null ? Number(cfg.opening) : Number(g.opening || 2.0)
            const sizeTxt = g.holeSize ? `（${g.holeSize}）` : ''
            const curTxt = g.curLevel != null ? ` 当前水位${Number(g.curLevel).toFixed(2)}m` : ''
            return {
              key: g.key,
              name: g.name,
              hasTide: Boolean(g.hasTide),
              totalHoles,
              availHoles,
              showHoles: true,
              designFlow: Number(g.designFlow || 100),
              curLevel: Number(g.curLevel || 0),
              statusText: `总孔数${totalHoles}${sizeTxt}${curTxt}`,
              enabled,
              holes,
              opening: S.round(opening, 1),
              origEnabled: enabled,
              origHoles: holes,
              origOpening: S.round(opening, 1),
            }
          })
          : []

        const pumpCfgs = (this.run && Array.isArray(this.run.pumpConfigs) && this.run.pumpConfigs.length)
          ? this.run.pumpConfigs
          : (Array.isArray(this.task.pumpConfigs) ? this.task.pumpConfigs : [])
        const pumpItems = this.showPlainTabs
          ? (this.bundle.pumpResults || []).map((pm) => {
            const cfg = pumpCfgs.find((x) => x && (x.key === pm.key || x.name === pm.name))
            const enabled = cfg && cfg.enabled !== undefined ? Boolean(cfg.enabled) : (pm.enabled !== false)
            const totalUnits = Number(pm.totalUnits || 4)
            const availUnits = Number(pm.availUnits || totalUnits)
            const useUnits = cfg && cfg.useUnits != null ? Math.min(totalUnits, Math.max(0, Number(cfg.useUnits))) : availUnits
            const startLevel = cfg && cfg.startLevel != null ? Number(cfg.startLevel) : Number(pm.startLevel || 1.6)
            const unitFlow = Number(pm.unitFlow || (Number(pm.designFlow || 100) / Math.max(1, availUnits)))
            const maxDesignFlow = Number(pm.designFlow || Math.round(unitFlow * availUnits))
            const designFlow = cfg && cfg.designFlow != null ? Number(cfg.designFlow) : maxDesignFlow
            return {
              key: pm.key,
              name: pm.name,
              totalUnits,
              availUnits,
              unitFlow: S.round(unitFlow, 2),
              maxDesignFlow,
              defaultStartLevel: Number(pm.startLevel || startLevel),
              curLevel: Number(pm.curLevel || startLevel),
              statusText: `${availUnits}×${S.round(unitFlow, 1)}m³/s · 设计${maxDesignFlow}m³/s`,
              enabled,
              useUnits,
              startLevel: S.round(startLevel, 1),
              designFlow: S.round(designFlow, 0),
              origEnabled: enabled,
              origUseUnits: useUnits,
              origStartLevel: S.round(startLevel, 1),
              origDesignFlow: S.round(designFlow, 0),
            }
          })
          : []

        this.optimizeDrawer = {
          visible: true,
          calculating: false,
          activeTab: this.showReservoirTabs ? 'reservoir' : 'gatepump',
          runName: S.nextRunName(this.task, this.activeScope, this.run.targetReservoirKey || '', this.task.t0),
          resItems,
          gateItems,
          pumpItems,
          gatePumpOrder: OPT_GATE_PUMP_ORDER,
        }
      },
      resetOptimizeParams() {
        const d = this.optimizeDrawer
        if (!d) return
        ;(d.resItems || []).forEach((it) => {
          it.curLevel = it.origCurLevel
          it.mode = it.origMode
          it.params = S.clone(it.origParams || {})
          it.sourceSchemeId = it.origSourceSchemeId
          it.sourceSchemeName = it.origSourceSchemeName
        })
        ;(d.gateItems || []).forEach((it) => {
          it.enabled = it.origEnabled
          it.holes = it.origHoles
          it.opening = it.origOpening
        })
        ;(d.pumpItems || []).forEach((it) => {
          it.enabled = it.origEnabled
          it.useUnits = it.origUseUnits
          it.startLevel = it.origStartLevel
          it.designFlow = it.origDesignFlow
        })
        ArcoVue.Message.info('已恢复为当前对比方案调度参数')
      },
      submitOptimizeRun() {
        if (!this.task || !this.run) return
        const d = this.optimizeDrawer
        const newName = String(d.runName || '').trim()
        if (!newName) {
          ArcoVue.Message.warning('请填写新调度方案名称')
          return
        }
        const invalidRes = (d.resItems || []).find((r) => this.optResIssues(r).length > 0)
        if (invalidRes) {
          ArcoVue.Message.warning(`${invalidRes.name}：${this.optResIssues(invalidRes)[0]}`)
          return
        }
        if (d.calculating) return
        d.calculating = true
        setTimeout(() => {
          const prevRun = this.run
          const modeMap = this.optResModeLabelMap
          const reservoirPlans = (d.resItems || []).map((it) => {
            const normParams = P && P.normalizeReservoirParams
              ? P.normalizeReservoirParams(it.mode, it.params, it.projectName)
              : S.clone(it.params || {})
            return {
              key: it.key,
              projectId: it.projectId,
              projectType: 'reservoir',
              projectName: it.projectName,
              curLevel: Number(it.curLevel),
              mode: it.mode,
              modeLabel: modeMap[it.mode] || it.mode,
              sourceSchemeId: it.sourceSchemeId || '',
              sourceSchemeName: it.sourceSchemeName || '自定义参数',
              params: normParams,
              summary: this.optResSummary({ ...it, params: normParams }),
            }
          })

          const gateConfigs = (d.gateItems || []).map((g) => ({
            key: g.key,
            name: g.name,
            enabled: Boolean(g.enabled),
            holes: Number(g.holes || 0),
            opening: Number(g.opening || 0),
            showHoles: true,
            curLevel: Number(g.curLevel || 0),
          }))

          const pumpConfigs = (d.pumpItems || []).map((pm) => ({
            key: pm.key,
            name: pm.name,
            purpose: '排涝',
            enabled: Boolean(pm.enabled),
            startLevel: Number(pm.startLevel || 1.6),
            baselineStart: Number(pm.defaultStartLevel || pm.startLevel || 1.6),
            useUnits: pm.enabled ? Number(pm.useUnits || pm.availUnits || 0) : 0,
            designFlow: Number(pm.designFlow || 0),
            curLevel: Number(pm.curLevel || 0),
          }))

          const changedRes = (d.resItems || []).filter((it) => this.isOptResChanged(it))
          const changedGates = (d.gateItems || []).filter((it) => Boolean(it.enabled) !== Boolean(it.origEnabled) || Number(it.holes) !== Number(it.origHoles) || Number(it.opening) !== Number(it.origOpening))
          const changedPumps = (d.pumpItems || []).filter((it) => Boolean(it.enabled) !== Boolean(it.origEnabled) || Number(it.startLevel) !== Number(it.origStartLevel) || Number(it.designFlow) !== Number(it.origDesignFlow))

          const ruleChanges = []
          if (changedRes.length) {
            ruleChanges.push({
              target: '水库群二次调度参数',
              broughtIn: prevRun.name,
              edited: changedRes.slice(0, 3).map((x) => `${x.name.replace(/水库$/, '')}（${modeMap[x.mode] || x.mode} · ${this.optResSummary(x)}）`).join('；'),
              confirmed: `已调整 ${changedRes.length} 座水库调度规则`,
            })
          }
          if (changedGates.length || changedPumps.length) {
            ruleChanges.push({
              target: '重点闸泵二次调度参数',
              broughtIn: prevRun.name,
              edited: `水闸调整 ${changedGates.length} 座、泵站调整 ${changedPumps.length} 座`,
              confirmed: '已完成平原联合水动力重算',
            })
          }
          if (!ruleChanges.length) {
            ruleChanges.push({
              target: '二次调度复核',
              broughtIn: prevRun.name,
              edited: '保持原工程调度参数重新核算',
              confirmed: '计算完成',
            })
          }

          const leadRes = d.resItems && d.resItems[0]
          const leadFlow = leadRes && leadRes.params
            ? Number(leadRes.params.controlFlow || leadRes.params.allowedMaxFlow || prevRun.preReleaseFlow || 50)
            : Number(prevRun.preReleaseFlow || 50)
          const enabledPumps = (d.pumpItems || []).filter((p) => p.enabled)
          const avgEarly = enabledPumps.length
            ? S.round(enabledPumps.reduce((s, p) => s + (Number(p.defaultStartLevel || p.startLevel) - Number(p.startLevel)), 0) / enabledPumps.length, 2)
            : 0

          const optId = 'OPT-RUN-' + Date.now().toString().slice(-4)
          const newRun = {
            id: optId,
            name: newName,
            scope: this.activeScope,
            selectedReservoirKeys: prevRun.selectedReservoirKeys ? prevRun.selectedReservoirKeys.slice() : undefined,
            targetReservoirKey: prevRun.targetReservoirKey || '',
            track: 'expert',
            calcKind: 'forward-manual',
            status: 'success',
            queue: 'P0',
            elapsedSec: 36,
            isStale: false,
            pinned: true,
            inPool: true,
            reviewed: false,
            recommended: false,
            sourceRunId: prevRun.id,
            completedAt: new Date().toISOString(),
            reservoirPlans: this.showReservoirTabs ? reservoirPlans : [],
            reservoirOutflows: prevRun.reservoirOutflows ? S.clone(prevRun.reservoirOutflows) : undefined,
            gateConfigs: this.showPlainTabs ? gateConfigs : [],
            pumpConfigs: this.showPlainTabs ? pumpConfigs : [],
            preReleaseFlow: leadFlow,
            pumpEarlyOffset: this.showPlainTabs ? Math.max(-0.2, Math.min(0.6, avgEarly)) : 0,
            cityRainSnapshot: prevRun.cityRainSnapshot ? S.clone(prevRun.cityRainSnapshot) : undefined,
            rainScaleDelta: Number(prevRun.rainScaleDelta ?? 1.0),
            rainShiftDelta: Number(prevRun.rainShiftDelta ?? 0),
            surgeDelta: Number(prevRun.surgeDelta ?? 0),
            linkedOrderId: '',
            degraded: false,
            failReason: '',
            ruleChanges,
          }

          this.task.runs.push(newRun)
          this.refRunId = prevRun.id
          this.runId = optId
          S.saveState(this.state)
          d.calculating = false
          d.visible = false
          history.replaceState(null, '', S.navUrl(DIAG_PAGE_CFG.pageFile, this.task.id, optId))
          this.$nextTick(() => { if (this.activeTab === 'map') this.renderLeafletOverlays() })
          ArcoVue.Message.success(`二次调度方案「${newName}」已生成并切换展示，原方案已自动设为对比方案`)
        }, 420)
      },
      // 研判页头部「方案制作」：带入当前任务/方案，进入方案制作专家模式优化调参（同壳跳转、无确认）
      goSchemeMaker() {
        if (!this.task || !this.run) return
        const scope = this.activeScope
        const quickScope = scope === 'single-reservoir'
          ? 'reservoir'
          : (scope === 'coupled' || scope === 'reservoir' || scope === 'plain' ? scope : 'coupled')
        location.href = S.navUrl('forecast2-quick.html', this.task.id, this.run.id, {
          mode: 'expert',
          action: 'optimize',
          scope: quickScope,
        })
      },
      goDecision() {
        const extra = {}
        if (this.isReplayTask && this.replayBackId) extra.fromReplay = this.replayBackId
        if (this.run && this.run.calcKind === 'forward-landing' && this.task) {
          const opt = this.task.runs.find((r) => r.id === this.run.sourceRunId && r.calcKind === 'reverse-opt')
          const base = opt ? this.task.runs.find((r) => r.id === opt.sourceRunId) : null
          if (base && opt) {
            extra.compare = `${base.id},${this.run.id}`
            extra.showReverse = '1'
          }
        }
        location.href = S.navUrl('forecast2-decision.html', this.task.id, this.run ? this.run.id : '', extra)
      },
      goToReplay() {
        if (!this.task || !this.run) return
        location.href = `./forecast2-replay.html?task=${encodeURIComponent(this.task.id)}&run=${encodeURIComponent(this.run.id)}&tab=accuracy`
      },
      openReplayById(replayId) {
        const tid = this.task ? this.task.id : ''
        const rid = this.run ? this.run.id : ''
        location.href = `./forecast2-replay.html?replay=${encodeURIComponent(replayId || '')}&task=${encodeURIComponent(tid)}&run=${encodeURIComponent(rid)}&tab=accuracy`
      },
      backToReplay() {
        location.href = './forecast2-replay.html' + (this.replayBackId ? ('?replay=' + encodeURIComponent(this.replayBackId) + '&tab=trial') : '')
      },
      goTasks() { location.href = './forecast2-tasks.html' },
      goWarningReleaseCreate() {
        const params = new URLSearchParams()
        params.set('action', 'create')
        if (this.task && this.task.eventId) params.set('eventId', this.task.eventId)
        location.href = './field-warning-release.html?' + params.toString()
      },
      openAdviceGenerator() {
        if (!this.task || !this.run || !this.bundle) return
        if (this.isReverseRun) {
          ArcoVue.Message.warning('反算方案仅作理论参考，请先执行「正算圆整」后再生成调度建议单')
          return
        }
        const D = window.F2Decision
        if (!D || typeof D.build !== 'function' || typeof D.buildAdviceSheet !== 'function') {
          ArcoVue.Message.error('调度建议单模块未就绪，请刷新页面重试')
          return
        }
        const col = D.build(this.task, this.run, 0)
        const refCol = (this.refRun && this.refRun.calcKind !== 'reverse-opt') ? D.build(this.task, this.refRun, 1) : col
        const cols = refCol.run.id !== col.run.id ? [refCol, col] : [col]
        let seq = 1
        try {
          const saved = JSON.parse(localStorage.getItem('yy.forecast2.decision.advice.v1') || '[]')
          if (Array.isArray(saved)) {
            seq = saved.filter((x) => x && x.taskId === this.task.id && x.kind !== 'note').length + 1
          }
        } catch (_) { /* ignore */ }
        this.adviceForm = D.buildAdviceSheet(this.task, col, refCol, cols, null, seq)
        this.adviceMode = 'preview'
        this.adviceVisible = true
      },
      saveAdviceSheet() {
        const f = this.adviceForm
        if (!f) return
        if (!String(f.toUnit || '').trim() || !String(f.fromUnit || '').trim()) {
          ArcoVue.Message.warning('请填写主送单位与呈报单位')
          return
        }
        const adviceKey = 'yy.forecast2.decision.advice.v1'
        const entry = {
          ...S.clone(f),
          id: 'ADV-' + Date.now(),
          kind: 'advice',
          savedAt: new Date().toLocaleString('zh-CN', { hour12: false }),
        }
        try {
          const raw = JSON.parse(localStorage.getItem(adviceKey) || '[]')
          const list = Array.isArray(raw) ? raw : []
          list.unshift(entry)
          localStorage.setItem(adviceKey, JSON.stringify(list))
          const t = (this.state.tasks || []).find((x) => x.id === this.task.id)
          if (t && Array.isArray(t.runs)) {
            t.runs.forEach((r) => {
              if (r.id === entry.runId) {
                r.recommended = true
                if (entry.externalOrderNo) r.linkedOrderId = entry.externalOrderNo
              } else if (r.calcKind !== 'reverse-opt') {
                r.recommended = false
              }
            })
            S.saveState(this.state)
          }
          ArcoVue.Message.success(`《${entry.docNo}》已保存归档至调度建议单台账`)
          this.adviceVisible = false
        } catch (_) {
          ArcoVue.Message.error('建议单保存失败，请检查浏览器存储空间')
        }
      },
      printAdviceSheet() {
        const D = window.F2Decision
        if (!this.adviceForm || !D || typeof D.buildAdviceDocHtml !== 'function') return
        const html = D.buildAdviceDocHtml(this.adviceForm, false)
        const win = window.open('', '_blank', 'width=900,height=920')
        if (!win) {
          ArcoVue.Message.warning('浏览器拦截了打印弹窗，请允许弹出窗口或改用「导出 Word」')
          return
        }
        win.document.open()
        win.document.write(html)
        win.document.close()
        setTimeout(() => { try { win.focus(); win.print() } catch (_) { /* ignore */ } }, 260)
      },
      exportAdviceWord() {
        const D = window.F2Decision
        if (!this.adviceForm || !D || typeof D.buildAdviceDocHtml !== 'function') return
        const html = D.buildAdviceDocHtml(this.adviceForm, true)
        const blob = new Blob(['\ufeff', html], { type: 'application/msword;charset=utf-8' })
        const url = URL.createObjectURL(blob)
        const a = document.createElement('a')
        a.href = url
        a.download = `${this.adviceForm.title}-${this.adviceForm.docNo}.doc`
        a.click()
        setTimeout(() => URL.revokeObjectURL(url), 1000)
        ArcoVue.Message.success('已导出标准公文格式 Word 文档（.doc），可直接用于呈报')
      },
      // 顶栏自动滚动预报控制（与「预报调度一体化」共用 WATCH_KEY）
      onRollMasterSwitch(val) {
        this.watchStore.policy.enabled = Boolean(val)
        saveWatchStore(this.watchStore)
        ArcoVue.Message[val ? 'success' : 'info'](val ? '已开启自动滚动预报' : '已暂停自动滚动预报，仅支持手动触发计算')
      },
      openRollPolicyDrawer() {
        const draft = S.clone(this.rollPolicy)
        if (!Array.isArray(draft.stationLevelRules) || !draft.stationLevelRules.length) {
          draft.stationLevelRules = S.clone(DEFAULT_WATCH_POLICY.stationLevelRules)
        }
        this.rollPolicyDraft = draft
        this.rollPolicyVisible = true
      },
      addStationTriggerRule() {
        if (!Array.isArray(this.rollPolicyDraft.stationLevelRules)) this.rollPolicyDraft.stationLevelRules = []
        const used = new Set(this.rollPolicyDraft.stationLevelRules.map((r) => r.stationKey))
        const pick = ROLL_STATION_OPTIONS.find((s) => !used.has(s.key)) || ROLL_STATION_OPTIONS[0]
        this.rollPolicyDraft.stationLevelRules.push({
          id: 'slr-' + Date.now() + '-' + Math.random().toString(36).slice(2, 5),
          stationKey: pick.key,
          stationName: pick.name,
          threshold: pick.defaultLevel,
        })
      },
      removeStationTriggerRule(idx) {
        const list = this.rollPolicyDraft.stationLevelRules || []
        if (list.length <= 1) return
        list.splice(idx, 1)
      },
      onStationTriggerChange(rule, stationKey) {
        const hit = ROLL_STATION_OPTIONS.find((s) => s.key === stationKey)
        if (!hit) return
        rule.stationName = hit.name
        rule.threshold = hit.defaultLevel
      },
      saveRollPolicy() {
        const next = S.clone(this.rollPolicyDraft)
        if (next.triggerByStationLevel) {
          const rules = Array.isArray(next.stationLevelRules) ? next.stationLevelRules : []
          const invalid = rules.some((r) => !r.stationKey || r.threshold === null || r.threshold === undefined || !Number.isFinite(Number(r.threshold)))
          if (!rules.length || invalid) {
            ArcoVue.Message.warning('请完善水位站自动触发条件中的站点与触发水位')
            return
          }
        }
        this.watchStore.policy = next
        saveWatchStore(this.watchStore)
        this.rollPolicyVisible = false
        ArcoVue.Message.success('滚动策略已保存并同步生效')
      },
      triggerRollNow() {
        if (this.isRollingNow) return
        this.isRollingNow = true
        setTimeout(() => {
          const ev = this.activeRollingEvent
          if (!this.watchStore.issuesByEvent[ev.id]) {
            this.watchStore.issuesByEvent[ev.id] = buildSeedRollIssuesForEvent(ev)
          }
          const list = this.watchStore.issuesByEvent[ev.id] || []
          const prev = list.length ? list[list.length - 1] : null
          const stepH = ev.autoForecast
            ? Number(ev.intervalHours || this.rollPolicy.eventIntervalHours || 3)
            : Number(this.rollPolicy.routineIntervalHours || 6)
          const nextMs = prev ? parseRollTs(prev.t0) + stepH * 3600000 : Date.now()
          const nextT0 = fmtRollStamp(nextMs)
          const deltaMm = S.round(4.6 + (list.length % 3) * 2.1, 1)
          const nextRain = S.round((prev ? prev.rainTotalMm : 118.4) + deltaMm, 1)
          const taskId = 'T-' + Date.now().toString().slice(-6)
          const runId = 'AUTO-' + nextT0.slice(11, 16).replace(':', '')
          const scope = this.rollPolicy.defaultScope || 'coupled'
          const newTask = {
            id: taskId,
            name: S.formatTaskName(ev.name, this.rollPolicy.defaultLeadHours || 72, nextRain, nextT0),
            eventId: ev.id,
            eventName: ev.name,
            scope,
            t0: nextT0,
            leadHours: this.rollPolicy.defaultLeadHours || 72,
            stepHours: 1,
            seasonMode: '主汛期（台汛）',
            rainBoundary: '余姚市',
            rainDataSource: '气象预报',
            rainSource: `气象预报 · ${this.rollPolicy.primaryRainSource || '宁波气象'}`,
            rainTotalMm: nextRain,
            soilPreset: 'humid',
            evapDaily: 2.4,
            stageSplitEnabled: false,
            stageT1: 14,
            stageT2: 42,
            districtUniformFactor: 1.0,
            hotStartLabel: `实测水情同步（${nextT0.slice(11, 16)} 实况）`,
            presetId: 'preset-typhoon-2',
            focusPinned: false,
            createdAt: nextT0,
            runs: [
              {
                id: runId,
                name: S.formatRunName(scope, '', nextT0, 1),
                scope,
                track: 'auto',
                calcKind: 'forward-base',
                status: 'success',
                elapsedSec: 38,
                isStale: false,
                pinned: true,
                inPool: true,
                reviewed: false,
                recommended: false,
                preReleaseFlow: 30,
                pumpEarlyOffset: 0,
                rainScaleDelta: S.round(nextRain / 128.4, 2),
                rainShiftDelta: 0,
                surgeDelta: 0,
                linkedOrderId: '',
                degraded: false,
                failReason: '',
                ruleChanges: [],
              },
            ],
          }
          const latestState = S.loadState()
          latestState.tasks.unshift(newTask)
          S.saveState(latestState)
          S.syncBigScreenBridge(latestState, { task: newTask, run: newTask.runs[0] })
          this.state = latestState
          this.taskId = taskId
          this.runId = runId
          this.cascadeRenderKey += 1
          this.playStep = 0
          this.playing = false
          history.replaceState(null, '', S.navUrl(DIAG_PAGE_CFG.pageFile, taskId, runId))

          list.push({
            id: 'ROLL-' + Date.now().toString().slice(-6),
            eventId: ev.id,
            t0: nextT0,
            leadHours: this.rollPolicy.defaultLeadHours || 72,
            triggerLabel: '手动触发滚动计算',
            rainSource: this.rollPolicy.primaryRainSource || '宁波气象',
            rainTotalMm: nextRain,
            rainScaleDelta: S.round(nextRain / 128.4, 2),
            rainShiftDelta: 0,
            preReleaseFlow: 30,
            surgeDelta: 0,
            status: 'success',
            reviewed: false,
            reviewNote: '',
            changeNote: `最新气象更新，累计面雨量较上期变化 +${deltaMm}mm，已同步至四预研判与预报调度一体化`,
            taskId,
            runId,
          })
          this.watchStore.issuesByEvent[ev.id] = list
          saveWatchStore(this.watchStore)
          this.isRollingNow = false
          this.$nextTick(() => this.renderLeafletOverlays())
          ArcoVue.Message.success(`已完成 ${fmtRollShort(nextT0)} 滚动计算，已切换至「${newTask.runs[0].name}」`)
        }, 420)
      },
    },
    template: `
      <div v-if="isIntegratedMode && (!task || !run || !currentPushRecord)" class="f2-page">
        <a-card class="general-card pro-page-card">
          <div class="f2-integrated-empty">
            <a-empty description="当前暂无已推送的预报调度方案" />
            <p class="f2-integrated-empty-sub">四预研判仅展示经「专家会商」推送或「预报调度成果」直推的方案。</p>
            <a-space size="small">
              <a-button type="primary" size="small" @click="goPage('./expert-consultation.html')">前往专家会商</a-button>
              <a-button size="small" @click="goPage('./forecast2-tasks.html')">前往预报调度成果</a-button>
            </a-space>
          </div>
        </a-card>
      </div>
      <div class="f2-page" v-else-if="task && run && bundle">
        <!-- 合并顶部工具栏与五大诊断 Tab 于单卡，压缩垂直占比 -->
        <a-card class="general-card pro-page-card f2-diag-main-card">
          <div class="pro-toolbar f2-diag-head-bar">
            <div class="pro-toolbar-main">
              <a-tag v-if="isReplayTask" size="small" color="purple">复盘试算（实测数据）</a-tag>
              <a-tag v-if="run.degraded" size="small" color="gold">冷启动延长预热成果</a-tag>
              <span class="f2-context-label">{{ isIntegratedMode ? '已推送方案：' : '当前方案：' }}</span>
              <a-select
                v-if="isIntegratedMode"
                class="f2-diag-pushed-select"
                :model-value="pushedPlanSelectValue"
                size="small"
                allow-search
                placeholder="请选择已推送方案"
                :trigger-props="{ autoFitPopupMinWidth: true }"
                @change="onPushedPlanChange"
              >
                <template #label="{ data }">
                  <span class="f2-pushed-selected-label">
                    <span class="f2-pushed-selected-text" :title="(data && data.label) || (task.name + ' / ' + run.name)">{{ (data && data.label) || (task.name + ' / ' + run.name) }}</span>
                    <a-tooltip v-if="currentPushRecord" position="bottom">
                      <template #content>
                        <div style="max-width:300px;line-height:1.6;">
                          <div>推送方式：{{ currentPushRecord.pushType === 'consultation' ? '会商推送' : '方案直推' }}</div>
                          <div v-if="currentPushRecord.pushType === 'consultation'">关联会商：{{ currentPushRecord.consultationTitle || '—' }}</div>
                          <div v-if="currentPushRecord.pushType === 'consultation'">参会专家：{{ (currentPushRecord.expertNames || []).join('、') || '—' }}</div>
                          <div>推送人：{{ currentPushRecord.pushedBy || '王立群' }} · {{ currentPushRecord.pushedAt || '—' }}</div>
                        </div>
                      </template>
                      <a-tag
                        size="mini"
                        :color="currentPushRecord.pushType === 'consultation' ? 'purple' : 'arcoblue'"
                        class="f2-pushed-selected-tag"
                      >{{ currentPushRecord.pushType === 'consultation' ? '会商推送' : '方案直推' }}</a-tag>
                    </a-tooltip>
                  </span>
                </template>
                <a-option
                  v-for="p in pushedPlansList"
                  :key="p.taskId + '::' + p.runId"
                  :value="p.taskId + '::' + p.runId"
                  :label="p.taskName + ' / ' + p.runName"
                >
                  <div class="f2-pushed-opt">
                    <div class="f2-pushed-opt-top">
                      <span class="f2-pushed-opt-name" :title="p.taskName + ' / ' + p.runName">
                        {{ p.taskName }}<span class="f2-pushed-opt-sep"> / </span><strong>{{ p.runName }}</strong>
                      </span>
                      <a-tag size="mini" :color="p.pushType === 'consultation' ? 'purple' : 'arcoblue'" class="f2-pushed-opt-tag">
                        {{ p.pushType === 'consultation' ? '会商推送' : '方案直推' }}
                      </a-tag>
                    </div>
                    <div class="f2-pushed-opt-sub">
                      <template v-if="p.pushType === 'consultation'">
                        {{ p.consultationTitle ? ('会商：' + p.consultationTitle + ' · ') : '' }}{{ p.pushedBy || '王立群' }} · {{ p.pushedAt || '—' }}
                      </template>
                      <template v-else>
                        推送人：{{ p.pushedBy || '王立群' }} · 推送时间：{{ p.pushedAt || '—' }}
                      </template>
                    </div>
                  </div>
                </a-option>
              </a-select>
              <a-cascader
                v-else
                :key="cascadeRenderKey"
                class="f2-diag-cascader"
                :model-value="cascadeValue"
                :options="cascadeOptions"
                expand-trigger="hover"
                size="small"
                placeholder="请选择预报任务及调度方案"
                @change="onTaskRunCascadeChange"
              >
                <template #label="{ data }">
                  <span class="f2-casc-label">
                    <span class="f2-casc-label-text" :title="data && data.label">{{ data && data.label }}</span>
                    <a-tag v-if="isReverseRun" size="small" color="purple" class="f2-casc-rev-tag">反算</a-tag>
                    <a-tag v-if="runStatusMeta" size="small" :color="runStatusMeta.color" class="f2-casc-status-tag">{{ runStatusMeta.label }}</a-tag>
                    <a-tag v-if="currentPushRecord" size="small" :color="currentPushRecord.pushType === 'consultation' ? 'purple' : 'arcoblue'" class="f2-casc-status-tag">{{ currentPushRecord.pushType === 'consultation' ? '会商推送' : '方案直推' }}</a-tag>
                  </span>
                </template>
                <template #option="{ data }">
                  <span class="f2-casc-opt">
                    <span class="f2-casc-opt-text">{{ data && data.label }}</span>
                    <a-tag v-if="data && (data.isReverse || (data.raw && data.raw.isReverse))" size="small" color="purple" class="f2-casc-rev-tag">反算</a-tag>
                    <a-tag v-if="data && (data.statusMeta || (data.raw && data.raw.statusMeta))" size="small" :color="(data.statusMeta || data.raw.statusMeta).color" class="f2-casc-status-tag">{{ (data.statusMeta || data.raw.statusMeta).label }}</a-tag>
                    <a-tag v-if="data && (data.pushType || (data.raw && data.raw.pushType))" size="small" :color="(data.pushType || data.raw.pushType) === 'consultation' ? 'purple' : 'arcoblue'" class="f2-casc-status-tag">{{ (data.pushType || data.raw.pushType) === 'consultation' ? '会商推送' : '方案直推' }}</a-tag>
                  </span>
                </template>
              </a-cascader>
              <a-tooltip v-if="!isIntegratedMode && isReverseRun" :content="'检出 ' + reverseIssueCounts.hard + ' 项硬不合规、' + reverseIssueCounts.deviation + ' 项工程偏离，点击执行正算圆整'" position="bottom">
                <a-button type="primary" size="small" @click="openRoundingDrawer">
                  <template #icon><icon-safe /></template>
                  正算圆整
                </a-button>
              </a-tooltip>
              <template v-if="!isIntegratedMode && run.status === 'success'">
                <a-button v-if="!isReverseRun" size="small" @click="onToolbarMoreSelect('optimize')">
                  <template #icon><icon-settings /></template>
                  优化试算
                </a-button>
                <a-button v-if="!isReverseRun" size="small" @click="onToolbarMoreSelect('reverse')">
                  <template #icon><icon-sliders /></template>
                  目标反算
                </a-button>
                <a-button v-if="!isReplayTask" size="small" @click="onToolbarMoreSelect('advice')">
                  <template #icon><icon-file /></template>
                  调度建议单
                </a-button>
                <a-button v-if="isResOnlyScope && !isReplayTask" size="small" @click="onToolbarMoreSelect('plain')">
                  <template #icon><icon-swap /></template>
                  转平原计算
                </a-button>
                <a-button v-if="(activeScope === 'coupled' || activeScope === 'plain') && !isReplayTask" size="small" @click="onToolbarMoreSelect('watershed')">
                  <template #icon><icon-swap /></template>
                  转小流域预报
                </a-button>
              </template>
            </div>
            <div v-if="isReplayTask || isIntegratedMode" class="pro-toolbar-right f2-diag-head-right">
              <a-button v-if="isIntegratedMode && isConsultationPushed" size="small" @click="openConsultDetail">
                <template #icon><icon-file /></template>
                查看会商详情
              </a-button>
              <a-button v-if="isIntegratedMode" size="small" @click="goPage('./field-warning-release.html')">
                <template #icon><icon-list /></template>
                预警发布记录
              </a-button>
              <a-button v-if="isIntegratedMode" type="primary" status="warning" size="small" @click="goWarningReleaseCreate">
                <template #icon><icon-field-warning /></template>
                发起预警发布
              </a-button>
              <a-button v-if="isReplayTask" type="outline" size="small" @click="backToReplay">
                返回洪后复盘
              </a-button>
            </div>
          </div>

          <a-tabs v-model:active-key="activeTab" class="f2-diag-tabs" :class="{ 'is-plain-flat': isPlainTab }" size="small">
            <template v-if="activeTab === 'map' || activeTab === 'reservoir' || isPlainTab || activeTab === 'snapshot'" #extra>
              <a-space size="small">
                <a-checkbox v-model="showObserved" size="small">叠加实测对比</a-checkbox>
                <span class="f2-context-label">对比方案：</span>
                <a-select
                  v-model="refRunId"
                  :options="refOptions"
                  size="small"
                  class="f2-ref-select"
                  :trigger-props="{ autoFitPopupMinWidth: true }"
                  style="width:248px;"
                />
                <a-button
                  v-if="activeTab === 'map'"
                  size="small"
                  :type="isDualCompareActive ? 'primary' : 'outline'"
                  :disabled="!canDualCompare"
                  @click="toggleDualCompareMode"
                >
                  {{ isDualCompareActive ? '退出双视口' : '双视口对比' }}
                </a-button>
                <a-button
                  v-if="!isIntegratedMode && run.status === 'success'"
                  size="small"
                  @click="goDecision"
                >
                  <template #icon><icon-flow /></template>
                  方案比选
                </a-button>
              </a-space>
            </template>

            <!-- ==================== TAB 1：态势研判（Leaflet） ==================== -->
            <a-tab-pane key="map" title="综合研判">
              <div class="f2-diag-map-grid">
                <div class="f2-leaflet-wrap" :class="{ 'is-dual': isDualCompareActive, 'is-layers-open': diagLayersOpen, 'is-cross-open': crossModal.visible && showPlainTabs, 'is-right-open': diagRightOpen }">
                  <div class="f2-leaflet-stage" :class="{ 'is-dual': isDualCompareActive }">
                    <div class="f2-leaflet-pane f2-leaflet-pane--left" :class="{ 'is-pane-right-open': diagRightOpen }">
                      <div ref="leafletMap" class="f2-leaflet-canvas"></div>
                      <div v-if="isDualCompareActive" class="f2-dual-corner-tag is-cur">{{ isObservedRef ? '预报方案' : '原方案' }}：{{ run ? run.name : '' }}</div>

                      <!-- 左侧/主视口右侧整合面板：Tab 切换（四预研判默认「四预统计」，调度优化含「方案简报 / 概览统计」） -->
                      <div v-if="diagConclusionReport || diagOverviewData || isIntegratedMode" class="f2-diag-right-stack">
                        <section
                          class="f2-diag-unified-panel"
                          :class="{ 'is-collapsed': !diagRightOpen }"
                          role="region"
                          aria-label="右侧研判信息面板"
                        >
                          <div class="f2-diag-unified-head">
                            <div class="f2-diag-unified-tabs" role="tablist">
                              <button
                                v-if="isIntegratedMode"
                                type="button"
                                role="tab"
                                class="f2-diag-unified-tab"
                                :class="{ 'is-active': diagRightTab === 'fourPre' }"
                                :aria-selected="diagRightTab === 'fourPre'"
                                @click="selectDiagRightTab('fourPre')"
                              >四预统计</button>
                              <button
                                type="button"
                                role="tab"
                                class="f2-diag-unified-tab"
                                :class="{ 'is-active': diagRightTab === 'overview' }"
                                :aria-selected="diagRightTab === 'overview'"
                                @click="selectDiagRightTab('overview')"
                              >概览统计</button>
                              <button
                                type="button"
                                role="tab"
                                class="f2-diag-unified-tab"
                                :class="{ 'is-active': diagRightTab === 'summary' }"
                                :aria-selected="diagRightTab === 'summary'"
                                @click="selectDiagRightTab('summary')"
                              >方案简报</button>
                            </div>
                            <div class="f2-diag-summary-actions">
                              <button
                                v-if="diagRightOpen && diagRightTab === 'summary' && diagConclusionReport"
                                type="button"
                                class="f2-summary-action-btn"
                                @click="copyDiagSummary(false)"
                              >{{ diagSummaryCopied ? '已复制' : '复制' }}</button>
                              <button type="button" class="f2-summary-action-btn" @click="toggleDiagRightPanel">{{ diagRightOpen ? '收起' : '展开' }}</button>
                            </div>
                          </div>

                          <!-- Tab：四预统计（预报 / 预警 / 预案，仅四预研判展示并默认选中） -->
                          <div v-if="diagRightOpen && isIntegratedMode && diagRightTab === 'fourPre'" class="f2-diag-unified-body f2-fourpre-body">
                            <section class="f2-fourpre-sec">
                              <div class="f2-fourpre-sec-head">
                                <span class="f2-fourpre-sec-title"><i></i>预报</span>
                                <span class="f2-fourpre-sec-meta">{{ fourPreStats.forecast.eventName }} · 预见期 {{ fourPreStats.forecast.leadHours }}h</span>
                                <button type="button" class="f2-fourpre-link" @click="drillToStep1('riverZone')">降雨入流</button>
                              </div>
                              <div class="f2-fourpre-grid-3">
                                <div class="f2-fourpre-kpi is-clickable" title="点击查看全市与河区降雨入流过程" @click="drillToStep1('admin')">
                                  <span class="f2-fourpre-kpi-label">预报面雨量</span>
                                  <strong class="f2-fourpre-kpi-val is-primary">{{ fourPreStats.forecast.areaRain }}<small>mm</small></strong>
                                  <span class="f2-fourpre-kpi-sub">最大 {{ fourPreStats.forecast.maxRain }} mm/h</span>
                                </div>
                                <div class="f2-fourpre-kpi is-clickable" title="点击查看产汇流洪峰过程" @click="drillToStep1('admin')">
                                  <span class="f2-fourpre-kpi-label">产汇流洪峰</span>
                                  <strong class="f2-fourpre-kpi-val is-primary">{{ fourPreStats.forecast.peakFlow }}<small>m³/s</small></strong>
                                  <span class="f2-fourpre-kpi-sub">峰现 {{ fourPreStats.forecast.peakFlowTime }}</span>
                                </div>
                                <div class="f2-fourpre-kpi is-clickable" title="点击查看总产流量与径流系数" @click="drillToStep1('admin')">
                                  <span class="f2-fourpre-kpi-label">总产流量</span>
                                  <strong class="f2-fourpre-kpi-val">{{ fourPreStats.forecast.totalVolWan }}<small>万m³</small></strong>
                                  <span class="f2-fourpre-kpi-sub">径流系数 {{ fourPreStats.forecast.runoffCoef }}</span>
                                </div>
                              </div>
                              <div class="f2-fourpre-grid-2">
                                <div class="f2-fourpre-kpi is-clickable" title="点击查看四库库区降雨入流明细" @click="drillToStep1('reservoir')">
                                  <span class="f2-fourpre-kpi-label">四库入库总来水</span>
                                  <strong class="f2-fourpre-kpi-val">{{ fourPreStats.forecast.resVolSum }}<small>万m³</small></strong>
                                  <span class="f2-fourpre-kpi-sub">合成入峰 {{ fourPreStats.forecast.resPeakSum }} m³/s</span>
                                </div>
                                <div class="f2-fourpre-kpi is-clickable" title="点击查看六大河区降雨入流明细" @click="drillToStep1('riverZone')">
                                  <span class="f2-fourpre-kpi-label">最大降雨河区</span>
                                  <strong class="f2-fourpre-kpi-val f2-fourpre-text-val is-primary">{{ fourPreStats.forecast.topZoneName }} · {{ fourPreStats.forecast.topZoneRain }}<small>mm</small></strong>
                                  <span class="f2-fourpre-kpi-sub">入流洪峰 {{ fourPreStats.forecast.topZonePeak }} m³/s</span>
                                </div>
                              </div>
                            </section>

                            <section class="f2-fourpre-sec">
                              <div class="f2-fourpre-sec-head">
                                <span class="f2-fourpre-sec-title is-warn"><i></i>预警</span>
                                <span class="f2-fourpre-sec-meta">{{ fourPreStats.warning.scopeNote }}</span>
                              </div>
                              <div class="f2-fourpre-grid-3">
                                <div class="f2-fourpre-kpi is-clickable" title="点击查看水库六维统计" @click="drillReservoirByRisk('flood')">
                                  <span class="f2-fourpre-kpi-label">水库超汛限</span>
                                  <strong class="f2-fourpre-kpi-val" :class="{ 'is-warn': fourPreStats.warning.resOverFlood > 0 }">{{ fourPreStats.warning.resOverFlood }}<small>/{{ fourPreStats.warning.resTotal }}座</small></strong>
                                  <span class="f2-fourpre-kpi-sub">超设计 {{ fourPreStats.warning.resOverDesign }} 座</span>
                                </div>
                                <div class="f2-fourpre-kpi is-clickable" title="点击筛选超警戒水位站" @click="drillToPlain('river', 'overWarn')">
                                  <span class="f2-fourpre-kpi-label">河道超警 / 超保</span>
                                  <strong class="f2-fourpre-kpi-val" :class="{ 'is-danger': fourPreStats.warning.riverOverGuar > 0, 'is-warn': fourPreStats.warning.riverOverGuar === 0 && fourPreStats.warning.riverOverWarn > 0 }">{{ fourPreStats.warning.riverOverWarn }}<small> / {{ fourPreStats.warning.riverOverGuar }} 站</small></strong>
                                  <span class="f2-fourpre-kpi-sub">共 {{ fourPreStats.warning.riverTotal }} 站</span>
                                </div>
                                <div class="f2-fourpre-kpi is-clickable" title="点击查看堤防风险" @click="drillToPlain('levee', 'all')">
                                  <span class="f2-fourpre-kpi-label">高风险堤防</span>
                                  <strong class="f2-fourpre-kpi-val" :class="{ 'is-danger': fourPreStats.warning.highRiskLeveeCount > 0 }">{{ fourPreStats.warning.highRiskLeveeCount }}<small>段</small></strong>
                                  <span class="f2-fourpre-kpi-sub">累计 {{ fourPreStats.warning.highRiskLeveeKm }} km</span>
                                </div>
                              </div>
                              <div class="f2-fourpre-impact-box">
                                <div class="f2-fourpre-impact-head">
                                  <span class="f2-fourpre-impact-title">受灾影响统计</span>
                                  <button type="button" class="f2-fourpre-link" @click="goPage('./emergency-objects.html')">应急对象</button>
                                </div>
                                <div class="f2-fourpre-grid-3">
                                  <div class="f2-fourpre-kpi" :title="fourPreStats.warning.impact.townNamesText">
                                    <span class="f2-fourpre-kpi-label">影响镇街</span>
                                    <strong class="f2-fourpre-kpi-val" :class="{ 'is-warn': fourPreStats.warning.impact.townCount > 0 }">{{ fourPreStats.warning.impact.townCount }}<small>个</small></strong>
                                  </div>
                                  <div class="f2-fourpre-kpi">
                                    <span class="f2-fourpre-kpi-label">风险易涝点</span>
                                    <strong class="f2-fourpre-kpi-val" :class="{ 'is-danger': fourPreStats.warning.impact.highFloodCount > 0 }">{{ fourPreStats.warning.impact.floodCount }}<small>处</small></strong>
                                    <span class="f2-fourpre-kpi-sub">高风险 {{ fourPreStats.warning.impact.highFloodCount }} 处</span>
                                  </div>
                                  <div class="f2-fourpre-kpi" :title="'按高程 ' + fourPreStats.warning.impact.elevText + ' 统计受影响镇街内防护对象'">
                                    <span class="f2-fourpre-kpi-label">敏感防护对象</span>
                                    <strong class="f2-fourpre-kpi-val" :class="{ 'is-danger': fourPreStats.warning.impact.keyObjTotal > 0 }">{{ fourPreStats.warning.impact.keyObjTotal }}<small>处</small></strong>
                                    <span class="f2-fourpre-kpi-sub">避灾点 {{ fourPreStats.warning.impact.shelterCount }} 处</span>
                                  </div>
                                </div>
                                <div v-if="fourPreStats.warning.impact.breakdown.length" class="f2-fourpre-impact-chips">
                                  <span v-for="item in fourPreStats.warning.impact.breakdown" :key="item.key" class="f2-fourpre-impact-chip">
                                    {{ item.label }}<b>{{ item.count }}</b>
                                  </span>
                                </div>
                              </div>
                            </section>

                            <section class="f2-fourpre-sec">
                              <div class="f2-fourpre-sec-head">
                                <span class="f2-fourpre-sec-title is-ok"><i></i>预案</span>
                                <span class="f2-fourpre-sec-meta">{{ fourPreStats.plan.seasonMode }}</span>
                                <div class="f2-fourpre-head-links">
                                  <button type="button" class="f2-fourpre-link" @click="goPage('./dispatch-parameter-schemes.html')">预案管理</button>
                                  <button type="button" class="f2-fourpre-link" @click="goPage('./forecast2-orders.html')">调令管理</button>
                                </div>
                              </div>
                              <div class="f2-fourpre-grid-3">
                                <div class="f2-fourpre-kpi">
                                  <span class="f2-fourpre-kpi-label">联合 / 单工程预案</span>
                                  <strong class="f2-fourpre-kpi-val is-primary">{{ fourPreStats.plan.jointCount }}<small> / {{ fourPreStats.plan.singleCount }}</small></strong>
                                  <span class="f2-fourpre-kpi-sub">库{{ fourPreStats.plan.resSchemeCount }}·闸{{ fourPreStats.plan.gateSchemeCount }}·泵{{ fourPreStats.plan.pumpSchemeCount }}</span>
                                </div>
                                <div class="f2-fourpre-kpi">
                                  <span class="f2-fourpre-kpi-label">关联建议单</span>
                                  <strong class="f2-fourpre-kpi-val">{{ fourPreStats.plan.adviceCount }}<small> 份</small></strong>
                                </div>
                                <div class="f2-fourpre-kpi">
                                  <span class="f2-fourpre-kpi-label">调令（生效/总）</span>
                                  <strong class="f2-fourpre-kpi-val" :class="{ 'is-ok': fourPreStats.plan.activeOrderCount > 0 }">{{ fourPreStats.plan.activeOrderCount }}<small> / {{ fourPreStats.plan.orderCount }}</small></strong>
                                </div>
                              </div>
                              <div class="f2-fourpre-plan-cur">
                                <div v-if="fourPreStats.plan.recommendedPlan" class="f2-fourpre-plan-cur-row" style="margin-bottom:6px;padding-bottom:6px;border-bottom:1px dashed var(--color-border-2);">
                                  <span class="f2-fourpre-kpi-label">智能推荐预案</span>
                                  <button
                                    type="button"
                                    class="f2-fourpre-link"
                                    style="font-weight:600;display:inline-flex;align-items:center;gap:4px;"
                                    :title="'触发命中：' + fourPreStats.plan.recommendedPlan.reasonText + '（点击查看预案详情）'"
                                    @click="goPage('./dispatch-parameter-schemes.html?scenario=' + encodeURIComponent(fourPreStats.plan.recommendedPlan.id))"
                                  >
                                    <span>{{ fourPreStats.plan.recommendedPlan.name }}</span>
                                    <a-tag size="small" color="arcoblue" style="height:18px;line-height:16px;padding:0 5px;">{{ fourPreStats.plan.recommendedPlan.version }}</a-tag>
                                  </button>
                                </div>
                                <div class="f2-fourpre-plan-cur-row">
                                  <span class="f2-fourpre-kpi-label">当前引用预案</span>
                                  <strong class="f2-fourpre-plan-name" :title="fourPreStats.plan.currentPresetName">{{ fourPreStats.plan.currentPresetName }}</strong>
                                </div>
                                <div v-if="fourPreStats.plan.reservoirItems.length" class="f2-fourpre-chip-grid">
                                  <div v-for="ri in fourPreStats.plan.reservoirItems" :key="ri.key" class="f2-fourpre-chip" :title="ri.name + '水库：' + ri.schemeName">
                                    <span>{{ ri.name }}</span>
                                    <b>{{ ri.modeLabel }}</b>
                                  </div>
                                </div>
                              </div>
                            </section>
                          </div>

                          <!-- Tab：方案简报 -->
                          <div v-else-if="diagRightOpen && diagRightTab === 'summary' && diagConclusionReport" class="f2-diag-unified-body f2-diag-summary-body">
                            <p class="f2-diag-summary-lead">{{ diagConclusionReport.leadLine }}</p>
                            <div v-for="sec in diagConclusionReport.sections" :key="sec.title" class="f2-diag-summary-sec">
                              <div class="f2-diag-summary-sec-title">{{ sec.title }}</div>
                              <div v-for="(line, li) in sec.lines" :key="li" class="f2-diag-summary-line">
                                <span v-for="(pt, pi) in line.parts" :key="pi" :class="pt.tone ? ('f2-brief-tone is-' + pt.tone) : ''">{{ pt.text }}</span>
                              </div>
                            </div>
                          </div>

                          <!-- Tab：概览统计 -->
                          <div v-else-if="diagRightOpen && diagRightTab === 'overview' && diagOverviewData" class="f2-diag-unified-body f2-overview-body">
                            <div class="f2-ov-time-bar">
                              <span>{{ (task.t0 || '—').slice(0, 16) }} 起报</span>
                            </div>
                            <div class="f2-ov-rain">
                              <span title="起报前24小时全市面雨量，原型采用模拟历史过程"><i class="pro-fa-icon fa-sharp fa-light fa-cloud-rain" aria-hidden="true"></i>前24h（模拟） <strong>{{ diagOverviewData.historyRain }}</strong> mm</span>
                              <span><i class="pro-fa-icon fa-sharp fa-light fa-cloud-showers" aria-hidden="true"></i>预报{{ task.leadHours }}h面雨量 <strong>{{ diagOverviewData.areaRain }}</strong> mm</span>
                            </div>
                            <forecast2-g2-chart v-if="overviewRainSpec" :spec="overviewRainSpec" :height="88" aria-label="历史和预报逐小时面雨量柱状图（mm）" />
                            <section v-if="showReservoirTabs" class="f2-ov-sec">
                              <div class="f2-ov-heading">
                                <b class="is-clickable" title="点击进入水库调度六维统计" @click="drillReservoirByRisk('all')">水库水情 <small>{{ isOverviewFrame ? '预见期最高水位 (m)' : (curFrameTime.short + ' 水位 (m)') }}</small></b>
                                <span class="is-clickable" title="点击查看超汛限水库" @click="drillReservoirByRisk('flood')">超汛限 <strong :class="{ 'is-warn': diagOverviewData.flood }">{{ diagOverviewData.flood }}</strong> 座</span>
                                <span class="is-clickable" title="点击查看超设计水库" @click="drillReservoirByRisk('design')">其中超设计 <strong :class="{ 'is-danger': diagOverviewData.design }">{{ diagOverviewData.design }}</strong> 座</span>
                              </div>
                              <div class="f2-ov-peaks" aria-label="水库最高水位">
                                <div
                                  v-for="pk in diagOverviewData.peaks"
                                  :key="pk.key"
                                  class="f2-ov-peak-card is-clickable"
                                  :class="[pk.riskStatus === '超设计' ? 'is-danger-card' : pk.riskStatus === '超汛限' ? 'is-warn-card' : '', (mapPopup && mapPopup.kind === 'reservoir' && mapPopup.key === pk.key) ? 'is-selected-card' : '']"
                                  :title="pk.fullName + (isOverviewFrame ? '预见期最高水位 ' : (' ' + curFrameTime.short + ' 水位 ')) + pk.level + ' m（' + pk.riskStatus + '）· 最大出库 ' + pk.outflowText + ' m³/s（' + pk.outflowStatus + '）· 建议：' + pk.adviceAction + '，点击打开站点研判弹窗'"
                                  @click="openMapPopup('reservoir', pk.key, false)"
                                >
                                  <div class="f2-ov-peak-top">
                                    <span class="f2-ov-peak-name">{{ pk.name }}</span>
                                    <span class="f2-ov-peak-badge" :class="'is-' + pk.levelTone">{{ pk.riskStatus }}</span>
                                  </div>
                                  <strong class="f2-ov-peak-val">{{ pk.level }}<small>m</small></strong>
                                  <div class="f2-ov-peak-outflow">
                                    <span>出 {{ pk.outflowText }}</span>
                                    <span class="f2-ov-peak-badge" :class="pk.outflowOver ? 'is-danger' : 'is-ok'">{{ pk.outflowStatus }}</span>
                                  </div>
                                  <span class="f2-ov-peak-advice" :class="'is-' + pk.adviceTone">{{ pk.adviceAction }}</span>
                                </div>
                              </div>
                            </section>
                            <section v-if="showPlainTabs" class="f2-ov-sec">
                              <div class="f2-ov-heading">
                                <b class="is-clickable" title="点击进入平原调度河道水位站列表" @click="drillToPlain('river', 'all')">河道水情 <small>{{ isOverviewFrame ? '预见期最高水位 (m)' : (curFrameTime.short + ' 水位 (m)') }}</small></b>
                                <span class="is-clickable" title="点击筛选超警戒及以上水位站" @click="drillToPlain('river', 'overWarn')">超警戒 <strong :class="{ 'is-warn': diagOverviewData.warn }">{{ diagOverviewData.warn }}</strong> 站</span>
                                <span class="is-clickable" title="点击筛选超保证水位站" @click="drillToPlain('river', '超保证')">其中超保证 <strong :class="{ 'is-danger': diagOverviewData.guar }">{{ diagOverviewData.guar }}</strong> 站</span>
                              </div>
                              <div class="f2-ov-river-grid" aria-label="重点关注河道水位站">
                                <div
                                  v-for="st in diagOverviewData.riverPeaks"
                                  :key="st.key"
                                  class="f2-ov-river-card is-clickable"
                                  :class="[st.status === '超保证' ? 'is-danger-card' : st.status === '超警戒' ? 'is-warn-card' : '', (mapPopup && mapPopup.kind === 'river' && mapPopup.key === st.key) ? 'is-selected-card' : '']"
                                  :title="st.name + (isOverviewFrame ? '预见期最高水位 ' : (' ' + curFrameTime.short + ' 水位 ')) + st.level + ' m（警戒 ' + (st.warn != null ? st.warn + 'm' : '—') + ' / 保证 ' + (st.ensure != null ? st.ensure + 'm' : '—') + '），点击打开站点研判弹窗'"
                                  @click="openMapPopup('river', st.key, false)"
                                >
                                  <span class="f2-ov-river-name">{{ st.shortName }}</span>
                                  <strong class="f2-ov-river-val">{{ st.level }}</strong>
                                </div>
                              </div>
                            </section>
                            <section v-if="showPlainTabs" class="f2-ov-sec f2-ov-levee">
                              <div class="f2-ov-heading">
                                <b class="is-clickable" title="点击进入平原调度堤防风险段列表" @click="drillToPlain('levee', 'all')">堤防风险</b>
                                <span class="f2-ov-time">{{ isOverviewFrame ? '预见期最高水位' : curFrameTime.short }}</span>
                                <span class="is-clickable" title="点击查看全部堤防风险段" @click="drillToPlain('levee', 'all')">共 {{ leveeSummary.count }} 段 · {{ leveeSummary.length }} km</span>
                              </div>
                              <div class="f2-ov-grades">
                                <div
                                  v-for="grade in leveeSummary.grades"
                                  :key="grade.name"
                                  class="is-clickable"
                                  :title="grade.rule + '，点击筛选「' + grade.name + '」堤段'"
                                  @click="drillToPlain('levee', grade.name)"
                                >
                                  <span><i :style="{background: grade.color}"></i>{{ grade.name }}</span>
                                  <span><strong>{{ grade.count }}</strong> 段</span>
                                  <span>{{ grade.length }} km</span>
                                </div>
                              </div>
                            </section>
                            <section class="f2-ov-sec f2-ov-dispatch">
                              <div class="f2-ov-heading">
                                <b class="is-clickable" @click="showPlainTabs ? drillToPlain('gate', 'all') : drillToReservoir('', 'both', 'table')">调度概况</b>
                                <span v-if="playStep > 0" class="f2-ov-time">预报时刻 {{ curFrameTime.short }}</span>
                              </div>
                              <div class="f2-ov-metrics" :class="{ 'is-plain': showPlainTabs }">
                                <div
                                  v-for="item in dispatchOverview"
                                  :key="item.label"
                                  class="is-clickable"
                                  :title="item.title"
                                  @click="drillDispatchMetric(item)"
                                >
                                  <span>{{ item.label }}</span>
                                  <div><strong>{{ item.value }}</strong><small>{{ item.unit }}</small></div>
                                </div>
                              </div>
                            </section>
                          </div>
                        </section>
                      </div>
                    </div>

                    <div v-if="isDualCompareActive" class="f2-leaflet-pane f2-leaflet-pane--right" :class="{ 'is-pane-right-open': refDiagRightOpen }">
                      <div ref="leafletCompareMap" class="f2-leaflet-canvas"></div>
                      <div class="f2-dual-corner-tag" :class="isObservedRef ? 'is-obs' : 'is-ref'">
                        {{ isObservedRef ? ('历史实况：' + (observedRun ? observedRun.windowLabel : '')) : ('对比方案：' + (refRun ? refRun.name : '')) }}
                      </div>
                      <div v-if="isDualObsBeyondHorizon" class="f2-dual-obs-freeze-tip" role="status">
                        <span>当前 {{ curFrameTime.short }}（+{{ curFrameTime.relHour }}h）超出实测到报（截至 +{{ observedBundle.obsHorizon }}h），右侧定格实测末帧</span>
                      </div>

                      <!-- 右侧对比视口整合面板：Tab 切换「简报 / 概览统计」 -->
                      <div v-if="refDiagConclusionReport || refDiagOverviewData" class="f2-diag-right-stack">
                        <section
                          class="f2-diag-unified-panel"
                          :class="{ 'is-collapsed': !refDiagRightOpen }"
                          role="region"
                          :aria-label="isObservedRef ? '历史实况信息面板' : '对比方案信息面板'"
                        >
                          <div class="f2-diag-unified-head">
                            <div class="f2-diag-unified-tabs" role="tablist">
                              <button
                                v-if="refDiagConclusionReport"
                                type="button"
                                role="tab"
                                class="f2-diag-unified-tab"
                                :class="{ 'is-active': refDiagRightTab === 'summary' }"
                                :aria-selected="refDiagRightTab === 'summary'"
                                @click="selectRefDiagRightTab('summary')"
                              >{{ isObservedRef ? '实况简报' : '方案简报' }}</button>
                              <button
                                v-if="refDiagOverviewData"
                                type="button"
                                role="tab"
                                class="f2-diag-unified-tab"
                                :class="{ 'is-active': refDiagRightTab === 'overview' }"
                                :aria-selected="refDiagRightTab === 'overview'"
                                @click="selectRefDiagRightTab('overview')"
                              >{{ isObservedRef ? '实况概览' : '概览统计' }}</button>
                            </div>
                            <div class="f2-diag-summary-actions">
                              <button
                                v-if="refDiagRightOpen && refDiagRightTab === 'summary' && refDiagConclusionReport"
                                type="button"
                                class="f2-summary-action-btn"
                                @click="copyDiagSummary(true)"
                              >{{ refDiagSummaryCopied ? '已复制' : '复制' }}</button>
                              <button type="button" class="f2-summary-action-btn" @click="toggleRefDiagRightPanel">{{ refDiagRightOpen ? '收起' : '展开' }}</button>
                            </div>
                          </div>

                          <div v-if="refDiagRightOpen && refDiagRightTab === 'summary' && refDiagConclusionReport" class="f2-diag-unified-body f2-diag-summary-body">
                            <p class="f2-diag-summary-lead">{{ refDiagConclusionReport.leadLine }}</p>
                            <div v-for="sec in refDiagConclusionReport.sections" :key="sec.title" class="f2-diag-summary-sec">
                              <div class="f2-diag-summary-sec-title">{{ sec.title }}</div>
                              <div v-for="(line, li) in sec.lines" :key="li" class="f2-diag-summary-line">
                                <span v-for="(pt, pi) in line.parts" :key="pi" :class="pt.tone ? ('f2-brief-tone is-' + pt.tone) : ''">{{ pt.text }}</span>
                              </div>
                            </div>
                          </div>

                          <div v-else-if="refDiagRightOpen && refDiagRightTab === 'overview' && refDiagOverviewData" class="f2-diag-unified-body f2-overview-body">
                            <div class="f2-ov-time-bar">
                              <span>{{ isObservedRef ? ('实测 0~' + (observedBundle && observedBundle.obsHorizon != null ? observedBundle.obsHorizon : 0) + 'h') : (((refTask && refTask.t0) || '—').slice(0, 16) + ' 起报') }}</span>
                            </div>
                            <div class="f2-ov-rain">
                              <span title="起报前24小时全市面雨量，原型采用模拟历史过程"><i class="pro-fa-icon fa-sharp fa-light fa-cloud-rain" aria-hidden="true"></i>前24h（模拟） <strong>{{ refDiagOverviewData.historyRain }}</strong> mm</span>
                              <span><i class="pro-fa-icon fa-sharp fa-light fa-cloud-showers" aria-hidden="true"></i>{{ isObservedRef ? ('实测' + (observedBundle && observedBundle.obsHorizon != null ? observedBundle.obsHorizon : 0) + 'h面雨量') : ('预报' + ((refTask && refTask.leadHours) || task.leadHours) + 'h面雨量') }} <strong>{{ refDiagOverviewData.areaRain }}</strong> mm</span>
                            </div>
                            <forecast2-g2-chart v-if="refOverviewRainSpec" :spec="refOverviewRainSpec" :height="88" aria-label="对比方案逐小时面雨量柱状图（mm）" />
                            <section v-if="showReservoirTabs" class="f2-ov-sec">
                              <div class="f2-ov-heading">
                                <b>水库水情 <small>{{ isOverviewFrame ? '预见期最高水位 (m)' : (curFrameTime.short + ' 水位 (m)') }}</small></b>
                                <span>超汛限 <strong :class="{ 'is-warn': refDiagOverviewData.flood }">{{ refDiagOverviewData.flood }}</strong> 座</span>
                                <span>其中超设计 <strong :class="{ 'is-danger': refDiagOverviewData.design }">{{ refDiagOverviewData.design }}</strong> 座</span>
                              </div>
                              <div class="f2-ov-peaks" aria-label="对比方案水库最高水位">
                                <div
                                  v-for="pk in refDiagOverviewData.peaks"
                                  :key="pk.key"
                                  class="f2-ov-peak-card"
                                  :class="[pk.riskStatus === '超设计' ? 'is-danger-card' : pk.riskStatus === '超汛限' ? 'is-warn-card' : '']"
                                  :title="pk.fullName + (isOverviewFrame ? '预见期最高水位 ' : (' ' + curFrameTime.short + ' 水位 ')) + pk.level + ' m（' + pk.riskStatus + '）· 最大出库 ' + pk.outflowText + ' m³/s（' + pk.outflowStatus + '）· 建议：' + pk.adviceAction"
                                >
                                  <div class="f2-ov-peak-top">
                                    <span class="f2-ov-peak-name">{{ pk.name }}</span>
                                    <span class="f2-ov-peak-badge" :class="'is-' + pk.levelTone">{{ pk.riskStatus }}</span>
                                  </div>
                                  <strong class="f2-ov-peak-val">{{ pk.level }}<small>m</small></strong>
                                  <div class="f2-ov-peak-outflow">
                                    <span>出 {{ pk.outflowText }}</span>
                                    <span class="f2-ov-peak-badge" :class="pk.outflowOver ? 'is-danger' : 'is-ok'">{{ pk.outflowStatus }}</span>
                                  </div>
                                  <span class="f2-ov-peak-advice" :class="'is-' + pk.adviceTone">{{ pk.adviceAction }}</span>
                                </div>
                              </div>
                            </section>
                            <section v-if="showPlainTabs" class="f2-ov-sec">
                              <div class="f2-ov-heading">
                                <b>河道水情 <small>{{ isOverviewFrame ? '预见期最高水位 (m)' : (curFrameTime.short + ' 水位 (m)') }}</small></b>
                                <span>超警戒 <strong :class="{ 'is-warn': refDiagOverviewData.warn }">{{ refDiagOverviewData.warn }}</strong> 站</span>
                                <span>其中超保证 <strong :class="{ 'is-danger': refDiagOverviewData.guar }">{{ refDiagOverviewData.guar }}</strong> 站</span>
                              </div>
                              <div class="f2-ov-river-grid" aria-label="对比方案重点河道水位站">
                                <div
                                  v-for="st in refDiagOverviewData.riverPeaks"
                                  :key="st.key"
                                  class="f2-ov-river-card"
                                  :class="[st.status === '超保证' ? 'is-danger-card' : st.status === '超警戒' ? 'is-warn-card' : '']"
                                  :title="st.name + (isOverviewFrame ? '预见期最高水位 ' : (' ' + curFrameTime.short + ' 水位 ')) + st.level + ' m（警戒 ' + (st.warn != null ? st.warn + 'm' : '—') + ' / 保证 ' + (st.ensure != null ? st.ensure + 'm' : '—') + '）'"
                                >
                                  <span class="f2-ov-river-name">{{ st.shortName }}</span>
                                  <strong class="f2-ov-river-val">{{ st.level }}</strong>
                                </div>
                              </div>
                            </section>
                            <section v-if="showPlainTabs" class="f2-ov-sec f2-ov-levee">
                              <div class="f2-ov-heading">
                                <b>堤防风险</b>
                                <span class="f2-ov-time">{{ isOverviewFrame ? '预见期最高水位' : curFrameTime.short }}</span>
                                <span>共 {{ refLeveeSummary.count }} 段 · {{ refLeveeSummary.length }} km</span>
                              </div>
                              <div class="f2-ov-grades">
                                <div
                                  v-for="grade in refLeveeSummary.grades"
                                  :key="grade.name"
                                  :title="grade.rule"
                                >
                                  <span><i :style="{background: grade.color}"></i>{{ grade.name }}</span>
                                  <span><strong>{{ grade.count }}</strong> 段</span>
                                  <span>{{ grade.length }} km</span>
                                </div>
                              </div>
                            </section>
                            <section class="f2-ov-sec f2-ov-dispatch">
                              <div class="f2-ov-heading">
                                <b>{{ isObservedRef ? '实况概况' : '调度概况' }}</b>
                                <span v-if="playStep > 0" class="f2-ov-time">{{ isObservedRef ? '实测时刻 ' : '预报时刻 ' }}{{ (isObservedRef && isDualObsBeyondHorizon && observedBundle) ? (observedBundle.obsEndShort + '（末帧）') : curFrameTime.short }}</span>
                              </div>
                              <div class="f2-ov-metrics" :class="{ 'is-plain': showPlainTabs }">
                                <div
                                  v-for="item in refDispatchOverview"
                                  :key="item.label"
                                  :title="item.title"
                                >
                                  <span>{{ item.label }}</span>
                                  <div><strong>{{ item.value }}</strong><small>{{ item.unit }}</small></div>
                                </div>
                              </div>
                            </section>
                          </div>
                        </section>
                      </div>
                    </div>
                  </div>

                  <!-- 左侧竖向叠加区：左下「图层」（自适应高度，不遮挡地图左上区域） -->
                  <div class="f2-diag-left-stack">
                    <!-- 图层抽屉面板（进入页面默认展开，不收起右侧面板） -->
                    <div v-if="diagLayersOpen" class="f2-map-dock f2-map-layers-panel">
                      <div class="f2-map-panel-head f2-map-panel-head--flex">
                        <span>图层</span>
                        <button type="button" class="f2-layer-all-btn" @click="toggleAllDiagLayers">{{ diagLayerToggleText }}</button>
                      </div>
                      <div class="f2-map-panel-body">
                        <div class="f2-map-layer-grid">
                          <label v-for="item in diagLayerItems" :key="item.key" class="f2-map-layer-chk">
                            <input type="checkbox" v-model="layers[item.key]" :disabled="isDiagLayerDisabled(item.key)" @change="onDiagLayerToggle(item.key)" />
                            <span class="f2-layer-name">
                              <span v-if="item.icon" class="f2-layer-icon" :class="item.iconClass" v-html="layerIconSvg(item.key)"></span>
                              {{ item.label }}
                            </span>
                          </label>
                        </div>
                        <div class="f2-map-layer-panel-switch">
                          <span>站点信息面板</span>
                          <a-switch v-model="diagShowInfoPanels" size="small" @change="renderLeafletOverlays" />
                        </div>
                        <div class="f2-map-layer-panel-switch">
                          <span>调度建议显示</span>
                          <a-switch v-model="diagShowDispatchAdvice" size="small" @change="renderLeafletOverlays" />
                        </div>
                      </div>
                    </div>
                  </div>

                  <!-- 底图切换面板 -->
                  <div v-if="diagMapPanel === 'base'" class="f2-map-panel">
                    <div class="f2-map-panel-head">底图</div>
                    <div class="f2-map-panel-body f2-map-base-list">
                      <button type="button" :class="{ 'is-on': basemap === 'basic' }" @click="setBasemap('basic')">基础地图</button>
                      <button type="button" :class="{ 'is-on': basemap === 'satellite' }" @click="setBasemap('satellite')">卫星地图</button>
                    </div>
                  </div>

                  <!-- 测距 / 测面工具面板 -->
                  <div v-if="diagMapPanel === 'tools'" class="f2-map-panel">
                    <div class="f2-map-panel-head">工具</div>
                    <div class="f2-map-panel-body">
                      <div class="f2-map-measure">
                        <button type="button" :class="{ 'is-on': diagMeasureMode === 'line' }" @click="startDiagMeasure('line')">测距</button>
                        <button type="button" :class="{ 'is-on': diagMeasureMode === 'area' }" @click="startDiagMeasure('area')">测面</button>
                        <button type="button" @click="clearDiagMeasure">清除</button>
                      </div>
                      <p v-if="diagMeasureHint" class="f2-map-measure-result">{{ diagMeasureHint }}</p>
                    </div>
                  </div>

                  <!-- 协同图例面板（勾选图层联动展开） -->
                  <div v-if="diagLegendOpen" class="f2-map-panel f2-map-legend-panel">
                    <div class="f2-map-panel-head">图例</div>
                    <div class="f2-map-panel-body f2-map-legend-list">
                      <div v-if="layers.reservoir" class="f2-legend-group">
                        <div class="f2-legend-row"><span class="f2-layer-name"><span class="f2-layer-icon is-res" v-html="layerIconSvg('reservoir')"></span>重点水库</span></div>
                        <div class="f2-legend-row"><span class="f2-legend-dot" style="background:#F53F3F;"></span>超设计水位 ({{ legendCounts.res.overDesign }})</div>
                        <div class="f2-legend-row"><span class="f2-legend-dot" style="background:#F7BA1E;"></span>超汛限水位 ({{ legendCounts.res.overFlood }})</div>
                        <div class="f2-legend-row"><span class="f2-legend-dot" style="background:#009A29;"></span>正常 ({{ legendCounts.res.normal }})</div>
                      </div>
                      <div v-if="layers.river && showPlainTabs" class="f2-legend-group">
                        <div class="f2-legend-row"><span class="f2-layer-name"><span class="f2-layer-icon is-river" v-html="layerIconSvg('river')"></span>河道站</span></div>
                        <div class="f2-legend-row"><span class="f2-legend-dot" style="background:#F53F3F;"></span>超保证 ({{ legendCounts.river.overEnsure }})</div>
                        <div class="f2-legend-row"><span class="f2-legend-dot" style="background:#F7BA1E;"></span>超警戒 ({{ legendCounts.river.overWarn }})</div>
                        <div class="f2-legend-row"><span class="f2-legend-dot" style="background:#009A29;"></span>正常 ({{ legendCounts.river.normal }})</div>
                      </div>
                      <div v-if="layers.levee && showPlainTabs" class="f2-legend-group">
                        <div class="f2-legend-row"><span class="f2-layer-name"><span class="f2-layer-icon is-levee" v-html="layerIconSvg('levee')"></span>堤防</span></div>
                        <div v-for="grade in leveeSummary.grades" :key="grade.name" class="f2-legend-row">
                          <span class="f2-legend-line" :style="{ borderTopColor: grade.color, borderTopStyle: 'dashed' }"></span>
                          {{ grade.name }}（{{ grade.rule }}） ({{ grade.count }})
                        </div>
                      </div>
                      <div v-if="layers.gate && showPlainTabs" class="f2-legend-group">
                        <div class="f2-legend-row"><span class="f2-layer-name"><span class="f2-layer-icon is-gate" v-html="layerIconSvg('gate')"></span>重点水闸</span></div>
                        <div class="f2-legend-row"><span class="f2-legend-dot" style="background:#009A29;"></span>开闸 ({{ legendCounts.gate.open }})</div>
                        <div class="f2-legend-row"><span class="f2-legend-dot" style="background:#3491FA;"></span>关闸 ({{ legendCounts.gate.close }})</div>
                      </div>
                      <div v-if="layers.pump && showPlainTabs" class="f2-legend-group">
                        <div class="f2-legend-row"><span class="f2-layer-name"><span class="f2-layer-icon is-pump" v-html="layerIconSvg('pump')"></span>重点泵站</span></div>
                        <div class="f2-legend-row"><span class="f2-legend-dot" style="background:#009A29;"></span>运行 ({{ legendCounts.pump.run }})</div>
                        <div class="f2-legend-row"><span class="f2-legend-dot" style="background:#3491FA;"></span>停运 ({{ legendCounts.pump.stop }})</div>
                      </div>
                      <div v-if="layers.tide && showPlainTabs" class="f2-legend-group">
                        <div class="f2-legend-row"><span class="f2-layer-name"><span class="f2-layer-icon is-tide" v-html="layerIconSvg('tide')"></span>潮位站</span></div>
                        <div class="f2-legend-row"><span class="f2-legend-dot" style="background:#0FC6C2;"></span>可自排 ({{ legendCounts.tide.hasDrain }})</div>
                        <div class="f2-legend-row"><span class="f2-legend-dot" style="background:#FF7D00;"></span>顶托 ({{ legendCounts.tide.noDrain }})</div>
                      </div>
                      <div v-if="layers.rainGrid || layers.contour" class="f2-legend-group f2-legend-group--wide">
                        <div class="f2-legend-row f2-legend-rain-title">降雨等级（mm）</div>
                        <div class="f2-legend-rain-grid">
                          <div v-for="rg in rainfallLegendItems" :key="rg.label" class="f2-legend-row">
                            <span class="f2-legend-swatch" :style="{ background: rg.color, borderColor: rg.color }"></span>{{ rg.label }}
                          </div>
                        </div>
                      </div>
                    </div>
                  </div>

                  <!-- 右下角无蒙层干支流纵剖面浮窗（参照站点浮窗样式，默认展开，底部播放条可直接驱动实时演进） -->
                  <div v-if="showPlainTabs && crossModal.visible && bundle" class="f2-corner-pop f2-diag-cross-pop" role="region" aria-label="干支流沿程纵剖面浮窗">
                    <div class="f2-nonblock-popup-head f2-corner-pop-head">
                      <div class="f2-corner-pop-title">
                        <span>干支流沿程纵剖面</span>
                        <a-radio-group v-model="crossModal.branch" type="button" size="mini">
                          <a-radio value="yaojiang">姚江干流</a-radio>
                          <a-radio value="houqing">北排水路</a-radio>
                          <a-radio value="xihenghe">西横河</a-radio>
                        </a-radio-group>
                      </div>
                      <a-button size="mini" type="text" @click="crossModal.visible = false">收起</a-button>
                    </div>
                    <div class="f2-corner-pop-body f2-cross-pop-body">
                      <div v-if="profileSummary" class="f2-cross-summary-bar">
                        <div class="f2-cross-summary-left">
                          <template v-if="profileSummary.isOverview">
                            <span>沿程最高：<strong>{{ profileSummary.peakName }} {{ profileSummary.peakVal.toFixed(2) }}m</strong></span>
                            <span class="f2-cross-badge" :class="'is-' + profileSummary.peakStatusColor">{{ profileSummary.peakStatus }}</span>
                            <span>最小超高 <strong>{{ profileSummary.minFreeboard.toFixed(2) }}m</strong></span>
                          </template>
                          <template v-else>
                            <span>当前最高：<strong>{{ profileSummary.peakName }} {{ profileSummary.peakVal.toFixed(2) }}m</strong></span>
                            <span class="f2-cross-badge" :class="'is-' + profileSummary.peakStatusColor">{{ profileSummary.peakStatus }}</span>
                            <span :class="profileSummary.deltaClass">较起报 {{ profileSummary.peakDeltaText }}</span>
                          </template>
                        </div>
                        <div class="f2-cross-summary-right">
                          <span class="f2-cross-stat-dot"><i style="background:#F53F3F;"></i>超保 <strong>{{ profileSummary.overEnsure }}</strong></span>
                          <span class="f2-cross-stat-dot"><i style="background:#FF7D00;"></i>超警 <strong>{{ profileSummary.overWarn }}</strong></span>
                          <span class="f2-cross-stat-dot"><i style="background:#009A29;"></i>正常 <strong>{{ profileSummary.normal }}</strong></span>
                        </div>
                      </div>
                      <forecast2-g2-chart
                        :spec="profileChartSpec"
                        :height="152"
                        :clickable="true"
                        aria-label="干支流沿程纵剖面图"
                        @element-click="onProfileElementClick"
                        @plot-click="onProfilePlotClick"
                      />
                      <div v-if="profileRows.length" class="f2-cross-axis" role="list">
                        <button
                          v-for="row in profileRows"
                          :key="row.label"
                          type="button"
                          :disabled="!(row.queryKey || row.stationKey)"
                          :title="(row.queryKey || row.stationKey) ? ('点击查询水位站：' + row.label) : ''"
                          @click="(row.queryKey || row.stationKey) && openMapPopup('river', row.queryKey || row.stationKey, false)"
                        >{{ row.label }}</button>
                      </div>
                    </div>
                  </div>

                  <!-- 嵌入式底部工具条 -->
                  <div class="f2-map-bottom-bar">
                    <div class="f2-map-toolbar" role="toolbar" aria-label="态势地图工具条">
                      <button type="button" :class="{ 'is-on': diagLayersOpen }" @click="toggleDiagMapPanel('layers')"><i class="pro-fa-icon fa-sharp fa-light fa-layer-group"></i><span>图层</span></button>
                      <button type="button" :class="{ 'is-on': diagMapPanel === 'base' }" @click="toggleDiagMapPanel('base')"><i class="pro-fa-icon fa-sharp fa-light fa-map"></i><span>底图</span></button>
                      <button type="button" :class="{ 'is-on': diagMapPanel === 'tools' }" @click="toggleDiagMapPanel('tools')"><i class="pro-fa-icon fa-sharp fa-light fa-ruler-combined"></i><span>工具</span></button>
                      <button v-if="showPlainTabs" type="button" :class="{ 'is-on': crossModal.visible }" @click="openCrossModal"><i class="pro-fa-icon fa-sharp fa-light fa-chart-area"></i><span>纵剖面</span></button>
                      <button type="button" @click="resetMapView"><i class="pro-fa-icon fa-sharp fa-light fa-rotate-left"></i><span>复位</span></button>
                      <button type="button" :class="{ 'is-on': diagLegendOpen }" @click="toggleDiagMapPanel('legend')"><i class="pro-fa-icon fa-sharp fa-light fa-list"></i><span>图例</span></button>
                    </div>
                  </div>
                </div>
              </div>
            </a-tab-pane>

            <!-- ==================== TAB 1.5：降雨入流（参考专家模式降雨入流试算数据） ==================== -->
            <a-tab-pane key="runoff" title="降雨入流">
              <div style="padding:12px 16px;">
                <div style="display:flex;align-items:center;justify-content:flex-start;gap:10px;flex-wrap:wrap;margin-bottom:10px;">
                  <a-radio-group :model-value="step1Cat" type="button" size="small" @change="switchStep1Cat">
                    <a-radio value="riverZone">河区 ({{ step1AllGroups.riverZone.length }})</a-radio>
                    <a-radio value="admin">行政区划 ({{ step1AllGroups.admin.length }})</a-radio>
                    <a-radio value="reservoir">水库库区 ({{ step1AllGroups.reservoir.length }})</a-radio>
                  </a-radio-group>
                  <a-select
                    :model-value="step1ActiveItem ? step1ActiveItem.key : step1SelectedKey"
                    size="small"
                    style="width:190px;"
                    :options="step1ActiveRows.map(x => ({ label: x.name, value: x.key }))"
                    @change="(v) => step1SelectedKey = v"
                  />
                </div>

                <div v-if="step1ActiveItem" class="f2-expert-stat-row" style="margin-bottom:10px;">
                  <div class="f2-expert-stat-card">
                    <span class="f2-sub-meta">累计面雨量</span>
                    <strong>{{ step1ActiveItem.rainTotal }} mm</strong>
                    <span class="f2-sub-meta">权重 ×{{ step1ActiveItem.coef.toFixed(2) }}</span>
                  </div>
                  <div class="f2-expert-stat-card">
                    <span class="f2-sub-meta">最大小时雨强</span>
                    <strong>{{ step1ActiveItem.maxRain }} mm/h</strong>
                    <span class="f2-sub-meta">{{ step1ActiveItem.maxRainTime }}</span>
                  </div>
                  <div class="f2-expert-stat-card">
                    <span class="f2-sub-meta">产汇流洪峰</span>
                    <strong style="color:#b7791f;">{{ step1ActiveItem.peakFlow }} m³/s</strong>
                    <span class="f2-sub-meta">{{ step1ActiveItem.peakFlowTime }}</span>
                  </div>
                  <div class="f2-expert-stat-card">
                    <span class="f2-sub-meta">{{ step1Cat === 'reservoir' ? '总入库水量' : '总产流量' }}</span>
                    <strong style="color:#165DFF;">{{ step1ActiveItem.totalVolWan }} 万m³</strong>
                    <span class="f2-sub-meta">面积 {{ step1ActiveItem.areaKm2 }} km²</span>
                  </div>
                </div>

                <div v-if="step1RainFlowSpec" class="f2-expert-chart-card" style="margin-bottom:12px;">
                  <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;flex-wrap:wrap;font-size:12px;margin-bottom:4px;">
                    <a-space size="small">
                      <strong>{{ step1ActiveItem ? step1ActiveItem.name : '' }} · 降雨与产汇流</strong>
                      <span class="f2-expert-chart-legend">
                        <span class="f2-expert-chart-legend-item"><i style="display:inline-block;width:9px;height:9px;border-radius:50%;background:#C9A90C;"></i>流量(m³/s)</span>
                        <span class="f2-expert-chart-legend-item"><i style="display:inline-block;width:12px;height:8px;border-radius:2px;background:#1AE5EC;"></i>雨量(mm)</span>
                      </span>
                    </a-space>
                  </div>
                  <forecast2-g2-chart :spec="step1RainFlowSpec" :height="235" aria-label="区域降雨入流过程图" />
                </div>

                <a-table
                  :data="step1PagedRows"
                  :bordered="true"
                  :pagination="false"
                  size="small"
                  row-key="key"
                  :row-class="(rec) => rec.key === (step1ActiveItem && step1ActiveItem.key) ? 'f2-table-active-row' : ''"
                  @row-click="selectStep1Row"
                >
                  <template #columns>
                    <a-table-column title="库区 / 区域" data-index="name" :width="130">
                      <template #cell="{ record }"><a-link style="white-space:nowrap;">{{ record.name }}</a-link></template>
                    </a-table-column>
                    <a-table-column title="权重" :width="70">
                      <template #cell="{ record }"><span style="white-space:nowrap;">{{ record.coef.toFixed(2) }}</span></template>
                    </a-table-column>
                    <a-table-column title="面雨量" :width="95">
                      <template #cell="{ record }"><strong style="white-space:nowrap;">{{ record.rainTotal }}mm</strong></template>
                    </a-table-column>
                    <a-table-column title="最大雨强" :width="100">
                      <template #cell="{ record }"><span style="white-space:nowrap;">{{ record.maxRain }}mm/h</span></template>
                    </a-table-column>
                    <a-table-column title="入流洪峰" :width="105">
                      <template #cell="{ record }"><strong style="color:#b7791f;white-space:nowrap;">{{ record.peakFlow }}m³/s</strong></template>
                    </a-table-column>
                    <a-table-column title="峰现时间" :width="110">
                      <template #cell="{ record }"><span style="white-space:nowrap;">{{ record.peakFlowTime }}</span></template>
                    </a-table-column>
                    <a-table-column title="总量" :width="100">
                      <template #cell="{ record }"><span style="white-space:nowrap;">{{ record.totalVolWan }}万m³</span></template>
                    </a-table-column>
                  </template>
                </a-table>
                <div v-if="step1ActiveRows.length > 6" style="display:flex;justify-content:flex-end;margin-top:8px;">
                  <a-pagination v-model:current="step1TablePage" :total="step1ActiveRows.length" :page-size="6" size="small" simple show-total />
                </div>
              </div>
            </a-tab-pane>

            <!-- ==================== TAB 2：水库群 ==================== -->
            <a-tab-pane v-if="showReservoirTabs" key="reservoir" :title="'重点水库 (' + (bundle.reservoirs ? bundle.reservoirs.length : 0) + ')'">
              <div class="pro-toolbar" style="margin-bottom:12px;">
                <a-space wrap>
                  <a-radio-group v-model="selectedResKey" type="button" size="small" @change="resTablePage = 1">
                    <a-radio v-for="r in bundle.reservoirs" :key="r.spec.key" :value="r.spec.key">{{ r.spec.name }}</a-radio>
                  </a-radio-group>
                  <a-radio-group v-model="resSubView" type="button" size="small">
                    <a-radio value="both">过程数据分析</a-radio>
                    <a-radio value="stats">六维统计对比</a-radio>
                  </a-radio-group>
                </a-space>
                <a-space wrap>
                  <a-radio-group v-if="task.stageSplitEnabled !== false" v-model="resStageFilter" type="button" size="small">
                    <a-radio value="all">全过程</a-radio>
                    <a-radio value="pre">洪水前期</a-radio>
                    <a-radio value="during">洪水期</a-radio>
                    <a-radio value="post">洪水后期</a-radio>
                  </a-radio-group>
                  <a-tag v-else size="small" color="cyan">全时段统一（0 ~ {{ task.leadHours }}h）</a-tag>
                  <a-button size="small" @click="exportReservoirCsv">
                    <template #icon><icon-download /></template>
                    导出
                  </a-button>
                </a-space>
              </div>

              <!-- 2A: 左对齐水文三联图 + 右等高调度建议/出入库表/联合错峰 -->
              <div v-if="resSubView !== 'stats'" class="f2-split-panel" style="margin-bottom:14px;">
                <div class="f2-chart-box f2-res-sync-box">
                  <div class="f2-chart-head">
                    <span class="f2-chart-title">{{ activeRes.spec.name }} · 全过程降雨－水位－出入库图</span>
                  </div>
                  <div class="f2-res-sync-scroll">
                    <forecast2-g2-chart :spec="resRainSpec" :height="104" aria-label="倒置面雨量柱状图" />
                    <forecast2-g2-chart :spec="resFlowSpec" :height="150" aria-label="水库入库与出库流量过程图" />
                    <forecast2-g2-chart :spec="resLevelSpec" :height="168" aria-label="水库水位过程与特征线图" />
                  </div>
                  <div class="f2-res-char-bar" aria-label="水库特征水位">
                    <span class="f2-res-char-item">死水位：<strong>{{ Number(activeRes.spec.deadLevel).toFixed(2) }} m</strong></span>
                    <span class="f2-res-char-item">汛限水位：<strong>{{ Number(activeRes.spec.floodLimit).toFixed(2) }} m</strong></span>
                    <span v-if="activeRes.spec.normalPool != null" class="f2-res-char-item">正常蓄水位：<strong>{{ Number(activeRes.spec.normalPool).toFixed(2) }} m</strong></span>
                    <span class="f2-res-char-item">防洪高水位：<strong>{{ Number(activeRes.spec.floodHigh).toFixed(2) }} m</strong></span>
                    <span v-if="activeRes.spec.designLevel != null" class="f2-res-char-item">设计水位：<strong>{{ Number(activeRes.spec.designLevel).toFixed(2) }} m</strong></span>
                    <span v-if="activeRes.spec.checkLevel != null" class="f2-res-char-item">校核水位：<strong>{{ Number(activeRes.spec.checkLevel).toFixed(2) }} m</strong></span>
                  </div>
                </div>

                <!-- 右侧：与左侧图表外框严格等高，包含控运计划与防洪安全约束统计 -->
                <div class="f2-chart-box f2-res-sync-box">
                  <a-tabs v-model:active-key="resSideTab" size="small" style="height:100%;display:flex;flex-direction:column;">
                    <a-tab-pane key="advice" title="调度统计">
                      <div class="f2-res-sync-scroll" style="max-height:468px;">
                        <div class="f2-advice-list">
                          <div v-for="ad in activeResAdvices" :key="ad.stageKey" class="f2-advice-card" :class="'is-' + ad.stageKey">
                            <div class="f2-advice-head">
                              <div class="f2-advice-title-wrap">
                                <span class="f2-advice-title">{{ ad.stageLabel }}</span>
                                <span class="f2-advice-range">{{ ad.shortRange || ad.range }}</span>
                              </div>
                              <a-space size="mini">
                                <a-tag size="small" :color="ad.isEdited ? 'green' : 'orange'">{{ ad.isEdited ? '已人工研判' : '模型建议' }}</a-tag>
                                <a-button size="mini" type="outline" @click="openAdviceEditor(ad)">{{ ad.isEdited ? '编辑研判' : '人工研判' }}</a-button>
                              </a-space>
                            </div>

                            <div class="f2-advice-meta-grid">
                              <div class="f2-advice-meta-col">
                                <span class="f2-advice-meta-label">调度建议</span>
                                <div class="f2-advice-meta-val">
                                  <a-tag size="small" color="arcoblue">{{ ad.action }}</a-tag>
                                </div>
                              </div>
                              <div class="f2-advice-meta-col">
                                <span class="f2-advice-meta-label">调度方式与控运依据</span>
                                <div class="f2-advice-meta-val">
                                  <a-link @click="openPlanModal(activeRes, ad)" style="font-size:12px;">{{ ad.planText }} · 查看详情</a-link>
                                </div>
                              </div>
                            </div>

                            <div class="f2-advice-checks">
                              <button type="button" class="f2-inline-check-btn" @click="openCheckModal(activeRes, ad)">
                                <span>控运-规程校核</span>
                                <span class="f2-inline-check-nums">
                                  <span v-if="ad.checkSummary.exceeded" class="f2-tone-danger">超限 {{ ad.checkSummary.exceeded }}</span>
                                  <span v-if="ad.checkSummary.pending" class="f2-tone-warning">待核 {{ ad.checkSummary.pending }}</span>
                                  <span class="f2-tone-ok">通过 {{ ad.checkSummary.passed }}</span>
                                </span>
                              </button>
                              <button type="button" class="f2-inline-check-btn" @click="openSafetyModal(activeRes, ad)">
                                <span>防洪安全约束</span>
                                <span class="f2-inline-check-nums">
                                  <template v-if="ad.safetySummary.riskText === '正常' && !ad.safetySummary.exceeded">
                                    <span class="f2-tone-ok">安全正常 ({{ ad.safetySummary.normal }}项)</span>
                                  </template>
                                  <template v-else>
                                    <span :class="ad.safetySummary.riskTone==='danger'?'f2-tone-danger':'f2-tone-warning'">{{ ad.safetySummary.riskText }}</span>
                                    <span v-if="ad.safetySummary.exceeded" class="f2-tone-danger">超限 {{ ad.safetySummary.exceeded }}</span>
                                    <span class="f2-tone-ok">正常 {{ ad.safetySummary.normal }}</span>
                                  </template>
                                </span>
                              </button>
                            </div>
                          </div>
                        </div>
                      </div>
                    </a-tab-pane>

                    <a-tab-pane key="table" title="降雨-水位-出入库表">
                      <div class="f2-res-sync-scroll" style="max-height:468px;display:flex;flex-direction:column;justify-content:space-between;">
                        <div>
                          <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:8px;">
                            <span class="f2-sub-meta">{{ activeRes.spec.name }} 逐小时预报成果表</span>
                            <a-button size="mini" @click="exportResProcessCsv">
                              <template #icon><icon-download /></template>
                              导出本库明细
                            </a-button>
                          </div>
                          <a-table :data="activeResTableRows" :bordered="false" :pagination="false" size="small" row-key="time">
                            <template #columns>
                              <a-table-column title="时间" data-index="short" :width="96" />
                              <a-table-column title="时段雨(mm)" data-index="rain" :width="84" />
                              <a-table-column title="累计雨(mm)" data-index="cumRain" :width="84" />
                              <a-table-column title="水位(m)" data-index="level" :width="72" />
                              <a-table-column title="入库(m³/s)" data-index="inflow" :width="82" />
                              <a-table-column title="出库(m³/s)" data-index="outflow" :width="82" />
                            </template>
                          </a-table>
                        </div>
                        <div style="display:flex;justify-content:flex-end;margin-top:8px;">
                          <a-pagination v-model:current="resTablePage" :total="activeResForecastCount" :page-size="8" size="mini" simple />
                        </div>
                      </div>
                    </a-tab-pane>

                    <!-- 仅当「联合调度」时才存在下游区间来水与错峰诊断！独立水库调度不出现 -->
                    <a-tab-pane v-if="isCoupled" key="stagger" title="下游区间错峰（联合）">
                      <div class="f2-res-sync-scroll" style="max-height:460px;">
                        <a-alert type="info" :closable="false" style="margin-bottom:8px;font-size:12px;">
                          <strong>区间来水计算口径：</strong>下游区间暴雨来水由姚江平原 12 片区降雨产汇流演算至余姚站断面，与上游四大水库出库经约 4 小时河道演进后的下泄流量叠加校核。
                        </a-alert>
                        <div v-if="staggerStats" class="f2-stagger-stats" aria-label="错峰统计分析指标">
                          <div class="f2-stagger-stat-card">
                            <a-tooltip position="top">
                              <template #content>
                                <div style="max-width:340px;line-height:1.55;font-size:12px;">
                                  <div><strong>计算方式：</strong>取预见期逐时余姚断面叠加总流量 Q总(t) = Q区间(t) + Q库群演进(t) 的最大值 max(Q总)。</div>
                                  <div><strong>库群占比：</strong>叠加洪峰时刻库群演进出流 ÷ 叠加洪峰流量 × 100%。</div>
                                </div>
                              </template>
                              <span class="f2-stagger-stat-label f2-stagger-stat-tip">叠加洪峰流量 <icon-question-circle class="f2-metric-q-icon" /></span>
                            </a-tooltip>
                            <strong class="f2-stagger-stat-val is-danger">{{ staggerStats.totalPeak }} <small>m³/s</small></strong>
                            <span class="f2-stagger-stat-sub">峰现 {{ staggerStats.totalPeakTime }} · 库群占 {{ staggerStats.resShareAtPeak }}%</span>
                          </div>
                          <div class="f2-stagger-stat-card">
                            <a-tooltip position="top">
                              <template #content>
                                <div style="max-width:340px;line-height:1.55;font-size:12px;">
                                  <div><strong>计算方式：</strong>Δt = t库群峰 − t区间峰，即库群出流演进（含 4h 河道演进时滞）洪峰时刻减去下游区间暴雨来水洪峰时刻。</div>
                                  <div><strong>判读说明：</strong>Δt &gt; 0 表示库群峰滞后于区间峰（有效错开区间主峰）；Δt &lt; 0 表示提前；Δt = 0 表示同峰遭遇。</div>
                                </div>
                              </template>
                              <span class="f2-stagger-stat-label f2-stagger-stat-tip">错峰时差 <icon-question-circle class="f2-metric-q-icon" /></span>
                            </a-tooltip>
                            <strong class="f2-stagger-stat-val is-primary">{{ staggerStats.lagText }}</strong>
                            <span class="f2-stagger-stat-sub">区间峰 {{ staggerStats.localPeak }} / 库群峰 {{ staggerStats.resPeak }}</span>
                          </div>
                          <div class="f2-stagger-stat-card">
                            <a-tooltip position="top">
                              <template #content>
                                <div style="max-width:340px;line-height:1.55;font-size:12px;">
                                  <div><strong>计算方式：</strong>理论同峰遭遇最大峰值 Q同遇 = max(Q区间) + max(Q库群演进)，错峰削减洪峰 = Q同遇 − max(Q总)。</div>
                                  <div><strong>削峰率：</strong>错峰削减洪峰 ÷ Q同遇 × 100%，反映库群与下游区间错峰削减叠加洪峰的效果。</div>
                                </div>
                              </template>
                              <span class="f2-stagger-stat-label f2-stagger-stat-tip">错峰削减洪峰 <icon-question-circle class="f2-metric-q-icon" /></span>
                            </a-tooltip>
                            <strong class="f2-stagger-stat-val is-ok">{{ staggerStats.shaveFlow }} <small>m³/s</small></strong>
                            <span class="f2-stagger-stat-sub">较同峰遭遇削峰 {{ staggerStats.shavePct }}%</span>
                          </div>
                        </div>
                        <forecast2-g2-chart :spec="staggerChartSpec" :height="280" aria-label="下游区间与库群演进错峰图" />
                      </div>
                    </a-tab-pane>
                  </a-tabs>
                </div>
              </div>

              <!-- 2B: 六维统计对比矩阵（含分期切换、指标出处与计算逻辑悬浮说明及四库联合合计） -->
              <div v-if="resSubView !== 'chart' && stageMatrix" style="overflow-x:auto;">
                <div class="f2-sub-meta" style="margin-bottom:6px;">
                  当前统计范围：<strong>{{ stageMatrix.stageLabel }}</strong>
                </div>
                <table class="f2-stat-table">
                  <thead>
                    <tr>
                      <th style="min-width:225px;">六维统计指标分组 / 指标名称</th>
                      <th v-for="r in stageMatrix.cols" :key="r.spec.key">{{ r.spec.name }}</th>
                      <th style="background:rgba(var(--primary-6),0.08);color:rgb(var(--primary-6));">{{ stageMatrix.cols.length > 1 ? '四库联合合计' : '单库汇总' }}</th>
                    </tr>
                  </thead>
                  <tbody>
                    <tr class="f2-stat-group"><td :colspan="stageMatrix.cols.length + 2">【1. 防洪安全与约束】</td></tr>
                    <tr>
                      <td class="f2-stat-metric-cell">
                        <div class="f2-stat-metric-title">
                          <span>水库风险状态</span>
                          <a-tooltip position="right">
                            <template #content><div style="max-width:380px;line-height:1.55;font-size:12px;"><div><strong>数据出处：</strong>{{ sixDimDoc('riskStatus').fullSource }}</div><div><strong>计算逻辑：</strong>{{ sixDimDoc('riskStatus').formula }}</div><div><strong>联合口径：</strong>{{ sixDimDoc('riskStatus').jointRule }}</div></div></template>
                            <span class="f2-metric-q-trigger"><icon-question-circle class="f2-metric-q-icon" /></span>
                          </a-tooltip>
                        </div>
                      </td>
                      <td v-for="r in stageMatrix.cols" :key="r.spec.key"><a-tag size="small" :color="r.stats.riskStatus==='超设计'?'red':(r.stats.riskStatus==='超汛限'?'orange':'green')">{{ r.stats.riskStatus }}</a-tag></td>
                      <td><a-tag size="small" :color="stageMatrix.joint.riskStatus==='超设计'?'red':(stageMatrix.joint.riskStatus==='超汛限'?'orange':'green')">{{ stageMatrix.joint.riskStatus }}</a-tag></td>
                    </tr>
                    <tr>
                      <td class="f2-stat-metric-cell">
                        <div class="f2-stat-metric-title">
                          <span>超汛限幅度 / 历时</span>
                          <a-tooltip position="right">
                            <template #content><div style="max-width:380px;line-height:1.55;font-size:12px;"><div><strong>数据出处：</strong>{{ sixDimDoc('overFloodLimit').fullSource }}</div><div><strong>计算逻辑：</strong>{{ sixDimDoc('overFloodLimit').formula }}</div><div><strong>联合口径：</strong>{{ sixDimDoc('overFloodLimit').jointRule }}</div></div></template>
                            <span class="f2-metric-q-trigger"><icon-question-circle class="f2-metric-q-icon" /></span>
                          </a-tooltip>
                        </div>
                      </td>
                      <td v-for="r in stageMatrix.cols" :key="r.spec.key">{{ r.stats.overFloodLimit }}</td>
                      <td><strong>{{ stageMatrix.joint.overFloodLimit }}</strong></td>
                    </tr>
                    <tr>
                      <td class="f2-stat-metric-cell">
                        <div class="f2-stat-metric-title">
                          <span>距防洪高水位余量（m）</span>
                          <a-tooltip position="right">
                            <template #content><div style="max-width:380px;line-height:1.55;font-size:12px;"><div><strong>数据出处：</strong>{{ sixDimDoc('marginToFloodHigh').fullSource }}</div><div><strong>计算逻辑：</strong>{{ sixDimDoc('marginToFloodHigh').formula }}</div><div><strong>联合口径：</strong>{{ sixDimDoc('marginToFloodHigh').jointRule }}</div></div></template>
                            <span class="f2-metric-q-trigger"><icon-question-circle class="f2-metric-q-icon" /></span>
                          </a-tooltip>
                        </div>
                      </td>
                      <td v-for="r in stageMatrix.cols" :key="r.spec.key">
                        <span :class="Number(r.stats.marginToFloodHigh) < 0 ? 'f2-tone-danger' : ''">{{ Number(r.stats.marginToFloodHigh) >= 0 ? '+' : '' }}{{ r.stats.marginToFloodHigh }}</span>
                      </td>
                      <td>{{ stageMatrix.joint.marginToFloodHigh }}</td>
                    </tr>
                    <tr>
                      <td class="f2-stat-metric-cell">
                        <div class="f2-stat-metric-title">
                          <span>超下游安全泄量 / 历时</span>
                          <a-tooltip position="right">
                            <template #content><div style="max-width:380px;line-height:1.55;font-size:12px;"><div><strong>数据出处：</strong>{{ sixDimDoc('overSafeDischarge').fullSource }}</div><div><strong>计算逻辑：</strong>{{ sixDimDoc('overSafeDischarge').formula }}</div><div><strong>联合口径：</strong>{{ sixDimDoc('overSafeDischarge').jointRule }}</div></div></template>
                            <span class="f2-metric-q-trigger"><icon-question-circle class="f2-metric-q-icon" /></span>
                          </a-tooltip>
                        </div>
                      </td>
                      <td v-for="r in stageMatrix.cols" :key="r.spec.key">{{ r.stats.overSafeDischarge }}</td>
                      <td>{{ stageMatrix.joint.overSafeDischarge }}</td>
                    </tr>
                    <tr>
                      <td class="f2-stat-metric-cell">
                        <div class="f2-stat-metric-title">
                          <span>控运-规程校核汇总（点击看明细）</span>
                          <a-tooltip position="right">
                            <template #content><div style="max-width:380px;line-height:1.55;font-size:12px;"><div><strong>数据出处：</strong>{{ sixDimDoc('checkSummary').fullSource }}</div><div><strong>计算逻辑：</strong>{{ sixDimDoc('checkSummary').formula }}</div><div><strong>联合口径：</strong>{{ sixDimDoc('checkSummary').jointRule }}</div></div></template>
                            <span class="f2-metric-q-trigger"><icon-question-circle class="f2-metric-q-icon" /></span>
                          </a-tooltip>
                        </div>
                      </td>
                      <td v-for="r in stageMatrix.cols" :key="r.spec.key">
                        <a-button size="mini" type="outline" @click="openCheckModal(r)">
                          <span v-if="r.checkSummary.exceeded" class="f2-tone-danger">超限{{ r.checkSummary.exceeded }} </span>
                          <span v-if="r.checkSummary.pending" class="f2-tone-warning">待核{{ r.checkSummary.pending }} </span>
                          <span class="f2-tone-ok">通过{{ r.checkSummary.passed }}</span>
                        </a-button>
                      </td>
                      <td>
                        <span v-if="stageMatrix.joint.checkSummary.exceeded" class="f2-tone-danger">超限{{ stageMatrix.joint.checkSummary.exceeded }} / </span>
                        <span class="f2-tone-ok">通过{{ stageMatrix.joint.checkSummary.passed }}</span>
                      </td>
                    </tr>
                    <tr class="f2-stat-group"><td :colspan="stageMatrix.cols.length + 2">【2. 过程状态】</td></tr>
                    <tr>
                      <td class="f2-stat-metric-cell">
                        <div class="f2-stat-metric-title">
                          <span>起调 / 期末水位 & 变幅（m）</span>
                          <a-tooltip position="right">
                            <template #content><div style="max-width:380px;line-height:1.55;font-size:12px;"><div><strong>数据出处：</strong>{{ sixDimDoc('startEndLevel').fullSource }}</div><div><strong>计算逻辑：</strong>{{ sixDimDoc('startEndLevel').formula }}</div><div><strong>联合口径：</strong>{{ sixDimDoc('startEndLevel').jointRule }}</div></div></template>
                            <span class="f2-metric-q-trigger"><icon-question-circle class="f2-metric-q-icon" /></span>
                          </a-tooltip>
                        </div>
                      </td>
                      <td v-for="r in stageMatrix.cols" :key="r.spec.key">{{ r.stats.startLevel }} → {{ r.stats.endLevel }} ({{ r.stats.levelChange >= 0 ? '+' : '' }}{{ r.stats.levelChange }})</td>
                      <td class="f2-tone-muted">—</td>
                    </tr>
                    <tr>
                      <td class="f2-stat-metric-cell">
                        <div class="f2-stat-metric-title">
                          <span>蓄变量 / 腾库量（万m³）</span>
                          <a-tooltip position="right">
                            <template #content><div style="max-width:380px;line-height:1.55;font-size:12px;"><div><strong>数据出处：</strong>{{ sixDimDoc('storageChange').fullSource }}</div><div><strong>计算逻辑：</strong>{{ sixDimDoc('storageChange').formula }}</div><div><strong>联合口径：</strong>{{ sixDimDoc('storageChange').jointRule }}</div></div></template>
                            <span class="f2-metric-q-trigger"><icon-question-circle class="f2-metric-q-icon" /></span>
                          </a-tooltip>
                        </div>
                      </td>
                      <td v-for="r in stageMatrix.cols" :key="r.spec.key">{{ r.stats.storageChange >= 0 ? '+' : '' }}{{ r.stats.storageChange }}</td>
                      <td><strong>{{ stageMatrix.joint.storageChange >= 0 ? '+' : '' }}{{ stageMatrix.joint.storageChange }}</strong></td>
                    </tr>
                    <tr class="f2-stat-group"><td :colspan="stageMatrix.cols.length + 2">【3. 极值特征】</td></tr>
                    <tr>
                      <td class="f2-stat-metric-cell">
                        <div class="f2-stat-metric-title">
                          <span>最高库水位（m / 出现时刻）</span>
                          <a-tooltip position="right">
                            <template #content><div style="max-width:380px;line-height:1.55;font-size:12px;"><div><strong>数据出处：</strong>{{ sixDimDoc('maxLevel').fullSource }}</div><div><strong>计算逻辑：</strong>{{ sixDimDoc('maxLevel').formula }}</div><div><strong>联合口径：</strong>{{ sixDimDoc('maxLevel').jointRule }}</div></div></template>
                            <span class="f2-metric-q-trigger"><icon-question-circle class="f2-metric-q-icon" /></span>
                          </a-tooltip>
                        </div>
                      </td>
                      <td v-for="r in stageMatrix.cols" :key="r.spec.key"><strong>{{ r.stats.maxLevel }}</strong> ({{ r.stats.maxLevelTime }})</td>
                      <td class="f2-tone-muted">—</td>
                    </tr>
                    <tr>
                      <td class="f2-stat-metric-cell">
                        <div class="f2-stat-metric-title">
                          <span>入库洪峰 / 最大出库（m³/s）</span>
                          <a-tooltip position="right">
                            <template #content><div style="max-width:380px;line-height:1.55;font-size:12px;"><div><strong>数据出处：</strong>{{ sixDimDoc('peakFlow').fullSource }}</div><div><strong>计算逻辑：</strong>{{ sixDimDoc('peakFlow').formula }}</div><div><strong>联合口径：</strong>{{ sixDimDoc('peakFlow').jointRule }}</div></div></template>
                            <span class="f2-metric-q-trigger"><icon-question-circle class="f2-metric-q-icon" /></span>
                          </a-tooltip>
                        </div>
                      </td>
                      <td v-for="r in stageMatrix.cols" :key="r.spec.key">{{ r.stats.inflowPeak }} / {{ r.stats.outflowPeak }}</td>
                      <td><strong>{{ stageMatrix.joint.inflowPeak }} / {{ stageMatrix.joint.outflowPeak }}</strong></td>
                    </tr>
                    <tr class="f2-stat-group"><td :colspan="stageMatrix.cols.length + 2">【4. 水量与削峰】</td></tr>
                    <tr>
                      <td class="f2-stat-metric-cell">
                        <div class="f2-stat-metric-title">
                          <span>来水量 / 累计出库 / 净入库（万m³）</span>
                          <a-tooltip position="right">
                            <template #content><div style="max-width:380px;line-height:1.55;font-size:12px;"><div><strong>数据出处：</strong>{{ sixDimDoc('volumeBalance').fullSource }}</div><div><strong>计算逻辑：</strong>{{ sixDimDoc('volumeBalance').formula }}</div><div><strong>联合口径：</strong>{{ sixDimDoc('volumeBalance').jointRule }}</div></div></template>
                            <span class="f2-metric-q-trigger"><icon-question-circle class="f2-metric-q-icon" /></span>
                          </a-tooltip>
                        </div>
                      </td>
                      <td v-for="r in stageMatrix.cols" :key="r.spec.key">{{ r.stats.inflowVolume }} / {{ r.stats.outflowVolume }} / {{ r.stats.netVolume }}</td>
                      <td><strong>{{ stageMatrix.joint.inflowVolume }} / {{ stageMatrix.joint.outflowVolume }} / {{ stageMatrix.joint.netVolume }}</strong></td>
                    </tr>
                    <tr>
                      <td class="f2-stat-metric-cell">
                        <div class="f2-stat-metric-title">
                          <span>削峰流量 / 削峰率 / 错峰滞后</span>
                          <a-tooltip position="right">
                            <template #content><div style="max-width:380px;line-height:1.55;font-size:12px;"><div><strong>数据出处：</strong>{{ sixDimDoc('peakReduction').fullSource }}</div><div><strong>计算逻辑：</strong>{{ sixDimDoc('peakReduction').formula }}</div><div><strong>联合口径：</strong>{{ sixDimDoc('peakReduction').jointRule }}</div></div></template>
                            <span class="f2-metric-q-trigger"><icon-question-circle class="f2-metric-q-icon" /></span>
                          </a-tooltip>
                        </div>
                      </td>
                      <td v-for="r in stageMatrix.cols" :key="r.spec.key">{{ r.stats.peakReductionFlow }} / {{ r.stats.peakReduction }}% / +{{ Math.max(0, r.stats.peakLagHours) }}h</td>
                      <td><strong>{{ stageMatrix.joint.peakReductionFlow }} / {{ stageMatrix.joint.peakReduction }}% / +{{ Math.max(0, stageMatrix.joint.peakLagHours) }}h</strong></td>
                    </tr>
                    <tr class="f2-stat-group"><td :colspan="stageMatrix.cols.length + 2">【5. 降雨与涨落】</td></tr>
                    <tr>
                      <td class="f2-stat-metric-cell">
                        <div class="f2-stat-metric-title">
                          <span>库区面雨量 / 最大1h雨量（mm）</span>
                          <a-tooltip position="right">
                            <template #content><div style="max-width:380px;line-height:1.55;font-size:12px;"><div><strong>数据出处：</strong>{{ sixDimDoc('areaRain').fullSource }}</div><div><strong>计算逻辑：</strong>{{ sixDimDoc('areaRain').formula }}</div><div><strong>联合口径：</strong>{{ sixDimDoc('areaRain').jointRule }}</div></div></template>
                            <span class="f2-metric-q-trigger"><icon-question-circle class="f2-metric-q-icon" /></span>
                          </a-tooltip>
                        </div>
                      </td>
                      <td v-for="r in stageMatrix.cols" :key="r.spec.key">{{ r.stats.areaRain }} / {{ r.stats.maxHourlyRain }}</td>
                      <td><strong>{{ stageMatrix.joint.areaRain }}</strong>(加权) / {{ stageMatrix.joint.maxHourlyRain }}</td>
                    </tr>
                    <tr>
                      <td class="f2-stat-metric-cell">
                        <div class="f2-stat-metric-title">
                          <span>最大1h/3h涨幅（m）· 最大涨/降率（m/h）</span>
                          <a-tooltip position="right">
                            <template #content><div style="max-width:380px;line-height:1.55;font-size:12px;"><div><strong>数据出处：</strong>{{ sixDimDoc('riseFallRate').fullSource }}</div><div><strong>计算逻辑：</strong>{{ sixDimDoc('riseFallRate').formula }}</div><div><strong>联合口径：</strong>{{ sixDimDoc('riseFallRate').jointRule }}</div></div></template>
                            <span class="f2-metric-q-trigger"><icon-question-circle class="f2-metric-q-icon" /></span>
                          </a-tooltip>
                        </div>
                      </td>
                      <td v-for="r in stageMatrix.cols" :key="r.spec.key">+{{ r.stats.rise1h }}/+{{ r.stats.rise3h }} · {{ r.stats.maxRiseRate }}/{{ r.stats.maxFallRate }}</td>
                      <td class="f2-tone-muted">—</td>
                    </tr>
                    <tr class="f2-stat-group"><td :colspan="stageMatrix.cols.length + 2">【6. 可纳雨量与保供】</td></tr>
                    <tr>
                      <td class="f2-stat-metric-cell">
                        <div class="f2-stat-metric-title">
                          <span>距超汛限 / 超设计可纳雨量（mm）</span>
                          <a-tooltip position="right">
                            <template #content><div style="max-width:380px;line-height:1.55;font-size:12px;"><div><strong>数据出处：</strong>{{ sixDimDoc('rainCapacity').fullSource }}</div><div><strong>计算逻辑：</strong>{{ sixDimDoc('rainCapacity').formula }}</div><div><strong>联合口径：</strong>{{ sixDimDoc('rainCapacity').jointRule }}</div></div></template>
                            <span class="f2-metric-q-trigger"><icon-question-circle class="f2-metric-q-icon" /></span>
                          </a-tooltip>
                        </div>
                      </td>
                      <td v-for="r in stageMatrix.cols" :key="r.spec.key"><span :class="r.stats.rainToFloodLimit==='已越限'?'f2-tone-warning':''">{{ r.stats.rainToFloodLimit }}</span> / {{ r.stats.rainToDesign }}</td>
                      <td class="f2-tone-muted">—</td>
                    </tr>
                    <tr>
                      <td class="f2-stat-metric-cell">
                        <div class="f2-stat-metric-title">
                          <span>期末可用保供天数（d）</span>
                          <a-tooltip position="right">
                            <template #content><div style="max-width:380px;line-height:1.55;font-size:12px;"><div><strong>数据出处：</strong>{{ sixDimDoc('supplyDays').fullSource }}</div><div><strong>计算逻辑：</strong>{{ sixDimDoc('supplyDays').formula }}</div><div><strong>联合口径：</strong>{{ sixDimDoc('supplyDays').jointRule }}</div></div></template>
                            <span class="f2-metric-q-trigger"><icon-question-circle class="f2-metric-q-icon" /></span>
                          </a-tooltip>
                        </div>
                      </td>
                      <td v-for="r in stageMatrix.cols" :key="r.spec.key">
                        <strong v-if="typeof r.stats.supplyDays === 'number'">{{ r.stats.supplyDays }}</strong><template v-if="typeof r.stats.supplyDays === 'number'"> 天</template>
                        <span v-else class="f2-tone-danger">{{ r.stats.supplyDays }}</span>
                      </td>
                      <td>
                        <template v-if="stageMatrix.joint.supplyDays && stageMatrix.joint.supplyDays !== '—'"><strong>{{ stageMatrix.joint.supplyDays }}</strong> 天</template>
                        <span v-else class="f2-tone-muted">—</span>
                      </td>
                    </tr>
                  </tbody>
                </table>
              </div>
            </a-tab-pane>

            <!-- ==================== TAB 3~7：河道水位站 / 水闸 / 泵站 / 潮汐站 / 堤防（平铺一级页签） ==================== -->
            <a-tab-pane v-if="showPlainTabs" key="river" :title="'水位站 (' + (allRiverStations.length + (bundle.reservoirs ? bundle.reservoirs.length : 0)) + ')'" />
            <a-tab-pane v-if="showPlainTabs" key="gate" :title="'水闸 (' + bundle.gateResults.length + ')'" />
            <a-tab-pane v-if="showPlainTabs" key="pump" :title="'泵站 (' + bundle.pumpResults.length + ')'" />
            <a-tab-pane v-if="showPlainTabs" key="tide" :title="'潮汐站 (' + (bundle.tideStations ? bundle.tideStations.length : 0) + ')'" />
            <a-tab-pane v-if="showPlainTabs" key="levee" :title="'堤防 (' + bundle.leveeSegments.length + ')'" />

            <!-- ==================== TAB 4：精度评定（仅洪后复盘核定完成后显示） ==================== -->
            <a-tab-pane v-if="confirmedReplayAccuracy && confirmedAccuracyEval" key="health" title="精度评定">
              <template v-if="confirmedReplayAccuracy && confirmedAccuracyEval">
                <div class="f2-acc-echo-bar">
                  <a-space size="small" wrap>
                    <a-tag color="green">已由洪后复盘核定</a-tag>
                    <span style="font-size:12.5px;color:var(--color-text-1);">
                      核定人：{{ confirmedReplayAccuracy.confirmedBy }} · {{ confirmedReplayAccuracy.confirmedAt }}
                    </span>
                    <span class="f2-sub-meta">只读回显，如需剔除测站或修改误差归因请前往「洪后复盘」</span>
                  </a-space>
                  <a-space size="small">
                    <a-button size="small" type="outline" @click="openReplayById(confirmedReplayAccuracy.replayId)">查看复盘</a-button>
                  </a-space>
                </div>

                <a-descriptions :column="3" bordered size="small" style="margin-bottom:12px;">
                  <a-descriptions-item label="方案综合等级">
                    <a-tag size="small" :color="accuracySummary.schemeColor">{{ accuracySummary.schemeGrade }}</a-tag>
                    <span class="f2-sub-meta" style="margin-left:6px;">合格率 {{ accuracySummary.qrPct }}%（{{ accuracySummary.qualified }}/{{ accuracySummary.evalTotal }}）</span>
                  </a-descriptions-item>
                  <a-descriptions-item label="平均 NSE / 水位 RMSE">
                    <strong>{{ accuracySummary.avgNse }}</strong>
                    <span class="f2-sub-meta"> / {{ accuracySummary.avgWaterRmse }} m（甲 {{ accuracySummary.counts.A }} · 乙 {{ accuracySummary.counts.B }} · 丙 {{ accuracySummary.counts.C }} · 不合格 {{ accuracySummary.counts.fail }}）</span>
                  </a-descriptions-item>
                  <a-descriptions-item label="河网水量平衡误差"><a-tag color="green">+{{ confirmedAccuracyEval.massBalanceErr }}%（≤ 2.0%）</a-tag></a-descriptions-item>
                  <a-descriptions-item label="核对时段">{{ confirmedAccuracyEval.windowText }}</a-descriptions-item>
                  <a-descriptions-item label="剔除与无实测">
                    <span class="f2-sub-meta">复盘剔除 {{ accuracySummary.excludedTotal }} 站 · 无实测 {{ accuracySummary.unEvalTotal }} 站（已排除潮汐站）</span>
                  </a-descriptions-item>
                  <a-descriptions-item label="主要误差原因">
                    <span v-if="accuracySummary.causeSummary && accuracySummary.causeSummary.length">
                      {{ accuracySummary.causeSummary.slice(0, 3).map(x => x.cause + '(' + x.count + ')').join('、') }}
                    </span>
                    <span v-else class="f2-sub-meta">整体拟合良好</span>
                  </a-descriptions-item>
                </a-descriptions>

                <a-card v-if="accuracyRainfallChecks.length" size="small" title="降雨预报核对" style="margin-bottom:12px;">
                  <div class="f2-acc-rain-grid">
                    <div v-for="rc in accuracyRainfallChecks" :key="rc.key" class="f2-acc-rain-card">
                      <div class="f2-acc-rain-top">
                        <strong style="font-size:12.5px;">{{ rc.name }}</strong>
                        <a-tag size="small" :color="rc.color">{{ rc.status }}</a-tag>
                      </div>
                      <div style="font-size:12px;color:var(--color-text-2);">实测 <strong>{{ rc.obsMm }}</strong> mm ｜ 预报 {{ rc.fcMm }} mm</div>
                      <div class="f2-sub-meta">误差 {{ rc.errMm >= 0 ? '+' : '' }}{{ rc.errMm }} mm（{{ rc.errPct >= 0 ? '+' : '' }}{{ rc.errPct }}%）· 峰差 {{ rc.peakShiftH >= 0 ? '+' : '' }}{{ rc.peakShiftH }}h</div>
                    </div>
                  </div>
                </a-card>

                <a-card size="small">
                  <template #title>
                    <span>精度评定明细（只读）</span>
                  </template>
                  <template #extra>
                    <a-space size="small">
                      <a-button size="small" type="outline" @click="accuracyRuleModal = true">
                        <template #icon><icon-info-circle /></template>
                        评定规则
                      </a-button>
                      <a-button size="small" @click="exportAccuracyCsv">
                        <template #icon><icon-download /></template>
                        导出
                      </a-button>
                    </a-space>
                  </template>

                  <div class="pro-toolbar" style="margin-bottom:10px;">
                    <a-space size="small" wrap>
                      <a-input-search
                        v-model="accSearch"
                        size="small"
                        allow-clear
                        placeholder="按站点/水库/工程名称检索"
                        style="width:210px;"
                        @input="accPage = 1"
                        @clear="accPage = 1"
                      />
                      <a-select
                        v-model="accCategoryFilter"
                        :options="accuracyCategoryOptions"
                        size="small"
                        style="width:155px;"
                        @change="accPage = 1"
                      />
                      <a-select
                        v-model="accGradeFilter"
                        size="small"
                        style="width:135px;"
                        @change="accPage = 1"
                      >
                        <a-option value="all">全部等级</a-option>
                        <a-option value="甲级">甲级</a-option>
                        <a-option value="乙级">乙级</a-option>
                        <a-option value="丙级">丙级</a-option>
                        <a-option value="不合格">不合格</a-option>
                        <a-option value="复盘剔除">复盘剔除</a-option>
                        <a-option value="不参评">不参评(无实测)</a-option>
                      </a-select>
                      <a-button v-if="accSearch || accCategoryFilter !== 'all' || accGradeFilter !== 'all'" size="small" @click="accSearch = ''; accCategoryFilter = 'all'; accGradeFilter = 'all'; accPage = 1">重置</a-button>
                    </a-space>
                    <span class="f2-sub-meta">当前筛选 {{ filteredAccuracyRows.length }} 条</span>
                  </div>

                  <a-table
                    :data="filteredAccuracyRows"
                    :bordered="false"
                    :scroll="{ x: 1020 }"
                    :pagination="{ current: accPage, pageSize: accPageSize, total: filteredAccuracyRows.length, showTotal: true, showPageSize: true, pageSizeOptions: [8, 10, 20, 50], size: 'small' }"
                    @page-change="(p) => accPage = p"
                    @page-size-change="(sz) => { accPageSize = sz; accPage = 1 }"
                    size="small"
                    row-key="key"
                  >
                    <template #columns>
                      <a-table-column title="站点 / 工程名称" data-index="name" :width="140" fixed="left" ellipsis tooltip />
                      <a-table-column title="类别与要素" data-index="category" :width="102" ellipsis />
                      <a-table-column title="实测峰值" :width="86">
                        <template #cell="{ record }">
                          <span v-if="record.hasObserved && record.obsMax != null">{{ record.obsMax.toFixed(record.metricKind === 'flow' ? 1 : 2) }} {{ record.unit }}</span>
                          <span v-else class="f2-sub-meta">无实测</span>
                        </template>
                      </a-table-column>
                      <a-table-column title="预报峰值" :width="86">
                        <template #cell="{ record }">
                          <span v-if="record.fcMax != null">{{ record.fcMax.toFixed(record.metricKind === 'flow' ? 1 : 2) }} {{ record.unit }}</span>
                          <span v-else class="f2-sub-meta">—</span>
                        </template>
                      </a-table-column>
                      <a-table-column title="洪峰误差" :width="112">
                        <template #cell="{ record }">
                          <template v-if="record.hasObserved && record.peakErr != null">
                            <span :class="(record.metricKind === 'flow' ? (record.relErrPct <= 15) : (Math.abs(record.peakErr) <= 0.15)) ? 'f2-tone-ok' : 'f2-tone-warning'">
                              {{ record.peakErr >= 0 ? '+' : '' }}{{ record.peakErr.toFixed(record.metricKind === 'flow' ? 1 : 2) }}{{ record.unit }}
                            </span>
                            <span v-if="record.relErrPct != null" class="f2-sub-meta">({{ record.relErrPct }}%)</span>
                          </template>
                          <span v-else class="f2-sub-meta">—</span>
                        </template>
                      </a-table-column>
                      <a-table-column title="洪量误差 / RMSE" :width="110">
                        <template #cell="{ record }">
                          <span v-if="record.hasObserved && record.metricKind === 'flow' && record.volRelErrPct != null">洪量 {{ record.volRelErrPct }}%</span>
                          <span v-else-if="record.hasObserved && record.rmse != null">RMSE {{ record.rmse.toFixed(2) }}m</span>
                          <span v-else class="f2-sub-meta">—</span>
                        </template>
                      </a-table-column>
                      <a-table-column title="峰现时差" :width="72">
                        <template #cell="{ record }">
                          <span v-if="record.hasObserved && record.timeErr != null">{{ record.timeErr >= 0 ? '+' : '' }}{{ record.timeErr }}h</span>
                          <span v-else class="f2-sub-meta">—</span>
                        </template>
                      </a-table-column>
                      <a-table-column title="NSE" :width="58">
                        <template #cell="{ record }">
                          <strong v-if="record.hasObserved && record.nse != null">{{ record.nse.toFixed(2) }}</strong>
                          <span v-else class="f2-sub-meta">—</span>
                        </template>
                      </a-table-column>
                      <a-table-column title="评定等级与依据" :width="150">
                        <template #cell="{ record }">
                          <a-tag size="small" :color="record.effectiveColor || record.gradeColor || 'gray'">{{ record.effectiveGrade || record.grade }}</a-tag>
                          <div class="f2-sub-meta" style="margin-top:2px;">{{ record.excluded ? record.excludeReason : record.limitReason }}</div>
                        </template>
                      </a-table-column>
                      <a-table-column title="误差原因" :width="112">
                        <template #cell="{ record }">
                          <span v-if="record.hasObserved">{{ record.cause || '未标注' }}</span>
                          <span v-else class="f2-sub-meta">—</span>
                        </template>
                      </a-table-column>
                      <a-table-column title="操作" :width="82" align="center" fixed="right">
                        <template #cell="{ record }">
                          <a-button size="mini" type="outline" @click="openAccuracyCompareModal(record)">过程比对</a-button>
                        </template>
                      </a-table-column>
                    </template>
                  </a-table>
                </a-card>
              </template>
            </a-tab-pane>

            <!-- ==================== TAB 5：入参快照（多图表可视化 + 范围适配 + 参照差异高亮） ==================== -->
            <a-tab-pane v-if="!isIntegratedMode" key="snapshot" title="入参快照">
              <div class="pro-toolbar" style="margin-bottom:12px;">
                <a-space wrap size="small">
                  <a-tag :color="activeScopeMeta.color">{{ activeScopeLabel }}</a-tag>
                  <a-tag>{{ task.hotStartLabel }}</a-tag>
                  <a-tag v-if="task.rainDataSource" color="cyan">{{ task.rainDataSource }}</a-tag>
                  <span class="f2-sub-meta">本调度方案的边界条件、水库/工程入参及初始断面状态已全量固化留档。</span>
                </a-space>
                <a-space size="small">
                  <template v-if="snapshotDiffMeta.hasRef">
                    <span class="f2-sub-meta">仅看差异项</span>
                    <a-switch v-model="snapshotDiffOnly" size="small" />
                  </template>
                  <a-button size="small" type="outline" @click="exportSnapshotJson">
                    <template #icon><icon-download /></template>
                    导出
                  </a-button>
                </a-space>
              </div>

              <!-- 对比方案差异摘要条 -->
              <div v-if="snapshotDiffMeta.hasRef" class="f2-snapshot-diff-banner">
                <div>
                  <strong>对比方案差异比对：</strong>
                  <span v-if="snapshotDiffMeta.items.length">{{ snapshotDiffMeta.items.join(' ｜ ') }}</span>
                  <span v-else class="f2-sub-meta">当前选中对比方案与本方案入参边界一致</span>
                </div>
                <a-tag size="small" :color="snapshotDiffMeta.items.length ? 'orange' : 'green'">
                  {{ snapshotDiffMeta.items.length ? snapshotDiffMeta.items.length + ' 项参数差异' : '入参完全一致' }}
                </a-tag>
              </div>

              <!-- 一、基础设置与计算时段 -->
              <a-card size="small" title="一、基础设置与计算时段" style="margin-bottom:12px;">
                <a-descriptions :column="3" bordered size="small">
                  <a-descriptions-item label="预报任务名称">{{ task.name }}</a-descriptions-item>
                  <a-descriptions-item label="调度方案名称">{{ run.name }}</a-descriptions-item>
                  <a-descriptions-item label="关联预案">{{ task.presetName || '按现状调度' }}</a-descriptions-item>
                  <a-descriptions-item label="起报时间 / 预见期">{{ task.t0 }}（{{ task.leadHours }} 小时）</a-descriptions-item>
                  <a-descriptions-item label="降雨数据来源">{{ snapshotRainSourceLabel }}</a-descriptions-item>
                  <a-descriptions-item label="控运时期">
                    <span>{{ task.seasonMode }}</span>
                  </a-descriptions-item>
                </a-descriptions>
              </a-card>

              <!-- 二、区域降雨边界输入图表（余姚市全市面雨量 + 四库库区面雨量对照 + 逐时降雨过程） -->
              <a-card size="small" :title="'二、降雨输入边界（来源：' + snapshotRainSourceLabel + ' · 余姚市累计面雨量 ' + bundle.cityRainTotal + ' mm）'" style="margin-bottom:12px;">
                <div class="f2-two-col">
                  <div class="f2-chart-box">
                    <div class="f2-chart-head">
                      <span class="f2-chart-title">
                        余姚市与四库库区面雨量对照（mm）
                        <a-tooltip content="余姚市面雨量与四库库区面雨量均根据一键模式「累计降雨量」按各自面雨量换算系数折算">
                          <span class="f2-help-trigger" tabindex="0" title="余姚市面雨量与四库库区面雨量均根据一键模式「累计降雨量」按各自面雨量换算系数折算"><icon-info-circle class="f2-th-help-icon" /></span>
                        </a-tooltip>
                      </span>
                      <a-tag v-if="snapshotDiffMeta.rainChanged" size="small" color="orange">存在缩放差异</a-tag>
                    </div>
                    <forecast2-g2-chart :spec="snapshotBasinRainChartSpec" :height="195" aria-label="余姚市与四库库区面雨量分配图" />
                  </div>
                  <div class="f2-chart-box">
                    <div class="f2-chart-head">
                      <span class="f2-chart-title">区域逐小时面雨量过程</span>
                      <a-tabs v-model:active-key="inputRainTab" size="mini" style="margin:0;">
                        <a-tab-pane key="city" title="余姚市" />
                        <a-tab-pane v-for="r in bundle.reservoirs" :key="r.spec.key" :title="r.spec.name.replace('水库','')" />
                      </a-tabs>
                    </div>
                    <forecast2-g2-chart :spec="snapshotRainSpec" :height="175" aria-label="入参区域降雨过程图" />
                  </div>
                </div>
              </a-card>

              <!-- 三A、水库群调度参数（水库/联合调度模式，土壤墒情由新安江模型自动滚动更新） -->
              <a-card v-if="showReservoirTabs" size="small" title="三、水库群调度控制参数" style="margin-bottom:12px;">
                <div class="f2-chart-box" style="margin-bottom:12px;">
                  <div class="f2-chart-head">
                    <span class="f2-chart-title">起调水位与汛限/防洪高余量对照</span>
                  </div>
                  <forecast2-g2-chart :spec="snapshotResInitChartSpec" :height="210" aria-label="四库起调水位与特征线对比图" />
                </div>
                <a-table :data="snapshotReservoirRows" :bordered="false" :pagination="false" size="small" row-key="key" :row-class="snapshotDiffRowClass">
                  <template #columns>
                    <a-table-column title="水库名称" data-index="name" :width="115" />
                    <a-table-column title="起调水位" :width="125">
                      <template #cell="{ record }"><strong>{{ record.startLevel }}</strong><div class="f2-sub-meta">汛限 {{ record.floodLimitText }}</div></template>
                    </a-table-column>
                    <a-table-column title="调度模式" :width="115">
                      <template #cell="{ record }"><a-tag size="small" color="arcoblue">{{ record.mode }}</a-tag></template>
                    </a-table-column>
                    <a-table-column title="引用预案" data-index="schemeName" :width="210" ellipsis tooltip />
                    <a-table-column title="已配置调度参数">
                      <template #cell="{ record }">{{ record.paramSummary }}</template>
                    </a-table-column>
                  </template>
                </a-table>
              </a-card>

              <!-- 三B、上游水库出库流量方案（平原河网调度模式） -->
              <a-card v-else size="small" title="三、上游水库出库流量方案（数据来源：预报计算参数）" style="margin-bottom:12px;">
                <div class="f2-chart-box" style="margin-bottom:12px;">
                  <div class="f2-chart-head">
                    <span class="f2-chart-title">四库固定时段下泄流量过程曲线叠加（m³/s）</span>
                    <span class="f2-sub-meta">起止与当前起报时间、预见期严格对齐</span>
                  </div>
                  <forecast2-g2-chart :spec="snapshotPlainOutflowSpec" :height="215" aria-label="平原模式水库出库流量过程叠加图" />
                </div>
                <a-table :data="snapshotOutflowRows" :bordered="false" :pagination="false" size="small" row-key="key">
                  <template #columns>
                    <a-table-column title="水库" data-index="projectName" :width="110" />
                    <a-table-column title="匹配出库方案" data-index="schemeName" :width="210" />
                    <a-table-column title="固定过程时段" data-index="timeRange" :width="210" />
                    <a-table-column title="缩放比例" :width="95">
                      <template #cell="{ record }">{{ Number(record.scaleFactor || 1).toFixed(2) }}</template>
                    </a-table-column>
                    <a-table-column title="峰值流量" :width="95"><template #cell="{ record }"><strong>{{ record.peakFlow }}</strong> m³/s</template></a-table-column>
                    <a-table-column title="总下泄量" :width="105"><template #cell="{ record }">{{ record.totalVolumeWan != null ? record.totalVolumeWan + ' 万m³' : '—' }}</template></a-table-column>
                    <a-table-column title="操作" :width="95">
                      <template #cell="{ record }">
                        <a-link @click="openSnapshotOutflowModal(record)">查看过程</a-link>
                      </template>
                    </a-table-column>
                  </template>
                </a-table>
              </a-card>

              <!-- 四、起算初始水位状态（平原/联合展示干流起算对照图 + 分页检索水雨情断面表；纯水库展示水库初值） -->
              <a-card size="small" title="四、起算初始水位断面（实测水情同步初态）" style="margin-bottom:12px;">
                <div :class="showPlainTabs ? 'f2-two-col' : ''">
                  <div v-if="showPlainTabs" class="f2-chart-box">
                    <div class="f2-chart-head">
                      <span class="f2-chart-title">
                        干流代表站起算初态 vs 警戒水位（m）
                      </span>
                    </div>
                    <div class="f2-sub-meta" style="margin-bottom:6px;">对比起报时刻初态与警戒水位，反映暴雨来临前的河网预留蓄洪余量（非预报洪峰）</div>
                    <forecast2-g2-chart :spec="snapshotInitWaterChartSpec" :height="245" aria-label="干流起算初始水位与警戒水位对比图" />
                  </div>
                  <div>
                    <div class="f2-snapshot-wl-toolbar">
                      <span style="font-weight:600;font-size:12px;">水雨情断面起算值（共 {{ snapshotWaterLevelRows.length }} 处）</span>
                      <a-space size="mini">
                        <a-input-search
                          v-model="snapWlSearch"
                          size="mini"
                          allow-clear
                          placeholder="搜索站点名称"
                          style="width:140px;"
                          @input="snapWlPage = 1"
                          @clear="snapWlPage = 1"
                        />
                        <a-select
                          v-model="snapWlFilter"
                          size="mini"
                          style="width:102px;"
                          @change="snapWlPage = 1"
                        >
                          <a-option value="all">全部状态</a-option>
                          <a-option value="synced">实测同步</a-option>
                          <a-option value="default">后台默认</a-option>
                          <a-option value="alert">起算超警</a-option>
                        </a-select>
                      </a-space>
                    </div>
                    <a-table
                      :data="filteredSnapshotWaterLevelRows"
                      :bordered="false"
                      :pagination="{ current: snapWlPage, pageSize: snapWlPageSize, total: filteredSnapshotWaterLevelRows.length, showTotal: true, size: 'mini' }"
                      @page-change="(p) => snapWlPage = p"
                      size="mini"
                      row-key="key"
                    >
                      <template #columns>
                        <a-table-column title="站点名称" data-index="name" />
                        <a-table-column :width="105">
                          <template #title>
                            <span class="f2-th-help">起算水位<a-tooltip content="起报时刻（T0）输入的水位初值；无实测数据时自动采用后台默认值"><span class="f2-help-trigger" tabindex="0" title="起报时刻（T0）输入的水位初值；无实测数据时自动采用后台默认值"><icon-info-circle class="f2-th-help-icon" /></span></a-tooltip></span>
                          </template>
                          <template #cell="{ record }">
                            <strong :class="record.tone === 'danger' ? 'f2-tone-danger' : record.tone === 'warning' ? 'f2-tone-warning' : ''">{{ record.levelText }}</strong>
                          </template>
                        </a-table-column>
                        <a-table-column :title="showPlainTabs ? '警戒 / 保证（m）' : '汛限水位'" :width="156">
                          <template #cell="{ record }"><span class="f2-sub-meta">{{ record.warnText }}</span></template>
                        </a-table-column>
                        <a-table-column title="初态来源" :width="88">
                          <template #cell="{ record }"><a-tag size="small" :color="record.statusColor">{{ record.statusLabel }}</a-tag></template>
                        </a-table-column>
                      </template>
                    </a-table>
                  </div>
                </div>
              </a-card>

              <!-- 五、外江边界潮位（5 座潮位站纯输入参数对齐 + 双图表 + 只读过程弹窗） -->
              <a-card v-if="showPlainTabs" size="small" title="五、外江边界潮位条件" style="margin-bottom:12px;">
                <div class="f2-two-col" style="margin-bottom:12px;">
                  <div class="f2-chart-box">
                    <div class="f2-chart-head">
                      <span class="f2-chart-title">五站合成潮位未来 {{ task.leadHours || 72 }}h 输入过程（m）</span>
                      <a-tag v-if="snapshotDiffMeta.surgeChanged" size="small" color="orange">增水修正差异</a-tag>
                    </div>
                    <forecast2-g2-chart :spec="snapshotTideCurveSpec" :height="215" aria-label="五座潮位站合成潮位曲线图" />
                  </div>
                  <div class="f2-chart-box">
                    <div class="f2-chart-head">
                      <span class="f2-chart-title">天文潮峰 vs 输入合成高潮峰值对比（m）</span>
                    </div>
                    <forecast2-g2-chart :spec="snapshotTidePeakSpec" :height="215" aria-label="五座潮位站峰值对比柱状图" />
                  </div>
                </div>
                <a-table
                  :data="snapshotTideRows"
                  :bordered="false"
                  :pagination="{ current: snapTidePage, pageSize: 5, total: snapshotTideRows.length, showTotal: true, size: 'mini' }"
                  @page-change="(p) => snapTidePage = p"
                  size="small"
                  row-key="key"
                  :row-class="snapshotDiffRowClass"
                >
                  <template #columns>
                    <a-table-column title="潮位站" data-index="name" :width="145" />
                    <a-table-column title="数据来源" data-index="dataSource" :width="115" />
                    <a-table-column title="天文潮峰" :width="115">
                      <template #cell="{ record }">{{ Number(record.astroPeak).toFixed(2) }} m</template>
                    </a-table-column>
                    <a-table-column title="风暴增水修正" :width="135">
                      <template #cell="{ record }">{{ record.surgePeak >= 0 ? '+' : '' }}{{ Number(record.surgePeak).toFixed(2) }} m</template>
                    </a-table-column>
                    <a-table-column title="输入合成最高潮位" :width="145">
                      <template #cell="{ record }"><strong>{{ record.maxTide }} m</strong></template>
                    </a-table-column>
                    <a-table-column title="操作" :width="95">
                      <template #cell="{ record }">
                        <a-link @click="openSnapshotTideModal(record)">查看过程</a-link>
                      </template>
                    </a-table-column>
                  </template>
                </a-table>
              </a-card>

              <!-- 六、重点闸泵调度参数与平原 12 片区入流（严格对齐一键模式入参 + 字段业务说明 + 分页） -->
              <a-card v-if="showPlainTabs" size="small" title="六、重点闸泵调度参数（9 闸 / 6 泵）与平原 12 片区入流">
                <a-row :gutter="12">
                  <a-col :xs="24" :lg="12" style="margin-bottom:12px;">
                    <div style="font-weight:600;margin-bottom:6px;">重点水闸调度参数（{{ snapshotGateRows.length }} 座）</div>
                    <a-table
                      :data="snapshotGateRows"
                      :bordered="false"
                      :pagination="{ current: snapGatePage, pageSize: 5, total: snapshotGateRows.length, showTotal: true, size: 'mini' }"
                      @page-change="(p) => snapGatePage = p"
                      size="mini"
                      row-key="key"
                      :row-class="snapshotDiffRowClass"
                    >
                      <template #columns>
                        <a-table-column title="水闸名称" data-index="name" :width="105" />
                        <a-table-column title="水闸类型" :width="92">
                          <template #cell="{ record }"><span class="f2-sub-meta">{{ record.sluiceType || '节制闸' }}</span></template>
                        </a-table-column>
                        <a-table-column title="启闭" :width="68">
                          <template #cell="{ record }"><a-tag size="small" :color="record.enabled !== false ? 'green' : 'blue'">{{ record.enabled !== false ? '开' : '关' }}</a-tag></template>
                        </a-table-column>
                        <a-table-column :width="105">
                          <template #title>
                            <span class="f2-th-help">开闸控制值<a-tooltip content="对应一键模式水闸输入框「(m)开」的设定值；关闭时不启用"><span class="f2-help-trigger" tabindex="0" title="对应一键模式水闸输入框「(m)开」的设定值；关闭时不启用"><icon-info-circle class="f2-th-help-icon" /></span></a-tooltip></span>
                          </template>
                          <template #cell="{ record }">{{ record.openCtrlText }}</template>
                        </a-table-column>
                        <a-table-column title="参与孔数" :width="95">
                          <template #cell="{ record }">{{ record.holesText }}</template>
                        </a-table-column>
                      </template>
                    </a-table>
                  </a-col>
                  <a-col :xs="24" :lg="12" style="margin-bottom:12px;">
                    <div style="font-weight:600;margin-bottom:6px;">重点泵站调度参数（{{ snapshotPumpRows.length }} 座）</div>
                    <a-table
                      :data="snapshotPumpRows"
                      :bordered="false"
                      :pagination="{ current: snapPumpPage, pageSize: 5, total: snapshotPumpRows.length, showTotal: true, size: 'mini' }"
                      @page-change="(p) => snapPumpPage = p"
                      size="mini"
                      row-key="key"
                      :row-class="snapshotDiffRowClass"
                    >
                      <template #columns>
                        <a-table-column title="泵站名称" data-index="name" :width="95" />
                        <a-table-column title="启闭" :width="52">
                          <template #cell="{ record }"><a-tag size="small" :color="record.enabled !== false ? 'green' : 'blue'">{{ record.enabled !== false ? '开' : '关' }}</a-tag></template>
                        </a-table-column>
                        <a-table-column title="开机水位" :width="88">
                          <template #cell="{ record }">{{ record.startLevelText }}</template>
                        </a-table-column>
                        <a-table-column title="排涝流量" :width="88">
                          <template #cell="{ record }">{{ record.flowText }}</template>
                        </a-table-column>
                        <a-table-column :width="132">
                          <template #title>
                            <span class="f2-th-help">档案规程<a-tooltip content="停机水位与完好台数取自工程档案默认规程（一键模式无需手工填报）"><span class="f2-help-trigger" tabindex="0" title="停机水位与完好台数取自工程档案默认规程（一键模式无需手工填报）"><icon-info-circle class="f2-th-help-icon" /></span></a-tooltip></span>
                          </template>
                          <template #cell="{ record }"><span class="f2-sub-meta">{{ record.archiveSpecText }}</span></template>
                        </a-table-column>
                      </template>
                    </a-table>
                  </a-col>
                </a-row>

                <a-divider style="margin:10px 0;" />
                <div style="font-weight:600;margin-bottom:6px;">
                  平原 12 片区入流对比与明细（方式：{{ task.districtMode === 'rainfall' ? '降雨产流自动计算' : '指定片区入流' }}）
                </div>
                <div class="f2-two-col">
                  <div class="f2-chart-box">
                    <forecast2-g2-chart :spec="snapshotDistrictChartSpec" :height="225" aria-label="平原12片区采用基值与设计参考对比图" />
                  </div>
                  <a-table
                    :data="task.districts || []"
                    :bordered="false"
                    :pagination="{ current: snapDistrictPage, pageSize: 6, total: (task.districts || []).length, showTotal: true, size: 'mini' }"
                    @page-change="(p) => snapDistrictPage = p"
                    size="mini"
                    row-key="key"
                  >
                    <template #columns>
                      <a-table-column title="片区 / 镇街" data-index="name" :width="95" />
                      <a-table-column title="实时参考" :width="85">
                        <template #cell="{ record }">{{ record.observedFlow === null ? '—' : record.observedFlow.toFixed(2) }}</template>
                      </a-table-column>
                      <a-table-column title="设计参考" :width="85">
                        <template #cell="{ record }">{{ record.designRef.toFixed(2) }}</template>
                      </a-table-column>
                      <a-table-column title="采用基值" :width="82">
                        <template #cell="{ record }">{{ record.baseFlow }}</template>
                      </a-table-column>
                      <a-table-column title="系数" :width="68">
                        <template #cell="{ record }">{{ record.factor }}</template>
                      </a-table-column>
                    </template>
                  </a-table>
                </div>
              </a-card>
            </a-tab-pane>
          </a-tabs>

          <!-- 平铺一级清单正文（河道水位站 / 水闸 / 泵站 / 潮汐站 / 堤防） -->
          <div v-if="showPlainTabs && isPlainTab" class="f2-plain-pane-body">
            <div class="pro-toolbar f2-plain-toolbar">
              <a-space size="small" wrap>
                <a-radio-group
                  v-if="plainObjTab === 'river'"
                  :model-value="waterLevelCat"
                  type="button"
                  size="small"
                  @change="onWaterLevelCatChange"
                >
                  <a-radio value="river">河道水位站 ({{ allRiverStations.length }})</a-radio>
                  <a-radio value="reservoir">水库站 ({{ bundle.reservoirs ? bundle.reservoirs.length : 0 }})</a-radio>
                </a-radio-group>
                <a-input-search
                  v-model="plainSearch"
                  size="small"
                  allow-clear
                  placeholder="按站点/工程名称、断面或方式检索"
                  style="width:220px;"
                  @input="plainPage = 1"
                  @clear="plainPage = 1"
                />
                <a-radio-group
                  v-model="plainStatusFilter"
                  type="button"
                  size="small"
                  class="f2-plain-status-pills"
                  @change="plainPage = 1"
                >
                  <a-radio v-for="opt in plainStatusPills" :key="opt.value" :value="opt.value">
                    {{ opt.label }} ({{ opt.count }})
                  </a-radio>
                </a-radio-group>
                <a-radio-group
                  v-if="plainFlowStatusPills.length"
                  v-model="plainFlowFilter"
                  type="button"
                  size="small"
                  class="f2-plain-status-pills"
                  @change="plainPage = 1"
                >
                  <a-radio v-for="opt in plainFlowStatusPills" :key="opt.value" :value="opt.value">
                    {{ opt.label }} ({{ opt.count }})
                  </a-radio>
                </a-radio-group>
              </a-space>
              <a-space size="small">
                <a-button size="small" @click="exportPlainCsv">
                  <template #icon><icon-download /></template>
                  导出列表数据
                </a-button>
              </a-space>
            </div>

            <div class="f2-plain-table-wrap">
              <a-table
                v-if="plainObjTab === 'river'"
                :data="filteredPlainRows"
                :bordered="false"
                :pagination="{ current: plainPage, pageSize: plainPageSize, total: filteredPlainRows.length, showTotal: true, showPageSize: true, pageSizeOptions: [5, 6, 10, 20], size: 'small' }"
                @page-change="(p) => plainPage = p"
                @page-size-change="(sz) => { plainPageSize = sz; plainPage = 1 }"
                size="small"
                row-key="key"
                :row-class="plainRowClass"
                @row-click="(r) => selectedPlainKey = r.key"
              >
                <template #columns>
                  <a-table-column title="站点" data-index="name" :width="148" />
                  <a-table-column title="最高水位 / 峰现时间" :width="172">
                    <template #cell="{ record }">
                      <div><strong>{{ record.maxLevel }} m</strong></div>
                      <div class="f2-sub-meta f2-plain-nowrap">{{ fmtPeakTime(record.maxTime) || '—' }}</div>
                    </template>
                  </a-table-column>
                  <a-table-column :title="waterLevelCat === 'reservoir' ? '汛限水位 / 历时' : '警戒水位 / 历时'" :width="144">
                    <template #cell="{ record }"><span class="f2-plain-nowrap">{{ record.warn != null ? (record.warn + 'm / ' + (record.overWarnHrs || 0) + 'h') : '—' }}</span></template>
                  </a-table-column>
                  <a-table-column :title="waterLevelCat === 'reservoir' ? '防洪高 / 历时' : '保证水位 / 历时'" :width="144">
                    <template #cell="{ record }"><span class="f2-plain-nowrap">{{ record.ensure != null ? (record.ensure + 'm / ' + (record.overEnsureHrs || 0) + 'h') : '—' }}</span></template>
                  </a-table-column>
                  <a-table-column title="最小超高" :width="104">
                    <template #cell="{ record }">
                      <span v-if="record.freeboard != null" :class="record.freeboard < 0.5 ? 'f2-tone-danger' : 'f2-tone-ok'">{{ record.freeboard }} m</span>
                      <span v-else class="f2-tone-muted">—</span>
                    </template>
                  </a-table-column>
                  <a-table-column title="水位预警推演" :min-width="220">
                    <template #cell="{ record }">
                      <div class="f2-plain-status-cell">
                        <div class="f2-plain-status-line">
                          <a-tag size="small" :color="record.frameStatusColor">{{ record.frameStatus }}</a-tag>
                          <strong class="f2-plain-flow-num">{{ record.frameLevelText }}</strong>
                        </div>
                        <div class="f2-sub-meta f2-plain-nowrap">{{ record.frameBasis }}</div>
                      </div>
                    </template>
                  </a-table-column>
                  <a-table-column title="操作" :width="84" align="center">
                    <template #cell="{ record }">
                      <a-button size="mini" type="outline" @click.stop="openMapPopup(record.isReservoir ? 'reservoir' : 'river', record.key, false)">更多</a-button>
                    </template>
                  </a-table-column>
                </template>
              </a-table>

              <a-table
                v-else-if="plainObjTab === 'gate'"
                :data="filteredPlainRows"
                :bordered="false"
                :pagination="{ current: plainPage, pageSize: plainPageSize, total: filteredPlainRows.length, showTotal: true, showPageSize: true, pageSizeOptions: [5, 6, 10, 20], size: 'small' }"
                @page-change="(p) => plainPage = p"
                @page-size-change="(sz) => { plainPageSize = sz; plainPage = 1 }"
                size="small"
                row-key="key"
                :row-class="plainRowClass"
                @row-click="(r) => selectedPlainKey = r.key"
              >
                <template #columns>
                  <a-table-column title="水闸" data-index="name" :width="116" />
                  <a-table-column title="调度方式 / 参数" :width="156">
                    <template #cell="{ record }">
                      <div>{{ record.controlModeLabel }}</div>
                      <div class="f2-sub-meta f2-plain-nowrap">开度 {{ record.opening }}m · 差 ≥{{ record.openDiff }}m</div>
                    </template>
                  </a-table-column>
                  <a-table-column title="最高闸上 / 峰现" :width="126">
                    <template #cell="{ record }">
                      <div><strong>{{ record.innerPeak }} m</strong></div>
                      <div class="f2-sub-meta f2-plain-nowrap">{{ fmtPeakTime(record.innerPeakTime) || '—' }}</div>
                    </template>
                  </a-table-column>
                  <a-table-column title="可用孔" :width="72"><template #cell="{ record }">{{ record.availHoles }}/{{ record.totalHoles }}</template></a-table-column>
                  <a-table-column title="峰值流量 / 峰现" :width="126">
                    <template #cell="{ record }">
                      <div><strong>{{ record.maxFlow }} m³/s</strong></div>
                      <div class="f2-sub-meta f2-plain-nowrap">{{ record.maxFlowTime || '—' }}</div>
                    </template>
                  </a-table-column>
                  <a-table-column title="自排 / 挡潮" :width="96"><template #cell="{ record }"><span class="f2-plain-nowrap">{{ record.drainHrs }}h / {{ record.blockCount }}次</span></template></a-table-column>
                  <a-table-column title="运行状态预演" :width="162">
                    <template #cell="{ record }">
                      <div class="f2-plain-status-cell">
                        <div class="f2-plain-status-line">
                          <a-tag size="small" :color="record.frameStatusColor">{{ record.frameStatus }}</a-tag>
                          <strong class="f2-plain-flow-num">{{ record.frameFlowText }}</strong>
                        </div>
                        <div class="f2-sub-meta f2-plain-nowrap">{{ record.frameBasis }}</div>
                      </div>
                    </template>
                  </a-table-column>
                  <a-table-column title="调度建议" :min-width="200">
                    <template #cell="{ record }">
                      <div class="f2-plain-advice">{{ record.dispatchAdvice }}</div>
                    </template>
                  </a-table-column>
                  <a-table-column title="操作" :width="76" align="center">
                    <template #cell="{ record }">
                      <a-button size="mini" type="outline" @click.stop="openMapPopup('gate', record.key, false)">更多</a-button>
                    </template>
                  </a-table-column>
                </template>
              </a-table>

              <a-table
                v-else-if="plainObjTab === 'pump'"
                :data="filteredPlainRows"
                :bordered="false"
                :pagination="{ current: plainPage, pageSize: plainPageSize, total: filteredPlainRows.length, showTotal: true, showPageSize: true, pageSizeOptions: [5, 6, 10, 20], size: 'small' }"
                @page-change="(p) => plainPage = p"
                @page-size-change="(sz) => { plainPageSize = sz; plainPage = 1 }"
                size="small"
                row-key="key"
                :row-class="plainRowClass"
                @row-click="(r) => selectedPlainKey = r.key"
              >
                <template #columns>
                  <a-table-column title="泵站" :width="116">
                    <template #cell="{ record }">
                      <strong>{{ record.name }}</strong>
                    </template>
                  </a-table-column>
                  <a-table-column title="调度控制参数" :width="150">
                    <template #cell="{ record }">
                      <div>{{ record.controlMode }}</div>
                      <div class="f2-sub-meta f2-plain-nowrap">开 {{ record.effStart }}m / 停 {{ record.stopLevel }}m</div>
                    </template>
                  </a-table-column>
                  <a-table-column title="最高站前 / 峰现" :width="126">
                    <template #cell="{ record }">
                      <div><strong>{{ record.inPeak }} m</strong></div>
                      <div class="f2-sub-meta f2-plain-nowrap">{{ fmtPeakTime(record.inPeakTime) || '—' }}</div>
                    </template>
                  </a-table-column>
                  <a-table-column title="峰值流量 / 峰现" :width="126">
                    <template #cell="{ record }">
                      <div><strong>{{ record.maxFlow }} m³/s</strong></div>
                      <div class="f2-sub-meta f2-plain-nowrap">{{ record.maxFlowTime || '—' }}</div>
                    </template>
                  </a-table-column>
                  <a-table-column title="运行 / 总水量" :width="118"><template #cell="{ record }"><span class="f2-plain-nowrap">{{ record.runHrs }}h / {{ record.totalVol }}万m³</span></template></a-table-column>
                  <a-table-column title="运行状态预演" :width="162">
                    <template #cell="{ record }">
                      <div class="f2-plain-status-cell">
                        <div class="f2-plain-status-line">
                          <a-tag size="small" :color="record.frameStatusColor">{{ record.frameStatus }}</a-tag>
                          <strong class="f2-plain-flow-num">{{ record.frameFlowText }}</strong>
                        </div>
                        <div class="f2-sub-meta f2-plain-nowrap">{{ record.frameBasis }}</div>
                      </div>
                    </template>
                  </a-table-column>
                  <a-table-column title="调度建议" :min-width="210">
                    <template #cell="{ record }">
                      <div class="f2-plain-advice">{{ record.dispatchAdvice }}</div>
                    </template>
                  </a-table-column>
                  <a-table-column title="操作" :width="76" align="center">
                    <template #cell="{ record }">
                      <a-button size="mini" type="outline" @click.stop="openMapPopup('pump', record.key, false)">更多</a-button>
                    </template>
                  </a-table-column>
                </template>
              </a-table>

              <a-table
                v-else-if="plainObjTab === 'tide'"
                :data="filteredPlainRows"
                :bordered="false"
                :pagination="{ current: plainPage, pageSize: plainPageSize, total: filteredPlainRows.length, showTotal: true, showPageSize: true, pageSizeOptions: [5, 6, 10, 20], size: 'small' }"
                @page-change="(p) => plainPage = p"
                @page-size-change="(sz) => { plainPageSize = sz; plainPage = 1 }"
                size="small"
                row-key="key"
                :row-class="plainRowClass"
                @row-click="(r) => selectedPlainKey = r.key"
              >
                <template #columns>
                  <a-table-column title="潮汐站" data-index="name" :width="152" />
                  <a-table-column title="数据来源" :width="124">
                    <template #cell="{ record }">{{ record.dataSource || record.source }}</template>
                  </a-table-column>
                  <a-table-column title="天文潮 / 增水" :width="140"><template #cell="{ record }"><span class="f2-plain-nowrap">{{ record.astroPeak }}m / {{ record.surgePeak >= 0 ? '+' : '' }}{{ record.surgePeak }}m</span></template></a-table-column>
                  <a-table-column title="合成高潮 / 峰现" :width="156">
                    <template #cell="{ record }">
                      <div><strong>{{ record.maxTide }} m</strong></div>
                      <div class="f2-sub-meta f2-plain-nowrap">{{ fmtPeakTime(record.maxTideTime) || '—' }}</div>
                    </template>
                  </a-table-column>
                  <a-table-column title="顶托 / 自排历时" :width="136"><template #cell="{ record }"><span class="f2-plain-nowrap">{{ record.backwaterHrs }}h / {{ record.drainHrs || 0 }}h</span></template></a-table-column>
                  <a-table-column title="自排窗口推演" :min-width="210">
                    <template #cell="{ record }">
                      <div class="f2-plain-status-cell">
                        <div class="f2-plain-status-line">
                          <a-tag size="small" :color="record.frameStatusColor">{{ record.frameStatus }}</a-tag>
                          <strong class="f2-plain-flow-num">{{ record.frameTideText }}</strong>
                        </div>
                        <div class="f2-sub-meta f2-plain-nowrap">{{ record.frameBasis }}</div>
                      </div>
                    </template>
                  </a-table-column>
                  <a-table-column title="操作" :width="84" align="center">
                    <template #cell="{ record }">
                      <a-button size="mini" type="outline" @click.stop="openMapPopup('tide', record.key, false)">更多</a-button>
                    </template>
                  </a-table-column>
                </template>
              </a-table>

              <a-table
                v-else
                :data="filteredPlainRows"
                :bordered="false"
                :pagination="{ current: plainPage, pageSize: plainPageSize, total: filteredPlainRows.length, showTotal: true, showPageSize: true, pageSizeOptions: [5, 6, 10, 20], size: 'small' }"
                @page-change="(p) => plainPage = p"
                @page-size-change="(sz) => { plainPageSize = sz; plainPage = 1 }"
                size="small"
                row-key="key"
                :row-class="plainRowClass"
                @row-click="(r) => selectedPlainKey = r.key"
              >
                <template #columns>
                  <a-table-column title="堤防段" data-index="name" :width="180" />
                  <a-table-column title="长度" :width="86"><template #cell="{ record }"><span class="f2-plain-nowrap">{{ record.lengthKm }} km</span></template></a-table-column>
                  <a-table-column title="左右岸顶(m)" :width="140"><template #cell="{ record }"><span class="f2-plain-nowrap">{{ record.crestLeft }}/{{ record.crestRight }}（低 {{ record.minCrest }}）</span></template></a-table-column>
                  <a-table-column title="最高水位 / 峰现" :width="138">
                    <template #cell="{ record }">
                      <div><strong>{{ record.maxLevel }} m</strong></div>
                      <div class="f2-sub-meta f2-plain-nowrap">{{ fmtPeakTime(record.maxTime) || '—' }}</div>
                    </template>
                  </a-table-column>
                  <a-table-column title="当前/最小超高" :width="112"><template #cell="{ record }"><strong :class="(isOverviewFrame ? record.freeboard : record.curFreeboard) < 0.5 ? 'f2-tone-danger' : 'f2-tone-ok'">{{ isOverviewFrame ? record.freeboard : record.curFreeboard }} m</strong></template></a-table-column>
                  <a-table-column title="风险推演" :width="174">
                    <template #cell="{ record }">
                      <div class="f2-plain-status-cell">
                        <div class="f2-plain-status-line">
                          <a-tag size="small" :color="record.frameStatusColor">{{ record.frameStatus }}</a-tag>
                          <strong class="f2-plain-flow-num">{{ record.frameLevelText }}</strong>
                        </div>
                        <div class="f2-sub-meta f2-plain-nowrap">{{ record.frameBasis }}</div>
                      </div>
                    </template>
                  </a-table-column>
                  <a-table-column title="判定依据" data-index="frameRule" :min-width="180" />
                  <a-table-column title="操作" :width="80" align="center">
                    <template #cell="{ record }">
                      <a-button size="mini" type="outline" @click.stop="openMapPopup('levee', record.key, false)">更多</a-button>
                    </template>
                  </a-table-column>
                </template>
              </a-table>
            </div>
          </div>
        </a-card>

        <!-- 底部悬浮时序演进播放条（抽屉展开时自动让位隐藏，防止遮挡抽屉底部操作按钮） -->
        <div v-if="playbackExpanded && !reverseDrawer.visible && !roundingDrawer.visible" class="f2-playback-float">
          <a-button size="small" type="primary" @click="togglePlay">
            <template #icon>
              <i :class="playing ? 'pro-fa-icon fa-sharp fa-light fa-pause' : 'pro-fa-icon fa-sharp fa-light fa-play'" aria-hidden="true"></i>
            </template>
            {{ playing ? '暂停预演' : '开始预演' }}
          </a-button>
          <a-button size="small" @click="stepFrame(-1)">-1h</a-button>
          <a-button size="small" @click="stepFrame(1)">+1h</a-button>
          <a-button-group size="mini">
            <a-button v-for="spd in [1, 2, 4]" :key="spd" :type="playSpeed === spd ? 'primary' : 'secondary'" @click="setPlaySpeed(spd)">{{ spd }}×</a-button>
          </a-button-group>
          <div style="flex:1;min-width:110px;">
            <a-slider v-model="playStep" :min="0" :max="playMaxStep" :format-tooltip="playStepTimeLabel" @change="onSliderChange" />
          </div>
          <span class="f2-sub-meta" style="white-space:nowrap;">
            <strong v-if="isOverviewFrame">第 0 帧 · 极值概览</strong>
            <strong v-else>{{ curFrameTime.short }}（+{{ curFrameTime.relHour }}h）</strong>
          </span>
          <a-space size="mini" style="flex:none;">
            <a-button v-if="isDualCompareActive && isObservedRef && observedBundle && observedBundle.obsHorizon < playMaxStep" size="mini" @click="jumpToObsHorizon">定位实测末帧(+{{ observedBundle.obsHorizon }}h)</a-button>
            <a-button v-if="showPlainTabs" size="mini" @click="jumpToPeak">定位余姚洪峰</a-button>
            <a-button v-if="showPlainTabs" size="mini" @click="jumpToDrainWindow">定位抢排窗口</a-button>
            <a-button size="mini" type="text" @click="playbackExpanded = false">
              收起
              <template #icon><icon-down /></template>
            </a-button>
          </a-space>
        </div>
        <button v-else-if="!reverseDrawer.visible && !roundingDrawer.visible" type="button" class="f2-playback-fab" title="展开时序预演播放条" @click="playbackExpanded = true">
          <i :class="playing ? 'pro-fa-icon fa-sharp fa-light fa-pause' : 'pro-fa-icon fa-sharp fa-light fa-play'" aria-hidden="true"></i>
          <span>时序预演 · {{ curFrameTime.short }}</span>
          <icon-up />
        </button>

        <!-- 非阻塞悬浮站点/工程预报诊断面板（无遮罩，支持拖动底部播放条实时同步动画与关联设施互跳） -->
        <div v-if="popupMeta" class="f2-nonblock-popup" role="dialog" aria-label="站点工程预报诊断浮窗">
          <div class="f2-nonblock-popup-head">
            <div style="min-width:0;flex:1;">
              <div class="f2-nonblock-popup-title">
                <span>{{ popupMeta.title }}</span>
                <template v-if="popupMeta.typeTags && popupMeta.typeTags.length">
                  <a-tag v-for="(tg, ti) in popupMeta.typeTags" :key="ti" size="small" :color="tg.color || 'arcoblue'">{{ tg.text }}</a-tag>
                </template>
                <a-tag v-else size="small" color="arcoblue">{{ popupMeta.typeLabel }}</a-tag>
                <a-tag v-if="popupMeta.statusTag && popupMeta.statusKpiIndex == null" size="small" :color="popupMeta.statusTag.color">{{ popupMeta.statusTag.text }}</a-tag>
              </div>
              <div class="f2-nonblock-popup-sub">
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
                  @click="openMapPopup(lk.kind, lk.key, true)"
                >
                  {{ lk.label }}（{{ lk.role }}）
                </a-tag>
              </div>
            </div>
            <a-space size="mini" style="flex:none;">
              <a-button size="mini" type="outline" @click="jumpFromPopup">进入专题页</a-button>
              <a-button size="mini" type="text" @click="closeMapPopup">关闭</a-button>
            </a-space>
          </div>

          <div class="f2-nonblock-popup-body">
            <div class="f2-popup-kpis">
              <div v-for="(k, ki) in popupMeta.kpis" :key="ki" class="f2-popup-kpi" :title="k.title || ''">
                <div class="f2-popup-kpi-label">{{ k.label }}</div>
                <div class="f2-popup-kpi-val">
                  <span>{{ k.value }}</span>
                  <a-tag
                    v-if="popupMeta.statusTag && ki === popupMeta.statusKpiIndex"
                    size="small"
                    :color="popupMeta.statusTag.color"
                  >{{ popupMeta.statusTag.text }}</a-tag>
                </div>
                <div class="f2-popup-kpi-sub">{{ k.sub }}</div>
              </div>
            </div>

            <div v-if="popupMeta.kind === 'reservoir' && popupMeta.resAdvices && popupMeta.resAdvices.length" class="f2-popup-advice-box" aria-label="水库调度信息">
              <div class="f2-popup-advice-head">
                <span class="f2-popup-advice-title">调度信息</span>
                <span class="f2-sub-meta">{{ task.stageSplitEnabled === false ? ('预见期：' + (popupMeta.resAdvices[0].shortRange || popupMeta.resAdvices[0].range || ('0 ~ ' + task.leadHours + 'h'))) : (isOverviewFrame ? '预见期分阶段调度' : ('当前演进时刻 · ' + curFrameTime.short)) }}</span>
              </div>
              <div v-if="popupMeta.resAdvices.length === 1" class="f2-popup-advice-unified-row">
                <span class="f2-popup-advice-label">调度建议：</span>
                <a-tag size="small" color="arcoblue" class="f2-popup-advice-tag">{{ popupMeta.resAdvices[0].action }}</a-tag>
                <span class="f2-popup-advice-sep">｜</span>
                <span class="f2-popup-advice-desc is-inline" :title="popupMeta.resAdvices[0].target || popupMeta.resAdvices[0].planText">
                  {{ '调度方式：' + (popupMeta.resAdvices[0].target || popupMeta.resAdvices[0].planText) }}
                </span>
              </div>
              <div v-else class="f2-popup-advice-grid">
                <div
                  v-for="ad in popupMeta.resAdvices"
                  :key="ad.stageKey"
                  class="f2-popup-advice-item"
                  :class="{ 'is-active-stage': !isOverviewFrame && task.stageSplitEnabled !== false && ad.stageKey === popupMeta.curStageKey }"
                >
                  <div class="f2-popup-advice-item-top">
                    <span class="f2-popup-advice-stage">{{ ad.stageLabel }}</span>
                    <a-tag size="small" color="arcoblue">{{ ad.action }}</a-tag>
                  </div>
                  <div class="f2-popup-advice-range">{{ ad.shortRange || ad.range }}</div>
                  <div class="f2-popup-advice-desc" :title="ad.target || ad.planText">{{ '调度方式：' + (ad.planText || ad.target) }}</div>
                </div>
              </div>
            </div>

            <a-tabs v-model:active-key="popupTab" size="small">
              <a-tab-pane v-for="t in popupMeta.tabs" :key="t.key" :title="t.label" />
            </a-tabs>

            <!-- Tab A: 过程数据 -->
            <template v-if="popupTab === 'process'">
              <div class="f2-popup-toolbar">
                <a-space size="small">
                  <a-radio-group v-model="popupView" type="button" size="mini">
                    <a-radio value="chart">过程曲线</a-radio>
                    <a-radio value="table">数值明细表</a-radio>
                  </a-radio-group>
                  <a-radio-group v-model="popupStep" type="button" size="mini">
                    <a-radio :value="1">1h</a-radio>
                    <a-radio :value="3">3h</a-radio>
                    <a-radio :value="6">6h</a-radio>
                  </a-radio-group>
                </a-space>
                <a-button size="mini" @click="exportPopupCsv">
                  <template #icon><icon-download /></template>
                  导出
                </a-button>
              </div>

              <template v-if="popupView === 'chart'">
                <template v-if="popupMeta.kind === 'reservoir' && popupMeta.triadSpecs">
                  <div class="f2-sub-meta" style="margin-bottom:4px;">水库降雨—出入库流量—库水位三联同步过程</div>
                  <forecast2-g2-chart :spec="popupMeta.triadSpecs.rainSpec" :height="100" aria-label="水库降雨过程图" />
                  <forecast2-g2-chart :spec="popupMeta.triadSpecs.flowSpec" :height="142" aria-label="水库出入库流量过程图" />
                  <forecast2-g2-chart :spec="popupMeta.triadSpecs.levelSpec" :height="164" aria-label="水库库水位过程图" />
                </template>
                <template v-else>
                  <template v-if="popupMeta.rainSpec">
                    <div class="f2-sub-meta" style="margin-bottom:4px;">测站降雨过程（对齐水雨情雨量站）</div>
                    <forecast2-g2-chart :spec="popupMeta.rainSpec" :height="118" aria-label="测站降雨过程图" />
                  </template>
                  <forecast2-g2-chart v-if="popupMeta.spec" :spec="popupMeta.spec" :height="popupMeta.auxSpec ? 210 : (popupMeta.rainSpec ? 190 : 225)" aria-label="预报过程曲线" />
                  <template v-if="popupMeta.flowSpec">
                    <div class="f2-sub-meta" style="margin:6px 0 4px;">测站流量过程（对齐水雨情流量站）</div>
                    <forecast2-g2-chart :spec="popupMeta.flowSpec" :height="165" aria-label="测站流量过程图" />
                  </template>
                  <forecast2-g2-chart v-if="popupMeta.auxSpec" :spec="popupMeta.auxSpec" :height="155" aria-label="闸泵过流过程图" />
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

              <!-- 堤防沿线断面水位校核 -->
              <template v-if="popupMeta.leveeSecChecks && popupMeta.leveeSecChecks.length">
                <div style="font-weight:600;font-size:12px;margin:10px 0 6px;">沿线断面水位校核（点击测站查看过程）</div>
                <a-table :data="popupMeta.leveeSecChecks" :bordered="false" :pagination="false" size="mini">
                  <template #columns>
                    <a-table-column title="断面" :width="110">
                      <template #cell="{ record }">
                        <a-link v-if="record.stationKey" @click="openMapPopup('river', record.stationKey, true)">{{ record.name }}</a-link>
                        <span v-else>{{ record.name }}</span>
                      </template>
                    </a-table-column>
                    <a-table-column title="代表水位" :width="85"><template #cell="{ record }">{{ record.curMax }}m</template></a-table-column>
                    <a-table-column title="左右岸顶" :width="95"><template #cell="{ record }">{{ record.leftCrest }}/{{ record.rightCrest }}m</template></a-table-column>
                    <a-table-column title="最小超高" :width="80"><template #cell="{ record }">{{ record.freeboard }}m</template></a-table-column>
                    <a-table-column title="风险分级" :width="105">
                      <template #cell="{ record }">
                        <a-tag size="small" :color="record.riskMeta && record.riskMeta.tagColor || 'arcoblue'">{{ record.riskMeta ? record.riskMeta.risk : '' }}</a-tag>
                      </template>
                    </a-table-column>
                  </template>
                </a-table>
              </template>
            </template>

            <!-- Tab B: 工程剖面 SVG + 工程档案 + 泵站机组 + 潮位口门窗 -->
            <template v-else-if="popupTab === 'archive'">
              <div v-if="popupMeta.svgHtml" class="f2-svg-stage" v-html="popupMeta.svgHtml"></div>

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
                <div style="font-weight:600;font-size:12px;margin-bottom:6px;">自动识别潮汐自排与顶托窗口</div>
                <a-table :data="popupMeta.tideWindows" :bordered="false" :pagination="false" size="mini" style="margin-bottom:10px;">
                  <template #columns>
                    <a-table-column title="窗口类型" :width="105">
                      <template #cell="{ record }"><a-tag size="small" :color="record.type==='drain'?'green':'orange'">{{ record.label }}</a-tag></template>
                    </a-table-column>
                    <a-table-column title="起止时段" :width="210">
                      <template #cell="{ record }">{{ record.start }} ~ {{ record.end }}</template>
                    </a-table-column>
                    <a-table-column title="历时" :width="70"><template #cell="{ record }">{{ record.hours }}h</template></a-table-column>
                    <a-table-column title="关键水头/潮峰" data-index="note" />
                  </template>
                </a-table>
              </template>

              <a-descriptions :column="2" bordered size="mini">
                <a-descriptions-item v-for="(it, idx) in popupMeta.archiveItems" :key="idx" :label="it.label">{{ it.value }}</a-descriptions-item>
              </a-descriptions>
            </template>

            <!-- Tab C (仅水库): 水位库容曲线 -->
            <template v-else-if="popupTab === 'rule' && popupMeta.kind === 'reservoir'">
              <div v-if="popupMeta.zvSpec" class="f2-chart-box" style="margin-bottom:0;">
                <div class="f2-chart-title" style="margin-bottom:4px;">水位 — 库容关系曲线与当前库水位</div>
                <forecast2-g2-chart :spec="popupMeta.zvSpec" :height="220" aria-label="水库水位库容关系曲线" />
              </div>
              <a-empty v-else description="暂无水位库容关系曲线数据" />
            </template>

            <!-- Tab D (仅水库): 控运合规校验 -->
            <template v-else-if="popupTab === 'compliance' && popupMeta.kind === 'reservoir'">
              <a-table v-if="popupMeta.resChecks && popupMeta.resChecks.length" :data="popupMeta.resChecks" :bordered="false" :pagination="false" size="mini">
                <template #columns>
                  <a-table-column title="校核项" data-index="name" :width="125" />
                  <a-table-column title="限值 / 出处" :width="175">
                    <template #cell="{ record }">
                      <div>{{ record.expected }}</div>
                      <div v-if="record.source" style="font-size:11px;color:#86909C;line-height:1.35;margin-top:2px;">{{ record.source }}</div>
                    </template>
                  </a-table-column>
                  <a-table-column title="预报对比值" data-index="actual" :width="100" />
                  <a-table-column title="结论" :width="75">
                    <template #cell="{ record }"><a-tag size="small" :color="record.status==='通过'?'green':record.status==='超限'?'red':'orange'">{{ record.status }}</a-tag></template>
                  </a-table-column>
                  <a-table-column title="说明" data-index="note" />
                </template>
              </a-table>
              <a-empty v-else description="暂无控运合规校验项" />
            </template>
          </div>
        </div>

        <!-- 弹窗2：逐库控运-规程校核明细 -->
        <a-modal
          :visible="Boolean(checkModal)"
          :title="checkModal ? (checkModal.name + ' · 控运-规程逐项校核明细') : ''"
          width="760px"
          :footer="false"
          @cancel="checkModal = null"
        >
          <a-table v-if="checkModal" :data="checkModal.rows" :bordered="false" :pagination="false" size="small">
            <template #columns>
              <a-table-column title="校核项" data-index="name" :width="150" />
              <a-table-column title="依据 / 限值" :width="180">
                <template #cell="{ record }">{{ record.expected }}（{{ record.source }}）</template>
              </a-table-column>
              <a-table-column title="预报对比值" data-index="actual" :width="110" />
              <a-table-column title="结论" :width="80">
                <template #cell="{ record }">
                  <a-tag size="small" :color="record.status==='通过'?'green':record.status==='超限'?'red':'orange'">{{ record.status }}</a-tag>
                </template>
              </a-table-column>
              <a-table-column title="时刻或说明" data-index="note" />
            </template>
          </a-table>
        </a-modal>

        <!-- 弹窗3：调度建议人工研判编辑 -->
        <a-modal v-model:visible="adviceModal.visible" :title="'人工研判 · ' + adviceModal.stageLabel" width="560px" ok-text="保存研判结果" @ok="saveAdviceEditor">
          <a-form layout="vertical" size="small">
            <a-form-item label="调度建议" required>
              <a-select v-model="adviceModal.action" :options="actionOptions.map(a => ({ label: a, value: a }))" />
            </a-form-item>
            <a-form-item label="控制目标 / 主要约束" required>
              <a-input v-model="adviceModal.target" />
            </a-form-item>
            <a-form-item label="启动条件">
              <a-input v-model="adviceModal.condition" />
            </a-form-item>
            <a-form-item label="退出条件">
              <a-input v-model="adviceModal.stop" />
            </a-form-item>
            <a-form-item label="研判依据">
              <a-textarea v-model="adviceModal.basis" :auto-size="{ minRows: 2, maxRows: 4 }" />
            </a-form-item>
          </a-form>
        </a-modal>

        <!-- 弹窗4：分阶段调度建议、本次入参与参照控运计划详情 -->
        <a-modal
          :visible="Boolean(planModal)"
          :title="planModal ? planModal.title : ''"
          width="660px"
          :footer="false"
          @cancel="planModal = null"
        >
          <template v-if="planModal">
            <div style="display:flex;flex-direction:column;gap:12px;">
              <div>
                <div style="display:flex;align-items:center;justify-content:space-between;margin-bottom:6px;">
                  <strong style="font-size:13px;color:var(--color-text-1);">一、调度建议</strong>
                  <a-tag size="small" :color="planModal.isEdited ? 'green' : 'orange'">{{ planModal.isEdited ? '已人工研判' : '模型建议' }}</a-tag>
                </div>
                <a-descriptions :column="1" bordered size="small">
                  <a-descriptions-item v-for="(item, idx) in planModal.adviceRows" :key="'ad-' + idx" :label="item.label">{{ item.value }}</a-descriptions-item>
                </a-descriptions>
              </div>
              <div>
                <div style="font-weight:600;font-size:13px;color:var(--color-text-1);margin-bottom:6px;">二、本次调度入参</div>
                <a-descriptions :column="1" bordered size="small">
                  <a-descriptions-item v-for="(item, idx) in planModal.inputRows" :key="'in-' + idx" :label="item.label">{{ item.value }}</a-descriptions-item>
                </a-descriptions>
              </div>
              <div>
                <div style="font-weight:600;font-size:13px;color:var(--color-text-1);margin-bottom:6px;">三、参照控运计划</div>
                <a-descriptions :column="1" bordered size="small">
                  <a-descriptions-item v-for="(item, idx) in planModal.controlRows" :key="'ct-' + idx" :label="item.label">{{ item.value }}</a-descriptions-item>
                </a-descriptions>
              </div>
            </div>
          </template>
        </a-modal>

        <!-- 弹窗5：分阶段防洪安全约束统计 -->
        <a-modal
          :visible="Boolean(safetyModal)"
          :title="safetyModal ? safetyModal.title : ''"
          width="740px"
          :footer="false"
          @cancel="safetyModal = null"
        >
          <template v-if="safetyModal">
            <a-alert type="info" :closable="false" style="margin-bottom:10px;">统计时段：{{ safetyModal.range }}</a-alert>
            <a-table :data="safetyModal.rows" :bordered="false" :pagination="false" size="small">
              <template #columns>
                <a-table-column title="指标项" data-index="name" :width="140" />
                <a-table-column title="档案 / 规程限值" data-index="limit" :width="195" />
                <a-table-column title="本阶段统计值" data-index="actual" :width="125" />
                <a-table-column title="状态" :width="85">
                  <template #cell="{ record }">
                    <a-tag size="small" :color="record.tone==='ok'?'green':record.tone==='danger'?'red':'orange'">{{ record.status }}</a-tag>
                  </template>
                </a-table-column>
                <a-table-column title="说明" data-index="note" />
              </template>
            </a-table>
          </template>
        </a-modal>

        <!-- 弹窗6：入参快照出库过程 / 潮位过程只读预览 -->
        <a-modal
          :visible="Boolean(snapshotCurveModal)"
          :title="snapshotCurveModal ? snapshotCurveModal.title : ''"
          width="720px"
          :footer="false"
          @cancel="snapshotCurveModal = null"
        >
          <template v-if="snapshotCurveModal">
            <a-alert type="info" :closable="false" style="margin-bottom:10px;">{{ snapshotCurveModal.sub }}</a-alert>
            <forecast2-g2-chart :spec="snapshotCurveModal.chartSpec" :height="220" aria-label="入参边界过程只读预览图" />
            <a-table
              v-if="snapshotCurveModal.kind === 'outflow'"
              :data="snapshotCurveModal.rows"
              :bordered="false"
              :pagination="{ pageSize: 8, simple: true }"
              size="mini"
              style="margin-top:10px;"
            >
              <template #columns>
                <a-table-column title="序号" data-index="idx" :width="70" />
                <a-table-column title="时刻" data-index="time" :width="180" />
                <a-table-column title="出库流量(m³/s)" data-index="flow" />
              </template>
            </a-table>
            <a-table
              v-else
              :data="snapshotCurveModal.rows"
              :bordered="false"
              :pagination="{ pageSize: 8, simple: true }"
              size="mini"
              style="margin-top:10px;"
            >
              <template #columns>
                <a-table-column title="时刻" data-index="time" :width="160" />
                <a-table-column title="天文潮(m)" data-index="astro" :width="110" />
                <a-table-column title="增水(m)" data-index="surge" :width="100" />
                <a-table-column title="合成潮位(m)" data-index="total" />
              </template>
            </a-table>
          </template>
        </a-modal>

        <!-- 弹窗7：预报精度评定指标规则说明（GB/T 22482-2008） -->
        <a-modal
          v-model:visible="accuracyRuleModal"
          title="预报精度评定指标与等级判定规则（GB/T 22482-2008）"
          width="820px"
          :footer="false"
        >
          <a-alert type="info" :closable="false" style="margin-bottom:12px;">
            依据《水文情报预报规范》（GB/T 22482-2008）并结合余姚平原防洪要求制定：单站与方案均按 <strong>「木桶原则」</strong> 取各项指标中的最低等级定级；<strong>潮汐站</strong>属于外部海洋边界输入条件，不纳入模型精度评审。
          </a-alert>

          <div style="font-weight:600;margin-bottom:6px;">一、单站精度等级判定阈值（1 小时计算步长）</div>
          <a-table
            :data="accuracyRulesSpec.waterGrades.map((w, i) => ({
              grade: w.grade,
              color: w.color,
              nseRule: w.nseMin > 0 ? '≥ ' + w.nseMin.toFixed(2) : '< 0.50',
              waterErrRule: Number.isFinite(w.peakErrMax) ? '≤ ' + w.peakErrMax.toFixed(2) + ' m' : '> 0.35 m',
              flowErrRule: Number.isFinite(accuracyRulesSpec.flowGrades[i].relErrPctMax) ? '≤ ' + accuracyRulesSpec.flowGrades[i].relErrPctMax + '%' : '> 30%',
              flowVolRule: Number.isFinite(accuracyRulesSpec.flowGrades[i].volErrPctMax) ? '≤ ' + accuracyRulesSpec.flowGrades[i].volErrPctMax + '%' : '> 30%',
              timeRule: Number.isFinite(w.timeErrMax) ? '≤ ' + w.timeErrMax + ' h' : '> 5 h',
              desc: w.desc,
            }))"
            :bordered="true"
            :pagination="false"
            size="small"
            style="margin-bottom:12px;"
          >
            <template #columns>
              <a-table-column title="评定等级" :width="82">
                <template #cell="{ record }"><a-tag size="small" :color="record.color">{{ record.grade }}</a-tag></template>
              </a-table-column>
              <a-table-column title="确定性系数(NSE)" data-index="nseRule" :width="105" />
              <a-table-column title="水位峰差|ΔZp|" data-index="waterErrRule" :width="112" />
              <a-table-column title="流量洪峰误差" data-index="flowErrRule" :width="106" />
              <a-table-column title="流量洪量误差" data-index="flowVolRule" :width="106" />
              <a-table-column title="峰现时差|ΔTp|" data-index="timeRule" :width="96" />
              <a-table-column title="业务定位" data-index="desc" />
            </template>
          </a-table>

          <div style="font-weight:600;margin-bottom:6px;">二、方案综合精度评定与参评范围</div>
          <a-descriptions :column="1" bordered size="small">
            <a-descriptions-item label="方案综合等级">
              综合 <strong>合格率 QR（乙级及以上站数 / 总参评站数）</strong> 与 <strong>参评平均 NSE</strong> 就低定级：甲级（QR ≥ 85% 且 NSE ≥ 0.90）、乙级（QR ≥ 70% 且 NSE ≥ 0.70）、丙级（QR ≥ 60% 且 NSE ≥ 0.50）、待校准（低于丙级）。
            </a-descriptions-item>
            <a-descriptions-item label="纳入评定对象">
              骨干水库（库水位 + 入库洪峰流量）、河道水位站（全部有实测同步的断面）、重点水闸（闸上水位）、重点泵站（站前水位）。
            </a-descriptions-item>
            <a-descriptions-item label="不参评说明">
              1）<strong>潮汐站</strong>：作为外江边界输入条件不参与模型精度评定；<br />
              2）<strong>无实测同步断面</strong>（如后台默认初态站）：标记为「不参评」，不拉低方案合格率分母。
            </a-descriptions-item>
          </a-descriptions>
        </a-modal>

        <!-- 弹窗8：精度评定逐站实测—预报过程比对（扩展站专用） -->
        <a-modal
          :visible="Boolean(accuracyCurveModal)"
          :title="accuracyCurveModal ? accuracyCurveModal.title : ''"
          width="740px"
          :footer="false"
          @cancel="accuracyCurveModal = null"
        >
          <template v-if="accuracyCurveModal && accuracyCurveModal.record">
            <a-descriptions :column="4" bordered size="small" style="margin-bottom:10px;">
              <a-descriptions-item label="评定等级">
                <a-tag size="small" :color="accuracyCurveModal.record.effectiveColor || accuracyCurveModal.record.gradeColor">{{ accuracyCurveModal.record.effectiveGrade || accuracyCurveModal.record.grade }}</a-tag>
              </a-descriptions-item>
              <a-descriptions-item label="实测 / 预报峰">
                {{ accuracyCurveModal.record.hasObserved && accuracyCurveModal.record.obsMax != null ? accuracyCurveModal.record.obsMax : '无实测' }} / {{ accuracyCurveModal.record.fcMax }} {{ accuracyCurveModal.record.unit }}
              </a-descriptions-item>
              <a-descriptions-item :label="accuracyCurveModal.record.metricKind === 'flow' ? '洪峰 / 洪量误差' : '峰差 / RMSE'">
                <span v-if="accuracyCurveModal.record.hasObserved && accuracyCurveModal.record.metricKind === 'flow'">
                  {{ accuracyCurveModal.record.relErrPct }}% / {{ accuracyCurveModal.record.volRelErrPct }}%
                </span>
                <span v-else-if="accuracyCurveModal.record.hasObserved">
                  {{ accuracyCurveModal.record.peakErr >= 0 ? '+' : '' }}{{ accuracyCurveModal.record.peakErr }}m / {{ accuracyCurveModal.record.rmse }}m
                </span>
                <span v-else>—</span>
              </a-descriptions-item>
              <a-descriptions-item label="NSE / 原因">{{ accuracyCurveModal.record.hasObserved ? accuracyCurveModal.record.nse : '—' }} · {{ accuracyCurveModal.record.cause || '未标注' }}</a-descriptions-item>
            </a-descriptions>
            <forecast2-g2-chart :spec="accuracyCurveModal.chartSpec" :height="245" aria-label="逐站实测预报对比图" />
            <div class="f2-sub-meta" style="margin-top:6px;">
              说明：全预见期（0 ~ {{ accuracyCurveModal.obsH }}h）实测过程（实线）与原方案预报过程（虚线）对比；{{ accuracyCurveModal.record.excluded ? accuracyCurveModal.record.excludeReason : accuracyCurveModal.record.limitReason }}。
            </div>
          </template>
        </a-modal>
        <!-- 弹窗6：目标反算设置（联合/河网控制余姚站与丈亭站；水库群控制四大水库，精简合并提示） -->
        <a-modal
          :visible="reverseDrawer.visible"
          :title="reverseModalTitle"
          width="720px"
          @cancel="reverseDrawer.visible = false"
        >
          <a-alert :type="reverseSelectedCount === 0 || reverseSelectedCount > 2 ? 'warning' : 'info'" :closable="false" style="margin-bottom:10px;">
            锁定当前降雨、潮位与初始工况，勾选控制点并设定最高水位上限反推调度过程。已选 <strong>{{ reverseSelectedCount }}</strong> 项（预计 <strong>{{ reverseEstTimeText }}</strong>），多目标耦合将显著增加运算耗时且易冲突，建议勾选 1～2 项。
          </a-alert>

          <a-table :data="reverseDrawer.targets" :bordered="true" :pagination="false" size="small" row-key="key">
            <template #columns>
              <a-table-column title="启用" :width="56" align="center">
                <template #cell="{ record }">
                  <a-checkbox v-model="record.enabled" />
                </template>
              </a-table-column>
              <a-table-column title="控制对象" :width="115">
                <template #cell="{ record }">
                  <strong>{{ record.name }}</strong>
                </template>
              </a-table-column>
              <a-table-column title="当前方案最高水位" :width="135">
                <template #cell="{ record }">
                  <strong>{{ Number(record.currentMax).toFixed(2) }} m</strong>
                </template>
              </a-table-column>
              <a-table-column title="防洪特征参考" data-index="refText" :width="200" />
              <a-table-column title="目标控制最高水位（≤ m）" :width="165">
                <template #cell="{ record }">
                  <a-input-number
                    v-model="record.targetMax"
                    :disabled="!record.enabled"
                    size="small"
                    :min="record.min"
                    :max="record.max"
                    :step="record.step"
                    :precision="2"
                    style="width:128px;"
                  />
                </template>
              </a-table-column>
            </template>
          </a-table>
          <template #footer>
            <a-space>
              <a-button @click="reverseDrawer.visible = false">取消</a-button>
              <a-button type="primary" :disabled="reverseSelectedCount === 0" @click="submitReverseOpt">开始反算计算</a-button>
            </a-space>
          </template>
        </a-modal>

        <!-- 抽屉B：正算圆整（按水库/水闸/泵站直列不合规数值与对应调度参数设置） -->
        <a-drawer
          :visible="roundingDrawer.visible"
          title="正算圆整"
          width="860px"
          @cancel="roundingDrawer.visible = false"
        >
          <!-- 顶部一栏：按工程类型汇总不合规数 + 一键按规程圆整 -->
          <div class="f2-round-topbar">
            <div class="f2-round-topbar-stats">
              <span style="font-weight:600;color:var(--color-text-1);">待纠偏工程：</span>
              <a-tag v-if="showReservoirTabs" size="small" :color="roundingStatusSummary.resRemain ? 'red' : 'green'">
                水库 {{ roundingStatusSummary.resRemain }} / {{ roundingStatusSummary.resRaw }}
              </a-tag>
              <a-tag v-if="showPlainTabs" size="small" :color="roundingStatusSummary.gateRemain ? 'red' : 'green'">
                水闸 {{ roundingStatusSummary.gateRemain }} / {{ roundingStatusSummary.gateRaw }}
              </a-tag>
              <a-tag v-if="showPlainTabs" size="small" :color="roundingStatusSummary.pumpRemain ? 'red' : 'green'">
                泵站 {{ roundingStatusSummary.pumpRemain }} / {{ roundingStatusSummary.pumpRaw }}
              </a-tag>
              <span v-if="roundingStatusSummary.totalRemain === 0" style="color:#009a29;font-size:12px;font-weight:500;">全部工程参数已符合规程，可执行正算</span>
              <span v-else class="f2-sub-meta">请对照左侧不合规数值调整右侧调度参数</span>
            </div>
            <a-button size="small" type="outline" @click="applyAllRoundingDefaults">一键按规程圆整</a-button>
          </div>

          <a-tabs v-model:active-key="roundingDrawer.activeTab" size="small" style="margin-bottom:12px;">
            <!-- Tab 1：水库 -->
            <a-tab-pane v-if="showReservoirTabs" key="reservoir">
              <template #title>
                水库
                <a-badge :count="roundingStatusSummary.resRemain" :dot="false" style="margin-left:4px;" />
              </template>
              <a-table :data="roundingDrawer.resItems" :bordered="true" :pagination="false" size="small" row-key="key">
                <template #columns>
                  <a-table-column title="水库" :width="102">
                    <template #cell="{ record }"><strong>{{ record.name }}</strong></template>
                  </a-table-column>
                  <a-table-column title="反算不合规数值" :min-width="210">
                    <template #cell="{ record }">
                      <div v-if="record.rawIssues && record.rawIssues.length" class="f2-round-issue-list">
                        <div v-for="(txt, idx) in record.rawIssues" :key="idx" class="f2-round-issue-item">{{ txt }}</div>
                      </div>
                      <a-tag v-else size="small" color="green">反算数值合规</a-tag>
                    </template>
                  </a-table-column>
                  <a-table-column title="控泄流量(m³/s)" :width="130">
                    <template #cell="{ record }">
                      <a-input-number v-model="record.stepFlow" size="mini" :min="5" :max="250" :step="5" style="width:100%;" />
                      <div class="f2-sub-meta">安全上限 ≤{{ record.safeDischarge }}</div>
                    </template>
                  </a-table-column>
                  <a-table-column title="变幅上限(m³/s/h)" :width="124">
                    <template #cell="{ record }">
                      <a-input-number v-model="record.maxRate" size="mini" :min="5" :max="80" :step="5" style="width:100%;" />
                      <div class="f2-sub-meta">规程 ≤30</div>
                    </template>
                  </a-table-column>
                  <a-table-column title="洪后目标水位(m)" :width="124">
                    <template #cell="{ record }">
                      <a-input-number v-model="record.postTarget" size="mini" :step="0.05" :precision="2" style="width:100%;" />
                      <div class="f2-sub-meta">汛限 {{ Number(record.floodLimit).toFixed(2) }}m</div>
                    </template>
                  </a-table-column>
                  <a-table-column title="状态" :width="92" align="center">
                    <template #cell="{ record }">
                      <a-tag v-if="resRoundCheck(record).ok" size="small" color="green">已合规</a-tag>
                      <a-tooltip v-else :content="resRoundCheck(record).reasons.join('；')">
                        <a-tag size="small" color="red" style="cursor:help;">仍超限</a-tag>
                      </a-tooltip>
                    </template>
                  </a-table-column>
                </template>
              </a-table>
            </a-tab-pane>

            <!-- Tab 2：水闸 -->
            <a-tab-pane v-if="showPlainTabs" key="gate">
              <template #title>
                水闸
                <a-badge :count="roundingStatusSummary.gateRemain" :dot="false" style="margin-left:4px;" />
              </template>
              <a-table :data="roundingDrawer.gateItems" :bordered="true" :pagination="{ pageSize: 6, simple: true }" size="small" row-key="key">
                <template #columns>
                  <a-table-column title="水闸" :width="110">
                    <template #cell="{ record }"><strong>{{ record.name }}</strong></template>
                  </a-table-column>
                  <a-table-column title="反算不合规数值" :min-width="210">
                    <template #cell="{ record }">
                      <div v-if="record.rawIssues && record.rawIssues.length" class="f2-round-issue-list">
                        <div v-for="(txt, idx) in record.rawIssues" :key="idx" class="f2-round-issue-item">{{ txt }}</div>
                      </div>
                      <a-tag v-else size="small" color="green">反算数值合规</a-tag>
                    </template>
                  </a-table-column>
                  <a-table-column title="启闭" :width="72" align="center">
                    <template #cell="{ record }">
                      <a-switch v-model="record.enabled" size="small" />
                    </template>
                  </a-table-column>
                  <a-table-column title="开启孔数" :width="115">
                    <template #cell="{ record }">
                      <a-input-number v-model="record.useHoles" :disabled="!record.enabled" size="mini" :min="0" :max="record.totalHoles" :step="1" style="width:100%;" />
                      <div class="f2-sub-meta">可用 {{ record.availHoles }}/{{ record.totalHoles }} 孔</div>
                    </template>
                  </a-table-column>
                  <a-table-column title="控制开度(m)" :width="105">
                    <template #cell="{ record }">
                      <a-input-number v-model="record.opening" :disabled="!record.enabled" size="mini" :min="0" :max="6" :step="0.1" :precision="1" style="width:100%;" />
                    </template>
                  </a-table-column>
                  <a-table-column title="最大启闭(次)" :width="110">
                    <template #cell="{ record }">
                      <a-input-number v-model="record.maxOps" :disabled="!record.enabled" size="mini" :min="1" :max="24" :step="1" style="width:100%;" />
                      <div class="f2-sub-meta">规程 ≤6 次</div>
                    </template>
                  </a-table-column>
                  <a-table-column title="状态" :width="84" align="center">
                    <template #cell="{ record }">
                      <a-tag v-if="gateRoundCheck(record).ok" size="small" color="green">已合规</a-tag>
                      <a-tooltip v-else :content="gateRoundCheck(record).reasons.join('；')">
                        <a-tag size="small" color="red" style="cursor:help;">仍超限</a-tag>
                      </a-tooltip>
                    </template>
                  </a-table-column>
                </template>
              </a-table>
            </a-tab-pane>

            <!-- Tab 3：泵站 -->
            <a-tab-pane v-if="showPlainTabs" key="pump">
              <template #title>
                泵站
                <a-badge :count="roundingStatusSummary.pumpRemain" :dot="false" style="margin-left:4px;" />
              </template>
              <a-table :data="roundingDrawer.pumpItems" :bordered="true" :pagination="false" size="small" row-key="key">
                <template #columns>
                  <a-table-column title="泵站" :width="112">
                    <template #cell="{ record }"><strong>{{ record.name }}</strong></template>
                  </a-table-column>
                  <a-table-column title="反算不合规数值" :min-width="210">
                    <template #cell="{ record }">
                      <div v-if="record.rawIssues && record.rawIssues.length" class="f2-round-issue-list">
                        <div v-for="(txt, idx) in record.rawIssues" :key="idx" class="f2-round-issue-item">{{ txt }}</div>
                      </div>
                      <a-tag v-else size="small" color="green">反算数值合规</a-tag>
                    </template>
                  </a-table-column>
                  <a-table-column title="启停" :width="72" align="center">
                    <template #cell="{ record }">
                      <a-switch v-model="record.enabled" size="small" />
                    </template>
                  </a-table-column>
                  <a-table-column title="开机台数" :width="115">
                    <template #cell="{ record }">
                      <a-input-number v-model="record.useUnits" :disabled="!record.enabled" size="mini" :min="0" :max="record.totalUnits" :step="1" style="width:100%;" @change="(v) => record.flow = Math.round(Number(v || 0) * record.unitFlow)" />
                      <div class="f2-sub-meta">可用 {{ record.availUnits }}/{{ record.totalUnits }} 台</div>
                    </template>
                  </a-table-column>
                  <a-table-column title="开机水位(m)" :width="115">
                    <template #cell="{ record }">
                      <a-input-number v-model="record.startLevel" :disabled="!record.enabled" size="mini" :min="0.5" :max="4.5" :step="0.05" :precision="2" style="width:100%;" />
                      <div class="f2-sub-meta">按 0.05m 整档</div>
                    </template>
                  </a-table-column>
                  <a-table-column title="投入流量(m³/s)" :width="112">
                    <template #cell="{ record }">
                      <a-input-number v-model="record.flow" :disabled="!record.enabled" size="mini" :min="0" :max="300" :step="5" style="width:100%;" />
                      <div class="f2-sub-meta">上限 {{ record.availMaxFlow }}</div>
                    </template>
                  </a-table-column>
                  <a-table-column title="状态" :width="84" align="center">
                    <template #cell="{ record }">
                      <a-tag v-if="pumpRoundCheck(record).ok" size="small" color="green">已合规</a-tag>
                      <a-tooltip v-else :content="pumpRoundCheck(record).reasons.join('；')">
                        <a-tag size="small" color="red" style="cursor:help;">仍超限</a-tag>
                      </a-tooltip>
                    </template>
                  </a-table-column>
                </template>
              </a-table>
            </a-tab-pane>
          </a-tabs>

          <a-form layout="vertical" size="small">
            <a-form-item label="圆整方案名称" required style="margin-bottom:0;">
              <a-input v-model="roundingDrawer.runName" placeholder="请输入圆整后方案名称" />
            </a-form-item>
          </a-form>

          <template #footer>
            <a-space>
              <a-button @click="roundingDrawer.visible = false">取消</a-button>
              <a-button type="primary" @click="submitRoundingForward2">执行圆整并正向计算</a-button>
            </a-space>
          </template>
        </a-drawer>

        <!-- 抽屉C：调度优化（与「方案制作 · 简易模式」水库、重点闸泵设置方式 1:1 一致，支持点击水库详细配置五模式） -->
        <a-drawer
          :visible="optimizeDrawer.visible"
          title="优化试算 · 二次调度入参设置"
          width="min(560px, 94vw)"
          @cancel="optimizeDrawer.visible = false"
        >
          <div class="f2-opt-banner">
            <div>
              <span style="font-weight:600;color:var(--color-text-1);">基准方案已锁定：</span>
              <span>{{ task.name }} · {{ run.name }}</span>
              <a-tag size="small" color="arcoblue" style="margin-left:6px;">{{ activeScopeLabel }}</a-tag>
            </div>
            <span class="f2-sub-meta">降雨边界、潮位及起算初态不可修改，仅调整水库与重点闸泵调度入参并生成新方案</span>
          </div>

          <div class="f2-opt-toolbar">
            <div style="flex:1;min-width:220px;">
              <div style="font-size:12px;color:var(--color-text-2);margin-bottom:4px;">新调度方案名称 <span style="color:#f53f3f;">*</span></div>
              <a-input v-model="optimizeDrawer.runName" size="small" placeholder="请输入二次调度方案名称" />
            </div>
            <a-space size="small" wrap>
              <a-tag size="small" :color="optimizeChangedCount ? 'orange' : 'gray'">已调整 {{ optimizeChangedCount }} 项</a-tag>
              <a-button size="small" @click="resetOptimizeParams">恢复原方案参数</a-button>
            </a-space>
          </div>

          <a-tabs v-model:active-key="optimizeDrawer.activeTab" size="small">
            <a-tab-pane v-if="showReservoirTabs" key="reservoir" :title="'水库 (' + optimizeDrawer.resItems.length + ')'">
              <div
                v-for="r in optimizeDrawer.resItems"
                :key="'opt-res-' + r.key"
                class="f2-quick-gp-card"
              >
                <div style="display:flex;align-items:center;justify-content:space-between;margin-bottom:6px;gap:4px;">
                  <a-space size="mini">
                    <strong>{{ r.name }}</strong>
                    <a-tag size="small" color="arcoblue">{{ optResModeLabelMap[r.mode] || r.mode }}</a-tag>
                    <a-tag v-if="isOptResChanged(r)" size="small" color="orange">已改</a-tag>
                  </a-space>
                  <a-button size="mini" type="outline" @click="openOptResEditor(r)">
                    <template #icon><icon-edit /></template>
                    详细配置
                  </a-button>
                </div>

                <div class="f2-quick-res-kv">
                  <div class="f2-quick-res-kv-row">
                    <span class="f2-quick-res-kv-label">起调水位</span>
                    <span class="f2-quick-res-kv-val">{{ Number(r.curLevel).toFixed(2) }} m（汛限 {{ r.floodLimit }} m）</span>
                  </div>
                  <div class="f2-quick-res-kv-row">
                    <span class="f2-quick-res-kv-label">引用预案</span>
                    <span class="f2-quick-res-kv-val">{{ r.sourceSchemeName || '自定义参数' }}</span>
                  </div>
                  <div class="f2-quick-res-kv-row">
                    <span class="f2-quick-res-kv-label">调度参数</span>
                    <span class="f2-quick-res-kv-val">{{ optResSummary(r) }}</span>
                  </div>
                </div>

                <div v-if="optResIssues(r).length" class="f2-quick-res-err">
                  <icon-exclamation-circle /> {{ optResIssues(r)[0] }}
                </div>
              </div>
            </a-tab-pane>

            <a-tab-pane v-if="showPlainTabs" key="gatepump" :title="'重点闸泵 (' + optGatePumpList.length + ')'">
              <div
                v-for="item in optGatePumpList"
                :key="'opt-' + item.kind + '-' + item.row.key"
                class="f2-quick-gp-card"
              >
                <div class="f2-quick-gp-head">
                  <strong class="f2-quick-gp-name">{{ item.row.name }}</strong>
                  <a-tag
                    v-if="(item.kind === 'pump' && (Boolean(item.row.enabled) !== Boolean(item.row.origEnabled) || Number(item.row.startLevel) !== Number(item.row.origStartLevel) || Number(item.row.designFlow) !== Number(item.row.origDesignFlow))) || (item.kind === 'gate' && (Boolean(item.row.enabled) !== Boolean(item.row.origEnabled) || Number(item.row.opening) !== Number(item.row.origOpening) || Number(item.row.holes) !== Number(item.row.origHoles)))"
                    size="mini"
                    color="orange"
                  >已改</a-tag>
                </div>
                <div v-if="item.row.statusText" class="f2-quick-gp-status">
                  <span
                    v-for="(part, idx) in item.row.statusText.split(' ')"
                    :key="idx"
                    class="f2-quick-gp-status-item"
                  >{{ part }}</span>
                </div>
                <div class="f2-quick-gp-controls">
                  <a-radio-group v-model="item.row.enabled" class="f2-quick-gp-switch" type="button">
                    <a-radio :value="true">开</a-radio>
                    <a-radio :value="false">关</a-radio>
                  </a-radio-group>
                  <template v-if="item.row.enabled && item.kind === 'pump'">
                    <a-input-number v-model="item.row.startLevel" class="f2-quick-gp-input" hide-button :min="0" :max="6" :step="0.1" :precision="1">
                      <template #suffix>(m)开</template>
                    </a-input-number>
                    <a-input-number v-model="item.row.designFlow" class="f2-quick-gp-input f2-quick-gp-input--flow" hide-button :min="0" :max="300" :step="5">
                      <template #suffix>m³/s</template>
                    </a-input-number>
                  </template>
                  <template v-else-if="item.row.enabled && item.kind === 'gate'">
                    <a-input-number v-model="item.row.opening" class="f2-quick-gp-input" hide-button :min="0" :max="6" :step="0.1" :precision="1">
                      <template #suffix>(m)开</template>
                    </a-input-number>
                    <a-input-number
                      v-if="item.row.showHoles"
                      v-model="item.row.holes"
                      class="f2-quick-gp-input f2-quick-gp-input--holes"
                      hide-button
                      :min="0"
                      :max="item.row.totalHoles || 36"
                      :step="1"
                    >
                      <template #suffix>孔</template>
                    </a-input-number>
                  </template>
                </div>
              </div>
            </a-tab-pane>
          </a-tabs>

          <template #footer>
            <a-space>
              <a-button @click="optimizeDrawer.visible = false">取消</a-button>
              <a-button type="primary" :loading="optimizeDrawer.calculating" @click="submitOptimizeRun">计算并生成新方案</a-button>
            </a-space>
          </template>
        </a-drawer>

        <!-- 嵌套抽屉D：单水库完整调度参数设置（复用 DispatchParamForm，与方案制作简易模式一致） -->
        <a-drawer
          v-if="optResEditorVisible"
          :visible="true"
          width="min(740px, 94vw)"
          :title="optResEditorForm ? ('水库调度参数 · ' + optResEditorForm.projectName) : '水库调度参数'"
          unmount-on-close
          @cancel="closeOptResEditor"
        >
          <a-form v-if="optResEditorForm" :model="optResEditorForm" layout="vertical">
            <a-row :gutter="14">
              <a-col :span="14">
                <a-form-item label="复用单工程调度预案">
                  <a-select
                    v-model="optResEditorSchemeRef"
                    :options="optResEditorSchemeOptions"
                    placeholder="选择本库单工程预案快速带入"
                    allow-clear
                    @change="applyOptEditorScheme"
                  />
                </a-form-item>
              </a-col>
              <a-col :span="10">
                <a-form-item label="起调水位（m）" required asterisk-position="end">
                  <a-input-number
                    v-model="optResEditorForm.curLevel"
                    :min="optResEditorForm.deadLevel"
                    :max="optResEditorForm.checkLevel"
                    :step="0.05"
                    :precision="2"
                    style="width:100%;"
                  />
                </a-form-item>
              </a-col>
            </a-row>

            <a-form-item label="调度模式" required asterisk-position="end">
              <a-radio-group v-model="optResEditorForm.mode" type="button" @change="onOptEditorModeChange">
                <a-radio v-for="option in optResModeOptions" :key="option.value" :value="option.value">{{ option.label }}</a-radio>
              </a-radio-group>
            </a-form-item>

            <dispatch-param-form :scheme="optResEditorForm" :facility-options="optResEditorFacilities" />
          </a-form>

          <template #footer>
            <a-space>
              <a-button @click="closeOptResEditor">取消</a-button>
              <a-button type="primary" @click="saveOptResEditor">保存并应用</a-button>
            </a-space>
          </template>
        </a-drawer>

        <!-- 弹窗9：单方案《洪水调度建议单》A4 正式公文预览与编辑（与方案比选 1:1 统一格式与台账） -->
        <a-modal
          v-model:visible="adviceVisible"
          :title="adviceForm ? ('生成《' + adviceForm.title + '》 · ' + adviceForm.docNo) : '生成洪水调度建议单'"
          width="960px"
          :body-style="{ maxHeight: '74vh', overflowY: 'auto', padding: '14px 20px' }"
        >
          <template v-if="adviceForm">
            <div class="f2-doc-between" style="margin-bottom:12px;">
              <a-radio-group v-model="adviceMode" type="button" size="small">
                <a-radio value="preview">A4 正式公文预览</a-radio>
                <a-radio value="edit">在线编辑微调</a-radio>
              </a-radio-group>
              <a-space size="small">
                <a-tag color="arcoblue">{{ adviceForm.flowStatus }}</a-tag>
                <span class="f2-sub-meta">调度令由外部指挥机构审定下发，本单用于呈报建议</span>
              </a-space>
            </div>

            <div v-if="adviceMode === 'preview'" class="f2-doc-preview">
              <h2 class="f2-doc-title">{{ adviceForm.title }}</h2>
              <div class="f2-doc-sub">建议单号：{{ adviceForm.docNo }}　｜　所属场次：{{ adviceForm.eventName }}</div>
              <div class="f2-doc-redline"></div>
              <table class="f2-doc-tbl">
                <tr>
                  <td class="k" style="width:14%;">主送单位</td><td style="width:36%;">{{ adviceForm.toUnit }}</td>
                  <td class="k" style="width:14%;">呈报单位</td><td style="width:36%;">{{ adviceForm.fromUnit }}</td>
                </tr>
                <tr>
                  <td class="k">抄送单位</td><td>{{ adviceForm.ccUnit }}</td>
                  <td class="k">建议生效时段</td><td>{{ adviceForm.effectiveRange }}</td>
                </tr>
                <tr>
                  <td class="k">推荐方案</td><td><strong>{{ adviceForm.runName }}</strong></td>
                  <td class="k">呈报时间</td><td>{{ adviceForm.createdAt }}</td>
                </tr>
              </table>
              <div class="f2-doc-sec">一、当前水雨工情与预报边界简述</div>
              <div class="f2-doc-box">{{ adviceForm.situationText }}</div>
              <div class="f2-doc-sec">二、诊断结论与推荐方案</div>
              <div class="f2-doc-box">{{ adviceForm.decisionText }}</div>
              <div class="f2-doc-sec">三、分工程具体调度建议清单</div>
              <template v-if="adviceForm.reservoirActions && adviceForm.reservoirActions.length">
                <div style="font-weight:600;margin:6px 0 4px;font-size:12.5px;">1. 骨干水库群调度建议</div>
                <table class="f2-doc-tbl">
                  <thead><tr><th>水库名称</th><th>起调/汛限</th><th>建议分期动作</th><th>核心控制指标</th><th>预计最高/期末水位</th></tr></thead>
                  <tbody>
                    <tr v-for="(r, ri) in adviceForm.reservoirActions" :key="'dr-' + ri">
                      <td>{{ r.name }}</td><td>{{ r.curAndLimit }}</td><td>{{ r.action }}</td><td>{{ r.control }}</td><td>{{ r.result }}</td>
                    </tr>
                  </tbody>
                </table>
              </template>
              <template v-if="adviceForm.gateActions && adviceForm.gateActions.length">
                <div style="font-weight:600;margin:6px 0 4px;font-size:12.5px;">{{ adviceForm.reservoirActions?.length ? '2' : '1' }}. 重点水闸调度建议</div>
                <table class="f2-doc-tbl">
                  <thead><tr><th>水闸名称</th><th>类型</th><th>建议启闭策略</th><th>控制参数</th><th>预计自排/挡潮</th></tr></thead>
                  <tbody>
                    <tr v-for="(g, gi) in adviceForm.gateActions" :key="'dg-' + gi">
                      <td>{{ g.name }}</td><td>{{ g.type }}</td><td>{{ g.strategy }}</td><td>{{ g.params }}</td><td>{{ g.effect }}</td>
                    </tr>
                  </tbody>
                </table>
              </template>
              <template v-if="adviceForm.pumpActions && adviceForm.pumpActions.length">
                <div style="font-weight:600;margin:6px 0 4px;font-size:12.5px;">{{ (adviceForm.reservoirActions?.length ? 1 : 0) + (adviceForm.gateActions?.length ? 1 : 0) + 1 }}. 重点泵站调度建议</div>
                <table class="f2-doc-tbl">
                  <thead><tr><th>泵站名称</th><th>建议启停策略</th><th>建议开机水位</th><th>投入流量/机组</th><th>预计运行时长/排量</th></tr></thead>
                  <tbody>
                    <tr v-for="(p, pi) in adviceForm.pumpActions" :key="'dp-' + pi">
                      <td>{{ p.name }}</td><td>{{ p.strategy }}</td><td>{{ p.startLevel }}</td><td>{{ p.capacity }}</td><td>{{ p.effect }}</td>
                    </tr>
                  </tbody>
                </table>
              </template>
              <div class="f2-doc-sec">四、预计调度成效与关键断面控制目标</div>
              <div class="f2-doc-box">{{ adviceForm.targetText }}</div>
              <div class="f2-doc-sec">五、剩余风险提示与现场防控建议</div>
              <div class="f2-doc-box">{{ adviceForm.riskText }}</div>
              <div class="f2-doc-sec">六、签核与外部正式调度令衔接</div>
              <table class="f2-doc-tbl">
                <tr>
                  <td><strong>拟稿人：</strong>{{ adviceForm.drafter || '____________' }}</td>
                  <td><strong>技术复核：</strong>{{ adviceForm.reviewer || '____________' }}</td>
                  <td><strong>审核呈报：</strong>{{ adviceForm.approver || '____________' }}</td>
                </tr>
                <tr>
                  <td><strong>流转状态：</strong>{{ adviceForm.flowStatus }}</td>
                  <td colspan="2"><strong>外部正式调度令号：</strong>{{ adviceForm.externalOrderNo || '（待外部单位下发后于「调令管理」登记回填）' }}</td>
                </tr>
              </table>
            </div>

            <a-form v-else :model="adviceForm" layout="vertical" size="small">
              <a-row :gutter="12">
                <a-col :span="8"><a-form-item label="建议单号"><a-input v-model="adviceForm.docNo" /></a-form-item></a-col>
                <a-col :span="8"><a-form-item label="主送单位（调度令下发单位）" required><a-input v-model="adviceForm.toUnit" /></a-form-item></a-col>
                <a-col :span="8"><a-form-item label="呈报单位" required><a-input v-model="adviceForm.fromUnit" /></a-form-item></a-col>
              </a-row>
              <a-row :gutter="12">
                <a-col :span="12"><a-form-item label="抄送单位"><a-input v-model="adviceForm.ccUnit" /></a-form-item></a-col>
                <a-col :span="12"><a-form-item label="建议生效时段"><a-input v-model="adviceForm.effectiveRange" /></a-form-item></a-col>
              </a-row>
              <a-form-item label="一、当前水雨工情与预报边界简述"><a-textarea v-model="adviceForm.situationText" :auto-size="{ minRows: 2, maxRows: 4 }" /></a-form-item>
              <a-form-item label="二、诊断结论与推荐方案"><a-textarea v-model="adviceForm.decisionText" :auto-size="{ minRows: 3, maxRows: 5 }" /></a-form-item>
              <a-form-item label="四、预计调度成效与关键断面控制目标"><a-textarea v-model="adviceForm.targetText" :auto-size="{ minRows: 2, maxRows: 4 }" /></a-form-item>
              <a-form-item label="五、剩余风险提示与现场防控建议"><a-textarea v-model="adviceForm.riskText" :auto-size="{ minRows: 3, maxRows: 5 }" /></a-form-item>
              <a-row :gutter="12">
                <a-col :span="6"><a-form-item label="拟稿人"><a-input v-model="adviceForm.drafter" placeholder="姓名" /></a-form-item></a-col>
                <a-col :span="6"><a-form-item label="技术复核"><a-input v-model="adviceForm.reviewer" placeholder="姓名" /></a-form-item></a-col>
                <a-col :span="6"><a-form-item label="审核呈报"><a-input v-model="adviceForm.approver" placeholder="姓名" /></a-form-item></a-col>
                <a-col :span="6">
                  <a-form-item label="流转状态">
                    <a-select v-model="adviceForm.flowStatus">
                      <a-option value="草稿">草稿</a-option>
                      <a-option value="已呈报待下令">已呈报待下令</a-option>
                      <a-option value="外部已下发调度令">外部已下发调度令</a-option>
                    </a-select>
                  </a-form-item>
                </a-col>
              </a-row>
              <a-form-item label="外部正式调度令号（外部单位下发后回填，非必填）">
                <a-input v-model="adviceForm.externalOrderNo" placeholder="例如：余防指调令〔2026〕第12号" />
              </a-form-item>
            </a-form>
          </template>

          <template #footer>
            <div class="f2-doc-between">
              <a-space size="small">
                <a-button size="small" @click="printAdviceSheet">打印 / 另存 PDF</a-button>
                <a-button size="small" @click="exportAdviceWord">
                  <template #icon><icon-download /></template>
                  导出 Word (.doc)
                </a-button>
              </a-space>
              <a-space size="small">
                <a-button @click="adviceVisible = false">关闭</a-button>
                <a-button type="primary" @click="saveAdviceSheet">保存归档至建议单台账</a-button>
              </a-space>
            </div>
          </template>
        </a-modal>

        <!-- 抽屉：滚动策略配置（与「预报调度一体化」共用配置并实时同步） -->
        <a-drawer v-model:visible="rollPolicyVisible" width="min(560px, 94vw)" title="滚动策略配置" ok-text="保存生效" @ok="saveRollPolicy">
          <a-form :model="rollPolicyDraft" layout="vertical" size="small">
            <a-form-item label="自动滚动总开关">
              <a-space>
                <a-switch v-model="rollPolicyDraft.enabled" />
                <span class="f2-sub-meta">{{ rollPolicyDraft.enabled ? '已开启：按以下周期与触发条件自动执行滚动基线' : '已关闭：仅允许手动触发滚动计算' }}</span>
              </a-space>
            </a-form-item>
            <a-row :gutter="12">
              <a-col :span="12">
                <a-form-item label="常态滚动周期">
                  <a-select v-model="rollPolicyDraft.routineIntervalHours">
                    <a-option :value="6">每 6 小时整点</a-option>
                    <a-option :value="12">每 12 小时整点</a-option>
                    <a-option :value="24">每日 08:00</a-option>
                  </a-select>
                </a-form-item>
              </a-col>
              <a-col :span="12">
                <a-form-item label="台风/暴雨场次加密周期">
                  <a-select v-model="rollPolicyDraft.eventIntervalHours">
                    <a-option :value="1">每 1 小时加密</a-option>
                    <a-option :value="3">每 3 小时加密</a-option>
                    <a-option :value="6">每 6 小时常规</a-option>
                  </a-select>
                </a-form-item>
              </a-col>
            </a-row>
            <a-row :gutter="12">
              <a-col :span="12">
                <a-form-item label="默认调度范围">
                  <a-select v-model="rollPolicyDraft.defaultScope">
                    <a-option value="coupled">联合预报调度</a-option>
                    <a-option value="reservoir">水库群</a-option>
                    <a-option value="plain">平原河网</a-option>
                  </a-select>
                </a-form-item>
              </a-col>
              <a-col :span="12">
                <a-form-item label="默认未来预见期">
                  <a-select v-model="rollPolicyDraft.defaultLeadHours">
                    <a-option :value="24">24 小时（1天）</a-option>
                    <a-option :value="48">48 小时（2天）</a-option>
                    <a-option :value="72">72 小时（3天）</a-option>
                  </a-select>
                </a-form-item>
              </a-col>
            </a-row>
            <a-divider orientation="left" style="margin:10px 0;">自动触发条件</a-divider>
            <div style="display:flex;flex-direction:column;gap:8px;margin-bottom:12px;">
              <a-checkbox v-model="rollPolicyDraft.triggerHourly">整点定时自动滚动（保持基线连续）</a-checkbox>
              <a-checkbox v-model="rollPolicyDraft.triggerByRain">强降雨自动加报（1h 面雨量 ≥ {{ rollPolicyDraft.rain1hThreshold }}mm 或 3h ≥ {{ rollPolicyDraft.rain3hThreshold }}mm）</a-checkbox>
              <a-checkbox v-model="rollPolicyDraft.triggerByDeviation">实测水位偏差超阈值（±{{ rollPolicyDraft.levelDevThreshold }}m）自动触发纠偏重算</a-checkbox>
              <a-checkbox v-model="rollPolicyDraft.triggerByStationLevel">指定水位站达到设定水位时自动触发计算</a-checkbox>
              <div v-if="rollPolicyDraft.triggerByStationLevel" class="f2-roll-station-box">
                <div v-for="(rule, idx) in (rollPolicyDraft.stationLevelRules || [])" :key="rule.id || idx" class="f2-roll-station-row">
                  <a-select
                    v-model="rule.stationKey"
                    size="small"
                    allow-search
                    placeholder="选择水位站"
                    style="flex:1;min-width:168px;"
                    @change="(val) => onStationTriggerChange(rule, val)"
                  >
                    <a-option v-for="st in rollStationOptions" :key="st.key" :value="st.key" :label="st.name">
                      <span>{{ st.name }}</span>
                      <span style="float:right;color:var(--color-text-3);font-size:11px;">{{ st.kind === '水库水位站' ? '汛限' : '警戒' }} {{ st.warnLevel.toFixed(2) }}m</span>
                    </a-option>
                  </a-select>
                  <span class="f2-roll-station-op">达到</span>
                  <a-input-number
                    v-model="rule.threshold"
                    size="small"
                    :min="0"
                    :max="120"
                    :step="0.05"
                    :precision="2"
                    hide-button
                    style="width:88px;"
                  >
                    <template #suffix>m</template>
                  </a-input-number>
                  <span class="f2-roll-station-op">自动计算</span>
                  <a-button
                    size="mini"
                    type="text"
                    status="danger"
                    :disabled="(rollPolicyDraft.stationLevelRules || []).length <= 1"
                    @click="removeStationTriggerRule(idx)"
                  >删除</a-button>
                </div>
                <div class="f2-roll-station-foot">
                  <a-button size="mini" type="dashed" @click="addStationTriggerRule">添加站点阈值</a-button>
                  <span class="f2-sub-meta">任一站点实测水位达到阈值即触发自动计算</span>
                </div>
              </div>
            </div>
            <a-divider orientation="left" style="margin:10px 0;">气象源与资料兜底</a-divider>
            <a-row :gutter="12">
              <a-col :span="12">
                <a-form-item label="主预报气象源">
                  <a-select v-model="rollPolicyDraft.primaryRainSource">
                    <a-option value="宁波气象">宁波气象</a-option>
                    <a-option value="浙江气象">浙江气象</a-option>
                  </a-select>
                </a-form-item>
              </a-col>
              <a-col :span="12">
                <a-form-item label="备用气象源">
                  <a-select v-model="rollPolicyDraft.backupRainSource">
                    <a-option value="浙江气象">浙江气象</a-option>
                    <a-option value="宁波气象">宁波气象</a-option>
                  </a-select>
                </a-form-item>
              </a-col>
            </a-row>
            <a-form-item label="主气象源延迟时自动切换备用源" style="margin-bottom:0;">
              <a-switch v-model="rollPolicyDraft.autoFallbackRain" />
            </a-form-item>
          </a-form>
        </a-drawer>

        <!-- 会商详情弹窗（四预研判会商结论摘要条触发） -->
        <a-modal
          v-model:visible="consultDetailModal.visible"
          title="会商结论详情"
          width="640px"
          :footer="false"
        >
          <div v-if="consultDetailModal.record" class="f2-consult-modal-body">
            <a-descriptions :column="2" size="small" bordered>
              <a-descriptions-item label="会商标题" :span="2">{{ consultDetailModal.record.title || '—' }}</a-descriptions-item>
              <a-descriptions-item label="会商时间">{{ consultDetailModal.record.time || '—' }}</a-descriptions-item>
              <a-descriptions-item label="会商地点">{{ consultDetailModal.record.place || '—' }}</a-descriptions-item>
              <a-descriptions-item label="推送人">{{ consultDetailModal.record.pushedBy || '王立群' }}</a-descriptions-item>
              <a-descriptions-item label="推送时间">{{ consultDetailModal.record.pushedAt || '—' }}</a-descriptions-item>
              <a-descriptions-item v-if="consultDetailModal.record.topic" label="内容主题" :span="2">{{ consultDetailModal.record.topic }}</a-descriptions-item>
              <a-descriptions-item label="一致建议" :span="2">{{ consultDetailModal.record.consensus || '暂无会商一致建议' }}</a-descriptions-item>
            </a-descriptions>
            <div v-if="consultDetailModal.record.people && consultDetailModal.record.people.length" class="f2-consult-opinions">
              <div class="f2-consult-opinions-title">参会专家意见</div>
              <div v-for="(p, idx) in consultDetailModal.record.people" :key="idx" class="f2-consult-opinion-item">
                <div class="f2-consult-opinion-head">
                  <strong>{{ p.name }}</strong>
                  <span v-if="p.role || p.type">{{ p.role || p.type }}</span>
                </div>
                <p class="f2-consult-opinion-text">{{ p.opinion || '未填写个人意见' }}</p>
              </div>
            </div>
            <div style="display:flex;justify-content:flex-end;gap:8px;margin-top:12px;">
              <a-button size="small" @click="consultDetailModal.visible = false">关闭</a-button>
              <a-button size="small" type="primary" @click="goPage('./expert-consultation.html')">前往专家会商</a-button>
            </div>
          </div>
        </a-modal>
      </div>
    `,
  }

  mountProPage({ pageKey: DIAG_PAGE_CFG.pageKey, title: DIAG_PAGE_CFG.title, pageComponent: Page, breadcrumb: false })
})()
