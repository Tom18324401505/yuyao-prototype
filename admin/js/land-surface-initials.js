;(function (global) {
  const STORAGE_KEY = 'arco-pro-land-surface-initial-defaults-v2'

  const FIELDS = [
    { key: 'wu0', label: '上层土壤含水量', symbol: 'WU0', unit: 'mm', precision: 2 },
    { key: 'wl0', label: '下层土壤含水量', symbol: 'WL0', unit: 'mm', precision: 2 },
    { key: 'wd0', label: '深层土壤含水量', symbol: 'WD0', unit: 'mm', precision: 2 },
    { key: 's0', label: '自由水蓄水库蓄水深', symbol: 'S0', unit: 'mm', precision: 2 },
    { key: 'fr0', label: '产流面积', symbol: 'FR0', unit: '', precision: 2 },
  ]

  const STATES = [
    { value: 'humid', label: '偏湿润' },
    { value: 'dry', label: '偏干旱' },
    { value: 'normal', label: '不干不湿中间态' },
  ]

  // 四库范围与规模分组按本次“一大三中”需求，不展开工程规模子类型。
  const ENGINEERING = [
    { key: 'siminghu', name: '四明湖水库', scale: '大型' },
    { key: 'shuangxikou', name: '双溪口水库', scale: '中型' },
    { key: 'lubu', name: '陆埠水库', scale: '中型' },
    { key: 'lianghui', name: '梁辉水库', scale: '中型' },
  ]

  // 偏湿润四库先沿用附件示意值，保存后可分别维护；其他状态不虚构默认值。
  const SEED_VALUES = {
    humid: { wu0: 15.03, wl0: 176.23, wd0: 29.05, s0: 38.03, fr0: 0.25 },
    dry: { wu0: null, wl0: null, wd0: null, s0: null, fr0: null },
    normal: { wu0: null, wl0: null, wd0: null, s0: null, fr0: null },
  }

  function numberOrNull(value) {
    if (value === null || value === '' || value === undefined) return null
    const number = Number(value)
    return Number.isFinite(number) && number >= 0 ? number : null
  }

  function normalizeRow(state, engineering, values) {
    const row = {
      key: state.value + ':' + engineering.key,
      state: state.value,
      stateLabel: state.label,
      engineeringKey: engineering.key,
      engineering: engineering.name,
      scale: engineering.scale,
    }
    FIELDS.forEach((field) => {
      row[field.key] = numberOrNull(values && values[field.key])
    })
    return row
  }

  function read() {
    let stored = {}
    try {
      stored = JSON.parse(global.localStorage.getItem(STORAGE_KEY) || '{}')
    } catch (error) {
      stored = {}
    }
    const storedValues = stored && stored.values ? stored.values : {}
    const rows = []
    STATES.forEach((state) => {
      const stateValues = storedValues[state.value] || {}
      ENGINEERING.forEach((engineering) => {
        rows.push(normalizeRow(state, engineering, stateValues[engineering.key] || SEED_VALUES[state.value]))
      })
    })
    return {
      rows,
      updatedAt: stored && stored.updatedAt ? stored.updatedAt : '',
    }
  }

  function isComplete(row) {
    return FIELDS.every((field) => typeof row[field.key] === 'number' && Number.isFinite(row[field.key]) && row[field.key] >= 0)
  }

  function isEmpty(row) {
    return FIELDS.every((field) => row[field.key] === null || row[field.key] === '' || row[field.key] === undefined)
  }

  function formatTime(date) {
    function pad(value) {
      return String(value).padStart(2, '0')
    }
    return date.getFullYear() + '-' + pad(date.getMonth() + 1) + '-' + pad(date.getDate()) + ' ' + pad(date.getHours()) + ':' + pad(date.getMinutes())
  }

  function save(rows) {
    rows.forEach((row) => {
      if (!isEmpty(row) && !isComplete(row)) {
        throw new Error(row.stateLabel + ' · ' + row.engineering + ' 默认值须五项全部填写，或全部留空表示未配置')
      }
    })
    const values = {}
    rows.forEach((row) => {
      values[row.state] = values[row.state] || {}
      values[row.state][row.engineeringKey] = {}
      FIELDS.forEach((field) => {
        values[row.state][row.engineeringKey][field.key] = numberOrNull(row[field.key])
      })
    })
    const payload = { values, updatedAt: formatTime(new Date()) }
    global.localStorage.setItem(STORAGE_KEY, JSON.stringify(payload))
    return read()
  }

  function getOptions() {
    const rows = read().rows
    return STATES.map((state) => {
      const complete = ENGINEERING.every((engineering) => {
        const row = rows.find((item) => item.state === state.value && item.engineeringKey === engineering.key)
        return row && isComplete(row)
      })
      return {
        value: state.value,
        label: state.label + (complete ? '' : '（未配置完整）'),
        disabled: !complete,
      }
    })
  }

  function createRows(engineeringNames, state) {
    const rows = read().rows.filter((row) => row.state === state)
    return engineeringNames.map((engineering, index) => {
      const defaults = rows.find((row) => row.engineering === engineering || row.engineeringKey === engineering)
      const row = { key: 'LS' + (index + 1), engineering }
      FIELDS.forEach((field) => {
        row[field.key] = defaults ? defaults[field.key] : null
      })
      return row
    })
  }

  global.LandSurfaceInitials = {
    STORAGE_KEY,
    FIELDS,
    STATES,
    ENGINEERING,
    read,
    save,
    isComplete,
    getOptions,
    createRows,
  }
})(window)
