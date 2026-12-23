;(function () {
  // 与水库详情、转入预览共用同一目录，禁止再维护独立成员、版本或时间副本。
  const catalog = ReservoirForecastData.catalog
  // 原型示意：PT2 独立发起调度的采用快照。四明湖水库采用人工出库过程（导入后逐行修改第 5 点），
  // 其余水库恒定分配；用于演示平原任务列表「查看采用入参 → 查看过程」的原始值 / 采用值对照。数值不代表真实预报成果。
  const PT2_START = '2026-11-08 11:00'
  function pt2Point(hours, value) {
    const date = new Date(PT2_START.replace(' ', 'T'))
    date.setHours(date.getHours() + hours)
    const pad = (n) => String(n).padStart(2, '0')
    return { time: date.getFullYear() + '-' + pad(date.getMonth() + 1) + '-' + pad(date.getDate()) + ' ' + pad(date.getHours()) + ':' + pad(date.getMinutes()), value }
  }
  const PT2_ORIGINAL = [0, 6, 12, 18, 24, 30, 36, 42, 48].map((h, i) => pt2Point(h, 120 + i * 20))
  const PT2_ADOPTED = PT2_ORIGINAL.map((p, i) => ({ ...p, value: i === 4 ? 260 : p.value }))
  const PT2_HOURS = 48
  function pt2Stamp(hours) {
    const date = new Date(PT2_START.replace(' ', 'T'))
    date.setHours(date.getHours() + hours)
    const pad = (n) => String(n).padStart(2, '0')
    return date.getFullYear() + '-' + pad(date.getMonth() + 1) + '-' + pad(date.getDate()) + ' ' + pad(date.getHours()) + ':' + pad(date.getMinutes())
  }
  const PT2_SNAPSHOT = {
    identity: { name: '余姚城区内河独立预报', event: '2026-11 第 3 场', startTime: PT2_START, durationHours: PT2_HOURS },
    source: { independent: true, task: '', batch: '', resultVersion: 'v1', scenario: 'actual' },
    sourceAdoption: null,
    outflowRows: [
      {
        key: 'plain-reservoir-3', name: '四明湖水库', engineeringId: null, modelBoundaryRef: null, mode: 'series', hydrograph: '', override: null, unit: 'm³/s',
        evidence: '人工出库过程（Excel 导入后逐行核对）', points: PT2_ADOPTED,
        processAdoption: { id: 'pa-pt2-siminghu', source: 'file', fileName: '四明湖水库出库过程_20261108.xlsx', sheetName: '出库过程', name: '四明湖水库', unit: 'm³/s', range: { start: pt2Stamp(0), end: pt2Stamp(PT2_HOURS), hours: PT2_HOURS, legacy: false }, adoptedAt: '2026-11-08T11:20:00.000Z', originalPoints: PT2_ORIGINAL },
        processHistory: [
          { action: 'import', time: '2026-11-08T11:20:00.000Z', before: [], after: PT2_ORIGINAL, previousAdoption: null },
          { action: 'manual', time: '2026-11-08T11:32:00.000Z', before: PT2_ORIGINAL, after: PT2_ADOPTED },
        ],
      },
      { key: 'plain-reservoir-1', name: '双溪口水库', engineeringId: null, modelBoundaryRef: null, mode: 'constant', hydrograph: '', override: 140, points: [], unit: 'm³/s', evidence: '按汛期调度方案恒定控泄' },
      { key: 'plain-reservoir-2', name: '陆埠水库', engineeringId: null, modelBoundaryRef: null, mode: 'constant', hydrograph: '', override: 60, points: [], unit: 'm³/s', evidence: '按汛期调度方案恒定控泄' },
      { key: 'plain-reservoir-4', name: '梁辉水库', engineeringId: null, modelBoundaryRef: null, mode: 'constant', hydrograph: '', override: 80, points: [], unit: 'm³/s', evidence: '按汛期调度方案恒定控泄' },
      { key: 'plain-reservoir-0', name: '向家弄水库', engineeringId: null, modelBoundaryRef: null, mode: 'constant', hydrograph: '', override: 30, points: [], unit: 'm³/s', evidence: '按汛期调度方案恒定控泄' },
    ],
    plain: { rainSource: '宁波气象 11月8日11时起报', rainStart: pt2Stamp(0), rainEnd: pt2Stamp(PT2_HOURS), rainRegion: '姚江流域（全域）', rainTotal: 68.4, otherName: '上虞方向区间来水', otherValue: 32, tideStation: '澥浦潮位站', tideMode: '实测 + 天文潮预报', tideHigh: 3.28, riverLevel: 1.92, riverNote: '' },
    gates: [
      { key: 'G1', name: '蜀山大闸', holes: [{ id: 'GK-SS-01', no: 1, max: 2.0, opening: 1.2 }, { id: 'GK-SS-02', no: 2, max: 2.0, opening: 1.2 }, { id: 'GK-SS-03', no: 3, max: 2.0, opening: 1.0 }] },
      { key: 'G2', name: '丈亭闸', holes: [{ id: 'GK-ZT-01', no: 1, max: 1.6, opening: 0.8 }, { id: 'GK-ZT-02', no: 2, max: 1.6, opening: 0.6 }] },
    ],
    presetSource: { gate: {}, pump: {} },
    pumps: [
      { key: 'P1', station: '梁辉泵站', unitName: '1# 机组', flow: 15 },
      { key: 'P2', station: '梁辉泵站', unitName: '2# 机组', flow: 15 },
      { key: 'P3', station: '城区泵站', unitName: '1# 机组', flow: 8.5 },
    ],
  }
  // 原型示意数据：平原任务独立管理，来源水库仅作追溯，调度归属本任务
  const seedTasks = [
    {
      key: 'PT1',
      name: '平原河网 72h 洪水预报（现状工况）',
      event: '2026-11 第 3 场',
      startTime: '2026-11-08 09:30',
      status: 'done',
      source: { task: '四库联合 72h 洪水预报（来洪段）', batch: 'RB20261108001-01' },
      batches: [
        {
          id: 'PB20261108001-01',
          schemeVersion: '联合方案 v2.3',
          paramStatus: 'confirmed',
          calcStatus: 'success',
        },
        {
          id: 'PB20261108001-02',
          schemeVersion: '联合方案 v2.3',
          paramStatus: 'pending',
          calcStatus: 'running',
        },
      ],
    },
    {
      key: 'PT2',
      name: '余姚城区内河独立预报',
      event: '2026-11 第 3 场',
      startTime: '2026-11-08 11:00',
      status: 'running',
      source: null,
      batches: [
        {
          id: 'PB20261108002-01',
          schemeVersion: '联合方案 v2.3',
          paramStatus: 'confirmed',
          calcStatus: 'running',
        },
        {
          id: 'PB20261108002-02',
          taskKey: 'PT2',
          schemeVersion: '逐工程人工确认',
          paramStatus: 'confirmed',
          calcStatus: 'failed',
          // 示意：模型计算结束但未返回成果，按失败处理
          failReason: '模型计算已结束，未返回成果文件。可登记原调度技术重试。',
          submitTime: '2026-11-08 11:40',
          snapshot: PT2_SNAPSHOT,
        },
      ],
    },
    {
      key: 'PT3',
      name: '姚江干流设计暴雨平原预报',
      event: '2026-10 第 6 场',
      startTime: '2026-11-07 15:00',
      status: 'done',
      source: null,
      batches: [
        {
          id: 'PB20261107003-01',
          schemeVersion: '联合方案 v2.2',
          paramStatus: 'confirmed',
          calcStatus: 'success',
        },
        {
          id: 'PB20261107003-02',
          schemeVersion: '联合方案 v2.2',
          paramStatus: 'confirmed',
          calcStatus: 'failed',
        },
      ],
    },
    {
      key: 'PT4',
      name: '平原河网退水复核',
      event: '2026-11 第 2 场',
      startTime: '2026-11-06 10:20',
      status: 'failed',
      source: { task: '双溪口退水段预报', batch: 'RB20261106004-01' },
      batches: [
        {
          id: 'PB20261106004-01',
          schemeVersion: '联合方案 v2.2',
          paramStatus: 'confirmed',
          calcStatus: 'failed',
        },
      ],
    },
  ]

  const STORAGE_KEY = 'yy-plain-forecast-tasks-v1'
  const HOUR = 3600000
  const RAIN_LIBRARY = { design: 'designs', history: 'storms', 'historical-flood': 'floods' }
  const RAIN_REGION = '余姚市'
  // 平原字段字典 §24 的人工配置对象；本地行标识不是工程或模型边界 ID。
  const PLAIN_RESERVOIRS = ['向家弄水库', '双溪口水库', '陆埠水库', '四明湖水库', '梁辉水库']
  const clone = value => JSON.parse(JSON.stringify(value))
  const finite = value => (typeof value === 'number' || typeof value === 'string' && value.trim() !== '') && Number.isFinite(Number(value))
  const validRain = value => finite(value) && Number(value) >= 0
  function time(value) {
    const match = /^(\d{4})-(\d{2})-(\d{2})[ T](\d{2}):(\d{2})(?::(\d{2}))?$/.exec(String(value || ''))
    if (!match) return NaN
    const n = match.slice(1).map(value => Number(value || 0)), date = new Date(n[0],n[1]-1,n[2],n[3],n[4],n[5])
    return [date.getFullYear(),date.getMonth()+1,date.getDate(),date.getHours(),date.getMinutes(),date.getSeconds()].every((value,index)=>value===n[index]) ? date.getTime() : NaN
  }
  function stamp(value) {
    const date = new Date(value), pad = n => String(n).padStart(2,'0')
    return date.getFullYear()+'-'+pad(date.getMonth()+1)+'-'+pad(date.getDate())+' '+pad(date.getHours())+':'+pad(date.getMinutes())
  }
  function range(payload) {
    const start = time(payload.identity.startTime)
    if (!Number.isFinite(start)) return null
    const hasDuration = Object.prototype.hasOwnProperty.call(payload.identity,'durationHours')
    // 旧快照没有独立时长，只按其原结束时刻解释，不改写该快照。
    const hours = hasDuration ? (finite(payload.identity.durationHours) ? Number(payload.identity.durationHours) : NaN) : (time(payload.plain.rainEnd)-start)/HOUR
    const minutes = Math.round(hours * 60)
    if (!Number.isFinite(hours) || Math.abs(hours * 60 - minutes) > 0.000031 || minutes < 1) return null
    const end = start + minutes * 60000
    if (!Number.isFinite(new Date(end).getTime())) return null
    return {start:stamp(start),end:stamp(end),hours:minutes / 60,legacy:!hasDuration}
  }
  function sourcePeriod(item) {
    const hours = (time(item.end) - time(item.start)) / HOUR
    return range({ identity: { startTime: item.start, durationHours: hours } })
  }
  function rainTotal(rows) {
    if (!Array.isArray(rows) || !rows.length || rows.some(row => !row || !validRain(row.rainfall))) return null
    const total = rows.reduce((sum, row) => sum + Number(row.rainfall), 0)
    return Number.isFinite(total) ? Number(total.toFixed(6)) : null
  }
  function rainSnapshot(kind, name, region, rows, extra = {}) {
    return { kind, name, region, unit: 'mm', start: rows[0]?.time || '', end: rows.at(-1)?.endTime || '',
      total: rainTotal(rows), rows: clone(rows), ...extra }
  }
  function manualRain(period, previous = []) {
    const start = time(period?.start), end = time(period?.end)
    const known = new Map(previous.map(row => [row.time + '/' + row.endTime, row.rainfall]))
    const rows = []
    // 创建可填写的时间轴；改计算范围时仅保留完全重合的时段值。
    if (end > start && end - start <= 5000 * HOUR) {
      for (let cursor = start; cursor < end; cursor += HOUR) {
        const time = stamp(cursor), endTime = stamp(Math.min(cursor + HOUR, end))
        rows.push({ time, endTime, rainfall: known.get(time + '/' + endTime) ?? null })
      }
    }
    return rainSnapshot('manual', '手工录入逐时降雨', '平原河网区（全域）', rows)
  }
  // 独立发起可选的气象预报过程：按时轴生成示意面雨量，不代表真实预报发布。
  function weatherRain(period, previous = []) {
    const blank = manualRain(period, previous)
    const rows = blank.rows.map((row, index) => {
      if (previous.some(item => item.time === row.time && item.endTime === row.endTime && validRain(item.rainfall))) {
        return { ...row, rainfall: Number(previous.find(item => item.time === row.time && item.endTime === row.endTime).rainfall) }
      }
      const depth = Math.max(0, 2.8 - index * 0.12) * (index % 4 === 1 ? 1.6 : 0.85)
      return { ...row, rainfall: Number(depth.toFixed(3)) }
    })
    return rainSnapshot('weather', '气象预报', '平原河网区（全域）', rows, {
      source: { type: 'weather', provider: '宁波气象', ref: 'wx-' + (period?.start || '') },
    })
  }
  function rainIssues(rain, period) {
    if (!rain || !Array.isArray(rain.rows) || !rain.rows.length) return ['缺少完整降雨过程']
    if (!period) return ['计算时段无效，不能校验降雨覆盖']
    const issues = []
    if (rain.unit !== 'mm' || !rain.region || !['design', 'history', 'historical-flood', 'manual', 'upstream', 'weather'].includes(rain.kind)) issues.push('降雨来源、空间范围或单位无效')
    if (RAIN_LIBRARY[rain.kind] && !rain.source?.id) issues.push('缺少降雨资料采用依据')
    if (rain.kind === 'weather' && !rain.source?.ref) issues.push('缺少气象预报采用依据')
    let previousEnd = NaN
    rain.rows.forEach((row, i) => {
      const start = time(row?.time), end = time(row?.endTime)
      if (!(end > start)) issues.push('降雨过程含无效时段')
      if (i && start !== previousEnd) issues.push('降雨过程存在断档、重复或重叠')
      if ((rain.kind === 'manual' || rain.kind === 'weather') && (end - start > HOUR || i < rain.rows.length - 1 && end - start !== HOUR)) issues.push('逐时降雨须按小时填写，仅末段可不足一小时')
      previousEnd = end
    })
    const first = time(rain.rows[0]?.time), last = time(rain.rows.at(-1)?.endTime)
    if (!(first <= time(period.start) && last >= time(period.end)) || (rain.kind === 'manual' || rain.kind === 'weather') && (first !== time(period.start) || last !== time(period.end))) issues.push('降雨过程未覆盖完整计算时段')
    if (first !== time(rain.start) || last !== time(rain.end)) issues.push('降雨时段与过程不一致')
    const total = rainTotal(rain.rows)
    if (total === null) issues.push('降雨过程有缺值或无效值，不能以零补齐')
    else if (rain.total !== total) issues.push('累计雨量与降雨过程不一致')
    return [...new Set(issues)]
  }
  function libraryRain(type, record, period) {
    const dataset = type === 'historical-flood' ? record?.rainfall?.dataset : record?.dataset
    const failed = (...issues) => ({ rainfall: null, issues })
    if (!RAIN_LIBRARY[type] || !record?.id || !window.RainfallDataset) return failed('未选择可用的降雨资料')
    const status = RainfallDataset.readiness({ dataset })
    if (status.state !== 'ready') return failed(status.label + '：' + status.errors.join('；'))
    const city = dataset.regions.find(row => row?.name === RAIN_REGION)
    const durations = dataset.durations
    if (!city || !Array.isArray(city.series)) return failed('资料未提供余姚市最终区域降雨过程')
    if (!Array.isArray(durations) || !durations.length || durations.length !== city.series.length || !durations.every(d => finite(d) && Number(d) > 0)) return failed('资料时轴或区域过程不完整')
    if (!period) return failed('请先设置有效的计算时段')
    const labels = Array.isArray(dataset.times) ? dataset.times : []
    const originalTimes = labels.map(label => time(String(label || '').split('—')[0].trim()))
    const absolute = Number.isFinite(originalTimes[0])
    if ((type !== 'design' || absolute) && (originalTimes.length !== durations.length || !originalTimes.every(Number.isFinite))) return failed('历史/绝对时间资料缺少完整时轴')
    const start = time(period.start)
    let cursor = start
    let inconsistent = false
    const rows = durations.map((duration, i) => {
      const exactMinutes = Number(duration) * 60, minutes = Math.round(exactMinutes)
      if (minutes < 1 || Math.abs(exactMinutes - minutes) > 0.000031) inconsistent = true
      if (absolute && originalTimes[i] - originalTimes[0] !== cursor - start) inconsistent = true
      const next = cursor + minutes * 60000
      const row = { time: stamp(cursor), endTime: stamp(next), rainfall: city.series[i] }
      cursor = next
      return row
    })
    if (inconsistent) return failed('资料时轴含缺段或不支持的步长，不自动拉伸或补零')
    const rainfall = rainSnapshot(type, record.name || record.code || record.id, city.name, rows, {
      source: { id: record.id, code: record.code || '', updatedAt: record.updatedAt || '', regionId: city.id || '', ownerType: dataset.ownerType || '', quality: status.state },
      timeMapping: absolute ? { type: 'shift', offsetMilliseconds: start - originalTimes[0], originalStart: stamp(originalTimes[0]), originalEnd: stamp(originalTimes[0] + cursor - start) } : { type: 'relative' },
    })
    return { rainfall, issues: rainIssues(rainfall, period) }
  }
  function libraryRecords(type) {
    const kind = RAIN_LIBRARY[type]
    return kind && window.ForecastPreparationData ? ForecastPreparationData.current(kind) : []
  }
  function rainSummary(rain) {
    return { rainSource: rain?.source?.type || rain?.kind || '', rainName: rain?.name || '', rainStart: rain?.start || '',
      rainEnd: rain?.end || '', rainRegion: rain?.region || '', rainTotal: rain?.total ?? null, rainRef: rain?.source?.ref || rain?.source?.id || '' }
  }
  function processIssues(rows,start,end,valueKey) {
    if (!Array.isArray(rows) || rows.length<2) return ['过程至少需要两个时刻']
    const errors=[]
    rows.forEach((row,index)=>{
      const t=time(row?.time)
      if (!Number.isFinite(t)) errors.push('第'+(index+1)+'行时间无效')
      if (index && t<=time(rows[index-1]?.time)) errors.push('过程时间须递增且不能重复')
      if (!finite(row?.[valueKey]) || Number(row[valueKey])<0) errors.push('第'+(index+1)+'行缺值或为负数')
    })
    if (!errors.length && !(time(rows[0].time)<=time(start)&&time(rows.at(-1).time)>=time(end))) errors.push('过程未覆盖完整计算时段')
    return [...new Set(errors)]
  }
  function outflowIssues(row,period) {
    const errors=[]
    if (row.unit!=='m³/s') errors.push('出库单位必须为m³/s')
    if (row.hydrograph) errors.push('人工分配不能使用未核对的上游过程引用')
    if (!String(row.evidence||'').trim()) errors.push('缺少人工分配来源说明')
    if (row.mode==='series') {
      if (!period) errors.push('计算时段无效')
      else errors.push(...processIssues(row.points,period.start,period.end,'value'))
      if (row.processAdoption && (row.processAdoption.name!==row.name || row.processAdoption.unit!=='m³/s')) errors.push('过程采用资料与当前水库或单位不一致')
    } else if (row.mode && row.mode!=='constant') errors.push('人工分配方式无效')
    else if (!finite(row.override)||Number(row.override)<0) errors.push('恒定出库分配缺失或无效')
    return errors
  }
  function independentRows() {
    return PLAIN_RESERVOIRS.map((name, index) => ({ key: 'plain-reservoir-' + index, name, engineeringId: null, modelBoundaryRef: null, mode: 'constant', hydrograph: '', override: null, points: [], unit: 'm³/s', evidence: '' }))
  }
  function missingIndependentMembers(rows) {
    const names = new Set(rows.map(row => row.name))
    return PLAIN_RESERVOIRS.filter(name => !names.has(name))
  }
  function inputIssues(payload) {
    const errors=[],period=range(payload),p=payload.plain
    if (!period) errors.push('预报开始时间或预报时长无效')
    if (!String(payload.identity.name||'').trim()) errors.push('任务名称缺失')
    if (payload.source.independent) {
      const missing = missingIndependentMembers(payload.outflowRows)
      if (missing.length) errors.push('缺少逐库出库分配：' + missing.join('、'))
      if (new Set(payload.outflowRows.map(row=>row.key)).size!==payload.outflowRows.length || new Set(payload.outflowRows.map(row=>row.name)).size!==payload.outflowRows.length) errors.push('逐库出库对象重复')
      payload.outflowRows.forEach(row=>errors.push(...outflowIssues(row,period).map(issue=>row.name+'：'+issue)))
    }
    errors.push(...rainIssues(payload.rainfall, period))
    if ((payload.source.independent || payload.sourceAdoption?.rainfallPolicy === 'separate') && payload.rainfall?.kind === 'upstream') errors.push('请单独配置平原降雨')
    if (payload.parameters && window.PlainParameterData) {
      errors.push(...Object.values(PlainParameterData.issues(payload.parameters, period, payload.gates, payload.pumps)).flat())
      return [...new Set(errors)]
    }
    // Older stored records and standalone consumers use the legacy input fields.
    if (!String(p.otherName||'').trim()||!finite(p.otherValue)||Number(p.otherValue)<0) errors.push('其他来水名称或流量缺失/无效')
    if (!String(p.tideStation||'').trim()||!String(p.tideMode||'').trim()||!finite(p.tideHigh)) errors.push('潮位边界缺失或无效')
    if (!finite(p.riverLevel)) errors.push('河网初始水位缺失或无效')
    payload.gates.forEach(gate=>{
      if (!gate.holes.length) errors.push(gate.name+'缺少闸孔')
      gate.holes.forEach(hole=>{if(!finite(hole.opening)||Number(hole.opening)<0||finite(hole.max)&&Number(hole.opening)>Number(hole.max))errors.push(gate.name+' / '+hole.id+'开度缺失或超出范围')})
    })
    payload.pumps.forEach(pump=>{if(!finite(pump.flow)||Number(pump.flow)<0)errors.push(pump.station+' / '+pump.unitName+'排水流量缺失或无效')})
    return [...new Set(errors)]
  }
  function read() {
    const text = localStorage.getItem(STORAGE_KEY)
    if (!text) return []
    const value = JSON.parse(text)
    if (!Array.isArray(value)) throw new Error('平原任务存储格式异常，原记录已保留')
    if (value.some(item => !item || typeof item.key !== 'string' || !Array.isArray(item.batches) || !item.draft || !item.draft.identity || typeof item.draft.identity.name !== 'string' || !item.draft.source || !item.draft.plain || ['outflowRows', 'gates', 'pumps'].some(key => !Array.isArray(item.draft[key])))) throw new Error('平原任务入参格式异常，原记录已保留')
    if(value.some(item=>item.draft.outflowRows.some(row=>!row||typeof row.name!=='string'||row.mode==='series'&&!Array.isArray(row.points)||row.processAdoption&&!Array.isArray(row.processAdoption.originalPoints))))throw new Error('平原出库过程存储格式异常，原记录已保留')
    // 旧版本地记录的「已完成」为提交后的初始状态，按现行状态模型归为「已提交」
    value.forEach(item => item.batches.forEach(batch => { if (batch.calcStatus === 'completed') batch.calcStatus = 'prepared' }))
    return value
  }
  function resolveDispatch(item) {
    const seed = ReservoirForecastData.seed[item.task]
    const fromSeed = seed?.dispatches?.find(row => row.id === item.batch)
    if (fromSeed) return fromSeed
    const live = window.ReservoirTaskStore?.read?.().find(task => task.key === item.task || task.no === item.taskNo)
    return live?.dispatches?.find(row => row.id === item.batch) || null
  }
  function findSource(source) {
    syncLiveCatalog()
    const item = catalog.find(item => (item.task === source.task || item.taskNo === source.task) && item.batch === source.batch && item.resultVersion === source.resultVersion && item.scenario === source.scenario)
    if (!item) return null
    const dispatch = resolveDispatch(item)
    const adoption = dispatch?.sourceAdoption || item
    const exact = !!dispatch && (dispatch.status === 'success') && sameSource(item, adoption) && !!dispatch.fullSnapshot
    const snapshot = exact ? dispatch.fullSnapshot : null
    // 与现行水库调度对齐：inputMode 优先；目录 rainfallPolicy 次之；默认按降雨关联。
    const rainfallPolicy = snapshot?.inputMode === 'DIRECT_INFLOW' || adoption.rainfallPolicy === 'separate' || item.rainfallPolicy === 'separate' ? 'separate' : 'linked'
    const adopted = { ...clone(item), ...clone(adoption), rainfallPolicy, rainfall: rainfallPolicy === 'linked' ? upstreamRain({ ...item, ...adoption }, snapshot) : null }
    if (!dispatch) adopted.unavailableReason = '未找到对应水库调度'
    else if (dispatch.status !== 'success') adopted.unavailableReason = '所选调度尚未计算成功，不能关联'
    else if (!dispatch.fullSnapshot) adopted.unavailableReason = '上游未保存与所选成果一致的调度快照及降雨采用过程'
    else if (!sameSource(item, adoption)) adopted.unavailableReason = '未提供与所选成果版本及情景一致的成功调度'
    adopted.unavailableReason = sourceCoverageIssue(adopted)
    return adopted
  }
  // 把本地已成功且带 fullSnapshot 的水库调度登记进共用目录，字段与 DEMO 采用副本同形。
  function syncLiveCatalog() {
    if (!window.ReservoirTaskStore?.read) return
    ReservoirTaskStore.read().forEach(task => {
      ;(task.dispatches || []).forEach(dispatch => {
        if (dispatch.status !== 'success' || !dispatch.fullSnapshot || !dispatch.sourceAdoption) return
        const adoption = dispatch.sourceAdoption
        const keyMatch = item => item.task === adoption.task && item.batch === adoption.batch && item.resultVersion === adoption.resultVersion && item.scenario === adoption.scenario
        const index = catalog.findIndex(keyMatch)
        if (index < 0) catalog.push(clone(adoption))
        else catalog.splice(index, 1, clone(adoption))
        if (!ReservoirForecastData.seed[task.key]) ReservoirForecastData.seed[task.key] = clone({ ...task, dispatches: task.dispatches })
      })
    })
  }
  function prefillSource(source) {
    if (!source.task || !source.batch) return null
    const matches = catalog.filter(item => (item.task === source.task || item.taskNo === source.task) && item.batch === source.batch &&
      (!source.resultVersion || source.resultVersion === item.resultVersion) && (!source.scenario || source.scenario === item.scenario))
    return matches.length === 1 ? findSource(matches[0]) : null
  }
  function upstreamRain(item, snapshot) {
    // 成果图的雨量与旧目录累计量均不能证明本调度采用了该过程。
    const copy = snapshot?.rainfall?.adoption
    const regions = snapshot?.inputProcesses?.rain
    if (snapshot?.inputMode !== 'RAINFALL' || !copy || !item.rainRef || ![copy.id, copy.sourceId].includes(item.rainRef) || !Array.isArray(regions)) return null
    const city = regions.find(region => region?.key === 'city' && Array.isArray(region.rows))
    if (!city?.rows.length) return null
    return rainSnapshot('upstream', copy.name || item.rainName, city.name, city.rows, {
      source: { task: item.task, batch: item.batch, resultVersion: item.resultVersion, scenario: item.scenario, id: copy.sourceId, code: copy.sourceCode, ref: item.rainRef, type: copy.type, adoptionId: copy.id, adoptedAt: copy.adoptedAt, provider: copy.provider },
      regions: clone(regions),
    })
  }
  function sameSource(source, adopted) {
    return !!adopted && ['task', 'batch', 'resultVersion', 'scenario', 'adoptionRef'].every(key => source[key] === adopted[key])
  }
  // 对象键排序后比较实际内容，避免属性顺序变化触发误判；数组顺序保留业务含义。
  function signature(value) {
    const stable = item => Array.isArray(item) ? item.map(stable) : item && typeof item === 'object' ? Object.fromEntries(Object.keys(item).sort().map(key => [key, stable(item[key])])) : item
    return JSON.stringify(stable(value))
  }
  function sourceRows(item) {
    return (item.memberRecords || []).filter(Boolean).map(member => ({ key: item.task + ':' + member.key, memberKey: member.key, name: member.name,
      mode: 'linked', hydrograph: member.outflowRef, override: null, unit: 'm³/s', evidence: item.batch + ' / ' + item.resultVersion + ' / ' + item.adoptionRef,
      start: item.start, end: item.end, points: (member.outflowPoints || []).map(row => ({ time: row?.time, value: row?.outflow })) }))
  }
  function linkedOutflowIssues(row, period) {
    if (!row?.hydrograph || !period) return ['未提供逐库出库过程或完整计算时段']
    return processIssues(row.points, period.start, period.end, 'value')
  }
  function sourceCoverageIssue(item) {
    if (!item) return '未找到对应水库调度、成果版本及情景'
    if (item.unavailableReason) return item.unavailableReason
    const period = sourcePeriod(item)
    if (!period) return '上游未提供完整计算时段'
    const members = item.memberRecords
    if (!Array.isArray(item.members) || !item.members.length || !Array.isArray(members) || members.some(row => !row?.key || !row.name) || new Set(members.map(row => row.key)).size !== members.length || new Set(members.map(row => row.name)).size !== members.length || signature(item.members.slice().sort()) !== signature(members.map(row => row.name).sort())) return '上游未提供完整的逐库出库对象'
    const missing = sourceRows(item).flatMap(row => {
      const issues = linkedOutflowIssues(row, period)
      return issues.length ? [row.name + '（' + issues.join('；') + '）'] : []
    })
    if (missing.length) return '上游出库过程缺项：' + missing.join('、')
    if (item.rainfallPolicy !== 'separate') {
      const issues = rainIssues(item.rainfall, period)
      const source = item.rainfall?.source
      if (source && ['task', 'batch', 'resultVersion', 'scenario'].some(key => source[key] !== item[key])) issues.push('降雨采用依据与所选调度不一致')
      if (issues.length) return '上游实际采用降雨缺项：' + issues.join('；')
    }
    return ''
  }
  function linkedIssue(payload) {
    if (payload.source.independent) return ''
    const adopted = payload.sourceAdoption
    if (!sameSource(payload.source, adopted)) return '缺少本次来源采用副本，请重新核对来源'
    const coverage = sourceCoverageIssue(adopted)
    if (coverage) return coverage
    if (payload.source.adoptionSignature !== signature(adopted)) return '来源采用依据与副本不一致，请重新核对'
    const period = range(payload)
    if (!period || time(period.end) !== time(adopted.end)) return '引用计算时段与采用副本不一致，不能局部覆盖来源'
    const rainMatches = adopted.rainfallPolicy === 'separate' || signature(payload.rainfall) === signature(adopted.rainfall)
    if (payload.identity.startTime !== adopted.start || !rainMatches || signature(payload.outflowRows) !== signature(sourceRows(adopted))) return '引用输入与采用副本不一致，不能局部覆盖来源'
    return ''
  }
  function fingerprint(payload) {
    const identity={...payload.identity};delete identity.name
    const plain={...payload.plain};delete plain.riverNote
    return signature({identity,source:payload.source,plain,rainfall:payload.rainfall,parameters:payload.parameters,outflowRows:payload.outflowRows.map(row=>({key:row.key,name:row.name,unit:row.unit,mode:row.mode||'constant',hydrograph:row.hydrograph,override:row.mode==='series'?null:row.override,points:row.points||[]})),gates:payload.gates,pumps:payload.pumps})
  }
  function persist(payload, taskKey, submit, round) {
    payload = clone(payload)
    if (payload.parameters && window.PlainParameterData) payload.parameters = PlainParameterData.snapshot(payload.parameters)
    if (payload.source.mode && payload.source.mode !== (payload.source.independent ? 'independent' : 'linked')) throw new Error('计算工况与来源不一致')
    if (payload.rainfall || submit) Object.assign(payload.plain, rainSummary(payload.rainfall))
    const issue = linkedIssue(payload)
    if (issue) throw new Error(issue)
    if (submit) {const errors=inputIssues(payload);if(errors.length)throw new Error(errors[0])}
    const records = read()
    let task = taskKey ? records.find(item => item.key === taskKey) : null
    if (taskKey && !task) { const original=seedTasks.find(item=>item.key===taskKey); if(original){task=clone(original);records.unshift(task)} }
    if (taskKey && !task) throw new Error('平原任务不存在，不能另建任务代替保存')
    const inputSignature=fingerprint(payload)
    if(submit&&round&&task){const previous=task.batches.find(batch=>batch.triggerRound===round);if(previous){if(previous.inputSignature!==inputSignature)throw new Error('同一轮输入已变化，请重新发起调度');return clone(task)}}
    if (task && task.batches.some(batch=>batch.snapshot)) {
      const baseline = task.batches.filter(batch=>batch.snapshot).slice(-1)[0].snapshot
      if (!baseline.source.independent && payload.source.independent) throw new Error('已关联任务请通过更换来源更新入参')
      const sourceChanged = !payload.source.independent && (baseline.source.independent || ['task', 'batch', 'resultVersion', 'scenario', 'adoptionRef', 'adoptionSignature'].some(key => baseline.source[key] !== payload.source[key]))
      if (baseline.plain.riverLevel !== payload.plain.riverLevel) throw new Error('河网初始工况变化须新建平原任务')
      if (baseline.parameters?.waterLevels && signature(baseline.parameters.waterLevels) !== signature(payload.parameters?.waterLevels)) throw new Error('河网起报水位变化须新建平原任务')
      if (baseline.identity.event!==payload.identity.event) throw new Error('洪水场次变化须新建平原任务')
      if (!sourceChanged && signature(range(baseline)&&{start:range(baseline).start,end:range(baseline).end})!==signature(range(payload)&&{start:range(payload).start,end:range(payload).end})) throw new Error('计算时段变化须新建平原任务')
      if (!sourceChanged && baseline.rainfall && signature(baseline.rainfall) !== signature(payload.rainfall)) throw new Error('固定降雨输入变化须新建平原任务')
    }
    if (!task) {
      const suffix = crypto.randomUUID().slice(0, 8).toUpperCase()
      task = { key: 'PT-' + suffix, no: 'PL-' + suffix, batches: [] }
      records.unshift(task)
    }
    task.name = payload.identity.name.trim()
    task.event = payload.identity.event
    task.startTime = payload.identity.startTime
    const period=range(payload)
    task.timeRange=period?period.start+' ~ '+period.end:'—'
    task.source = payload.source.independent ? null : clone(payload.source)
    task.draft = clone(payload)
    task.updatedAt = new Date().toISOString()
    if (submit) {
      const id = task.no + '-' + String(task.batches.length + 1).padStart(2, '0')
      task.batches.push({ id, taskKey: task.key, schemeVersion: '逐工程人工确认', paramStatus: 'confirmed', calcStatus: 'prepared', submitTime: new Date().toISOString(), triggerRound:round||crypto.randomUUID(),inputSignature,snapshot: clone(payload) })
      task.status = 'done'
    } else if (!task.batches.length) task.status = 'draft'
    localStorage.setItem(STORAGE_KEY, JSON.stringify(records))
    return clone(task)
  }
  window.PlainForecastData = { catalog, seedTasks, STORAGE_KEY, clone, read, findSource, prefillSource, sameSource, signature, sourceRows, sourcePeriod, sourceCoverageIssue, linkedOutflowIssues, linkedIssue, persist, range, processIssues, outflowIssues, independentRows, missingIndependentMembers, inputIssues, fingerprint, libraryRecords, libraryRain, manualRain, weatherRain, rainTotal, rainIssues, rainSummary }
})()
