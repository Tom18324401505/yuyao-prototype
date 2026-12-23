// 方案比选专用视图，沿用成果诊断的推演过程与断面偏移。
;(function (global) {
  const D = global.F2Decision
  const S = global.Forecast2Store
  const finite = Number.isFinite
  const stations = [
    ['wl-yy', '余姚站'], ['wl-zt', '丈亭站'], ['wl-zb', '渚北站'],
    ['wl-dts', '低塘上站'], ['wl-lss', '临山上站'],
  ]

  function timestamp(item) {
    const value = item.completedAt || item.finishedAt || item.createdAt || (item.runs ? item.t0 : null)
    return typeof value === 'number' ? value : Date.parse(value) || 0
  }

  function latestPair(task) {
    // 历史方案无时间戳，新生成的方案按追加顺序写入 runs。
    const runs = (task.runs || []).filter((r) => r.id && !D.issue(r)).reverse()
    runs.sort((a, b) => timestamp(b) - timestamp(a))
    for (const [i, newest] of runs.entries()) {
      const ref = runs.slice(i + 1).find((r) => r.id !== newest.id && !D.mismatch(task, newest, r))
      if (ref) return [ref, newest]
    }
    return []
  }

  function peak(series, key) {
    return (series || []).reduce((max, p) => {
      if (p.relHour < 0 || !finite(p[key])) return max
      return !max || p[key] > max[key] ? p : max
    }, null)
  }

  function levelPoint(src, key, name, series) {
    const high = peak(series, 'level')
    const warn = finite(src?.warn) ? src.warn : null
    const ensure = finite(src?.ensure) ? src.ensure : null
    let status = '正常'
    if (!high) status = '缺少成果'
    else if (ensure !== null && high.level >= ensure) status = '超保证'
    else if (warn !== null && high.level >= warn) status = '超警戒'
    else if (warn === null || ensure === null) status = '阈值待核'
    return { key, name, series, warn, ensure, status, maxLevel: high?.level, maxTime: high?.short }
  }

  function focusPoints(bundle) {
    return stations.map(([key, name]) => {
      const src = [...(bundle.allWaterLevelStations || []), ...bundle.riverStations]
        .find((x) => x.wlKey === key || x.key === key || x.name.replace(/站$/, '') + '站' === name)
      return { ...levelPoint(src, key, name, src?.series || []), simulated: Boolean(src?.simulatedThreshold) }
    })
  }

  function sectionPoints(bundle) {
    return Object.values(bundle.profileBranches || {}).flatMap((branch) => branch.sections.map((section) => {
      const station = bundle.riverStations.find((x) => x.key === section.stationKey)
      const series = (station?.series || []).map((p) => ({
        ...p, level: finite(p.level) ? S.round(p.level + section.offset, 2) : null,
      }))
      const id = branch.key + '-' + section.chainage
      const point = levelPoint(section, id, section.name, series)
      return { ...point, branch: branch.key, chainage: section.chainage, river: branch.name.split('（')[0] }
    }))
  }

  function assess(c) {
    const r = c.redlines
    const risks = []
    if (r.overFloodHighRes.length) risks.push(r.overFloodHighRes.length + ' 库超防洪高水位')
    if (r.overEnsureRivers.length) risks.push(r.overEnsureRivers.length + ' 站超保证')
    if (r.highRiskLevees.length) risks.push(r.highRiskLevees.length + ' 段较大及以上风险')
    const atLimit = c.sections.filter((s) => s.status === '超保证')
    if (atLimit.length) risks.push(atLimit.length + ' 断面超保证')
    const simulated = c.focusStations.filter((s) => s.simulated)
    const other = c.focusStations.filter((s) => !s.simulated && s.status === '超保证' && !r.overEnsureRivers.some((x) => x.wlKey === s.key))
    if (other.length) risks.push(other.map((s) => s.name).join('、') + '超保证')
    const unknown = [...c.focusStations, ...c.sections].filter((s) => !finite(s.maxLevel) || !finite(s.ensure) || !finite(s.warn))
    const checks = c.res.flatMap((res) => (res.checks || []).map((x) => ({ ...x, project: res.spec.name })))
    for (const gate of c.gates) {
      const maximum = peak(gate.series, 'openHoles')?.openHoles
      checks.push(capacityCheck(gate.name, '启用孔数', maximum, gate.availHoles))
    }
    for (const pump of c.pumps) {
      checks.push(capacityCheck(pump.name, '运行台数', pump.peakUnits, pump.availUnits))
    }
    const exceeded = checks.filter((x) => x.status === '超限')
    const pending = checks.filter((x) => x.status === '待核对')
    const missing = !checks.length || c.res.some((x) => !x.checks?.length)
    const safe = !risks.length && r.redlinePass
    const compliance = []
    if (exceeded.length) compliance.push(exceeded.length + ' 项超限')
    if (pending.length) compliance.push(pending.length + ' 项待核')
    if (missing) compliance.push('校核资料待补')
    return {
      safe, checks, exceeded, pending, unknown, simulated,
      eligible: safe && !unknown.length && !simulated.length && !compliance.length,
      safety: risks.join(' · ') || (safe ? '已核指标未触及红线' : '存在防洪风险'),
      compliance: compliance.join(' · ') || (c.res.length ? '已校核 ' : '闸泵可用数量校核 ') + checks.length + ' 项通过',
      benefit: c.res.length ? '联合削峰 ' + D.fmt(c.agg.jointPeakReduction, 1) + '%'
        : '自排 ' + (c.agg.gateVolSum ?? '—') + ' / 强排 ' + (c.agg.pumpVolSum ?? '—') + ' 万m³',
    }
  }

  function capacityCheck(project, name, actual, limit) {
    const known = finite(actual) && finite(limit)
    return { project, name, actual: actual ?? '—', expected: finite(limit) ? '≤ ' + limit : '—',
      status: known ? (actual > limit ? '超限' : '通过') : '待核对' }
  }

  function build(task, run) {
    const c = D.build(task, run)
    c.focusStations = c.rivers.length ? focusPoints(c.b) : []
    c.sections = c.rivers.length ? sectionPoints(c.b) : []
    const levels = [...c.focusStations, ...c.sections].map((s) => ({
      id: 'focus' + s.key, key: 'level', src: s, kind: 'focus', unit: 'm',
      label: s.river ? s.river + ' · ' + s.name + ' ' + s.chainage : s.name,
      limit: s.warn, limit2: s.ensure, mark: '警戒', mark2: '保证', obsKey: s.river ? null : 'observed',
    }))
    c.objects = levels.concat(c.objects.filter((x) => x.kind !== 'focus'))
    c.overview = S.safetyOverview(c.b)
    c.audit = assess(c)
    return c
  }

  function conclusion(cols, task) {
    const eligible = cols.filter((c) => c.audit.eligible)
    const recommended = eligible.length ? D.synthesizeConclusion(eligible, task).recommended : null
    const heading = recommended ? '优先考虑「' + recommended.run.name + '」' : '暂不自动推荐，需会商复核'
    const summaryText = [heading, ...cols.map((c) =>
      c.title + '「' + c.run.name + '」' + [c.audit.safety, c.audit.compliance, c.audit.benefit].join('，') +
      (c.audit.simulated.length ? '，' + c.audit.simulated.length + ' 站采用模拟阈值' : '') +
      (c.audit.unknown.length ? '，' + c.audit.unknown.length + ' 处水位资料待核' : '')
    )].join('。')
    return { recommended, heading, summaryText }
  }

  function jointObject(c, key) {
    const points = c.b.staggerSeries || []
    const labels = { total: '余姚站叠加入流', routedReservoir: '四库演进到流', localInflow: '下游区间来水', release: '四库同步下泄合计' }
    if (labels[key]) {
      const series = key === 'release' ? sumReleases(c) : points
      return { id: key, key, label: labels[key], unit: 'm³/s', src: { series } }
    }
    return c.objects.find((x) => x.id === key)
  }

  function sumReleases(c) {
    const maps = c.res.map((r) => new Map(r.series.map((p) => [p.relHour, p.outflow])))
    if (maps.length !== 4) return []
    return c.res[0].series.map((p) => {
      const values = maps.map((map) => map.get(p.relHour))
      return { ...p, release: values.every(finite) ? S.round(values.reduce((a, b) => a + b, 0), 1) : null }
    })
  }

  function flowRows(cols) {
    const choices = [
      ...cols[0].res.map((r) => ({ id: 'flow' + r.spec.key, label: r.spec.name + '下泄' })),
      { id: 'release', label: '四库同步下泄合计' },
      { id: 'routedReservoir', label: '四库演进到流' },
      { id: 'localInflow', label: '下游区间来水' },
      { id: 'total', label: '余姚站叠加入流' },
    ]
    return choices.map((row) => {
      const cells = cols.map((c) => {
        const obj = jointObject(c, row.id)
        const high = peak(obj.src.series, obj.key)
        return { value: high?.[obj.key], time: high?.short, hours: obj.src.series.at(-1)?.relHour }
      })
      return { ...row, cells }
    })
  }

  function jointChart(cols, key) {
    const mapped = cols.map((c) => ({ ...c, objects: [jointObject(c, key)] }))
    const obj = mapped[0].objects[0]
    const spec = D.chart(mapped, obj)
    if (key !== 'total') return spec
    // 同边界区间来水只画一次，演进到流按方案分别对照。
    mapped.forEach((c, i) => {
      const add = (field, label, color, dash) => {
        spec.children.push({
          type: 'line', data: c.b.staggerSeries, encode: { x: 'relHour', y: field },
          style: { stroke: color, lineDash: dash, lineWidth: 1.7 },
          tooltip: { title: 'short', items: [{ field, name: label, color, valueFormatter: (v) => v + ' m³/s' }] },
        })
      }
      if (!i) add('localInflow', '区间来水', '#D97706', [5, 3])
      add('routedReservoir', c.title + ' · 演进到流', c.color, [2, 4])
      spec.children[i].style.lineDash = [9, 3]
      spec.children[i].style.lineWidth = 2.6
    })
    return spec
  }

  function change(value, base, unit) {
    if (!finite(value) || !finite(base)) return '缺少可比成果'
    const delta = S.round(value - base, unit === 'm' ? 2 : 1)
    return delta ? (delta > 0 ? '升高 ' : '降低 ') + Math.abs(delta) + ' ' + unit : '持平'
  }

  function interpretation(c, ref, tab, key, points, baseline) {
    if (tab === 'stations' || tab === 'sections') {
      const pairs = points.map((s) => ({ s, base: baseline.find((x) => x.key === s.key) }))
        .filter(({ s, base }) => finite(s.maxLevel) && finite(base?.maxLevel))
      if (!pairs.length) return ['缺少同站点水位成果']
      pairs.sort((a, b) => Math.abs(b.s.maxLevel - b.base.maxLevel) - Math.abs(a.s.maxLevel - a.base.maxLevel))
      const { s, base } = pairs[0]
      const delta = S.round(s.maxLevel - base.maxLevel, 2)
      const tied = pairs.filter((p) => S.round(p.s.maxLevel - p.base.maxLevel, 2) === delta)
      const locations = tied.length <= 2 ? tied.map((p) => p.s.name).join('、') : s.name + '等 ' + tied.length + ' 处'
      const above = points.filter((p) => !p.simulated && p.status === '超保证')
      const warning = points.filter((p) => !p.simulated && p.status === '超警戒')
      const checked = points.filter((p) => !p.simulated && finite(p.ensure) && finite(p.maxLevel))
      const unknown = points.filter((p) => !finite(p.warn) || !finite(p.ensure) || !finite(p.maxLevel))
      return [
        above.length ? above.map((p) => p.name).join('、') + '超保证水位' :
          checked.length ? checked.map((p) => p.name).slice(0, 2).join('、') + (checked.length > 2 ? '等 ' + checked.length + ' 处' : '') + '未超保证水位' : '',
        warning.length ? warning.map((p) => p.name).join('、') + '超警戒水位' : '',
        points.some((p) => p.simulated) ? points.filter((p) => p.simulated).map((p) => p.name).join('、') + '采用模拟阈值，单列展示' : '',
        unknown.length ? unknown.map((p) => p.name).join('、') + '水位或阈值待核' : '',
        s.maxLevel === base.maxLevel ? '各可比点最高水位持平' :
          locations + '最高水位较参照' + change(s.maxLevel, base.maxLevel, 'm') + (tied.length < pairs.length ? '，变化幅度最大' : ''),
      ].filter(Boolean)
    }
    const obj = jointObject(c, key)
    const base = jointObject(ref, key)
    const high = peak(obj?.src.series, obj?.key)
    const prev = peak(base?.src.series, base?.key)
    if (!high || !prev) return ['缺少可比过程数据']
    const value = high[obj.key]
    const windowLabel = key === 'total' ? obj.src.series.at(-1).relHour + ' h 内' : ''
    const lines = [windowLabel + obj.label + '峰值 ' + value + ' ' + obj.unit + '（' + high.short + '），较参照' + change(value, prev[base.key], obj.unit)]
    if (key === 'total') {
      const local = peak(c.b.staggerSeries, 'localInflow')
      const routed = peak(c.b.staggerSeries, 'routedReservoir')
      const level = c.b.summary.yuyaoPeak
      const refLevel = ref.b.summary.yuyaoPeak
      const duration = c.b.times.at(-1)?.relHour
      lines.unshift(duration + ' h 内余姚站最高水位 ' + D.fmt(level) + ' m，较参照' + change(level, refLevel, 'm') +
        (finite(c.yyStation?.ensure) && level >= c.yyStation.ensure ? '，超保证水位' : ''))
      lines.push('叠加峰现时，四库到流 ' + high.routedReservoir + '，区间来水 ' + high.localInflow + ' m³/s')
      const baseAtPeak = ref.b.staggerSeries.find((p) => p.relHour === local.relHour)
      if (baseAtPeak) lines.push('区间来水峰现时，四库到流较参照' + change(local.routedReservoir, baseAtPeak.routedReservoir, 'm³/s'))
      const gap = routed.relHour - local.relHour
      lines.push(gap ? '四库到流峰较区间来水峰' + (gap > 0 ? '滞后 ' : '提前 ') + Math.abs(gap) + ' 小时' : '四库到流峰与区间来水峰同时出现')
    } else if (finite(obj.limit)) {
      const limit = finite(obj.limit2) && value >= obj.limit2 ? obj.limit2 : obj.limit
      const label = limit === obj.limit2 ? obj.mark2 : obj.mark
      lines.unshift(label + ' ' + limit + ' ' + obj.unit + '，峰值' + (value > limit ? '超过 ' + S.round(value - limit, 2) + ' ' + obj.unit : value === limit ? '达到该值' : '低于该值'))
    }
    if (obj.kind === 'focus' && (!finite(obj.limit) || !finite(obj.limit2))) lines.unshift('水位阈值待核')
    if (obj.src.simulated) lines.unshift('本站采用模拟阈值，待核定')
    return lines
  }

  global.F2Comparison = { latestPair, timestamp, build, conclusion, jointObject, jointChart, flowRows, interpretation }
})(window)
