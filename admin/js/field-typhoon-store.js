/**
 * 现场工作 · 台风事件共享数据
 * 说明：数据为原型示意，仅保存在当前浏览器；台风管理与水雨情简报共用同一份台账。
 */
;(function (global) {
  const STORAGE_KEY = 'yy.field.typhoons.v1'
  const ACTIVE_CONTEXT_KEY = 'yy.field.activeEventContext.v1'

  // 台风/暴雨场次名称、编号与时间按样例组织，不代表真实气象记录；支持台风/暴雨两类，新增默认暴雨
  const EVENT_TYPES = [
    { label: '暴雨', value: 'rainstorm' },
    { label: '台风', value: 'typhoon' },
  ]

  function inferEventType(item) {
    if (item && (item.type === 'rainstorm' || item.type === 'typhoon')) return item.type
    const nm = String((item && item.name) || '')
    if (/暴雨|梅汛|强降雨/.test(nm)) return 'rainstorm'
    if (/烟花|查帕卡|号/.test(nm)) return 'typhoon'
    return 'rainstorm'
  }

  function eventTypeLabel(type) {
    return type === 'typhoon' ? '台风' : '暴雨'
  }

  function eventDisplayLabel(item) {
    const name = (item && item.name) || ''
    if (!name) return ''
    return `${name}（${eventTypeLabel(inferEventType(item))}）`
  }

  // 模拟系统对接台风路径接口自动识别的全量台风（含影响余姚与远海无影响）
  const TYPHOON_TRACK_CATALOG = [
    { id: '202633', code: '202633', name: '灿都', enName: 'Chanthu', status: '活跃', affectsYuyao: true, minDistanceKm: 85, maxWind: '14级', startTime: '2026-12-24 08:00', endTime: '', summary: '强台风级，外围环流影响余姚' },
    { id: '202632', code: '202632', name: '查帕卡', enName: 'Cempaka', status: '活跃', affectsYuyao: true, minDistanceKm: 112, maxWind: '11级', startTime: '2026-12-04 00:00', endTime: '', summary: '强热带风暴级，影响余姚沿海及山区' },
    { id: '202631', code: '202631', name: '烟花', enName: 'In-Fa', status: '已停编', affectsYuyao: true, minDistanceKm: 48, maxWind: '13级', startTime: '2026-08-10 08:00', endTime: '2026-08-14 08:00', summary: '台风级，近距离正面影响余姚' },
    { id: '202630', code: '202630', name: '蔷薇', enName: 'Jangmi', status: '活跃', affectsYuyao: true, minDistanceKm: 96, maxWind: '10级', startTime: '2026-10-23 08:00', endTime: '', summary: '热带风暴级，带来明显降水' },
    { id: '202629', code: '202629', name: '舒力基', enName: 'Surigae', status: '已停编', affectsYuyao: false, minDistanceKm: 920, maxWind: '15级', startTime: '2026-10-14 08:00', endTime: '2026-10-20 14:00', summary: '远海转向，对余姚无直接影响' },
    { id: '202625', code: '202625', name: '雷伊', enName: 'Rai', status: '已停编', affectsYuyao: false, minDistanceKm: 1180, maxWind: '14级', startTime: '2026-09-18 08:00', endTime: '2026-09-24 20:00', summary: '南海西行，对余姚无直接影响' },
    { id: '202618', code: '202618', name: '沙德尔', enName: 'Saudel', status: '活跃', affectsYuyao: true, minDistanceKm: 140, maxWind: '11级', startTime: '2026-08-26 00:00', endTime: '', summary: '强热带风暴级，外围云系影响余姚' },
    { id: '202613', code: '202613', name: '白海豚', enName: 'Dolphin', status: '已停编', affectsYuyao: true, minDistanceKm: 125, maxWind: '10级', startTime: '2026-08-06 20:00', endTime: '2026-08-16 14:00', summary: '热带风暴级，带来强降水过程' },
    { id: '202609', code: '202609', name: '巴威', enName: 'Bavi', status: '已停编', affectsYuyao: true, minDistanceKm: 160, maxWind: '12级', startTime: '2026-07-08 19:00', endTime: '2026-07-13 08:00', summary: '台风级，外围影响余姚' },
  ]

  function typhoonTrackById(idOrCode) {
    const key = String(idOrCode || '').trim()
    if (!key) return null
    return TYPHOON_TRACK_CATALOG.find((item) => item.id === key || item.code === key) || null
  }

  function allTyphoonTracks() {
    return clone(TYPHOON_TRACK_CATALOG)
  }

  function impactedTyphoonTracks() {
    return clone(TYPHOON_TRACK_CATALOG.filter((item) => item.affectsYuyao))
  }

  function typhoonTrackShortLabel(track) {
    if (!track) return ''
    return `${track.code} ${track.name}`
  }

  function typhoonTrackLabel(track) {
    if (!track) return ''
    const impact = track.affectsYuyao
      ? `影响余姚 · 距${track.minDistanceKm}km · ${track.maxWind}`
      : `远海无影响 · ${track.maxWind}`
    return `${track.code} ${track.name}（${impact}）`
  }

  function buildFloodEventNameFromTrack(track) {
    if (!track) return ''
    const seq = String(track.code || '').slice(-2).replace(/^0+/, '') || String(track.code || '')
    return `${seq}号${track.name}台风`
  }

  const SEED = [
    { id: 'ty-5', name: '烟花', code: '202631', type: 'typhoon', typhoonTrackId: '202631', startTime: '2026-08-10 08:00', endTime: '2026-08-14 08:00', completion: '--', autoForecast: true, intervalHours: 6 },
    { id: 'ty-6', name: '查帕卡', code: '202632', type: 'typhoon', typhoonTrackId: '202632', startTime: '2026-12-04 00:00', endTime: '', completion: '--' },
    { id: 'ty-7', name: '梅汛期强暴雨', code: '202606', type: 'rainstorm', typhoonTrackId: '', startTime: '2026-06-18 08:00', endTime: '2026-06-22 18:00', completion: '--' },
    { id: 'ty-1', name: '30号蔷薇', code: '202630', type: 'typhoon', typhoonTrackId: '202630', startTime: '2026-10-23 08:00', endTime: '', completion: '--', autoForecast: true, intervalHours: 6 },
    { id: 'ty-2', name: '18号沙德尔', code: '202618', type: 'typhoon', typhoonTrackId: '202618', startTime: '2026-08-26 00:00', endTime: '', completion: '--' },
    { id: 'ty-3', name: '13号白海豚', code: '202613', type: 'typhoon', typhoonTrackId: '202613', startTime: '2026-08-06 20:00', endTime: '2026-08-16 14:00', completion: '--' },
    { id: 'ty-4', name: '9号巴威', code: '202609', type: 'typhoon', typhoonTrackId: '202609', startTime: '2026-07-08 19:00', endTime: '2026-07-13 08:00', completion: '--' },
  ]

  function clone(value) {
    return JSON.parse(JSON.stringify(value))
  }

  function isValid(item) {
    return !!item && typeof item.id === 'string' && typeof item.name === 'string'
  }

  function read() {
    try {
      const saved = JSON.parse(global.localStorage.getItem(STORAGE_KEY))
      if (Array.isArray(saved) && saved.every(isValid)) {
        // 一次性对齐迁移：烟花（ty-5）统一对齐至台汛期 2026-08-10 08:00 ~ 2026-08-14 08:00
        const migKey = STORAGE_KEY + '.endTimeAligned'
        const augMigKey = STORAGE_KEY + '.yanhuaAugAligned'
        let migrated = false
        let augMigrated = false
        try {
          migrated = global.localStorage.getItem(migKey) === '1'
          augMigrated = global.localStorage.getItem(augMigKey) === '1'
        } catch (_) { /* ignore */ }
        const normalized = saved.map((item) => {
          const type = inferEventType(item)
          let typhoonTrackId = item.typhoonTrackId || ''
          if (!typhoonTrackId && type === 'typhoon') {
            const track = typhoonTrackById(item.code)
            if (track) typhoonTrackId = track.id
          }
          let startTime = item.startTime || ''
          let endTime = item.endTime || ''
          if (!migrated && item.id === 'ty-5' && !String(endTime).trim()) {
            endTime = '2026-08-14 08:00'
          }
          if (!augMigrated && item.id === 'ty-5') {
            if (!startTime || String(startTime).startsWith('2026-12-01')) {
              startTime = '2026-08-10 08:00'
            }
            if (!String(endTime).trim() || String(endTime).startsWith('2026-12-05')) {
              endTime = '2026-08-14 08:00'
            }
          }
          return { ...item, type, typhoonTrackId, startTime, endTime, ...(typeof item.isTypical === 'boolean' ? { isTypical: item.isTypical } : {}) }
        })
        if (!migrated || !augMigrated) {
          try {
            global.localStorage.setItem(STORAGE_KEY, JSON.stringify(normalized))
            global.localStorage.setItem(migKey, '1')
            global.localStorage.setItem(augMigKey, '1')
          } catch (_) { /* ignore */ }
        }
        return normalized
      }
    } catch (_) { /* 首次访问或存储不可用时回退到内置样例。 */ }
    return clone(SEED)
  }

  function write(list) {
    try {
      const normalized = (list || []).map((item) => ({
        ...item,
        type: inferEventType(item),
        ...(typeof item.isTypical === 'boolean' ? { isTypical: item.isTypical } : {}),
      }))
      global.localStorage.setItem(STORAGE_KEY, JSON.stringify(normalized))
    } catch (_) { /* 存储不可用时仅保留页面内状态。 */ }
  }

  function setTypical(eventId, isTypical) {
    const id = String(eventId || '').trim()
    if (!id) return null
    const list = read()
    const hit = list.find((item) => item && item.id === id) || null
    if (!hit) return null
    hit.isTypical = Boolean(isTypical)
    write(list)
    return hit
  }

  function defaultActiveEventId(list) {
    const rows = Array.isArray(list) ? list.slice() : read().slice()
    if (!rows.length) return ''
    const sortByStartDesc = (a, b) => String((b && b.startTime) || '').localeCompare(String((a && a.startTime) || ''))
    const activeRows = rows.filter((item) => item && !item.endTime).sort(sortByStartDesc)
    if (activeRows.length) return activeRows[0].id || ''
    rows.sort(sortByStartDesc)
    return (rows[0] && rows[0].id) || ''
  }

  function getActiveEventId(options) {
    const allowAll = Boolean(options && options.allowAll)
    const rows = read()
    try {
      const raw = global.localStorage.getItem(ACTIVE_CONTEXT_KEY)
      if (raw !== null) {
        const parsed = JSON.parse(raw)
        if (parsed && typeof parsed === 'object' && 'eventId' in parsed) {
          const val = String(parsed.eventId || '').trim()
          if (!val) return allowAll ? '' : defaultActiveEventId(rows)
          if (rows.some((item) => item && item.id === val)) return val
        }
      }
    } catch (_) { /* 存储不可用时回退到默认活跃场次 */ }
    return defaultActiveEventId(rows)
  }

  function setActiveEventId(eventId) {
    const val = String(eventId || '').trim()
    try {
      global.localStorage.setItem(ACTIVE_CONTEXT_KEY, JSON.stringify({ eventId: val }))
    } catch (_) { /* 仅保留当前页内存态 */ }
    try {
      global.dispatchEvent(new CustomEvent('yy-field-event-context-change', { detail: { eventId: val } }))
    } catch (_) { /* ignore */ }
    return val
  }

  function getActiveEvent(options) {
    const id = getActiveEventId(options)
    if (!id) return null
    return read().find((item) => item && item.id === id) || null
  }

  function resolvePageEventId(options) {
    const rows = read()
    try {
      const qs = new URLSearchParams(global.location.search)
      const fromUrl = String(qs.get('eventId') || qs.get('typhoon') || '').trim()
      if (fromUrl && rows.some((item) => item && item.id === fromUrl)) {
        setActiveEventId(fromUrl)
        return fromUrl
      }
    } catch (_) { /* ignore */ }
    return getActiveEventId(options)
  }

  global.FieldTyphoonStore = {
    STORAGE_KEY,
    ACTIVE_CONTEXT_KEY,
    EVENT_TYPES,
    TYPHOON_TRACK_CATALOG,
    eventTypeLabel,
    eventDisplayLabel,
    allTyphoonTracks,
    impactedTyphoonTracks,
    typhoonTrackById,
    typhoonTrackLabel,
    typhoonTrackShortLabel,
    buildFloodEventNameFromTrack,
    defaultActiveEventId,
    getActiveEventId,
    setActiveEventId,
    getActiveEvent,
    resolvePageEventId,
    seed() { return clone(SEED) },
    read,
    write,
    setTypical,
  }
})(window)
