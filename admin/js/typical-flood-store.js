/**
 * 典型洪水场次 · 统一档案库数据层（融合原「历史暴雨」与「历史洪水」，并无缝承接「洪后复盘」一键入典型库）
 * - 存储键与 forecast2-replay-store.js 的 TYPICAL_FLOOD_KEY ('yy.typicalFloods.v1') 保持同一真源
 * - 支持：六大河区面雨量 + 逐时面雨量过程（可编辑/CSV 导入导出）、代表站水文响应过程（河道/水库/潮位）、
 *   工程调度与灾情记录、复盘经验沉淀、以及基于多维水文特征的相似洪水自动匹配。
 */
;(function (global) {
  const STORAGE_KEY = 'yy.typicalFloods.v1'
  const SEED_VERSION_KEY = 'yy.typicalFloods.seedVer.v1'
  const SEED_VERSION = '20261223.02'

  const EVENT_TYPE_META = {
    typhoon: { label: '台风型', color: 'red' },
    meiyu: { label: '梅雨型', color: 'arcoblue' },
    convective: { label: '短历时强对流', color: 'orange' },
    rainstorm: { label: '流域暴雨型', color: 'cyan' },
  }

  const STATUS_META = {
    available: { label: '可复用', color: 'green' },
    checking: { label: '待校核', color: 'orange' },
    archived: { label: '已封存', color: 'gray' },
  }

  const SOURCE_OPTIONS = ['洪后复盘归档', '水文年鉴整编', '实测整编', '档案移交', '手工建档']

  const BASIN_META = [
    { key: 'siming', name: '四明山区', weight: 1.32 },
    { key: 'south', name: '南部山区', weight: 1.18 },
    { key: 'upper', name: '上姚江', weight: 0.96 },
    { key: 'lower', name: '下姚江', weight: 0.91 },
    { key: 'west', name: '西上河区', weight: 0.88 },
    { key: 'nw', name: '姚西北区', weight: 0.78 },
  ]

  const RESERVOIR_META = [
    { key: 'smh', name: '四明湖', sub: '大(2)型库区', weight: 1.19 },
    { key: 'lh', name: '梁辉', sub: '中型库区', weight: 1.12 },
    { key: 'lb', name: '陆埠', sub: '中型库区', weight: 1.15 },
    { key: 'sxk', name: '双溪口', sub: '中型库区', weight: 1.23 },
  ]

  function clone(v) {
    return JSON.parse(JSON.stringify(v))
  }

  function round(v, d = 2) {
    const n = Number(v)
    if (!Number.isFinite(n)) return 0
    const p = Math.pow(10, d)
    return Math.round(n * p) / p
  }

  function pad2(n) {
    return n < 10 ? `0${n}` : String(n)
  }

  function formatStamp(dt) {
    const d = dt instanceof Date ? dt : new Date(dt)
    if (!Number.isFinite(d.getTime())) return '2026-08-10 08:00'
    return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())} ${pad2(d.getHours())}:${pad2(d.getMinutes())}`
  }

  function parseStamp(str) {
    const s = String(str || '').trim().replace('T', ' ')
    const ms = Date.parse(s.replace(' ', 'T'))
    return Number.isFinite(ms) ? ms : Date.parse('2021-07-23T08:00:00')
  }

  function addHours(str, h) {
    return formatStamp(new Date(parseStamp(str) + Number(h || 0) * 3600000))
  }

  function diffHours(startStr, endStr) {
    const d = Math.round((parseStamp(endStr) - parseStamp(startStr)) / 3600000)
    return Math.max(6, Math.min(240, Number.isFinite(d) && d > 0 ? d : 72))
  }

  // 依据总面雨量、历时和成因雨型生成平滑且总和严格守恒的逐时面雨量过程
  function buildHourlyRainSeries(totalMm, durationHours, startTime, eventType, targetMax1h) {
    const hrs = Math.max(6, Math.min(168, Math.round(Number(durationHours) || 72)))
    const tot = Math.max(0, Number(totalMm) || 0)
    const t0 = parseStamp(startTime)
    const raw = []
    for (let i = 0; i < hrs; i += 1) {
      const u = hrs > 1 ? i / (hrs - 1) : 0.5
      let w = 0.08
      if (eventType === 'convective') {
        // 单峰尖瘦短历时强对流
        w = Math.exp(-Math.pow((u - 0.38) / 0.14, 2)) + 0.12 * Math.exp(-Math.pow((u - 0.68) / 0.12, 2))
      } else if (eventType === 'meiyu') {
        // 梅雨双峰长历时宽缓型
        w = 0.72 * Math.exp(-Math.pow((u - 0.28) / 0.17, 2)) + 0.92 * Math.exp(-Math.pow((u - 0.68) / 0.19, 2)) + 0.16
      } else {
        // 台风前疏中强后缓（主峰偏中前 + 次峰）
        w = Math.exp(-Math.pow((u - 0.44) / 0.16, 2)) + 0.45 * Math.exp(-Math.pow((u - 0.72) / 0.13, 2)) + 0.08
      }
      raw.push(Math.max(0.01, w))
    }
    const rawSum = raw.reduce((s, v) => s + v, 0) || 1
    let vals = raw.map((v) => round((v / rawSum) * tot, 1))

    // 若指定了 1h 极值且合理，按峰值微调并守恒总量
    if (Number.isFinite(Number(targetMax1h)) && Number(targetMax1h) > 0 && tot > Number(targetMax1h)) {
      const curMax = Math.max(...vals)
      if (curMax > 0 && Math.abs(curMax - Number(targetMax1h)) > 2) {
        const peakIdx = vals.indexOf(curMax)
        const desired = Math.min(tot * 0.68, Number(targetMax1h))
        const restCur = Math.max(0.1, vals.reduce((s, v) => s + v, 0) - vals[peakIdx])
        const restDesired = Math.max(0, tot - desired)
        vals = vals.map((v, idx) => (idx === peakIdx ? round(desired, 1) : round((v / restCur) * restDesired, 1)))
      }
    }

    // 修正舍入残差，保证逐时累加严格等于总面雨量
    const curSum = round(vals.reduce((s, v) => s + v, 0), 1)
    const diff = round(tot - curSum, 1)
    if (Math.abs(diff) >= 0.05 && vals.length) {
      const pIdx = vals.indexOf(Math.max(...vals))
      vals[pIdx] = Math.max(0, round(vals[pIdx] + diff, 1))
    }

    let cum = 0
    return vals.map((mm, idx) => {
      cum = round(cum + mm, 1)
      const ts = formatStamp(new Date(t0 + idx * 3600000))
      return {
        hour: idx + 1,
        time: ts,
        shortTime: ts.slice(5, 16),
        mm,
        cumMm: cum,
      }
    })
  }

  function calcRainMetrics(hourlyRain) {
    const arr = Array.isArray(hourlyRain) ? hourlyRain : []
    const total = round(arr.reduce((s, p) => s + (Number(p.mm) || 0), 0), 1)
    const max1h = arr.length ? round(Math.max(...arr.map((p) => Number(p.mm) || 0)), 1) : 0
    let max3h = 0
    let max24h = 0
    for (let i = 0; i < arr.length; i += 1) {
      let s3 = 0
      for (let j = i; j < Math.min(arr.length, i + 3); j += 1) s3 += Number(arr[j].mm) || 0
      if (s3 > max3h) max3h = s3
      let s24 = 0
      for (let j = i; j < Math.min(arr.length, i + 24); j += 1) s24 += Number(arr[j].mm) || 0
      if (s24 > max24h) max24h = s24
    }
    return {
      totalMm: total,
      max1hMm: round(max1h, 1),
      max3hMm: round(max3h, 1),
      max24hMm: round(max24h, 1),
    }
  }

  function buildBasinRainFromTotal(cityTotalMm, max24hMm, eventType) {
    const tot = Number(cityTotalMm) || 120
    const m24 = Number(max24hMm) || round(tot * 0.58, 1)
    return BASIN_META.map((b) => {
      let factor = b.weight
      if (eventType === 'convective') {
        factor = b.key === 'west' ? 1.28 : (b.key === 'upper' ? 1.08 : (b.key === 'siming' ? 0.82 : 0.94))
      } else if (eventType === 'meiyu') {
        factor = b.key === 'south' ? 1.19 : (b.key === 'siming' ? 1.06 : (b.key === 'upper' ? 1.02 : 0.92))
      }
      return {
        key: b.key,
        name: b.name,
        totalMm: round(tot * factor, 1),
        max24hMm: round(m24 * factor, 1),
      }
    })
  }

  function buildReservoirRainFromTotal(cityTotalMm, max24hMm, eventType) {
    const tot = Number(cityTotalMm) || 120
    const m24 = Number(max24hMm) || round(tot * 0.58, 1)
    return RESERVOIR_META.map((r) => {
      let factor = r.weight
      if (eventType === 'convective') {
        factor = r.key === 'smh' ? 0.90 : (r.key === 'lh' ? 1.04 : 0.95)
      } else if (eventType === 'meiyu') {
        factor = r.key === 'lh' ? 1.18 : (r.key === 'sxk' ? 1.14 : 1.06)
      }
      return {
        key: r.key,
        name: r.name,
        sub: r.sub,
        totalMm: round(tot * factor, 1),
        max24hMm: round(m24 * factor, 1),
      }
    })
  }

  // 构建典型场次代表性水文响应过程（河道水位、四大水库水位与出入库、外江潮位）
  function buildHydroStations(rec) {
    const hrs = Math.max(12, Math.min(168, Number(rec.durationHours) || 72))
    const t0 = parseStamp(rec.startTime)
    const yyPeak = Number(rec.yuyaoObsPeak) || 2.52
    const smhPeak = Number(rec.smhObsPeak) || 16.25
    const tidePeak = Number(rec.tidePeak) || 2.85
    const peakFrac = rec.eventType === 'convective' ? 0.52 : (rec.eventType === 'meiyu' ? 0.66 : 0.56)

    const mkLevelSeries = (baseVal, peakVal, warnVal, ensureVal, lagRatio) => {
      const series = []
      const pIdx = Math.max(2, Math.min(hrs - 3, Math.round(hrs * Math.min(0.82, peakFrac + lagRatio))))
      for (let i = 0; i < hrs; i += 1) {
        const d = i - pIdx
        const spread = d < 0 ? Math.max(3, hrs * 0.22) : Math.max(4, hrs * 0.34)
        const rise = Math.exp(-Math.pow(d / spread, 2))
        const tail = d > 0 ? 0.22 * (peakVal - baseVal) * Math.exp(-d / Math.max(6, hrs * 0.65)) : 0
        const val = round(Math.min(peakVal, baseVal + (peakVal - baseVal) * rise + tail * (1 - rise)), 2)
        const ts = formatStamp(new Date(t0 + i * 3600000))
        series.push({ hour: i + 1, time: ts, shortTime: ts.slice(5, 16), value: val })
      }
      series[pIdx].value = round(peakVal, 2)
      const overWarnHrs = warnVal ? series.filter((x) => x.value >= warnVal).length : 0
      const overEnsureHrs = ensureVal ? series.filter((x) => x.value >= ensureVal).length : 0
      return { series, peakTime: series[pIdx].time, startVal: series[0].value, overWarnHrs, overEnsureHrs }
    }

    const mkTideSeries = (peakVal, phaseShift) => {
      const series = []
      const pIdx = Math.max(2, Math.min(hrs - 3, Math.round(hrs * 0.48)))
      for (let i = 0; i < hrs; i += 1) {
        const astro = 1.45 + 0.92 * Math.sin(((i + phaseShift) / 12.42) * Math.PI * 2)
        const surge = Math.max(0, (peakVal - 2.35) * Math.exp(-Math.pow((i - pIdx) / Math.max(5, hrs * 0.24), 2)))
        const val = round(astro + surge, 2)
        const ts = formatStamp(new Date(t0 + i * 3600000))
        series.push({ hour: i + 1, time: ts, shortTime: ts.slice(5, 16), value: val })
      }
      const maxPt = series.reduce((a, b) => (b.value > a.value ? b : a), series[0])
      const backwaterHrs = series.filter((x) => x.value >= 2.05).length
      return { series, peakVal: maxPt.value, peakTime: maxPt.time, startVal: series[0].value, backwaterHrs }
    }

    const mkResInOut = (resSeries, maxInflow, maxOutflow) => {
      const n = resSeries.length
      const pIn = Math.max(1, Math.round(n * (peakFrac - 0.08)))
      return resSeries.map((pt, i) => {
        const inflow = round(Math.max(8, maxInflow * Math.exp(-Math.pow((i - pIn) / Math.max(3, n * 0.16), 2)) + 10), 1)
        const outBase = i < Math.round(n * 0.18) ? maxOutflow * 0.55 : (i < Math.round(n * 0.72) ? maxOutflow : maxOutflow * 0.42)
        const outflow = round(Math.max(5, Math.min(maxOutflow, outBase * (0.88 + 0.12 * Math.sin(i * 0.4)))), 1)
        return { ...pt, inflow, outflow }
      })
    }

    const yy = mkLevelSeries(1.42, yyPeak, 2.10, 2.60, 0)
    const zt = mkLevelSeries(1.36, round(yyPeak - 0.11, 2), 2.00, 2.50, 0.04)
    const ss = mkLevelSeries(1.40, round(yyPeak - 0.06, 2), 2.10, 2.60, 0.02)
    const zb = mkLevelSeries(1.32, round(yyPeak + 0.04, 2), 1.90, 2.40, -0.02)

    const smh = mkLevelSeries(14.95, smhPeak, 15.28, 17.28, 0.04)
    const lhPeak = round(41.5 + Math.max(0.2, (smhPeak - 15.28) * 1.12), 2)
    const lh = mkLevelSeries(40.85, lhPeak, 41.50, 46.68, 0.02)
    const lbPeak = round(46.19 + Math.max(0.15, (smhPeak - 15.28) * 0.85), 2)
    const lb = mkLevelSeries(45.60, lbPeak, 46.19, 48.19, 0.01)
    const sxkPeak = round(60.10 + Math.max(0.18, (smhPeak - 15.28) * 0.92), 2)
    const sxk = mkLevelSeries(59.45, sxkPeak, 60.10, 67.20, 0.05)

    const rainFactor = Math.max(0.45, Math.min(2.2, (Number(rec.cityObsRainMm) || 160) / 180))
    const smhFull = mkResInOut(smh.series, round(240 * rainFactor, 0), round(Math.min(110, 75 * Math.sqrt(rainFactor)), 0))
    const lhFull = mkResInOut(lh.series, round(135 * rainFactor, 0), round(Math.min(95, 62 * Math.sqrt(rainFactor)), 0))
    const lbFull = mkResInOut(lb.series, round(108 * rainFactor, 0), round(Math.min(90, 56 * Math.sqrt(rainFactor)), 0))
    const sxkFull = mkResInOut(sxk.series, round(115 * rainFactor, 0), round(Math.min(120, 48 * Math.sqrt(rainFactor)), 0))

    const zh = mkTideSeries(tidePeak, 1.2)
    const tjl = mkTideSeries(round(tidePeak + 0.14, 2), 0.6)
    const sjk = mkTideSeries(round(tidePeak - 0.12, 2), 1.8)

    return [
      {
        key: 'st-yy', code: '70304400', name: '余姚站', category: 'river', categoryLabel: '河道水位站',
        unit: 'm', datum: '85国家高程', startVal: yy.startVal, peakVal: round(yyPeak, 2), peakTime: yy.peakTime,
        warn: 2.10, ensure: 2.60, warnLabel: '警戒 2.10 / 保证 2.60', overWarnHrs: yy.overWarnHrs, overEnsureHrs: yy.overEnsureHrs,
        quality: '已整编', series: yy.series,
      },
      {
        key: 'st-zt', code: '70311600', name: '丈亭站', category: 'river', categoryLabel: '河道水位站',
        unit: 'm', datum: '85国家高程', startVal: zt.startVal, peakVal: round(yyPeak - 0.11, 2), peakTime: zt.peakTime,
        warn: 2.00, ensure: 2.50, warnLabel: '警戒 2.00 / 保证 2.50', overWarnHrs: zt.overWarnHrs, overEnsureHrs: zt.overEnsureHrs,
        quality: '已整编', series: zt.series,
      },
      {
        key: 'st-ss', code: '70304700', name: '蜀山大闸上', category: 'river', categoryLabel: '河道水位站',
        unit: 'm', datum: '85国家高程', startVal: ss.startVal, peakVal: round(yyPeak - 0.06, 2), peakTime: ss.peakTime,
        warn: 2.10, ensure: 2.60, warnLabel: '警戒 2.10 / 保证 2.60', overWarnHrs: ss.overWarnHrs, overEnsureHrs: ss.overEnsureHrs,
        quality: '已整编', series: ss.series,
      },
      {
        key: 'st-zb', code: '70309150', name: '渚北站', category: 'river', categoryLabel: '河道水位站',
        unit: 'm', datum: '85国家高程', startVal: zb.startVal, peakVal: round(yyPeak + 0.04, 2), peakTime: zb.peakTime,
        warn: 1.90, ensure: 2.40, warnLabel: '警戒 1.90 / 保证 2.40', overWarnHrs: zb.overWarnHrs, overEnsureHrs: zb.overEnsureHrs,
        quality: '已整编', series: zb.series,
      },
      {
        key: 'res-smh', code: '70305900', name: '四明湖水库', category: 'reservoir', categoryLabel: '重点水库',
        unit: 'm', datum: '85国家高程', startVal: smh.startVal, peakVal: round(smhPeak, 2), peakTime: smh.peakTime,
        warn: 15.28, ensure: 17.28, warnLabel: '汛限 15.28 / 防洪高 17.28', overWarnHrs: smh.overWarnHrs, overEnsureHrs: smh.overEnsureHrs,
        peakInflow: round(Math.max(...smhFull.map((x) => x.inflow)), 1),
        peakOutflow: round(Math.max(...smhFull.map((x) => x.outflow)), 1),
        quality: '已整编', series: smhFull,
      },
      {
        key: 'res-lh', code: '70309080', name: '梁辉水库', category: 'reservoir', categoryLabel: '重点水库',
        unit: 'm', datum: '85国家高程', startVal: lh.startVal, peakVal: lhPeak, peakTime: lh.peakTime,
        warn: 41.50, ensure: 46.68, warnLabel: '汛限 41.50 / 防洪高 46.68', overWarnHrs: lh.overWarnHrs, overEnsureHrs: lh.overEnsureHrs,
        peakInflow: round(Math.max(...lhFull.map((x) => x.inflow)), 1),
        peakOutflow: round(Math.max(...lhFull.map((x) => x.outflow)), 1),
        quality: '已整编', series: lhFull,
      },
      {
        key: 'res-lb', code: '70311400', name: '陆埠水库', category: 'reservoir', categoryLabel: '重点水库',
        unit: 'm', datum: '85国家高程', startVal: lb.startVal, peakVal: lbPeak, peakTime: lb.peakTime,
        warn: 46.19, ensure: 48.19, warnLabel: '汛限 46.19 / 防洪高 48.19', overWarnHrs: lb.overWarnHrs, overEnsureHrs: lb.overEnsureHrs,
        peakInflow: round(Math.max(...lbFull.map((x) => x.inflow)), 1),
        peakOutflow: round(Math.max(...lbFull.map((x) => x.outflow)), 1),
        quality: '已整编', series: lbFull,
      },
      {
        key: 'res-sxk', code: '70311550', name: '双溪口水库', category: 'reservoir', categoryLabel: '重点水库',
        unit: 'm', datum: '85国家高程', startVal: sxk.startVal, peakVal: sxkPeak, peakTime: sxk.peakTime,
        warn: 60.10, ensure: 67.20, warnLabel: '汛限 60.10 / 防洪高 67.20', overWarnHrs: sxk.overWarnHrs, overEnsureHrs: sxk.overEnsureHrs,
        peakInflow: round(Math.max(...sxkFull.map((x) => x.inflow)), 1),
        peakOutflow: round(Math.max(...sxkFull.map((x) => x.outflow)), 1),
        quality: '已整编', series: sxkFull,
      },
      {
        key: 'td-zh', code: '70390001', name: '镇海潮位站', category: 'tide', categoryLabel: '外江潮位站',
        unit: 'm', datum: '85国家高程', startVal: zh.startVal, peakVal: zh.peakVal, peakTime: zh.peakTime,
        warn: 2.50, ensure: 3.10, warnLabel: '顶托参考 2.05 / 警戒 2.50', overWarnHrs: zh.backwaterHrs, overEnsureHrs: 0,
        quality: '已整编', series: zh.series,
      },
      {
        key: 'td-tjl', code: '70701610', name: '陶家路潮位站', category: 'tide', categoryLabel: '外江潮位站',
        unit: 'm', datum: '85国家高程', startVal: tjl.startVal, peakVal: tjl.peakVal, peakTime: tjl.peakTime,
        warn: 2.60, ensure: 3.20, warnLabel: '顶托参考 2.05 / 警戒 2.60', overWarnHrs: tjl.backwaterHrs, overEnsureHrs: 0,
        quality: '已整编', series: tjl.series,
      },
      {
        key: 'td-sjk', code: '70305010', name: '三江口(南潮位)', category: 'tide', categoryLabel: '外江潮位站',
        unit: 'm', datum: '85国家高程', startVal: sjk.startVal, peakVal: sjk.peakVal, peakTime: sjk.peakTime,
        warn: 2.40, ensure: 3.00, warnLabel: '顶托参考 2.05 / 警戒 2.40', overWarnHrs: sjk.backwaterHrs, overEnsureHrs: 0,
        quality: '已整编', series: sjk.series,
      },
    ]
  }

  function createSeeds() {
    return [
      {
        id: 'TYP-201310-FITOW',
        code: 'TF-2013-01',
        name: '2013·10·7 台风「菲特」特大洪水',
        eventType: 'typhoon',
        startTime: '2013-10-06 08:00',
        endTime: '2013-10-09 08:00',
        durationHours: 72,
        source: '水文年鉴整编',
        status: 'available',
        returnPeriod: '超100年一遇',
        tags: ['台风倒槽', '特大暴雨', '天文大潮顶托', '流域全线超保'],
        cityObsRainMm: 322.8,
        max1hMm: 48.5,
        max24hMm: 218.6,
        rainCenter: '四明山区（496.0 mm）',
        yuyaoObsPeak: 3.21,
        smhObsPeak: 17.52,
        resStorageWan: 3820,
        peakReductionPct: 36,
        tidePeak: 3.48,
        tideStation: '镇海站',
        backwaterHrs: 44,
        accuracyGrade: '基准经典',
        responsePeak: '余姚市防指 Ⅰ 级应急响应',
        summary: '受台风「菲特」倒槽与北方冷空气叠加影响，余姚市普降特大暴雨，过程面雨量 322.8 mm，叠加农历九月初三天文大潮，姚江干流全线超保证水位，余姚站最高水位达 3.21 m（历史实测极值），成为姚江流域防洪规划与联合调度极限校核标杆场次。',
        dispatchList: [
          { projName: '四明湖水库', projType: 'reservoir', opCount: 6, maxFlow: 112, totalVol: 2140, note: '汛前腾库不足，洪峰期控泄保坝并兼顾下游错峰' },
          { projName: '梁辉水库', projType: 'reservoir', opCount: 5, maxFlow: 88, totalVol: 1180, note: '高水位拦蓄错峰，后期持续控泄退水' },
          { projName: '陆埠水库', projType: 'reservoir', opCount: 4, maxFlow: 82, totalVol: 760, note: '洪峰时段控泄不超过 85 m³/s' },
          { projName: '陶家路闸', projType: 'sluice', opCount: 8, maxFlow: 295, totalVol: 3420, note: '抢抓低潮窗口全力北排入杭州湾' },
          { projName: '姚江大闸', projType: 'sluice', opCount: 10, maxFlow: 680, totalVol: 6150, note: '潮汐顶托严重，36 孔见缝插针候潮排涝' },
          { projName: '陶家路泵站', projType: 'pump', opCount: 4, maxFlow: 192, totalVol: 1860, note: '顶托时段满负荷强排北泄' },
        ],
        impactSummary: {
          affectedArea: '余姚主城区、陆埠镇、梁弄镇、丈亭镇及姚江两岸低洼片区',
          maxFloodDepth: '主城区部分低洼路段积水超 1.0 m，持续退水约 5 天',
          benefitNote: '四大水库合计拦蓄洪水约 3,820 万m³，有效推迟余姚站洪峰到来约 8 小时。',
        },
        lessons: {
          rainFeature: '台风登陆前后外围倒槽与冷空气结合，导致四明山区地形增幅极其显著，24h 降雨占比高达 68%。',
          dispatchHighlight: '北部沿湾口门（陶家路、临海浦）北排分洪作用关键，有效缓解了姚江东泄顶托压力。',
          weakPoints: '1. 强降雨来临前水库预泄窗口偏短，腾库容有限；2. 外江持续高潮顶托期间平原强排能力不足。',
          modelAdvice: '作为极端暴雨洪水极限压力测试基准，推荐用于「设计暴雨+大潮」组合情景和北排工程扩容论证。',
        },
        archivedAt: '2014-05-18 10:00',
        archivedBy: '市水文整编组',
      },
      {
        id: 'TYP-202107-INFA',
        code: 'TF-2021-02',
        name: '2021·7·25 台风「烟花」流域大洪水',
        eventType: 'typhoon',
        startTime: '2021-07-22 08:00',
        endTime: '2021-07-26 08:00',
        durationHours: 96,
        source: '实测整编',
        status: 'available',
        returnPeriod: '约50年一遇',
        tags: ['慢行台风', '提前预泄', '天文大潮顶托', '库河联调示范'],
        cityObsRainMm: 294.5,
        max1hMm: 39.2,
        max24hMm: 162.4,
        rainCenter: '四明山区（418.2 mm）',
        yuyaoObsPeak: 3.16,
        smhObsPeak: 16.88,
        resStorageWan: 4460,
        peakReductionPct: 42,
        tidePeak: 3.36,
        tideStation: '镇海站',
        backwaterHrs: 52,
        accuracyGrade: '甲级方案',
        responsePeak: '余姚市防指 Ⅰ 级应急响应',
        summary: '台风「烟花」移速缓慢、影响时间长达 96 小时，全市面雨量 294.5 mm 并遭遇农历六月十六天文大潮。四明湖等骨干水库提前 48 小时预泄腾库，联合沿湾泵站提前强排，实现了特大暴雨叠加天文大潮下的可控防御。',
        dispatchList: [
          { projName: '四明湖水库', projType: 'reservoir', opCount: 7, maxFlow: 85, totalVol: 2680, note: '台风登陆前 48h 提前预泄腾库 1,850 万m³，洪峰期拦蓄削峰 42%' },
          { projName: '梁辉水库', projType: 'reservoir', opCount: 5, maxFlow: 76, totalVol: 1090, note: '前置预泄降至汛限下 0.8m，洪水期平稳错峰' },
          { projName: '双溪口水库', projType: 'reservoir', opCount: 4, maxFlow: 52, totalVol: 620, note: '有效拦蓄南部山区入流，减轻下游丈亭段压力' },
          { projName: '陶家路闸', projType: 'sluice', opCount: 11, maxFlow: 310, totalVol: 4180, note: '提前预排压低河网底水至 1.25m 以下' },
          { projName: '乐安湖泵站', projType: 'pump', opCount: 6, maxFlow: 118, totalVol: 1420, note: '提前 0.25m 开机强排，有效守护主城区河网' },
          { projName: '泗门泵站', projType: 'pump', opCount: 5, maxFlow: 96, totalVol: 1210, note: '连续强排 64h，保障姚西北平原排涝安全' },
        ],
        impactSummary: {
          affectedArea: '四明山局部山洪沟道、姚江低洼农田及部分沿江老旧小区',
          maxFloodDepth: '主城区核心干道无大面积长时间深积水，较 2013「菲特」显著减轻',
          benefitNote: '通过提前预泄与北排强排联合调度，降低余姚站洪峰水位约 0.28 m，减少受淹面积超 60%。',
        },
        lessons: {
          rainFeature: '台风路径缓慢摆动，总雨量接近「菲特」但雨强相对分散、历时更长（96h），且与天文大潮顶托重叠超 50h。',
          dispatchHighlight: '「提前预泄腾库 + 河网预排腾容 + 洪峰期错峰拦蓄」三段式库河联调机制成效突出。',
          weakPoints: '长时间满负荷运行下个别闸站启闭频次偏高，下游河姆渡段堤顶超高一度逼近警戒余量。',
          modelAdvice: '建议在台风慢行且预报面雨量 >200 mm 时，默认将四明湖前期控泄提至 80~85 m³/s，骨干泵站开机水位下调 0.25 m。',
        },
        archivedAt: '2021-09-12 16:30',
        archivedBy: '王立群',
      },
      {
        id: 'TYP-202209-MUIFA',
        code: 'TF-2022-03',
        name: '2022·9·14 台风「梅花」流域洪水',
        eventType: 'typhoon',
        startTime: '2022-09-14 06:00',
        endTime: '2022-09-17 06:00',
        durationHours: 72,
        source: '水文年鉴整编',
        status: 'available',
        returnPeriod: '约20年一遇',
        tags: ['北上台风', '库河联调', '精准预泄'],
        cityObsRainMm: 186.4,
        max1hMm: 42.6,
        max24hMm: 138.2,
        rainCenter: '四明山区（246.5 mm）',
        yuyaoObsPeak: 2.76,
        smhObsPeak: 16.45,
        resStorageWan: 2940,
        peakReductionPct: 39,
        tidePeak: 3.05,
        tideStation: '镇海站',
        backwaterHrs: 28,
        accuracyGrade: '甲级方案',
        responsePeak: '余姚市防指 Ⅱ 级应急响应',
        summary: '台风「梅花」北上登陆舟山前后给姚江流域带来 186.4 mm 强降雨，短时雨强达 42.6 mm/h。依托精准预报实施四库与沿江闸泵联调，余姚站最高水位 2.76 m（略超保证 0.16 m），全流域工程安全度汛。',
        dispatchList: [
          { projName: '四明湖水库', projType: 'reservoir', opCount: 5, maxFlow: 72, totalVol: 1580, note: '按 70 m³/s 均匀预泄，洪峰期顺利拦蓄' },
          { projName: '陆埠水库', projType: 'reservoir', opCount: 3, maxFlow: 60, totalVol: 540, note: '严格控制在下游安全泄量以内' },
          { projName: '蜀山大闸', projType: 'sluice', opCount: 6, maxFlow: 245, totalVol: 2150, note: '按水位差自动启闭调控姚江中游水位' },
          { projName: '侯青江泵站', projType: 'pump', opCount: 4, maxFlow: 76, totalVol: 680, note: '城区内涝风险时段及时开机抽排' },
        ],
        impactSummary: {
          affectedArea: '姚江干流沿线低洼滩地及个别下穿立交短时积水',
          maxFloodDepth: '城区无成片受淹，次日即快速回落至警戒水位以下',
          benefitNote: '预报余姚站洪峰误差仅 +0.06 m，实现了“精准预报—精准预泄—洪后保蓄”双赢。',
        },
        lessons: {
          rainFeature: '台风移速较快，核心降雨集中在 24 小时内（占比 74%），对洪峰预见期响应速度要求高。',
          dispatchHighlight: '后期及时收闸回蓄，洪后四明湖维持在 15.65 m 附近，兼顾了秋冬季城乡保供水需求。',
          weakPoints: '部分支流中小水库入流响应快于干流，需进一步缩短滚动预报间隔至 3 小时。',
          modelAdvice: '适用于 20 年一遇常规台风防御预案演练及“防洪+洪后保供”均衡参数率定。',
        },
        archivedAt: '2022-11-10 14:00',
        archivedBy: '市水文整编组',
      },
      {
        id: 'TYP-202106-MEIYU',
        code: 'TF-2021-04',
        name: '2021·6·18 梅汛期持续强暴雨洪水',
        eventType: 'meiyu',
        startTime: '2021-06-18 00:00',
        endTime: '2021-06-21 12:00',
        durationHours: 84,
        source: '档案移交',
        status: 'available',
        returnPeriod: '约10年一遇',
        tags: ['梅雨连阴雨', '前期土壤饱和', '长历时双峰'],
        cityObsRainMm: 148.2,
        max1hMm: 31.4,
        max24hMm: 86.5,
        rainCenter: '南部山区 / 梁辉（176.4 mm）',
        yuyaoObsPeak: 2.38,
        smhObsPeak: 15.82,
        resStorageWan: 1920,
        peakReductionPct: 31,
        tidePeak: 2.52,
        tideStation: '镇海站',
        backwaterHrs: 14,
        accuracyGrade: '乙级方案',
        responsePeak: '余姚市防指 Ⅲ 级应急响应',
        summary: '梅雨期连续性强降雨历时 84 小时，前期连续降水导致流域土壤接近饱和、产流系数偏高。面雨量 148.2 mm，梁辉水库与上姚江片区降雨偏强，余姚站最高水位 2.38 m（超警戒 0.28 m），未超保证水位。',
        dispatchList: [
          { projName: '梁辉水库', projType: 'reservoir', opCount: 4, maxFlow: 55, totalVol: 780, note: '梅雨双峰间歇期加大控泄腾库，迎战第二轮雨峰' },
          { projName: '四明湖水库', projType: 'reservoir', opCount: 3, maxFlow: 48, totalVol: 960, note: '保持汛限附近平稳调控，洪后蓄水充足' },
          { projName: '姚江大闸', projType: 'sluice', opCount: 9, maxFlow: 520, totalVol: 4320, note: '外江潮位适中，充分利用自排窗口降低内河水位' },
        ],
        impactSummary: {
          affectedArea: '梁辉溪沿线及西上河区低洼农田短暂积涝',
          maxFloodDepth: '无城区明显内涝，农田排涝历时控制在 18 小时内',
          benefitNote: '利用外江低潮自排为主、泵站辅助，兼顾了能耗经济性与防洪安全。',
        },
        lessons: {
          rainFeature: '典型梅雨双峰过程，单小时雨强不大但累计历时长，前期湿润使后期径流系数高达 0.78。',
          dispatchHighlight: '两峰间歇窗口及时预排河网并小流量腾库，避免了二峰叠加超保。',
          weakPoints: '首轮计算前期土壤蓄水偏干估，导致初峰预报偏低约 0.14 m。',
          modelAdvice: '梅汛期持续降雨应重点核查新安江模型前期土壤含水量，适合作为梅雨型连阴雨典型场次演练。',
        },
        archivedAt: '2021-08-05 09:20',
        archivedBy: '陈工',
      },
      {
        id: 'TYP-202406-CONV',
        code: 'TF-2024-05',
        name: '2024·6·22 局地短历时极端暴雨',
        eventType: 'convective',
        startTime: '2024-06-22 14:00',
        endTime: '2024-06-23 02:00',
        durationHours: 12,
        source: '实测整编',
        status: 'available',
        returnPeriod: '约5年一遇',
        tags: ['强对流', '短历时高雨强', '城区排涝'],
        cityObsRainMm: 92.6,
        max1hMm: 56.2,
        max24hMm: 92.6,
        rainCenter: '西上河区 / 牟山湖（118.4 mm）',
        yuyaoObsPeak: 2.18,
        smhObsPeak: 15.36,
        resStorageWan: 680,
        peakReductionPct: 24,
        tidePeak: 2.31,
        tideStation: '陶家路站',
        backwaterHrs: 6,
        accuracyGrade: '乙级方案',
        responsePeak: '余姚市防指 Ⅳ 级应急响应',
        summary: '局地强对流引发的短历时极端暴雨，12 小时全市面雨量 92.6 mm，最大 1 小时雨强高达 56.2 mm/h，降雨中心偏于牟山湖及主城区西侧。河网陡涨陡落，主要考验城区下穿立交及骨干排涝泵站的快速响应能力。',
        dispatchList: [
          { projName: '乐安湖泵站', projType: 'pump', opCount: 3, maxFlow: 112, totalVol: 320, note: '暴雨突袭后 15 分钟内全部 6 台机组投入满负荷强排' },
          { projName: '侯青江泵站', projType: 'pump', opCount: 2, maxFlow: 78, totalVol: 210, note: '配合主城区管网快速抽排缓解道路积水' },
          { projName: '临海浦闸', projType: 'sluice', opCount: 2, maxFlow: 165, totalVol: 480, note: '外江低潮自排畅通，迅速消落西上河区水位' },
        ],
        impactSummary: {
          affectedArea: '牟山湖周边、兰江街道及南雷路等 3 处下穿立交短时积水',
          maxFloodDepth: '局部低洼路面瞬时积水 25~35 cm，雨停后 2 小时内全部排空',
          benefitNote: '泵站快速响应有效遏制了主城区内河超警时长（仅超警 3 小时）。',
        },
        lessons: {
          rainFeature: '极强局地对流，1h 降雨占全场雨量 60% 以上，传统 6h 预报步长难以捕捉雨峰尖锐特征。',
          dispatchHighlight: '短临预警触发泵站即时开机，抢排效率显著优于滞后人工下令。',
          weakPoints: '山区与平原降雨空间差异极大，单点雨强极值容易触发城市局部内涝。',
          modelAdvice: '适合用于 6~24h 短临强对流内涝情景推演与骨干泵站开机水位阈值优化。',
        },
        archivedAt: '2024-07-10 11:15',
        archivedBy: '王立群',
      },
      {
        id: 'TYP-201908-LEKIMA',
        code: 'TF-2019-06',
        name: '2019·8·10 台风「利奇马」流域洪水',
        eventType: 'typhoon',
        startTime: '2019-08-09 08:00',
        endTime: '2019-08-12 08:00',
        durationHours: 72,
        source: '水文年鉴整编',
        status: 'available',
        returnPeriod: '约20年一遇',
        tags: ['超强台风', '山区暴雨中心', '提前预泄'],
        cityObsRainMm: 214.6,
        max1hMm: 44.8,
        max24hMm: 158.4,
        rainCenter: '四明山区（312.5 mm）',
        yuyaoObsPeak: 2.86,
        smhObsPeak: 16.62,
        resStorageWan: 3260,
        peakReductionPct: 40,
        tidePeak: 3.18,
        tideStation: '镇海站',
        backwaterHrs: 32,
        accuracyGrade: '甲级方案',
        responsePeak: '余姚市防指 Ⅰ 级应急响应',
        summary: '超强台风「利奇马」登陆温岭后北上，余姚过程面雨量 214.6 mm，四明山区雨量超 300 mm。四大水库提前预泄腾库并实施精准错峰，余姚站最高水位 2.86 m，有效保障主城区防洪安全。',
        dispatchList: [
          { projName: '四明湖水库', projType: 'reservoir', opCount: 6, maxFlow: 78, totalVol: 1920, note: '提前 36h 预泄腾库，主峰时段拦蓄削峰' },
          { projName: '梁辉水库', projType: 'reservoir', opCount: 4, maxFlow: 68, totalVol: 920, note: '维持安全泄量平稳错峰' },
          { projName: '姚江大闸', projType: 'sluice', opCount: 9, maxFlow: 590, totalVol: 4860, note: '候潮抢排全力降低干流底水' },
          { projName: '陶家路泵站', projType: 'pump', opCount: 5, maxFlow: 185, totalVol: 1380, note: '高潮顶托期连续北排强抽' },
        ],
        impactSummary: {
          affectedArea: '四明山镇、梁弄镇局部山洪沟道及姚江沿线低洼农田',
          maxFloodDepth: '主城区无明显大面积积水，山区道路局部短暂漫水',
          benefitNote: '库河联调有效降低余姚站洪峰水位约 0.24 m。',
        },
        lessons: {
          rainFeature: '台风本体外围螺旋雨带持续扫过四明山区，地形雨增幅突出。',
          dispatchHighlight: '预泄启动果断、北排泵闸提前压低平原河网水位。',
          weakPoints: '山区小流域汇流陡涨，局部山洪预警提前量仍需加强。',
          modelAdvice: '适用于超强台风北上路径下的山区—平原联合调度推演。',
        },
        archivedAt: '2019-10-15 09:30',
        archivedBy: '市水文整编组',
      },
      {
        id: 'TYP-201507-CHANHOM',
        code: 'TF-2015-07',
        name: '2015·7·11 台风「灿鸿」流域洪水',
        eventType: 'typhoon',
        startTime: '2015-07-10 08:00',
        endTime: '2015-07-13 08:00',
        durationHours: 72,
        source: '水文年鉴整编',
        status: 'available',
        returnPeriod: '约20年一遇',
        tags: ['近海北上', '大风增水', '库河联调'],
        cityObsRainMm: 228.4,
        max1hMm: 37.6,
        max24hMm: 168.2,
        rainCenter: '四明山区（342.0 mm）',
        yuyaoObsPeak: 2.91,
        smhObsPeak: 16.74,
        resStorageWan: 3410,
        peakReductionPct: 38,
        tidePeak: 3.24,
        tideStation: '镇海站',
        backwaterHrs: 35,
        accuracyGrade: '甲级方案',
        responsePeak: '余姚市防指 Ⅰ 级应急响应',
        summary: '台风「灿鸿」在舟山朱家尖登陆，带来 228.4 mm 强降雨及明显风暴增水。依托“菲特”洪后新建北排工程与水库提前腾库，余姚站最高水位控制在 2.91 m，较同等雨量级显著减灾。',
        dispatchList: [
          { projName: '四明湖水库', projType: 'reservoir', opCount: 6, maxFlow: 82, totalVol: 2060, note: '提前预泄腾库并洪峰期拦洪削峰' },
          { projName: '陆埠水库', projType: 'reservoir', opCount: 4, maxFlow: 70, totalVol: 680, note: '控泄减轻姚江上游叠加压力' },
          { projName: '陶家路闸', projType: 'sluice', opCount: 8, maxFlow: 280, totalVol: 3120, note: '北排通道全开抢抓低潮自排' },
          { projName: '姚江大闸', projType: 'sluice', opCount: 9, maxFlow: 610, totalVol: 5140, note: '高潮挡潮、落潮全孔泄洪' },
        ],
        impactSummary: {
          affectedArea: '姚江上游低洼滩地及局部老旧片区短暂积水',
          maxFloodDepth: '主城区基本未受淹，48h 内全线回落至警戒水位以下',
          benefitNote: '新扩建北排工程首次实战检验，分洪效益显著。',
        },
        lessons: {
          rainFeature: '台风近海登陆带来强风暴增水，外江高潮顶托历时较长。',
          dispatchHighlight: '东排姚江与北排杭州湾双通道协同发力。',
          weakPoints: '外海增水预报偏差容易影响开闸窗口判断。',
          modelAdvice: '适合用于风暴潮增水边界条件敏感性分析。',
        },
        archivedAt: '2015-09-20 14:00',
        archivedBy: '市水文整编组',
      },
      {
        id: 'TYP-201208-HAIKUI',
        code: 'TF-2012-08',
        name: '2012·8·8 台风「海葵」强降雨洪水',
        eventType: 'typhoon',
        startTime: '2012-08-07 14:00',
        endTime: '2012-08-10 14:00',
        durationHours: 72,
        source: '档案移交',
        status: 'available',
        returnPeriod: '约20年一遇',
        tags: ['正面登陆', '集中强降雨', '山区产流快'],
        cityObsRainMm: 206.5,
        max1hMm: 46.2,
        max24hMm: 164.0,
        rainCenter: '南部山区 / 陆埠（298.4 mm）',
        yuyaoObsPeak: 2.82,
        smhObsPeak: 16.58,
        resStorageWan: 3080,
        peakReductionPct: 35,
        tidePeak: 2.98,
        tideStation: '镇海站',
        backwaterHrs: 26,
        accuracyGrade: '乙级方案',
        responsePeak: '余姚市防指 Ⅱ 级应急响应',
        summary: '台风「海葵」在象山登陆后西行穿境，24 小时强降雨高度集中，南部山区及陆埠片区雨量近 300 mm。干流快速涨水至 2.82 m，水库群拦蓄有效避免了下游堤防漫溢。',
        dispatchList: [
          { projName: '陆埠水库', projType: 'reservoir', opCount: 5, maxFlow: 74, totalVol: 720, note: '暴雨中心区域重点控泄保坝' },
          { projName: '四明湖水库', projType: 'reservoir', opCount: 4, maxFlow: 70, totalVol: 1740, note: '洪峰时段严控下泄流量' },
          { projName: '蜀山大闸', projType: 'sluice', opCount: 7, maxFlow: 260, totalVol: 2380, note: '精准调控上下游水位衔接' },
        ],
        impactSummary: {
          affectedArea: '陆埠镇、大隐镇沿溪低洼片区及姚江两岸农田',
          maxFloodDepth: '局部低洼区域积水 30~50 cm，次日陆续退水',
          benefitNote: '陆埠与四明湖联合拦蓄有效压低中下游洪峰。',
        },
        lessons: {
          rainFeature: '台风登陆穿境导致南部山区短时雨强极大，支流汇流迅猛。',
          dispatchHighlight: '陆埠水库与干流闸门联动调度及时有效。',
          weakPoints: '中小支流测站密度不足时产流估算存在滞后。',
          modelAdvice: '适合用于台风正面登陆、降雨中心偏南情景的参数率定。',
        },
        archivedAt: '2013-03-12 10:00',
        archivedBy: '市水文整编组',
      },
      {
        id: 'TYP-202006-MEIYU',
        code: 'TF-2020-09',
        name: '2020·6·28 超长梅汛期流域洪水',
        eventType: 'meiyu',
        startTime: '2020-06-27 08:00',
        endTime: '2020-07-01 08:00',
        durationHours: 96,
        source: '实测整编',
        status: 'available',
        returnPeriod: '约10年一遇',
        tags: ['暴力梅', '长历时高底水', '连续排涝'],
        cityObsRainMm: 172.8,
        max1hMm: 34.5,
        max24hMm: 94.2,
        rainCenter: '四明山区（215.0 mm）',
        yuyaoObsPeak: 2.54,
        smhObsPeak: 16.12,
        resStorageWan: 2450,
        peakReductionPct: 33,
        tidePeak: 2.64,
        tideStation: '镇海站',
        backwaterHrs: 22,
        accuracyGrade: '甲级方案',
        responsePeak: '余姚市防指 Ⅲ 级应急响应',
        summary: '2020 年超长梅雨期尾段强降雨持续 96 小时，前期连续降水使流域河网底水偏高、水库蓄满率超 80%。通过持续候潮自排与水库错峰下泄，余姚站最高水位 2.54 m，成功守住保证水位红线。',
        dispatchList: [
          { projName: '四明湖水库', projType: 'reservoir', opCount: 5, maxFlow: 62, totalVol: 1420, note: '高底水条件下滚动控泄，严防超汛限过多' },
          { projName: '双溪口水库', projType: 'reservoir', opCount: 4, maxFlow: 46, totalVol: 540, note: '平稳削峰并兼顾后期保供蓄水' },
          { projName: '姚江大闸', projType: 'sluice', opCount: 12, maxFlow: 540, totalVol: 5420, note: '连续 4 天候潮自排累计泄洪超 5,400 万m³' },
        ],
        impactSummary: {
          affectedArea: '姚西北及上姚江局部低洼农田短暂渍涝',
          maxFloodDepth: '无城镇内涝灾情，干流全程未超保证水位',
          benefitNote: '高底水条件下精准抓住每一次低潮自排窗口，节省大量泵站能耗。',
        },
        lessons: {
          rainFeature: '长历时连续降水叠加高土壤含水量，退水过程缓慢。',
          dispatchHighlight: '连续多潮次精细候潮调度与水库小流量持续预泄配合得当。',
          weakPoints: '前期高底水导致平原河网调蓄容积偏小。',
          modelAdvice: '适用于超长梅雨期、高初态水位条件下的连续滚动演练。',
        },
        archivedAt: '2020-08-18 15:20',
        archivedBy: '王立群',
      },
      {
        id: 'TYP-202307-DOKSURI',
        code: 'TF-2023-10',
        name: '2023·7·28 台风「杜苏芮」外围暴雨',
        eventType: 'typhoon',
        startTime: '2023-07-27 12:00',
        endTime: '2023-07-29 12:00',
        durationHours: 48,
        source: '实测整编',
        status: 'available',
        returnPeriod: '约10年一遇',
        tags: ['远距离台风倒槽', '山区局地强雨', '快速响应'],
        cityObsRainMm: 134.5,
        max1hMm: 49.0,
        max24hMm: 108.6,
        rainCenter: '四明山区（189.2 mm）',
        yuyaoObsPeak: 2.34,
        smhObsPeak: 15.78,
        resStorageWan: 1680,
        peakReductionPct: 30,
        tidePeak: 2.58,
        tideStation: '镇海站',
        backwaterHrs: 15,
        accuracyGrade: '甲级方案',
        responsePeak: '余姚市防指 Ⅲ 级应急响应',
        summary: '受台风「杜苏芮」远距离外围螺旋雨带与地形抬升共同影响，48 小时面雨量 134.5 mm，局部小时雨强近 50 mm/h。水库预泄与平原泵闸迅速联动，全流域平稳过峰。',
        dispatchList: [
          { projName: '四明湖水库', projType: 'reservoir', opCount: 3, maxFlow: 58, totalVol: 960, note: '提前小流量预泄腾库，洪后蓄至汛限附近' },
          { projName: '梁辉水库', projType: 'reservoir', opCount: 3, maxFlow: 52, totalVol: 580, note: '控制下泄保障下游支流安全' },
          { projName: '临海浦闸', projType: 'sluice', opCount: 5, maxFlow: 190, totalVol: 1480, note: '外江自排畅通，快速降低北片水位' },
        ],
        impactSummary: {
          affectedArea: '山区个别公路边坡短暂汇水，主城区无明显积水',
          maxFloodDepth: '余姚站仅超警戒 0.24 m，历时不足 12 小时',
          benefitNote: '远距离台风倒槽突发强降雨下的敏捷调度典型案例。',
        },
        lessons: {
          rainFeature: '台风中心远离但外围倒槽雨带极易在四明山区停滞触发强对流。',
          dispatchHighlight: '短临雷达外推预警与水库快速控泄衔接顺畅。',
          weakPoints: '数值天气模式对远距离倒槽落区预报不确定性较高。',
          modelAdvice: '适合用于台风外围雨带不确定性（雨量缩放/雨峰平移）多情景推演。',
        },
        archivedAt: '2023-09-04 11:00',
        archivedBy: '陈工',
      },
      {
        id: 'TYP-201606-MEIYU',
        code: 'TF-2016-11',
        name: '2016·6·19 梅汛期流域性暴雨洪水',
        eventType: 'meiyu',
        startTime: '2016-06-19 00:00',
        endTime: '2016-06-21 12:00',
        durationHours: 60,
        source: '水文年鉴整编',
        status: 'available',
        returnPeriod: '约5年一遇',
        tags: ['典型梅雨', '双峰叠加', '自排为主'],
        cityObsRainMm: 118.6,
        max1hMm: 29.8,
        max24hMm: 78.4,
        rainCenter: '上姚江 / 四明山区（146.2 mm）',
        yuyaoObsPeak: 2.26,
        smhObsPeak: 15.64,
        resStorageWan: 1320,
        peakReductionPct: 27,
        tidePeak: 2.42,
        tideStation: '镇海站',
        backwaterHrs: 11,
        accuracyGrade: '乙级方案',
        responsePeak: '余姚市防指 Ⅳ 级应急响应',
        summary: '梅雨锋面稳定维持带来 60 小时连续降雨，过程面雨量 118.6 mm，外江潮位较低、自排条件良好。以姚江大闸、陶家路闸自排为主，辅以水库稳健调控，平稳度汛。',
        dispatchList: [
          { projName: '四明湖水库', projType: 'reservoir', opCount: 3, maxFlow: 45, totalVol: 780, note: '汛限附近控泄，保障洪后蓄水' },
          { projName: '姚江大闸', projType: 'sluice', opCount: 7, maxFlow: 460, totalVol: 3250, note: '充分利用低潮自排降低干流水位' },
          { projName: '陶家路闸', projType: 'sluice', opCount: 5, maxFlow: 210, totalVol: 1620, note: '协同北排减轻东排压力' },
        ],
        impactSummary: {
          affectedArea: '仅局部沿河低洼滩地短暂过水，无灾情上报',
          maxFloodDepth: '余姚站超警戒 0.16 m，迅速回落',
          benefitNote: '常规中小洪水经济运行调度范例。',
        },
        lessons: {
          rainFeature: '降雨分布相对均匀、雨强温和，产流响应平稳。',
          dispatchHighlight: '优先水闸自排、减少泵站高耗能开机，实现经济防洪。',
          weakPoints: '常规场次易出现预泄偏多导致洪后蓄水不足的问题。',
          modelAdvice: '适用于 5 年一遇常规中小洪水「防洪与保供均衡」调度测试。',
        },
        archivedAt: '2016-11-08 16:00',
        archivedBy: '市水文整编组',
      },
    ]
  }

  // 把任意记录（含洪后复盘一键入库记录）补全为统一全要素结构
  function normalizeRecord(raw) {
    const r = clone(raw || {})
    r.id = r.id || ('TYP-' + Date.now().toString(36).toUpperCase())
    r.code = r.code || r.id
    r.name = String(r.name || '未命名典型洪水场次')
    r.eventType = EVENT_TYPE_META[r.eventType] ? r.eventType : 'typhoon'
    r.startTime = r.startTime || '2026-08-10 08:00'
    r.endTime = r.endTime || addHours(r.startTime, Number(r.durationHours) || 72)
    r.durationHours = Number(r.durationHours) > 0 ? Number(r.durationHours) : diffHours(r.startTime, r.endTime)
    r.source = r.source || '手工建档'
    r.status = STATUS_META[r.status] ? r.status : 'available'
    const isReorgSource = ['水文年鉴整编', '实测整编', '洪后复盘归档', '档案移交'].includes(r.source)
    r.dataQualityTag = r.dataQualityTag || (isReorgSource ? '实测整编' : '概化推算')
    r.returnPeriod = r.returnPeriod || (Number(r.cityObsRainMm) >= 280 ? '约50年一遇' : (Number(r.cityObsRainMm) >= 170 ? '约20年一遇' : '约10年一遇'))
    r.returnPeriodRain = r.returnPeriodRain || (Number(r.cityObsRainMm) >= 300 ? '超100年一遇' : (Number(r.cityObsRainMm) >= 220 ? '约50年一遇' : (Number(r.cityObsRainMm) >= 160 ? '约20年一遇' : (Number(r.cityObsRainMm) >= 110 ? '约10年一遇' : '约5年一遇'))))
    r.returnPeriodFlood = r.returnPeriodFlood || r.returnPeriod
    r.returnPeriodTide = r.returnPeriodTide || (Number(r.tidePeak || 2.8) >= 3.35 ? '约50年一遇' : (Number(r.tidePeak || 2.8) >= 3.10 ? '约20年一遇' : (Number(r.tidePeak || 2.8) >= 2.75 ? '约10年一遇' : '常遇潮汛')))
    r.tags = Array.isArray(r.tags) && r.tags.length
      ? r.tags
      : [EVENT_TYPE_META[r.eventType].label, r.source === '洪后复盘归档' ? '复盘归档' : '历史典型']
    r.cityObsRainMm = round(Number(r.cityObsRainMm) || 128.4, 1)

    if (!Array.isArray(r.hourlyRain) || !r.hourlyRain.length) {
      r.hourlyRain = buildHourlyRainSeries(r.cityObsRainMm, r.durationHours, r.startTime, r.eventType, r.max1hMm)
    } else {
      let cum = 0
      r.hourlyRain = r.hourlyRain.map((p, idx) => {
        const mm = Math.max(0, round(Number(p.mm) || 0, 1))
        cum = round(cum + mm, 1)
        const ts = p.time || addHours(r.startTime, idx)
        return { hour: idx + 1, time: ts, shortTime: String(ts).slice(5, 16), mm, cumMm: cum }
      })
    }
    const rm = calcRainMetrics(r.hourlyRain)
    r.cityObsRainMm = rm.totalMm
    r.max1hMm = rm.max1hMm
    r.max3hMm = rm.max3hMm
    r.max24hMm = rm.max24hMm

    if (!Array.isArray(r.basinRain) || !r.basinRain.length) {
      r.basinRain = buildBasinRainFromTotal(r.cityObsRainMm, r.max24hMm, r.eventType)
    }
    if (!Array.isArray(r.reservoirRain) || !r.reservoirRain.length) {
      if (Array.isArray(r.periodRainfall) && r.periodRainfall.length > 1) {
        const resPicked = r.periodRainfall
          .filter((x) => x && (x.key && x.key !== 'city') && (x.name || x.zone))
          .map((x, idx) => ({
            key: x.key || `res-${idx}`,
            name: x.name || x.zone,
            sub: x.sub || '水库库区',
            totalMm: round(Number(x.obsMm != null ? x.obsMm : (x.totalMm || r.cityObsRainMm)), 1),
            max24hMm: round(Number(x.max24hMm != null ? x.max24hMm : (Number(x.obsMm || r.cityObsRainMm) * 0.62)), 1),
          }))
        if (resPicked.length) r.reservoirRain = resPicked
      }
      if (!Array.isArray(r.reservoirRain) || !r.reservoirRain.length) {
        r.reservoirRain = buildReservoirRainFromTotal(r.cityObsRainMm, r.max24hMm, r.eventType)
      }
    }
    if (!r.rainCenter && r.basinRain.length) {
      const top = r.basinRain.reduce((a, b) => (b.totalMm > a.totalMm ? b : a), r.basinRain[0])
      r.rainCenter = `${top.name}（${top.totalMm} mm）`
    }

    r.yuyaoObsPeak = r.yuyaoObsPeak != null ? round(Number(r.yuyaoObsPeak), 2) : round(Math.min(3.18, 1.95 + r.cityObsRainMm * 0.0042), 2)
    r.smhObsPeak = r.smhObsPeak != null ? round(Number(r.smhObsPeak), 2) : round(Math.min(17.45, 15.10 + r.cityObsRainMm * 0.0072), 2)
    r.resStorageWan = r.resStorageWan != null ? Math.round(Number(r.resStorageWan)) : Math.round(r.cityObsRainMm * 12.5)
    r.peakReductionPct = r.peakReductionPct != null ? Math.round(Number(r.peakReductionPct)) : Math.min(48, Math.max(18, Math.round(22 + r.cityObsRainMm * 0.06)))
    r.tidePeak = r.tidePeak != null ? round(Number(r.tidePeak), 2) : round(Math.min(3.45, 2.25 + r.cityObsRainMm * 0.0035), 2)
    r.tideStation = r.tideStation || '镇海站'
    r.backwaterHrs = r.backwaterHrs != null ? Math.round(Number(r.backwaterHrs)) : Math.round(r.durationHours * 0.35)
    r.accuracyGrade = r.accuracyGrade || '已整编'
    r.responsePeak = r.responsePeak || '余姚市防指 Ⅲ 级应急响应'
    r.summary = r.summary || `${r.name}过程历时 ${r.durationHours} 小时，全市实测面雨量 ${r.cityObsRainMm} mm，余姚站最高水位 ${r.yuyaoObsPeak} m，四明湖水库最高水位 ${r.smhObsPeak} m。`

    // 前期水情初态（前期土壤湿润度、河网起涨底水、四大水库起调水位、潮汛特征，直接驱动历史复现演练）
    const isMeiyu = r.eventType === 'meiyu'
    const isConv = r.eventType === 'convective'
    const isBigTide = Number(r.tidePeak) >= 3.15
    if (!r.initialState || typeof r.initialState !== 'object') {
      r.initialState = {
        soilState: isMeiyu ? '饱和' : (isConv ? '偏干' : '湿润'),
        soilPreset: isMeiyu ? 'wet' : (isConv ? 'dry' : 'humid'),
        prior7dRainMm: isMeiyu ? 104.5 : (isConv ? 16.2 : 42.8),
        yuyaoInitLevel: isMeiyu ? 1.62 : (r.id === 'TYP-201310-FITOW' ? 1.54 : 1.38),
        lunarDate: r.id === 'TYP-201310-FITOW'
          ? '农历九月初三 · 天文大潮'
          : (r.id === 'TYP-202107-INFA' ? '农历六月十六 · 天文大潮' : (isBigTide ? '天文大潮叠加增水' : '常态潮汛')),
        reservoirInitLevels: {
          smh: r.id === 'TYP-201310-FITOW' ? 15.65 : (isMeiyu ? 15.22 : 14.85),
          lh: isMeiyu ? 41.35 : 40.82,
          lb: isMeiyu ? 46.02 : 45.58,
          sxk: isMeiyu ? 59.95 : 59.42,
        },
      }
    }

    // 历史告警记录（承接洪后复盘归档预警或经典场次历史预警）
    if (!Array.isArray(r.warningRecords) || !r.warningRecords.length) {
      const tSt = r.startTime
      const tMid = addHours(tSt, Math.round(r.durationHours * 0.25))
      const tEnd = r.endTime
      const isHigh = Number(r.yuyaoObsPeak) >= 2.60 || Number(r.cityObsRainMm) >= 200
      r.warningRecords = [
        {
          id: `${r.id}-w1`,
          category: r.eventType === 'typhoon' ? '台风预警' : '暴雨预警',
          level: isHigh ? '红色预警' : '橙色预警',
          levelColor: isHigh ? 'red' : 'orangered',
          publisher: '余姚市气象台',
          timeRange: `${tSt.slice(5, 16)} ~ ${tEnd.slice(5, 16)}`,
          text: `${r.name}强降水核心影响时段发布气象高阶预警，过程面雨量 ${r.cityObsRainMm} mm`,
        },
        {
          id: `${r.id}-w2`,
          category: '洪水预警',
          level: Number(r.yuyaoObsPeak) >= 2.60 ? '红色预警' : (Number(r.yuyaoObsPeak) >= 2.10 ? '橙色预警' : '黄色预警'),
          levelColor: Number(r.yuyaoObsPeak) >= 2.60 ? 'red' : (Number(r.yuyaoObsPeak) >= 2.10 ? 'orangered' : 'gold'),
          publisher: '余姚市水利局',
          timeRange: `${tMid.slice(5, 16)} ~ ${tEnd.slice(5, 16)}`,
          text: `余姚站实测水位涨至 ${r.yuyaoObsPeak} m，姚江干流发布相应等级洪水预警`,
        },
      ]
    }

    if (!Array.isArray(r.hydroStations) || !r.hydroStations.length) {
      r.hydroStations = buildHydroStations(r)
    }
    r.hydroStations.forEach((st) => {
      if (st && !st.seriesSource) {
        st.seriesSource = isReorgSource ? '实测整编' : '概化推算'
      }
    })

    if (!Array.isArray(r.dispatchList) || !r.dispatchList.length) {
      r.dispatchList = [
        { id: 'dp-1', projName: '四明湖水库', projType: 'reservoir', opCount: 4, maxFlow: 75, controlFlow: 75, totalVol: Math.round(r.resStorageWan * 0.45), note: '按调度指令实施预泄拦洪' },
        { id: 'dp-2', projName: '姚江大闸', projType: 'sluice', opCount: 6, maxFlow: 480, holes: 36, opening: 2.0, totalVol: Math.round(r.resStorageWan * 1.15), note: '抓住低潮窗口全力候潮自排' },
        { id: 'dp-3', projName: '乐安湖泵站', projType: 'pump', opCount: 3, maxFlow: 110, startLevel: 2.2, totalVol: Math.round(r.resStorageWan * 0.32), note: '顶托时段强排守护主城区水位' },
      ]
    } else {
      r.dispatchList = r.dispatchList.map((d, idx) => {
        const mf = d.maxFlow != null ? round(Number(d.maxFlow), 1) : round(Math.max(20, (Number(d.totalVol) || 60) * 0.14), 1)
        const base = {
          id: d.id || `dp-${idx + 1}-${d.projName || 'p'}`,
          projName: d.projName || '工程',
          projType: d.projType || 'reservoir',
          opCount: Number(d.opCount) || 1,
          maxFlow: mf,
          totalVol: round(Number(d.totalVol) || 0, 1),
          note: d.note || (d.lastAction ? `末次动作：${d.lastAction}${d.lastTime ? '（' + d.lastTime + '）' : ''}` : '按调度方案执行'),
        }
        if (base.projType === 'reservoir') {
          base.controlFlow = d.controlFlow != null ? Number(d.controlFlow) : Math.min(120, Math.max(30, Math.round(mf)))
        } else if (base.projType === 'sluice') {
          base.holes = d.holes != null ? Number(d.holes) : (base.projName.includes('姚江') ? 36 : (base.projName.includes('陶家路') ? 7 : 6))
          base.opening = d.opening != null ? Number(d.opening) : 1.5
        } else if (base.projType === 'pump') {
          base.startLevel = d.startLevel != null ? Number(d.startLevel) : (base.projName.includes('乐安湖') ? 2.2 : 1.3)
        }
        return base
      })
    }

    r.impactSummary = r.impactSummary || {
      affectedArea: '姚江干流沿岸低洼区域及局部支流片区',
      maxFloodDepth: '主城区整体受控，未发生大面积长时间深积水',
      benefitNote: `水库群累计拦蓄约 ${r.resStorageWan} 万m³，削峰率约 ${r.peakReductionPct}%。`,
    }

    r.lessons = r.lessons || {
      rainFeature: `本场次历时 ${r.durationHours}h，全市面雨量 ${r.cityObsRainMm} mm，最大 1h 雨强 ${r.max1hMm} mm/h。`,
      dispatchHighlight: '库河联调与沿湾闸泵协同运行有效降低了主城区洪峰压力。',
      weakPoints: '外江高潮顶托期间平原自排受限，需重点关注提前预排窗口。',
      modelAdvice: '可作为同类型洪水预演与调度预案参数校核的典型参考场次。',
    }

    r.archivedAt = r.archivedAt || formatStamp(new Date())
    r.archivedBy = r.archivedBy || '王立群'
    return r
  }

  function load() {
    let raw = null
    try {
      raw = JSON.parse(global.localStorage.getItem(STORAGE_KEY) || 'null')
    } catch (_) { raw = null }

    const seeds = createSeeds()
    const seedVer = (() => {
      try { return global.localStorage.getItem(SEED_VERSION_KEY) || '' } catch (_) { return '' }
    })()

    let list = Array.isArray(raw) ? raw.filter(Boolean) : []
    // 若从未初始化或缺少经典种子，把缺失的经典种子补齐（保留用户已从「洪后复盘」归入或手工新建的场次在最前）
    if (!list.length || seedVer !== SEED_VERSION) {
      const existingIds = new Set(list.map((x) => x.id))
      seeds.forEach((sd) => {
        if (!existingIds.has(sd.id)) list.push(sd)
      })
      list = list.map(normalizeRecord)
      save(list)
      try { global.localStorage.setItem(SEED_VERSION_KEY, SEED_VERSION) } catch (_) { /* ignore */ }
      return list
    }

    return list.map(normalizeRecord)
  }

  function save(list) {
    try {
      global.localStorage.setItem(STORAGE_KEY, JSON.stringify(list || []))
    } catch (_) { /* ignore */ }
  }

  function getById(id) {
    if (!id) return null
    return load().find((x) => x && x.id === id) || null
  }

  function upsert(record) {
    const list = load()
    const norm = normalizeRecord(record)
    const idx = list.findIndex((x) => x && x.id === norm.id)
    if (idx >= 0) list.splice(idx, 1, norm)
    else list.unshift(norm)
    save(list)
    return norm
  }

  function remove(id) {
    const list = load().filter((x) => x && x.id !== id)
    save(list)
    return list
  }

  function reset() {
    const list = createSeeds().map(normalizeRecord)
    save(list)
    try { global.localStorage.setItem(SEED_VERSION_KEY, SEED_VERSION) } catch (_) { /* ignore */ }
    return list
  }

  // 多维水文特征相似场次匹配（成因 30% + 面雨量 30% + 历时 20% + 洪峰与顶托 20%）
  function computeSimilarFloods(target, allList) {
    if (!target) return []
    const others = (allList || []).filter((x) => x && x.id !== target.id)
    return others
      .map((other) => {
        const typeScore = other.eventType === target.eventType ? 30 : 8
        const rainDenom = Math.max(60, target.cityObsRainMm, other.cityObsRainMm)
        const rainScore = Math.max(0, 30 * (1 - Math.abs(other.cityObsRainMm - target.cityObsRainMm) / rainDenom))
        const durDenom = Math.max(24, target.durationHours, other.durationHours)
        const durScore = Math.max(0, 20 * (1 - Math.abs(other.durationHours - target.durationHours) / durDenom))
        const peakDiff = Math.abs((other.yuyaoObsPeak || 2.4) - (target.yuyaoObsPeak || 2.4))
        const tideDiff = Math.abs((other.tidePeak || 2.7) - (target.tidePeak || 2.7))
        const hydroScore = Math.max(0, 20 * (1 - (peakDiff / 1.2 + tideDiff / 1.4) / 2))
        const score = Math.min(99, Math.max(20, Math.round(typeScore + rainScore + durScore + hydroScore)))
        const reasons = []
        if (other.eventType === target.eventType) reasons.push(`同属${EVENT_TYPE_META[other.eventType].label}`)
        if (Math.abs(other.cityObsRainMm - target.cityObsRainMm) <= 55) reasons.push('面雨量级接近')
        if (Math.abs(other.durationHours - target.durationHours) <= 24) reasons.push('历时相近')
        if (Math.abs((other.tidePeak || 2.7) - (target.tidePeak || 2.7)) <= 0.35) reasons.push('外江顶托条件相似')
        return {
          ...other,
          similarity: score,
          reasonText: reasons.length ? reasons.join(' · ') : '水文过程可作跨成因对照',
        }
      })
      .sort((a, b) => b.similarity - a.similarity)
  }

  function parseRainCsv(text, startTime) {
    const lines = String(text || '')
      .replace(/^\uFEFF/, '')
      .trim()
      .split(/\r?\n/)
      .map((r) => r.split(/[,，\t]/).map((v) => v.trim()))
      .filter((r) => r.some((v) => v !== ''))
    if (!lines.length) throw new Error('CSV 文件为空')
    if (lines[0].length >= 2 && !Number.isFinite(Number(lines[0][1]))) lines.shift()
    if (!lines.length) throw new Error('未识别到逐时雨量数据行')
    const baseMs = parseStamp(startTime)
    let cum = 0
    return lines.map((cells, idx) => {
      const val = Number(cells[1] != null ? cells[1] : cells[0])
      if (!Number.isFinite(val) || val < 0) throw new Error(`第 ${idx + 1} 行雨量值无效`)
      const mm = round(val, 1)
      cum = round(cum + mm, 1)
      const timeStr = cells.length >= 2 && /\d{4}-\d{2}-\d{2}/.test(cells[0])
        ? cells[0].slice(0, 16)
        : formatStamp(new Date(baseMs + idx * 3600000))
      return { hour: idx + 1, time: timeStr, shortTime: timeStr.slice(5, 16), mm, cumMm: cum }
    })
  }

  function toRainCsv(rec) {
    const header = ['时间', '时段面雨量(mm)', '累计面雨量(mm)']
    const rows = (rec.hourlyRain || []).map((p) => [p.time, p.mm, p.cumMm])
    return '\uFEFF' + [header].concat(rows).map((r) => r.join(',')).join('\r\n')
  }

  function parseHydroCsv(text, startTime, isReservoir) {
    const lines = String(text || '')
      .replace(/^\uFEFF/, '')
      .trim()
      .split(/\r?\n/)
      .map((r) => r.split(/[,，\t]/).map((v) => v.trim()))
      .filter((r) => r.some((v) => v !== ''))
    if (!lines.length) throw new Error('CSV 文件为空')
    if (lines[0].length >= 2 && !Number.isFinite(Number(lines[0][1]))) lines.shift()
    if (!lines.length) throw new Error('未识别到有效水文过程数据行')
    const baseMs = parseStamp(startTime)
    return lines.map((cells, idx) => {
      const val = Number(cells[1] != null ? cells[1] : cells[0])
      if (!Number.isFinite(val)) throw new Error(`第 ${idx + 1} 行水位/潮位值无效`)
      const timeStr = cells.length >= 2 && /\d{4}-\d{2}-\d{2}/.test(cells[0])
        ? cells[0].slice(0, 16)
        : formatStamp(new Date(baseMs + idx * 3600000))
      const pt = { hour: idx + 1, time: timeStr, shortTime: timeStr.slice(5, 16), value: round(val, 2) }
      if (isReservoir) {
        pt.inflow = Number.isFinite(Number(cells[2])) ? round(Number(cells[2]), 1) : 40
        pt.outflow = Number.isFinite(Number(cells[3])) ? round(Number(cells[3]), 1) : 25
      }
      return pt
    })
  }

  function toHydroCsv(st) {
    const isRes = st && st.category === 'reservoir'
    const header = isRes ? ['时间', '库水位(m)', '入库流量(m³/s)', '出库流量(m³/s)'] : ['时间', st && st.category === 'tide' ? '潮位(m)' : '水位(m)']
    const rows = ((st && st.series) || []).map((p) => (isRes ? [p.time, p.value, p.inflow ?? '', p.outflow ?? ''] : [p.time, p.value]))
    return '\uFEFF' + [header].concat(rows).map((r) => r.join(',')).join('\r\n')
  }

  global.TypicalFloodStore = {
    STORAGE_KEY,
    EVENT_TYPE_META,
    STATUS_META,
    SOURCE_OPTIONS,
    BASIN_META,
    RESERVOIR_META,
    load,
    save,
    getById,
    upsert,
    remove,
    reset,
    normalizeRecord,
    buildHourlyRainSeries,
    buildBasinRainFromTotal,
    buildReservoirRainFromTotal,
    buildHydroStations,
    calcRainMetrics,
    computeSimilarFloods,
    parseRainCsv,
    toRainCsv,
    parseHydroCsv,
    toHydroCsv,
    formatStamp,
    addHours,
    diffHours,
  }
})(window)
