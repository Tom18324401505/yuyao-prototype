;(function () {
  const F=ForecastContext, query=new URLSearchParams(location.search)
  const RETRIES='yy-forecast-retry-requests-v1'
  function readRetries(){const raw=localStorage.getItem(RETRIES);if(!raw)return {};const value=JSON.parse(raw);if(!value||typeof value!=='object'||Array.isArray(value))throw new Error('重试请求存储格式异常，原记录已保留');return value}
  const Page={
    name:'ForecastResultsPage',
    data(){return {
      narrow:innerWidth<700,tasks:[],taskKey:query.get('task')||'',dispatchId:query.get('dispatch')||'',error:'',segmentKey:'',metric:'level',activeTab:'chart',
      retryVisible:false,retryReason:'',retryRequest:null,linkVersion:0,
      columns:[{title:'时间',dataIndex:'time',width:175},{title:'库水位（m）',slotName:'level',width:135},{title:'入库流量（m³/s）',slotName:'inflow',width:165},{title:'出库流量（m³/s）',slotName:'outflow',width:165},{title:'降雨量（mm）',slotName:'rain',width:145},{title:'库容（万m³）',slotName:'capacity',width:150}],
    }},
    created(){this.refresh(false)},
    mounted() { addEventListener('resize', this.updateViewport) },
    beforeUnmount() { removeEventListener('resize', this.updateViewport) },
    computed:{
      context(){return F.resolve(this.tasks,this.taskKey,this.dispatchId)}, task(){return this.context.task}, dispatch(){return this.context.dispatch},
      contextError(){return this.error||this.context.error},
      taskOptions(){return this.tasks.map(t=>({label:(t.kind==='water'?'水库 · ':'平原 · ')+t.no+' · '+t.name,value:t.key}))},
      dispatchOptions(){return this.task?this.task.dispatches.map(d=>({label:d.id+' · '+F.statusMap[d.status].label,value:d.id})):[]},
      status(){return this.dispatch?F.statusMap[this.dispatch.status]:{label:'',color:'gray'}},
      segments(){return this.dispatch&&this.dispatch.segments?this.dispatch.segments:[]},
      activeData(){return this.dispatch?(this.segments.length?this.segments.find(s=>s.key===this.segmentKey)||null:this.dispatch):null},
      process(){return this.activeData?F.series(this.task,this.dispatch,this.activeData):{points:[],reason:'请选择调度'}},
      points(){return this.process.points},
      stats(){
        if(!this.points.length)return []
        const max=key=>{const vs=this.points.map(p=>p[key]).filter(v=>!F.empty(v)&&Number.isFinite(Number(v))).map(Number);return vs.length?Math.max(...vs):null}
        return [{label:'最高库水位',value:max('level'),unit:'m'},{label:'最大入库流量',value:max('inflow'),unit:'m³/s'},{label:'最大出库流量',value:max('outflow'),unit:'m³/s'},{label:'期末库水位',value:this.points[this.points.length-1].level,unit:'m'}]
      },
      chart(){
        const points=this.points, key=this.metric
        if(!points.length)return null
        const valid=points.filter(p=>!F.empty(p[key])&&Number.isFinite(Number(p[key])))
        if(!valid.length)return null
        const left=70,right=940,top=24,bottom=270
        let min=Math.min(...valid.map(p=>Number(p[key]))),max=Math.max(...valid.map(p=>Number(p[key])))
        const pad=Math.max((max-min)*0.15,key==='level'?0.1:1)
        min=key==='level'?min-pad:0;max+=pad
        const start=Date.parse(points[0].time.replace(' ','T')),end=Date.parse(points[points.length-1].time.replace(' ','T'))
        const x=p=>left+(Date.parse(p.time.replace(' ','T'))-start)/Math.max(1,end-start)*(right-left)
        const y=v=>bottom-(Number(v)-min)/Math.max(0.001,max-min)*(bottom-top)
        let open=false
        const path=points.map(p=>{if(F.empty(p[key])||!Number.isFinite(Number(p[key]))){open=false;return ''}const str=(open?'L':'M')+x(p).toFixed(2)+','+y(p[key]).toFixed(2);open=true;return str}).join(' ')
        return {left,right,top,bottom,path,unit:key==='level'?'m':'m³/s',
          dots:valid.map(p=>({x:x(p),y:y(p[key]),title:p.time+' · '+p[key]+(key==='level'?' m':' m³/s')})),
          yTicks:Array.from({length:5},(_,i)=>({y:top+(bottom-top)*i/4,label:(max-(max-min)*i/4).toFixed(key==='level'?2:0)})),
          xTicks:points.filter((_,i)=>i%Math.ceil(points.length/5)===0||i===points.length-1).map(p=>({x:x(p),label:p.t})),
        }
      },
      source(){return this.activeData&&this.activeData.inputs?this.activeData.inputs.source||'未提供':'未提供'},
      timeline(){
        if(!this.dispatch)return []
        const d=this.dispatch,rows=[]
        if(d.submitTime)rows.push({label:'调度记录时间',time:d.submitTime,state:'done'})
        if(d.confirmedAt)rows.push({label:'计算入参已保存',time:d.confirmedAt,state:'done'})
        rows.push({label:this.status.label,time:'',state:d.status==='failed'?'fail':d.status==='success'?'done':'active'})
        if(this.retryRequest)rows.push({label:'重试请求待模型接收',time:this.retryRequest.time,state:'wait'})
        return rows
      },
      noResultReason(){
        if(!this.dispatch)return ''
        if(this.dispatch.status==='failed')return this.dispatch.failReason||'该调度计算失败，模型未提供详细原因'
        if(this.dispatch.status==='prepared')return '计算入参已保存，等待模型平台计算'
        if(this.dispatch.status==='running')return '模型计算中，成果生成前不展示过程与指标'
        return this.process.reason
      },
      // 平原预报关联到现场工作·预报数据；linkVersion 用于推送后刷新
      linkRecord(){this.linkVersion;const store=window.FieldForecastStore;if(!store||!this.task||this.task.kind!=='plain'||!this.dispatch)return null;const hit=store.findBySource(this.task.key,this.dispatch.id);return hit&&hit.linked!==false?hit:null},
      canLinkPlain(){return !!(this.task&&this.task.kind==='plain'&&this.dispatch&&this.dispatch.status==='success')},
    },
    methods:{
      updateViewport() { this.narrow = innerWidth < 700 },
      time(value) { return F.formatTime(value) },
      refresh(notify=true){
        try{this.tasks=F.allTasks();this.error='';this.selectDispatch();this.linkVersion+=1;if(notify)ArcoVue.Message.success('已重新读取当前调度记录')}catch(e){this.error=e.message}
      },
      selectTask(){this.dispatchId='';this.segmentKey='';this.retryRequest=null;this.error='';this.syncUrl()},
      selectDispatch(){
        this.segmentKey=this.segments.length?this.segments[0].key:'';this.metric='level';this.retryVisible=false
        this.retryRequest=readRetries()[this.taskKey+'/'+this.dispatchId]||null
        this.syncUrl()
      },
      syncUrl(){history.replaceState(null,'',F.url('./forecast-results.html',this.taskKey,this.dispatchId))},
      format(v){return F.empty(v)?'—':String(v)},
      // 采用入参在任务详情页的入参信息中完整展示
      goInputs(){if(!this.dispatch)return;location.href=this.task.kind==='plain'?'./plain-forecast-tasks.html?task='+encodeURIComponent(this.taskKey):F.url('./reservoir-forecast-task-detail.html',this.taskKey,this.dispatchId)},
      goBack(){location.href=F.url(this.task&&this.task.kind==='plain'?'./plain-forecast-tasks.html':'./forecast-tasks.html')},
      openRetry(){if(!this.dispatch||this.dispatch.status!=='failed'||this.retryRequest)return;this.retryReason='';this.retryVisible=true},
      saveRetry(){
        if(!this.dispatch||this.dispatch.status!=='failed')return
        if(!this.retryReason.trim()){ArcoVue.Message.warning('请填写重试原因');return}
        try{
          const records=readRetries(),id=this.taskKey+'/'+this.dispatchId
          if(!records[id]){records[id]={task:this.taskKey,dispatch:this.dispatchId,reason:this.retryReason.trim(),time:new Date().toISOString(),status:'awaiting-model'};localStorage.setItem(RETRIES,JSON.stringify(records))}
          this.retryRequest=records[id];this.retryVisible=false
          ArcoVue.Message.success('重试请求已暂存，待模型平台接收')
        }catch(e){ArcoVue.Message.error(e.message)}
      },
      exportData(){
        if(!this.points.length||!this.dispatch)return
        const cell=value=>'"'+String(value===undefined||value===null?'':typeof value==='string'&&/^[=+\-@]/.test(value)?"'"+value:value).replace(/"/g,'""')+'"'
        const rows=[['关联状态',this.linkRecord?'已关联预报数据':'未关联'],['任务',this.task.no],['调度',this.dispatch.id],['工程',this.process.engineering],['阶段',this.activeData.label||this.task.stage],['时间','库水位(m)','入库流量(m³/s)','出库流量(m³/s)','降雨量(mm)','库容(万m³)'],...this.points.map(p=>[p.time,p.level,p.inflow,p.outflow,p.rain,p.capacity])]
        const blob=new Blob(['\uFEFF'+rows.map(row=>row.map(cell).join(',')).join('\r\n')],{type:'text/csv;charset=utf-8'})
        const url=URL.createObjectURL(blob),a=document.createElement('a');a.href=url;a.download=this.dispatch.id+'-'+(this.segmentKey||'result')+'.csv';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000)
      },
      linkToForecast(){
        const store=window.FieldForecastStore
        if(!store||!this.canLinkPlain)return
        const record=store.linkPlain(this.task,this.dispatch)
        this.linkVersion+=1
        ArcoVue.Message.success(record?'已关联到预报数据':'关联失败')
      },
      goForecastData(){if(!this.linkRecord)return;location.href='./field-forecast-result.html?task='+encodeURIComponent(this.linkRecord.key)},
    },
    template:`
      <div class="fr-page">
        <div class="fr-topbar"><a-button @click="goBack"><template #icon><icon-left /></template>返回任务列表</a-button><a-space><a-button :disabled="!dispatch" @click="goInputs">查看采用入参</a-button><a-button @click="refresh()"><template #icon><icon-refresh /></template>刷新记录</a-button></a-space></div>
        <a-card class="general-card pro-page-card">
          <div class="fr-context-picker"><a-form-item label="任务"><a-select v-model="taskKey" :options="taskOptions" allow-search placeholder="选择预报任务" @change="selectTask" /></a-form-item><a-form-item label="调度"><a-select v-model="dispatchId" :options="dispatchOptions" :disabled="!task" placeholder="选择所属调度" @change="selectDispatch" /></a-form-item></div>
          <a-alert v-if="contextError" type="error" :closable="false">{{contextError}}</a-alert>
          <template v-if="dispatch&&!contextError"><div class="fr-card-head"><span class="fr-card-title">{{task.name}}</span><a-space><a-tag :color="status.color">{{status.label}}</a-tag><a-tag v-if="canLinkPlain" :color="linkRecord?'green':'gray'">{{linkRecord?'已关联预报数据':'未关联预报数据'}}</a-tag></a-space></div>
            <a-descriptions :column="narrow?1:2" :label-style="{width:'100px'}"><a-descriptions-item label="任务编号">{{task.no}}</a-descriptions-item><a-descriptions-item label="执行调度">{{dispatch.id}}</a-descriptions-item><a-descriptions-item label="方案版本">{{dispatch.schemeVersion||'未关联'}}</a-descriptions-item><a-descriptions-item label="成果版本">{{dispatch.resultVersion||'未提供'}}</a-descriptions-item></a-descriptions>
          </template><a-empty v-else-if="!contextError" :description="task&&!task.dispatches.length?'该任务尚未创建调度':'请选择任务和调度'" />
        </a-card>
        <template v-if="dispatch&&!contextError">
          <a-card class="general-card pro-page-card"><div class="fr-card-head"><span class="fr-card-title">计算状态</span><a-button v-if="dispatch.status==='failed'" :disabled="!!retryRequest" @click="openRetry">{{retryRequest?'重试请求待接收':'原调度重试'}}</a-button></div>
            <div class="fr-timeline"><div v-for="(item,i) in timeline" :key="i" class="fr-timeline-item" :class="'is-'+item.state"><span class="fr-timeline-dot"></span><div class="fr-timeline-top"><span class="fr-timeline-label">{{item.label}}</span><span class="fr-timeline-time">{{time(item.time)}}</span></div></div></div>
            <a-alert v-if="dispatch.status!=='success'" :type="dispatch.status==='failed'?'error':'info'" :closable="false" class="fr-status-alert">{{noResultReason}}</a-alert>
          </a-card>
          <a-card v-if="dispatch.status==='success'" class="general-card pro-page-card">
            <div class="fr-card-head"><span class="fr-card-title">成果过程与分析</span><a-space wrap><a-button :disabled="!points.length" @click="exportData">导出分析数据</a-button><a-button v-if="linkRecord" @click="goForecastData">查看预报数据</a-button><a-button v-if="canLinkPlain" type="primary" @click="linkToForecast">{{linkRecord?'重新关联':'关联到预报数据'}}</a-button></a-space></div>
            <div v-if="segments.length" class="fr-period-bar"><a-radio-group v-model="segmentKey" type="button"><a-radio v-for="segment in segments" :key="segment.key" :value="segment.key">{{segment.label}}</a-radio></a-radio-group></div>
            <a-descriptions v-if="activeData" :column="1" :label-style="{width:'100px'}"><a-descriptions-item label="计算时段">{{activeData.range||task.timeRange||'未提供'}}</a-descriptions-item><a-descriptions-item label="资料来源">{{source}}</a-descriptions-item><a-descriptions-item v-if="process.engineering" label="成果工程">{{process.engineering}}</a-descriptions-item></a-descriptions>
            <a-empty v-if="!points.length" :description="noResultReason" />
            <template v-else>
              <div class="fr-period-metrics"><div v-for="stat in stats" :key="stat.label" class="fr-period-metric"><span>{{stat.label}}</span><b>{{format(stat.value)}} <small>{{stat.unit}}</small></b></div></div>
              <a-tabs v-model:active-key="activeTab" class="fr-tabs"><a-tab-pane key="chart" title="过程图">
                <div class="fr-period-bar"><a-radio-group v-model="metric" type="button" size="small"><a-radio value="level">库水位</a-radio><a-radio value="inflow">入库流量</a-radio><a-radio value="outflow">出库流量</a-radio></a-radio-group></div>
                <div class="fr-chart-wrap" v-if="chart"><svg class="fr-chart-svg" viewBox="0 0 1000 320" role="img" :aria-label="process.engineering+' '+(metric==='level'?'库水位':metric==='inflow'?'入库流量':'出库流量')+'过程线'">
                  <line :x1="chart.left" :y1="chart.bottom" :x2="chart.right" :y2="chart.bottom" class="fr-axis" /><line :x1="chart.left" :y1="chart.top" :x2="chart.left" :y2="chart.bottom" class="fr-axis" />
                  <g v-for="(tick,i) in chart.yTicks" :key="'y'+i"><line :x1="chart.left" :y1="tick.y" :x2="chart.right" :y2="tick.y" class="fr-grid" /><text :x="chart.left-12" :y="tick.y+4" text-anchor="end" class="fr-tick-text">{{tick.label}}</text></g>
                  <path :d="chart.path" class="fr-line" :class="'fr-line--'+metric" /><circle v-for="(dot,i) in chart.dots" :key="i" :cx="dot.x" :cy="dot.y" r="3" class="fr-point"><title>{{dot.title}}</title></circle>
                  <text v-for="(tick,i) in chart.xTicks" :key="'x'+i" :x="tick.x" :y="chart.bottom+24" text-anchor="middle" class="fr-tick-text">{{tick.label}}</text><text :x="chart.left" :y="14" class="fr-axis-text">{{chart.unit}}</text>
                </svg></div><a-empty v-else description="该指标未提供有效值" />
              </a-tab-pane><a-tab-pane key="table" title="过程表"><a-table :columns="columns" :data="points" :pagination="false" :bordered="false" :scroll="{x:935}" row-key="time"><template #level="{record}">{{format(record.level)}}</template><template #inflow="{record}">{{format(record.inflow)}}</template><template #outflow="{record}">{{format(record.outflow)}}</template><template #rain="{record}">{{format(record.rain)}}</template><template #capacity="{record}">{{format(record.capacity)}}</template></a-table></a-tab-pane></a-tabs>
              <div class="fr-watermark"><div class="fr-watermark-head">业务关注指标</div><div class="fr-watermark-grid"><div class="fr-watermark-item"><span>超汛限可纳雨量（mm）</span><b class="is-missing">—</b></div><div class="fr-watermark-item"><span>超设计可纳雨量（mm）</span><b class="is-missing">—</b></div><div class="fr-watermark-item"><span>可纳库容（万m³）</span><b class="is-missing">—</b></div></div></div>
            </template>
          </a-card>
        </template>
        <a-modal v-if="retryVisible" :visible="true" title="原调度技术重试" title-align="start" width="min(540px,100vw)" @cancel="retryVisible=false"><a-descriptions :column="1"><a-descriptions-item label="原调度">{{dispatch.id}}</a-descriptions-item><a-descriptions-item label="采用输入">沿用原调度与原快照，不新建调度</a-descriptions-item></a-descriptions><a-form layout="vertical"><a-form-item label="重试原因" required><a-textarea v-model="retryReason" :auto-size="{minRows:2,maxRows:4}" /></a-form-item></a-form><template #footer><a-button @click="retryVisible=false">取消</a-button><a-button type="primary" @click="saveRetry">登记重试请求</a-button></template></a-modal>
      </div>
    `,
  }
  mountProPage({pageKey:'forecast/results',title:'调度计算与成果',pageComponent:Page,breadcrumb:true})
})()
