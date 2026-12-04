;(function () {
  // 模型平台建议计算：覆盖全部计算成功的水库任务及各阶段，确保每个有效阶段均由模型给出建议动作，
  // 同时预填控制目标、启动条件、退出条件与研判依据供「人工研判」弹窗审阅与编辑。
  const number = (value) => value !== null && value !== undefined && value !== '' && Number.isFinite(Number(value))
  const format = (value) => Number(value).toFixed(2)
  const timeMs = (value) => Date.parse(String(value || '').replace(' ', 'T'))

  function resolveStageKey(dispatch, part, task) {
    if (dispatch.segments) return part.key
    return 'whole'
  }

  function resolvePhase(part, task) {
    const key = String(part && part.key || '')
    const label = String((part && part.label) || (task && task.stage) || '')
    if (key === 'pre' || /预泄|洪水前期/.test(label)) return 'pre'
    if (key === 'post' || /退水|洪水后期/.test(label)) return 'post'
    return 'flood'
  }

  function resolvePoints(part, member) {
    const own = (part.reservoirResults || []).find((row) => row.name === member.name)
    let raw = own && Array.isArray(own.points) && own.points.length
      ? own.points
      : ((part.reservoirs || []).length === 1 && part.reservoirs[0].name === member.name && Array.isArray(part.points) ? part.points : [])
    if (!raw.length) return []
    const bounds = String(part.range || '').match(/\d{4}-\d{2}-\d{2} \d{2}:\d{2}/g) || []
    const start = part.start || bounds[0] || ''
    const end = part.end || bounds[1] || ''
    const year = (start || '').slice(0, 4) || '2026'
    const normalized = raw.map((row) => ({
      ...row,
      time: row.time || (/^\d{4}-/.test(String(row.t || '')) ? row.t : year + '-' + row.t),
    }))
    if (part.start && part.end) {
      const sMs = timeMs(part.start)
      const eMs = timeMs(part.end)
      const scoped = normalized.filter((row) => {
        const at = timeMs(row.time)
        return Number.isFinite(at) && at >= sMs && at <= eMs
      })
      if (scoped.length >= 2) return scoped
    }
    return normalized
  }

  function recommend(part, member, points, task, dispatch) {
    if (!Array.isArray(points) || points.length < 2) return null
    const validPoints = points.filter((row) => ['level', 'inflow', 'outflow'].every((key) => number(row[key])))
    if (validPoints.length < 2) return null

    const phase = resolvePhase(part, task)
    const start = validPoints[0].time
    const end = validPoints[validPoints.length - 1].time
    const first = validPoints[0]
    const last = validPoints[validPoints.length - 1]
    const levels = validPoints.map((row) => Number(row.level))
    const inflows = validPoints.map((row) => Number(row.inflow))
    const outflows = validPoints.map((row) => Number(row.outflow))
    const maxLevel = Math.max(...levels)
    const maxIn = Math.max(...inflows)
    const maxOut = Math.max(...outflows)
    const minOut = Math.min(...outflows)

    const basis = part.checkBasis && part.checkBasis[member.key]
    const check = basis && window.ReservoirDispatchCheck
      ? ReservoirDispatchCheck.compare(part, member.key, validPoints)
      : null
    const archive = window.EngineeringArchive
      ? EngineeringArchive.load().find((item) => item.type === 'reservoir' && item.name === member.name)
      : null

    const downstreamFailed = check
      ? check.rows.some((row) => row.name === '下游允许下泄' && row.status === '超限')
      : (archive && number(archive.downstreamSafeDischarge) && maxOut > Number(archive.downstreamSafeDischarge) + 1e-9)

    const levelUpperFailed = check
      ? check.rows.some((row) => row.name === '库水位上限' && row.status === '超限')
      : (archive && number(archive.floodControlHighLevel) && maxLevel > Number(archive.floodControlHighLevel) + 1e-9)

    let action = phase === 'pre' ? '预泄腾库' : phase === 'post' ? '退水' : '拦洪蓄水'
    if (phase === 'post') {
      const targetLevel = basis && basis.plan && number(basis.plan.target)
        ? Number(basis.plan.target)
        : (archive && number(archive.floodLimitLevel) ? Number(archive.floodLimitLevel) : null)
      const tolerance = basis && basis.plan && number(basis.plan.tolerance) ? Number(basis.plan.tolerance) : 0.1
      if (targetLevel !== null && Number(last.level) < targetLevel - tolerance) action = '回蓄'
    }
    if (phase === 'flood') {
      if (downstreamFailed && !levelUpperFailed) action = '限泄'
      else if (maxOut >= maxIn && (!archive || !number(archive.floodLimitLevel) || maxLevel <= Number(archive.floodLimitLevel))) action = '维持现状'
      else action = '拦洪蓄水'
    } else if (downstreamFailed) {
      action = '限泄'
    }

    const highRef = basis && basis.plan && number(basis.plan.high)
      ? Number(basis.plan.high)
      : (archive && number(archive.floodControlHighLevel) ? Number(archive.floodControlHighLevel) : (archive && number(archive.floodLimitLevel) ? Number(archive.floodLimitLevel) : null))
    const targetRef = basis && basis.plan && number(basis.plan.target)
      ? Number(basis.plan.target)
      : (archive && number(archive.floodLimitLevel) ? Number(archive.floodLimitLevel) : null)
    const minOutRef = basis && basis.regulation && number(basis.regulation.min) ? Number(basis.regulation.min) : null
    const fallRef = basis && basis.regulation && number(basis.regulation.fall)
      ? Number(basis.regulation.fall)
      : (archive && number(archive.levelChangeRateLimit) ? Number(archive.levelChangeRateLimit) : null)
    const ceiling = basis && basis.downstream && number(basis.downstream.before) && number(basis.downstream.after)
      ? Math.min(Number(basis.downstream.before), Number(basis.downstream.after))
      : (archive && number(archive.downstreamSafeDischarge) ? Number(archive.downstreamSafeDischarge) : null)

    const target = action === '预泄腾库'
      ? [
          targetRef !== null ? '预泄目标水位 ' + format(targetRef) + ' m' : '提前腾出防洪库容',
          minOutRef !== null ? '最小下泄 ' + format(minOutRef) + ' m³/s' : '',
          fallRef !== null ? '下降速率不超过 ' + fallRef.toFixed(3) + ' m/h' : '',
        ].filter(Boolean).join('；')
      : action === '回蓄' || action === '退水'
      ? [
          targetRef !== null ? '以期末水位 ' + format(targetRef) + ' m 为控制目标' : '逐步回落至汛期控制水位',
          minOutRef !== null ? '保留最小下泄 ' + format(minOutRef) + ' m³/s' : '',
          ceiling !== null ? '下泄不超过 ' + format(ceiling) + ' m³/s' : '',
        ].filter(Boolean).join('；')
      : action === '限泄'
      ? [
          ceiling !== null ? '出库流量控制在 ' + format(ceiling) + ' m³/s 以内' : '按河道承泄能力控制下泄',
          highRef !== null ? '同步校核库水位不超过 ' + format(highRef) + ' m' : '',
        ].filter(Boolean).join('；')
      : [
          highRef !== null ? '控制最高库水位不超过 ' + format(highRef) + ' m' : '合理利用防洪库容拦蓄洪峰',
          ceiling !== null ? '下泄兼顾下游承泄约束（' + format(ceiling) + ' m³/s）' : '',
        ].filter(Boolean).join('；')

    const condition = action === '预泄腾库'
      ? '进入来洪前预泄窗口，且下游河道具备承泄条件时启动'
      : action === '回蓄'
      ? '预报期末水位低于目标区间、来水回落且防洪安全满足时启动'
      : action === '退水'
      ? '洪峰已过、库水位仍高于本期目标，且下游允许泄流时启动'
      : action === '限泄'
      ? '预报出库流量超出下游允许下泄限值，需结合上游来水与库容余量压减下泄'
      : action === '维持现状'
      ? '来水与库水位运行平稳，维持当前调度控制方式并持续跟踪'
      : '进入来洪窗口，在防洪安全与下游承泄约束内拦蓄洪量、削减洪峰'

    const stop = action === '预泄腾库'
      ? '达到预泄目标水位或进入来洪期后转入来洪调度；下游约束收紧时重新研判'
      : '达到本期目标水位、进入下一阶段，或水位与下游安全约束触发时重新研判'

    const basisParts = [
      '起末水位 ' + format(first.level) + '→' + format(last.level) + ' m，最高水位 ' + format(maxLevel) + ' m',
      '入库洪峰 ' + format(maxIn) + ' m³/s，出库 ' + format(minOut) + '–' + format(maxOut) + ' m³/s',
    ]
    if (check) {
      basisParts.push('控运-规程校核通过 ' + check.passed + ' 项' + (check.exceeded ? '、超限 ' + check.exceeded + ' 项' : '') + (check.pending ? '、待核对 ' + check.pending + ' 项' : ''))
    } else if (archive && number(archive.floodLimitLevel)) {
      const over = maxLevel - Number(archive.floodLimitLevel)
      basisParts.push(over > 1e-9 ? '最高水位超汛限 +' + over.toFixed(2) + ' m' : '最高水位未超汛限')
    }

    return {
      action,
      start,
      end,
      target,
      condition,
      stop,
      basis: basisParts.join('；') + '。',
      source: 'model',
      modelVersion: 'dispatch-advisor-v1',
      resultRef: dispatch.id + '/' + (member.key || member.name) + '/' + (part.key || 'whole'),
    }
  }

  function generate(task, dispatch) {
    if (!task || !dispatch || dispatch.status !== 'success') return {}
    const output = {}
    ;(dispatch.segments || [dispatch]).forEach((part) => {
      const stageKey = resolveStageKey(dispatch, part, task)
      ;(part.reservoirs || []).forEach((member) => {
        const points = resolvePoints(part, member)
        const advice = recommend(part, member, points, task, dispatch)
        if (advice) {
          output[member.name] = output[member.name] || {}
          output[member.name][stageKey] = advice
        }
      })
    })
    return output
  }

  window.ReservoirAdviceData = { generate }
})()
