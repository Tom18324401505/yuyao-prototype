;(function () {
  // 水位清单来自用户提供的「水位」截图；同名/近似名不能用来自动关联模型或观测。
  const waterNames = [
    '丈亭', '西横河堰上', '渚北', '低塘下', '方良桥', '姚江大闸上', '低塘上', '通明闸（上）', '化子闸', '七塘江',
    '后海舍上', '陶家路老闸', '梁湖枢纽（上）', '永思桥', '黄清堰', '七塘闸下', '宁波站', '四塘闸上',
    '谢家路闸上', '谢家路闸下', '桥站（附件左列第21行，站名待核）', '西横河堰上', '七塘闸上',
    '东蒲', '小胡头堰', '慈江', '牟山闸下备用', '临海浦闸下', '高桥江', '北渡', '临山上', '蜀山大闸下',
    '瑶街弄枢纽上', '临山下', '六洞闸', '蜀山大闸上', '丰惠', '四塘闸下', '老方桥', '湖塘江', '青山港',
    '余姚', '陶家路闸下', '开丰桥', '菁江渡',
  ]
  // 潮位：字段字典 §24.2 PI-029—035 / PI-063—070；片区：§24.2 PI-048—056。
  const tideNames = ['陶家路', '临海浦', '三江口（南潮位）', '镇海', '奉化江']
  const districtNames = ['马渚镇', '阳明街道', '兰江街道', '梨洲街道', '凤山街道', '丈亭镇', '陆埠镇', '三七市镇', '河姆渡镇', '朗霞街道', '低塘街道', '开发区']
  const gateNames = ['斗门闸', '后海舍节制闸', '候青江节制闸', '慈江大闸', '上虞枢纽闸', '通明闸', '陶家路闸', '临海浦闸', '姚江大闸']
  const pumpNames = ['乐安湖泵站', '泗门泵站', '候青江泵站', '慈江泵站', '上虞枢纽泵', '陶家路泵站']
  const datum = '1985国家高程基准'
  const hour = 3600000
  const beijing = 8 * hour
  const keys = { waterLevels: 'water', tideBoundaries: 'tide', districts: 'district' }
  const catalog = { waterLevels: waterNames, tideBoundaries: tideNames, districts: districtNames }
  const adoptionLabels = { manual: '人工修正／录入', forecast: '预报原值', actual: '实测原值' }
  const correctionLabels = { mean: '平均潮位不变', low: '低潮不变' }
  const rowKey = (group, index) => keys[group] + '-' + (index + 1)
  const list = value => Array.isArray(value) ? value : []
  const copy = value => JSON.parse(JSON.stringify(value))

  function number(value) {
    if (typeof value !== 'number' && (typeof value !== 'string' || !/^[+-]?(?:\d+\.?\d*|\.\d+)(?:e[+-]?\d+)?$/i.test(value.trim()))) return null
    const parsed = Number(value)
    return Number.isFinite(parsed) ? parsed : null
  }

  function defaults() {
    return {
      waterLevels: waterNames.map((name, index) => ({
        key: rowKey('waterLevels', index), name, modelRef: null, level: null, unit: 'm', datum, sourceType: null,
        ...(name === '西横河堰上' ? { sourceRow: '附件左列第' + (index + 1) + '行' } : {}),
      })),
      tideBoundaries: tideNames.map((name, index) => ({
        key: rowKey('tideBoundaries', index), name, modelRef: null, unit: 'm', datum,
        actual: [], forecast: [], corrected: [], adoptedSeries: [],
        actualSource: '', forecastSource: '', adoption: 'manual', correctionMode: '', correctionAmount: null, savedAt: null,
      })),
      districts: districtNames.map((name, index) => ({
        key: rowKey('districts', index), name, modelRef: null, unit: 'm³/s',
        observedFlow: null, observedAt: null, observedSource: null, baseFlow: null, factor: null, adoptedFlow: null,
      })),
    }
  }

  function controls(previousGates = [], previousPumps = []) {
    const gates = copy(previousGates)
    const pumps = copy(previousPumps)
    gateNames.forEach((name, i) => {
      if (!gates.some(row => row.name === name)) gates.push({ key: 'plain-gate-' + (i + 1), name, state: null, holes: [], totalCount: null })
    })
    pumpNames.forEach((station, i) => {
      if (!pumps.some(row => row.station === station)) pumps.push({ key: 'plain-pump-' + (i + 1), station, unitName: '', state: null, flow: null })
    })
    return { gates, pumps }
  }

  function time(value) {
    const match = /^(\d{4}-\d{2}-\d{2})[ T](\d{2}:\d{2})(?::(\d{2}))?$/.exec(String(value ?? '').trim())
    if (!match) return NaN
    const seconds = match[3] || '00'
    const dateTime = `${match[1]}T${match[2]}:${seconds}`
    const ms = Date.parse(dateTime + '+08:00')
    return Number.isFinite(ms) && new Date(ms + beijing).toISOString().slice(0, 19) === dateTime ? ms : NaN
  }

  function formatTime(ms) {
    if (!Number.isFinite(ms)) return ''
    const local = new Date(ms + beijing).toISOString()
    return local.slice(0, local.slice(17, 19) === '00' ? 16 : 19).replace('T', ' ')
  }

  function hourlyTimes(range) {
    const start = time(range?.start), end = time(range?.end)
    if (!Number.isFinite(start) || !(end > start) || (end - start) / hour > 10000) return []
    const times = []
    for (let ms = start; ms < end; ms += hour) times.push(formatTime(ms))
    return [...times, formatTime(end)]
  }

  function pointsIssues(points, range) {
    const errors = []
    const times = new Set()
    let previous = -Infinity
    list(points).forEach((point, index) => {
      const current = time(point?.time)
      const label = '第' + (index + 1) + '行'
      if (!Number.isFinite(current)) errors.push(label + '时间无效')
      else if (current <= previous) errors.push(label + '时间重复或未递增')
      if (number(point?.value) === null) errors.push(label + '缺少有效水位')
      if (Number.isFinite(current)) { previous = current; times.add(current) }
    })
    if (!range) return errors
    const start = time(range.start), end = time(range.end)
    if (!Number.isFinite(start) || !(end > start)) return [...errors, '计算时段无效']
    // 查找第一个缺失时刻就停止，无需为异常长的范围物化整张表。
    for (let ms = start; ms <= end; ms = Math.min(ms + hour, end)) {
      if (!times.has(ms)) return [...errors, '缺少 ' + formatTime(ms) + ' 的采用水位']
      if (ms === end) break
    }
    return errors
  }

  function adoptionPoints(row) {
    const selected = row?.adoption
    return list(selected === 'manual' ? row.corrected : selected === 'actual' ? row.actual : selected === 'forecast' ? row.forecast : null)
  }

  const sameSeries = (left, right) => left.length === right.length && left.every((point, index) =>
    time(point?.time) === time(right[index]?.time) && number(point?.value) === number(right[index]?.value))

  function tideDraftIssues(row, range) {
    const errors = []
    if (!Object.hasOwn(adoptionLabels, row?.adoption)) errors.push('请选择采用过程')
    if (!range) errors.push('请先设置有效的计算时段')
    const selectedLane = row?.adoption === 'manual' ? 'corrected' : row?.adoption
    const lanes = { actual: '实测原值', forecast: '预报原值', corrected: '人工修正值' }
    for (const [lane, label] of Object.entries(lanes)) {
      if (lane !== selectedLane && list(row?.[lane]).length) {
        errors.push(...pointsIssues(row[lane]).map(issue => label + '：' + issue))
      }
    }
    const selected = adoptionPoints(row)
    if (range) errors.push(...pointsIssues(selected, range))
    if (row?.correctionMode && (!Object.hasOwn(correctionLabels, row.correctionMode) || number(row.correctionAmount) === null)) {
      errors.push('请填写有效的待对接修正方式及修正量')
    }
    return errors
  }

  function tideIssues(row, range) {
    if (!row.savedAt || !list(row.adoptedSeries).length) return ['请确认并保存本次采用潮位']
    const errors = tideDraftIssues(row, range)
    if (range) errors.push(...pointsIssues(row.adoptedSeries, range))
    if (!sameSeries(adoptionPoints(row), row.adoptedSeries)) errors.push('采用副本与所选过程不一致，请重新保存')
    return [...new Set(errors)]
  }

  function districtAdopted(row) {
    const base = number(row?.baseFlow), factor = number(row?.factor)
    if (base === null || base < 0 || factor === null || factor < 0) return null
    const value = base * factor
    return Number.isFinite(value) ? value : null
  }

  function districtTotals(rows) {
    const districts = list(rows)
    const observed = districts.map(row => number(row?.observedFlow))
    const adopted = districts.map(districtAdopted)
    const count = values => values.filter(value => value !== null && value >= 0).length
    const total = values => districts.length && count(values) === districts.length
      ? number(values.reduce((sum, value) => sum + value, 0)) : null
    return {
      observed: total(observed), adopted: total(adopted),
      observedCount: count(observed), adoptedCount: count(adopted), count: districts.length,
    }
  }

  function withDistrictFactor(rows, factor) {
    const value = number(factor)
    if (value === null || value < 0) return null
    return list(rows).map(row => {
      const next = { ...row, factor: value }
      return { ...next, adoptedFlow: districtAdopted(next) }
    })
  }

  function snapshot(parameters) {
    if (!parameters) return parameters
    const result = copy(parameters)
    if (Array.isArray(result.districts)) {
      result.districts = result.districts.map(row => ({ ...row, adoptedFlow: districtAdopted(row) }))
    }
    return result
  }

  function stateOf(item) {
    const state = item?.state ?? item?.operatingState ?? item?.enabled
    if (state === 'open' || state === 'on' || state === '开' || state === true) return 'open'
    if (state === 'closed' || state === 'off' || state === '关' || state === false) return 'closed'
    return null
  }

  function hasState(item) {
    return ['state', 'operatingState', 'enabled'].some(key => Object.hasOwn(item || {}, key))
  }

  function gateIssues(gates) {
    return list(gates).flatMap(gate => {
      const name = gate?.name || '水闸'
      const holes = list(gate?.holes)
      const state = stateOf(gate)
      const errors = []
      if (hasState(gate) && !state) errors.push(name + '：请选择启闭状态')
      if (!holes.length) errors.push(name + '：缺少逐孔开度')
      const ids = holes.map(hole => hole?.id ?? hole?.no)
      if (ids.some(id => !String(id ?? '').trim()) || new Set(ids.map(String)).size !== ids.length) {
        errors.push(name + '：闸孔标识缺失或重复')
      }
      const open = holes.filter(hole => number(hole?.opening) > 0).length
      const openCount = gate?.openCount ?? gate?.openGateCount
      const totalCount = gate?.totalCount ?? gate?.totalGateCount
      if (openCount != null && number(openCount) !== open) errors.push(name + '：填写的开启孔数与逐孔开度不一致')
      if (totalCount != null && number(totalCount) !== holes.length) errors.push(name + '：闸孔总数与逐孔明细数量不一致')
      if (state === 'closed' && open) errors.push(name + '：关闭状态不能有非零开度')
      holes.forEach(hole => {
        const opening = number(hole?.opening), max = number(hole?.max)
        const label = name + ' · ' + (hole?.no ?? hole?.id ?? '闸孔')
        if (opening === null || opening < 0) errors.push(label + '：请填写非负开度（m）')
        else if (max !== null && opening > max) errors.push(label + '：超过档案最大开度（m）')
      })
      return errors
    })
  }

  function pumpIssues(pumps) {
    return list(pumps).flatMap(pump => {
      const name = [pump?.station || pump?.name || '泵站', pump?.unitName].filter(Boolean).join(' · ')
      const state = stateOf(pump), flow = number(pump?.flow)
      if (hasState(pump) && !state) return [name + '：请选择启闭状态']
      if (flow === null || flow < 0) return [name + '：请填写非负排水流量（m³/s）']
      if (state === 'closed' && flow > 0) return [name + '：关闭状态不能有非零排水流量']
      return []
    })
  }

  function catalogIssues(rows, group, validate) {
    const byKey = new Map()
    const duplicates = new Set()
    list(rows).forEach(row => {
      if (!row) return
      if (byKey.has(row.key)) duplicates.add(row.key)
      byKey.set(row.key, row)
    })
    return catalog[group].flatMap((name, index) => {
      const key = rowKey(group, index), row = byKey.get(key)
      if (!row) return [name + '：缺少参数行']
      if (duplicates.has(key) || row.name !== name) return [name + '：对象不匹配或重复']
      const label = row.sourceRow ? name + '（' + row.sourceRow + '）' : name
      return validate(row).map(issue => label + '：' + issue)
    })
  }

  function issues(parameters, range, gates, pumps) {
    return {
      waterLevels: catalogIssues(parameters?.waterLevels, 'waterLevels', row =>
        number(row.level) === null ? ['请填写起报水位（m）'] : []),
      tideBoundaries: catalogIssues(parameters?.tideBoundaries, 'tideBoundaries', row => tideIssues(row, range)),
      districts: catalogIssues(parameters?.districts, 'districts', row =>
        districtAdopted(row) === null ? ['请填写有效的非负采用基值与行系数'] : []),
      gates: gateIssues(gates),
      pumps: pumpIssues(pumps),
    }
  }

  function mappingPending(parameters) {
    const labels = { waterLevels: '河网水位站', tideBoundaries: '潮位边界', districts: '片区来水' }
    return Object.entries(labels).flatMap(([group, label]) => {
      const count = list(parameters?.[group]).filter(row => !String(row?.modelRef ?? '').trim()).length
      return count ? [label + '有 ' + count + ' 项模型映射待对接'] : []
    })
  }

  window.PlainParameterData = {
    defaults, controls, issues, snapshot, mappingPending, gateIssues, pumpIssues, list, number, time, formatTime, hourlyTimes,
    adoptionLabels, correctionLabels, adoptionPoints, tideDraftIssues, districtAdopted, districtTotals, withDistrictFactor,
  }
})()
