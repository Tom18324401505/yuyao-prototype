;(function () {
  // 原型示意过程：时间、库水位 m、入库/出库 m³/s。四明湖水位口径与档案一致（汛限 15.28 m、防洪高 17.28 m）。
  const MID_POINTS = [
    { t: '11-08 08:00', level: 14.75, inflow: 286, outflow: 180 },
    { t: '11-08 12:00', level: 14.91, inflow: 322, outflow: 200 },
    { t: '11-08 16:00', level: 15.15, inflow: 368, outflow: 220 },
    { t: '11-08 20:00', level: 15.45, inflow: 412, outflow: 240 },
    { t: '11-09 00:00', level: 15.77, inflow: 448, outflow: 260 },
    { t: '11-09 04:00', level: 15.95, inflow: 468, outflow: 280 },
    { t: '11-09 08:00', level: 15.84, inflow: 452, outflow: 300 },
    { t: '11-09 12:00', level: 15.69, inflow: 424, outflow: 320 },
    { t: '11-09 16:00', level: 15.55, inflow: 388, outflow: 320 },
    { t: '11-09 20:00', level: 15.43, inflow: 350, outflow: 300 },
    { t: '11-10 00:00', level: 15.33, inflow: 320, outflow: 280 },
    { t: '11-10 04:00', level: 15.25, inflow: 298, outflow: 260 },
    { t: '11-10 08:00', level: 15.19, inflow: 282, outflow: 240 },
  ]

  const PRE_POINTS = [
    { t: '11-07 20:00', level: 15.28, inflow: 96, outflow: 120 },
    { t: '11-07 22:00', level: 15.24, inflow: 104, outflow: 160 },
    { t: '11-08 00:00', level: 15.17, inflow: 118, outflow: 180 },
    { t: '11-08 02:00', level: 15.10, inflow: 132, outflow: 180 },
    { t: '11-08 04:00', level: 15.04, inflow: 146, outflow: 180 },
    { t: '11-08 06:00', level: 14.98, inflow: 158, outflow: 180 },
    { t: '11-08 08:00', level: 14.75, inflow: 172, outflow: 180 },
  ]

  const FLOOD_POINTS = [
    { t: '11-08 08:00', level: 14.75, inflow: 172, outflow: 180 },
    { t: '11-08 12:00', level: 14.96, inflow: 248, outflow: 180 },
    { t: '11-08 16:00', level: 15.28, inflow: 326, outflow: 200 },
    { t: '11-08 20:00', level: 15.58, inflow: 402, outflow: 240 },
    { t: '11-09 00:00', level: 15.82, inflow: 438, outflow: 260 },
    { t: '11-09 04:00', level: 15.96, inflow: 452, outflow: 280 },
    { t: '11-09 08:00', level: 15.88, inflow: 426, outflow: 300 },
    { t: '11-09 12:00', level: 15.72, inflow: 386, outflow: 300 },
    { t: '11-09 16:00', level: 15.56, inflow: 342, outflow: 280 },
    { t: '11-09 20:00', level: 15.42, inflow: 306, outflow: 260 },
    { t: '11-10 00:00', level: 15.32, inflow: 276, outflow: 240 },
    { t: '11-10 04:00', level: 15.24, inflow: 252, outflow: 220 },
    { t: '11-10 08:00', level: 15.18, inflow: 236, outflow: 200 },
  ]

  // 原型示意：成果图统一场次雨量，分库水位与流量按起调状态缩放，不作为真实预报成果。
  const RESULT_RAIN = [0, 0.4, 1.6, 3.2, 4.8, 2.6, 0.8, 5.4, 9.6, 14.2, 7.8, 3.1, 0.9]
  // 原型示意：把 4 小时场次雨量拆成小时雨量，供成果图按小时统计与累计，不代表真实逐时预报。
  const RESULT_RAIN_HOURLY = (() => {
    const series = [0]
    const weights = [0.2, 0.3, 0.3, 0.2]
    for (let i = 1; i < RESULT_RAIN.length; i += 1) {
      let used = 0
      weights.forEach((weight, index) => {
        const value = index === weights.length - 1 ? Number((RESULT_RAIN[i] - used).toFixed(1)) : Math.round(RESULT_RAIN[i] * weight * 10) / 10
        used = Number((used + value).toFixed(1))
        series.push(value)
      })
    }
    return series
  })()
  function hourlySeries(start, values) {
    const base = new Date(String(start).replace(' ', 'T'))
    const pad = (value) => String(value).padStart(2, '0')
    return values.map((value, index) => {
      const date = new Date(base.getTime() + index * 3600000)
      return { time: date.getFullYear() + '-' + pad(date.getMonth() + 1) + '-' + pad(date.getDate()) + ' ' + pad(date.getHours()) + ':00', value }
    })
  }
  // 原型示意：起报前 24 小时实况，用于演示实测/预报两段式；末值与首条预报成果衔接。
  const OBS_LEVEL_DELTA = [0.62, 0.61, 0.60, 0.59, 0.58, 0.56, 0.55, 0.54, 0.52, 0.50, 0.48, 0.46, 0.44, 0.41, 0.38, 0.35, 0.32, 0.29, 0.26, 0.23, 0.19, 0.15, 0.10, 0.05, 0]
  const OBS_INFLOW_RATIO = [0.55, 0.56, 0.57, 0.58, 0.59, 0.60, 0.62, 0.64, 0.66, 0.68, 0.70, 0.72, 0.74, 0.76, 0.79, 0.82, 0.85, 0.88, 0.90, 0.92, 0.94, 0.96, 0.97, 0.99, 1]
  const OBS_OUTFLOW_RATIO = [0.72, 0.73, 0.74, 0.75, 0.76, 0.77, 0.78, 0.79, 0.80, 0.81, 0.82, 0.83, 0.84, 0.85, 0.86, 0.87, 0.88, 0.89, 0.90, 0.92, 0.94, 0.96, 0.97, 0.99, 1]
  const OBS_RAIN = [0, 0.2, 0.4, 0.6, 0.4, 0.2, 0, 0, 0.3, 0.8, 1.2, 0.9, 0.4, 0.2, 0, 0, 0.1, 0.3, 0.5, 0.3, 0.2, 0.1, 0, 0, 0]
  function shiftHours(start, hours) {
    const at = Date.parse(String(start || '').replace(' ', 'T'))
    if (!Number.isFinite(at)) return ''
    const date = new Date(at + hours * 3600000)
    const pad = (value) => String(value).padStart(2, '0')
    return date.getFullYear() + '-' + pad(date.getMonth() + 1) + '-' + pad(date.getDate()) + ' ' + pad(date.getHours()) + ':' + pad(date.getMinutes())
  }
  function observedPoints(level, inflow, outflow, start) {
    return hourlySeries(start, OBS_LEVEL_DELTA).map((item, index) => ({
      time: item.time,
      level: Number((level - item.value).toFixed(2)),
      inflow: Math.round(inflow * OBS_INFLOW_RATIO[index]),
      outflow: Math.round(outflow * OBS_OUTFLOW_RATIO[index]),
      rainfall: OBS_RAIN[index],
    }))
  }
  // 起报前 24h 实测水位/出入库：末时刻对齐起报，量值衔接到首条预报成果。
  function leadInObserved(forecastStart, anchor) {
    if (!forecastStart || !anchor) return []
    const start = shiftHours(forecastStart, -24)
    if (!start) return []
    const level = Number(anchor.level)
    const inflow = Number(anchor.inflow)
    const outflow = Number(anchor.outflow)
    if (![level, inflow, outflow].every(Number.isFinite)) return []
    return observedPoints(level, inflow, outflow, start)
  }
  function leadInRainfall(forecastStart) {
    const start = shiftHours(forecastStart, -24)
    return start ? hourlySeries(start, OBS_RAIN) : []
  }
  const FORECAST_HOURS = 72
  // 未来 72 小时示意雨量：前 48 小时沿用既有场次分配，其后按退水递减到 0。
  function forecastRainValues() {
    const series = RESULT_RAIN_HOURLY.slice()
    let value = Number(series[series.length - 1]) || 0
    while (series.length < FORECAST_HOURS + 1) {
      value = series.length >= 64 ? 0 : Number((Math.max(value, 0.2) * 0.62).toFixed(1))
      series.push(value)
    }
    return series
  }
  function forecastRain(start, hours) {
    const count = (hours == null ? FORECAST_HOURS : hours) + 1
    return hourlySeries(start, forecastRainValues().slice(0, count))
  }
  function rangeLabel(start, end) {
    const hours = Math.round((Date.parse(String(end).replace(' ', 'T')) - Date.parse(String(start).replace(' ', 'T'))) / 3600000)
    return start + ' ~ ' + end + '（' + hours + ' h）'
  }
  // 把稀疏成果补成逐时过程：原时段内线性插值，超出末点后按退水递减，直到指定历时。
  function expandCurve(points, start, hours) {
    const startMs = Date.parse(String(start).replace(' ', 'T'))
    const endMs = startMs + hours * 3600000
    if (!Number.isFinite(startMs) || !Array.isArray(points) || !points.length) return []
    const year = String(start).slice(0, 4)
    const samples = points.map((point) => ({
      at: Date.parse(String(point.time || (/^\d{4}-/.test(point.t) ? point.t : year + '-' + point.t)).replace(' ', 'T')),
      level: Number(point.level),
      inflow: Number(point.inflow),
      outflow: Number(point.outflow),
    })).filter((item) => Number.isFinite(item.at)).sort((a, b) => a.at - b.at)
    if (!samples.length) return []
    const last = samples[samples.length - 1]
    const mix = (at) => {
      if (at <= samples[0].at) return { level: samples[0].level, inflow: samples[0].inflow, outflow: samples[0].outflow }
      let index = 1
      while (index < samples.length && samples[index].at < at) index += 1
      if (index >= samples.length) return null
      const left = samples[index - 1]
      const right = samples[index]
      const ratio = right.at === left.at ? 0 : (at - left.at) / (right.at - left.at)
      const between = (from, to) => from + (to - from) * ratio
      return {
        level: Number(between(left.level, right.level).toFixed(2)),
        inflow: Math.round(between(left.inflow, right.inflow)),
        outflow: Math.round(between(left.outflow, right.outflow)),
      }
    }
    const rows = []
    let level = last.level
    let inflow = last.inflow
    let outflow = last.outflow
    for (let at = startMs; at <= endMs; at += 3600000) {
      const hit = at <= last.at ? mix(at) : null
      if (hit) {
        level = hit.level
        inflow = hit.inflow
        outflow = hit.outflow
      } else {
        const age = (at - last.at) / 3600000
        const decay = Math.exp(-age / 18)
        const nextIn = Math.round(last.inflow * (0.42 + 0.58 * decay))
        const nextOut = Math.round(last.outflow * (0.5 + 0.5 * decay))
        level = Number((level + (inflow + nextIn - outflow - nextOut) * 0.00035).toFixed(2))
        inflow = nextIn
        outflow = nextOut
      }
      rows.push({ time: shiftHours(start, (at - startMs) / 3600000), level, inflow, outflow, rainfall: 0 })
    }
    return rows
  }
  function applyRain(rows, taskStart) {
    const rain = new Map(forecastRain(taskStart).map((item) => [item.time, item.value]))
    rows.forEach((row) => { row.rainfall = rain.has(row.time) ? rain.get(row.time) : 0 })
    return rows
  }
  function resultSeries(name, levelOffset, inflowScale, outflowScale, base, forecastStart) {
    const source = base || MID_POINTS
    const firstLevel = Number((source[0].level + levelOffset).toFixed(2))
    const firstInflow = Math.round(source[0].inflow * inflowScale)
    const firstOutflow = Math.round(source[0].outflow * outflowScale)
    return {
      name,
      points: source.map((point, index) => ({
        t: point.t,
        rainfall: RESULT_RAIN[index],
        level: Number((point.level + levelOffset).toFixed(2)),
        inflow: Math.round(point.inflow * inflowScale),
        outflow: Math.round(point.outflow * outflowScale),
      })),
      observed: leadInObserved(forecastStart || '2026-11-08 08:00', { level: firstLevel, inflow: firstInflow, outflow: firstOutflow }),
    }
  }

  // 50 年一遇情景（RT5-02）基础过程：与 MID_POINTS 同形态、同间隔，首个点锚定到其调度时段起点 11-05 16:00，量级按示意放大。
  const DESIGN_POINTS = (() => {
    const origin = Date.parse('2026-' + MID_POINTS[0].t.replace(' ', 'T'))
    const anchor = Date.parse('2026-11-05T16:00:00')
    const pad = (value) => String(value).padStart(2, '0')
    return MID_POINTS.map((point) => {
      const at = new Date(Date.parse('2026-' + point.t.replace(' ', 'T')) - origin + anchor)
      return { ...point, t: pad(at.getMonth() + 1) + '-' + pad(at.getDate()) + ' ' + pad(at.getHours()) + ':00', level: Number((point.level + 0.3).toFixed(2)), inflow: Math.round(point.inflow * 1.1), outflow: Math.round(point.outflow * 1.06) }
    })
  })()

  const TASKS = {
    RT1: {
      key: 'RT1',
      no: 'FB20261108001',
      name: '四库联合 72h 洪水预报（来洪段）',
      driver: '自动',
      event: '2026-11 第 3 场',
      stage: '洪水期',
      startTime: '2026-11-08 08:00',
      timeRange: '2026-11-08 08:00 ~ 2026-11-10 08:00（48 h）',
      status: 'done',
      dispatches: [
        {
          id: 'RB20261108001-01',
          status: 'success',
          schemeVersion: '联合方案 v2.3',
          submitTime: '2026-11-08 09:12',
          resultVersion: '成果 v1（09:20 生成）',
          inputs: {
            range: '2026-11-08 08:00 ~ 2026-11-10 08:00（48 h）',
            source: '降雨驱动 RAINFALL · 设计暴雨 E2026-09（采用副本 v1）',
            initial: '湿润状态默认值，4 座水库逐库人工确认',
            pattern: '统一雨型：气象网格数值预报；已调整分区 1 个',
            dispatch: '四明湖/双溪口规则调度；陆埠流量控制；梁辉水位控制',
          },
          reservoirs: [
            { name: '四明湖水库', mode: '规则调度', start: '14.75 m', key: '控制水位 15.5–16.3 m / 120 m³/s', state: '已确认' },
            { name: '梁辉水库', mode: '水位控制', start: '41.00 m', key: '控制水位 41.90 m / 洪后 41.10 m', state: '已确认' },
            { name: '陆埠水库', mode: '流量控制', start: '45.90 m', key: '控制流量 60 m³/s / 后期 46.00 m', state: '已确认' },
            { name: '双溪口水库', mode: '规则调度', start: '59.60 m', key: '控制水位 60.2–61.0 m / 140 m³/s', state: '已确认' },
          ],
          metrics: [
            { label: '最高库水位', value: '15.95 m' },
            { label: '入库洪峰', value: '468 m³/s' },
            { label: '最大出库', value: '320 m³/s' },
            { label: '削峰率', value: '31.6%' },
          ],
          points: MID_POINTS,
          rainfallSeries: hourlySeries('2026-11-08 08:00', RESULT_RAIN_HOURLY),
          observedRainfallSeries: leadInRainfall('2026-11-08 08:00'),
          reservoirResults: [
            resultSeries('四明湖水库', 0, 1, 1, null, '2026-11-08 08:00'),
            resultSeries('梁辉水库', 26.25, 0.55, 0.45, null, '2026-11-08 08:00'),
            resultSeries('陆埠水库', 31.15, 0.25, 0.22, null, '2026-11-08 08:00'),
            resultSeries('双溪口水库', 44.85, 0.7, 0.65, null, '2026-11-08 08:00'),
          ],
        },
        {
          id: 'RB20261108001-02',
          status: 'running',
          schemeVersion: '联合方案 v2.3',
          submitTime: '2026-11-08 09:40',
          resultVersion: '—',
          inputs: {
            range: '2026-11-08 08:00 ~ 2026-11-10 08:00（48 h）',
            source: '降雨驱动 RAINFALL · 设计暴雨 E2026-09（采用副本 v1）',
            initial: '湿润状态默认值，4 座水库逐库人工确认',
            pattern: '统一雨型：气象网格数值预报；已调整分区 1 个',
            dispatch: '四明湖/双溪口规则调度；陆埠流量控制；梁辉水位控制',
          },
          reservoirs: [
            { name: '四明湖水库', mode: '规则调度', start: '14.75 m', key: '控制水位 15.5–16.3 m / 120 m³/s', state: '已确认' },
            { name: '梁辉水库', mode: '水位控制', start: '41.00 m', key: '控制水位 41.90 m / 洪后 41.10 m', state: '已确认' },
            { name: '陆埠水库', mode: '流量控制', start: '45.90 m', key: '控制流量 60 m³/s / 后期 46.00 m', state: '已确认' },
            { name: '双溪口水库', mode: '规则调度', start: '59.60 m', key: '控制水位 60.2–61.0 m / 140 m³/s', state: '已确认' },
          ],
          metrics: [],
          points: null,
        },
        {
          id: 'RB20261108001-03',
          // 本条为「模型计算结束但未返回成果」的示意，按失败处理
          status: 'failed',
          schemeVersion: '联合方案 v2.3',
          submitTime: '2026-11-08 10:05',
          resultVersion: '—',
          failReason: '模型计算已结束，未返回成果文件。可登记原调度技术重试。',
          inputs: {
            range: '2026-11-08 08:00 ~ 2026-11-10 08:00（48 h）',
            source: '降雨驱动 RAINFALL · 设计暴雨 E2026-09（采用副本 v1）',
            initial: '湿润状态默认值，4 座水库逐库人工确认',
            pattern: '统一雨型：气象网格数值预报；已调整分区 1 个',
            dispatch: '四明湖/双溪口规则调度；陆埠流量控制；梁辉水位控制',
          },
          reservoirs: [
            { name: '四明湖水库', mode: '规则调度', start: '14.75 m', key: '控制水位 15.5–16.3 m / 120 m³/s', state: '已确认' },
            { name: '梁辉水库', mode: '水位控制', start: '41.00 m', key: '控制水位 41.90 m / 洪后 41.10 m', state: '已确认' },
            { name: '陆埠水库', mode: '流量控制', start: '45.90 m', key: '控制流量 60 m³/s / 后期 46.00 m', state: '已确认' },
            { name: '双溪口水库', mode: '规则调度', start: '59.60 m', key: '控制水位 60.2–61.0 m / 140 m³/s', state: '已确认' },
          ],
          metrics: [],
          points: null,
        },
      ],
    },
    RT2: {
      key: 'RT2',
      no: 'FB20261107002',
      name: '四明湖前期预泄预报',
      driver: '人工',
      event: '2026-11 第 3 场',
      stage: '洪水前期',
      startTime: '2026-11-07 20:00',
      timeRange: '2026-11-07 20:00 ~ 2026-11-10 08:00（60 h，预泄 12 h + 来洪 48 h）',
      status: 'done',
      dispatches: [
        {
          id: 'RB20261107002-01',
          status: 'success',
          schemeVersion: '联合方案 v2.2',
          submitTime: '2026-11-07 20:18',
          resultVersion: '成果 v1（20:26 生成）',
          segments: [
            {
              key: 'pre',
              label: '预泄期',
              status: '采用',
              range: '2026-11-07 20:00 ~ 2026-11-08 08:00（12 h）',
              inputs: {
                range: '2026-11-07 20:00 ~ 2026-11-08 08:00（12 h）',
                source: '降雨驱动 RAINFALL · 设计暴雨 E2026-09（采用副本 v1）',
                initial: '湿润状态默认值，四明湖水库人工确认',
                pattern: '统一雨型：烟花雨型；无逐区调整',
                dispatch: '四明湖水库规则调度，预泄期按 120 m³/s 控泄至 14.75 m',
              },
              reservoirs: [
                { name: '四明湖水库', mode: '规则调度', start: '15.28 m', key: '预泄流量 120 m³/s / 下降速率 0.3 m/h', state: '已确认' },
              ],
              metrics: [
                { label: '预泄时长', value: '12 h' },
                { label: '预泄水量', value: '96 万m³' },
                { label: '最高库水位', value: '15.28 m' },
                { label: '期末库水位', value: '14.75 m' },
              ],
              points: PRE_POINTS,
            },
            {
              key: 'flood',
              label: '来洪期',
              status: '采用',
              range: '2026-11-08 08:00 ~ 2026-11-10 08:00（48 h）',
              inputs: {
                range: '2026-11-08 08:00 ~ 2026-11-10 08:00（48 h）',
                source: '降雨驱动 RAINFALL · 设计暴雨 E2026-09（采用副本 v1）',
                initial: '预泄期末状态接续，不重新初始化',
                pattern: '统一雨型：烟花雨型；无逐区调整',
                dispatch: '四明湖水库规则调度，按水位区间出库',
              },
              reservoirs: [
                { name: '四明湖水库', mode: '规则调度', start: '14.75 m', key: '水位 15.5–16.3 m → 120 m³/s；不大于入库', state: '已确认' },
              ],
              metrics: [
                { label: '入库洪峰', value: '452 m³/s' },
                { label: '最高库水位', value: '15.96 m' },
                { label: '拦洪量', value: '392 万m³' },
                { label: '削峰率', value: '38.1%' },
              ],
              points: FLOOD_POINTS,
            },
          ],
        },
      ],
    },
    RT3: {
      key: 'RT3',
      no: 'FB20261108003',
      name: '牟山湖入流复核预报',
      driver: '自动',
      event: '2026-11 第 3 场',
      stage: '洪水期',
      startTime: '2026-11-08 14:00',
      timeRange: '2026-11-08 14:00 ~ 2026-11-10 14:00（48 h）',
      status: 'running',
      dispatches: [
        {
          id: 'RB20261108003-01',
          status: 'running',
          schemeVersion: '联合方案 v2.3',
          submitTime: '2026-11-08 14:06',
          resultVersion: '—',
          inputs: {
            range: '2026-11-08 14:00 ~ 2026-11-10 14:00（48 h）',
            source: '水库直接入流 DIRECT_INFLOW · 本库入库资料 v1.4',
            initial: '湿润状态默认值，牟山湖水库人工确认',
            pattern: '直接入流，不重复产汇流',
            dispatch: '牟山湖水库流量指令调度',
          },
          reservoirs: [
            { name: '牟山湖水库', mode: '流量指令调度', start: '2.86 m', key: '指令流量 40 m³/s / 预警水位 3.2 m', state: '已确认' },
          ],
          metrics: [],
          points: null,
        },
      ],
    },
    RT4: {
      key: 'RT4',
      no: 'FB20261106004',
      name: '双溪口退水段预报',
      driver: '人工',
      event: '2026-11 第 2 场',
      stage: '洪水后期',
      startTime: '2026-11-06 09:30',
      timeRange: '2026-11-06 09:30 ~ 2026-11-07 09:30（24 h）',
      status: 'failed',
      dispatches: [
        {
          id: 'RB20261106004-01',
          status: 'failed',
          schemeVersion: '联合方案 v2.2',
          submitTime: '2026-11-06 09:36',
          resultVersion: '—',
          failReason: '模型返回 E-4021：上游边界过程线缺失。技术重试沿用原调度与原快照。',
          inputs: {
            range: '2026-11-06 09:30 ~ 2026-11-07 09:30（24 h）',
            source: '降雨驱动 RAINFALL · 历史暴雨 E2026-08（采用副本 v1）',
            initial: '湿润状态默认值，双溪口水库人工确认',
            pattern: '统一雨型：平均雨型；无逐区调整',
            dispatch: '双溪口水库规则调度',
          },
          reservoirs: [
            { name: '双溪口水库', mode: '规则调度', start: '59.70 m', key: '退水目标 60.10 m / 140 m³/s', state: '已确认' },
          ],
          metrics: [],
          points: null,
        },
      ],
    },
    RT5: {
      key: 'RT5',
      no: 'FB20261105005',
      name: '四库联合设计暴雨情景（50 年一遇）',
      driver: '人工',
      event: '2026-10 第 6 场',
      stage: '洪水期',
      startTime: '2026-11-05 16:00',
      timeRange: '2026-11-05 16:00 ~ 2026-11-07 16:00（48 h）',
      status: 'done',
      dispatches: [
        {
          // 任务列表已存在的首次调度；未提供的详细输入与过程不借用第二次调度。
          id: 'RB20261105005-01',
          status: 'success',
          schemeVersion: '联合方案 v2.1',
          submitTime: '2026-11-05 16:22',
          resultVersion: '成果 v1',
          inputs: {},
          reservoirs: [],
          metrics: [],
          points: null,
        },
        {
          id: 'RB20261105005-02',
          status: 'success',
          schemeVersion: '联合方案 v2.2',
          submitTime: '2026-11-05 17:10',
          resultVersion: '成果 v2（17:42 生成）',
          inputs: {
            range: '2026-11-05 16:00 ~ 2026-11-07 16:00（48 h）',
            source: '降雨驱动 RAINFALL · 设计暴雨 P=2%（采用副本 v1）',
            initial: '湿润状态默认值，4 座水库逐库人工确认',
            pattern: '统一雨型：菲特雨型；已调整分区 2 个',
            dispatch: '四明湖流量控制；其余三库规则调度',
          },
          reservoirs: [
            { name: '四明湖水库', mode: '流量控制', start: '14.60 m', key: '定流控泄 80 m³/s / 停止泄洪 14.90 m / 保坝 17.28 m', state: '已确认' },
            { name: '梁辉水库', mode: '规则调度', start: '40.80 m', key: '控制水位 41.4–42.0 m / 80 m³/s', state: '已确认' },
            { name: '陆埠水库', mode: '规则调度', start: '45.80 m', key: '控制水位 46.3–46.9 m / 60 m³/s', state: '已确认' },
            { name: '双溪口水库', mode: '规则调度', start: '59.60 m', key: '控制水位 60.2–61.0 m / 140 m³/s', state: '已确认' },
          ],
          metrics: [
            { label: '最高库水位', value: '15.89 m' },
            { label: '入库洪峰', value: '512 m³/s' },
            { label: '最大出库', value: '340 m³/s' },
            { label: '削峰率', value: '33.6%' },
          ],
          // 50 年一遇情景：过程点与逐库成果共用 DESIGN_POINTS（时间已对齐本调度时段）。
          points: DESIGN_POINTS,
          observedRainfallSeries: leadInRainfall('2026-11-05 16:00'),
          reservoirResults: [
            resultSeries('四明湖水库', 0, 1, 1, DESIGN_POINTS, '2026-11-05 16:00'),
            resultSeries('梁辉水库', 26.25, 0.55, 0.45, DESIGN_POINTS, '2026-11-05 16:00'),
            resultSeries('陆埠水库', 31.15, 0.25, 0.22, DESIGN_POINTS, '2026-11-05 16:00'),
            resultSeries('双溪口水库', 44.85, 0.7, 0.65, DESIGN_POINTS, '2026-11-05 16:00'),
          ],
        },
      ],
    },
    RT6: {
      key: 'RT6',
      no: 'FB20261108006',
      name: '四库联合预报草稿（待补参数）',
      driver: '人工',
      event: '2026-11 第 3 场',
      stage: '洪水期',
      startTime: '2026-11-08 16:00',
      timeRange: '—',
      status: 'draft',
      dispatches: [],
    },
  }

  function materialize(task) {
    const start = task.startTime
    const end = shiftHours(start, FORECAST_HOURS)
    if (!start || !end) return
    const preHours = task.dispatches.some((item) => item.segments) ? 12 : 0
    task.timeRange = rangeLabel(start, end) + (preHours ? '，预泄 ' + preHours + ' h + 来洪 ' + (FORECAST_HOURS - preHours) + ' h' : '')
    task.dispatches.forEach((dispatch) => {
      if (dispatch.inputs) dispatch.inputs.range = rangeLabel(start, end)
      if (dispatch.status !== 'success') return
      dispatch.observedRainfallSeries = leadInRainfall(start)
      dispatch.rainfallSeries = forecastRain(start)
      const parts = dispatch.segments || [dispatch]
      parts.forEach((part, index) => {
        const bounds = String(part.range || '').match(/\d{4}-\d{2}-\d{2} \d{2}:\d{2}/g) || []
        const partStart = bounds[0] || start
        const partEnd = index === parts.length - 1 ? end : (bounds[1] || end)
        const hours = Math.round((Date.parse(partEnd.replace(' ', 'T')) - Date.parse(partStart.replace(' ', 'T'))) / 3600000)
        if (!(hours > 0)) return
        const label = rangeLabel(partStart, partEnd)
        if (part.inputs) part.inputs.range = label
        if (part !== dispatch) part.range = label
        if (Array.isArray(part.points) && part.points.length) part.points = applyRain(expandCurve(part.points, partStart, hours), start)
        if (Array.isArray(part.reservoirResults)) {
          part.reservoirResults.forEach((result) => {
            if (!result.points || !result.points.length) return
            result.points = applyRain(expandCurve(result.points, partStart, hours), start)
            if (partStart === start) {
              result.observed = leadInObserved(start, {
                level: result.points[0].level,
                inflow: result.points[0].inflow,
                outflow: result.points[0].outflow,
              })
            }
            result.range = label
          })
        }
      })
    })
  }
  Object.values(TASKS).forEach(materialize)

  // 原型采用资料统一真源。数值沿用已有示例；超出原场次的 72 小时尾段按退水递减补齐，不借用其他任务的累计雨量。
  // ref 为原型引用标识，等待模型平台替换，不是模型接口返回的可访问地址。
  const inputDefinitions = {
    RT1: { rainSource: 'forecast', rainName: '宁波气象本次采用副本', rainTotal: 74.6, rainRef: 'sample:rain:RT1:202611080800', revision: 'adopt-RT1-01' },
    RT2: { rainSource: 'design', rainName: '设计暴雨 E2026-09（采用副本 v1）', rainTotal: null, rainRef: 'sample:rain:RT2:E2026-09', revision: 'adopt-RT2-01' },
    RT5: { rainSource: 'design', rainName: '50年一遇设计暴雨采用副本', rainTotal: 96.4, rainRef: 'sample:rain:RT5:P2', revision: 'adopt-RT5-01' },
  }
  const memberKeys = { '四明湖水库': 'R1', '梁辉水库': 'R2', '陆埠水库': 'R3', '双溪口水库': 'sample-SXK' }
  const catalog = []
  Object.values(TASKS).forEach(task => {
    const input = inputDefinitions[task.key]
    if (!input) return
    const range = task.timeRange.match(/\d{4}-\d{2}-\d{2} \d{2}:\d{2}/g) || []
    task.dispatches.forEach(dispatch => {
      const parts = dispatch.segments || [dispatch]
      parts.forEach(part => {
        if (!part.inputs) return
        part.inputs.source = '降雨驱动 RAINFALL · ' + input.rainName
        // 自动预报采用宁波；其他历史样例仍保留各自雨型，不由“主用来源”改写。
        if (task.key === 'RT1') part.inputs.pattern = '统一雨型：宁波气象网格数值预报；已调整分区 1 个'
      })
      if (dispatch.status !== 'success') return
      const resultVersion = (dispatch.resultVersion.match(/成果\s+(v\d+)/) || [])[1] || ''
      const members = new Map()
      parts.flatMap(part => part.reservoirs || []).forEach(row => { if (!members.has(row.name)) members.set(row.name, row) })
      const rows = [...members.values()]
      const reference = 'sample:result:' + dispatch.id + ':' + resultVersion + ':actual'
      const memberRecords = rows.map(row => {
        const key = memberKeys[row.name]
        const records = parts.flatMap(part => {
          const result = (part.reservoirResults || []).find(item => item.name === row.name)
          if (result) return result.points || []
          return (part.reservoirs || []).length === 1 && part.reservoirs[0].name === row.name ? part.points || [] : []
        })
        const outflowPoints = [...new Map(records.map(point => {
          const time = point.time || (/^\d{4}-/.test(point.t) ? point.t : task.startTime.slice(0,4) + '-' + point.t)
          return [time,{time,outflow:point.outflow}]
        })).values()].sort((a,b)=>Date.parse(a.time.replace(' ','T'))-Date.parse(b.time.replace(' ','T')))
        const validFlow = value => value !== null && value !== undefined && value !== '' && Number.isFinite(Number(value)) && Number(value)>=0
        const complete = outflowPoints.length>1 && outflowPoints[0].time===range[0] && outflowPoints[outflowPoints.length-1].time===range[1] && outflowPoints.every(point=>validFlow(point.outflow))
        return { key, name: row.name, mode: row.mode, initial: row.start, outflowRef: key && complete ? reference + ':outflow:' + key : '', peak: complete ? Math.max(...outflowPoints.map(point=>Number(point.outflow))) : null, pointsCount: outflowPoints.length || null, outflowPoints }
      })
      // 与现行水库调度采用副本同形：含 rainfallPolicy；无 fullSnapshot 时不能证明已采用降雨过程。
      const source = {
        task: task.key, taskNo: task.no, name: task.name, batch: dispatch.id, resultVersion,
        scenario: 'actual', scenarioLabel: '现状工况', auditStatus: 'unreviewed',
        start: range[0] || '', end: range[1] || '', rainRegion: '平原河网区（全域）', ...input,
        rainfallPolicy: 'linked',
        adoptionRef: input.revision + '/' + dispatch.id + '/' + resultVersion,
        resultRef: reference, members: rows.map(row => row.name), memberRecords,
        processQuality: 'awaiting-model-check',
        unavailableReason: !range[1] ? '未提供完整计算时段' : !rows.length ? '未提供逐库采用输入' : memberRecords.some(row => !row.outflowRef) ? '逐库出库过程缺失或未覆盖计算时段' : !dispatch.fullSnapshot ? '上游未保存与所选成果一致的调度快照及降雨采用过程' : '',
      }
      catalog.push(source)
      dispatch.sourceAdoption = JSON.parse(JSON.stringify(source))
    })
  })
  window.ReservoirForecastData = { seed: TASKS, catalog, leadInObserved, leadInRainfall, forecastRain, expandCurve, applyRain, rangeLabel, shiftHours, FORECAST_HOURS }
})()
