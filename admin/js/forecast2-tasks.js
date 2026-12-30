/**
 * 预报调度 2.0 · 预报调度任务（Arco Pro 标准列表 + 血缘展开子表 + 情景矩阵并发 + 原调度技术重试 + 引用拦截）
 */
;(function () {
  const S = window.Forecast2Store
  const WATCH_KEY = 'yy.forecast2.watch.v1'
  const ROLL_STATION_OPTIONS = [
    { key: 'st-yy', name: '余姚站', kind: '河道水位站', defaultLevel: 2.10, warnLevel: 2.10 },
    { key: 'st-zt', name: '丈亭站', kind: '河道水位站', defaultLevel: 2.00, warnLevel: 2.00 },
    { key: 'st-zb', name: '渚北站', kind: '河道水位站', defaultLevel: 2.10, warnLevel: 2.10 },
    { key: 'st-dts', name: '低塘上', kind: '河道水位站', defaultLevel: 2.10, warnLevel: 2.10 },
    { key: 'st-lss', name: '临山上', kind: '河道水位站', defaultLevel: 2.10, warnLevel: 2.10 },
    { key: 'st-ysq', name: '永思桥', kind: '河道水位站', defaultLevel: 2.70, warnLevel: 2.70 },
    { key: 'st-jjd', name: '菁江渡', kind: '河道水位站', defaultLevel: 2.10, warnLevel: 2.10 },
    { key: 'st-kfq', name: '开丰桥', kind: '河道水位站', defaultLevel: 2.10, warnLevel: 2.10 },
    { key: 'st-ssz', name: '蜀山闸上', kind: '河道水位站', defaultLevel: 2.10, warnLevel: 2.10 },
    { key: 'st-hmd', name: '河姆渡', kind: '河道水位站', defaultLevel: 2.00, warnLevel: 2.00 },
    { key: 'res-smh', name: '四明湖水库', kind: '水库水位站', defaultLevel: 15.28, warnLevel: 15.28 },
    { key: 'res-lh', name: '梁辉水库', kind: '水库水位站', defaultLevel: 41.50, warnLevel: 41.50 },
    { key: 'res-lb', name: '陆埠水库', kind: '水库水位站', defaultLevel: 46.19, warnLevel: 46.19 },
    { key: 'res-sxk', name: '双溪口水库', kind: '水库水位站', defaultLevel: 60.10, warnLevel: 60.10 },
  ]
  const DEFAULT_POLICY = {
    enabled: true,
    routineIntervalHours: 6,
    eventIntervalHours: 3,
    defaultScope: 'coupled',
    defaultLeadHours: 72,
    triggerHourly: true,
    triggerByRain: true,
    rain1hThreshold: 15,
    rain3hThreshold: 30,
    triggerByDeviation: true,
    levelDevThreshold: 0.20,
    flowDevThresholdPct: 20,
    triggerByStationLevel: true,
    stationLevelRules: [
      { id: 'slr-1', stationKey: 'st-yy', stationName: '余姚站', threshold: 2.10 },
    ],
    primaryRainSource: '宁波气象',
    backupRainSource: '浙江气象',
    autoFallbackRain: true,
    missingWaterFallback: 'preset_default',
    failFallbackMode: 'keep_last_valid',
    validHours: 6,
  }
  function formatStamp(date) {
    const pad = (v) => String(v).padStart(2, '0')
    return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())} ${pad(date.getHours())}:${pad(date.getMinutes())}`
  }
  function parseTs(str) {
    const ms = Date.parse(String(str || '2026-08-10 18:00').replace(' ', 'T'))
    return Number.isFinite(ms) ? ms : Date.parse('2026-08-10T18:00:00')
  }
  function fmtStamp(ms) {
    return formatStamp(new Date(ms))
  }
  function fmtShort(str) {
    const s = String(str || '')
    return s.length >= 16 ? s.slice(5, 16) : s
  }
  function buildSeedIssuesForEvent(ev) {
    const evId = ev ? ev.id : 'ty-5'
    const evName = ev ? ev.name : '烟花'
    if (evId === 'ty-5') {
      return [
        {
          id: 'ROLL-0810-0000',
          eventId: 'ty-5',
          t0: '2026-08-10 00:00',
          leadHours: 72,
          triggerLabel: '整点定时滚动',
          rainSource: '宁波气象',
          rainTotalMm: 102.6,
          rainScaleDelta: 0.88,
          rainShiftDelta: 2,
          preReleaseFlow: 30,
          surgeDelta: -0.08,
          status: 'success',
          reviewed: true,
          reviewNote: '例行值守复核通过',
          changeNote: '台风外围云系初现，宁波气象预报累计面雨量 102.6mm',
          taskId: 'T-20260810-1800',
          runId: 'AUTO-1800',
        },
        {
          id: 'ROLL-0810-1800',
          eventId: 'ty-5',
          t0: '2026-08-10 18:00',
          leadHours: 72,
          triggerLabel: '场次加密滚动',
          rainSource: '宁波气象',
          rainTotalMm: 128.4,
          rainScaleDelta: 1.0,
          rainShiftDelta: 0,
          preReleaseFlow: 30,
          surgeDelta: 0.0,
          status: 'success',
          reviewed: false,
          reviewNote: '',
          changeNote: '最新气象网格调增降雨 +8.9mm，四明湖与余姚站超限历时拉长',
          taskId: 'T-20260810-1800',
          runId: 'AUTO-1800',
        },
      ]
    }
    const baseMs = parseTs((ev && ev.startTime) || '2026-08-10 08:00')
    return [0, 6, 12].map((off, idx) => {
      const t0Str = fmtStamp(baseMs + off * 3600000)
      const mm = S.round(78 + idx * 11.4, 1)
      return {
        id: `ROLL-${evId}-${idx + 1}`,
        eventId: evId,
        t0: t0Str,
        leadHours: 72,
        triggerLabel: idx === 0 ? '场次建档触发' : '整点定时滚动',
        rainSource: '宁波气象',
        rainTotalMm: mm,
        rainScaleDelta: S.round(0.76 + idx * 0.07, 2),
        rainShiftDelta: 1 - idx,
        preReleaseFlow: 30,
        surgeDelta: 0,
        status: 'success',
        reviewed: idx < 2,
        reviewNote: idx < 2 ? '复核通过' : '',
        changeNote: idx === 0 ? `${evName} 建档联动生成首期自动基线` : `最新气象更新，累计面雨量调整至 ${mm}mm`,
        taskId: 'T-20260810-1800',
        runId: 'AUTO-1800',
      }
    })
  }
  function loadWatchStore() {
    try {
      const raw = JSON.parse(localStorage.getItem(WATCH_KEY) || 'null')
      if (raw && raw.policy && raw.issuesByEvent) {
        const merged = { ...S.clone(DEFAULT_POLICY), ...raw.policy }
        delete merged.triggerByEvent
        if (!Array.isArray(merged.stationLevelRules) || !merged.stationLevelRules.length) {
          merged.stationLevelRules = S.clone(DEFAULT_POLICY.stationLevelRules)
        }
        return {
          policy: merged,
          issuesByEvent: raw.issuesByEvent || {},
        }
      }
    } catch (_) { /* ignore */ }
    return {
      policy: S.clone(DEFAULT_POLICY),
      issuesByEvent: {},
    }
  }
  function saveWatchStore(obj) {
    try {
      localStorage.setItem(WATCH_KEY, JSON.stringify(obj))
    } catch (_) { /* ignore */ }
  }
  const SCOPE_META = S.SCOPE_META || {
    coupled:            { label: '联合预报调度', color: 'arcoblue' },
    reservoir:          { label: '水库群调度',   color: 'cyan' },
    'single-reservoir': { label: '单水库调度',   color: 'purple' },
    plain:              { label: '平原河网调度', color: 'green' },
  }
  const TRACK_META = {
    auto:   { label: '自动基线', color: 'gray' },
    manual: { label: '快速发起', color: 'arcoblue' },
    expert: { label: '专家模式', color: 'purple' },
    matrix: { label: '情景矩阵', color: 'orange' },
  }
  const CALC_KIND_META = {
    'forward-base':    { label: '正算① · 基线', color: 'gray' },
    'reverse-opt':     { label: '反算 · 理论最优', color: 'cyan' },
    'forward-landing': { label: '正算② · 工程落地', color: 'green' },
    'forward-manual':  { label: '人工试算', color: 'arcoblue' },
  }
  const STATUS_META = {
    success: { label: '计算成功', color: 'green' },
    running: { label: '计算中',   color: 'arcoblue' },
    failed:  { label: '计算失败', color: 'red' },
    draft:   { label: '试算草稿', color: 'orange' },
  }

  const Page = {
    name: 'Forecast2TasksPage',
    data() {
      const state = S.loadState()
      const events = S.getFloodEvents()
      const presets = S.getDispatchPresets ? S.getDispatchPresets() : []
      const defaultPresetIds = presets.slice(0, 2).map((p) => p.id)
      const watchStore = loadWatchStore()
      const firstEv = events.find((e) => e.autoForecast) || events[0] || { id: 'ty-5', name: '烟花', code: '202631', autoForecast: true, intervalHours: 6 }
      if (!watchStore.issuesByEvent[firstEv.id]) {
        watchStore.issuesByEvent[firstEv.id] = buildSeedIssuesForEvent(firstEv)
        saveWatchStore(watchStore)
      }
      const qs = new URLSearchParams(location.search)
      const initEventId = qs.get('eventId') || qs.get('typhoon') || ''
      const sliceIdx = {}
      state.matrices.forEach((m) => { sliceIdx[m.id] = 0 })
      const initExpanded = (initEventId
        ? (state.tasks || []).filter((t) => t && !t.simulated && !t.matrixOnly && !t.replayOnly && t.eventId === initEventId)
        : (state.tasks || []).filter((t) => t && !t.simulated && !t.matrixOnly && !t.replayOnly)
      ).slice(0, 2).map((t) => t.id)
      return {
        state,
        events,
        presets,
        watchStore,
        policyVisible: false,
        policyDraft: S.clone(watchStore.policy),
        rollStationOptions: ROLL_STATION_OPTIONS,
        isRollingNow: false,
        activeTab: qs.get('tab') || 'tree',
        filter: {
          eventId: initEventId,
          scope: '',
          track: '',
          pushStatus: '',
          keyword: '',
          onlyFocus: false,
        },
        appliedFilter: {
          eventId: initEventId,
          scope: '',
          track: '',
          pushStatus: '',
          keyword: '',
          onlyFocus: false,
        },
        expandedRowKeys: initExpanded,
        page: 1,
        pageSize: 10,
        refreshing: false,
        sliceIdx,
        retryModal: { visible: false, task: null, run: null, reason: '' },
        deleteModal: { visible: false, task: null, run: null, blockers: [] },
        pushModal: { visible: false, task: null, run: null, alreadyPushed: false, prevPushType: '' },
        revokeModal: { visible: false, task: null, run: null, pushRecord: null },
        matrixModal: {
          visible: false,
          name: '烟花台风多雨强预演',
          eventId: events[0] ? events[0].id : 'ty-5',
          scope: 'coupled',
          rainDataSource: '气象预报',
          rainSource: '宁波气象',
          rainPattern: '50年一遇设计暴雨',
          baseRainMm: 128.4,
          rainScales: ['1.0', '1.15', '1.2'],
          tideOptions: ['0', '0.5'],
          presetIds: defaultPresetIds.length ? defaultPresetIds : ['preset-std', 'preset-typhoon-2'],
        },
      }
    },
    computed: {
      eventOptions() {
        return [{ label: '全部场次', value: '' }].concat(
          this.events.map((e) => ({ label: this.floodEventLabel(e), value: e.id }))
        )
      },
      summaryKpi() {
        const tasks = (this.state.tasks || []).filter((t) => t && !t.simulated && !t.matrixOnly && !t.replayOnly)
        const runs = tasks.flatMap((t) => t.runs || [])
        return {
          taskCount: tasks.length,
          runSuccess: runs.filter((r) => r.status === 'success').length,
          runRunning: runs.filter((r) => r.status === 'running').length,
          runFailed: runs.filter((r) => r.status === 'failed').length,
          draftCount: runs.filter((r) => r.status === 'draft').length,
        }
      },
      filteredTasks() {
        const f = this.appliedFilter
        const kw = (f.keyword || '').trim().toLowerCase()
        const evHit = f.eventId ? this.events.find((e) => e.id === f.eventId) : null
        return (this.state.tasks || []).filter((t) => {
          if (!t || t.simulated || t.matrixOnly || t.replayOnly) return false
          if (f.eventId && t.eventId !== f.eventId && !(evHit && t.eventName === evHit.name)) return false
          if (f.scope && !(t.runs || []).some((r) => S.runScope(t, r) === f.scope)) return false
          if (f.track) {
            const matchTrack = (r) => (f.track === 'auto' ? r.track === 'auto' : r.track !== 'auto')
            if (!(t.runs || []).some(matchTrack)) return false
          }
          if (f.pushStatus && !this.visibleRunsOf(t).length) return false
          if (kw) {
            const hitTask = (t.id + ' ' + t.name + ' ' + t.eventName + ' ' + (t.rainBoundary || '余姚市') + ' ' + t.rainSource).toLowerCase().includes(kw)
            const hitRun = (t.runs || []).some((r) => {
              const pRec = this.runPushRecord(t, r)
              const pTxt = pRec ? ((pRec.consultationTitle || '') + ' ' + (pRec.pushedBy || '')) : ''
              return (r.id + ' ' + r.name + ' ' + S.runScopeLabel(t, r) + ' ' + pTxt).toLowerCase().includes(kw)
            })
            if (!hitTask && !hitRun) return false
          }
          return true
        })
      },
      pagedTasks() {
        const start = (this.page - 1) * this.pageSize
        return this.filteredTasks.slice(start, start + this.pageSize)
      },
      policy() {
        return this.watchStore.policy || DEFAULT_POLICY
      },
      activeRollingEvent() {
        if (this.filter.eventId) {
          const hit = this.events.find((e) => e.id === this.filter.eventId)
          if (hit) return hit
        }
        return this.events.find((e) => e.autoForecast) || this.events[0] || { id: 'ty-5', name: '烟花', code: '202631', autoForecast: true, intervalHours: 6 }
      },
      nextTriggerLabel() {
        if (!this.policy.enabled) return '自动滚动已暂停'
        const ev = this.activeRollingEvent
        const hrs = ev && ev.autoForecast
          ? Number(ev.intervalHours || this.policy.eventIntervalHours || 3)
          : Number(this.policy.routineIntervalHours || 6)
        const list = (this.watchStore.issuesByEvent && this.watchStore.issuesByEvent[ev.id]) || []
        const latest = list.length ? list[list.length - 1] : null
        const baseMs = latest ? parseTs(latest.t0) : Date.now()
        const nextStr = fmtStamp(baseMs + hrs * 3600000).slice(5, 16)
        return `${nextStr}（每${hrs}h）`
      },
    },
    methods: {
      floodEventLabel(e) {
        const store = window.FieldTyphoonStore
        return store && typeof store.eventDisplayLabel === 'function' ? store.eventDisplayLabel(e) : ((e && e.name) || '')
      },
      scopeMeta(scope) { return SCOPE_META[scope] || SCOPE_META.coupled },
      runScopeMeta(task, run) { return S.runScopeMeta(task, run) },
      runScopeLabel(task, run) { return S.runScopeLabel(task, run) },
      runTriggerMeta(run) { return S.runTriggerMeta ? S.runTriggerMeta(run) : (run && run.track === 'auto' ? { label: '滚动触发', color: 'cyan' } : { label: '人工发起', color: 'arcoblue' }) },
      isResOnlyScope(scope) { return S.isReservoirOnlyScope(scope) },
      visibleRunsOf(task) {
        const runs = (task && task.runs) || []
        const f = this.appliedFilter
        return runs.filter((r) => {
          if (f.scope && S.runScope(task, r) !== f.scope) return false
          if (f.track && (f.track === 'auto' ? r.track !== 'auto' : r.track === 'auto')) return false
          if (f.pushStatus && this.runPushStatus(task, r) !== f.pushStatus) return false
          return true
        })
      },
      rainBoundaryLabel(task) {
        return String((task && task.rainBoundary) || '余姚市').trim() || '余姚市'
      },
      rainSourceTitle(task) {
        if (!task) return '气象预报 · 宁波气象'
        const cleanBase = (s) => String(s || '')
          .replace(/[（(]累计[^）)]*[）)]/g, '')
          .replace(/\s*[×x]\s*\d+(?:\.\d+)?/gi, '')
          .trim()
        if (task.rainDataSource === '人工填报') {
          const raw = cleanBase(task.rainSource)
          if (raw.indexOf('人工填报') >= 0) return raw
          return raw ? `人工填报 · ${raw}` : '人工填报'
        }
        const cleaned = cleanBase(task.rainSource || '宁波气象')
          .replace(/网格预报/g, '')
          .replace(/气象预报数据接入/g, '气象预报')
          .trim()
        if (!cleaned) return '气象预报 · 宁波气象'
        return cleaned.indexOf('气象预报') >= 0 ? cleaned : `气象预报 · ${cleaned}`
      },
      taskBoundarySummary(task) {
        if (!task) return ''
        if (typeof S.taskBoundarySummary === 'function') return S.taskBoundarySummary(task)
        const scale = Number(task.rainScale ?? 1)
        const shift = Number(task.rainShift ?? 0)
        const surge = Number(task.surgeAdd ?? task.surgeDelta ?? 0)
        return `降雨缩放 ×${scale} · 雨峰偏移 ${shift}h · 增水修正 ${surge}m`
      },
      rainBoundaryTitle(task) {
        return this.rainSourceTitle(task)
      },
      trackMeta(track) { return TRACK_META[track] || TRACK_META.manual },
      calcKindMeta(k) { return CALC_KIND_META[k] || CALC_KIND_META['forward-manual'] },
      statusMeta(st) { return STATUS_META[st] || STATUS_META.draft },
      applySearch() {
        this.appliedFilter = S.clone(this.filter)
        this.page = 1
        if (this.appliedFilter.pushStatus) {
          this.expandedRowKeys = this.filteredTasks.map((t) => t.id)
        }
      },
      resetSearch() {
        this.filter = { eventId: '', scope: '', track: '', pushStatus: '', keyword: '', onlyFocus: false }
        this.appliedFilter = S.clone(this.filter)
        this.page = 1
      },
      refreshList() {
        this.refreshing = true
        this.state = S.loadState()
        setTimeout(() => {
          this.refreshing = false
          ArcoVue.Message.success('已刷新预报调度任务台账')
        }, 350)
      },
      onRowExpand(rowKey) {
        if (this.expandedRowKeys.includes(rowKey)) {
          this.expandedRowKeys = this.expandedRowKeys.filter((k) => k !== rowKey)
        } else {
          this.expandedRowKeys = this.expandedRowKeys.concat(rowKey)
        }
      },
      taskProgress(task) {
        const runs = task.runs || []
        return {
          total: runs.length,
          ok: runs.filter((r) => r.status === 'success').length,
          fail: runs.filter((r) => r.status === 'failed').length,
          running: runs.filter((r) => r.status === 'running').length,
        }
      },
      runRiskMeta(task, run) {
        if (run.status === 'draft' && run.isStale) return { text: '参数已修改，待重新计算', tone: '' }
        if (run.status === 'running') return { text: `正在计算（已完成 ${run.progress || 50}%）`, tone: '' }
        if (run.status === 'failed') return { text: run.failReason || '模型计算异常，请重新计算', tone: 'f2-tone-danger' }
        const b = S.buildSimulationBundle(task, run)
        const sc = S.runScope(task, run)
        const ov = S.safetyOverview ? S.safetyOverview(b) : null
        const hasRes = S.scopeHasReservoir ? S.scopeHasReservoir(sc) : sc !== 'plain'
        const hasPlain = S.scopeHasPlain ? S.scopeHasPlain(sc) : !S.isReservoirOnlyScope(sc)
        const parts = []
        let highRisk = false
        let warnRisk = false

        if (hasRes && ov) {
          const resTotal = (b.reservoirs || []).length
          if (ov.design > 0) highRisk = true
          if (ov.flood > 0) warnRisk = true
          parts.push(
            ov.flood > 0
              ? `水库：超汛限 ${ov.flood}/${resTotal} 座` + (ov.design > 0 ? `（超设计 ${ov.design}）` : '')
              : `水库：正常（${resTotal} 座）`
          )
        }
        if (hasPlain && ov) {
          if (ov.guar > 0) highRisk = true
          if (ov.warn > 0) warnRisk = true
          parts.push(
            (ov.warn > 0 || ov.guar > 0)
              ? `河道：超警戒 ${ov.warn} 站` + (ov.guar > 0 ? `（超保证 ${ov.guar} 站）` : '')
              : `河道：正常（${ov.riverTotal} 站）`
          )
        }
        return {
          text: parts.join(' ｜ ') || '水情正常',
          tone: highRisk ? 'f2-tone-danger' : (warnRisk ? 'f2-tone-warning' : 'f2-tone-ok'),
        }
      },
      runSummary(task, run) {
        return this.runRiskMeta(task, run).text
      },
      currentUserName() {
        try {
          if (window.Auth && typeof window.Auth.getUserInfo === 'function') {
            const info = window.Auth.getUserInfo()
            if (info && info.name) return info.name
          }
        } catch (_) { /* ignore */ }
        return '王立群'
      },
      runPushRecord(task, run) {
        if (!task || !run) return null
        return typeof S.getPushRecord === 'function' ? S.getPushRecord(this.state, task.id, run.id) : null
      },
      runPushStatus(task, run) {
        const rec = this.runPushRecord(task, run)
        if (!rec) return 'none'
        return rec.pushType === 'consultation' ? 'consultation' : 'direct'
      },
      taskPushSummary(task) {
        const runs = (task && task.runs) || []
        const list = []
        runs.forEach((r) => {
          const rec = this.runPushRecord(task, r)
          if (rec) list.push(rec)
        })
        list.sort((a, b) => String((b && b.pushedAt) || '').localeCompare(String((a && a.pushedAt) || '')))
        return {
          total: list.length,
          list,
          hasConsult: list.some((p) => p.pushType === 'consultation'),
        }
      },
      isPushedRun(task, run) {
        return Boolean(this.runPushRecord(task, run))
      },
      openPushConfirm(task, run) {
        if (!task || !run || run.status !== 'success') return
        const rec = this.runPushRecord(task, run)
        this.pushModal = {
          visible: true,
          task,
          run,
          alreadyPushed: Boolean(rec),
          prevPushType: rec ? rec.pushType : '',
        }
      },
      confirmPushRunToWatch() {
        const { task, run } = this.pushModal || {}
        if (!task || !run || run.status !== 'success') {
          this.pushModal.visible = false
          return
        }
        const pushedBy = this.currentUserName()
        const pushedAt = formatStamp(new Date())
        S.pushPlan(this.state, {
          taskId: task.id,
          runId: run.id,
          pushType: 'direct',
          pushedBy,
          pushedAt,
        })
        this.pushModal.visible = false
        ArcoVue.Message.success(`已以「方案直推」推送调度方案「${run.name}」至四预研判、防洪值守与大屏`)
      },
      openRevokeConfirm(task, run) {
        const rec = this.runPushRecord(task, run)
        if (!task || !run || !rec) return
        this.revokeModal = {
          visible: true,
          task,
          run,
          pushRecord: rec,
        }
      },
      confirmRevokePush() {
        const { task, run } = this.revokeModal || {}
        if (!task || !run) {
          this.revokeModal.visible = false
          return
        }
        S.revokePushedPlan(this.state, task.id, run.id)
        this.revokeModal.visible = false
        ArcoVue.Message.success(`已撤回调度方案「${run.name}」的推送`)
      },
      launchPlainFromReservoir(task, run) {
        location.href = S.navUrl('forecast2-quick.html', task.id, run ? run.id : '', { scope: 'plain', action: 'plain-from-reservoir' })
      },
      launchWatershedFromRun(task, run) {
        location.href = S.navUrl('forecast2-quick.html', task.id, run ? run.id : '', { scope: 'watershed', action: 'watershed-from-run' })
      },
      goTaskResult(task) {
        const runs = (task && task.runs) || []
        const pushedRun = runs.find((r) => this.isPushedRun(task, r))
        if (pushedRun) {
          location.href = S.navUrl('forecast2-integrated.html', task.id, pushedRun.id)
          return
        }
        const targetRun = runs.find((r) => r.recommended && r.status === 'success')
          || runs.find((r) => r.status === 'success')
          || runs[0]
        location.href = S.navUrl('forecast2-diagnosis.html', task.id, targetRun ? targetRun.id : '')
      },
      goExpert(task, run) { location.href = S.navUrl('forecast2-diagnosis.html', task.id, run ? run.id : '') },
      goDiagnosis(task, run) {
        if (this.isPushedRun(task, run)) location.href = S.navUrl('forecast2-integrated.html', task.id, run ? run.id : '')
        else location.href = S.navUrl('forecast2-diagnosis.html', task.id, run ? run.id : '')
      },
      goDecision(task) { location.href = S.navUrl('forecast2-decision.html', task.id) },
      goQuickMode() {
        location.href = S.navUrl('forecast2-quick.html')
      },
      // 任务行「新增调度方案」：进入方案制作专家模式，锁定带入的降雨边界数据并直接从第 2 步水库调度设置开始
      goNewRunExpert(task) {
        if (!task) return
        const runs = task.runs || []
        const refRun = runs.find((r) => r.recommended && r.status === 'success')
          || runs.find((r) => r.status === 'success' && r.calcKind !== 'reverse-opt')
          || runs[0]
        location.href = S.navUrl('forecast2-quick.html', task.id, refRun ? refRun.id : '', { mode: 'expert', action: 'new-scheme' })
      },
      abortRun(task, run) {
        run.status = 'failed'
        run.failReason = '已由调度员主动中止计算'
        S.saveState(this.state)
        ArcoVue.Message.warning(`已中止「${run.name}」计算`)
      },
      openRetry(task, run) {
        this.retryModal = { visible: true, task, run, reason: '' }
      },
      confirmRetry() {
        if (!this.retryModal.reason.trim()) {
          ArcoVue.Message.warning('请填写重新计算原因')
          return
        }
        const run = this.retryModal.run
        run.status = 'success'
        run.failReason = ''
        run.elapsedSec = 38
        run.retryNote = this.retryModal.reason.trim()
        S.saveState(this.state)
        this.retryModal.visible = false
        ArcoVue.Message.success(`「${run.name}」已完成重新计算`)
      },
      openDelete(task, run) {
        const blockers = []
        if (this.isPushedRun(task, run)) blockers.push('当前已推送至四预研判、防洪值守与大屏，请先撤回推送后再删除')
        if (run.recommended) blockers.push('已被选为最终推荐调度方案')
        if (run.linkedOrderId) blockers.push('已关联生成正式调度令')
        if (run.status === 'success') blockers.push('已完成正式计算，仅允许删除未提交的草稿或失败方案')
        this.deleteModal = { visible: true, task, run, blockers }
      },
      confirmDelete() {
        if (this.deleteModal.blockers.length) return
        const { task, run } = this.deleteModal
        task.runs = (task.runs || []).filter((r) => r.id !== run.id)
        S.saveState(this.state)
        this.deleteModal.visible = false
        ArcoVue.Message.success(`已删除草稿「${run.name}」`)
      },
      matrixCell(matrix, sKey, rKey) {
        const idx = this.sliceIdx[matrix.id] || 0
        return (matrix.cells || {})[`${idx}:${sKey}:${rKey}`] || { status: 'running', progress: 40, risk: 'running' }
      },
      matrixCellClass(cell) {
        if (cell.status === 'running') return 'f2-cell-running'
        if (cell.status === 'failed') return 'f2-cell-fail'
        if (cell.risk === 'danger') return 'f2-cell-danger'
        if (cell.risk === 'warn') return 'f2-cell-warn'
        return 'f2-cell-safe'
      },
      abortMatrixCell(matrix, sKey, rKey) {
        const idx = this.sliceIdx[matrix.id] || 0
        const cell = matrix.cells[`${idx}:${sKey}:${rKey}`]
        if (!cell) return
        cell.status = 'failed'
        cell.risk = 'fail'
        cell.reason = '已手动执行计算中止'
        S.saveState(this.state)
        ArcoVue.Message.warning('已中止该情景算例并释放算力')
      },
      retryMatrixCell(matrix, sKey, rKey) {
        const idx = this.sliceIdx[matrix.id] || 0
        const cell = matrix.cells[`${idx}:${sKey}:${rKey}`]
        if (!cell) return
        cell.status = 'success'
        cell.risk = 'warn'
        cell.yuyaoPeak = 3.05
        cell.minFreeboard = 0.43
        cell.taskId = 'T-20261210-1800'
        cell.runId = 'V2-PUMP'
        S.saveState(this.state)
        ArcoVue.Message.success('失败情景已完成技术重试')
      },
      openMatrixCellDiagnosis(cell) {
        if (cell.taskId && cell.runId) location.href = S.navUrl('forecast2-diagnosis.html', cell.taskId, cell.runId)
      },
      goMatrixComparison() {
        location.href = './forecast2-matrix.html'
      },
      submitNewMatrix() {
        const m = this.matrixModal
        if (!String(m.name || '').trim() || !m.rainScales.length || !m.presetIds.length) {
          ArcoVue.Message.warning('请填写预演名称，并至少勾选 1 个雨强系数与 1 个调度预案')
          return
        }
        const ev = this.events.find((e) => e.id === m.eventId) || { id: 'ty-5', name: '烟花' }
        const baseTask = (this.state.tasks || []).find((t) => t.id === 'T-20260810-1800') || (this.state.tasks || [])[0]
        const id = 'MTX-' + Date.now().toString().slice(-4)
        const baseRainMm = Number(m.baseRainMm || 128.4)
        const srcPrefix = m.rainDataSource === '人工填报' ? m.rainPattern : m.rainSource
        const sortedScales = m.rainScales.slice().sort((a, b) => Number(a) - Number(b))
        const rainScenarios = sortedScales.map((sc, i) => {
          const num = Number(sc)
          const mm = S.round(baseRainMm * num, 1)
          return { key: 'r' + (i + 1), label: `${srcPrefix} ×${num.toFixed(2)} (${mm}mm)`, scale: num, shift: 0 }
        })
        const selectedPresets = m.presetIds
          .map((pid) => this.presets.find((p) => p.id === pid))
          .filter(Boolean)
        const strategies = selectedPresets.map((p, i) => ({ key: 's' + (i + 1), presetId: p.id, label: p.name }))
        const tideOpts = (m.tideOptions && m.tideOptions.length) ? m.tideOptions : ['0']
        const tideSlices = tideOpts.map((v) => (Number(v) > 0 ? `叠加风暴增水 (+${Number(v).toFixed(1)}m)` : '常规天文潮'))
        const cells = {}
        tideOpts.forEach((tv, ti) => {
          const surgeDelta = Number(tv || 0)
          strategies.forEach((st, si) => {
            rainScenarios.forEach((rn, ri) => {
              const targetRunId = st.presetId === 'preset-std' ? 'AUTO-1800' : (st.presetId === 'preset-extreme' ? 'V2-PUMP' : 'V1-PRE80')
              cells[`${ti}:${st.key}:${rn.key}`] = S.evaluateScenarioCell
                ? S.evaluateScenarioCell(baseTask, {
                  scope: m.scope || 'coupled',
                  presetId: st.presetId,
                  presetName: st.label,
                  baseRainMm,
                  rainScale: rn.scale,
                  surgeDelta,
                  cached: ti === 0 && si === 0 && ri === 0,
                  taskId: 'T-20260810-1800',
                  runId: targetRunId,
                })
                : { status: 'success', risk: 'warn', yuyaoPeak: 2.65, yuyaoStatus: '超保证', minFreeboard: 1.08, taskId: 'T-20260810-1800', runId: targetRunId }
            })
          })
        })
        if (!Array.isArray(this.state.matrices)) this.state.matrices = []
        this.state.matrices.unshift({
          id,
          name: m.name.trim(),
          eventId: ev.id,
          eventName: ev.name,
          scope: m.scope || 'coupled',
          rainDataSource: m.rainDataSource,
          rainSource: srcPrefix,
          baseRainMm,
          t0: '2026-08-10 18:00',
          leadHours: 72,
          tideSlices,
          rainScenarios,
          strategies,
          cells,
        })
        S.saveState(this.state)
        this.matrixModal.visible = false
        ArcoVue.Message.success(`多情景预演「${m.name.trim()}」已完成，正在进入「跨情景对比」`)
        setTimeout(() => {
          location.href = './forecast2-matrix.html'
        }, 380)
      },
      onMasterSwitchChange(val) {
        this.watchStore.policy.enabled = Boolean(val)
        saveWatchStore(this.watchStore)
        ArcoVue.Message.success(val ? '已开启全平台自动滚动预报' : '已暂停自动滚动预报')
      },
      openPolicyDrawer() {
        const draft = { ...S.clone(DEFAULT_POLICY), ...S.clone(this.policy) }
        if (!Array.isArray(draft.stationLevelRules) || !draft.stationLevelRules.length) {
          draft.stationLevelRules = S.clone(DEFAULT_POLICY.stationLevelRules)
        }
        this.policyDraft = draft
        this.policyVisible = true
      },
      addStationTriggerRule() {
        if (!Array.isArray(this.policyDraft.stationLevelRules)) this.policyDraft.stationLevelRules = []
        const used = new Set(this.policyDraft.stationLevelRules.map((r) => r.stationKey))
        const pick = ROLL_STATION_OPTIONS.find((s) => !used.has(s.key)) || ROLL_STATION_OPTIONS[0]
        this.policyDraft.stationLevelRules.push({
          id: 'slr-' + Date.now() + '-' + Math.random().toString(36).slice(2, 5),
          stationKey: pick.key,
          stationName: pick.name,
          threshold: pick.defaultLevel,
        })
      },
      removeStationTriggerRule(idx) {
        const list = this.policyDraft.stationLevelRules || []
        if (list.length <= 1) return
        list.splice(idx, 1)
      },
      onStationTriggerChange(rule, stationKey) {
        const hit = ROLL_STATION_OPTIONS.find((s) => s.key === stationKey)
        if (!hit) return
        rule.stationName = hit.name
        rule.threshold = hit.defaultLevel
      },
      savePolicy() {
        const next = S.clone(this.policyDraft)
        if (next.triggerByStationLevel) {
          const rules = Array.isArray(next.stationLevelRules) ? next.stationLevelRules : []
          const invalid = rules.some((r) => !r.stationKey || r.threshold === null || r.threshold === undefined || !Number.isFinite(Number(r.threshold)))
          if (!rules.length || invalid) {
            ArcoVue.Message.warning('请完善水位站自动触发条件中的站点与触发水位')
            return
          }
        }
        this.watchStore.policy = next
        saveWatchStore(this.watchStore)
        this.policyVisible = false
        ArcoVue.Message.success('自动滚动策略已保存并生效')
      },
      triggerRollNow() {
        if (this.isRollingNow) return
        this.isRollingNow = true
        setTimeout(() => {
          const ev = this.activeRollingEvent
          if (!this.watchStore.issuesByEvent[ev.id]) {
            this.watchStore.issuesByEvent[ev.id] = buildSeedIssuesForEvent(ev)
          }
          const list = this.watchStore.issuesByEvent[ev.id] || []
          const prev = list.length ? list[list.length - 1] : null
          const stepH = ev.autoForecast ? Number(ev.intervalHours || this.policy.eventIntervalHours || 3) : Number(this.policy.routineIntervalHours || 6)
          const nextMs = prev ? parseTs(prev.t0) + stepH * 3600000 : Date.now()
          const nextT0 = fmtStamp(nextMs)
          const deltaMm = S.round(4.6 + (list.length % 3) * 2.1, 1)
          const nextRain = S.round((prev ? prev.rainTotalMm : 118.4) + deltaMm, 1)
          const taskId = 'T-' + Date.now().toString().slice(-6)
          const runId = 'AUTO-' + nextT0.slice(11, 16).replace(':', '')
          const scope = this.policy.defaultScope || 'coupled'
          const newTask = {
            id: taskId,
            name: S.formatTaskName(ev.name, this.policy.defaultLeadHours || 72, nextRain, '自动', nextT0),
            eventId: ev.id,
            eventName: ev.name,
            scope,
            t0: nextT0,
            leadHours: this.policy.defaultLeadHours || 72,
            stepHours: 1,
            seasonMode: '主汛期（台汛）',
            rainBoundary: '余姚市',
            rainDataSource: '气象预报',
            rainSource: `气象预报 · ${this.policy.primaryRainSource || '宁波气象'}`,
            rainTotalMm: nextRain,
            soilPreset: 'humid',
            evapDaily: 2.4,
            stageT1: 14,
            stageT2: 42,
            districtUniformFactor: 1.0,
            hotStartLabel: `实测水情同步（${nextT0.slice(11, 16)} 实况）`,
            presetId: 'preset-typhoon-2',
            focusPinned: false,
            createdAt: nextT0,
            runs: [
              {
                id: runId,
                name: S.formatRunName(scope, '', nextT0, 1),
                scope,
                track: 'auto',
                calcKind: 'forward-base',
                status: 'success',
                elapsedSec: 38,
                isStale: false,
                pinned: true,
                inPool: true,
                reviewed: false,
                recommended: false,
                preReleaseFlow: 30,
                pumpEarlyOffset: 0,
                rainScaleDelta: S.round(nextRain / 128.4, 2),
                rainShiftDelta: 0,
                surgeDelta: 0,
                linkedOrderId: '',
                degraded: false,
                failReason: '',
                ruleChanges: [],
              },
            ],
          }
          this.state.tasks.unshift(newTask)
          S.saveState(this.state)
          S.syncBigScreenBridge(this.state, { task: newTask, run: newTask.runs[0] })

          const newIssue = {
            id: 'ROLL-' + Date.now().toString().slice(-6),
            eventId: ev.id,
            t0: nextT0,
            leadHours: this.policy.defaultLeadHours || 72,
            triggerLabel: '手动触发滚动计算',
            rainSource: this.policy.primaryRainSource || '宁波气象',
            rainTotalMm: nextRain,
            rainScaleDelta: S.round(nextRain / 128.4, 2),
            rainShiftDelta: 0,
            preReleaseFlow: 30,
            surgeDelta: 0,
            status: 'success',
            reviewed: false,
            reviewNote: '',
            changeNote: `最新气象更新，累计面雨量较上期变化 +${deltaMm}mm，已同步至预报调度方案与工作台`,
            taskId,
            runId,
          }
          list.push(newIssue)
          this.watchStore.issuesByEvent[ev.id] = list
          saveWatchStore(this.watchStore)

          if (!this.expandedRowKeys.includes(taskId)) {
            this.expandedRowKeys = [taskId].concat(this.expandedRowKeys)
          }
          this.page = 1
          this.activeTab = 'tree'
          this.isRollingNow = false
          ArcoVue.Message.success(`已完成 ${fmtShort(nextT0)} 滚动计算并新增方案「${newTask.runs[0].name}」`)
        }, 420)
      },
    },
    template: `
      <div class="list-search-table-page">
        <!-- 顶部筛选与核心态势指标卡片（遵循 Arco Pro pro-search-form 规范） -->
        <a-card class="general-card f2-search-card">
          <div class="f2-kpi-grid">
            <div class="f2-kpi-card">
              <span class="f2-kpi-label">预报任务总数</span>
              <span class="f2-kpi-val">{{ summaryKpi.taskCount }} 个</span>
              <span class="f2-kpi-sub">含自动滚动、手动发起与多情景方案</span>
            </div>
            <div class="f2-kpi-card is-ok">
              <span class="f2-kpi-label">已完成方案</span>
              <span class="f2-kpi-val">{{ summaryKpi.runSuccess }} 个</span>
              <span class="f2-kpi-sub">计算成功的方案均可直接参与方案比选与推送</span>
            </div>
            <div class="f2-kpi-card is-warn">
              <span class="f2-kpi-label">计算中 / 待重算方案</span>
              <span class="f2-kpi-val">{{ summaryKpi.runRunning }} / {{ summaryKpi.draftCount }}</span>
              <span class="f2-kpi-sub">正在计算或调整参数后尚未重算</span>
            </div>
            <div class="f2-kpi-card" :class="summaryKpi.runFailed ? 'is-danger' : ''">
              <span class="f2-kpi-label">计算异常（可重新计算）</span>
              <span class="f2-kpi-val">{{ summaryKpi.runFailed }} 条</span>
              <span class="f2-kpi-sub">计算失败的方案可点击重新计算</span>
            </div>
          </div>

          <div class="f2-search-row">
            <a-form :model="filter" layout="horizontal" class="pro-search-form" auto-label-width>
              <div class="f2-search-grid-5">
                <a-form-item label="洪水场次" style="margin-bottom:0;">
                  <a-select v-model="filter.eventId" :options="eventOptions" allow-clear placeholder="全部场次" />
                </a-form-item>
                <a-form-item label="预报调度范围" style="margin-bottom:0;">
                  <a-select v-model="filter.scope" allow-clear placeholder="全部范围">
                    <a-option value="">全部范围</a-option>
                    <a-option value="coupled">联合预报调度</a-option>
                    <a-option value="reservoir">水库群调度</a-option>
                    <a-option value="plain">平原河网调度</a-option>
                  </a-select>
                </a-form-item>
                <a-form-item label="驱动方式" style="margin-bottom:0;">
                  <a-select v-model="filter.track" allow-clear placeholder="全部方式">
                    <a-option value="">全部方式</a-option>
                    <a-option value="auto">滚动触发</a-option>
                    <a-option value="manual">人工发起</a-option>
                  </a-select>
                </a-form-item>
                <a-form-item label="推送状态" style="margin-bottom:0;">
                  <a-select v-model="filter.pushStatus" allow-clear placeholder="全部方案">
                    <a-option value="">全部方案</a-option>
                    <a-option value="consultation">会商推送</a-option>
                    <a-option value="direct">方案直推</a-option>
                    <a-option value="none">未推送</a-option>
                  </a-select>
                </a-form-item>
                <a-form-item label="关键词" style="margin-bottom:0;">
                  <a-input v-model="filter.keyword" allow-clear placeholder="搜索任务 / 方案 / 会商" @press-enter="applySearch" />
                </a-form-item>
                <div class="f2-search-grid-actions">
                  <a-button type="primary" @click="applySearch">
                    <template #icon><icon-search /></template>
                    查询
                  </a-button>
                  <a-button @click="resetSearch">
                    <template #icon><icon-refresh /></template>
                    重置
                  </a-button>
                </div>
              </div>
            </a-form>
          </div>
        </a-card>

        <!-- 主数据卡片（Pro Toolbar 单行集成标题 + 自动滚动控制 + 方案制作 + 预报任务血缘展开表） -->
        <a-card class="general-card">
          <div class="pro-toolbar f2-tasks-head-bar">
            <div class="pro-toolbar-main" style="flex-shrink:0;">
              <h2 class="pro-menu-title">预报调度成果</h2>
              <span class="f2-sub-meta">共 {{ filteredTasks.length }} 个</span>
            </div>
            <div class="f2-tasks-head-right">
              <div class="f2-tasks-roll-inline" role="region" aria-label="自动滚动预报控制">
                <span class="f2-sub-meta" :title="'关联场次：' + floodEventLabel(activeRollingEvent)">场次：<strong>{{ activeRollingEvent.name }}</strong></span>
                <span class="f2-tasks-roll-sep"></span>
                <span class="f2-tasks-roll-label">自动滚动</span>
                <a-switch :model-value="policy.enabled" size="small" @change="onMasterSwitchChange" />
                <span class="f2-sub-meta" title="下次自动滚动时间">{{ nextTriggerLabel }}</span>
                <a-button size="mini" @click="openPolicyDrawer">
                  <template #icon><icon-settings /></template>
                  滚动策略配置
                </a-button>
                <a-button size="mini" type="outline" :loading="isRollingNow" @click="triggerRollNow">
                  <template #icon><icon-sync /></template>
                  立即计算
                </a-button>
              </div>
              <a-button size="small" type="primary" @click="goQuickMode">
                <template #icon><icon-send /></template>
                方案制作
              </a-button>
              <a-button size="small" class="pro-toolbar-icon-btn" :class="{ 'pro-refresh-spinning': refreshing }" title="刷新台账" @click="refreshList">
                <template #icon><icon-refresh /></template>
              </a-button>
            </div>
          </div>

          <a-table
                :data="pagedTasks"
                :bordered="false"
                :pagination="false"
                row-key="id"
                :expandable="{ expandedRowKeys, width: 42 }"
                @expand="onRowExpand"
              >
                <template #columns>
                  <a-table-column title="预报方案(场次/预见期/面雨量/起报)" :min-width="290">
                    <template #cell="{ record }">
                      <a-link @click="goTaskResult(record)" style="font-weight:600;">{{ record.name }}</a-link>
                    </template>
                  </a-table-column>

                  <a-table-column title="降雨来源与边界微调" :min-width="268">
                    <template #cell="{ record }">
                      <div style="line-height:1.45;">
                        <div style="white-space:nowrap;">{{ rainSourceTitle(record) }}</div>
                        <div class="f2-sub-meta" style="margin-top:2px;white-space:nowrap;">{{ taskBoundarySummary(record) }}</div>
                      </div>
                    </template>
                  </a-table-column>

                  <a-table-column title="调度方案完成情况" :min-width="210">
                    <template #cell="{ record }">
                      <a-space size="mini" wrap>
                        <a-tag size="small" color="green">完成 {{ taskProgress(record).ok }}/{{ taskProgress(record).total }}</a-tag>
                        <a-tag v-if="taskProgress(record).fail" size="small" color="red">异常 {{ taskProgress(record).fail }}</a-tag>
                        <a-tooltip v-if="taskPushSummary(record).total" position="top">
                          <template #content>
                            <div style="max-width:320px;line-height:1.6;">
                              <div v-for="(p, idx) in taskPushSummary(record).list" :key="'tp-' + idx" :style="idx ? 'margin-top:6px;padding-top:6px;border-top:1px dashed rgba(255,255,255,.25);' : ''">
                                <div><strong>{{ p.pushType === 'consultation' ? '会商推送' : '方案直推' }}</strong> · {{ p.runName }}</div>
                                <div v-if="p.pushType === 'consultation'">关联会商：{{ p.consultationTitle || '—' }}</div>
                                <div>推送人：{{ p.pushedBy || '王立群' }} · {{ p.pushedAt || '—' }}</div>
                              </div>
                            </div>
                          </template>
                          <a-tag size="small" :color="taskPushSummary(record).hasConsult ? 'purple' : 'arcoblue'" style="cursor:pointer;">已推送 {{ taskPushSummary(record).total }}</a-tag>
                        </a-tooltip>
                      </a-space>
                    </template>
                  </a-table-column>

                  <a-table-column title="操作" :width="196" align="right">
                    <template #cell="{ record }">
                      <div class="pro-table-ops">
                        <a-button size="mini" type="text" @click="goNewRunExpert(record)">新增调度</a-button>
                        <a-button v-if="(record.runs || []).length > 1" size="mini" type="text" @click="goDecision(record)">方案比选</a-button>
                        <a-button size="mini" type="text" @click="goTaskResult(record)">调优</a-button>
                      </div>
                    </template>
                  </a-table-column>
                </template>

                <template #expand-row="{ record }">
                  <div class="f2-expand-box">
                    <div v-if="record.upstreamLatestRunId && record.upstreamLatestRunId !== record.upstreamRunId" class="f2-expand-head">
                      <a-tag size="small" color="orange">
                        <template #icon><icon-exclamation-circle /></template>
                        上游水库方案已更新（进详情可按新出库新建下游演进）
                      </a-tag>
                    </div>

                    <a-table :data="visibleRunsOf(record)" :bordered="false" :pagination="false" size="small" row-key="id">
                      <template #columns>
                        <a-table-column title="调度方案名称" :width="210">
                          <template #cell="{ record: run }">
                            <strong style="white-space:nowrap;display:inline-block;">{{ run.name }}</strong>
                          </template>
                        </a-table-column>

                        <a-table-column title="驱动方式" :width="88">
                          <template #cell="{ record: run }">
                            <a-tag size="small" :color="runTriggerMeta(run).color">{{ runTriggerMeta(run).label }}</a-tag>
                          </template>
                        </a-table-column>

                        <a-table-column title="计算与推送状态" :width="172">
                          <template #cell="{ record: run }">
                            <a-space size="mini" wrap>
                              <a-tag size="small" :color="statusMeta(run.status).color">{{ statusMeta(run.status).label }}</a-tag>
                              <a-tooltip v-if="runPushRecord(record, run) && runPushRecord(record, run).pushType === 'consultation'" position="top">
                                <template #content>
                                  <div style="max-width:300px;line-height:1.6;">
                                    <div>推送方式：会商推送</div>
                                    <div>关联会商：{{ runPushRecord(record, run).consultationTitle || '—' }}</div>
                                    <div>参会专家：{{ (runPushRecord(record, run).expertNames || []).join('、') || '—' }}</div>
                                    <div>一致建议：{{ runPushRecord(record, run).consensus || '—' }}</div>
                                    <div>推送人：{{ runPushRecord(record, run).pushedBy || '王立群' }} · {{ runPushRecord(record, run).pushedAt || '—' }}</div>
                                  </div>
                                </template>
                                <a-tag size="small" color="purple" style="cursor:pointer;">会商推送</a-tag>
                              </a-tooltip>
                              <a-tooltip v-else-if="runPushRecord(record, run)" position="top">
                                <template #content>
                                  <div style="max-width:260px;line-height:1.6;">
                                    <div>推送方式：方案直推</div>
                                    <div>推送人：{{ runPushRecord(record, run).pushedBy || '王立群' }}</div>
                                    <div>推送时间：{{ runPushRecord(record, run).pushedAt || '—' }}</div>
                                  </div>
                                </template>
                                <a-tag size="small" color="arcoblue" style="cursor:pointer;">方案直推</a-tag>
                              </a-tooltip>
                              <a-tag v-else size="small" color="gray">未推送</a-tag>
                              <a-tag v-if="run.isStale" size="small" color="gold">待重算</a-tag>
                              <a-tag v-if="run.recommended" size="small" color="red">推荐定案</a-tag>
                            </a-space>
                          </template>
                        </a-table-column>

                        <a-table-column title="防洪风险摘要" :min-width="240">
                          <template #cell="{ record: run }">
                            <span style="color:var(--color-text-1);">{{ runRiskMeta(record, run).text }}</span>
                          </template>
                        </a-table-column>

                        <a-table-column title="操作" :width="288" align="right">
                          <template #cell="{ record: run }">
                            <div class="pro-table-ops">
                              <a-button v-if="run.status === 'success'" size="mini" type="text" @click="openPushConfirm(record, run)">
                                {{ isPushedRun(record, run) ? '重推' : '推送' }}
                              </a-button>
                              <a-button v-if="run.status === 'success' && isPushedRun(record, run)" size="mini" type="text" status="warning" @click="openRevokeConfirm(record, run)">
                                撤回推送
                              </a-button>
                              <a-button v-if="run.status === 'success' && isPushedRun(record, run)" size="mini" type="text" @click="goDiagnosis(record, run)">四预研判</a-button>
                              <a-button v-if="run.status === 'success' || run.status === 'draft'" size="mini" type="text" @click="goExpert(record, run)">
                                调优
                              </a-button>
                              <a-button v-if="isResOnlyScope(runScopeMeta(record, run).key) && run.status === 'success'" size="mini" type="text" title="引用本水库方案出库过程，发起平原河网调度计算" @click="launchPlainFromReservoir(record, run)">转平原计算</a-button>
                              <a-button v-if="(runScopeMeta(record, run).key === 'coupled' || runScopeMeta(record, run).key === 'plain') && run.status === 'success'" size="mini" type="text" title="转为小流域预报（下期规划功能）" @click="launchWatershedFromRun(record, run)">转小流域预报</a-button>
                              <a-button v-if="run.status === 'running'" size="mini" type="text" status="warning" @click="abortRun(record, run)">中止计算</a-button>
                              <a-button v-if="run.status === 'failed'" size="mini" type="text" status="danger" @click="openRetry(record, run)">重新计算</a-button>
                              <a-button size="mini" type="text" status="danger" @click="openDelete(record, run)">删除</a-button>
                            </div>
                          </template>
                        </a-table-column>
                      </template>
                    </a-table>
                  </div>
                </template>
              </a-table>

              <div class="pro-table-footer" style="margin-top:14px;display:flex;justify-content:flex-end;">
                <a-pagination
                  v-model:current="page"
                  v-model:page-size="pageSize"
                  :total="filteredTasks.length"
                  show-total
                  show-page-size
                  size="small"
                />
              </div>
        </a-card>

        <!-- 弹窗1：重新计算 -->
        <a-modal v-model:visible="retryModal.visible" title="重新计算确认" width="520px" @ok="confirmRetry">
          <a-alert type="info" :closable="false" style="margin-bottom:12px;">
            将沿用「{{ retryModal.run && retryModal.run.name }}」原有边界条件重新提交计算。
          </a-alert>
          <a-descriptions v-if="retryModal.run" :column="1" size="small" bordered style="margin-bottom:12px;">
            <a-descriptions-item label="失败原因">{{ retryModal.run.failReason }}</a-descriptions-item>
          </a-descriptions>
          <a-form layout="vertical">
            <a-form-item label="重试原因说明" required>
              <a-textarea v-model="retryModal.reason" placeholder="例如：模型计算节点瞬时超时 / 已核对入流边界重新投递" :auto-size="{ minRows: 2, maxRows: 4 }" />
            </a-form-item>
          </a-form>
        </a-modal>

        <!-- 弹窗2：草稿删除确认 / 引用拦截 -->
        <a-modal
          v-model:visible="deleteModal.visible"
          :title="deleteModal.blockers.length ? '无法删除该方案' : '删除草稿确认'"
          width="520px"
          :hide-cancel="!!deleteModal.blockers.length"
          :ok-text="deleteModal.blockers.length ? '我知道了' : '确认删除'"
          :ok-button-props="{ status: deleteModal.blockers.length ? 'normal' : 'danger' }"
          @ok="deleteModal.blockers.length ? (deleteModal.visible = false) : confirmDelete()"
        >
          <template v-if="deleteModal.blockers.length">
            <a-alert type="error" :closable="false" style="margin-bottom:12px;">
              方案「{{ deleteModal.run && deleteModal.run.name }}」当前不可删除：
            </a-alert>
            <ul style="margin:0;padding-left:18px;line-height:1.9;color:var(--color-text-1);">
              <li v-for="(b, i) in deleteModal.blockers" :key="i">{{ b }}</li>
            </ul>
          </template>
          <template v-else>
            <a-alert type="warning" :closable="false" style="margin-bottom:10px;">
              确认删除草稿「{{ deleteModal.run && deleteModal.run.name }}」？删除后无法恢复。
            </a-alert>
          </template>
        </a-modal>

        <!-- 弹窗2B：推送方案二次确认 -->
        <a-modal
          v-model:visible="pushModal.visible"
          :title="pushModal.alreadyPushed ? '重新推送方案确认' : '推送方案确认'"
          width="520px"
          ok-text="确认推送"
          cancel-text="取消"
          @ok="confirmPushRunToWatch"
        >
          <a-alert :type="pushModal.alreadyPushed ? 'info' : 'warning'" :closable="false" style="margin-bottom:12px;">
            <template v-if="pushModal.alreadyPushed && pushModal.prevPushType === 'consultation'">
              方案「{{ pushModal.run && pushModal.run.name }}」当前为<strong>会商推送</strong>状态，确认后将改为<strong>方案直推</strong>并刷新推送时间。
            </template>
            <template v-else-if="pushModal.alreadyPushed">
              方案「{{ pushModal.run && pushModal.run.name }}」当前已为<strong>方案直推</strong>状态，确认后将刷新推送时间并按最新时间优先展示。
            </template>
            <template v-else>
              确认将该调度方案以<strong>方案直推</strong>方式推送至<strong>四预研判</strong>、<strong>工作台防洪值守</strong>与<strong>大屏态势总览</strong>？推送后按推送时间倒序展示。
            </template>
          </a-alert>
          <a-descriptions v-if="pushModal.task && pushModal.run" :column="1" size="small" bordered>
            <a-descriptions-item label="预报任务">{{ pushModal.task.name }}</a-descriptions-item>
            <a-descriptions-item label="调度方案">{{ pushModal.run.name }}</a-descriptions-item>
            <a-descriptions-item label="推送方式">方案直推</a-descriptions-item>
            <a-descriptions-item label="预报调度范围">{{ runScopeMeta(pushModal.task, pushModal.run).label }}</a-descriptions-item>
            <a-descriptions-item label="推送人">{{ currentUserName() }}</a-descriptions-item>
          </a-descriptions>
        </a-modal>

        <!-- 弹窗2C：撤回推送二次确认 -->
        <a-modal
          v-model:visible="revokeModal.visible"
          title="撤回推送确认"
          width="500px"
          ok-text="确认撤回"
          :ok-button-props="{ status: 'warning' }"
          cancel-text="取消"
          @ok="confirmRevokePush"
        >
          <a-alert type="warning" :closable="false" style="margin-bottom:12px;">
            撤回后，方案「{{ revokeModal.run && revokeModal.run.name }}」将从<strong>四预研判</strong>下拉列表中移除，状态恢复为「未推送」。
          </a-alert>
          <a-descriptions v-if="revokeModal.task && revokeModal.run && revokeModal.pushRecord" :column="1" size="small" bordered>
            <a-descriptions-item label="预报任务">{{ revokeModal.task.name }}</a-descriptions-item>
            <a-descriptions-item label="调度方案">{{ revokeModal.run.name }}</a-descriptions-item>
            <a-descriptions-item label="当前推送方式">{{ revokeModal.pushRecord.pushType === 'consultation' ? '会商推送' : '方案直推' }}</a-descriptions-item>
            <a-descriptions-item v-if="revokeModal.pushRecord.consultationTitle" label="关联会商">{{ revokeModal.pushRecord.consultationTitle }}</a-descriptions-item>
            <a-descriptions-item label="推送时间">{{ revokeModal.pushRecord.pushedAt || '—' }}</a-descriptions-item>
          </a-descriptions>
        </a-modal>

        <!-- 弹窗3：新建多情景批量预演 -->
        <a-modal v-model:visible="matrixModal.visible" title="新建多情景批量预演" width="660px" ok-text="开始批量预演" @ok="submitNewMatrix">
          <a-form layout="vertical" size="small">
            <a-row :gutter="12">
              <a-col :span="12">
                <a-form-item label="预演名称" required>
                  <a-input v-model="matrixModal.name" placeholder="例如：烟花台风多雨强预演" />
                </a-form-item>
              </a-col>
              <a-col :span="6">
                <a-form-item label="关联洪水场次">
                  <a-select v-model="matrixModal.eventId" :options="events.map(e => ({ label: floodEventLabel(e), value: e.id }))" />
                </a-form-item>
              </a-col>
              <a-col :span="6">
                <a-form-item label="预报调度范围">
                  <a-select v-model="matrixModal.scope">
                    <a-option value="coupled">联合预报调度</a-option>
                    <a-option value="reservoir">水库群调度</a-option>
                    <a-option value="plain">平原河网调度</a-option>
                  </a-select>
                </a-form-item>
              </a-col>
            </a-row>

            <a-row :gutter="12">
              <a-col :span="8">
                <a-form-item label="降雨数据来源">
                  <a-select v-model="matrixModal.rainDataSource">
                    <a-option value="气象预报">气象预报</a-option>
                    <a-option value="人工填报">人工填报</a-option>
                  </a-select>
                </a-form-item>
              </a-col>
              <a-col :span="8" v-if="matrixModal.rainDataSource === '气象预报'">
                <a-form-item label="气象接口" required>
                  <a-select v-model="matrixModal.rainSource">
                    <a-option value="宁波气象">宁波气象</a-option>
                    <a-option value="浙江气象">浙江气象</a-option>
                  </a-select>
                </a-form-item>
              </a-col>
              <a-col :span="8" v-else>
                <a-form-item label="选择雨型" required>
                  <a-select v-model="matrixModal.rainPattern">
                    <a-option value="20年一遇设计暴雨">20年一遇设计暴雨</a-option>
                    <a-option value="50年一遇设计暴雨">50年一遇设计暴雨</a-option>
                    <a-option value="100年一遇设计暴雨">100年一遇设计暴雨</a-option>
                    <a-option value="双峰型台风暴雨">双峰型台风暴雨</a-option>
                  </a-select>
                </a-form-item>
              </a-col>
              <a-col :span="8">
                <a-form-item label="基准累计降雨量 (mm)">
                  <a-input-number v-model="matrixModal.baseRainMm" :min="20" :max="600" :step="5" :precision="1" />
                </a-form-item>
              </a-col>
            </a-row>

            <a-form-item label="雨强放大系数（多选生成不同降雨情景）" required>
              <a-checkbox-group v-model="matrixModal.rainScales">
                <a-checkbox value="0.85">×0.85 ({{ (Number(matrixModal.baseRainMm || 0) * 0.85).toFixed(1) }}mm)</a-checkbox>
                <a-checkbox value="1.0">×1.00 ({{ (Number(matrixModal.baseRainMm || 0) * 1.0).toFixed(1) }}mm)</a-checkbox>
                <a-checkbox value="1.1">×1.10 ({{ (Number(matrixModal.baseRainMm || 0) * 1.1).toFixed(1) }}mm)</a-checkbox>
                <a-checkbox value="1.15">×1.15 ({{ (Number(matrixModal.baseRainMm || 0) * 1.15).toFixed(1) }}mm)</a-checkbox>
                <a-checkbox value="1.2">×1.20 ({{ (Number(matrixModal.baseRainMm || 0) * 1.2).toFixed(1) }}mm)</a-checkbox>
                <a-checkbox value="1.3">×1.30 ({{ (Number(matrixModal.baseRainMm || 0) * 1.3).toFixed(1) }}mm)</a-checkbox>
              </a-checkbox-group>
            </a-form-item>

            <a-form-item label="外江潮位情景">
              <a-checkbox-group v-model="matrixModal.tideOptions">
                <a-checkbox value="0">常规天文潮</a-checkbox>
                <a-checkbox value="0.5">叠加风暴增水 (+0.5m)</a-checkbox>
              </a-checkbox-group>
            </a-form-item>

            <a-form-item label="调度预案（读取系统已配置的调度预案库）" required>
              <a-checkbox-group v-model="matrixModal.presetIds" direction="vertical" style="width:100%;">
                <a-checkbox v-for="p in presets" :key="p.id" :value="p.id" style="align-items:flex-start;margin-bottom:6px;">
                  <div>
                    <strong style="font-size:12.5px;">{{ p.name }}</strong>
                    <div class="f2-sub-meta">{{ p.desc }}</div>
                  </div>
                </a-checkbox>
              </a-checkbox-group>
            </a-form-item>

            <a-alert type="info" :closable="false">
              将按 <strong>{{ matrixModal.presetIds.length }}</strong> 套调度预案 × <strong>{{ matrixModal.rainScales.length }}</strong> 组雨强系数 × <strong>{{ (matrixModal.tideOptions || []).length || 1 }}</strong> 种潮型，共并发预演 <strong>{{ matrixModal.presetIds.length * matrixModal.rainScales.length * ((matrixModal.tideOptions || []).length || 1) }}</strong> 个情景方案。
            </a-alert>
          </a-form>
        </a-modal>

        <!-- 抽屉：滚动策略配置 -->
        <a-drawer v-model:visible="policyVisible" width="min(560px, 94vw)" title="滚动策略配置" ok-text="保存生效" @ok="savePolicy">
          <a-form :model="policyDraft" layout="vertical" size="small">
            <a-form-item label="自动滚动总开关">
              <a-space>
                <a-switch v-model="policyDraft.enabled" />
                <span class="f2-sub-meta">{{ policyDraft.enabled ? '已开启：按以下周期与触发条件自动执行滚动基线' : '已关闭：仅允许手动触发滚动计算' }}</span>
              </a-space>
            </a-form-item>

            <a-row :gutter="12">
              <a-col :span="12">
                <a-form-item label="常态滚动周期">
                  <a-select v-model="policyDraft.routineIntervalHours">
                    <a-option :value="6">每 6 小时整点</a-option>
                    <a-option :value="12">每 12 小时整点</a-option>
                    <a-option :value="24">每日 08:00</a-option>
                  </a-select>
                </a-form-item>
              </a-col>
              <a-col :span="12">
                <a-form-item label="台风/暴雨场次加密周期">
                  <a-select v-model="policyDraft.eventIntervalHours">
                    <a-option :value="1">每 1 小时加密</a-option>
                    <a-option :value="3">每 3 小时加密</a-option>
                    <a-option :value="6">每 6 小时常规</a-option>
                  </a-select>
                </a-form-item>
              </a-col>
            </a-row>

            <a-row :gutter="12">
              <a-col :span="12">
                <a-form-item label="默认预报调度范围">
                  <a-select v-model="policyDraft.defaultScope">
                    <a-option value="coupled">联合预报调度</a-option>
                    <a-option value="reservoir">水库群</a-option>
                    <a-option value="plain">平原河网</a-option>
                  </a-select>
                </a-form-item>
              </a-col>
              <a-col :span="12">
                <a-form-item label="默认未来预见期">
                  <a-select v-model="policyDraft.defaultLeadHours">
                    <a-option :value="24">24 小时（1天）</a-option>
                    <a-option :value="48">48 小时（2天）</a-option>
                    <a-option :value="72">72 小时（3天）</a-option>
                  </a-select>
                </a-form-item>
              </a-col>
            </a-row>

            <a-divider orientation="left" style="margin:10px 0;">自动触发条件</a-divider>
            <div style="display:flex;flex-direction:column;gap:8px;margin-bottom:12px;">
              <a-checkbox v-model="policyDraft.triggerHourly">整点定时自动滚动（保持基线连续）</a-checkbox>
              <a-checkbox v-model="policyDraft.triggerByRain">强降雨自动加报（1h 面雨量 ≥ {{ policyDraft.rain1hThreshold }}mm 或 3h ≥ {{ policyDraft.rain3hThreshold }}mm）</a-checkbox>
              <a-checkbox v-model="policyDraft.triggerByDeviation">实测水位偏差超阈值（±{{ policyDraft.levelDevThreshold }}m）自动触发纠偏重算</a-checkbox>
              <a-checkbox v-model="policyDraft.triggerByStationLevel">指定水位站达到设定水位时自动触发计算</a-checkbox>
              <div v-if="policyDraft.triggerByStationLevel" class="f2-roll-station-box">
                <div v-for="(rule, idx) in (policyDraft.stationLevelRules || [])" :key="rule.id || idx" class="f2-roll-station-row">
                  <a-select
                    v-model="rule.stationKey"
                    size="small"
                    allow-search
                    placeholder="选择水位站"
                    style="flex:1;min-width:168px;"
                    @change="(val) => onStationTriggerChange(rule, val)"
                  >
                    <a-option v-for="st in rollStationOptions" :key="st.key" :value="st.key" :label="st.name">
                      <span>{{ st.name }}</span>
                      <span style="float:right;color:var(--color-text-3);font-size:11px;">{{ st.kind === '水库水位站' ? '汛限' : '警戒' }} {{ st.warnLevel.toFixed(2) }}m</span>
                    </a-option>
                  </a-select>
                  <span class="f2-roll-station-op">达到</span>
                  <a-input-number
                    v-model="rule.threshold"
                    size="small"
                    :min="0"
                    :max="120"
                    :step="0.05"
                    :precision="2"
                    hide-button
                    style="width:88px;"
                  >
                    <template #suffix>m</template>
                  </a-input-number>
                  <span class="f2-roll-station-op">自动计算</span>
                  <a-button
                    size="mini"
                    type="text"
                    status="danger"
                    :disabled="(policyDraft.stationLevelRules || []).length <= 1"
                    @click="removeStationTriggerRule(idx)"
                  >删除</a-button>
                </div>
                <div class="f2-roll-station-foot">
                  <a-button size="mini" type="dashed" @click="addStationTriggerRule">添加站点阈值</a-button>
                  <span class="f2-sub-meta">任一站点实测水位达到阈值即触发自动计算</span>
                </div>
              </div>
            </div>

            <a-row :gutter="12">
              <a-col :span="12">
                <a-form-item label="水位偏差告警阈值（m）">
                  <a-input-number v-model="policyDraft.levelDevThreshold" :min="0.05" :max="1.0" :step="0.05" :precision="2" />
                </a-form-item>
              </a-col>
              <a-col :span="12">
                <a-form-item label="入库流量偏差阈值（%）">
                  <a-input-number v-model="policyDraft.flowDevThresholdPct" :min="5" :max="50" :step="5" />
                </a-form-item>
              </a-col>
            </a-row>

            <a-divider orientation="left" style="margin:10px 0;">气象源与资料兜底</a-divider>
            <a-row :gutter="12">
              <a-col :span="12">
                <a-form-item label="主预报气象源">
                  <a-select v-model="policyDraft.primaryRainSource">
                    <a-option value="宁波气象">宁波气象</a-option>
                    <a-option value="浙江气象">浙江气象</a-option>
                  </a-select>
                </a-form-item>
              </a-col>
              <a-col :span="12">
                <a-form-item label="备用气象源">
                  <a-select v-model="policyDraft.backupRainSource">
                    <a-option value="浙江气象">浙江气象</a-option>
                    <a-option value="宁波气象">宁波气象</a-option>
                  </a-select>
                </a-form-item>
              </a-col>
            </a-row>
            <a-form-item label="主气象源延迟时自动切换备用源" style="margin-bottom:0;">
              <a-switch v-model="policyDraft.autoFallbackRain" />
            </a-form-item>
          </a-form>
        </a-drawer>
      </div>
    `,
  }

  mountProPage({ pageKey: 'forecast2/tasks', title: '预报调度成果', pageComponent: Page, breadcrumb: true })
})()
