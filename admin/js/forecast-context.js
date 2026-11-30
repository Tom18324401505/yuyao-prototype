;(function () {
  // 浏览器原型：汇总水库与平原预报任务/调度，供任务列表、成果、工作台共用；不代替模型或审核服务。
  // 参数确认在发起页提交时完成，原「调度参数确认」页及其草稿/提交存储已取消。
  const clone = value => JSON.parse(JSON.stringify(value))
  const empty = value => value === null || value === undefined || value === ''
  // 发起页提交即完成参数确认，调度不经过「待确认参数」状态；计算结束未返回成果按失败处理，不设「已完成」
  const statusMap = {
    prepared: { label: '已提交', color: 'orange' },
    running: { label: '计算中', color: 'arcoblue' },
    success: { label: '计算成功', color: 'green' },
    failed: { label: '失败', color: 'red' },
  }
  // 任务状态不单独存储，按下属调度汇总：「已完成」只统计计算成功的调度，失败调度数单独追加
  function taskProgress(task) {
    const list = (task.dispatches || task.batches || []).map(item => item.status || item.calcStatus)
    const total = list.length
    if (!total) return { key: 'draft', label: '草稿', color: 'gray' }
    const done = list.filter(status => status === 'success').length
    const failed = list.filter(status => status === 'failed').length
    return {
      key: failed ? 'failed' : done === total ? 'done' : 'running',
      label: '已完成 ' + done + '/' + total + (failed ? ' · 失败 ' + failed : ''),
      color: failed ? 'red' : done === total ? 'green' : 'arcoblue',
    }
  }
  function waterTasks() {
    const tasks = clone(ReservoirForecastData.seed)
    if (window.ReservoirTaskStore) ReservoirTaskStore.read().forEach(task => { tasks[task.key] = task })
    return tasks
  }
  function allTasks() {
    const water = Object.values(waterTasks()).map(task => ({ ...task, kind: 'water' }))
    const plain = PlainForecastData.read().concat(clone(PlainForecastData.seedTasks).filter(seed=>!PlainForecastData.read().some(task=>task.key===seed.key))).map(task => ({
      ...task, kind: 'plain', no: task.no || task.key, dispatches: task.batches.map(batch => ({ ...batch, status: batch.calcStatus, resultVersion: batch.resultVersion || '未提供', inputs: {}, reservoirs: [] })),
    }))
    return water.concat(plain)
  }
  function resolve(tasks, taskKey, dispatchId) {
    if (!taskKey) return { task: null, dispatch: null, error: dispatchId ? '缺少任务标识，请重新选择任务和调度' : '' }
    const task = tasks.find(item => item.key === taskKey)
    if (!task) return { task: null, dispatch: null, error: '未找到指定任务，请重新选择' }
    const dispatch = task.dispatches.find(item => item.id === dispatchId)
    if (dispatchId && !dispatch) return { task, dispatch: null, error: '指定调度不属于该任务，请重新选择' }
    return { task, dispatch: dispatch || null, error: '' }
  }
  function url(file, task, dispatch) {
    const target = new URL(file, location.href)
    if (task) target.searchParams.set('task', task)
    if (dispatch) target.searchParams.set('dispatch', dispatch)
    if (new URLSearchParams(location.search).get('galleryPreview') === '1') target.searchParams.set('galleryPreview', '1')
    return target.href
  }
  function formatTime(value) {
    if (!value || !String(value).includes('T')) return value || '—'
    const date = new Date(value)
    if (!Number.isFinite(date.getTime())) return '—'
    const pad = number => String(number).padStart(2, '0')
    return date.getFullYear() + '-' + pad(date.getMonth() + 1) + '-' + pad(date.getDate()) + ' ' + pad(date.getHours()) + ':' + pad(date.getMinutes()) + ':' + pad(date.getSeconds())
  }
  function series(task, dispatch, segment) {
    const data = segment || dispatch
    if (dispatch.status !== 'success') return { points: [], reason: statusMap[dispatch.status].label + '，暂无成果过程' }
    if (!data.points || !data.points.length) return { points: [], reason: '该调度未提供过程资料' }
    const range = data.range || task.timeRange
    const matches = range.match(/\d{4}-\d{2}-\d{2} \d{2}:\d{2}/g) || []
    const start = matches[0] && Date.parse(matches[0].replace(' ', 'T'))
    const end = matches[1] && Date.parse(matches[1].replace(' ', 'T'))
    const year = (matches[0] || '').slice(0, 4)
    const points = data.points.map(point => ({ ...point, time: point.time || (/^\d{4}-/.test(point.t) ? point.t : year + '-' + point.t) }))
    const invalid = points.some((point, i) => {
      const time = Date.parse(point.time.replace(' ', 'T'))
      return !Number.isFinite(time) || time < start || time > end || (i && time <= Date.parse(points[i - 1].time.replace(' ', 'T')))
    })
    if (!Number.isFinite(start) || !Number.isFinite(end) || invalid) return { points: [], reason: '过程时间与本调度时段不一致，待核对原始成果' }
    const reservoirs = data.reservoirs || []
    if (reservoirs.length !== 1) return { points: [], reason: '原过程未提供逐库归属，待补齐工程标识' }
    return { points, reason: '', engineering: reservoirs[0].name }
  }
  window.ForecastContext = { clone, empty, statusMap, taskProgress, waterTasks, allTasks, resolve, url, formatTime, series }
})()
