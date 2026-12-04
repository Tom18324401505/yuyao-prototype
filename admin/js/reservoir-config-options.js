;(function(){
 const clone=value=>ReservoirTaskStore.clone(value)
 window.ReservoirConfigOptions={
  data(){return{selectedMembers:[],memberOptions:[],memberPool:{},initialPool:[],directPool:[],historyOptions:[],initialOriginRows:[],initialModeCache:{},lastInitialMode:'manual',soilStateCache:'',zonePool:[],forecastRegionCache:{}}},
  computed:{
   weatherRegionOptions(){return [...this.regionOptions,...this.memberOptions.filter(m=>this.selectedMembers.includes(m.value)).map(m=>({label:m.label+'库区',value:m.label+'库区'}))]},
   weatherProviderOptions(){return[{label:'宁波气象（主用）',value:'ningbo'}]},
   manualPatternOptions(){return this.patternOptions.filter(o=>ForecastInputProcesses.basis(o.value))},
   rainfallTotal(){if(this.rainfall.source==='manual'||this.rainfall.regionalMode){const v=this.rainfall.manualTotal;return v!==null&&v!==undefined&&v!==''&&Number.isFinite(Number(v))&&Number(v)>=0?Number(v):null}const rows=this.rainfallChartRows;if(!rows.length||rows.some(row=>row.rainfall===null||row.rainfall===''||!Number.isFinite(Number(row.rainfall))||Number(row.rainfall)<0))return null;return Math.round(rows.reduce((sum,row)=>sum+Number(row.rainfall),0)*1000)/1000},
   rainfallChartRows(){
    if(this.rainfall.source==='design'){const record=this.rainfall.adoption&&this.rainfall.adoption.sourceRecord,start=Date.parse(String(this.rainfall.range[0]||'').replace(' ','T'));if(!record||!Number.isFinite(start))return[];return(this.rainfall.adoptedSeries||record.series||[]).map((rainfall,index)=>({time:this.rainStamp(start+index*Number(record.step)*3600000),rainfall}))}
    return this.rainfall.editedPoints||[]
   }
  },
  watch:{
   rainfallTotal:{flush:'sync',handler(){this.syncZoneRain()}},
   zones:{deep:true,handler(){this.syncZoneRain()}},
   'unified.pattern':{handler(){if(this.fixedLocked)return;this.zones.forEach(z=>{z.pattern=this.unified.pattern});if(this.rainfall.regionalMode&&!this.rainfall.adoption?.datasetAdoption&&this.rainfall.patternBasis?.pattern!==this.unified.pattern)this.rainfall.patternBasis=ForecastInputProcesses.basis(this.unified.pattern);this.syncManualRain();this.invalidateConfirmations()}},
   'rainfall.manualTotal':{handler(){this.syncManualRain()}}
  },
  methods:{
   weatherParametersChanged(){if(this.fixedLocked)return;this.zones.forEach(z=>{z.pattern='grid-nwp';z.areaCoef=this.unified.areaCoef;z.intensityCoef=this.unified.intensityCoef});this.syncZoneRain();this.invalidateConfirmations();const r=this.rainfall.adoption?.sourceRecord;if(r?.referenceRegion&&r.areaCoef!==this.unified.areaCoef)this.receiveWeather()},
   syncZoneRain(){
    if(this.fixedLocked||this.inputMode!=='RAINFALL')return
    const record=this.rainfall.adoption&&this.rainfall.adoption.sourceRecord
    const total=record&&record.baseRainProcess?record.baseRainProcess.reduce((s,r)=>s+Number(r.rainfall),0):this.rainfallTotal
    if(this.rainfall.source==='manual'){this.zones.forEach(z=>{const n=z.manualTotal,next=n===null||n===undefined||n===''||!Number.isFinite(Number(n))||Number(n)<0?null:Number(n);if(z.total!==next)z.total=next});return}
    // 复制最终区域过程时，各库区累计量即数据集中该区域的累计量，不再按系数换算。
    if(this.rainfall.adoption&&this.rainfall.adoption.datasetAdoption){this.zones.forEach(z=>{if(z.total!==z.manualTotal)z.total=z.manualTotal});return}
    if(this.rainfall.regionalMode){this.zones.forEach(z=>{const n=z.manualTotal,c=z.areaCoef,next=n===null||n===undefined||n===''||!Number.isFinite(Number(n))||Number(n)<0||c===null||!Number.isFinite(Number(c))||Number(c)<0?null:Math.round(Number(n)*Number(c)*1000)/1000;if(z.total!==next)z.total=next});return}
    this.zones.forEach(z=>{const c=z.areaCoef,next=total===null||c===null||c===''||!Number.isFinite(Number(c))||Number(c)<0?null:Math.round(total*Number(c)*1000)/1000;if(z.total!==next)z.total=next})
   },
   syncManualRain(){
    if(this.fixedLocked||this.rainfall.source!=='manual')return
    const old=this.rainfall.patternBasis
    this.rainfall.patternBasis=old&&old.pattern===this.unified.pattern?old:ForecastInputProcesses.basis(this.unified.pattern)
    const record={id:'manual-rain',code:'MANUAL',name:'人工填报降雨',total:this.rainfall.manualTotal??null,pattern:this.unified.pattern,range:clone(this.rainfall.range),region:this.rainfall.region}
    this.rainfall.adoption=ReservoirTaskStore.adopt(record,'manual',this.rainfall.range,this.rainfall.region)
    this.syncRainCalculation();this.syncZoneRain();this.invalidateConfirmations()
   },
   reuseRainPattern(record){
    const found=this.patternOptions.find(o=>o.label===record.pattern||o.value===record.pattern)
    this.unified.pattern=found?found.value:record.pattern||''
    if(this.unified.pattern&&!found&&!this.patternOptions.some(o=>o.value===this.unified.pattern))this.patternOptions.push({label:this.unified.pattern,value:this.unified.pattern})
   },
   adoptRegionalRain(record){
    this.rainfall.regionalMode=true
    this.rainfall.region='余姚市'
    this.rainfall.range=[this.stage.startTime,this.stageEndTime]
    if(this.rainfall.adoption){this.rainfall.adoption.range=clone(this.rainfall.range);this.rainfall.adoption.region=this.rainfall.region}
    const values=record.series||(record.rainProcess||[]).map(r=>r.rainfall),ok=values.length&&values.every(v=>v!==null&&Number.isFinite(Number(v))&&Number(v)>=0)
    if(!ok)this.rainfall.patternBasis=ForecastInputProcesses.basis(this.unified.pattern)
    const total=ok?Math.round(values.reduce((s,v)=>s+Number(v),0)*1000)/1000:null
    if(ok&&values.some(v=>Number(v)>0)){const pattern=this.unified.pattern||'adopted-sequence';if(!this.patternOptions.some(o=>o.value===pattern))this.patternOptions.push({value:pattern,label:'采用资料时序'});this.unified.pattern=pattern;this.rainfall.patternBasis={pattern,weights:values.map(Number),source:record.name,sourceSnapshot:clone(record)}}
    const normal=n=>String(n||'').replace(/水库|库区|以上/g,'').trim()
    const regions=record.regions||record.regionalRainfall||[]
    const lookup=name=>regions.find(r=>normal(r.name||r.region||r.zone)===normal(name))
    const applies=name=>normal(record.region||record.rainRegion)===normal(name)||(record.applicableObjects||[]).some(v=>normal(v)===normal(name))||String(record.name||'').includes(normal(name))
    const read=r=>r?(r.total??r.rainTotal??null):null
    const city=lookup('余姚市');this.rainfall.manualTotal=city?read(city):applies('余姚市')?total:null
    this.unified.areaCoef=city?.areaCoef??record.areaCoef??1;this.unified.intensityCoef=city?.intensityCoef??record.intensityCoef??1
    this.zones.forEach(z=>{const r=lookup(z.name);z.manualTotal=r?read(r):applies(z.name)?total:null;z.areaCoef=r?.areaCoef??record.areaCoef??1;z.intensityCoef=r?.intensityCoef??record.intensityCoef??1;z.pattern=this.unified.pattern;z.state='inherit';z.reason='';z.source=record.code||record.name})
    this.syncZoneRain()
   },
   // 采用含完整区域降雨数据集的资料（设计暴雨 / 历史暴雨 / 历史洪水）：余姚市与各库区过程直接取自数据集的最终区域过程，
   // 时间按采用开始时间平移，过程值不重新生成；雨型与系数只作来源依据，不再执行。
   adoptDataset(record){
    const dataset=ReservoirTaskStore.adoptedDataset(record)
    const start=Date.parse(String(this.rainfall.range[0]||'').replace(' ','T'))
    if(!dataset||!Number.isFinite(start))return false
    const normal=n=>String(n||'').replace(/水库|库区|以上/g,'').trim(),find=n=>dataset.regions.find(r=>normal(r.name)===normal(n))
    const num=(v,fallback)=>v===null||v===undefined||v===''||!Number.isFinite(Number(v))?fallback:Number(v)
    const starts=[];let offset=0;(dataset.durations||[]).forEach(d=>{starts.push(start+offset);offset+=Number(d)*3600000})
    const city=find('余姚市')
    this.rainfall.regionalMode=true;this.rainfall.region='余姚市'
    this.rainfall.editedPoints=city&&Array.isArray(city.series)?city.series.map((v,i)=>({time:this.rainStamp(starts[i]),rainfall:v})):[]
    this.rainfall.adoptedSeries=city&&Array.isArray(city.series)?city.series.map(Number):[]
    this.reuseRainPattern(record)
    if(!this.patternOptions.some(o=>o.value===this.unified.pattern)){if(!this.patternOptions.some(o=>o.value==='adopted-sequence'))this.patternOptions.push({value:'adopted-sequence',label:'采用资料时序'});this.unified.pattern='adopted-sequence'}
    this.rainfall.patternBasis=null;delete this.rainfall.timeMapping
    this.rainfall.manualTotal=city?city.total:null
    this.unified.areaCoef=city?num(city.areaCoef,1):1;this.unified.intensityCoef=city?num(city.intensityCoef,1):1
    this.zones.forEach(z=>{const r=find(z.name);z.manualTotal=r?r.total:null;z.areaCoef=r?num(r.areaCoef,1):1;z.intensityCoef=r?num(r.intensityCoef,1):1;z.pattern=this.unified.pattern;z.state='inherit';z.reason='';z.source=record.code||record.name})
    this.rainfall.adoption=ReservoirTaskStore.adopt(record,this.rainfall.source,this.rainfall.range,this.rainfall.region)
    // 采用依据：来源档案、取用时点、采用的区域对应与时间映射方式；源资料之后修改不影响本次副本。
    const firstLabel=String(dataset.times&&dataset.times[0]||'').split('—')[0].trim(),first=Date.parse(firstLabel.replace(' ','T'))
    this.rainfall.adoption.datasetAdoption={ownerType:dataset.ownerType||'',ownerId:record.id,sourceQuality:'ready',capturedAt:new Date().toISOString(),adoptedRegions:[{key:'city',regionId:city?city.id:'',regionName:'余姚市',memberName:''},...this.zones.map(z=>{const r=find(z.name);return{key:z.key,regionId:r?r.id:'',regionName:r?r.name:'',memberName:z.name}})],timeMapping:Number.isFinite(first)?{type:'shift',offsetMilliseconds:start-first}:{type:'relative'},transformationBasis:'时间按采用开始时间对齐，过程值不重新生成'}
    this.syncZoneRain()
    return true
   },
   beijingNow(){return new Intl.DateTimeFormat('sv-SE',{timeZone:'Asia/Shanghai',year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',hour12:false}).format(new Date())},
   syncRainCalculation(){if(this.fixedLocked||this.inputMode!=='RAINFALL')return;if(this.stage.timeBasis!=='duration')this.stage.calculationEndTime=this.rainfall.range&&this.rainfall.range[1]||'';this.onPhaseChange()},
   disableFutureDay(date){return new Date(date).getTime()>new Date(this.beijingNow().slice(0,10)+'T23:59:59+08:00').getTime()},
   validateStartTime(){if(Date.parse(String(this.stage.startTime).replace(' ','T')+'+08:00')>Date.now()){ArcoVue.Message.warning('预报开始时间不得晚于当前时间');this.stage.startTime=this.beijingNow()}if(typeof this.syncConditionByStartTime==='function')this.syncConditionByStartTime();this.stageEdited()},
   editRainValue(record,index,value){if(this.fixedLocked||this.rainfall.source==='forecast')return;if(this.rainfall.source==='design')this.rainfall.adoptedSeries[index]=value;else record.rainfall=value;this.invalidateConfirmations()},
   setupConfigOptions(restored){
    // 洪水场次选项标出可复用数据：降雨看是否保存了可复用的区域数据集，工程参数看条数。
    this.historyOptions=ForecastPreparationData.current('floods').map(record=>{const rain=ReservoirTaskStore.rainReadiness(record),count=(record.parameters||[]).length;return{label:record.code+' · '+record.name+'（'+(rain&&rain.state==='ready'?'降雨可复用':'无可复用降雨')+' · 工程参数 '+count+' 项）',value:record.id,record}})
    this.selectedMembers=(this.periodPlans[this.activePeriod]||this.plans).map(row=>row.key)
    if(!restored){this.stage.startTime=this.beijingNow();this.basic.event='';this.initialRows.forEach(row=>['wu0','wl0','wd0','s0','fr0'].forEach(key=>row[key]=null));this.initialSoilState='';this.rainfall.region='姚江流域';this.receiveWeather();if(typeof this.syncConditionByStartTime==='function')this.syncConditionByStartTime()}
    this.initialPool=clone(this.initialRows);this.directPool=clone(this.directRows)
    this.lastInitialMode=this.initialEntryMode
    if(restored&&this.fixedLocked)return
    const zoneByKey={R1:'Z1',R2:'Z2',R3:'Z3','sample-SXK':'Z4'}
    this.zonePool=this.memberOptions.map(member=>{const old=this.zones.find(zone=>zone.memberKey===member.value);return{...(old||{state:'inherit',source:'库区空间映射待模型提供',total:null,pattern:this.unified.pattern,areaCoef:1,intensityCoef:1,evap:this.unified.evap,reason:''}),key:zoneByKey[member.value],memberKey:member.value,name:member.label+'库区'}})
    this.zones=this.zones.filter(zone=>zone.memberKey)
    this.syncReservoirZones()
   },
   syncReservoirZones(){
    this.zones.forEach(zone=>{const index=this.zonePool.findIndex(item=>item.key===zone.key);if(index>=0)this.zonePool[index]={...this.zonePool[index],...clone(zone),name:this.zonePool[index].name}})
    this.zones=this.zonePool.filter(zone=>this.selectedMembers.includes(zone.memberKey)).map(clone)
   },
   changeMembers(){
    if(this.fixedLocked)return
    Object.keys(this.periodPlans).forEach(part=>{
     this.periodPlans[part].forEach(row=>{const index=this.memberPool[part].findIndex(item=>item.key===row.key);if(index>=0)this.memberPool[part][index]=clone(row)})
     this.periodPlans[part]=this.memberPool[part].filter(row=>this.selectedMembers.includes(row.key)).map(clone)
    })
    this.initialRows.forEach(row=>{const index=this.initialPool.findIndex(item=>item.engineering===row.engineering);if(index>=0)this.initialPool[index]=clone(row)})
    this.directRows.forEach(row=>{const index=this.directPool.findIndex(item=>item.key===row.key);if(index>=0)this.directPool[index]=clone(row)})
    const names=this.memberOptions.filter(row=>this.selectedMembers.includes(row.value)).map(row=>row.label)
    names.forEach(name=>{if(!this.initialPool.some(row=>row.engineering===name)){const row=LandSurfaceInitials.createRows([name],'humid')[0];['wu0','wl0','wd0','s0','fr0'].forEach(key=>row[key]=null);this.initialPool.push(row)}})
    this.initialRows=this.initialPool.filter(row=>names.includes(row.engineering)).map(clone)
    this.directRows=this.memberOptions.filter(row=>this.selectedMembers.includes(row.value)).map(row=>clone(this.directPool.find(item=>item.key===row.value)||{key:row.value,name:row.label,adoption:null}))
    this.syncReservoirZones();this.onPhaseChange();this.invalidateConfirmations()
   },
   receiveWeather(){
    if(this.fixedLocked||this.inputMode!=='RAINFALL'||this.rainfall.source!=='forecast')return
    this.rainfall.weatherProvider=this.rainfall.weatherProvider||'ningbo'
    const current=this.rainfall.adoption&&this.rainfall.adoption.sourceRecord
    const issueTime=current&&current.dataOrigin==='assumed-72h'?current.start:this.beijingNow()
    const prior=this.rainfall.adoption&&this.rainfall.adoption.sourceRecord
    if(prior&&prior.dataOrigin==='assumed-72h'&&prior.region)this.forecastRegionCache[prior.region+'|'+prior.start]=clone(this.rainfall.editedPoints||[])
    // 用户本轮授权的72h假设序列，仅用于原型，不代表真实气象接口结果。
    const start=Date.parse(issueTime.replace(' ','T')),end=start+72*3600000
    // 两区域使用独立假设面雨量序列，不用区域名称替换同一统计值，不作面积系数换算。
    const patterns={'余姚市':[0.8,0.9,1.0,0.2,0.2,0.4,0.6,1.8,3.6,1.7,0.4,0],'姚江流域':[1.1,1.1,1.1,0.3,0.3,0.3,0.8,2.4,4.2,2.1,0.6,0]}
    const zone=this.zones.find(z=>z.name===this.rainfall.region),baseRegion=zone?'姚江流域':this.rainfall.region
    const pattern=patterns[baseRegion]
    if(!pattern){this.rainfall.editedPoints=[];this.rainfall.adoption=null;this.syncZoneRain();return}
    const baseRainProcess=Array.from({length:72},(_,i)=>({time:this.rainStamp(start+i*3600000),rainfall:pattern[i%12]}))
    const original=baseRainProcess.map(r=>({...r,rainfall:Number((r.rainfall*(zone?zone.areaCoef:1)).toFixed(6))}))
    const points=clone(original)
    const record={id:'assumed-72h-'+this.rainfall.region,code:'FORECAST-72H',name:'未来72小时降雨',provider:'宁波气象（接口预留）',region:this.rainfall.region,start:issueTime,end:this.rainStamp(end),rainProcess:original,dataOrigin:'assumed-72h'}
    if(zone){record.baseRainProcess=baseRainProcess;record.referenceRegion=baseRegion;record.areaCoef=zone.areaCoef;record.conversion='库区面雨量系数换算'}
    this.rainfall.range=[issueTime,this.rainStamp(end)]
    this.rainfall.editedPoints=points
    this.rainfall.adoption=record?ReservoirTaskStore.adopt(record,'forecast',this.rainfall.range,this.rainfall.region):null
    this.syncRainCalculation()
    this.weatherParametersChanged()
   },
   rainConditionsChanged(){
    if(this.fixedLocked)return
    if(this.rainfall.source==='forecast')this.receiveWeather()
    else if(this.rainfall.adoption){this.rainfall.adoption.range=clone(this.rainfall.range);this.rainfall.adoption.region=this.rainfall.region;this.rainfall.adoption.conditionsEditedAt=new Date().toISOString()
      // 复制最终区域过程时，采用时段变化即时间平移量变化：同步采用依据，过程值不变。
      const adoption=this.rainfall.adoption.datasetAdoption
      if(adoption&&adoption.timeMapping&&adoption.timeMapping.type==='shift'){const dataset=ReservoirTaskStore.adoptedDataset(this.rainfall.adoption.sourceRecord),first=Date.parse(String(dataset&&dataset.times&&dataset.times[0]||'').split('—')[0].trim().replace(' ','T')),start=Date.parse(String(this.rainfall.range[0]||'').replace(' ','T'));if(Number.isFinite(first)&&Number.isFinite(start))adoption.timeMapping.offsetMilliseconds=start-first}}
    if(['history','historical-flood'].includes(this.rainfall.source)&&(this.rainfall.editedPoints||[]).length)this.alignHistoricalRain()
    this.syncRainCalculation();this.syncManualRain()
    this.invalidateConfirmations()
   },
   rainStamp(ms){const d=new Date(ms),pad=n=>String(n).padStart(2,'0');return d.getFullYear()+'-'+pad(d.getMonth()+1)+'-'+pad(d.getDate())+' '+pad(d.getHours())+':'+pad(d.getMinutes())},
   alignHistoricalRain(){
    const points=this.rainfall.editedPoints||[],start=Date.parse(String(this.rainfall.range[0]||'').replace(' ','T')),first=Date.parse(String(points[0]&&points[0].time||'').replace(' ','T'))
    if(this.fixedLocked||!points.length||!Number.isFinite(start)||!Number.isFinite(first)){ArcoVue.Message.warning('请先采用有效的历史降雨并设置采用时段');return}
    const before=clone(points),offset=start-first,pad=n=>String(n).padStart(2,'0')
    const shifted=points.map(point=>{const date=new Date(Date.parse(point.time.replace(' ','T'))+offset);if(!Number.isFinite(date.getTime()))throw new Error('原过程时间无效');return{...point,time:date.getFullYear()+'-'+pad(date.getMonth()+1)+'-'+pad(date.getDate())+' '+pad(date.getHours())+':'+pad(date.getMinutes())}})
    this.rainfall.editedPoints=shifted;this.rainfall.timeMapping={type:'shift',offsetMilliseconds:offset,before,appliedAt:new Date().toISOString()};this.invalidateConfirmations()
   },
   changeHistory(){
    if(this.fixedLocked)return
    const option=this.historyOptions.find(row=>row.value===this.basic.reuseFloodId)
    this.basic.historyAdoption=option?{record:clone(option.record),takenAt:new Date().toISOString()}:null
    // 选择复用洪水场次只切换降雨来源：降雨在「统一雨型 / 各区雨量」中预览区域与时段覆盖后复制采用，
    // 工程参数在逐库调度中按对应工程分别预览确认；两类数据互不替代，场次没有降雨资料时仍可只复用工程参数。
    if(option){this.rainfall.source='historical-flood';this.rainfall.regionalMode=true;this.rainfall.range=[this.stage.startTime,this.stageEndTime];this.rainfall.region='余姚市'}
    this.rainfall.adoption=null;this.rainfall.editedPoints=[];this.rainfall.adoptedSeries=[];this.rainfall.patternBasis=null;delete this.rainfall.timeMapping
    this.syncRainCalculation();this.syncZoneRain();this.invalidateConfirmations()
   },
   changeInitialMode(){
    if(this.fixedLocked)return
    this.initialModeCache[this.lastInitialMode]=clone(this.initialRows)
    if(this.lastInitialMode==='soil')this.soilStateCache=this.initialSoilState
    const cache=this.initialModeCache[this.initialEntryMode]||[]
    this.initialRows=this.initialRows.map(row=>{const old=cache.find(item=>item.engineering===row.engineering);if(old)return clone(old);const next=clone(row);['wu0','wl0','wd0','s0','fr0'].forEach(key=>next[key]=null);return next})
    this.initialPool.forEach(row=>['wu0','wl0','wd0','s0','fr0'].forEach(key=>row[key]=null))
    this.initialSoilState=this.initialEntryMode==='soil'?this.soilStateCache:'';this.lastInitialMode=this.initialEntryMode;this.invalidateConfirmations()
   },
   loadSoilDefaults(){
    if(this.fixedLocked||this.initialEntryMode!=='soil')return
    this.initialPool=LandSurfaceInitials.createRows(this.memberOptions.map(row=>row.label),this.initialSoilState)
    const names=this.memberOptions.filter(row=>this.selectedMembers.includes(row.value)).map(row=>row.label)
    this.initialRows=clone(this.initialPool.filter(row=>names.includes(row.engineering)))
    this.initialOriginRows=clone(this.initialRows);this.invalidateConfirmations()
   },
  }
 }
})()
