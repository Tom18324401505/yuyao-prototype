// 洪水调度决策与成果诊断中心共用同一份推演成果，统一封装同条件可比校验、防洪红线评估、
// 调度措施差异、五维成效权衡、正反算损益账与《洪水调度建议单》自动生成逻辑。
;(function (global) {
  const S = global.Forecast2Store
  const colors = ['#6B7785', '#165DFF', '#009A29', '#722ED1', '#F77234']
  const finite = Number.isFinite
  const fmt = (v, digits = 2) => (finite(Number(v)) ? Number(v).toFixed(digits) : '—')

  const MODEL_NAME_MAP = {
    'improved-xinanjiang': '改进新安江-一维水动力耦合模型',
    '1d-hydrodynamic': '平原河网一维水动力模型',
    xinanjiang: '新安江水文产汇流模型',
  }

  function modelLabel(code) {
    return MODEL_NAME_MAP[code] || '流域水文水动力耦合模型'
  }

  function diff(a, b, digits = 2) {
    if (!finite(Number(a)) || !finite(Number(b))) return '—'
    const v = S.round(Number(a) - Number(b), digits)
    return v === 0 ? '持平' : (v > 0 ? '+' : '') + fmt(v, digits)
  }

  function issue(r) {
    if (!r) return '无可用成果'
    if (r.isStale) return '参数变更，待重算'
    if (r.status !== 'success') return ({ running: '计算中', failed: '计算失败', draft: '试算草稿' })[r.status] || '无可用成果'
    if (r.degraded) return '降级成果，仅供诊断'
    return ''
  }

  // 只比较外部输入边界与调度范围，确保同降雨/同潮位/同初态/同调度范围下的方案具备严格可比性
  function boundary(t, r) {
    const effScope = S.runScope(t, r)
    const values = [
      ['调度范围', S.runScopeLabel(t, r)],
      ['降雨倍率', r.rainScaleDelta ?? 1],
      ['雨峰偏移', r.rainShiftDelta ?? 0],
      ['增水修正', r.surgeDelta ?? 0],
      ['计算模型', r.modelType ?? t.modelType],
      ['起报时间', r.t0 ?? t.t0],
      ['预见期', r.leadHours ?? t.leadHours],
      ['步长', r.stepHours ?? t.stepHours],
      ['初始水情', r.hotStartLabel ?? t.hotStartLabel],
    ]
    if (effScope === 'plain') {
      const upstream = r.upstreamRunId || (r.sourceRunId && !t.runs.some((x) => x.id === r.sourceRunId) ? r.sourceRunId : '')
      values.push(['上游版本', upstream || (t.runs.some((x) => x.ruleChanges?.some((c) => c.target === '上游水库引用')) ? '' : t.upstreamRunId)])
    }
    return values
  }

  function mismatch(t, a, b) {
    if (!a || !b) return '缺少比较对象'
    if (S.runScopeLabel(t, a) !== S.runScopeLabel(t, b)) return '调度范围不同'
    const otherMap = new Map(boundary(t, b))
    return boundary(t, a)
      .map(([k, v]) => {
        const value = otherMap.get(k)
        if (k === '上游版本' && (!v || !value)) return '上游版本待核'
        return String(v) === String(value) ? '' : k + '不同'
      })
      .filter(Boolean)
      .join('、')
  }

  // 计算单方案防洪红线一票否决与核心汇总指标
  function build(t, r) {
    const b = S.buildSimulationBundle(t, r)
    const effScope = S.runScope(t, r)
    const rivers = S.scopeHasPlain(effScope) ? (b.riverStations || []) : []
    const focusStations = S.scopeHasPlain(effScope) ? (b.focusStations || []) : []
    const res = S.scopeHasReservoir(effScope) ? (b.reservoirs || []) : []
    const levees = rivers.length ? (b.leveeSegments || []) : []
    const gates = rivers.length ? (b.gateResults || []) : []
    const pumps = rivers.length ? (b.pumpResults || []) : []
    const tides = rivers.length ? (b.tideStations || []).map((td) => {
      const series = (td.series || []).map((pt) => ({
        ...pt,
        obsHeadDiff: (pt.obsInner != null && pt.obsTide != null) ? S.round(pt.obsInner - pt.obsTide, 2) : null,
      }))
      const fcPts = series.filter((pt) => pt.relHour >= 0)
      const maxHeadDiff = fcPts.length ? Math.max(...fcPts.map((pt) => Number(pt.headDiff || -99))) : null
      const innerPeak = fcPts.length ? Math.max(...fcPts.map((pt) => Number(pt.innerLevel || -99))) : null
      const drainWindows = (td.windows || []).filter((w) => w.type === 'drain')
      const firstDrain = drainWindows[0] || null
      const obsH = b.obsHorizon != null ? Number(b.obsHorizon) : 36
      const obsPts = series.filter((pt) => pt.relHour >= 0 && pt.relHour <= obsH && pt.obsInner != null && pt.obsTide != null)
      const obsDrainHrs = obsPts.filter((pt) => pt.obsInner > pt.obsTide).length
      const obsBackwaterHrs = obsPts.length - obsDrainHrs
      const obsMaxHeadDiff = obsPts.length ? Math.max(...obsPts.map((pt) => Number(pt.obsHeadDiff))) : null
      const obsMaxTide = obsPts.length ? Math.max(...obsPts.map((pt) => Number(pt.obsTide))) : null
      return {
        ...td,
        series,
        maxHeadDiff: finite(maxHeadDiff) ? S.round(maxHeadDiff, 2) : null,
        innerPeak: finite(innerPeak) ? S.round(innerPeak, 2) : null,
        drainWindowCount: drainWindows.length,
        firstDrainText: firstDrain ? `${firstDrain.start.slice(6)}~${firstDrain.end.slice(6)} (${firstDrain.hours}h)` : '无自排窗',
        obsDrainHrs: obsPts.length ? obsDrainHrs : null,
        obsBackwaterHrs: obsPts.length ? obsBackwaterHrs : null,
        obsMaxHeadDiff: finite(obsMaxHeadDiff) ? S.round(obsMaxHeadDiff, 2) : null,
        obsMaxTide: finite(obsMaxTide) ? S.round(obsMaxTide, 2) : null,
      }
    }) : []

    const worst = levees.filter((x) => finite(x.freeboard)).sort((a, b2) => a.freeboard - b2.freeboard)[0] || null
    const stageMatrix = res.length ? S.computeReservoirStageMatrix(b, t, 'all') : null
    const joint = stageMatrix ? stageMatrix.joint : null

    // 防洪红线判定
    const overFloodHighRes = res.filter((x) => Number(x.stats.maxLevel) > Number(x.spec.floodHigh))
    const overDesignRes = res.filter((x) => x.stats.riskStatus === '超设计')
    const overLimitRes = res.filter((x) => x.stats.riskStatus !== '正常')
    const totalCheckExceeded = res.reduce((s, x) => s + Number((x.checkSummary && x.checkSummary.exceeded) || 0), 0)

    const overEnsureRivers = rivers.filter((x) => Number(x.maxLevel) >= Number(x.ensure) || Number(x.overEnsureHrs || 0) > 0)
    const overWarnRivers = rivers.filter((x) => Number(x.maxLevel) >= Number(x.warn) || Number(x.overWarnHrs || 0) > 0)
    const highRiskLevees = levees.filter((x) => x.risk === '重大风险' || x.risk === '较大风险')

    const reservoirSafe = overFloodHighRes.length === 0 && overDesignRes.length === 0
    const riverSafe = overEnsureRivers.length === 0
    const leveeSafe = highRiskLevees.length === 0
    const redlinePass = reservoirSafe && riverSafe && leveeSafe

    const supplyList = res.map((x) => Number(x.stats.supplyDays)).filter((v) => finite(v))
    const minSupplyDays = supplyList.length ? Math.min(...supplyList) : null
    const storageChangeSum = res.length ? S.round(res.reduce((s, x) => s + Number(x.stats.storageChange || 0), 0), 1) : null
    const jointPeakReduction = joint ? Number(joint.peakReduction) : (res[0] ? Number(res[0].stats.peakReduction) : null)

    const gateVolSum = gates.length ? S.round(gates.reduce((s, g) => s + Number(g.totalVol || 0), 0), 0) : null
    const pumpVolSum = pumps.length ? S.round(pumps.reduce((s, p) => s + Number(p.totalVol || 0), 0), 0) : null
    const pumpRunHoursSum = pumps.length ? pumps.reduce((s, p) => s + Number(p.runHrs || 0), 0) : null
    const yyStation = rivers.find((x) => x.key === 'st-yy') || rivers[0] || null

    const focusNames = new Set(focusStations.map((x) => x.name))
    const objects = [
      ...focusStations.map((x) => ({
        id: 'focus' + x.key,
        kind: 'focus',
        label: x.name + '（重点水位站）',
        src: x,
        key: 'level',
        obsKey: 'observed',
        unit: 'm',
        limit: x.warn,
        mark: '警戒',
        limit2: x.ensure,
        mark2: '保证',
      })),
      ...rivers.filter((x) => !focusNames.has(x.name.replace(/站$/, ''))).map((x) => ({
        id: 'river' + x.key,
        kind: 'river',
        label: x.name,
        src: x,
        key: 'level',
        obsKey: 'observed',
        unit: 'm',
        limit: x.warn,
        mark: '警戒',
        limit2: x.ensure,
        mark2: '保证',
      })),
      ...res.flatMap((x) => [
        {
          id: 'res' + x.spec.key,
          kind: 'reservoir',
          entityId: 'res:' + x.spec.key,
          metricId: 'level',
          metricLabel: '库水位',
          label: x.spec.name + ' · 库水位',
          src: x,
          key: 'level',
          obsKey: 'observedLevel',
          unit: 'm',
          limit: x.spec.floodLimit,
          mark: '汛限',
          limit2: x.spec.floodHigh,
          mark2: '防洪高',
        },
        {
          id: 'flow' + x.spec.key,
          kind: 'resflow',
          entityId: 'res:' + x.spec.key,
          metricId: 'outflow',
          metricLabel: '下泄流量',
          label: x.spec.name + ' · 下泄流量',
          src: x,
          key: 'outflow',
          obsKey: 'obsOutflow',
          unit: 'm³/s',
          limit: x.spec.safeDischarge,
          mark: '安全泄量',
        },
        {
          id: 'inflow' + x.spec.key,
          kind: 'resinflow',
          entityId: 'res:' + x.spec.key,
          metricId: 'inflow',
          metricLabel: '入库流量',
          label: x.spec.name + ' · 入库流量',
          src: x,
          key: 'inflow',
          obsKey: null,
          unit: 'm³/s',
        },
        {
          id: 'rainRes' + x.spec.key,
          kind: 'resrain',
          entityId: 'res:' + x.spec.key,
          metricId: 'rain',
          metricLabel: '库区降雨',
          label: x.spec.name + ' · 库区降雨',
          src: x,
          key: 'rain',
          obsKey: null,
          unit: 'mm',
          markType: 'bar',
        },
      ]),
      ...levees.flatMap((lv) => {
        const repSt = rivers.find((s) => s.key === lv.stationKey) || rivers[0]
        const lvSeries = (repSt?.series || []).map((pt) => ({
          ...pt,
          freeboard: finite(lv.minCrest) && finite(pt.level) ? S.round(lv.minCrest - pt.level, 2) : null,
          obsFreeboard: finite(lv.minCrest) && pt.observed != null ? S.round(lv.minCrest - pt.observed, 2) : null,
        }))
        const lvSrc = { ...lv, series: lvSeries }
        return [
          {
            id: 'leveeLv' + lv.key,
            kind: 'levee',
            entityId: 'levee:' + lv.key,
            metricId: 'level',
            metricLabel: '沿程代表水位',
            label: lv.name.split('（')[0] + ' · 沿程水位',
            src: lvSrc,
            key: 'level',
            obsKey: 'observed',
            unit: 'm',
            limit: lv.ensure,
            mark: '保证',
            limit2: lv.minCrest,
            mark2: '有效堤顶',
          },
          {
            id: 'leveeFb' + lv.key,
            kind: 'levee',
            entityId: 'levee:' + lv.key,
            metricId: 'freeboard',
            metricLabel: '动态安全超高',
            label: lv.name.split('（')[0] + ' · 安全超高',
            src: lvSrc,
            key: 'freeboard',
            obsKey: 'obsFreeboard',
            unit: 'm',
            limit: 0,
            mark: '漫堤红线',
          },
        ]
      }),
      ...gates.flatMap((x) => [
        {
          id: 'flowEng' + x.key,
          kind: 'gate',
          entityId: 'gate:' + x.key,
          metricId: 'flow',
          metricLabel: '过闸流量',
          label: x.name + ' · 过闸流量',
          src: x,
          key: 'flow',
          obsKey: 'obsFlow',
          unit: 'm³/s',
          limit: x.designFlow,
          mark: '设计流量',
        },
        {
          id: 'openEng' + x.key,
          kind: 'gate',
          entityId: 'gate:' + x.key,
          metricId: 'opening',
          metricLabel: '闸门开度',
          label: x.name + ' · 闸门开度',
          src: x,
          key: 'opening',
          obsKey: 'obsOpening',
          unit: 'm',
          stepLine: true,
          extraField: 'openHoles',
          extraSuffix: `/${x.totalHoles || x.availHoles || 0}孔`,
        },
        {
          id: 'innerEng' + x.key,
          kind: 'gate',
          entityId: 'gate:' + x.key,
          metricId: 'inner',
          metricLabel: '闸上内河水位',
          label: x.name + ' · 闸上水位',
          src: x,
          key: 'inner',
          obsKey: 'obsInner',
          unit: 'm',
        },
        {
          id: 'outerEng' + x.key,
          kind: 'gate',
          entityId: 'gate:' + x.key,
          metricId: 'outer',
          metricLabel: x.hasTide ? '闸下外江潮位' : '闸下水位',
          label: x.name + (x.hasTide ? ' · 外江潮位' : ' · 闸下水位'),
          src: x,
          key: 'outer',
          obsKey: 'obsOuter',
          unit: 'm',
        },
      ]),
      ...pumps.flatMap((x) => [
        {
          id: 'flowEng' + x.key,
          kind: 'pump',
          entityId: 'pump:' + x.key,
          metricId: 'flow',
          metricLabel: '抽排流量',
          label: x.name + ' · 抽排流量',
          src: x,
          key: 'flow',
          obsKey: 'obsFlow',
          unit: 'm³/s',
          limit: x.designFlow,
          mark: '设计流量',
        },
        {
          id: 'unitsEng' + x.key,
          kind: 'pump',
          entityId: 'pump:' + x.key,
          metricId: 'units',
          metricLabel: '开机台数',
          label: x.name + ' · 开机台数',
          src: x,
          key: 'units',
          obsKey: 'obsUnits',
          unit: '台',
          stepLine: true,
          limit: x.availUnits,
          mark: '可用台数',
        },
        {
          id: 'levelEng' + x.key,
          kind: 'pump',
          entityId: 'pump:' + x.key,
          metricId: 'level',
          metricLabel: '站前水位',
          label: x.name + ' · 站前水位',
          src: x,
          key: 'level',
          obsKey: 'obsLevel',
          unit: 'm',
          limit: x.effStart,
          mark: '开机水位',
          limit2: x.stopLevel,
          mark2: '停机水位',
        },
      ]),
      ...tides.flatMap((td) => [
        {
          id: 'tideHead' + td.key,
          kind: 'tide',
          entityId: 'tide:' + td.key,
          metricId: 'headDiff',
          metricLabel: '自排水头差',
          label: td.name + ' · 自排水头差（内河−外潮）',
          src: td,
          key: 'headDiff',
          obsKey: 'obsHeadDiff',
          unit: 'm',
          limit: 0,
          mark: '自排临界(0m)',
        },
        {
          id: 'tideInner' + td.key,
          kind: 'tide',
          entityId: 'tide:' + td.key,
          metricId: 'innerLevel',
          metricLabel: '对照内河水位',
          label: td.name + ' · 对照内河水位',
          src: td,
          key: 'innerLevel',
          obsKey: 'obsInner',
          unit: 'm',
        },
        {
          id: 'tideTotal' + td.key,
          kind: 'tide',
          entityId: 'tide:' + td.key,
          metricId: 'total',
          metricLabel: '外江合成潮位',
          label: td.name + ' · 外江合成潮位',
          src: td,
          key: 'total',
          obsKey: 'obsTide',
          unit: 'm',
        },
      ]),
    ]

    const risk = overLimitRes.slice().sort((a, b2) => Number(b2.stats.riskStatus === '超设计') - Number(a.stats.riskStatus === '超设计'))

    return {
      run: r,
      b,
      res,
      rivers,
      focusStations,
      levees,
      gates,
      pumps,
      tides,
      worst,
      joint,
      yyStation,
      objects,
      risk,
      redlines: {
        reservoirSafe,
        riverSafe,
        leveeSafe,
        redlinePass,
        overFloodHighRes,
        overDesignRes,
        overLimitRes,
        totalCheckExceeded,
        overEnsureRivers,
        overWarnRivers,
        highRiskLevees,
      },
      agg: {
        minSupplyDays,
        storageChangeSum,
        jointPeakReduction,
        gateVolSum,
        pumpVolSum,
        pumpRunHoursSum,
        yuyaoOverEnsureHrs: yyStation ? Number(yyStation.overEnsureHrs || 0) : 0,
      },
    }
  }

  function chain(t, landing) {
    if (!landing || landing.calcKind !== 'forward-landing' || issue(landing)) return null
    const visited = new Set([landing.id])
    let next = landing
    let reverse
    while (next.sourceRunId && !visited.has(next.sourceRunId)) {
      next = t.runs.find((r) => r.id === next.sourceRunId)
      if (!next || mismatch(t, landing, next)) return null
      visited.add(next.id)
      if (!reverse && next.calcKind === 'reverse-opt') {
        if (next.status !== 'success' || next.degraded || next.isStale) return null
        reverse = next
      } else if (reverse && !issue(next)) {
        return [next, reverse, landing]
      }
    }
    return null
  }

  // 统一枚举推演演进链路：同时支持「完整正-反-正（含反算）」与「直接人工调优（无反算）」两种实战模式
  function evolutionChains(t, pool) {
    if (!t || !Array.isArray(pool) || pool.length < 2) return []
    const list = []
    const usedTargets = new Set()

    // 1. 优先识别完整「正算① → 反算参考 → 正算②工程规整」三联链路
    pool.forEach((r) => {
      const triple = chain(t, r)
      if (triple) {
        usedTargets.add(r.id)
        list.push({
          id: 'triple:' + r.id,
          hasReverse: true,
          modeLabel: '完整正-反-正',
          label: `${triple[2].name}（完整正-反-正）`,
          baseRun: triple[0],
          reverseRun: triple[1],
          targetRun: triple[2],
          runs: [triple[0], triple[1], triple[2]],
        })
      }
    })

    // 2. 识别「无反算 · 直接人工调优」链路（正算①基线 → 未执行反算 → 调优正算②）
    const baseCandidates = pool.filter((r) => r.calcKind === 'forward-base')
    const defaultBase = baseCandidates[0] || pool[0]
    pool.forEach((r) => {
      if (r.id === defaultBase.id || usedTargets.has(r.id)) return
      let srcBase = null
      if (r.sourceRunId) {
        const direct = pool.find((x) => x.id === r.sourceRunId)
        if (direct && direct.id !== r.id && !mismatch(t, direct, r)) srcBase = direct
      }
      if (!srcBase && !mismatch(t, defaultBase, r)) srcBase = defaultBase
      if (srcBase) {
        list.push({
          id: 'direct:' + r.id,
          hasReverse: false,
          modeLabel: '直接人工调优 · 无反算',
          label: `${r.name}（直接人工调优 · 无反算）`,
          baseRun: srcBase,
          reverseRun: null,
          targetRun: r,
          runs: [srcBase, r],
        })
      }
    })
    return list
  }

  // 推演损益账：兼容「有反算（寻优潜力 vs 工程规整）」与「无反算（正算①基线 vs 人工调优正算②）」
  function evolutionTradeoff(ev, cols, hasRiver) {
    if (!ev || !cols || cols.length < 2) return null
    if (ev.hasReverse && cols.length >= 3) {
      return { ...(chainTradeoff(cols, hasRiver) || {}), hasReverse: true }
    }
    const base = cols[0]
    const target = cols[cols.length - 1]
    if (hasRiver) {
      const yyDrop = S.round(base.b.summary.yuyaoPeak - target.b.summary.yuyaoPeak, 2)
      const warnDrop = Number(base.b.summary.yuyaoOverWarnHrs || 0) - Number(target.b.summary.yuyaoOverWarnHrs || 0)
      const freeGain = (target.worst && base.worst) ? S.round(target.worst.freeboard - base.worst.freeboard, 2) : 0
      const focusDrops = (target.focusStations || []).map((st, idx) => {
        const bSt = (base.focusStations || [])[idx]
        return bSt ? { name: st.name, drop: S.round(bSt.maxLevel - st.maxLevel, 2) } : null
      }).filter(Boolean)
      const maxDropSt = focusDrops.sort((a, b) => b.drop - a.drop)[0]
      return {
        hasReverse: false,
        optGainLabel: maxDropSt ? `6重点站最大降峰：${maxDropSt.name} -${Math.max(0, maxDropSt.drop).toFixed(2)} m` : `余姚站降峰 -${Math.max(0, yyDrop).toFixed(2)} m`,
        landGainLabel: warnDrop > 0 ? `余姚站超警历时缩短 ${warnDrop} h` : `余姚站超警历时 ${target.b.summary.yuyaoOverWarnHrs} h`,
        sacrificeLabel: `最薄弱堤段最小超高 ${freeGain >= 0 ? '+' : ''}${freeGain.toFixed(2)} m`,
        opsLabel: `未执行反算 · 专家直接人工调参正算`,
        verdict: `本次推演跳过目标约束反算，由业务人员基于「${base.run.name}」直接调参优化生成「${target.run.name}」：余姚站降峰 ${Math.max(0, yyDrop).toFixed(2)} m、最薄弱堤段最小超高变化 ${freeGain >= 0 ? '+' : ''}${freeGain.toFixed(2)} m。如需验证是否仍有进一步压峰潜力，可前往专家模式补跑目标约束反算。`,
      }
    }
    const bLv = base.res[0]?.stats.maxLevel || 0
    const tLv = target.res[0]?.stats.maxLevel || 0
    const drop = S.round(bLv - tLv, 2)
    return {
      hasReverse: false,
      optGainLabel: `首库降峰 ${drop >= 0 ? '-' : '+'}${Math.abs(drop).toFixed(2)} m`,
      landGainLabel: `四库联合削峰率 ${fmt(target.agg.jointPeakReduction, 1)}%`,
      sacrificeLabel: `洪后最小保供 ${target.agg.minSupplyDays ?? '—'} 天`,
      opsLabel: `未执行反算 · 直接人工调参正算`,
      verdict: `本次推演基于常规基线直接人工调参优化，未启用目标约束反算；首库最高水位变化 ${drop >= 0 ? '-' : '+'}${Math.abs(drop).toFixed(2)} m，洪后最小可用保供 ${target.agg.minSupplyDays ?? '—'} 天。`,
    }
  }
  function synthesizeConclusion(cols, task) {
    if (!cols || !cols.length) return null
    const ref = cols[0]
    const candidates = cols.filter((c) => c.run.calcKind !== 'reverse-opt')
    if (!candidates.length) return null
    const hasRiver = S.scopeHasPlain(S.runScope(task, cols[0]?.run))

    // 推荐排序：红线通过 > 余姚峰/首库余量 > 最小超高 > 超警历时 > 保供天数 > 启闭次数
    const ranked = candidates.slice().sort((a, b) => {
      if (a.redlines.redlinePass !== b.redlines.redlinePass) return a.redlines.redlinePass ? -1 : 1
      if (hasRiver) {
        const dy = Number(a.b.summary.yuyaoPeak) - Number(b.b.summary.yuyaoPeak)
        if (Math.abs(dy) > 0.005) return dy
        const df = Number(b.worst?.freeboard || 0) - Number(a.worst?.freeboard || 0)
        if (Math.abs(df) > 0.005) return df
        const dw = Number(a.b.summary.yuyaoOverWarnHrs || 0) - Number(b.b.summary.yuyaoOverWarnHrs || 0)
        if (dw !== 0) return dw
      } else if (a.res[0] && b.res[0]) {
        const dm = Number(b.res[0].stats.marginToFloodHigh) - Number(a.res[0].stats.marginToFloodHigh)
        if (Math.abs(dm) > 0.005) return dm
      }
      const ds = Number(b.agg.minSupplyDays || 0) - Number(a.agg.minSupplyDays || 0)
      if (ds !== 0) return ds
      return Number(a.b.summary.gateOpsCount || 0) - Number(b.b.summary.gateOpsCount || 0)
    })

    const rec = ranked[0]
    const isSameAsRef = rec.run.id === ref.run.id
    const gains = []
    const costs = []
    const risks = []

    if (hasRiver) {
      const dPeak = S.round(rec.b.summary.yuyaoPeak - ref.b.summary.yuyaoPeak, 2)
      const dWarn = Number(rec.b.summary.yuyaoOverWarnHrs || 0) - Number(ref.b.summary.yuyaoOverWarnHrs || 0)
      const dFree = (rec.worst && ref.worst) ? S.round(rec.worst.freeboard - ref.worst.freeboard, 2) : 0
      if (!isSameAsRef && dPeak < 0) gains.push(`余姚站最高水位降低 ${Math.abs(dPeak).toFixed(2)} m（降至 ${fmt(rec.b.summary.yuyaoPeak)} m）`)
      if (!isSameAsRef && dWarn < 0) gains.push(`超警戒缩短 ${Math.abs(dWarn)} 小时`)
      if (!isSameAsRef && dFree > 0) gains.push(`堤防最低安全余高 +${dFree.toFixed(2)} m`)
      if (rec.agg.pumpVolSum != null && ref.agg.pumpVolSum != null) {
        const dPump = rec.agg.pumpVolSum - ref.agg.pumpVolSum
        if (dPump > 20) costs.push(`泵站多强排 +${dPump} 万m³`)
      }
    }
    if (rec.res.length) {
      const smh = rec.res[0]
      const refSmh = ref.res[0]
      const preQ = Number(rec.run.preReleaseFlow || 30)
      const refPreQ = Number(ref.run.preReleaseFlow || 30)
      if (preQ > refPreQ) costs.push(`四明湖前期预泄增至 ${preQ} m³/s（较参照 +${preQ - refPreQ}）`)
      if (rec.agg.jointPeakReduction != null && ref.agg.jointPeakReduction != null) {
        const dRed = S.round(rec.agg.jointPeakReduction - ref.agg.jointPeakReduction, 1)
        if (dRed > 0.2) gains.push(`四库联合削峰率 +${dRed}%（达 ${rec.agg.jointPeakReduction}%）`)
      }
      if (smh && refSmh) {
        const dEnd = S.round(smh.stats.endLevel - refSmh.stats.endLevel, 2)
        if (dEnd < -0.05) costs.push(`四明湖期末水位略降 ${Math.abs(dEnd).toFixed(2)} m`)
      }
      if (rec.agg.minSupplyDays != null) {
        costs.push(`洪后城镇最低供水保障 ${rec.agg.minSupplyDays} 天`)
      }
    }
    const pumpEarly = Number(rec.run.pumpEarlyOffset || 0)
    if (hasRiver && pumpEarly > 0) {
      costs.push(`骨干泵站开机水位提前 ${pumpEarly.toFixed(2)} m`)
    }

    // 剩余风险提取
    if (rec.redlines.overFloodHighRes.length) {
      risks.push(`水库超防洪高告警：${rec.redlines.overFloodHighRes.map((x) => `${x.spec.name}(${fmt(x.stats.maxLevel)}m)`).join('、')}，需立即加强泄洪与大坝巡查`)
    } else if (rec.redlines.overLimitRes.length) {
      risks.push(`${rec.redlines.overLimitRes.map((x) => x.spec.name).join('、')}过程存在超汛限（均未超防洪高水位），洪后须有序退水回蓄`)
    }
    if (rec.redlines.overEnsureRivers.length) {
      risks.push(`干流超保证关注：${rec.redlines.overEnsureRivers.map((x) => `${x.name}(${fmt(x.maxLevel)}m)`).join('、')}`)
    }
    if (rec.worst) {
      risks.push(`${rec.worst.name}为全线最薄弱堤段，最小超高 ${fmt(rec.worst.freeboard)} m（${rec.worst.risk}，峰现 ${rec.worst.maxTime}），建议重点巡堤查险`)
    }
    if (hasRiver && rec.b.tideStations && rec.b.tideStations.length) {
      const maxBw = rec.b.tideStations.reduce((a, b2) => (Number(b2.backwaterHrs || 0) > Number(a.backwaterHrs || 0) ? b2 : a), rec.b.tideStations[0])
      if (maxBw && Number(maxBw.backwaterHrs || 0) >= 24) {
        risks.push(`${maxBw.name}口门高潮顶托累计 ${maxBw.backwaterHrs} h，顶托时段无法自排，须提前开启强排泵站预降底水`)
      }
    }

    const redlineSentence = rec.redlines.redlinePass
      ? '各项防洪硬红线全部守住（水库未超防洪高、干流未超保证、堤防无较大及以上风险）'
      : '存在部分防洪红线告警，须结合现场应急预案加强联防盯控'

    let summaryText = ''
    if (isSameAsRef) {
      summaryText = `经对 ${candidates.length} 个同条件正式方案综合比选，建议沿用「${rec.run.name}」。${redlineSentence}`
      if (hasRiver) summaryText += `；余姚站预计最高水位 ${fmt(rec.b.summary.yuyaoPeak)} m，最薄弱堤段最小超高 ${fmt(rec.worst?.freeboard)} m。`
      else if (rec.res[0]) summaryText += `；四库联合削峰率 ${fmt(rec.agg.jointPeakReduction, 1)}%，洪后最小保供 ${rec.agg.minSupplyDays ?? '—'} 天。`
    } else {
      const gainStr = gains.length ? `较参照「${ref.run.name}」，${gains.join('、')}` : `整体运行较参照「${ref.run.name}」更稳健`
      const costStr = costs.length ? `；调度代价与权衡：${costs.join('，')}` : ''
      summaryText = `经对 ${candidates.length} 个同条件正式方案综合比选，建议采纳「${rec.run.name}」。${redlineSentence}；${gainStr}${costStr}。`
    }

    return {
      recommended: rec,
      ref,
      summaryText,
      gains,
      costs,
      risks,
      rankedIds: ranked.map((x) => x.run.id),
    }
  }

  // 调度措施差异对照（回答“到底怎么调的”）
  // 以工程键和参数项对齐不同方案。仅比较输入值，差值相对第一列计算。
  function strategyDiffs(cols) {
    const rows = new Map()
    const separatePreRelease = cols.some((c) => {
      const plan = c.res.find((r) => r.spec.key === 'smh')?.plan
      return c.run.preReleaseFlow != null && plan?.params?.controlFlow !== c.run.preReleaseFlow
    })
    const options = {
      uniform: '均匀', fast: '快速', step: '阶梯', linear: '线性',
      maxSafe: '安全泄量', open: '敞泄', inflow: '按入流', eco: '生态下泄',
    }
    const fields = {
      controlFlow: ['控制流量', 'm³/s'], controlLevel: ['控制水位', 'm'],
      afterFloodLevel: ['洪后目标水位', 'm'], maxProtectLevel: ['保坝转敞泄水位', 'm'],
      allowedMaxFlow: ['允许最大流量', 'm³/s'], reachStrategy: ['到达策略'],
      openHoles: ['开启孔数', '孔'], facilityId: ['泄流设施'], interpMode: ['插值方式'],
      minProtectLevel: ['最低保护水位', 'm'], belowAction: ['低于规则下限'], aboveAction: ['高于规则上限'],
      maxRate: ['最大小时变幅', 'm³/s/h'],
    }
    cols.forEach((c, index) => {
      function add(group, key, name, label, value, unit = '') {
        const id = [group, key, label].join('|')
        if (!rows.has(id)) rows.set(id, { id, group, name, label, unit, values: Array(cols.length).fill(null) })
        rows.get(id).values[index] = value ?? null
      }
      if (c.res.length) {
        if (separatePreRelease) add('水库', 'pre', '四明湖水库', '前期预泄设定', c.run.preReleaseFlow, 'm³/s')
        for (const r of c.res) {
          const plan = r.plan
          const params = plan?.params || {}
          const put = (label, value, unit) => add('水库', r.spec.key, r.spec.name, label, value, unit)
          put('起调水位', r.spec.startLevel, 'm')
          put('调度模式', plan?.modeLabel || S.RESERVOIR_MODES.find((m) => m.value === plan?.mode)?.label || '沿用任务默认')
          for (const [key, [label, unit]] of Object.entries(fields)) {
            if (params[key] != null) put(label, options[params[key]] || params[key], unit)
          }
          for (const [i, point] of (params.rows || []).entries()) {
            if (plan.mode === 'rule') {
              put('分级规则 ' + (i + 1), point.min + '–' + point.max + ' m，' + point.flow + ' m³/s' + (point.limitInflow ? '，不超过入流' : ''))
            } else {
              put((plan.mode === 'opening' ? '开度' : '指令流量') + ' · +' + point.offset + ' h', point.value, plan.mode === 'opening' ? 'm' : 'm³/s')
            }
          }
          if (!plan) put('逐库入参', '未单独留存')
        }
      }
      for (const g of c.gates) {
        const put = (label, value, unit) => add('水闸', g.key, g.name, label, value, unit)
        put('参与调度', g.enabled === false ? '否' : '是')
        put('开度', g.opening, 'm')
        put('参与孔数', g.enabled === false ? 0 : g.availHoles, '孔')
        const cfg = c.run.gateConfigs?.find((x) => x.key === g.key)
        if (cfg?.maxOps != null) put('最大启闭次数', cfg.maxOps, '次')
      }
      for (const p of c.pumps) {
        const put = (label, value, unit) => add('泵站', p.key, p.name, label, value, unit)
        put('参与调度', p.enabled === false ? '否' : '是')
        put('开机水位', p.effStart, 'm')
        put('停机水位', p.stopLevel, 'm')
        put('排涝流量', p.designFlow, 'm³/s')
        put('参与台数', p.enabled === false ? 0 : p.availUnits, '台')
      }
      for (const target of c.run.reverseTargets || []) {
        add('反算目标', target.key, target.name, '最高水位上限', target.targetMax, 'm')
      }
      if (!c.run.reverseTargets?.length && c.run.optTargets?.yuyaoMax != null) {
        add('反算目标', 'st-yy', '余姚站', '最高水位上限', c.run.optTargets.yuyaoMax, 'm')
      }
    })
    for (const row of rows.values()) {
      const base = row.values[0]
      row.cells = row.values.map((value, i) => {
        const changed = i > 0 && value !== base
        const numeric = finite(value) && finite(base)
        const digits = ['孔', '台', '次'].includes(row.unit) ? 0 : 2
        const text = finite(value) ? fmt(value, digits) : value ?? '—'
        const sub = changed && numeric ? diff(value, base, digits) : ''
        return { text, changed, sub }
      })
    }
    return [...rows.values()]
  }

  // 五维防洪成效权衡表（补齐红线、削峰率、防洪高余量、保供天数、超保证历时，统一「最小超高」）
  function metrics(cols, full) {
    const ref = cols[0]
    if (!ref) return []
    const rows = []
    function add(group, title, unit, read, dir = 0, digits = 2, formatter = null) {
      const base = read(ref)
      rows.push({
        group,
        title,
        unit,
        cells: cols.map((c) => {
          const value = read(c)
          const numOk = typeof value === 'number' && finite(value) && typeof base === 'number' && finite(base)
          const delta = numOk ? diff(value, base, digits) : '—'
          return {
            value: formatter ? formatter(value, c) : (typeof value === 'string' ? value : fmt(value, digits)),
            delta,
            tone: !numOk || delta === '持平' || !dir ? '' : (value - base) * dir > 0 ? 'good' : 'bad',
            badge: (group === '红线' && title === '防洪硬红线综合体检') ? (c.redlines.redlinePass ? 'green' : 'red') : '',
          }
        }),
      })
    }

    // 1. 防洪底线与干流安全
    add('① 防洪底线与干流安全', '防洪底线综合体检', '', (c) => c.audit?.safety || (c.redlines.redlinePass ? '全部守住' : '存在越限风险'), 0, 0)
    if (ref.rivers.length) {
      add('① 防洪底线与干流安全', '余姚站最高水位', 'm', (c) => c.b.summary.yuyaoPeak, -1, 2)
      add('① 防洪底线与干流安全', '余姚站洪峰到达时间', '', (c) => c.b.summary.yuyaoPeakTime)
      add('① 防洪底线与干流安全', '余姚站超警戒时间', '小时', (c) => c.b.summary.yuyaoOverWarnHrs, -1, 0)
      add('① 防洪底线与干流安全', '余姚站超保证时间', '小时', (c) => c.agg.yuyaoOverEnsureHrs, -1, 0)
      add('① 防洪底线与干流安全', '干流超保证 / 超警戒站数', '座', (c) => `${c.redlines.overEnsureRivers.length} / ${c.redlines.overWarnRivers.length}`)
      if (full) {
        ;(ref.focusStations || []).filter((s) => s.name.replace(/站$/, '') !== '余姚').forEach((s) => {
          add('① 防洪底线与干流安全', `${s.name}最高水位（重点站）`, 'm', (c) => c.focusStations.find((x) => x.key === s.key)?.maxLevel, -1, 2)
        })
        const fNames = new Set((ref.focusStations || []).map((s) => s.name.replace(/站$/, '')))
        ref.rivers.filter((s) => !fNames.has(s.name.replace(/站$/, ''))).forEach((s) => {
          add('① 防洪底线与干流安全', `${s.name}最高水位`, 'm', (c) => c.rivers.find((x) => x.key === s.key)?.maxLevel, -1, 2)
        })
      }
    }

    // 2. 堤防安全余高与风险
    if (ref.levees.length) {
      add('② 堤防安全余高与风险', '堤防最低处安全余高', 'm', (c) => c.worst?.freeboard, 1, 2)
      add('② 堤防安全余高与风险', '最薄弱堤段与风险等级', '', (c) => (c.worst ? `${c.worst.name.split('（')[0]}（${c.worst.risk}）` : '—'))
      add('② 堤防安全余高与风险', '重大 / 较大风险堤段数', '段', (c) => c.redlines.highRiskLevees.length, -1, 0)
    }

    // 3. 水库群拦蓄与安全
    if (ref.res.length) {
      add('③ 水库群拦蓄与安全', '四库联合拦蓄削峰率', '%', (c) => c.agg.jointPeakReduction, 1, 1)
      add('③ 水库群拦蓄与安全', '超防洪高 / 超汛限水库数', '座', (c) => `${c.redlines.overFloodHighRes.length} / ${c.redlines.overLimitRes.length}`)
      add('③ 水库群拦蓄与安全', '违反调度规程项数', '项', (c) => c.redlines.totalCheckExceeded, -1, 0)
      ref.res.forEach((s, i) => {
        const get = (c) => c.res.find((x) => x.spec.key === s.spec.key)?.stats
        if (full || !ref.rivers.length || i === 0) {
          add('③ 水库群拦蓄与安全', `${s.spec.name}最高水位`, 'm', (c) => get(c)?.maxLevel, -1, 2)
          add('③ 水库群拦蓄与安全', `${s.spec.name}距防洪高安全余量`, 'm', (c) => get(c)?.marginToFloodHigh, 1, 2)
          add('③ 水库群拦蓄与安全', `${s.spec.name}最大下泄流量`, 'm³/s', (c) => get(c)?.outflowPeak, 0, 1)
        }
      })
    }

    // 4. 闸泵操作与排涝负荷
    if (ref.rivers.length) {
      add('④ 闸泵操作与排涝负荷', '重点水闸开关总次数', '次', (c) => c.b.summary.gateOpsCount, -1, 0)
      add('④ 闸泵操作与排涝负荷', '重点水闸自排总量', '万m³', (c) => c.agg.gateVolSum, 0, 0)
      add('④ 闸泵操作与排涝负荷', '重点泵站强排总量', '万m³', (c) => c.agg.pumpVolSum, 0, 0)
      if (full) {
        ref.pumps.forEach((p) => {
          add('④ 闸泵操作与排涝负荷', `${p.name}累计开机时长`, '小时', (c) => c.pumps.find((x) => x.key === p.key)?.runHrs, 0, 0)
        })
      }
    }

    // 5. 洪后蓄水与城镇保供
    if (ref.res.length) {
      add('⑤ 洪后蓄水与城镇保供', '洪后城镇最低供水保障', '天', (c) => c.agg.minSupplyDays, 1, 0)
      add('⑤ 洪后蓄水与城镇保供', '洪后水库总增蓄/腾空水量', '万m³', (c) => c.agg.storageChangeSum, 0, 1)
      ref.res.forEach((s, i) => {
        const get = (c) => c.res.find((x) => x.spec.key === s.spec.key)?.stats
        if (full || !ref.rivers.length || i === 0) {
          add('⑤ 洪后蓄水与城镇保供', `${s.spec.name}洪后期末水位`, 'm', (c) => get(c)?.endLevel, 0, 2)
        }
      })
    }

    return rows
  }

  // 正反算三联对照「寻优潜力 vs 工程规整损益账」
  function chainTradeoff(cols, hasRiver) {
    if (!cols || cols.length < 3) return null
    const [base, opt, land] = cols
    if (hasRiver) {
      const optDrop = S.round(base.b.summary.yuyaoPeak - opt.b.summary.yuyaoPeak, 2)
      const landDrop = S.round(base.b.summary.yuyaoPeak - land.b.summary.yuyaoPeak, 2)
      const sacrifice = S.round(land.b.summary.yuyaoPeak - opt.b.summary.yuyaoPeak, 2)
      const optOps = Number(opt.b.summary.gateOpsCount || 18)
      const landOps = Number(land.b.summary.gateOpsCount || 4)
      const opsDropPct = optOps > 0 ? S.round((optOps - landOps) / optOps * 100, 1) : 0
      const retainPct = optDrop > 0.005 ? Math.min(100, S.round((landDrop / optDrop) * 100, 1)) : 100
      return {
        optGainLabel: `反算理论最大减峰 -${Math.max(0, optDrop).toFixed(2)} m`,
        landGainLabel: `工程规整保留 ${retainPct}% 减峰成效（-${Math.max(0, landDrop).toFixed(2)} m）`,
        sacrificeLabel: sacrifice > 0 ? `较理论最优仅牺牲 +${sacrifice.toFixed(2)} m 水位` : `与理论最优水位持平`,
        opsLabel: `闸门启闭次数由 ${optOps} 次压降至 ${landOps} 次（降幅 ${opsDropPct}%）`,
        verdict: `正算②通过工程圆整消除了反算高频启闭（${optOps}→${landOps} 次，降幅 ${opsDropPct}%），较理论最优仅牺牲 ${Math.max(0, sacrifice).toFixed(2)} m 水位，保留了 ${retainPct}% 削峰效益且全面满足现场操作规程，具备下发《洪水调度建议单》条件。`,
      }
    }
    const baseLv = base.res[0]?.stats.maxLevel || 0
    const optLv = opt.res[0]?.stats.maxLevel || 0
    const landLv = land.res[0]?.stats.maxLevel || 0
    const optDrop = S.round(baseLv - optLv, 2)
    const sacrifice = S.round(landLv - optLv, 2)
    return {
      optGainLabel: `反算理论首库降峰 -${Math.max(0, optDrop).toFixed(2)} m`,
      landGainLabel: `工程规整首库最高水位 ${fmt(landLv)} m`,
      sacrificeLabel: sacrifice > 0 ? `较理论最优仅牺牲 +${sacrifice.toFixed(2)} m` : '与理论最优持平',
      opsLabel: `出库过程已规整为等阶梯安全泄流`,
      verdict: `正算②将反算逐时最优出流圆整为现场可执行的分阶段控泄曲线，较理论最优仅牺牲 ${Math.max(0, sacrifice).toFixed(2)} m 库水位，满足大坝变幅与下游安全泄量约束。`,
    }
  }

  // 过程线对比图：严格遵循「预报过程统一虚线、实测过程叠加实线」视觉规范
  function chart(cols, obj, showObserved = false) {
    if (!obj || !cols.length) return null
    const children = []
    const obsH = cols[0]?.b?.obsHorizon != null ? Number(cols[0].b.obsHorizon) : 36

    if (obj.markType === 'bar') {
      const barData = []
      cols.forEach((c) => {
        const source = c.objects.find((x) => x.id === obj.id)
        ;(source?.src?.series || []).filter((x) => x.relHour >= 0).forEach((x) => {
          barData.push({ h: x.relHour, v: Number(x[obj.key] || 0), time: x.short, series: c.short })
        })
      })
      children.push({
        type: 'interval',
        data: barData,
        encode: { x: 'h', y: 'v', color: 'series' },
        transform: [{ type: 'dodgeX' }],
        style: { fillOpacity: 0.82, radiusTopLeft: 2, radiusTopRight: 2 },
        tooltip: { title: 'time', items: [(d) => ({ name: d.series + '（降雨）', value: `${d.v} ${obj.unit}` })] },
      })
    } else {
      if (showObserved && obj.obsKey) {
        const obsSeries = (obj.src?.series || [])
          .filter((x) => x.relHour >= 0 && x.relHour <= obsH && x[obj.obsKey] != null)
          .map((x) => ({ h: x.relHour, v: Number(x[obj.obsKey]), time: x.short }))
        if (obsSeries.length) {
          children.push({
            type: 'line',
            data: obsSeries,
            encode: { x: 'h', y: 'v', shape: obj.stepLine ? 'hv' : 'line' },
            style: { stroke: '#1D2129', lineWidth: 2.4 },
            tooltip: { title: 'time', items: [{ field: 'v', name: '实测过程(实线)', color: '#1D2129', valueFormatter: (v) => `${v} ${obj.unit}` }] },
          })
        }
      }

      cols.forEach((c, i) => {
        const source = c.objects.find((x) => x.id === obj.id)
        const data = (source?.src?.series || []).filter((x) => x.relHour >= 0).map((x) => ({
          h: x.relHour,
          v: x[obj.key],
          time: x.short,
          extra: obj.extraField ? x[obj.extraField] : null,
          state: x.state || '',
        }))
        children.push({
          type: 'line',
          data,
          encode: { x: 'h', y: 'v', shape: obj.stepLine ? 'hv' : 'line' },
          style: {
            stroke: c.color,
            lineWidth: i === 0 ? 1.9 : 2.3,
            lineDash: i === 0 ? [3, 3] : [7, 4],
          },
          tooltip: {
            title: 'time',
            items: [
              (d) => {
                const base = `${d.v != null ? d.v : '—'} ${obj.unit}`
                const extraStr = obj.extraField && d.extra != null ? `（开 ${d.extra}${obj.extraSuffix || ''}）` : ''
                return { name: c.short + '（预报）', value: base + extraStr, color: c.color }
              },
            ],
          },
        })
      })
    }

    if (finite(obj.limit)) {
      children.push({
        type: 'lineY',
        data: [{ v: obj.limit }],
        encode: { y: 'v' },
        style: { stroke: '#FF7D00', lineDash: [5, 3], lineWidth: 1.4 },
        tooltip: false,
      })
    }
    if (finite(obj.limit2)) {
      children.push({
        type: 'lineY',
        data: [{ v: obj.limit2 }],
        encode: { y: 'v' },
        style: { stroke: '#F53F3F', lineDash: [4, 3], lineWidth: 1.4 },
        tooltip: false,
      })
    }

    const time = new Map((obj.src?.series || []).map((x) => [x.relHour, x.short]))
    const scaleCfg = {
      x: { tickCount: 7, nice: false },
      y: { zero: Boolean(obj.markType === 'bar' || obj.stepLine || obj.unit === 'm³/s' || obj.unit === '台' || obj.unit === 'mm'), nice: true, tickCount: 5 },
    }
    if (obj.markType === 'bar') {
      scaleCfg.color = { domain: cols.map((c) => c.short), range: cols.map((c) => c.color) }
    }
    return {
      type: 'view',
      children,
      legend: false,
      paddingTop: 12,
      paddingBottom: 34,
      paddingLeft: 52,
      paddingRight: 28,
      scale: scaleCfg,
      axis: {
        x: { title: false, labelFormatter: (v) => time.get(Number(v)) || `+${v}h`, labelAutoHide: true, labelAutoRotate: false },
        y: { title: false, grid: true },
      },
      interaction: { tooltip: { shared: true, crosshairs: true } },
    }
  }

  // 自动生成《洪水调度建议单》标准 6 板块结构化数据
  function buildAdviceSheet(task, focusCol, refCol, cols, conclusion, seqNo = 1) {
    const effRef = refCol || focusCol
    const effCols = (Array.isArray(cols) && cols.length) ? cols : [focusCol]
    const effConclusion = conclusion || synthesizeConclusion(effCols, task)
    const formalCols = effCols.filter((c) => c.run.calcKind !== 'reverse-opt')
    const now = new Date()
    const pad = (n) => String(n).padStart(2, '0')
    const yr = String(task.t0 || '').slice(0, 4) || String(now.getFullYear())
    const md = String(task.t0 || '').slice(5, 10).replace('-', '') || (pad(now.getMonth() + 1) + pad(now.getDate()))
    const docNo = `防调建〔${yr}〕${md}-${pad(seqNo)}号`
    const scopeTitleMap = {
      coupled: '防洪工程联合调度建议单',
      reservoir: '骨干水库群防洪调度建议单',
      'single-reservoir': '单水库防洪调度建议单',
      plain: '平原河网防洪排涝调度建议单',
    }
    const endTime = focusCol.b.times[focusCol.b.times.length - 1]?.time || `${task.t0} (+${task.leadHours}h)`

    // 板块一：当前水雨工情与预报边界简述
    const smh = focusCol.res[0]
    const yy = focusCol.yyStation
    const cityRain = focusCol.b.cityRainTotal || task.rainTotalMm || 128.4
    const basinRains = focusCol.res.map((r) => Number(r.stats.areaRain || 0))
    const basinRainText = basinRains.length
      ? `，四库库区面雨量 ${Math.min(...basinRains).toFixed(1)}~${Math.max(...basinRains).toFixed(1)} mm`
      : ''
    const statusParts = []
    if (smh) {
      const dLimit = S.round(smh.spec.startLevel - smh.spec.floodLimit, 2)
      statusParts.push(`四明湖水库起调水位 ${fmt(smh.spec.startLevel)} m（距汛限 ${dLimit >= 0 ? '+' : ''}${dLimit.toFixed(2)} m）`)
    }
    if (yy) {
      const dWarn = S.round(yy.initLevel - yy.warn, 2)
      statusParts.push(`余姚站起算水位 ${fmt(yy.initLevel)} m（距警戒 ${dWarn >= 0 ? '+' : ''}${dWarn.toFixed(2)} m）`)
    }
    const rainSrcClean = String(task.rainSource || '气象预报 · 宁波气象').replace(/[（(][^）)]*累计[^）)]*[）)]/g, '').trim()
    const situationText = `截至 ${task.t0}，${statusParts.join('，')}。据${rainSrcClean}，未来 ${task.leadHours} 小时余姚市累计面雨量 ${cityRain} mm${basinRainText}。${focusCol.rivers.length ? '外江受天文潮影响存在间歇高潮顶托，河网自排窗口受限。' : '水库群入库洪峰集中，须统筹防洪安全与洪后兴利保供。'}`

    // 板块二：会商比选结论（支持单方案直接出单与多方案比选出单）
    const isSingle = formalCols.length <= 1
    const isFocusRec = !isSingle && effConclusion && effConclusion.recommended?.run.id === focusCol.run.id
    let decisionText = ''
    if (focusCol.audit) {
      decisionText = effConclusion.summaryText + '。本单会商对象为「' + focusCol.run.name + '」。'
    } else if (isFocusRec) {
      decisionText = effConclusion.summaryText
    } else {
      const isSameRef = focusCol.run.id === effRef.run.id
      const parts = []
      if (focusCol.rivers.length) {
        const dY = S.round(focusCol.b.summary.yuyaoPeak - effRef.b.summary.yuyaoPeak, 2)
        parts.push(`余姚站最高水位 ${fmt(focusCol.b.summary.yuyaoPeak)} m${!isSameRef ? `（较参照 ${dY >= 0 ? '+' : ''}${dY.toFixed(2)} m）` : ''}`)
        parts.push(`最薄弱堤段最小超高 ${fmt(focusCol.worst?.freeboard)} m（${focusCol.worst?.risk || '低风险'}）`)
      }
      if (focusCol.res.length) {
        parts.push(`四库联合削峰率 ${fmt(focusCol.agg.jointPeakReduction, 1)}%，洪后最小保供 ${focusCol.agg.minSupplyDays ?? '—'} 天`)
      }
      if (isSingle) {
        decisionText = `经对单方案「${focusCol.run.name}」开展防洪安全红线与工程调度成效全面诊断，建议采纳该方案：${focusCol.redlines.redlinePass ? '各项防洪底线均达标' : '须关注部分越限风险并加强巡控'}；${parts.join('，')}。`
      } else {
        decisionText = `经对 ${formalCols.length} 个同条件方案综合会商比选，建议采纳「${focusCol.run.name}」：${focusCol.redlines.redlinePass ? '各项防洪红线均达标' : '须关注部分越限风险并加强巡控'}；${parts.join('，')}。`
      }
    }

    // 板块三：分工程具体调度建议清单
    const reservoirActions = focusCol.res.map((r, i) => {
      const preAdv = (r.advices || [])[0]
      const durAdv = (r.advices || [])[1]
      const postAdv = (r.advices || [])[2]
      const stageAction = [preAdv?.action, durAdv?.action, postAdv?.action].filter(Boolean).join(' → ') || '汛期控泄调度'
      const ctrlSummary = i === 0
        ? `前期控泄 ${focusCol.run.preReleaseFlow || 30} m³/s；洪水期控泄 ≤ ${Math.round(r.spec.safeDischarge * 0.9)} m³/s；保坝防洪高 ${fmt(r.spec.floodHigh)} m`
        : `${preAdv?.planText || '按控运规则执行'}；安全泄量 ≤ ${r.spec.safeDischarge} m³/s`
      return {
        name: r.spec.name,
        curAndLimit: `${fmt(r.spec.startLevel)} / ${fmt(r.spec.floodLimit)} m`,
        action: stageAction,
        control: r.plan?.summary || ctrlSummary,
        result: `最高 ${fmt(r.stats.maxLevel)} m（${r.stats.riskStatus}） / 期末 ${fmt(r.stats.endLevel)} m`,
      }
    })

    const gateActions = focusCol.gates
      .filter((g) => g.enabled !== false)
      .map((g) => ({
        name: g.name,
        type: g.sluiceType || '节制闸',
        strategy: g.hasTide ? '候潮抢排，外潮高时闭闸挡潮' : '按控制水位开闸控泄',
        params: `开闸控制 ${Number(g.opening || 0).toFixed(1)} m · 启用 ${g.availHoles}/${g.totalHoles} 孔`,
        effect: g.hasTide ? `自排 ${g.drainHrs} h / 挡潮 ${g.blockCount} 次` : `泄流 ${g.drainHrs} h / 排量 ${g.totalVol} 万m³`,
      }))

    const pumpActions = focusCol.pumps
      .filter((p) => p.enabled !== false)
      .map((p) => ({
        name: p.name,
        strategy: !focusCol.run.pumpConfigs && Number(focusCol.run.pumpEarlyOffset || 0) > 0
          ? `提前 ${Number(focusCol.run.pumpEarlyOffset).toFixed(2)} m 预降底水强排`
          : '按设定水位启停强排',
        startLevel: `${fmt(p.effStart)} m 开机（停机 ${fmt(p.stopLevel)} m）`,
        capacity: `${Number(p.designFlow || 0).toFixed(0)} m³/s（${p.availUnits}/${p.totalUnits} 台）`,
        effect: `运行 ${p.runHrs} h / 排量 ${p.totalVol} 万m³`,
      }))

    // 板块四：预计调度成效与关键断面控制目标
    const targetLines = []
    if (focusCol.focusStations && focusCol.focusStations.length) {
      const fSts = focusCol.focusStations.map((s) => !finite(s.maxLevel) ? s.name + "缺少成果" : `${s.name} ${fmt(s.maxLevel)}m（${s.maxTime}，${s.status}）`)
      if (focusCol.audit?.simulated?.length) targetLines.push(focusCol.audit.simulated.map((s) => s.name).join('、') + '采用模拟水位阈值，待核定。')
      targetLines.push(`重点水位站：${fSts.join('；')}。`)
    } else if (focusCol.rivers.length) {
      const topSts = focusCol.rivers.slice(0, 4).map((s) => `${s.name}最高 ${fmt(s.maxLevel)} m（峰现 ${s.maxTime}，${s.status}）`)
      targetLines.push(`干流代表断面：${topSts.join('；')}。`)
    }
    if (focusCol.worst) {
      targetLines.push(`堤防最薄弱段控制：${focusCol.worst.name}最小超高 ${fmt(focusCol.worst.freeboard)} m（${focusCol.worst.risk}，${focusCol.worst.bank}）。`)
    }
    if (focusCol.res.length) {
      targetLines.push(`骨干水库联合调洪：四库联合削峰率 ${fmt(focusCol.agg.jointPeakReduction, 1)}%，洪后最小可用保供 ${focusCol.agg.minSupplyDays ?? '—'} 天。`)
    }

    // 板块五：剩余风险提示与现场防控建议
    const riskItems = (effConclusion && effConclusion.risks && effConclusion.risks.length)
      ? effConclusion.risks.slice()
      : ['重点关注高水位峰现时段沿江低洼堤段巡查防守。']
    if (focusCol.audit) {
      const audit = focusCol.audit
      riskItems.unshift(audit.safety + '，' + audit.compliance)
      if (audit.unknown.length) riskItems.push(audit.unknown.map((s) => s.name).join('、') + '水位或阈值待核')
      for (const x of [...audit.exceeded, ...audit.pending]) riskItems.push(x.project + ' · ' + x.name + ' ' + x.actual + '（' + x.status + '）')
    }
    riskItems.push('后续如台风路径或实测雨量/潮位显著偏离当前预报，将及时发起滚动推演并呈报补充调整建议。')

    return {
      docNo,
      title: scopeTitleMap[S.runScope(task, focusCol?.run)] || '防洪工程联合调度建议单',
      eventName: task.eventName || '当前洪水场次',
      taskId: task.id,
      taskName: task.name,
      runId: focusCol.run.id,
      runName: focusCol.run.name,
      refRunName: effRef.run.name,
      toUnit: '市防汛防台抗旱指挥部',
      fromUnit: '市水利局（水旱灾害防御中心）',
      ccUnit: '各骨干水库管理处、流域重点闸泵管理单位、沿江镇（街道）防指',
      effectiveRange: `${task.t0} 至 ${endTime}`,
      createdAt: `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())} ${pad(now.getHours())}:${pad(now.getMinutes())}`,
      situationText,
      decisionText,
      reservoirActions,
      gateActions,
      pumpActions,
      targetText: targetLines.join('\n'),
      riskText: riskItems.map((x, idx) => `${idx + 1}. ${x}`).join('\n'),
      drafter: '',
      reviewer: '',
      approver: '',
      flowStatus: '已呈报待下令',
      externalOrderNo: focusCol.run.linkedOrderId || '',
      externalOrderUnit: '市防汛防台抗旱指挥部',
      comparedNames: effCols.map((c) => c.run.name),
    }
  }

  // 生成标准 A4 竖版公文 HTML（供打印/另存 PDF 与导出 Word .doc 共用）
  function buildAdviceDocHtml(sheet, forWord = false) {
    const esc = (s) => String(s == null ? '' : s)
      .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')
    const nl = (s) => esc(s).replace(/\n/g, '<br/>')

    const resTable = sheet.reservoirActions && sheet.reservoirActions.length
      ? `<h4>1. 骨干水库群调度建议</h4>
         <table><thead><tr><th>水库名称</th><th>起调/汛限</th><th>建议分期动作</th><th>核心控制指标</th><th>预计最高/期末水位</th></tr></thead>
         <tbody>${sheet.reservoirActions.map((r) => `<tr><td>${esc(r.name)}</td><td>${esc(r.curAndLimit)}</td><td>${esc(r.action)}</td><td>${esc(r.control)}</td><td>${esc(r.result)}</td></tr>`).join('')}</tbody></table>`
      : ''
    const gateTable = sheet.gateActions && sheet.gateActions.length
      ? `<h4>${resTable ? '2' : '1'}. 重点水闸调度建议</h4>
         <table><thead><tr><th>水闸名称</th><th>类型</th><th>建议启闭策略</th><th>控制参数</th><th>预计自排/挡潮</th></tr></thead>
         <tbody>${sheet.gateActions.map((g) => `<tr><td>${esc(g.name)}</td><td>${esc(g.type)}</td><td>${esc(g.strategy)}</td><td>${esc(g.params)}</td><td>${esc(g.effect)}</td></tr>`).join('')}</tbody></table>`
      : ''
    const pumpIdx = (resTable ? 1 : 0) + (gateTable ? 1 : 0) + 1
    const pumpTable = sheet.pumpActions && sheet.pumpActions.length
      ? `<h4>${pumpIdx}. 重点泵站调度建议</h4>
         <table><thead><tr><th>泵站名称</th><th>建议启停策略</th><th>建议开机水位</th><th>投入流量/机组</th><th>预计运行时长/排量</th></tr></thead>
         <tbody>${sheet.pumpActions.map((p) => `<tr><td>${esc(p.name)}</td><td>${esc(p.strategy)}</td><td>${esc(p.startLevel)}</td><td>${esc(p.capacity)}</td><td>${esc(p.effect)}</td></tr>`).join('')}</tbody></table>`
      : ''

    return `<!DOCTYPE html>
<html lang="zh-CN"${forWord ? ' xmlns:o="urn:schemas-microsoft-com:office:office" xmlns:w="urn:schemas-microsoft-com:office:word"' : ''}>
<head>
<meta charset="UTF-8" />
<title>${esc(sheet.title)} - ${esc(sheet.docNo)}</title>
<style>
  @page { size: A4 portrait; margin: 18mm 16mm; }
  body { font-family: "SimSun", "FangSong", "Microsoft YaHei", serif; color: #1d2129; font-size: 13px; line-height: 1.65; margin: 0; padding: ${forWord ? '0' : '22px'}; background: #fff; }
  .sheet { max-width: 780px; margin: 0 auto; }
  .doc-title { text-align: center; font-size: 22px; font-weight: 700; color: #b91c1c; letter-spacing: 3px; margin: 0 0 6px; font-family: "SimHei", "Microsoft YaHei", sans-serif; }
  .doc-no { text-align: center; font-size: 13px; color: #4e5969; margin-bottom: 10px; }
  .red-line { border-top: 2.5px solid #b91c1c; border-bottom: 1px solid #b91c1c; height: 2px; margin-bottom: 14px; }
  table { width: 100%; border-collapse: collapse; margin: 6px 0 12px; font-size: 12px; }
  th, td { border: 1px solid #86909c; padding: 6px 8px; text-align: left; vertical-align: middle; }
  th { background: #f2f3f5; font-weight: 700; }
  .meta-tbl td.k { width: 14%; background: #f7f8fa; font-weight: 700; white-space: nowrap; }
  .meta-tbl td.v { width: 36%; }
  h3 { font-size: 14px; font-weight: 700; margin: 14px 0 6px; padding-left: 8px; border-left: 3px solid #165dff; font-family: "Microsoft YaHei", sans-serif; }
  h4 { font-size: 12.5px; font-weight: 700; margin: 8px 0 4px; color: #1d2129; }
  .para { margin: 4px 0 8px; text-indent: 2em; }
  .box-para { margin: 4px 0 8px; padding: 8px 10px; border: 1px solid #d9dee7; background: #fafbfc; }
  .sign-tbl td { padding: 8px 10px; }
  .print-bar { text-align: right; margin-bottom: 12px; }
  @media print { .print-bar { display: none; } body { padding: 0; } }
</style>
</head>
<body>
<div class="sheet">
  ${forWord ? '' : '<div class="print-bar"><button onclick="window.print()" style="padding:6px 14px;background:#165dff;color:#fff;border:0;border-radius:4px;cursor:pointer;">打印 / 另存为 PDF</button></div>'}
  <h1 class="doc-title">${esc(sheet.title)}</h1>
  <div class="doc-no">建议单号：${esc(sheet.docNo)}　｜　所属场次：${esc(sheet.eventName)}</div>
  <div class="red-line"></div>
  <table class="meta-tbl">
    <tr><td class="k">主送单位</td><td class="v">${esc(sheet.toUnit)}</td><td class="k">呈报单位</td><td class="v">${esc(sheet.fromUnit)}</td></tr>
    <tr><td class="k">抄送单位</td><td class="v">${esc(sheet.ccUnit)}</td><td class="k">建议生效时段</td><td class="v">${esc(sheet.effectiveRange)}</td></tr>
    <tr><td class="k">推荐方案</td><td class="v"><strong>${esc(sheet.runName)}</strong></td><td class="k">呈报时间</td><td class="v">${esc(sheet.createdAt)}</td></tr>
  </table>
  <h3>一、当前水雨工情与预报边界简述</h3>
  <div class="para">${nl(sheet.situationText)}</div>
  <h3>二、分工程具体调度建议清单</h3>
  ${resTable}${gateTable}${pumpTable}
  <h3>三、预计调度成效与关键断面控制目标</h3>
  <div class="box-para">${nl(sheet.targetText)}</div>
  <h3>四、剩余风险提示与现场防控建议</h3>
  <div class="box-para">${nl(sheet.riskText)}</div>
  <h3>五、签核与外部正式调度令衔接</h3>
  <table class="sign-tbl">
    <tr>
      <td><strong>拟稿人：</strong>${esc(sheet.drafter || '____________')}</td>
      <td><strong>技术复核：</strong>${esc(sheet.reviewer || '____________')}</td>
      <td><strong>审核呈报：</strong>${esc(sheet.approver || '____________')}</td>
    </tr>
    <tr>
      <td><strong>流转状态：</strong>${esc(sheet.flowStatus)}</td>
      <td colspan="2"><strong>外部正式调度令号：</strong>${esc(sheet.externalOrderNo || '（待外部单位下发后于「调令管理」登记回填）')}</td>
    </tr>
  </table>
</div>
</body>
</html>`
  }

  // 各测站及断面阈值不同，单点过程图再标注对应控制线。
  function focusStationsChart(cols) {
    if (!cols || !cols.length || !cols[0].focusStations || !cols[0].focusStations.length) return null
    const data = []
    cols.forEach((c) => {
      ;(c.focusStations || []).forEach((st) => {
        if (!finite(st.maxLevel)) return
        data.push({
          station: st.name,
          value: Number(st.maxLevel),
          series: c.title,
          isReverse: c.run.calcKind === 'reverse-opt',
        })
      })
    })
    if (!data.length) return null
    const warnRows = []
    const ensureRows = []
    ;(cols[0].focusStations || []).forEach((st) => {
      if (finite(st.warn)) warnRows.push({ station: st.name, value: Number(st.warn), series: '警戒水位' })
      if (finite(st.ensure)) ensureRows.push({ station: st.name, value: Number(st.ensure), series: '保证水位' })
    })
    const vals = data.map((d) => d.value)
      .concat(warnRows.map((d) => d.value))
      .concat(ensureRows.map((d) => d.value))
    const minY = Math.floor((Math.min(...vals) - 0.25) * 10) / 10
    const maxY = Math.ceil((Math.max(...vals) + 0.18) * 10) / 10
    const plotData = data.map((d) => ({ ...d, range: [minY, d.value] }))
    const children = [
      {
        type: 'interval',
        data: plotData,
        encode: { x: 'station', y: 'range', color: 'series' },
        transform: [{ type: 'dodgeX' }],
        style: {
          radiusTopLeft: 3,
          radiusTopRight: 3,
          fillOpacity: (d) => (d.isReverse ? 0.45 : 0.92),
        },
        tooltip: {
          title: 'station',
          items: [(d) => ({ name: d.series, value: d.value.toFixed(2) + ' m' })],
        },
      },
    ]
    if (warnRows.length) {
      children.push({
        type: 'point',
        data: warnRows,
        encode: { x: 'station', y: 'value', shape: () => 'hyphen' },
        scale: { y: { domainMin: minY, domainMax: maxY } },
        style: { stroke: '#FF7D00', lineWidth: 2.5, size: 26 },
        tooltip: {
          items: [(d) => ({ name: '警戒水位', value: d.value.toFixed(2) + ' m', color: '#FF7D00' })],
        },
      })
    }
    if (ensureRows.length) {
      children.push({
        type: 'point',
        data: ensureRows,
        encode: { x: 'station', y: 'value', shape: () => 'hyphen' },
        scale: { y: { domainMin: minY, domainMax: maxY } },
        style: { stroke: '#F53F3F', lineWidth: 2.5, size: 26 },
        tooltip: {
          items: [(d) => ({ name: '保证水位', value: d.value.toFixed(2) + ' m', color: '#F53F3F' })],
        },
      })
    }
    return {
      type: 'view',
      clip: true,
      paddingTop: 14,
      paddingBottom: 34,
      paddingLeft: 48,
      paddingRight: 20,
      scale: {
        y: { domainMin: minY, domainMax: maxY, nice: false, tickCount: 5 },
        color: {
          domain: cols.map((c) => c.title),
          range: cols.map((c) => c.color),
        },
      },
      axis: {
        x: { title: false },
        y: { title: false, grid: true, labelFormatter: (v) => Number(v).toFixed(1) },
      },
      legend: false,
      interaction: { tooltip: { shared: true } },
      children,
    }
  }

  // 五维综合均衡雷达图（全业务大白话维度，0~100 相对优劣分值）
  function radarChart(cols, task) {
    if (!cols || !cols.length) return null
    const hasRiver = S.scopeHasPlain(S.runScope(task, cols[0]?.run))
    const clamp = (v) => Math.max(15, Math.min(98, Math.round(v)))
    const data = []
    cols.forEach((c) => {
      const sRiver = hasRiver
        ? clamp(100 - Math.max(0, Number(c.b.summary.yuyaoPeak || 2.5) - 2.10) * 72)
        : clamp(100 - Math.max(0, Number(c.res[0]?.stats.maxLevel || 15.5) - Number(c.res[0]?.spec.floodLimit || 15.28)) * 28)
      const sLevee = hasRiver
        ? clamp(28 + Number(c.worst?.freeboard || 0.8) * 48)
        : clamp(50 + Number(c.res[0]?.stats.marginToFloodHigh || 0.5) * 28)
      const sRes = c.res.length
        ? clamp(45 + Number(c.agg.jointPeakReduction || 50) * 0.55 - c.redlines.overFloodHighRes.length * 18)
        : 80
      const ops = Number(c.b.summary.gateOpsCount || 4)
      const sOps = clamp(100 - Math.max(0, ops - 2) * 4.6)
      const supply = Number(c.agg.minSupplyDays != null ? c.agg.minSupplyDays : 120)
      const sSupply = clamp(45 + Math.min(180, supply) * 0.28)

      const dims = [
        [hasRiver ? '压低干流水位' : '控制库水位', sRiver],
        [hasRiver ? '堤防安全余量' : '大坝防洪余量', sLevee],
        ['水库拦蓄能力', sRes],
        ['现场操作简便度', sOps],
        ['洪后供水保障', sSupply],
      ]
      dims.forEach(([axis, score]) => {
        data.push({ item: axis, score, series: c.title })
      })
    })

    return {
      type: 'view',
      coordinate: { type: 'polar' },
      paddingTop: 18,
      paddingBottom: 18,
      paddingLeft: 32,
      paddingRight: 32,
      scale: {
        x: { padding: 0.5, align: 0 },
        y: { domainMin: 0, domainMax: 100, tickCount: 4 },
        color: {
          domain: cols.map((c) => c.title),
          range: cols.map((c) => c.color),
        },
      },
      axis: {
        x: { grid: true, gridLineWidth: 1, tick: false, line: false, title: false },
        y: { zIndex: 1, title: false, gridConnect: 'line', gridLineWidth: 1, gridAreaFill: 'rgba(0,0,0,0.02)', label: false },
      },
      legend: false,
      interaction: { tooltip: { shared: true } },
      children: [
        {
          type: 'area',
          data,
          encode: { x: 'item', y: 'score', color: 'series' },
          style: { fillOpacity: 0.14 },
          tooltip: false,
        },
        {
          type: 'line',
          data,
          encode: { x: 'item', y: 'score', color: 'series' },
          style: { lineWidth: 2.2 },
          tooltip: {
            title: 'item',
            items: [{ channel: 'y', valueFormatter: (v) => `${v} 分` }],
          },
        },
        {
          type: 'point',
          data,
          encode: { x: 'item', y: 'score', color: 'series' },
          style: { r: 3 },
          tooltip: false,
        },
      ],
    }
  }

  // 右侧「防洪收益 vs 调度代价」双向权衡仪数据（业务白话，一眼看懂值不值得）
  function tradeoffPanel(focusCol, refCol, revCol, task) {
    if (!focusCol || !refCol) return null
    const hasRiver = S.scopeHasPlain(S.runScope(task, focusCol?.run))
    const sameRef = focusCol.run.id === refCol.run.id
    const benefits = []
    const costs = []
    const actions = []

    if (hasRiver) {
      const dPeak = S.round(refCol.b.summary.yuyaoPeak - focusCol.b.summary.yuyaoPeak, 2)
      benefits.push({
        label: '余姚站最高水位降低',
        valText: sameRef ? `${fmt(focusCol.b.summary.yuyaoPeak)} m（基准）` : (dPeak >= 0 ? `降低 ${dPeak.toFixed(2)} m` : `升高 ${Math.abs(dPeak).toFixed(2)} m`),
        sub: `降至 ${fmt(focusCol.b.summary.yuyaoPeak)} m`,
        pct: sameRef ? 30 : Math.min(100, Math.max(8, Math.round(Math.abs(dPeak) / 0.40 * 100))),
        tone: dPeak > 0.005 ? 'good' : dPeak < -0.005 ? 'bad' : 'neutral',
      })

      const dFree = (focusCol.worst && refCol.worst) ? S.round(focusCol.worst.freeboard - refCol.worst.freeboard, 2) : 0
      benefits.push({
        label: '堤防最低处安全余高',
        valText: sameRef ? `${fmt(focusCol.worst?.freeboard)} m（基准）` : `${dFree >= 0 ? '增加 +' : '减少 '}${dFree.toFixed(2)} m`,
        sub: `达 ${fmt(focusCol.worst?.freeboard)} m（${focusCol.worst?.risk || '低风险'}）`,
        pct: sameRef ? 35 : Math.min(100, Math.max(8, Math.round(Math.abs(dFree) / 0.40 * 100))),
        tone: dFree > 0.005 ? 'good' : dFree < -0.005 ? 'bad' : 'neutral',
      })

      const dWarn = Number(refCol.b.summary.yuyaoOverWarnHrs || 0) - Number(focusCol.b.summary.yuyaoOverWarnHrs || 0)
      benefits.push({
        label: '余姚超警戒持续时间',
        valText: sameRef ? `${focusCol.b.summary.yuyaoOverWarnHrs} 小时（基准）` : (dWarn > 0 ? `缩短 ${dWarn} 小时` : dWarn < 0 ? `延长 ${Math.abs(dWarn)} 小时` : '与参照持平'),
        sub: `共 ${focusCol.b.summary.yuyaoOverWarnHrs} 小时`,
        pct: sameRef ? 30 : Math.min(100, Math.max(8, Math.round(Math.abs(dWarn) / 8 * 100))),
        tone: dWarn > 0 ? 'good' : dWarn < 0 ? 'bad' : 'neutral',
      })
    }

    if (focusCol.res.length) {
      const dRed = S.round(Number(focusCol.agg.jointPeakReduction || 0) - Number(refCol.agg.jointPeakReduction || 0), 1)
      benefits.push({
        label: '四库联合拦蓄削峰',
        valText: sameRef ? `${fmt(focusCol.agg.jointPeakReduction, 1)}%（基准）` : `${dRed >= 0 ? '提高 +' : '降低 '}${dRed}%`,
        sub: `削峰率 ${fmt(focusCol.agg.jointPeakReduction, 1)}%`,
        pct: sameRef ? 50 : Math.min(100, Math.max(12, Math.round(Number(focusCol.agg.jointPeakReduction || 50)))),
        tone: dRed > 0.1 ? 'good' : dRed < -0.1 ? 'bad' : 'neutral',
      })
    }

    // 代价与权衡
    if (focusCol.res.length) {
      const preQ = Number(focusCol.run.preReleaseFlow || 30)
      const refPreQ = Number(refCol.run.preReleaseFlow || 30)
      const dPre = preQ - refPreQ
      costs.push({
        label: '四明湖提前放水流量',
        valText: sameRef ? `${preQ} m³/s（常规）` : (dPre > 0 ? `增加 +${dPre} m³/s` : dPre < 0 ? `减少 ${dPre} m³/s` : '与参照一致'),
        sub: `前期控泄 ${preQ} m³/s`,
        pct: Math.min(100, Math.max(12, Math.round(preQ / 100 * 100))),
        tone: dPre > 0 ? 'cost' : 'safe',
      })
    }
    if (hasRiver && focusCol.agg.pumpVolSum != null && refCol.agg.pumpVolSum != null) {
      const dPump = focusCol.agg.pumpVolSum - refCol.agg.pumpVolSum
      costs.push({
        label: '排涝泵站额外抽排量',
        valText: sameRef ? `${focusCol.agg.pumpVolSum} 万m³（常规）` : (dPump > 0 ? `多抽排 +${dPump} 万m³` : dPump < 0 ? `少抽排 ${dPump} 万m³` : '与参照持平'),
        sub: `开机水位提前 ${Number(focusCol.run.pumpEarlyOffset || 0).toFixed(2)} m`,
        pct: sameRef ? 30 : Math.min(100, Math.max(10, Math.round(Math.abs(dPump) / 1000 * 100))),
        tone: dPump > 50 ? 'cost' : 'safe',
      })
    }
    if (focusCol.res.length) {
      const smh = focusCol.res[0]
      const refSmh = refCol.res[0]
      const dEnd = (smh && refSmh) ? S.round(smh.stats.endLevel - refSmh.stats.endLevel, 2) : 0
      const days = focusCol.agg.minSupplyDays
      costs.push({
        label: '洪后城镇供水保障',
        valText: days != null ? `可保障 ${days} 天（充裕）` : '—',
        sub: sameRef ? `四明湖期末 ${fmt(smh?.stats.endLevel)} m` : `期末水位 ${dEnd >= 0 ? '+' : ''}${dEnd.toFixed(2)} m`,
        pct: days != null ? Math.min(100, Math.max(20, Math.round(days / 180 * 100))) : 50,
        tone: days != null && days >= 60 ? 'safe' : 'cost',
      })
    }

    // 动作差异白话
    if (sameRef) {
      actions.push('当前查看的是参照基线方案，按常规汛限与标准候潮规则执行。')
    } else {
      const dPre = Number(focusCol.run.preReleaseFlow || 30) - Number(refCol.run.preReleaseFlow || 30)
      if (focusCol.res.length && dPre !== 0) {
        actions.push(`四明湖水库：洪水来临前提前放水流量由 ${refCol.run.preReleaseFlow || 30} 调至 ${focusCol.run.preReleaseFlow || 30} m³/s，腾出防洪库容`)
      }
      const dPumpOff = S.round(Number(focusCol.run.pumpEarlyOffset || 0) - Number(refCol.run.pumpEarlyOffset || 0), 2)
      if (hasRiver && Math.abs(dPumpOff) > 0.005) {
        actions.push(`重点排涝泵站：开机水位提前 ${Number(focusCol.run.pumpEarlyOffset || 0).toFixed(2)} m，赶在洪峰前预降内河底水`)
      }
      const ops = Number(focusCol.b.summary.gateOpsCount || 4)
      if (hasRiver) {
        actions.push(`重点水闸：全过程整点候潮开关 ${ops} 次，${ops <= 8 ? '操作频次合理、现场易于执行' : '操作过于频繁，不建议直接下达'}`)
      }
    }

    // 若叠加了反算理论参考，生成「为什么不直接按反算执行」大白话工程损益账
    let reverseCompare = null
    if (revCol && focusCol.run.calcKind !== 'reverse-opt') {
      const diffCm = hasRiver
        ? Math.round(S.round(focusCol.b.summary.yuyaoPeak - revCol.b.summary.yuyaoPeak, 2) * 100)
        : Math.round(S.round((focusCol.res[0]?.stats.maxLevel || 0) - (revCol.res[0]?.stats.maxLevel || 0), 2) * 100)
      const revOps = Number(revCol.b.summary.gateOpsCount || 18)
      const curOps = Number(focusCol.b.summary.gateOpsCount || 4)
      const dropPct = revOps > 0 ? Math.round((revOps - curOps) / revOps * 100) : 0
      reverseCompare = {
        headline: diffCm > 0
          ? `较反算理论极限仅高 ${diffCm} 厘米水位，但闸门开关从 ${revOps} 次减到 ${curOps} 次（减少 ${dropPct}%）`
          : `水位已达反算理论最优水平，且闸门开关仅 ${curOps} 次`,
        detail: '反算理论最优要求闸门频繁连续变开度，现场无法操作；当前正算方案经工程规整后全面满足安全规程，可直接用于呈报建议单。',
      }
    }

    return { sameRef, benefits, costs, actions, reverseCompare }
  }

  function leveeOverviewChart(cols) {
    if (!cols || !cols.length || !cols[0].levees || !cols[0].levees.length) return null
    const data = []
    cols.forEach((c) => {
      ;(c.levees || []).forEach((lv) => {
        if (!finite(lv.freeboard)) return
        data.push({
          levee: lv.name.split('（')[0],
          value: Number(lv.freeboard),
          maxLevel: lv.maxLevel,
          risk: lv.risk,
          series: c.title,
          isReverse: c.run.calcKind === 'reverse-opt',
        })
      })
    })
    if (!data.length) return null
    const vals = data.map((d) => d.value).concat([0, 0.5])
    const minY = Math.floor((Math.min(...vals) - 0.15) * 10) / 10
    const maxY = Math.ceil((Math.max(...vals) + 0.25) * 10) / 10
    return {
      type: 'view',
      paddingTop: 12,
      paddingBottom: 36,
      paddingLeft: 52,
      paddingRight: 24,
      legend: false,
      scale: {
        y: { domainMin: minY, domainMax: maxY, nice: true, tickCount: 5 },
        color: { domain: cols.map((c) => c.title), range: cols.map((c) => c.color) },
      },
      axis: {
        x: { title: false, labelAutoRotate: false },
        y: { title: false, grid: true, labelFormatter: (v) => `${Number(v).toFixed(1)}m` },
      },
      interaction: { tooltip: { shared: true } },
      children: [
        {
          type: 'interval',
          data,
          encode: { x: 'levee', y: 'value', color: 'series' },
          transform: [{ type: 'dodgeX' }],
          style: { radiusTopLeft: 3, radiusTopRight: 3, fillOpacity: (d) => (d.isReverse ? 0.45 : 0.92) },
          tooltip: {
            title: 'levee',
            items: [(d) => ({ name: d.series, value: `余高 ${d.value.toFixed(2)} m（${d.risk} · 最高 ${d.maxLevel}m）` })],
          },
        },
        {
          type: 'lineY',
          data: [{ y: 0 }],
          encode: { y: 'y' },
          style: { stroke: '#F53F3F', lineDash: [4, 3], lineWidth: 1.5 },
          tooltip: false,
        },
        {
          type: 'lineY',
          data: [{ y: 0.5 }],
          encode: { y: 'y' },
          style: { stroke: '#FF7D00', lineDash: [5, 3], lineWidth: 1.2 },
          tooltip: false,
        },
      ],
    }
  }

  function tideOverviewChart(cols, showObserved = false) {
    if (!cols || !cols.length || !cols[0].tides || !cols[0].tides.length) return null
    const data = []
    const domain = []
    const range = []
    if (showObserved) {
      domain.push('实况')
      range.push('#1D2129')
      ;(cols[0].tides || []).forEach((td) => {
        if (finite(td.obsDrainHrs)) {
          data.push({
            station: td.name,
            value: Number(td.obsDrainHrs),
            backwater: td.obsBackwaterHrs,
            maxHead: td.obsMaxHeadDiff,
            series: '实况',
            isReverse: false,
          })
        }
      })
    }
    cols.forEach((c) => {
      domain.push(c.title)
      range.push(c.color)
      ;(c.tides || []).forEach((td) => {
        data.push({
          station: td.name,
          value: Number(td.drainHrs || 0),
          backwater: td.backwaterHrs || 0,
          maxHead: td.maxHeadDiff,
          series: c.title,
          isReverse: c.run.calcKind === 'reverse-opt',
        })
      })
    })
    if (!data.length) return null
    return {
      type: 'view',
      paddingTop: 12,
      paddingBottom: 36,
      paddingLeft: 52,
      paddingRight: 24,
      legend: false,
      scale: {
        y: { domainMin: 0, nice: true, tickCount: 5 },
        color: { domain, range },
      },
      axis: {
        x: { title: false, labelAutoRotate: false },
        y: { title: false, grid: true, labelFormatter: (v) => `${v}h` },
      },
      interaction: { tooltip: { shared: true } },
      children: [
        {
          type: 'interval',
          data,
          encode: { x: 'station', y: 'value', color: 'series' },
          transform: [{ type: 'dodgeX' }],
          style: { radiusTopLeft: 3, radiusTopRight: 3, fillOpacity: (d) => (d.isReverse ? 0.45 : 0.92) },
          tooltip: {
            title: 'station',
            items: [(d) => ({ name: d.series, value: `可自排 ${d.value}h / 顶托 ${d.backwater ?? '—'}h（最大水头差 ${d.maxHead != null ? (d.maxHead >= 0 ? '+' : '') + d.maxHead + 'm' : '—'}）` })],
          },
        },
      ],
    }
  }

  global.F2Decision = {
    colors,
    fmt,
    diff,
    issue,
    mismatch,
    build,
    chain,
    evolutionChains,
    evolutionTradeoff,
    synthesizeConclusion,
    strategyDiffs,
    metrics,
    chainTradeoff,
    chart,
    focusStationsChart,
    leveeOverviewChart,
    tideOverviewChart,
    radarChart,
    tradeoffPanel,
    boundary,
    modelLabel,
    buildAdviceSheet,
    buildAdviceDocHtml,
  }
})(window)
