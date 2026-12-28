;(function () {
  // 水库发起原型：任务固定输入与每次调度采用参数独立保存，不调用真实模型。
  const STORAGE_KEY = 'yy-water-forecast-tasks-v1'
  const clone = value => JSON.parse(JSON.stringify(value))
  const empty = value => value === null || value === undefined || value === ''
  const finite = value => !empty(value) && Number.isFinite(Number(value))
  const time = value => {
    const match = /^(\d{4})-(\d{2})-(\d{2})[ T](\d{2}):(\d{2})(?::(\d{2}))?$/.exec(String(value || ''))
    if (!match) return NaN
    const values = match.slice(1).map(v=>Number(v || 0))
    const date = new Date(values[0],values[1]-1,values[2],values[3],values[4],values[5])
    const actual = [date.getFullYear(),date.getMonth()+1,date.getDate(),date.getHours(),date.getMinutes(),date.getSeconds()]
    return actual.every((v,index)=>v===values[index]) ? date.getTime() : NaN
  }
  const labelMap = { pre: '预泄期', flood: '来洪期', post: '退水期' }
  const modes = { level: '水位控制', flow: '流量控制', directive: '流量指令调度', rule: '规则调度' }
  function stamp(ms) {
    const date = new Date(ms)
    const pad = value => String(value).padStart(2, '0')
    return date.getFullYear() + '-' + pad(date.getMonth() + 1) + '-' + pad(date.getDate()) + ' ' + pad(date.getHours()) + ':' + pad(date.getMinutes())
  }
  function signature(value) {
    const stable = v => Array.isArray(v) ? v.map(stable) : v && typeof v === 'object' ? Object.fromEntries(Object.keys(v).sort().map(key => [key, stable(v[key])])) : v
    return JSON.stringify(stable(value))
  }
  function periods(stage) {
    const start = time(stage.startTime)
    if (!Number.isFinite(start)) return []
    if(stage.calculationEndTime && stage.timeBasis!=='duration'){
      const end=time(stage.calculationEndTime)
      if(!Number.isFinite(end)||end<=start)return[]
      if(stage.phase==='pre'){const mid=start+Number(stage.preHours)*3600000;if(!finite(stage.preHours)||mid<=start||mid>=end)return[];return[{key:'pre',label:'预泄期',start:stamp(start),end:stamp(mid)},{key:'flood',label:'来洪期',start:stamp(mid),end:stamp(end),continuation:true}]}
      return ['flood','post'].includes(stage.phase)?[{key:stage.phase,label:stage.phase==='flood'?'洪水期':'退水期',start:stamp(start),end:stamp(end)}]:[]
    }
    if (stage.phase === 'pre') {
      if (!finite(stage.preHours) || !finite(stage.typhoonDays) || !(Number(stage.preHours) > 0) || !(Number(stage.typhoonDays) > 0)) return []
      const mid = start + Number(stage.preHours) * 3600000
      return [{ key: 'pre', label: '预泄期', start: stamp(start), end: stamp(mid) }, { key: 'flood', label: '来洪期', start: stamp(mid), end: stamp(mid + Number(stage.typhoonDays) * 86400000), continuation: true }]
    }
    const hours = stage.phase === 'flood' ? stage.floodHours : stage.phase === 'post' ? stage.recessionHours : null
    return finite(hours) && Number(hours) > 0 ? [{ key: stage.phase, label: stage.phase === 'flood' ? '洪水期' : '退水期', start: stamp(start), end: stamp(start + Number(hours) * 3600000) }] : []
  }
  function processIssues(rows, start, end, valueKey) {
    if (!Array.isArray(rows) || rows.length < 2) return ['过程至少需要两个采样点']
    const errors = []
    rows.forEach((row, index) => {
      const at = time(row.time)
      if (!Number.isFinite(at)) errors.push('第' + (index + 1) + '行时间无效')
      if (index && at <= time(rows[index - 1].time)) errors.push('过程时间须递增且不能重复')
      if (!finite(row[valueKey]) || Number(row[valueKey]) < 0) errors.push('第' + (index + 1) + '行缺值或为负数')
    })
    if (!errors.length && (time(rows[0].time) > time(start) || time(rows[rows.length - 1].time) < time(end))) errors.push('过程未覆盖本阶段完整时段')
    return [...new Set(errors)]
  }
  function planIssues(plan, period) {
    const errors = []
    const number = (key, label, nonnegative) => {
      if (!finite(plan[key]) || nonnegative && Number(plan[key]) < 0) errors.push(label + '缺失或无效')
    }
    if (!modes[plan.mode]) return ['调度模式无效']
    if (!period.continuation) number('startLevel', '起调水位')
    if (plan.mode === 'level') {
      number('controlLevel', '控制水位'); number('afterFloodLevel', '洪后水位')
      if(!empty(plan.allowedMaxFlow))number('allowedMaxFlow', '允许最大流量', true)
      number('warningFlow', '预警流量', true)
    } else if (plan.mode === 'flow') {
      number('controlFlow', '控制流量', true); number('afterFloodLevel', '后期控制水位')
    } else if (plan.mode === 'opening' || plan.mode === 'directive') {
      number('warningLevel', '预警水位')
      if (plan.mode === 'opening' && (!plan.openingTarget || !plan.openingTarget.facilityId || plan.openingTarget.engineeringId !== plan.engineeringId || plan.openingTarget.unit !== 'm' || !plan.openingTarget.sourceSnapshot || plan.openingTarget.sourceSnapshot.structureId !== plan.openingTarget.facilityId)) errors.push('缺少本库泄洪设施及米制开度单位')
      errors.push(...processIssues(plan.mode === 'opening' ? plan.openingRows : plan.directiveRows, period.start, period.end, 'value'))
    } else {
      number('warningFlow', '预警流量', true)
      if (!Array.isArray(plan.ruleRows) || !plan.ruleRows.length) errors.push('规则区间为空')
      else {
        const rules = plan.ruleRows
        rules.forEach((row, index) => {
          if (!finite(row.min) || !finite(row.max) || !finite(row.flow) || Number(row.flow) < 0 || Number(row.min) >= Number(row.max)) errors.push('第' + (index + 1) + '条规则缺项或下限不小于上限')
        })
        if (!errors.length) {
          const sorted = rules.slice().sort((a, b) => Number(a.min) - Number(b.min))
          if (sorted.some((row, index) => index && Number(row.min) < Number(sorted[index - 1].max))) errors.push('规则区间重叠；相邻端点相等允许，区间为左闭右开')
        }
      }
    }
    // 复用单工程方案或场景参数后，页面不展示方案关联与版本，仅要求填写调度参数方案名称
    if (plan.schemeAdoption && !String(plan.schemeName || '').trim()) errors.push('调度参数方案名称缺失')
    return errors
  }
  function read() {
    const raw = localStorage.getItem(STORAGE_KEY)
    if (!raw) return []
    const records = JSON.parse(raw)
    if (!Array.isArray(records) || records.some(t => !t || typeof t.key !== 'string' || !t.draft || !t.draft.basic || !t.draft.stage || !t.draft.periodPlans || !Array.isArray(t.dispatches))) throw new Error('水库任务存储格式异常，原记录已保留')
    // 旧版本地记录的「已完成」为提交后的初始状态，按现行状态模型归为「已提交」
    records.forEach(t => t.dispatches.forEach(d => { if (d.status === 'completed') d.status = 'prepared' }))
    return records
  }
  function sourceOptions(type, name) {
    if (type === 'forecast') return [{ id: 'sample-ningbo-20261108', code: 'NB-20261108-08', name: '宁波气象 11月8日08时起报', provider: '宁波气象', start: '2026-11-08 08:00', end: '2026-11-15 08:00', reference: 'sample:ningbo:2026110808', updatedAt: '2026-11-08 08:00' }]
    const kind = { design: 'designs', history: 'storms', 'historical-flood': 'floods', inflow: 'inflows' }[type]
    if (!kind) return []
    return ForecastPreparationData.current(kind).filter(record => type !== 'inflow' || ForecastPreparationData.appliesTo(record, name))
  }
  function adopt(record, type, range, region) {
    return { id: crypto.randomUUID(), adoptedAt: new Date().toISOString(), type, sourceId: record.id, sourceCode: record.code, name: record.name, provider: record.provider || record.source || '数据准备', range: clone(range || []), region: region || record.region || '', sourceRecord: clone(record), sourceSignature: signature(record), quality: type === 'forecast' ? 'awaiting-provider' : 'local-check' }
  }
  // 资料中保存的最终区域降雨数据集：设计暴雨 / 历史暴雨在 record.dataset，历史洪水在 record.rainfall.dataset。
  function adoptedDataset(record) {
    if (!record) return null
    return (record.rainfall && record.rainfall.dataset) || record.dataset || null
  }
  // 降雨类资料能否供预报采用：只有「可复用」的完整区域数据集才可复制，缺输入 / 待重算 / 校核异常的只作提示。
  function rainReadiness(record) {
    if (!window.RainfallDataset) return null
    if (record.type === 'flood' || record.rainfall) return record.rainfall && record.rainfall.dataset ? RainfallDataset.readiness({ dataset: record.rainfall.dataset }) : { state: 'none', label: '无降雨资料', errors: ['该档案未保存降雨资料'] }
    return record.dataset ? RainfallDataset.readiness(record) : { state: 'missing', label: '缺输入', errors: ['缺少完整区域降雨过程'] }
  }
  // 复制最终区域过程的采用副本：余姚市与各库区过程须与所采用数据集的最终区域过程一致；
  // 时间按采用开始时间平移，数据集历时须覆盖采用时段；缺区域时不按总量和雨型自动生成。
  function datasetIssues(payload, rain, copy) {
    const dataset = adoptedDataset(copy.sourceRecord)
    const regions = payload.inputProcesses && payload.inputProcesses.rain
    if (!dataset || !Array.isArray(dataset.regions) || !dataset.regions.length) return ['降雨采用副本缺少最终区域数据集，请重新采用']
    const errors = []
    const span = (dataset.durations || []).reduce((sum, value) => sum + Number(value || 0), 0) * 3600000
    const need = time(rain.range[1]) - time(rain.range[0])
    if (!(span > 0) || span < need - 60000) errors.push('所采用降雨资料的历时不足以覆盖采用时段，不自动拉伸或补零')
    const normal = name => String(name || '').replace(/水库|库区|以上/g, '').trim()
    const find = name => dataset.regions.find(region => normal(region.name) === normal(name))
    if (!find('余姚市')) errors.push('所采用降雨资料缺少余姚市的区域过程')
    if (!regions || regions.length !== (payload.zones || []).length + 1) errors.push('缺少各区降雨过程')
    else {
      regions.forEach(region => {
        const zone = payload.zones.find(item => item.key === region.key)
        const hit = find(region.key === 'city' ? '余姚市' : zone && zone.name)
        if (!hit || !(hit.series || []).length) { errors.push(region.name + '在所采用资料中没有最终区域过程，请移除该水库或改用其他资料'); return }
        const rows = region.rows || []
        if (rows.length !== hit.series.length || rows.some((row, index) => !finite(row.rainfall) || Number(row.rainfall) < 0 || Math.abs(Number(row.rainfall) - Number(hit.series[index])) > 1e-9)) errors.push(region.name + '降雨过程与所采用资料的区域过程不一致')
      })
      if (window.ForecastInputProcesses && signature(ForecastInputProcesses.build(payload).rain) !== signature(regions)) errors.push('各区降雨过程与所采用的数据集不一致')
    }
    return errors
  }
  function inputIssues(payload, scope) {
    const errors = [], parts = periods(payload.stage), first = parts[0], last = parts[parts.length - 1]
    if (!parts.length) return ['起报时间或阶段时长无效']
    const rows = payload.periodPlans[first.key] || []
    const names = rows.map(p => p.name).sort()
    const initials = (payload.initialRows || []).map(r => r.engineering).sort()
    if (signature(names) !== signature(initials)) errors.push('调度成员与初值工程不一致')
    if (payload.inputMode === 'RAINFALL') {
      const rain = payload.rainfall, copy = rain.adoption, adopted = !!(copy && copy.datasetAdoption)
      if (scope !== 'surface') {
      if(!String(payload.unified.pattern||'').trim())errors.push('请选择雨型')
      if((rain.source==='manual'||rain.regionalMode)&&(!finite(rain.manualTotal)||Number(rain.manualTotal)<0))errors.push('余姚市累计面雨量缺失或无效')
      if (!copy || copy.type !== rain.source || copy.region !== rain.region || signature(copy.range) !== signature(rain.range)) errors.push('缺少与选择一致的降雨采用副本')
      else {
        if (copy.sourceSignature !== signature(copy.sourceRecord)) errors.push('降雨采用副本内容已变化，请重新核对采用依据')
        if (!Array.isArray(rain.range) || rain.range.length !== 2 || !Number.isFinite(time(rain.range[0])) || !Number.isFinite(time(rain.range[1]))) errors.push('降雨采用时段无效')
        if (!(time(rain.range[1]) > time(rain.range[0])) || (rain.source!=='forecast'&&(time(rain.range[0]) > time(first.start) || time(rain.range[1]) < time(last.end)))) errors.push('降雨时段未覆盖完整计算时段')
        if(payload.stage.timeBasis!=='duration'&&payload.stage.calculationEndTime&&time(last.end)!==time(rain.range[1]))errors.push('计算结束时间须与采用降雨结束时间一致')
        const source = copy.sourceRecord
        if (adopted) errors.push(...datasetIssues(payload, rain, copy))
        else if (rain.source === 'forecast') {
          if (time(source.start) > time(rain.range[0]) || time(source.end) < time(rain.range[1])) errors.push('天气预报资料未覆盖采用时段')
        } else if(rain.source==='manual'||rain.regionalMode) {
          if(rain.source==='manual'&&(source.total!==rain.manualTotal||source.pattern!==payload.unified.pattern))errors.push('人工降雨采用依据与填报值不一致')
          const b=rain.patternBasis,regions=payload.inputProcesses&&payload.inputProcesses.rain
          if(!b||b.pattern!==payload.unified.pattern||!Array.isArray(b.weights)||!b.weights.length||b.weights.some(v=>!finite(v)||Number(v)<0)||!b.weights.some(v=>Number(v)>0))errors.push('缺少可用的雨型分配权重')
          if(!regions||regions.length!==(payload.zones||[]).length+1)errors.push('缺少各区降雨过程')
          else regions.forEach(region=>{const target=region.key==='city'?(finite(rain.manualTotal)?Number(rain.manualTotal)*(rain.regionalMode?Number(payload.unified.areaCoef):1):null):(payload.zones.find(z=>z.key===region.key)||{}).total;if(!finite(target)||!region.rows.length||region.rows.some(r=>!finite(r.rainfall)||Number(r.rainfall)<0)||Math.abs(region.rows.reduce((s,r)=>s+Number(r.rainfall),0)-Number(target))>0.00001)errors.push(region.name+'降雨过程须与区域换算面雨量一致')})
          if(window.ForecastInputProcesses&&regions&&signature(ForecastInputProcesses.build(payload).rain)!==signature(regions))errors.push('各区降雨过程与采用雨型权重不一致')
        } else if (rain.source === 'design') {
          if (!Array.isArray(rain.adoptedSeries||source.series) || !(rain.adoptedSeries||source.series).length || !(Number(source.step) > 0) || (rain.adoptedSeries||source.series).some(v => !finite(v) || Number(v) < 0)) errors.push('设计暴雨序列缺失或无效')
          else if ((rain.adoptedSeries||source.series).length * Number(source.step) < (time(rain.range[1]) - time(rain.range[0])) / 3600000) errors.push('设计暴雨历时不足，不自动拉伸或补零')
        } else errors.push(...processIssues(rain.editedPoints||source.rainProcess, rain.range[0], rain.range[1], 'rainfall').map(e => '历史降雨：' + e))
      }
      }
      if(scope !== 'rain') {
        ;(payload.initialRows || []).forEach(row => { if (['wu0', 'wl0', 'wd0', 's0', 'fr0'].some(key => !finite(row[key]) || Number(row[key]) < 0)) errors.push(row.engineering + '下垫面初值缺失或无效') })
        if(!finite(payload.unified.evap)||Number(payload.unified.evap)<0)errors.push('统一蒸发量缺失或无效')
      }
      ;(payload.zones || []).forEach(zone => {
        // 复制最终区域过程时，各区过程与系数均来自数据集，不再按累计量与系数换算校核。
        if(scope !== 'surface' && !adopted) {
          const values=rain.source==='design'?(rain.adoptedSeries||(copy&&copy.sourceRecord.series)||[]):((copy&&copy.sourceRecord.baseRainProcess)||rain.editedPoints||(copy&&copy.sourceRecord.rainProcess)||[]).map(p=>p.rainfall)
          const total=rain.source==='manual'?rain.manualTotal:values.length&&values.every(v=>finite(v)&&Number(v)>=0)?values.reduce((sum,v)=>sum+Number(v),0):null
          const expected=rain.source==='manual'?zone.manualTotal:rain.regionalMode?(finite(zone.manualTotal)&&finite(zone.areaCoef)?Math.round(Number(zone.manualTotal)*Number(zone.areaCoef)*1000)/1000:null):finite(total)&&finite(zone.areaCoef)?Math.round(Math.round(Number(total)*1000)/1000*Number(zone.areaCoef)*1000)/1000:null
          if(!finite(expected)||!finite(zone.total)||Number(zone.total)!==Number(expected))errors.push(zone.name+(rain.source==='manual'?'请手填有效的库区面雨量':'累计面雨量须按累计降雨量与面雨量系数换算'))
          if (zone.pattern !== payload.unified.pattern) errors.push(zone.name + '雨型须与统一配置一致')
          if (rain.source!=='manual'&&(!finite(zone.areaCoef) || !finite(zone.intensityCoef) || Number(zone.areaCoef) < 0 || Number(zone.intensityCoef) < 0)) errors.push(zone.name + '雨量系数无效')
          if (rain.source!=='manual'&&!rain.regionalMode&&zone.state === 'adjusted' && !String(zone.reason || '').trim()) errors.push(zone.name + '缺少调整原因')
        }
        if(scope !== 'rain' && (!finite(zone.evap)||Number(zone.evap)<0))errors.push(zone.name+'蒸发无效')
      })
    } else if (payload.inputMode === 'DIRECT_INFLOW') {
      if (signature((payload.directRows || []).map(r => r.name).sort()) !== signature(names)) errors.push('直接入流必须覆盖同一任务全部水库')
      ;(payload.directRows || []).forEach(row => {
        const copy = row.adoption, record = copy && copy.sourceRecord
        if (!record || !ForecastPreparationData.appliesTo(record, row.name)) errors.push(row.name + '缺少本库直接入流采用副本')
        else {
          if (copy.sourceSignature !== signature(record)) errors.push(row.name + '入流采用副本内容已变化')
          if (!Number.isFinite(time(record.timeStart)) || !Number.isFinite(time(record.timeEnd)) || time(record.timeStart) > time(first.start) || time(record.timeEnd) < time(last.end)) errors.push(row.name + '入流资料标注范围未覆盖本次计算时段')
          errors.push(...processIssues(record.points, first.start, last.end, 'flow').map(e => row.name + '：' + e))
          if (!finite(record.scaleFactor) || Number(record.scaleFactor) < 0) errors.push(row.name + '入流缩放系数无效')
        }
      })
    } else errors.push('驱动方式无效')
    return [...new Set(errors)]
  }
  function issues(payload, confirmed) {
    const errors = inputIssues(payload), parts = periods(payload.stage)
    if (!String(payload.basic.name || '').trim()) errors.push('任务名称缺失')
    if(Date.parse(String(payload.stage.startTime).replace(' ','T')+'+08:00')>Date.now())errors.push('预报开始时间不得晚于当前时间')
    if (!payload.basic.model) errors.push('预报模型缺失')
    if (!finite(payload.stage.runoffCoefficient) || Number(payload.stage.runoffCoefficient) < 0 || Number(payload.stage.runoffCoefficient) > 1) errors.push('径流系数须为0到1')
    parts.forEach(part => {
      const plans = payload.periodPlans[part.key] || []
      const baseline=payload.periodPlans[parts[0].key]||[]
      if (!plans.length || new Set(plans.map(p=>p.key)).size!==plans.length || signature(plans.map(p=>p.key).sort())!==signature(baseline.map(p=>p.key).sort())) errors.push(part.label + '成员不完整')
      plans.forEach(plan => {
        errors.push(...planIssues(plan, part).map(e => part.label + ' / ' + plan.name + '：' + e))
        if (confirmed && !plan.confirmed) errors.push(part.label + ' / ' + plan.name + '参数未确认')
      })
    })
    return [...new Set(errors)]
  }
  function fixed(payload) {
    const first = periods(payload.stage)[0]
    // 采用副本ID与取用时刻属于追溯信息；重新复制相同资料不改变计算固定条件。
    // 复制最终区域过程的采用依据只取稳定内容（区域对应、时间映射方式），旧任务的固定输入保持不变。
    const adoptedInput = copy => copy ? { type:copy.type,sourceId:copy.sourceId,sourceSignature:copy.sourceSignature,range:copy.range,region:copy.region,sourceRecord:copy.sourceRecord,...(copy.datasetAdoption?{datasetAdoption:{ownerType:copy.datasetAdoption.ownerType,ownerId:copy.datasetAdoption.ownerId,sourceQuality:copy.datasetAdoption.sourceQuality,adoptedRegions:clone(copy.datasetAdoption.adoptedRegions||[]),timeMapping:copy.datasetAdoption.timeMapping?{type:copy.datasetAdoption.timeMapping.type}:null,transformationBasis:copy.datasetAdoption.transformationBasis}}:{}) } : null
    const rainfall = payload.inputMode === 'RAINFALL' ? { source:payload.rainfall.source,range:payload.rainfall.range,region:payload.rainfall.region,regionalMode:!!payload.rainfall.regionalMode,patternBasis:payload.rainfall.patternBasis||null,manualTotal:payload.rainfall.manualTotal??null,editedPoints:payload.rainfall.editedPoints||null,adoptedSeries:payload.rainfall.adoptedSeries||null,adoption:adoptedInput(payload.rainfall.adoption) } : null
    const directRows = payload.inputMode === 'DIRECT_INFLOW' ? payload.directRows.map(row=>({key:row.key,name:row.name,adoption:adoptedInput(row.adoption)})) : []
    return { event: payload.basic.event, model: payload.basic.model, condition: payload.basic.condition, stage: payload.stage, inputMode: payload.inputMode, rainfall, directRows, initials: payload.initialRows, unified: payload.inputMode === 'RAINFALL' ? payload.unified : null, zones: payload.inputMode === 'RAINFALL' ? payload.zones : [], startLevels: first ? (payload.periodPlans[first.key] || []).map(p => ({ key: p.key, startLevel: p.startLevel })) : [] }
  }
  function planSummary(plan) {
    if (plan.mode === 'level') return '目标 ' + plan.controlLevel + ' m / 洪后 ' + plan.afterFloodLevel + ' m / 允许最大流量 ' + (empty(plan.allowedMaxFlow)?'未设置':plan.allowedMaxFlow+' m³/s')
    if (plan.mode === 'flow') return '控制流量 ' + plan.controlFlow + ' m³/s / 后期水位 ' + plan.afterFloodLevel + ' m'
    if (plan.mode === 'rule') return (plan.ruleRows || []).map(r => r.min + '≤水位<' + r.max + ' m → ' + r.flow + ' m³/s').join('；')
    return (plan.mode === 'opening' ? (plan.openingTarget && plan.openingTarget.facilityName || '设施未选') + ' · 开度' : '指令流量') + '过程 ' + (plan.mode === 'opening' ? plan.openingRows : plan.directiveRows).length + ' 点'
  }
  function controls(plan) {
    const keys = { level: ['controlLevel','afterFloodLevel','allowedMaxFlow','warningFlow'], flow: ['controlFlow','afterFloodLevel'], opening: ['warningLevel','openingRows','openingTarget'], directive: ['warningLevel','directiveRows'], rule: ['warningFlow','ruleRows'] }[plan.mode] || []
    return Object.fromEntries(['mode',...keys].map(key=>[key,plan[key] === undefined ? null : plan[key]]))
  }
  function dispatchFrom(payload, id) {
    const parts = periods(payload.stage), all = parts.map(part => {
      const plans = payload.periodPlans[part.key]
      const range = part.start + ' ~ ' + part.end
      return { ...part, range, inputs: { range, source: payload.inputMode === 'RAINFALL' ? '降雨驱动 · ' + payload.rainfall.adoption.name : '直接入流 · ' + payload.directRows.map(r => r.name + ' / ' + r.adoption.sourceCode).join('；'), initial: part.continuation ? '接续预泄期末状态，不重新初始化' : '逐库起调水位及任务固定初态', pattern: payload.inputMode === 'RAINFALL' ? payload.unified.pattern : '给定入流，不重复产汇流', dispatch: plans.map(p => p.name + '：' + modes[p.mode]).join('；') }, reservoirs: plans.map(p => ({ name: p.name, mode: modes[p.mode], start: part.continuation ? '接续预泄期末' : p.startLevel + ' m', key: planSummary(p), state: '已确认' })), metrics: [], points: null }
    })
    return { id, status: 'prepared', schemeVersion: '逐库调度参数', submitTime: stamp(Date.now()), resultVersion: '—', fullSnapshot: clone(payload), ...(all.length > 1 ? { segments: all } : all[0]) }
  }
  function persist(payload, key, submit, round) {
    if (submit) { const problems = issues(payload, true); if (problems.length) throw new Error(problems[0]) }
    const records = read()
    let task = key ? records.find(t => t.key === key) : null
    if (key && !task && window.ReservoirForecastData && ReservoirForecastData.seed[key]) { task = clone(ReservoirForecastData.seed[key]); records.unshift(task) }
    if (key && !task) throw new Error('未找到该水库任务，不能另建任务代替保存')
    const baselineFixed = task && task.fixedSnapshot || (task && task.dispatches.find(d => d.fullSnapshot) ? fixed(task.dispatches.find(d => d.fullSnapshot).fullSnapshot) : null)
    // 规则版本已退出固定输入；本地旧任务的固定快照仍带该字段，比对时剔除。
    if (baselineFixed) delete baselineFixed.ruleVersion
    if (baselineFixed && signature(baselineFixed) !== signature(fixed(payload))) throw new Error('固定输入已变化，须新建水库任务')
    if (submit && task && task.dispatches.some(d => d.fullSnapshot)) {
      const previous = task.dispatches.filter(d => d.fullSnapshot).slice(-1)[0].fullSnapshot
      periods(payload.stage).forEach(part=>(payload.periodPlans[part.key] || []).forEach(plan=>{
        const old = previous.periodPlans[part.key].find(item=>item.key===plan.key)
        if (old && signature(controls(old)) !== signature(controls(plan)) && !String(plan.adjustmentReason || '').trim()) throw new Error(part.label+' / '+plan.name+'调度调整须填写依据')
      }))
    }
    if (!task) {
      const suffix = crypto.randomUUID().slice(0, 8).toUpperCase()
      task = { key: 'WT-' + suffix, no: 'WF-' + suffix, dispatches: [], driver: '人工', status: 'draft' }
      records.unshift(task)
    }
    const fingerprint = signature({ fixed:fixed(payload), periods:periods(payload.stage).map(part=>({key:part.key,plans:payload.periodPlans[part.key].map(plan=>({key:plan.key,...controls(plan)}))})) })
    // 同一提交轮次去重；不同轮次的业务调整可生成新的调度。
    if (submit && task.dispatches.some(d => d.triggerRound === round)) {
      if (!task.dispatches.some(d => d.triggerRound === round && d.inputSignature === fingerprint)) throw new Error('同一提交轮次输入已变化，请重新发起提交')
      return clone(task)
    }
    task.name = payload.basic.name.trim(); task.event = payload.basic.event; task.startTime = payload.stage.startTime
    task.stage = ({ pre: '洪水前期', flood: '洪水期', post: '洪水后期' })[payload.stage.phase] || '未选择'
    const parts = periods(payload.stage)
    task.timeRange = parts.length ? parts[0].start + ' ~ ' + parts[parts.length - 1].end : '—'
    task.draft = clone(payload); task.updatedAt = new Date().toISOString()
    if (submit) {
      if (!round) throw new Error('缺少提交轮次，未保存')
      task.fixedSnapshot = task.fixedSnapshot || clone(fixed(payload))
      const dispatch = dispatchFrom(payload, task.no + '-' + String(task.dispatches.length + 1).padStart(2, '0'))
      dispatch.triggerRound = round; dispatch.inputSignature = fingerprint
      task.dispatches.push(dispatch); task.status = 'done'
    }
    localStorage.setItem(STORAGE_KEY, JSON.stringify(records))
    return clone(task)
  }
  // 删除调度批次：只移除本次调度记录，任务与固定条件保留；平原引用校验由调用方复核。
  function removeDispatch(key, id) {
    const records = read(), task = records.find(t => t.key === key)
    if (!task) throw new Error('未找到该水库任务')
    const index = task.dispatches.findIndex(dispatch => dispatch.id === id)
    if (index < 0) throw new Error('该调度已不存在，请刷新后重试')
    task.dispatches.splice(index, 1)
    task.status = task.dispatches.length ? 'done' : 'draft'
    task.updatedAt = new Date().toISOString()
    localStorage.setItem(STORAGE_KEY, JSON.stringify(records))
    return clone(task)
  }
  function removeDraft(key) {
    const records = read(), task = records.find(t => t.key === key)
    if (!task || task.dispatches.length || task.status !== 'draft') throw new Error('仅可删除尚未提交的草稿')
    localStorage.setItem(STORAGE_KEY, JSON.stringify(records.filter(t => t.key !== key)))
  }
  window.ReservoirTaskStore = { STORAGE_KEY, clone, signature, read, periods, processIssues, planIssues, inputIssues, issues, fixed, sourceOptions, adopt, rainReadiness, adoptedDataset, persist, removeDispatch, removeDraft, modes, planSummary, controls }
})()
