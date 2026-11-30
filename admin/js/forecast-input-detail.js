;(function(){
 // 区域降雨过程 / 蒸发过程：按调度入参快照只读展示；切换区域页签后，标题右侧统计当前区域的累计降雨总量。
 const valid=v=>v!==null&&v!==undefined&&v!==''&&Number.isFinite(Number(v))&&Number(v)>=0
 window.ForecastInputDetail={components:{ForecastInputSeries},props:['snapshot'],data(){return{regionKey:''}},
 computed:{
  processes(){return this.snapshot.inputProcesses||{rain:[],evap:[]}},
  // 切换调度后快照区域会变化，已选页签不在新快照内时回退到首个区域，避免页签选中而内容为空。
  activeRegion(){const rain=this.processes.rain;return rain.find(region=>region.key===this.regionKey)||rain[0]||null},
  // 任一时段雨量缺失或无效时不给出合计，口径与发起页「累计面雨量」一致。
  rainTotal(){const rows=this.activeRegion?this.activeRegion.rows:[];return rows.length&&rows.every(row=>valid(row.rainfall))?Math.round(rows.reduce((sum,row)=>sum+Number(row.rainfall),0)*1000)/1000:null}
 },
 methods:{changeRegion(key){this.regionKey=key}},
 template:`<div>
 <a-card v-if="snapshot.inputMode==='RAINFALL'" class="general-card pro-page-card"><div class="rftd-card-head"><h3 class="rftd-card-title">区域降雨过程</h3><span v-if="activeRegion" class="rftd-card-meta">累计降雨总量 <strong>{{rainTotal===null?'—':rainTotal}}</strong> mm</span></div><a-tabs v-if="processes.rain.length" :active-key="activeRegion.key" @change="changeRegion"><a-tab-pane v-for="region in processes.rain" :key="region.key" :title="region.name"><forecast-input-series v-if="region.rows.length" :rows="region.rows" /><a-empty v-else description="该区降雨过程未提供" /></a-tab-pane></a-tabs><a-empty v-else description="历史快照未保存降雨过程" /></a-card>
 <slot name="surface"></slot>
 <a-card v-if="snapshot.inputMode==='RAINFALL'" class="general-card pro-page-card"><h3 class="rftd-card-title">蒸发过程</h3><forecast-input-series v-if="processes.evap.length" :rows="processes.evap" field="value" label="蒸发量" unit="mm/d" kind="line" /><a-empty v-else description="历史快照未保存蒸发过程" /></a-card>
 </div>`}
})()
