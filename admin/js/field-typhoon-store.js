/**
 * 现场工作 · 台风事件共享数据
 * 说明：数据为原型示意，仅保存在当前浏览器；台风管理与水雨情简报共用同一份台账。
 */
;(function (global) {
  const STORAGE_KEY = 'yy.field.typhoons.v1'

  // 台风事件名称、编号与时间按附件样例组织，不代表真实气象记录；30号蔷薇为演示自动触发链路的样例
  const SEED = [
    { id: 'ty-5', name: '烟花', code: '202631', startTime: '2026-12-01 08:00', endTime: '', completion: '--', autoForecast: true, intervalHours: 6 },
    { id: 'ty-6', name: '查帕卡', code: '202632', startTime: '2026-12-04 00:00', endTime: '', completion: '--' },
    { id: 'ty-1', name: '30号蔷薇', code: '202630', startTime: '2026-10-23 08:00', endTime: '', completion: '--', autoForecast: true, intervalHours: 6 },
    { id: 'ty-2', name: '18号沙德尔', code: '202618', startTime: '2026-08-26 00:00', endTime: '', completion: '--' },
    { id: 'ty-3', name: '13号白海豚', code: '202613', startTime: '2026-08-06 20:00', endTime: '2026-08-16 14:00', completion: '--' },
    { id: 'ty-4', name: '9号巴威', code: '202609', startTime: '2026-07-08 19:00', endTime: '2026-07-13 08:00', completion: '--' },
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
      if (Array.isArray(saved) && saved.every(isValid)) return saved
    } catch (_) { /* 首次访问或存储不可用时回退到内置样例。 */ }
    return clone(SEED)
  }

  function write(list) {
    try {
      global.localStorage.setItem(STORAGE_KEY, JSON.stringify(list || []))
    } catch (_) { /* 存储不可用时仅保留页面内状态。 */ }
  }

  global.FieldTyphoonStore = {
    STORAGE_KEY,
    seed() { return clone(SEED) },
    read,
    write,
  }
})(window)
