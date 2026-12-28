/**
 * 现场工作 · 预报数据（平原预报关联台账）
 * 说明：只关联平原预报；自动预报开启后按间隔生成并自动关联，人工平原预报可推送关联；
 *       关联后可人工解除。水位过程为按任务键生成的示意过程，不代表真实预报成果。
 */
;(function (global) {
  const STORAGE_KEY = 'yy.field.forecast-links.v4'
  const AUTO_SETTINGS_KEY = 'yy-flood-auto-settings-v1'
  // 预报时间范围：起报时间往前 72 小时、往后 168 小时
  const PAST_HOURS = 72
  const FUTURE_HOURS = 168
  const STEP_MS = 3600000

  // 重要水位站：余姚、丈亭的警戒/保证水位取自控制断面档案；
  // 渚北、低塘上、临山上暂无水位档案，阈值为示意值，待业务确认后替换。
  // base / rise 为示意过程的起涨水位与涨幅，用于生成演示过程线，不是预报值。
  const STATIONS = [
    { key: 'yuyao', name: '余姚', warn: 2.10, ensure: 2.60, base: 1.62, rise: 0.82, thresholdSource: '控制断面 DM-YJ-04' },
    { key: 'zhangting', name: '丈亭', warn: 2.00, ensure: 2.50, base: 1.55, rise: 0.52, thresholdSource: '控制断面 DM-YJ-07' },
    { key: 'zhubei', name: '渚北', warn: 1.90, ensure: 2.40, base: 1.46, rise: 0.46, thresholdSource: '示意值，待业务确认' },
    { key: 'ditangshang', name: '低塘上', warn: 1.80, ensure: 2.30, base: 1.38, rise: 0.38, thresholdSource: '示意值，待业务确认' },
    { key: 'linshanshang', name: '临山上', warn: 2.00, ensure: 2.50, base: 1.50, rise: 0.58, thresholdSource: '示意值，待业务确认' },
  ]

  const DRIVER = {
    auto: { label: '自动预报', color: 'purple' },
    manual: { label: '人工预报', color: 'arcoblue' },
  }

  const STATE_TEXT = {
    ensure: { label: '超保证', color: 'red' },
    warn: { label: '超警戒', color: 'orange' },
    normal: { label: '正常', color: 'green' },
  }

  const INTERVAL_OPTIONS = [
    { label: '每 1 小时', value: 1 },
    { label: '每 3 小时', value: 3 },
    { label: '每 6 小时', value: 6 },
    { label: '每 12 小时', value: 12 },
  ]

  const clone = (value) => JSON.parse(JSON.stringify(value))

  function pad(value) {
    return String(value).padStart(2, '0')
  }

  /** Date → YYYY-MM-DD HH:mm */
  function stamp(date) {
    return date.getFullYear() + '-' + pad(date.getMonth() + 1) + '-' + pad(date.getDate()) + ' ' + pad(date.getHours()) + ':' + pad(date.getMinutes())
  }

  function parse(text) {
    const time = new Date(String(text || '').replace(/-/g, '/')).getTime()
    return Number.isFinite(time) ? time : NaN
  }

  function addHours(text, hours) {
    return stamp(new Date(parse(text) + hours * 3600000))
  }

  function round2(value) {
    return Math.round(value * 100) / 100
  }

  /** 0 ~ 1 的稳定散列，使同一任务的过程可复现 */
  function hash01(text) {
    let hash = 2166136261
    for (let index = 0; index < text.length; index += 1) {
      hash ^= text.charCodeAt(index)
      hash = Math.imul(hash, 16777619)
    }
    return ((hash >>> 0) % 10000) / 10000
  }

  // 示意过程：单峰涨落线，起报前为实测、起报后为预报；同任务不同站按散列微调峰量与峰现时间
  function series(record, station) {
    const start = parse(record.startTime)
    const end = parse(record.endTime)
    const issue = parse(record.issueTime)
    if (![start, end, issue].every(Number.isFinite) || end <= start) return []
    const seed = hash01(record.key + ':' + station.key)
    const peakAt = issue + (24 + 36 * seed) * 3600000
    const rise = station.rise * (0.75 + 0.5 * hash01(record.key + ':rise'))
    const points = []
    for (let time = start; time <= end; time += STEP_MS) {
      const hours = (time - peakAt) / 3600000
      const tau = hours < 0 ? 30 : 60
      const shape = Math.exp(-(hours * hours) / (2 * tau * tau))
      points.push({
        time: stamp(new Date(time)),
        level: round2(station.base + rise * shape + 0.03 * Math.sin(time / STEP_MS / 9 + seed * 6.28)),
        forecast: time > issue,
      })
    }
    return points
  }

  // 最低/最高预报水位只统计起报后的预报段
  function extremes(record, station) {
    const forecast = series(record, station).filter((point) => point.forecast)
    if (!forecast.length) return { min: null, max: null, minTime: '', maxTime: '', state: 'normal' }
    let min = forecast[0]
    let max = forecast[0]
    forecast.forEach((point) => {
      if (point.level < min.level) min = point
      if (point.level > max.level) max = point
    })
    const state = max.level > station.ensure ? 'ensure' : max.level > station.warn ? 'warn' : 'normal'
    return { min: min.level, max: max.level, minTime: min.time, maxTime: max.time, state }
  }

  function stationOf(key) {
    return STATIONS.find((station) => station.key === key) || null
  }

  /** 按起报时间补齐预报起止时间 */
  function withRange(record) {
    return { ...record, startTime: addHours(record.issueTime, -PAST_HOURS), endTime: addHours(record.issueTime, FUTURE_HOURS) }
  }

  /** 起报时间缩写：11/26 18:17 */
  function formatShortTime(text) {
    const time = parse(text)
    if (!Number.isFinite(time)) return String(text || '')
    const date = new Date(time)
    return (date.getMonth() + 1) + '/' + date.getDate() + ' ' + pad(date.getHours()) + ':' + pad(date.getMinutes())
  }

  /**
   * 预报任务名称自动生成：台风名称/6h/200.0mm/手动（11/26 18:17）
   * 无台风时用场次或「气象预报」占位。
   */
  function buildTaskName(meta) {
    const title = String((meta && meta.eventName) || '气象预报').trim() || '气象预报'
    const hours = Number(meta && meta.durationHours) > 0 ? Math.round(Number(meta.durationHours)) : 72
    const rain = Number.isFinite(Number(meta && meta.rainMm)) ? Number(meta.rainMm).toFixed(1) : '0.0'
    const mode = (meta && meta.driver) === 'auto' ? '自动' : '手动'
    const at = formatShortTime((meta && (meta.at || meta.issueTime)) || stamp(new Date()))
    return title + '/' + hours + 'h/' + rain + 'mm/' + mode + '（' + at + '）'
  }

  function eventNameAt(issueTime) {
    const store = global.FieldTyphoonStore
    if (!store) return '气象预报'
    const time = parse(issueTime)
    if (!Number.isFinite(time)) return '气象预报'
    const hit = store.read().find((typhoon) => {
      const start = parse(typhoon.startTime)
      const end = typhoon.endTime ? parse(typhoon.endTime) : Date.now()
      return Number.isFinite(start) && time >= start && time <= end
    })
    return hit ? hit.name : '气象预报'
  }

  function demoRainMm(seedText) {
    return round2(40 + 160 * hash01(String(seedText || 'rain')))
  }

  function currentUserName() {
    try {
      return (global.AdminAuth && global.AdminAuth.getUserInfo().name) || '当前用户'
    } catch (_) {
      return '当前用户'
    }
  }

  // 原型示意：自动平原预报 + 人工推送关联的平原预报（无审批）；自动关联推送人为「系统」
  const SEED = [
    { key: 'PF-link-auto-01', no: 'PY-20261126-08', eventName: '30号蔷薇', durationHours: 6, rainMm: 86.0, driver: 'auto', pusher: '系统', kind: 'plain', issueTime: '2026-11-26 08:00', linked: true, linkedAt: '2026-11-26 08:00', source: null },
    { key: 'PF-link-auto-02', no: 'PY-20261126-09', eventName: '30号蔷薇', durationHours: 6, rainMm: 112.5, driver: 'auto', pusher: '系统', kind: 'plain', issueTime: '2026-11-26 09:00', linked: true, linkedAt: '2026-11-26 09:00', source: null },
    { key: 'PF-link-auto-03', no: 'PY-20261126-10', eventName: '30号蔷薇', durationHours: 6, rainMm: 200.0, driver: 'auto', pusher: '系统', kind: 'plain', issueTime: '2026-11-26 10:00', linked: true, linkedAt: '2026-11-26 10:00', source: null },
    { key: 'PF-link-man-01', no: 'PY-20261125-A1', eventName: '姚江平原', durationHours: 72, rainMm: 68.4, driver: 'manual', pusher: '王立群', kind: 'plain', issueTime: '2026-11-25 14:00', linked: true, linkedAt: '2026-11-25 18:17', source: { taskKey: 'plain-seed-1', batchId: 'PY-DD-001', taskNo: 'PY-20261125-A1' } },
  ].map((record) => withRange({
    ...record,
    name: buildTaskName({
      eventName: record.eventName,
      durationHours: record.durationHours,
      rainMm: record.rainMm,
      driver: record.driver,
      at: record.linkedAt || record.issueTime,
    }),
    createdAt: record.linkedAt,
  }))

  function isValid(record) {
    if (!record || typeof record.key !== 'string' || typeof record.issueTime !== 'string') return false
    if (record.kind === 'plain') return record.driver === 'auto' || record.driver === 'manual'
    if (record.kind === 'typhoon') return true
    return false
  }

  function read() {
    try {
      const saved = JSON.parse(global.localStorage.getItem(STORAGE_KEY))
      if (Array.isArray(saved) && saved.every(isValid)) return saved
    } catch (_) { /* 首次访问或存储不可用时回退到内置样例。 */ }
  }

  function readList() {
    const saved = read()
    return saved || clone(SEED)
  }

  function write(list) {
    try {
      global.localStorage.setItem(STORAGE_KEY, JSON.stringify(list || []))
    } catch (_) { /* 存储不可用时仅保留页面内状态。 */ }
  }

  function readAutoSettings() {
    try {
      const saved = JSON.parse(global.localStorage.getItem(AUTO_SETTINGS_KEY))
      if (saved && typeof saved.enabled === 'boolean') {
        return { enabled: saved.enabled, intervalHours: Number(saved.intervalHours) > 0 ? Number(saved.intervalHours) : 1 }
      }
    } catch (_) { /* 首次访问默认关闭。 */ }
    return { enabled: false, intervalHours: 1 }
  }

  function stampOfIssue(issue) {
    return issue.replace(/[-: ]/g, '').slice(0, 11)
  }

  function floorToHour(date) {
    const next = new Date(date.getTime())
    next.setMinutes(0, 0, 0)
    return next
  }

  /**
   * 自动预报开启后：按设置间隔（默认 1 小时）生成平原预报并自动关联；
   * 已存在同起报时刻的自动记录不重复生成；解除关联的记录不重建。
   */
  function syncAutoPlain() {
    const settings = readAutoSettings()
    if (!settings.enabled) return 0
    const step = Number(settings.intervalHours) > 0 ? Number(settings.intervalHours) : 1
    const list = readList()
    const now = floorToHour(new Date())
    // 演示窗口：回溯最近 12 个间隔，保证开启后列表有可读样例
    const start = new Date(now.getTime() - 12 * step * 3600000)
    let count = 0
    for (let time = start.getTime(); time <= now.getTime(); time += step * 3600000) {
      const issueTime = stamp(new Date(time))
      const exists = list.some((record) => record.driver === 'auto' && record.issueTime === issueTime)
      if (exists) continue
      const eventName = eventNameAt(issueTime)
      const durationHours = 6
      const rainMm = demoRainMm(issueTime + ':auto')
      list.unshift(withRange({
        key: 'PF-auto-' + issueTime.replace(/[-: ]/g, ''),
        no: 'PY-' + stampOfIssue(issueTime),
        eventName,
        durationHours,
        rainMm,
        name: buildTaskName({ eventName, durationHours, rainMm, driver: 'auto', at: issueTime }),
        driver: 'auto',
        pusher: '系统',
        kind: 'plain',
        issueTime,
        linked: true,
        linkedAt: issueTime,
        source: null,
        createdAt: stamp(new Date()),
      }))
      count += 1
    }
    if (count) write(list)
    return count
  }

  /** 预报数据模块只读已关联的平原预报 */
  const HIDDEN_KEY = 'yy.field.forecast2.hidden.v1'

  function readHidden() {
    try {
      const saved = JSON.parse(global.localStorage.getItem(HIDDEN_KEY))
      return saved && typeof saved === 'object' ? saved : {}
    } catch (_) {
      return {}
    }
  }

  function resolveEventMeta(task) {
    const typhoons = global.FieldTyphoonStore && typeof global.FieldTyphoonStore.read === 'function'
      ? global.FieldTyphoonStore.read()
      : []
    const rawId = String((task && task.eventId) || '').trim()
    const rawName = String((task && task.eventName) || '').trim()
    const nameHead = String((task && task.name) || '').trim().split('/')[0].trim()

    if (rawId) {
      const hitById = typhoons.find((item) => item && item.id === rawId)
      if (hitById) return { eventId: hitById.id, eventName: hitById.name || rawName }
      return { eventId: rawId, eventName: rawName || rawId }
    }

    const candidates = [rawName, nameHead].filter(Boolean)
    for (let i = 0; i < candidates.length; i += 1) {
      const cand = candidates[i]
      const hitByName = typhoons.find((item) => item && item.name === cand)
      if (hitByName) return { eventId: hitByName.id, eventName: hitByName.name }
    }

    if (rawName) return { eventId: 'name:' + rawName, eventName: rawName }
    return { eventId: '', eventName: '' }
  }

  function mapDispatchTask(task, hiddenEntry) {
    const issue = task.t0 || task.createdAt || stamp(new Date())
    const lead = Number(task.leadHours) > 0 ? Number(task.leadHours) : FUTURE_HOURS
    const driver = /自动/.test(String(task.name || '')) ? 'auto' : 'manual'
    const run = (task.runs || []).find((item) => item.recommended) || (task.runs || [])[0] || null
    const eventMeta = resolveEventMeta(task)
    const unlinkedAt = hiddenEntry && typeof hiddenEntry === 'object' ? (hiddenEntry.unlinkedAt || '') : ''
    return {
      key: task.id,
      no: task.id,
      name: task.name || task.id,
      eventId: eventMeta.eventId,
      eventName: eventMeta.eventName,
      durationHours: lead,
      rainMm: Number(task.rainTotalMm) || 0,
      driver: driver,
      pusher: driver === 'auto' ? '系统' : '预报调度',
      kind: 'plain',
      issueTime: issue,
      startTime: addHours(issue, -PAST_HOURS),
      endTime: addHours(issue, lead),
      linked: !hiddenEntry,
      linkedAt: task.createdAt || issue,
      unlinkedAt: unlinkedAt,
      source: { taskKey: task.id, taskNo: task.id, batchId: run ? run.id : '' },
    }
  }

  function writeHidden(hidden) {
    try {
      global.localStorage.setItem(HIDDEN_KEY, JSON.stringify(hidden || {}))
    } catch (_) { /* 仅当前页内存隐藏 */ }
  }

  /** 预报数据取自预报调度 2.0 任务；解除关联只在本页隐藏，不删除任务。 */
  function dispatchTasks(eventId) {
    const hidden = readHidden()
    const filterEvent = String(eventId || '').trim()
    const state = global.Forecast2Store && typeof global.Forecast2Store.loadState === 'function'
      ? global.Forecast2Store.loadState()
      : null
    return ((state && state.tasks) || [])
      .filter((task) => task && task.id && !hidden[task.id])
      .map((task) => mapDispatchTask(task, null))
      .filter((item) => !filterEvent || item.eventId === filterEvent)
      .sort((a, b) => String(b.issueTime).localeCompare(String(a.issueTime)))
  }

  /** 查询已解除关联、可重新关联回来的预报调度任务 */
  function unlinkedDispatchTasks(eventId) {
    const hidden = readHidden()
    const filterEvent = String(eventId || '').trim()
    const state = global.Forecast2Store && typeof global.Forecast2Store.loadState === 'function'
      ? global.Forecast2Store.loadState()
      : null
    return ((state && state.tasks) || [])
      .filter((task) => task && task.id && Boolean(hidden[task.id]))
      .map((task) => mapDispatchTask(task, hidden[task.id]))
      .filter((item) => !filterEvent || item.eventId === filterEvent)
      .sort((a, b) => String(b.unlinkedAt || b.issueTime).localeCompare(String(a.unlinkedAt || a.issueTime)))
  }

  function hideDispatch(taskId) {
    if (!taskId) return
    const hidden = readHidden()
    hidden[taskId] = { unlinkedAt: stamp(new Date()) }
    writeHidden(hidden)
  }

  function relinkDispatch(taskIds) {
    const ids = Array.isArray(taskIds) ? taskIds : [taskIds]
    const hidden = readHidden()
    let restored = 0
    ids.forEach((id) => {
      if (id && hidden[id]) {
        delete hidden[id]
        restored += 1
      }
    })
    if (restored) writeHidden(hidden)
    return restored
  }

  function linkedList() {
    syncAutoPlain()
    return readList()
      .filter((record) => record.kind === 'plain' && record.linked !== false)
      .sort((a, b) => b.issueTime.localeCompare(a.issueTime))
  }

  function findBySource(taskKey, batchId) {
    return readList().find((record) => (
      record.kind === 'plain'
      && record.source
      && record.source.taskKey === taskKey
      && record.source.batchId === batchId
    )) || null
  }

  /**
   * 人工平原预报推送关联到预报数据；已关联则恢复 linked。
   * 非平原任务直接拒绝。
   */
  function plainNameMeta(task, batch, linkedAt) {
    const snap = batch && batch.snapshot
    const identity = (snap && snap.identity) || {}
    const plain = (snap && snap.plain) || {}
    const durationHours = Number(identity.durationHours) > 0
      ? Number(identity.durationHours)
      : (task && Number(task.durationHours) > 0 ? Number(task.durationHours) : 72)
    const rainMm = Number.isFinite(Number(plain.rainTotal))
      ? Number(plain.rainTotal)
      : demoRainMm((task && task.key) + ':' + (batch && batch.id))
    const eventName = String(identity.event || task.event || identity.name || task.name || eventNameAt(linkedAt) || '气象预报').trim()
    return { eventName, durationHours, rainMm, driver: 'manual', at: linkedAt }
  }

  function linkPlain(task, batch) {
    if (!task || task.kind !== 'plain' || !batch) return null
    const list = readList()
    const linkedAt = stamp(new Date())
    const meta = plainNameMeta(task, batch, linkedAt)
    const existing = list.find((record) => (
      record.source
      && record.source.taskKey === task.key
      && record.source.batchId === batch.id
    ))
    const pusher = currentUserName()
    if (existing) {
      existing.linked = true
      existing.linkedAt = linkedAt
      existing.eventName = meta.eventName
      existing.durationHours = meta.durationHours
      existing.rainMm = meta.rainMm
      existing.name = buildTaskName(meta)
      existing.pusher = pusher
      existing.no = task.no || batch.id || existing.no
      write(list)
      return existing
    }
    const issueTime = batch.submitTime
      ? stamp(new Date(String(batch.submitTime).replace('T', ' ').replace(/\.\d+Z?$/, '').replace(/-/g, '/')))
      : linkedAt
    const issueSafe = Number.isFinite(parse(issueTime)) ? issueTime : linkedAt
    const record = withRange({
      key: 'PF-' + task.key + '-' + batch.id,
      no: task.no || batch.id,
      eventName: meta.eventName,
      durationHours: meta.durationHours,
      rainMm: meta.rainMm,
      name: buildTaskName(meta),
      driver: 'manual',
      pusher,
      kind: 'plain',
      issueTime: issueSafe,
      linked: true,
      linkedAt,
      source: { taskKey: task.key, batchId: batch.id, taskNo: task.no || task.key },
      createdAt: linkedAt,
    })
    list.unshift(record)
    write(list)
    return record
  }

  /** 人工解除关联：保留台账记录，预报数据列表不再显示 */
  function unlink(key) {
    const list = readList()
    const record = list.find((item) => item.key === key)
    if (!record) return null
    record.linked = false
    record.unlinkedAt = stamp(new Date())
    write(list)
    return record
  }

  function get(key) {
    return readList().find((item) => item.key === key) || null
  }

  // 台风管理页仍可按台风生成示意任务（kind=typhoon），但不进入预报数据关联列表
  function generateForTyphoon(typhoon) {
    const start = parse(typhoon.startTime)
    const step = Number(typhoon.intervalHours) > 0 ? Number(typhoon.intervalHours) : 6
    const bound = typhoon.endTime ? parse(typhoon.endTime) : Date.now()
    if (!Number.isFinite(start) || !Number.isFinite(bound)) return 0
    const list = readList()
    let count = 0
    for (let time = start; time <= bound; time += step * 3600000) {
      const issueTime = stamp(new Date(time))
      if (list.some((record) => record.typhoonId === typhoon.id && record.issueTime === issueTime)) continue
      list.unshift(withRange({
        key: 'FT-' + typhoon.id + '-' + issueTime.replace(/[-: ]/g, ''),
        no: 'YB-' + stampOfIssue(issueTime),
        typhoonId: typhoon.id,
        name: typhoon.name + ' 洪水预报',
        driver: 'auto',
        kind: 'typhoon',
        issueTime,
        linked: false,
        linkedAt: '',
        source: null,
        createdAt: stamp(new Date()),
      }))
      count += 1
    }
    if (count) write(list)
    return count
  }

  function countForTyphoon(typhoonId, typhoonName) {
    const keys = new Set()
    readList().forEach((record) => {
      if (record && record.typhoonId === typhoonId && record.key) keys.add(String(record.key))
    })
    const hidden = readHidden()
    let f2State = null
    try {
      if (global.Forecast2Store && typeof global.Forecast2Store.loadState === 'function') {
        f2State = global.Forecast2Store.loadState()
      } else {
        f2State = JSON.parse(global.localStorage.getItem('yy.forecast2.state.v3') || 'null')
      }
    } catch (_) { f2State = null }
    if (f2State && Array.isArray(f2State.tasks)) {
      f2State.tasks.forEach((task) => {
        if (!task || !task.id || task.simulated || task.matrixOnly || task.replayOnly || hidden[task.id]) return
        const meta = resolveEventMeta(task)
        if (meta.eventId === typhoonId || (typhoonName && meta.eventName === typhoonName)) {
          keys.add(String(task.id))
        }
      })
    } else if (typhoonId === 'ty-5') {
      // 首次冷启动未落盘 yy.forecast2.state.v3 时，对齐 forecast2-store.js 内置烟花正式任务数（4 个）
      ;['T-20260811-0800-UNIFIED', 'T-20260810-1800', 'T-20260810-1200', 'T-20260809-1800'].forEach((id) => {
        if (!hidden[id]) keys.add(id)
      })
    }
    return { total: keys.size, approved: 0, pending: keys.size }
  }

  /** 导出 CSV：带 BOM 便于 Excel 直接打开；对以 = + - @ 开头的文本加前缀，避免被当作公式 */
  function downloadCsv(filename, rows) {
    const cell = (value) => {
      const text = value === undefined || value === null ? '' : String(value)
      const safe = /^[=+\-@]/.test(text) ? "'" + text : text
      return '"' + safe.replace(/"/g, '""') + '"'
    }
    const blob = new Blob(['\ufeff' + rows.map((row) => row.map(cell).join(',')).join('\r\n')], { type: 'text/csv;charset=utf-8' })
    const url = URL.createObjectURL(blob)
    const link = global.document.createElement('a')
    link.href = url
    link.download = filename
    global.document.body.appendChild(link)
    link.click()
    global.document.body.removeChild(link)
    setTimeout(() => URL.revokeObjectURL(url), 1000)
  }

  function driverLabel(driver) {
    return (DRIVER[driver] && DRIVER[driver].label) || '人工预报'
  }

  /** 导出用：任务头信息 + 各站极值一行 */
  function summaryRow(record) {
    const row = [record.no, record.name, record.issueTime, record.startTime, record.endTime, driverLabel(record.driver), record.pusher || (record.driver === 'auto' ? '系统' : ''), record.linkedAt || '']
    STATIONS.forEach((station) => {
      const extreme = extremes(record, station)
      row.push(extreme.min.toFixed(2), extreme.max.toFixed(2), STATE_TEXT[extreme.state].label)
    })
    return row
  }

  /** 导出用：逐小时水位过程，每站一列 */
  function processRows(record) {
    const columns = STATIONS.map((station) => series(record, station))
    return columns[0].map((point, index) => [point.time]
      .concat(columns.map((column) => column[index].level.toFixed(2)))
      .concat([point.forecast ? '预报' : '实测']))
  }

  const SUMMARY_HEADER = ['任务编号', '任务名称', '起报时间', '预报开始', '预报结束', '预报方式', '推送人', '关联时间']
    .concat(...STATIONS.map((station) => [station.name + '最低(m)', station.name + '最高(m)', station.name + '状态']))

  global.FieldForecastStore = {
    STORAGE_KEY,
    PAST_HOURS,
    FUTURE_HOURS,
    STATIONS,
    DRIVER,
    INTERVAL_OPTIONS,
    seed() { return clone(SEED) },
    read: linkedList,
    dispatchTasks,
    unlinkedDispatchTasks,
    hideDispatch,
    relinkDispatch,
    readAll: readList,
    write,
    stamp,
    addHours,
    series,
    extremes,
    stationOf,
    syncAutoPlain,
    readAutoSettings,
    linkPlain,
    unlink,
    get,
    findBySource,
    generateForTyphoon,
    countForTyphoon,
    STATE_TEXT,
    SUMMARY_HEADER,
    summaryRow,
    processRows,
    downloadCsv,
    driverLabel,
    buildTaskName,
    formatShortTime,
  }
})(window)
