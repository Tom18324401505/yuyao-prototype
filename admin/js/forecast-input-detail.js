;(function(){
 // 市域合计独立于所选库区；两个数字都取自本批采用过程。
 const valid=v=>v!==null&&v!==undefined&&v!==''&&Number.isFinite(Number(v))&&Number(v)>=0
 const totalOf=region=>{
  const rows=region?.rows||[]
  return rows.length&&rows.every(row=>valid(row.rainfall))?Math.round(rows.reduce((sum,row)=>sum+Number(row.rainfall),0)*1000)/1000:null
 }
 window.ForecastInputDetail={components:{ForecastInputSeries},props:['snapshot','rainSource'],data(){return{regionKey:''}},
 computed:{
  processes(){return this.snapshot.inputProcesses||{rain:[],evap:[]}},
  // 切换调度后快照区域会变化，已选页签不在新快照内时回退到首个区域，避免页签选中而内容为空。
  cityRegion(){return this.processes.rain.find(region=>region.key==='city'||region.name==='余姚市')||null},
  activeRegion(){const rain=this.processes.rain;return rain.find(region=>region.key===this.regionKey)||this.cityRegion||rain[0]||null},
  cityTotal(){return totalOf(this.cityRegion)},
  rainTotal(){return totalOf(this.activeRegion)}
 },
 methods:{changeRegion(key){this.regionKey=key}},
 template:`<div>
 <a-card v-if="snapshot.inputMode==='RAINFALL'" class="general-card pro-page-card">
  <div class="rftd-card-head">
   <h3 class="rftd-card-title">区域降雨过程</h3>
   <div class="rftd-rain-totals rftd-card-meta">
    <span v-if="rainSource">降雨来源 <strong>{{ rainSource }}</strong></span>
    <span>余姚市累计降雨总量 <strong>{{ cityTotal ?? '—' }}</strong> mm</span>
    <span v-if="activeRegion && activeRegion !== cityRegion">{{ activeRegion.name }}累计降雨总量 <strong>{{ rainTotal ?? '—' }}</strong> mm</span>
   </div>
  </div>
  <a-tabs v-if="activeRegion" :active-key="activeRegion.key" @change="changeRegion">
   <a-tab-pane v-for="region in processes.rain" :key="region.key" :title="region.name">
    <forecast-input-series v-if="region.rows.length" :rows="region.rows" />
    <a-empty v-else description="该区降雨过程未提供" />
   </a-tab-pane>
  </a-tabs>
  <a-empty v-else description="历史快照未保存降雨过程" />
 </a-card>
 <slot name="surface"></slot>
 <a-card v-if="snapshot.inputMode==='RAINFALL'" class="general-card pro-page-card">
 <h3 class="rftd-card-title">蒸发过程</h3>
 <a-tabs v-if="(processes.evapRegions||[]).length">
 <a-tab-pane v-for="region in processes.evapRegions" :key="region.key" :title="region.name">
 <forecast-input-series :rows="region.rows" field="value" label="蒸发强度" unit="mm/d" kind="line" />
 </a-tab-pane></a-tabs>
 <forecast-input-series v-else-if="processes.evap.length" :rows="processes.evap" field="value" label="蒸发量" unit="mm/d" kind="line" />
 <a-empty v-else description="历史快照未保存蒸发过程" />
 </a-card>
 </div>`}
})()
