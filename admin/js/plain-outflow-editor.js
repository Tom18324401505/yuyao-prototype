;(function () {
  const clone = value => PlainForecastData.clone(value)
  window.PlainOutflowEditor = {
    data() { return { outflowOriginal:null, flowImportVisible:false, flowImportBusy:false, flowSheets:[], flowSheet:0, flowFileName:'', flowFileContext:'', flowImportToken:0, flowOriginalOnly:false } },
    beforeUnmount() { this.flowImportToken++ },
    computed: {
      outflowContext() {
        const row=this.outflowForm, period=this.calculationRange
        return row&&period?{key:row.key,name:row.name,start:period.start,end:period.end,mode:'plain-outflow',valueHeader:'出库流量（m³/s）'}:null
      },
      flowPreview() {
        if (this.flowOriginalOnly) return {rows:this.outflowForm&&this.outflowForm.processAdoption?this.outflowForm.processAdoption.originalPoints:[],errors:[]}
        if (!this.outflowContext||!this.flowSheets[this.flowSheet]) return {rows:[],errors:['请先配置计算时段并选择工作表']}
        try {return ForecastProcessTools.parseSheet(this.flowSheets[this.flowSheet],this.outflowContext,PlainForecastData.processIssues)}
        catch(error){return{rows:[],errors:[error.message]}}
      },
      outflowPointIssues() {
        if(!this.outflowForm||this.outflowForm.mode!=='series')return[]
        const period=this.calculationRange
        return period?PlainForecastData.processIssues(this.outflowForm.points,period.start,period.end,'value'):['计算时段无效']
      },
    },
    methods: {
      ensureOutflowSeries() {
        if(this.outflowForm.mode==='series'&&!this.outflowForm.points.length&&this.calculationRange)this.outflowForm.points=[{time:this.calculationRange.start,value:null},{time:this.calculationRange.end,value:null}]
      },
      addOutflowPoint() {
        if(this.outflowForm.points.length>=ForecastProcessTools.MAX_ROWS){ArcoVue.Message.warning('过程不能超过10000行');return}
        this.outflowForm.points.push({time:'',value:null})
      },
      downloadOutflowTemplate() {
        if(!this.outflowContext){ArcoVue.Message.warning('请先配置有效的预报时段');return}
        ForecastProcessTools.download(ForecastProcessTools.workbook(ForecastProcessTools.template(this.outflowContext)),this.outflowForm.name+'-平原出库分配模板.xlsx')
      },
      pickOutflowFile() {
        if(!this.outflowContext){ArcoVue.Message.warning('请先配置有效的预报时段');return}
        this.flowFileContext=PlainForecastData.signature(this.outflowContext);this.flowImportToken++
        this.$refs.outflowFile.value='';this.$refs.outflowFile.click()
      },
      async onOutflowFile(event) {
        const file=event.target.files[0];if(!file)return
        const token=this.flowImportToken,context=this.flowFileContext,form=this.outflowForm
        this.flowImportBusy=true
        try {
          const sheets=await ForecastProcessTools.readFile(file)
          if(token!==this.flowImportToken||form!==this.outflowForm||!this.outflowModalVisible||context!==PlainForecastData.signature(this.outflowContext))return
          this.flowSheets=sheets;this.flowSheet=0;this.flowFileName=file.name;this.flowOriginalOnly=false;this.flowImportVisible=true
        }catch(error){ArcoVue.Message.error('导入未应用：'+error.message)}
        finally{if(token===this.flowImportToken)this.flowImportBusy=false}
      },
      applyOutflowImport() {
        if(this.flowFileContext!==PlainForecastData.signature(this.outflowContext)){ArcoVue.Message.warning('计算时段或水库已变化，请重新导入');return}
        if(this.flowPreview.errors.length)return
        const row=this.outflowForm,before=clone(row.points),points=clone(this.flowPreview.rows)
        row.processHistory=(row.processHistory||[]).concat({action:'import',time:new Date().toISOString(),before,after:clone(points),previousAdoption:clone(row.processAdoption||null)})
        row.points=points;row.mode='series';row.override=null
        row.processAdoption={id:crypto.randomUUID(),source:'file',fileName:this.flowFileName,sheetName:this.flowSheets[this.flowSheet].name,name:row.name,unit:'m³/s',range:clone(this.calculationRange),adoptedAt:new Date().toISOString(),originalPoints:clone(points)}
        if(!String(row.evidence||'').trim())row.evidence=this.flowFileName+' / '+row.processAdoption.sheetName
        this.flowImportVisible=false;ArcoVue.Message.success('已载入编辑副本，请保存本库分配')
      },
      showOutflowOriginal() {this.flowOriginalOnly=true;this.flowImportVisible=true},
      recordOutflowManual() {
        const row=this.outflowForm
        if(row.mode==='series') {
          if(!row.processAdoption)row.processAdoption={id:crypto.randomUUID(),source:'manual',name:row.name,unit:'m³/s',range:clone(this.calculationRange),adoptedAt:new Date().toISOString(),originalPoints:clone(row.points)}
          const last=(row.processHistory||[]).slice(-1)[0],before=last?last.after:row.processAdoption.originalPoints
          if(PlainForecastData.signature(before)!==PlainForecastData.signature(row.points))row.processHistory=(row.processHistory||[]).concat({action:'manual',time:new Date().toISOString(),before:clone(before),after:clone(row.points)})
        }
        if(this.outflowOriginal&&this.outflowOriginal.mode&&this.outflowOriginal.mode!==row.mode)row.processHistory=(row.processHistory||[]).concat({action:'change-mode',time:new Date().toISOString(),before:clone(this.outflowOriginal),after:{mode:row.mode,override:row.override,points:clone(row.points)}})
      },
    },
  }
})()
