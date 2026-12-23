;(function () {
  // 水库预报统计分析计算引擎：
  // 指标全部由逐库预报成果过程、工程档案（特征水位 / 水位—库容曲线 / 安全泄量 / 升降速率上限）
  // 及本批调度入参推导，口径依据 04_07洪水预报核心字段字典 §23.4，不虚构无依据字段。

  const VOLUME_NOTE = '相邻成果点平均流量 × 时段长（梯形积分）累加'

  const METRICS = [
    {
      label: '防洪安全与约束',
      metrics: [
        { key: 'riskStatus', label: '水库风险状态', kind: 'status', note: '按最高库水位对照档案特征水位（汛限 / 防洪高 / 设计 / 校核），取最不利状态', missing: '缺档案特征水位或成果水位' },
        { key: 'overFloodLimit', label: '超汛限幅度 / 历时', kind: 'exceed', note: '最高库水位超过汛限水位的最大幅度（m）及累计超汛限历时（h，线性插值计算）', missing: '缺档案汛限水位或成果水位' },
        { key: 'marginToFloodHigh', label: '距防洪高水位余量（m）', digits: 2, signed: true, note: '防洪高水位 − 最高库水位；正值表示安全余量，负值表示已超防洪高水位', missing: '缺档案防洪高水位或成果水位' },
        { key: 'overSafeDischarge', label: '超下游安全泄量 / 历时', kind: 'exceed', note: '最大出库流量超过档案下游河道安全泄量的最大超幅（m³/s）及累计超限历时（h）', missing: '缺档案下游河道安全泄量或出库流量' },
        { key: 'controlTargetCheck', label: '本批控制目标对照', kind: 'control', note: '对照本批逐库调度入参（控制水位 / 预警水位 / 预警流量 / 允许最大流量 / 洪后目标水位）', missing: '本阶段未配置可比对的控制或预警参数' },
      ],
    },
    {
      label: '过程状态',
      metrics: [
        { key: 'startLevel', label: '起始水位（m）', digits: 2, missing: '成果过程水位缺失' },
        { key: 'endLevel', label: '期末水位（m）', digits: 2, missing: '成果过程水位缺失' },
        { key: 'levelChange', label: '水位变幅（m）', digits: 2, signed: true, note: '期末水位 − 起始水位，涨正落负', missing: '成果过程水位缺失' },
        { key: 'startCapacity', label: '起始库容（万m³）', digits: 1, note: '由起始水位按档案水位—库容曲线线性插值，不外推', missing: '缺档案水位—库容曲线或水位超出曲线范围' },
        { key: 'endCapacity', label: '期末库容（万m³）', digits: 1, note: '由期末水位按档案水位—库容曲线线性插值，不外推', missing: '缺档案水位—库容曲线或水位超出曲线范围' },
        { key: 'storageChange', label: '蓄变量 / 腾库量（万m³）', digits: 1, signed: true, note: '期末库容 − 起始库容；正为拦蓄增库，负为预泄/退水腾库，可与净入库水量互证', missing: '起始或期末库容不可计算' },
      ],
    },
    {
      label: '极值特征',
      metrics: [
        { key: 'maxLevel', label: '最高库水位（m）', digits: 2, missing: '成果过程水位缺失' },
        { key: 'minLevel', label: '最低库水位（m）', digits: 2, missing: '成果过程水位缺失' },
        { key: 'inflowPeak', label: '入库洪峰（m³/s）', digits: 1, missing: '成果过程入库流量缺失' },
        { key: 'outflowPeak', label: '最大出库流量（m³/s）', digits: 1, missing: '成果过程出库流量缺失' },
      ],
    },
    {
      label: '水量与削峰',
      metrics: [
        { key: 'inflowVolume', label: '来水量（万m³）', digits: 1, note: VOLUME_NOTE, missing: '成果过程入库流量缺值或不足两个点' },
        { key: 'outflowVolume', label: '累计出库水量（万m³）', digits: 1, note: VOLUME_NOTE, missing: '成果过程出库流量缺值或不足两个点' },
        { key: 'netVolume', label: '净入库水量（万m³）', digits: 1, signed: true, note: '净入库水量 = 来水量 − 累计出库水量（正蓄负泄）', missing: '来水量或累计出库水量不可计算' },
        { key: 'peakReductionFlow', label: '削峰流量（m³/s）', digits: 1, signed: true, note: '削峰流量 = 入库洪峰 − 最大出库流量（仅洪水期/来洪期适用）', missing: '入库或出库洪峰缺失' },
        { key: 'peakReduction', label: '削峰率（%）', digits: 1, percent: true, note: '削峰率 =（入库洪峰 − 最大出库流量）/ 入库洪峰（仅洪水期/来洪期适用）', missing: '入库洪峰为 0 或缺失，不可计算' },
        { key: 'peakLagHours', label: '错峰时长（h）', digits: 1, signed: true, note: '出库峰现时间 − 入库峰现时间；正值表示出库洪峰滞后于入库洪峰（仅洪水期/来洪期适用）', missing: '入库或出库洪峰时刻缺失' },
      ],
    },
    {
      label: '降雨与涨落',
      metrics: [
        { key: 'areaRain', label: '库区面雨量（mm）', digits: 1, note: '本阶段统计时段内库区面雨量累计；联合合计按各库集雨面积加权平均', missing: '入参快照未保存该库区完整降雨过程' },
        { key: 'maxHourlyRain', label: '最大1小时雨量（mm）', digits: 1, note: '本阶段内最大单小时降雨量及出现时间；非1小时步长时按最大时段平均雨强（mm/h）标明', missing: '入参快照未保存该库区完整降雨过程' },
        { key: 'rise1h', label: '最大1小时涨幅（m）', digits: 2, signed: true, note: '仅统计涨水段：相隔 1 小时的成果点整点水位最大正差值', missing: '成果采样步长不支持 1 小时整点涨幅统计' },
        { key: 'rise3h', label: '最大3小时涨幅（m）', digits: 2, signed: true, note: '仅统计涨水段：相隔 3 小时的成果点整点水位最大正差值', missing: '成果采样步长不支持 3 小时整点涨幅统计' },
        { key: 'maxRiseRate', label: '水位最大涨率（m/h）', digits: 3, note: '仅统计涨水段：相邻成果点正水位差 ÷ 时长，取最大值', missing: '成果过程水位缺值或不足两个点' },
        { key: 'maxFallRate', label: '水位最大降率（m/h）', digits: 3, note: '仅统计退水段：相邻成果点下降水位差 ÷ 时长，取最大值；并对照档案升降速率上限校核大坝安全', missing: '成果过程水位缺值或不足两个点' },
      ],
    },
    {
      label: '可纳雨量与保供',
      metrics: [
        { key: 'rainToFloodLimit', label: '距超汛限可纳雨量（mm）', digits: 1, note: '（库容(汛限水位) − 库容(最高库水位)）/ 集雨面积 / 径流系数（静态估算，不计同期下泄）；达到或超过汛限水位显示「已越限」', missing: '缺档案汛限水位、集雨面积、水位—库容曲线、径流系数或水位超出曲线范围' },
        { key: 'rainToDesign', label: '距超设计可纳雨量（mm）', digits: 1, note: '（库容(设计洪水位) − 库容(最高库水位)）/ 集雨面积 / 径流系数（静态估算，不计同期下泄）；达到或超过设计洪水位显示「已越限」', missing: '缺档案设计洪水位、集雨面积、水位—库容曲线、径流系数或水位超出曲线范围' },
        { key: 'supplyDays', label: '保供天数（d）', digits: 0, note: '（库容(期末水位) − 死库容）/ 日供水能力（按期末可用兴利蓄量估算，未扣蒸发渗漏及生态/灌溉用水）', missing: '缺档案死库容、日供水能力、水位—库容曲线或水位超出曲线范围' },
      ],
    },
  ]

  const toNumber = (value) => (value === null || value === undefined || value === '' || !Number.isFinite(Number(value))) ? null : Number(value)
  const toTime = (point) => Date.parse(String(point && point.time || point || '').replace(' ', 'T'))
  const shortTime = (time) => (/^\d{4}-\d{2}-\d{2} \d{2}:\d{2}/.test(String(time || '')) ? String(time).slice(5, 16) : String(time || ''))
  const positive = (value) => value !== null && value > 0
  const roundTo = (value, digits) => Number(value.toFixed(digits))

  // 水量梯形积分（万m³）：相邻成果点平均流量 × 时段长累加；任一点缺值或时间非递增则不出合计。
  function flowVolume(times, values) {
    if (!Array.isArray(values) || values.length < 2) return null
    let total = 0
    for (let i = 1; i < values.length; i += 1) {
      if (values[i] === null || values[i - 1] === null || !(times[i] > times[i - 1])) return null
      total += ((values[i] + values[i - 1]) / 2) * (times[i] - times[i - 1]) / 1e7
    }
    return total
  }

  function extremePoint(points, values, better) {
    let hit = -1
    values.forEach((value, index) => {
      if (value !== null && (hit < 0 || better(value, values[hit]))) hit = index
    })
    return hit < 0 ? null : { value: values[hit], time: points[hit].time }
  }

  // 水位—库容曲线线性插值（万m³）：超出曲线范围返回 null，不外推。
  function capacityAt(points, level) {
    if (!Array.isArray(points) || points.length < 2 || level === null) return null
    if (level < points[0][0] || level > points[points.length - 1][0]) return null
    for (let i = 1; i < points.length; i += 1) {
      if (level <= points[i][0]) {
        const [x0, y0] = points[i - 1]
        const [x1, y1] = points[i]
        return x1 === x0 ? y1 : y0 + (y1 - y0) * (level - x0) / (x1 - x0)
      }
    }
    return points[points.length - 1][1]
  }

  // 库容（万m³）换算为集雨面上的面雨量（mm）：万m³ ÷ km² × 10。
  const capacityToRain = (capacity, areaKm2) => (capacity / areaKm2) * 10

  // 超限幅度与累计超限历时（分段线性交点积分）
  function exceedanceStats(points, times, values, limit) {
    if (limit === null || !values.length || values.every((v) => v === null)) return null
    let maxOver = 0
    let peakTime = ''
    let peakVal = null
    let durationHours = 0
    for (let i = 0; i < values.length; i += 1) {
      const v = values[i]
      if (v === null) continue
      const over = v - limit
      if (over > maxOver + 1e-9) {
        maxOver = over
        peakTime = points[i].time
        peakVal = v
      }
    }
    for (let i = 1; i < values.length; i += 1) {
      const a = values[i - 1]
      const b = values[i]
      if (a === null || b === null || !(times[i] > times[i - 1])) continue
      const dt = (times[i] - times[i - 1]) / 3600000
      if (a > limit && b > limit) {
        durationHours += dt
      } else if (a > limit && b <= limit) {
        durationHours += dt * ((a - limit) / (a - b))
      } else if (b > limit && a <= limit) {
        durationHours += dt * ((b - limit) / (b - a))
      }
    }
    return {
      exceeded: maxOver > 1e-9,
      maxOver: maxOver > 1e-9 ? maxOver : 0,
      durationHours: roundTo(durationHours, 1),
      peakTime,
      peakVal,
      limit,
    }
  }

  // 仅统计涨水段：恰好相隔 hours 小时的成果点正水位差最大值
  function levelRise(points, times, levels, hours) {
    const indexByTime = new Map()
    times.forEach((t, idx) => { if (Number.isFinite(t)) indexByTime.set(t, idx) })
    let pairCount = 0
    let best = null
    let bestTime = ''
    levels.forEach((level, index) => {
      if (level === null || !Number.isFinite(times[index])) return
      const target = indexByTime.get(times[index] + hours * 3600000)
      if (target === undefined || levels[target] === null) return
      pairCount += 1
      const diff = levels[target] - level
      if (diff > 1e-9 && (best === null || diff > best)) {
        best = diff
        bestTime = points[target].time
      }
    })
    if (!pairCount) return null
    if (best === null) return { noChange: true, text: '无涨水', tone: 'muted', tip: '本阶段内所有相隔 ' + hours + ' 小时的整点水位均未上涨' }
    return { value: best, time: bestTime }
  }

  // 涨水最大涨率 / 退水最大降率（均返回正值，便于直接与档案升降速率上限比对）
  function levelChangeRate(points, times, levels, direction, rateLimit) {
    if (levels.length < 2) return null
    let validPairs = 0
    let best = null
    let bestTime = ''
    for (let i = 1; i < levels.length; i += 1) {
      if (levels[i] === null || levels[i - 1] === null || !(times[i] > times[i - 1])) return null
      validPairs += 1
      const hours = (times[i] - times[i - 1]) / 3600000
      const delta = direction === 'fall' ? (levels[i - 1] - levels[i]) : (levels[i] - levels[i - 1])
      if (delta > 1e-9) {
        const rate = delta / hours
        if (best === null || rate > best) {
          best = rate
          bestTime = points[i].time
        }
      }
    }
    if (!validPairs) return null
    if (best === null) {
      return direction === 'fall'
        ? { noChange: true, text: '无降落', tone: 'muted', tip: '本阶段内水位无下降过程' }
        : { noChange: true, text: '无涨水', tone: 'muted', tip: '本阶段内水位无上涨过程' }
    }
    const exceeded = positive(rateLimit) && best > rateLimit + 1e-9
    return {
      value: best,
      time: bestTime,
      tone: exceeded ? 'danger' : '',
      subText: exceeded ? ('超上限 ' + rateLimit.toFixed(2)) : '',
      tip: positive(rateLimit)
        ? ('档案升降速率上限 ' + rateLimit.toFixed(2) + ' m/h' + (exceeded ? '，当前已超限（+' + (best - rateLimit).toFixed(3) + ' m/h）' : '，满足要求'))
        : '',
    }
  }

  // 降雨统计：库区面雨量 + 最大1小时雨量（非1h步长标明 mm/h）；直接入流显示「—」并提示原因
  function rainMetrics(rainRows, start, end, isDirectInflow) {
    if (isDirectInflow) {
      const na = { notApplicable: true, text: '—', tone: 'muted', tip: '直接入流方式直接采用入库流量过程，无降雨产汇流计算，不统计降雨指标' }
      return { areaRain: na, maxHourlyRain: na }
    }
    if (!Array.isArray(rainRows) || !rainRows.length || !Number.isFinite(start) || !Number.isFinite(end)) {
      return { areaRain: null, maxHourlyRain: null }
    }
    const rows = rainRows.filter((row) => {
      const at = toTime(row)
      return Number.isFinite(at) && at >= start && at < end
    })
    if (!rows.length || rows.some((row) => toNumber(row.rainfall) === null)) {
      return { areaRain: null, maxHourlyRain: null }
    }
    const total = roundTo(rows.reduce((sum, row) => sum + Number(row.rainfall), 0), 1)
    let allHourly = true
    let bestVal = null
    let bestTime = ''
    let bestRaw = null
    let bestDur = 1
    rows.forEach((row) => {
      const from = toTime(row)
      const to = row.endTime ? toTime(row.endTime) : (from + 3600000)
      const dur = Number.isFinite(to) && to > from ? (to - from) / 3600000 : 1
      if (Math.abs(dur - 1) > 0.02) allHourly = false
      const val = Number(row.rainfall)
      const intensity = val / dur
      if (bestVal === null || intensity > bestVal) {
        bestVal = intensity
        bestTime = row.endTime || row.time
        bestRaw = val
        bestDur = dur
      }
    })
    const maxHourlyRain = bestVal === null ? null : allHourly
      ? { value: roundTo(bestVal, 1), time: bestTime }
      : {
          value: roundTo(bestVal, 1),
          text: roundTo(bestVal, 1).toFixed(1) + ' mm/h',
          time: bestTime,
          tip: '本阶段降雨步长为 ' + roundTo(bestDur, 1) + ' h（最大时段雨量 ' + roundTo(bestRaw, 1).toFixed(1) + ' mm），已折算为时段平均雨强',
        }
    return { areaRain: total, maxHourlyRain }
  }

  // 可纳雨量（距超汛限 / 距超设计）：严格分别判空，越限显示「已越限」，不归零掩盖风险
  function rainCapacityToTarget(record, curve, refLevel, targetKey, targetLabel, runoff, runoffSource) {
    const targetLevel = record ? toNumber(record[targetKey]) : null
    const area = record ? toNumber(record.catchmentArea) : null
    if (!curve || refLevel === null || targetLevel === null || !positive(area) || !positive(runoff)) return null
    const vTarget = capacityAt(curve, targetLevel)
    const vRef = capacityAt(curve, refLevel)
    if (vTarget === null || vRef === null) return null
    if (refLevel >= targetLevel - 1e-9 || vTarget <= vRef + 1e-9) {
      const over = roundTo(Math.max(0, refLevel - targetLevel), 2)
      return {
        exceeded: true,
        text: '已越限',
        tone: targetKey === 'designFloodLevel' ? 'danger' : 'warning',
        tip: '最高库水位 ' + refLevel.toFixed(2) + ' m ≥ ' + targetLabel + ' ' + targetLevel.toFixed(2) + ' m' + (over > 0 ? '（超 +' + over.toFixed(2) + ' m）' : ''),
      }
    }
    const room = vTarget - vRef
    const rainMm = roundTo(capacityToRain(room, area) / runoff, 1)
    return {
      value: rainMm,
      tip: '距' + targetLabel + '（' + targetLevel.toFixed(2) + ' m）余库容 ' + room.toFixed(1) + ' 万m³，按' + runoffSource + '径流系数 ' + runoff.toFixed(2) + ' 静态估算（不计同期下泄）',
    }
  }

  // 保供天数
  function supplyDaysMetric(record, curve, endLevel) {
    const dead = record ? toNumber(record.deadCapacity) : null
    const deadLevel = record ? toNumber(record.deadWaterLevel) : null
    const daily = record ? toNumber(record.dailySupplyCapacity) : null
    if (!curve || endLevel === null || dead === null || !positive(daily)) return null
    const available = capacityAt(curve, endLevel)
    if (available === null) return null
    if ((deadLevel !== null && endLevel < deadLevel - 1e-9) || available < dead - 1e-9) {
      return {
        belowDead: true,
        text: '低于死水位',
        tone: 'danger',
        tip: '期末水位 ' + endLevel.toFixed(2) + ' m 低于死水位' + (deadLevel !== null ? '（' + deadLevel.toFixed(2) + ' m）' : '') + '，无可用兴利供水蓄量',
      }
    }
    const usable = available - dead
    return {
      value: Math.floor(usable / daily),
      tip: '按期末库容 ' + available.toFixed(1) + ' 万m³ − 死库容 ' + dead.toFixed(1) + ' 万m³（可用 ' + usable.toFixed(1) + ' 万m³）÷ 日供水能力 ' + daily + ' 万m³/d 估算（未扣蒸发渗漏及生态/灌溉用水）',
    }
  }

  // 水库风险状态分级（取最不利）
  function riskStatusMetric(record, maxLevelObj) {
    if (!record || !maxLevelObj) return null
    const level = maxLevelObj.value
    const check = toNumber(record.checkFloodLevel)
    const design = toNumber(record.designFloodLevel)
    const high = toNumber(record.floodControlHighLevel)
    const limit = toNumber(record.floodLimitLevel)
    if (check === null && design === null && high === null && limit === null) return null
    const refNote = [
      limit !== null ? '汛限 ' + limit.toFixed(2) + ' m' : '',
      high !== null ? '防洪高 ' + high.toFixed(2) + ' m' : '',
      design !== null ? '设计 ' + design.toFixed(2) + ' m' : '',
      check !== null ? '校核 ' + check.toFixed(2) + ' m' : '',
    ].filter(Boolean).join(' / ')
    if (check !== null && level > check + 1e-9) return { rank: 4, text: '超校核', tone: 'danger', tip: '最高水位 ' + level.toFixed(2) + ' m 超校核洪水位 +' + (level - check).toFixed(2) + ' m（' + refNote + '）' }
    if (design !== null && level > design + 1e-9) return { rank: 3, text: '超设计', tone: 'danger', tip: '最高水位 ' + level.toFixed(2) + ' m 超设计洪水位 +' + (level - design).toFixed(2) + ' m（' + refNote + '）' }
    if (high !== null && level > high + 1e-9) return { rank: 2, text: '超防洪高', tone: 'danger', tip: '最高水位 ' + level.toFixed(2) + ' m 超防洪高水位 +' + (level - high).toFixed(2) + ' m（' + refNote + '）' }
    if (limit !== null && level > limit + 1e-9) return { rank: 1, text: '超汛限', tone: 'warning', tip: '最高水位 ' + level.toFixed(2) + ' m 超汛限水位 +' + (level - limit).toFixed(2) + ' m（' + refNote + '）' }
    return { rank: 0, text: '正常', tone: 'success', tip: '最高水位 ' + level.toFixed(2) + ' m 未超汛限水位（' + refNote + '）' }
  }

  // 本批调度入参控制目标对照
  function controlTargetMetric(plan, maxLevelObj, endLevel, outflowPeakObj) {
    if (!plan) return null
    const checks = []
    const failed = []
    const controlLevel = toNumber(plan.controlLevel)
    const warningLevel = toNumber(plan.warningLevel)
    const controlFlow = toNumber(plan.controlFlow)
    const allowedMaxFlow = toNumber(plan.allowedMaxFlow)
    const warningFlow = toNumber(plan.warningFlow)
    const afterFloodLevel = toNumber(plan.afterFloodLevel)

    if (controlLevel !== null && maxLevelObj) {
      const diff = maxLevelObj.value - controlLevel
      checks.push('控制水位 ' + controlLevel.toFixed(2) + ' m（最高 ' + maxLevelObj.value.toFixed(2) + ' m，' + (diff > 1e-9 ? '超 +' + diff.toFixed(2) + ' m' : '未超') + '）')
      if (diff > 1e-9) failed.push('超控制水位 +' + diff.toFixed(2) + ' m')
    }
    if (warningLevel !== null && maxLevelObj) {
      const diff = maxLevelObj.value - warningLevel
      checks.push('预警水位 ' + warningLevel.toFixed(2) + ' m（最高 ' + maxLevelObj.value.toFixed(2) + ' m，' + (diff > 1e-9 ? '超 +' + diff.toFixed(2) + ' m' : '未超') + '）')
      if (diff > 1e-9) failed.push('超预警水位 +' + diff.toFixed(2) + ' m')
    }
    if (controlFlow !== null && outflowPeakObj) {
      const diff = outflowPeakObj.value - controlFlow
      checks.push('控制流量 ' + controlFlow.toFixed(1) + ' m³/s（最大出库 ' + outflowPeakObj.value.toFixed(1) + ' m³/s，' + (diff > 1e-9 ? '超 +' + diff.toFixed(1) + ' m³/s' : '未超') + '）')
      if (diff > 1e-9) failed.push('超控制流量 +' + diff.toFixed(1) + ' m³/s')
    }
    if (allowedMaxFlow !== null && outflowPeakObj) {
      const diff = outflowPeakObj.value - allowedMaxFlow
      checks.push('允许最大流量 ' + allowedMaxFlow.toFixed(1) + ' m³/s（最大出库 ' + outflowPeakObj.value.toFixed(1) + ' m³/s，' + (diff > 1e-9 ? '超 +' + diff.toFixed(1) + ' m³/s' : '未超') + '）')
      if (diff > 1e-9) failed.push('超允许流量 +' + diff.toFixed(1) + ' m³/s')
    }
    if (warningFlow !== null && outflowPeakObj) {
      const diff = outflowPeakObj.value - warningFlow
      checks.push('预警流量 ' + warningFlow.toFixed(1) + ' m³/s（最大出库 ' + outflowPeakObj.value.toFixed(1) + ' m³/s，' + (diff > 1e-9 ? '超 +' + diff.toFixed(1) + ' m³/s' : '未超') + '）')
      if (diff > 1e-9) failed.push('超预警流量 +' + diff.toFixed(1) + ' m³/s')
    }
    let afterSub = ''
    if (afterFloodLevel !== null && endLevel !== null) {
      const diff = endLevel - afterFloodLevel
      const sign = diff > 0 ? '+' : ''
      checks.push('洪后/后期目标水位 ' + afterFloodLevel.toFixed(2) + ' m（期末 ' + endLevel.toFixed(2) + ' m，差 ' + sign + diff.toFixed(2) + ' m）')
      afterSub = '距目标末位 ' + sign + diff.toFixed(2) + ' m'
    }
    if (!checks.length) return null
    if (failed.length) {
      return {
        exceeded: true,
        text: failed[0],
        subText: failed.length > 1 ? ('另有 ' + (failed.length - 1) + ' 项超标') : afterSub,
        tone: 'danger',
        tip: checks.join('；'),
      }
    }
    return {
      exceeded: false,
      text: '满足控制',
      subText: afterSub,
      tone: 'success',
      tip: checks.join('；'),
    }
  }

  function isNonFloodPhase(stageKey, stageLabel) {
    return stageKey === 'pre' || stageKey === 'post' || /预泄|退水|洪水后期/.test(String(stageLabel || ''))
  }

  // 单库单阶段统计分析
  function analyseMember(options) {
    const {
      name,
      points,
      rainRows,
      start,
      end,
      stageKey,
      stageLabel,
      isDirectInflow,
      runoff,
      runoffSource,
      plan,
      record,
      curve,
    } = options
    if (!Array.isArray(points) || !points.length) return null

    const times = points.map(toTime)
    const levels = points.map((p) => toNumber(p.level))
    const inflows = points.map((p) => toNumber(p.inflow))
    const outflows = points.map((p) => toNumber(p.outflow))

    const startLevel = levels.find((v) => v !== null)
    const endLevel = levels.slice().reverse().find((v) => v !== null)
    const startVal = startLevel === undefined ? null : startLevel
    const endVal = endLevel === undefined ? null : endLevel
    const maxLevel = extremePoint(points, levels, (a, b) => a > b)
    const minLevel = extremePoint(points, levels, (a, b) => a < b)
    const inflowPeak = extremePoint(points, inflows, (a, b) => a > b)
    const outflowPeak = extremePoint(points, outflows, (a, b) => a > b)
    const inflowVolume = flowVolume(times, inflows)
    const outflowVolume = flowVolume(times, outflows)
    const netVolume = inflowVolume !== null && outflowVolume !== null ? inflowVolume - outflowVolume : null

    const startCapacity = capacityAt(curve, startVal)
    const endCapacity = capacityAt(curve, endVal)
    const storageChange = startCapacity !== null && endCapacity !== null ? endCapacity - startCapacity : null

    // 防洪安全与约束
    const riskStatus = riskStatusMetric(record, maxLevel)
    const floodLimit = record ? toNumber(record.floodLimitLevel) : null
    const floodHigh = record ? toNumber(record.floodControlHighLevel) : null
    const safeDischarge = record ? toNumber(record.downstreamSafeDischarge) : null
    const rateLimit = record ? toNumber(record.levelChangeRateLimit) : null

    const overFloodRaw = exceedanceStats(points, times, levels, floodLimit)
    const overFloodLimit = !overFloodRaw ? null : overFloodRaw.exceeded
      ? {
          exceeded: true,
          text: '+' + overFloodRaw.maxOver.toFixed(2) + ' m',
          subText: '历时 ' + overFloodRaw.durationHours.toFixed(1) + ' h',
          tone: riskStatus && riskStatus.rank >= 2 ? 'danger' : 'warning',
          tip: '汛限水位 ' + floodLimit.toFixed(2) + ' m，最高 ' + overFloodRaw.peakVal.toFixed(2) + ' m（' + shortTime(overFloodRaw.peakTime) + '），累计超汛限 ' + overFloodRaw.durationHours.toFixed(1) + ' h',
        }
      : {
          exceeded: false,
          text: '未超',
          subText: maxLevel ? ('余量 ' + (floodLimit - maxLevel.value).toFixed(2) + ' m') : '',
          tone: 'success',
          tip: '汛限水位 ' + floodLimit.toFixed(2) + ' m，本阶段最高水位 ' + (maxLevel ? maxLevel.value.toFixed(2) + ' m' : '—') + '，未超汛限',
        }

    const marginToFloodHigh = floodHigh !== null && maxLevel
      ? {
          value: floodHigh - maxLevel.value,
          tone: floodHigh - maxLevel.value < -1e-9 ? 'danger' : '',
          tip: '防洪高水位 ' + floodHigh.toFixed(2) + ' m − 最高库水位 ' + maxLevel.value.toFixed(2) + ' m',
        }
      : null

    const overSafeRaw = exceedanceStats(points, times, outflows, safeDischarge)
    const overSafeDischarge = !overSafeRaw ? null : overSafeRaw.exceeded
      ? {
          exceeded: true,
          text: '+' + overSafeRaw.maxOver.toFixed(1) + ' m³/s',
          subText: '历时 ' + overSafeRaw.durationHours.toFixed(1) + ' h',
          tone: 'danger',
          tip: '下游河道安全泄量 ' + safeDischarge.toFixed(1) + ' m³/s，最大出库 ' + overSafeRaw.peakVal.toFixed(1) + ' m³/s（' + shortTime(overSafeRaw.peakTime) + '），累计超限 ' + overSafeRaw.durationHours.toFixed(1) + ' h',
        }
      : {
          exceeded: false,
          text: '未超',
          subText: outflowPeak ? ('安全泄量 ' + safeDischarge.toFixed(0)) : '',
          tone: 'success',
          tip: '下游河道安全泄量 ' + safeDischarge.toFixed(1) + ' m³/s，最大出库 ' + (outflowPeak ? outflowPeak.value.toFixed(1) + ' m³/s' : '—') + '，未超安全泄量',
        }

    const controlTargetCheck = controlTargetMetric(plan, maxLevel, endVal, outflowPeak)

    // 极值附带超限高亮提示
    const maxLevelCell = maxLevel ? {
      ...maxLevel,
      tone: riskStatus && riskStatus.rank >= 2 ? 'danger' : (riskStatus && riskStatus.rank === 1 ? 'warning' : ''),
    } : null
    const outflowPeakCell = outflowPeak ? {
      ...outflowPeak,
      tone: overSafeRaw && overSafeRaw.exceeded ? 'danger' : '',
    } : null

    // 削峰与错峰（预泄期/退水期不适用，避免负削峰误导）
    const nonFlood = isNonFloodPhase(stageKey, stageLabel)
    const nonFloodNA = {
      notApplicable: true,
      text: '不适用',
      tone: 'muted',
      tip: '预泄期/退水期以主动泄水腾库或退水归槽为目标，不计算洪水削峰与错峰指标',
    }
    let peakReductionFlow = null
    let peakReduction = null
    let peakLagHours = null
    if (nonFlood) {
      peakReductionFlow = nonFloodNA
      peakReduction = nonFloodNA
      peakLagHours = nonFloodNA
    } else {
      if (inflowPeak && outflowPeak) {
        const diffFlow = inflowPeak.value - outflowPeak.value
        peakReductionFlow = {
          value: diffFlow,
          tone: diffFlow < -1e-9 ? 'warning' : '',
          tip: diffFlow < -1e-9 ? '最大出库大于入库洪峰（增泄）' : '入库洪峰 − 最大出库流量',
        }
        if (inflowPeak.value > 0) {
          const ratio = diffFlow / inflowPeak.value
          peakReduction = {
            value: ratio,
            tone: ratio < -1e-9 ? 'warning' : '',
            tip: ratio < -1e-9 ? '最大出库大于入库洪峰，削峰率为负（增泄）' : '（入库洪峰 − 最大出库流量）/ 入库洪峰',
          }
        }
        const tIn = toTime(inflowPeak.time)
        const tOut = toTime(outflowPeak.time)
        if (Number.isFinite(tIn) && Number.isFinite(tOut)) {
          peakLagHours = {
            value: roundTo((tOut - tIn) / 3600000, 1),
            tip: '出库峰现（' + shortTime(outflowPeak.time) + '） − 入库峰现（' + shortTime(inflowPeak.time) + '）',
          }
        }
      }
    }

    const rain = rainMetrics(rainRows, start, end, isDirectInflow)
    const rise1h = levelRise(points, times, levels, 1)
    const rise3h = levelRise(points, times, levels, 3)
    const maxRiseRate = levelChangeRate(points, times, levels, 'rise', rateLimit)
    const maxFallRate = levelChangeRate(points, times, levels, 'fall', rateLimit)

    const effRunoff = positive(runoff) ? runoff : 0.85
    const effRunoffSource = runoffSource || (positive(runoff) ? '本批入参' : '默认')
    const rainToFloodLimit = rainCapacityToTarget(record, curve, maxLevel && maxLevel.value, 'floodLimitLevel', '汛限水位', effRunoff, effRunoffSource)
    const rainToDesign = rainCapacityToTarget(record, curve, maxLevel && maxLevel.value, 'designFloodLevel', '设计洪水位', effRunoff, effRunoffSource)
    const supplyDays = supplyDaysMetric(record, curve, endVal)

    return {
      riskStatus,
      overFloodLimit,
      marginToFloodHigh,
      overSafeDischarge,
      controlTargetCheck,
      startLevel: startVal,
      endLevel: endVal,
      levelChange: startVal !== null && endVal !== null ? endVal - startVal : null,
      startCapacity,
      endCapacity,
      storageChange,
      maxLevel: maxLevelCell,
      minLevel,
      inflowPeak,
      outflowPeak: outflowPeakCell,
      inflowVolume,
      outflowVolume,
      netVolume,
      peakReductionFlow,
      peakReduction,
      peakLagHours,
      areaRain: rain.areaRain,
      maxHourlyRain: rain.maxHourlyRain,
      rise1h,
      rise3h,
      maxRiseRate,
      maxFallRate,
      rainToFloodLimit,
      rainToDesign,
      supplyDays,
      _meta: { name, catchmentArea: record ? toNumber(record.catchmentArea) : null },
    }
  }

  // 多库联合合计（按阶段）：可物理汇总的水量/库容直接叠加，联合洪峰按逐时刻流量叠加，
  // 面雨量按集雨面积加权平均，风险与超限汇总超限库数，单库高程与局部指标标注不汇总。
  function buildJointSummary(stageMembers, stageKey, stageLabel, isDirectInflow) {
    const validMembers = stageMembers.filter((m) => m.stats && Array.isArray(m.points) && m.points.length)
    if (validMembers.length < 2) return null

    const singleOnly = (label) => ({ notApplicable: true, text: '—', tone: 'muted', tip: label + '为单库特征指标，联合合计不汇总' })
    const count = validMembers.length

    // 风险状态汇总：取最不利并计超限库数
    const riskList = validMembers.map((m) => m.stats.riskStatus).filter(Boolean)
    let riskStatus = null
    if (riskList.length) {
      const worst = riskList.reduce((acc, item) => (item.rank > acc.rank ? item : acc), riskList[0])
      const abnormal = riskList.filter((item) => item.rank > 0).length
      riskStatus = worst.rank > 0
        ? { text: worst.text, subText: abnormal + '/' + riskList.length + ' 库超限', tone: worst.tone, tip: '取参与水库中最不利风险级别；共 ' + abnormal + ' 座水库超汛限及以上' }
        : { text: '全库正常', subText: riskList.length + ' 库未超汛限', tone: 'success', tip: '全部 ' + riskList.length + ' 座水库最高水位均未超汛限' }
    }

    const summarizeBoolean = (key, label) => {
      const list = validMembers.map((m) => m.stats[key]).filter(Boolean)
      if (!list.length) return null
      const hit = list.filter((item) => item.exceeded).length
      return hit
        ? { text: hit + '/' + list.length + ' 库超限', tone: key === 'overFloodLimit' && (!riskStatus || riskStatus.tone === 'warning') ? 'warning' : 'danger', tip: '共 ' + hit + ' 座水库出现' + label }
        : { text: '均未超', tone: 'success', tip: '全部 ' + list.length + ' 座水库均未出现' + label }
    }

    const summarizeRainCap = (key, label) => {
      const list = validMembers.map((m) => m.stats[key]).filter(Boolean)
      if (!list.length) return null
      const exceeded = list.filter((item) => item.exceeded).length
      if (exceeded) {
        return {
          text: exceeded + '/' + list.length + ' 库已越限',
          tone: key === 'rainToDesign' ? 'danger' : 'warning',
          tip: '有 ' + exceeded + ' 座水库最高水位达到或超过' + label,
        }
      }
      const minVal = Math.min(...list.map((item) => item.value))
      return {
        text: '最小 ' + minVal.toFixed(1),
        tone: '',
        tip: '全部 ' + list.length + ' 座水库均未越限，最不利单库' + label + '可纳雨量为 ' + minVal.toFixed(1) + ' mm',
      }
    }

    const sumStrict = (key) => {
      const vals = validMembers.map((m) => {
        const raw = m.stats[key]
        return raw && typeof raw === 'object' ? toNumber(raw.value) : toNumber(raw)
      })
      return vals.every((v) => v !== null) ? vals.reduce((s, v) => s + v, 0) : null
    }

    // 逐时刻叠加联合总入库 / 总出库过程
    const timeCounts = new Map()
    const inflowSums = new Map()
    const outflowSums = new Map()
    validMembers.forEach((member) => {
      const seen = new Set()
      member.points.forEach((p) => {
        const t = String(p.time)
        if (seen.has(t)) return
        seen.add(t)
        const qIn = toNumber(p.inflow)
        const qOut = toNumber(p.outflow)
        if (qIn === null || qOut === null) return
        timeCounts.set(t, (timeCounts.get(t) || 0) + 1)
        inflowSums.set(t, (inflowSums.get(t) || 0) + qIn)
        outflowSums.set(t, (outflowSums.get(t) || 0) + qOut)
      })
    })
    const commonTimes = [...timeCounts.entries()]
      .filter(([, n]) => n === count)
      .map(([t]) => t)
      .sort((a, b) => toTime(a) - toTime(b))

    let inflowPeak = null
    let outflowPeak = null
    if (commonTimes.length) {
      commonTimes.forEach((t) => {
        const qIn = inflowSums.get(t)
        const qOut = outflowSums.get(t)
        if (!inflowPeak || qIn > inflowPeak.value) inflowPeak = { value: qIn, time: t, tip: count + ' 座水库逐时刻入库流量叠加后的联合洪峰' }
        if (!outflowPeak || qOut > outflowPeak.value) outflowPeak = { value: qOut, time: t, tip: count + ' 座水库逐时刻出库流量叠加后的联合最大出库流量' }
      })
    }

    const nonFlood = isNonFloodPhase(stageKey, stageLabel)
    const nonFloodNA = { notApplicable: true, text: '不适用', tone: 'muted', tip: '预泄期/退水期不计算联合削峰与错峰指标' }
    let peakReductionFlow = null
    let peakReduction = null
    let peakLagHours = null
    if (nonFlood) {
      peakReductionFlow = nonFloodNA
      peakReduction = nonFloodNA
      peakLagHours = nonFloodNA
    } else if (inflowPeak && outflowPeak) {
      const diff = inflowPeak.value - outflowPeak.value
      peakReductionFlow = { value: diff, tone: diff < -1e-9 ? 'warning' : '', tip: '联合入库洪峰 − 联合最大出库流量' }
      if (inflowPeak.value > 0) {
        const ratio = diff / inflowPeak.value
        peakReduction = { value: ratio, tone: ratio < -1e-9 ? 'warning' : '', tip: '（联合入库洪峰 − 联合最大出库流量）/ 联合入库洪峰' }
      }
      const tIn = toTime(inflowPeak.time)
      const tOut = toTime(outflowPeak.time)
      if (Number.isFinite(tIn) && Number.isFinite(tOut)) {
        peakLagHours = { value: roundTo((tOut - tIn) / 3600000, 1), tip: '联合出库峰现 − 联合入库峰现' }
      }
    }

    // 集雨面积加权平均面雨量
    let areaRain = null
    if (isDirectInflow) {
      areaRain = { notApplicable: true, text: '—', tone: 'muted', tip: '直接入流方式直接采用入库流量过程，无降雨产汇流计算，不统计降雨指标' }
    } else {
      const items = validMembers.map((m) => ({
        rain: typeof m.stats.areaRain === 'number' ? m.stats.areaRain : null,
        area: m.stats._meta && m.stats._meta.catchmentArea,
      }))
      if (items.every((item) => item.rain !== null && positive(item.area))) {
        const totalArea = items.reduce((s, item) => s + item.area, 0)
        const weighted = items.reduce((s, item) => s + item.rain * item.area, 0) / totalArea
        areaRain = {
          value: roundTo(weighted, 1),
          tip: '按 ' + count + ' 座水库集雨面积加权平均（总集雨面积 ' + totalArea.toFixed(1) + ' km²）',
        }
      }
    }

    // 距防洪高水位余量汇总：取最不利（最小余量）
    const margins = validMembers.map((m) => m.stats.marginToFloodHigh).filter(Boolean)
    const marginToFloodHigh = margins.length
      ? (() => {
          const minMargin = Math.min(...margins.map((item) => item.value))
          return {
            value: minMargin,
            tone: minMargin < -1e-9 ? 'danger' : '',
            tip: count + ' 座水库中最不利（最小）距防洪高水位安全余量',
          }
        })()
      : null

    return {
      riskStatus,
      overFloodLimit: summarizeBoolean('overFloodLimit', '超汛限'),
      marginToFloodHigh,
      overSafeDischarge: summarizeBoolean('overSafeDischarge', '超下游安全泄量'),
      controlTargetCheck: summarizeBoolean('controlTargetCheck', '超本批控制目标'),
      startLevel: singleOnly('水位'),
      endLevel: singleOnly('水位'),
      levelChange: singleOnly('水位变幅'),
      startCapacity: sumStrict('startCapacity'),
      endCapacity: sumStrict('endCapacity'),
      storageChange: sumStrict('storageChange'),
      maxLevel: singleOnly('库水位'),
      minLevel: singleOnly('库水位'),
      inflowPeak,
      outflowPeak,
      inflowVolume: sumStrict('inflowVolume'),
      outflowVolume: sumStrict('outflowVolume'),
      netVolume: sumStrict('netVolume'),
      peakReductionFlow,
      peakReduction,
      peakLagHours,
      areaRain,
      maxHourlyRain: singleOnly('最大1小时雨量'),
      rise1h: singleOnly('水位涨幅'),
      rise3h: singleOnly('水位涨幅'),
      maxRiseRate: singleOnly('水位涨率'),
      maxFallRate: singleOnly('水位降率'),
      rainToFloodLimit: summarizeRainCap('rainToFloodLimit', '汛限水位'),
      rainToDesign: summarizeRainCap('rainToDesign', '设计洪水位'),
      supplyDays: singleOnly('保供天数'),
    }
  }

  function formatCell(raw, metric, memberStats, memberReason) {
    if (raw === null || raw === undefined) {
      return { text: '—', reason: memberStats ? (metric.missing || '暂无数据') : (memberReason || '暂无成果过程') }
    }
    if (typeof raw === 'object') {
      if (raw.text !== undefined) {
        return {
          text: raw.text,
          subText: raw.subText || '',
          time: raw.time ? shortTime(raw.time) : '',
          tone: raw.tone || '',
          tip: raw.tip || '',
        }
      }
      const num = metric.percent ? raw.value * 100 : raw.value
      const text = (metric.signed && num > 0 ? '+' : '') + num.toFixed(metric.digits)
      return {
        text,
        subText: raw.subText || '',
        time: raw.time ? shortTime(raw.time) : '',
        tone: raw.tone || '',
        tip: raw.tip || '',
      }
    }
    const num = metric.percent ? raw * 100 : raw
    return {
      text: (metric.signed && num > 0 ? '+' : '') + num.toFixed(metric.digits),
      subText: '',
      time: '',
      tone: '',
      tip: '',
    }
  }

  function escapeCsv(value) {
    const text = String(value == null ? '' : value)
    return /[",\r\n]/.test(text) ? '"' + text.replace(/"/g, '""') + '"' : text
  }

  function buildCsv(members, rows, multiStage) {
    const header = ['指标分组', '指标名称', ...members.map((m) => (multiStage ? m.stageLabel + '-' : '') + m.name)]
    const lines = [header.map(escapeCsv).join(',')]
    let currentGroup = ''
    rows.forEach((row) => {
      if (row.group) {
        currentGroup = row.group
        return
      }
      const cells = members.map((m) => {
        const cell = row.values && row.values[m.key]
        if (!cell) return ''
        if (row.kind === 'check' && cell.kind === 'check') {
          const parts = []
          if (cell.exceeded) parts.push('超限 ' + cell.exceeded)
          if (cell.pending) parts.push('待核对 ' + cell.pending)
          if (cell.passed) parts.push('通过 ' + cell.passed)
          if (cell.issueText) parts.push(cell.issueText)
          return parts.join('；')
        }
        const extra = [cell.time, cell.subText].filter(Boolean).join(' · ')
        return extra ? cell.text + '（' + extra + '）' : cell.text
      })
      lines.push([currentGroup, row.label, ...cells].map(escapeCsv).join(','))
    })
    return '\uFEFF' + lines.join('\r\n')
  }

  const CHECK_ORDER = [
    '库水位上限',
    '期末控制水位上限',
    '期末控制水位下限',
    '最小下泄流量',
    '库水位下降速率',
    '泄流曲线能力',
    '库容与水位曲线偏差',
    '水量平衡残差',
    '下游允许下泄',
  ]

  const CHECK_NOTES = {
    '库水位上限': '依据起报时间匹配的关联控运时期控运水位（含升限）：全阶段库水位不得超过该上限',
    '期末控制水位上限': '依据关联控运时期控制水位：预泄期/退水期期末水位不得超过目标上限',
    '期末控制水位下限': '依据关联控运时期控制水位：退水期期末水位不得低于目标下限',
    '最小下泄流量': '依据本批调度规程：出库流量须满足最小生态/调度下泄要求',
    '库水位下降速率': '依据本批调度规程：相邻时段水位降率不得超过规程上限',
    '泄流曲线能力': '依据工程特征泄流曲线：出库流量不得超出当前水位对应泄流能力',
    '库容与水位曲线偏差': '依据工程特征水位—库容曲线：成果库容与插值库容偏差不得超容差',
    '水量平衡残差': '依据水量平衡校核：时段入出库水量差与库容变化残差不得超容差',
    '下游允许下泄': '依据本批下游承泄情景：出库流量不得超过分时段下游允许下泄限值',
  }

  function formatCheckItemCell(row) {
    if (!row) return { text: '不适用', subText: '', time: '', tone: 'muted', tip: '本阶段未设置该项校核目标' }
    const srcText = row.source ? (row.source.label + '（' + row.source.ref + ' · ' + row.source.version + '）') : '依据待核对'
    if (row.status === '通过') {
      return {
        text: '通过',
        subText: row.actual && row.actual !== '—' ? row.actual : '',
        time: '',
        tone: 'success',
        tip: srcText + ' · 限值 ' + row.expected + ' · 预报值 ' + row.actual + (row.note ? ' · ' + row.note : ''),
      }
    }
    if (row.status === '超限') {
      return {
        text: '超限',
        subText: (row.actual && row.actual !== '—' ? row.actual : '') + (row.expected && row.expected !== '—' ? '（' + row.expected + '）' : ''),
        time: '',
        tone: 'danger',
        tip: srcText + ' · 限值 ' + row.expected + ' · 预报值 ' + row.actual + (row.note ? ' · ' + row.note : ''),
      }
    }
    return {
      text: '待核对',
      subText: row.actual && row.actual !== '—' ? row.actual : '依据待核对',
      time: '',
      tone: 'warning',
      tip: srcText + (row.note ? ' · ' + row.note : ''),
    }
  }

  function buildCheckRows(members) {
    const seen = new Set()
    members.forEach((m) => {
      if (m.isSummary || !m.check || !Array.isArray(m.check.rows)) return
      m.check.rows.forEach((r) => seen.add(r.name))
    })
    if (!seen.size) return []
    const ordered = CHECK_ORDER.filter((name) => seen.has(name)).concat([...seen].filter((name) => !CHECK_ORDER.includes(name)))
    return ordered.map((name) => ({
      key: 'check:' + name,
      label: name,
      note: CHECK_NOTES[name] || '按本批绑定核验依据逐项比对',
      values: Object.fromEntries(members.map((member) => {
        if (member.isSummary) {
          const peers = members.filter((p) => !p.isSummary && p.stageKey === member.stageKey && p.check && Array.isArray(p.check.rows))
          const matched = peers.map((p) => ({ name: p.name, row: p.check.rows.find((r) => r.name === name) })).filter((item) => item.row)
          if (!matched.length) return [member.key, { text: '不适用', subText: '', time: '', tone: 'muted', tip: '本阶段未设置该项校核目标' }]
          const failed = matched.filter((item) => item.row.status === '超限')
          const pending = matched.filter((item) => item.row.status === '待核对')
          const total = matched.length
          if (failed.length) {
            return [member.key, {
              text: failed.length + '/' + total + ' 库超限',
              subText: pending.length ? ('待核对 ' + pending.length + ' 库') : '',
              time: '',
              tone: 'danger',
              tip: '超限水库：' + failed.map((item) => item.name).join('、') + (pending.length ? '；待核对：' + pending.map((item) => item.name).join('、') : ''),
            }]
          }
          if (pending.length) {
            return [member.key, {
              text: pending.length + '/' + total + ' 库待核对',
              subText: '',
              time: '',
              tone: 'warning',
              tip: '待核对水库：' + pending.map((item) => item.name).join('、'),
            }]
          }
          return [member.key, {
            text: '均通过',
            subText: total + ' 库达标',
            time: '',
            tone: 'success',
            tip: '全部 ' + total + ' 座水库均通过「' + name + '」校核',
          }]
        }
        if (!member.check || !Array.isArray(member.check.rows)) {
          return [member.key, { text: '—', reason: '暂无控运-规程校核结果' }]
        }
        const hit = member.check.rows.find((r) => r.name === name)
        return [member.key, formatCheckItemCell(hit)]
      })),
    }))
  }

  // 生成「水库预报成果」右侧「防洪安全与约束」入口摘要及弹窗逐项明细（与统计分析 100% 同源）
  function buildSafetyDetail(stats, record, rangeText) {
    if (!stats) return null
    const rows = []
    let exceeded = 0
    let normal = 0
    let missing = 0
    const pushItem = (name, limit, actual, status, tone, note, countAsConstraint) => {
      rows.push({ name, limit, actual, status, tone, note })
      if (!countAsConstraint) return
      if (tone === 'danger' || tone === 'warning') exceeded += 1
      else if (tone === 'success') normal += 1
      else missing += 1
    }

    const fl = record ? toNumber(record.floodLimitLevel) : null
    const fh = record ? toNumber(record.floodControlHighLevel) : null
    const ds = record ? toNumber(record.designFloodLevel) : null
    const ch = record ? toNumber(record.checkFloodLevel) : null
    const safeQ = record ? toNumber(record.downstreamSafeDischarge) : null
    const rateLim = record ? toNumber(record.levelChangeRateLimit) : null

    // 1. 水库风险状态
    if (stats.riskStatus) {
      const maxStr = stats.maxLevel ? stats.maxLevel.value.toFixed(2) + ' m（' + shortTime(stats.maxLevel.time) + '）' : '—'
      const refStr = [fl !== null ? '汛限 ' + fl.toFixed(2) : '', fh !== null ? '防洪高 ' + fh.toFixed(2) : '', ds !== null ? '设计 ' + ds.toFixed(2) : ''].filter(Boolean).join(' / ') + ' m'
      pushItem('水库风险状态', refStr, maxStr, stats.riskStatus.text, stats.riskStatus.tone, stats.riskStatus.tip, false)
    }

    // 2. 超汛限幅度 / 历时
    if (stats.overFloodLimit) {
      const actual = stats.overFloodLimit.exceeded
        ? stats.overFloodLimit.text + ' · ' + stats.overFloodLimit.subText
        : stats.overFloodLimit.text + (stats.overFloodLimit.subText ? '（' + stats.overFloodLimit.subText + '）' : '')
      pushItem('超汛限幅度 / 历时', fl !== null ? '汛限 ' + fl.toFixed(2) + ' m' : '—', actual, stats.overFloodLimit.exceeded ? '超限' : '正常', stats.overFloodLimit.tone, stats.overFloodLimit.tip, true)
    }

    // 3. 距防洪高水位余量
    if (stats.marginToFloodHigh) {
      const v = stats.marginToFloodHigh.value
      const isOver = v < -1e-9
      pushItem('距防洪高水位余量', fh !== null ? '防洪高 ' + fh.toFixed(2) + ' m' : '—', (v > 0 ? '+' : '') + v.toFixed(2) + ' m', isOver ? '超防洪高' : '正常', isOver ? 'danger' : 'success', stats.marginToFloodHigh.tip, true)
    }

    // 4. 超下游安全泄量 / 历时
    if (stats.overSafeDischarge) {
      const actual = stats.overSafeDischarge.exceeded
        ? stats.overSafeDischarge.text + ' · ' + stats.overSafeDischarge.subText
        : stats.overSafeDischarge.text
      pushItem('超下游安全泄量 / 历时', safeQ !== null ? '安全泄量 ' + safeQ.toFixed(1) + ' m³/s' : '—', actual, stats.overSafeDischarge.exceeded ? '超限' : '正常', stats.overSafeDischarge.tone, stats.overSafeDischarge.tip, true)
    }

    // 5. 本批控制目标对照
    if (stats.controlTargetCheck) {
      const actual = stats.controlTargetCheck.text + (stats.controlTargetCheck.subText ? ' · ' + stats.controlTargetCheck.subText : '')
      pushItem('本批控制目标对照', '本批调度入参', actual, stats.controlTargetCheck.exceeded ? '超标' : '满足', stats.controlTargetCheck.tone, stats.controlTargetCheck.tip, true)
    }

    // 6. 水位升降速率（大坝安全）
    if (positive(rateLim) && (stats.maxFallRate || stats.maxRiseRate)) {
      const fallVal = stats.maxFallRate && typeof stats.maxFallRate.value === 'number' ? stats.maxFallRate.value : 0
      const riseVal = stats.maxRiseRate && typeof stats.maxRiseRate.value === 'number' ? stats.maxRiseRate.value : 0
      const isOver = fallVal > rateLim + 1e-9 || riseVal > rateLim + 1e-9
      const actualParts = []
      actualParts.push('最大降率 ' + (fallVal > 0 ? fallVal.toFixed(3) + ' m/h' : '无降落'))
      actualParts.push('最大涨率 ' + (riseVal > 0 ? riseVal.toFixed(3) + ' m/h' : '无涨水'))
      const noteParts = []
      if (stats.maxFallRate && stats.maxFallRate.time) noteParts.push('最大降率时刻 ' + shortTime(stats.maxFallRate.time))
      if (stats.maxRiseRate && stats.maxRiseRate.time) noteParts.push('最大涨率时刻 ' + shortTime(stats.maxRiseRate.time))
      pushItem('水位升降速率', '≤ ' + rateLim.toFixed(2) + ' m/h', actualParts.join('；'), isOver ? '超限' : '正常', isOver ? 'danger' : 'success', noteParts.join('；') || '本阶段水位无明显涨落', true)
    }

    // 7. 距超汛限 / 距超设计可纳雨量
    if (stats.rainToFloodLimit) {
      const actual = stats.rainToFloodLimit.exceeded ? '已越限' : (stats.rainToFloodLimit.value.toFixed(1) + ' mm')
      pushItem('距超汛限可纳雨量', fl !== null ? '汛限 ' + fl.toFixed(2) + ' m' : '—', actual, stats.rainToFloodLimit.exceeded ? '已越限' : '有余量', stats.rainToFloodLimit.exceeded ? 'warning' : 'success', stats.rainToFloodLimit.tip, false)
    }
    if (stats.rainToDesign) {
      const actual = stats.rainToDesign.exceeded ? '已越限' : (stats.rainToDesign.value.toFixed(1) + ' mm')
      pushItem('距超设计可纳雨量', ds !== null ? '设计 ' + ds.toFixed(2) + ' m' : '—', actual, stats.rainToDesign.exceeded ? '已越限' : '有余量', stats.rainToDesign.exceeded ? 'danger' : 'success', stats.rainToDesign.tip, false)
    }

    if (!rows.length) return null
    const archiveSummary = [
      fl !== null ? '汛限 ' + fl.toFixed(2) + ' m' : '',
      fh !== null ? '防洪高 ' + fh.toFixed(2) + ' m' : '',
      ds !== null ? '设计 ' + ds.toFixed(2) + ' m' : '',
      ch !== null ? '校核 ' + ch.toFixed(2) + ' m' : '',
      safeQ !== null ? '下游安全泄量 ' + safeQ.toFixed(0) + ' m³/s' : '',
      positive(rateLim) ? '升降速率上限 ' + rateLim.toFixed(2) + ' m/h' : '',
    ].filter(Boolean)

    return {
      riskText: stats.riskStatus ? stats.riskStatus.text : '',
      riskTone: stats.riskStatus ? stats.riskStatus.tone : '',
      exceeded,
      normal,
      missing,
      rangeText: rangeText || '',
      archiveSummary,
      rows,
    }
  }

  window.ReservoirAnalysis = {
    METRICS,
    flowVolume,
    capacityAt,
    analyseMember,
    buildJointSummary,
    buildCheckRows,
    buildSafetyDetail,
    formatCell,
    buildCsv,
  }
})()
