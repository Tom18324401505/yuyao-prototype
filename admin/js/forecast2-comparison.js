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
    const obsH = bundle.obsHorizon != null ? Number(bundle.obsHorizon) : 36
    return Object.values(bundle.profileBranches || {}).flatMap((branch) => branch.sections.map((section) => {
      const station = bundle.riverStations.find((x) => x.key === section.stationKey)
      const crest = finite(section.crest) ? section.crest : (finite(section.ensure) ? S.round(section.ensure + 1.15, 2) : null)
      const series = (station?.series || []).map((p) => ({
        ...p,
        level: finite(p.level) ? S.round(p.level + section.offset, 2) : null,
        observed: p.observed != null ? S.round(Number(p.observed) + section.offset, 2) : null,
        freeboard: crest != null && finite(p.level) ? S.round(crest - (p.level + section.offset), 2) : null,
      }))
      const id = branch.key + '-' + section.chainage
      const point = levelPoint(section, id, section.name, series)
      const fcPts = series.filter((p) => p.relHour >= 0 && finite(p.level))
      const obsPts = series.filter((p) => p.relHour >= 0 && p.relHour <= obsH && p.observed != null)
      const overWarnHrs = finite(section.warn) ? fcPts.filter((p) => p.level >= section.warn).length : 0
      const overEnsureHrs = finite(section.ensure) ? fcPts.filter((p) => p.level >= section.ensure).length : 0
      const initLv = fcPts[0]?.level ?? null
      const endLv = fcPts.at(-1)?.level ?? null
      const maxRise = (finite(point.maxLevel) && finite(initLv)) ? S.round(Math.max(0, point.maxLevel - initLv), 2) : null
      const endDrop = (finite(point.maxLevel) && finite(endLv)) ? S.round(Math.max(0, point.maxLevel - endLv), 2) : null
      const freeboard = (crest != null && finite(point.maxLevel)) ? S.round(crest - point.maxLevel, 2) : null
      const obsPeak = obsPts.length ? Math.max(...obsPts.map((p) => p.observed)) : null
      const obsWarnHrs = (finite(section.warn) && obsPts.length) ? obsPts.filter((p) => p.observed >= section.warn).length : null
      const obsEnsureHrs = (finite(section.ensure) && obsPts.length) ? obsPts.filter((p) => p.observed >= section.ensure).length : null
      const obsFreeboard = (crest != null && finite(obsPeak)) ? S.round(crest - obsPeak, 2) : null
      return {
        ...point,
        branch: branch.key,
        chainage: section.chainage,
        river: branch.name.split('（')[0],
        crest,
        freeboard,
        overWarnHrs,
        overEnsureHrs,
        maxRise,
        endDrop,
        endLevel: endLv,
        obsMaxLevel: finite(obsPeak) ? S.round(obsPeak, 2) : null,
        obsFreeboard,
        obsOverWarnHrs: obsWarnHrs,
        obsOverEnsureHrs: obsEnsureHrs,
      }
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

  function resolveHydroCaps(code, name) {
    const store = global.MonitoringPrepStore
    const list = (store && typeof store.loadStations === 'function' ? store.loadStations([]) : null)
      || (global.WaterAssetImport && Array.isArray(global.WaterAssetImport.stations) ? global.WaterAssetImport.stations : [])
    const cleanCode = String(code || '').trim()
    const cleanName = String(name || '').trim()
    const bare = cleanName.replace(/站$/, '')
    const hit = (cleanCode && list.find((s) => String(s.code || '').trim() === cleanCode))
      || list.find((s) => s.name === cleanName || s.name === bare)
      || null
    const devices = (hit && Array.isArray(hit.devices)) ? hit.devices.filter((d) => d && d.adopted !== 'no') : []
    const pts = devices.length ? devices.map((d) => d.type) : []
    const cats = (hit && Array.isArray(hit.categories)) ? hit.categories : []
    const hasRain = cats.includes('rain') || pts.includes('rain')
    const hasFlow = cats.includes('flow-station') || pts.includes('flow')
    const tags = [{ text: '水位', color: 'arcoblue' }]
    if (hasRain) tags.push({ text: '雨量', color: 'purple' })
    if (hasFlow) tags.push({ text: '流量', color: 'gold' })
    return { hasRain, hasFlow, tags, stationCode: hit?.code || cleanCode }
  }

  function enrichHydroSeries(series, cityRainSeries, seedText, baseWarn, hasRain, hasFlow) {
    let h = 0
    const txt = String(seedText || 'hydro')
    for (let i = 0; i < txt.length; i += 1) h = (h * 31 + txt.charCodeAt(i)) | 0
    const rainFactor = 0.92 + (Math.abs(h) % 21) * 0.01
    const flowScale = 95 + (Math.abs(h) % 9) * 18
    const rainMap = new Map((cityRainSeries || []).map((p) => [Number(p.relHour), Number(p.rain || 0)]))
    const refLv = finite(baseWarn) ? Math.max(0.4, baseWarn - 0.9) : 1.0
    let cumRain = 0
    return (series || []).map((pt) => {
      const rVal = hasRain ? S.round(Math.max(0, (rainMap.get(Number(pt.relHour)) || 0) * rainFactor), 1) : null
      if (hasRain && Number(pt.relHour) > 0) cumRain = S.round(cumRain + rVal, 1)
      const qVal = (hasFlow && finite(pt.level))
        ? S.round(Math.max(12, flowScale * Math.pow(Math.max(0.25, Number(pt.level) - refLv + 0.55), 1.48)), 1)
        : null
      const obsQVal = (hasFlow && pt.observed != null)
        ? S.round(Math.max(12, flowScale * Math.pow(Math.max(0.25, Number(pt.observed) - refLv + 0.55), 1.48)), 1)
        : null
      return { ...pt, rain: rVal, cumRain: hasRain ? cumRain : null, flow: qVal, obsFlow: obsQVal }
    })
  }

  function build(task, run) {
    const c = D.build(task, run)
    c.focusStations = c.rivers.length ? focusPoints(c.b) : []
    c.sections = c.rivers.length ? sectionPoints(c.b) : []

    // 统一水文站台账（合并重点站与预报代表站，对齐「水雨情测站」水位/雨量/流量监测能力）
    const hydroList = []
    const seenNames = new Set()
    const pushHydro = (baseItem, isFocus) => {
      const bare = String(baseItem.name || '').replace(/站$/, '')
      if (!bare || seenNames.has(bare)) return
      seenNames.add(bare)
      const caps = resolveHydroCaps(baseItem.stationCode || baseItem.code, baseItem.name)
      const enrichedSeries = enrichHydroSeries(baseItem.series, c.b.cityRainSeries, caps.stationCode || bare, baseItem.warn, caps.hasRain, caps.hasFlow)
      const obsH = c.b.obsHorizon != null ? Number(c.b.obsHorizon) : 36
      const fcPts = enrichedSeries.filter((p) => p.relHour >= 0 && finite(p.level))
      const obsPts = enrichedSeries.filter((p) => p.relHour >= 0 && p.relHour <= obsH && p.observed != null)
      const rainTotal = caps.hasRain ? S.round(enrichedSeries.filter((p) => p.relHour > 0).reduce((s, p) => s + Number(p.rain || 0), 0), 1) : null
      const obsRainTotal = (caps.hasRain && obsPts.length) ? S.round(obsPts.filter((p) => p.relHour > 0).reduce((s, p) => s + Number(p.rain || 0) * 0.96, 0), 1) : null
      const peakFlowPt = caps.hasFlow ? peak(enrichedSeries, 'flow') : null
      const obsFlowPts = caps.hasFlow ? obsPts.filter((p) => p.obsFlow != null) : []
      const obsMaxFlow = obsFlowPts.length ? S.round(Math.max(...obsFlowPts.map((p) => Number(p.obsFlow))), 1) : null
      const overWarnHrs = finite(baseItem.warn) ? fcPts.filter((p) => p.level >= baseItem.warn).length : 0
      const overEnsureHrs = finite(baseItem.ensure) ? fcPts.filter((p) => p.level >= baseItem.ensure).length : 0
      const initLv = fcPts[0]?.level ?? null
      const endLv = fcPts.at(-1)?.level ?? null
      const maxRise = (finite(baseItem.maxLevel) && finite(initLv)) ? S.round(Math.max(0, baseItem.maxLevel - initLv), 2) : null
      const obsMaxLevel = obsPts.length ? S.round(Math.max(...obsPts.map((p) => Number(p.observed))), 2) : null
      const obsOverWarnHrs = (finite(baseItem.warn) && obsPts.length) ? obsPts.filter((p) => Number(p.observed) >= baseItem.warn).length : null
      const obsOverEnsureHrs = (finite(baseItem.ensure) && obsPts.length) ? obsPts.filter((p) => Number(p.observed) >= baseItem.ensure).length : null
      const obsEndLv = obsPts.length ? S.round(Number(obsPts.at(-1).observed), 2) : null
      const obsMaxRise = (finite(obsMaxLevel) && obsPts.length) ? S.round(Math.max(0, obsMaxLevel - Number(obsPts[0].observed)), 2) : null
      hydroList.push({
        ...baseItem,
        hydroKey: baseItem.key,
        isFocus,
        stationCode: caps.stationCode,
        hasRain: caps.hasRain,
        hasFlow: caps.hasFlow,
        typeTags: caps.tags,
        series: enrichedSeries,
        rainTotal,
        obsRainTotal,
        maxFlow: peakFlowPt ? peakFlowPt.flow : null,
        maxFlowTime: peakFlowPt ? peakFlowPt.short : '',
        obsMaxFlow,
        overWarnHrs,
        overEnsureHrs,
        maxRise,
        endLevel: endLv,
        obsMaxLevel,
        obsOverWarnHrs,
        obsOverEnsureHrs,
        obsMaxRise,
        obsEndLevel: obsEndLv,
      })
    }
    c.focusStations.forEach((st) => pushHydro(st, true))
    c.rivers.forEach((st) => pushHydro({
      ...st,
      maxLevel: st.maxLevel,
      maxTime: st.maxTime,
      status: st.status || (finite(st.ensure) && st.maxLevel >= st.ensure ? '超保证' : finite(st.warn) && st.maxLevel >= st.warn ? '超警戒' : '正常'),
    }, false))
    c.hydroStations = hydroList

    const sectionObjs = c.sections.flatMap((s) => {
      const crest = finite(s.crest) ? s.crest : (finite(s.ensure) ? S.round(s.ensure + 1.15, 2) : null)
      const secSeries = (s.series || []).map((pt) => ({
        ...pt,
        freeboard: crest != null && finite(pt.level) ? S.round(crest - pt.level, 2) : null,
      }))
      const secSrc = { ...s, crest, series: secSeries }
      const out = [{
        id: 'focus' + s.key,
        entityId: 'sec:' + s.key,
        metricId: 'level',
        metricLabel: '断面水位',
        key: 'level',
        src: secSrc,
        kind: 'section',
        unit: 'm',
        label: s.river + ' · ' + s.name + ' ' + s.chainage,
        limit: s.warn,
        limit2: s.ensure,
        mark: '警戒',
        mark2: '保证',
        obsKey: 'observed',
      }]
      if (crest != null) {
        out.push({
          id: 'secFb' + s.key,
          entityId: 'sec:' + s.key,
          metricId: 'freeboard',
          metricLabel: '断面安全超高',
          key: 'freeboard',
          src: secSrc,
          kind: 'section',
          unit: 'm',
          label: s.river + ' · ' + s.name + ' 安全超高',
          limit: 0,
          mark: '漫堤红线',
          obsKey: null,
        })
      }
      return out
    })

    const hydroObjs = c.hydroStations.flatMap((st) => {
      const baseId = st.hydroKey
      const out = [{
        id: 'hydroLv' + baseId,
        entityId: 'hydro:' + baseId,
        metricId: 'level',
        metricLabel: '水位过程',
        key: 'level',
        src: st,
        kind: 'hydro',
        unit: 'm',
        label: st.name + ' · 水位',
        limit: st.warn,
        limit2: st.ensure,
        mark: '警戒',
        mark2: '保证',
        obsKey: 'observed',
      }]
      if (st.hasRain) {
        out.push({
          id: 'hydroRain' + baseId,
          entityId: 'hydro:' + baseId,
          metricId: 'rain',
          metricLabel: '时段雨量',
          key: 'rain',
          src: st,
          kind: 'hydro',
          unit: 'mm',
          markType: 'bar',
          label: st.name + ' · 降雨',
          obsKey: null,
        })
      }
      if (st.hasFlow) {
        out.push({
          id: 'hydroFlow' + baseId,
          entityId: 'hydro:' + baseId,
          metricId: 'flow',
          metricLabel: '断面流量',
          key: 'flow',
          src: st,
          kind: 'hydro',
          unit: 'm³/s',
          label: st.name + ' · 流量',
          obsKey: 'obsFlow',
        })
      }
      return out
    })

    c.objects = [...sectionObjs, ...hydroObjs, ...c.objects.filter((x) => !['focus', 'river'].includes(x.kind))]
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
    if (tab === 'levees') {
      const levees = c.levees || []
      const refLevees = ref.levees || []
      if (!levees.length) return ['暂无堤防风险成果']
      const highRisk = levees.filter((l) => l.risk === '重大风险' || l.risk === '较大风险')
      const sorted = levees.slice().sort((a, b) => a.freeboard - b.freeboard)
      const worst = sorted[0]
      const refWorst = refLevees.find((l) => l.key === worst.key)
      const deltaFb = refWorst ? S.round(worst.freeboard - refWorst.freeboard, 2) : 0
      return [
        highRisk.length
          ? `${highRisk.length} 段堤防达较大及以上风险（${highRisk.map((l) => l.name.split('（')[0]).join('、')}）`
          : `全部 ${levees.length} 段重点堤防均控制在一般及低风险以内`,
        `最薄弱堤段为「${worst.name.split('（')[0]}」，最小超高 ${D.fmt(worst.freeboard)} m（${worst.risk}），较参照${deltaFb === 0 ? '持平' : (deltaFb > 0 ? '增加 ' : '减少 ') + Math.abs(deltaFb) + ' m'}`,
        `超保证未达堤顶合计 ${c.overview.guarToTop.count} 段 / ${D.fmt(c.overview.guarToTop.km, 1)} km；达或超堤顶 ${c.overview.overTop.count} 段`,
      ]
    }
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
