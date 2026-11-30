;(function () {
  // 任务状态按下属调度汇总（ForecastContext.taskProgress），与任务列表口径一致
  const DISPATCH_STATUS = {
    prepared: { label: '已提交', color: 'orange' },
    running: { label: '计算中', color: 'arcoblue' },
    success: { label: '计算成功', color: 'green' },
    failed: { label: '失败', color: 'red' },
  }

  const MODE_LABEL = {
    level: '水位控制',
    flow: '流量控制',
    opening: '定开度控制',
    directive: '流量指令调度',
    rule: '规则调度',
  }

  // 统计分析：由逐库成果过程提炼指标，口径依据 04 字段字典 §23.4（削峰率 D2、净入库 D3）。
  // 拦洪量（积分范围待明确）不在此推导。距汛限可纳雨量、保供天数为 2026-11-28 用户确认口径：
  //   距汛限可纳雨量 =（库容(汛限) − 库容(最高库水位)）/ 集雨面积 / 径流系数（径流系数取发起页入参）
  //   保供天数 =（库容(期末水位) − 死库容）/ 日供水能力
  // 库容由档案特征曲线（水位—库容）线性插值；缺曲线、缺档案或缺参数时不出值。
  const ANALYSIS_VOLUME_NOTE = '相邻成果点平均流量 × 时段长累加'
  const ANALYSIS_METRICS = [
    { label: '过程状态', metrics: [
      { key: 'startLevel', label: '起始水位（m）', digits: 2 },
      { key: 'endLevel', label: '期末水位（m）', digits: 2 },
      { key: 'levelChange', label: '水位变幅（m）', digits: 2, signed: true, note: '期末水位 − 起始水位，涨正落负' },
    ] },
    { label: '极值特征', metrics: [
      { key: 'maxLevel', label: '最高库水位（m）', digits: 2 },
      { key: 'minLevel', label: '最低库水位（m）', digits: 2 },
      { key: 'inflowPeak', label: '入库洪峰（m³/s）', digits: 1 },
      { key: 'outflowPeak', label: '最大出库流量（m³/s）', digits: 1 },
    ] },
    { label: '水量与削峰', metrics: [
      { key: 'inflowVolume', label: '来水量（万m³）', digits: 1, note: ANALYSIS_VOLUME_NOTE, missing: '成果过程流量缺值或不足两个点' },
      { key: 'outflowVolume', label: '累计出库水量（万m³）', digits: 1, note: ANALYSIS_VOLUME_NOTE, missing: '成果过程流量缺值或不足两个点' },
      { key: 'netVolume', label: '净入库水量（万m³）', digits: 1, note: '净入库水量 = 来水量 − 累计出库水量', missing: '来水量或累计出库水量不可计算' },
      { key: 'peakReduction', label: '削峰率（%）', digits: 1, percent: true, note: '削峰率 =（入库洪峰 − 最大出库流量）/ 入库洪峰', missing: '入库洪峰为 0 或缺失，不可计算' },
    ] },
    { label: '降雨与涨幅', metrics: [
      { key: 'areaRain', label: '库区面雨量（mm）', digits: 1, note: '本阶段统计时段内库区面雨量累计', missing: '入参快照未保存该库区降雨过程' },
      { key: 'rise1h', label: '最大1小时涨幅（m）', digits: 2, signed: true, note: '相隔 1 小时的成果点整点水位差', missing: '成果过程无相隔 1 小时的整点水位' },
      { key: 'rise3h', label: '最大3小时涨幅（m）', digits: 2, signed: true, note: '相隔 3 小时的成果点整点水位差', missing: '成果过程无相隔 3 小时的整点水位' },
      { key: 'maxRiseRate', label: '水位最大涨率（m/h）', digits: 3, signed: true, note: '相邻成果点水位差 ÷ 时长，取最大值', missing: '成果过程水位缺值或不足两个点' },
    ] },
    { label: '可纳与保供', metrics: [
      { key: 'rainToFloodLimit', label: '距汛限可纳雨量（mm）', digits: 1, note: '（库容(汛限) − 库容(最高库水位)）/ 集雨面积 / 径流系数', missing: '缺档案汛限水位、集雨面积、水位—库容曲线或径流系数' },
      { key: 'supplyDays', label: '保供天数（d）', digits: 0, note: '（库容(期末水位) − 死库容）/ 日供水能力', missing: '缺档案死库容、日供水能力或水位—库容曲线' },
    ] },
  ]

  const toNumber = (value) => (value === null || value === undefined || value === '' || !Number.isFinite(Number(value))) ? null : Number(value)
  const toTime = (point) => Date.parse(String(point.time).replace(' ', 'T'))
  const shortTime = (time) => (/^\d{4}-\d{2}-\d{2} \d{2}:\d{2}/.test(String(time)) ? String(time).slice(5) : String(time))

  function extremePoint(points, values, better) {
    let hit = -1
    values.forEach((value, index) => { if (value !== null && (hit < 0 || better(value, values[hit]))) hit = index })
    return hit < 0 ? null : { value: values[hit], time: points[hit].time }
  }

  // 水量（万m³）：相邻成果点平均流量 × 时段长累加；任一点缺值则不出合计。
  function flowVolume(times, values) {
    if (values.length < 2) return null
    let total = 0
    for (let index = 1; index < values.length; index++) {
      if (values[index] === null || values[index - 1] === null || !(times[index] > times[index - 1])) return null
      total += ((values[index] + values[index - 1]) / 2) * (times[index] - times[index - 1]) / 1e7
    }
    return total
  }

  // 最大 N 小时水位涨幅：只取恰好相隔 N 小时的成果点（整点水位差），成果步长不支持时不出值。
  function levelRise(points, times, levels, hours) {
    const indexByTime = new Map(times.map((time, index) => [time, index]))
    let rise = null
    levels.forEach((level, index) => {
      const target = Number.isFinite(times[index]) ? indexByTime.get(times[index] + hours * 3600000) : undefined
      if (level === null || target === undefined || levels[target] === null) return
      if (rise === null || levels[target] - level > rise) rise = levels[target] - level
    })
    return rise
  }

  // 水位最大涨率（m/h）：相邻成果点水位差 ÷ 时长，取最大值；任一点缺值则不出值。
  function maxRiseRate(times, levels) {
    let rate = null
    for (let index = 1; index < levels.length; index++) {
      if (levels[index] === null || levels[index - 1] === null || !(times[index] > times[index - 1])) return null
      const value = (levels[index] - levels[index - 1]) / ((times[index] - times[index - 1]) / 3600000)
      if (rate === null || value > rate) rate = value
    }
    return rate
  }

  // 库区面雨量：入参快照中该库区逐时降雨过程，按本阶段起止时间截取求和；时段左闭右开。
  function areaRain(region, start, end) {
    if (!region || !Array.isArray(region.rows) || !region.rows.length || !Number.isFinite(start) || !Number.isFinite(end)) return null
    const rows = region.rows.filter((row) => { const at = toTime(row); return Number.isFinite(at) && at >= start && at < end })
    return rows.length && rows.every((row) => toNumber(row.rainfall) !== null) ? Math.round(rows.reduce((sum, row) => sum + Number(row.rainfall), 0) * 10) / 10 : null
  }

  // 水位—库容曲线线性插值（万m³）：超出曲线范围不外推。
  function capacityAt(points, level) {
    if (!Array.isArray(points) || points.length < 2 || level === null) return null
    if (level < points[0][0] || level > points[points.length - 1][0]) return null
    for (let index = 1; index < points.length; index++) {
      if (level <= points[index][0]) {
        const [x0, y0] = points[index - 1], [x1, y1] = points[index]
        return x1 === x0 ? y1 : y0 + (y1 - y0) * (level - x0) / (x1 - x0)
      }
    }
    return points[points.length - 1][1]
  }

  // 库容（万m³）换算为集雨面上的面雨量（mm）：万m³ × 1e4 ÷ (km² × 1e6) × 1000 = 万m³ ÷ km² × 10。
  const capacityToRain = (capacity, areaKm2) => capacity / areaKm2 * 10

  const positive = (value) => value !== null && value > 0

  // 距汛限可纳雨量（mm）：最高库水位已达到或超过汛限时不给出正值，按 0 计。
  function rainToFloodLimit(name, maxLevel, runoff) {
    const record = window.EngineeringArchive ? EngineeringArchive.load().find((item) => item.type === 'reservoir' && item.name === name) : null
    const curve = window.EngineeringArchive ? EngineeringArchive.capacityCurve(name) : null
    const limit = record ? toNumber(record.floodLimitLevel) : null
    const area = record ? toNumber(record.catchmentArea) : null
    if (!curve || maxLevel === null || limit === null || !positive(area) || !positive(runoff)) return null
    const room = capacityAt(curve, limit) - capacityAt(curve, maxLevel)
    return room === null || !Number.isFinite(room) ? null : Math.max(0, Math.round(capacityToRain(room, area) / runoff * 10) / 10)
  }

  // 保供天数：按期末水位对应库容减死库容，除以日供水能力；无可供水量时按 0 计。
  function supplyDays(name, endLevel) {
    const record = window.EngineeringArchive ? EngineeringArchive.load().find((item) => item.type === 'reservoir' && item.name === name) : null
    const curve = window.EngineeringArchive ? EngineeringArchive.capacityCurve(name) : null
    const dead = record ? toNumber(record.deadCapacity) : null
    const daily = record ? toNumber(record.dailySupplyCapacity) : null
    if (!curve || endLevel === null || dead === null || !positive(daily)) return null
    const available = capacityAt(curve, endLevel)
    return available === null || !Number.isFinite(available) ? null : Math.max(0, Math.floor((available - dead) / daily))
  }

  function analyseSeries(points) {
    const times = points.map(toTime)
    const levels = points.map((point) => toNumber(point.level))
    const inflows = points.map((point) => toNumber(point.inflow))
    const outflows = points.map((point) => toNumber(point.outflow))
    const startLevel = levels.find((level) => level !== null)
    const endLevel = levels.slice().reverse().find((level) => level !== null)
    const inflowPeak = extremePoint(points, inflows, (value, best) => value > best)
    const outflowPeak = extremePoint(points, outflows, (value, best) => value > best)
    const inflowVolume = flowVolume(times, inflows)
    const outflowVolume = flowVolume(times, outflows)
    return {
      startLevel: startLevel === undefined ? null : startLevel,
      endLevel: endLevel === undefined ? null : endLevel,
      levelChange: startLevel !== undefined && endLevel !== undefined ? endLevel - startLevel : null,
      maxLevel: extremePoint(points, levels, (value, best) => value > best),
      minLevel: extremePoint(points, levels, (value, best) => value < best),
      inflowPeak,
      outflowPeak,
      inflowVolume,
      outflowVolume,
      netVolume: inflowVolume !== null && outflowVolume !== null ? inflowVolume - outflowVolume : null,
      // 削峰率=(入库洪峰−出库洪峰)/入库洪峰；入库洪峰为 0 时分母无效，不可计算。
      peakReduction: inflowPeak && outflowPeak && inflowPeak.value > 0 ? (inflowPeak.value - outflowPeak.value) / inflowPeak.value : null,
      rise1h: levelRise(points, times, levels, 1),
      rise3h: levelRise(points, times, levels, 3),
      maxRiseRate: maxRiseRate(times, levels),
    }
  }

  function formatMetric(raw, metric) {
    const value = raw && typeof raw === 'object' ? raw.value : raw
    const number = metric.percent ? value * 100 : value
    return (metric.signed && number > 0 ? '+' : '') + number.toFixed(metric.digits)
  }

  let TASKS = {}, loadError = ''
  try { TASKS = ForecastContext.waterTasks() } catch (error) { loadError = error.message }

  function queryTaskKey() {
    const key = new URLSearchParams(window.location.search).get('task')
    return key || ''
  }

  const TaskDetailPage = {
    name: 'ReservoirForecastTaskDetailPage',
    components:{ReservoirResultPanel:window.ReservoirResultPanel,ForecastInputDetail:window.ForecastInputDetail},
    data() {
      const task = TASKS[queryTaskKey()] || { key: '', no: '—', name: '未选择有效任务', status: 'draft', dispatches: [] }
      const requestedDispatch = new URLSearchParams(window.location.search).get('dispatch')
      const first = task.dispatches.find(d => d.id === requestedDispatch) || (!requestedDispatch ? task.dispatches.slice(-1)[0] : null)
      const contextError = loadError || (!task.key ? '未找到指定水库任务，请返回任务列表选择' : requestedDispatch && !first ? '指定调度不属于本任务，请重新选择调度' : '')
      return {
        narrow: innerWidth < 700,
        contextError,
        dispatchStatusMap: DISPATCH_STATUS,
        task,
        selectedDispatchId: first ? first.id : '',
        selectedSegmentKey: first && first.segments ? first.segments[0].key : '',
        chartMetric: 'level', detailTab:'inputs', selectedReservoir:'',
        // 逐库调度参数在列表「详情」弹窗中展示，列表只保留摘要列。
        reservoirColumns: [
          { title: '水库', dataIndex: 'name', width: 150 },
          { title: '调度模式', dataIndex: 'mode', width: 130 },
          { title: '起调水位', dataIndex: 'start', width: 120, align: 'right' },
          { title: '关键参数', dataIndex: 'key', minWidth: 300 },
          { title: '确认状态', dataIndex: 'state', width: 110, slotName: 'state' },
          { title: '操作', width: 90, slotName: 'action', fixed: 'right' },
        ],
        planRuleColumns: [
          { title: '水位下限（m）', dataIndex: 'min' },
          { title: '水位上限（m）', dataIndex: 'max' },
          { title: '下泄流量（m³/s）', dataIndex: 'flow' },
          { title: '预警流量（m³/s）', dataIndex: 'warning' },
        ],
        planOpeningColumns: [
          { title: '时间', dataIndex: 'time' },
          { title: '开度（m）', dataIndex: 'value' },
        ],
        planDirectiveColumns: [
          { title: '时间', dataIndex: 'time' },
          { title: '流量（m³/s）', dataIndex: 'value' },
        ],
        planVisible: false,
        planReservoir: '',
        activePlan: null,
      }
    },
    mounted() { addEventListener('resize', this.updateViewport) },
    beforeUnmount() { removeEventListener('resize', this.updateViewport) },
    computed: {
      resultMembers(){return this.rawData && this.rawData.reservoirs || []},
      inputSnapshot(){
        if(!this.selectedDispatch) return null
        const full=this.selectedDispatch.fullSnapshot
        if(!full) return this.buildInputSnapshot()
        const fallback=this.buildInputSnapshot()
        const hasPlans=full.periodPlans&&Object.keys(full.periodPlans).some(key=>(full.periodPlans[key]||[]).length)
        return {
          ...full,
          inputProcesses:(full.inputProcesses&&(full.inputProcesses.rain||[]).length)?full.inputProcesses:(fallback&&fallback.inputProcesses),
          initialRows:(full.initialRows&&full.initialRows.length)?full.initialRows:(fallback&&fallback.initialRows),
          periodPlans:hasPlans?full.periodPlans:(fallback&&fallback.periodPlans),
          stage:full.stage||(fallback&&fallback.stage),
        }
      },
      // 当前阶段（时段）的逐库调度参数，供列表「详情」弹窗读取。
      stagePlans(){
        const plans=this.inputSnapshot&&this.inputSnapshot.periodPlans
        if(!plans)return []
        const periods=window.ReservoirTaskStore?ReservoirTaskStore.periods(this.inputSnapshot.stage):[]
        const key=this.selectedSegmentKey||Object.keys(plans).find(k=>(plans[k]||[]).length&&periods.some(p=>p.key===k))
        return plans[key]||[]
      },
      planProcessRows(){
        const plan=this.activePlan
        if(!plan||!['opening','directive'].includes(plan.mode))return []
        return plan.mode==='opening'?(plan.openingRows||[]):(plan.directiveRows||[])
      },
      resultName(){return this.resultMembers.some(r=>r.name===this.selectedReservoir)?this.selectedReservoir:(this.resultMembers[0]||{}).name||''},
      // 预报模型：快照保存的是选项值，展示时转为名称（选项同发起页 forecast-create.js 的 MODEL_OPTIONS）。
      modelLabel(){
        const model=this.inputSnapshot&&this.inputSnapshot.basic&&this.inputSnapshot.basic.model
        return ({experience:'经验水文模型','improved-xinanjiang':'改进分布式新安江模型'})[model]||model||'—'
      },
      // 下垫面初值填报方式：按土壤状态带入时展示所采用的干湿度程度，人工填报保持原样。
      initialEntryLabel(){
        const snapshot=this.inputSnapshot
        if(!snapshot||snapshot.initialEntryMode!=='soil')return '人工填报'
        const state=(window.LandSurfaceInitials?LandSurfaceInitials.STATES:[]).find(item=>item.value===snapshot.initialSoilState)
        return state?state.label:'土壤状态'
      },
      // 成果页签与统计分析共用逐库过程取数口径（methods.seriesOf，含时段一致性校验）。
      // 全过程各阶段：分段调度取各阶段，不分段调度视为单一阶段。成果图与统计分析共用，不再按阶段切换。
      stageList(){
        const dispatch=this.selectedDispatch
        if(!dispatch)return []
        if(dispatch.segments)return dispatch.segments.map(seg=>({key:seg.key,label:seg.label,range:seg.range||'',segment:seg}))
        const range=this.rawData&&(this.rawData.range||this.rawData.inputs&&this.rawData.inputs.range)||this.task.timeRange||''
        return [{key:'whole',label:this.task.stage,range,segment:this.rawData}]
      },
      // 当前水库的全过程成果（各阶段拼接），供成果图使用。
      mergedResult(){ return this.mergedSeries(this.resultName) },
      // 各阶段的小时雨量序列，按阶段时间拼接为全过程，供成果图雨量柱使用。
      mergedRainSeries(){
        const lists=this.stageList.map(stage=>(stage.segment&&stage.segment.rainfallSeries)||[]).filter(list=>list.length)
        if(!lists.length)return []
        const seen=new Set()
        return lists.flat().filter(item=>{if(seen.has(item.time))return false;seen.add(item.time);return true}).sort((a,b)=>Date.parse(String(a.time).replace(' ','T'))-Date.parse(String(b.time).replace(' ','T')))
      },
      mergedObservedPoints(){
        const first=this.stageList[0]
        const last=this.stageList[this.stageList.length-1]
        const head=first&&first.segment?this.seriesInSegment(first.segment,this.resultName):null
        const tail=last&&last.segment?this.seriesInSegment(last.segment,this.resultName):null
        // 实测段只在全过程之前，取首阶段的实测；来洪期不再单独带实测段
        return head&&head.observed&&head.observed.length?head.observed:(tail&&tail.observed&&tail.observed.length?tail.observed:[])
      },
      analysisMembers(){
        const snapshot=this.inputSnapshot,rainRegions=snapshot&&snapshot.inputProcesses?snapshot.inputProcesses.rain:[]
        const runoff=snapshot&&snapshot.stage?toNumber(snapshot.stage.runoffCoefficient):null
        const result=[]
        this.stageList.forEach(stage=>{
          const segment=stage.segment
          const members=segment&&Array.isArray(segment.reservoirs)?segment.reservoirs:[]
          // 各阶段统计时段取该阶段自身时段
          const range=String(stage.range||'').match(/\d{4}-\d{2}-\d{2} \d{2}:\d{2}/g)||[]
          const start=range[0]?Date.parse(range[0].replace(' ','T')):NaN,end=range[1]?Date.parse(range[1].replace(' ','T')):NaN
          members.forEach(member=>{
            const series=this.seriesInSegment(segment,member.name)
            const stats=series.points.length?analyseSeries(series.points):null
            if(stats){
              // 库区面雨量：库区在入参快照区域中按名称匹配，兼容「××水库」「××水库库区」「××以上」三种命名。
              const short=member.name.replace(/水库$/,'')
              const region=rainRegions.find(item=>[member.name,member.name+'库区',short+'库区',short+'以上'].includes(item.name))
              stats.areaRain=areaRain(region,start,end)
              // 径流系数取本次发起入参；历史快照未保存时沿用发起页默认值 0.85（文档 S02/S05 示例值，2026-11-28 用户确认可用）。
              stats.rainToFloodLimit=rainToFloodLimit(member.name,stats.maxLevel&&stats.maxLevel.value,runoff===null?0.85:runoff)
              stats.supplyDays=supplyDays(member.name,stats.endLevel)
            }
            result.push({key:stage.key+'|'+member.name,stageKey:stage.key,stageLabel:stage.label,name:member.name,mode:member.mode||'',reason:series.reason,stats})
          })
        })
        return result
      },
      analysisReady(){ return this.analysisMembers.some(member=>member.stats) },
      analysisReason(){ const member=this.analysisMembers[0]; return member?member.reason||'暂无成果过程':'暂无参与计算水库资料' },
      // 两级表头：阶段在上、水库在下；不分段调度为单一阶段，仅显示一层库名。
      analysisColumns(){
        const metric={title:'指标',dataIndex:'label',width:220,slotName:'metricLabel'}
        const leaf=member=>({title:member.name,key:member.key,mode:member.mode,align:'right',slotName:'metricCell',titleSlotName:'memberTitle'})
        const stages=this.stageList
        if(stages.length<2)return [metric,...this.analysisMembers.map(leaf)]
        const membersOf=key=>this.analysisMembers.filter(member=>member.stageKey===key)
        return [metric,...stages.map(stage=>({title:stage.label,key:'stage-'+stage.key,children:membersOf(stage.key).map(leaf)}))]
      },
      // 叶子列数（不含分组父列），供分组标题行跨列使用。
      analysisLeafCount(){ return this.analysisColumns.reduce((sum,column)=>sum+(column.children?column.children.length:1),0) },
      analysisRows(){
        return ANALYSIS_METRICS.flatMap(group=>[{key:'group:'+group.label,group:group.label},...group.metrics.map(metric=>({
          key:metric.key,label:metric.label,note:metric.note||'',
          values:Object.fromEntries(this.analysisMembers.map(member=>{
            const raw=member.stats?member.stats[metric.key]:null
            const cell=raw===null||raw===undefined?{text:'—',reason:member.stats?metric.missing||'':member.reason}:{text:formatMetric(raw,metric),time:raw&&raw.time?shortTime(raw.time):''}
            return[member.key,cell]
          })),
        }))])
      },
      // 任务阶段时段：标注各阶段（时段）的历时，区分预泄期与来洪期/洪水期/退水期。
      stageRange() {
        const stamps = range => (String(range || '').match(/\d{4}-\d{2}-\d{2} \d{2}:\d{2}/g) || [])
        const ms = text => Date.parse(text.replace(' ', 'T'))
        const hours = span => (span % 3600000 ? (span / 3600000).toFixed(1) : String(span / 3600000))
        const dispatch = this.selectedDispatch, draft = this.task.draft
        const parts = dispatch && dispatch.segments ? dispatch.segments.map(seg => ({ label: seg.label, range: seg.range || '' }))
          : draft && draft.stage && window.ReservoirTaskStore ? ReservoirTaskStore.periods(draft.stage).map(part => ({ label: part.label, range: part.start + ' ~ ' + part.end })) : []
        if (!parts.length) {
          // 无阶段明细的调度：按任务级阶段与总历时标注。
          const label = ({ 洪水期: '洪水期', 洪水后期: '退水期' })[this.task.stage]
          const [from, to] = stamps(this.task.timeRange)
          return label && from && to ? from + ' ~ ' + to + '（' + label + ' ' + hours(ms(to) - ms(from)) + ' h）' : this.task.timeRange
        }
        const spans = parts.map(part => { const [from, to] = stamps(part.range); return from && to ? ms(to) - ms(from) : null })
        const first = stamps(parts[0].range)[0], last = stamps(parts[parts.length - 1].range)[1]
        if (!first || !last || spans.some(span => span === null)) return this.task.timeRange
        const detail = parts.map((part, index) => part.label + ' ' + hours(spans[index]) + ' h').join(' + ')
        return first + ' ~ ' + last + '（' + (parts.length > 1 ? detail + '，共 ' + hours(ms(last) - ms(first)) + ' h' : detail) + '）'
      },
      dispatchOptions() {
        return this.task.dispatches.map((d) => ({
          label: d.id + ' · ' + d.schemeVersion + ' · ' + DISPATCH_STATUS[d.status].label,
          value: d.id,
        }))
      },
      selectedDispatch() {
        return this.task.dispatches.find((d) => d.id === this.selectedDispatchId) || null
      },
      rawData() {
        if (!this.selectedDispatch) return null
        if (!this.selectedDispatch.segments) return this.selectedDispatch
        return (
          this.selectedDispatch.segments.find((s) => s.key === this.selectedSegmentKey) ||
          this.selectedDispatch.segments[0]
        )
      },
      activeData() {
        if (!this.rawData) return null
        const checked = ForecastContext.series(this.task, this.selectedDispatch, this.rawData)
        return { ...this.rawData, points: checked.points }
      },
      resultReason() { return this.rawData ? ForecastContext.series(this.task, this.selectedDispatch, this.rawData).reason : '' },
      taskStatusMeta() {
        return ForecastContext.taskProgress(this.task)
      },
      dispatchStatusMeta() {
        return this.selectedDispatch ? DISPATCH_STATUS[this.selectedDispatch.status] : DISPATCH_STATUS.prepared
      },
      activeSegmentLabel() {
        if (!this.selectedDispatch || !this.selectedDispatch.segments) return this.task.stage
        const seg = this.selectedDispatch.segments.find((s) => s.key === this.selectedSegmentKey)
        return seg ? seg.label : this.selectedDispatch.segments[0].label
      },
      chart() {
        const data = this.activeData
        if (!data || !data.points || !data.points.length) return null
        const metric = this.chartMetric
        const pts = data.points
        const values = pts.map((p) => Number(p[metric]))
        const W = 760
        const left = 62
        const right = 724
        const top = 30
        const bottom = 248
        let min = Math.min.apply(null, values)
        let max = Math.max.apply(null, values)
        if (metric === 'level') {
          min = Math.floor((min - 0.1) * 10) / 10
          max = Math.ceil((max + 0.1) * 10) / 10
        } else {
          min = 0
          max = Math.max(50, Math.ceil(max / 50) * 50)
        }
        if (max === min) max = min + 1
        const xs = pts.map((p, i) => left + ((right - left) * i) / (pts.length - 1))
        const y = (v) => bottom - ((v - min) / (max - min)) * (bottom - top)
        const linePath = values
          .map((v, i) => (i ? 'L' : 'M') + xs[i].toFixed(1) + ',' + y(v).toFixed(1))
          .join(' ')
        const areaPath =
          linePath + ' L' + xs[xs.length - 1].toFixed(1) + ',' + bottom + ' L' + xs[0].toFixed(1) + ',' + bottom + ' Z'
        const step = Math.ceil(pts.length / 6)
        const xTicks = pts
          .map((p, i) => ({ x: xs[i], label: p.t }))
          .filter((t, i) => i % step === 0 || i === pts.length - 1)
        const yTicks = []
        for (let i = 0; i <= 4; i++) {
          const v = min + ((max - min) * i) / 4
          yTicks.push({ y: y(v), label: metric === 'level' ? v.toFixed(1) : String(Math.round(v)) })
        }
        const dots = pts.map((p, i) => ({
          cx: xs[i],
          cy: y(Number(p[metric])),
          title: p.t + ' · ' + (metric === 'level' ? Number(p[metric]).toFixed(2) + ' m' : p[metric] + ' m³/s'),
        }))
        return {
          width: W,
          left,
          right,
          top,
          bottom,
          linePath,
          areaPath,
          xTicks,
          yTicks,
          dots,
          unit: metric === 'level' ? '库水位（m）' : metric === 'inflow' ? '入库流量（m³/s）' : '出库流量（m³/s）',
        }
      },
    },
    watch: {
      selectedDispatchId() {
        this.contextError = ''
        history.replaceState(null, '', ForecastContext.url('./reservoir-forecast-task-detail.html', this.task.key, this.selectedDispatchId))
        const d = this.selectedDispatch
        this.selectedSegmentKey = d && d.segments ? d.segments[0].key : ''
        this.chartMetric = 'level'
      },
    },
    methods: {
      // 逐库成果过程：成果页签与统计分析共用同一取数口径（含时段一致性校验）。
      seriesOf(name){
        if(!this.rawData)return {points:[],reason:'暂无成果'}
        const records=this.rawData.reservoirResults||[]
        const result=records.find(r=>r.name===name)
        if(result){const checked=ForecastContext.series(this.task,this.selectedDispatch,{...result,range:result.range||this.rawData.range,reservoirs:[{name}]});return {...checked,observed:result.observed||[]}}
        return ForecastContext.series(this.task,this.selectedDispatch,{...this.rawData,reservoirs:this.rawData.reservoirs||[]})
      },
      // 指定阶段的逐库过程：分段调度按阶段取，不分段调度取当前调度。
      seriesInSegment(segment,name){
        if(!segment)return this.seriesOf(name)
        const records=segment.reservoirResults||[]
        const result=records.find(r=>r.name===name)
        if(result){const checked=ForecastContext.series(this.task,this.selectedDispatch,{...result,range:result.range||segment.range,reservoirs:[{name}]});return {...checked,observed:result.observed||[]}}
        return ForecastContext.series(this.task,this.selectedDispatch,{...segment,reservoirs:segment.reservoirs||[]})
      },
      // 全过程逐库过程：各阶段首尾相接拼成一条，拼接处重复的时刻只保留一个点，后一阶段的值优先（与接续计算一致）。
      mergedSeries(name){
        const segments=this.selectedDispatch&&this.selectedDispatch.segments
        if(!segments)return this.seriesOf(name)
        const seen=new Set(),points=[]
        segments.forEach(segment=>{
          this.seriesInSegment(segment,name).points.forEach(point=>{
            const stamp=String(point.time)
            if(seen.has(stamp)){const index=points.findIndex(item=>String(item.time)===stamp);if(index>=0)points[index]=point;return}
            seen.add(stamp);points.push(point)
          })
        })
        const reason=points.length?'':(this.seriesInSegment(segments[0],name).reason||'暂无成果过程')
        return {points:points.slice().sort((a,b)=>Date.parse(String(a.time).replace(' ','T'))-Date.parse(String(b.time).replace(' ','T'))),reason}
      },
      // 统计分析分组标题行：首格横向跨满全部叶子列，其余格由表格按跨列自动隐藏。
      analysisSpan({ column, record }) {
        return record.group && column.dataIndex === 'label' ? { rowspan: 1, colspan: this.analysisLeafCount } : { rowspan: 1, colspan: 1 }
      },
      timeText(ms) {
        const date = new Date(ms)
        if (!Number.isFinite(date.getTime())) return ''
        const pad = (value) => String(value).padStart(2, '0')
        return date.getFullYear() + '-' + pad(date.getMonth() + 1) + '-' + pad(date.getDate()) + ' ' + pad(date.getHours()) + ':00'
      },
      buildStage() {
        const phase = ({ '洪水前期': 'pre', '洪水期': 'flood', '退水期': 'post' })[this.task.stage] || 'flood'
        const startTime = this.task.startTime
        const hoursMatch = String(this.task.timeRange || '').match(/(\d+)\s*h/)
        const hours = hoursMatch ? Number(hoursMatch[1]) : 48
        if (phase === 'pre') {
          const preMatch = String(this.task.timeRange || '').match(/预泄\s*(\d+)\s*h/)
          const preHours = preMatch ? Number(preMatch[1]) : 12
          return { phase, startTime, preHours, typhoonDays: Math.max(1, Math.round((hours - preHours) / 24)) }
        }
        if (phase === 'post') return { phase, startTime, recessionHours: hours }
        return { phase, startTime, floodHours: hours }
      },
      rainSeries() {
        const own = this.selectedDispatch && this.selectedDispatch.rainfallSeries
        const anyForecast = this.task.dispatches.map((item) => item.rainfallSeries).find(Boolean)
        const ownObserved = this.selectedDispatch && this.selectedDispatch.observedRainfallSeries
        const anyObserved = this.task.dispatches.map((item) => item.observedRainfallSeries).find(Boolean)
        return own || anyForecast || ownObserved || anyObserved || []
      },
      designRainRows() {
        const designs = (window.ForecastPreparationData && ForecastPreparationData.current('designs')) || []
        const design = designs.find((item) => /四明湖/.test(item.name)) || designs[0]
        if (!design || !Array.isArray(design.series) || !design.series.length) return []
        const start = new Date(String(this.task.startTime).replace(' ', 'T'))
        if (!Number.isFinite(start.getTime())) return []
        const step = Number(design.step) || 1
        return design.series.map((value, index) => ({
          time: this.timeText(start.getTime() + index * step * 3600000),
          rainfall: Number(value),
        }))
      },
      buildInputProcesses(names) {
        let city = this.rainSeries().map((row) => ({
          time: row.time,
          rainfall: Number(row.rainfall !== undefined ? row.rainfall : row.value) || 0,
        }))
        let fromDesign = false
        if (!city.length) {
          city = this.designRainRows()
          fromDesign = city.length > 0
        }
        const parts = window.ReservoirTaskStore ? ReservoirTaskStore.periods(this.buildStage()) : []
        // 设计暴雨回退时补齐至计算期末，避免过程图只覆盖前 24 小时。
        if (fromDesign && city.length) {
          const end = parts.length ? Date.parse(String(parts[parts.length - 1].end).replace(' ', 'T')) : NaN
          let last = Date.parse(String(city[city.length - 1].time).replace(' ', 'T'))
          while (Number.isFinite(end) && Number.isFinite(last) && last + 3600000 <= end) {
            last += 3600000
            city.push({ time: this.timeText(last), rainfall: 0 })
          }
        }
        // 各库区面雨量按分区面积系数折算，过程形态沿用本任务或设计暴雨的时段分配。
        const factors = { '四明湖水库': 1.07, '梁辉水库': 0.98, '陆埠水库': 1.02, '双溪口水库': 0.94 }
        const rain = [{ key: 'city', name: '余姚市', rows: city }]
        names.forEach((name, index) => {
          const factor = factors[name] || 1
          rain.push({
            key: 'reservoir-' + index,
            name,
            rows: city.map((row) => ({ time: row.time, rainfall: Number((row.rainfall * factor).toFixed(2)) })),
          })
        })
        // 统一蒸发量按阶段时段生成常值过程，口径与发起页一致。
        const start = Date.parse(String(parts.length ? parts[0].start : this.task.startTime).replace(' ', 'T'))
        const end = Date.parse(String(parts.length ? parts[parts.length - 1].end : this.task.startTime).replace(' ', 'T'))
        const evap = []
        if (Number.isFinite(start) && Number.isFinite(end) && end > start) {
          for (let at = start; at < end; at += 3600000) evap.push({ time: this.timeText(at), value: 2.4 })
          evap.push({ time: this.timeText(end), value: 2.4 })
        }
        return { rain, evap, evapUnit: 'mm/d', evapBasis: '统一蒸发输入值，按常值过程展示' }
      },
      buildInitialRows(names) {
        if (window.LandSurfaceInitials) {
          const rows = LandSurfaceInitials.createRows(names, 'humid')
          const complete = rows.length && rows.every((row) => ['wu0', 'wl0', 'wd0', 's0', 'fr0'].every((key) => row[key] !== null && row[key] !== undefined))
          if (complete) return rows
        }
        return names.map((name, index) => ({ key: 'LS' + (index + 1), engineering: name, wu0: null, wl0: null, wd0: null, s0: null, fr0: null }))
      },
      buildPlans(reservoirs, dispatch) {
        const modeMap = { '水位控制': 'level', '流量控制': 'flow', '定开度控制': 'opening', '流量指令调度': 'directive', '规则调度': 'rule' }
        const valueOf = (text, pattern) => {
          const match = String(text || '').match(pattern)
          return match ? Number(match[1]) : undefined
        }
        return (reservoirs || []).map((row, index) => {
          const mode = modeMap[row.mode] || 'level'
          const text = String(row.key || '')
          const plan = {
            key: 'plan-' + (index + 1),
            name: row.name,
            mode,
            startLevel: Number.parseFloat(row.start),
            keyParams: text,
            adjustmentReason: '沿用本调度采用的逐库参数',
          }
          if (mode === 'level') {
            plan.controlLevel = valueOf(text, /控制水位\s*([\d.]+)/)
            plan.afterFloodLevel = valueOf(text, /洪后\s*([\d.]+)/)
            plan.allowedMaxFlow = valueOf(text, /\/\s*([\d.]+)\s*m³\/s/)
          } else if (mode === 'flow') {
            plan.controlFlow = valueOf(text, /控制流量\s*([\d.]+)/)
            plan.afterFloodLevel = valueOf(text, /后期\s*([\d.]+)/)
          } else if (mode === 'rule') {
            const match = text.match(/控制水位\s*([\d.]+)\s*[–-]\s*([\d.]+)\s*m\s*\/\s*([\d.]+)/)
            plan.ruleRows = match ? [{ min: Number(match[1]), max: Number(match[2]), flow: Number(match[3]), warning: null }] : []
          } else {
            plan.warningLevel = valueOf(text, /预警水位\s*([\d.]+)/)
            plan.openingRows = []
            plan.directiveRows = []
          }
          return plan
        })
      },
      buildInputSnapshot() {
        const dispatch = this.selectedDispatch
        if (!dispatch) return null
        const reservoirs = dispatch.reservoirs || (this.rawData && this.rawData.reservoirs) || []
        const names = reservoirs.map((row) => row.name)
        const stage = this.buildStage()
        const parts = window.ReservoirTaskStore ? ReservoirTaskStore.periods(stage) : []
        const fallbackKey = parts.length ? parts[0].key : 'flood'
        const plans = this.buildPlans(reservoirs, dispatch)
        const periodPlans = {}
        const keys = dispatch.segments ? dispatch.segments.map((segment) => segment.key) : [fallbackKey]
        keys.forEach((key) => { periodPlans[key] = plans })
        return {
          inputMode: 'RAINFALL',
          basic: { model: '改进分布式新安江模型' },
          stage,
          initialEntryMode: 'soil',
          // 历史快照缺省按「偏湿润」状态带入，与 buildInitialRows 取值口径一致。
          initialSoilState: 'humid',
          initialRows: this.buildInitialRows(names),
          inputProcesses: this.buildInputProcesses(names),
          periodPlans,
        }
      },
      patternLabel(value) {
        return ({'grid-nwp':'气象网格数值预报',average:'平均',yanhua:'烟花雨型',feite:'菲特雨型',shenzhen:'深圳暴雨',lekima:'利奇马雨型'})[value] || value || '—'
      },
      openPlan(record) {
        this.planReservoir = record.name
        this.activePlan = this.stagePlans.find((p) => p.name === record.name) || null
        this.planVisible = true
      },
      planFields(p) {
        const labels = {
          startLevel: '起调水位（m）',
          controlLevel: '控制水位（m）',
          afterFloodLevel: '洪后水位（m）',
          allowedMaxFlow: '允许最大流量（m³/s）',
          warningFlow: '预警流量（m³/s）',
          controlFlow: '控制流量（m³/s）',
          warningLevel: '预警水位（m）',
          keyParams: '关键参数',
          adjustmentReason: '调整依据',
        }
        const keys = {
          level: ['startLevel', 'controlLevel', 'afterFloodLevel', 'allowedMaxFlow', 'warningFlow'],
          flow: ['startLevel', 'controlFlow', 'afterFloodLevel'],
          rule: ['startLevel', 'warningFlow'],
          opening: ['startLevel', 'warningLevel'],
          directive: ['startLevel', 'warningLevel'],
        }[p.mode] || ['startLevel']
        return [...keys, 'keyParams', 'adjustmentReason']
          .filter((k) => k !== 'keyParams' || p.keyParams)
          .map((k) => ({ label: labels[k], value: p[k] ?? '—' }))
      },
      updateViewport() { this.narrow = innerWidth < 700 },
      goList() {
        window.location.href = './forecast-tasks.html'
      },
      goResults() {
        window.location.href = ForecastContext.url('./forecast-results.html', this.task.key, this.selectedDispatchId)
      },
    },
    template: `
      <div class="rftd-page">
        <div class="rftd-topbar">
          <a-button @click="goList">
            <template #icon><icon-left /></template>返回任务列表
          </a-button>
          <span class="rftd-topbar-title">水库预报任务详情</span>
          <a-tag color="cyan" size="small">水库任务</a-tag>
          <a-tag :color="taskStatusMeta.color" size="small">{{ taskStatusMeta.label }}</a-tag>
        </div>

        <a-alert v-if="contextError" type="error" :closable="false" class="rftd-alert">{{ contextError }}</a-alert>
        <a-card class="general-card pro-page-card rftd-summary-card">
          <div class="rftd-summary-head">
            <div class="rftd-summary-title">
              <h2>{{ task.name }}</h2>
              <p>{{ task.no }} · 驱动方式 {{ task.driver }}</p>
            </div>
            <a-space class="rftd-dispatch-picker" :size="8">
              <span class="rftd-picker-label">调度</span>
              <a-select
                v-model="selectedDispatchId"
                :options="dispatchOptions"
                :style="{ width: '360px' }"
                placeholder="请选择调度"
                :disabled="!dispatchOptions.length"
              />
            </a-space>
          </div>
          <a-descriptions :column="narrow?1:3" size="medium" class="rftd-summary-desc" :label-style="{ width: '96px' }">
            <a-descriptions-item label="预报任务编号">{{ task.no }}</a-descriptions-item>
            <a-descriptions-item label="预报模型">{{ modelLabel }}</a-descriptions-item>
            <a-descriptions-item label="驱动方式">{{ task.driver }}</a-descriptions-item>
            <a-descriptions-item label="计算开始阶段">{{ task.stage }}</a-descriptions-item>
            <a-descriptions-item label="预报开始时间">{{ task.startTime }}</a-descriptions-item>
            <a-descriptions-item label="任务状态">{{ taskStatusMeta.label }}</a-descriptions-item>
            <a-descriptions-item label="阶段时段" :span="3">{{ stageRange }}</a-descriptions-item>
          </a-descriptions>
        </a-card>

        <a-card v-if="!selectedDispatch" class="general-card pro-page-card">
          <a-empty :description="task.dispatches.length ? '请选择所属调度' : '该任务尚未创建调度'" />
        </a-card>

        <template v-else>
          <a-tabs v-model:active-key="detailTab" class="rftd-detail-tabs">
          <a-tab-pane key="inputs" title="入参信息">
          <a-card v-if="activeData" class="general-card pro-page-card">
            <div class="rftd-card-head">
              <span class="rftd-card-title">阶段 / 时段及水库</span>
              <a-radio-group
                v-if="selectedDispatch.segments"
                v-model="selectedSegmentKey"
                type="button"
                size="small"
              >
                <a-radio v-for="seg in selectedDispatch.segments" :key="seg.key" :value="seg.key">{{ seg.label }}</a-radio>
              </a-radio-group>
              <span v-else class="rftd-card-meta">{{ task.stage }}</span>
            </div>
            <a-descriptions :column="narrow?1:3" size="medium" :label-style="{ width: '92px' }">
              <a-descriptions-item label="阶段">{{ activeSegmentLabel }}</a-descriptions-item>
              <a-descriptions-item label="计算时段" :span="2">{{ activeData.range || task.timeRange }}</a-descriptions-item>
            </a-descriptions>
            <a-table
              :columns="reservoirColumns"
              :data="activeData.reservoirs"
              :pagination="false"
              :bordered="false"
              :scroll="{ x: 900 }"
              row-key="name"
              class="rftd-table"
            >
              <template #state="{ record }">
                <a-tag :color="record.state === '已确认' ? 'green' : 'orange'" size="small">{{ record.state }}</a-tag>
              </template>
              <template #action="{ record }">
                <a-button type="text" size="small" @click="openPlan(record)">详情</a-button>
              </template>
            </a-table>
          </a-card>

          <a-modal
            v-model:visible="planVisible"
            :title="planReservoir + ' · 调度入参方案'"
            :width="narrow ? '96%' : 680"
            :footer="false"
            unmount-on-close
            modal-class="rftd-plan-modal"
          >
            <template v-if="activePlan">
              <a-descriptions :column="narrow ? 1 : 2" bordered>
                <a-descriptions-item label="调度参数方案名称">{{ activePlan.schemeName || '—' }}</a-descriptions-item>
                <a-descriptions-item v-for="f in planFields(activePlan)" :key="f.label" :label="f.label">{{ f.value }}</a-descriptions-item>
              </a-descriptions>
              <a-descriptions v-if="activePlan.mode === 'opening'" :column="1" bordered>
                <a-descriptions-item label="开度设施">{{ activePlan.openingTarget ? (activePlan.openingTarget.facilityName || activePlan.openingTarget.facilityId) : '—' }}</a-descriptions-item>
              </a-descriptions>
              <a-table
                v-if="activePlan.mode === 'rule' && (activePlan.ruleRows || []).length"
                :data="activePlan.ruleRows"
                :columns="planRuleColumns"
                :pagination="false"
                :scroll="{ x: 600 }"
              />
              <a-table
                v-if="planProcessRows.length"
                :data="planProcessRows"
                :columns="activePlan.mode === 'opening' ? planOpeningColumns : planDirectiveColumns"
                :pagination="{ pageSize: 6 }"
                :scroll="{ x: 400 }"
              />
            </template>
            <a-empty v-else description="该阶段未保存逐库调度参数" />
          </a-modal>

          <forecast-input-detail v-if="inputSnapshot" :snapshot="inputSnapshot">
            <template #surface>
              <a-card v-if="inputSnapshot.inputMode==='RAINFALL'" class="general-card pro-page-card">
                <div class="rftd-card-head">
                  <span class="rftd-card-title">下垫面入参</span>
                  <span class="rftd-card-meta">土壤含水量初值随任务采用状态带入</span>
                </div>
                <a-descriptions :column="narrow?1:3">
                  <a-descriptions-item label="驱动方式">降雨驱动</a-descriptions-item>
                  <a-descriptions-item label="填报方式">{{ initialEntryLabel }}</a-descriptions-item>
                </a-descriptions>
                <a-table :data="inputSnapshot.initialRows" :columns="[{title:'水库',dataIndex:'engineering',width:150},{title:'WU0 上层（mm）',dataIndex:'wu0',align:'right'},{title:'WL0 下层（mm）',dataIndex:'wl0',align:'right'},{title:'WD0 深层（mm）',dataIndex:'wd0',align:'right'},{title:'S0 自由水（mm）',dataIndex:'s0',align:'right'},{title:'FR0 产流面积',dataIndex:'fr0',align:'right'}]" :pagination="false" :scroll="{x:780}" row-key="engineering" />
              </a-card>
            </template>
          </forecast-input-detail>
          </a-tab-pane>
          <a-tab-pane key="results" title="水库预报成果">
            <a-card class="general-card pro-page-card">
              <a-tabs :active-key="resultName" @change="selectedReservoir=$event">
                <a-tab-pane v-for="member in resultMembers" :key="member.name" :title="member.name">
                  <reservoir-result-panel v-if="resultName===member.name && mergedResult.points.length" :key="member.name" :rows="mergedResult.points" :stages="stageList" :rainfall-series="mergedRainSeries" :observed-points="mergedObservedPoints" :observed-rainfall-series="(selectedDispatch && selectedDispatch.observedRainfallSeries) || (rawData && rawData.observedRainfallSeries) || []" :forecast-start="task.startTime" :engineering="member.name" :start-time="task.startTime" />
                  <a-empty v-else :description="mergedResult.reason || '该水库暂无预报成果'" />
                </a-tab-pane>
              </a-tabs>
              <a-empty v-if="!resultMembers.length" description="暂无参与计算水库资料" />
            </a-card>
          </a-tab-pane>
          <a-tab-pane key="analysis" title="统计分析">
            <a-card class="general-card pro-page-card">
              <div class="rftd-card-head">
                <span class="rftd-card-meta rftd-analysis-range">统计时段 {{ task.timeRange }}</span>
              </div>
              <a-table
                v-if="analysisReady"
                class="rftd-analysis-table"
                :columns="analysisColumns"
                :data="analysisRows"
                :span-method="analysisSpan"
                :pagination="false"
                :bordered="false"
                :scroll="{ x: 220 + analysisLeafCount * 150 }"
                row-key="key"
              >
                <template #memberTitle="{ column }">
                  <span>{{ column.title }}</span>
                  <span v-if="column.mode" class="rftd-analysis-mode">{{ column.mode }}</span>
                </template>
                <template #metricLabel="{ record }">
                  <span v-if="record.group" class="rftd-analysis-group">{{ record.group }}</span>
                  <template v-else>
                    <span>{{ record.label }}</span>
                    <a-tooltip v-if="record.note" :content="record.note"><span class="rftd-analysis-note"><icon-info-circle /></span></a-tooltip>
                  </template>
                </template>
                <template #metricCell="{ record, column }">
                  <template v-if="record.values">
                    <a-tooltip v-if="record.values[column.key].reason" :content="record.values[column.key].reason">
                      <span>—</span>
                    </a-tooltip>
                    <span v-else>{{ record.values[column.key].text }}</span>
                    <div v-if="record.values[column.key].time" class="rftd-analysis-time">{{ record.values[column.key].time }}</div>
                  </template>
                </template>
              </a-table>
              <a-empty v-else :description="analysisReason" />
            </a-card>
          </a-tab-pane>
          </a-tabs>
        </template>
      </div>
    `,
  }

  mountProPage({
    pageKey: 'forecast/tasks',
    title: '水库预报任务详情',
    pageComponent: TaskDetailPage,
    breadcrumb: true,
  })
})()
