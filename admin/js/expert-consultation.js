/**
 * 专家会商与专家库（本地 localStorage 持久化）
 * - 打通「洪水场次（FieldTyphoonStore）」、「预报调度方案（Forecast2Store.loadState）」与「调度预案库（DispatchPreset / Forecast2Store.getDispatchPresets）」；
 * - 首次访问或专家库未初始化时写入 6 位余姚防洪业务预设专家（原型样例，可自由增删改，清空后不强行回填）。
 */
;(function () {
  const storageKey = 'yy.dispatch.consultations.v1'
  const expertsSeedFlagKey = storageKey + '.expertsSeeded'
  const recordsSeedFlagKey = storageKey + '.recordsSeeded'
  const expertKeys = ['number', 'name', 'unit', 'role', 'type', 'region', 'contact']

  function formatStamp(date) {
    const pad = (v) => String(v).padStart(2, '0')
    return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())} ${pad(date.getHours())}:${pad(date.getMinutes())}`
  }

  function currentUserName() {
    try {
      if (window.Auth && typeof window.Auth.getUserInfo === 'function') {
        const info = window.Auth.getUserInfo()
        if (info && info.name) return info.name
      }
    } catch (_) { /* ignore */ }
    return '王立群'
  }

  // 预设专家（原型样例，覆盖防洪调度 / 防汛抢险 / 综合业务三类）
  const PRESET_EXPERTS = [
    { id: 'exp-preset-1', number: 1, name: '周明远', unit: '余姚市水利局', role: '总工程师 / 正高级工程师', type: '防洪调度专家', region: '余姚市', contact: '13857410011' },
    { id: 'exp-preset-2', number: 2, name: '陈志强', unit: '宁波市水文站（余姚分站）', role: '站长 / 高级工程师', type: '防洪调度专家', region: '余姚市', contact: '13857410022' },
    { id: 'exp-preset-3', number: 3, name: '林建国', unit: '余姚市防汛抗旱抢险中心', role: '主任 / 高级工程师', type: '防汛抢险专家', region: '阳明街道', contact: '13957420033' },
    { id: 'exp-preset-4', number: 4, name: '吴海峰', unit: '余姚市水利工程管理中心', role: '副主任 / 工程师', type: '防汛抢险专家', region: '梨洲街道', contact: '13957420044' },
    { id: 'exp-preset-5', number: 5, name: '郑晓梅', unit: '四明湖水库管理局', role: '水情调度科科长 / 高级工程师', type: '综合业务专家', region: '梁弄镇', contact: '13757430055' },
    { id: 'exp-preset-6', number: 6, name: '沈伟华', unit: '余姚市气象局', role: '首席预报员 / 高级工程师', type: '综合业务专家', region: '凤山街道', contact: '13757430066' },
  ]

  const SCOPE_TO_MEETING_TYPE = {
    coupled: '联合预报调度',
    reservoir: '水库群预报',
    'single-reservoir': '水库群预报',
    plain: '平原预报',
    watershed: '小流域预报',
  }

  const PRESET_RECORDS = [
    {
      id: 'mtg-preset-yanhua-1',
      title: '烟花台风临前库河联合调度专题会商',
      time: '2026-08-10T18:20',
      place: '市防指会商室',
      type: '联合预报调度',
      year: 2026,
      eventId: 'ty-5',
      event: '烟花',
      planKey: 'run::T-20260810-1800::V1-PRE80',
      plan: '联合预报调度-20260810-003',
      planType: 'forecast',
      taskId: 'T-20260810-1800',
      runId: 'V1-PRE80',
      planMeta: {
        taskName: '烟花/72h/128.4mm/08-10 18:00',
        eventName: '烟花',
        scopeLabel: '联合预报调度',
        t0: '2026-08-10 18:00',
        rainTotalMm: 128.4,
      },
      planDescription: '场次：烟花 · 范围：联合预报调度 · 起报：2026-08-10 18:00 · 面雨量：128.4 mm',
      people: [
        { ...PRESET_EXPERTS[0], opinion: '建议四明湖、梁辉水库提前启动预泄腾库，优先留足台风核心强降雨时段调蓄库容。' },
        { ...PRESET_EXPERTS[1], opinion: '结合潮汐预报，姚江大闸抓住低潮窗口候潮抢排，控制余姚站最高水位不超过警戒水位。' },
        { ...PRESET_EXPERTS[4], opinion: '同意预泄 80 m³/s 联合调度口径，建议同步跟踪四明湖库水位与下游区间来水变化。' },
      ],
      topic: '研判烟花台风临前强降雨及大潮叠加风险，审议库河联合预泄调度方案。',
      consensus: '同意采用预泄 80 m³/s 联合调度方案，四明湖、梁辉水库提前预泄腾库，平原骨干泵站提前预排，姚江大闸候潮抢排，力保余姚站洪峰不超警戒。',
      pushToIntegrated: true,
    },
  ]

  const copy = value => JSON.parse(JSON.stringify(value))

  function makeId(prefix) {
    if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
      return crypto.randomUUID()
    }
    return (prefix || 'id') + '-' + Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 8)
  }

  function read() {
    const raw = localStorage.getItem(storageKey)
    const alreadySeeded = localStorage.getItem(expertsSeedFlagKey) === '1'
    const recordsSeeded = localStorage.getItem(recordsSeedFlagKey) === '1'
    if (!raw) {
      const initial = { experts: copy(PRESET_EXPERTS), records: copy(PRESET_RECORDS), lastNumber: PRESET_EXPERTS.length }
      try {
        localStorage.setItem(storageKey, JSON.stringify(initial))
        localStorage.setItem(expertsSeedFlagKey, '1')
        localStorage.setItem(recordsSeedFlagKey, '1')
      } catch (_) { /* 存储不可用时仅返回内存初始值 */ }
      return initial
    }
    const state = JSON.parse(raw)
    if (!Array.isArray(state.experts) || !Array.isArray(state.records)) throw Error('会商数据无法读取')
    let changed = false
    if (!alreadySeeded) {
      if (!state.experts.length) {
        state.experts = copy(PRESET_EXPERTS)
        state.lastNumber = Math.max(Number(state.lastNumber || 0), PRESET_EXPERTS.length)
        changed = true
      }
      try { localStorage.setItem(expertsSeedFlagKey, '1') } catch (_) { /* ignore */ }
    }
    if (!recordsSeeded) {
      if (!state.records.length) {
        state.records = copy(PRESET_RECORDS)
        changed = true
      }
      try { localStorage.setItem(recordsSeedFlagKey, '1') } catch (_) { /* ignore */ }
    }
    if (changed) {
      try { localStorage.setItem(storageKey, JSON.stringify(state)) } catch (_) { /* ignore */ }
    }
    return state
  }

  function loadForecastPlans() {
    const store = window.Forecast2Store
    if (!store || typeof store.loadState !== 'function') return []
    let fState = null
    try { fState = store.loadState() } catch (_) { return [] }
    const tasks = Array.isArray(fState && fState.tasks) ? fState.tasks : []
    const items = []
    tasks.forEach((task) => {
      if (!task || !Array.isArray(task.runs)) return
      task.runs.forEach((run) => {
        if (!run || run.status === 'failed') return
        const scope = (run.scope || task.scope || 'coupled')
        const scopeLabel = typeof store.runScopeLabel === 'function'
          ? store.runScopeLabel(task, run)
          : (SCOPE_TO_MEETING_TYPE[scope] || '联合预报调度')
        const t0 = String(task.t0 || run.createdAt || '').slice(0, 16)
        const rainTotalMm = task.rainTotalMm != null && Number.isFinite(Number(task.rainTotalMm))
          ? Number(task.rainTotalMm)
          : null
        const descParts = [
          task.eventName ? `场次：${task.eventName}` : '',
          scopeLabel ? `范围：${scopeLabel}` : '',
          t0 ? `起报：${t0}` : '',
          rainTotalMm != null ? `面雨量：${rainTotalMm} mm` : '',
        ].filter(Boolean)
        items.push({
          key: `run::${task.id}::${run.id}`,
          planType: 'forecast',
          taskId: task.id,
          runId: run.id,
          name: run.name || run.id,
          label: `${run.name || run.id}（${task.eventName || task.id}）`,
          eventId: task.eventId || '',
          eventName: task.eventName || '',
          taskName: task.name || task.id,
          scope,
          scopeLabel,
          t0,
          rainTotalMm,
          shortMeta: [scopeLabel, t0 ? t0.slice(5, 16) : '', rainTotalMm != null ? rainTotalMm + 'mm' : ''].filter(Boolean).join(' · '),
          desc: run.note || descParts.join(' · '),
        })
      })
    })
    items.sort((a, b) => String(b.t0 || '').localeCompare(String(a.t0 || '')))
    return items
  }

  function loadPresetPlans() {
    const store = window.Forecast2Store
    const raw = store && typeof store.getDispatchPresets === 'function' ? store.getDispatchPresets() : []
    return (Array.isArray(raw) ? raw : []).map((p) => ({
      key: `preset::${p.id || p.name}`,
      planType: 'preset',
      name: p.name,
      kind: p.kind || '调度预案',
      desc: p.desc || '取自调度预案库',
    }))
  }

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
        filters: { recordType: '', day: '', nameQuery: '', expertType: '' }, pageSize: 10, pageNumber: 1,
        nameQuery: '', personQuery: '', expertType: '', recordType: '', day: '', deleteGroup: '',
        expertKeys, expertHeaders: ['专家编号', '专家姓名', '所在单位', '职务/职称', '专家类型', '所在区域', '联系方式'],
        recordHeaders: ['会商标题', '洪水场次', '参会专家', '日期', '内容主题', '会议一致建议', '会商方案'],
        expertTypes: ['防洪调度专家', '防汛抢险专家', '综合业务专家'],
        meetingTypes: ['联合预报调度', '平原预报', '水库群预报', '小流域预报', '综合会商'],
        events: [],
        forecastPlans: [],
        presetPlans: [],
        pushedMap: {},
      }
    },
    computed: {
      isRecords() { return this.tab === 'records' },
      rows() { return this.isRecords ? this.visibleRecords : this.visibleExperts },
      currentPage() { return Math.min(this.pageNumber, Math.max(1, Math.ceil(this.rows.length / this.pageSize))) },
      pageRows() { const start = (this.currentPage - 1) * this.pageSize; return this.rows.slice(start, start + this.pageSize) },
      emptyText() {
        if (this.isRecords) return this.records.length ? '没有符合条件的会商记录' : '暂无会商记录'
        return this.experts.length ? '没有符合条件的专家' : '暂无专家，请先新增专家'
      },
      columns() {
        const fields = this.isRecords ? ['title', 'event', 'people', 'time', 'topic', 'consensus', 'plan'] : expertKeys
        const headers = this.isRecords ? this.recordHeaders : this.expertHeaders
        const widths = this.isRecords ? [undefined, 120, 148, 152, 168, 164, 142] : [96, 130, undefined, 168, 136, 112, 138]
        const columns = fields.map((field, i) => ({
          title: headers[i], dataIndex: field, width: widths[i], ellipsis: true, tooltip: true,
          render: ({ record }) => {
            if (field === 'people') return (record.people || []).map(p => p.name).join('、') || '—'
            if (field === 'time') return String(record.time || '').replace('T', ' ') || '—'
            return String(record[field] || '—')
          }
        }))
        if (this.isRecords) columns[6] = { title: '会商方案', slotName: 'plan', width: 142, align: 'center' }
        return columns.concat({ title: '操作', slotName: 'operations', fixed: 'right', width: this.isRecords ? 164 : 116 })
      },
      visibleRecords() {
        return this.records.filter(r => (!this.recordType || r.type === this.recordType) && (!this.day || String(r.time || '').startsWith(this.day)))
          .sort((a, b) => String(b.time || '').localeCompare(String(a.time || '')))
      },
      visibleExperts() {
        return this.experts.filter(p => String(p.name || '').includes(this.nameQuery) && (!this.expertType || p.type === this.expertType))
      },
      candidates() {
        const people = new Map(this.experts.map(p => [p.id, p]))
        for (const p of this.draft.people || []) people.set(p.id, p)
        return [...people.values()].filter(p => String(p.name || '').includes(this.personQuery))
      },
      meetingTypeOptions() {
        const list = this.meetingTypes.slice()
        if (this.draft && this.draft.type && !list.includes(this.draft.type)) list.push(this.draft.type)
        return list
      },
      eventOptions() {
        const list = (this.events || []).map((ev) => ({
          value: ev.id,
          name: ev.name,
          label: ev.code ? `${ev.name}（${ev.code}）` : ev.name,
          meta: ev.endTime ? '已结束' : '进行中',
        }))
        if (this.draft && this.draft.eventId && !list.some((item) => item.value === this.draft.eventId)) {
          list.unshift({
            value: this.draft.eventId,
            name: this.draft.event || this.draft.eventId,
            label: this.draft.event || this.draft.eventId,
            meta: '历史记录',
          })
        }
        return list
      },
      sortedForecastPlans() {
        const activeEventId = (this.draft && this.draft.eventId) || ''
        const activeEventName = (this.draft && this.draft.event) || ''
        return this.forecastPlans
          .map((item) => ({
            ...item,
            matchedEvent: Boolean(
              (activeEventId && item.eventId === activeEventId) ||
              (activeEventName && item.eventName === activeEventName)
            ),
          }))
          .sort((a, b) => {
            if (a.matchedEvent !== b.matchedEvent) return a.matchedEvent ? -1 : 1
            return String(b.t0 || '').localeCompare(String(a.t0 || ''))
          })
      },
      legacyPlanOption() {
        if (!this.draft || !this.draft.planKey || !String(this.draft.planKey).startsWith('legacy::')) return null
        return { key: this.draft.planKey, name: this.draft.plan || String(this.draft.planKey).slice(8) }
      },
      canPushDraftPlan() {
        return Boolean(this.draft && this.draft.planType === 'forecast' && this.draft.taskId && this.draft.runId)
      },
      draftPushRecord() {
        if (!this.draft || !this.draft.taskId || !this.draft.runId) return null
        return this.pushedMap[`${this.draft.taskId}::${this.draft.runId}`] || null
      },
      draftPushTagMeta() {
        const rec = this.draftPushRecord
        if (!rec) return { label: '未推送', color: 'gray' }
        return rec.pushType === 'consultation'
          ? { label: '会商推送', color: 'purple' }
          : { label: '方案直推', color: 'arcoblue' }
      },
      dialogTitle() {
        if (this.mode === 'meeting') return this.draft.id ? '编辑会商记录' : '开启会商'
        if (this.mode === 'expert') return this.draft.id ? '编辑专家' : '新增专家'
        return this.mode === 'plan' ? '会商方案' : '删除确认'
      }
    },
    watch: { tab() { this.pageNumber = 1 } },
    mounted() {
      this.refreshExternalSources()
      try { this.load(read()) } catch (_) { this.$message.error('会商数据读取失败，请检查浏览器存储') }
      const qs = new URLSearchParams(window.location.search)
      if (qs.get('action') === 'new') {
        const qTask = qs.get('task') || ''
        const qRun = qs.get('run') || ''
        this.$nextTick(() => {
          this.openMeeting(null, qTask && qRun ? `run::${qTask}::${qRun}` : '')
        })
      }
    },
    methods: {
      refreshExternalSources() {
        const store = window.Forecast2Store
        this.events = store && typeof store.getFloodEvents === 'function'
          ? store.getFloodEvents()
          : []
        this.forecastPlans = loadForecastPlans()
        this.presetPlans = loadPresetPlans()
        const map = {}
        if (store && typeof store.loadState === 'function' && typeof store.getPushedPlans === 'function') {
          try {
            const fState = store.loadState()
            store.getPushedPlans(fState).forEach((rec) => {
              if (rec && rec.taskId && rec.runId) map[`${rec.taskId}::${rec.runId}`] = rec
            })
          } catch (_) { /* ignore */ }
        }
        this.pushedMap = map
      },
      recordPushInfo(record) {
        if (!record || !record.taskId || !record.runId) return null
        return this.pushedMap[`${record.taskId}::${record.runId}`] || null
      },
      isRecordConsultPushed(record) {
        const info = this.recordPushInfo(record)
        return Boolean(info && info.pushType === 'consultation')
      },
      required(label) { return [{ required: true, message: '请填写' + label }] },
      search() {
        if (this.isRecords) { this.day = this.filters.day; this.recordType = this.filters.recordType }
        else { this.nameQuery = (this.filters.nameQuery || '').trim(); this.expertType = this.filters.expertType }
        this.pageNumber = 1
      },
      resetSearch() {
        for (const key of this.isRecords ? ['day', 'recordType'] : ['nameQuery', 'expertType']) this.filters[key] = ''
        this.search()
      },
      async submitEditor() {
        for (const key of ['name', 'title', 'topic', 'unit', 'role', 'region', 'contact', 'place', 'event']) {
          if (typeof this.draft[key] === 'string') this.draft[key] = this.draft[key].trim()
        }
        if (await this.$refs.editor.validate()) return
        if (this.mode === 'expert') this.saveExpert()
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
      resolvePlanKey(record) {
        if (record.planKey) {
          const exists = this.forecastPlans.some(p => p.key === record.planKey) || this.presetPlans.some(p => p.key === record.planKey)
          if (exists) return record.planKey
        }
        if (record.taskId && record.runId) {
          const k = `run::${record.taskId}::${record.runId}`
          if (this.forecastPlans.some(p => p.key === k)) return k
        }
        if (record.plan) {
          const hitForecast = this.forecastPlans.find(p => p.name === record.plan)
          if (hitForecast) return hitForecast.key
          const hitPreset = this.presetPlans.find(p => p.name === record.plan)
          if (hitPreset) return hitPreset.key
          return `legacy::${record.plan}`
        }
        return ''
      },
      resolveEventId(record) {
        if (record.eventId) return record.eventId
        if (!record.event) return ''
        const hit = (this.events || []).find(e => e.name === record.event)
        return hit ? hit.id : `legacy-ev::${record.event}`
      },
      onEventChange(eventId) {
        if (!eventId) {
          this.draft.eventId = ''
          this.draft.event = ''
          this.refreshAutoTitle()
          return
        }
        const hit = (this.events || []).find(e => e.id === eventId)
        if (hit) {
          this.draft.event = hit.name
          const yr = Number(String(hit.startTime || '').slice(0, 4))
          if (yr >= 1900 && yr <= 9999) this.draft.year = yr
        } else if (String(eventId).startsWith('legacy-ev::')) {
          this.draft.event = String(eventId).slice(11)
        }
        this.refreshAutoTitle()
      },
      buildAutoMeetingTitle(draft) {
        const d = draft || {}
        const evName = String(d.event || '').trim()
        const typeName = String(d.type || '').trim() || '防洪调度'
        const timeStr = String(d.time || '').replace('T', ' ').trim()
        const shortTime = timeStr.length >= 16 ? timeStr.slice(5, 16) : timeStr
        const prefix = evName ? `${evName}` : ''
        const core = `${prefix}${typeName}专题会商`
        return shortTime ? `${core}（${shortTime}）` : core
      },
      onTitleManualInput() {
        if (this.draft) this.draft._titleEdited = true
      },
      refreshAutoTitle() {
        if (!this.draft || this.draft.id || this.draft._titleEdited) return
        this.draft.title = this.buildAutoMeetingTitle(this.draft)
      },
      onPlanChange(planKey) {
        if (!planKey) {
          this.draft.planKey = ''
          this.draft.plan = ''
          this.draft.planType = ''
          this.draft.taskId = ''
          this.draft.runId = ''
          this.draft.planMeta = null
          this.draft.planDescription = ''
          this.draft.pushToIntegrated = false
          return
        }
        const fHit = this.forecastPlans.find(p => p.key === planKey)
        if (fHit) {
          this.draft.plan = fHit.name
          this.draft.planType = 'forecast'
          this.draft.taskId = fHit.taskId
          this.draft.runId = fHit.runId
          this.draft.planMeta = {
            taskName: fHit.taskName,
            eventName: fHit.eventName,
            scopeLabel: fHit.scopeLabel,
            t0: fHit.t0,
            rainTotalMm: fHit.rainTotalMm,
          }
          this.draft.planDescription = fHit.desc
          const pushed = this.pushedMap[`${fHit.taskId}::${fHit.runId}`]
          if (pushed && pushed.pushType === 'consultation' && (!this.draft.id || pushed.consultationId === this.draft.id)) {
            this.draft.pushToIntegrated = true
          }
          if (fHit.eventId || fHit.eventName) {
            this.draft.eventId = fHit.eventId || this.resolveEventId({ event: fHit.eventName })
            this.draft.event = fHit.eventName || ''
            const ev = (this.events || []).find(e => e.id === this.draft.eventId || e.name === fHit.eventName)
            const yr = Number(String((ev && ev.startTime) || fHit.t0 || '').slice(0, 4))
            if (yr >= 1900 && yr <= 9999) this.draft.year = yr
          }
          if (SCOPE_TO_MEETING_TYPE[fHit.scope]) {
            this.draft.type = SCOPE_TO_MEETING_TYPE[fHit.scope]
          }
          this.refreshAutoTitle()
          return
        }
        const pHit = this.presetPlans.find(p => p.key === planKey)
        if (pHit) {
          this.draft.plan = pHit.name
          this.draft.planType = 'preset'
          this.draft.taskId = ''
          this.draft.runId = ''
          this.draft.planMeta = { kind: pHit.kind }
          this.draft.planDescription = pHit.desc
          this.draft.pushToIntegrated = false
          this.refreshAutoTitle()
        }
      },
      planSourceLabel(planType) {
        if (planType === 'forecast') return '预报调度方案'
        if (planType === 'preset') return '调度预案'
        return '会商方案'
      },
      openPlanInIntegrated(record) {
        if (!record || !record.taskId || !record.runId) return
        window.location.href = `./forecast2-integrated.html?task=${encodeURIComponent(record.taskId)}&run=${encodeURIComponent(record.runId)}`
      },
      openPlanInDiagnosis(record) {
        if (!record || !record.taskId || !record.runId) return
        window.location.href = `./forecast2-diagnosis.html?task=${encodeURIComponent(record.taskId)}&run=${encodeURIComponent(record.runId)}`
      },
      openPlanInDecision(record) {
        if (!record || !record.taskId) return
        const qs = `task=${encodeURIComponent(record.taskId)}${record.runId ? '&run=' + encodeURIComponent(record.runId) : ''}`
        window.location.href = `./forecast2-decision.html?${qs}`
      },
      open(mode, data) {
        this.error = ''
        this.mode = mode
        this.draft = copy(data)
        if (mode === 'meeting') {
          this.draft.time = String(this.draft.time || '').replace('T', ' ')
          this.draft.year = this.draft.year ? Number(this.draft.year) : undefined
          this.draft.eventId = this.resolveEventId(this.draft)
          this.draft.planKey = this.resolvePlanKey(this.draft)
          if (!Array.isArray(this.draft.people)) this.draft.people = []
          if (this.draft.planType === 'forecast' && this.draft.taskId && this.draft.runId) {
            const pRec = this.pushedMap[`${this.draft.taskId}::${this.draft.runId}`]
            this.draft.pushToIntegrated = Boolean(
              (pRec && pRec.pushType === 'consultation')
              || (!pRec && this.draft.pushToIntegrated)
            )
          } else {
            this.draft.pushToIntegrated = false
          }
          this.draft._origTaskId = this.draft.taskId || ''
          this.draft._origRunId = this.draft.runId || ''
          this.draft._origPushToIntegrated = Boolean(this.draft.pushToIntegrated)
          this.draft._titleEdited = Boolean(this.draft.id)
        }
      },
      close() { this.mode = '' },
      openExpert(person) { this.open('expert', person || { name: '', type: '', unit: '', role: '', region: '', contact: '' }) },
      openMeeting(record, preferredPlanKey) {
        this.refreshExternalSources()
        this.personQuery = ''
        const now = new Date()
        const time = new Date(now.getTime() - now.getTimezoneOffset() * 60000).toISOString().slice(0, 16)
        this.open('meeting', record || {
          title: '', time, place: '', type: '', year: now.getFullYear(),
          eventId: '', event: '', planKey: '', plan: '', planType: '', taskId: '', runId: '',
          planMeta: null, planDescription: '', people: [], topic: '', consensus: '', pushToIntegrated: false,
        })
        if (!record) {
          const targetPlan = (preferredPlanKey && this.forecastPlans.find(p => p.key === preferredPlanKey))
            || this.forecastPlans.find(p => !this.pushedMap[`${p.taskId}::${p.runId}`])
          if (targetPlan) {
            this.draft.planKey = targetPlan.key
            this.onPlanChange(targetPlan.key)
          }
          if (!this.draft.title) this.refreshAutoTitle()
        }
      },
      togglePerson(person, checked) {
        if (checked) this.draft.people.push({ ...person, opinion: person.opinion || '' })
        else this.draft.people = this.draft.people.filter(p => p.id !== person.id)
      },
      saveExpert() {
        this.commit(state => {
          const person = copy(this.draft)
          if (person.id) this.replace(state.experts, person)
          else {
            person.id = makeId('exp')
            person.number = ++state.lastNumber
            state.experts.push(person)
          }
        })
      },
      replace(list, item) {
        const index = list.findIndex(x => x.id === item.id)
        if (index < 0) throw Error('该记录已被删除')
        list.splice(index, 1, item)
      },
      saveMeeting() {
        if (!this.draft.people.length) { this.error = '请选择至少一位参会专家'; return }
        const origTaskId = this.draft._origTaskId || ''
        const origRunId = this.draft._origRunId || ''
        let savedRecord = null
        let pushActionMsg = ''
        this.commit(state => {
          const record = copy(this.draft)
          delete record._origTaskId
          delete record._origRunId
          delete record._origPushToIntegrated
          delete record._titleEdited
          record.time = String(record.time || '').replace(' ', 'T')
          if (record.eventId && String(record.eventId).startsWith('legacy-ev::')) record.eventId = ''
          if (record.planKey && String(record.planKey).startsWith('legacy::')) record.planKey = ''
          if (record.planType === 'forecast') {
            const fHit = this.forecastPlans.find(p => p.key === record.planKey)
            if (fHit) {
              record.plan = fHit.name
              record.taskId = fHit.taskId
              record.runId = fHit.runId
              record.planDescription = fHit.desc
            }
          } else if (record.planType === 'preset') {
            const pHit = this.presetPlans.find(p => p.key === record.planKey)
            if (pHit) {
              record.plan = pHit.name
              record.planDescription = pHit.desc
            }
          }
          record.pushToIntegrated = Boolean(record.planType === 'forecast' && record.taskId && record.runId && record.pushToIntegrated)
          if (record.id) this.replace(state.records, record)
          else { record.id = makeId('mtg'); state.records.unshift(record) }
          savedRecord = record
        })
        const store = window.Forecast2Store
        if (savedRecord && store && typeof store.loadState === 'function') {
          const fState = store.loadState()
          let synced = false
          if (savedRecord.pushToIntegrated && typeof store.pushPlan === 'function') {
            if (origTaskId && origRunId && (origTaskId !== savedRecord.taskId || origRunId !== savedRecord.runId) && typeof store.getPushRecord === 'function') {
              const oldPush = store.getPushRecord(fState, origTaskId, origRunId)
              if (oldPush && oldPush.pushType === 'consultation' && oldPush.consultationId === savedRecord.id && typeof store.revokePushedPlan === 'function') {
                store.revokePushedPlan(fState, origTaskId, origRunId)
              }
            }
            const pushed = store.pushPlan(fState, {
              taskId: savedRecord.taskId,
              runId: savedRecord.runId,
              pushType: 'consultation',
              pushedBy: currentUserName(),
              pushedAt: formatStamp(new Date()),
              consultationId: savedRecord.id,
              consultationTitle: savedRecord.title,
              consultationTime: String(savedRecord.time || '').replace('T', ' '),
              consultationPlace: savedRecord.place || '',
              expertNames: (savedRecord.people || []).map(p => p.name).filter(Boolean),
              consensus: savedRecord.consensus || '',
            })
            if (pushed) {
              pushActionMsg = `已保存会商记录并将方案「${pushed.runName}」以会商推送同步至四预研判`
              synced = true
            }
          } else if (!savedRecord.pushToIntegrated && origTaskId && origRunId && typeof store.getPushRecord === 'function' && typeof store.revokePushedPlan === 'function') {
            const oldPush = store.getPushRecord(fState, origTaskId, origRunId)
            if (oldPush && oldPush.pushType === 'consultation' && oldPush.consultationId === savedRecord.id) {
              store.revokePushedPlan(fState, origTaskId, origRunId)
              pushActionMsg = '已保存会商记录，并同步撤回该方案的会商推送'
              synced = true
            }
          }
          this.refreshExternalSources()
          if (synced && pushActionMsg && this.$message && typeof this.$message.success === 'function') {
            this.$message.success(pushActionMsg)
          }
        }
      },
      showPlan(record) { this.refreshExternalSources(); this.open('plan', record) },
      remove(group, item) { this.deleteGroup = group; this.open('delete', item) },
      confirmDelete() {
        const deletingRecord = this.deleteGroup === 'records' ? copy(this.draft) : null
        this.commit(state => { state[this.deleteGroup] = state[this.deleteGroup].filter(x => x.id !== this.draft.id) })
        const store = window.Forecast2Store
        if (deletingRecord && deletingRecord.id && deletingRecord.taskId && deletingRecord.runId && store && typeof store.loadState === 'function' && typeof store.getPushRecord === 'function' && typeof store.revokePushedPlan === 'function') {
          const fState = store.loadState()
          const pRec = store.getPushRecord(fState, deletingRecord.taskId, deletingRecord.runId)
          if (pRec && pRec.pushType === 'consultation' && pRec.consultationId === deletingRecord.id) {
            store.revokePushedPlan(fState, deletingRecord.taskId, deletingRecord.runId)
          }
          this.refreshExternalSources()
        }
      },
      exportExperts() {
        download('专家库', [this.expertHeaders, ...this.visibleExperts.map(p => expertKeys.map(k => p[k]))])
      },
      exportRecord(r) {
        download('会商记录-' + r.title, [
          ['会商标题', '时间', '地点', '会商类型', '年份', '洪水场次', '内容主题', '会商方案', '方案来源', '会议一致建议'],
          [r.title, String(r.time || '').replace('T', ' '), r.place, r.type, r.year, r.event, r.topic, r.plan, this.planSourceLabel(r.planType), r.consensus],
          [], ['专家编号', '专家姓名', '职务/职称', '专家意见'], ...(r.people || []).map(p => [p.number, p.name, p.role, p.opinion])
        ])
      }
    }
  }
  mountProPage({ pageKey: 'dispatchDecision/consultation', title: '专家会商', pageComponent: page, breadcrumb: true })
})()
