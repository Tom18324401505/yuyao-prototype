;(function () {
  // 原型中的模型建议响应，基于现有合成过程及本批依据生成；未接真实优化模型或执行服务。
  const enabled = new Set(['DEMO-RSV-PRE', 'DEMO-RSV-FLOOD', 'DEMO-RSV-POST', 'DEMO-RSV-WX'])
  const number = value => value !== null && value !== undefined && value !== '' && Number.isFinite(Number(value))
  const format = value => Number(value).toFixed(2)
  function recommend(part, member, result, dispatch) {
    const basis = part.checkBasis && part.checkBasis[member.key]
    if (!basis || !basis.plan || !basis.regulation || !basis.engineering || !basis.downstream) return null
    // 展示过程可能延伸至 72h；建议仅覆盖本批依据的原计算时段，延伸点不参与判定。
    const points = (result.points || []).filter(row => row.time >= part.start && row.time <= part.end)
    if (points.length < 2 || points.some(row => !['level', 'inflow', 'outflow'].every(key => number(row[key])))) return null
    const check = ReservoirDispatchCheck.compare(part, member.key, points)
    if (check.pending) return null
    if (check.rows.some(row => row.name === '库水位上限' && row.status === '超限')) return null
    const end = points.at(-1), maxLevel = Math.max(...points.map(row => row.level))
    const maxOut = Math.max(...points.map(row => row.outflow)), minOut = Math.min(...points.map(row => row.outflow))
    let action = part.key === 'pre' ? '预泄腾库' : part.key === 'post' ? '退水' : '拦洪蓄水'
    if (part.key === 'post' && number(basis.plan.target) && end.level < basis.plan.target - (basis.plan.tolerance || 0)) action = '回蓄'
    const downstreamFailed = check.rows.some(row => row.name === '下游允许下泄' && row.status === '超限')
    if (downstreamFailed) action = '限泄'
    const ceiling = Math.min(basis.downstream.before, basis.downstream.after)
    const target = action === '预泄腾库'
      ? '预泄目标水位 ' + format(basis.plan.target) + ' m；最小下泄 ' + format(basis.regulation.min) + ' m³/s；下降速率不超过 ' + Number(basis.regulation.fall).toFixed(3) + ' m/h'
      : action === '回蓄' || action === '退水'
      ? '以期末水位 ' + format(basis.plan.target) + ' m 为目标；保留规程最小下泄 ' + format(basis.regulation.min) + ' m³/s'
      : '控制水位不超过 ' + format(basis.plan.high) + ' m；下泄同时服从分时下游承泄约束（全段较严值 ' + format(ceiling) + ' m³/s）'
    const condition = action === '预泄腾库' ? '进入来洪前预泄窗口，且下游具备承泄条件时启动'
      : action === '回蓄' ? '预报期末水位低于目标区间、来水回落且防洪条件允许时，提前调整下泄，避免继续消落'
      : action === '退水' ? '洪峰已过、库水位仍高于本期目标，且下游允许加泄时启动'
      : action === '限泄' ? '原出库过程超过下游允许下泄，复核承泄条件后调整'
      : '进入来洪窗口，在库水位和下游流量约束内拦蓄洪量'
    return {
      action, start: part.start, end: part.end, target, condition,
      stop: action === '预泄腾库' ? '达到预泄目标或进入来洪期后，转入来洪调度；下游约束收紧时重新研判'
        : '达到本期目标、进入下一阶段，或任一水位及下游约束触发时重新研判',
      basis: '本批最高水位 ' + format(maxLevel) + ' m，期末水位 ' + format(end.level) + ' m；现有出库 '
        + format(minOut) + '–' + format(maxOut) + ' m³/s；校核通过 ' + check.passed + ' 项、超限 ' + check.exceeded + ' 项。',
      review: check.exceeded ? '原过程存在超限，调整后需重新计算与校核' : '建议经人工复核后采用',
      source: 'model', modelVersion: 'dispatch-advisor-v1', resultRef: dispatch.id + '/' + member.key + '/' + part.key,
      basisRefs: [basis.plan.ref, basis.regulation.ref, basis.engineering.ref, basis.downstream.ref],
      provenance: 'prototype-fixture',
    }
  }
  function generate(task, dispatch) {
    if (!task || !dispatch || !enabled.has(task.key) || dispatch.status !== 'success') return {}
    const output = {}
    ;(dispatch.segments || [dispatch]).forEach(part => {
      ;(part.reservoirs || []).forEach(member => {
        const result = (part.reservoirResults || []).find(row => row.name === member.name)
        const advice = result && recommend(part, member, result, dispatch)
        if (advice) { output[member.name] = output[member.name] || {}; output[member.name][dispatch.segments ? part.key : 'whole'] = advice }
      })
    })
    return output
  }
  window.ReservoirAdviceData = { generate }
})()
