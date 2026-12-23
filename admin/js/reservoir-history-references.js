;(function () {
  // 原型历史引用补全：仅整理现有四库合成场景，不把补录内容当作真实模型或历史观测。
  // 原始 RT 任务中未留存的资料不反推、不借用其他批次；已有采用副本不覆盖。
  const data = window.ReservoirForecastData
  if (!data) return
  const clone = value => JSON.parse(JSON.stringify(value))
  const signature = value => JSON.stringify(stable(value))
  function stable(value) {
    return Array.isArray(value) ? value.map(stable) : value && typeof value === 'object'
      ? Object.fromEntries(Object.keys(value).sort().map(key => [key, stable(value[key])])) : value
  }
  const ms = value => Date.parse(String(value).replace(' ', 'T') + '+08:00')
  const sum = rows => Number(rows.reduce((total, row) => total + Number(row.rainfall), 0).toFixed(6))
  const references = new Map()
  const put = (ref, record) => { references.set(ref, clone(record)); return ref }
  const periodKey = key => key === 'incoming' ? 'flood' : key
  const cityAmounts = { pre: [1, 2, 3, 5], incoming: [20, 30, 12, 4], flood: [16, 22, 10, 3], post: [0, 0, 0, 0] }

  // 采用副本止于阶段原始结束时刻，不纳入成果图的延展段。
  const adoptedIntervals = (part, result) => {
    const rows = result.adoptedInput.rows
    return rows.slice(1).map((row, i) => ({
      time: rows[i].time, endTime: row.time, rainfall: row.rainfall,
    })).filter(row => ms(row.endTime) <= ms(part.end))
  }

  function cityRain(parts, manual) {
    // 市域过程是原型独立边界，直接入流场景不将其伪装成水库降雨入参。
    return parts.flatMap(part => adoptedIntervals(part, part.reservoirResults[0]).map((row, i) => ({
      ...row,
      rainfall: Number((cityAmounts[part.key][i] * (manual ? .85 : 1)).toFixed(6)),
    })))
  }
  function adoption(record, type, range, region) {
    return {
      id: record.id + '/adoption-v1', adoptedAt: range[0], type, sourceId: record.id,
      sourceCode: record.code, name: record.name, provider: record.provider,
      range: clone(range), region, sourceRecord: clone(record), sourceSignature: signature(record),
      quality: 'prototype-fixture',
    }
  }
  function snapshot(task, dispatch) {
    const parts = dispatch.segments || [dispatch], first = parts[0], last = parts.at(-1)
    const range = [first.start, last.end], direct = task.driver === '直接入流', manual = task.driver === '人工填报'
    const hours = part => (ms(part.end) - ms(part.start)) / 3600000
    const phase = task.stage === '洪水前期' ? 'pre' : task.stage === '洪水后期' ? 'post' : 'flood'
    const stage = { phase, startTime: first.start, timeBasis: 'duration', runoffCoefficient: .85,
      preHours: hours(first), typhoonDays: parts.length > 1 ? hours(last) / 24 : 1,
      floodHours: hours(first), recessionHours: hours(first) }
    const periodPlans = {}
    parts.forEach(part => {
      const plans = part.reservoirResults.map((result, i) => ({
        key: part.reservoirs[i].key, name: result.name, mode: 'directive',
        schemeName: '分时下泄过程 v1', startLevel: result.adoptedInput.startLevel,
        warningLevel: part.checkBasis[part.reservoirs[i].key].regulation.warning,
        confirmed: true, confirmedAt: task.startTime, adjustmentReason: '',
        directiveRows: result.adoptedInput.rows.map(row => ({ time: row.time, value: row.order })),
        openingRows: [], ruleRows: [], input: clone(result.adoptedInput),
        processBasis: { directive: { originalRows: result.adoptedInput.rows.map(row => ({ time: row.time, value: row.order })), sourceRef: result.adoptedInput.ref } },
      }))
      periodPlans[periodKey(part.key)] = plans
      if (part.key !== periodKey(part.key)) periodPlans[part.key] = clone(plans)
      part.reservoirResults.forEach(result => put(result.adoptedInput.ref, result.adoptedInput))
    })
    const initialRows = first.reservoirResults.map((result, i) => ({ key: 'LS-' + first.reservoirs[i].key,
      engineering: result.name, ...clone(result.adoptedInput.surface || { wu0: null, wl0: null, wd0: null, s0: null, fr0: null }) }))
    const city = cityRain(parts, manual)
    const regions = [{ key: 'city', name: '余姚市', rows: city }, ...first.reservoirResults.map((result, i) => ({
      key: first.reservoirs[i].key, name: result.name + '库区',
      rows: parts.flatMap(part => adoptedIntervals(part, part.reservoirResults[i])),
    }))]
    const dataset = { ownerType: 'reservoir-task', durations: city.map(row => (ms(row.endTime) - ms(row.time)) / 3600000),
      regions: regions.map(region => ({ id: region.key, name: region.name, total: direct && region.key !== 'city' ? null : sum(region.rows), series: region.rows.map(row => row.rainfall) })) }
    const rainRecord = { id: task.key + '/rain-v1', code: task.key + '-RAIN-01',
      name: (manual ? '人工填报' : '气象预报') + '市域及库区采用过程', provider: manual ? '值班填报' : '宁波气象',
      start: first.start, end: last.end, provenance: 'prototype-fixture', dataset,
      total: sum(city), pattern: 'adopted-sequence', rainProcess: clone(city) }
    const source = manual ? 'manual' : 'forecast', copy = adoption(rainRecord, source, range, '余姚市')
    copy.datasetAdoption = { ownerType: 'reservoir-task', ownerId: rainRecord.id, sourceQuality: 'ready',
      adoptedRegions: regions.map(region => ({ key: region.key, regionId: region.key, regionName: region.name })),
      timeMapping: { type: 'relative' }, transformationBasis: '复制本批原始分区过程，不重新分配' }
    const evapRegions = direct ? [] : first.reservoirResults.map((result, i) => ({
      key: first.reservoirs[i].key, name: result.name + '库区',
      rows: [...new Map(parts.flatMap(part => part.reservoirResults[i].adoptedInput.rows.map(row =>
        [row.time, { time: row.time, value: result.adoptedInput.surface.evaporation }]))).values()],
    }))
    const directRows = direct ? first.reservoirResults.map((result, i) => {
      const points = [...new Map(parts.flatMap(part => part.reservoirResults[i].adoptedInput.rows.map(row => [row.time, { time: row.time, flow: row.inflow }]))).values()]
      const record = { id: task.key + '/inflow/' + first.reservoirs[i].key, code: task.key + '-INF-' + (i + 1),
        name: result.name + '入库过程', provider: '入流过程资料', applicableObjects: [result.name],
        timeStart: first.start, timeEnd: last.end, scaleFactor: 1, unit: 'm³/s', points, provenance: 'prototype-fixture' }
      put(record.id, record)
      return { key: first.reservoirs[i].key, name: result.name, adoption: adoption(record, 'inflow', range, result.name) }
    }) : []
    if (!direct) put(rainRecord.id, rainRecord)
    const matchedCondition = window.EngineeringArchive && EngineeringArchive.matchConditionNameByTime
      ? (EngineeringArchive.matchConditionNameByTime(first.start) || '未匹配到适用控运时期')
      : '未匹配到适用控运时期'
    return { schema: 1, provenance: 'prototype-fixture', basic: { name: task.name, event: task.event || '',
      model: 'experience', condition: matchedCondition }, stage, inputMode: direct ? 'DIRECT_INFLOW' : 'RAINFALL',
      rainfall: { source, range, region: '余姚市', adoption: direct ? null : copy, editedPoints: direct ? [] : clone(city),
        regionalMode: false, manualTotal: manual ? sum(city) : null },
      directRows, initialRows, initialEntryMode: 'manual', initialSoilState: '',
      initialOriginRows: clone(initialRows), initialSource: task.driver, initialTime: first.start,
      unified: { pattern: 'adopted-sequence', areaCoef: 1, intensityCoef: 1, evap: direct ? null : 1.5 },
      zones: direct ? [] : first.reservoirResults.map((result, i) => ({ key: first.reservoirs[i].key,
        memberKey: first.reservoirs[i].key, name: result.name + '库区', total: sum(regions[i + 1].rows),
        manualTotal: sum(regions[i + 1].rows), pattern: 'adopted-sequence', areaCoef: 1, intensityCoef: 1,
        evap: result.adoptedInput.surface.evaporation, state: 'inherit', source: rainRecord.code, reason: '' })),
      periodPlans, inputProcesses: { rain: direct ? [] : regions, evap: [], evapRegions, evapUnit: 'mm/d' } }
  }
  function register(task, dispatch) {
    const parts = dispatch.segments || [dispatch], first = parts[0], last = parts.at(-1)
    const reference = dispatch.id + '/result/v1'
    const memberRecords = first.reservoirs.map(member => {
      const points = [...new Map(parts.flatMap(part => part.reservoirResults.find(row => row.name === member.name).points.filter(row => row.time >= part.start && row.time <= part.end).map(row =>
        [row.time, { time: row.time, outflow: row.outflow }]))).values()]
      return { key: member.key, name: member.name, mode: member.mode, initial: member.start,
        outflowRef: put(reference + '/' + member.key, points), outflowPoints: points,
        peak: Math.max(...points.map(point => point.outflow)), pointsCount: points.length }
    })
    const direct = task.driver === '直接入流', rain = direct ? null : dispatch.fullSnapshot.rainfall.adoption
    const source = { task: task.key, taskNo: task.no, name: task.name, batch: dispatch.id, resultVersion: 'v1',
      scenario: 'actual', scenarioLabel: '现状工况', auditStatus: 'unreviewed', start: first.start, end: last.end,
      rainRegion: '余姚市', rainSource: rain ? rain.type : '', rainName: rain ? rain.name : '平原降雨另行采用',
      rainTotal: rain ? rain.sourceRecord.total : null, rainRef: rain ? rain.sourceId : '',
      rainfallPolicy: direct ? 'separate' : 'linked', adoptionRef: dispatch.id + '/adoption-v1', resultRef: reference,
      members: memberRecords.map(member => member.name), memberRecords,
      processQuality: 'awaiting-model-check', provenance: 'prototype-fixture', unavailableReason: '' }
    const old = data.catalog.findIndex(item => item.task === task.key && item.batch === dispatch.id && item.resultVersion === 'v1' && item.scenario === 'actual')
    if (old < 0) data.catalog.push(source)
    dispatch.sourceAdoption = clone(source)
    put(reference, source); put(source.adoptionRef, source)
  }
  Object.values(data.seed).filter(task => task.demoCheck).forEach(task => {
    task.dispatches.forEach(dispatch => {
      if (!dispatch.fullSnapshot) dispatch.fullSnapshot = snapshot(task, dispatch)
      if (dispatch.status === 'success') register(task, dispatch)
    })
    if (!task.draft && task.dispatches.length) task.draft = clone(task.dispatches.at(-1).fullSnapshot)
  })
  // 目录中的旧任务出库引用同样可解析；未留存的降雨引用仍返回 null。
  data.catalog.forEach(source => {
    source.memberRecords.forEach(member => { if (member.outflowRef && member.outflowPoints.length) put(member.outflowRef, member.outflowPoints) })
    put(source.resultRef, source)
  })
  window.ReservoirHistoryReferences = { resolve: ref => references.has(ref) ? clone(references.get(ref)) : null }
})()
