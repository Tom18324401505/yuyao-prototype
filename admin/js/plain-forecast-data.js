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
  const clone = value => JSON.parse(JSON.stringify(value))
  const empty = value => value === null || value === undefined || value === ''
  const finite = value => !empty(value) && Number.isFinite(Number(value))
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
    const hours = hasDuration ? (finite(payload.identity.durationHours) ? Number(payload.identity.durationHours) : NaN) : (time(payload.plain.rainEnd)-start)/3600000
    if (!Number.isFinite(hours) || Math.abs(hours*60-Math.round(hours*60))>0.00000001) return null
    const end = start + hours*3600000
    if (!(hours > 0) || !Number.isFinite(end) || !Number.isFinite(new Date(end).getTime())) return null
    return {start:stamp(start),end:stamp(end),hours,legacy:!hasDuration}
  }
  function processIssues(rows,start,end,valueKey) {
    if (!Array.isArray(rows) || rows.length<2) return ['过程至少需要两个时刻']
    const errors=[]
    rows.forEach((row,index)=>{
      const t=time(row.time)
      if (!Number.isFinite(t)) errors.push('第'+(index+1)+'行时间无效')
      if (index && t<=time(rows[index-1].time)) errors.push('过程时间须递增且不能重复')
      if (!finite(row[valueKey]) || Number(row[valueKey])<0) errors.push('第'+(index+1)+'行缺值或为负数')
    })
    if (!errors.length && (time(rows[0].time)>time(start)||time(rows[rows.length-1].time)<time(end))) errors.push('过程未覆盖完整计算时段')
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
  function inputIssues(payload) {
    const errors=[],period=range(payload),p=payload.plain
    if (!period) errors.push('预报开始时间或预报时长无效')
    if (!String(payload.identity.name||'').trim()) errors.push('任务名称缺失')
    if (payload.source.independent) {
      if (!payload.outflowRows.length) errors.push('逐库出库分配为空')
      if (new Set(payload.outflowRows.map(row=>row.key)).size!==payload.outflowRows.length || new Set(payload.outflowRows.map(row=>row.name)).size!==payload.outflowRows.length) errors.push('逐库出库对象重复')
      payload.outflowRows.forEach(row=>errors.push(...outflowIssues(row,period).map(issue=>row.name+'：'+issue)))
      if (!p.rainSource || !finite(p.rainTotal)||Number(p.rainTotal)<0) errors.push('本地降雨来源或累计量缺失')
    }
    if (!Number.isFinite(time(p.rainStart))||!Number.isFinite(time(p.rainEnd))||time(p.rainEnd)<=time(p.rainStart)) errors.push('降雨时段无效')
    else if (period && (time(p.rainStart)>time(period.start)||time(p.rainEnd)<time(period.end))) errors.push('降雨资料未覆盖完整计算时段')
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
  function findSource(source) {
    return catalog.find(item => (item.task === source.task || item.taskNo === source.task) && item.batch === source.batch && item.resultVersion === source.resultVersion && item.scenario === source.scenario) || null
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
    return item.memberRecords.map(member => ({ key: item.task + ':' + member.key, name: member.name, hydrograph: member.outflowRef, override: null, unit: 'm³/s', evidence: item.batch + ' / ' + item.resultVersion + ' / ' + item.adoptionRef, start: item.start, end: item.end }))
  }
  function linkedIssue(payload) {
    if (payload.source.independent) return ''
    const adopted = payload.sourceAdoption
    if (!sameSource(payload.source, adopted)) return '缺少本次来源采用副本，请重新核对来源'
    if (!Array.isArray(adopted.memberRecords) || !adopted.memberRecords.length || !adopted.start || !adopted.end || (adopted.rainfallPolicy !== 'separate' && !adopted.rainRef)) return '来源采用副本内容不完整，请重新核对来源'
    if (adopted.unavailableReason) return adopted.unavailableReason
    if (payload.source.adoptionSignature !== signature(adopted)) return '来源采用依据与副本不一致，请重新核对'
    if (Object.prototype.hasOwnProperty.call(payload.identity,'durationHours') && (!range(payload)||time(range(payload).end)!==time(adopted.end))) return '引用计算时段与采用副本不一致，不能局部覆盖来源'
    const rainMatches = adopted.rainfallPolicy === 'separate' || (payload.plain.rainSource === adopted.rainSource && payload.plain.rainName === adopted.rainName && payload.plain.rainStart === adopted.start && payload.plain.rainEnd === adopted.end && payload.plain.rainTotal === adopted.rainTotal && payload.plain.rainRef === adopted.rainRef && payload.plain.rainRegion === adopted.rainRegion)
    if (payload.identity.startTime !== adopted.start || !rainMatches || signature(payload.outflowRows) !== signature(sourceRows(adopted))) return '引用输入与采用副本不一致，不能局部覆盖来源'
    if (adopted.rainfallPolicy === 'separate' && (!payload.plain.rainSource || !finite(payload.plain.rainTotal) || Number(payload.plain.rainTotal) < 0)) return '请单独补齐平原降雨来源及累计面雨量'
    return ''
  }
  function fingerprint(payload) {
    const identity={...payload.identity};delete identity.name
    const plain={...payload.plain};delete plain.riverNote
    return signature({identity,source:payload.source,plain,outflowRows:payload.outflowRows.map(row=>({key:row.key,name:row.name,unit:row.unit,mode:row.mode||'constant',hydrograph:row.hydrograph,override:row.mode==='series'?null:row.override,points:row.mode==='series'?row.points:[]})),gates:payload.gates,pumps:payload.pumps})
  }
  function persist(payload, taskKey, submit, round) {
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
      const sourceChanged = ['task', 'batch', 'resultVersion', 'scenario', 'adoptionRef', 'adoptionSignature'].some(key => baseline.source[key] !== payload.source[key])
      if (baseline.plain.riverLevel !== payload.plain.riverLevel) throw new Error('河网初始工况变化须新建平原任务')
      if (baseline.identity.event!==payload.identity.event) throw new Error('洪水场次变化须新建平原任务')
      if (!sourceChanged && signature(range(baseline)&&{start:range(baseline).start,end:range(baseline).end})!==signature(range(payload)&&{start:range(payload).start,end:range(payload).end})) throw new Error('计算时段变化须新建平原任务')
      const rainFields = ['rainSource', 'rainStart', 'rainEnd', 'rainTotal', 'rainRegion']
      if (!sourceChanged && (baseline.identity.startTime !== payload.identity.startTime || rainFields.some(key => baseline.plain[key] !== payload.plain[key]))) throw new Error('固定起报或降雨输入变化须新建平原任务')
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
  window.PlainForecastData = { catalog, seedTasks, STORAGE_KEY, clone, read, findSource, sameSource, signature, sourceRows, linkedIssue, persist, range, processIssues, outflowIssues, inputIssues, fingerprint }
})()
