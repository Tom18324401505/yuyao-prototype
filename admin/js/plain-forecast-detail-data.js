;(function () {
  const F = window.ForecastContext
  const list = value => Array.isArray(value) ? value.filter(row => row && typeof row === 'object') : []
  const text = value => typeof value === 'string' && value.trim() ? value : ''
  const numeric = value => (typeof value === 'number' || text(value)) && Number.isFinite(Number(value)) ? Number(value) : null
  const stamp = value => {
    const match = /^(\d{4}-\d{2}-\d{2})[ T](\d{2}:\d{2})(?::(\d{2}))?$/.exec(String(value || ''))
    if (!match) return NaN
    const iso = match[1] + 'T' + match[2] + ':' + (match[3] || '00')
    const at = Date.parse(iso + 'Z')
    return Number.isFinite(at) && new Date(at).toISOString().slice(0, 19) === iso ? at : NaN
  }
  const columns = entries => entries.map(([title, dataIndex, width = 145]) => ({ title, dataIndex, width }))
  const display = value => value === true ? '开启' : value === false ? '关闭' : value === 0 || !F.empty(value) ? String(value) : '—'
  function range(snapshot) {
    return snapshot && snapshot.identity ? PlainForecastData.range({ ...snapshot, plain: snapshot.plain || {} }) : null
  }
  function peak(points, metric) {
    return points.reduce((best, point) => {
      const value = numeric(point[metric])
      return value !== null && (!best || value > best.value) ? { value, time: point.time } : best
    }, null)
  }

  function readSection(section, period) {
    if (!text(section.id) || !text(section.name) || !Array.isArray(section.points) || !section.points.length) return null
    const start = stamp(period.start), end = stamp(period.end)
    if (section.points.some((point, index) => {
      const at = stamp(point && point.time)
      return !Number.isFinite(at) || at < start || at > end || (index > 0 && at <= stamp(section.points[index - 1].time))
    })) return null
    const level = peak(section.points, 'level'), flow = peak(section.points, 'flow')
    if (!level && !flow) return null
    const peaks = { level, flow }
    const thresholds = list(section.thresholds).filter(item =>
      (item.metric === 'level' || item.metric === 'flow') && text(item.label) && text(item.source) && numeric(item.value) !== null
    ).map(item => {
      const top = peaks[item.metric], threshold = numeric(item.value)
      return { section: section.name, label: item.label, threshold: threshold + (item.metric === 'level' ? ' m' : ' m³/s'), source: item.source,
        comparison: !top ? '缺少对应峰值' : top.value > threshold ? '超过' : top.value === threshold ? '达到' : '未达到' }
    })
    return {
      id: section.id, name: section.name, level: display(level?.value), levelTime: display(level?.time),
      flow: display(flow?.value), flowTime: display(flow?.time), thresholds,
    }
  }

  // 只接受模型回写到当前平原调度的断面成果；不能使用出库入参、别的调度或同名水库曲线。
  function plainStatistics(task, dispatch, period) {
    const empty = reason => ({ reason, sections: [], thresholds: [], omitted: 0 })
    if (dispatch.status === 'prepared') return empty('待计算：计算入参已保存')
    if (dispatch.status === 'running') return empty('计算中，暂无平原成果')
    if (dispatch.status === 'failed') return empty('计算失败：' + (text(dispatch.failReason) || '模型未提供详细原因'))
    const result = dispatch.plainResult
    if (dispatch.status !== 'success' || !result || result.taskKey !== task.key || result.dispatchId !== dispatch.id || !period) {
      return empty('本调度缺少有效的平原成果资料')
    }
    const records = list(result.sections)
    const counts = new Map()
    records.forEach(section => counts.set(section.id, (counts.get(section.id) || 0) + 1))
    const sections = records.filter(section => counts.get(section.id) === 1).map(section => readSection(section, period)).filter(Boolean)
    return sections.length ? {
      reason: '', sections, thresholds: sections.flatMap(section => section.thresholds), omitted: result.sections.length - sections.length,
    } : empty('本调度缺少有效的平原成果资料')
  }

  function exactWaterSource(snapshot, waterTasks) {
    const source = snapshot?.source
    if (source?.independent === true) return { reason: '独立工况未关联水库预报' }
    if (!source || !['task', 'batch', 'resultVersion', 'scenario'].every(key => text(source[key]))) return { reason: '本调度未留存完整的上游来源标识' }
    const missing = { reason: '找不到所选水库调度的成果版本与情景' }
    const entry = PlainForecastData.findSource(source)
    if (!entry || (source.adoptionRef && source.adoptionRef !== entry.adoptionRef)) return missing
    const task = waterTasks[entry.task]
    const dispatch = task?.dispatches.find(item => item.id === entry.batch)
    const provenance = dispatch?.sourceAdoption
    if (dispatch?.status !== 'success' || !provenance || ['task', 'batch', 'resultVersion', 'scenario', 'resultRef'].some(key => provenance[key] !== entry[key])) return missing
    if (snapshot.sourceAdoption?.resultRef && snapshot.sourceAdoption.resultRef !== entry.resultRef) return missing
    return { task, dispatch, entry, reason: '' }
  }

  function waterMembers({ task, dispatch, entry }) {
    if (!dispatch) return []
    const start = stamp(entry.start), end = stamp(entry.end)
    const parts = dispatch.segments || [dispatch]
    return list(entry.memberRecords).map(member => {
      const byTime = new Map()
      parts.forEach(part => {
        const record = list(part.reservoirResults).find(result => result.name === member.name)
        const single = part.reservoirs?.length === 1 && part.reservoirs[0].name === member.name
        if (!record && !single) return
        const checked = F.series(task, dispatch, { ...(record || part), range: record?.range || part.range || task.timeRange, reservoirs: [member] })
        checked.points.forEach(point => {
          const at = stamp(point.time)
          if (at >= start && at <= end) byTime.set(at, point)
        })
      })
      const points = [...byTime.entries()].sort(([a], [b]) => a - b).map(([, point]) => point)
      return { name: member.name, points }
    })
  }

  function waterStatistics(members, entry) {
    return members.filter(member => member.points.some(point => ['level', 'inflow', 'outflow'].some(metric => numeric(point[metric]) !== null))).map(member => {
      const stats = ReservoirAnalysis.analyseMember({ name: member.name, points: member.points, start: stamp(entry.start), end: stamp(entry.end) })
      return {
        name: member.name, level: display(stats.maxLevel?.value), levelTime: display(stats.maxLevel?.time),
        inflow: display(stats.inflowPeak?.value), inflowTime: display(stats.inflowPeak?.time),
        outflow: display(stats.outflowPeak?.value), outflowTime: display(stats.outflowPeak?.time),
      }
    })
  }

  function compareProcess(adopted, original, value = 'value') {
    const rows = new Map()
    const put = (point, field) => {
      const time = stamp(point.time)
      if (!Number.isFinite(time)) return
      rows.set(time, { ...rows.get(time), time: point.time, [field]: numeric(point[value]) })
    }
    list(original).forEach(point => put(point, 'original'))
    list(adopted).forEach(point => put(point, 'adopted'))
    return [...rows.entries()].sort(([a], [b]) => a - b).map(([, row]) => ({ ...row, original: display(row.original), adopted: display(row.adopted) }))
  }

  window.PlainForecastDetailData = { list, numeric, text, display, columns, range, plainStatistics, exactWaterSource, waterMembers, waterStatistics, compareProcess }
})()
