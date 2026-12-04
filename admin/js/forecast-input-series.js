;(function(){
 window.ForecastInputSeries={props:{rows:{type:Array,default:()=>[]},field:{default:'rainfall'},label:{default:'时段降雨量'},unit:{default:'mm'},kind:{default:'interval'}},
 computed:{columns(){return[{title:'时间',dataIndex:'time',width:165},...(this.kind==='interval'&&this.rows.some(r=>r.endTime)?[{title:'时段结束',dataIndex:'endTime',width:165}]:[]),{title:this.label+'（'+this.unit+'）',dataIndex:this.field,width:135}]}},
 mounted(){
   this.observer=new ResizeObserver(()=>this.scheduleDraw())
   this.observer.observe(this.$refs.plot)
   this.scheduleDraw()
 },
 beforeUnmount(){
   this.observer.disconnect()
   cancelAnimationFrame(this.frame)
   if(this.chart)this.chart.destroy()
 },
 watch:{rows:{deep:true,handler(){this.dirty=true;this.scheduleDraw()}}},
 methods:{
   scheduleDraw(){
     if(this.frame)return
     this.frame=requestAnimationFrame(()=>{this.frame=0;this.draw()})
   },
   draw(){
     const host=this.$refs.plot,width=host?.clientWidth
     if(!width||this.rendering)return
     if(this.chart&&this.width===width&&!this.dirty)return
     if(!this.chart)this.chart=new G2.Chart({container:host,width,height:245})
     this.width=width
     this.dirty=false
     const data=this.rows.filter(r=>r[this.field]!==null&&r[this.field]!==undefined&&Number.isFinite(Number(r[this.field])))
     const maxTicks=width<400?4:6
     this.chart.options({
       type:this.kind,width,height:245,data,encode:{x:'time',y:this.field},
       scale:{y:{domainMin:0,...(this.kind==='line'?{domainMax:Math.max(1,...data.map(r=>Number(r[this.field])))*1.15}:{})}},
       axis:{x:{title:false,labelAutoHide:true,labelAutoRotate:false,labelFormatter:v=>data.findIndex(r=>r.time===v)%Math.max(1,Math.ceil(data.length/maxTicks))===0?String(v).slice(5,16):''},y:{title:this.label+'（'+this.unit+'）'}},
       style:{fill:'#6c5ce7',stroke:this.kind==='line'?'#1687ff':undefined},
       tooltip:{title:'time',items:[{channel:'y',name:this.label+'（'+this.unit+'）'}]},
       animate:false,
     })
     this.rendering=true
     this.chart.render().catch(console.error).finally(()=>{
       this.rendering=false
       if(this.$refs.plot)this.scheduleDraw()
     })
   },
 },
 template:`<div class="forecast-input-series"><div ref="plot" role="img" :aria-label="label+'过程图'" style="min-width:0;width:100%"></div><a-table :columns="columns" :data="rows" :pagination="{pageSize:6}" :scroll="{x:field==='rainfall'?465:300,y:245}" size="small" row-key="time" /></div>`}
})()
