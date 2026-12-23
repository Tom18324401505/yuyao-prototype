/**
 * 现场工作 · 台风事件共享数据
 * 说明：数据为原型示意，仅保存在当前浏览器；台风管理与水雨情简报共用同一份台账。
 */
;(function (global) {
  const STORAGE_KEY = 'yy.field.typhoons.v1'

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

  const SEED = [
    { id: 'ty-5', name: '烟花', code: '202631', type: 'typhoon', startTime: '2026-12-01 08:00', endTime: '', completion: '--', autoForecast: true, intervalHours: 6 },
    { id: 'ty-6', name: '查帕卡', code: '202632', type: 'typhoon', startTime: '2026-12-04 00:00', endTime: '', completion: '--' },
    { id: 'ty-7', name: '梅汛期强暴雨', code: '202606', type: 'rainstorm', startTime: '2026-06-18 08:00', endTime: '2026-06-22 18:00', completion: '--' },
    { id: 'ty-1', name: '30号蔷薇', code: '202630', type: 'typhoon', startTime: '2026-10-23 08:00', endTime: '', completion: '--', autoForecast: true, intervalHours: 6 },
    { id: 'ty-2', name: '18号沙德尔', code: '202618', type: 'typhoon', startTime: '2026-08-26 00:00', endTime: '', completion: '--' },
    { id: 'ty-3', name: '13号白海豚', code: '202613', type: 'typhoon', startTime: '2026-08-06 20:00', endTime: '2026-08-16 14:00', completion: '--' },
    { id: 'ty-4', name: '9号巴威', code: '202609', type: 'typhoon', startTime: '2026-07-08 19:00', endTime: '2026-07-13 08:00', completion: '--' },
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
        return saved.map((item) => ({ ...item, type: inferEventType(item) }))
      }
    } catch (_) { /* 首次访问或存储不可用时回退到内置样例。 */ }
    return clone(SEED)
  }

  function write(list) {
    try {
      const normalized = (list || []).map((item) => ({ ...item, type: inferEventType(item) }))
      global.localStorage.setItem(STORAGE_KEY, JSON.stringify(normalized))
    } catch (_) { /* 存储不可用时仅保留页面内状态。 */ }
  }

  global.FieldTyphoonStore = {
    STORAGE_KEY,
    EVENT_TYPES,
    eventTypeLabel,
    eventDisplayLabel,
    seed() { return clone(SEED) },
    read,
    write,
  }
})(window)
