;(function () {
  // 演示快照只供原型比对。工程标识沿用原型既有标识，所有数值、时段、文号均为合成。
  const members = [
    { id: 'R1', name: '四明湖水库', level: 15.10, area: 15.9, baseCapacity: 6924, scale: 4.0, inFactor: 1.04, outFactor: 0.78 },
    { id: 'R2', name: '梁辉水库', level: 41.15, area: 2.89, baseCapacity: 1830, scale: 1.38, inFactor: 0.96, outFactor: 0.92 },
    { id: 'R3', name: '陆埠水库', level: 45.92, area: 1.02, baseCapacity: 429, scale: 0.82, inFactor: 0.90, outFactor: 0.85 },
    { id: 'sample-SXK', name: '双溪口水库', level: 59.75, area: 2.26, baseCapacity: 1485, scale: 1.56, inFactor: 1.08, outFactor: 0.95 },
  ]
  const windows = {
    pre: { label: '预泄期', steps: [0, 3, 6, 9, 12], incoming: [8, 9, 14, 20, 28], release: [20, 22, 24, 24, 22], rain: [0, 1, 2, 3, 5], maxOffset: 0.50, target: -0.12 },
    incoming: { label: '来洪期', steps: [0, 6, 12, 18, 24], incoming: [28, 52, 68, 42, 22], release: [22, 26, 30, 34, 26], rain: [5, 22, 34, 14, 4], maxOffset: 0.70 },
    flood: { label: '洪水期', steps: [0, 6, 12, 18, 24], incoming: [24, 48, 72, 44, 20], release: [20, 24, 31, 36, 22], rain: [4, 18, 26, 11, 3], maxOffset: 0.85 },
    post: { label: '退水期', steps: [0, 6, 12, 18, 24], incoming: [20, 15, 12, 9, 7], release: [27, 26, 22, 17, 12], rain: [2, 0, 0, 0, 0], maxOffset: 0.80, target: -0.10 },
  }
  const round = (value) => Number(value.toFixed(3))
  const number = (value) => value !== '' && value != null && Number.isFinite(Number(value)) ? Number(value) : null
  const time = (value) => Date.parse(String(value || '').replace(' ', 'T') + '+08:00')
  const atHour = (at, hour) => new Date(time(at) + (hour + 8) * 3600000).toISOString().slice(0, 16).replace('T', ' ')
  const rangeText = (start, end) => start + ' ~ ' + end

  const sourceLabels = { direct: '直接入流', weather: '天气预报', manual: '人工填报' }

  function makeSegment(key, start, prior, numberId, driver) {
    const spec = windows[key]
    const end = atHour(start, spec.steps[spec.steps.length - 1])
    const range = rangeText(start, end)
    const checkBasis = {}
    const reservoirs = []
    const reservoirResults = members.map((member, index) => {
      const mode = '流量指令调度'
      const firstLevel = prior ? prior[index].endLevel : member.level + (key === 'post' ? 0.47 : 0)
      const factors = driver === 'manual' ? [0.83, 0.97, 0.91, 1.08] : [1, 0.89, 1.12, 0.94]
      const inputRows = spec.steps.map((hour, step) => ({
        time: atHour(start, hour),
        inflow: round(spec.incoming[step] * member.scale * member.inFactor * (driver === 'direct' ? 1 : factors[index])),
        rainfall: driver === 'direct' ? null : round(spec.rain[step] * factors[index] * (driver === 'manual' ? 0.85 : 1)),
        order: round(spec.release[step] * member.scale * member.outFactor * (key === 'flood' && index === 1 ? 1.25 : 1)),
      }))
      const priorPoint = prior && prior[index].points.at(-1)
      let inflow = priorPoint ? priorPoint.inflow : inputRows[0].inflow
      const points = inputRows.map((row, step) => {
        if (driver === 'direct') inflow = row.inflow
        else if (step) inflow = round(inflow * .54 + member.scale * (4.6 + row.rainfall * 1.45))
        const outflow = !step && priorPoint ? priorPoint.outflow : round(row.order * (driver === 'direct' ? 1 : [1, .98, .94, 1.01, .99][step]))
        return { time: row.time, inflow, rainfall: row.rainfall, outflow }
      })
      let level = firstLevel
      points.forEach((point, i) => {
        if (i) {
          const previous = points[i - 1]
          const hours = spec.steps[i] - spec.steps[i - 1]
          level += (previous.inflow + point.inflow - previous.outflow - point.outflow) * 1800 * hours / (member.area * 1e6)
        }
        point.level = round(level)
        point.capacity = round(member.baseCapacity + (level - member.level) * member.area * 100)
      })
      reservoirs.push({ key: member.id, name: member.name, mode, start: firstLevel.toFixed(2) + ' m', state: '已采用' })
      const suffix = numberId + '/' + key + '/' + member.id
      const source = (label) => ({ label, version: 'v1', ref: numberId + '/' + label + '/' + suffix, start, end, verified: true })
      // 控运计划上限取起报时间匹配到的关联控运时期控制水位（含升限）；无档案匹配时回退合成值。
      const linked = window.EngineeringArchive && EngineeringArchive.resolveWaterPlan
        ? EngineeringArchive.resolveWaterPlan(member.id, start)
        : null
      const planHigh = linked && linked.high != null ? linked.high : round(member.level + spec.maxOffset)
      const planTarget = linked && linked.controlLevel != null && spec.target != null
        ? linked.controlLevel
        : (spec.target == null ? null : round(member.level + spec.target))
      const planLabel = linked && linked.condition
        ? ('控运计划·' + linked.condition)
        : '控运计划'
      checkBasis[member.id] = {
        plan: {
          ...source(planLabel), high: planHigh,
          target: planTarget,
          tolerance: key === 'post' ? 0.12 : null,
          condition: linked ? linked.condition : '',
        },
        regulation: { ...source('调度规程'), min: round(5 * member.scale), fall: 0.075, warning: planHigh },
        engineering: key === 'post' && index === 3 ? null : {
          ...source('工程特征'),
          curve: [[member.level - 1.5, round(24 * member.scale)], [member.level + 0.5, round(42 * member.scale)], [member.level + 3.0, round(68 * member.scale)]],
          storageCurve: [-1.5, 0, 1.5, 3.0].map(offset => [member.level + offset, round(member.baseCapacity + offset * member.area * 100)]),
          storageTolerance: 0.25, balanceTolerance: 0.01,
        },
        downstream: key === 'post' && index === 2 ? null : {
          ...source('下游承泄情景'), change: points[2].time,
          before: round((key === 'flood' && index === 2 ? 21 : 44) * member.scale),
          after: round((key === 'flood' && index === 2 ? 24 : 42) * member.scale),
        },
      }
      const first = points[0]
      const observed = prior || !(window.ReservoirForecastData && ReservoirForecastData.leadInObserved)
        ? undefined
        : ReservoirForecastData.leadInObserved(start, first)
      return { name: member.name, range, points, endLevel: level, observed, adoptedInput: {
        driver, source: sourceLabels[driver], ref: numberId + '/入参/' + member.id + '/' + key,
        capturedAt: start, version: 'v1', startLevel: firstLevel,
        initialFrom: prior ? '接续预泄期末状态' : '本批起调工况',
        surface: driver === 'direct' ? null : { wu0: 16 + index * 2, wl0: 48 + index * 4, wd0: 65 + index * 3, s0: 9 + index, fr0: round(.22 + index * .035), evaporation: 1.5 + index * .2 },
        rows: inputRows,
      } }
    })
    return { key, label: spec.label, start, end, stepHours: spec.steps[1], range, checkBasis, reservoirs, reservoirResults, inputs: { range, source: sourceLabels[driver], dispatch: '逐库流量指令', initial: '本批起调工况' } }
  }

  function makeTask(key, stage, startTime, keys, driver = 'direct') {
    const segments = []
    let start = startTime
    for (const period of keys) {
      const previous = segments.at(-1)
      const segment = makeSegment(period, start, previous && previous.reservoirResults, key, driver)
      segments.push(segment)
      start = segment.reservoirResults[0].points.at(-1).time
    }
    const id = key + '-01'
    const horizon = atHour(startTime, 72)
    const last = segments[segments.length - 1]
    if (horizon && last && time(last.end) < time(horizon)) {
      last.reservoirResults.forEach((result) => {
        const points = result.points
        const rows = result.adoptedInput.rows
        const slope = (() => {
          for (let index = 1; index < points.length; index += 1) {
            const delta = points[index].level - points[0].level
            if (Math.abs(delta) > 0.02) return (points[index].capacity - points[0].capacity) / delta
          }
          return 100
        })()
        let inflow = points[points.length - 1].inflow
        let outflow = points[points.length - 1].outflow
        let level = points[points.length - 1].level
        const origin = points[points.length - 1]
        let cursor = time(origin.time)
        while (cursor + 3600000 <= time(horizon)) {
          cursor += 3600000
          const age = (cursor - time(origin.time)) / 3600000
          const decay = Math.exp(-age / 18)
          const nextIn = round(origin.inflow * (0.42 + 0.58 * decay))
          const nextOut = round(origin.outflow * (0.5 + 0.5 * decay))
          level = round(level + (inflow + nextIn - outflow - nextOut) * 0.18 / slope)
          const capacity = round(points[0].capacity + slope * (level - points[0].level))
          const stampText = atHour(origin.time, (cursor - time(origin.time)) / 3600000)
          points.push({ time: stampText, inflow: nextIn, rainfall: 0, outflow: nextOut, level, capacity })
          rows.push({ time: stampText, inflow: nextIn, rainfall: rows[0].rainfall == null ? null : 0, order: nextOut })
          inflow = nextIn
          outflow = nextOut
        }
        result.range = rangeText(result.range.match(/\d{4}-\d{2}-\d{2} \d{2}:\d{2}/)[0], horizon)
      })
      last.range = rangeText(last.start, horizon)
      if (last.inputs) last.inputs.range = last.range
    }
    const timeRange = rangeText(startTime, horizon || start) + '（72 h）'
    const payload = segments.length === 1 ? segments[0] : { segments }
    const observedRainfallSeries = window.ReservoirForecastData && ReservoirForecastData.leadInRainfall
      ? ReservoirForecastData.leadInRainfall(startTime)
      : []
    const rainfallSeries = window.ReservoirForecastData && ReservoirForecastData.forecastRain
      ? ReservoirForecastData.forecastRain(startTime, 72)
      : []
    return {
      key, no: key, name: '四库' + stage + '预报 · ' + sourceLabels[driver], stage, startTime, timeRange,
      status: 'done', driver: sourceLabels[driver], model: '逐库水量平衡', demoCheck: true,
      dispatches: [{ ...payload, id, status: 'success', schemeVersion: '逐库流量指令 v1', submitTime: startTime, resultVersion: '成果 v1', observedRainfallSeries, rainfallSeries }],
    }
  }

  const tasks = [
    makeTask('DEMO-RSV-PRE', '洪水前期', '2026-08-12 08:00', ['pre', 'incoming']),
    makeTask('DEMO-RSV-FLOOD', '洪水期', '2026-08-12 20:00', ['flood']),
    makeTask('DEMO-RSV-POST', '洪水后期', '2026-08-13 20:00', ['post']),
    makeTask('DEMO-RSV-WX', '洪水前期', '2026-08-24 08:00', ['pre', 'incoming'], 'weather'),
    makeTask('DEMO-RSV-MAN', '洪水期', '2026-09-18 06:00', ['flood'], 'manual'),
  ]

  function covers(source, start, end) {
    return Boolean(source && source.ref && source.version && source.verified === true && time(source.start) <= time(start) && time(source.end) >= time(end))
  }

  function interpolate(curve, level) {
    if (!curve || level == null) return null
    const index = curve.findIndex(([height]) => height >= level)
    if (index < 0) return null
    const [high, max] = curve[index]
    if (high === level) return max
    if (index === 0) return null
    const [low, min] = curve[index - 1]
    return min + (max - min) * (level - low) / (high - low)
  }

  function compare(segment, engineeringId, points) {
    const basis = segment && segment.checkBasis && segment.checkBasis[engineeringId] || {}
    const bounds = (segment && segment.range || '').match(/\d{4}-\d{2}-\d{2} \d{2}:\d{2}/g) || []
    const start = segment && segment.start || bounds[0]
    const end = segment && segment.end || bounds[1]
    const stride = Number(segment && segment.stepHours) * 3600000
    const complete = stride > 0 && points.length > 1 && points.every((point, i) => time(point.time) === time(start) + i * stride) && time(points.at(-1).time) === time(end)
    const rows = []
    function add(name, source, values, limits, unit, operator = '≤') {
      const applicable = covers(source, start, end)
      const gaps = values.map((value, i) => !applicable || value == null || limits[i] == null ? -Infinity : operator === '≥' ? limits[i] - value : value - limits[i])
      const worst = gaps.indexOf(Math.max(...gaps))
      const gap = gaps[worst]
      const incomplete = !complete || values.some((value, i) => value == null || limits[i] == null)
      const reason = !applicable ? '缺少覆盖本时段的已核验版本' : !complete ? '时轴覆盖或采样步长不完整' : '存在缺测或超出曲线适用范围'
      if (!(gap > 1e-9) && (!applicable || incomplete || !values.length)) {
        const readings = values.filter(value => value != null)
        const extreme = operator === '≥' ? Math.min : Math.max
        rows.push({
          name, source, expected: '—', actual: readings.length ? round(extreme(...readings)) + ' ' + unit : '—',
          status: '待核对', note: reason,
        })
        return
      }
      const when = values.length === 1 ? points.at(-1).time : points[worst + (values.length === points.length - 1 ? 1 : 0)].time
      rows.push({
        name, source, expected: operator + ' ' + round(limits[worst]) + ' ' + unit, actual: round(values[worst]) + ' ' + unit,
        status: gap > 1e-9 ? '超限' : '通过', pending: incomplete,
        note: when + (gap > 1e-9 ? ' · 偏离 ' + Number(gap.toPrecision(4)) + ' ' + unit : '') + (incomplete ? ' · 其余时刻待核对' : ''),
      })
    }
    const levels = points.map(point => number(point.level))
    const flows = points.map(point => number(point.outflow) >= 0 ? number(point.outflow) : null)
    const repeated = (value, count = points.length) => Array(count).fill(number(value))
    const { plan, regulation, engineering, downstream } = basis
    add('库水位上限', plan, levels, repeated(plan && plan.high), 'm')
    if (plan && plan.target != null) {
      const endLevel = [points.length && time(points.at(-1).time) === time(end) ? levels.at(-1) : null]
      add('期末控制水位上限', plan, endLevel, [plan.target + (plan.tolerance || 0)], 'm')
      if (plan.tolerance != null) add('期末控制水位下限', plan, endLevel, [plan.target - plan.tolerance], 'm', '≥')
    }
    add('最小下泄流量', regulation, flows, repeated(regulation && regulation.min), 'm³/s', '≥')
    const falls = levels.slice(1).map((level, i) => level == null || levels[i] == null ? null : Math.max(0, levels[i] - level) * 3600000 / (time(points[i + 1].time) - time(points[i].time)))
    add('库水位下降速率', regulation, falls, repeated(regulation && regulation.fall, falls.length), 'm/h')
    add('泄流曲线能力', engineering, flows, levels.map(level => interpolate(engineering && engineering.curve, level)), 'm³/s')
    const storageDifferences = points.map((point, i) => {
      const storage = number(point.capacity)
      const reference = interpolate(engineering && engineering.storageCurve, levels[i])
      return storage == null || reference == null ? null : Math.abs(storage - reference)
    })
    add('库容与水位曲线偏差', engineering, storageDifferences, repeated(engineering && engineering.storageTolerance), '万m³')
    const residuals = points.slice(1).map((point, i) => {
      const last = points[i]
      const values = [last.capacity, point.capacity, last.inflow, point.inflow, last.outflow, point.outflow].map(number)
      if (values.some(value => value == null) || values.slice(2).some(value => value < 0)) return null
      const [before, after, qin0, qin1, qout0, qout1] = values
      const hours = (time(point.time) - time(last.time)) / 3600000
      return hours > 0 ? Math.abs(after - before - (qin0 + qin1 - qout0 - qout1) * .18 * hours) : null
    })
    add('水量平衡残差', engineering, residuals, repeated(engineering && engineering.balanceTolerance, residuals.length), '万m³')
    const transitionMissing = downstream && time(downstream.change) > time(start) && time(downstream.change) < time(end) && !points.some(point => time(point.time) === time(downstream.change))
    add('下游允许下泄', downstream, flows, points.map(point => {
      if (!downstream) return null
      if (transitionMissing && time(point.time) > time(downstream.change)) {
        const index = points.indexOf(point)
        if (index > 0 && time(points[index - 1].time) < time(downstream.change)) return null
      }
      const active = time(point.time) < time(downstream.change) ? downstream.before : downstream.after
      return time(point.time) === time(downstream.change) ? Math.min(downstream.before, downstream.after) : number(active)
    }), 'm³/s')
    const count = (status) => rows.filter(row => row.status === status).length
    return { rows, exceeded: count('超限'), pending: count('待核对') + rows.filter(row => row.status === '超限' && row.pending).length, passed: count('通过') }
  }
  window.ReservoirDispatchCheck = { tasks, compare }
  tasks.forEach(task => { window.ReservoirForecastData.seed[task.key] = task })
})()
