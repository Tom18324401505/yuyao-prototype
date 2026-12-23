;(function () {
  const storageKey = 'yy.dispatch.consultations.v1'
  const expertKeys = ['number', 'name', 'unit', 'role', 'type', 'region', 'contact']
  function read() {
    const raw = localStorage.getItem(storageKey)
    if (!raw) return { experts: [], records: [], lastNumber: 0 }
    const state = JSON.parse(raw)
    if (!Array.isArray(state.experts) || !Array.isArray(state.records)) throw Error('会商数据无法读取')
    return state
  }
  const copy = value => JSON.parse(JSON.stringify(value))
  function download(name, rows) {
    const cell = value => {
      let str = String(value ?? '')
      if (/^[\s]*[=+@-]/.test(str)) str = "'" + str
      return '"' + str.replace(/"/g, '""') + '"'
    }
    const csv = rows.map(row => row.map(cell).join(',')).join('\r\n')
    const url = URL.createObjectURL(new Blob(['\uFEFF', csv], { type: 'text/csv;charset=utf-8' }))
    const link = document.createElement('a')
    link.href = url
    link.download = name + '.csv'
    link.click()
    setTimeout(() => URL.revokeObjectURL(url), 1000)
  }
  const page = {
    template: '#consult-page',
    data() {
      return {
        records: [], experts: [], tab: 'records', mode: '', draft: {}, error: '',
        filters: {recordType:'', day:'', nameQuery:'', expertType:''}, pageSize:10, pageNumber:1,
        nameQuery: '', personQuery: '', expertType: '', recordType: '', day: '', deleteGroup: '',
        expertKeys, expertHeaders: ['专家编号','专家姓名','所在单位','职务/职称','专家类型','所在区域','联系方式'],
        recordHeaders: ['会商标题','参会专家','日期','内容主题','会议一致建议','会商方案'],
        expertTypes: ['防洪调度专家','防汛抢险专家','综合业务专家'],
        meetingTypes: ['平原预报','水库群预报','小流域预报'],
        events: Forecast2Store.getFloodEvents(), plans: Forecast2Store.getDispatchPresets()
      }
    },
    computed: {
      isRecords() { return this.tab === 'records' },
      rows() { return this.isRecords ? this.visibleRecords : this.visibleExperts },
      currentPage() { return Math.min(this.pageNumber, Math.max(1,Math.ceil(this.rows.length/this.pageSize))) },
      pageRows() { const start=(this.currentPage-1)*this.pageSize; return this.rows.slice(start,start+this.pageSize) },
      emptyText() {
        if (this.isRecords) return this.records.length ? '没有符合条件的会商记录' : '暂无会商记录'
        return this.experts.length ? '没有符合条件的专家' : '暂无专家，请先新增专家'
      },
      columns() {
        const fields = this.isRecords ? ['title','people','time','topic','consensus','plan'] : expertKeys
        const headers = this.isRecords ? this.recordHeaders : this.expertHeaders
        const widths = this.isRecords ? [undefined,160,160,180,175,86] : [96,130,undefined,136,144,116,150]
        const columns = fields.map((field,i) => ({
          title:headers[i], dataIndex:field, width:widths[i], ellipsis:true, tooltip:true,
          render:({record}) => {
            if (field === 'people') return record.people.map(p=>p.name).join('、')
            if (field === 'time') return record.time.replace('T',' ')
            return String(record[field] || '—')
          }
        }))
        if (this.isRecords) columns[5]={title:'会商方案',slotName:'plan',width:86}
        return columns.concat({title:'操作',slotName:'operations',fixed:'right',width:this.isRecords ? 164 : 116})
      },
      visibleRecords() {
        return this.records.filter(r => (!this.recordType || r.type === this.recordType) && (!this.day || r.time.startsWith(this.day)))
          .sort((a,b) => b.time.localeCompare(a.time))
      },
      visibleExperts() {
        return this.experts.filter(p => p.name.includes(this.nameQuery) && (!this.expertType || p.type === this.expertType))
      },
      candidates() {
        const people = new Map(this.experts.map(p => [p.id,p]))
        for (const p of this.draft.people || []) people.set(p.id,p)
        return [...people.values()].filter(p => p.name.includes(this.personQuery))
      },
      planOptions() { return [...new Set([...this.plans.map(p => p.name), this.draft.plan].filter(Boolean))] },
      dialogTitle() {
        if (this.mode === 'meeting') return this.draft.id ? '编辑会商记录' : '开启会商'
        if (this.mode === 'expert') return this.draft.id ? '编辑专家' : '新增专家'
        return this.mode === 'plan' ? '会商方案' : '删除确认'
      }
    },
    watch: {tab() { this.pageNumber=1 }},
    mounted() {
      try { this.load(read()) } catch (_) { this.$message.error('会商数据读取失败，请检查浏览器存储') }
    },
    methods: {
      required(label) { return [{required:true,message:'请填写'+label}] },
      search() {
        if (this.isRecords) { this.day=this.filters.day; this.recordType=this.filters.recordType }
        else { this.nameQuery=(this.filters.nameQuery || '').trim(); this.expertType=this.filters.expertType }
        this.pageNumber=1
      },
      resetSearch() {
        for (const key of this.isRecords ? ['day','recordType'] : ['nameQuery','expertType']) this.filters[key]=''
        this.search()
      },
      async submitEditor() {
        for (const key of ['name','title','topic','unit','role','region','contact','place','event']) {
          if (typeof this.draft[key]==='string') this.draft[key]=this.draft[key].trim()
        }
        if (await this.$refs.editor.validate()) return
        if (this.mode==='expert') this.saveExpert()
        else this.saveMeeting()
      },
      load(state) { this.experts = state.experts; this.records = state.records },
      commit(change) {
        try {
          const state = read()
          change(state)
          localStorage.setItem(storageKey, JSON.stringify(state))
          this.load(state)
          this.close()
        } catch (err) { this.error = '保存失败：' + err.message }
      },
      open(mode, data) {
        this.error = ''
        this.mode = mode
        this.draft = copy(data)
        if (mode==='meeting') {
          this.draft.time=this.draft.time.replace('T',' ')
          this.draft.year=this.draft.year ? Number(this.draft.year) : undefined
        }
      },
      close() { this.mode='' },
      openExpert(person) { this.open('expert', person || {name:'',type:'',unit:'',role:'',region:'',contact:''}) },
      openMeeting(record) {
        this.personQuery = ''
        const now = new Date()
        const time = new Date(now.getTime() - now.getTimezoneOffset()*60000).toISOString().slice(0,16)
        this.open('meeting', record || {title:'',time,place:'',type:'',year:now.getFullYear(),event:'',plan:'',people:[],topic:'',consensus:''})
      },
      togglePerson(person, checked) {
        if (checked) this.draft.people.push({...person, opinion: person.opinion || ''})
        else this.draft.people = this.draft.people.filter(p => p.id !== person.id)
      },
      saveExpert() {
        this.commit(state => {
          const person = copy(this.draft)
          if (person.id) this.replace(state.experts,person)
          else {
            person.id = crypto.randomUUID()
            person.number = ++state.lastNumber
            state.experts.push(person)
          }
        })
      },
      replace(list,item) {
        const index = list.findIndex(x => x.id === item.id)
        if (index < 0) throw Error('该记录已被删除')
        list.splice(index,1,item)
      },
      saveMeeting() {
        if (!this.draft.people.length) { this.error='请选择至少一位参会专家'; return }
        this.commit(state => {
          const record = copy(this.draft)
          record.time=record.time.replace(' ','T')
          const plan = this.plans.find(p => p.name === record.plan)
          record.planDescription = plan?.desc || (record.plan ? record.planDescription : '')
          if (record.id) this.replace(state.records,record)
          else { record.id = crypto.randomUUID(); state.records.unshift(record) }
        })
      },
      showPlan(record) { this.open('plan',record) },
      remove(group,item) { this.deleteGroup=group; this.open('delete',item) },
      confirmDelete() { this.commit(state => { state[this.deleteGroup] = state[this.deleteGroup].filter(x => x.id !== this.draft.id) }) },
      exportExperts() {
        download('专家库',[this.expertHeaders,...this.visibleExperts.map(p => expertKeys.map(k => p[k]))])
      },
      exportRecord(r) {
        download('会商记录-' + r.title, [
          ['会商标题','时间','地点','会商类型','年份','台风','内容主题','会商方案','会议一致建议'],
          [r.title,r.time.replace('T',' '),r.place,r.type,r.year,r.event,r.topic,r.plan,r.consensus],
          [],['专家编号','专家姓名','职务/职称','专家意见'],...r.people.map(p => [p.number,p.name,p.role,p.opinion])
        ])
      }
    }
  }
  mountProPage({ pageKey:'dispatchDecision/consultation', title:'专家会商', pageComponent:page, breadcrumb:true })
})()
