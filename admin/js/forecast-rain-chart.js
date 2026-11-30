;(function(){
 window.ForecastRainChart={
  props:{rows:{type:Array,default:()=>[]}},
  template:'<div class="fc-rain-chart" ref="chart" role="img" aria-label="逐时降雨柱状图，单位毫米"></div>',
  mounted(){this.chart=new G2.Chart({container:this.$refs.chart,autoFit:true,height:260});this.draw();this.observer=new ResizeObserver(()=>{if(this.chart)this.chart.changeSize(Math.max(200,this.$refs.chart.clientWidth),260)});this.observer.observe(this.$refs.chart)},
  beforeUnmount(){if(this.observer)this.observer.disconnect();if(this.chart)this.chart.destroy()},
  watch:{rows:{deep:true,handler(){this.draw()}}},
  methods:{draw(){if(!this.chart)return;const data=this.rows.filter(row=>row.rainfall!==null&&row.rainfall!==''&&Number.isFinite(Number(row.rainfall))&&Number(row.rainfall)>=0).map(row=>({time:row.time,rainfall:Number(row.rainfall)}));this.chart.options({type:'interval',data,encode:{x:'time',y:'rainfall'},scale:{y:{domainMin:0,nice:true}},axis:{x:{title:false,labelAutoHide:true,labelAutoRotate:false,labelFontSize:12,labelFormatter:value=>String(value).slice(5,10)+' '+String(value).slice(11,16)},y:{title:'雨量（mm）',labelFontSize:12}},style:{fill:'#6c5ce7'},animate:false,tooltip:{title:'time',items:[{channel:'y',name:'时段雨量（mm）'}]}});this.chart.render().catch(error=>{console.error(error)})}}
 }
})()
