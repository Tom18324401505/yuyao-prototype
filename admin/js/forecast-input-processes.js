;(function(){
 const clone=v=>JSON.parse(JSON.stringify(v)),valid=v=>v!==null&&v!==undefined&&v!==''&&Number.isFinite(Number(v))&&Number(v)>=0
 const stamp=ms=>{const d=new Date(ms),p=n=>String(n).padStart(2,'0');return `${d.getFullYear()}-${p(d.getMonth()+1)}-${p(d.getDate())} ${p(d.getHours())}:${p(d.getMinutes())}`}
 const labels={'yanhua':'烟花雨型','feite':'菲特雨型','average':'平均','shenzhen':'深圳暴雨','lekima':'利奇马雨型'}
 function basis(pattern){
  if(pattern==='average')return{pattern,weights:[1],source:'均匀分配'}
  const records=window.ForecastPreparationData?ForecastPreparationData.current('designs'):[]
  const r=records.find(r=>r.pattern===(labels[pattern]||pattern)&&Array.isArray(r.series)&&r.series.length&&r.series.every(valid)&&r.series.some(v=>Number(v)>0))
  return r?{pattern,weights:r.series.map(Number),source:r.name,sourceId:r.id,sourceSnapshot:clone(r)}:null
 }
 // 将既有雨型的归一化累计权重按相对历时映射到采用时段；按小时积分，末段保留不足一小时的实际时长。
 function rain(total,range,b){
  if(!valid(total)||!b||!b.weights||!b.weights.length)return[]
  const a=Date.parse(String(range[0]).replace(' ','T')),end=Date.parse(String(range[1]).replace(' ','T')),duration=end-a,w=b.weights,sum=w.reduce((s,v)=>s+Number(v),0)
  if(!Number.isFinite(duration)||duration<=0||duration/3600000>5000||sum<=0)return[]
  const prefix=[0];w.forEach(v=>prefix.push(prefix.at(-1)+Number(v)))
  const cumulative=t=>{const x=Math.min(w.length,Math.max(0,(t-a)/duration*w.length)),i=Math.floor(x);return i>=w.length?Number(total):Number(total)*(prefix[i]+(x-i)*w[i])/sum}
  const rows=[];let assigned=0
  for(let t=a;t<end;t+=3600000){const next=Math.min(t+3600000,end),target=next===end?Number(total):Math.round(cumulative(next)*1e6)/1e6,v=target-assigned;rows.push({time:stamp(t),endTime:stamp(next),rainfall:Number(v.toFixed(6))});assigned=target}
  return rows
 }
 // 复制最终区域过程：采用副本带 datasetAdoption 时，余姚市与各库区过程直接取自数据集的最终区域过程。
 // 时间按采用开始时间平移（相对历时的数据集按采用开始时间起算），过程值不重新生成；库区按区域名称对应数据集中的区域。
 function copiedRows(r,range){
  const copy=r.adoption;if(!copy||!copy.datasetAdoption||!copy.sourceRecord)return null
  const dataset=(copy.sourceRecord.rainfall&&copy.sourceRecord.rainfall.dataset)||copy.sourceRecord.dataset
  const start=Date.parse(String(range[0]||'').replace(' ','T'))
  if(!dataset||!Array.isArray(dataset.regions)||!Array.isArray(dataset.durations)||!dataset.durations.length||!Number.isFinite(start))return null
  const normal=n=>String(n||'').replace(/水库|库区|以上/g,'').trim()
  const rows=region=>{const list=[];let begin=0;dataset.durations.forEach((d,i)=>{const end=begin+Number(d)*3600000;list.push({time:stamp(start+begin),endTime:stamp(start+end),rainfall:region.series[i]});begin=end});return list}
  return name=>{const region=dataset.regions.find(x=>normal(x.name)===normal(name));return region&&Array.isArray(region.series)?rows(region):[]}
 }
 function build(p){
  if(p.inputMode!=='RAINFALL')return{rain:[],evap:[]}
  const r=p.rainfall,manual=r.source==='manual'||r.regionalMode,b=r.patternBasis,range=r.range||[],base=manual?[]:r.source==='design'?(r.adoptedSeries||[]).map((v,i)=>({time:stamp(Date.parse(String(range[0]).replace(' ','T'))+i*Number(r.adoption&&r.adoption.sourceRecord.step)*3600000),rainfall:v})):clone(r.adoption?.sourceRecord.baseRainProcess||r.editedPoints||[])
  const cityTotal=manual&&valid(r.manualTotal)?Number(r.manualTotal)*(r.regionalMode?Number(p.unified.areaCoef):1):null
  const copied=copiedRows(r,range),rainRegions=copied?[{key:'city',name:'余姚市',total:valid(r.manualTotal)?Number(r.manualTotal):null,rows:copied('余姚市')},...p.zones.map(z=>({key:z.key,name:z.name,total:z.total,rows:copied(z.name)}))]:[{key:'city',name:manual?'余姚市':r.adoption?.sourceRecord.referenceRegion||r.region,total:cityTotal,rows:manual?rain(cityTotal,range,b):base},...p.zones.map(z=>({key:z.key,name:z.name,total:z.total,rows:manual?rain(z.total,range,b):base.map(row=>({...row,rainfall:valid(row.rainfall)&&valid(z.areaCoef)?Number((Number(row.rainfall)*Number(z.areaCoef)).toFixed(6)):null}))}))]
  const parts=ReservoirTaskStore.periods(p.stage),start=parts[0]&&Date.parse(parts[0].start.replace(' ','T')),end=parts.length&&Date.parse(parts.at(-1).end.replace(' ','T')),evap=[]
  if(Number.isFinite(start)&&end>start&&valid(p.unified.evap))for(let t=start;t<=end;t+=3600000)evap.push({time:stamp(t),value:Number(p.unified.evap)});
  if(evap.length&&evap.at(-1).time!==stamp(end))evap.push({time:stamp(end),value:Number(p.unified.evap)})
  const evapRegions=(p.zones||[]).filter(z=>valid(z.evap)).map(z=>({key:z.key,name:z.name,rows:evap.map(row=>({time:row.time,value:Number(z.evap)}))}));
  return{rain:rainRegions,evap,evapRegions,evapUnit:'mm/d',evapBasis:'统一蒸发输入值，按常值过程展示',patternBasis:b?clone(b):null,datasetAdopted:!!copied}
 }
 window.ForecastInputProcesses={basis,rain,build}
})()
