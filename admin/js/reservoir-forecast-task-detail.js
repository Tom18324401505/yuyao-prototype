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
    // 定开度控制已全局移除
    directive: '流量指令调度',
    rule: '规则调度',
  }

  // 统计分析核心计算与分组定义位于 ReservoirAnalysis（js/reservoir-analysis.js）
  const toNumber = (value) => (value === null || value === undefined || value === '' || !Number.isFinite(Number(value))) ? null : Number(value)
  const toTime = (point) => Date.parse(String(point && point.time || point || '').replace(' ', 'T'))
  const shortTime = (time) => (/^\d{4}-\d{2}-\d{2} \d{2}:\d{2}/.test(String(time || '')) ? String(time).slice(5, 16) : String(time || ''))

  // 入库流量过程累计水量（万m³）：与统计分析「来水量」统一采用梯形积分，避免入参与统计口径偏差。
  function adoptedInflowVolume(rows) {
    const list = Array.isArray(rows) ? rows : []
    if (list.length < 2 || list.some((row) => toNumber(row.value) === null || Number(row.value) < 0)) return null
    const times = list.map(toTime)
    const values = list.map((row) => Number(row.value))
    const volume = window.ReservoirAnalysis ? ReservoirAnalysis.flowVolume(times, values) : null
    return volume === null ? null : Math.round(volume * 100) / 100
  }

  let TASKS = {}, loadError = ''
  try { TASKS = ForecastContext.waterTasks() } catch (error) { loadError = error.message }

  function queryTaskKey() {
    const key = new URLSearchParams(window.location.search).get('task')
    return key || ''
  }

  const TaskDetailPage = {
    name: 'ReservoirForecastTaskDetailPage',
    components:{ReservoirResultPanel:window.ReservoirResultPanel,ForecastInputDetail:window.ForecastInputDetail,ForecastInputSeries:window.ForecastInputSeries},
    data() {
      const task = TASKS[queryTaskKey()] || { key: '', no: '—', name: '未选择有效任务', status: 'draft', dispatches: [] }
      const requestedDispatch = new URLSearchParams(window.location.search).get('dispatch')
      const first = task.dispatches.find(d => d.id === requestedDispatch) || (!requestedDispatch ? task.dispatches.slice(-1)[0] : null)
      const contextError = loadError || (!task.key ? '未找到指定水库任务，请返回任务列表选择' : requestedDispatch && !first ? '指定调度不属于本任务，请重新选择调度' : '')
      return {
        viewportWidth: innerWidth,
        contextError,
        dispatchStatusMap: DISPATCH_STATUS,
        task,
        selectedDispatchId: first ? first.id : '',
        selectedSegmentKey: first && first.segments ? first.segments[0].key : '',
        chartMetric: 'level', detailTab: first && first.status === 'success' ? 'results' : 'inputs', selectedReservoir:'',
        directRegionKey: '',
        dispatchAdviceDrafts: {},
        // 逐库调度参数在列表「详情」弹窗中展示，列表只保留摘要列。
        reservoirColumns: [
          { title: '水库', dataIndex: 'name', width: 150 },
          { title: '调度模式', dataIndex: 'mode', width: 130 },
          { title: '起调水位', dataIndex: 'start', width: 120, align: 'right' },
          { title: '关键参数', dataIndex: 'key', minWidth: 260, slotName: 'parameters' },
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
        planStageLabel: '',
        activePlan: null,
        // 统计分析「校核比对」汇总按钮：本页弹窗展示逐项明细，不跳转成果页。
        checkModal: null,
      }
    },
    mounted() { addEventListener('resize', this.updateViewport) },
    beforeUnmount() { removeEventListener('resize', this.updateViewport) },
    computed: {
      narrow() { return this.viewportWidth < 768 },
      descCols() { return this.viewportWidth < 640 ? 1 : (this.viewportWidth < 1024 ? 2 : 3) },
      resultMembers(){return this.rawData && this.rawData.reservoirs || []},
      inputSnapshot(){
        if(!this.selectedDispatch) return null
        const full=this.selectedDispatch.fullSnapshot
        if(!full) return this.buildInputSnapshot()
        // 已提交快照按原值回看，缺项留空，不以当前资料回填历史入参。
        return {
          ...full,
          inputProcesses:full.inputProcesses||{rain:[],evap:[]},
          initialRows:full.initialRows||[],
          periodPlans:full.periodPlans||{},
        }
      },
      // 当前阶段（时段）的逐库调度参数，供列表「详情」弹窗读取。
      stagePlans(){
        const plans=this.inputSnapshot&&this.inputSnapshot.periodPlans
        if(!plans)return []
        const periods=window.ReservoirTaskStore?ReservoirTaskStore.periods(this.inputSnapshot.stage):[]
        const key=this.selectedSegmentKey||(this.rawData && this.rawData.key)||Object.keys(plans).find(k=>(plans[k]||[]).length&&periods.some(p=>p.key===k))
        return plans[key]||[]
      },
      planProcessRows(){
        const plan=this.activePlan
        if(!plan||!['opening','directive'].includes(plan.mode))return []
        return plan.mode==='opening'?(plan.openingRows||[]):(plan.directiveRows||[])
      },
      resultName(){return this.resultMembers.some(r=>r.name===this.selectedReservoir)?this.selectedReservoir:(this.resultMembers[0]||{}).name||''},
      inputSourceLabel() {
        const snapshot = this.inputSnapshot
        if (!snapshot) return '未提供'
        if (snapshot.inputMode === 'DIRECT_INFLOW') return '直接入流'
        if (this.weatherRain) return this.weatherSourceLabel
        if (this.task.demoCheck) return this.task.driver
        return ({forecast:'天气预报',manual:'人工填报',design:'设计暴雨',historical:'历史暴雨',history:'历史暴雨',event:'历史洪水资料'})[snapshot.rainfall && snapshot.rainfall.source] || '降雨驱动'
      },
      conditionLabel() {
        const snapshot = this.inputSnapshot
        const fromSnapshot = snapshot && snapshot.basic && snapshot.basic.condition
        if (fromSnapshot) return fromSnapshot
        const start = this.task && this.task.startTime
        if (start && window.EngineeringArchive && EngineeringArchive.matchConditionNameByTime) {
          return EngineeringArchive.matchConditionNameByTime(start) || '—'
        }
        return '—'
      },
      weatherRain() {
        const snapshot = this.inputSnapshot
        if (snapshot?.inputMode !== 'RAINFALL') return false
        const source = snapshot.rainfall?.source || snapshot.rainfall?.adoption?.type
        return source ? source === 'forecast' : /天气预报|宁波气象|浙江气象/.test(this.rainSourceHint)
      },
      rainSourceHint() {
        return this.selectedDispatch?.inputs?.source || this.rawData?.inputs?.source || this.inputSnapshot?.initialSource || ''
      },
      weatherSourceLabel() {
        const rain = this.inputSnapshot?.rainfall
        const copy = rain?.adoption
        const candidates = [copy?.provider, copy?.sourceRecord?.provider, rain?.weatherProvider, copy?.name, this.rainSourceHint]
        for (const candidate of candidates) {
          const text = String(candidate || '').trim()
          if (/^ningbo$/i.test(text) || (text.includes('宁波气象') && !text.includes('浙江气象'))) return '宁波气象'
          if (/^zhejiang$/i.test(text) || (text.includes('浙江气象') && !text.includes('宁波气象'))) return '浙江气象'
        }
        return '未记录气象来源'
      },
      rainKindLabel() {
        const snapshot = this.inputSnapshot
        const rainfall = snapshot && snapshot.rainfall
        const source = rainfall && (rainfall.source || (rainfall.adoption && rainfall.adoption.type))
        const mapped = ({ forecast: '天气预报', design: '设计暴雨', historical: '历史暴雨', history: '历史暴雨', 'historical-flood': '历史暴雨', event: '历史暴雨' })[source]
        if (mapped) return mapped
        const hint = this.rainSourceHint || (this.task.demoCheck ? this.task.driver : '')
        if (/设计暴雨/.test(hint)) return '设计暴雨'
        if (/历史暴雨|历史洪水/.test(hint)) return '历史暴雨'
        if (this.weatherRain || /天气预报|宁波气象|浙江气象/.test(hint)) return '天气预报'
        return ''
      },
      // 降雨来源：先标明天气预报 / 历史暴雨 / 设计暴雨，再接具体资料名。
      rainSourceText() {
        const snapshot = this.inputSnapshot
        if (!snapshot || snapshot.inputMode !== 'RAINFALL') return ''
        const kind = this.rainKindLabel
        let name = ''
        if (this.weatherRain) name = this.weatherSourceLabel
        else {
          const rainfall = snapshot.rainfall
          const adoption = rainfall && rainfall.adoption
          if (adoption && (adoption.sourceCode || adoption.name)) name = [adoption.sourceCode, adoption.name].filter(Boolean).join(' ')
          else {
            const raw = snapshot.initialSource || this.rainSourceHint || (this.task.demoCheck ? this.task.driver : '')
            name = String(raw).split('·').pop().trim()
          }
        }
        name = name.replace(/^(天气预报|历史暴雨|设计暴雨|历史洪水资料|降雨驱动)\s*/, '').trim()
        if (name === '降雨驱动' || name === '未记录气象来源' && kind !== '天气预报') name = ''
        if (kind && name && name !== kind) return kind + ' · ' + name
        return kind || name
      },
      resultProcesses() {
        return Object.fromEntries(this.stageList.map(stage => [stage.key, {
          points: this.seriesInSegment(stage.segment, this.resultName).points,
          rain: this.stageRainRows(stage, this.resultName),
        }]))
      },
      directInputRegions() {
        const snapshot = this.inputSnapshot
        if (!snapshot || snapshot.inputMode !== 'DIRECT_INFLOW') return []
        const range = String(this.rawData && this.rawData.range || this.task.timeRange).match(/\d{4}-\d{2}-\d{2} \d{2}:\d{2}/g) || []
        const stamp = value => Date.parse(String(value).replace(' ', 'T'))
        const lead = range.length === 2 ? stamp(range[0]) - 24 * 3600000 : NaN
        if (this.task.demoCheck) {
          const parts = (this.selectedDispatch && (this.selectedDispatch.segments || [this.selectedDispatch])) || []
          const names = [...new Set(parts.flatMap((segment) => (segment.reservoirResults || []).map((item) => item.name)))]
          return names.map((name) => {
            const rows = []
            const seen = new Set()
            parts.forEach((segment) => {
              const result = (segment.reservoirResults || []).find((item) => item.name === name)
              if (!result) return
              ;(result.observed || []).filter((point) => point.time < this.task.startTime).forEach((point) => {
                if (seen.has(point.time)) return
                seen.add(point.time)
                rows.push({ time: point.time, value: point.inflow })
              })
              result.adoptedInput.rows.forEach((row) => {
                if (seen.has(row.time)) return
                seen.add(row.time)
                rows.push({ time: row.time, value: row.inflow })
              })
            })
            return { key: name, name, stepHours: null, rows }
          })
        }
        return (snapshot.directRows || []).map(row => {
          const record = row.adoption && row.adoption.sourceRecord
          const factor = toNumber(record && record.scaleFactor)
          return {
            key: row.key, name: row.name,
            stepHours: record && Number(record.stepHours) > 0 ? Number(record.stepHours) : null,
            rows: (record && record.points || []).filter(point => range.length === 2 && stamp(point.time) >= lead && stamp(point.time) <= stamp(range[1])).map(point => ({
              time: point.time, value: factor !== null && toNumber(point.flow) !== null ? Number(point.flow) * factor : null,
            })),
          }
        })
      },
      // 切换调度或页签后，已选水库不在清单内时回退到首项，口径对齐区域降雨累计统计。
      activeDirectRegion() {
        const regions = this.directInputRegions
        return regions.find((region) => region.key === this.directRegionKey) || regions[0] || null
      },
      directInflowVolume() {
        const region = this.activeDirectRegion
        return region ? adoptedInflowVolume(region.rows, region.stepHours) : null
      },
      instructionByStage() {
        const plans = this.inputSnapshot && this.inputSnapshot.periodPlans || {}
        return Object.fromEntries(this.stageList.map(stage => {
          const key = stage.segment && stage.segment.key || stage.key
          const rows = plans[key] || (stage.key === 'whole' && Object.keys(plans).length === 1 ? Object.values(plans)[0] : [])
          const plan = rows.find(item => item.name === this.resultName)
          return [stage.key, plan && plan.mode === 'directive' ? plan.directiveRows || [] : []]
        }))
      },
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
      checkComparison() {
        return this.stageList.map(stage => ({
          key: stage.key,
          label: stage.label,
          members: (stage.segment?.reservoirs || []).map(member => {
            const segment = stage.segment || this.rawData
            const points = this.seriesInSegment(segment, member.name).points
            const endLimit = Date.parse(String(segment && segment.end || '').replace(' ', 'T'))
            const official = Number.isFinite(endLimit) ? points.filter((point) => Date.parse(String(point.time).replace(' ', 'T')) <= endLimit) : points
            return { name: member.name, ...ReservoirDispatchCheck.compare(segment, member.key, official) }
          }),
        }))
      },
      selectedChecks() {
        return Object.fromEntries(this.checkComparison.map(stage => [stage.key, stage.members.find(member => member.name === this.resultName)]))
      },
      // 当前水库各阶段「防洪安全与约束」详情（与统计分析页签 100% 同源）
      selectedSafety() {
        const analysis = window.ReservoirAnalysis
        if (!analysis) return {}
        const archiveList = window.EngineeringArchive ? EngineeringArchive.load() : []
        const record = archiveList.find((item) => item.type === 'reservoir' && item.name === this.resultName) || null
        const stageRangeByKey = Object.fromEntries(this.analysisStages.map((s) => [s.key, s.startText && s.endText ? (s.startText + ' ~ ' + s.endText + (s.hours ? '（' + s.hours + ' h）' : '')) : (s.range || '')]))
        return Object.fromEntries(this.analysisStages.map((stage) => {
          const entry = this.analysisMembers.find((m) => !m.isSummary && m.stageKey === stage.key && m.name === this.resultName)
          return [stage.key, entry && entry.stats ? analysis.buildSafetyDetail(entry.stats, record, stageRangeByKey[stage.key]) : null]
        }))
      },
      generatedAdvice() {
        return window.ReservoirAdviceData ? ReservoirAdviceData.generate(this.task, this.selectedDispatch) : {}
      },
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
        const existing=head&&head.observed&&head.observed.length?head.observed:(tail&&tail.observed&&tail.observed.length?tail.observed:[])
        if(existing.length)return existing
        // 无显式实测时，按起报前 24 小时生成降雨/水位/出入库衔接段
        const start=this.task.startTime
        const points=this.mergedSeries(this.resultName).points||[]
        const stamp=value=>Date.parse(String(value||'').replace(' ','T'))
        const anchor=points.find(row=>stamp(row.time)===stamp(start))||points[0]
        return window.ReservoirForecastData&&ReservoirForecastData.leadInObserved?ReservoirForecastData.leadInObserved(start,anchor):[]
      },
      mergedObservedRainfall(){
        const own=this.selectedDispatch&&this.selectedDispatch.observedRainfallSeries
        const raw=this.rawData&&this.rawData.observedRainfallSeries
        const existing=own&&own.length?own:(raw&&raw.length?raw:[])
        if(existing.length)return existing
        return window.ReservoirForecastData&&ReservoirForecastData.leadInRainfall?ReservoirForecastData.leadInRainfall(this.task.startTime):[]
      },
      // 统计分析各阶段起止时间：示范任务按原始有效依据窗口（segment.start ~ segment.end）截断，确保与四库校核比对同窗。
      analysisStages() {
        const formatSpan = (ms) => (ms % 3600000 ? (ms / 3600000).toFixed(1) : String(ms / 3600000))
        return this.stageList.map((stage) => {
          const segment = stage.segment
          const matched = String(stage.range || '').match(/\d{4}-\d{2}-\d{2} \d{2}:\d{2}/g) || []
          const startText = (this.task.demoCheck && segment && segment.start) || matched[0] || ''
          const endText = (this.task.demoCheck && segment && segment.end) || matched[1] || ''
          const startMs = startText ? Date.parse(startText.replace(' ', 'T')) : NaN
          const endMs = endText ? Date.parse(endText.replace(' ', 'T')) : NaN
          const hours = Number.isFinite(startMs) && Number.isFinite(endMs) && endMs > startMs ? formatSpan(endMs - startMs) : ''
          return { ...stage, startText, endText, startMs, endMs, hours }
        })
      },
      analysisRangeText() {
        const stages = this.analysisStages.filter((s) => s.startText && s.endText)
        if (!stages.length) return this.task.timeRange
        if (stages.length === 1) {
          const s = stages[0]
          return s.startText + ' ~ ' + s.endText + (s.hours ? '（' + s.hours + ' h）' : '')
        }
        const detail = stages.map((s) => s.label + ' ' + s.hours + ' h').join(' + ')
        return stages[0].startText + ' ~ ' + stages[stages.length - 1].endText + '（' + detail + '）'
      },
      analysisMembers(){
        const analysis = window.ReservoirAnalysis
        if (!analysis) return []
        const snapshot = this.inputSnapshot
        const isDirectInflow = Boolean(snapshot && snapshot.inputMode === 'DIRECT_INFLOW')
        const rawRunoff = snapshot && snapshot.stage ? toNumber(snapshot.stage.runoffCoefficient) : null
        const runoff = rawRunoff !== null && rawRunoff > 0 ? rawRunoff : 0.85
        const runoffSource = rawRunoff !== null && rawRunoff > 0 ? '本批入参' : '默认'
        const archiveList = window.EngineeringArchive ? EngineeringArchive.load() : []
        const plansMap = (snapshot && snapshot.periodPlans) || {}
        const checksByKey = new Map()
        if (this.task.demoCheck) {
          this.checkComparison.forEach((stage) => {
            stage.members.forEach((item) => {
              checksByKey.set(stage.key + '|' + item.name, item)
            })
          })
        }
        const result = []
        this.analysisStages.forEach((stage) => {
          const segment = stage.segment
          const members = segment && Array.isArray(segment.reservoirs) ? segment.reservoirs : []
          const stagePlanKey = plansMap[stage.key] ? stage.key : (stage.key === 'incoming' && plansMap.flood ? 'flood' : Object.keys(plansMap).find((k) => (plansMap[k] || []).length))
          const stagePlansList = stagePlanKey ? (plansMap[stagePlanKey] || []) : []
          const stageMembers = []
          members.forEach((member) => {
            const series = this.seriesInSegment(segment, member.name)
            const points = (this.task.demoCheck && Number.isFinite(stage.endMs))
              ? series.points.filter((p) => toTime(p) <= stage.endMs)
              : series.points
            const record = archiveList.find((item) => item.type === 'reservoir' && item.name === member.name) || null
            const curve = window.EngineeringArchive ? EngineeringArchive.capacityCurve(member.name) : null
            const plan = stagePlansList.find((item) => item.name === member.name) || null
            const rainRows = isDirectInflow ? [] : this.stageRainRows(stage, member.name, true)
            const stats = points.length
              ? analysis.analyseMember({
                  name: member.name,
                  points,
                  rainRows,
                  start: stage.startMs,
                  end: stage.endMs,
                  stageKey: stage.key,
                  stageLabel: stage.label,
                  isDirectInflow,
                  runoff,
                  runoffSource,
                  plan,
                  record,
                  curve,
                })
              : null
            const key = stage.key + '|' + member.name
            const entry = {
              key,
              stageKey: stage.key,
              stageLabel: stage.label,
              name: member.name,
              mode: member.mode || '',
              reason: series.reason,
              points,
              stats,
              check: checksByKey.get(key) || null,
            }
            stageMembers.push(entry)
            result.push(entry)
          })
          // 多库阶段末尾追加「联合合计」列（水量/库容相加、逐时刻叠加联合出入库洪峰、集雨面积加权面雨量）
          const jointStats = analysis.buildJointSummary(stageMembers, stage.key, stage.label, isDirectInflow)
          if (jointStats) {
            const validChecks = stageMembers.map((m) => m.check).filter(Boolean)
            const jointCheck = validChecks.length
              ? {
                  exceeded: validChecks.reduce((s, c) => s + (c.exceeded || 0), 0),
                  pending: validChecks.reduce((s, c) => s + (c.pending || 0), 0),
                  passed: validChecks.reduce((s, c) => s + (c.passed || 0), 0),
                  isSummary: true,
                }
              : null
            result.push({
              key: stage.key + '|__joint__',
              stageKey: stage.key,
              stageLabel: stage.label,
              name: '联合合计',
              mode: stageMembers.filter((m) => m.stats).length + ' 座水库',
              isSummary: true,
              reason: '',
              points: [],
              stats: jointStats,
              check: jointCheck,
            })
          }
        })
        return result
      },
      analysisReady(){ return this.analysisMembers.some(member=>member.stats||member.check) },
      analysisReason(){ const member=this.analysisMembers[0]; return member?member.reason||'暂无成果过程':'暂无参与计算水库资料' },
      // 两级表头：阶段（含历时与时段）在上、水库与联合合计在下；不分段调度仅显示一层列头。
      analysisColumns(){
        const metricWidth=this.narrow?140:210
        const metric={title:'指标',dataIndex:'label',width:metricWidth,fixed:'left',slotName:'metricLabel'}
        const leaf=member=>({
          title:member.name,
          key:member.key,
          mode:member.mode,
          isSummary:Boolean(member.isSummary),
          align:'right',
          minWidth:member.isSummary?164:156,
          slotName:'metricCell',
          titleSlotName:'memberTitle',
          cellClass:member.isSummary?'rftd-analysis-summary-col':'',
          headerCellClass:member.isSummary?'rftd-analysis-summary-col':'',
        })
        const stages=this.analysisStages
        if(stages.length<2)return [metric,...this.analysisMembers.map(leaf)]
        const membersOf=key=>this.analysisMembers.filter(member=>member.stageKey===key)
        return [
          metric,
          ...stages.map(stage=>({
            title:stage.label+(stage.hours?'（'+stage.hours+' h）':''),
            key:'stage-'+stage.key,
            children:membersOf(stage.key).map(leaf),
          })).filter(stage=>stage.children.length),
        ]
      },
      // 叶子列数（不含分组父列），供分组标题行跨列使用。
      analysisLeafCount(){ return this.analysisColumns.reduce((sum,column)=>sum+(column.children?column.children.length:1),0) },
      analysisScrollX(){ return this.analysisColumns[0].width+this.analysisMembers.length*160 },
      analysisRows(){
        const analysis = window.ReservoirAnalysis
        if (!analysis) return []
        const rows=[]
        if(this.task.demoCheck && this.analysisMembers.some(member=>!member.isSummary && member.check)){
          const checkRows = analysis.buildCheckRows(this.analysisMembers)
          if(checkRows.length){
            rows.push({key:'group:控运-规程校核',group:'控运-规程校核'})
            rows.push(...checkRows)
          }
        }
        return rows.concat(analysis.METRICS.flatMap(group=>[{key:'group:'+group.label,group:group.label},...group.metrics.map(metric=>({
          key:metric.key,label:metric.label,note:metric.note||'',
          values:Object.fromEntries(this.analysisMembers.map(member=>{
            const raw=member.stats?member.stats[metric.key]:null
            return [member.key, analysis.formatCell(raw, metric, member.stats, member.reason)]
          })),
        }))]))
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
      // 降雨起止：优先入参快照采用时段；其次区域降雨过程首末；再回退计算时段。
      rainRange() {
        const stamps = (range) => (String(range || '').match(/\d{4}-\d{2}-\d{2} \d{2}:\d{2}/g) || [])
        const join = (from, to) => from && to ? from + ' ~ ' + to : ''
        const snapshot = this.inputSnapshot
        const rain = snapshot && snapshot.rainfall
        if (rain && Array.isArray(rain.range) && rain.range.length === 2) return join(rain.range[0], rain.range[1])
        const adoption = rain && rain.adoption
        if (adoption && Array.isArray(adoption.range) && adoption.range.length === 2) return join(adoption.range[0], adoption.range[1])
        const city = snapshot && snapshot.inputProcesses && (snapshot.inputProcesses.rain || []).find((item) => item.key === 'city') || (snapshot && snapshot.inputProcesses && snapshot.inputProcesses.rain || [])[0]
        const rows = city && city.rows || []
        if (rows.length) {
          const times = rows.map((row) => row.time).filter(Boolean).sort((a, b) => Date.parse(String(a).replace(' ', 'T')) - Date.parse(String(b).replace(' ', 'T')))
          if (times.length) return join(times[0], times[times.length - 1])
        }
        const series = this.mergedRainSeries || []
        if (series.length) return join(series[0].time, series[series.length - 1].time)
        const [from, to] = stamps(this.task.timeRange)
        return join(from, to) || '—'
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
        this.detailTab = d && d.status === 'success' ? 'results' : 'inputs'
        this.chartMetric = 'level'
      },
    },
    methods: {
      openResultChecks(name, stageKey) {
        const member = this.analysisMembers.find((item) => item.name === name && item.stageKey === stageKey)
        if (!member || !member.check) return
        this.checkModal = {
          name: member.name,
          stageLabel: member.stageLabel,
          check: member.check,
        }
      },
      closeCheckModal() {
        this.checkModal = null
      },
      analysisRowClass(record) {
        if (record && record.group) return 'rftd-analysis-group-row'
        if (record && record.kind === 'check') return 'rftd-analysis-check-row'
        return ''
      },
      stageRainRows(stage, name, officialOnly) {
        if (this.inputSnapshot && this.inputSnapshot.inputMode === 'DIRECT_INFLOW') return []
        const segment = stage.segment
        const own = segment && (segment.reservoirResults || []).find(item => item.name === name)
        const input = own && own.adoptedInput
        if (input) {
          if (!input.surface) return []
          const endLimit = officialOnly && segment && segment.end ? Date.parse(String(segment.end).replace(' ', 'T')) : NaN
          return input.rows.slice(0, -1).map((row, index) => ({
            time: row.time, endTime: input.rows[index + 1].time, rainfall: toNumber(input.rows[index + 1].rainfall),
          })).filter((row) => !Number.isFinite(endLimit) || toTime(row.endTime) <= endLimit)
        }
        const snapshot = this.inputSnapshot
        const regions = snapshot && snapshot.inputProcesses && snapshot.inputProcesses.rain || []
        const short = name.replace(/水库$/, '')
        const region = regions.find(item => [name, name + '库区', short + '库区', short + '以上'].includes(item.name))
        const bounds = String(stage.range || '').match(/\d{4}-\d{2}-\d{2} \d{2}:\d{2}/g) || []
        const start = Date.parse(String((officialOnly && segment && segment.start) || bounds[0] || '').replace(' ', 'T'))
        const end = Date.parse(String((officialOnly && segment && segment.end) || bounds[1] || '').replace(' ', 'T'))
        if (region && Array.isArray(region.rows) && region.rows.length) {
          return region.rows.map(row => ({
            ...row,
            rainfall: toNumber(row.rainfall),
            endTime: row.endTime || this.timeText(toTime(row) + 3600000),
          })).filter(row => {
            const at = toTime(row)
            const stop = Date.parse(String(row.endTime).replace(' ', 'T'))
            return Number.isFinite(at) && Number.isFinite(stop) && at >= start && stop <= end
          })
        }
        const points = this.seriesInSegment(segment, name).points
        if (points.length > 1) return points.slice(1).map((row, index) => ({
          time: points[index].time, endTime: row.time, rainfall: toNumber(row.rainfall),
        }))
        return []
      },
      exportAnalysisCsv() {
        if (!window.ReservoirAnalysis || !this.analysisReady) return
        const csv = ReservoirAnalysis.buildCsv(this.analysisMembers, this.analysisRows, this.analysisStages.length >= 2)
        const blob = new Blob([csv], { type: 'text/csv;charset=utf-8' })
        const link = document.createElement('a')
        link.href = URL.createObjectURL(blob)
        const base = (this.task.name || '水库预报') + '-' + (this.selectedDispatch ? this.selectedDispatch.id : '任务') + '-统计分析.csv'
        link.download = base.replace(/[\\/:*?"<>|]/g, '_')
        link.click()
        URL.revokeObjectURL(link.href)
      },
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
        return date.getFullYear() + '-' + pad(date.getMonth() + 1) + '-' + pad(date.getDate()) + ' ' + pad(date.getHours()) + ':' + pad(date.getMinutes())
      },
      buildStage() {
        const phase = ({ '洪水前期': 'pre', '洪水期': 'flood', '洪水后期': 'post', '退水期': 'post' })[this.task.stage] || 'flood'
        const startTime = this.task.startTime
        if (this.task.demoCheck) {
          const dispatch = this.selectedDispatch
          const parts = dispatch.segments || [dispatch]
          const hours = (part) => (Date.parse(part.end.replace(' ', 'T')) - Date.parse(part.start.replace(' ', 'T'))) / 3600000
          if (phase === 'pre') return { phase, startTime, preHours: hours(parts[0]), typhoonDays: hours(parts[1]) / 24 }
          return phase === 'post' ? { phase, startTime, recessionHours: hours(parts[0]) } : { phase, startTime, floodHours: hours(parts[0]) }
        }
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
        const startText = this.task.startTime
        const start = Date.parse(String(startText).replace(' ', 'T'))
        const lead = window.ReservoirForecastData ? ReservoirForecastData.leadInRainfall(startText).filter((row) => row.time < startText) : []
        const own = this.selectedDispatch && this.selectedDispatch.rainfallSeries || []
        const end = start + 72 * 3600000
        const covers = own.length && Date.parse(String(own[own.length - 1].time).replace(' ', 'T')) >= end - 1000
        const forecast = covers ? own : (window.ReservoirForecastData ? ReservoirForecastData.forecastRain(startText, 72) : [])
        let city = lead.concat(forecast).map((row) => ({
          time: row.time,
          rainfall: Number(row.rainfall !== undefined ? row.rainfall : row.value) || 0,
        }))
        if (!city.length) city = this.designRainRows()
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
        const from = start - 24 * 3600000
        const evap = []
        if (Number.isFinite(from) && Number.isFinite(end) && end > from) {
          for (let at = from; at <= end; at += 3600000) evap.push({ time: this.timeText(at), value: 2.4 })
        }
        return { rain, evap, evapUnit: 'mm/d', evapBasis: '统一蒸发输入值，按常值过程展示' }
      },
      directHorizon(name, index) {
        const peak = Math.round(40 * (1 + index * 0.15))
        const start = this.task.startTime
        const lead = window.ReservoirForecastData ? ReservoirForecastData.leadInObserved(start, { level: 3, inflow: peak, outflow: Math.round(peak * 0.8) }).filter((point) => point.time < start) : []
        const forecast = window.ReservoirForecastData ? ReservoirForecastData.forecastRain(start, 72).map((row, hour) => {
          const shape = hour < 30 ? 0.55 + hour / 80 : Math.max(0.35, 0.9 * Math.exp(-(hour - 30) / 22))
          return { time: row.time, flow: Math.round(peak * shape) }
        }) : []
        return {
          key: name,
          name,
          adoption: { sourceRecord: { scaleFactor: 1, points: lead.map((point) => ({ time: point.time, flow: point.inflow })).concat(forecast) } },
        }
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
        const modeMap = { '水位控制': 'level', '流量控制': 'flow', '流量指令调度': 'directive', '规则调度': 'rule' }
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
        if (this.task.demoCheck) {
          const stage = this.buildStage()
          const periodPlans = Object.fromEntries((dispatch.segments || [dispatch]).map(segment => [
            segment.key,
            segment.reservoirResults.map((result, i) => {
              const input = result.adoptedInput
              const basis = segment.checkBasis[segment.reservoirs[i].key]
              const orders = input.rows.map(row => row.order)
              return {
                name: result.name, mode: 'directive', schemeName: '分时下泄过程 v1',
                startLevel: input.startLevel, warningLevel: basis.regulation.warning,
                orderRange: Math.min(...orders) + '–' + Math.max(...orders),
                directiveRows: input.rows.map(row => ({ time: row.time, value: row.order })),
                input, comparisonRows: input.rows.map((row, index) => ({
                  ...row, actual: result.points[index].outflow, resultInflow: result.points[index].inflow,
                })),
                stepHours: segment.stepHours, range: segment.range,
              }
            }),
          ]))
          const parts = dispatch.segments || [dispatch]
          const driver = parts[0].reservoirResults[0].adoptedInput.driver
          const active = this.rawData || parts[0]
          const rainByName = {}
          parts.forEach((segment) => {
            segment.reservoirResults.forEach((result) => {
              if (driver !== 'direct' && !result.adoptedInput.surface) return
              const list = rainByName[result.name] || (rainByName[result.name] = [])
              const seen = new Set(list.map((row) => row.time))
              ;(result.observed || []).filter((point) => point.time < this.task.startTime).forEach((point) => {
                if (seen.has(point.time)) return
                seen.add(point.time)
                list.push({ time: point.time, rainfall: point.rainfall == null ? 0 : point.rainfall })
              })
              result.adoptedInput.rows.forEach((row) => {
                if (seen.has(row.time)) return
                seen.add(row.time)
                list.push({ time: row.time, rainfall: row.rainfall == null ? 0 : row.rainfall })
              })
            })
          })
          const rain = Object.keys(rainByName).map((name) => ({ key: name, name: name + '库区', rows: rainByName[name] }))
          const evapRegions = Object.keys(rainByName).map((name) => {
            const sample = parts.flatMap((segment) => segment.reservoirResults).find((result) => result.name === name)
            const value = sample && sample.adoptedInput.surface ? Number(sample.adoptedInput.surface.evaporation.toFixed(2)) : 2.4
            return { key: name, name: name + '库区', rows: rainByName[name].map((row) => ({ time: row.time, value })) }
          })
          const initialRows = parts[0].reservoirResults.filter(result => result.adoptedInput.surface).map(result => ({
            engineering: result.name, ...result.adoptedInput.surface,
          }))
          return {
            inputMode: driver === 'direct' ? 'DIRECT_INFLOW' : 'RAINFALL',
            basic: { model: this.task.model }, stage, periodPlans, initialRows,
            initialEntryMode: 'manual', initialSource: this.task.driver,
            initialTime: (window.ReservoirForecastData && ReservoirForecastData.shiftHours(this.task.startTime, -24)) || active.start,
            inputProcesses: { rain, evap: [], evapRegions },
          }
        }
        const reservoirs = dispatch.reservoirs || (this.rawData && this.rawData.reservoirs) || []
        const names = reservoirs.map((row) => row.name)
        const stage = this.buildStage()
        const parts = window.ReservoirTaskStore ? ReservoirTaskStore.periods(stage) : []
        const fallbackKey = parts.length ? parts[0].key : 'flood'
        const periodPlans = {}
        if(dispatch.segments) dispatch.segments.forEach(segment => {
          periodPlans[segment.key] = this.buildPlans(segment.reservoirs || [],dispatch)
        })
        else periodPlans[fallbackKey] = this.buildPlans(reservoirs,dispatch)
        const direct = /直接入流|DIRECT/.test((dispatch.inputs && dispatch.inputs.source) || '')
        const processes = names.length ? this.buildInputProcesses(names) : { rain: [], evap: [] }
        return {
          inputMode: direct ? 'DIRECT_INFLOW' : 'RAINFALL',
          basic: { model: this.task.model || '' },
          stage,
          legacyPartial: !names.length,
          initialEntryMode: 'soil',
          initialSoilState: 'humid',
          initialTime: (window.ReservoirForecastData && ReservoirForecastData.shiftHours(this.task.startTime, -24)) || this.task.startTime,
          initialSource: dispatch.inputs && dispatch.inputs.source,
          initialRows: names.length ? this.buildInitialRows(names) : [],
          inputProcesses: processes,
          directRows: direct ? names.map((name, index) => this.directHorizon(name, index)) : [],
          periodPlans,
        }
      },
      patternLabel(value) {
        return ({'grid-nwp':'气象网格数值预报',average:'平均',yanhua:'烟花雨型',feite:'菲特雨型',shenzhen:'深圳暴雨',lekima:'利奇马雨型'})[value] || value || '—'
      },
      openPlan(record) {
        this.planReservoir = record.name
        this.planStageLabel = ''
        this.activePlan = this.stagePlans.find((p) => p.name === record.name) || null
        this.planVisible = true
      },
      openStagePlan({ name, stageKey, stageLabel }) {
        const plansMap = (this.inputSnapshot && this.inputSnapshot.periodPlans) || {}
        const key = plansMap[stageKey]
          ? stageKey
          : (stageKey === 'incoming' && plansMap.flood
            ? 'flood'
            : (this.stageList.length === 1 ? Object.keys(plansMap).find((k) => (plansMap[k] || []).length) : ''))
        const list = key ? (plansMap[key] || []) : this.stagePlans
        this.planReservoir = name || ''
        this.planStageLabel = stageLabel || ''
        this.activePlan = list.find((p) => p.name === name) || null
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
          .map((k) => ({ label: labels[k], value: this.task.demoCheck && k === 'startLevel' ? Number(p[k]).toFixed(3) : p[k] ?? '—' }))
      },
      updateViewport() { this.viewportWidth = innerWidth },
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
              <p>{{ task.no }} · {{ selectedDispatch ? selectedDispatch.resultVersion || '未提供成果' : '未提交' }}</p>
            </div>
            <a-space class="rftd-dispatch-picker" :size="8">
              <span class="rftd-picker-label">调度</span>
              <a-select
                v-model="selectedDispatchId"
                :options="dispatchOptions"
                class="rftd-dispatch-select"
                placeholder="请选择调度"
                :disabled="!dispatchOptions.length"
              />
            </a-space>
          </div>
          <a-descriptions :column="descCols" size="medium" class="rftd-summary-desc" :label-style="{ width: '96px' }">
            <a-descriptions-item label="预报模型">{{ modelLabel }}</a-descriptions-item>
            <a-descriptions-item label="入流驱动方式">{{ inputSourceLabel }}</a-descriptions-item>
            <a-descriptions-item label="控运时期">{{ conditionLabel }}</a-descriptions-item>
            <a-descriptions-item label="计算开始阶段">{{ task.stage }}</a-descriptions-item>
            <a-descriptions-item label="阶段时段" :span="descCols">{{ stageRange }}</a-descriptions-item>
            <a-descriptions-item label="降雨时段" :span="descCols">{{ rainRange }}</a-descriptions-item>
          </a-descriptions>
        </a-card>

        <a-card v-if="!selectedDispatch" class="general-card pro-page-card">
          <a-empty :description="task.dispatches.length ? '请选择所属调度' : '该任务尚未创建调度'" />
        </a-card>

        <template v-else>
          <a-tabs v-model:active-key="detailTab" class="rftd-detail-tabs">
          <a-tab-pane key="inputs" title="入参信息">
          <a-alert v-if="inputSnapshot && inputSnapshot.legacyPartial" type="info" :closable="false" class="rftd-alert">本批未保存完整入参快照，已展示留存的调度参数，其余资料待补齐。</a-alert>
          <a-card v-if="activeData" class="general-card pro-page-card">
            <div class="rftd-card-head">
              <span class="rftd-card-title">水库调度入参</span>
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
              <template #parameters="{ record }">
                <template v-if="task.demoCheck">
                  <span v-for="plan in stagePlans.filter(item => item.name === record.name)" :key="plan.name">
                    指令 {{ plan.orderRange }} m³/s · 预警水位 {{ plan.warningLevel }} m
                  </span>
                </template>
                <span v-else>{{ record.key }}</span>
              </template>
              <template #action="{ record }">
                <a-button type="text" size="small" @click="openPlan(record)">详情</a-button>
              </template>
            </a-table>
          </a-card>

          <a-card v-if="inputSnapshot && inputSnapshot.inputMode === 'DIRECT_INFLOW'" class="general-card pro-page-card">
            <div class="rftd-card-head">
              <h3 class="rftd-card-title">逐库入流过程</h3>
              <span v-if="activeDirectRegion" class="rftd-card-meta">累计入库水量 <strong>{{ directInflowVolume === null ? '—' : directInflowVolume }}</strong> 万m³</span>
            </div>
            <a-tabs
              v-if="directInputRegions.length"
              class="rftd-direct-input-tabs"
              :active-key="activeDirectRegion && activeDirectRegion.key"
              @change="directRegionKey = $event"
            >
              <a-tab-pane v-for="region in directInputRegions" :key="region.key" :title="region.name">
                <forecast-input-series v-if="region.rows.length" :rows="region.rows" field="value" label="采用入库流量" unit="m³/s" kind="line" />
                <a-empty v-else description="本批未保存该水库的入流采用过程" />
              </a-tab-pane>
            </a-tabs>
            <a-empty v-else description="本批未保存直接入流采用数据" />
          </a-card>
          <forecast-input-detail v-if="inputSnapshot" :snapshot="inputSnapshot" :rain-source="rainSourceText">
            <template #surface>
              <a-card v-if="inputSnapshot.inputMode==='RAINFALL'" class="general-card pro-page-card">
                <div class="rftd-card-head">
                  <span class="rftd-card-title">土壤墒情与下垫面初值</span>
                  <span class="rftd-card-meta">{{ inputSnapshot.initialTime || '' }}</span>
                </div>
                <a-descriptions :column="descCols">
                  <a-descriptions-item label="填报方式">{{ initialEntryLabel }}</a-descriptions-item>
                </a-descriptions>
                <a-table :data="inputSnapshot.initialRows" :columns="[{title:'水库',dataIndex:'engineering',width:150},{title:'WU0 上层（mm）',dataIndex:'wu0',align:'right'},{title:'WL0 下层（mm）',dataIndex:'wl0',align:'right'},{title:'WD0 深层（mm）',dataIndex:'wd0',align:'right'},{title:'S0 自由水（mm）',dataIndex:'s0',align:'right'},{title:'FR0 产流面积',dataIndex:'fr0',align:'right'}]" :pagination="false" :scroll="{x:780}" row-key="engineering" />
              </a-card>
            </template>
          </forecast-input-detail>
          </a-tab-pane>
          <a-tab-pane key="results" title="水库预报成果">
            <a-card class="general-card pro-page-card">
              <a-tabs class="rftd-reservoir-tabs" :active-key="resultName" @change="selectedReservoir=$event">
                <a-tab-pane v-for="member in resultMembers" :key="member.name" :title="member.name">
                  <reservoir-result-panel v-if="resultName===member.name && mergedResult.points.length"
                    ref="resultPanel"
                    :key="JSON.stringify([selectedDispatchId, member.name])"
                    :rows="mergedResult.points" :stages="stageList" :rainfall-series="mergedRainSeries"
                    :observed-points="mergedObservedPoints"
                    :observed-rainfall-series="mergedObservedRainfall"
                    :forecast-start="task.startTime" :engineering="member.name" :start-time="task.startTime"
                    :check-reports="selectedChecks" :safety-reports="selectedSafety" :demo-check="Boolean(task.demoCheck)"
                    :instruction-by-stage="instructionByStage"
                    :stage-processes="resultProcesses"
                    :input-snapshot="inputSnapshot"
                    :preferred-stage="selectedSegmentKey"
                    @select-stage="selectedSegmentKey = $event"
                    @open-plan="openStagePlan"
                    :advice-drafts="dispatchAdviceDrafts[JSON.stringify([selectedDispatchId, member.name])]"
                    :model-advice="generatedAdvice[member.name]"
                    @save-advice="dispatchAdviceDrafts[JSON.stringify([selectedDispatchId, member.name])] = $event" />
                  <a-empty v-else :description="mergedResult.reason || '该水库暂无预报成果'" />
                </a-tab-pane>
              </a-tabs>
              <a-empty v-if="!resultMembers.length" description="暂无参与计算水库资料" />
            </a-card>
          </a-tab-pane>
          <a-tab-pane key="analysis" title="统计分析">
            <a-card class="general-card pro-page-card">
              <div class="rftd-card-head">
                <span class="rftd-card-title">{{ task.demoCheck ? '统计分析与控运-规程校核' : '统计分析' }}</span>
                <div class="rftd-analysis-head-right">
                  <span class="rftd-card-meta rftd-analysis-range">统计时段 {{ analysisRangeText }}</span>
                  <a-button size="small" :disabled="!analysisReady" @click="exportAnalysisCsv">导出统计表</a-button>
                </div>
              </div>
              <a-table
                v-if="analysisReady"
                class="rftd-analysis-table"
                :columns="analysisColumns"
                :data="analysisRows"
                :span-method="analysisSpan"
                :row-class="analysisRowClass"
                :pagination="false"
                :bordered="false"
                :scroll="{ x: analysisScrollX }"
                row-key="key"
              >
                <template #memberTitle="{ column }">
                  <span :class="{ 'rftd-analysis-summary-title': column.isSummary }">{{ column.title }}</span>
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
                    <div v-if="record.kind === 'check' && record.values[column.key].kind === 'check'" class="rftd-check-cell">
                      <a-tooltip v-if="record.values[column.key].isSummary" content="各库校核项汇总；单库逐项明细请点击对应水库">
                        <span class="rftd-check-summary">
                          <span v-if="record.values[column.key].exceeded" class="rftd-check-fail">超限 {{ record.values[column.key].exceeded }}</span>
                          <span v-if="record.values[column.key].pending" class="rftd-check-pending">待核对 {{ record.values[column.key].pending }}</span>
                          <span v-if="record.values[column.key].passed" class="rftd-check-pass">通过 {{ record.values[column.key].passed }}</span>
                        </span>
                      </a-tooltip>
                      <template v-else>
                        <a-tooltip content="点击弹窗查看该库本阶段逐项校核明细">
                          <button type="button" class="rftd-check-jump"
                            :aria-label="record.values[column.key].name + ' · ' + record.values[column.key].stageLabel + ' · 超限 ' + record.values[column.key].exceeded + ' · 待核对 ' + record.values[column.key].pending + ' · 通过 ' + record.values[column.key].passed + ' · 查看明细'"
                            :aria-pressed="Boolean(checkModal && checkModal.name === record.values[column.key].name && checkModal.stageLabel === record.values[column.key].stageLabel)"
                            @click="openResultChecks(record.values[column.key].name, record.values[column.key].stageKey)">
                            <span v-if="record.values[column.key].exceeded" class="rftd-check-fail">超限 {{ record.values[column.key].exceeded }}</span>
                            <span v-if="record.values[column.key].pending" class="rftd-check-pending">待核对 {{ record.values[column.key].pending }}</span>
                            <span v-if="record.values[column.key].passed" class="rftd-check-pass">通过 {{ record.values[column.key].passed }}</span>
                          </button>
                        </a-tooltip>
                        <div v-if="record.values[column.key].issueText" class="rftd-check-issues" :class="{ 'is-pending': record.values[column.key].issueType === 'pending' }">
                          {{ record.values[column.key].issueText }}
                        </div>
                      </template>
                    </div>
                    <a-tooltip v-else-if="record.values[column.key].reason" :content="record.values[column.key].reason">
                      <span class="rftd-tone-muted">—</span>
                    </a-tooltip>
                    <a-tooltip v-else-if="record.values[column.key].tip" :content="record.values[column.key].tip">
                      <div class="rftd-analysis-cell-wrap">
                        <span :class="record.values[column.key].tone ? ('rftd-tone-' + record.values[column.key].tone) : ''">{{ record.values[column.key].text }}</span>
                        <div v-if="record.values[column.key].time" class="rftd-analysis-time">{{ record.values[column.key].time }}</div>
                        <div v-if="record.values[column.key].subText" class="rftd-analysis-sub" :class="record.values[column.key].tone ? ('rftd-tone-' + record.values[column.key].tone) : ''">{{ record.values[column.key].subText }}</div>
                      </div>
                    </a-tooltip>
                    <div v-else class="rftd-analysis-cell-wrap">
                      <span :class="record.values[column.key].tone ? ('rftd-tone-' + record.values[column.key].tone) : ''">{{ record.values[column.key].text }}</span>
                      <div v-if="record.values[column.key].time" class="rftd-analysis-time">{{ record.values[column.key].time }}</div>
                      <div v-if="record.values[column.key].subText" class="rftd-analysis-sub">{{ record.values[column.key].subText }}</div>
                    </div>
                  </template>
                </template>
              </a-table>
              <a-empty v-else :description="analysisReason" />
            </a-card>
          </a-tab-pane>
          </a-tabs>
          <a-modal
            :visible="Boolean(checkModal)"
            :title="checkModal ? (checkModal.name + ' · ' + checkModal.stageLabel + ' · 校核明细') : ''"
            :width="'min(960px, 96vw)'"
            :footer="false"
            title-align="start"
            modal-class="rftd-check-modal"
            unmount-on-close
            @cancel="closeCheckModal"
          >
            <div v-if="checkModal" class="rftd-check-modal-body">
              <div class="rftd-check-note">{{ task.demoCheck ? '校核范围为当前计算阶段。' : '本批未绑定有效的依据快照，现行档案仅供查阅。' }}</div>
              <div class="rftd-advice-table">
                <table>
                  <thead>
                    <tr>
                      <th scope="col">校核项</th>
                      <th scope="col">依据 / 本批限值</th>
                      <th scope="col">预报对比值</th>
                      <th scope="col">结论</th>
                      <th scope="col">时刻或原因</th>
                    </tr>
                  </thead>
                  <tbody>
                    <tr v-for="row in checkModal.check.rows" :key="row.name">
                      <td>{{ row.name }}</td>
                      <td>
                        <details v-if="row.source" class="rftd-source">
                          <summary>{{ row.source.label }} · {{ row.expected }}</summary>
                          <span>{{ row.source.ref }} · {{ row.source.version }}</span>
                          <span>{{ row.source.start }} 至 {{ row.source.end }}</span>
                        </details>
                        <span v-else>依据待核对</span>
                      </td>
                      <td>{{ row.actual }}</td>
                      <td :class="{ 'rftd-check-fail': row.status === '超限', 'rftd-check-pending': row.status === '待核对' }">{{ row.status }}</td>
                      <td>{{ row.note }}</td>
                    </tr>
                  </tbody>
                </table>
              </div>
            </div>
          </a-modal>
          <a-modal
            v-model:visible="planVisible"
            :title="planReservoir + (planStageLabel ? ' · ' + planStageLabel : '') + ' · 调度入参方案'"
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
